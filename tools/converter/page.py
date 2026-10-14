"""A page's raw material, read once and cached: every visible glyph, every drawing, every picture.

  pages(src) -> [Page], cached page by page in courses/<course>/cache/convert/pages/<src>/ and read a page at a time
  (rebuilt when the PDF, the names of its own glyphs or VERSION change)
  kept(kind): a decorator keeping a document's measure on disk beside its pages (profile, text profile, furniture,
  totals), stamped by the code it imports and the files it reads
  by_height(src, page), band(index, rect, pad): a page's items by height, and those in a rectangle's band

Glyphs the text layer does not show (clipped away) are left out, and so are drawings their clips hide.
A glyph is a dict: c (the character: Symbol encodings mapped, unnamed glyphs named by names.py, U+FFFD when nothing
could name it), f (font name), sz (size), b, i (bold, italic: from the font flags, or a name that says so), col (colour
as "#rrggbb", None for black), dir ([cos, sin] of its direction), x, y (origin), bb (box), sq (the span's place in the
content stream), n (the glyph's order on the page).
A drawing: k ("h" or "v" for a straight horizontal or vertical rule or thin box, "shape" otherwise), r (box), fill,
stroke (colours or None), w (line width), items (["l", x0, y0, x1, y1], ["re", x0, y0, x1, y1], ["c", 8 numbers],
["qu", 8 numbers]), sq, dash (1 when its stroke is dashed).
A picture: r (box), xref, digest, px ([width, height] in pixels), sq (where it is painted, as glyphs' and drawings'),
mask (1 when it has transparency).
Coordinates are PDF points rounded to 0.01.
"""
import bisect, functools, gzip, hashlib, json, os, pickle
from collections.abc import Sequence
import pymupdf
from common import COURSE_DIR, pdf_path
from converter import names
from converter.symbols import symbol_char, is_symbol_font, is_unnamed, dingbat_char

VERSION = 9
CACHE_DIR = os.path.join(COURSE_DIR, "cache", "convert", "pages")
RULE = 2.5        # a box thinner than this is a rule
STRAIGHT = 0.6    # a line whose ends differ by less than this in x (or y) is vertical (or horizontal)
FLAG_ITALIC, FLAG_BOLD = 2, 16
NEAR_BLACK = 0x40  # InDesign's rich black (#231f20) is black
DOUBLE = 0.6       # pt: a second copy of a glyph closer than this is a fake bold


def r2(v):
    return round(float(v), 2)


def hexcol(c):
    if c is None:
        return None
    if isinstance(c, (int, float)):
        c = (c, c, c)
    if len(c) == 1:
        c = (c[0], c[0], c[0])
    if len(c) == 4:                                   # CMYK
        k = c[3]; c = tuple((1 - min(1, v + k)) for v in c[:3])
    rgb = tuple(max(0, min(255, round(v * 255))) for v in c[:3])
    return None if max(rgb) <= NEAR_BLACK else "#%02x%02x%02x" % rgb


def _visible(page):
    """the origins (0.1 pt grid) of the characters MuPDF's text layer keeps: it drops text that a clip hides, which the
    trace still reports (a formula left clipped under a sentence in revised 2013, text above the page)"""
    d = page.get_text("rawdict", flags=pymupdf.TEXTFLAGS_RAWDICT | pymupdf.TEXT_PRESERVE_WHITESPACE)
    return {(round(c["origin"][0] * 10), round(c["origin"][1] * 10))
            for b in d["blocks"] for ln in b.get("lines", []) for s in ln["spans"] for c in s["chars"]}


