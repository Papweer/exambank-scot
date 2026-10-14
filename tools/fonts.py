"""Fonts embedded in the papers' PDFs, read for sqa_font.py (which builds sqa-font from them) and the converter's
names.py (which names glyphs a PDF cannot name).

- PDF-embedded TrueType subsets lack the tables browsers and fontTools expect (OS/2, name, post) and only carry a
  Mac/symbol cmap, so a Unicode cmap is rebuilt: glyph ids come from the page text trace, attributed to the right
  subset by matching glyph positions against MuPDF's SVG output, which names the subset of every run (unicode_maps,
  pos_key, pos_find). Bare CFF fonts are wrapped into OTF.
- Glyph outlines are read with their metrics (extract_tt) and keyed by their shape (glyph_key); a set of glyphs from
  several subsets is written as one font (write_merged).

build_fonts(pdf_path, tag, out_dir) -> {pdf font name: {"family": css id, "file": filename, "fallback": generic},
                                        "_aliases": {other name: [pdf font names]}, "_pages": {page: [pdf font names]},
                                        "_traced": {pdf font name: [code points the text trace vouches for]}}
"""
import copy, hashlib, os, re
from io import BytesIO
import pymupdf
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import ttProgram
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import RecordingPen, DecomposingRecordingPen
from fontTools.misc.psCharStrings import T2CharString
from fontTools.agl import toUnicode

PUA = 0xE000                                   # private-use code points for unnamed glyphs
PUA_END = 0xF8FF
SERIF = ("Times", "Imprint", "Goudy", "Rotis", "Georgia", "Book", "Garamond", "Cambria")
# metric-compatible stand-ins for the standard fonts that PDFs leave non-embedded (Arial/Helvetica, Times, Courier)


def std_family_for(name):
    low = name.lower()
    if "courier" in low or "mono" in low:
        return "f_std_mono"
    if any(k in low for k in ("times", "symbol", "georgia", "book", "garamond", "cambria", "imprint", "goudy")):
        return "f_std_serif"
    return "f_std_sans"


def family_id(tag, name):
    return "f_" + re.sub(r"[^A-Za-z0-9_-]", "_", f"{tag}_{name}")


def fallback_for(name):
    return "serif" if any(k in name for k in SERIF) else "sans-serif"


TEXT = re.compile(r'<text[^>]*?transform="matrix\(([^)]*)\)"[^>]*?font-family="([^"]+)"[^>]*>(.*?)</text>', re.S)
TSPAN = re.compile(r'<tspan y="([-\d.]+)" x="([^"]*)">(.*?)</tspan>', re.S)


def unicode_maps(doc):
    """{subset font name: {unicode: glyph id}}.
    MuPDF's SVG output names the exact subset used by each text run (with per-glyph positions) while the text trace
    gives glyph ids but only the face name; matching glyph origins between the two attributes every glyph id to its subset."""
    maps = {}
    for page in doc:
        pmaps = maps.setdefault(page.number, {})
        svg = page.get_svg_image(text_as_path=False)
        pos = {}
        for m in TEXT.finditer(svg):
            a, b, c, d, e, f = [float(v) for v in m.group(1).split()]
            fam = m.group(2)
            for t in TSPAN.finditer(m.group(3)):
                y0 = float(t.group(1))
                xs = [float(v) for v in t.group(2).split()]
                txt = unescape(t.group(3))
                for ch, x0 in zip(txt, xs):
                    pos[pos_key(a * x0 + c * y0 + e, b * x0 + d * y0 + f, ch)] = fam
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


def cff_to_otf(buf, name, umap):
    """-> (font data, code points): glyph names (AGL) are as authoritative as the trace, so all of them"""
    tbl = newTable("CFF "); tbl.decompile(buf, None)
    f = tbl.cff[0]; order = list(f.charset)
    fb = FontBuilder(1000, isTTF=False); fb.setupGlyphOrder(order); fb.font["CFF "] = tbl
    widths = {}
    for g in order:
        cs = f.CharStrings[g]
        try:
            cs.draw(RecordingPen()); w = cs.width
        except Exception:
            w = None
        widths[g] = (int(w) if w is not None else 500, 0)
    fb.setupHorizontalMetrics(widths)
    cmap = {}
    for g in order:                       # glyph names (AGL) first, then the text trace for anything unnamed
        u = toUnicode(g)
        if len(u) == 1:
            cmap.setdefault(ord(u), g)
    for u, gid in umap.items():
        if gid < len(order):
            cmap.setdefault(u, order[gid])
    fb.setupCharacterMap(cmap)
    fb.setupHorizontalHeader(ascent=850, descent=-250)
    fb.setupNameTable({"familyName": name, "styleName": "Regular"})
    fb.setupOS2(); fb.setupPost()
    out = BytesIO(); fb.save(out); return out.getvalue(), sorted(cmap)


