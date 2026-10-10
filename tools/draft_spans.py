"""The draft's raw material: the text spans and the drawings of a page region (PyMuPDF), with the geometry helpers
and the merging of tall-bracket glyph pieces into one span per bracket. The bottom layer of the draft (see
convert_draft.py for the module map)."""
import itertools, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from convert_common import symbol_char, is_symbol_font, canon
import fonts as fontlib


_SVG_POS = {}


def svg_char_map(src, page, font_maps):
    """{position key: character} of every glyph on the page as the merged web fonts name it: a glyph the PDF cannot
    name (a control code, U+FFFD) is often the same outline as a named glyph in another paper's subset, and the font
    merge (fonts.py) gave it that name"""
    key = (src, page.number)
    if key not in _SVG_POS:
        svg = page.get_svg_image(text_as_path=False)
        svg = fontlib.fix_unnamed_glyphs(svg, page)
        svg = fontlib.rewrite_svg_fonts(svg, font_maps.get(src, {}), page=page.number)
        pos = {}
        for m in fontlib._TEXT.finditer(svg):
            a, b, c, d, e, f = [float(v) for v in m.group(1).split()]
            for t in fontlib._TSPAN.finditer(m.group(3)):
                y0 = float(t.group(1)); xs = [float(v) for v in t.group(2).split()]
                for ch, x0 in zip(fontlib.unescape(t.group(3)), xs):
                    pos[fontlib.pos_key(a * x0 + c * y0 + e, b * x0 + d * y0 + f, "")] = ch
        _SVG_POS[key] = pos
    return _SVG_POS[key]


FONT_MAPS = {}


class Span:
    __slots__ = ("text", "chars", "x0", "y0", "x1", "y1", "base", "size", "font", "bold", "italic", "rot", "page", "sym", "unknown", "ul", "ov", "mk", "bl")

    def __init__(self, s, line, page_no, page_map=None):
        self.x0, self.y0, self.x1, self.y1 = s["bbox"]
        self.mk = False                                   # a mark "(1)" / "(½)" set inside the response column (old schemes)
        self.bl = False                                   # the label beside a brace that groups lines of text
        self.base = s["origin"][1]
        self.size = s["size"]
        self.font = s["font"]
        f = s["flags"]
        low = self.font.lower()
        self.bold = bool(f & 16) or "bold" in low
        self.italic = bool(f & 2) or "italic" in low or "oblique" in low
        self.rot = abs(line["dir"][0] - 1) > 1e-3 or abs(line["dir"][1]) > 1e-3      # (1, 1e-6) is still horizontal
        self.page = page_no
        self.sym = is_symbol_font(self.font)
        chars = []
        raw = s["chars"]
        for i, ch in enumerate(raw):
            c = symbol_char(ch["c"], self.sym)
            if c is None:
                c = "�"
            if c == "":
                continue
            if c in "\t\n\r":
                c = " "                                            # a tab between a label and its text
            elif ord(c) < 32 and (ch["bbox"][2] - ch["bbox"][0] < 0.3 or
                                  (i + 1 < len(raw) and abs(raw[i + 1]["bbox"][0] - ch["bbox"][0]) < 0.5)):
                continue                                           # a control glyph with no width, or sitting on the next character
            if (ord(c) < 32 or c == "�" or 0xE000 <= ord(c) <= 0xF8FF) and page_map is not None:
                named = fontlib.pos_find(page_map, ch["origin"][0], ch["origin"][1], "")
                if named and ord(named) >= 32 and not (0xE000 <= ord(named) <= 0xF8FF):
                    c = symbol_char(named, self.sym) or named
            chars.append((canon(c), ch["bbox"][0], ch["bbox"][2]))
        self.chars = chars
        self.text = "".join(c for c, _, _ in chars)
        self.unknown = self.text.count("�")
        self.ul = []                                   # x-ranges of underlines beneath this span
        self.ov = []                                   # x-ranges of bars drawn over the span (a letter: mean velocity)

    def as_mark(self):
        """an old scheme's mark at the right of the response column, set as a bold "(n)" run"""
        n = self.text.strip().strip("()")
        new = f"({n})"
        step = (self.x1 - self.x0) / max(len(new), 1)
        self.chars = [(c, self.x0 + i * step, self.x0 + (i + 1) * step) for i, c in enumerate(new)]
        self.text = new + " "
        self.bold = True
        self.mk = True

    def with_text(self, text):
        """the span with text dropped from its start (a label or question number that is structure, not content)"""
        drop = len(self.text) - len(text)
        if drop > 0:
            self.chars = self.chars[drop:]
            if self.chars:
                self.x0 = self.chars[0][1]
        self.text = text
        return self

    @property
    def w(self):
        return self.x1 - self.x0

    @property
    def cy(self):
        return (self.y0 + self.y1) / 2

    def __repr__(self):
        return f"Span({self.text!r} x={self.x0:.0f} y={self.base:.0f} {self.size:.0f}{'B' if self.bold else ''}{'I' if self.italic else ''})"


