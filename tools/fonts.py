"""Extract the fonts embedded in a PDF as web fonts, so SVG text exported from it renders with the original glyphs.

- PDF-embedded TrueType subsets lack the tables browsers insist on (OS/2, name, post) and only carry a Mac/symbol
  cmap, so a Unicode cmap is rebuilt: glyph ids come from the page text trace, attributed to the right subset by
  matching glyph positions against MuPDF's SVG output (which names the subset of every run).
- Glyphs the PDF cannot name (U+FFFD in the text layer) are reachable through private-use code points; the SVG text
  is rewritten to use them (fix_unnamed_glyphs).
- Bare CFF fonts are wrapped into OTF; fonts that are not embedded at all (Arial, Times, Courier) map to the
  metric-compatible Liberation faces (install_std_fonts).
- The subsets of one face found across all PDFs are merged into a single web font (merge_faces), so every crop of a
  face shares one file and text edited later can use any glyph the corpus has; unnamed glyphs get stable private-use
  code points there and the per-source entries carry the remap applied when the SVGs are written (rewrite_svg_fonts).

build_fonts(pdf_path, tag, out_dir) -> {pdf font name: {"family": css id, "file": filename, "fallback": generic},
                                        "_aliases": {other name: [pdf font names]}, "_pages": {page: [pdf font names]}}
merge_faces({source: build_fonts result}, out_dir) rewrites those entries to {"family", "file", "fallback", "pua"?}
"""
import copy, hashlib, os, re
from io import BytesIO
import pymupdf
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import ttProgram
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import RecordingPen, DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.misc.psCharStrings import T2CharString
from fontTools.misc.roundTools import otRound
from fontTools.cffLib.specializer import programToCommands, commandsToProgram
from fontTools.agl import toUnicode

PUA = 0xE000                                   # private-use code points for unnamed glyphs
PUA_END = 0xF8FF
SERIF = ("Times", "Imprint", "Goudy", "Rotis", "Georgia", "Book", "Garamond", "Cambria")
# metric-compatible stand-ins for the standard fonts that PDFs leave non-embedded (Arial/Helvetica, Times, Courier)
STD_DIRS = ["/usr/share/fonts/liberation", "/usr/share/fonts/TTF", "/usr/share/fonts/truetype/liberation"]
STD_FACES = {"f_std_sans": "LiberationSans", "f_std_serif": "LiberationSerif", "f_std_mono": "LiberationMono"}
PDF_TEXT_FACES = ["DejaVuSans", "DejaVuSans-Bold"]
STD_STYLES = [("Regular", "normal", "normal"), ("Bold", "bold", "normal"), ("Italic", "normal", "italic"), ("BoldItalic", "bold", "italic")]


def std_family_for(name):
    low = name.lower()
    if "courier" in low or "mono" in low:
        return "f_std_mono"
    if any(k in low for k in ("times", "symbol", "georgia", "book", "garamond", "cambria", "imprint", "goudy")):
        return "f_std_serif"
    return "f_std_sans"


def install_std_fonts(out_dir):
    """copy the Liberation faces into out_dir/std; returns {family: [{file, weight, style}]} (empty if unavailable)"""
    found = {}
    for fam, base in STD_FACES.items():
        faces = []
        for suffix, weight, style in STD_STYLES:
            for d in STD_DIRS:
                src = os.path.join(d, f"{base}-{suffix}.ttf")
                if os.path.exists(src):
                    os.makedirs(os.path.join(out_dir, "std"), exist_ok=True)
                    import shutil; shutil.copy(src, os.path.join(out_dir, "std", os.path.basename(src)))
                    faces.append({"file": "std/" + os.path.basename(src), "weight": weight, "style": style}); break
        if faces:
            found[fam] = faces
    # DejaVu Sans for the text the PDF export writes itself (cover, "given" results): Liberation lacks the
    # superscript minus and some Greek letters that appear in those results; not referenced from fonts.css
    for base in PDF_TEXT_FACES:
        for d in STD_DIRS:
            src = os.path.join(d, base + ".ttf")
            if os.path.exists(src):
                os.makedirs(os.path.join(out_dir, "std"), exist_ok=True)
                import shutil; shutil.copy(src, os.path.join(out_dir, "std", base + ".ttf")); break
    return found


