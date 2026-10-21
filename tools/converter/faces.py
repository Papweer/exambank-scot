"""What each font of the papers is for.

  family(font) -> the family a PDF font name belongs to, or the name itself
  role(glyph, body) -> "text" | "maths" | "symbol" | "dingbat"   (body: the document's body family)

Which family is a document's body is measured (profile.py): Times New Roman is the body of the old schemes and a maths
face everywhere else. MathType's fonts arrive as Times, Symbol, MT Extra or as "CIDFont+F1"…"F4" (the modern papers'
exports, which name every font that way).
"""
import functools, re
from collections import Counter
import numpy as np
import pymupdf
from common import CONFIG

FAMILIES = [
    ("trebuchet", r"trebuchet"), ("imprint", r"imprint"), ("times", r"times"), ("helvetica", r"helvetica"),
    ("arial", r"arial"), ("calibri", r"calibri"), ("aptos", r"aptos"), ("goudy", r"goudy"), ("rotis", r"rotis"),
    ("courier", r"courier"), ("consolas", r"consolas"), ("malgun", r"malgun"), ("cambria-math", r"cambria ?math"), ("mt-extra", r"mt-?extra"),
    ("symbol", r"^symbol"), ("greek", r"porsongreek"), ("dingbats", r"wingdings|zapfdingbats"),
    ("barcode", r"bc39|3of9barcode|^ttf"), ("mathtype", r"^(cidfont\+)?f\d+$"),
]
KNOWN = {fam for fam, _ in FAMILIES}   # (a face in none of these: the site has nothing like it, a logo's script)
HOUSE = "Trebuchet2010"  # the house font: the SQA's text font since 2016, whose widths and kerning sqa-font has (a
                         # document set in it is compared with its original; one in another font is re-set)
MATHS = {"times", "cambria-math", "mt-extra", "greek", "mathtype"}     # faces only formulas use (unless the body)
MATHS_ONLY = {"cambria-math", "mt-extra", "greek", "mathtype"}           # a glyph in these is maths even upright


def base_name(font):
    return re.sub(r"^[A-Z]{6}\+", "", font)


@functools.lru_cache(maxsize=None)
def family(font):
    """a font name's family ("TimesNewRoman,Italic" -> "times"; a few dozen names, asked for three times a glyph)"""
    name = base_name(font).lower()
    for fam, pat in FAMILIES:
        if re.search(pat, name):
            return fam
    return name


def role(g, body):
    fam = family(g["f"])
    if fam == "dingbats":
        return "dingbat"
    if fam == "symbol":
        return "symbol"
    if fam in MATHS and fam != body and fam not in OLD_CODE:
        return "maths"
    return "text"


SERIF = {"times", "cambria-math", "imprint", "goudy"}     # faces a formula draws in Termes's glyphs (Times's clone)
SANS = {"trebuchet", "helvetica", "arial", "calibri", "aptos", "rotis"}   # faces it draws in the house font's
NO_LETTERS = {"symbol", "dingbats", "mt-extra", "greek", "barcode", "courier", "consolas"}
CODE = {"courier", "consolas"}   # monospaced faces: what they print is code, set in sqa-code (Computing Science's
                                 # programs, SQL, HTML and CSS in Courier New; AH 2017's scheme in Consolas)
def code_font(fam):
    """the site's font for code a face prints: sqa-serif for code in a serif face (Computing Science 2014-2017's
    Times: as printed, the user's choice), sqa-code for the rest"""
    return "serif" if fam in SERIF else "code"


OLD_CODE = set(CONFIG.get("code_faces", []))   # the faces a course's older papers print code in (course.json
                                               # "code_faces": Computing Science's 2014-2017 papers, Times): code where
                                               # a document prints none in CODE (profile.py), and never maths
REFERENCE = {"serif": ("times.ttf", "timesi.ttf"), "sans": ("trebuc.ttf", "trebucit.ttf")}   # (upright, italic)
ZOOM = 8           # px per pt, the printed glyphs and the references drawn
CLEAR = 0.04       # the nearer face's mean overlap beats the other's by this, else the glyphs' face is unknown


