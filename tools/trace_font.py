"""The fonts the papers print, traced: each character rendered as an image and the image traced into new outlines, so
the site's fonts carry the designs but none of the font programs (docs/fonts.md: the US protects a font's program,
not its design; the UK protects a design until 25 years after it was first sold, CDPA s.55, so every source here is
from before 2001).

How: FreeType renders the character from the source font, unhinted, at PX_PER_UNIT pixels a font unit of a 2048-unit
em (an image: nothing of the font's outline data is read here); potrace traces the image (its ink: coverage over
half) into cubic curves; fontTools turns them into TrueType's quadratic ones (within MAX_ERR units) and the outline is
placed where the image was, on the source's advance (a measured fact). Every traced font has a 2048-unit em.

Families (FAMILIES), what sqa_font.py builds the site's fonts from:
- "trebuchet": Trebuchet MS (sqa-font's text), from the Core fonts for the Web (1.22, 1998), which Microsoft gave
  away with a licence to use them: the design of 1996;
- "courier": Courier New (sqa-code), the Core fonts' (2.82, 1998);
- "times": Times New Roman (sqa-serif: the code Computing Science's 2014-2017 papers print in Times), the Core fonts'
  (1998: the design of 1932);
- "symbol": Symbol (Monotype, 1989): the papers' ×, −, ±, Greek and arrows, MathJax's operators and brackets;
- "wingdings" (1990), "wingdings2" (Wingdings 2, of the 1990s too), "mtextra" (MathType's MT Extra), "arial" (Arial's
  ►): what the papers print in them that the others lack (crosses and boxes, ★ ⬟ ⌀; ℝ, ℤ, ⋯, ∓…), each from the
  font the papers print it in;
- "dingbats": ITC Zapf Dingbats' design (1978), the question papers' ✓ ("Tick (✓) the box") and ✗, from URW's drawing of it
  (D050000L, Ghostscript's fonts).
The Core fonts' files go in CORE (cache/font_sources/corefonts/<trebuc|courie|times>/, unpacked from trebuc32.exe,
courie32.exe and times32.exe with cabextract); the others are the installed copies. A family's characters: everything its source has
in KEEP's blocks (no Cyrillic, Armenian, Hebrew or Arabic), a symbol-encoded font's through its code table.

  .venv/bin/python tools/trace_font.py                    every family
  .venv/bin/python tools/trace_font.py trebuchet symbol   those named
  .venv/bin/python tools/trace_font.py --pilot            PILOT's characters of Trebuchet MS, for a first look

Writes shared/fonts/traced/<family>-<Style>.ttf (FontForge opens them). A glyph changed there by hand is listed in
shared/fonts/traced/edited.json ({family: {style: "characters"}}) and kept as it is when the family is traced again.
The traced fonts are checked against their sources by tools/glyph_compare.py (the review page's Glyphs tab).
"""
import argparse, ctypes, json, math, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import freetype
import numpy as np
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib.tables._g_l_y_f import Glyph
import fonts
from common import ROOT, SHARED_DIR
from symbols import symbol_char, is_unnamed, _WINGDINGS, _WINGDINGS2, _MTEXTRA

STYLES = ("Regular", "Bold", "Italic", "BoldItalic")
CORE = os.path.join(ROOT, "cache", "font_sources", "corefonts")
OUT = os.path.join(SHARED_DIR, "fonts", "traced")
EDITED = os.path.join(OUT, "edited.json")
UPEM = 2048                     # every traced font's em
PX_PER_UNIT = 2                 # the images' pixels a font unit (4096 px an em)
MAX_ERR = 1                     # font units: a quadratic curve's furthest from potrace's cubic
POTRACE = ["potrace", "-b", "svg", "--flat", "-u", "100", "-a", "1.0", "-O", "1", "-t", "2", "-o", "-", "-"]
# (-O, potrace's curve tolerance, in image pixels: half a font unit. At 0.2 and MAX_ERR 0.25 the outlines kept detail
#  far below what any screen or print shows, 108 points a character, two fifths of them going at 1 and 1 with the
#  traces as near their sources, by glyph_compare.py's measure, and the fonts a third smaller: the maintainer,
#  2026-11-14, for the pages' first loads)
KEEP = [(0x20, 0x7E), (0xA0, 0x2FF), (0x370, 0x3FF), (0x1E00, 0x1EFF), (0x2000, 0x2BFF), (0xFB00, 0xFB06)]


