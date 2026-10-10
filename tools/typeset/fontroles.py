"""What each font of the papers is for: the hand-written facts the draft relies on (docs/draft_redesign.md).

Every font name seen in the catalogue's PDFs maps to a family; a few families have a fixed role. Which family is a
document's body face is measured (profile.py), not listed here: Times New Roman is the body of the old schemes and a
maths face in every paper. A font missing from FAMILIES is reported by `convert_profile.py --audit`."""
import re

# family -> the patterns of the PDF font names (subset prefix removed) that belong to it
FAMILIES = {
    "trebuchet": r"Trebuchet",
    "imprint": r"Imprint",
    "times": r"Times",
    "helvetica": r"Helvetica",
    "arial": r"Arial",
    "calibri": r"Calibri",
    "aptos": r"Aptos",
    "goudy": r"Goudy",
    "rotis": r"Rotis",
    "courier": r"Courier",
    "malgun": r"Malgun",
    "symbol": r"^Symbol",
    "greek": r"PorsonGreek",
    "cambria-math": r"Cambria ?Math",
    "mt-extra": r"MT-?Extra",
    "dingbats": r"Wingdings|ZapfDingbats",
    "barcode": r"BC39|3[Oo]f9Barcode",
    "unnamed": r"^(F\d+|TTF\w+)$",
}

# families whose glyphs are never prose letters: symbols and maths extensions, bullets, barcodes
ROLES = {
    "symbol": "symbol",           # operators, Greek, arrows, bracket pieces (Adobe Symbol encoding)
    "greek": "symbol",
    "cambria-math": "symbol",
    "mt-extra": "symbol",         # MathType's extension glyphs (tall brackets, accents)
    "dingbats": "dingbat",        # ticks, bullets
    "barcode": "furniture",       # the page's barcode and its human-readable line
}

MATHS_ITALIC_FAMILY = "times"     # italic variables in every paper; a maths face wherever it is not the body face


def base_name(font):
    """the font's name without its subset prefix ('ABCDEF+TrebuchetMS' -> 'TrebuchetMS')"""
    return font.split("+", 1)[-1]


def family_of(font):
    name = base_name(font)
    for fam, pat in FAMILIES.items():
        if re.search(pat, name):
            return fam
    return None


def style_of(font, flags):
    """(bold, italic) from the name, else from the PDF's font flags"""
    name = base_name(font).lower()
    bold = "bold" in name or "black" in name or bool(flags & 16)
    italic = "italic" in name or "oblique" in name or bool(flags & 2)
    return bold, italic
