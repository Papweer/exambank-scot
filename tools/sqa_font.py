"""Build sqa-font, the one text font of the converted questions: SQA's current text font (the Trebuchet 2010 of the
question papers from 2016 on), merged from the subsets embedded in the papers, one file per style; and sqa-code, its
code family (a program's listing, for Computing Science), cut from the installed Liberation Mono (build_code).

Where each character comes from (its source, kept per style in shared/fonts/sqa-font-sources.json):
- "2010": the glyph most of the Trebuchet 2010 subsets give it (only glyphs the papers' text trace vouches for);
- "ms": the older Trebuchet MS, with its own widths, for characters no 2010 subset has: the installed Trebuchet MS
  when there is one (the same version the marking schemes and the 2015 paper use), else its subsets in the papers;
- "symbol": the installed Symbol (the papers' SymbolMT: the same outlines, and its advances are the printed widths)
  for the symbols the papers take from it in text (×, −, ±, Ω, Greek letters, arrows, ⋅, ∝…), unless the 2010 papers
  print that character in Trebuchet 2010 more often than in Symbol (°, ·, quotes); construct pieces (bracket and
  integral parts) stay out: they belong to maths;
- "paper": the glyph a paper prints a character in that no Trebuchet and no Symbol has (PAPER_CHARS: Higher
  Chemistry's equilibrium arrow ⇌, the Royal Society of Chemistry's font), scaled to sqa-font's em;
- "derived": a character drawn as another (DERIVED: a no-break space as a space, a non-breaking hyphen as a hyphen),
  or an empty glyph of InDesign's width (FIXED_SPACES: en, em, third, quarter, sixth, thin and hair spaces; the papers
  set "m s⁻¹" with a sixth space);
- "made": drawn here from the style's own glyphs (CIRCLED: ① to ⑳, a circle round the digits as the papers draw it
  round a step's number: AH Chemistry's "bring about step ③").
Every style has the same characters (a character only some styles' sources have is derived or made in the others,
or the build stops naming it). Kerning is measured from the letter positions in the 2010 papers: the gap between a
letter's advance and the next letter's origin, kept for pairs whose occurrences agree (InDesign applies the font's own
pair values exactly). Every name says sqa-font (the files, the family inside them, four styles of one family, and the
PostScript names); vertical metrics are consistent across platforms (typo = hhea = win), so a baseline sits at the
same place in every browser; the embedding flags are Trebuchet MS's own in every style.

  .venv/bin/python tools/sqa_font.py          -> site/fonts/sqa-font-{Regular,Bold,Italic,BoldItalic}.ttf and
                                                 sqa-code-*.ttf (and .woff2, for the site), site/fonts/metrics.json
                                                 and shared/fonts/sqa-font-sources.json, then what changed from the
                                                 fonts before (characters added or dropped, widths, outlines,
                                                 kerning)
  .venv/bin/python tools/sqa_font.py --check  what would change, nothing written

The metrics file is what the layout model (tools/converter/layout.py, site/js/core/layout.js) measures text with: per
face (Regular, Bold, Italic, BoldItalic: sqa-font's; CodeRegular … CodeBoldItalic: sqa-code's) the units per em,
ascent and descent, every character's advance and the kerning pairs, in font units.

Sources: every course's papers and schemes set in Trebuchet, and shared/font_sources/ (other subjects' question papers
in the same font, used only for their characters and kerning). Each PDF is read once (harvest: its subsets, letter
gaps, spaces and what it prints in Symbol), the result kept in cache/fonts/ by the PDF's size and time, so a rebuild
after a new course reads only that course's papers. Same sources, same bytes: a rebuild writes identical files.
"""
import argparse, copy, glob, hashlib, json, logging, math, os, pickle, shutil, statistics, sys, tempfile
from collections import Counter, defaultdict
from io import BytesIO
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
from fontTools.ttLib.tables._g_l_y_f import Glyph
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen
import fonts
from common import ROOT, SHARED_DIR, SITE_DIR
from converter.symbols import symbol_char, is_unnamed, font_char

FAMILY = "sqa-font"
CODE_FAMILY = "sqa-code"
CODE_FILES = {"Regular": "LiberationMono-Regular.ttf", "Bold": "LiberationMono-Bold.ttf",
              "Italic": "LiberationMono-Italic.ttf", "BoldItalic": "LiberationMono-BoldItalic.ttf"}
