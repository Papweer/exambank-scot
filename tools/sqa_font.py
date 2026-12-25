"""Build sqa-font, the one text font of the converted questions, sqa-code, its code family (a program's listing,
for Computing Science), and sqa-serif (the older papers' code, printed in Times), from the traced fonts (tools/trace_font.py: shared/fonts/traced/), one file per style. No
font program of anyone else's goes into them: their outlines are traced from images of the designs, their widths and
kerning measured from the papers.

sqa-font is Trebuchet MS's design (the papers print Trebuchet 2010, its redrawing of 2010, still protected in the UK)
set on Trebuchet 2010's widths and kerning, so a line takes the room it takes in the papers. Where each character comes
from (its source, kept per style in shared/fonts/sqa-font-sources.json):
- "2010": printed in the 2016+ papers in Trebuchet 2010: Trebuchet MS's traced glyph on Trebuchet 2010's advance, as
  the papers' letter positions give it (the most common), the width it gains or loses shared between its two side
  bearings in their proportion (half each where one is negative);
- "ms": Trebuchet MS's traced glyph on its own advance, for the characters the 2010 papers never print;
- "symbol": Symbol's (the papers' SymbolMT) for the symbols the papers take from it in text (×, −, ±, Greek letters,
  arrows, ⋅, ∝…), unless the 2010 papers print that character in Trebuchet 2010 more often than in Symbol (°, ·,
  quotes); construct pieces (bracket and integral parts) stay out: they belong to maths;
- "dingbats", "mtextra", "wingdings", "wingdings2", "arial": what neither has, from the font the papers print it in
  (ℝ, ℤ, ⋯, ∓; ticks, crosses and boxes, ★ ⧫; ⬟ ⌀; ►), construct pieces left out as Symbol's are; ✓ and ✗ in each
  design the papers print (MARK_DESIGNS);
- "derived": a character drawn as another (DERIVED: a no-break space as a space, a non-breaking hyphen as a hyphen),
  or an empty glyph of InDesign's width (FIXED_SPACES: en, em, third, quarter, sixth, thin and hair spaces; the papers
  set "m s⁻¹" with a sixth space);
- "made": drawn here from the style's own glyphs: ① to ⑳ (CIRCLED: a circle round the digits as the papers draw it
  round a step's number: AH Chemistry's "bring about step ③"); the superscript and subscript digits (the digits at
  the scale of the 1998 font's ¹, raised as it is or on the baseline as Trebuchet MS's subscripts are); the vulgar
  fractions (FRACTIONS: laid out as its ½); ﬀ, ﬃ and ﬄ (its letters side by side); ‟ (” mirrored); the equilibrium
  arrows ⇌ and ⇋ (two harpoons, Symbol's → with a barb taken off and the other lowered, at the size and place Higher
  Chemistry prints ⇌: EQUILIBRIUM), ⇆ (MT Extra's ⇄ mirrored), ↿ and ⇂ (a harpoon turned upright); the lines ─, │ and ‖;
  the dashes – — ― (BARS: bars as Trebuchet 2010 prints its own, which run to its advance's ends; its italic dashes
  are the upright styles' bars, unslanted); ® (REGISTERED: Trebuchet MS's at the small
  raised size and place Trebuchet 2010 prints it, MS's full-size one squeezed onto 2010's narrow advance ran into its
  neighbours).
A sign printed at two widths has a variant (TWO_WIDTHS, the character and VARIANT, a variation sequence in the cmap's
format 14: its own glyph, uniXXXX.v, kerned with nothing): × and − Trebuchet 2010's record where Symbol's design is the
plain one, the bullet Symbol's where Trebuchet 2010's is (SYMBOL_VARIANTS: History's schemes print it in Symbol), the middle dot on a full stop's advance (a raised full stop), and ° Trebuchet MS's ring at the larger size
and lower place Trebuchet 2010 prints it (DEGREE); its source "2010".
Every style has the same characters (a character only some styles' sources have is derived or made in the others,
or the build stops naming it). The made glyphs' widths are Trebuchet 2010's where the papers print the character in
it, else what their construction gives (a superscript or subscript digit the 1998 font's ¹'s). Kerning is measured from
the letter positions in the 2010 papers: the gap between a letter's advance and the next letter's origin, kept for
pairs whose occurrences agree (InDesign applies the font's own pair values exactly). Every name says sqa-font (the
files, the family inside them, four styles of one family, and the PostScript names); vertical metrics are the
layout's (ASCENT, DESCENT) and consistent across platforms (typo = hhea = win), so a baseline sits at the same place
in every browser; embedding is unrestricted.

sqa-code is Courier New's design (the papers' code face), traced, cut to the characters sqa-font has (what sqa-font
derives derived alike: derive_cut), on sqa-font's vertical metrics, so that a line of code sits on the same baselines
as text; sqa-serif is Times New Roman's (the face Computing Science's 2014-2017 papers print their code in, and the
mock pages and flowcharts on house papers) made alike, kerned as the papers kern their Times (Times New Roman's own
pairs: "AY", "We", "11", measured from their letter positions as sqa-font's are; harvest_serif).

  .venv/bin/python tools/sqa_font.py          -> site/fonts/sqa-font-{Regular,Bold,Italic,BoldItalic}.ttf,
                                                 sqa-code-*.ttf and sqa-serif-*.ttf (and .woff2, for the site),
                                                 site/fonts/metrics.json
                                                 and shared/fonts/sqa-font-sources.json, then what changed from the
                                                 fonts before (characters added or dropped, widths, outlines,
                                                 kerning)
  .venv/bin/python tools/sqa_font.py --check  what would change, nothing written
  .venv/bin/python tools/sqa_font.py --exported   from the papers of the courses on the site only

The metrics file is what the layout model (site/js/core/layout.js) measures text with: per
face (Regular, Bold, Italic, BoldItalic: sqa-font's; CodeRegular … CodeBoldItalic: sqa-code's; SerifRegular …
SerifBoldItalic: sqa-serif's) the units per em, ascent and descent, every character's advance and the kerning pairs,
in font units.

Sources: every course's papers and schemes set in Trebuchet, and shared/font_sources/ (other subjects' question papers
in the same font, used only for their characters' widths and kerning). Each PDF is read once (harvest: its letters'
widths and gaps, spaces and what it prints in Symbol), the result kept in cache/fonts/ by the PDF's size and time, so
a rebuild after a new course reads only that course's papers. Same sources, same bytes: a rebuild writes identical
files.
"""
import argparse, glob, hashlib, json, logging, math, os, pickle, shutil, statistics, sys, tempfile
from collections import Counter, defaultdict
from io import BytesIO
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import freetype
import numpy as np
import pymupdf
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.cu2quPen import Cu2QuPen
import fonts
import trace_font
from common import ROOT, SHARED_DIR, SITE_DIR
from symbols import symbol_char, is_unnamed

FAMILY = "sqa-font"
CODE_FAMILY = "sqa-code"
SERIF_FAMILY = "sqa-serif"
CUTS = [("Code", CODE_FAMILY, "courier"), ("Serif", SERIF_FAMILY, "times")]   # (the metrics' prefix, the family, the
                                                                              #  trace it is cut from)
SCHEME, SCHEME_FAMILY = "Scheme", "sqa-scheme"   # sqa-font's drawings on Trebuchet MS's printed widths (build_scheme)
MS_HARVEST_VERSION = 1  # (the same for the papers' Trebuchet MS: harvest_ms)
MS_SEEN = 3             # prints a character needs for its Trebuchet MS width to be taken; else sqa-font's
METRICS_FILE = "metrics.json"
STYLES = {"Regular": (400, False, False), "Bold": (700, True, False), "Italic": (400, False, True), "BoldItalic": (700, True, True)}
SUBFAMILY = {"Regular": "Regular", "Bold": "Bold", "Italic": "Italic", "BoldItalic": "Bold Italic"}
# em: the underline the papers print under each family's text, bold or not: its centre under the baseline and its
# thickness, as Word and InDesign draw it from the font's own (2026-11-05: Trebuchet MS's 2,381 regular underlines in 477
# documents, 586 bold, Trebuchet 2010's 31 alike; Times's 868 regular, 145 bold). A browser places an underline by the
# font's, its own guess where the font gives none: N5 Applications 2026 MS Q6's a stroke's width under print. None for
# sqa-code: the papers underline too little code to measure
UNDERLINE = {FAMILY: {False: (0.163, 0.065), True: (0.179, 0.098)}, SERIF_FAMILY: {False: (0.134, 0.049), True: (0.157, 0.093)}}
UNDERLINE[SCHEME_FAMILY] = UNDERLINE[FAMILY]
SOURCE_GLOBS = [os.path.join(ROOT, "courses", "*", "papers", "**", "*.pdf"), os.path.join(SHARED_DIR, "font_sources", "*.pdf")]
OUT_DIR = os.path.join(SITE_DIR, "fonts")
SOURCES_FILE = os.path.join(SHARED_DIR, "fonts", "sqa-font-sources.json")
CACHE = os.path.join(ROOT, "cache", "fonts")
HARVEST_VERSION = 3     # (a harvest kept on disk is read again when this changes; 3: the letters' widths, no fonts)
SERIF_HARVEST_VERSION = 4   # (the same for the papers' Times: its pairs' gaps; 3: kerned documents' only, a space's pairs too;
                            # 4: a letter before a space too)
STRONG_PAIRS = {(ord(a), ord(b)) for a, b in ("AY", "AV", "AT", "Ta", "Te", "To", "Tr", "VA", "Va", "Ve", "We", "Wa", "Yo", "Ye", "LY")}   # (Times New
                                                                      #  Roman kerns them by 0.05 em or more: a document's Times kerned or not)
