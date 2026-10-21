"""Trebuchet MS traced: each character rendered as an image and the image traced into new outlines, so sqa-font
carries Trebuchet MS's design but none of its font program (docs/site.md, "Going live"; the US protects a font's
program, not its design; in the UK the design of 1996 is free to copy since 2022, CDPA s.55).

How: FreeType renders the character from the source font, unhinted, at PX_PER_UNIT pixels a font unit (an image:
nothing of the font's outline data is read here); potrace traces the image (its ink: coverage over half) into cubic
curves; fontTools turns them into TrueType's quadratic ones (within MAX_ERR font units) and the outline is placed
where the image was, on its own advance (the source's advance width, a measured fact). The traced fonts are checked
against their source by tools/glyph_compare.py ("traced": the review page's Glyphs tab).

  .venv/bin/python tools/trace_font.py --pilot      PILOT's characters only, for a first look
  .venv/bin/python tools/trace_font.py              every character (chars()), every style

Sources (source()): the installed Trebuchet MS (5.15, 2016) or the Core fonts for the Web's (1.22, 1998), which
Microsoft gave away with a licence to use them: SOURCE says which (the two compared first: glyph_compare.py
trebuchet-1998). The Core fonts' file go in CORE (cache/font_sources/corefonts/trebuc/, from trebuc32.exe, unpacked
with cabextract). Written to cache/traced/traced-<Style>.ttf.
"""
import argparse, ctypes, os, re, subprocess, sys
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
from common import ROOT

SYSTEM_FILES = {"Regular": "trebuc.ttf", "Bold": "trebucbd.ttf", "Italic": "trebucit.ttf", "BoldItalic": "trebucbi.ttf"}
CORE = os.path.join(ROOT, "cache", "font_sources", "corefonts", "trebuc")
SOURCE = "installed"            # or "1998": the Core fonts' copy
OUT = os.path.join(ROOT, "cache", "traced")
PX_PER_UNIT = 2                 # the images' pixels a font unit (2048 units an em: 4096 px)
MAX_ERR = 0.25                  # font units: a quadratic curve's furthest from potrace's cubic
POTRACE = ["potrace", "-b", "svg", "--flat", "-u", "100", "-a", "1.0", "-O", "0.2", "-t", "2", "-o", "-", "-"]
LEFT_OUT = [(0x0000, 0x001F), (0x007F, 0x009F), (0x0400, 0x052F), (0x0530, 0x058F)]   # controls, Cyrillic, Armenian
PILOT = {"Regular": "aegsR&@0123456789Qfj%", "Bold": "agR", "Italic": "afg", "BoldItalic": "ag"}
STYLES = tuple(SYSTEM_FILES)


def core_file(style):
    return os.path.join(CORE, SYSTEM_FILES[style])


def source(style):
    """the source font's file for a style"""
    return core_file(style) if SOURCE == "1998" else fonts.installed(SYSTEM_FILES[style])


def traced_file(style):
    return os.path.join(OUT, f"traced-{style}.ttf")


def chars(style):
    """the characters traced: everything the source has, but for LEFT_OUT and spaces"""
    path = source(style)
    if not path:
        return set()
    return {chr(u) for u in TTFont(path, lazy=True).getBestCmap()
            if not any(a <= u <= b for a, b in LEFT_OUT) and not chr(u).isspace()}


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


def trace(face, ch):
    """a character's outline in font units (a RecordingPen's, cubic) and its advance, or (None, advance) when it draws
    nothing (the face set at PX_PER_UNIT pixels a font unit)"""
    face.load_char(ch, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
    g = face.glyph
    adv = round(g.advance.x / 64 / PX_PER_UNIT)
    a = ink(g)
    if not a.any():
        return None, adv
    svg = subprocess.run(POTRACE, input=pbm(a), capture_output=True, check=True).stdout.decode()
    tx, ty, sx, sy = map(float, re.search(r'translate\(([-\d.]+),([-\d.]+)\) scale\(([-\d.]+),([-\d.]+)\)', svg).groups())
    k = 1 / PX_PER_UNIT                          # (image px -> font units; the image's top-left at (left, top))
    rec = RecordingPen()
    for d in re.findall(r'<path d="([^"]+)"', svg):
        parse_path(d, TransformPen(rec, (k * sx, 0, 0, -k * sy, k * (g.bitmap_left + tx), k * (g.bitmap_top - ty))))
    return rec, adv


def glyph(rec):
    """a TrueType glyph of a traced outline: quadratic, outer contours clockwise"""
    area = AreaPen()
    rec.replay(area)
    pen = TTGlyphPen(None)
    cu2qu = Cu2QuPen(pen, MAX_ERR, reverse_direction=False)
    rec.replay(ReverseContourPen(cu2qu) if area.value > 0 else cu2qu)     # (AreaPen: anticlockwise is positive)
    return pen.glyph()


def build(style, wanted, ascent, descent):
    """one style traced into cache/traced/ -> (characters, path)"""
    path = source(style)
    face = freetype.Face(path)
    upem = face.units_per_EM
    face.set_pixel_sizes(upem * PX_PER_UNIT, upem * PX_PER_UNIT)
    order, glyphs, hmtx, cmap = [".notdef"], {".notdef": Glyph()}, {".notdef": (upem // 2, 0)}, {}
    for ch in sorted(wanted):
        rec, adv = trace(face, ch)
        name = f"uni{ord(ch):04X}" if ord(ch) <= 0xFFFF else f"u{ord(ch):X}"
        order.append(name)
        glyphs[name], hmtx[name], cmap[ord(ch)] = glyph(rec) if rec else Glyph(), (adv, 0), name
    fb = FontBuilder(upem, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    for n in order:                                   # (left side bearings from the outlines' own boxes)
        g = glyf[n]
        g.recalcBounds(glyf)
        hmtx[n] = (hmtx[n][0], g.xMin if g.numberOfContours else 0)
    fb.setupHorizontalMetrics(hmtx)
    fb.setupHorizontalHeader(ascent=ascent, descent=descent)
    fb.setupNameTable({"familyName": "sqa-traced", "styleName": style})
    fb.setupOS2(sTypoAscender=ascent, sTypoDescender=descent, usWinAscent=ascent, usWinDescent=-descent, fsType=0)
    fb.setupPost()
    os.makedirs(OUT, exist_ok=True)
    fb.save(traced_file(style))
    return len(cmap), traced_file(style)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pilot", action="store_true", help="PILOT's characters only")
    args = ap.parse_args()
    for style in STYLES:
        if not source(style):
            print(f"{style}: no source ({SOURCE})")
            continue
        n, path = build(style, set(PILOT[style]) if args.pilot else chars(style), 1923, -455)
        print(f"{style}: {n} characters traced from {SOURCE} Trebuchet MS -> {os.path.relpath(path, ROOT)}")


if __name__ == "__main__":
    main()
