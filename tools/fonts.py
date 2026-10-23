"""Fonts embedded in the papers' PDFs, read for the converter's names.py (which names glyphs a PDF cannot name) and
sqa_font.py (which counts the Symbol glyphs the papers print), and the installed copies of the papers' fonts.

- The text trace gives glyph ids but only a face's name; matching glyph positions against MuPDF's SVG output, which
  names the subset of every run, attributes each glyph id to its subset (unicode_maps, pos_key, pos_find).
- A glyph is keyed by its shape (glyph_key): two subsets of one font give it the same key.
"""
import hashlib, os, re
from io import BytesIO
from fontTools.ttLib import TTFont, newTable

PUA = 0xE000                                   # private-use code points: a glyph the PDF cannot name, by its id
PUA_END = 0xF8FF
# where the installed copies of the papers' fonts are looked for (Trebuchet MS, Symbol, Times, Arial, Wingdings…)
SYSTEM_DIRS = ["/usr/share/fonts/wps-fonts", "/usr/share/fonts/TTF", "/usr/share/fonts/truetype/msttcorefonts",
               "/usr/share/fonts/msttcore", "/usr/share/fonts/liberation", "/usr/share/fonts/truetype/liberation",
               "/usr/share/fonts/gsfonts", os.path.expanduser("~/.local/share/fonts"), os.path.expanduser("~/.fonts")]


def installed(file_name):
    """the path of an installed font file (e.g. "symbol.ttf"), or None"""
    return next((os.path.join(d, file_name) for d in SYSTEM_DIRS if os.path.exists(os.path.join(d, file_name))), None)
TEXT = re.compile(r'<text[^>]*?transform="matrix\(([^)]*)\)"[^>]*?font-family="([^"]+)"[^>]*>(.*?)</text>', re.S)
TSPAN = re.compile(r'<tspan y="([-\d.]+)" x="([^"]*)">(.*?)</tspan>', re.S)


def svg_families(page):
    """{position key: subset font name} for every glyph of the page's SVG export (MuPDF names the exact subset of each
    text run there, with per-glyph positions)"""
    pos = {}
    for m in TEXT.finditer(page.get_svg_image(text_as_path=False)):
        a, b, c, d, e, f = [float(v) for v in m.group(1).split()]
        for t in TSPAN.finditer(m.group(3)):
            y0, xs, txt = float(t.group(1)), [float(v) for v in t.group(2).split()], unescape(t.group(3))
            for ch, x0 in zip(txt, xs):
                pos[pos_key(a * x0 + c * y0 + e, b * x0 + d * y0 + f, ch)] = m.group(2)
    return pos


def unicode_maps(doc):
    """{page: {subset font name: {unicode: glyph id}}}.
    The text trace gives glyph ids but only the face name; matching glyph origins with the SVG export's (svg_families)
    attributes every glyph id to its subset."""
    maps = {}
    for page in doc:
        pmaps = maps.setdefault(page.number, {})
        pos = svg_families(page)
        for span in page.get_texttrace():
            for ch in span["chars"]:
                uni, gid, (ox, oy) = ch[0], ch[1], ch[2]
                if uni <= 31 or gid <= 0:
                    continue
                fam = pos_find(pos, ox, oy, chr(uni))
                if fam is None:
                    continue
                m = pmaps.setdefault(fam, {})
                m.setdefault(uni, gid)
                if uni == 0xFFFD:            # glyph the PDF cannot name: reachable through a private-use code point
                    m.setdefault(PUA + gid, gid)
    return maps


GRID = 4   # positions are matched on a quarter-point grid, searching the neighbouring cells

def pos_key(x, y, ch):
    return (round(x * GRID), round(y * GRID), ch)

def pos_find(pos, x, y, ch):
    kx, ky = round(x * GRID), round(y * GRID)
    for dx in (0, -1, 1):
        for dy in (0, -1, 1):
            v = pos.get((kx + dx, ky + dy, ch))
            if v is not None:
                return v
    return None


def unescape(t):
    return re.sub(r"&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);",
                  lambda e: chr(int(e.group(1)[2:], 16)) if e.group(1).startswith("#x") else chr(int(e.group(1)[1:])) if e.group(1).startswith("#")
                  else {"amp": "&", "lt": "<", "gt": ">", "quot": '"', "apos": "'"}[e.group(1)], t)


def internal_names(buf, fext):
    """every name the font program carries (family, full, PostScript); MuPDF names SVG runs by one of these"""
    out = []
    try:
        if fext == "ttf":
            t = TTFont(BytesIO(buf))
            if "name" in t:
                out = [t["name"].getDebugName(i) for i in (1, 4, 6)]
        elif fext == "cff":
            tbl = newTable("CFF "); tbl.decompile(buf, None)
            out = list(tbl.cff.fontNames)
    except Exception:
        pass
    return [n for n in dict.fromkeys(out) if n]


# ---------------------------------------------------------------- names and keys
def face_of(name):
    """BaseFont name without the random 'ABCDEF+' subset prefix"""
    return re.sub(r"^[A-Z]{6}\+", "", name)


def glyph_key(outline, adv, lsb):
    """identity of a glyph as rendered: its flattened outline (font units) and metrics; two subsets of the same font
    give identical keys, another version of the face usually does not"""
    return hashlib.blake2b(repr((outline, adv, lsb)).encode(), digest_size=8).hexdigest()

