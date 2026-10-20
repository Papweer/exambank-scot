"""A question as printed (docs/converter.md, "Originals"), for a course whose site shows its questions as printed
(course.json "originals": AH Mathematics, whose formulas and schemes no conversion gets right everywhere).

  frames(q, sp) -> {frame: (orig, files, check)} for every frame of the assembled question (its pieces, its marking
  rows, its scheme's header row): orig, what the frame is drawn from on the site ({"h", "x0"?, "objects"}: the
  frame's ink as printed, an SVG per page region, and its slots at their printed places); files, {name: SVG text};
  check, {"ok", "glyphs": [kept, drawn], "drawings": [kept, drawn], "pictures": [kept, drawn], "slots": [ids not
  found printed], "blank": the characters the page cache reads where its glyphs print nothing (a misread glyph the
  converted frame shows: old 2012 Q13's "dd"), "unknown": ink in the frame's box that is no glyph or drawing the page
  cache knows}

The ink is exactly what the converted frame was made from: the glyphs (as outlines), drawings and pictures the
converter gave the frame (sections.piece_items: furniture and the paper's slots left out; the header row: what its
band holds), and nothing of the frames round it, even where their ink reaches into its box. The page is written as
SVG once (MuPDF, text as outlines) and each frame keeps the elements that print its ink: a glyph by its origin, a
path part by its points' box (its subpaths grouped as page.py groups a path's), a picture by its box. Its slots' printed
glyphs (a scheme's number and marks, an option's letter: printed as text) are taken out too and the slots kept where
they printed, so the site fills them as it fills the converted frame's (a built paper's numbers and labels), in the
house font, on the printed baseline.
"""
import json, os, re
import xml.etree.ElementTree as ET
import pymupdf
from common import pdf_path
from converter import layout
from converter.page import pages, _parts
from converter.drawings import _subpaths_of, _bounds
from converter.sections import piece_items
from converter.geometry import centre_in
from converter.store import Store, module_stamp

PAD = 1.0          # pt round the frame's ink
NEAR = 0.05        # pt: a glyph drawn this close to a page glyph's origin is it
BOLD = 0.7         # pt: a second copy of a glyph this close is a fake bold's (page.DOUBLE), the glyph's
SAME_BOX = 0.3     # pt: a path part with a page drawing's box, each edge this close, is that drawing
SLOT_PAD = 1.5     # pt round a slot's printed box when its glyphs are looked for

SVG_NS, XLINK = "http://www.w3.org/2000/svg", "http://www.w3.org/1999/xlink"
HREF = f"{{{XLINK}}}href"
_REF = re.compile(r'url\(#([^)]+)\)|href="#([^"]+)"')
_ID = re.compile(r'\bid="([^"]+)"')
_TOKEN = re.compile(r"-?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?|[A-Za-z]")


def _matrix(el):
    t = el.get("transform")
    if not t:
        return None
    m = re.fullmatch(r"\s*matrix\(([^)]*)\)\s*", t)
    if not m:
        raise ValueError(f"transform not read: {t}")
    return [float(v) for v in re.split(r"[ ,]+", m.group(1).strip())]


def _times(a, b):
    """the matrix a then b (SVG's matrix(a b c d e f))"""
    if a is None:
        return b
    if b is None:
        return a
    return [b[0] * a[0] + b[2] * a[1], b[1] * a[0] + b[3] * a[1], b[0] * a[2] + b[2] * a[3], b[1] * a[2] + b[3] * a[3],
            b[0] * a[4] + b[2] * a[5] + b[4], b[1] * a[4] + b[3] * a[5] + b[5]]


def _apply(m, x, y):
    return m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]


def _box_of(m, box):
    pts = [_apply(m, x, y) for x in (box[0], box[2]) for y in (box[1], box[3])]
    return (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))


