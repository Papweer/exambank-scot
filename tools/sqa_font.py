"""Build sqa-font, the one text font of the converted questions: SQA's current text font (the Trebuchet 2010 of the
question papers from 2016 on), merged from the subsets embedded in the papers, one file per style.

- A character takes the glyph most of the 2010 subsets give it (only glyphs the papers' text trace vouches for).
  Characters no 2010 subset has come from the older Trebuchet MS, with their own widths: the installed Trebuchet MS
  when there is one (the same version the marking schemes and the 2015 paper use: identical widths, 699 characters
  per style), else the Trebuchet MS subsets of those papers.
- The symbols the papers take from the Symbol font in text (×, −, ±, Ω, Greek letters, arrows, ⋅, ∝…) come from the
  installed Symbol (the papers' SymbolMT: the same outlines, and its advances are the printed widths), unless the 2010
  papers print that character in Trebuchet 2010 more often than in Symbol (°, ·, quotes). Construct pieces (bracket and
  integral parts) stay out: they belong to maths.
- InDesign's fixed spaces (en, em, third, quarter, sixth, thin, hair: the papers set "m s⁻¹" with a sixth space) are
  empty glyphs of InDesign's widths.
- Characters no Trebuchet and no installed Symbol has come from the font the papers print them in, by glyph id, scaled
  to sqa-font's em (PAPER_CHARS: Higher Chemistry's equilibrium arrow ⇌, the Royal Society of Chemistry's font).
- Kerning is measured from the letter positions in the 2010 papers: the gap between a letter's advance and the next
  letter's origin, kept for pairs whose occurrences agree (InDesign applies the font's own pair values exactly).
- Every name says sqa-font: the files, the family inside them (four styles of one family) and the PostScript names.
  Vertical metrics are made consistent across platforms (typo = hhea = win), so a baseline sits at the same place in
  every browser.

  .venv/bin/python tools/sqa_font.py     -> site/fonts/sqa-font-{Regular,Bold,Italic,BoldItalic}.ttf
                                            and site/fonts/sqa-font-metrics.json

The metrics file is what the layout model (tools/converter/layout.py, site/js/core/layout.js) measures text with: per
style the units per em, ascent and descent, every character's advance and the kerning pairs, in font units.

Sources: every course's papers and schemes set in Trebuchet, and shared/font_sources/ (other subjects' question papers
in the same font, used only for their characters and kerning). Run it again only when those sources change.
"""
import copy, glob, json, logging, os, statistics, sys, tempfile
from collections import Counter, defaultdict
from io import BytesIO
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
from fontTools.ttLib.tables._g_l_y_f import Glyph
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
import fonts
from common import ROOT, SHARED_DIR, SITE_DIR
from converter.symbols import symbol_char, is_unnamed, font_char
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

FAMILY = "sqa-font"
STYLES = {"Regular": (400, False, False), "Bold": (700, True, False), "Italic": (400, False, True), "BoldItalic": (700, True, True)}
SUBFAMILY = {"Regular": "Regular", "Bold": "Bold", "Italic": "Italic", "BoldItalic": "Bold Italic"}
SOURCE_GLOBS = [os.path.join(ROOT, "courses", "*", "papers", "**", "*.pdf"), os.path.join(SHARED_DIR, "font_sources", "*.pdf")]
SYMBOL_FILE = "symbol.ttf"
FIXED_SPACES = {0x2002: 1 / 2, 0x2003: 1.0, 0x2004: 1 / 3, 0x2005: 1 / 4, 0x2006: 1 / 6, 0x2009: 1 / 8, 0x200A: 1 / 24}
PIECES = set(range(0x2320, 0x2322)) | set(range(0x239B, 0x23B0))     # bracket, brace and integral pieces, arrow extender
SYSTEM_FILES = {"Regular": "trebuc.ttf", "Bold": "trebucbd.ttf", "Italic": "trebucit.ttf", "BoldItalic": "trebucbi.ttf"}
PAPER_CHARS = "⇌"     # taken from the papers' own fonts (paper_glyphs)
KERN_MIN = 5        # thousandths of an em: smaller offsets are rounding, not kerning
KERN_AGREE = 0.8    # share of a pair's occurrences within KERN_MIN of its median
KERN_SEEN = 2       # occurrences needed before a pair's value is trusted
STAMP = 3_850_000_000   # fixed created/modified time (font epoch seconds, 2026), so a re-run writes identical bytes
logging.getLogger("fontTools").setLevel(logging.ERROR)    # the PDFs' subsets carry odd timestamps and post tables


