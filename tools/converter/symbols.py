"""Characters as the papers encode them: the Adobe Symbol encoding (Symbol fonts read as ASCII, or private-use codes
F020-F0FF), MathType's MT Extra and Wingdings in theirs, the pieces of tall brackets, and the canonical forms the
checks compare (characters the papers use interchangeably)."""
import re, unicodedata

# Adobe Symbol encoding, for runs in Symbol fonts whose characters came through as private-use (F020-F0FF) or Latin-1
_SYMBOL = {
    0x22: "∀", 0x24: "∃", 0x27: "∋", 0x2A: "∗", 0x2D: "−", 0x40: "≅", 0x41: "Α", 0x42: "Β", 0x43: "Χ", 0x44: "Δ", 0x45: "Ε",
    0x46: "Φ", 0x47: "Γ", 0x48: "Η", 0x49: "Ι", 0x4A: "ϑ", 0x4B: "Κ", 0x4C: "Λ", 0x4D: "Μ", 0x4E: "Ν", 0x4F: "Ο", 0x50: "Π",
    0x51: "Θ", 0x52: "Ρ", 0x53: "Σ", 0x54: "Τ", 0x55: "Υ", 0x56: "ς", 0x57: "Ω", 0x58: "Ξ", 0x59: "Ψ", 0x5A: "Ζ", 0x5C: "∴",
    0x5E: "⊥", 0x60: "‾", 0x61: "α", 0x62: "β", 0x63: "χ", 0x64: "δ", 0x65: "ε", 0x66: "φ", 0x67: "γ", 0x68: "η", 0x69: "ι",
    0x6A: "ϕ", 0x6B: "κ", 0x6C: "λ", 0x6D: "μ", 0x6E: "ν", 0x6F: "ο", 0x70: "π", 0x71: "θ", 0x72: "ρ", 0x73: "σ", 0x74: "τ",
    0x75: "υ", 0x76: "ϖ", 0x77: "ω", 0x78: "ξ", 0x79: "ψ", 0x7A: "ζ", 0x7E: "∼", 0xA1: "ϒ", 0xA2: "′", 0xA3: "≤", 0xA4: "⁄",
    0xA5: "∞", 0xA6: "ƒ", 0xAB: "↔", 0xAC: "←", 0xAD: "↑", 0xAE: "→", 0xAF: "↓", 0xB0: "°", 0xB1: "±", 0xB2: "″", 0xB3: "≥",
    0xB4: "×", 0xB5: "∝", 0xB6: "∂", 0xB7: "•", 0xB8: "÷", 0xB9: "≠", 0xBA: "≡", 0xBB: "≈", 0xBC: "…", 0xC4: "⊗", 0xC5: "⊕",
    0xC6: "∅", 0xC7: "∩", 0xC8: "∪", 0xC9: "⊃", 0xCA: "⊇", 0xCB: "⊄", 0xCC: "⊂", 0xCD: "⊆", 0xCE: "∈", 0xCF: "∉", 0xD0: "∠",
    0xD1: "∇", 0xD5: "∏", 0xD6: "√", 0xD7: "⋅", 0xD8: "¬", 0xD9: "∧", 0xDA: "∨", 0xDB: "⇔", 0xDC: "⇐", 0xDD: "⇑", 0xDE: "⇒",
    0xDF: "⇓", 0xE5: "∑", 0xF2: "∫", 0xBE: "⎯",             # (0xBE: a long arrow's shaft, drawn in pieces)
}
for _c in range(0x20, 0x7F):          # ASCII punctuation and digits keep their meaning
    _SYMBOL.setdefault(_c, chr(_c))
# the pieces of tall brackets (top, extension, bottom) in the Symbol encoding (E6-FE) and in the private-use range
# the fonts also use for them (F8EB-F8FE): a stack of pieces is one bracket (maths.stacks, tex)
_PIECES = "⎛⎜⎝⎡⎢⎣⎧⎨⎩⎪"
_SYMBOL.update({0xE6 + i: c for i, c in enumerate(_PIECES)})
_SYMBOL.update({0xF6 + i: c for i, c in enumerate("⎞⎟⎠⎤⎥⎦⎫⎬⎭")})
_SYMBOL.update({0xF3: "⌠", 0xF4: "⎮", 0xF5: "⌡"})        # a tall integral's pieces (top, extension, bottom)
_PUA_PIECES = {0xF8EB + i: c for i, c in enumerate(_PIECES)}
_PUA_PIECES.update({0xF8F6 + i: c for i, c in enumerate("⎞⎟⎠⎤⎥⎦⎫⎬⎭")})
_PUA_PIECES.update({0xF8F5: "⎮", 0xF8E7: "⎯", 0xF8E6: "⏐"})   # Adobe's private-use integral extension and arrow
                                                              # extensions (old AH Mathematics 2015 P1 Q16, 2012's scheme)


