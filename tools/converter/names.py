"""Naming the glyphs a PDF cannot name (U+FFFD, control codes, private-use codes no table explains).

The same glyph is drawn by the same outline in every subset of a font, so a glyph left unnamed in one subset is named
by the subsets whose text layer does name it. Each traced glyph is attributed to its subset by matching its origin
against MuPDF's SVG export, which names the subset of every text run (as fonts.unicode_maps does); its outline key
(fonts.glyph_key: the flattened outline with its metrics) votes for the character the text layer gives it; an unnamed
glyph takes the character its key clearly stands for. The papers of other subjects in shared/font_sources vote too.
Glyphs no paper names fall back on their glyph name in the font program (Adobe Glyph List), then on installed copies of
the fonts the papers use (Symbol, Wingdings, Times New Roman, Arial…): a glyph whose outline matches one of theirs
takes its character, and failing that, one whose drawn shape clearly matches one of theirs (outlines stored as
cubic curves in one font and quadratic in another never match exactly).

  names(src) -> {(page, x, y): character} for the unnamed glyphs of one source that could be named
  A two-letter name ("Il") is a capital and a small letter drawn alike; page.py picks one from the glyph's neighbours.
  build() -> the table, cached in courses/<course>/cache/convert/names.json (rebuilt when a PDF changes); table()
      reads it once a process. Glyphs nothing could name are its "unresolved": [page, x, y, font, outline key] per
      source.
Glyphs nothing names (a font no one has installed) are named by hand in courses/<course>/glyph_names.json, by outline
key (the table lists the key with each unresolved glyph).
"""
import glob, hashlib, json, logging, os, unicodedata
from collections import Counter, defaultdict
from io import BytesIO
import numpy as np
import pymupdf
from fontTools.ttLib import TTFont, newTable
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen, DecomposingRecordingPen
from fontTools.agl import toUnicode
import fonts
from common import COURSE_DIR, PAPERS_DIR, SHARED_DIR
from converter.symbols import symbol_char, is_symbol_font, is_unnamed, dingbat_char

VERSION = 8
CACHE = os.path.join(COURSE_DIR, "cache", "convert", "names.json")
BY_HAND = os.path.join(COURSE_DIR, "glyph_names.json")
AGREE = 0.8          # share of a key's votes its winner needs
SYSTEM_DIRS = ["/usr/share/fonts/wps-fonts", "/usr/share/fonts/TTF", "/usr/share/fonts/truetype/msttcorefonts",
               "/usr/share/fonts/msttcore", os.path.expanduser("~/.local/share/fonts")]
REFERENCE_FONTS = ["symbol.ttf", "wingding.ttf", "wingdng2.ttf", "wingdng3.ttf", "times.ttf", "timesbd.ttf", "timesi.ttf",
                   "timesbi.ttf", "arial.ttf", "arialbd.ttf", "ariali.ttf", "arialbi.ttf", "trebuc.ttf", "trebucbd.ttf",
                   "trebucit.ttf", "trebucbi.ttf", "calibri.ttf", "calibrib.ttf", "calibrii.ttf", "cambriai.ttf", "cambriab.ttf",
                   "mtextra.ttf"]
# MathType's MT Extra names its glyphs descriptively, mostly outside the Adobe Glyph List
MTEXTRA = {"circle": "°", "ringoperator": "∘", "planckover2pi": "ℏ", "lambdabar": "ƛ", "minusplus": "∓", "parallelto": "∥",
           "because": "∵", "measuredangle": "∡", "sphericalangle": "∢", "triangle": "△", "box": "□", "follows": "≻",
           "precedes": "≺", "ellipsis": "…", "midhorizellipsis": "⋯", "vertellipsis": "⋮", "upslopeellipsis": "⋰",
           "downslopeellipsis": "⋱", "similar": "∼", "asymptequal": "≃", "lessmuch": "≪", "greatermuch": "≫",
           "deltaequal": "≜", "estimates": "≙", "coproduct": "∐", "intersection": "∩", "union": "∪", "mho": "℧",
           "lscript": "ℓ", "arrowrightnosp": "→", "arrowleftnosp": "←", "arrowrtltnosp": "↔", "harpoonrightnosp": "⇀",
           "harpoonleftnosp": "↼", "combarrowextender": "⎯", "horizontalharpoonextender": "⎯", "circledot": "⊙",
           "arrownortheast": "↗", "arrowsouthwest": "↙", "arrowsoutheast": "↘", "arrownorthwest": "↖", "tildenosp": "~",
           "dotnosp": "˙", "circumflexnosp": "^", "primerev": "‵", "Rbb": "ℝ", "Zbb": "ℤ", "Cbb": "ℂ", "Qbb": "ℚ", "Nbb": "ℕ"}