def symbol_code(low):
    """the character Symbol draws at a code (its low byte), or None"""
    c = symbol_char(chr(0xF000 | low), True)
    return c if c and not is_unnamed(c) else None


MTEXTRA_MORE = {0x80: "⇄"}     # MT Extra's beyond what the converter reads it for: its pair of arrows ("arrowpairrightleft")


# family: ({style: file}, the Core fonts' folder or None (the installed copy), a symbol-encoded font's {low code:
# character} reader or None (a Unicode font), the characters it is traced for or None (all KEEP's))
FAMILIES = {
    "trebuchet": ({"Regular": "trebuc.ttf", "Bold": "trebucbd.ttf", "Italic": "trebucit.ttf", "BoldItalic": "trebucbi.ttf"},
                  "trebuc", None, None),
    "courier": ({"Regular": "cour.ttf", "Bold": "courbd.ttf", "Italic": "couri.ttf", "BoldItalic": "courbi.ttf"},
                "courie", None, None),
    "times": ({"Regular": "times.ttf", "Bold": "timesbd.ttf", "Italic": "timesi.ttf", "BoldItalic": "timesbi.ttf"},
              "times", None, None),
    "symbol": ({"Regular": "symbol.ttf"}, None, symbol_code, None),
    "wingdings": ({"Regular": "wingding.ttf"}, None, _WINGDINGS.get, None),
    "wingdings2": ({"Regular": "wingdng2.ttf"}, None, _WINGDINGS2.get, None),
    "mtextra": ({"Regular": "mtextra.ttf"}, None, lambda low: MTEXTRA_MORE.get(low) or _MTEXTRA.get(low, (None, None))[1], None),
    "arial": ({"Regular": "arial.ttf"}, None, None, "►"),
    "dingbats": ({"Regular": "D050000L.otf"}, None, {0x33: "✓", 0x37: "✗"}.get, "✓✗"),   # (a19, a23: their codes in the Zapf Dingbats encoding)
}
# Word prints a bold ✓ or ✗ by stroking its outline, as neither face has a bold: traced as their Bold, thickened by half
# the stroke (em)
STROKED = {"wingdings": "✓✗", "wingdings2": "✓✗"}
STROKE = 0.0286
PILOT = {"Regular": "aegsR&@0123456789Qfj%", "Bold": "agR", "Italic": "afg", "BoldItalic": "ag"}


def source(family, style):
    """a family's source file for a style (a file name matched in any case: the Core fonts' Trebucbd.ttf), or None"""
    files, core, *_ = FAMILIES[family]
    if style not in files:
        return None
    if core is None:
        return fonts.installed(files[style])
    folder = os.path.join(CORE, core)
    names = os.listdir(folder) if os.path.isdir(folder) else []
    return next((os.path.join(folder, n) for n in names if n.lower() == files[style]), None)


def traced_file(family, style):
    return os.path.join(OUT, f"{family}-{style}.ttf")


def glyph_ids(font, codes=None):
    """{character: glyph id} of a font: its Unicode cmap, or a symbol-encoded font's codes read by codes (its (3, 0)
    table's; else its Unicode table's, which URW's Dingbats fills with the font's own codes)"""
    order = {n: i for i, n in enumerate(font.getGlyphOrder())}
    if codes is None:
        return {chr(u): order[n] for u, n in font.getBestCmap().items()}
    out, tables = {}, font["cmap"].tables
    symbolic = any((t.platformID, t.platEncID) == (3, 0) for t in tables)
    for t in tables:
        if (t.platformID, t.platEncID) == ((3, 0) if symbolic else (3, 1)):
            for code, n in sorted(t.cmap.items()):
                c = codes(code & 0xFF)
                if c and c not in out:
                    out[c] = order[n]
    return out


