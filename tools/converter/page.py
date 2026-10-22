"""A page's raw material, read once and cached: every visible glyph, every drawing, every picture.

  pages(src) -> [Page], cached page by page in courses/<course>/cache/convert/pages/<src>/ and read a page at a time
  (rebuilt when the PDF, the names of its own glyphs or VERSION change)
  kept(kind): a decorator keeping a document's measure on disk beside its pages (profile, text profile, furniture,
  totals), stamped by the code it imports and the files it reads
  by_height(src, page), band(index, rect, pad): a page's items by height, and those in a rectangle's band

Glyphs the text layer does not show (clipped away) are left out, and so are drawings their clips hide; a glyph printed
upside down (a flipped text box) is placed as the upright glyph that prints the same ink.
A glyph is a dict: c (the character: Symbol encodings mapped, unnamed glyphs named by names.py, U+FFFD when nothing
could name it), f (font name), sz (size), b, i (bold, italic: from the font flags, or a name that says so), col (colour
as "#rrggbb", None for black), dir ([cos, sin] of its direction), x, y (origin), bb (box), sq (the span's place in the
content stream), n (the glyph's order on the page); px, py where it printed, when it is read elsewhere; ring (a circled
number's circle: the index of the drawing that prints it).
A drawing is one shape (a PDF path's subpaths further than SPLIT apart are drawings of their own: a scheme draws a
leader line in one row and an ellipse in the next as one path), boxed by its own points within its clips (PyMuPDF's
box of a path leaves out the start of every subpath after the first): k ("h" or "v" for a straight horizontal or
vertical rule or thin box, "shape" otherwise), r (box), fill,
stroke (colours or None), w (line width), items (["l", x0, y0, x1, y1], ["re", x0, y0, x1, y1], ["c", 8 numbers],
["qu", 8 numbers]), sq, dash (1 when its stroke is dashed).
A picture: r (box: what its clip shows of it), xref, digest, px ([width, height] in pixels), sq (where it is painted,
as glyphs' and drawings'), mask (1 when it has transparency).
Coordinates are PDF points rounded to 0.01.
"""
import bisect, functools, gzip, hashlib, json, os, pickle
from collections.abc import Sequence
import pymupdf
from common import COURSE_DIR, SITE_DIR, pdf_path
from converter import names
from converter.symbols import font_char, is_unnamed, blank_code

VERSION = 33         # (22: superior signs named by hand as scripts; 26: ligatures, an enlarged dash, a lone extender;
                     #  27: a long ⇌ in pieces; 28: circled numbers; 29: ligatures named by hand; 30: tabs; 31: halos;
                     #  32: a picture's own clip window, glyphs printed twice at two sizes; 33: a window
                     #  another picture's frame)
CACHE_DIR = os.path.join(COURSE_DIR, "cache", "convert", "pages")
RULE = 2.5        # a box thinner than this is a rule
STRAIGHT = 0.6    # a line whose ends differ by less than this in x (or y) is vertical (or horizontal)
FLAG_ITALIC, FLAG_BOLD = 2, 16
NEAR_BLACK = 0x40  # InDesign's rich black (#231f20) is black
DOUBLE = 0.6       # pt: a second copy of a glyph closer than this is a fake bold
OVERPRINT = 0.15   # of its size: a copy at a size this near on the glyph's origin is the glyph printed twice
SPLIT = 10.0       # pt: a path's subpaths this far apart are separate drawings
SPLIT_MAX = 400    # subpaths: a path of more (hatching, a grid) stays one drawing


def r2(v):
    return round(float(v), 2)


def hexcol(c):
    if c is None:
        return None
    key = c if isinstance(c, (int, float, tuple)) else tuple(c)
    if key not in _hexcols:                           # (a page of 100,000 drawings has a handful of colours)
        _hexcols[key] = _hexcol(c)
    return _hexcols[key]


_hexcols = {}