SYMBOL_FILE = "symbol.ttf"
UPEM = trace_font.UPEM
ASCENT, DESCENT = 1923, -455   # (the layout's, as the papers' Trebuchet sets them)
EXTRAS = ("mtextra", "wingdings", "wingdings2", "dingbats", "arial")   # (traced families, in order, for what Trebuchet MS
                                                                       #  and Symbol lack)
MAX_ERR = 0.25          # font units: a quadratic curve's furthest from a made glyph's cubic one
FIXED_SPACES = {0x2002: 1 / 2, 0x2003: 1.0, 0x2004: 1 / 3, 0x2005: 1 / 4, 0x2006: 1 / 6, 0x2009: 1 / 8, 0x200A: 1 / 24}
DERIVED = {0x00A0: 0x0020, 0x2011: 0x2010, 0x202F: 0x2009}   # no-break space, non-breaking hyphen (as "‐", else
                                                              # "-"), narrow no-break space (a thin space's width)
PIECES = set(range(0x2320, 0x2322)) | set(range(0x239B, 0x23B0))     # bracket, brace and integral pieces, arrow extender
CIRCLED = {**{0x2460 + n - 1: str(n) for n in range(1, 21)}, **{0x24B6 + k: chr(0x41 + k) for k in range(26)}}   # ① … ⑳, Ⓐ … Ⓩ
CIRCLE = {"diameter": 1.12, "stroke": 0.06, "bold_stroke": 0.085, "centre": 0.35, "side": 0.06, "two_digits": 0.7}
# (em: the house-font papers' circles round a step's number, 1.08-1.15 em across with a 0.06 em stroke, their centre
# 0.35 em over the baseline, round a digit at the text's size; two digits set at 0.7 to clear the circle)
SUPERSCRIPTS, SUBSCRIPTS = "⁰¹²³⁴⁵⁶⁷⁸⁹", "₀₁₂₃₄₅₆₇₈₉"
FRACTIONS = {"⅓": "13", "⅔": "23", "⅕": "15", "⅖": "25", "⅗": "35", "⅘": "45", "⅙": "16", "⅚": "56", "⅐": "17",
             "⅑": "19"}
LIGATURES = {"ﬀ": "ff", "ﬃ": "ffi", "ﬄ": "ffl"}
EQUILIBRIUM = {"adv": 1874, "top": 1401, "shafts": (1057.5, 591.5)}   # font units: ⇌ as Higher Chemistry prints it
                                                                      # (the Royal Society of Chemistry's font): its
                                                                      # width, its ink's top, its shafts' centres
# em: Trebuchet 2010's dashes as the nine stage 2 courses print them (median ink of 231 en dashes, 53 em dashes in
# Regular; 16 and 437 in Bold): bars from x0 to x1 of each advance, y0 to y1. The italics print the same upright bars
# (AH English's 41 italic em dashes), so BoldItalic takes Bold's
BARS = {"Regular": {"x": {"–": (0.0, 0.5), "—": (0.0, 1.0), "―": (0.0, 1.0)}, "y": (0.234, 0.310)},
        "Bold": {"x": {"–": (0.031, 0.469), "—": (0.031, 0.969), "―": (0.031, 0.969)}, "y": (0.245, 0.343)}}
BARS |= {"Italic": BARS["Regular"], "BoldItalic": BARS["Bold"]}
# em: Trebuchet 2010's ® (AH Graphic Communication 2018, 36 pt): its ink's left, bottom and top, its advance
REGISTERED = {"left": 0.018, "bottom": 0.320, "top": 0.736, "adv": 0.451}
# em: Trebuchet 2010's degree sign, a larger ring set lower than Trebuchet MS's (its ink 0.308 em across, 0.058 thick,
# where MS's is 0.206 and 0.035), measured from the print (AH Chemistry 2026), its bold the same ring: a house
# paper's "°" is MS's ring at that size and place, the variant (MS's own the plain one, the schemes' Trebuchet MS)
DEGREE = {"left": 0.035, "bottom": 0.408, "top": 0.714}
VARIANT = "\ufe00"       # a sign printed at two widths: its other one, the character and this selector (docs/fonts.md)
# ✓ and ✗ are printed in three designs, the plain ones Wingdings' (the schemes, about 4,250 and 1,850 of them); these
# their other two, by selector: Wingdings 2's, the schemes' other (1,270, 1,430), and the question papers' Zapf Dingbats (280, 26)
MARK_DESIGNS = {VARIANT: "wingdings2", "\ufe01": "dingbats"}
# em: the heavier signs the 2012-2015 schemes' Times New Roman prints (a later design's: = + × set lower, with strokes
# 0.065 em thick, Bold's 0.088, where the 1998 design's are 0.04 and 0.064; its / wider, 0.07 em across its stroke,
# Bold's 0.097, where the 1998 one's are 0.039 and 0.062; its ± on the baseline, 0.066 thick), measured from the print
# (Higher Physics 2013 and 2014, AH Chemistry 2015): bars (x0, y0, x1, y1), a cross's box and stroke, a slash's box and stroke (across, its foot at the box's left);
# sqa-serif's variants are drawn to them (no outline of the print's is read: bars, a cross, a slanted bar). An italic
# style's at its upright one's, moved by its own "=" against it.
HEAVY_SIGNS = {"Regular": {"=": [(0.03, 0.12, 0.535, 0.185), (0.03, 0.32, 0.535, 0.385)], "+": [(0.03, 0.22, 0.535, 0.285), (0.25, -0.002, 0.315, 0.505)],
                           "×": {"box": (0.04, 0.007, 0.527, 0.495), "stroke": 0.067}, "/": {"slash": (-0.009, -0.014, 0.287, 0.675), "stroke": 0.07},
                           "±": [(0.03, 0.0, 0.534, 0.066), (0.03, 0.28, 0.534, 0.346), (0.25, 0.122, 0.316, 0.568)]},
               "Bold": {"=": [(0.035, 0.107, 0.538, 0.195), (0.035, 0.31, 0.538, 0.398)], "+": [(0.033, 0.208, 0.538, 0.297), (0.241, -0.002, 0.329, 0.505)],
                        "×": {"box": (0.035, 0.0, 0.535, 0.5), "stroke": 0.088}, "/": {"slash": (-0.024, -0.019, 0.302, 0.691), "stroke": 0.097}}}
TWO_WIDTHS = "×−"       # (printed in Symbol 1,457 and 3,631 times, in Trebuchet 2010 305 and 171: Symbol's the plain ones,
                        #  2010's the variants; a raised full stop is the middle dot's, on a full stop's advance)
SYMBOL_VARIANTS = "•"   # signs printed at two widths whose Trebuchet 2010 record stays the plain one where Symbol prints
                        # them more, Symbol's the variant: the bullet, the house papers' in Trebuchet 2010 (712 times, every
                        # course), History's schemes' in Symbol (2,630)
KERN_MIN = 5            # thousandths of an em: smaller offsets are rounding, not kerning
STRONG = 40             # thousandths of an em: a pair kerned this much tells a document printed unkerned (unkerned())
DOC_PAIRS, DOC_PLAIN = 10, 0.3   # (unkerned(): the converter's docKern() thresholds)
KERN_AGREE = 0.75       # share of a pair's occurrences within KERN_MIN of its median (A’: 6 of 8 at −0.09 em, 2 at −0.08)
KERN_ONE = 10           # thousandths of an em: a pair printed once is the font's kerning when kerned this much (the
                        # papers' hand kerning is of pairs printed unkerned elsewhere, 1- and 12, which the median
                        # rejects; the pairs printed once are the font's: pT and nT as mT, Bold's LY as Regular's)
SERIF_SEEN = 2          # (the papers' Times: a formula's MathType spacing in it agrees less, and is no kerning: two
SERIF_AGREE = 0.8       # occurrences at least, more of them agreeing; printed once, an upright pair of Latin letters, or
SERIF_ONE = 50          # a letter and a full stop or comma, kerned this much: Times New Roman's "Av" −74, "Vi" −60, "LT"
                        # −92, "Ye" −100, Bold's "Yo" −111, where a formula's pairs printed once are digits, brackets,
                        # italic variables and small: "8s" +51, "62" −23, "eV" −17)
SERIF_SPACE = 15        # a Latin letter and a space kerned this much (Times New Roman's " A" −56, "T " −18, "Y " and "L "
                        # −37; justified text and formulas move a space by less, "g " −11, "B " −7, or after a sign, "π " +50)
STAMP = 3_850_000_000   # fixed created/modified time (font epoch seconds, 2026), so a re-run writes identical bytes
logging.getLogger("fontTools").setLevel(logging.ERROR)    # the PDFs' subsets carry odd timestamps and post tables


# ---- reading the papers ---------------------------------------------------------------------------------------------

def trebuchet(name):
    """(version, style) of a Trebuchet font name, else None. Version '2010' is the question papers' font from 2016
    on, 'MS' the older Trebuchet MS (Word documents, the 2015 paper); the names vary ('TrebuchetMS,Bold',
    'Trebuchet MS Regular', 'Trebuchet-BoldItalic')"""
    face = fonts.face_of(name).lower()
    if "trebuchet" not in face or "black" in face:      # (the Black weight is none of the four styles: Higher
        return None                                     # Chemistry's highlighted labels)
    bold, italic = "bold" in face, "italic" in face or "oblique" in face
    return ("2010" if "2010" in face else "MS"), ("BoldItalic" if bold and italic else "Bold" if bold else "Italic" if italic else "Regular")


