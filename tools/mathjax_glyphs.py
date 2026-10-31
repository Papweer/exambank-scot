"""The papers' glyphs for MathJax (docs/converter/4_formulas.md, "MathJax"): the papers set formulas with MathType,
variables and upright letters in Times New Roman (italic Latin and Greek 90% and 80% of their formulas' letters, upright
Latin 69%), upright Greek, operators and brackets in Symbol (81%, 80%), numbers in Trebuchet MS or Times New Roman.
This writes those glyphs in MathJax's font format, which site/js/core/mjtune.js puts over Termes's in the normal
variant (Termes is a clone of Linotype's Times, on its widths, not Times New Roman's):

  .venv/bin/python tools/mathjax_glyphs.py   -> shared/mathjax/glyphs.json  {"number": NUMBER, "normal": {code: [h, d,
                                                                            w, {"p": path}]}, "arrows": {…}, "delimiters": {…}}

Letters: Times New Roman's, traced (tools/trace_font.py: shared/fonts/traced/times-*.ttf), at MathJax's mathematical
codes (italic, bold, bold italic: Latin and Greek; h italic at U+210E), its upright Latin at the plain codes; an italic
glyph's italic correction its ink past its advance ("ic": MathType sets a superscript after it); upright Greek is
Symbol's, and the relations, signs and braces the papers print in it (SYMBOL_MORE); MT Extra's ℓ, …, ∘; Times New
Roman's slash, !, %, ;, :, the comma and ½. "serif": the digits and points in Times New Roman at NUMBER, which a formula printing its numbers in Times
draws (its `digits`: "serif").
Digits come from sqa-font (Trebuchet MS's, traced, on Trebuchet 2010's widths), at NUMBER of the size (MathType sets numbers at 11 pt
in 12 pt maths: shared/mathjax/style.json "number", written beside them as "number": site/js/core/mjtune.js draws Termes's
digits at the same share, so a formula's `num` sizes both faces alike), and so do the circled numbers ① to ⑳ at full size (a step's number
over a reaction's arrow read into a formula: Termes has none); "letters": its upright Latin and Greek letters at full size, which
a formula printed with its upright letters in a sans face draws in place of Termes's (its `letters`: "sans"; the 2022
Higher paper's decay series, the units and nuclides typed in Trebuchet); "largeop": ∫ ∑ ∏ from Symbol at 1.5 em, as
MathType sets them large, which a display-style operator (\\mathop{\\displaystyle\\int}: maths/latex.ts) draws in place of
Termes's; = + − × ⋅ ± ( ) [ ] and the bracket pieces
⎛⎜⎝ ⎞⎟⎠ ⎡⎢⎣ ⎤⎥⎦ from
Symbol (the papers' SymbolMT), traced (tools/trace_font.py: shared/fonts/traced/symbol-Regular.ttf), by its codes. "arrows": → ← ↔ ⇒ ⇐ ⇔ from Symbol (0.99 em, as the papers print them:
Termes's are 0.85), their long forms ⟶ ⟵ ⟷ ⟹ ⟸ ⟺ the same lengthened to TeX's 1.6 em (lengthened: a formula's own arrow
length draws its arrows the same way, pipeline/maths/settings.ts), put over the normal variant's alone (a labelled arrow,
\\xrightarrow, is stretched from Termes's pieces, which stay). Heights, depths and widths are in em, paths in
thousandths of an em, y up (Termes's own form). "delimiters": each bracket taller than its plain glyph is built from the
pieces (curved ends, a straight middle: MathType's), not from Termes's larger curved sizes; a tall ∫ (\\tallint) is too.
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
DIGITS = "0123456789.·"   # (and the points between them, a text face's: drawn with the digits, in their face)
CIRCLED = [chr(c) for c in range(0x2460, 0x2474)]
LETTERS = [chr(c) for c in [*range(0x41, 0x5B), *range(0x61, 0x7B), *range(0x391, 0x3AA), *range(0x3B1, 0x3CA)]
           if c != 0x3A2]
SYMBOL = {"=": 0x3D, "+": 0x2B, "−": 0x2D, "×": 0xB4, "⋅": 0xD7, "±": 0xB1, "(": 0x28, ")": 0x29, "[": 0x5B, "]": 0x5D,
          "⎛": 0xE6, "⎜": 0xE7, "⎝": 0xE8, "⎡": 0xE9, "⎢": 0xEA, "⎣": 0xEB,
          "⎞": 0xF6, "⎟": 0xF7, "⎠": 0xF8, "⎤": 0xF9, "⎥": 0xFA, "⎦": 0xFB,
          "∫": 0xF2, "⌠": 0xF3, "⎮": 0xF4, "⌡": 0xF5}
ARROWS = {"→": 0xAE, "←": 0xAC, "↔": 0xAB, "⇒": 0xDE, "⇐": 0xDC, "⇔": 0xDB}
LARGEOP = {"∫": 0xF2, "∑": 0xE5, "∏": 0xD5}   # MathType's big operators: Symbol's at LARGEOP_EM
LARGEOP_EM = 1.5
LONG = {"⟶": "→", "⟵": "←", "⟷": "↔", "⟹": "⇒", "⟸": "⇐", "⟺": "⇔"}   # a long arrow: its arrow at LONG_EM
LONG_EM = 1.6
STRETCH = {"(": "⎛⎜⎝", ")": "⎞⎟⎠", "[": "⎡⎢⎣", "]": "⎤⎥⎦", "{": "⎧⎪⎩⎨", "}": "⎫⎪⎭⎬", "∫": "⌠⎮⌡"}   # (top, extender, foot, middle)
SYMBOL_MORE = "∈∉<>≥≤≠≈°∴∝∞•÷∂∇{}⊂⊃∪∩∠⊥⎧⎨⎩⎫⎬⎭⎪"   # Symbol's, by the character (the papers print them in it: 52-100%)
ALIKE = {"∆": "Δ"}                                    # (the increment as Symbol's Delta)
MTEXTRA = "ℓ…∘⋯⋮ℝℤℚℕℂ∓"                               # MT Extra's (ℓ 92%, … 82%, ∘ 100%)
TIMES = "/!%;:,½\""                                   # Times New Roman's (the slash 34% and Imprint's and Times' more, ! 91%)
PAD = {}               # em either side of a glyph (none: MathType's operator dot \cdot is Symbol's as printed, spaced by
                       # style.json's cdot; a text face's point, "·" or ".", is drawn with the digits)
NUMBER = json.load(open(MATHJAX_STYLE))["number"]
UPPER = [c for c in range(0x391, 0x3AA) if c != 0x3A2]   # Greek capitals and small letters (with final sigma), in
LOWER = list(range(0x3B1, 0x3CA))                        # Unicode's order, as the mathematical blocks keep it


def math_codes():
    """{(style, code): the character it draws}: Latin and Greek at MathJax's mathematical codes, by Times New Roman's
    style (U+1D455, italic h, is U+210E; the Greek blocks' ϴ in the capitals' unused slot is left out)"""
    out = {}
    for style, latin, greek in [("Italic", 0x1D434, 0x1D6E2), ("Bold", 0x1D400, 0x1D6A8), ("BoldItalic", 0x1D468, 0x1D71C)]:
        for k, c in enumerate([*range(0x41, 0x5B), *range(0x61, 0x7B)]):
            out[(style, 0x210E if style == "Italic" and latin + k == 0x1D455 else latin + k)] = c
        for k, c in enumerate(range(0x391, 0x3AA)):   # (0x3A2's slot is ϴ: none in Times New Roman)
            if c != 0x3A2: out[(style, greek + k)] = c
        for k, c in enumerate(LOWER):
            out[(style, greek + 26 + k)] = c
    for c in [*range(0x41, 0x5B), *range(0x61, 0x7B)]:
        out[("Regular", c)] = c
    return out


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


def italic(font, name):
    """an italic glyph with its italic correction: its ink past its advance, em"""
    g = _glyph(font, name)
    bp = BoundsPen(font.getGlyphSet())
    font.getGlyphSet()[name].draw(bp)
    over = (bp.bounds[2] - font["hmtx"][name][0]) / font["head"].unitsPerEm if bp.bounds else 0
    if over > 0.005: g[3]["ic"] = round(over, 3)
    return g


ARGS = {"M": "xy", "L": "xy", "T": "xy", "H": "x", "V": "y", "Q": "xyxy", "S": "xyxy", "C": "xyxyxy", "Z": ""}


def lengthened(glyph, length):
    """an arrow glyph drawn `length` em long: every point right of its middle moved on (the shaft grows, its heads are
    as they were; pipeline/maths/settings.ts measures a formula's own arrow length)"""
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
    for c in SYMBOL_MORE:
        if ord(c) in scmap: normal[ord(c)] = _glyph(sym, scmap[ord(c)])
    for c, like in ALIKE.items():
        normal[ord(c)] = _glyph(sym, scmap[ord(like)])
    mte = TTFont(trace_font.traced_file("mtextra", "Regular")); mcmap = mte.getBestCmap()
    for c in MTEXTRA:
        if ord(c) in mcmap: normal[ord(c)] = _glyph(mte, mcmap[ord(c)])
    arrows = {ord(c): _glyph(sym, name(code)) for c, code in ARROWS.items()}
    for c, arrow in LONG.items():
        arrows[ord(c)] = lengthened(arrows[ord(arrow)], LONG_EM)
    delimiters = {ord(c): {"sizes": [round(normal[ord(c)][0] + normal[ord(c)][1], 3)] if c != "∫" else [],   # beyond the
                           "stretch": [ord(p) for p in parts]} for c, parts in STRETCH.items()}  # plain glyph, the pieces (∫: at any height)
    delimiters[ord("∫")]["HDW"] = normal[ord("⌠")][:3]   # (its box its pieces', not Termes's 0.8 em wide one they stood centred in)
    letters = {ord(c): _glyph(sqa, cmap[ord(c)]) for c in LETTERS if ord(c) in cmap}
    times = {st: TTFont(trace_font.traced_file("times", st)) for st in ["Regular", "Italic", "Bold", "BoldItalic"]}
    for (st, code), c in math_codes().items():           # Times New Roman's letters, MathType's
        f = times[st]; tm = f.getBestCmap()
        if c in tm: normal[code] = italic(f, tm[c]) if "Italic" in st else _glyph(f, tm[c])
    for c in [*UPPER, *LOWER]:                            # upright Greek: Symbol's
        if c in scmap: normal[c] = _glyph(sym, scmap[c])
    tr = times["Regular"].getBestCmap()
    serif = {ord(c): _glyph(times["Regular"], tr[ord(c)], NUMBER) for c in DIGITS if ord(c) in tr}
    for c in TIMES:
        if ord(c) in tr: normal[ord(c)] = _glyph(times["Regular"], tr[ord(c)])
    largeop = {ord(c): _glyph(sym, name(code), LARGEOP_EM) for c, code in LARGEOP.items()}
    json.dump({"number": NUMBER, "normal": normal, "arrows": arrows, "delimiters": delimiters, "letters": letters, "largeop": largeop, "serif": serif},
              open(OUT, "w"), separators=(",", ":"))
    print(f"{len(normal)} glyphs, {len(arrows)} arrows, {len(letters)} letters and {len(largeop)} large operators -> "
          f"{os.path.relpath(OUT)}")


if __name__ == "__main__":
    main()