def _hexcol(c):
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
    trace still reports (a formula left clipped under a sentence in revised 2013, text above the page); and those of
    its tab characters, which the trace gives as spaces (a code listing's "Line 24", then a tab: N5 Computing Science
    2025 Q12)"""
    d = page.get_text("rawdict", flags=pymupdf.TEXTFLAGS_RAWDICT | pymupdf.TEXT_PRESERVE_WHITESPACE)
    chars = [c for b in d["blocks"] for ln in b.get("lines", []) for s in ln["spans"] for c in s["chars"]]
    at = lambda c: (round(c["origin"][0] * 10), round(c["origin"][1] * 10))
    return {at(c) for c in chars}, {at(c) for c in chars if c["c"] == "\t"}


def _glyphs(page, named):
    out, n = [], 0
    seen, tabs = _visible(page)
    shown = lambda x, y: any((round(x * 10) + i, round(y * 10) + j) in seen for i in (-1, 0, 1) for j in (-1, 0, 1))
    for span in page.get_texttrace():
        if span.get("type") == 3 or span.get("opacity", 1) == 0:
            continue
        font, flags = span["font"], span.get("flags", 0)
        low = font.lower()
        bold = bool(flags & FLAG_BOLD) or "bold" in low or "black" in low     # (Trebuchet 2010 Black: Higher
                                                                              # Chemistry's highlighted labels)
        italic = bool(flags & FLAG_ITALIC) or "italic" in low or "oblique" in low
        col = hexcol(span.get("color"))
        maths_font = "cambria math" in low
        d = [r2(span["dir"][0]), r2(span["dir"][1])]
        for u, _gid, (ox, oy), bb in span["chars"]:
            inked = named.get((page.number, r2(ox), r2(oy))) if blank_code(u) else None   # (a glyph called a space
                                                                                        # or a zero-width one: names.py)
            if (u != 32 or inked) and not shown(ox, oy):
                continue
            ch = chr(u)
            given = inked or named.get((page.number, r2(ox), r2(oy)))
            c = given or font_char(ch, font)                    # (named by names.py: a glyph it renames too)
            if ch == "\t" or u == 32 and (round(ox * 10), round(oy * 10)) in tabs:   # (a tab is a tab, whatever
                c = "\t"                                      #  names.py or the trace made of it: lines.chunks cuts at it)
            elif c is None or is_unnamed(c):
                c = given = named.get((page.number, r2(ox), r2(oy)), "�")
            if maths_font and len(c) == 1 and c.isascii() and c.isalpha():
                c = _math_italic(c)                       # (Word's equations: their letters are variables, italic)
            sz, y, moved = span["size"], oy, {}
            if c in SUPERIOR and c == given:              # a superior sign named by hand, drawn raised on the
                                                          # baseline (a font's own is drawn raised already): the sign as
                c, y, moved = SUPERIOR[c], oy - SUPERIOR_RISE * sz, {"py": r2(oy)}   # a superscript, smaller and
                                                          # raised, as the lines read
                sz *= SUPERIOR_SIZE                       # scripts (Higher Chemistry 2016's "F⁻" in a table)
                bb = (bb[0], y - 0.75 * sz, bb[0] + (bb[2] - bb[0]) * SUPERIOR_SIZE, y + 0.2 * sz)
            parts = c.split("_") if len(c) > 2 and "_" in c else [c]      # (a ligature named as Adobe names one:
            ws = [_advance(l) for l in parts]                             #  its letters set apart, sharing its
            at = 0.0                                                      #  advance as sqa-font's widths do:
            for l, w in zip(parts, ws):                                   #  Calibri's "t_i", Higher Computing
                share = (bb[2] - bb[0]) * w / sum(ws)                     #  Science 2023's wireframe notes)
                box = [bb[0] + at, bb[1], bb[0] + at + share, bb[3]] if len(parts) > 1 else bb
                out.append({"c": l, "f": font, "sz": r2(sz), "b": bold, "i": italic, "col": col, "dir": d,
                            "x": r2(ox + at), "y": r2(y), "bb": [r2(v) for v in box], "sq": span["seqno"], "n": n, **moved})
                at += share
                n += 1
    return _halos(_undouble(_shafts(_unflip(page, _settle_case(_harpoons(_minus(_lone_extenders(_ligatures(_printed_circled(out))))))))))


@functools.lru_cache(maxsize=None)
def _advance(c):
    """a letter's advance in sqa-font (its upright face), 500 units for one it lacks"""
    return json.load(open(os.path.join(SITE_DIR, "fonts", "metrics.json")))["Regular"]["adv"].get(c, 500) if len(c) == 1 else 500


def _harpoons(glyphs):
    """an equilibrium arrow drawn as two rows of pieces, "⎯⎯⇀" over "↽⎯⎯" (MT Extra's long ⇌: old AH Chemistry 2009
    Q14), is one ⇌ across them, in the text beside it"""
    heads = [g for g in glyphs if g["c"] in "⇀↽"]
    if not heads:
        return glyphs
    drop = set()
    for up in (g for g in heads if g["c"] == "⇀"):
        low = next((g for g in heads if g["c"] == "↽" and 0 < g["y"] - up["y"] < 0.6 * up["sz"]
                    and g["bb"][0] < up["bb"][2] and up["bb"][0] - 2 * up["sz"] < g["bb"][0]), None)
        if low is None:
            continue
        row = lambda h: [e for e in glyphs if e["c"] == "⎯" and abs(e["y"] - h["y"]) < 0.5
                         and min(low["bb"][0], up["bb"][0]) - 0.5 * up["sz"] <= e["bb"][0] <= max(low["bb"][2], up["bb"][2])]
        parts = [up, low] + row(up) + row(low)
        drop |= {id(e) for e in parts}
        x0, x1 = min(e["bb"][0] for e in parts), max(e["bb"][2] for e in parts)
        y = (up["y"] + low["y"]) / 2
        text = min((e for e in glyphs if id(e) not in drop and e["c"] not in "⎯⇀↽" and not e["c"].isspace()
                    and abs(e["y"] - y) < 0.5 * up["sz"]), key=lambda e: min(abs(e["bb"][0] - x1), abs(x0 - e["bb"][2])),
                   default=up)                          # (in the text's font and size, beside it: a text-set equation)
        glyphs.append({**up, "c": "⇌", "f": text["f"], "sz": text["sz"], "i": text["i"], "b": text["b"], "x": r2(x0),
                       "y": r2(text["y"]), "bb": [r2(x0), r2(text["y"] - 0.75 * text["sz"]), r2(x1), r2(text["y"] + 0.25 * text["sz"])],
                       "px": up["x"], "py": up["y"]})
    return [g for g in glyphs if id(g) not in drop]