def trebuchet(name):
    """(version, style) of a Trebuchet font name, else None. Version '2010' is the question papers' font from 2016
    on, 'MS' the older Trebuchet MS (Word documents, the 2015 paper); the names vary ('TrebuchetMS,Bold',
    'Trebuchet MS Regular', 'Trebuchet-BoldItalic')"""
    face = fonts.face_of(name).lower()
    if "trebuchet" not in face or "black" in face:      # (the Black weight is none of the four styles: Higher
        return None                                     # Chemistry's highlighted labels)
    bold, italic = "bold" in face, "italic" in face or "oblique" in face
    return ("2010" if "2010" in face else "MS"), ("BoldItalic" if bold and italic else "Bold" if bold else "Italic" if italic else "Regular")


def uses_trebuchet(pdf):
    return any(trebuchet(f[3]) for page in pymupdf.open(pdf) for f in page.get_fonts())


def harvest(pdf):
    """the Trebuchet subsets of one PDF as [(version, style, glyph records)], the gaps between consecutive letters of
    its 2010 text as {style: {(code, code): [thousandths of an em]}}, its 2010 spaces' widths {style: [em]} and how
    often each character is printed in Trebuchet 2010 and in Symbol {"2010" | "symbol": Counter}"""
    subs = []
    with tempfile.TemporaryDirectory() as tmp:
        for name, (path, codes) in fonts.subsets(pdf, tmp).items():
            vs = trebuchet(name)
            if vs:
                font = TTFont(BytesIO(open(path, "rb").read()))
                subs.append((*vs, fonts.extract_tt(font, set(codes))))
    gaps, spaces = defaultdict(lambda: defaultdict(list)), defaultdict(list)
    printed = defaultdict(Counter)                          # {"2010" | "symbol": {code point: glyphs printed}}
    for page in pymupdf.open(pdf):
        for sp in page.get_texttrace():
            if sp["font"].lower().startswith("symbol") and sp.get("type") != 3:
                for u, *_ in sp["chars"]:
                    c = symbol_char(chr(u), True)
                    if c and not is_unnamed(c):
                        printed["symbol"][ord(c)] += 1
            vs = trebuchet(sp["font"])
            if not vs or vs[0] != "2010" or sp.get("type") == 3 or sp.get("opacity", 1) == 0:
                continue
            size = sp["size"]
            for u, *_ in sp["chars"]:
                printed["2010"][u] += 1
            spaces[vs[1]].extend((b[2] - b[0]) / size for u, _, _, b in sp["chars"] if u == 32)
            for (u1, _, o1, b1), (u2, _, o2, _) in zip(sp["chars"], sp["chars"][1:]):
                if u1 <= 32 or u2 <= 32 or chr(u1).isspace() or chr(u2).isspace() or abs(o1[1] - o2[1]) > 0.01:
                    continue                                 # (InDesign draws a fixed space as a space moved back:
                                                             # read as kerning, its own width would count twice)
                gap = (o2[0] - b1[2]) / size * 1000
                if -200 < gap < 60:                          # beyond that the next letter was placed, not kerned
                    gaps[vs[1]][(u1, u2)].append(gap)
    if not printed["2010"]:
        printed.pop("symbol", None)                         # only the 2010 papers decide between the two
    return subs, gaps, spaces, printed


