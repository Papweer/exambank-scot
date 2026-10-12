"""Shared paths, naming conventions and cached loaders for the pipeline tools.

Everything one course owns lives in courses/<course>/ (its papers, classification, indexes and caches); the tools
work on one course at a time, COURSE (environment variable, default higher-physics). Material shared by every
course (sqa-font's extra sources, the booklet layout reference) lives in shared/.

Naming: a *source* is one PDF, named "<group>_<year>_<kind>" where group is modern | revised_higher | old_higher and
kind is paper | ms (e.g. "modern_2024_paper", "old_higher_2010_ms"). Catalogue entries refer to the question paper
("paper" field) and identify a question by (part, q): modern papers have part 1 (multiple choice) and part 2 (written);
older papers have a single part with Q1-20 multiple choice and Q21+ written.
"""
import json, os, re
from functools import lru_cache

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSE = os.environ.get("COURSE", "higher-physics")
COURSE_DIR = os.path.join(ROOT, "courses", COURSE)       # taxonomy.md and the *_overrides.json fixes live here too
PAPERS_DIR = os.path.join(COURSE_DIR, "papers")
CACHE_DIR = os.path.join(COURSE_DIR, "cache")             # word boxes per page (not in git)
INDEX_DIR = os.path.join(COURSE_DIR, "index")             # question / marking-scheme / parts indexes
DUMPS_DIR = os.path.join(COURSE_DIR, "dumps")             # text dumps for classification
CATALOGUE_DIR = os.path.join(COURSE_DIR, "catalogue")     # per-question classification
FORMULAS_DIR = os.path.join(COURSE_DIR, "formulas")       # relationships + spoiler-free summaries
PARTS_META_DIR = os.path.join(COURSE_DIR, "parts_meta")   # per-part annotations
VARIANTS_DIR = os.path.join(COURSE_DIR, "variants")       # variant families per unit
SHARED_DIR = os.path.join(ROOT, "shared")
SITE_DIR = os.path.join(ROOT, "site")

MIN_YEAR = 2007          # earlier papers are scans without a text layer and are not used
GROUPS = ("modern", "revised_higher", "old_higher")
SOURCE_RE = re.compile(r"^(modern|revised_higher|old_higher)_(\d{4})_(paper|ms)$")

# words that are page furniture rather than content (column headers of answer booklets and marking tables)
HEADER_WORDS = {"MARKS", "MARKS.", "DO", "NOT", "WRITE", "IN", "THIS", "MARGIN", "QUESTION", "EXPECTED", "RESPONSE",
                "MAX", "MARK", "ADDITIONAL", "GUIDANCE", "SAMPLE", "ANSWER", "ANSWERS", "AND", "ALLOCATION", "NOTES",
                "INNER", "OUTER"}


# ---------------------------------------------------------------- naming
def parse_source(name):
    """'modern_2024_paper' -> ('modern', 2024, 'paper')"""
    m = SOURCE_RE.match(name)
    if not m:
        raise ValueError(f"not a source name: {name}")
    return m.group(1), int(m.group(2)), m.group(3)


def pdf_path(name):
    group, year, kind = parse_source(name)
    return os.path.join(PAPERS_DIR, group, f"{year}_{kind}.pdf")


def ms_of(paper):
    """the marking-scheme source for a question paper"""
    return paper[:-len("paper")] + "ms"


def year_of(name):
    return parse_source(name)[1]


def group_of(name):
    return parse_source(name)[0]


def is_modern(name):
    return group_of(name) == "modern"


def series_of(paper):
    """paper series used by the site: current (2019-), cfe (2015-18), revised, old"""
    group, year, _ = parse_source(paper)
    if group == "old_higher":
        return "old"
    if group == "revised_higher":
        return "revised"
    return "current" if year >= 2019 else "cfe"


def source_label(paper, part, q):
    """human-readable origin, e.g. 'Higher 2024 Paper 2 Q3'"""
    group, year, _ = parse_source(paper)
    if group == "old_higher":
        return f"Higher (old) {year} Q{q}"
    if group == "revised_higher":
        return f"Revised Higher {year} Q{q}"
    if year >= 2019:
        return f"Higher {year} Paper {part} Q{q}"
    return f"Higher (CfE) {year} Section {part} Q{q}"


def mcq_count(paper):
    """multiple-choice questions in this paper"""
    group, year, _ = parse_source(paper)
    return 25 if group == "modern" and year >= 2019 else 20


def is_mcq(paper, part, q):
    if is_modern(paper):
        return part == 1
    return q <= mcq_count(paper)


def question_id(paper, part, q):
    """site-wide question id, e.g. modern_2024_p2_q3"""
    return f"{paper[:-len('_paper')]}_p{part}_q{q}"


def list_sources(kind="paper", min_year=MIN_YEAR):
    """source names of the given kind that have a word cache, newest first"""
    names = []
    for f in os.listdir(CACHE_DIR):
        if not f.endswith(".json"):
            continue
        name = f[:-5]
        m = SOURCE_RE.match(name)
        if m and m.group(3) == kind and int(m.group(2)) >= min_year:
            names.append(name)
    return sorted(names, key=lambda n: (-year_of(n), n))


# ---------------------------------------------------------------- cached loaders
@lru_cache(maxsize=None)
def load_pdf(name):
    import pymupdf
    return pymupdf.open(pdf_path(name))


@lru_cache(maxsize=None)
def load_words(name):
    """[{w, h, words: [[x0, y0, x1, y1, text, block, line, word], ...]}, ...] per page"""
    return json.load(open(os.path.join(CACHE_DIR, name + ".json")))


@lru_cache(maxsize=None)
def load_index(name):
    """question index: [{part, q, page, box, segments: [{page, rect}], text}]"""
    return json.load(open(os.path.join(INDEX_DIR, name + ".json")))


@lru_cache(maxsize=None)
def load_ms_index(paper):
    """{mcq: {q: letter}, written: [{q, segments}]} for the paper's marking scheme"""
    return json.load(open(os.path.join(INDEX_DIR, ms_of(paper) + ".json")))


@lru_cache(maxsize=None)
def load_parts_index(paper):
    path = os.path.join(INDEX_DIR, "parts_" + paper[:-len("_paper")] + ".json")
    return json.load(open(path)) if os.path.exists(path) else {}


def question_entry(paper, part, q):
    for e in load_index(paper):
        if e["part"] == part and e["q"] == q:
            return e
    raise KeyError((paper, part, q))


def load_json(path, default=None):
    return json.load(open(path)) if os.path.exists(path) else default


def save_json(path, data, indent=1):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=indent)


# ---------------------------------------------------------------- page geometry helpers
def words_in(words, rect, pad=2):
    """words whose box lies inside rect (with a little tolerance)"""
    x0, y0, x1, y1 = rect
    return [w for w in words if x0 - pad <= w[0] and w[2] <= x1 + pad and y0 - pad <= w[1] and w[3] <= y1 + pad]


def page_text(pg):
    return " ".join(w[4] for w in pg["words"])


def reading_order(words):
    """words sorted into lines (4 pt tolerance) then left to right"""
    return sorted(words, key=lambda w: (round(w[1] / 4), w[0]))


FOOTER_RE = re.compile(r"^(page|Page|\[Turn|\[X\d|\[END|\[BLANK|\*X\d)")


def footer_y(pg):
    """top of the page footer (page number, '[Turn over', paper code); default 97% of the page"""
    h = pg["h"]
    ys = [w[1] for w in pg["words"] if w[1] > h * 0.88 and FOOTER_RE.match(w[4])]
    return min(ys + [h * 0.97]) - 4