def _lone_extenders(glyphs):
    """Symbol's arrow extender "⏐" standing alone (no piece of a tall arrow over or under it) is a vertical bar (old AH
    Chemistry's cell notation "Cr(s)⏐Cr³⁺(aq)⏐⏐Ag⁺(aq)⏐Ag(s)", old AH Mathematics' "⏐f(x + h)⏐": MathJax drew the
    extender half as tall)"""
    pieces = [g for g in glyphs if g["c"] in "⏐↑↓⇑⇓"]
    for g in pieces:
        if g["c"] == "⏐" and not any(h is not g and abs(h["bb"][0] - g["bb"][0]) < 1.5 and abs(h["y"] - g["y"]) < 1.2 * g["sz"]
                                    for h in pieces):
            g["c"] = "|"
            by = next((h for h in glyphs if h["c"] not in " ⏐|" and h["sz"] >= 0.8 * g["sz"] and abs(h["y"] - g["y"]) < 0.3 * g["sz"]
                       and min(abs(h["bb"][2] - g["bb"][0]), abs(g["bb"][2] - h["bb"][0])) < 0.5 * g["sz"]), None)
            if by is not None:                            # (on the line of the text beside it: Symbol sets it 0.2 em
                dy = by["y"] - g["y"]                     # lower; py: where it printed, originals.py's)
                g["py"], g["y"], g["bb"] = g["y"], by["y"], [g["bb"][0], g["bb"][1] + dy, g["bb"][2], g["bb"][3] + dy]
    return glyphs


def _minus(glyphs):
    """an en dash printed half as large again as the text either side of it on its baseline is a minus at the text's
    size (the 2015 papers' "X – Y", in Trebuchet MS: its dash as wide as a minus, sqa-font's a third wider; Higher
    Chemistry 2015 P1 Q19's options), between digits an en dash at the text's size (a range: "1 – 3 ppm")"""
    printed = [g for g in glyphs if not g["c"].isspace()]
    for a, b, c in zip(printed, printed[1:], printed[2:]):
        if b["c"] == "–" and b["dir"] == [1.0, 0.0] and a["y"] == b["y"] == c["y"] and a["sz"] == c["sz"] \
                and b["sz"] >= 1.3 * a["sz"]:
            b["c"], b["sz"] = ("–" if a["c"].isdigit() and c["c"].isdigit() else "−"), a["sz"]
            b["bb"] = [b["bb"][0], a["bb"][1], b["bb"][2], a["bb"][3]]
    return glyphs


def _ligatures(glyphs):
    """a ligature's later letters, which MuPDF gives no width at the ligature's start (Imprint's "fl" and "fi": an "f"
    the ligature's width, then a zero-width "l" at its origin, the next letter at its end), placed at its end, so that
    no gap opens before the next letter (old Higher Physics 2012-2015's "fl ash", "fi nd")"""
    lig = None                                            # (the "f" a ligature starts with: "ffi" has two letters)
    for g in glyphs:
        if lig is not None and g["c"] in "fil" and g["bb"][0] == g["bb"][2] == lig["bb"][0] and g["sq"] == lig["sq"] \
                and g["y"] == lig["y"]:
            g["px"] = g["x"]                              # (its origin too: lines.along starts there; px: where it
            g["x"] = g["bb"][0] = g["bb"][2] = lig["bb"][2]   # printed)
            continue
        lig = g if g["c"] == "f" and g["bb"][2] > g["bb"][0] else None
    return glyphs


CIRCLED_SIZE = (0.9, 1.75)   # em of its digits: how wide a circle round a step's number prints (house font 1.0-1.25,
                             # old Imprint papers 1.1-1.65; a diagram's circle round a label is twice that and more)
CIRCLED_ADVANCE = 1.24       # em: sqa-font's ① to ⑳, their circle centred in it (tools/sqa_font.py's CIRCLE),
CIRCLED_CENTRE = 0.35        # its centre this far over the baseline (the dingbat fonts' near enough)


def _printed_circled(glyphs):
    """a circled number printed as a character (ZapfDingbats, Wingdings: AH Chemistry 2016's "Step ③", old AH 2013's
    reaction schemes), larger than its text and set lower (the dingbats' circles are 0.8-0.9 em of their size), is set
    as sqa-font's: at the size and on the baseline of the text beside it, its box across as printed (the gaps either
    side read as printed: "at ①, ② and"), or alone (a scheme's label) at the size that keeps its width and its
    circle's centre (px, py: where it printed)"""
    printed = [g for g in glyphs if not g["c"].isspace()]
    for k, g in enumerate(printed):
        if not "\u2460" <= g["c"] <= "\u2473":
            continue
        sz, cx = g["sz"], (g["bb"][0] + g["bb"][2]) / 2
        before, after = printed[k - 1] if k else None, printed[k + 1] if k + 1 < len(printed) else None
        text = next((h for h, gap in ((before, g["bb"][0] - (before or g)["bb"][2]), (after, (after or g)["bb"][0] - g["bb"][2]))
                     if h is not None and not "\u2460" <= h["c"] <= "\u2473" and abs(h["y"] - g["y"]) <= 0.3 * sz
                     and -0.1 * sz <= gap <= 0.5 * sz), None)
        if text is not None:
            new, y, x0, x1 = text["sz"], text["y"], g["bb"][0], g["bb"][2]
        else:
            new = (g["bb"][2] - g["bb"][0]) / CIRCLED_ADVANCE
            y, x0, x1 = g["y"] - CIRCLED_CENTRE * (sz - new), cx - CIRCLED_ADVANCE * new / 2, cx + CIRCLED_ADVANCE * new / 2
        half, cy = CIRCLED_ADVANCE * new / 2, y - CIRCLED_CENTRE * new
        g.update({"sz": r2(new), "px": g["x"], "py": g["y"], "x": r2(x0), "y": r2(y),
                  "bb": [r2(x0), r2(cy - half), r2(x1), r2(cy + half)]})
    return glyphs