def harvest(pdf):
    """what one PDF gives the font, kept in CACHE by the PDF's size and time: {"widths": {style: {code: Counter of
    advances}} (its 2010 letters' advances in font units, as their boxes on the page give them), "gaps": {style:
    {(code, code): [thousandths of an em]}} (between consecutive letters of its 2010 text), "spaces": {style: [em]} (its
    2010 spaces' widths), "printed": {"2010" | "symbol": Counter} (how often each character is printed in Trebuchet
    2010 and in Symbol; "symbol_keys": Symbol's glyphs the text trace cannot name, by glyph key: the papers' SymbolMT
    subsets have no cmap, build() names them by the installed Symbol's outlines)}"""
    st = os.stat(pdf)
    key = hashlib.sha1(f"{HARVEST_VERSION}:{os.path.abspath(pdf)}:{st.st_size}:{int(st.st_mtime)}".encode()).hexdigest()
    path = os.path.join(CACHE, key + ".pickle")
    if os.path.exists(path):
        with open(path, "rb") as fh:
            return pickle.load(fh)
    out = _harvest(pdf)
    os.makedirs(CACHE, exist_ok=True)
    with open(path + ".tmp", "wb") as fh:
        pickle.dump(out, fh)
    os.replace(path + ".tmp", path)
    return out


def _harvest(pdf):
    doc = pymupdf.open(pdf)
    out = {"widths": {}, "gaps": {}, "spaces": {}, "printed": {}}
    if not any(trebuchet(f[3]) for page in doc for f in page.get_fonts()):
        return out
    widths, gaps, spaces, printed = defaultdict(lambda: defaultdict(Counter)), defaultdict(lambda: defaultdict(list)), defaultdict(list), defaultdict(Counter)
    keyed = {}                                               # (xref: {glyph id: glyph key})
    for page in doc:
        faces = None
        for sp in page.get_texttrace():
            if sp["font"].lower().startswith("symbol") and sp.get("type") != 3:
                for u, gid, *_ in sp["chars"]:
                    c = symbol_char(chr(u), True)
                    if c and not is_unnamed(c):
                        printed["symbol"][ord(c)] += 1
                        continue
                    if faces is None:
                        faces = {fonts.face_of(name): xref for xref, _e, _t, name, *_ in page.get_fonts()}
                    xref = faces.get(sp["font"])
                    if xref is not None:
                        if xref not in keyed:
                            keyed[xref] = _gid_keys(doc, xref)
                        if gid in keyed[xref]:
                            printed["symbol_keys"][keyed[xref][gid]] += 1
            vs = trebuchet(sp["font"])
            if not vs or vs[0] != "2010" or sp.get("type") == 3 or sp.get("opacity", 1) == 0:
                continue
            size, level = sp["size"], abs(sp["dir"][1]) < 1e-3 and sp["dir"][0] > 0
            for u, _, _, b in sp["chars"]:
                printed["2010"][u] += 1
                if level:                                    # (a turned line's boxes are not its widths)
                    widths[vs[1]][u][round((b[2] - b[0]) / size * UPEM)] += 1
            spaces[vs[1]].extend((b[2] - b[0]) / size for u, _, _, b in sp["chars"] if u == 32)
            for (u1, _, o1, b1), (u2, _, o2, _) in zip(sp["chars"], sp["chars"][1:]):
                if u1 <= 32 or u2 <= 32 or chr(u1).isspace() or chr(u2).isspace() or abs(o1[1] - o2[1]) > 0.01:
                    continue                                 # (InDesign draws a fixed space as a space moved back:
                                                             # read as kerning, its own width would count twice)
                gap = (o2[0] - b1[2]) / size * 1000
                if -200 < gap < 60:                          # beyond that the next letter was placed, not kerned
                    gaps[vs[1]][(u1, u2)].append(gap)
    if not printed["2010"]:
        printed.pop("symbol", None)                         # only the 2010 papers decide between the two
        printed.pop("symbol_keys", None)
    out.update(widths={k: {u: Counter(c) for u, c in v.items()} for k, v in widths.items()}, gaps={k: dict(v) for k, v in gaps.items()},
               spaces=dict(spaces), printed={k: Counter(v) for k, v in printed.items()})
    return out


def harvest_ms(pdf):
    """the advances of a PDF's Trebuchet MS letters, as harvest reads Trebuchet 2010's: {style: {code: Counter of advances
    in font units}}, by their boxes on level lines, kept in CACHE"""
    st = os.stat(pdf)
    key = hashlib.sha1(f"ms{MS_HARVEST_VERSION}:{os.path.abspath(pdf)}:{st.st_size}:{int(st.st_mtime)}".encode()).hexdigest()
    path = os.path.join(CACHE, key + ".pickle")
    if os.path.exists(path):
        with open(path, "rb") as fh:
            return pickle.load(fh)
    out = defaultdict(lambda: defaultdict(Counter))
    doc = pymupdf.open(pdf)
    if any(trebuchet(f[3]) for page in doc for f in page.get_fonts()):
        for page in doc:
            for sp in page.get_texttrace():
                vs = trebuchet(sp["font"])
                if not vs or vs[0] != "MS" or sp.get("type") == 3 or sp.get("opacity", 1) == 0 or abs(sp["dir"][1]) >= 1e-3 or sp["dir"][0] <= 0:
                    continue
                for u, _, _, b in sp["chars"]:
                    out[vs[1]][u][round((b[2] - b[0]) / sp["size"] * UPEM)] += 1
    out = {k: {u: Counter(c) for u, c in v.items()} for k, v in out.items()}
    os.makedirs(CACHE, exist_ok=True)
    with open(path + ".tmp", "wb") as fh:
        pickle.dump(out, fh)
    os.replace(path + ".tmp", path)
    return out


def times(name):
    """the style of a Times font name (Times New Roman, TimesNewRomanPSMT, Times-Bold), else None"""
    face = fonts.face_of(name).lower()
    if "times" not in face:
        return None
    bold, italic = "bold" in face, "italic" in face or "oblique" in face
    return "BoldItalic" if bold and italic else "Bold" if bold else "Italic" if italic else "Regular"


def harvest_serif(pdf):
    """the gaps between consecutive letters of a PDF's Times text, {style: {(code, code): [thousandths of an em]}}, as
    harvest() reads Trebuchet 2010's (its own cache key: a change here reads only this again); only a paper set in
    Trebuchet, whose Times sqa-serif draws, and whose Times is kerned (STRONG_PAIRS: InDesign kerns it; Word's old
    schemes do not, and are re-set)"""
    st = os.stat(pdf)
    key = hashlib.sha1(f"serif{SERIF_HARVEST_VERSION}:{os.path.abspath(pdf)}:{st.st_size}:{int(st.st_mtime)}".encode()).hexdigest()
    path = os.path.join(CACHE, key + ".pickle")
    if os.path.exists(path):
        with open(path, "rb") as fh:
            return pickle.load(fh)
    doc, gaps = pymupdf.open(pdf), defaultdict(lambda: defaultdict(list))
    names = [f[3] for page in doc for f in page.get_fonts()]
    if any(times(n) for n in names) and any(trebuchet(n) for n in names):
        for page in doc:
            for sp in page.get_texttrace():
                style = times(sp["font"])
                if not style or sp.get("type") == 3 or sp.get("opacity", 1) == 0 or abs(sp["dir"][1]) >= 1e-3 or sp["dir"][0] <= 0:
                    continue
                size = sp["size"]
                for (u1, _, o1, b1), (u2, _, o2, _) in zip(sp["chars"], sp["chars"][1:]):
                    if u1 < 32 or u2 < 32 or u1 == u2 == 32 or any(chr(u).isspace() and u != 32 for u in (u1, u2)) or abs(o1[1] - o2[1]) > 0.01:
                        continue                         # (a space beside a letter: Times kerns " A", "T " and "Y ")
                    gap = (o2[0] - b1[2]) / size * 1000
                    if -200 < gap < 60:
                        gaps[style][(u1, u2)].append(gap)
    strong = [g for st in gaps.values() for p, v in st.items() if p in STRONG_PAIRS for g in v]
    if strong and statistics.median(strong) > -20:         # (a document whose Times is unkerned: Word's, the old schemes')
        gaps = {}
    out = {k: dict(v) for k, v in gaps.items()}
    os.makedirs(CACHE, exist_ok=True)
    with open(path + ".tmp", "wb") as fh:
        pickle.dump(out, fh)
    os.replace(path + ".tmp", path)
    return out


def _gid_keys(doc, xref):
    """an embedded TrueType subset's glyphs by glyph id -> {glyph id: glyph key} (empty when it is no TrueType): which
    of Symbol's characters a subset without a cmap prints, read by shape, never written anywhere"""
    _, ext, _, buf = doc.extract_font(xref)
    if ext != "ttf" or not buf:
        return {}
    try:
        font = TTFont(BytesIO(buf))
        gs, hmtx = font.getGlyphSet(), font["hmtx"]
        out = {}
        for gid, name in enumerate(font.getGlyphOrder()):
            pen = DecomposingRecordingPen(gs)
            gs[name].draw(pen)
            out[gid] = fonts.glyph_key(pen.value, *hmtx[name])
        return out
    except Exception:                                        # (a subset fontTools cannot read)
        return {}


def sources():
    """the PDFs read, in a fixed order: not a paper's supplementary sheets (`<year>_supp.pdf`), shown as printed and
    never re-set, whose drawings' title blocks set their capitals glyph by glyph (Graphic Communication's "DRAWING
    NUMBER": its letter gaps made the papers' "AV" and "AW" look unsure)"""
    return sorted({p for g in SOURCE_GLOBS for p in glob.glob(g, recursive=True) if not p.endswith("_supp.pdf")})