# Wingdings (private-use F0xx codes): the bullets, ticks, crosses and boxes the schemes use; a code missing here is
# unnamed (font_char), never Symbol's (Higher Graphic Communication 2025's ★ had read as ↔, its ⬟ as À)
_WINGDINGS = {0x6C: "●", 0x6D: "❍", 0x6E: "■", 0x6F: "□", 0x70: "◻", 0x71: "❑", 0x72: "❒", 0x74: "⧫", 0x75: "◆",
              0x76: "❖", 0x9E: "·", 0x9F: "•", 0xA0: "▪", 0xA1: "○", 0xA7: "▪", 0xA8: "◻", 0xAB: "★", 0xD8: "➢",
              0xDF: "←", 0xE0: "➔", 0xE8: "➔", 0xFB: "✗", 0xFC: "✓", 0xFD: "☒", 0xFE: "☑"}
_WINGDINGS2 = {0x4F: "✗", 0x50: "✓", 0x51: "☒", 0x52: "☑", 0x57: "⌀", 0x95: "·", 0x96: "•", 0x97: "•", 0x98: "•",
               0xC0: "⬟", 0xCA: "+"}                    # (0x57, a circle struck through: N5 Graphic Communication
                                                        #  2016's diameters; 0xCA a heavy plus, a carbocation's charge)
_WINGDINGS3 = {0x22: "→", 0xB4: "→"}                    # (arrows, as the schemes use them: in equations)
# MathType's MT Extra (private-use F0xx codes or the low code): its glyph names, descriptive and mostly outside the Adobe
# Glyph List, and what they show; a code not here is no Symbol character either (0x26 is the dot accent, 0x6F the ring
# old 2007's degree sign is set with)
_MTEXTRA = {
    0x24: ("circumflexnosp", "^"), 0x25: ("tildenosp", "~"), 0x26: ("dotnosp", "˙"), 0x3A: ("similar", "∼"),
    0x3B: ("asymptequal", "≃"), 0x3D: ("lessmuch", "≪"), 0x3F: ("greatermuch", "≫"), 0x40: ("deltaequal", "≜"),
    0x41: ("estimates", "≙"), 0x43: ("coproduct", "∐"), 0x44: ("lambdabar", "ƛ"), 0x49: ("intersection", "∩"),
    0x4A: ("mho", "℧"), 0x4B: ("ellipsis", "…"), 0x4C: ("midhorizellipsis", "⋯"), 0x4D: ("vertellipsis", "⋮"),
    0x4E: ("upslopeellipsis", "⋰"), 0x4F: ("downslopeellipsis", "⋱"), 0x50: ("parallelto", "∥"),
    0x51: ("because", "∵"), 0x52: ("measuredangle", "∡"), 0x53: ("sphericalangle", "∢"), 0x55: ("union", "∪"),
    0x56: ("triangle", "△"), 0x57: ("box", "□"), 0x5A: ("arrownortheast", "↗"), 0x5B: ("arrowsouthwest", "↙"),
    0x5D: ("arrowsoutheast", "↘"), 0x5E: ("arrownorthwest", "↖"), 0x60: ("primerev", "‵"), 0x64: ("circle", "°"),
    0x65: ("circledot", "⊙"), 0x66: ("follows", "≻"), 0x68: ("planckover2pi", "ℏ"), 0x6C: ("lscript", "ℓ"),
    0x6D: ("minusplus", "∓"), 0x6F: ("ringoperator", "∘"), 0x70: ("precedes", "≺"), 0x72: ("arrowrightnosp", "→"),
    0x73: ("arrowleftnosp", "←"), 0x74: ("arrowrtltnosp", "↔"), 0x75: ("combarrowextender", "⎯"),
    0x76: ("harpoonrightnosp", "⇀"), 0x77: ("harpoonleftnosp", "↼"), 0x88: ("horizontalharpoonextender", "⎯"),
    0xA1: ("Rbb", "ℝ"), 0xA2: ("Zbb", "ℤ"), 0xA3: ("Cbb", "ℂ"), 0xA4: ("Qbb", "ℚ"), 0xA5: ("Nbb", "ℕ"),
}
MTEXTRA = {name: c for name, c in _MTEXTRA.values()}          # (by glyph name: the reference font's, names.py)


# the Royal Society of Chemistry's font (Higher Chemistry 2015 on: equations' arrows): its text layer names its
# arrows by other characters' codes, the same in every subset (the outlines checked by eye, 2026-10-20)
_RSC = {"Ý": "⇌", "∏": "⇌", "↓": "→"}


def is_symbol_font(name):
    return "symbol" in name.lower()


def font_char(ch, font):
    """a character as the PDF gave it, in its font -> the character it stands for (None when unknown)"""
    o = ord(ch)
    if "mtextra" in re.sub(r"[^a-z]", "", font.lower()) and (0xF020 <= o <= 0xF0FF or 0x20 <= o <= 0xFF):
        hit = _MTEXTRA.get(o - 0xF000 if o >= 0xF000 else o)
        return hit[1] if hit else None
    if "royalsocietyofchemistry" in re.sub(r"[^a-z]", "", font.lower()):
        return _RSC.get(ch, ch)
    hit = dingbat_char(ch, font)
    if hit is None and "wingding" in font.lower() and (0xF021 <= o <= 0xF0FF or 0x21 <= o <= 0xFF) and o != 0xA0:
        return None              # (a Wingdings code no table knows: unnamed, for names.py to name by its outline or the
                                 # coverage check to report, never read as Symbol's: Higher Graphic Communication 2025's
                                 # ★ read "↔", Symbol's 0xAB)
    return hit or symbol_char(ch, is_symbol_font(font))