def _circled(glyphs, ds):
    """one or two digits centred in a circle drawn round them (CIRCLED_SIZE: a step's number in a reaction scheme or
    in the text, AH Chemistry's "bring about step ③") are one circled number ① to ⑳, which sqa-font draws circle and
    all: in place of the digits, centred where the circle printed, the circle its own (ring: the drawing's index;
    the assembly gives the drawing to the number's text, never to a figure)"""
    digits = [g for g in glyphs if g["c"] in "0123456789" and g["dir"] == [1.0, 0.0] and g["col"] is None]
    if not digits:
        return glyphs
    small = 4 * max(g["sz"] for g in digits)
    drop = set()
    for i, d in enumerate(ds):
        x0, y0, x1, y1 = d["r"]
        if d["k"] != "shape" or not 0 < x1 - x0 < small or not 0.75 < (x1 - x0) / max(y1 - y0, 0.01) < 1.34 or not _ring(d):
            continue
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        inside = sorted((g for g in digits if x0 < (g["bb"][0] + g["bb"][2]) / 2 < x1 and y0 < (g["bb"][1] + g["bb"][3]) / 2 < y1
                         and id(g) not in drop), key=lambda g: g["x"])
        if not 1 <= len(inside) <= 2:
            continue
        first, sz = inside[0], inside[0]["sz"]
        number = int("".join(g["c"] for g in inside))
        if not (1 <= number <= 20 and CIRCLED_SIZE[0] * sz <= max(x1 - x0, y1 - y0) <= CIRCLED_SIZE[1] * sz
                and abs((first["bb"][0] + inside[-1]["bb"][2]) / 2 - cx) <= 0.2 * sz and 0.2 * sz <= first["y"] - cy <= 0.6 * sz
                and all(g["y"] == first["y"] and g["sz"] == sz for g in inside)):
            continue
        if any(not g["c"].isspace() and all(g is not e for e in inside) and x0 < (g["bb"][0] + g["bb"][2]) / 2 < x1
               and y0 < (g["bb"][1] + g["bb"][3]) / 2 < y1 for g in glyphs):
            continue                                      # (anything else printed in it: no step's number)
        x, half = cx - CIRCLED_ADVANCE * sz / 2, CIRCLED_ADVANCE * sz / 2
        first.update({"c": chr(0x2460 + number - 1), "px": first["x"], "x": r2(x), "ring": i,
                      "bb": [r2(x), r2(min(y0, cy - half)), r2(x + 2 * half), r2(max(y1, cy + half))]})
        drop |= {id(g) for g in inside[1:]}
    return [g for g in glyphs if id(g) not in drop] if drop else glyphs


def _ring(d):
    """a drawing that is a circle's line: a stroked path of curves (a white fill under it), or a filled ring (two
    contours of curves, Higher Chemistry 2016's)"""
    curves = sum(it[0] == "c" for it in d["items"])
    if d.get("dash") or curves < 4:
        return False
    if d["stroke"] is not None:
        return d["fill"] in (None, "#ffffff")
    return curves >= 8


SUPERIOR = {"⁻": "−", "⁺": "+"}   # superior signs (named so by hand, glyph_names.json: no font has them as text)
SUPERIOR_SIZE, SUPERIOR_RISE = 0.67, 0.4   # their size, and their baseline's rise, as shares of the text's size
INKED = "()[]{}|"          # a bracket in a font whose brackets are drawn to many sizes under one code
INK_FONTS = ("mathphys",)  # (old AH Mathematics schemes' RO_MathPhys: a column vector's "(" three rows tall)
INK_ZOOM = 4               # px per pt


def _inked(page, glyphs):
    """the glyphs, each bracket of INK_FONTS with its ink's box where its ink runs past its font's box by a third or
    more (a tall variant under the plain bracket's code: its box says one line, its ink three): the rows of ink in
    the middle of its width, followed up and down from its middle without a gap, on the page drawn once"""
    todo = [g for g in glyphs if g["c"] in INKED and any(f in g["f"].lower() for f in INK_FONTS)]
    if not todo:
        return glyphs
    import numpy as np
    pix = page.get_pixmap(matrix=pymupdf.Matrix(INK_ZOOM, INK_ZOOM), colorspace=pymupdf.csGRAY, alpha=False)
    ink = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.stride)[:, :pix.width] < 128
    H, W = ink.shape
    for g in todo:
        x0, y0, x1, y1 = g["bb"]
        c0, c1 = int((x0 + 0.3 * (x1 - x0)) * INK_ZOOM), max(int((x1 - 0.3 * (x1 - x0)) * INK_ZOOM), int((x0 + 0.3 * (x1 - x0)) * INK_ZOOM) + 1)
        if c0 < 0 or c1 > W:
            continue
        rows = ink[:, c0:c1].any(1)
        mid = int((g["y"] - 0.3 * g["sz"]) * INK_ZOOM)
        if not 0 <= mid < H or not rows[mid]:
            continue
        top = bottom = mid
        while top > 0 and rows[top - 1]:
            top -= 1
        while bottom < H - 1 and rows[bottom + 1]:
            bottom += 1
        t, b = top / INK_ZOOM, (bottom + 1) / INK_ZOOM
        if b - t >= (4 / 3) * (y1 - y0):
            g["bb"] = [x0, r2(t), x1, r2(b)]
    return glyphs