def exported_sources():
    """sources() without the courses not on the site yet (site/data/courses.json): a font built from these changes only
    what its code changed, a course still being added taking its kerning and widths into every course's text when it is
    built for that"""
    with open(os.path.join(SITE_DIR, "data", "courses.json")) as fh:
        on = {c["id"] for c in json.load(fh)}
    folder = os.path.join(ROOT, "courses", "")
    return [p for p in sources() if not p.startswith(folder) or p[len(folder):].split(os.sep)[0] in on]


def gather(pdfs):
    """every PDF's harvest together: ({style: {code: Counter of advances}}, {style: {pair: [gap]}}, {style:
    [space]}, {"2010" | "symbol" | "symbol_keys": Counter}); a style of a PDF printed unkerned (unkerned()) gives no
    gaps"""
    widths, gaps, spaces, printed = defaultdict(lambda: defaultdict(Counter)), defaultdict(lambda: defaultdict(list)), defaultdict(list), defaultdict(Counter)
    harvests = []
    for n, pdf in enumerate(pdfs, 1):
        h = harvest(pdf)
        harvests.append(h)
        for style, chars in h["widths"].items():
            for u, c in chars.items():
                widths[style][u].update(c)
        for style, pairs in h["gaps"].items():
            for p, v in pairs.items():
                gaps[style][p].extend(v)
        for style, v in h["spaces"].items():
            spaces[style].extend(v)
        for k, c in h["printed"].items():
            printed[k].update(c)
        if n % 100 == 0:
            print(f"  {n}/{len(pdfs)} PDFs read", file=sys.stderr)
    strong = {style: {p: v * 1000 / UPEM for p, v in kerning(gaps[style], UPEM).items() if abs(v) * 1000 / UPEM >= STRONG} for style in gaps}
    for h in harvests:
        for style in unkerned(h["gaps"], strong):
            for p, v in h["gaps"][style].items():
                for x in v:
                    gaps[style][p].remove(x)
    return widths, gaps, spaces, printed


def unkerned(styles, strong):
    """a document's styles printed unkerned (Word sets Trebuchet unkerned unless told to: N5 Geography's schemes, 73 "Aw"
    of "Award" plain against the question papers' 9 kerned): of a style's occurrences of the pairs the papers kern STRONG
    or more (strong: their kerning by style, thousandths of an em), DOC_PAIRS at least, kerned DOC_PLAIN or fewer (the
    converter's docKern(), pipeline/structure/runs.ts). A style printing too few to tell goes with the whole document: a
    paper's Bold is a few words of its text, set as its Regular is, its plain "Aw" no evidence against a kerned one"""
    def tally(pairs, kerns):
        kerned = plain = 0
        for p, k in kerns.items():
            for x in pairs.get(p, ()):
                if abs(x - k) <= KERN_MIN:
                    kerned += 1
                elif abs(x) <= KERN_MIN:
                    plain += 1
        return kerned, plain
    def printed_plain(kerned, plain):
        return kerned + plain >= DOC_PAIRS and kerned <= DOC_PLAIN * (kerned + plain)
    counts = {style: tally(pairs, strong.get(style, {})) for style, pairs in styles.items()}
    whole = printed_plain(sum(k for k, _ in counts.values()), sum(p for _, p in counts.values()))
    return [style for style, (k, p) in counts.items() if (printed_plain(k, p) if k + p >= DOC_PAIRS else whole)]


def symbol_keys():
    """{glyph key: code point} of the installed Symbol's characters: the papers' Symbol glyphs the text trace cannot
    name, named by their shapes (a count of what is printed: no outline is taken from it)"""
    path = fonts.installed(SYMBOL_FILE)
    if path is None:
        return {}
    font = TTFont(path)
    gs, hm, out = font.getGlyphSet(), font["hmtx"], {}
    for t in font["cmap"].tables:
        if (t.platformID, t.platEncID) == (3, 0):
            for code, g in sorted(t.cmap.items()):
                c = symbol_char(chr(0xF000 | (code & 0xFF)), True)
                if c and not is_unnamed(c) and ord(c) > 0x7F and ord(c) not in PIECES:
                    pen = DecomposingRecordingPen(gs)
                    gs[g].draw(pen)
                    out.setdefault(fonts.glyph_key(pen.value, *hm[g]), ord(c))
    return out


# ---- the traced glyphs ----------------------------------------------------------------------------------------------

def traced(family, style):
    """{character: record} of a traced family's style (one traced in a single style: its Regular); a record is
    {"ops": a RecordingPen's value, in font units, "adv": advance}"""
    path = trace_font.traced_file(family, style)
    if not os.path.exists(path):
        path = trace_font.traced_file(family, "Regular")
    font = TTFont(path)
    gs, hm, out = font.getGlyphSet(), font["hmtx"], {}
    for u, n in font.getBestCmap().items():
        rec = RecordingPen()
        gs[n].draw(rec)
        out[chr(u)] = {"ops": rec.value, "adv": hm[n][0]}
    return out


def _replay(ops, pen):
    for op, args in ops:
        getattr(pen, op)(*args)


def moved(ops, m):
    """an outline through the affine m (a, b, c, d, dx, dy); a mirror's contours reversed, so outer ones stay clockwise"""
    rec = RecordingPen()
    pen = TransformPen(rec, m)
    _replay(ops, ReverseContourPen(pen) if m[0] * m[3] - m[1] * m[2] < 0 else pen)
    return rec.value


def bounds(ops):
    bp = BoundsPen(None)
    _replay(ops, bp)
    return bp.bounds


def refit(rec, adv):
    """a record on another advance, the width it gains or loses shared between its side bearings in their proportion
    (half each where one of them is negative)"""
    box, delta = bounds(rec["ops"]), adv - rec["adv"]
    if box is None or not delta:
        return {"ops": rec["ops"], "adv": adv}
    lsb, rsb = box[0], rec["adv"] - box[2]
    dx = delta * lsb / (lsb + rsb) if lsb > 0 and rsb > 0 else delta / 2
    return {"ops": moved(rec["ops"], (1, 0, 0, 1, round(dx), 0)), "adv": adv}


def contours(ops):
    """an outline's contours, each its own list of ops"""
    out, cur = [], []
    for op in ops:
        cur.append(op)
        if op[0] in ("closePath", "endPath"):
            out.append(cur)
            cur = []
    return out + ([cur] if cur else [])


def fitted(src, target):
    """the scale and move (an affine) that takes outline src's box to the box of target (by height; its bottom left
    corner on target's)"""
    (x0, y0, _, y1), (tx0, ty0, _, ty1) = bounds(src), bounds(target)
    s = (ty1 - ty0) / (y1 - y0)
    return (s, 0, 0, s, tx0 - s * x0, ty0 - s * y0)