def family_id(tag, name):
    return "f_" + re.sub(r"[^A-Za-z0-9_-]", "_", f"{tag}_{name}")


def fallback_for(name):
    return "serif" if any(k in name for k in SERIF) else "sans-serif"


_TEXT = re.compile(r'<text[^>]*?transform="matrix\(([^)]*)\)"[^>]*?font-family="([^"]+)"[^>]*>(.*?)</text>', re.S)
_TSPAN = re.compile(r'<tspan y="([-\d.]+)" x="([^"]*)">(.*?)</tspan>', re.S)


def unicode_maps(doc):
    """{subset font name: {unicode: glyph id}}.
    MuPDF's SVG output names the exact subset used by each text run (with per-glyph positions) while the text trace
    gives glyph ids but only the face name; matching glyph origins between the two attributes every glyph id to its subset."""
    maps = {}
    for page in doc:
        pmaps = maps.setdefault(page.number, {})
        svg = page.get_svg_image(text_as_path=False)
        pos = {}
        for m in _TEXT.finditer(svg):
            a, b, c, d, e, f = [float(v) for v in m.group(1).split()]
            fam = m.group(2)
            for t in _TSPAN.finditer(m.group(3)):
                y0 = float(t.group(1))
                xs = [float(v) for v in t.group(2).split()]
                txt = unescape(t.group(3))
                for ch, x0 in zip(txt, xs):
                    pos[pos_key(a * x0 + c * y0 + e, b * x0 + d * y0 + f, ch)] = fam
        for span in page.get_texttrace():
            for ch in span["chars"]:
                uni, gid, (ox, oy) = ch[0], ch[1], ch[2]
                if uni <= 31 or gid <= 0:
                    continue
                fam = pos_find(pos, ox, oy, chr(uni))
                if fam is None:
                    continue
                m = pmaps.setdefault(fam, {})
                m.setdefault(uni, gid)
                if uni == 0xFFFD:            # glyph the PDF cannot name: reachable through a private-use code point
                    m.setdefault(PUA + gid, gid)
    return maps


GRID = 4   # positions are matched on a quarter-point grid, searching the neighbouring cells

def pos_key(x, y, ch):
    return (round(x * GRID), round(y * GRID), ch)

def pos_find(pos, x, y, ch):
    kx, ky = round(x * GRID), round(y * GRID)
    for dx in (0, -1, 1):
        for dy in (0, -1, 1):
            v = pos.get((kx + dx, ky + dy, ch))
            if v is not None:
                return v
    return None


def unescape(t):
    return re.sub(r"&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);",
                  lambda e: chr(int(e.group(1)[2:], 16)) if e.group(1).startswith("#x") else chr(int(e.group(1)[1:])) if e.group(1).startswith("#")
                  else {"amp": "&", "lt": "<", "gt": ">", "quot": '"', "apos": "'"}[e.group(1)], t)


def escape(txt):
    """SVG text content; private-use characters are written as references so the file stays readable"""
    return "".join(f"&#x{ord(c):x};" if PUA <= ord(c) <= PUA_END else c.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                   for c in txt)