def chars(family, style):
    """{character: glyph id} a family is traced for in a style"""
    path = source(family, style)
    if not path:
        return {}
    _, _, codes, only = FAMILIES[family]
    ids = glyph_ids(TTFont(path, lazy=True), codes)
    return {c: g for c, g in ids.items() if (c in only if only else any(a <= ord(c) <= b for a, b in KEEP))
            and not c.isspace() or c == " "}


def ink(slot):
    """a rendered glyph's ink (coverage over half) as a bool array, read from FreeType's buffer in place (freetype-py's
    bitmap.buffer copies it into a list: seconds for an image of 4096 px an em)"""
    bm = slot.bitmap._FT_Bitmap
    if not bm.rows or not bm.width:
        return np.zeros((0, 0), bool)
    a = np.ctypeslib.as_array(ctypes.cast(bm.buffer, ctypes.POINTER(ctypes.c_ubyte)), shape=(bm.rows, abs(bm.pitch)))
    return a[:, :bm.width] >= 128


def pbm(a):
    """a bool image as a binary PBM"""
    h, w = a.shape
    return f"P4\n{w} {h}\n".encode() + np.packbits(a, axis=1).tobytes()


def thickened(a, r):
    """a bool image grown by r pixels all round, r (rounded up) added to each side"""
    pad = math.ceil(r)
    a = np.pad(a, pad)
    h, w = a.shape
    run = np.pad(np.cumsum(a, axis=1, dtype=np.int32), ((0, 0), (1, 0)))
    x, out = np.arange(w), np.zeros_like(a)
    for dy in range(-pad, pad + 1):
        if abs(dy) <= r:
            half = int(math.sqrt(r * r - dy * dy))
            wide = run[:, np.minimum(x + half + 1, w)] > run[:, np.maximum(x - half, 0)]
            out[max(dy, 0):h + min(dy, 0)] |= wide[max(-dy, 0):h - max(dy, 0)]
    return out, pad


