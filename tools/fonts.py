"""Fonts embedded in the papers' PDFs, read for sqa_font.py (which builds sqa-font from them) and the converter's
names.py (which names glyphs a PDF cannot name).

- PDF-embedded TrueType subsets lack the tables fontTools expects (OS/2, name, post) and only carry a Mac/symbol cmap,
  so a Unicode cmap is rebuilt: glyph ids come from the page text trace, attributed to the right subset by matching
  glyph positions against MuPDF's SVG output, which names the subset of every run (unicode_maps, pos_key, pos_find).
- Glyph outlines are read with their metrics (extract_tt) and keyed by their shape (glyph_key); sqa_font.py writes a
  set of them, from several subsets, as one font.

subsets(pdf_path, out_dir) -> {pdf font name: (its TrueType file in out_dir, [code points the text trace vouches for])}
"""
import copy, hashlib, os, re
from io import BytesIO
import pymupdf
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import ttProgram
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen

PUA = 0xE000                                   # private-use code points: a glyph the PDF cannot name, by its id
PUA_END = 0xF8FF
# where the installed copies of the papers' fonts are looked for (Trebuchet MS, Symbol, Times, Arial, Wingdings…)
SYSTEM_DIRS = ["/usr/share/fonts/wps-fonts", "/usr/share/fonts/TTF", "/usr/share/fonts/truetype/msttcorefonts",
               "/usr/share/fonts/msttcore", "/usr/share/fonts/liberation", "/usr/share/fonts/truetype/liberation",
               os.path.expanduser("~/.local/share/fonts"), os.path.expanduser("~/.fonts")]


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


def cmap_from_mac(t):
    """unicode -> glyph name from a (1,0) Mac Roman cmap subtable"""
    out = {}
    for sub in t["cmap"].tables if "cmap" in t else []:
        if (sub.platformID, sub.platEncID) == (1, 0):
            for code, g in sub.cmap.items():
                try:
                    out.setdefault(ord(bytes([code]).decode("mac_roman")), g)
                except Exception:
                    pass
        elif (sub.platformID, sub.platEncID) == (3, 0):   # symbol cmap: codes F020-F0FF are cp1252 bytes
            for code, g in sub.cmap.items():
                try:
                    out.setdefault(ord(bytes([code & 0xFF]).decode("cp1252")), g)
                except Exception:
                    pass
    return out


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


def repair_ttf(buf, name, umap):
    """-> (font data, traced code points). The Unicode cmap is the text trace plus, when at least three traced glyphs
    confirm it, the subset's Mac Roman table; many exporters write a meaningless one (codes assigned to glyphs in
    order of use), which the trace rarely overlaps."""
    t = TTFont(BytesIO(buf))
    n = t["maxp"].numGlyphs
    try:
        order = t.getGlyphOrder()
    except Exception:
        order = None
    if not order or len(order) != n:
        order = [f"g{i}" for i in range(n)]
        t.setGlyphOrder(order)
    fb = FontBuilder(font=t)
    traced = {u: order[g] for u, g in umap.items() if g < n}
    mac = cmap_from_mac(t)
    shared = [u for u in traced if u in mac]
    agree = sum(1 for u in shared if mac[u] == traced[u])
    if traced and (len(shared) < 3 or agree < 0.8 * len(shared)):
        cmap = traced
    else:
        cmap = dict(mac); cmap.update(traced)
    if not cmap:
        raise ValueError("no unicode mapping")
    fb.setupCharacterMap(cmap)
    if "OS/2" not in t:
        fb.setupOS2()
    if "name" not in t:
        fb.setupNameTable({"familyName": name, "styleName": "Regular"})
    if "post" not in t:
        fb.setupPost()
    out = BytesIO(); t.save(out); return out.getvalue(), sorted(traced)