CODE_KEEP_NAMES = (0, 13, 14)   # its copyright, licence and licence URL (the SIL Open Font License asks for them)
METRICS_FILE = "metrics.json"
STYLES = {"Regular": (400, False, False), "Bold": (700, True, False), "Italic": (400, False, True), "BoldItalic": (700, True, True)}
SUBFAMILY = {"Regular": "Regular", "Bold": "Bold", "Italic": "Italic", "BoldItalic": "Bold Italic"}
SOURCE_GLOBS = [os.path.join(ROOT, "courses", "*", "papers", "**", "*.pdf"), os.path.join(SHARED_DIR, "font_sources", "*.pdf")]
OUT_DIR = os.path.join(SITE_DIR, "fonts")
SOURCES_FILE = os.path.join(SHARED_DIR, "fonts", "sqa-font-sources.json")
CACHE = os.path.join(ROOT, "cache", "fonts")
HARVEST_VERSION = 2     # (a harvest kept on disk is read again when this changes; 2: Symbol glyphs named by outline)
SYMBOL_FILE = "symbol.ttf"
SYSTEM_FILES = {"Regular": "trebuc.ttf", "Bold": "trebucbd.ttf", "Italic": "trebucit.ttf", "BoldItalic": "trebucbi.ttf"}
FIXED_SPACES = {0x2002: 1 / 2, 0x2003: 1.0, 0x2004: 1 / 3, 0x2005: 1 / 4, 0x2006: 1 / 6, 0x2009: 1 / 8, 0x200A: 1 / 24}
DERIVED = {0x00A0: 0x0020, 0x2011: 0x2010, 0x202F: 0x2009}   # no-break space, non-breaking hyphen (as "‐", else
                                                              # "-"), narrow no-break space (a thin space's width)
PIECES = set(range(0x2320, 0x2322)) | set(range(0x239B, 0x23B0))     # bracket, brace and integral pieces, arrow extender
PAPER_CHARS = "⇌"       # taken from the papers' own fonts
CIRCLED = {0x2460 + n - 1: str(n) for n in range(1, 21)}   # ① … ⑳
CIRCLE = {"diameter": 1.12, "stroke": 0.06, "bold_stroke": 0.085, "centre": 0.35, "side": 0.06, "two_digits": 0.7}
# (em: the house-font papers' circles round a step's number, 1.08-1.15 em across with a 0.06 em stroke, their centre
# 0.35 em over the baseline, round a digit at the text's size; two digits set at 0.7 to clear the circle)
KERN_MIN = 5            # thousandths of an em: smaller offsets are rounding, not kerning
KERN_AGREE = 0.8        # share of a pair's occurrences within KERN_MIN of its median
KERN_SEEN = 2           # occurrences needed before a pair's value is trusted
STAMP = 3_850_000_000   # fixed created/modified time (font epoch seconds, 2026), so a re-run writes identical bytes
logging.getLogger("fontTools").setLevel(logging.ERROR)    # the PDFs' subsets carry odd timestamps and post tables


# ---- reading the papers ---------------------------------------------------------------------------------------------

def trebuchet(name):
    """(version, style) of a Trebuchet font name, else None. Version '2010' is the question papers' font from 2016
    on, 'MS' the older Trebuchet MS (Word documents, the 2015 paper); the names vary ('TrebuchetMS,Bold',
    'Trebuchet MS Regular', 'Trebuchet-BoldItalic')"""
    face = fonts.face_of(name).lower()
    if "trebuchet" not in face or "black" in face:      # (the Black weight is none of the four styles: Higher
        return None                                     # Chemistry's highlighted labels)
    bold, italic = "bold" in face, "italic" in face or "oblique" in face
    return ("2010" if "2010" in face else "MS"), ("BoldItalic" if bold and italic else "Bold" if bold else "Italic" if italic else "Regular")


def harvest(pdf):
    """what one PDF gives the font, kept in CACHE by the PDF's size and time: {"subsets": [(version, style, glyph
    records)] (its Trebuchet subsets), "gaps": {style: {(code, code): [thousandths of an em]}} (between consecutive
    letters of its 2010 text), "spaces": {style: [em]} (its 2010 spaces' widths), "printed": {"2010" | "symbol":
    Counter} (how often each character is printed in Trebuchet 2010 and in Symbol; "symbol_keys": Symbol's glyphs
    the text trace cannot name, by glyph key: the papers' SymbolMT subsets have no cmap, build() names them by the
    installed Symbol's outlines), "paper": {code point: glyph record} (its glyphs of PAPER_CHARS)}"""
    st = os.stat(pdf)
    key = hashlib.sha1(f"{HARVEST_VERSION}:{os.path.abspath(pdf)}:{st.st_size}:{int(st.st_mtime)}".encode()).hexdigest()
    path = os.path.join(CACHE, key + ".pickle")
    if os.path.exists(path):
        with open(path, "rb") as fh:
            return pickle.load(fh)
    out = _harvest(pdf)
    os.makedirs(CACHE, exist_ok=True)
    with open(path + ".tmp", "wb") as fh:
        pickle.dump(out, fh)
    os.replace(path + ".tmp", path)
    return out