def _glyphs(page, named):
    out, n = [], 0
    seen = _visible(page)
    shown = lambda x, y: any((round(x * 10) + i, round(y * 10) + j) in seen for i in (-1, 0, 1) for j in (-1, 0, 1))
    for span in page.get_texttrace():
        if span.get("type") == 3 or span.get("opacity", 1) == 0:
            continue
        font, flags = span["font"], span.get("flags", 0)
        low = font.lower()
        bold = bool(flags & FLAG_BOLD) or "bold" in low
        italic = bool(flags & FLAG_ITALIC) or "italic" in low or "oblique" in low
        col = hexcol(span.get("color"))
        d = [r2(span["dir"][0]), r2(span["dir"][1])]
        for u, _gid, (ox, oy), bb in span["chars"]:
            if u != 32 and not shown(ox, oy):
                continue
            ch = chr(u)
            c = dingbat_char(ch, font) or symbol_char(ch, is_symbol_font(font))
            if c is None or is_unnamed(c):
                c = named.get((page.number, r2(ox), r2(oy)), "�")
            out.append({"c": c, "f": font, "sz": r2(span["size"]), "b": bold, "i": italic, "col": col, "dir": d,
                        "x": r2(ox), "y": r2(oy), "bb": [r2(v) for v in bb], "sq": span["seqno"], "n": n})
            n += 1
    return _undouble(_settle_case(out))


def _settle_case(glyphs):
    """a glyph named with two letters drawn alike ("Il") takes the small one beside a small letter (on its baseline,
    within half an em), else the capital"""
    for g in glyphs:
        if len(g["c"]) == 2:
            near = [h["c"] for h in glyphs if h is not g and len(h["c"]) == 1 and abs(h["y"] - g["y"]) < 0.5
                    and min(abs(h["bb"][0] - g["bb"][2]), abs(g["bb"][0] - h["bb"][2])) < 0.5 * g["sz"]]
            g["c"] = g["c"][1] if any(c.islower() for c in near) else g["c"][0]
    return glyphs


def _undouble(glyphs):
    """a glyph printed twice a hair apart (a fake bold) is one bold glyph"""
    seen, out = {}, []
    for g in glyphs:
        if g["c"].isspace():
            out.append(g); continue
        key = (g["c"], g["sz"], round(g["y"] / DOUBLE), round(g["x"] / DOUBLE))
        twin = next((seen[k] for k in [key] + [(key[0], key[1], key[2] + dy, key[3] + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)]
                     if k in seen and abs(seen[k]["x"] - g["x"]) < DOUBLE and abs(seen[k]["y"] - g["y"]) < DOUBLE), None)
        if twin is not None:
            twin["b"] = True
            continue
        seen[key] = g
        out.append(g)
    return out


def _item(it):
    op = it[0]
    if op == "l":
        return ["l", r2(it[1].x), r2(it[1].y), r2(it[2].x), r2(it[2].y)]
    if op == "re":
        r = it[1]
        return ["re", r2(r.x0), r2(r.y0), r2(r.x1), r2(r.y1)]
    if op == "c":
        return ["c"] + [r2(v) for p in it[1:5] for v in (p.x, p.y)]
    if op == "qu":
        q = it[1]
        return ["qu"] + [r2(v) for p in (q.ul, q.ur, q.ll, q.lr) for v in (p.x, p.y)]
    return [op]


def _kind(rect, items):
    """'h' or 'v' for a straight rule or a thin box, else 'shape'"""
    for it in items:
        if it[0] == "l":
            if not (abs(it[2] - it[4]) < STRAIGHT or abs(it[1] - it[3]) < STRAIGHT):
                return "shape"
        elif it[0] == "re":
            if not (it[4] - it[2] < RULE or it[3] - it[1] < RULE):
                return "shape"
        else:
            return "shape"
    return "h" if rect.width >= rect.height else "v"


def _shown(d, clips):
    """some of a drawing lies inside every clip it is drawn under (a clip that hides it all hides it)"""
    r = pymupdf.Rect(d["rect"]) + (-0.5, -0.5, 0.5, 0.5)        # a straight line's box has no height or width
    for c in clips:
        r = r & c
        if r.is_empty:
            return False
    pts = [p for it in d["items"] for p in it[1:] if isinstance(p, pymupdf.Point)]
    pts += [q for it in d["items"] if it[0] == "re" for q in (it[1].tl, it[1].br)]
    if not pts or r.contains(pymupdf.Rect(d["rect"])):
        return True
    grown = r + (-0.5, -0.5, 0.5, 0.5)
    if any(grown.contains(p) for p in pts):
        return True
    for it in d["items"]:                                     # a line crossing the clip with both ends outside it
        if it[0] == "l":
            a, b = it[1], it[2]
            for t in (0.25, 0.5, 0.75):
                if grown.contains(pymupdf.Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)):
                    return True
    return False