def _math_italic(c):
    """a Latin letter as the mathematical italic one (U+1D434…; ℎ for h)"""
    if c == "h":
        return "ℎ"
    return chr((0x1D434 if c.isupper() else 0x1D44E) + ord(c.upper() if c.isupper() else c) - (ord("A") if c.isupper() else ord("a")))


ARROWS = set("→←↔⟶⟵")


def _shafts(glyphs):
    """a "¾" set against an arrow or against another such, on its baseline in its font, is the arrow's extender "⎯" (a
    Symbol arrow's shaft code 0xBE in a font not named Symbol, its ToUnicode saying "¾": 2022 P1 Q13's decay chain)"""
    grown = True
    while grown:
        grown = False
        for g in glyphs:
            if g["c"] != "¾":
                continue
            if any(h is not g and (h["c"] in ARROWS or h["c"] == "⎯") and h["f"] == g["f"] and abs(h["y"] - g["y"]) < 0.5
                   and min(abs(h["bb"][0] - g["bb"][2]), abs(g["bb"][0] - h["bb"][2])) < 0.3 * g["sz"] for h in glyphs):
                g["c"] = "⎯"
                grown = True
    return glyphs


def _unflip(page, glyphs):
    """glyphs printed upside down (a flipped Word text box: 2023 P2 Q14's and 2024 P1 Q22's battery signs): their box
    lies mostly under their origin; each moved to the baseline an upright glyph needs to print its ink where the
    flipped one does (the ink found in a render of the page without its line art)"""
    flipped = [g for g in glyphs if g["dir"] == [1.0, 0.0] and not g["c"].isspace() and g["y"] - g["bb"][1] < g["bb"][3] - g["y"]]
    if not flipped:
        return glyphs
    import numpy as np
    doc = pymupdf.open()
    doc.insert_pdf(page.parent, from_page=page.number, to_page=page.number)
    pg = doc[0]
    pg.add_redact_annot(pg.rect, fill=False)
    pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_REMOVE, graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED,
                        text=pymupdf.PDF_REDACT_TEXT_NONE)
    k = 8                                                     # px per pt
    for g in flipped:
        x0, y0, x1, y1 = g["bb"]
        pix = pg.get_pixmap(matrix=pymupdf.Matrix(k, k), clip=pymupdf.Rect(x0, y0, x1, y1), colorspace=pymupdf.csGRAY)
        a = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.stride)[:, :pix.width]
        rows = np.nonzero((a < 128).any(axis=1))[0]
        if not len(rows):
            continue
        top, bottom = y0 + rows[0] / k, y0 + (rows[-1] + 1) / k
        y = top + bottom - g["y"]                             # (upright, its ink spans y - (bottom - origin) up)
        g["bb"] = [x0, r2(y - (y1 - g["y"])), x1, r2(y + (g["y"] - y0))]
        g["y"] = r2(y)
    doc.close()
    return glyphs


def _settle_case(glyphs):
    """a glyph named with two letters drawn alike ("Il") takes the small one beside a small letter (on its baseline,
    within half an em), else the capital"""
    for g in glyphs:
        if len(g["c"]) == 2:
            near = [h["c"] for h in glyphs if h is not g and len(h["c"]) == 1 and abs(h["y"] - g["y"]) < 0.5
                    and min(abs(h["bb"][0] - g["bb"][2]), abs(g["bb"][0] - h["bb"][2])) < 0.5 * g["sz"]]
            g["c"] = g["c"][1] if any(c.islower() for c in near) else g["c"][0]
    return glyphs


HALO = (0.5, 0.3)     # em: a white letter this close (along, across) under the same letter in another colour is its halo


def _halos(glyphs):
    """a white letter printed under the same letter in another colour, a fraction of a point off, is the halo round a
    picture's text, not content (N5 Computing Science 2024 Q20's "Coming 16th October 2024", AH 2023 Q4's "Speed" over
    "speed": read twice before, "CCoommiinngg")"""
    grid = {}
    for g in glyphs:
        if g.get("col") != "#ffffff" and not g["c"].isspace():
            grid.setdefault((round(g["x"] / 4), round(g["y"] / 4)), []).append(g)
    def halo(g):
        if g.get("col") != "#ffffff" or g["c"].isspace():
            return False
        kx, ky = round(g["x"] / 4), round(g["y"] / 4)
        return any(h["c"].lower() == g["c"].lower() and abs(h["sz"] - g["sz"]) < 0.5 and abs(h["x"] - g["x"]) < HALO[0] * g["sz"]
                   and abs(h["y"] - g["y"]) < HALO[1] * g["sz"] for dx in (-1, 0, 1) for dy in (-1, 0, 1) for h in grid.get((kx + dx, ky + dy), []))
    return [g for g in glyphs if not halo(g)]


