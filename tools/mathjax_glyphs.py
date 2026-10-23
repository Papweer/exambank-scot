"""The papers' glyphs for MathJax (docs/converter.md, "MathJax"): the 2016+ papers set formulas with MathType,
variables and upright letters in Times New Roman (MathJax's Termes is its clone, kept), numbers in Trebuchet MS and
operators and brackets in Symbol. This writes those glyphs in MathJax's font format, which tools/mathcheck.mjs puts
over Termes's in the normal variant:

  .venv/bin/python tools/mathjax_glyphs.py   -> shared/mathjax/glyphs.json  {"number": NUMBER, "normal": {code: [h, d,
                                                                            w, {"p": path}]}, "arrows": {…}, "delimiters": {…}}

Digits come from sqa-font (Trebuchet MS's, traced, on Trebuchet 2010's widths), at NUMBER of the size (MathType sets numbers at 11 pt
in 12 pt maths: shared/mathjax/style.json "number", written beside them as "number": site/js/core/mjtune.js draws Termes's
digits at the same share, so a formula's `num` sizes both faces alike), and so do the circled numbers ① to ⑳ at full size (a step's number
over a reaction's arrow read into a formula: Termes has none); "letters": its upright Latin and Greek letters at full size, which
a formula printed with its upright letters in a sans face draws in place of Termes's (its `letters`: "sans"; the 2022
Higher paper's decay series, the units and nuclides typed in Trebuchet); "largeop": ∫ ∑ ∏ from Symbol at 1.5 em, as
MathType sets them large, which a display-style operator (\\mathop{\\displaystyle\\int}: tex.py) draws in place of
Termes's; = + − × ⋅ ± ( ) [ ] and the bracket pieces
⎛⎜⎝ ⎞⎟⎠ ⎡⎢⎣ ⎤⎥⎦ from
Symbol (the papers' SymbolMT), traced (tools/trace_font.py: shared/fonts/traced/symbol-Regular.ttf), by its codes. "arrows": → ← ↔ ⇒ ⇐ ⇔ from Symbol (0.99 em, as the papers print them:
Termes's are 0.85), their long forms ⟶ ⟵ ⟷ ⟹ ⟸ ⟺ the same lengthened to TeX's 1.6 em (lengthened: a formula's own arrow
length draws its arrows the same way, tools/mathcheck.mjs), put over the normal variant's alone (a labelled arrow,
\\xrightarrow, is stretched from Termes's pieces, which stay). Heights, depths and widths are in em, paths in
thousandths of an em, y up (Termes's own form). "delimiters": each bracket taller than its plain glyph is built from the
pieces (curved ends, a straight middle: MathType's), not from Termes's larger curved sizes.
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from common import MATHJAX_GLYPHS, MATHJAX_STYLE, SITE_DIR
import trace_font

OUT = MATHJAX_GLYPHS
DIGITS = "0123456789"
CIRCLED = [chr(c) for c in range(0x2460, 0x2474)]
LETTERS = [chr(c) for c in [*range(0x41, 0x5B), *range(0x61, 0x7B), *range(0x391, 0x3AA), *range(0x3B1, 0x3CA)]
           if c != 0x3A2]
SYMBOL = {"=": 0x3D, "+": 0x2B, "−": 0x2D, "×": 0xB4, "⋅": 0xD7, "±": 0xB1, "(": 0x28, ")": 0x29, "[": 0x5B, "]": 0x5D,
          "⎛": 0xE6, "⎜": 0xE7, "⎝": 0xE8, "⎡": 0xE9, "⎢": 0xEA, "⎣": 0xEB,
          "⎞": 0xF6, "⎟": 0xF7, "⎠": 0xF8, "⎤": 0xF9, "⎥": 0xFA, "⎦": 0xFB}
ARROWS = {"→": 0xAE, "←": 0xAC, "↔": 0xAB, "⇒": 0xDE, "⇐": 0xDC, "⇔": 0xDB}
LARGEOP = {"∫": 0xF2, "∑": 0xE5, "∏": 0xD5}   # MathType's big operators: Symbol's at LARGEOP_EM
LARGEOP_EM = 1.5
LONG = {"⟶": "→", "⟵": "←", "⟷": "↔", "⟹": "⇒", "⟸": "⇐", "⟺": "⇔"}   # a long arrow: its arrow at LONG_EM
LONG_EM = 1.6
STRETCH = {"(": "⎛⎜⎝", ")": "⎞⎟⎠", "[": "⎡⎢⎣", "]": "⎤⎥⎦"}
PAD = {"⋅": 0.05}      # em either side of a glyph: the decimal point (\cdot), which the papers print as MathType's
                       # Symbol dot with 0.1 em either side, or as Times' or Trebuchet's dot 0.33-0.37 em wide (Symbol's
                       # is 0.25): halfway to each (the point's step to the next digit printed 0.09 em longer at median)
NUMBER = json.load(open(MATHJAX_STYLE))["number"]


def _glyph(font, name, k=1.0, pad=0.0):
    gs = font.getGlyphSet()
    scale = 1000 / font["head"].unitsPerEm * k
    pen = SVGPathPen(gs, ntos=lambda v: f"{round(v)}")
    gs[name].draw(TransformPen(pen, (scale, 0, 0, scale, pad * 1000, 0)))
    bp = BoundsPen(gs)
    gs[name].draw(bp)
    x0, y0, x1, y1 = bp.bounds or (0, 0, 0, 0)
    upem = font["head"].unitsPerEm
    w = font["hmtx"][name][0] / upem
    p = pen.getCommands()                              # MathJax writes the leading M itself
    return [round(k * y1 / upem, 3), round(-k * y0 / upem, 3), round(k * w + 2 * pad, 3),
            {"p": p[1:] if p.startswith("M") else p}]


ARGS = {"M": "xy", "L": "xy", "T": "xy", "H": "x", "V": "y", "Q": "xyxy", "S": "xyxy", "C": "xyxyxy", "Z": ""}


def lengthened(glyph, length):
    """an arrow glyph drawn `length` em long: every point right of its middle moved on (the shaft grows, its heads are
    as they were; tools/mathcheck.mjs does the same for a formula's own arrow length)"""
    h, d, w, opts = glyph
    dx, mid, cmd, k = (length - w) * 1000, w * 500, "M", 0

    def move(m):
        nonlocal cmd, k
        if m.group(1):
            cmd, k = m.group(1), 0
            return cmd
        axis = ARGS[cmd][k % len(ARGS[cmd])]
        k += 1
        n = float(m.group(2))
        return str(round(n + dx)) if axis == "x" and n > mid else m.group(2)
    path = re.sub(r"([MLTHVQSCZ])|(-?[\d.]+)", move, opts["p"])
    return [h, d, round(length, 3), {**opts, "p": path}]


def main():
    sqa = TTFont(os.path.join(SITE_DIR, "fonts", "sqa-font-Regular.ttf"))
    cmap = sqa.getBestCmap()
    normal = {}
    for c in DIGITS:
        normal[ord(c)] = _glyph(sqa, cmap[ord(c)], NUMBER)
    for c in CIRCLED:
        normal[ord(c)] = _glyph(sqa, cmap[ord(c)])
    sym = TTFont(trace_font.traced_file("symbol", "Regular"))
    scmap = sym.getBestCmap()
    name = lambda code: scmap[ord(trace_font.symbol_code(code))]   # (Symbol's code -> its character's traced glyph)
    for c, code in SYMBOL.items():
        normal[ord(c)] = _glyph(sym, name(code), pad=PAD.get(c, 0.0))
    arrows = {ord(c): _glyph(sym, name(code)) for c, code in ARROWS.items()}
    for c, arrow in LONG.items():
        arrows[ord(c)] = lengthened(arrows[ord(arrow)], LONG_EM)
    delimiters = {ord(c): {"sizes": [round(normal[ord(c)][0] + normal[ord(c)][1], 3)],      # beyond the plain glyph:
                           "stretch": [ord(p) for p in parts]} for c, parts in STRETCH.items()}  # the pieces
    letters = {ord(c): _glyph(sqa, cmap[ord(c)]) for c in LETTERS if ord(c) in cmap}
    largeop = {ord(c): _glyph(sym, name(code), LARGEOP_EM) for c, code in LARGEOP.items()}
    json.dump({"number": NUMBER, "normal": normal, "arrows": arrows, "delimiters": delimiters, "letters": letters, "largeop": largeop},
              open(OUT, "w"), separators=(",", ":"))
    print(f"{len(normal)} glyphs, {len(arrows)} arrows, {len(letters)} letters and {len(largeop)} large operators -> "
          f"{os.path.relpath(OUT)}")


if __name__ == "__main__":
    main()