def _drawings(page):
    out = []
    stack = []
    shown = []
    for d in page.get_drawings(extended=True):
        lv = d.get("level", 0)                                # a clip or group at level L governs what is drawn
        if d.get("type") in ("clip", "group"):                # below it, until the next one at level L or above
            stack = (stack + [None] * lv)[:lv] + [pymupdf.Rect(d["scissor"]) if d.get("type") == "clip" else None]
            continue
        stack = stack[:lv]
        if _shown(d, [c for c in stack if c is not None]):
            shown.append(d)
    for d in shown:
        fill, stroke = d.get("fill"), d.get("color")
        if fill is not None and hexcol(fill) == "#ffffff" and stroke is None:
            continue                                   # a white box (paints out, adds nothing)
        items = [_item(it) for it in d["items"]]
        r = d["rect"]
        dashed = stroke is not None and (d.get("dashes") or "[]").split("]")[0].strip("[ ")   # ("[ 4.8 1.9 ] 0")
        out.append({"k": _kind(r, items), "r": [r2(r.x0), r2(r.y0), r2(r.x1), r2(r.y1)],
                    "fill": None if fill is None else (hexcol(fill) or "#000000"),
                    "stroke": None if stroke is None else (hexcol(stroke) or "#000000"),
                    "w": r2(d.get("width") or 0), "items": items, "sq": d.get("seqno", 0), **({"dash": 1} if dashed else {})})
    return out


def _pictures(page):
    painted = {}                                          # when each is painted: by its box, in painting order
    for k, (kind, r) in enumerate(page.get_bboxlog()):
        if kind == "fill-image":
            painted.setdefault(tuple(round(v) for v in r), []).append(k)
    out = []
    for im in page.get_image_info(xrefs=True, hashes=True):
        b = im["bbox"]
        dg = im.get("digest")
        seen = painted.get(tuple(round(v) for v in b))
        sq = seen.pop(0) if seen else None
        out.append({"r": [r2(v) for v in b], "xref": im.get("xref", 0),
                    "digest": dg.hex() if isinstance(dg, (bytes, bytearray)) else (dg or ""),
                    "px": [im.get("width", 0), im.get("height", 0)],
                    **({"sq": sq} if sq is not None else {}), **({"mask": 1} if im.get("has-mask") else {})})
    return out


_stamps = {}


def _stamp(src):
    """what a document's pages are made from: the PDF (size and time), this module's VERSION and the names table's
    names for this document's glyphs (a name added for another document leaves its pages alone)"""
    if src not in _stamps:
        path = pdf_path(src)
        h = hashlib.sha1(f"{VERSION}:{os.path.getsize(path)}:{int(os.path.getmtime(path))}".encode())
        h.update(json.dumps(sorted((list(k), c) for k, c in names.names(src).items()), ensure_ascii=False).encode())
        _stamps[src] = h.hexdigest()
    return _stamps[src]


_mem = {}


class Pages(Sequence):
    """a document's pages, each read from its own cache file the first time it is asked for (a question needs two or
    three pages of its document; the measures that need them all are kept on disk)"""

    def __init__(self, folder, n):
        self._folder, self._n, self._got = folder, n, {}

    def __len__(self):
        return self._n

    def __getitem__(self, i):
        if isinstance(i, slice):
            return [self[j] for j in range(*i.indices(self._n))]
        if i < 0:
            i += self._n
        if not 0 <= i < self._n:
            raise IndexError(i)
        if i not in self._got:
            with gzip.open(os.path.join(self._folder, f"{i}.pkl.gz"), "rb") as fh:
                self._got[i] = pickle.load(fh)
        return self._got[i]


def _write(path, data):
    """bytes written whole or not at all (another process may be reading)"""
    tmp = f"{path}.{os.getpid()}"
    with open(tmp, "wb") as fh:
        fh.write(data)
    os.replace(tmp, path)


