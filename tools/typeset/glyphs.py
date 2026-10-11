"""A page's raw material, read once: every visible glyph with its exact geometry, font and place in the content stream,
and every drawing split into its segments. The bottom layer of the draft (docs/draft_redesign.md)."""
import collections, os, sys
from functools import lru_cache
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import pymupdf
from common import load_pdf, load_json, SITE_DIR
from convert_common import symbol_char, canon
import fonts as fontlib
from typeset.fontroles import base_name, family_of, style_of, ROLES

# a rule is a drawing no thicker than this (pt): every rule, underline and fraction bar in the papers is under 1.5 pt
# and the thinnest boxes or shaded strips are over 2 pt (convert_profile.py --audit lists the thicknesses)
RULE_MAX = 2.0


class Glyph:
    """one glyph: c the character; x0/x1 its advance box; top/bottom from the font's ascender and descender; ox/oy
    its origin (oy is the baseline); seq its text object's place in the content stream, n its own"""
    __slots__ = ("c", "x0", "x1", "top", "bottom", "ox", "oy", "size", "font", "fam", "role", "bold", "italic", "seq",
                 "n", "page", "rot", "space", "unknown")

    @property
    def w(self):
        return self.x1 - self.x0

    @property
    def cx(self):
        return (self.x0 + self.x1) / 2

    @property
    def is_space(self):
        return self.c.isspace()

    def __repr__(self):
        return f"G({self.c!r} {self.x0:.1f}-{self.x1:.1f} b={self.oy:.1f} {self.size:.1f} {self.font})"


class Shape:
    """one drawn element: kind is 'h' / 'v' (a rule: a horizontal or vertical segment, or a rectangle no thicker
    than RULE_MAX), 'line' (a slanted segment), 'rect' (a box or fill), 'curve', 'image'. A path drawn as one object
    (a grid, an arrow) is split into its segments; `path` keeps them together."""
    __slots__ = ("kind", "x0", "y0", "x1", "y1", "width", "fill", "stroke", "seq", "path", "page")

    def __init__(self, kind, rect, width, fill, stroke, seq, path, page):
        self.kind = kind
        self.x0, self.y0, self.x1, self.y1 = rect
        self.width, self.fill, self.stroke, self.seq, self.path, self.page = width, fill, stroke, seq, path, page

    @property
    def rect(self):
        return pymupdf.Rect(self.x0, self.y0, self.x1, self.y1)

    def __repr__(self):
        return f"S({self.kind} {self.x0:.1f},{self.y0:.1f}-{self.x1:.1f},{self.y1:.1f})"


_FONT_MAPS = {}


def font_maps():
    """the merged web fonts' glyph names (site/data/fonts.json): a glyph the PDF cannot name (a control code, U+FFFD,
    a private-use code) often has a name in another paper's subset of the same font"""
    if not _FONT_MAPS:
        _FONT_MAPS.update(load_json(os.path.join(SITE_DIR, "data", "fonts.json"), {}))
    return _FONT_MAPS


def svg_names(src, page):
    """{position key: character} for every glyph of the page as the merged fonts name it"""
    svg = page.get_svg_image(text_as_path=False)
    svg = fontlib.fix_unnamed_glyphs(svg, page)
    svg = fontlib.rewrite_svg_fonts(svg, font_maps().get(src, {}), page=page.number)
    pos = {}
    for m in fontlib._TEXT.finditer(svg):
        a, b, c, d, e, f = [float(v) for v in m.group(1).split()]
        for t in fontlib._TSPAN.finditer(m.group(3)):
            y0 = float(t.group(1)); xs = [float(v) for v in t.group(2).split()]
            for ch, x0 in zip(fontlib.unescape(t.group(3)), xs):
                pos[fontlib.pos_key(a * x0 + c * y0 + e, b * x0 + d * y0 + f, "")] = ch
    return pos


def unnamed(c):
    o = ord(c)
    return o < 32 or c == "�" or 0xE000 <= o <= 0xF8FF