def _round(text, places):
    """a path's or matrix's numbers to so many places (MuPDF writes nine digits), each kept apart from the one before
    it (".5.25" is two numbers: rounded, "0" after "5" would join them)"""
    out, prev = [], ""
    for m in _TOKEN.finditer(text):
        t = m.group()
        if t[0].isalpha():
            out.append(t)
            prev = t
            continue
        v = round(float(t), places)
        s = f"{v:.{places}f}".rstrip("0").rstrip(".") if places else str(int(v))
        s = "0" if s in ("", "-0") else s
        s = s.replace("0.", ".", 1) if s.startswith("0.") else "-" + s[2:] if s.startswith("-0.") else s
        if prev and not prev[0].isalpha() and not (s[0] == "-" or s[0] == "." and "." in prev):
            out.append(" ")
        out.append(s)
        prev = s
    return "".join(out)


class _Page:
    """a page as MuPDF writes it as SVG, its drawn elements (leaves) found with their boxes in page coordinates"""

    def __init__(self, src, page):
        doc = pymupdf.open(pdf_path(src))
        svg = doc[page].get_svg_image(text_as_path=True)
        ET.register_namespace("", SVG_NS)
        ET.register_namespace("xlink", XLINK)
        self.root = ET.fromstring(svg)
        self.defs, self.glyph_box, self.def_text = {}, {}, {}   # (every element with an id, a picture drawn again
        for el in self.root.iter():                             #  by a <use> of the first among them)
            if el.get("id"):
                self.defs[el.get("id")] = el
        self.leaves = []                                  # (element, kind, box, extra)
        self._walk(self.root, None)

    def _glyph(self, gid):
        if gid not in self.glyph_box:
            el = self.defs.get(gid)
            d = el.get("d", "") if el is not None and el.tag == f"{{{SVG_NS}}}path" else ""
            subs = _subpaths_of(d, [1, 0, 0, 1, 0, 0]) if d else None
            items = [it for _, its in subs or [] for it in its]
            self.glyph_box[gid] = _bounds(items) if items else None
        return self.glyph_box[gid]

    def _walk(self, el, m):
        for ch in el:
            tag = ch.tag.split("}")[1]
            if tag in ("defs", "clipPath", "mask", "pattern", "symbol", "title"):
                continue
            mm = _times(_matrix(ch), m) or [1, 0, 0, 1, 0, 0]
            if tag == "g":
                self._walk(ch, mm)
            elif tag == "use":
                ref = (ch.get(HREF) or ch.get("href") or "")[1:]
                box = self._glyph(ref) if ref.startswith("font_") else None
                target = self.defs.get(ref)
                if ref.startswith("font_"):
                    if box is None:                       # (a space: nothing drawn)
                        self.leaves.append((ch, "blank", None, _apply(mm, 0, 0)))
                        continue
                    self.leaves.append((ch, "glyph", _box_of(mm, box), _apply(mm, 0, 0)))
                elif target is not None and target.tag == f"{{{SVG_NS}}}image":   # (a picture painted again)
                    at = _times(_times(_matrix(target), [1, 0, 0, 1, float(ch.get("x", 0)), float(ch.get("y", 0))]), mm)
                    box = (0, 0, float(target.get("width", 0)), float(target.get("height", 0)))
                    self.leaves.append((ch, "image", _box_of(at, box), None))
                else:
                    self.leaves.append((ch, "other", None, None))
            elif tag == "path":
                subs = _subpaths_of(ch.get("d", ""), mm)
                if subs is None:
                    self.leaves.append((ch, "other", None, None))
                    continue
                self.leaves.append((ch, "path", None, subs))
            elif tag == "image":
                w, h = float(ch.get("width", 0)), float(ch.get("height", 0))
                self.leaves.append((ch, "image", _box_of(mm, (0, 0, w, h)), None))
            else:
                self.leaves.append((ch, "other", None, None))


_pages = {}


def _page(src, page):
    if (src, page) not in _pages:
        _pages.clear()                                    # (a question's pages one after another: one kept is enough)
        _pages[(src, page)] = _Page(src, page)
    return _pages[(src, page)]


def _origin(g):
    """where a glyph printed (page.py moves a few to where they are read: a lone extender to its line's baseline)"""
    return g.get("px", g["x"]), g.get("py", g["y"])


def _grid(glyphs):
    out = {}
    for g in glyphs:
        gx, gy = _origin(g)
        out.setdefault((round(gx), round(gy)), []).append(g)
    return out