def build_fonts(pdf_path, tag, out_dir):
    """returns {BaseFont name: info, ..., "_aliases": {other name: [BaseFont names]}, "_pages": {page: [BaseFont names]},
    "_traced": {BaseFont name: [code points the text trace vouches for]}} (merge_faces consumes and drops "_traced")"""
    os.makedirs(out_dir, exist_ok=True)
    doc = pymupdf.open(pdf_path)
    umaps = unicode_maps(doc)                       # {page: {svg family: {unicode: gid}}}
    pages, xrefs = {}, {}
    for page in doc:
        names = []
        for xref, ext, typ, name, *_ in page.get_fonts():
            names.append(name); xrefs.setdefault(name, xref)
        pages[page.number] = names
    result, aliases, traced = {}, {}, {}
    for name, xref in xrefs.items():
        try:
            _, fext, _, buf = doc.extract_font(xref)
            if fext == "n/a" or not buf:               # not embedded: use the metric-compatible stand-in
                result[name] = {"family": std_family_for(name), "file": None, "std": True, "fallback": fallback_for(name)}
                continue
            names = [name, name.split("+", 1)[-1]] + internal_names(buf, fext)
            umap = {}
            for pno, pnames in pages.items():       # glyph ids only from pages this font object is used on
                if name in pnames:
                    for n in names:
                        for u, g in umaps.get(pno, {}).get(n, {}).items():
                            umap.setdefault(u, g)
            if fext == "ttf":
                (data, codes), fext = repair_ttf(buf, name, umap), "ttf"
            elif fext == "cff":
                (data, codes), fext = cff_to_otf(buf, name, umap), "otf"
            elif fext == "otf":
                data, codes = buf, None
            else:
                continue
            fid = family_id(tag, name)
            fn = f"{fid}.{fext}"
            open(os.path.join(out_dir, fn), "wb").write(data)
            result[name] = {"family": fid, "file": fn, "fallback": fallback_for(name)}
            if codes is not None:
                traced[name] = codes
            for n in names[1:]:
                aliases.setdefault(n, []).append(name)
        except Exception as ex:
            result[name] = {"family": None, "file": None, "fallback": fallback_for(name), "error": str(ex)[:80]}
    result["_aliases"] = aliases
    result["_pages"] = {str(k): v for k, v in pages.items()}
    result["_traced"] = traced
    return result


# ---------------------------------------------------------------- merging the subsets of a face into one web font
HINT_TABLES = ("cvt ", "fpgm", "prep")


def face_of(name):
    """BaseFont name without the random 'ABCDEF+' subset prefix"""
    return re.sub(r"^[A-Z]{6}\+", "", name)


def glyph_key(outline, adv, lsb):
    """identity of a glyph as rendered: its flattened outline (font units) and metrics; two subsets of the same font
    give identical keys, another version of the face usually does not"""
    return hashlib.blake2b(repr((outline, adv, lsb)).encode(), digest_size=8).hexdigest()


def split_cmap(cmap, traced, key_of):
    """the subset's cmap as ({unicode: glyph key} the trace vouches for, {unicode: key} bonus entries from the font's
    own tables, [(private-use code, key)]). Private-use codes are PUA+gid of this subset (or symbol-font codes) and
    only mean something within it; U+FFFD itself is the trace's 'unnamed' marker."""
    auth, bonus, pua = {}, {}, []
    for u, name in cmap.items():
        k = key_of(name)
        if PUA <= u <= PUA_END:
            pua.append((u, k))
        elif u != 0xFFFD:
            (auth if traced is None or u in traced else bonus)[u] = k
    return auth, bonus, pua