def fix_unnamed_glyphs(svg, page, origin=(0, 0)):
    """replace U+FFFD glyphs in an SVG text run by the private-use code point of their glyph id (looked up by position)"""
    if "&#xfffd;" not in svg and "\ufffd" not in svg:
        return svg
    gids = {}
    for span in page.get_texttrace():
        for ch in span["chars"]:
            if ch[0] == 0xFFFD:
                gids[pos_key(ch[2][0], ch[2][1], "")] = ch[1]
    def fix_text(m):
        a, b, c, d, e, f = [float(v) for v in m.group(1).split()]
        def fix_span(t):
            y0 = float(t.group(1)); xs = [float(v) for v in t.group(2).split()]
            txt = list(unescape(t.group(3))); changed = False
            for i, (ch, x0) in enumerate(zip(txt, xs)):
                if ch == "\ufffd":
                    gid = pos_find(gids, a * x0 + c * y0 + e + origin[0], b * x0 + d * y0 + f + origin[1], "")
                    if gid is not None:
                        txt[i] = chr(PUA + gid); changed = True
            if not changed:
                return t.group(0)
            return f'<tspan y="{t.group(1)}" x="{t.group(2)}">{escape("".join(txt))}</tspan>'
        return m.group(0)[:m.start(3) - m.start(0)] + _TSPAN.sub(fix_span, m.group(3)) + "</text>"
    return _TEXT.sub(fix_text, svg)


def cmap_from_mac(t):
    """unicode -> glyph name from a (1,0) Mac Roman cmap subtable"""
    out = {}
    for sub in t["cmap"].tables if "cmap" in t else []:
        if (sub.platformID, sub.platEncID) == (1, 0):
            for code, g in sub.cmap.items():
                try:
                    out.setdefault(ord(bytes([code]).decode("mac_roman")), g)
                except Exception:
                    pass
        elif (sub.platformID, sub.platEncID) == (3, 0):   # symbol cmap: codes F020-F0FF are cp1252 bytes
            for code, g in sub.cmap.items():
                try:
                    out.setdefault(ord(bytes([code & 0xFF]).decode("cp1252")), g)
                except Exception:
                    pass
    return out


def internal_names(buf, fext):
    """every name the font program carries (family, full, PostScript); MuPDF names SVG runs by one of these"""
    out = []
    try:
        if fext == "ttf":
            t = TTFont(BytesIO(buf))
            if "name" in t:
                out = [t["name"].getDebugName(i) for i in (1, 4, 6)]
        elif fext == "cff":
            tbl = newTable("CFF "); tbl.decompile(buf, None)
            out = list(tbl.cff.fontNames)
    except Exception:
        pass
    return [n for n in dict.fromkeys(out) if n]


def repair_ttf(buf, name, umap):
    """-> (font data, traced code points). The Unicode cmap is the text trace plus, when at least three traced glyphs
    confirm it, the subset's Mac Roman table; many exporters write a meaningless one (codes assigned to glyphs in
    order of use), which the trace rarely overlaps."""
    t = TTFont(BytesIO(buf))
    n = t["maxp"].numGlyphs
    try:
        order = t.getGlyphOrder()
    except Exception:
        order = None
    if not order or len(order) != n:
        order = [f"g{i}" for i in range(n)]
        t.setGlyphOrder(order)
    fb = FontBuilder(font=t)
    traced = {u: order[g] for u, g in umap.items() if g < n}
    mac = cmap_from_mac(t)
    shared = [u for u in traced if u in mac]
    agree = sum(1 for u in shared if mac[u] == traced[u])
    if traced and (len(shared) < 3 or agree < 0.8 * len(shared)):
        cmap = traced
    else:
        cmap = dict(mac); cmap.update(traced)
    if not cmap:
        raise ValueError("no unicode mapping")
    fb.setupCharacterMap(cmap)
    if "OS/2" not in t:
        fb.setupOS2()
    if "name" not in t:
        fb.setupNameTable({"familyName": name, "styleName": "Regular"})
    if "post" not in t:
        fb.setupPost()
    out = BytesIO(); t.save(out); return out.getvalue(), sorted(traced)