def rect(x0, y0, x1, y1, clockwise=True):
    """a rectangle's contour, clockwise (an outer contour) or not (a hole)"""
    pts = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)] if clockwise else [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return [("moveTo", (pts[0],)), *(("lineTo", (p,)) for p in pts[1:]), ("closePath", ())]


def harpoon():
    """a harpoon, barb up, pointing right: the traced Symbol's → with its lower barb taken off (its image cut under
    the shaft and traced again) -> (its outline, its shaft's centre and thickness)"""
    face = freetype.Face(trace_font.traced_file("symbol", "Regular"))
    face.set_pixel_sizes(UPEM * trace_font.PX_PER_UNIT, UPEM * trace_font.PX_PER_UNIT)
    face.load_char("→", freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
    g = face.glyph
    a = trace_font.ink(g).copy()
    shaft = np.nonzero(a.sum(1) > a.shape[1] / 2)[0]          # (rows the shaft spans: inked across most of the width)
    a[shaft.max() + 1:] = False
    k = 1 / trace_font.PX_PER_UNIT
    return (trace_font.outline(a, g.bitmap_left, g.bitmap_top).value, (g.bitmap_top - (shaft.min() + shaft.max() + 1) / 2) * k,
            (shaft.max() + 1 - shaft.min()) * k)


def made(recs, want10, arrow):
    """the characters drawn here from a style's own glyphs (made glyphs' widths: Trebuchet 2010's where the papers
    print the character, else what the construction gives) -> {character: record}"""
    out = {}
    width = lambda c, default: want10.get(c) or default
    have = lambda c: c in recs or c in out
    # the superscript and subscript digits: the digits at the scale of the font's own ¹, raised as it is or on the
    # baseline (as Trebuchet MS's subscripts are), each centred on its advance
    sup = fitted(recs["1"]["ops"], recs["¹"]["ops"])
    for d, (p, q) in enumerate(zip(SUPERSCRIPTS, SUBSCRIPTS)):
        digit = recs[str(d)]
        for c, dy in ((p, sup[5]), (q, 0)):
            if not have(c):
                w = width(c, recs["¹"]["adv"])
                out[c] = {"ops": moved(digit["ops"], (sup[0], 0, 0, sup[0], (w - sup[0] * digit["adv"]) / 2, dy)), "adv": w}
    # the vulgar fractions: laid out as the font's ½ (its numerator, slash and denominator by where they lie)
    half = recs["½"]
    hx0, hy0, hx1, hy1 = bounds(half["ops"])
    cx, cy, parts = (hx0 + hx1) / 2, (hy0 + hy1) / 2, {"num": [], "den": [], "slash": []}
    for con in contours(half["ops"]):
        x0, y0, x1, y1 = bounds(con)
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        parts["num" if mx < cx and my > cy and x1 < cx + (hx1 - hx0) / 6 else "den" if mx > cx and my < cy and x0 > cx - (hx1 - hx0) / 6 else "slash"].extend(con)
    num, den = fitted(recs["1"]["ops"], parts["num"]), fitted(recs["2"]["ops"], parts["den"])
    for c, (n, d) in FRACTIONS.items():
        if not have(c):
            out[c] = {"ops": moved(recs[n]["ops"], num) + parts["slash"] + moved(recs[d]["ops"], den), "adv": width(c, half["adv"])}
    # ligatures: their letters side by side
    for c, letters in LIGATURES.items():
        if not have(c):
            ops, x = [], 0
            for ch in letters:
                ops += moved(recs[ch]["ops"], (1, 0, 0, 1, x, 0))
                x += recs[ch]["adv"]
            out[c] = refit({"ops": ops, "adv": x}, width(c, x))
    if not have("‟"):                                       # (” mirrored)
        out["‟"] = {"ops": moved(recs["”"]["ops"], (-1, 0, 0, 1, recs["”"]["adv"], 0)), "adv": recs["”"]["adv"]}
    # the equilibrium arrows: a harpoon over another turned half round, as Higher Chemistry prints ⇌ (Symbol's barb
    # lowered to its height above the shaft, the shaft kept)
    arrow, centre, thick = arrow
    hi, lo = EQUILIBRIUM["shafts"]
    edge = centre + thick / 2
    k = (EQUILIBRIUM["top"] - hi - thick / 2) / (bounds(arrow)[3] - edge)
    arrow = [(op, tuple((x, y if y <= edge else edge + (y - edge) * k) for x, y in args)) for op, args in arrow]
    x0 = bounds(arrow)[0]
    top = moved(arrow, (1, 0, 0, 1, -x0, hi - centre))
    bx0, _, bx1, _ = bounds(top)
    eq = top + moved(top, (-1, 0, 0, -1, bx0 + bx1, hi + lo))
    adv = EQUILIBRIUM["adv"]
    for c, ops in (("⇌", eq), ("⇋", moved(eq, (-1, 0, 0, 1, adv, 0)))):
        if not have(c):
            out[c] = {"ops": ops, "adv": adv}
    if not have("⇆") and "⇄" in recs:
        out["⇆"] = {"ops": moved(recs["⇄"]["ops"], (-1, 0, 0, 1, recs["⇄"]["adv"], 0)), "adv": recs["⇄"]["adv"]}
    # the lines and the upright harpoons: on the hyphen's thickness and height (the maths axis)
    _, hy0, _, hy1 = bounds(recs["-"]["ops"])
    t, axis, side = hy1 - hy0, (hy0 + hy1) / 2, round(0.08 * UPEM)
    for c, m in (("↿", (0, 1, -1, 0, 0, 0)), ("⇂", (0, -1, 1, 0, 0, 0))):   # (turned a quarter: left, right)
        if not have(c):
            ops = moved(arrow, m)
            x0, y0, x1, y1 = bounds(ops)
            out[c] = {"ops": moved(ops, (1, 0, 0, 1, side - x0, axis - (y0 + y1) / 2)), "adv": round(x1 - x0 + 2 * side)}
    w = {"─": UPEM, "│": round(0.6 * UPEM), "‖": round(0.5 * UPEM)}
    lines = {"─": rect(0, axis - t / 2, w["─"], axis + t / 2), "│": rect(w["│"] / 2 - t / 2, DESCENT, w["│"] / 2 + t / 2, ASCENT),
             "‖": rect(w["‖"] / 2 - 0.06 * UPEM - t / 2, DESCENT, w["‖"] / 2 - 0.06 * UPEM + t / 2, ASCENT)
             + rect(w["‖"] / 2 + 0.06 * UPEM - t / 2, DESCENT, w["‖"] / 2 + 0.06 * UPEM + t / 2, ASCENT)}
    for c, ops in lines.items():
        if not have(c):
            out[c] = {"ops": ops, "adv": width(c, w[c])}
    return out


def bars(style, recs):
    """an upright style's dashes as bars (BARS, on their advances) -> {character: record}"""
    spec = BARS.get(style)
    if not spec:
        return {}
    y0, y1 = (round(v * UPEM) for v in spec["y"])
    return {c: {"ops": rect(round(x0 * UPEM), y0, round(x1 * UPEM), y1), "adv": recs[c]["adv"]} for c, (x0, x1) in spec["x"].items()}


def degree(ring, adv):
    """Trebuchet MS's ° (Regular's ring, ring) at Trebuchet 2010's size and place (DEGREE), on the plain one's advance"""
    x0, y0, _, y1 = bounds(ring["ops"])
    r, s = DEGREE, (DEGREE["top"] - DEGREE["bottom"]) * UPEM / (y1 - y0)
    return {"ops": moved(ring["ops"], (s, 0, 0, s, r["left"] * UPEM - s * x0, r["bottom"] * UPEM - s * y0)), "adv": adv}


def registered(rec):
    """Trebuchet MS's ® at Trebuchet 2010's size and place (REGISTERED: its ink's height, left and bottom)"""
    x0, y0, _, y1 = bounds(rec["ops"])
    r, s = REGISTERED, (REGISTERED["top"] - REGISTERED["bottom"]) * UPEM / (y1 - y0)
    return {"ops": moved(rec["ops"], (s, 0, 0, s, r["left"] * UPEM - s * x0, r["bottom"] * UPEM - s * y0)), "adv": round(r["adv"] * UPEM)}


def choose(style, widths, printed, sym, extras):
    """one style's characters: ({character: record}, {character: source}, {character: Trebuchet 2010's advance} for
    those printed in it that are drawn later (made or derived), {character and selector: record} the variants: of
    TWO_WIDTHS, the 2010 record of a sign Symbol's design takes; of ✓ and ✗, MARK_DESIGNS)"""
    recs, source, want10, variants = {}, {}, {}, {}
    for c, rec in traced("trebuchet", style).items():
        recs[c], source[c] = rec, "ms"
    for u, advs in widths.get(style, {}).items():
        c, w = chr(u), advs.most_common(1)[0][0]
        if c in recs:
            recs[c], source[c] = refit(recs[c], w), "2010"
        else:
            want10[c] = w
    for c, rec in sym.items():
        if ord(c) > 0x7F and ord(c) not in PIECES and not c.isspace():
            if printed["symbol"][ord(c)] > printed["2010"][ord(c)] or source.get(c) != "2010":
                if c in SYMBOL_VARIANTS and source.get(c) == "2010":
                    variants[c + VARIANT] = rec       # (Symbol's the variant, 2010's kept plain)
                    continue
                if c in TWO_WIDTHS and source.get(c) == "2010":
                    variants[c + VARIANT] = recs[c]
                recs[c], source[c] = rec, "symbol"
    for family, glyphs in extras.items():
        for c, rec in glyphs.items():
            if c not in recs and not c.isspace() and ord(c) not in PIECES:   # (MT Extra's arrow extender too: a
                recs[c], source[c] = rec, family                              #  piece the converter reads as maths)
    for c in "✓✗":
        for selector, family in MARK_DESIGNS.items():
            variants[c + selector], source[c + selector] = extras[family][c], family
    return recs, source, want10, variants


def derive(recs, source, spaces, want10):
    """the spaces a style's sources lack (the word space, if none was traced), InDesign's fixed spaces and the DERIVED
    characters, added to recs"""
    if " " not in recs and spaces:                  # a space never traced: an empty glyph of the measured width
        recs[" "], source[" "] = {"ops": [], "adv": round(statistics.median(spaces) * UPEM)}, "derived"
    for u, share in FIXED_SPACES.items():           # (Trebuchet MS draws them as word spaces: their own widths here)
        recs[chr(u)], source[chr(u)] = {"ops": [], "adv": round(share * UPEM)}, "derived"
    for u, like in DERIVED.items():
        c = chr(u)
        if source.get(c) in (None, "derived"):
            base = chr(like) if chr(like) in recs else "-" if like == 0x2010 else None
            if base is not None and base in recs:
                recs[c], source[c] = refit(recs[base], want10[c]) if c in want10 else recs[base], "derived"


def slant(rec):
    """an upright stroke's slant (an italic 'l'), in degrees, negative leaning right: its left edge's lowest and
    highest points"""
    pts = [p for _, args in rec["ops"] for p in args]
    low = [p for p in pts if p[1] < 0.15 * ASCENT]
    high = [p for p in pts if p[1] > 0.6 * ASCENT]
    if not low or not high:
        return 0.0
    (xl, yl), (xh, yh) = min(low), min(high)
    return round(-math.degrees(math.atan2(xh - xl, yh - yl)), 1)


def write(style, recs, path, variants=None, family=FAMILY):
    """a TrueType font of the records, sqa-font's names and vertical metrics: characters drawn alike share a glyph (Latin
    O and Greek Ο; a derived character and its model: a pair kerned is kerned for each), named uniXXXX by the first; a
    variant (variants: {character and selector: record}) a glyph of its own, uniXXXX.v (a second selector's .v2), reached
    by those two characters (a variation sequence, the cmap's format 14)"""
    names, by_shape = {}, {}
    for c in sorted(recs):
        key = (repr(recs[c]["ops"]), recs[c]["adv"])
        names[c] = by_shape.setdefault(key, f"uni{ord(c):04X}" if ord(c) <= 0xFFFF else f"u{ord(c):X}")
    glyphs, hmtx = {}, {}
    notdef = TTGlyphPen(None)                         # (an empty box: a missing character)
    _replay(rect(100, 0, 900, 1400) + rect(180, 80, 820, 1320, clockwise=False), notdef)
    glyphs[".notdef"], hmtx[".notdef"] = notdef.glyph(), (1000, 100)
    vnames = {v: f"{names[v[0]]}.v{'' if v[1] == VARIANT else ord(v[1]) - ord(VARIANT) + 1}" for v in variants or {} if v[0] in names}
    for c, n in [*names.items(), *vnames.items()]:
        if n not in glyphs:
            rec = variants[c] if len(c) > 1 else recs[c]
            pen = TTGlyphPen(None)
            _replay(rec["ops"], Cu2QuPen(pen, MAX_ERR, reverse_direction=False))
            glyphs[n], hmtx[n] = pen.glyph(), (rec["adv"], 0)
    fb = FontBuilder(UPEM, isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap({ord(c): n for c, n in names.items()}, uvs=[(ord(v[0]), ord(v[1]), n) for v, n in sorted(vnames.items())] or None)
    fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    for n in glyphs:                                  # (left side bearings from the outlines' own boxes)
        glyf[n].recalcBounds(glyf)
        hmtx[n] = (hmtx[n][0], glyf[n].xMin if glyf[n].numberOfContours else 0)
    fb.setupHorizontalMetrics(hmtx)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT, lineGap=0)
    fb.setupNameTable({"familyName": family, "styleName": "Regular"})
    xh, cap = bounds(recs["x"]["ops"])[3], bounds(recs["H"]["ops"])[3]
    fb.setupOS2(version=4, sxHeight=round(xh), sCapHeight=round(cap), fsType=0, achVendID="NONE")
    fb.setupPost()
    fb.font["OS/2"].recalcUnicodeRanges(fb.font)
    fb.save(path)
    font = TTFont(path)
    _name(font, style, {"italic_angle": slant(recs["l"]) if STYLES[style][2] else 0.0}, family)
    font.save(path)


def _name(font, style, meta, family=FAMILY, keep=()):
    """one family of four styles, named `family` everywhere (the name records `keep` kept); consistent vertical
    metrics"""
    weight, bold, italic = STYLES[style]
    sub = SUBFAMILY[style]
    names = font["name"]; names.names = [n for n in names.names if n.nameID in keep]
    for nid, val in {1: family, 2: sub, 3: f"{family}-{style};1.0", 4: f"{family} {sub}", 5: "Version 1.0",
                     6: f"{family}-{style}", 16: family, 17: sub}.items():
        names.setName(val, nid, 3, 1, 0x409)
        names.setName(val, nid, 1, 0, 0)
    os2, hhea, head = font["OS/2"], font["hhea"], font["head"]
    os2.version = max(os2.version, 4)
    os2.usWeightClass = weight
    os2.fsType = 0
    os2.fsSelection = (os2.fsSelection & ~0b1100001) | (0b1 if italic else 0) | (0b100000 if bold else 0) \
        | (0b1000000 if not (bold or italic) else 0) | 0b10000000           # USE_TYPO_METRICS
    os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = hhea.ascent, hhea.descent, hhea.lineGap
    os2.usWinAscent, os2.usWinDescent = hhea.ascent, -hhea.descent
    head.macStyle = (1 if bold else 0) | (2 if italic else 0)
    if italic and meta["italic_angle"]:
        font["post"].italicAngle = meta["italic_angle"]
    if family in UNDERLINE:                           # (the format's position is the stroke's top)
        centre, thick = UNDERLINE[family][bold]
        font["post"].underlinePosition = -round((centre - thick / 2) * head.unitsPerEm)
        font["post"].underlineThickness = round(thick * head.unitsPerEm)


# ---- made glyphs ----------------------------------------------------------------------------------------------------

def add_circled(font, style):
    """① to ⑳ drawn into the written font from its own digits: a circle CIRCLE["diameter"] across, centred
    CIRCLE["centre"] over the baseline, round the number set at the text's size (two digits at
    CIRCLE["two_digits"]), centred in it -> the code points added"""
    upem, cmap, gs = font["head"].unitsPerEm, font.getBestCmap(), font.getGlyphSet()
    order, glyf, hmtx = font.getGlyphOrder(), font["glyf"], font["hmtx"]
    em = lambda v: round(v * upem)
    d, w = CIRCLE["diameter"], CIRCLE["bold_stroke"] if "Bold" in style else CIRCLE["stroke"]
    cx, cy, r_out, r_in = CIRCLE["side"] + d / 2, CIRCLE["centre"], d / 2, d / 2 - w
    added = []
    for u, number in CIRCLED.items():
        if any(ord(c) not in cmap for c in number):
            continue
        pen = TTGlyphPen(None)
        _circle(pen, em(cx), em(cy), em(r_out), clockwise=True)     # (TrueType: an outer contour clockwise, a hole
        _circle(pen, em(cx), em(cy), em(r_in), clockwise=False)     #  anticlockwise)
        k = 1.0 if len(number) == 1 else CIRCLE["two_digits"]
        digits = []
        for c in number:                                            # (each digit's outline, components drawn out)
            rec = DecomposingRecordingPen(gs)
            gs[cmap[ord(c)]].draw(rec)
            digits.append((rec.value, gs[cmap[ord(c)]].width))
        box, x = BoundsPen(None), 0
        for outline, width in digits:                               # (the number's own box, set at k)
            _replay(outline, TransformPen(box, (k, 0, 0, k, x, 0)))
            x += width * k
        x0, y0, x1, y1 = box.bounds
        dx, dy, x = em(cx) - (x0 + x1) / 2, em(cy) - (y0 + y1) / 2, 0
        for outline, width in digits:
            _replay(outline, TransformPen(pen, (k, 0, 0, k, dx + x, dy)))
            x += width * k
        name = f"uni{u:04X}"
        glyph = pen.glyph()
        glyph.recalcBounds(glyf)
        order.append(name)
        glyf.glyphs[name] = glyph
        hmtx[name] = (em(d + 2 * CIRCLE["side"]), glyph.xMin)
        added.append(u)
    font.setGlyphOrder(order)
    glyf.glyphOrder = order
    for t in font["cmap"].tables:
        if t.isUnicode():
            for u in added:
                t.cmap[u] = f"uni{u:04X}"
    return added


def _circle(pen, cx, cy, r, clockwise):
    """a circle as eight quadratic arcs: off-curve points on the octagon round it (their implied on-curve points, the
    midpoints, lie on the circle)"""
    k = r / math.cos(math.pi / 8)
    angles = [i * math.pi / 4 for i in range(8)]
    pts = [(round(cx + k * math.cos(a)), round(cy + k * math.sin(a))) for a in (reversed(angles) if clockwise else angles)]
    pen.qCurveTo(*pts, None)
    pen.closePath()


# ---- kerning, metrics ------------------------------------------------------------------------------------------------

def kerning(gaps, upem, agree=KERN_AGREE, seen=1):
    """{(code, code): font units} for the pairs whose occurrences agree (seen of them at least; one only when kerned
    KERN_ONE or more)"""
    out = {}
    for pair, v in gaps.items():
        if len(v) < seen:
            continue
        med = statistics.median(v)
        if abs(med) > (KERN_ONE if len(v) == 1 else KERN_MIN) and sum(abs(x - med) <= KERN_MIN for x in v) / len(v) >= agree:
            out[pair] = round(med * upem / 1000)
    return out


def serif_letters(pair):
    """a pair of Latin letters, or a letter and a full stop or comma (Times New Roman's own pairs, not a formula's)"""
    latin = lambda u: chr(u).isascii() and chr(u).isalpha()
    return latin(pair[0]) and (latin(pair[1]) or chr(pair[1]) in ".,")


def add_kerning(font, pairs):
    """a kern feature of the pairs (code points) whose glyphs the font has -> {(glyph, glyph): value} kept"""
    glyph_of = font.getBestCmap()
    kept = {}
    for (u1, u2), v in sorted(pairs.items()):
        g = (glyph_of.get(u1), glyph_of.get(u2))
        if None not in g:
            kept.setdefault(g, v)
    if kept:
        addOpenTypeFeaturesFromString(font, "languagesystem DFLT dflt;\nlanguagesystem latn dflt;\nfeature kern {\n"
                                      + "\n".join(f"    pos {g1} {g2} {v};" for (g1, g2), v in kept.items()) + "\n} kern;\n")
    return kept


def metrics(font, pairs):
    """the layout model's measures; a kerned glyph pair is kerned for every character drawn with those glyphs, as a
    browser kerns it"""
    hm, hhea, cmap = font["hmtx"], font["hhea"], sorted(font.getBestCmap().items())
    chars = defaultdict(list)
    for u, g in cmap:
        chars[g].append(chr(u))
    return {"upem": font["head"].unitsPerEm, "ascent": hhea.ascent, "descent": hhea.descent,
            "adv": {chr(u): hm[g][0] for u, g in cmap},
            "kern": dict(sorted((a + b, v) for (g1, g2), v in pairs.items() for a in chars[g1] for b in chars[g2]))}


# ---- the build ------------------------------------------------------------------------------------------------------

def build(out_dir, pdfs=None):
    """the four styles, their metrics and their sources' record written into out_dir -> {style: stats}"""
    widths, gaps, spaces, printed = gather(sources() if pdfs is None else pdfs)
    serif_gaps = defaultdict(lambda: defaultdict(list))         # (the papers' Times, for sqa-serif's kerning)
    for pdf in (sources() if pdfs is None else pdfs):
        for style, pairs in harvest_serif(pdf).items():
            for p, v in pairs.items():
                serif_gaps[style][p].extend(v)
    by_key = symbol_keys()                                    # (the Symbol glyphs printed without a name: by shape)
    for k, n in printed.pop("symbol_keys", Counter()).items():
        if k in by_key:
            printed["symbol"][by_key[k]] += n
    sym, arrow = traced("symbol", "Regular"), harpoon()
    chosen = {}
    for style in STYLES:
        weight = "Bold" if style.startswith("Bold") else "Regular"
        extras = {f: traced(f, "Regular") | traced(f, weight) for f in EXTRAS}      # (a Bold holds only STROKED's marks)
        recs, source, want10, variants = choose(style, widths, printed, sym, extras)
        derive(recs, source, spaces[style] or spaces["Regular"], want10)
        for c, rec in made(recs, want10, arrow).items():
            recs[c], source[c] = rec, "made"
        kerned = {ord(c) for c, s in source.items() if s == "2010"}   # (the papers' pairs: the dashes' too, made below)
        for c, rec in bars(style, recs).items():
            recs[c], source[c] = rec, "made"
        recs["®"], source["®"] = registered(recs["®"]), "made"
        if "·" in recs and "." in recs:               # (a raised full stop: the middle dot it stands for, on its advance)
            variants["·" + VARIANT] = refit(recs["·"], recs["."]["adv"])
        if "°" in recs:                               # (a house paper's degree sign: DEGREE)
            variants["°" + VARIANT] = degree(traced("trebuchet", "Regular")["°"], recs["°"]["adv"])
        for v in variants:
            source.setdefault(v, "symbol" if v[0] in SYMBOL_VARIANTS else "2010")
        chosen[style] = (recs, source, kerned, variants)
    everywhere = set.intersection(*(set(recs) for recs, _, _, _ in chosen.values()))
    for style, (recs, _, _, _) in chosen.items():
        if set(recs) - everywhere:
            raise SystemExit(f"{style} has characters other styles lack: "
                             + " ".join(f"U+{ord(c):04X}" for c in sorted(set(recs) - everywhere))
                             + " (give them a DERIVED entry, or a source in every style)")
    os.makedirs(out_dir, exist_ok=True)
    out, all_metrics, record = {}, {}, {}
    for style, (recs, source, from10, variants) in chosen.items():
        path = os.path.join(out_dir, f"{FAMILY}-{style}.ttf")
        write(style, recs, path, variants)
        font = TTFont(path)
        for u in add_circled(font, style):
            source[chr(u)] = "made"
        pairs = add_kerning(font, {p: v for p, v in kerning(gaps[style], UPEM).items() if p[0] in from10 and p[1] in from10})
        font["head"].created = font["head"].modified = STAMP
        font.recalcTimestamp = False
        font.save(path)
        _woff2(path)
        all_metrics[style] = metrics(TTFont(path), pairs)
        all_metrics[style]["adv"].update({v: rec["adv"] for v, rec in variants.items()})
        record[style] = {c: source[c] for c in sorted(source)}
        counts = Counter(source.values())
        out[style] = {"chars": len(source), **{s: counts.get(s, 0) for s in ("2010", "ms", "symbol", *EXTRAS, "derived", "made")},
                      "kern_pairs": len(pairs), "variants": len(variants)}
    ms = defaultdict(lambda: defaultdict(Counter))              # (the papers' Trebuchet MS, for sqa-scheme's widths)
    for pdf in (sources() if pdfs is None else pdfs):
        for style, chars in harvest_ms(pdf).items():
            for u, c in chars.items():
                ms[style][u].update(c)
    for style, (recs, _, _, variants) in chosen.items():
        font, n, moved_to = build_scheme(out_dir, style, recs, variants, ms[style])
        all_metrics[SCHEME + style] = metrics(font, {})
        all_metrics[SCHEME + style]["adv"].update({v: rec["adv"] for v, rec in variants.items()})
        out[SCHEME + style] = {"chars": n, "kern_pairs": 0, "on_ms": moved_to}
    regular = TTFont(os.path.join(out_dir, f"{FAMILY}-Regular.ttf"))
    for prefix, family, traced_family in CUTS:
        for style, (font, n, pairs, heavy) in build_cut(out_dir, {ord(c) for c in everywhere} - set(CIRCLED), regular, traced_family,
                                                 family, serif_gaps if family == SERIF_FAMILY else None).items():
            all_metrics[prefix + style] = metrics(font, pairs)
            all_metrics[prefix + style]["adv"].update(heavy)     # (the heavier signs' variants, on their advances)
            out[prefix + style] = {"chars": n, "kern_pairs": len(pairs), **({"variants": len(heavy)} if heavy else {})}
    with open(os.path.join(out_dir, METRICS_FILE), "w") as fh:
        json.dump(all_metrics, fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    with open(os.path.join(out_dir, "sources.json"), "w") as fh:
        json.dump({"about": "Where each character of sqa-font comes from, per style (tools/sqa_font.py's docstring)",
                   "styles": record}, fh, ensure_ascii=False, indent=1, sort_keys=True)
        fh.write("\n")
    return out


def cross(box, stroke):
    """a cross's outline (×): two arms of the stroke's width through the box's middle, square to their ends, each
    reaching the box's corners' sides -> points (em), one contour"""
    x0, y0, x1, y1 = box
    cx, cy, w = (x0 + x1) / 2, (y0 + y1) / 2, stroke / 2
    r = math.sqrt(0.5)
    reach = (x1 - cx) / r - w                         # (an arm's half length: its end's outer corner at the box's side)
    u, v = (r, r), (-r, r)
    at = lambda a, b: (cx + a * u[0] + b * v[0], cy + a * u[1] + b * v[1])
    return [at(reach, -w), at(reach, w), at(w, w), at(w, reach), at(-w, reach), at(-w, w), at(-reach, w), at(-reach, -w),
            at(-w, -w), at(-w, -reach), at(w, -reach), at(w, -w)]


def slash(box, stroke):
    """a slash's outline (/): a bar from the box's foot at its left to its top at its right, stroke across -> points (em)"""
    x0, y0, x1, y1 = box
    return [(x0, y0), (x0 + stroke, y0), (x1, y1), (x1 - stroke, y1)]


def heavy_signs(font, style):
    """sqa-serif's heavier = + × / ± (HEAVY_SIGNS), each a glyph of its own (uniXXXX.v) reached by the character and
    VARIANT, on the plain one's advance -> {character + VARIANT: advance}"""
    from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
    upm, cmap, glyf, hmtx = font["head"].unitsPerEm, font.getBestCmap(), font["glyf"], font["hmtx"]
    upright = "Bold" if "Bold" in style else "Regular"
    shapes, order, uvs, adv = HEAVY_SIGNS[upright], font.getGlyphOrder(), [], {}
    pen = BoundsPen(font.getGlyphSet())
    font.getGlyphSet()[cmap[ord("=")]].draw(pen)
    plain = TTFont(trace_font.traced_file("times", upright)) if style != upright else None
    dx = 0.0
    if plain is not None:                             # (an italic's signs: its own "=" against its upright one's)
        p2 = BoundsPen(plain.getGlyphSet()); plain.getGlyphSet()[plain.getBestCmap()[ord("=")]].draw(p2)
        dx = (pen.bounds[0] - p2.bounds[0] * upm / plain["head"].unitsPerEm) / upm
    for c, shape in shapes.items():
        base = cmap.get(ord(c))
        if base is None:
            continue
        contours = ([[(a, b), (a, d), (c2, d), (c2, b)] for a, b, c2, d in shape] if isinstance(shape, list)
                    else [slash(shape["slash"], shape["stroke"])] if "slash" in shape else [cross(shape["box"], shape["stroke"])])
        tt = TTGlyphPen(None)
        for pts in contours:
            pts = [(round((x + dx) * upm), round(y * upm)) for x, y in pts]
            if sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1])) > 0:
                pts = pts[::-1]                       # (TrueType's outer contours run clockwise)
            tt.moveTo(pts[0])
            for q in pts[1:]:
                tt.lineTo(q)
            tt.closePath()
        name = f"{base}.v"
        glyph = tt.glyph()
        glyf[name] = glyph                            # (the glyph table's order takes it: the font's is the same list)
        if name not in order:
            order.append(name)
        glyph.recalcBounds(glyf)
        hmtx[name] = (hmtx[base][0], glyph.xMin)
        uvs.append((ord(c), name))
        adv[c + VARIANT] = hmtx[base][0]
    font.setGlyphOrder(order)
    font["maxp"].numGlyphs = len(order)
    table = CmapSubtable.newSubtable(14)
    table.platformID, table.platEncID, table.language, table.cmap = 0, 5, 0, {}
    table.uvsDict = {ord(VARIANT): [(u, n) for u, n in uvs]}
    font["cmap"].tables.append(table)
    return adv