def formula_face(where, glyphs):
    """the face a formula's letters or digits are printed in, as it draws them: "serif" (Termes's glyphs), "sans" (the
    house font's) or None (unknown, or none of them). Each glyph's face by its family where its name says it; the
    others (MathType's anonymous exports, "CIDFont+F1", Times in one formula and Trebuchet in the next though the
    trace names them alike) as they look (_looks); most of them decide. where: (document, page) or None"""
    votes = Counter()
    unknown = []
    for g in glyphs:
        fam = family(g["f"])
        if fam in SERIF:
            votes["serif"] += 1
        elif fam in SANS:
            votes["sans"] += 1
        elif fam not in NO_LETTERS:
            unknown.append(g)
    if unknown and where is not None:
        f = _looks(where[0], where[1], unknown)
        if f:
            votes[f] += len(unknown)
    if not votes:
        return None
    (top, n), = votes.most_common(1)
    return top if 2 * n > sum(votes.values()) else None


def _looks(doc, page, glyphs):
    """"serif", "sans" or None: the glyphs as printed (the page's text alone, at ZOOM, each within its box) against
    Times's and Trebuchet's drawn at its size, each pair's inks overlapped at their centres (their shared ink over
    either's), upright or italic as fits best, the two faces' mean overlaps CLEAR apart"""
    files = _reference_files()
    if files is None:
        return None
    dl = _text_list(doc, page)
    score = {fc: [] for fc in files}
    for g in glyphs:
        printed = _ink(dl.get_pixmap(matrix=pymupdf.Matrix(ZOOM, ZOOM), clip=pymupdf.Rect(g["bb"]),
                                     colorspace=pymupdf.csGRAY, alpha=False))
        if printed is None:
            continue
        for fc, fs in files.items():
            score[fc].append(max(_overlap(printed, _reference(g["c"], g["sz"], f)) for f in fs))
    if not score["serif"]:
        return None
    s, t = float(np.mean(score["serif"])), float(np.mean(score["sans"]))
    return None if abs(s - t) < CLEAR else "serif" if s > t else "sans"


_lists, _refs, _files = {}, {}, []


def _reference_files():
    if not _files:
        import fonts
        got = {fc: [fonts.installed(f) for f in fs] for fc, fs in REFERENCE.items()}
        _files.append(got if all(all(fs) for fs in got.values()) else None)
    return _files[0]


def _text_list(doc, page):
    """the page's text alone (its line art and pictures redacted) as a display list, to draw glyphs from (the last
    few pages kept: a question's formulas come page by page)"""
    from converter.drawings import layer
    key = (doc, page)
    if key not in _lists:
        tmp = pymupdf.open("pdf", layer(doc, page, "textonly"))
        _lists[key] = (tmp, tmp[0].get_displaylist())
        while len(_lists) > 4:
            _lists.pop(next(iter(_lists)))
    return _lists[key][1]


def _ink(pix):
    """a glyph's ink, cropped to it (None: no ink)"""
    a = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.stride)[:, :pix.width] < 128
    ys, xs = np.nonzero(a)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1] if len(ys) else None


def _reference(c, sz, file):
    k = (c, round(sz, 1), file)
    if k not in _refs:
        scratch = pymupdf.open()
        pg = scratch.new_page(width=4 * sz, height=3 * sz)
        pg.insert_text((sz, 2 * sz), c, fontsize=sz, fontfile=file, fontname="ref")
        _refs[k] = _ink(pg.get_pixmap(matrix=pymupdf.Matrix(ZOOM, ZOOM), colorspace=pymupdf.csGRAY, alpha=False))
    return _refs[k]


def _overlap(a, b):
    """two inks' shared share, set over each other at their centres"""
    if a is None or b is None:
        return 0.0
    h, w = max(a.shape[0], b.shape[0]), max(a.shape[1], b.shape[1])
    A, B = np.zeros((h, w), bool), np.zeros((h, w), bool)
    for m, M in ((a, A), (b, B)):
        y, x = (h - m.shape[0]) // 2, (w - m.shape[1]) // 2
        M[y:y + m.shape[0], x:x + m.shape[1]] = m
    return (A & B).sum() / max((A | B).sum(), 1)