logging.getLogger("fontTools").setLevel(logging.ERROR)


def course_sources():
    """{source name: pdf path} for every paper and scheme of the course"""
    out = {}
    for path in sorted(glob.glob(os.path.join(PAPERS_DIR, "*", "*.pdf"))):
        group, fn = os.path.basename(os.path.dirname(path)), os.path.basename(path)[:-4]
        if "_" in fn:
            out[f"{group}_{fn}"] = path
    return out


def voting_sources():
    """sources that only vote (other subjects' papers in the same fonts)"""
    return {"shared_" + os.path.basename(p)[:-4]: p for p in sorted(glob.glob(os.path.join(SHARED_DIR, "font_sources", "*.pdf")))}


def _outline_key(value):
    return fonts.glyph_key(value, 0, 0)


SHAPE = 24            # px: glyph shapes are compared as SHAPE x SHAPE bitmaps of their ink
SHAPE_MIN, SHAPE_LEAD = 0.85, 0.05   # a shape match needs this overlap, and this lead over the next character
SAME_SHAPE = 0.95     # two reference characters drawn this alike are one shape (P, Greek Rho); the plainest is taken
PLACE = 0.08          # em: a match must also sit at the same height and be as tall as the reference (. against ·)


def _candidate(c):
    """characters a paper's glyph is matched against: Latin, Greek and symbols, without the lookalikes Unicode keeps
    for other scripts and styles (Cyrillic, IPA, combining marks, superscript and small forms beyond Latin-1, box drawing)"""
    o = ord(c)
    if o in (0x2010, 0x2011, 0x2012, 0x2015):        # hyphens and dashes drawn like - and – but never typed
        return False
    if not (o < 0x180 or 0x370 <= o < 0x400 or 0x2000 <= o < 0x2500 or 0x25A0 <= o < 0x2800):
        return False
    return unicodedata.category(c) not in ("Mn", "Me", "Lm", "Sk") and \
        (o < 0x100 or not unicodedata.decomposition(c).startswith("<"))    # Latin-1's ² ³ ½ stay


def _plainness(c):
    """preference among characters of one shape: ASCII, then Greek (μ before the micro sign), then the rest"""
    o = ord(c)
    return (0 if o < 0x80 else 1 if 0x370 <= o < 0x400 else 2, o)


def _place(value, upem):
    """(bottom, height) of an outline in em"""
    bp = BoundsPen(None)
    try:
        for op, args in value:
            getattr(bp, op)(*args)
    except Exception:
        return None
    return (bp.bounds[1] / upem, (bp.bounds[3] - bp.bounds[1]) / upem) if bp.bounds and upem else None