def pages(src):
    """the source's pages: [{"w", "h", "glyphs", "drawings", "pictures"}], cached page by page in
    CACHE_DIR/<src>/<page>.pkl.gz under a meta.json holding their stamp and number"""
    if src in _mem:
        return _mem[src]
    stamp, folder = _stamp(src), os.path.join(CACHE_DIR, src)
    try:
        with open(os.path.join(folder, "meta.json")) as fh:
            meta = json.load(fh)
        if meta["stamp"] == stamp:
            _mem[src] = Pages(folder, meta["pages"])
            return _mem[src]
    except (OSError, ValueError, KeyError):               # (none yet, or cut short: made again)
        pass
    named = names.names(src)
    out = []
    for page in pymupdf.open(pdf_path(src)):
        out.append({"w": r2(page.rect.width), "h": r2(page.rect.height), "glyphs": _glyphs(page, named),
                    "drawings": _drawings(page), "pictures": _pictures(page)})
    out = json.loads(json.dumps(out, ensure_ascii=False))     # (plain lists and dicts throughout, as when read back)
    os.makedirs(folder, exist_ok=True)
    for i, pg in enumerate(out):
        _write(os.path.join(folder, f"{i}.pkl.gz"), gzip.compress(pickle.dumps(pg, protocol=5), 1, mtime=0))
    _write(os.path.join(folder, "meta.json"), json.dumps({"stamp": stamp, "pages": len(out)}).encode())
    _mem[src] = out
    return out


_heights = {}


def by_height(src, page):
    """a page's glyphs and drawings by the height of their centres, made once a process: ([centre y], [(centre y,
    index, item)]) for each (a region, a label's box, takes the items in its band, not every item of the page)"""
    if (src, page) not in _heights:
        pg = pages(src)[page]
        out = []
        for items, box in ((pg["glyphs"], "bb"), (pg["drawings"], "r")):
            placed = sorted((((it[box][1] + it[box][3]) / 2, k, it) for k, it in enumerate(items)), key=lambda t: (t[0], t[1]))
            out.append(([t[0] for t in placed], placed))
        _heights[(src, page)] = out
    return _heights[(src, page)]


def band(index, rect, pad):
    """the items whose centres can lie in rect (grown by pad) from by_height's index, in page order: [(index, item)]"""
    ys, placed = index
    lo, hi = bisect.bisect_left(ys, rect[1] - pad - 1e-6), bisect.bisect_right(ys, rect[3] + pad + 1e-6)
    return sorted(((k, it) for _, k, it in placed[lo:hi]), key=lambda t: t[0])


def kept(kind):
    """a document's measure (its profile, text profile, furniture: seconds each, wanted by every stage's process)
    kept in memory and on disk beside its pages, made again when its pages, the code that makes it (store.module_stamp:
    the module and what it imports) or the files it reads (the document's words and index) change"""
    def wrap(fn):
        mem = {}
        @functools.wraps(fn)
        def get(src):
            if src in mem:
                return mem[src]
            from common import CACHE_DIR as WORDS_DIR, INDEX_DIR
            from converter.store import module_stamp
            inputs = [os.path.join(WORDS_DIR, src + ".json"), os.path.join(INDEX_DIR, src + ".json")]
            stamp = _stamp(src) + module_stamp(fn.__code__.co_filename) + \
                ":".join(str(int(os.path.getmtime(p))) if os.path.exists(p) else "-" for p in inputs)
            path = os.path.join(CACHE_DIR, f"{src}.{kind}.pkl.gz")
            try:
                with gzip.open(path, "rb") as fh:
                    have, data = pickle.load(fh)
                if have == stamp:
                    mem[src] = data
                    return data
            except (OSError, EOFError, pickle.UnpicklingError, ValueError):
                pass
            data = fn(src)
            os.makedirs(CACHE_DIR, exist_ok=True)
            tmp = f"{path}.{os.getpid()}"
            with gzip.GzipFile(tmp, "wb", mtime=0) as fh:
                pickle.dump((stamp, data), fh)
            os.replace(tmp, path)                          # (whole or not at all: stages may run side by side)
            mem[src] = data
            return data
        return get
    return wrap