def _harvest(pdf):
    doc = pymupdf.open(pdf)
    out = {"subsets": [], "gaps": {}, "spaces": {}, "printed": {}, "paper": _paper_glyphs(doc)}
    if not any(trebuchet(f[3]) for page in doc for f in page.get_fonts()):
        return out
    with tempfile.TemporaryDirectory() as tmp:
        for name, (path, codes) in fonts.subsets(pdf, tmp).items():
            vs = trebuchet(name)
            if vs:
                out["subsets"].append((*vs, fonts.extract_tt(TTFont(BytesIO(open(path, "rb").read())), set(codes))))
    gaps, spaces, printed = defaultdict(lambda: defaultdict(list)), defaultdict(list), defaultdict(Counter)
    keyed = {}                                               # (xref: {glyph id: glyph key})
    for page in doc:
        faces = None
        for sp in page.get_texttrace():
            if sp["font"].lower().startswith("symbol") and sp.get("type") != 3:
                for u, gid, *_ in sp["chars"]:
                    c = symbol_char(chr(u), True)
                    if c and not is_unnamed(c):
                        printed["symbol"][ord(c)] += 1
                        continue
                    if faces is None:
                        faces = {fonts.face_of(name): xref for xref, _e, _t, name, *_ in page.get_fonts()}
                    xref = faces.get(sp["font"])
                    if xref is not None:
                        if xref not in keyed:
                            keyed[xref] = _gid_keys(doc, xref)
                        if gid in keyed[xref]:
                            printed["symbol_keys"][keyed[xref][gid]] += 1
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
        printed.pop("symbol_keys", None)
    out.update(gaps={k: dict(v) for k, v in gaps.items()}, spaces=dict(spaces), printed={k: Counter(v) for k, v in printed.items()})
    return out


def _gid_keys(doc, xref):
    """an embedded TrueType subset's glyphs by glyph id -> {glyph id: glyph key} (empty when it is no TrueType)"""
    _, ext, _, buf = doc.extract_font(xref)
    if ext != "ttf" or not buf:
        return {}
    try:
        font = TTFont(BytesIO(buf))
        gs, hmtx = font.getGlyphSet(), font["hmtx"]
        out = {}
        for gid, name in enumerate(font.getGlyphOrder()):
            pen = DecomposingRecordingPen(gs)
            gs[name].draw(pen)
            out[gid] = fonts.glyph_key(pen.value, *hmtx[name])
        return out
    except Exception:                                        # (a subset fontTools cannot read)
        return {}


def _paper_glyphs(doc):
    """{code point: glyph record (font units of its own font, with its upem)} for the PAPER_CHARS a PDF prints: its
    embedded font's glyph by the id its text trace gives, the character read through symbols.font_char"""
    out = {}
    for page in doc:
        for sp in page.get_texttrace():
            for u, gid, *_ in sp["chars"]:
                c = font_char(chr(u), sp["font"])
                if not c or c not in PAPER_CHARS or ord(c) in out:
                    continue
                xref = next((f[0] for f in page.get_fonts() if f[3].split("+")[-1].startswith(sp["font"])), None)
                if xref is None:
                    continue
                try:
                    font = TTFont(BytesIO(doc.extract_font(xref)[3]))
                    name = font.getGlyphOrder()[gid]
                except Exception:                            # (not a TrueType font, or an id it does not have)
                    continue
                pen = DecomposingRecordingPen(font.getGlyphSet())
                font.getGlyphSet()[name].draw(pen)
                if not any(op == "closePath" for op, _ in pen.value):   # (an id its embedded font maps elsewhere:
                    continue                                            # the data booklet's; the next occurrence)
                adv, lsb = font["hmtx"][name]
                out[ord(c)] = {"adv": adv, "lsb": lsb, "outline": pen.value, "upem": font["head"].unitsPerEm}
        if len(out) == len(PAPER_CHARS):
            break
    return out