def choose(subsets):
    """({code point: glyph key} by majority over the subsets whose trace vouches for it, {key: glyph record})"""
    votes, recs = defaultdict(Counter), {}
    for sub in subsets:
        for u, k in sub["auth"].items():
            if u >= 32:
                votes[u][k] += 1
        for k, rec in sub["recs"].items():
            recs.setdefault(k, rec)
    return {u: c.most_common(1)[0][0] for u, c in votes.items()}, recs


def installed_trebuchet(style):
    """the installed Trebuchet MS of a style as glyph records, or None"""
    path = fonts.installed(SYSTEM_FILES[style])
    return fonts.extract_tt(TTFont(path), None) if path else None


def installed_symbol():
    """the installed Symbol as glyph records keyed by Unicode (its own cmap is a symbol-encoded (3,0) table), or None"""
    path = fonts.installed(SYMBOL_FILE)
    if path is None:
        return None
    font = TTFont(path)
    uni = {}
    for t in font["cmap"].tables:
        if (t.platformID, t.platEncID) != (3, 0):
            continue
        for code, g in sorted(t.cmap.items()):
            c = symbol_char(chr(0xF000 | (code & 0xFF)), True)
            if c and not is_unnamed(c) and ord(c) > 0x7F and ord(c) not in PIECES:
                uni.setdefault(ord(c), g)
    sub = CmapSubtable.newSubtable(4)
    sub.platformID, sub.platEncID, sub.language, sub.cmap = 3, 1, 0, uni
    font["cmap"].tables = [sub]
    return fonts.extract_tt(font, None)


def paper_glyphs(pdfs, upem):
    """{code point: glyph record} for PAPER_CHARS: the glyph a paper prints each in (its embedded font's glyph by the
    id its text trace gives, the character read through symbols.font_char), scaled to upem"""
    out = {}
    for pdf in pdfs:
        doc = pymupdf.open(pdf)
        for page in doc:
            for sp in page.get_texttrace():
                for u, gid, *_ in sp["chars"]:
                    c = font_char(chr(u), sp["font"])
                    if not c or c not in PAPER_CHARS or ord(c) in out:
                        continue
                    xref = next((f[0] for f in page.get_fonts() if f[3].split("+")[-1].startswith(sp["font"])), None)
                    if xref is None:
                        continue
                    font = TTFont(BytesIO(doc.extract_font(xref)[3]))
                    name, scale = font.getGlyphOrder()[gid], upem / font["head"].unitsPerEm
                    pen = TTGlyphPen(None)
                    font.getGlyphSet()[name].draw(TransformPen(pen, (scale, 0, 0, scale, 0, 0)))
                    glyph = pen.glyph()
                    if not glyph.numberOfContours:       # (an id its embedded font maps elsewhere: the data
                        continue                         # booklet's; the next occurrence then)
                    adv, lsb = font["hmtx"][name]
                    out[ord(c)] = {"adv": round(adv * scale), "lsb": round(lsb * scale), "glyph": glyph, "comps": []}
            if len(out) == len(PAPER_CHARS):
                return out
    return out


def kerning(gaps, upem):
    """{(code, code): font units} for the pairs whose occurrences agree"""
    out = {}
    for pair, v in gaps.items():
        if len(v) < KERN_SEEN:
            continue
        med = statistics.median(v)
        if abs(med) > KERN_MIN and sum(abs(x - med) <= KERN_MIN for x in v) / len(v) >= KERN_AGREE:
            out[pair] = round(med * upem / 1000)
    return out


def with_components(keys, recs):
    """the glyph keys plus every component they are built from"""
    out, todo = set(), list(keys)
    while todo:
        k = todo.pop()
        if k not in out:
            out.add(k); todo.extend(recs[k]["comps"])
    return out


