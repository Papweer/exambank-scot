"""Shared paths, naming conventions and cached loaders for the pipeline tools.

Everything one course owns lives in courses/<course>/ (its papers, its course.json, classification, indexes and
caches); the tools work on one course at a time, COURSE (environment variable, default higher-physics). What serves
every course lives in shared/ (the classification's definitions, sqa-font's extra sources, the booklet reference).

The course's papers come in series (course.json "series": its versions of the course, newest first), each with the
folder its PDFs are in, the years it covers, its layout ("current": the SQA's question and answer booklet with its
MARKS column; "old": the older papers, marks in the margin and a question's total "(9)"), how many parts a paper has
(2: the numbering starts again in part 2, Paper 1 or Section 1 multiple choice when the series has any (Mathematics:
two written papers); 1: one paper, its first `mcq` questions multiple choice, none in Advanced Higher), how many
multiple-choice questions it has, whether each part allows a calculator and how a question's source is labelled.

Naming: a *source* is one PDF, named "<folder>_<year>_<kind>" where kind is paper | ms (e.g. "modern_2024_paper",
"old_higher_2010_ms"), from papers/<folder>/<year>_<kind>.pdf. A question is identified by its paper and (part, q),
and on the site by its id, "<folder>_<year>_p<part>_q<q>" (e.g. modern_2024_p2_q3).
"""
import glob, json, os, re
from functools import lru_cache

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSE = os.environ.get("COURSE", "higher-physics")
COURSE_DIR = os.path.join(ROOT, "courses", COURSE)       # course.json, taxonomy.md and the *_overrides.json fixes too
PAPERS_DIR = os.path.join(COURSE_DIR, "papers")
CACHE_DIR = os.path.join(COURSE_DIR, "cache")             # word boxes per page (not in git)
INDEX_DIR = os.path.join(COURSE_DIR, "index")             # question / marking-scheme / parts indexes
CLASSIFICATION_DIR = os.path.join(COURSE_DIR, "classification")   # <paper>.json per paper; runs.json the model's answers
EXPORT_DIR = os.path.join(COURSE_DIR, "pipeline", "export", "q")  # the pipeline's development export (cli.ts convert)
SHARED_DIR = os.path.join(ROOT, "shared")
SITE_DIR = os.path.join(ROOT, "site")
MATHJAX_STYLE = os.path.join(SHARED_DIR, "mathjax", "style.json")     # MathType's spacing and sizes (fit_mathjax.py)
MATHJAX_GLYPHS = os.path.join(SHARED_DIR, "mathjax", "glyphs.json")   # the papers' digits and operators (mathjax_glyphs.py)

with open(os.path.join(COURSE_DIR, "course.json")) as _fh:
    CONFIG = json.load(_fh)
SERIES = CONFIG["series"]
MAX_PAGES = 16           # the index tools: a question, or its marking, runs over at most this many regions (N5 Design
                         # and Manufacture's Question 1: ten pages, its scheme eight)
SOURCE_RE = re.compile(r"^(" + "|".join(sorted({s["folder"] for s in SERIES})) + r")_(\d{4})_(paper|ms)$")



# ---------------------------------------------------------------- naming
def parse_source(name):
    """'modern_2024_paper' -> ('modern', 2024, 'paper')"""
    m = SOURCE_RE.match(name)
    if not m:
        raise ValueError(f"not a source name: {name}")
    return m.group(1), int(m.group(2)), m.group(3)


def pdf_path(name):
    folder, year, kind = parse_source(name)
    return os.path.join(PAPERS_DIR, folder, f"{year}_{kind}.pdf")


def ms_of(paper):
    """the marking-scheme source for a question paper"""
    return paper[:-len("paper")] + "ms"


def paper_key(paper):
    """'modern_2024_paper' -> 'modern_2024' (the parts index's file, a question id's start)"""
    return paper[:-len("_paper")]


def year_of(name):
    return parse_source(name)[1]


@lru_cache(maxsize=None)
def series(name):
    """a source's series: its entry in course.json's series"""
    folder, year, _ = parse_source(name)
    return next(s for s in SERIES if s["folder"] == folder and s.get("from", 0) <= year <= s.get("to", 9999))


def series_of(name):
    return series(name)["id"]


def is_modern(name):
    """set in the SQA's current layout (a question and answer booklet)"""
    return series(name)["layout"] == "current"


def two_parts(name):
    """two papers (or sections), the numbering starting again in part 2"""
    return series(name)["parts"] == 2


def mcq_count(paper):
    """multiple-choice questions in this paper"""
    return series(paper)["mcq"]


