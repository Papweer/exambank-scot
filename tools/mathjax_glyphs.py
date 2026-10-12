"""The papers' glyphs for MathJax (docs/converter_plan.md, "MathJax"): the 2016+ papers set formulas with MathType,
variables and upright letters in Times New Roman (MathJax's Termes is its clone, kept), numbers in Trebuchet MS and
operators and brackets in Symbol. This writes those glyphs in MathJax's font format, which tools/mathcheck.mjs puts
over Termes's in the normal variant:

  .venv/bin/python tools/mathjax_glyphs.py   -> tools/mathjax_glyphs.json  {"normal": {code: [h, d, w, {"p": path}]}}

Digits come from sqa-font (the papers' Trebuchet 2010 digits); = + − × ⋅ ± ( ) [ ] from the installed Symbol (the
papers' SymbolMT). Heights, depths and widths are in em, paths in thousandths of an em, y up (Termes's own form).
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from common import ROOT, SITE_DIR
from sqa_font import SYSTEM_DIRS, SYMBOL_FILE

OUT = os.path.join(ROOT, "tools", "mathjax_glyphs.json")
DIGITS = "0123456789"
SYMBOL = {"=": 0x3D, "+": 0x2B, "−": 0x2D, "×": 0xB4, "⋅": 0xD7, "±": 0xB1, "(": 0x28, ")": 0x29, "[": 0x5B, "]": 0x5D}


def _glyph(font, name):
    gs = font.getGlyphSet()
    scale = 1000 / font["head"].unitsPerEm
    pen = SVGPathPen(gs, ntos=lambda v: f"{round(v)}")
    gs[name].draw(TransformPen(pen, (scale, 0, 0, scale, 0, 0)))
    bp = BoundsPen(gs)
    gs[name].draw(bp)
    x0, y0, x1, y1 = bp.bounds or (0, 0, 0, 0)
    upem = font["head"].unitsPerEm
    w = font["hmtx"][name][0] / upem
    p = pen.getCommands()                              # MathJax writes the leading M itself
    return [round(y1 / upem, 3), round(-y0 / upem, 3), round(w, 3), {"p": p[1:] if p.startswith("M") else p}]


def main():
    sqa = TTFont(os.path.join(SITE_DIR, "fonts", "sqa-font-Regular.ttf"))
    cmap = sqa.getBestCmap()
    normal = {}
    for c in DIGITS:
        normal[ord(c)] = _glyph(sqa, cmap[ord(c)])
    path = next(os.path.join(d, SYMBOL_FILE) for d in SYSTEM_DIRS if os.path.exists(os.path.join(d, SYMBOL_FILE)))
    sym = TTFont(path)
    scmap = next(t.cmap for t in sym["cmap"].tables if (t.platformID, t.platEncID) == (3, 0))
    for c, code in SYMBOL.items():
        normal[ord(c)] = _glyph(sym, scmap[0xF000 | code])
    json.dump({"normal": normal}, open(OUT, "w"), separators=(",", ":"))
    print(f"{len(normal)} glyphs -> {os.path.relpath(OUT, ROOT)}")


if __name__ == "__main__":
    main()