def derive_cut(font, chars, fixed):
    """what sqa-font derives (derive) and a cut's trace lacks (the trace leaves spaces out), drawn in the cut as sqa-font
    draws it: a fixed space (FIXED_SPACES) as an empty glyph of InDesign's width, on a fixed-width face (sqa-code) as its
    space; a DERIVED character as its base's glyph (a no-break space as the space, a non-breaking hyphen as the hyphen)"""
    from fontTools.ttLib.tables._g_l_y_f import Glyph
    order, upem, cmap = font.getGlyphOrder(), font["head"].unitsPerEm, font.getBestCmap()
    added = {}
    for u, share in FIXED_SPACES.items():
        if u in chars and u not in cmap:
            if fixed:
                added[u] = cmap[0x20]
            else:
                name = f"uni{u:04X}"
                font["glyf"][name] = Glyph()          # (the glyph table's order takes it, as heavy_signs' do)
                font["hmtx"][name] = (round(share * upem), 0)
                if name not in order:
                    order.append(name)
                added[u] = name
    for u, like in DERIVED.items():
        base = added.get(like) or cmap.get(like) or (cmap.get(0x2D) if like == 0x2010 else None)
        if u in chars and u not in cmap and base:
            added[u] = base
    font.setGlyphOrder(order)
    font["maxp"].numGlyphs = len(order)
    for t in font["cmap"].tables:
        if t.isUnicode() and t.format != 14:
            t.cmap.update(added)


