"""sqa-font as written into site/fonts/ (tools/sqa_font.py): the metrics the layout model measures with are the fonts'
own, the four styles and their WOFF2 copies hold the same characters, and the made circled numbers enclose their
digits."""
import json, os
import pytest
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
from common import SITE_DIR

FONTS = os.path.join(SITE_DIR, "fonts")
STYLES = ["Regular", "Bold", "Italic", "BoldItalic"]
METRICS = json.load(open(os.path.join(FONTS, "sqa-font-metrics.json")))


def _font(style, ext="ttf"):
    return TTFont(os.path.join(FONTS, f"sqa-font-{style}.{ext}"))


def _kerning(font):
    """{pair of characters: value} from the font's GPOS pair adjustments"""
    chars = {}                                                # (a glyph can stand for several characters: O and Ο)
    for u, g in font.getBestCmap().items():
        chars.setdefault(g, []).append(chr(u))
    out = {}
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            if sub.Format != 1:
                continue
            for first, pairs in zip(sub.Coverage.glyphs, sub.PairSet):
                for rec in pairs.PairValueRecord:
                    out.update({a + b: rec.Value1.XAdvance for a in chars[first] for b in chars[rec.SecondGlyph]})
    return out


@pytest.mark.parametrize("style", STYLES)
def test_the_metrics_are_the_fonts_own(style):
    font, m = _font(style), METRICS[style]
    assert (m["upem"], m["ascent"], m["descent"]) == (font["head"].unitsPerEm, font["hhea"].ascent, font["hhea"].descent)
    assert m["adv"] == {chr(u): font["hmtx"][g][0] for u, g in font.getBestCmap().items()}
    assert m["kern"] == _kerning(font)


def test_every_style_and_its_woff2_hold_the_same_characters():
    chars = {(style, ext): set(_font(style, ext).getBestCmap()) for style in STYLES for ext in ["ttf", "woff2"]}
    assert len({frozenset(c) for c in chars.values()}) == 1


@pytest.mark.parametrize("style", STYLES)
def test_a_circled_number_encloses_its_digits(style):
    font = _font(style)
    cmap, glyphs = font.getBestCmap(), font.getGlyphSet()

    def box(u):
        pen = BoundsPen(glyphs)
        glyphs[cmap[u]].draw(pen)
        return pen.bounds

    for n in range(1, 21):
        x0, y0, x1, y1 = box(0x2460 + n - 1)
        width = sum(font["hmtx"][cmap[ord(d)]][0] for d in str(n))
        assert x1 - x0 > 0.9 * width and y1 - y0 > 1.0 * font["head"].unitsPerEm   # (a circle about 1.1 em across)
        assert 0 <= x0 and x1 <= font["hmtx"][cmap[0x2460 + n - 1]][0]               # (inside its own advance)