def spans_in(page, rect, page_no, src=None):
    """the text spans inside rect (clipped), ignoring blank spans; unnamed glyphs are named through the merged fonts"""
    d = page.get_text("rawdict", clip=pymupdf.Rect(rect), flags=pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_MEDIABOX_CLIP)
    page_map = None
    out = []
    for b in d["blocks"]:
        if b["type"] != 0:
            continue
        for l in b["lines"]:
            for s in l["spans"]:
                text = "".join(c["c"] for c in s["chars"])
                if not text.strip():
                    continue
                if page_map is None and src and any(ord(c) < 32 or c == "\ufffd" or 0xE000 <= ord(c) <= 0xF8FF for c in text):
                    page_map = svg_char_map(src, page, FONT_MAPS)
                out.append(Span(s, l, page_no, page_map))
    return out


class Shape:
    """one drawing (or image) with its bbox and a classification: 'h' / 'v' rule, 'rect' fill, 'other', 'image'"""
    __slots__ = ("rect", "kind", "width")

    def __init__(self, rect, kind, width=0):
        self.rect = pymupdf.Rect(rect)
        self.kind = kind
        self.width = width


def shapes_in(page, rect):
    clip = pymupdf.Rect(rect)
    out = []
    for dr in page.get_drawings():
        r = pymupdf.Rect(dr["rect"])
        if r.width < 2 and r.height < 2:
            continue
        rg = grow(r, 0.5)                       # a rule has zero height: intersections need a little body
        inter = rg & clip
        if inter.is_empty or (inter.get_area() < 0.5 * rg.get_area() and r.width > 2 and r.height > 2):
            continue
        kinds = {it[0] for it in dr["items"]}
        w = dr.get("width") or 0
        if r.height <= max(1.6, w + 0.6) and r.width > 4:
            out.append(Shape(r, "h", w))
        elif (kinds == {"re"} or (dr.get("fill") is not None and dr.get("color") is None)) and r.height <= 6 and r.width > 20:
            out.append(Shape(r, "h", r.height))                       # a rule, row shading or table border drawn as a thin box
        elif r.width <= max(1.6, w + 0.6) and r.height > 4:
            out.append(Shape(r, "v", w))
        elif kinds == {"re"} and dr.get("fill") is not None and dr.get("color") is None:
            out.append(Shape(r, "rect", w))
        else:
            out.append(Shape(r, "other", w))
    for info in page.get_image_info():
        r = pymupdf.Rect(info["bbox"]) & page.rect
        if r.is_empty or r.width < 3 or r.height < 3:
            continue
        inter = r & clip
        if inter.is_empty or inter.get_area() < 0.3 * r.get_area():
            continue
        out.append(Shape(r, "image"))
    return out


def grow(r, d):
    return pymupdf.Rect(r.x0 - d, r.y0 - d, r.x1 + d, r.y1 + d)


def clusters(shapes, gap=5):
    """union-find grouping of shapes whose rects, grown by gap, overlap (plain tuples: a page has hundreds of
    drawings and every pair is compared)"""
    n = len(shapes)
    parent = list(range(n))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    grown = [(s.rect.x0 - gap, s.rect.y0 - gap, s.rect.x1 + gap, s.rect.y1 + gap) for s in shapes]
    for i in range(n):
        ax0, ay0, ax1, ay1 = grown[i]
        for j in range(i + 1, n):
            bx0, by0, bx1, by1 = grown[j]
            if ax0 < bx1 and bx0 < ax1 and ay0 < by1 and by0 < ay1:
                parent[find(i)] = find(j)
    groups = {}
    for i in range(n):
        groups.setdefault(find(i), []).append(shapes[i])
    return list(groups.values())