def _undouble(glyphs):
    """a glyph printed twice a hair apart (a fake bold) is one bold glyph; one printed again on its origin at another
    size, one glyph"""
    seen, out = {}, []
    for g in glyphs:
        if g["c"].isspace():
            out.append(g); continue
        key = (g["c"], round(g["y"] / DOUBLE), round(g["x"] / DOUBLE))
        twin = next((seen[k] for k in [key] + [(key[0], key[1] + dy, key[2] + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)]
                     if k in seen and abs(seen[k]["x"] - g["x"]) < DOUBLE and abs(seen[k]["y"] - g["y"]) < DOUBLE
                     and abs(seen[k]["sz"] - g["sz"]) <= OVERPRINT * g["sz"]), None)
        if twin is not None:
            if abs(twin["sz"] - g["sz"]) < 0.01:          # (a fake bold: the same glyph a hair over; one printed
                twin["b"] = True                          #  again at another size on its origin is a copy, no bold:
            continue                                      #  Higher Graphic Communication 2024 Q2's ⑥ read "66")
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
    """'h' or 'v' for a straight rule or a thin box, else 'shape' (rect: (x0, y0, x1, y1))"""
    for it in items:
        if it[0] == "l":
            if not (abs(it[2] - it[4]) < STRAIGHT or abs(it[1] - it[3]) < STRAIGHT):
                return "shape"
        elif it[0] == "re":
            if not (it[4] - it[2] < RULE or it[3] - it[1] < RULE):
                return "shape"
        else:
            return "shape"
    return "h" if rect[2] - rect[0] >= rect[3] - rect[1] else "v"


# boxes as (x0, y0, x1, y1) tuples: PyMuPDF's Rect arithmetic costs a hundred times more (a page of 100,000 drawings
# under a dozen clips each)
def _meet(a, b):
    return max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])


def _join(a, b):
    return min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])


def _empty(r):
    return r[0] >= r[2] or r[1] >= r[3]


def _shown(rect, items, window):
    """some of a drawing lies inside the window its clips leave (None: no clip; a clip that hides it all hides it; a
    window of no width or height, a clip along a line, shows a stroke lying along it, at its height or its x: MuPDF
    and browsers draw it, AH 2013 P1 Q13's grid lines each clipped to themselves; one crossing it, nothing)"""
    if window is None:
        return True
    r = _meet((rect[0] - 0.5, rect[1] - 0.5, rect[2] + 0.5, rect[3] + 0.5), window)   # (a straight line's box has
    along = ((window[0] >= window[2] and window[0] - 0.5 <= rect[0] and rect[2] <= window[2] + 0.5)   # no height or
             or (window[1] >= window[3] and window[1] - 0.5 <= rect[1] and rect[3] <= window[3] + 0.5))   # width)
    if _empty(r) and not (along and r[0] <= r[2] and r[1] <= r[3]):
        return False
    pts = [p for it in items for p in _ends(it)]
    if not pts or (r[0] <= rect[0] and r[1] <= rect[1] and rect[2] <= r[2] and rect[3] <= r[3]):
        return True
    g = (r[0] - 0.5, r[1] - 0.5, r[2] + 0.5, r[3] + 0.5)
    inside = lambda x, y: g[0] <= x <= g[2] and g[1] <= y <= g[3]
    if any(inside(p.x, p.y) for p in pts):
        return True
    for it in items:                                          # a line crossing the clip with both ends outside it
        if it[0] == "l":
            a, b = it[1], it[2]
            if any(inside(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) for t in (0.25, 0.5, 0.75)):
                return True
    return False


def _ends(it):
    """the points an item passes through (a curve's ends; its control points only bound it)"""
    if it[0] == "l":
        return (it[1], it[2])
    if it[0] == "c":
        return (it[1], it[4])
    if it[0] == "re":
        return (it[1].tl, it[1].br)
    if it[0] == "qu":
        return (it[1].ul, it[1].ur, it[1].ll, it[1].lr)
    return ()


def _subpaths(items):
    """a path's items in subpaths: a new one starts where an item does not begin at the last one's end, and with every
    rectangle or quad"""
    out, last = [], None
    for it in items:
        ps = _ends(it)
        if not ps:
            continue
        if it[0] in ("re", "qu") or last is None or abs(ps[0].x - last.x) > 0.01 or abs(ps[0].y - last.y) > 0.01:
            out.append([])
        out[-1].append(it)
        last = it[-1] if it[0] in ("l", "c") else None
    return out