def cff_to_otf(buf, name, umap):
    """-> (font data, code points): glyph names (AGL) are as authoritative as the trace, so all of them"""
    tbl = newTable("CFF "); tbl.decompile(buf, None)
    f = tbl.cff[0]; order = list(f.charset)
    fb = FontBuilder(1000, isTTF=False); fb.setupGlyphOrder(order); fb.font["CFF "] = tbl
    widths = {}
    for g in order:
        cs = f.CharStrings[g]
        try:
            cs.draw(RecordingPen()); w = cs.width
        except Exception:
            w = None
        widths[g] = (int(w) if w is not None else 500, 0)
    fb.setupHorizontalMetrics(widths)
    cmap = {}
    for g in order:                       # glyph names (AGL) first, then the text trace for anything unnamed
        u = toUnicode(g)
        if len(u) == 1:
            cmap.setdefault(ord(u), g)
    for u, gid in umap.items():
        if gid < len(order):
            cmap.setdefault(u, order[gid])
    fb.setupCharacterMap(cmap)
    fb.setupHorizontalHeader(ascent=850, descent=-250)
    fb.setupNameTable({"familyName": name, "styleName": "Regular"})
    fb.setupOS2(); fb.setupPost()
    out = BytesIO(); fb.save(out); return out.getvalue(), sorted(cmap)


def build_fonts(pdf_path, tag, out_dir):
    """returns {BaseFont name: info, ..., "_aliases": {other name: [BaseFont names]}, "_pages": {page: [BaseFont names]},
    "_traced": {BaseFont name: [code points the text trace vouches for]}} (merge_faces consumes and drops "_traced")"""
    os.makedirs(out_dir, exist_ok=True)
    doc = pymupdf.open(pdf_path)
    umaps = unicode_maps(doc)                       # {page: {svg family: {unicode: gid}}}
    pages, xrefs = {}, {}
    for page in doc:
        names = []
        for xref, ext, typ, name, *_ in page.get_fonts():
            names.append(name); xrefs.setdefault(name, xref)
        pages[page.number] = names
    result, aliases, traced = {}, {}, {}
    for name, xref in xrefs.items():
        try:
            _, fext, _, buf = doc.extract_font(xref)
            if fext == "n/a" or not buf:               # not embedded: use the metric-compatible stand-in
                result[name] = {"family": std_family_for(name), "file": None, "std": True, "fallback": fallback_for(name)}
                continue
            names = [name, name.split("+", 1)[-1]] + internal_names(buf, fext)
            umap = {}
            for pno, pnames in pages.items():       # glyph ids only from pages this font object is used on
                if name in pnames:
                    for n in names:
                        for u, g in umaps.get(pno, {}).get(n, {}).items():
                            umap.setdefault(u, g)
            if fext == "ttf":
                (data, codes), fext = repair_ttf(buf, name, umap), "ttf"
            elif fext == "cff":
                (data, codes), fext = cff_to_otf(buf, name, umap), "otf"
            elif fext == "otf":
                data, codes = buf, None
            else:
                continue
            fid = family_id(tag, name)
            fn = f"{fid}.{fext}"
            open(os.path.join(out_dir, fn), "wb").write(data)
            result[name] = {"family": fid, "file": fn, "fallback": fallback_for(name)}
            if codes is not None:
                traced[name] = codes
            for n in names[1:]:
                aliases.setdefault(n, []).append(name)
        except Exception as ex:
            result[name] = {"family": None, "file": None, "fallback": fallback_for(name), "error": str(ex)[:80]}
    result["_aliases"] = aliases
    result["_pages"] = {str(k): v for k, v in pages.items()}
    result["_traced"] = traced
    return result


# ---------------------------------------------------------------- merging the subsets of a face into one web font
HINT_TABLES = ("cvt ", "fpgm", "prep")
GENERIC_FACE = re.compile(r"^(CIDFont\+)?F\d+$")


def face_of(name):
    """BaseFont name without the random 'ABCDEF+' subset prefix"""
    return re.sub(r"^[A-Z]{6}\+", "", name)