def is_mcq(paper, part, q):
    s = series(paper)
    return part == 1 and s["mcq"] > 0 if s["parts"] == 2 else q <= s["mcq"]   # (two written papers: none)


def calculator(paper, part):
    """a calculator allowed in the question's paper (course.json "calculator": one for every part, or a list by part;
    absent: allowed)"""
    c = series(paper).get("calculator", True)
    return c[part - 1] if isinstance(c, list) else c


def source_label(paper, part, q):
    """where a question is from, as people say it: 'Higher 2024 Paper 2 Q3'"""
    return series(paper)["label"].format(year=year_of(paper), part=part, q=q)


def question_id(paper, part, q):
    """site-wide question id, e.g. modern_2024_p2_q3"""
    return f"{paper_key(paper)}_p{part}_q{q}"


def list_papers():
    """the question papers that have a word cache, newest first"""
    names = [f[:-5] for f in os.listdir(CACHE_DIR) if f.endswith("_paper.json") and SOURCE_RE.match(f[:-5])]
    return sorted(names, key=lambda n: (-year_of(n), n))


def testset_ids():
    """the course's test set (testset.json): questions chosen so every hard case of its papers appears"""
    return [q["id"] for q in json.load(open(os.path.join(COURSE_DIR, "testset.json")))["questions"]]


def newest_paper():
    """the newest question paper in the current layout: what re-setting takes the modern spacing from, and where the
    data sheet is printed"""
    found = [f"{s['folder']}_{f[:4]}_paper" for s in SERIES if s["layout"] == "current"
             for f in os.listdir(os.path.join(PAPERS_DIR, s["folder"])) if re.fullmatch(r"\d{4}_paper\.pdf", f)]
    return max((n for n in found if is_modern(n)), key=year_of)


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
def load_paper_index(key):
    """a paper's index file, index/<key>.json (the TypeScript index: docs/rewrite/design/stage1-index.md 4.1); the
    loaders below give the old files' shapes from it"""
    return json.load(open(os.path.join(INDEX_DIR, key + ".json")))


def _key(name):
    return re.sub(r"_(paper|ms|supp)$", "", name)


@lru_cache(maxsize=None)
def load_index(name):
    """question index: [{part, q, page, box, segments: [{page, rect}], text}]"""
    return [{"part": e["part"], "q": e["q"], "page": e["page"], "box": e["box"], "segments": e["regions"], "text": e["text"]}
            for e in load_paper_index(_key(name))["questions"]]


@lru_cache(maxsize=None)
def load_ms_index(paper):
    """{mcq: {q: letter}, written: [{part, q, segments}]} for the paper's marking scheme"""
    f = load_paper_index(_key(paper))
    return {"mcq": {n: letter for n, letter in f["key"]},
            "written": [{"part": e["part"], "q": e["q"], "segments": e["scheme"]["regions"]} for e in f["questions"] if e.get("scheme")]}


def load_supplements(paper):
    """the paper's supplementary sheets: [{n, title, pages: [{page, turn, head?}], for, spread, text}]"""
    path = os.path.join(INDEX_DIR, _key(paper) + ".json")
    return load_paper_index(_key(paper))["supplements"] if os.path.exists(path) else []


def load_credits(paper):
    """the paper's credits: {question id: [credit]}"""
    path = os.path.join(INDEX_DIR, _key(paper) + ".json")
    return load_paper_index(_key(paper))["credits"] if os.path.exists(path) else {}


def ms_segments(msi, part, q):
    """a written question's marking segments in the scheme index (its paper's rows: Mathematics marks two papers)"""
    return next((x["segments"] for x in msi["written"] if x["q"] == q and x.get("part", part) == part), [])


@lru_cache(maxsize=None)
def load_parts_index(paper):
    """{"part_q": {stem, parts: [{label, parent, regions, lab: {page, rect, text}}], ms: {label: regions}, ms_lab}}"""
    path = os.path.join(INDEX_DIR, _key(paper) + ".json")
    if not os.path.exists(path):
        return {}
    lab = lambda l: {"page": l["page"], "rect": l["box"], "text": l["text"]} if l else None
    out = {}
    for e in load_paper_index(_key(paper))["questions"]:
        if e["type"] != "written":
            continue
        sc = e.get("scheme") or {}
        out[f"{e['part']}_{e['q']}"] = {"stem": e.get("stem", []), "parts": [{"label": p["label"], "parent": p["parent"], "regions": p["regions"], "lab": lab(p["lab"])}
                                                                           for p in e.get("parts", [])],
                                        "ms": sc.get("rows", {}), "ms_lab": {k: lab(v) for k, v in sc.get("labs", {}).items()}}
    return out


def question_entry(paper, part, q):
    for e in load_index(paper):
        if e["part"] == part and e["q"] == q:
            return e
    raise KeyError((paper, part, q))