def dingbat_char(ch, font):
    """a Wingdings character (private-use F0xx or its low code) -> what it shows, or None"""
    low = font.lower().replace(" ", "")
    table = _WINGDINGS2 if "wingdings2" in low else _WINGDINGS3 if "wingdings3" in low else \
        _WINGDINGS if "wingdings" in low else None
    if table is None:
        return None
    o = ord(ch)
    return table.get(o - 0xF000 if 0xF000 <= o <= 0xF0FF else o)


def symbol_char(ch, in_symbol_font):
    """a character as the PDF gave it -> the character it stands for (None when unknown). Properly encoded Symbol runs
    arrive as Unicode; private-use codes F020-F0FF are the Symbol encoding taken at face value (whatever the font is
    called: CID fonts carry them too); F8EB-F8FE are the pieces of tall brackets."""
    o = ord(ch)
    if o in _PUA_PIECES:
        return _PUA_PIECES[o]
    if 0xF020 <= o <= 0xF0FF:
        return _SYMBOL.get(o - 0xF000)
    if in_symbol_font and ch == "-":
        return "−"
    if in_symbol_font and (0x41 <= o <= 0x5A or 0x61 <= o <= 0x7A):      # a Symbol font read as ASCII: q is θ, l is λ
        return _SYMBOL.get(o, ch)
    if in_symbol_font and 0xC0 <= o <= 0xFF and o not in (0xD7, 0xF7):  # or as Latin-1: Symbol has no accented letter,
        return _SYMBOL.get(o, ch)                                       # so ê is a bracket's piece ⎢ (revised AH 2014)
    return ch


IGNORABLE = ((0x00AD, 0x00AD), (0x034F, 0x034F), (0x061C, 0x061C), (0x115F, 0x1160), (0x17B4, 0x17B5),
             (0x180B, 0x180F), (0x200B, 0x200F), (0x202A, 0x202E), (0x2060, 0x206F), (0x3164, 0x3164),
             (0xFE00, 0xFE0F), (0xFEFF, 0xFEFF), (0xFFA0, 0xFFA0), (0xFFF0, 0xFFF8), (0x1BCA0, 0x1BCA3),
             (0x1D173, 0x1D17A), (0xE0000, 0xE0FFF))   # Unicode's Default_Ignorable_Code_Point: codes that print nothing


def blank_code(u):
    """a code for what prints nothing: a space, a format character (Cf) or a default-ignorable one; a glyph so coded
    that has ink is unnamed (names.py names it: the 2018 AH paper's decimal points coded U+200B, a zero-width space,
    "1·31" read "1​31"), and no character is named so"""
    return u == 32 or unicodedata.category(chr(u)) == "Cf" or any(a <= u <= b for a, b in IGNORABLE)


def is_unnamed(ch):
    """a character the PDF could not name: U+FFFD, a control code, or a private-use code no table explains (a name of
    several characters, a ligature named by place, is a name)"""
    if len(ch) != 1:
        return False
    o = ord(ch)
    return ch == "�" or o < 32 or 0x7F <= o < 0xA0 or (0xE000 <= o <= 0xF8FF and o not in _PUA_PIECES)


# characters the papers use interchangeably (for comparisons only: the content keeps what was printed)
_CANON = str.maketrans({
    "\u2219": "·", "\u22c5": "·", "\u2022": "·", "\u00b7": "·",           # decimal point: middle dot
    "\u2212": "−", "\u2013": "−", "\uf02d": "−",                           # minus (en dash is used as minus in old papers)
    "\u00a0": " ", "\u202f": " ", "\u2009": " ", "\u200a": " ", "\u2002": " ", "\u2003": " ", "\u2006": " ",
    "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\ufb01": "fi", "\ufb02": "fl",
    "\u2223": "|",                                                         # a sized bar (MathJax's \big|): a bar
    "\u00d7": "×", "\u2a2f": "×", "\u2206": "Δ", "\u00b5": "μ",
})


BINARY = set("=+−-×÷±∓≈→←≤≥∝⇒≠≡<>∼⟶⟹")   # binary operators and relations: MathJax spaces them, they take no
                                        # scripts, a line is never cut just after one, a formula leaves more room by one
RELATIONS = set("=≈≠<>≤≥→←↔⇒⇐⇔∝≡∼")      # relations alone (as checks.by_place reads them: a long arrow is its head)


def canon(text):
    """normalise the characters the papers use interchangeably; control characters become U+FFFD (unknown glyph);
    mathematical alphanumerics (𝑚𝑣 set from a maths font) become plain letters"""
    text = unicodedata.normalize("NFC", text).translate(_CANON)
    text = "".join(unicodedata.normalize("NFKC", c) if 0x1D400 <= ord(c) <= 0x1D7FF else c for c in text)
    return re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "�", text)