def face_id(name, font):
    face = face_of(name)
    if GENERIC_FACE.match(face):          # exporters that call every font F1, F2…: the glyph count tells the faces apart
        face += f"_{font['maxp'].numGlyphs}"
    return "f_" + re.sub(r"[^A-Za-z0-9_-]", "_", face)


def glyph_key(outline, adv, lsb):
    """identity of a glyph as rendered: its flattened outline (font units) and metrics; two subsets of the same font
    give identical keys, another version of the face usually does not"""
    return hashlib.blake2b(repr((outline, adv, lsb)).encode(), digest_size=8).hexdigest()


def split_cmap(cmap, traced, key_of):
    """the subset's cmap as ({unicode: glyph key} the trace vouches for, {unicode: key} bonus entries from the font's
    own tables, [(private-use code, key)]). Private-use codes are PUA+gid of this subset (or symbol-font codes) and
    only mean something within it; U+FFFD itself is the trace's 'unnamed' marker."""
    auth, bonus, pua = {}, {}, []
    for u, name in cmap.items():
        k = key_of(name)
        if PUA <= u <= PUA_END:
            pua.append((u, k))
        elif u != 0xFFFD:
            (auth if traced is None or u in traced else bonus)[u] = k
    return auth, bonus, pua


def strip_instructions(g):
    """drop a TrueType glyph's hinting program (fontTools expects simple glyphs to carry one, so leave it empty)"""
    if hasattr(g, "program"):
        if g.isComposite():
            del g.program
        else:
            g.program = ttProgram.Program(); g.program.fromBytecode(b"")


def extract_tt(font, traced):
    """glyph records of a TrueType subset; composites keep their structure, components are recorded recursively"""
    glyf, hmtx, gs = font["glyf"], font["hmtx"], font.getGlyphSet()
    keys, recs = {}, {}
    def record(name):
        g = glyf[name]
        comps = [visit(c.glyphName) for c in g.components] if g.isComposite() else []
        adv, lsb = hmtx[name]
        pen = DecomposingRecordingPen(gs); gs[name].draw(pen)
        return glyph_key(pen.value, adv, lsb), {"adv": adv, "lsb": lsb, "glyph": copy.deepcopy(g), "comps": comps}
    def visit(name):
        if name not in keys:
            keys[name], rec = record(name)
            recs.setdefault(keys[name], rec)
        return keys[name]
    auth, bonus, pua = split_cmap(font.getBestCmap() or {}, traced, visit)
    hints = tuple(font.getTableData(t) if t in font else None for t in HINT_TABLES)
    return {"ext": "ttf", "upem": font["head"].unitsPerEm, "fm": None, "auth": auth, "bonus": bonus, "pua": pua, "recs": recs,
            "notdef": record(font.getGlyphOrder()[0])[1], "hints": hints if any(hints) else None, "font": font}


def extract_cff(font, traced):
    """glyph records of a CFF subset: desubroutinised charstrings without their width operand (every subset encodes
    widths against its own nominalWidthX; the merged font uses 0, so the real width is put back when writing)"""
    cff = font["CFF "].cff; cff.desubroutinize(); td = cff[0]
    gs = font.getGlyphSet()
    keys, recs = {}, {}
    def record(name):
        cs = td.CharStrings[name]
        pen = DecomposingRecordingPen(gs); gs[name].draw(pen)
        w = int(cs.width) if float(cs.width).is_integer() else cs.width
        bp = BoundsPen(None); pen.replay(bp)
        cmds = programToCommands(cs.program)
        if cmds and cmds[0][0] == "" and len(cmds[0][1]) == 1:
            cmds = cmds[1:]
        if cmds and cmds[-1][0] == "endchar" and len(cmds[-1][1]) >= 4:      # seac: names standard glyphs, so flatten it
            tpen = T2CharStringPen(None, None, roundTolerance=0); pen.replay(tpen)
            prog = tpen.getCharString().program
        else:
            prog = commandsToProgram(cmds)
        return glyph_key(pen.value, w, 0), {"adv": otRound(w), "lsb": otRound(bp.bounds[0]) if bp.bounds else 0, "w": w, "prog": prog}
    def visit(name):
        if name not in keys:
            keys[name], rec = record(name)
            recs.setdefault(keys[name], rec)
        return keys[name]
    auth, bonus, pua = split_cmap(font.getBestCmap() or {}, traced, visit)
    fm = tuple(getattr(td, "FontMatrix", None) or (0.001, 0, 0, 0.001, 0, 0))
    return {"ext": "otf", "upem": font["head"].unitsPerEm, "fm": fm, "auth": auth, "bonus": bonus, "pua": pua, "recs": recs,
            "notdef": record(font.getGlyphOrder()[0])[1], "hints": None, "font": font}