def build_scheme(out_dir, style, recs, variants, printed):
    """sqa-scheme: sqa-font's drawings but Trebuchet MS's dashes, each on the advance Trebuchet MS prints it at (the
    most common of its letter boxes, as sqa-font takes Trebuchet 2010's), for the text the schemes print in Trebuchet MS: no tracking fits a font whose letters
    differ one by one. The widths are the markers' later Trebuchet MS's, not the 1998 trace's ("t" 0.402 em against its 0.396).
    Unkerned: Word sets Trebuchet unkerned unless told to. A character Trebuchet MS never prints stays on sqa-font's
    -> (font, characters, how many took Trebuchet MS's width)"""
    # (never a fixed space: InDesign's are their own widths in every face, and the one PDF that printed U+2006, Higher
    # Physics 2015's scheme, printed it at a word space's width, which set the face's sixth space to 0.30 em)
    width = {chr(u): c.most_common(1)[0][0] for u, c in printed.items() if sum(c.values()) >= MS_SEEN and u not in FIXED_SPACES}
    ms = traced("trebuchet", style)
    recs = recs | {c: ms[c] for c in BARS[style]["x"]}      # (Trebuchet MS prints its own dashes, inside their advances)
    on = {c: refit(rec, width[c]) if c in width else rec for c, rec in recs.items()}
    path = os.path.join(out_dir, f"{SCHEME_FAMILY}-{style}.ttf")
    write(style, on, path, variants, SCHEME_FAMILY)
    font = TTFont(path)
    add_circled(font, style)
    font["head"].created = font["head"].modified = STAMP
    font.recalcTimestamp = False
    font.save(path)
    _woff2(path)
    return TTFont(path), len(TTFont(path).getBestCmap()), sum(c in width for c in on)