def sources():
    """the PDFs read, in a fixed order"""
    return sorted({p for g in SOURCE_GLOBS for p in glob.glob(g, recursive=True)})


def gather(pdfs):
    """every PDF's harvest together: ({(version, style): [subset]}, {style: {pair: [gap]}}, {style: [space]},
    {"2010" | "symbol": Counter}, {code point: glyph record})"""
    subs, gaps, spaces, printed, paper = defaultdict(list), defaultdict(lambda: defaultdict(list)), defaultdict(list), defaultdict(Counter), {}
    for n, pdf in enumerate(pdfs, 1):
        h = harvest(pdf)
        for version, style, sub in h["subsets"]:
            subs[(version, style)].append(sub)
        for style, pairs in h["gaps"].items():
            for p, v in pairs.items():
                gaps[style][p].extend(v)
        for style, v in h["spaces"].items():
            spaces[style].extend(v)
        for k, c in h["printed"].items():
            printed[k].update(c)
        for u, rec in h["paper"].items():
            paper.setdefault(u, rec)
        if n % 100 == 0:
            print(f"  {n}/{len(pdfs)} PDFs read", file=sys.stderr)
    return subs, gaps, spaces, printed, paper


# ---- the installed fonts --------------------------------------------------------------------------------------------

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


# ---- choosing each character's glyph --------------------------------------------------------------------------------

def vote(subsets):
    """({code point: glyph key} by majority over the subsets whose trace vouches for it, {key: glyph record})"""
    votes, recs = defaultdict(Counter), {}
    for sub in subsets:
        for u, k in sub["auth"].items():
            if u >= 32:
                votes[u][k] += 1
        for k, rec in sub["recs"].items():
            recs.setdefault(k, rec)
    return {u: c.most_common(1)[0][0] for u, c in votes.items()}, recs


def choose(subs10, subs_ms, symbol, printed, paper, upem):
    """one style's characters: ({code point: glyph key}, {key: glyph record}, {code point: source})"""
    cmap, recs = vote(subs10)
    source = {u: "2010" for u in cmap}
    cmap_ms, recs_ms = vote(subs_ms)
    for u, k in cmap_ms.items():
        if u not in cmap:
            cmap[u], source[u] = k, "ms"
    for k, rec in recs_ms.items():
        recs.setdefault(k, rec)
    if symbol is not None and symbol["upem"] == upem:
        for u, k in symbol["auth"].items():
            if printed["symbol"][u] > printed["2010"][u] or source.get(u) != "2010":
                cmap[u], source[u] = k, "symbol"
        recs.update(symbol["recs"])
    for u, rec in paper.items():                    # (in every style: the papers print them in one weight)
        if u not in cmap:
            k = f"paper{u:04X}"
            cmap[u], source[u], recs[k] = k, "paper", _scaled(rec, upem / rec["upem"])
    return cmap, recs, source


def _scaled(rec, k):
    """a paper's glyph (its recorded outline) as a glyph record k times its size"""
    pen = TTGlyphPen(None)
    _replay(rec["outline"], TransformPen(pen, (k, 0, 0, k, 0, 0)))
    return {"adv": round(rec["adv"] * k), "lsb": round(rec["lsb"] * k), "glyph": pen.glyph(), "comps": []}


def _replay(outline, pen):
    for op, args in outline:
        getattr(pen, op)(*args)


def derive(cmap, recs, source, spaces, upem):
    """the spaces a style's sources lack (the word space, if no trace named it), InDesign's fixed spaces and the
    DERIVED characters, added to cmap"""
    if 0x20 not in cmap and spaces:                 # a space the trace never named: an empty glyph of the measured width
        cmap[0x20], source[0x20] = "space", "derived"
        recs["space"] = {"adv": round(statistics.median(spaces) * upem), "lsb": 0, "glyph": Glyph(), "comps": []}
    for u, share in FIXED_SPACES.items():           # (Trebuchet MS draws them as word spaces: their own widths here)
        k = f"fixed{u:04X}"
        cmap[u], source[u] = k, "derived"
        recs[k] = {"adv": round(share * upem), "lsb": 0, "glyph": Glyph(), "comps": []}
    for u, like in DERIVED.items():
        if source.get(u) in (None, "derived"):
            base = like if like in cmap else 0x2D if like == 0x2010 else None
            if base is not None and base in cmap:
                cmap[u], source[u] = cmap[base], "derived"