def assign_pua(var):
    """stable private-use code points for the unnamed glyphs of a merged face -> {(source, font name): {old: new}}.
    A glyph the trace could name elsewhere gets that code point; otherwise its first code point is kept if free."""
    cmap, code_of, remap = var["cmap"], {}, {}
    for u in sorted(var["auth"]):
        code_of.setdefault(cmap[u], u)
    free = (c for c in range(PUA, PUA_END + 1) if c not in cmap)
    for src, name, old, k in var["pua"]:
        new = code_of.get(k)
        if new is None:
            new = old if old not in cmap else next(free)
            cmap[new] = k; code_of[k] = new
        if new != old:
            remap.setdefault((src, name), {})[old] = new
    return remap


def copy_table(dst, src, tag):
    if tag in src:
        t = newTable(tag); t.decompile(src.getTableData(tag), src); dst[tag] = t


def write_merged(var, family, path):
    """build the merged font of one variant from its glyph records"""
    f0 = var["font"]
    names = {}
    for u, k in sorted(var["cmap"].items()):
        names.setdefault(k, f"uni{u:04X}" if u <= 0xFFFF else f"u{u:X}")
    for i, k in enumerate(var["glyphs"]):
        names.setdefault(k, f"g{i}")
    glyphs = {".notdef": var["notdef"], **{names[k]: rec for k, rec in var["glyphs"].items()}}
    order = list(glyphs)
    fb = FontBuilder(var["upem"], isTTF=var["ext"] == "ttf")
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({u: names[k] for u, k in var["cmap"].items()})
    if var["ext"] == "ttf":
        for rec in glyphs.values():
            if rec["glyph"].isComposite():
                for comp, k in zip(rec["glyph"].components, rec["comps"]):
                    comp.glyphName = names[k]
        fb.setupGlyf({n: rec["glyph"] for n, rec in glyphs.items()})
        hf = var.get("hint_font")
        for tag in HINT_TABLES + ("gasp",):
            copy_table(fb.font, hf if hf is not None else f0, tag)
    else:
        css = {n: T2CharString(program=([rec["w"]] if rec["w"] else []) + list(rec["prog"])) for n, rec in glyphs.items()}
        fb.setupCFF(family, {"FullName": family, "FamilyName": family, "FontMatrix": list(var["fm"])}, css,
                    {"nominalWidthX": 0, "defaultWidthX": 0})
    fb.setupHorizontalMetrics({n: (rec["adv"], rec["lsb"]) for n, rec in glyphs.items()})
    h0 = f0["hhea"]
    fb.setupHorizontalHeader(ascent=h0.ascent, descent=h0.descent, lineGap=h0.lineGap)
    head, head0 = fb.font["head"], f0["head"]
    head.flags, head.macStyle, head.lowestRecPPEM, head.fontRevision = head0.flags, head0.macStyle, head0.lowestRecPPEM, head0.fontRevision
    weight, style = face_style(family)
    fb.setupNameTable({"familyName": family, "styleName": " ".join(s for s in (weight.title() if weight != "normal" else "", style.title() if style != "normal" else "") if s) or "Regular"})
    os2 = f0["OS/2"] if "OS/2" in f0 else None
    values = {k: getattr(os2, k) for k in ("version", "usWeightClass", "usWidthClass", "fsType", "fsSelection", "sTypoAscender", "sTypoDescender",
                                           "sTypoLineGap", "usWinAscent", "usWinDescent", "sxHeight", "sCapHeight") if os2 is not None and hasattr(os2, k)}
    if values.get("version", 4) < 4:
        values["fsSelection"] = values.get("fsSelection", 0) & 0x7F     # bits 7-9 only exist from version 4
    fb.setupOS2(**values)
    fb.setupPost()
    fb.save(path)