@lru_cache(maxsize=64)
def read_page(src, page_no):
    """-> (glyphs in content order, shapes) for one page of a source PDF"""
    page = load_pdf(src)[page_no]
    glyphs, names = [], None
    n = 0
    for t in page.get_texttrace():
        if t["type"] == 3 or t["opacity"] == 0:          # invisible text (an OCR layer) or fully transparent
            continue
        if t.get("color") and len(t["color"]) == 3 and min(t["color"]) > 0.95:
            continue                                     # white text: hidden on the page
        font = base_name(t["font"])
        fam = family_of(font)
        bold, italic = style_of(font, t["flags"])
        rot = abs(t["dir"][0] - 1) > 1e-3 or abs(t["dir"][1]) > 1e-3
        sym = ROLES.get(fam) == "symbol"
        size = t["size"]
        asc, desc = t["ascender"], t["descender"]
        chars = t["chars"]
        for i, (u, gid, origin, bbox) in enumerate(chars):
            c = chr(u) if u >= 0 else "�"
            if unnamed(c) and c not in "\t\n\r":
                if bbox[2] - bbox[0] < 0.3 or (i + 1 < len(chars) and abs(chars[i + 1][3][0] - bbox[0]) < 0.5 and ord(c) < 32):
                    continue                             # a control glyph with no width, or drawn on the next one
                if names is None:
                    names = svg_names(src, page)
                named = fontlib.pos_find(names, origin[0], origin[1], "")
                if named and not unnamed(named):
                    c = named
            c = symbol_char(c, fam == "symbol")
            if c is None:
                c = "�"
            if c == "":
                continue
            if c in "\t\n\r":
                c = " "
            # dot-like glyphs (·, ∙, ⋅, •, ●) are told apart by where they stand: see below
            cs = "•" if c in "\u2022\u25cf" else canon(c)
            for k, cc in enumerate(cs):                  # a ligature becomes its letters, sharing the advance
                g = Glyph()
                w = (bbox[2] - bbox[0]) / max(len(cs), 1)
                g.c = cc
                g.x0, g.x1 = bbox[0] + k * w, bbox[0] + (k + 1) * w
                g.ox, g.oy = origin
                if rot:                                  # a rotated glyph keeps its page box
                    g.top, g.bottom = bbox[1], bbox[3]
                else:
                    g.top, g.bottom = origin[1] - asc * size, origin[1] - desc * size
                g.size, g.font, g.fam, g.role = size, font, fam, ROLES.get(fam, "text")
                g.bold, g.italic, g.seq, g.n, g.page, g.rot = bold, italic and not sym, t["seqno"], n, page_no, rot
                g.space = t.get("spacewidth") or 0.25 * size
                g.unknown = cc == "�"
                # a ligature written out as its letters: the first carries the glyph's width, the rest none, at its
                # start ("fi" set as one glyph): the letters share the width
                if glyphs and g.x1 - g.x0 < 0.1 and abs(g.x0 - glyphs[-1].x0) < 0.1 and glyphs[-1].oy == g.oy:
                    run = [h for h in glyphs[-3:] if abs(h.x0 - glyphs[-1].x0) < 0.1 and h.oy == g.oy] + [g]
                    x0, x1 = run[0].x0, max(h.x1 for h in run)
                    step = (x1 - x0) / len(run)
                    for k2, h in enumerate(run):
                        h.x0, h.x1 = x0 + k2 * step, x0 + (k2 + 1) * step
                n += 1
                glyphs.append(g)
    bullets_and_points(glyphs)
    return glyphs, read_shapes(page, page_no)


def bullets_and_points(glyphs):
    """a dot-like glyph (the papers use ·, ∙, ⋅, • and ● for both) is a decimal point between two digits, and a
    bullet where it starts a line or an item: nothing just before it on its baseline and a space after it"""
    rows = collections.defaultdict(list)
    for g in glyphs:
        if not g.is_space and not g.rot:
            rows[round(g.oy)].append(g)
    for g in glyphs:
        if g.c not in "·•" or g.rot:
            continue
        row = [h for k in (round(g.oy) - 1, round(g.oy), round(g.oy) + 1) for h in rows.get(k, ())
               if h is not g and abs(h.oy - g.oy) < 0.3 * g.size]
        before = [h for h in row if h.x1 <= g.x0 + 0.5 and g.x0 - h.x1 <= 2 * g.space]
        after = [h for h in row if h.x0 >= g.x1 - 0.5 and h.x0 - g.x1 <= 2 * g.space]
        if any(h.c.isdigit() and g.x0 - h.x1 <= g.space for h in before) and any(h.c.isdigit() and h.x0 - g.x1 <= g.space for h in after):
            g.c = "·"
        elif not before and not any(h.x0 - g.x1 < 0.5 * g.space for h in after):
            g.c = "•"


def read_shapes(page, page_no):
    out = []
    for pi, dr in enumerate(page.get_drawings()):
        width = dr.get("width") or 0
        fill, stroke = dr.get("fill"), dr.get("color")
        if fill is not None and stroke is None and min(fill) > 0.97 and dr.get("type") == "f":
            kind_white = True                            # a white fill: background or a whiteout, not ink
        else:
            kind_white = False
        seq = dr.get("seqno", 0)
        for it in dr["items"]:
            op = it[0]
            if op == "l":
                p, q = it[1], it[2]
                r = (min(p.x, q.x), min(p.y, q.y), max(p.x, q.x), max(p.y, q.y))
                if abs(p.y - q.y) < 0.1 and abs(p.x - q.x) >= 0.1:
                    kind = "h"
                elif abs(p.x - q.x) < 0.1 and abs(p.y - q.y) >= 0.1:
                    kind = "v"
                elif abs(p.x - q.x) < 0.1 and abs(p.y - q.y) < 0.1:
                    continue
                else:
                    kind = "line"
                r = (r[0], r[1] - width / 2, r[2], r[3] + width / 2) if kind == "h" else (r[0] - width / 2, r[1], r[2] + width / 2, r[3]) if kind == "v" else r
            elif op == "re" or op == "qu":
                rr = pymupdf.Rect(it[1]) if op == "re" else it[1].rect
                r = (rr.x0, rr.y0, rr.x1, rr.y1)
                if kind_white:
                    continue
                if rr.height <= RULE_MAX and rr.width > rr.height:
                    kind = "h"
                elif rr.width <= RULE_MAX and rr.height > rr.width:
                    kind = "v"
                else:
                    kind = "rect"
            elif op == "c":
                pts = it[1:]
                r = (min(p.x for p in pts), min(p.y for p in pts), max(p.x for p in pts), max(p.y for p in pts))
                kind = "curve"
            else:
                continue
            if kind_white:
                continue
            out.append(Shape(kind, r, width, fill, stroke, seq, pi, page_no))
    for info in page.get_image_info():
        r = pymupdf.Rect(info["bbox"]) & page.rect
        if not r.is_empty and r.width >= 1 and r.height >= 1:
            out.append(Shape("image", tuple(r), 0, None, None, -1, -1, page_no))
    return out


def page_size(src, page_no):
    r = load_pdf(src)[page_no].rect
    return r.width, r.height