def build_cut(out_dir, chars, text, traced_family, family, gaps=None):
    """a family cut from a trace: sqa-code (a program's listing) from the traced Courier New, the face the papers print
    code in (every character 0.6 em), or sqa-serif from the traced Times New Roman, the face Computing Science's
    2014-2017 papers print it in, kerned by the papers' Times (gaps: harvest_serif's); cut to the characters sqa-font
    has, with sqa-font's vertical metrics (text: its Regular), so that its lines sit on the same baselines as text ->
    {style: (font, characters, kerned pairs)}"""
    out = {}
    for style in STYLES:
        font = TTFont(trace_font.traced_file(traced_family, style))
        italic = slant(traced(traced_family, style)["l"]) if STYLES[style][2] else 0.0
        opts = subset.Options()
        opts.layout_features, opts.hinting, opts.name_IDs, opts.notdef_outline = [], False, [], True
        cut = subset.Subsetter(opts)
        cut.populate(unicodes=sorted(chars & set(font.getBestCmap())))
        cut.subset(font)
        derive_cut(font, chars, fixed=family == CODE_FAMILY)
        hhea, k = font["hhea"], font["head"].unitsPerEm / text["head"].unitsPerEm
        hhea.ascent, hhea.descent, hhea.lineGap = (round(v * k) for v in (text["hhea"].ascent, text["hhea"].descent,
                                                                           text["hhea"].lineGap))
        _name(font, style, {"italic_angle": italic}, family)
        have = set(font.getBestCmap())
        sg = (gaps or {}).get(style, {})
        once = {p: v for p, v in sg.items() if len(v) == 1 and style in ("Regular", "Bold") and abs(v[0]) >= SERIF_ONE and serif_letters(p)}
        found = {**kerning(sg, font["head"].unitsPerEm, SERIF_AGREE, SERIF_SEEN), **{p: round(v[0] * font["head"].unitsPerEm / 1000) for p, v in once.items()}}
        beside = lambda p: serif_letters((p[0] if p[1] == 32 else p[1], ord("a")))   # (the letter a space pair has)
        found = {p: v for p, v in found.items() if 32 not in p or (abs(v) * 1000 / font["head"].unitsPerEm >= SERIF_SPACE and beside(p))}
        pairs = add_kerning(font, {p: v for p, v in found.items() if p[0] in have and p[1] in have}) if gaps else {}
        heavy = heavy_signs(font, style) if family == SERIF_FAMILY else {}
        font["head"].created = font["head"].modified = STAMP
        font.recalcTimestamp = False
        dest = os.path.join(out_dir, f"{family}-{style}.ttf")
        font.save(dest)
        _woff2(dest)
        out[style] = (font, len(font.getBestCmap()), pairs, heavy)   # (the font as made: read back, its glyphs are renamed)
    return out


def _woff2(path):
    """the font as WOFF2 beside it (the site's copy: half the bytes), when the brotli module is installed"""
    import importlib.util
    if importlib.util.find_spec("brotli") is None:
        return
    font = TTFont(path, recalcTimestamp=False)      # (its fixed time kept: the same bytes every build)
    font.flavor = "woff2"
    font.save(path[:-4] + ".woff2")


# ---- what changed ---------------------------------------------------------------------------------------------------

def changes(old_dir, new_dir):
    """what the new fonts change from the old, per style: lines of characters added and dropped, advances, outlines
    and kerning changed"""
    lines = []
    old_path = os.path.join(old_dir, METRICS_FILE)
    old_m = json.load(open(old_path)) if os.path.exists(old_path) else {}
    new_m = json.load(open(os.path.join(new_dir, METRICS_FILE)))
    for key, family, style in [(s, FAMILY, s) for s in STYLES] + [(p + s, f, s) for p, f, _ in [*CUTS, (SCHEME, SCHEME_FAMILY, None)] for s in STYLES]:
        if key not in new_m:
            continue
        o, n = old_m.get(key, {"adv": {}, "kern": {}}), new_m[key]
        added = sorted(set(n["adv"]) - set(o["adv"]))
        dropped = sorted(set(o["adv"]) - set(n["adv"]))
        wider = [(c, o["adv"][c], n["adv"][c]) for c in sorted(set(o["adv"]) & set(n["adv"])) if o["adv"][c] != n["adv"][c]]
        kern = sorted(p for p in set(o["kern"]) | set(n["kern"]) if o["kern"].get(p) != n["kern"].get(p))
        drawn = _outlines_changed(os.path.join(old_dir, f"{family}-{style}.ttf"), os.path.join(new_dir, f"{family}-{style}.ttf"))
        parts = []
        if added:
            parts.append(f"{len(added)} added ({''.join(added[:30])})")
        if dropped:
            parts.append(f"{len(dropped)} DROPPED ({''.join(dropped[:30])})")
        if wider:
            parts.append(f"{len(wider)} advances changed (" + ", ".join(f"{c} {a}→{b}" for c, a, b in wider[:8]) + ")")
        if drawn:
            parts.append(f"{len(drawn)} outlines changed ({''.join(drawn[:30])})")
        if kern:
            parts.append(f"{len(kern)} kerning pairs changed ({' '.join(kern[:10])})")
        lines.append(f"{family} {style}: " + ("; ".join(parts) if parts else "unchanged"))
    return lines


def _outlines_changed(old, new):
    if not os.path.exists(old):
        return []
    sig = {}
    for path in (old, new):
        f = TTFont(path)
        gs, cmap = f.getGlyphSet(), f.getBestCmap()
        def one(name):                              # (drawn out: a composite's parts by their shapes, not names)
            p = DecomposingRecordingPen(gs); gs[name].draw(p); return repr(p.value)
        sig[path] = {u: one(g) for u, g in cmap.items()}
    return [chr(u) for u in sorted(set(sig[old]) & set(sig[new])) if sig[old][u] != sig[new][u]]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="what would change, nothing written")
    ap.add_argument("--exported", action="store_true", help="only the papers of the courses on the site (exported_sources)")
    args = ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        stats = build(tmp, exported_sources() if args.exported else None)
        for style, st in stats.items():
            if style.startswith(SCHEME):
                print(f"{SCHEME_FAMILY}-{style[len(SCHEME):]}: {st['chars']} characters, {st['on_ms']} on Trebuchet MS's printed widths")
                continue
            cut = next(((p, f, t) for p, f, t in CUTS if style.startswith(p)), None)
            if cut:
                print(f"{cut[1]}-{style[len(cut[0]):]}: {st['chars']} characters ({cut[2]}, traced), {st['kern_pairs']} kerned pairs")
                continue
            print(f"{FAMILY}-{style}: {st['chars']} characters ({st['2010']} on Trebuchet 2010's widths, {st['ms']} on "
                  f"Trebuchet MS's, {st['symbol']} from Symbol, " + ", ".join(f"{st[f]} from {f}" for f in EXTRAS)
                  + f", {st['derived']} derived, {st['made']} made), {st['kern_pairs']} kerned pairs")
        for line in changes(OUT_DIR, tmp):
            print("  " + line)
        if args.check:
            return
        for name in sorted(os.listdir(tmp)):
            if name == "sources.json":
                os.makedirs(os.path.dirname(SOURCES_FILE), exist_ok=True)
                shutil.copyfile(os.path.join(tmp, name), SOURCES_FILE)
            else:
                shutil.copyfile(os.path.join(tmp, name), os.path.join(OUT_DIR, name))
    print(f"-> {os.path.relpath(OUT_DIR, ROOT)}/, {os.path.relpath(SOURCES_FILE, ROOT)}")


if __name__ == "__main__":
    main()