def union_rect(items):
    """the smallest rect holding every item (shapes, spans or rects; zero-height rules included, which Rect's own
    union drops as empty)"""
    rs = [it.rect if isinstance(it, Shape) else it for it in items]
    return pymupdf.Rect(min(r.x0 for r in rs), min(r.y0 for r in rs), max(r.x1 for r in rs), max(r.y1 for r in rs))


# tall brackets are set as glyph pieces (top, extension, bottom) on successive lines; the placeholders stand for the
# whole bracket on the equation's own line and become \left( ... \right) in rough_tex
BRACKET_PIECES = {"⎛": "⟮", "⎜": "⟮", "⎝": "⟮", "⎞": "⟯", "⎟": "⟯", "⎠": "⟯", "⎡": "⟦", "⎢": "⟦", "⎣": "⟦", "⎤": "⟧", "⎥": "⟧", "⎦": "⟧",
                  "⎧": "⦃", "⎨": "⦃", "⎩": "⦃", "⎫": "⦄", "⎬": "⦄", "⎭": "⦄", "⎪": None}


BRACKET_TEX = {"⟮": ("\\left(", "("), "⟯": ("\\right)", ")"), "⟦": ("\\left[", "["), "⟧": ("\\right]", "]"), "⦃": ("\\left\\{", "\\{"), "⦄": ("\\right\\}", "\\}")}


BRACKET_PAIRS = [("⟮", "⟯"), ("⟦", "⟧"), ("⦃", "⦄")]


BIG_BRACKETS = {"(": "⟮", ")": "⟯", "[": "⟦", "]": "⟧", "{": "⦃", "}": "⦄"}