def merge_faces(maps, out_dir):
    """merge the per-source subsets (files named in `maps`, {source: build_fonts result}) into one web font per face,
    rewriting the entries in place to point at it and deleting the subset files. Subsets whose shared glyphs disagree
    with the face built so far (another version of the font) go to a numbered variant f_<Face>_2, … Returns stats."""
    items, skipped = [], []
    for src, m in maps.items():
        if src.startswith("_"):
            continue
        traced = m.pop("_traced", {})
        for name, v in m.items():
            if name.startswith("_") or not v.get("file"):
                continue
            try:
                font = TTFont(BytesIO(open(os.path.join(out_dir, v["file"]), "rb").read()))
                codes = traced.get(name)
                sub = (extract_cff if v["file"].endswith(".otf") else extract_tt)(font, set(codes) if codes is not None else None)
                items.append((face_id(name, font), -len(sub["auth"]), src, name, sub))
            except Exception as ex:
                skipped.append((src, name, str(ex)[:80]))
    items.sort(key=lambda it: it[:4])       # richest subset first: it anchors the face the others are compared with
    groups = {}
    for fid, _, src, name, sub in items:
        variants = groups.setdefault(fid, [])
        for var in variants:
            if (var["ext"], var["upem"], var["fm"]) == (sub["ext"], sub["upem"], sub["fm"]) and \
                    all(var["cmap"].get(u, k) == k for u, k in sub["auth"].items() if u in var["auth"]):
                break
        else:
            var = {"ext": sub["ext"], "upem": sub["upem"], "fm": sub["fm"], "cmap": {}, "auth": set(), "glyphs": {}, "pua": [],
                   "members": [], "notdef": sub["notdef"], "font": sub["font"], "hints": None}
            variants.append(var)
        # glyph instructions only make sense with the cvt/fpgm/prep they were written for: keep them when this subset
        # carries the same tables as the face, drop them otherwise (unhinted outlines are identical)
        keep = sub["hints"] is not None and var["hints"] in (None, sub["hints"])
        if sub["hints"] is not None and var["hints"] is None:
            var["hints"], var["hint_font"] = sub["hints"], sub["font"]
        for k, rec in sub["recs"].items():
            if k not in var["glyphs"]:
                if not keep and "glyph" in rec:
                    strip_instructions(rec["glyph"])
                var["glyphs"][k] = rec
        for u, k in sub["auth"].items():    # traced entries are authoritative and override the font's own tables
            var["cmap"][u] = k; var["auth"].add(u)
        for u, k in sub["bonus"].items():
            var["cmap"].setdefault(u, k)
        var["pua"].extend((src, name, u, k) for u, k in sub["pua"])
        var["members"].append((src, name))
        sub.clear()                         # release the subset's font and records (the face keeps what it needs)
    written, failed, split, used = 0, [], {}, set(groups)
    for fid, variants in groups.items():
        if len(variants) > 1:
            split[fid] = [len(v["members"]) for v in variants]
        for i, var in enumerate(variants):
            family, n = fid, i + 1
            while i > 0 and (family == fid or family in used):     # f_<Face>_2 could be another face's own id
                family = f"{fid}_{n}"; n += 1
            used.add(family)
            fn = f"{family}.{var['ext']}"
            remap = assign_pua(var)
            try:
                write_merged(var, family, os.path.join(out_dir, fn))
            except Exception as ex:
                failed.append((family, str(ex)[:80])); continue
            written += 1
            for src, name in var["members"]:
                v = maps[src][name]
                os.remove(os.path.join(out_dir, v["file"]))
                v["family"], v["file"] = family, fn
                v.pop("pua", None)
                if remap.get((src, name)):
                    v["pua"] = {str(old): new for old, new in sorted(remap[(src, name)].items())}
    return {"subsets": len(items), "faces": len(groups), "fonts": written, "split": split, "failed": failed, "skipped": skipped}


