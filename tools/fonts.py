"""Fonts for the font tools (sqa_font.py, trace_font.py): the installed copies of the papers' fonts, a face's name
without its subset tag, and a glyph's key by its shape.

- A glyph is keyed by its shape (glyph_key): two subsets of one font give it the same key.
"""
import hashlib, os, re

# where the installed copies of the papers' fonts are looked for (Trebuchet MS, Symbol, Times, Arial, Wingdings…)
SYSTEM_DIRS = ["/usr/share/fonts/wps-fonts", "/usr/share/fonts/TTF", "/usr/share/fonts/truetype/msttcorefonts",
               "/usr/share/fonts/msttcore", "/usr/share/fonts/liberation", "/usr/share/fonts/truetype/liberation",
               "/usr/share/fonts/gsfonts", os.path.expanduser("~/.local/share/fonts"), os.path.expanduser("~/.fonts")]


def installed(file_name):
    """the path of an installed font file (e.g. "symbol.ttf"), or None"""
    return next((os.path.join(d, file_name) for d in SYSTEM_DIRS if os.path.exists(os.path.join(d, file_name))), None)


# ---------------------------------------------------------------- names and keys
def face_of(name):
    """BaseFont name without the random 'ABCDEF+' subset prefix"""
    return re.sub(r"^[A-Z]{6}\+", "", name)


def glyph_key(outline, adv, lsb):
    """identity of a glyph as rendered: its flattened outline (font units) and metrics; two subsets of the same font
    give identical keys, another version of the face usually does not"""
    return hashlib.blake2b(repr((outline, adv, lsb)).encode(), digest_size=8).hexdigest()