def merge_bracket_pieces(spans, body, bars=()):
    """spans made only of bracket pieces, stacked at one x, -> one span with the placeholder for the whole bracket,
    on the baseline of the text line nearest the stack's middle. A tall single glyph counts too, unless it sits
    under a fraction bar (a bracket inside a denominator is an ordinary one)"""
    under_bar = lambda s: any(b.x0 - 2 <= (s.x0 + s.x1) / 2 <= b.x1 + 2 and s.y0 < b.y0 < s.y1 for b in bars)
    # a bracket set as one oversized glyph: its box is much taller than its own size (a stretched glyph), or it is
    # set larger than the body with no text of its own size beside it
    beside = lambda s: any(o is not s and o.size >= 0.9 * s.size and abs(o.base - s.base) < 2 and min(abs(o.x0 - s.x1), abs(o.x1 - s.x0)) < 40
                           and o.text.strip() and o.text.strip() not in BIG_BRACKETS for o in spans)
    stretched = lambda s: s.y1 - s.y0 >= (1.8 if s.sym else 1.4) * s.size       # the Symbol font's brackets are tall as drawn
    big_glyph = lambda s: s.text.strip() in BIG_BRACKETS and s.text.strip() and not under_bar(s) and \
        (stretched(s) or (s.size >= 1.3 * body and s.y1 - s.y0 >= 1.4 * body and not beside(s)))
    if not any(c in BRACKET_PIECES for s in spans for c in s.text) and not any(big_glyph(s) for s in spans):
        return spans
    pieces, rest = [], []
    for s in spans:                                   # a span mixing pieces with other characters is split up
        if big_glyph(s):                              # a bracket set as one oversized glyph: its middle is above its baseline
            b = span_with_chars(s, s.chars)
            b.text = BIG_BRACKETS[s.text.strip()]
            b.chars = [(b.text, s.x0, s.x1)]
            b.base = (s.y0 + s.y1) / 2                # its middle: the glyph box is tall and its baseline is the bottom line's
            pieces.append(b); continue
        if not any(c in BRACKET_PIECES for c in s.text):
            rest.append(s); continue
        for is_piece, run in itertools.groupby(s.chars, key=lambda ch: ch[0] in BRACKET_PIECES or ch[0] == " "):
            run = [ch for ch in run if ch[0] != " "]
            if not run:
                continue
            (pieces if is_piece else rest).append(span_with_chars(s, run))
    groups = []
    for s in sorted(pieces, key=lambda s: (s.page, round(s.x0 / 3), s.base)):
        kind = next((BRACKET_PIECES[c] for c in s.text if BRACKET_PIECES.get(c)), s.text if s.text in BRACKET_TEX else None)
        bottom = any(c in "⎝⎣⎩⎠⎦⎭" for c in s.text)
        g = next((g for g in groups if g["page"] == s.page and abs(g["x0"] - s.x0) < 3 and g["base0"] - 2.5 * body < s.base < g["base1"] + 2.5 * body
                  and (kind is None or g["kind"] in (None, kind)) and not g["closed"]), None)   # a bottom piece ends a bracket
        if g is None:
            groups.append({"page": s.page, "x0": s.x0, "x1": s.x1, "base0": s.base, "base1": s.base, "kind": kind, "spans": [s], "closed": bottom})
        else:
            g["x1"] = max(g["x1"], s.x1); g["base0"] = min(g["base0"], s.base); g["base1"] = max(g["base1"], s.base); g["spans"].append(s)
            g["closed"] = g["closed"] or bottom
            g["kind"] = g["kind"] or kind
    out = list(rest)
    groups = [g for g in groups if g["kind"] is not None]
    for g in groups:                                  # a right bracket shares the baseline of the left one it pairs with
        mate = next((o for o in groups if o is not g and o["page"] == g["page"] and (o["kind"], g["kind"]) in BRACKET_PAIRS
                     and abs(o["base0"] - g["base0"]) < 3 and abs(o["base1"] - g["base1"]) < 3 and o["x0"] < g["x0"]), None)
        g["mate"] = mate
    for g in groups:
        mid = (g["base0"] + g["base1"]) / 2          # the bracket's middle, from the pieces' baselines (glyph boxes are unreliable)
        xdist = lambda s: min(abs(s.x0 - g["x1"]), abs(s.x1 - g["x0"]))
        near = [s for s in rest if s.page == g["page"] and s.size >= 0.86 * body and abs(s.base - mid) < 0.8 * body and xdist(s) < 120]   # body text, not a script
        # the nearest baseline; ties go to the line with most text on it (the equation, not a numerator), then to the
        # text right beside the bracket (not a mark; the next column is out of range)
        mates = lambda s: sum(1 for o in rest if o.page == s.page and abs(o.base - s.base) < 1 and xdist(o) < 200)
        base = min(near, key=lambda s: (round(abs(s.base - mid) / (0.15 * body)), -mates(s), xdist(s))).base if near else mid
        if g.get("mate") is not None and "base" in g["mate"]:
            base = g["mate"]["base"]
        g["base"] = base
        t = g["spans"][0]
        b = Span.__new__(Span)
        tall = max(s.y1 for s in g["spans"]) - min(s.y0 for s in g["spans"]) >= 1.5 * body      # over one line: a placeholder;
        b.text = g["kind"] if tall else BRACKET_TEX[g["kind"]][1]                               # else an ordinary bracket
        b.chars = [(b.text, g["x0"], g["x1"])]
        b.x0, b.x1, b.base, b.size = g["x0"], g["x1"], base, body
        b.y0, b.y1 = min(s.y0 for s in g["spans"]), max(s.y1 for s in g["spans"])      # the bracket's full height
        b.font, b.bold, b.italic, b.rot, b.page, b.sym, b.unknown, b.ul, b.ov, b.mk, b.bl = t.font, False, False, False, g["page"], True, 0, [], [], False, False
        out.append(b)
    return out


def span_with_chars(template, chars):
    """a span with only the given characters of `template` (same face, position from the characters)"""
    b = Span.__new__(Span)
    b.chars, b.text = list(chars), "".join(c for c, _, _ in chars)
    b.x0, b.x1 = chars[0][1], chars[-1][2]
    for k in ("y0", "y1", "base", "size", "font", "bold", "italic", "rot", "page", "sym", "unknown", "mk", "bl"):
        setattr(b, k, getattr(template, k))
    b.ul, b.ov = list(template.ul), list(template.ov)
    return b