def load_question(qid):
    """a question as the pipeline exported it (EXPORT_DIR: format 1, docs/data_format.md)"""
    return json.load(open(os.path.join(EXPORT_DIR, f"{qid}.json")))


@lru_cache(maxsize=None)
def catalogue():
    """the questions the site shows, as the site lists them (pipeline/tools/export-site.ts): each question of the
    classification files (classification/<paper>.json) with its id, source paper, type and marks, the parts its index
    file prints (label, parent, and marks from the classification file: None for a part marked by its parts), the
    supplementary sheets it uses (supp) and its identical copies' sources (also_in), the newest series' first, newest
    year first; a copy merged into another (classification/identical.json) left out"""
    rank = {s["id"]: i for i, s in enumerate(SERIES)}
    entries = []
    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        printed = {(e["part"], e["q"]): e for e in load_paper_index(paper_key(paper))["questions"]}
        supp = {}
        for s in load_supplements(paper):
            for f in s["for"]:
                supp.setdefault(f["q"], []).append(s["n"])
        for e in json.load(open(path)):
            marks = {p["label"]: p["marks"] for p in e["parts"]}
            tree = printed[(e["part"], e["q"])].get("parts", []) if e["type"] == "written" else []
            entries.append({"id": question_id(paper, e["part"], e["q"]), "source": {"paper": paper}, "part": e["part"], "q": e["q"],
                            "type": e["type"], "marks": e["marks"], "also_in": [],
                            "parts": [{"label": p["label"], "parent": p["parent"], "marks": marks.get(p["label"])} for p in tree],
                            **({"supp": supp[e["q"]]} if e["q"] in supp else {})})
    ordered = sorted(entries, key=lambda e: (rank[series_of(e["source"]["paper"])], -year_of(e["source"]["paper"])))
    merged = load_json(os.path.join(CLASSIFICATION_DIR, "identical.json"), {}).get("merged", {})
    by_id = {e["id"]: e for e in ordered}
    for e in ordered:
        if merged.get(e["id"]) in by_id:
            by_id[merged[e["id"]]]["also_in"].append(source_label(e["source"]["paper"], e["part"], e["q"]))
    return [e for e in ordered if e["id"] not in merged]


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


def margin_note(t):
    """a word of a question paper's margin: its "MARKS" header, "DO NOT WRITE IN THIS MARGIN" (vocabulary.py)"""
    from vocabulary import MARGIN_WORDS
    return t in ("MARKS", "Marks") or (t.isupper() and t.lower() in MARGIN_WORDS)


def line_top(words, x0, x1, y, reach=30.0):
    """the top of the ink of the line a word at y starts (a question's number, a part's label): above y where that
    line's formula rises over it (a fraction's numerator, an integral's limit, a tall bracket), its words found by
    their boxes overlapping the line's by more than half a point, one from another (a line above only touches it),
    never the page's MARKS header or margin note (a page's first line touches them: Higher 2012 Q29's "10⁵")"""
    top = y
    while True:
        up = [w[1] for w in words if w[2] > x0 and w[0] < x1 and w[1] < top and w[3] > top + 0.5 and w[1] >= y - reach
              and not margin_note(w[4])]
        if not up:
            return top
        top = min(up)


def page_text(pg):
    return " ".join(w[4] for w in pg["words"])


def reading_order(words):
    """words sorted into lines (4 pt tolerance) then left to right"""
    return sorted(words, key=lambda w: (round(w[1] / 4), w[0]))


FOOTER_RE = re.compile(r"^(page|Page|\[Turn|\[X\d|\[END|\[BLANK|\*X\d)")


def footer_y(pg, turn=True):
    """top of the page footer (page number, '[Turn over', paper code); default 97% of the page. A footer word starts
    its text: one a sentence runs into is the sentence's ("… can be found on Page thirty-five": old Higher Chemistry
    2011 Q1, whose last mark and total stand beside it). turn=False: '[Turn over' left out (on a two-column page it
    ends its column only, the other running lower: old Higher Chemistry 2008 Q20's "D Petrol")"""
    h, ws = pg["h"], pg["words"]
    found = [w for w in ws if w[1] > h * 0.88 and FOOTER_RE.match(w[4])
             and not any(o is not w and abs(o[1] - w[1]) < 3 and 0 <= w[0] - o[2] < 12 for o in ws)]
    top = min([w[1] for w in found] + [h * 0.97])
    rest = min([w[1] for w in found if not w[4].startswith("[Turn")] + [h * 0.97])
    return (top if turn or rest - top < 10 else rest) - 4    # (a "[Turn over" on the footer's line is the footer's)