def build_style(style, subs10, subs_ms, gaps, spaces, path, symbol=None, printed=None, papers=None):
    """write one style; returns its stats and its metrics"""
    if not subs10 and not subs_ms:
        return None
    base = max(subs10 or subs_ms, key=lambda s: len(s["auth"]))       # the richest subset lends the font-wide tables
    upem = base["upem"]
    subs10 = [s for s in subs10 if s["upem"] == upem]
    subs_ms = [s for s in subs_ms if s["upem"] == upem]
    cmap, recs = choose(subs10)
    from10 = set(cmap)
    cmap_ms, recs_ms = choose(subs_ms)
    for u, k in cmap_ms.items():
        cmap.setdefault(u, k)
    for k, rec in recs_ms.items():
        recs.setdefault(k, rec)
    from_symbol = set()
    if symbol is not None and symbol["upem"] == upem:
        for u, k in symbol["auth"].items():
            if printed["symbol"][u] > printed["2010"][u] or u not in from10:
                cmap[u] = k; from_symbol.add(u); from10.discard(u)
        recs.update(symbol["recs"])
    made = []
    for u, rec in (papers or {}).items():   # (in every style: the papers print them in one weight)
        if u not in cmap:
            cmap[u] = f"paper{u:04X}"; recs[cmap[u]] = {**rec, "glyph": copy.deepcopy(rec["glyph"])}; made.append(u)
    if 0x20 not in cmap and spaces:         # a space the trace never named: an empty glyph of the measured width
        cmap[0x20] = "space"; made.append(0x20)
        recs["space"] = {"adv": round(statistics.median(spaces) * upem), "lsb": 0, "glyph": Glyph(), "comps": []}
    if 0xA0 not in cmap and 0x20 in cmap:   # no-break space draws as a space
        cmap[0xA0] = cmap[0x20]; made.append(0xA0)
    for u, share in FIXED_SPACES.items():   # InDesign's fixed spaces at their own widths (Trebuchet MS draws them as spaces)
        name = f"fixed{u:04X}"
        cmap[u] = name; made.append(u)
        recs[name] = {"adv": round(share * upem), "lsb": 0, "glyph": Glyph(), "comps": []}
    keys = sorted(with_components(set(cmap.values()), recs))          # sorted: the same glyph order on every run
    for k in keys:
        fonts.strip_instructions(recs[k]["glyph"])                     # glyphs from different subsets: no hinting
    var = {"upem": upem, "font": base["font"], "notdef": base["notdef"], "cmap": cmap, "glyphs": {k: recs[k] for k in keys}}
    fonts.write_merged(var, f"{FAMILY}-{style}", path)
    font = TTFont(path)
    name_font(font, style, base["font"])
    pairs = {p: v for p, v in kerning(gaps, upem).items() if p[0] in from10 and p[1] in from10}
    glyph_of = font.getBestCmap()
    seen, lines = set(), []
    for (u1, u2), v in sorted(pairs.items()):
        g = (glyph_of.get(u1), glyph_of.get(u2))
        if None not in g and g not in seen:
            seen.add(g); lines.append(f"    pos {g[0]} {g[1]} {v};")
    if lines:
        addOpenTypeFeaturesFromString(font, "languagesystem DFLT dflt;\nlanguagesystem latn dflt;\n"
                                            "feature kern {\n" + "\n".join(lines) + "\n} kern;\n")
    font["head"].created = font["head"].modified = STAMP
    font.recalcTimestamp = False
    font.save(path)
    hm, hhea = font["hmtx"], font["hhea"]
    metrics = {"upem": upem, "ascent": hhea.ascent, "descent": hhea.descent,
               "adv": {chr(u): hm[g][0] for u, g in sorted(glyph_of.items())},
               "kern": {chr(u1) + chr(u2): v for (u1, u2), v in sorted(pairs.items())
                        if glyph_of.get(u1) and glyph_of.get(u2)}}
    return {"chars": len(cmap), "from_2010": len(from10), "from_symbol": len(from_symbol),
            "from_ms": len(set(cmap) - from10 - from_symbol - set(made)), "made": len(made),
            "kern_pairs": len(lines), "subsets_2010": len(subs10)}, metrics