def trace(face, gid, stroke=0):
    """a glyph's outline in font units of UPEM (a RecordingPen's, cubic) and its advance, or (None, advance) when it
    draws nothing (the face set at PX_PER_UNIT pixels a unit; a glyph FreeType cannot rasterise that large, its
    "raster overflow", at half that, a quarter, down to a sixteenth: Trebuchet MS's italic Ω, Times New Roman's
    widest); stroke (em) thickens it as a stroke that wide along its outline does"""
    ppu = PX_PER_UNIT
    while True:
        try:
            face.load_glyph(gid, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
            break
        except freetype.FT_Exception:
            if ppu <= PX_PER_UNIT / 16:
                raise
            ppu /= 2
            face.set_pixel_sizes(round(UPEM * ppu), round(UPEM * ppu))
    if ppu != PX_PER_UNIT:
        face.set_pixel_sizes(UPEM * PX_PER_UNIT, UPEM * PX_PER_UNIT)
        print(f"  glyph {gid}: traced at {ppu} px a unit")
    g = face.glyph
    a, pad = ink(g), 0
    if stroke and a.any():
        a, pad = thickened(a, stroke / 2 * UPEM * ppu)
    return outline(a, g.bitmap_left - pad, g.bitmap_top + pad, ppu) if a.any() else None, round(g.advance.x / 64 / ppu)


def outline(a, left, top, ppu=PX_PER_UNIT):
    """an image's ink traced: a RecordingPen in font units (cubic), the image's top-left corner `left` pixels right of
    the origin and `top` above it, ppu pixels a unit"""
    svg = subprocess.run(POTRACE, input=pbm(a), capture_output=True, check=True).stdout.decode()
    tx, ty, sx, sy = map(float, re.search(r'translate\(([-\d.]+),([-\d.]+)\) scale\(([-\d.]+),([-\d.]+)\)', svg).groups())
    k = 1 / ppu
    rec = RecordingPen()
    for d in re.findall(r'<path d="([^"]+)"', svg):
        parse_path(d, TransformPen(rec, (k * sx, 0, 0, -k * sy, k * (left + tx), k * (top - ty))))
    return rec


def glyph(rec):
    """a TrueType glyph of a traced outline: quadratic, outer contours clockwise"""
    area = AreaPen()
    rec.replay(area)
    pen = TTGlyphPen(None)
    cu2qu = Cu2QuPen(pen, MAX_ERR, reverse_direction=False)
    rec.replay(ReverseContourPen(cu2qu) if area.value > 0 else cu2qu)     # (AreaPen: anticlockwise is positive)
    return pen.glyph()


def build(family, style, wanted, edited, stroke=0):
    """one family's style traced into OUT, the glyphs edited by hand kept from the file there -> characters traced"""
    face = freetype.Face(source(family, "Regular" if stroke else style))
    face.set_pixel_sizes(UPEM * PX_PER_UNIT, UPEM * PX_PER_UNIT)
    old = TTFont(traced_file(family, style)) if edited and os.path.exists(traced_file(family, style)) else None
    order, glyphs, hmtx, cmap = [".notdef"], {".notdef": Glyph()}, {".notdef": (UPEM // 2, 0)}, {}
    for ch, gid in sorted(wanted.items()):
        name = f"uni{ord(ch):04X}" if ord(ch) <= 0xFFFF else f"u{ord(ch):X}"
        if old is not None and ch in edited and ord(ch) in old.getBestCmap():
            kept = old.getBestCmap()[ord(ch)]
            glyphs[name], hmtx[name] = old["glyf"][kept], old["hmtx"][kept]
        else:
            rec, adv = trace(face, gid, stroke)
            glyphs[name], hmtx[name] = glyph(rec) if rec else Glyph(), (adv, 0)
        order.append(name)
        cmap[ord(ch)] = name
    fb = FontBuilder(UPEM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    for n in order:                                   # (left side bearings from the outlines' own boxes)
        g = glyf[n]
        g.recalcBounds(glyf)
        hmtx[n] = (hmtx[n][0], g.xMin if g.numberOfContours else 0)
    fb.setupHorizontalMetrics(hmtx)
    fb.setupHorizontalHeader(ascent=round(UPEM * 0.94), descent=-round(UPEM * 0.22))
    fb.setupNameTable({"familyName": f"traced-{family}", "styleName": style})
    fb.setupOS2(fsType=0)
    fb.setupPost()
    os.makedirs(OUT, exist_ok=True)
    fb.save(traced_file(family, style))
    return len(cmap)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("families", nargs="*", help=f"families ({', '.join(FAMILIES)}; default all)")
    ap.add_argument("--pilot", action="store_true", help="PILOT's characters of Trebuchet MS only")
    args = ap.parse_args()
    edited = json.load(open(EDITED)) if os.path.exists(EDITED) else {}
    for family in (["trebuchet"] if args.pilot else args.families or FAMILIES):
        for style in STYLES:
            if not source(family, style):
                if style in FAMILIES[family][0]:
                    print(f"{family} {style}: no source ({FAMILIES[family][0][style]} not found)")
                continue
            wanted = chars(family, style)
            if args.pilot:
                wanted = {c: g for c, g in wanted.items() if c in PILOT[style]}
            n = build(family, style, wanted, set(edited.get(family, {}).get(style, "")))
            print(f"{family} {style}: {n} characters traced from {os.path.relpath(source(family, style), ROOT)}")
        if family in STROKED:
            n = build(family, "Bold", {c: g for c, g in chars(family, "Regular").items() if c in STROKED[family]}, set(), STROKE)
            print(f"{family} Bold: {n} characters traced from its Regular, stroked")
    print(f"-> {os.path.relpath(OUT, ROOT)}/")


if __name__ == "__main__":
    main()