def std_css(std, url_prefix="fonts/"):
    return "\n".join(f'@font-face{{font-family:"{fam}";src:url("{url_prefix}{f["file"]}");font-weight:{f["weight"]};font-style:{f["style"]};}}'
                     for fam, faces in std.items() for f in faces)


def face_style(family):
    """(weight, style) declared from the face name so browsers never synthesise bold or oblique"""
    low = family.lower()
    return "bold" if "bold" in low else "normal", "italic" if ("italic" in low or "oblique" in low) else "normal"


def css_for(maps, url_prefix="fonts/"):
    """one @font-face per web font across all sources (merged faces are shared by many entries)"""
    rules, seen = [], set()
    for src, fonts in maps.items():
        if src.startswith("_"):
            continue
        for name, v in fonts.items():
            if name.startswith("_") or not v.get("file") or v["family"] in seen:
                continue
            seen.add(v["family"])
            weight, style = face_style(v["family"])
            rules.append(f'@font-face{{font-family:"{v["family"]}";src:url("{url_prefix}{v["file"]}");font-weight:{weight};font-style:{style};}}')
    return "\n".join(rules)


def resolve_font(name, fonts, page_names=None):
    """the font entry an SVG family name refers to; ambiguous aliases are settled by the fonts present on the page"""
    v = fonts.get(name)
    if v is not None and not name.startswith("_"):
        return v
    cands = fonts.get("_aliases", {}).get(name, [])
    if page_names:
        on_page = [c for c in cands if c in page_names]
        cands = on_page or cands
    return fonts.get(cands[0]) if cands else None


def remap_pua(svg, resolve):
    """apply each font's private-use remap (its unnamed glyphs were renumbered when the face was merged) to the text
    of the runs that use it; `resolve` maps an SVG family name to the font entry"""
    def fix_text(m):
        v = resolve(m.group(2))
        pua = v.get("pua") if v else None
        if not pua:
            return m.group(0)
        table = {int(old): chr(new) for old, new in pua.items()}     # keys are strings once the maps have been through JSON
        def fix_span(t):
            txt = unescape(t.group(3))
            if not any(ord(c) in table for c in txt):
                return t.group(0)
            return f'<tspan y="{t.group(1)}" x="{t.group(2)}">{escape("".join(table.get(ord(c), c) for c in txt))}</tspan>'
        return m.group(0)[:m.start(3) - m.start(0)] + _TSPAN.sub(fix_span, m.group(3)) + "</text>"
    return _TEXT.sub(fix_text, svg)


def rewrite_svg_fonts(svg, fonts, page=None):
    """point the SVG's font-family attributes at the web-font ids (with a generic fallback), remapping private-use
    characters first (while the attributes still carry the PDF font names the remaps are keyed by)"""
    page_names = fonts.get("_pages", {}).get(str(page)) if page is not None else None
    resolve = lambda name: resolve_font(name, fonts, page_names)
    if any(isinstance(v, dict) and v.get("pua") for v in fonts.values()):
        svg = remap_pua(svg, resolve)
    def sub(m):
        v = resolve(m.group(1))
        if v and v.get("family"):
            return f'font-family="{v["family"]}, {v["fallback"]}"'
        return f'font-family="{fallback_for(m.group(1))}"'
    return re.sub(r'font-family="([^"]+)"', sub, svg)