def strip_instructions(g):
    """drop a TrueType glyph's hinting program (fontTools expects simple glyphs to carry one, so leave it empty)"""
    if hasattr(g, "program"):
        if g.isComposite():
            del g.program
        else:
            g.program = ttProgram.Program(); g.program.fromBytecode(b"")


def extract_tt(font, traced):
    """glyph records of a TrueType subset; composites keep their structure, components are recorded recursively"""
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
    auth, bonus, pua = split_cmap(font.getBestCmap() or {}, traced, visit)
    hints = tuple(font.getTableData(t) if t in font else None for t in HINT_TABLES)
    return {"ext": "ttf", "upem": font["head"].unitsPerEm, "fm": None, "auth": auth, "bonus": bonus, "pua": pua, "recs": recs,
            "notdef": record(font.getGlyphOrder()[0])[1], "hints": hints if any(hints) else None, "font": font}


def copy_table(dst, src, tag):
    if tag in src:
        t = newTable(tag); t.decompile(src.getTableData(tag), src); dst[tag] = t


def write_merged(var, family, path):
    """build the merged font of one variant from its glyph records"""
    f0 = var["font"]
    names = {}
    for u, k in sorted(var["cmap"].items()):
        names.setdefault(k, f"uni{u:04X}" if u <= 0xFFFF else f"u{u:X}")
    for i, k in enumerate(var["glyphs"]):
        names.setdefault(k, f"g{i}")
    glyphs = {".notdef": var["notdef"], **{names[k]: rec for k, rec in var["glyphs"].items()}}
    order = list(glyphs)
    fb = FontBuilder(var["upem"], isTTF=var["ext"] == "ttf")
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({u: names[k] for u, k in var["cmap"].items()})
    if var["ext"] == "ttf":
        for rec in glyphs.values():
            if rec["glyph"].isComposite():
                for comp, k in zip(rec["glyph"].components, rec["comps"]):
                    comp.glyphName = names[k]
        fb.setupGlyf({n: rec["glyph"] for n, rec in glyphs.items()})
        hf = var.get("hint_font")
        for tag in HINT_TABLES + ("gasp",):
            copy_table(fb.font, hf if hf is not None else f0, tag)
    else:
        css = {n: T2CharString(program=([rec["w"]] if rec["w"] else []) + list(rec["prog"])) for n, rec in glyphs.items()}
        fb.setupCFF(family, {"FullName": family, "FamilyName": family, "FontMatrix": list(var["fm"])}, css,
                    {"nominalWidthX": 0, "defaultWidthX": 0})
    fb.setupHorizontalMetrics({n: (rec["adv"], rec["lsb"]) for n, rec in glyphs.items()})
    h0 = f0["hhea"]
    fb.setupHorizontalHeader(ascent=h0.ascent, descent=h0.descent, lineGap=h0.lineGap)
    head, head0 = fb.font["head"], f0["head"]
    head.flags, head.macStyle, head.lowestRecPPEM, head.fontRevision = head0.flags, head0.macStyle, head0.lowestRecPPEM, head0.fontRevision
    weight, style = face_style(family)
    fb.setupNameTable({"familyName": family, "styleName": " ".join(s for s in (weight.title() if weight != "normal" else "", style.title() if style != "normal" else "") if s) or "Regular"})
    os2 = f0["OS/2"] if "OS/2" in f0 else None
    values = {k: getattr(os2, k) for k in ("version", "usWeightClass", "usWidthClass", "fsType", "fsSelection", "sTypoAscender", "sTypoDescender",
                                           "sTypoLineGap", "usWinAscent", "usWinDescent", "sxHeight", "sCapHeight") if os2 is not None and hasattr(os2, k)}
    if values.get("version", 4) < 4:
        values["fsSelection"] = values.get("fsSelection", 0) & 0x7F     # bits 7-9 only exist from version 4
    fb.setupOS2(**values)
    fb.setupPost()
    fb.save(path)


def face_style(family):
    """(weight, style) declared from the face name so browsers never synthesise bold or oblique"""
    low = family.lower()
    return "bold" if "bold" in low else "normal", "italic" if ("italic" in low or "oblique" in low) else "normal"

