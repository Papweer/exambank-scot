"""What each font of the papers is for.

  family(font) -> the family a PDF font name belongs to, or the name itself
  role(glyph, body) -> "text" | "maths" | "symbol" | "dingbat"   (body: the document's body family)

Which family is a document's body is measured (profile.py): Times New Roman is the body of the old schemes and a maths
face everywhere else. MathType's fonts arrive as Times, Symbol, MT Extra or as "CIDFont+F1"…"F4" (the modern papers'
exports, which name every font that way).
"""
import functools, re

FAMILIES = [
    ("trebuchet", r"trebuchet"), ("imprint", r"imprint"), ("times", r"times"), ("helvetica", r"helvetica"),
    ("arial", r"arial"), ("calibri", r"calibri"), ("aptos", r"aptos"), ("goudy", r"goudy"), ("rotis", r"rotis"),
    ("courier", r"courier"), ("malgun", r"malgun"), ("cambria-math", r"cambria ?math"), ("mt-extra", r"mt-?extra"),
    ("symbol", r"^symbol"), ("greek", r"porsongreek"), ("dingbats", r"wingdings|zapfdingbats"),
    ("barcode", r"bc39|3of9barcode|^ttf"), ("mathtype", r"^(cidfont\+)?f\d+$"),
]
HOUSE = "Trebuchet2010"  # the house font: the SQA's text font since 2016, sqa-font's design (a document set in it is
                         # compared with its original; one in another font is re-set)
MATHS = {"times", "cambria-math", "mt-extra", "greek", "mathtype"}     # faces only formulas use (unless the body)
MATHS_ONLY = {"cambria-math", "mt-extra", "greek", "mathtype"}           # a glyph in these is maths even upright


def base_name(font):
    return re.sub(r"^[A-Z]{6}\+", "", font)


@functools.lru_cache(maxsize=None)
def family(font):
    """a font name's family ("TimesNewRoman,Italic" -> "times"; a few dozen names, asked for three times a glyph)"""
    name = base_name(font).lower()
    for fam, pat in FAMILIES:
        if re.search(pat, name):
            return fam
    return name


def role(g, body):
    fam = family(g["f"])
    if fam == "dingbats":
        return "dingbat"
    if fam == "symbol":
        return "symbol"
    if fam in MATHS and fam != body:
        return "maths"
    return "text"