def _glyph_at(grid, x, y, c):
    """the page glyph drawn at (x, y): its origin there (or a fake bold's second copy beside it)"""
    near = [g for dx in (-1, 0, 1) for dy in (-1, 0, 1) for g in grid.get((round(x) + dx, round(y) + dy), ())]
    off = lambda g: (abs(_origin(g)[0] - x), abs(_origin(g)[1] - y))
    exact = [g for g in near if max(off(g)) <= NEAR]
    if exact:
        return min(exact, key=lambda g: (g["c"] != c, sum(off(g))))
    bold = [g for g in near if g["c"] == c and max(off(g)) <= BOLD]
    return min(bold, key=lambda g: sum(off(g))) if bold else None


class _Boxes:
    """boxes found by where they lie (a page of a figure holds 100,000 drawings): on a grid of CELL pt squares"""
    CELL = 50.0

    def __init__(self, boxes):
        self.boxes, self.cells = boxes, {}
        for i, r in enumerate(boxes):
            for cx in range(int(r[0] // self.CELL), int(r[2] // self.CELL) + 1):
                for cy in range(int(r[1] // self.CELL), int(r[3] // self.CELL) + 1):
                    self.cells.setdefault((cx, cy), []).append(i)

    def near(self, b):
        """the boxes overlapping b, in their order"""
        out = set()
        for cx in range(int(b[0] // self.CELL), int(b[2] // self.CELL) + 1):
            for cy in range(int(b[1] // self.CELL), int(b[3] // self.CELL) + 1):
                out.update(i for i in self.cells.get((cx, cy), ()) if _overlaps(self.boxes[i], b))
        return sorted(out)


def _same(a, b, tol=SAME_BOX):
    return all(abs(p - q) <= tol for p, q in zip(a, b))


def _points(items):
    """the box of a path's points (a curve's control points), clipped or not: what identifies a drawing the page
    clips (a hatching's lines, each cut to its shape: their boxes on the page are one box)"""
    xs, ys = [], []
    for it in items:
        if isinstance(it[1], (int, float)):               # (the page cache's: ["l", x0, y0, x1, y1], "re", "c", "qu")
            xs += it[1::2]
            ys += it[2::2]
        else:                                             # (_subpaths_of's: ("l" | "c", Point…))
            xs += [p.x for p in it[1:]]
            ys += [p.y for p in it[1:]]
    return (min(xs), min(ys), max(xs), max(ys)) if xs else None


def _drawing_of(box, pts, drawings, near, taken, points):
    """the page drawing a path part draws: its points' box the same (one not taken yet, where two drawings print one
    box: a table's corner drawn twice), else its box the same, else (clipped on the page) the largest inside the
    part's box"""
    for same in ([i for i in near if points(i) and pts and _same(pts, points(i))], [i for i in near if _same(box, drawings[i]["r"])]):
        if same:
            i = next((i for i in same if i not in taken), same[0])
            taken.add(i)
            return i
    inside = [i for i in near if box[0] - SAME_BOX <= drawings[i]["r"][0] and drawings[i]["r"][2] <= box[2] + SAME_BOX
              and box[1] - SAME_BOX <= drawings[i]["r"][1] and drawings[i]["r"][3] <= box[3] + SAME_BOX]
    return max(inside, key=lambda i: (drawings[i]["r"][2] - drawings[i]["r"][0]) * (drawings[i]["r"][3] - drawings[i]["r"][1])) \
        if inside else None


def _region_svg(src, page, keep_g, keep_d, keep_p, clip):
    """the SVG of what a frame's region keeps of its page (glyphs by n, drawings by index, pictures by index), cut to
    its ink's box (drawings to `clip`, the region's rectangle: a rule running on into the next row) -> (svg text or
    None, box, check)"""
    pg, cached = _page(src, page), pages(src)[page]
    grid, index = _grid(cached["glyphs"]), _Boxes([d["r"] for d in cached["drawings"]])
    drawings, pictures = cached["drawings"], cached["pictures"]
    seen = {}
    points = lambda i: seen[i] if i in seen else seen.setdefault(i, _points(drawings[i]["items"]))
    ink, partial, taken = {}, {}, set()                  # (each element kept: its box; a path's kept subpaths)
    boxes, found_g, found_d, found_p, unknown = [], set(), set(), set(), 0
    blank = []
    for el, kind, box, extra in pg.leaves:
        if kind == "blank":                               # (a glyph that prints nothing: the page cache's is a space,
            g = _glyph_at(grid, extra[0], extra[1], " ")  #  or a glyph misread, "dd" in old 2012 Q13's "½ t²")
            if g is not None and g["n"] in keep_g:
                found_g.add(g["n"])
                blank.append(g["c"])
        elif kind == "glyph":
            g = _glyph_at(grid, extra[0], extra[1], el.get("data-text", ""))
            if g is None:
                unknown += 1 if box and _overlaps(box, clip) else 0
                continue
            if g["n"] in keep_g:
                ink[el] = box
                found_g.add(g["n"])
                boxes.append(box)
        elif kind == "path":
            items = [it for _, its in extra for it in its]
            if not items:
                continue
            owner = {id(it): k for k, (_, its) in enumerate(extra) for it in its}
            whole = _bounds(items)
            near = index.near((whole[0] - 1, whole[1] - 1, whole[2] + 1, whole[3] + 1))
            kept_subs, kept_boxes = set(), []
            for its, pbox in _parts({"items": items, "rect": whole}):
                i = _drawing_of(pbox, _points(its), drawings, near, taken, points)
                if i is None:
                    unknown += 1 if _overlaps(pbox, clip) else 0
                    continue
                if i in keep_d:
                    found_d.add(i)
                    kept_subs.update(owner[id(it)] for it in its)
                    kept_boxes.append(pbox)
                    cut = (max(pbox[0], clip[0] - PAD), max(pbox[1], clip[1] - PAD), min(pbox[2], clip[2] + PAD),
                           min(pbox[3], clip[3] + PAD))   # (a rule the region's edge runs along: its own)
                    if cut[0] <= cut[2] and cut[1] <= cut[3]:
                        boxes.append(cut)
            if kept_subs:
                ink[el] = _union(kept_boxes)
                if len(kept_subs) < len(extra):
                    partial[el] = " ".join(sp for k, (sp, _) in enumerate(extra) if k in kept_subs)
        elif kind == "image":
            hit = [i for i in keep_p if _overlaps(pictures[i]["r"], box)]
            if hit:
                ink[el] = box
                found_p.update(hit)
                boxes += [pictures[i]["r"] for i in hit]
    check = {"glyphs": [len(keep_g), len(found_g)], "drawings": [len(keep_d), len(found_d)],
             "pictures": [len(keep_p), len(found_p)], "unknown": unknown, "blank": "".join(blank)}
    if not boxes:
        return None, None, check
    b = _union(boxes)
    b = (b[0] - PAD, b[1] - PAD, b[2] + PAD, b[3] + PAD)
    return _write(pg, ink, partial, b), b, check


def _overlaps(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def _union(boxes):
    return (min(r[0] for r in boxes), min(r[1] for r in boxes), max(r[2] for r in boxes), max(r[3] for r in boxes))


def _write(pg, ink, partial, box):
    """the page's SVG holding only the elements kept (a path's kept subpaths), its defs those they use, its view the
    box; smaller than MuPDF writes it: a run of glyphs at one size and colour in a group of that scale, each glyph at
    its x and y in it; a clip that cuts nothing of what it holds left out; short names"""
    def emit(el, m):
        """el's SVG as [(kind, what, glyph, box)]: kind "use" for a glyph that can go in a run (what: its scale and
        colour, glyph: its outline's name and matrix), else "svg" (what: its text)"""
        tag = el.tag.split("}")[1]
        if tag != "g":
            if el not in ink:
                return []
            if tag == "use" and set(el.attrib) <= {HREF, "transform", "fill", "data-text"}:
                t = _matrix(el)
                if t and abs(t[0] * t[3] - t[1] * t[2]) > 1e-9:
                    return [("use", (tuple(round(v, 4) for v in t[:4]), el.get("fill")), (el.get(HREF)[1:], t), ink[el])]
            return [("svg", _leaf(el, partial.get(el)), None, ink[el])]
        mm = _times(_matrix(el), m)
        inner = [x for ch in el for x in emit(ch, mm)]
        if not inner:
            return []
        attrs = dict(el.attrib)
        held = _union([x[3] for x in inner])
        cut = _clip_box(pg, attrs.get("clip-path"), mm)
        if cut is not None and cut[0] <= held[0] + 0.01 and cut[1] <= held[1] + 0.01 and held[2] <= cut[2] + 0.01 \
                and held[3] <= cut[3] + 0.01:
            del attrs["clip-path"]                        # (a column's or the page's clip: it cuts nothing kept)
        if not attrs:
            return inner
        head = "".join(f' {k}="{_escape(v)}"' for k, v in attrs.items())
        return [("svg", f"<g{head}>{_runs(inner)}</g>", None, held)]
    body = _runs([x for ch in pg.root if ch.tag.split("}")[1] != "defs" for x in emit(ch, None)])
    used, todo = set(), [m.group(1) or m.group(2) for m in _REF.finditer(body)]
    while todo:
        ref = todo.pop()
        if ref in used or ref not in pg.defs:
            continue
        used.add(ref)
        todo += [m.group(1) or m.group(2) for m in _REF.finditer(_def_text(pg, ref))]
    shown = set(_ID.findall(body))                        # (a picture drawn again whose first painting is not kept:
    names = {ref: _short(k) for k, ref in enumerate(r for r in pg.defs if r in used | shown)}   # in the defs)
    rename = lambda text: _ID.sub(lambda m: f'id="{names.get(m.group(1), m.group(1))}"', _REF.sub(
        lambda m: f"url(#{names.get(m.group(1), m.group(1))})" if m.group(1) else f'href="#{names.get(m.group(2), m.group(2))}"', text))
    defs = "".join(_def_text(pg, ref) for ref in pg.defs if ref in used and ref not in shown)
    x, y, w, h = box[0], box[1], box[2] - box[0], box[3] - box[1]
    return (f'<svg xmlns="{SVG_NS}" xmlns:xlink="{XLINK}" width="{w:.2f}" height="{h:.2f}" '
            f'viewBox="{x:.2f} {y:.2f} {w:.2f} {h:.2f}"><defs>{rename(defs)}</defs>{rename(body)}</svg>')


def _short(k):
    digits = "abcdefghijklmnopqrstuvwxyz"
    out = ""
    while True:
        out = digits[k % 26] + out
        k //= 26
        if not k:
            return out


def _runs(items):
    """emitted items as SVG text: consecutive glyphs of one scale and colour in one group, each at its x and y in it"""
    out, k = [], 0
    while k < len(items):
        kind, what, _, _ = items[k]
        if kind != "use":
            out.append(what)
            k += 1
            continue
        j = k
        while j < len(items) and items[j][0] == "use" and items[j][1] == what:
            j += 1
        (a, b, c, d), fill = what
        det = a * d - b * c
        uses = []
        for i in range(k, j):
            ref, t = items[i][2]
            e, f = t[4], t[5]
            ux, uy = (d * e - c * f) / det, (a * f - b * e) / det
            uses.append(f'<use xlink:href="#{ref}" x="{_round(f"{ux:.3f}", 3)}" y="{_round(f"{uy:.3f}", 3)}"/>')
        scale = ",".join(_round(f"{v}", 4) for v in (a, b, c, d))
        out.append(f'<g transform="matrix({scale},0,0)"{f" fill={chr(34)}{fill}{chr(34)}" if fill else ""}>{"".join(uses)}</g>')
        k = j
    return "".join(out)


def _clip_box(pg, ref, m):
    """a clip-path's rectangle in page coordinates, when it is one rectangle (a column's, the page's), else None"""
    if not ref or not ref.startswith("url(#"):
        return None
    el = pg.defs.get(ref[5:-1])
    if el is None or len(el) != 1 or el[0].tag.split("}")[1] != "path":
        return None
    subs = _subpaths_of(el[0].get("d", ""), _times(_matrix(el[0]), m) or [1, 0, 0, 1, 0, 0])
    if not subs or len(subs) != 1:
        return None
    items = subs[0][1]
    if not 3 <= len(items) <= 4 or any(it[0] != "l" or (abs(it[1].x - it[2].x) > 0.01 and abs(it[1].y - it[2].y) > 0.01)
                                       for it in items):
        return None
    return _bounds(items)


def _def_text(pg, ref):
    """a def's SVG text, kept with its page (its ids are the page's own: font_11_71 is another glyph on another page)"""
    if ref not in pg.def_text:
        el = pg.defs[ref]
        if ref.startswith("font_"):                       # (a glyph's outline, in ems: three places is a hundredth
            pg.def_text[ref] = f'<path id="{ref}" d="{_round(el.get("d", ""), 3)}"/>'   # of a point at 11 pt)
        else:
            pg.def_text[ref] = _plain(el)
    return pg.def_text[ref]


def _plain(el):
    """an element as SVG text, its numbers rounded (paths and matrices to hundredths of a point)"""
    tag = el.tag.split("}")[1]
    attrs = []
    for k, v in el.attrib.items():
        name = "xlink:href" if k == HREF else k.split("}")[1] if "}" in k else k
        if name == "data-text":
            continue
        if name == "d":
            v = _round(v, 2)
        elif name == "transform" and v.startswith("matrix("):
            v = "matrix(" + ",".join(_round(n, 4) for n in re.split(r"[ ,]+", v[7:-1].strip())) + ")"
        attrs.append(f' {name}="{_escape(v)}"')
    inner = "".join(_plain(ch) for ch in el)
    return f"<{tag}{''.join(attrs)}>{inner}</{tag}>" if inner else f"<{tag}{''.join(attrs)}/>"


def _escape(v):
    return v.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;")


def _leaf(el, d=None):
    if d is not None:
        el = ET.Element(el.tag, {**el.attrib, "d": d})
    return _plain(el)


_kept = {}


def region_svg(src, page, keep_g, keep_d, keep_p, clip):
    """_region_svg kept on disk by what makes it: the PDF (size and time), the page, what it keeps, its clip, this
    code and MuPDF's version"""
    if "store" not in _kept:
        _kept["store"] = Store("originals", module_stamp(__file__) + pymupdf.VersionBind)
    path = pdf_path(src)
    key = json.dumps([src, os.path.getsize(path), int(os.path.getmtime(path)), page, sorted(keep_g), sorted(keep_d),
                      sorted(keep_p), [round(v, 2) for v in clip]])
    got = _kept["store"].get_many([key]).get(key)
    if got is None:
        got = _region_svg(src, page, set(keep_g), set(keep_d), set(keep_p), clip)
        _kept["store"].put_many({key: got})
    return got


def _printed(o, frame, src):
    """a slot's printed glyphs, looked for where it was printed (its `_at`, in its frame): the glyphs spelling its
    printed text from its left edge -> (page, [glyph]) or None"""
    at = o.get("_at")
    want = re.sub(r"\s", "", (o.get("_fill") or {}).get("s", ""))
    if not at or not want:
        return None
    mid = (at[1] + at[3]) / 2                             # (its region: the one its middle is in)
    k = max(i for i, s in enumerate(frame["source"]) if i == 0 or s["dy"] <= mid)
    s = frame["source"][k]
    x0, y0, y1 = s["at"][0] + at[0], s["at"][1] + at[1] - s["dy"], s["at"][1] + at[3] - s["dy"]
    gs = sorted((g for g in pages(src)[s["page"]]["glyphs"] if not g["c"].isspace()
                 and x0 - SLOT_PAD <= (g["bb"][0] + g["bb"][2]) / 2 and g["bb"][0] >= x0 - SLOT_PAD
                 and y0 - SLOT_PAD <= (g["bb"][1] + g["bb"][3]) / 2 <= y1 + SLOT_PAD), key=lambda g: g["x"])
    run = []
    for g in gs:
        if len(run) == len(want):
            break
        if run and g["bb"][0] - run[-1]["bb"][2] > 0.6 * g["sz"]:   # (a gap: no longer the slot's word)
            break
        run.append(g)
    return (s["page"], k, run) if "".join(g["c"] for g in run) == want else None


def _frame(q, frame, src, regions, style, side, key):
    """a frame's original: its regions' ink and its slots as printed -> (orig, files, check)"""
    from converter.assemble import walk
    slots, groups, faults, gone = [], [], [], {}
    for o, ox, oy in walk(frame["objects"]):
        if o["t"] == "group" and o.get("role") == "option" and o.get("_at"):
            a = o["_at"]
            groups.append({"id": o["id"], "t": "group", "role": "option", "key": o.get("key"), "x": a[0], "y": a[1],
                           "w": round(a[2] - a[0], 2), "h": round(a[3] - a[1], 2), "children": []})
        if o["t"] != "slot":
            continue
        found = _printed(o, frame, src)
        slot = {k: v for k, v in o.items() if not k.startswith("_") and k != "from"}
        if o["k"] == "key" and "key" not in slot:          # (an option's letter: the option's, its group's key)
            slot["key"] = next((g.get("key") for g, _, _ in walk(frame["objects"]) if g["t"] == "group"
                                and any(c is o for c in g.get("children", []))), None)
        if found is None:
            faults.append(o["id"])
            slot["x"], slot["y"] = o["_at"][0], o["_at"][1]
        else:
            page, k, gs = found
            s = frame["source"][k]
            gone.setdefault(k, set()).update(g["n"] for g in gs)
            slot["x"] = round(min(g["bb"][0] for g in gs) - s["at"][0], 2)
            slot["y"] = round(max(g["y"] for g in gs) - s["at"][1] + s["dy"] - layout.first([{"s": "0"}], style), 2)
        slots.append(slot)
    imgs, files = [], {}
    check = {"glyphs": [0, 0], "drawings": [0, 0], "pictures": [0, 0], "unknown": 0, "blank": ""}
    for k, (page, rect, gs, ds) in enumerate(regions):
        s = frame["source"][k]
        keep_g = [g["n"] for g in gs if not g["c"].isspace() and g["n"] not in gone.get(k, ())]
        keep_d = [i for i, _ in ds]
        keep_p = [i for i, p in enumerate(pages(src)[page]["pictures"]) if centre_in(p["r"], rect, 1)]
        svg, box, c = region_svg(src, page, keep_g, keep_d, keep_p, rect)
        for name in ("glyphs", "drawings", "pictures"):
            check[name] = [a + b for a, b in zip(check[name], c[name])]
        check["unknown"] += c["unknown"]
        check["blank"] += c["blank"]
        if svg is None:
            continue
        name = f"orig-{side}-{key}-{k}.svg"
        files[name] = svg
        imgs.append({"t": "img", "src": f"q/{q['id']}/{name}", "x": round(box[0] - s["at"][0], 2),
                     "y": round(box[1] - s["at"][1] + s["dy"], 2), "w": round(box[2] - box[0], 2), "h": round(box[3] - box[1], 2)})
    check["slots"] = faults
    check["ok"] = all(a == b for a, b in (check["glyphs"], check["drawings"], check["pictures"])) and not faults \
        and not check["blank"]
    if not imgs:
        return None, {}, check
    objects = imgs + slots + groups
    orig = {"h": round(max(o["y"] + o["h"] for o in imgs), 2), "objects": objects}
    x0 = min(o["x"] for o in objects)
    if x0 < -0.1:
        orig["x0"] = float(int(x0 - 1) if x0 < int(x0) else int(x0))
    return orig, files, check


def frames(q, sp):
    """every frame of the assembled question as printed -> {(where, key): (orig, files, check)}, where "pieces", "ms"
    or "ms_head" (key None)"""
    out = {}
    for side, where, src, spieces, style in (("q", "pieces", sp["paper"], sp["pieces"], q.get("style")),
                                             ("ms", "ms", sp["ms"], sp["ms_pieces"], q.get("ms_style"))):
        for p in spieces:
            frame = q.get(where, {}).get(p["key"])
            if frame is not None:
                out[(where, p["key"])] = _frame(q, frame, src, piece_items(sp, "paper" if side == "q" else "ms", p),
                                                style, side, p["key"])
    head = q.get("ms_head")
    if head:
        s = head["source"][0]
        cached = pages(sp["ms"])[s["page"]]
        gs = [g for g in cached["glyphs"] if centre_in(g["bb"], s["rect"]) and not g["c"].isspace()]
        ds = [(i, d) for i, d in enumerate(cached["drawings"]) if centre_in(d["r"], s["rect"], 0.5)]
        out[("ms_head", None)] = _frame(q, head, sp["ms"], [(s["page"], s["rect"], gs, ds)], q.get("ms_style"), "head", "row")
    return out
