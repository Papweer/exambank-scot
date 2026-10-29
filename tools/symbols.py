"""Characters as the papers encode them, for the font pipeline (sqa_font.py, trace_font.py: which character each
traced glyph is): the Adobe Symbol encoding (Symbol fonts read as ASCII, or private-use codes F020-F0FF), MathType's
MT Extra and Wingdings in theirs, the pieces of tall brackets. The converter's own tables are pipeline/pdf/symbols.ts."""

import json, os

# the tables are shared/symbols.json's, which pipeline/pdf/symbols.ts reads too
_T = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shared", "symbols.json"),
                    encoding="utf-8"))
_codes = lambda t: {int(k, 16): v for k, v in t.items()}
_run = lambda start, chars: {int(start, 16) + i: c for i, c in enumerate(chars)}

# Adobe Symbol encoding, for runs in Symbol fonts whose characters came through as private-use (F020-F0FF) or Latin-1
_SYMBOL = _codes(_T["symbol"])
for _c in range(0x20, 0x7F):          # ASCII punctuation and digits keep their meaning
    _SYMBOL.setdefault(_c, chr(_c))
# the pieces of tall brackets (top, extension, bottom) and a tall integral's in the Symbol encoding, and the
# private-use range the fonts also use for them: a stack of pieces is one bracket (maths.stacks, tex)
_SYMBOL.update({**_run(_T["symbolPieces"]["pieces"], _T["pieces"]), **_run(_T["symbolPieces"]["closing"], _T["closing"]),
                **_run(_T["symbolPieces"]["integral"], _T["integralPieces"])})
_PUA_PIECES = {**_run(_T["privateUse"]["pieces"], _T["pieces"]), **_run(_T["privateUse"]["closing"], _T["closing"]),
               **_codes(_T["privateUse"]["more"])}
# Wingdings (private-use F0xx codes): the bullets, ticks, crosses and boxes the schemes use; a code missing here is
# unnamed, never Symbol's (Higher Graphic Communication 2025's ★ had read as ↔, its ⬟ as À)
_WINGDINGS, _WINGDINGS2 = _codes(_T["wingdings"]), _codes(_T["wingdings2"])
# MathType's MT Extra (private-use F0xx codes or the low code): its glyph names, descriptive and mostly outside the Adobe
# Glyph List, and what they show; a code not here is no Symbol character either
_MTEXTRA = {int(k, 16): tuple(v) for k, v in _T["mathsExtra"].items()}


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
    if in_symbol_font and o == 0xB4:                                    # WinAnsi's acute, which Symbol has not: its ×
        return "×"                                                      # written as Latin
    if in_symbol_font and (0x41 <= o <= 0x5A or 0x61 <= o <= 0x7A):      # a Symbol font read as ASCII: q is θ, l is λ
        return _SYMBOL.get(o, ch)
    if in_symbol_font and 0xC0 <= o <= 0xFF and o not in (0xD7, 0xF7):  # or as Latin-1: Symbol has no accented letter,
        return _SYMBOL.get(o, ch)                                       # so ê is a bracket's piece ⎢ (revised AH 2014)
    return ch


def is_unnamed(ch):
    """a character the PDF could not name: U+FFFD, a control code, or a private-use code no table explains (a name of
    several characters, a ligature named by place, is a name)"""
    if len(ch) != 1:
        return False
    o = ord(ch)
    return ch == "�" or o < 32 or 0x7F <= o < 0xA0 or (0xE000 <= o <= 0xF8FF and o not in _PUA_PIECES)