def _shape(value):
    """a glyph outline (pen recording) drawn and reduced to a SHAPE x SHAPE bitmap of its ink, with its aspect ratio"""
    bp = BoundsPen(None)
    try:
        for op, args in value:
            getattr(bp, op)(*args)
    except Exception:
        return None
    if not bp.bounds:
        return None
    x0, y0, x1, y1 = bp.bounds
    w, h = max(x1 - x0, 1), max(y1 - y0, 1)
    scale = 96.0 / max(w, h)
    doc = pymupdf.open(); page = doc.new_page(width=110, height=110); sh = page.new_shape()
    tr = lambda p: pymupdf.Point(5 + (p[0] - x0) * scale, 5 + (y1 - p[1]) * scale)
    cur = start = None
    for op, args in value:
        if op == "moveTo":
            cur = start = args[0]
        elif op == "lineTo":
            sh.draw_line(tr(cur), tr(args[0])); cur = args[0]
        elif op == "curveTo":
            sh.draw_bezier(tr(cur), tr(args[0]), tr(args[1]), tr(args[2])); cur = args[2]
        elif op == "qCurveTo":
            pts = list(args)
            if pts[-1] is None:
                pts = pts[:-1]
            for i in range(len(pts) - 1):            # implied on-curve points between off-curve ones
                off, nxt = pts[i], pts[i + 1] if i == len(pts) - 2 else ((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
                c1 = (cur[0] + 2 / 3 * (off[0] - cur[0]), cur[1] + 2 / 3 * (off[1] - cur[1]))
                c2 = (nxt[0] + 2 / 3 * (off[0] - nxt[0]), nxt[1] + 2 / 3 * (off[1] - nxt[1]))
                sh.draw_bezier(tr(cur), tr(c1), tr(c2), tr(nxt)); cur = nxt
        elif op in ("closePath", "endPath"):
            if cur is not None and start is not None and cur != start:
                sh.draw_line(tr(cur), tr(start))
            cur = start
    sh.finish(color=None, fill=(0, 0, 0), even_odd=False)
    sh.commit()
    pix = page.get_pixmap(colorspace=pymupdf.csGRAY)
    a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width) < 128
    ys, xs = np.nonzero(a)
    if not len(xs):
        return None
    a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    iy = (np.arange(SHAPE) * a.shape[0] / SHAPE).astype(int); ix = (np.arange(SHAPE) * a.shape[1] / SHAPE).astype(int)
    return a[iy][:, ix], w / h


def _overlap(s1, s2):
    """how alike two outlines' bitmaps are (shared ink over all ink); none when their aspect ratios differ by more than
    a quarter"""
    (a, r1), (b, r2) = s1, s2
    if max(r1, r2) / max(min(r1, r2), 1e-6) > 1.25:
        return 0.0
    return float((a & b).sum()) / max(float((a | b).sum()), 1.0)


def _cmap(font):
    """the font's character map: the best Unicode one, else every subtable merged (symbol fonts only carry a (3,0)
    table, which getBestCmap ignores)"""
    best = font.getBestCmap()
    if best:
        return best
    out = {}
    for t in font["cmap"].tables if "cmap" in font else []:
        for code, g in t.cmap.items():
            out.setdefault(code, g)
    return out


def _reference_fonts():
    """[(file name, path)] of the installed reference fonts"""
    out = []
    for fn in REFERENCE_FONTS:
        path = next((os.path.join(d, fn) for d in SYSTEM_DIRS if os.path.exists(os.path.join(d, fn))), None)
        if path:
            out.append((fn, path))
    return out


def _family_files(font):
    """the reference files a PDF font's glyphs are compared with (by family and style)"""
    low = font.lower()
    bold, italic = "bold" in low, "italic" in low or "oblique" in low
    for key, stem in (("mtextra", "mtextra"), ("mt extra", "mtextra"), ("symbol", "symbol"), ("wingdings2", "wingdng2"), ("wingdings 2", "wingdng2"), ("wingding", "wingding"),
                      ("arial", "arial"), ("helvetica", "arial"), ("times", "times"), ("trebuchet", "trebuc"),
                      ("calibri", "calibri"), ("cambria", "cambria")):
        if key in low:
            if stem in ("symbol", "wingding", "wingdng2", "mtextra"):
                return [stem + ".ttf"]
            suffix = {"arial": ("", "bd", "i", "bi"), "times": ("", "bd", "i", "bi"), "trebuc": ("", "bd", "it", "bi"),
                      "calibri": ("", "b", "i", "z"), "cambria": ("i", "b", "i", "z")}[stem][(2 if italic else 0) + (1 if bold else 0)]
            return [stem + suffix + ".ttf"]
    return []


_ref_shapes = {}


def _reference_shapes(fn, path):
    """[(character, shape, placement)] of an installed font's Latin, Greek and symbol glyphs (cached)"""
    if fn not in _ref_shapes:
        out = []
        try:
            font = TTFont(path); gs = font.getGlyphSet(); cmap = _cmap(font); upem = font["head"].unitsPerEm
        except Exception:
            cmap = {}
        for u, gname in sorted(cmap.items()):
            ch = chr(u)
            c = MTEXTRA.get(gname) if fn.startswith("mtextra") else \
                dingbat_char(ch, "wingdings2" if "wingdng2" in fn else "wingdings" if "wingd" in fn else "") \
                or symbol_char(ch, fn.startswith("symbol"))
            if c is None or is_unnamed(c) or c.isspace() or not _candidate(c):
                continue
            try:
                pen = DecomposingRecordingPen(gs); gs[gname].draw(pen)
            except Exception:
                continue
            sh = _shape(pen.value)
            if sh is not None:
                out.append((c, sh, _place(pen.value, upem)))
        _ref_shapes[fn] = out
    return _ref_shapes[fn]


def _shape_match(font, value, upem):
    """the character whose drawn shape clearly matches this outline in the installed copy of the font, or None"""
    files = dict(_reference_fonts())
    sh, place = _shape(value), _place(value, upem)
    if sh is None:
        return None
    best = {}                                         # character -> (score, its reference shape)
    for fn in _family_files(font):
        if fn in files:
            for c, ref, rplace in _reference_shapes(fn, files[fn]):
                if place and rplace and (abs(place[0] - rplace[0]) > PLACE or abs(place[1] - rplace[1]) > PLACE):
                    continue
                score = _overlap(sh, ref)
                if score > best.get(c, (0.0,))[0]:
                    best[c] = (score, ref)
    if not best:
        return None
    top_c = max(best, key=lambda c: best[c][0])
    top, top_ref = best[top_c]
    same = [c for c, (sc, ref) in best.items() if top - sc < SHAPE_LEAD and _overlap(ref, top_ref) >= SAME_SHAPE]
    rival = max((sc for c, (sc, _) in best.items() if c not in same), default=0.0)
    if top >= SHAPE_MIN and top - rival >= SHAPE_LEAD:
        upper = [c for c in same if c.isupper()]
        lower = [c for c in same if c.islower()]
        if upper and lower:                           # I and l drawn alike: page.py decides from the neighbours
            return min(upper, key=_plainness) + min(lower, key=_plainness)
        return min(same, key=_plainness)
    return None


def reference_keys():
    """{outline key: character} from the installed copies of the papers' fonts (empty when none is installed)"""
    out = {}
    for fn in REFERENCE_FONTS:
        path = next((os.path.join(d, fn) for d in SYSTEM_DIRS if os.path.exists(os.path.join(d, fn))), None)
        if path is None:
            continue
        try:
            font = TTFont(path); gs = font.getGlyphSet(); cmap = _cmap(font)
        except Exception:
            continue
        family = os.path.basename(path).lower()
        for u, gname in cmap.items():
            ch = chr(u)
            c = MTEXTRA.get(gname) if "mtextra" in family else \
                dingbat_char(ch, "wingdings2" if "wingdng2" in family else "wingdings" if "wingd" in family else "") \
                or symbol_char(ch, "symbol" in family)
            if c is None or is_unnamed(c) or c.isspace():
                continue
            try:
                pen = DecomposingRecordingPen(gs); gs[gname].draw(pen)
            except Exception:
                continue
            out.setdefault(_outline_key(pen.value), c)
    return out


def _glyph_namer(doc, xref, ext):
    """gid -> the character its glyph name stands for (Adobe Glyph List), or None"""
    try:
        buf = doc.extract_font(xref)[3]
        if ext == "ttf":
            order = TTFont(BytesIO(buf)).getGlyphOrder()
        elif ext == "cff":
            tbl = newTable("CFF "); tbl.decompile(buf, None); order = list(tbl.cff[0].charset)
        else:
            return None
    except Exception:
        return None
    def name(gid):
        if gid >= len(order):
            return None
        u = toUnicode(order[gid])
        return u if len(u) == 1 and not is_unnamed(u) else None
    return name


def _key_reader(doc, xref, ext):
    """gid -> outline key (None when the glyph cannot be read) for one embedded font, or None"""
    try:
        buf = doc.extract_font(xref)[3]
        if not buf:
            return None
        if ext == "ttf":
            font = TTFont(BytesIO(buf), lazy=False)
            order, gs, hm = font.getGlyphOrder(), font.getGlyphSet(), font["hmtx"]
            def key(gid):
                if gid >= len(order):
                    return None
                pen = DecomposingRecordingPen(gs); gs[order[gid]].draw(pen)
                adv, lsb = hm[order[gid]]
                return fonts.glyph_key(pen.value, adv, lsb), _outline_key(pen.value), pen.value, upem
            upem = font["head"].unitsPerEm
            return key
        if ext == "cff":
            tbl = newTable("CFF "); tbl.decompile(buf, None)
            top = tbl.cff[0]; charset, strings = list(top.charset), top.CharStrings
            def key(gid):
                if gid >= len(charset):
                    return None
                cs = strings[charset[gid]]; pen = RecordingPen(); cs.draw(pen)
                return fonts.glyph_key(pen.value, cs.width, 0), _outline_key(pen.value), pen.value, upem
            fm = getattr(top, "FontMatrix", None) or [0.001]
            upem = 1.0 / fm[0] if fm[0] else 1000.0
            return key
    except Exception:
        return None
    return None


def _svg_families(page):
    """{position key: subset font name} for every glyph of the page's SVG export"""
    pos = {}
    for m in fonts.TEXT.finditer(page.get_svg_image(text_as_path=False)):
        a, b, c, d, e, f = [float(v) for v in m.group(1).split()]
        for t in fonts.TSPAN.finditer(m.group(3)):
            y0, xs, txt = float(t.group(1)), [float(v) for v in t.group(2).split()], fonts.unescape(t.group(3))
            for ch, x0 in zip(txt, xs):
                pos[fonts.pos_key(a * x0 + c * y0 + e, b * x0 + d * y0 + f, ch)] = m.group(2)
    return pos


def traced_glyphs(path):
    """every visible traced glyph of a PDF as (page, x, y, character as given, font name, outline key or None,
    the character its glyph name stands for or None)"""
    doc = pymupdf.open(path)
    names_of, readers, keys, namers = {}, {}, {}, {}
    for page in doc:
        by_name = {}
        for xref, ext, _typ, basefont, *_ in page.get_fonts():
            if xref not in names_of:
                ns = {basefont, basefont.split("+", 1)[-1]}
                if ext != "n/a":
                    try:
                        ns |= set(fonts.internal_names(doc.extract_font(xref)[3], ext))
                    except Exception:
                        pass
                names_of[xref] = (ns, ext)
            for n in names_of[xref][0]:
                by_name.setdefault(n, xref)
        pos = _svg_families(page)
        for span in page.get_texttrace():
            if span.get("type") == 3 or span.get("opacity", 1) == 0:
                continue
            for u, gid, (ox, oy), _bbox in span["chars"]:
                if u == 32 and gid <= 0:
                    continue
                fam = fonts.pos_find(pos, ox, oy, chr(u))
                xref = by_name.get(fam) if fam else None
                k = gname = None
                if xref is not None and gid > 0:
                    if xref not in namers:
                        namers[xref] = _glyph_namer(doc, xref, names_of[xref][1])
                    gname = namers[xref](gid) if namers[xref] else None
                    if xref not in readers:
                        readers[xref] = _key_reader(doc, xref, names_of[xref][1])
                    if readers[xref] is not None:
                        if (xref, gid) not in keys:
                            try:
                                keys[(xref, gid)] = readers[xref](gid)
                            except Exception:
                                keys[(xref, gid)] = None
                        k = keys[(xref, gid)]           # (outline with metrics, outline alone)
                if u == 32:                             # a space with ink is a glyph the PDF calls a space (Word's
                    if k is None or not k[2]:           # Cambria Math maps every digit of a formula to U+0020: old
                        continue                        # 2014 scheme Q31 (c)): unnamed, for the table to name
                    u = 0xFFFD
                yield page.number, round(ox, 2), round(oy, 2), chr(u), span["font"], k, gname


def _named(ch, font):
    """the character a traced glyph stands for, or None when the PDF did not name it"""
    c = dingbat_char(ch, font) or symbol_char(ch, is_symbol_font(font))
    return None if c is None or is_unnamed(c) else c


def _hash(paths):
    h = hashlib.sha1(str(VERSION).encode())
    for p in sorted(paths):
        h.update(p.encode()); h.update(str(os.path.getsize(p)).encode()); h.update(str(int(os.path.getmtime(p))).encode())
    return h.hexdigest()


def build(force=False):
    course, voters = course_sources(), voting_sources()
    stamp = _hash(list(course.values()) + list(voters.values()) + ([BY_HAND] if os.path.exists(BY_HAND) else []))
    if not force and os.path.exists(CACHE):
        cached = json.load(open(CACHE))
        if cached.get("stamp") == stamp:
            return cached
    votes, pending = defaultdict(Counter), defaultdict(list)
    for src, path in list(course.items()) + list(voters.items()):
        for pno, x, y, ch, font, k, gname in traced_glyphs(path):
            c = _named(ch, font)
            if c is not None:
                if k is not None:
                    votes[k[0]][c] += 1
            elif src in course:
                pending[src].append((pno, x, y, font, k, gname))
    named, unresolved = {}, {}
    by_hand = {k: v["c"] for k, v in json.load(open(BY_HAND))["keys"].items()} if os.path.exists(BY_HAND) else {}
    ref = reference_keys() if any(pending.values()) else {}
    shapes = {}
    for src, items in sorted(pending.items()):
        for pno, x, y, font, k, gname in items:
            top = votes[k[0]].most_common(1) if k is not None else []
            if top and top[0][1] >= AGREE * sum(votes[k[0]].values()):
                named.setdefault(src, {})[f"{pno}:{x:.2f}:{y:.2f}"] = top[0][0]
            elif gname:
                named.setdefault(src, {})[f"{pno}:{x:.2f}:{y:.2f}"] = gname
            elif k is not None and k[1] in ref:
                named.setdefault(src, {})[f"{pno}:{x:.2f}:{y:.2f}"] = ref[k[1]]
            elif k is not None and (shape := shapes.setdefault((font, k[1]), _shape_match(font, k[2], k[3]))):
                named.setdefault(src, {})[f"{pno}:{x:.2f}:{y:.2f}"] = shape
            elif k is not None and k[1] in by_hand:
                named.setdefault(src, {})[f"{pno}:{x:.2f}:{y:.2f}"] = by_hand[k[1]]
            else:
                unresolved.setdefault(src, []).append([pno, x, y, font, k[1] if k is not None else None])
    table = {"version": VERSION, "stamp": stamp, "named": named, "unresolved": unresolved,
             "stats": {src: {"unnamed": len(items), "named": len(named.get(src, {})), "unresolved": len(unresolved.get(src, []))}
                       for src, items in sorted(pending.items())}}
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    with open(CACHE, "w") as fh:
        json.dump(table, fh, ensure_ascii=False, sort_keys=True)
    return table


_table = None


def table():
    """the names table, built (or read) once a process: a run asks for it before its first question, so a rebuild
    (minutes, when a paper or the hand-named glyphs change) never counts against a question's time"""
    return _get()


def _get():
    global _table
    if _table is None:
        _table = build()
    return _table


def names(src):
    """{(page, x, y): character} for the source's unnamed glyphs: the character each was named, U+FFFD where nothing
    could name it (so a glyph the PDF calls a space shows as unnamed, and the coverage check reports it)"""
    t = _get()
    out = {(p, x, y): "\ufffd" for p, x, y, *_ in t["unresolved"].get(src, [])}
    for k, c in t["named"].get(src, {}).items():
        p, x, y = k.split(":")
        out[(int(p), float(x), float(y))] = c
    return out