def subsets(pdf_path, out_dir):
    """the PDF's embedded TrueType subsets, each repaired into a file in out_dir: {pdf font name: (path, [code points
    the text trace vouches for])} (fonts not embedded, or not TrueType, are left out)"""
    doc = pymupdf.open(pdf_path)
    umaps = unicode_maps(doc)                       # {page: {svg family: {unicode: gid}}}
    pages, xrefs = {}, {}
    for page in doc:
        names = []
        for xref, _ext, _typ, name, *_ in page.get_fonts():
            names.append(name); xrefs.setdefault(name, xref)
        pages[page.number] = names
    out = {}
    for name, xref in xrefs.items():
        _, fext, _, buf = doc.extract_font(xref)
        if fext != "ttf" or not buf:
            continue
        names = [name, name.split("+", 1)[-1]] + internal_names(buf, fext)
        umap = {}
        for pno, pnames in pages.items():           # glyph ids only from pages this font object is used on
            if name in pnames:
                for n in names:
                    for u, g in umaps.get(pno, {}).get(n, {}).items():
                        umap.setdefault(u, g)
        try:
            data, codes = repair_ttf(buf, name, umap)
        except Exception:                           # (a subset fontTools cannot read, or with nothing mapped)
            continue
        path = os.path.join(out_dir, f"{len(out)}.ttf")
        with open(path, "wb") as fh:
            fh.write(data)
        out[name] = (path, codes)
    return out


# ---------------------------------------------------------------- merging the subsets of a face into one font
def face_of(name):
    """BaseFont name without the random 'ABCDEF+' subset prefix"""
    return re.sub(r"^[A-Z]{6}\+", "", name)


def glyph_key(outline, adv, lsb):
    """identity of a glyph as rendered: its flattened outline (font units) and metrics; two subsets of the same font
    give identical keys, another version of the face usually does not"""
    return hashlib.blake2b(repr((outline, adv, lsb)).encode(), digest_size=8).hexdigest()


def strip_instructions(g):
    """drop a TrueType glyph's hinting program (fontTools expects simple glyphs to carry one, so leave it empty)"""
    if hasattr(g, "program"):
        if g.isComposite():
            del g.program
        else:
            g.program = ttProgram.Program(); g.program.fromBytecode(b"")


def extract_tt(font, traced):
    """a TrueType font's glyphs, as plain data (so a harvest can be kept on disk): {"upem", "auth": {code point: glyph
    key} (those the trace vouches for, every one when traced is None; never a private-use code or U+FFFD, the trace's
    'unnamed'), "recs": {glyph key: {adv, lsb, glyph, comps}} (every glyph its cmap reaches, composites keeping their
    structure and their components recorded too), "notdef", "meta": the font-wide values a font built from it takes
    (meta)}"""
    glyf, hmtx, gs = font["glyf"], font["hmtx"], font.getGlyphSet()
    keys, recs = {}, {}
    def record(name):
        g = glyf[name]
        comps = [visit(c.glyphName) for c in g.components] if g.isComposite() else []
        adv, lsb = hmtx[name]
        pen = DecomposingRecordingPen(gs); gs[name].draw(pen)
        return glyph_key(pen.value, adv, lsb), {"adv": adv, "lsb": lsb, "glyph": copy.deepcopy(g), "comps": comps}
    def visit(name):
        if name not in keys:
            keys[name], rec = record(name)
            recs.setdefault(keys[name], rec)
        return keys[name]
    auth = {}
    for u, name in (font.getBestCmap() or {}).items():
        k = visit(name)
        if not PUA <= u <= PUA_END and u != 0xFFFD and (traced is None or u in traced):
            auth[u] = k
    return {"upem": font["head"].unitsPerEm, "auth": auth, "recs": recs, "notdef": record(font.getGlyphOrder()[0])[1],
            "meta": meta(font)}


OS2_FIELDS = ("version", "usWeightClass", "usWidthClass", "fsType", "fsSelection", "sTypoAscender", "sTypoDescender",
              "sTypoLineGap", "usWinAscent", "usWinDescent", "sxHeight", "sCapHeight")


def meta(font):
    """a font's font-wide values: its vertical metrics, head flags, OS/2 values and italic angle"""
    h, head = font["hhea"], font["head"]
    os2 = font["OS/2"] if "OS/2" in font else None
    return {"hhea": (h.ascent, h.descent, h.lineGap),
            "head": {k: getattr(head, k) for k in ("flags", "macStyle", "lowestRecPPEM", "fontRevision")},
            "os2": {k: getattr(os2, k) for k in OS2_FIELDS if os2 is not None and hasattr(os2, k)},
            "italic_angle": font["post"].italicAngle if "post" in font else 0}