def write(style, cmap, recs, meta, upem, notdef, path):
    """a TrueType font of the chosen glyph records (glyph names uniXXXX by the first character drawn with each, gNNN
    for components), sqa-font's names and vertical metrics, the source's other font-wide values"""
    keys, todo = set(), list(cmap.values())         # (the glyphs, with every component they are built from)
    while todo:
        k = todo.pop()
        if k not in keys:
            keys.add(k); todo.extend(recs[k]["comps"])
    keys = sorted(keys)                             # (the same glyph order on every run)
    names = {}
    for u, k in sorted(cmap.items()):
        names.setdefault(k, f"uni{u:04X}" if u <= 0xFFFF else f"u{u:X}")
    for i, k in enumerate(keys):
        names.setdefault(k, f"g{i}")
    glyphs = {".notdef": notdef, **{names[k]: copy.deepcopy(recs[k]) for k in keys}}
    for n, rec in glyphs.items():
        if n != ".notdef":
            fonts.strip_instructions(rec["glyph"])  # (glyphs from different subsets: no hinting)
        if rec["glyph"].isComposite():
            for comp, k in zip(rec["glyph"].components, rec["comps"]):
                comp.glyphName = names[k]
    fb = FontBuilder(upem, isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap({u: names[k] for u, k in cmap.items()})
    fb.setupGlyf({n: rec["glyph"] for n, rec in glyphs.items()})
    fb.setupHorizontalMetrics({n: (rec["adv"], rec["lsb"]) for n, rec in glyphs.items()})
    ascent, descent, gap = meta["hhea"]
    fb.setupHorizontalHeader(ascent=ascent, descent=descent, lineGap=gap)
    head = fb.font["head"]
    for k, v in meta["head"].items():
        setattr(head, k, v)
    fb.setupNameTable({"familyName": FAMILY, "styleName": "Regular"})
    values = dict(meta["os2"])
    if values.get("version", 4) < 4:
        values["fsSelection"] = values.get("fsSelection", 0) & 0x7F     # bits 7-9 only exist from version 4
    fb.setupOS2(**values)
    fb.setupPost()
    fb.save(path)
    font = TTFont(path)
    _name(font, style, meta)
    font.save(path)


def _name(font, style, meta, family=FAMILY, keep=()):
    """one family of four styles, named `family` everywhere (the name records `keep` kept); consistent vertical
    metrics"""
    weight, bold, italic = STYLES[style]
    sub = SUBFAMILY[style]
    names = font["name"]; names.names = [n for n in names.names if n.nameID in keep]
    for nid, val in {1: family, 2: sub, 3: f"{family}-{style};1.0", 4: f"{family} {sub}", 5: "Version 1.0",
                     6: f"{family}-{style}", 16: family, 17: sub}.items():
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
    if italic and meta["italic_angle"]:
        font["post"].italicAngle = meta["italic_angle"]


# ---- made glyphs ----------------------------------------------------------------------------------------------------

def add_circled(font, style):
    """① to ⑳ drawn into the written font from its own digits: a circle CIRCLE["diameter"] across, centred
    CIRCLE["centre"] over the baseline, round the number set at the text's size (two digits at
    CIRCLE["two_digits"]), centred in it -> the code points added"""
    upem, cmap, gs = font["head"].unitsPerEm, font.getBestCmap(), font.getGlyphSet()
    order, glyf, hmtx = font.getGlyphOrder(), font["glyf"], font["hmtx"]
    em = lambda v: round(v * upem)
    d, w = CIRCLE["diameter"], CIRCLE["bold_stroke"] if "Bold" in style else CIRCLE["stroke"]
    cx, cy, r_out, r_in = CIRCLE["side"] + d / 2, CIRCLE["centre"], d / 2, d / 2 - w
    added = []
    for u, number in CIRCLED.items():
        if any(ord(c) not in cmap for c in number):
            continue
        pen = TTGlyphPen(None)
        _circle(pen, em(cx), em(cy), em(r_out), clockwise=True)     # (TrueType: an outer contour clockwise, a hole
        _circle(pen, em(cx), em(cy), em(r_in), clockwise=False)     #  anticlockwise)
        k = 1.0 if len(number) == 1 else CIRCLE["two_digits"]
        digits = []
        for c in number:                                            # (each digit's outline, components drawn out)
            rec = DecomposingRecordingPen(gs)
            gs[cmap[ord(c)]].draw(rec)
            digits.append((rec.value, gs[cmap[ord(c)]].width))
        bounds, x = BoundsPen(None), 0
        for outline, width in digits:                               # (the number's own box, set at k)
            _replay(outline, TransformPen(bounds, (k, 0, 0, k, x, 0)))
            x += width * k
        x0, y0, x1, y1 = bounds.bounds
        dx, dy, x = em(cx) - (x0 + x1) / 2, em(cy) - (y0 + y1) / 2, 0
        for outline, width in digits:
            _replay(outline, TransformPen(pen, (k, 0, 0, k, dx + x, dy)))
            x += width * k
        name = f"uni{u:04X}"
        glyph = pen.glyph()
        glyph.recalcBounds(glyf)
        order.append(name)
        glyf.glyphs[name] = glyph
        hmtx[name] = (em(d + 2 * CIRCLE["side"]), glyph.xMin)
        added.append(u)
    font.setGlyphOrder(order)
    glyf.glyphOrder = order
    for t in font["cmap"].tables:
        if t.isUnicode():
            for u in added:
                t.cmap[u] = f"uni{u:04X}"
    return added


def _circle(pen, cx, cy, r, clockwise):
    """a circle as eight quadratic arcs: off-curve points on the octagon round it (their implied on-curve points, the
    midpoints, lie on the circle)"""
    k = r / math.cos(math.pi / 8)
    angles = [i * math.pi / 4 for i in range(8)]
    pts = [(round(cx + k * math.cos(a)), round(cy + k * math.sin(a))) for a in (reversed(angles) if clockwise else angles)]
    pen.qCurveTo(*pts, None)
    pen.closePath()


# ---- kerning, metrics ------------------------------------------------------------------------------------------------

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


def add_kerning(font, pairs):
    """a kern feature of the pairs (code points) whose glyphs the font has -> {(glyph, glyph): value} kept"""
    glyph_of = font.getBestCmap()
    kept = {}
    for (u1, u2), v in sorted(pairs.items()):
        g = (glyph_of.get(u1), glyph_of.get(u2))
        if None not in g:
            kept.setdefault(g, v)
    if kept:
        addOpenTypeFeaturesFromString(font, "languagesystem DFLT dflt;\nlanguagesystem latn dflt;\nfeature kern {\n"
                                      + "\n".join(f"    pos {g1} {g2} {v};" for (g1, g2), v in kept.items()) + "\n} kern;\n")
    return kept


def metrics(font, pairs):
    """the layout model's measures; a kerned glyph pair is kerned for every character drawn with those glyphs (Latin O
    and Greek Ο share one), as a browser kerns it"""
    hm, hhea, cmap = font["hmtx"], font["hhea"], sorted(font.getBestCmap().items())
    chars = defaultdict(list)
    for u, g in cmap:
        chars[g].append(chr(u))
    return {"upem": font["head"].unitsPerEm, "ascent": hhea.ascent, "descent": hhea.descent,
            "adv": {chr(u): hm[g][0] for u, g in cmap},
            "kern": dict(sorted((a + b, v) for (g1, g2), v in pairs.items() for a in chars[g1] for b in chars[g2]))}


# ---- the build ------------------------------------------------------------------------------------------------------

def build(out_dir, pdfs=None):
    """the four styles, their metrics and their sources' record written into out_dir -> {style: stats}"""
    subs, gaps, spaces, printed, paper = gather(sources() if pdfs is None else pdfs)
    symbol = installed_symbol()
    if symbol is None:
        print(f"warning: no {SYMBOL_FILE} installed; the Symbol characters come from Trebuchet MS where it has them")
    else:                                                     # (the Symbol glyphs printed without a name: by outline)
        by_key = {k: u for u, k in symbol["auth"].items()}
        for k, n in printed.pop("symbol_keys", Counter()).items():
            if k in by_key:
                printed["symbol"][by_key[k]] += n
    upem = max((s for v in subs.values() for s in v), key=lambda s: len(s["auth"]))["upem"]   # (the fonts' em: Trebuchet's)
    chosen = {}
    for style in STYLES:
        installed = installed_trebuchet(style)
        subs10 = [s for s in subs[("2010", style)] if s["upem"] == upem]
        subs_ms = [installed] if installed is not None else [s for s in subs[("MS", style)] if s["upem"] == upem]
        if not subs10 and not subs_ms:
            continue
        base = max(subs10 or subs_ms, key=lambda s: len(s["auth"]))   # (the richest subset lends the font-wide values)
        cmap, recs, source = choose(subs10, subs_ms, symbol, printed, paper, upem)
        derive(cmap, recs, source, spaces[style] or spaces["Regular"], upem)
        meta = copy.deepcopy(base["meta"])
        if installed is not None:                   # (the embedding flags: Trebuchet MS's own, in every style)
            meta["os2"]["fsType"] = installed["meta"]["os2"].get("fsType", meta["os2"].get("fsType", 0))
        chosen[style] = (cmap, recs, source, meta, base["notdef"])
    everywhere = set.intersection(*(set(c[0]) for c in chosen.values()))
    for style, (cmap, *_rest) in chosen.items():
        if set(cmap) - everywhere:
            raise SystemExit(f"{style} has characters other styles lack: "
                             + " ".join(f"U+{u:04X}" for u in sorted(set(cmap) - everywhere))
                             + " (give them a DERIVED entry, or a source in every style)")
    os.makedirs(out_dir, exist_ok=True)
    out, all_metrics, record = {}, {}, {}
    for style, (cmap, recs, source, meta, notdef) in chosen.items():
        path = os.path.join(out_dir, f"{FAMILY}-{style}.ttf")
        write(style, cmap, recs, meta, upem, notdef, path)
        font = TTFont(path)
        for u in add_circled(font, style):
            source[u] = "made"
        from10 = {u for u, s in source.items() if s == "2010"}
        pairs = add_kerning(font, {p: v for p, v in kerning(gaps[style], upem).items() if p[0] in from10 and p[1] in from10})
        font["head"].created = font["head"].modified = STAMP
        font.recalcTimestamp = False
        font.save(path)
        _woff2(path)
        all_metrics[style] = metrics(TTFont(path), pairs)
        record[style] = {chr(u): source[u] for u in sorted(source)}
        counts = Counter(source.values())
        out[style] = {"chars": len(source), **{s: counts.get(s, 0) for s in ("2010", "ms", "symbol", "paper", "derived", "made")},
                      "kern_pairs": len(pairs), "subsets_2010": len(subs[("2010", style)])}
    regular = TTFont(os.path.join(out_dir, f"{FAMILY}-Regular.ttf"))
    for style, (font, n) in build_code(out_dir, everywhere - set(CIRCLED), regular).items():
        all_metrics["Code" + style] = metrics(font, {})
        out["Code" + style] = {"chars": n}
    with open(os.path.join(out_dir, METRICS_FILE), "w") as fh:
        json.dump(all_metrics, fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    with open(os.path.join(out_dir, "sources.json"), "w") as fh:
        json.dump({"about": "Where each character of sqa-font comes from, per style (tools/sqa_font.py's docstring)",
                   "styles": record}, fh, ensure_ascii=False, indent=1, sort_keys=True)
        fh.write("\n")
    return out


def build_code(out_dir, chars, text):
    """sqa-code, the code family (a program's listing): the installed Liberation Mono (Courier New's widths, every
    character 0.6 em; SIL Open Font License: renamed, as the licence asks of a changed font, its copyright and licence
    kept) cut to the characters sqa-font has, with sqa-font's vertical metrics (text: its Regular), so that a line of
    code sits on the same baselines as text -> {style: (font, characters)}"""
    out = {}
    for style in STYLES:
        path = fonts.installed(CODE_FILES[style])
        if path is None:
            raise SystemExit(f"{CODE_FILES[style]} (Liberation Mono) is not installed: sqa-code is made from it")
        font = TTFont(path)
        opts = subset.Options()
        opts.layout_features, opts.hinting, opts.name_IDs, opts.notdef_outline = [], False, list(CODE_KEEP_NAMES), True
        opts.drop_tables += ["DSIG"]
        cut = subset.Subsetter(opts)
        cut.populate(unicodes=sorted(chars & set(font.getBestCmap())))
        cut.subset(font)
        hhea, upem = font["hhea"], font["head"].unitsPerEm
        k = upem / text["head"].unitsPerEm
        hhea.ascent, hhea.descent, hhea.lineGap = (round(v * k) for v in (text["hhea"].ascent, text["hhea"].descent,
                                                                           text["hhea"].lineGap))
        _name(font, style, {"italic_angle": font["post"].italicAngle}, CODE_FAMILY, CODE_KEEP_NAMES)
        font["head"].created = font["head"].modified = STAMP
        font.recalcTimestamp = False
        dest = os.path.join(out_dir, f"{CODE_FAMILY}-{style}.ttf")
        font.save(dest)
        _woff2(dest)
        out[style] = (TTFont(dest), len(font.getBestCmap()))
    return out


def _woff2(path):
    """the font as WOFF2 beside it (the site's copy: half the bytes), when the brotli module is installed"""
    import importlib.util
    if importlib.util.find_spec("brotli") is None:
        return
    font = TTFont(path, recalcTimestamp=False)      # (its fixed time kept: the same bytes every build)
    font.flavor = "woff2"
    font.save(path[:-4] + ".woff2")


# ---- what changed ---------------------------------------------------------------------------------------------------

def changes(old_dir, new_dir):
    """what the new fonts change from the old, per style: lines of characters added and dropped, advances, outlines
    and kerning changed"""
    lines = []
    old_path = os.path.join(old_dir, METRICS_FILE)
    old_m = json.load(open(old_path)) if os.path.exists(old_path) else {}
    new_m = json.load(open(os.path.join(new_dir, METRICS_FILE)))
    for key, family, style in [(s, FAMILY, s) for s in STYLES] + [("Code" + s, CODE_FAMILY, s) for s in STYLES]:
        if key not in new_m:
            continue
        o, n = old_m.get(key, {"adv": {}, "kern": {}}), new_m[key]
        added = sorted(set(n["adv"]) - set(o["adv"]))
        dropped = sorted(set(o["adv"]) - set(n["adv"]))
        wider = [(c, o["adv"][c], n["adv"][c]) for c in sorted(set(o["adv"]) & set(n["adv"])) if o["adv"][c] != n["adv"][c]]
        kern = sorted(p for p in set(o["kern"]) | set(n["kern"]) if o["kern"].get(p) != n["kern"].get(p))
        drawn = _outlines_changed(os.path.join(old_dir, f"{family}-{style}.ttf"), os.path.join(new_dir, f"{family}-{style}.ttf"))
        parts = []
        if added:
            parts.append(f"{len(added)} added ({''.join(added[:30])})")
        if dropped:
            parts.append(f"{len(dropped)} DROPPED ({''.join(dropped[:30])})")
        if wider:
            parts.append(f"{len(wider)} advances changed (" + ", ".join(f"{c} {a}→{b}" for c, a, b in wider[:8]) + ")")
        if drawn:
            parts.append(f"{len(drawn)} outlines changed ({''.join(drawn[:30])})")
        if kern:
            parts.append(f"{len(kern)} kerning pairs changed ({' '.join(kern[:10])})")
        lines.append(f"{family} {style}: " + ("; ".join(parts) if parts else "unchanged"))
    return lines


def _outlines_changed(old, new):
    if not os.path.exists(old):
        return []
    sig = {}
    for path in (old, new):
        f = TTFont(path)
        gs, cmap = f.getGlyphSet(), f.getBestCmap()
        def one(name):                              # (drawn out: a composite's parts by their shapes, not names)
            p = DecomposingRecordingPen(gs); gs[name].draw(p); return repr(p.value)
        sig[path] = {u: one(g) for u, g in cmap.items()}
    return [chr(u) for u in sorted(set(sig[old]) & set(sig[new])) if sig[old][u] != sig[new][u]]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="what would change, nothing written")
    args = ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        stats = build(tmp)
        for style, st in stats.items():
            if style.startswith("Code"):
                print(f"{CODE_FAMILY}-{style[4:]}: {st['chars']} characters (Liberation Mono)")
                continue
            print(f"{FAMILY}-{style}: {st['chars']} characters ({st['2010']} from Trebuchet 2010, {st['ms']} from "
                  f"Trebuchet MS, {st['symbol']} from Symbol, {st['paper']} from a paper's font, {st['derived']} derived, "
                  f"{st['made']} made), {st['kern_pairs']} kerned pairs")
        for line in changes(OUT_DIR, tmp):
            print("  " + line)
        if args.check:
            return
        for name in sorted(os.listdir(tmp)):
            if name == "sources.json":
                os.makedirs(os.path.dirname(SOURCES_FILE), exist_ok=True)
                shutil.copyfile(os.path.join(tmp, name), SOURCES_FILE)
            else:
                shutil.copyfile(os.path.join(tmp, name), os.path.join(OUT_DIR, name))
    print(f"-> {os.path.relpath(OUT_DIR, ROOT)}/, {os.path.relpath(SOURCES_FILE, ROOT)}")


if __name__ == "__main__":
    main()