def name_font(font, style, src):
    """one family of four styles, named sqa-font everywhere; consistent vertical metrics"""
    weight, bold, italic = STYLES[style]
    sub = SUBFAMILY[style]
    names = font["name"]; names.names = []
    for nid, val in {1: FAMILY, 2: sub, 3: f"{FAMILY}-{style};1.0", 4: f"{FAMILY} {sub}", 5: "Version 1.0",
                     6: f"{FAMILY}-{style}", 16: FAMILY, 17: sub}.items():
        names.setName(val, nid, 3, 1, 0x409)
        names.setName(val, nid, 1, 0, 0)
    os2, hhea, head = font["OS/2"], font["hhea"], font["head"]
    os2.version = max(os2.version, 4)
    os2.usWeightClass = weight
    os2.fsSelection = (os2.fsSelection & ~0b1100001) | (0b1 if italic else 0) | (0b100000 if bold else 0) \
        | (0b1000000 if not (bold or italic) else 0) | 0b10000000           # USE_TYPO_METRICS
    os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = hhea.ascent, hhea.descent, hhea.lineGap
    os2.usWinAscent, os2.usWinDescent = hhea.ascent, -hhea.descent
    head.macStyle = (1 if bold else 0) | (2 if italic else 0)
    if italic and "post" in src and src["post"].italicAngle:
        font["post"].italicAngle = src["post"].italicAngle


def build(out_dir):
    """build the four styles into out_dir; returns {style: stats}"""
    pdfs = sorted(p for g in SOURCE_GLOBS for p in glob.glob(g, recursive=True) if uses_trebuchet(p))
    subs, gaps, spaces = defaultdict(list), defaultdict(lambda: defaultdict(list)), defaultdict(list)
    printed = defaultdict(Counter)
    for pdf in pdfs:
        s, g, sp, pr = harvest(pdf)
        for k, c in pr.items():
            printed[k].update(c)
        for version, style, sub in s:
            subs[(version, style)].append(sub)
        for style, pairs in g.items():
            for p, v in pairs.items():
                gaps[style][p].extend(v)
        for style, v in sp.items():
            spaces[style].extend(v)
    os.makedirs(out_dir, exist_ok=True)
    symbol = installed_symbol()
    if symbol is None:
        print(f"warning: no {SYMBOL_FILE} installed; the Symbol characters come from Trebuchet MS where it has them")
    out, metrics = {}, {}
    upem = max((s for v in subs.values() for s in v), key=lambda s: len(s["auth"]))["upem"]   # (the fonts' em: Trebuchet's)
    papers = paper_glyphs(sorted(glob.glob(SOURCE_GLOBS[0], recursive=True)), upem)
    for style in STYLES:
        installed = installed_trebuchet(style)
        ms = [installed] if installed is not None else subs[("MS", style)]
        built = build_style(style, subs[("2010", style)], ms, gaps[style], spaces[style] or spaces["Regular"],
                            os.path.join(out_dir, f"{FAMILY}-{style}.ttf"), symbol, printed, papers)
        if built is not None:
            st, metrics[style] = built
            st["ms_source"] = "installed Trebuchet MS" if installed is not None else "papers' Trebuchet MS subsets"
            out[style] = st
    with open(os.path.join(out_dir, f"{FAMILY}-metrics.json"), "w") as fh:
        json.dump(metrics, fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return out


if __name__ == "__main__":
    for style, st in build(os.path.join(SITE_DIR, "fonts")).items():
        print(f"{FAMILY}-{style}: {st['chars']} characters ({st['from_2010']} from Trebuchet 2010, {st['from_symbol']} from "
              f"Symbol, {st['from_ms']} from the {st['ms_source']}), {st['kern_pairs']} kerned pairs")
