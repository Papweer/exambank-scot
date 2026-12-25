"""sqa-font, sqa-scheme, sqa-code and sqa-serif as written into site/fonts/ (tools/sqa_font.py): the metrics the layout
model measures with are the fonts' own, each family's four styles and their WOFF2 copies hold the same characters, the
made circled numbers enclose their digits, sqa-scheme is sqa-font on its own widths, unkerned, sqa-code is a fixed-width
face on sqa-font's baselines (Courier New's design, traced), sqa-serif sits on them too (Times New Roman's), and no name
in them is another's (the fonts are traced: tools/trace_font.py), their embedding unrestricted."""
import json, os
import pytest
from fontTools.ttLib import TTFont
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.boundsPen import BoundsPen
from common import SITE_DIR

FONTS = os.path.join(SITE_DIR, "fonts")
if not os.path.exists(os.path.join(FONTS, "metrics.json")):
    pytest.skip("needs site/fonts, which the public repository leaves out", allow_module_level=True)
STYLES = ["Regular", "Bold", "Italic", "BoldItalic"]
FACES = [("sqa-font", s, s) for s in STYLES] + [(f, s, p + s) for f, p in [("sqa-scheme", "Scheme"), ("sqa-code", "Code"),
                                                                                   ("sqa-serif", "Serif")]
                                                for s in STYLES]   # (family, style, key)
METRICS = json.load(open(os.path.join(FONTS, "metrics.json")))


def _font(style, ext="ttf", family="sqa-font"):
    return TTFont(os.path.join(FONTS, f"{family}-{style}.{ext}"))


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


def _variants(font):
    """{a sign and its selector: its glyph} from the cmap's variation sequences (format 14: a sign printed at two widths,
    its other one; a glyph of None is the sign's own)"""
    cmap = font.getBestCmap()
    return {chr(u) + chr(vs): g or cmap[u] for t in font["cmap"].tables if t.format == 14
            for vs, pairs in t.uvsDict.items() for u, g in pairs}


@pytest.mark.parametrize("family, style, key", FACES)
def test_the_metrics_are_the_fonts_own(family, style, key):
    font, m = _font(style, family=family), METRICS[key]
    assert (m["upem"], m["ascent"], m["descent"]) == (font["head"].unitsPerEm, font["hhea"].ascent, font["hhea"].descent)
    glyphs = {chr(u): g for u, g in font.getBestCmap().items()} | _variants(font)
    assert m["adv"] == {c: font["hmtx"][g][0] for c, g in glyphs.items()}
    assert m["kern"] == (_kerning(font) if "GPOS" in font else {})


@pytest.mark.parametrize("family", ["sqa-font", "sqa-scheme"])
@pytest.mark.parametrize("light, heavy", [("Regular", "Bold"), ("Italic", "BoldItalic")])
def test_a_bold_tick_or_cross_is_heavier_on_the_same_width(family, light, heavy):
    def ink(font, sign):
        pen = AreaPen(glyphs := font.getGlyphSet())
        name = font.getBestCmap()[ord(sign)] if len(sign) == 1 else _variants(font)[sign]
        glyphs[name].draw(pen)
        return abs(pen.value), font["hmtx"][name][0]
    a, b = _font(light, family=family), _font(heavy, family=family)
    for sign in ("✓", "✗", "✓\ufe00", "✗\ufe00"):      # (Wingdings' and Wingdings 2's, which Word strokes)
        (thin, w), (thick, wb) = ink(a, sign), ink(b, sign)
        assert thick > 1.2 * thin and w == wb, sign
    assert ink(a, "✓\ufe01") == ink(b, "✓\ufe01")       # (Zapf Dingbats' prints alike in a bold line)


@pytest.mark.parametrize("family", ["sqa-font", "sqa-scheme", "sqa-code", "sqa-serif"])
def test_every_style_and_its_woff2_hold_the_same_characters(family):
    chars = {(style, ext): set(_font(style, ext, family).getBestCmap()) for style in STYLES for ext in ["ttf", "woff2"]}
    assert len({frozenset(c) for c in chars.values()}) == 1


def test_sqa_scheme_is_sqa_font_on_its_own_widths():
    for style in STYLES:
        text, m = METRICS[style], METRICS["Scheme" + style]
        assert set(_font(style, family="sqa-scheme").getBestCmap()) == set(_font(style).getBestCmap())
        assert (m["ascent"], m["descent"], m["upem"]) == (text["ascent"], text["descent"], text["upem"])
        assert m["kern"] == {} and m["adv"] != text["adv"]


def test_sqa_code_is_fixed_width_on_sqa_fonts_baselines():
    text, chars = METRICS["Regular"], set(_font("Regular").getBestCmap())
    for style in STYLES:
        m, font = METRICS["Code" + style], _font(style, family="sqa-code")
        assert set(m["adv"].values()) == {round(0.6 * m["upem"])}            # (Courier New's widths)
        assert (m["ascent"], m["descent"], m["upem"]) == (text["ascent"], text["descent"], text["upem"])
        assert set(font.getBestCmap()) <= chars and {ord(c) for c in "{}[]<>;=+-*/_#\\"} <= set(font.getBestCmap())


def test_sqa_serif_sits_on_sqa_fonts_baselines():
    text, chars = METRICS["Regular"], set(_font("Regular").getBestCmap())
    for style in STYLES:
        m, font = METRICS["Serif" + style], _font(style, family="sqa-serif")
        assert (m["ascent"], m["descent"], m["upem"]) == (text["ascent"], text["descent"], text["upem"])
        assert set(font.getBestCmap()) <= chars and {ord(c) for c in "{}[]<>;=+-*/_#\\"} <= set(font.getBestCmap())
        assert m["adv"][" "] == m["upem"] // 4                                  # (Times New Roman's widths)


@pytest.mark.parametrize("family, style, key", FACES)
def test_no_name_is_anothers_and_embedding_is_unrestricted(family, style, key):
    font = _font(style, family=family)
    names = {n.nameID: n.toUnicode() for n in font["name"].names}
    assert names[1] == names[16] == family
    assert not any(w in v for v in names.values() for w in ("Microsoft", "Monotype", "Trebuchet", "Courier", "Symbol", "Times"))
    assert font["OS/2"].fsType == 0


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


def test_a_style_too_thin_to_judge_goes_with_its_document():
    import sqa_font
    aw, to = (65, 119), (84, 111)
    strong = {"Regular": {aw: -60.0, to: -100.0}, "Bold": {aw: -30.0}}
    plain = {"Regular": {aw: [0.0] * 8, to: [0.0] * 4}, "Bold": {aw: [0.0]}}
    kerned = {"Regular": {aw: [-60.0] * 8, to: [-100.0] * 4}, "Bold": {aw: [0.0]}}
    thin = {"Bold": {aw: [0.0]}}
    assert sorted(sqa_font.unkerned(plain, strong)) == ["Bold", "Regular"]   # (a plain document's Bold is no evidence)
    assert sqa_font.unkerned(kerned, strong) == []                           # (a kerned document's plain "Aw" is)
    assert sqa_font.unkerned(thin, strong) == []                             # (too little to tell: kept)