def _box(pts):
    xs, ys = [p.x for p in pts], [p.y for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def _parts(d):
    """a drawing's shapes: its subpaths grouped where they come within SPLIT of each other -> [(items, box)], a box by
    its points: PyMuPDF's box of the path (a curve's true bounds) within the part's control points, with the part's
    own ends (the starts PyMuPDF leaves out)"""
    rect = tuple(d["rect"])
    if len(d["items"]) == 1:                              # (one item: one part; most drawings of a graph's grid)
        pts = _ends(d["items"][0])
        return [(d["items"], _join(rect, _box(pts)) if pts else rect)]
    subs = _subpaths(d["items"])
    if len(subs) < 2 or len(subs) > SPLIT_MAX:
        pts = [p for it in d["items"] for p in _ends(it)]
        return [(d["items"], _join(rect, _box(pts)) if pts else rect)]
    boxes = [_box([p for it in sp for p in _ends(it)]) for sp in subs]
    group = list(range(len(subs)))
    def find(i):
        while group[i] != i:
            group[i] = group[group[i]]
            i = group[i]
        return i
    for i, a in enumerate(boxes):
        for j in range(i + 1, len(subs)):
            b = boxes[j]
            if find(i) != find(j) and a[0] - SPLIT <= b[2] and b[0] <= a[2] + SPLIT and a[1] - SPLIT <= b[3] \
                    and b[1] <= a[3] + SPLIT:
                group[find(i)] = find(j)
    parts = {}
    for i, sp in enumerate(subs):
        parts.setdefault(find(i), []).extend(sp)
    out = []
    for items in parts.values():
        ends = _box([p for it in items for p in _ends(it)])
        ctrl = _join(_box([p for it in items for p in it[1:] if isinstance(p, pymupdf.Point)] or [rect]), ends) \
            if any(it[0] == "c" for it in items) else ends
        out.append((items, _join(_meet(rect, ctrl), ends)))
    return out


def drawings(page, ext=None):
    """a PyMuPDF page's drawings as the cache keeps them (drawings.py checks a figure's file by the same shapes); ext:
    the page's get_drawings(extended=True), when read already"""
    out = []
    stack, window = [], None
    shown = []
    for d in ext if ext is not None else page.get_drawings(extended=True):
        lv = d.get("level", 0)                                # a clip or group at level L governs what is drawn
        if d.get("type") in ("clip", "group"):                # below it, until the next one at level L or above
            stack = (stack + [None] * lv)[:lv] + [tuple(d["scissor"]) if d.get("type") == "clip" else None]
            window = None
            for c in stack:
                if c is not None:
                    window = c if window is None else _meet(window, c)
            continue
        if len(stack) > lv:
            stack = stack[:lv]
            window = None
            for c in stack:
                if c is not None:
                    window = c if window is None else _meet(window, c)
        for items, r in _parts(d):
            if _shown(r, items, window):
                if window is not None and not _empty(_meet(r, window)):
                    r = _meet(r, window)                      # (what is printed: within its clips)
                shown.append((d, items, r))
    for d, items, r in shown:
        fill, stroke = d.get("fill"), d.get("color")
        if fill is not None and hexcol(fill) == "#ffffff" and stroke is None:
            continue                                   # a white box (paints out, adds nothing)
        items = [_item(it) for it in items]
        dashed = stroke is not None and (d.get("dashes") or "[]").split("]")[0].strip("[ ")   # ("[ 4.8 1.9 ] 0")
        out.append({"k": _kind(r, items), "r": [r2(v) for v in r],
                    "fill": None if fill is None else (hexcol(fill) or "#000000"),
                    "stroke": None if stroke is None else (hexcol(stroke) or "#000000"),
                    "w": r2(d.get("width") or 0), "items": items, "sq": d.get("seqno", 0), **({"dash": 1} if dashed else {})})
    return out


def _clip_states(ext):
    """the clip window in force at each step of the page's drawing list (ext: get_drawings(extended=True)), in order:
    [(seqno, or None for a clip or group, window or None)] (as drawings() keeps them)"""
    out, stack, window = [], [], None
    for d in ext:
        lv = d.get("level", 0)
        if d.get("type") in ("clip", "group"):
            stack = (stack + [None] * lv)[:lv] + [tuple(d["scissor"]) if d.get("type") == "clip" else None]
        elif len(stack) > lv:
            stack = stack[:lv]
        else:                                             # (the stack as it was: so is its window)
            out.append((d.get("seqno"), window))
            continue
        window = None
        for c in stack:
            if c is not None:
                window = c if window is None else _meet(window, c)
        out.append((d.get("seqno"), window))
    return out


SHOWN = 0.25     # of a picture's box: a clip window set round it shows at least this much of it (a photograph placed
                 # whole and clipped to a band of it: AH 2023 P1 Q2's microwave, its box starting above the page)
OWN = 0.9        # of a clip window: its share lying on another picture, for the window to be that one's frame and not
                 # this picture's (Higher Graphic Communication 2024 Q2's tonearm, painted over the record's photograph
                 # and cut to its frame); a window lying mostly on nothing else is this one's, however far it reaches
                 # (a formula's line clipping MathType's masked bracket images: AH Mathematics 2019's schemes)


def _clipped(b, sq, states, seqs, holders=lambda w: (), own=None):
    """a picture's box as its clip shows it: the tightest window in force between the drawings painted before and after
    it that shows SHOWN of it and is no other picture's frame (holders(w): the pictures holding OWN of a window, as
    (index, area); own: this one's index), or its box (seqs: the states' sequence numbers and places, sorted)"""
    if sq is None:
        return b
    i = bisect.bisect_left(seqs, (sq, -1))
    lo = seqs[i - 1][1] if i > 0 else 0                   # (the last drawing painted before it)
    j = bisect.bisect_right(seqs, (sq, len(states)))
    hi = seqs[j][1] if j < len(seqs) else len(states)     # (the first painted after)
    area, size = (b[2] - b[0]) * (b[3] - b[1]), lambda m: (m[2] - m[0]) * (m[3] - m[1])
    def framed(w):                                        # (the window another picture's: lying on it, more than on b)
        on = size(_meet(w, b))
        return any(a > on for n, a in holders(w) if n != own)
    wins = dict.fromkeys(w for _, w in states[lo:hi] if w is not None and not _empty(_meet(w, b))
                         and size(_meet(w, b)) >= SHOWN * area)
    wins = [w for w in wins if not framed(w)]
    return _meet(b, min(wins, key=lambda w: (w[2] - w[0]) * (w[3] - w[1]))) if wins else b


class _Grid:
    """a page's picture boxes, for the pictures a window lies on: holders(w) -> the indices of those holding OWN of it,
    each window looked up once (a page can hold 20,972 pictures, each clipped: Higher 2023 P2's dots), through a
    GRID-pt grid for a small window and the boxes by size for a large one (only a picture that large can hold it)"""
    GRID = 64.0
    CELLS = 16       # a window over more grid cells than this: looked up by size

    def __init__(self, boxes):
        self.boxes, self.cells, self.found = boxes, {}, {}
        size = lambda r: (r[2] - r[0]) * (r[3] - r[1])
        self.by_size = sorted(range(len(boxes)), key=lambda n: -size(boxes[n]))
        self.sizes = [-size(boxes[n]) for n in self.by_size]
        for n, b in enumerate(boxes):
            for cell in self._cells(b):
                self.cells.setdefault(cell, []).append(n)

    def _cells(self, r):
        g = self.GRID
        return ((i, j) for i in range(int(r[0] // g), int(r[2] // g) + 1) for j in range(int(r[1] // g), int(r[3] // g) + 1))

    def holders(self, w):
        if w not in self.found:
            area = (w[2] - w[0]) * (w[3] - w[1])
            g = self.GRID
            if (int(w[2] // g) - int(w[0] // g) + 1) * (int(w[3] // g) - int(w[1] // g) + 1) <= self.CELLS:
                near = {n for cell in self._cells(w) for n in self.cells.get(cell, ())}
            else:                                         # (the boxes at least OWN of the window's size)
                near = self.by_size[:bisect.bisect_right(self.sizes, -OWN * area)]
            meets = ((n, _meet(w, self.boxes[n])) for n in near)
            self.found[w] = sorted((n, (m[2] - m[0]) * (m[3] - m[1])) for n, m in meets
                                   if not _empty(m) and (m[2] - m[0]) * (m[3] - m[1]) >= OWN * area)
        return self.found[w]


def _pictures(page, ext):
    infos = page.get_image_info(xrefs=True, hashes=True)
    if not infos:                                         # (no pictures: no pass over the page for their order)
        return []
    painted = {}                                          # when each is painted: by its box, in painting order
    for k, (kind, r) in enumerate(page.get_bboxlog()):
        if kind == "fill-image":
            painted.setdefault(tuple(round(v) for v in r), []).append(k)
    out, states, boxes = [], None, [im["bbox"] for im in infos]
    grid = _Grid(boxes)                                   # (a page can hold 20,972 pictures: Higher 2023 P2's dots)
    for k, im in enumerate(infos):
        b = im["bbox"]
        dg = im.get("digest")
        seen = painted.get(tuple(round(v) for v in b))
        sq = seen.pop(0) if seen else None
        if states is None:
            states = _clip_states(ext)
            seqs = sorted((q, k) for k, (q, _) in enumerate(states) if q is not None)
        b = _clipped(b, sq, states, seqs, grid.holders, k)
        out.append({"r": [r2(v) for v in b], "xref": im.get("xref", 0),
                    "digest": dg.hex() if isinstance(dg, (bytes, bytearray)) else (dg or ""),
                    "px": [im.get("width", 0), im.get("height", 0)],
                    **({"sq": sq} if sq is not None else {}), **({"mask": 1} if im.get("has-mask") else {})})
    return out


_stamps = {}


def _stamp(src):
    """what a document's pages are made from: the PDF (size and time), this module's VERSION, the code tables its
    characters are read through (symbols.py: a Wingdings code added) and the names table's names for this document's
    glyphs (a name added for another document leaves its pages alone)"""
    if src not in _stamps:
        from converter import symbols
        from converter.store import module_stamp
        path = pdf_path(src)
        h = hashlib.sha1(f"{VERSION}:{module_stamp(symbols.__file__)}:{os.path.getsize(path)}:"
                         f"{int(os.path.getmtime(path))}".encode())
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
        ext = page.get_drawings(extended=True)            # (read once: the drawings and the pictures' clips)
        ds = drawings(page, ext)
        out.append({"w": r2(page.rect.width), "h": r2(page.rect.height), "glyphs": _circled(_inked(page, _glyphs(page, named)), ds),
                    "drawings": ds, "pictures": _pictures(page, ext)})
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
            order = sorted(((it[box][1] + it[box][3]) / 2, k) for k, it in enumerate(items))   # (by height, then page
            placed = [(y, k, items[k]) for y, k in order]                                       # order; tuples alone)
            out.append(([t[0] for t in placed], placed))
        _heights[(src, page)] = out
    return _heights[(src, page)]


def band(index, rect, pad):
    """the items whose centres can lie in rect (grown by pad) from by_height's index, in page order: [(index, item)]"""
    ys, placed = index
    lo, hi = bisect.bisect_left(ys, rect[1] - pad - 1e-6), bisect.bisect_right(ys, rect[3] + pad + 1e-6)
    got = {k: it for _, k, it in placed[lo:hi]}
    return [(k, got[k]) for k in sorted(got)]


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
