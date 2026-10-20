"""Fonts embedded in the papers' PDFs, read for sqa_font.py (which builds sqa-font from them) and the converter's
names.py (which names glyphs a PDF cannot name).

- PDF-embedded TrueType subsets lack the tables fontTools expects (OS/2, name, post) and only carry a Mac/symbol cmap,
  so a Unicode cmap is rebuilt: glyph ids come from the page text trace, attributed to the right subset by matching
  glyph positions against MuPDF's SVG output, which names the subset of every run (unicode_maps, pos_key, pos_find).
- Glyph outlines are read with their metrics (extract_tt) and keyed by their shape (glyph_key); a set of glyphs from
  several subsets is written as one font (write_merged).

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
               "/usr/share/fonts/msttcore", os.path.expanduser("~/.local/share/fonts"), os.path.expanduser("~/.fonts")]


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
    """a TrueType font's glyphs: {"upem", "auth": {code point: glyph key} (those the trace vouches for, every one when
    traced is None; never a private-use code or U+FFFD, the trace's 'unnamed'), "recs": {glyph key: {adv, lsb, glyph,
    comps}} (every glyph its cmap reaches, composites keeping their structure and their components recorded too),
    "notdef", "font"}"""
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
            "font": font}


def write_merged(var, family, path):
    """a TrueType font of chosen glyph records: var {upem, cmap: {code point: glyph key}, glyphs: {glyph key: record},
    notdef, font (whose vertical metrics, head flags and OS/2 values it takes)}, named family (its other names are the
    caller's to set)"""
    f0 = var["font"]
    names = {}
    for u, k in sorted(var["cmap"].items()):
        names.setdefault(k, f"uni{u:04X}" if u <= 0xFFFF else f"u{u:X}")
    for i, k in enumerate(var["glyphs"]):
        names.setdefault(k, f"g{i}")
    glyphs = {".notdef": var["notdef"], **{names[k]: rec for k, rec in var["glyphs"].items()}}
    fb = FontBuilder(var["upem"], isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap({u: names[k] for u, k in var["cmap"].items()})
    for rec in glyphs.values():
        if rec["glyph"].isComposite():
            for comp, k in zip(rec["glyph"].components, rec["comps"]):
                comp.glyphName = names[k]
    fb.setupGlyf({n: rec["glyph"] for n, rec in glyphs.items()})
    fb.setupHorizontalMetrics({n: (rec["adv"], rec["lsb"]) for n, rec in glyphs.items()})
    h0 = f0["hhea"]
    fb.setupHorizontalHeader(ascent=h0.ascent, descent=h0.descent, lineGap=h0.lineGap)
    head, head0 = fb.font["head"], f0["head"]
    head.flags, head.macStyle, head.lowestRecPPEM, head.fontRevision = head0.flags, head0.macStyle, head0.lowestRecPPEM, head0.fontRevision
    fb.setupNameTable({"familyName": family, "styleName": "Regular"})
    os2 = f0["OS/2"] if "OS/2" in f0 else None
    values = {k: getattr(os2, k) for k in ("version", "usWeightClass", "usWidthClass", "fsType", "fsSelection", "sTypoAscender", "sTypoDescender",
                                           "sTypoLineGap", "usWinAscent", "usWinDescent", "sxHeight", "sCapHeight") if os2 is not None and hasattr(os2, k)}
    if values.get("version", 4) < 4:
        values["fsSelection"] = values.get("fsSelection", 0) & 0x7F     # bits 7-9 only exist from version 4
    fb.setupOS2(**values)
    fb.setupPost()
    fb.save(path)
