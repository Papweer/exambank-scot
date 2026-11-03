"""Shared paths, naming conventions and cached loaders for the pipeline tools.

Everything one course owns lives in courses/<course>/ (its papers, its course.json, classification, indexes and
caches); the tools work on one course at a time, COURSE (environment variable, required by any tool that reads a
course: without it they stop with a usage line, ; the font tools need none). What serves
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
COURSE = os.environ.get("COURSE")
SHARED_DIR = os.path.join(ROOT, "shared")
SITE_DIR = os.path.join(ROOT, "site")
MATHJAX_STYLE = os.path.join(SHARED_DIR, "mathjax", "style.json")     # MathType's spacing and sizes (tools/fit-mathjax.ts)
MATHJAX_GLYPHS = os.path.join(SHARED_DIR, "mathjax", "glyphs.json")   # the papers' digits and operators (mathjax_glyphs.py)

_COURSE_NAMES = {"COURSE_DIR", "PAPERS_DIR", "INDEX_DIR", "CLASSIFICATION_DIR", "EXPORT_DIR", "CONFIG", "SERIES", "SOURCE_RE"}
if COURSE:
    COURSE_DIR = os.path.join(ROOT, "courses", COURSE)       # course.json, taxonomy.md and the *_overrides.json fixes too
    PAPERS_DIR = os.path.join(COURSE_DIR, "papers")
    INDEX_DIR = os.path.join(COURSE_DIR, "index")             # question / marking-scheme / parts indexes
    CLASSIFICATION_DIR = os.path.join(COURSE_DIR, "classification")   # <paper>.json per paper; runs.json the model's answers
    EXPORT_DIR = os.path.join(COURSE_DIR, "pipeline", "export", "q")  # the pipeline's development export (cli.ts convert)
    with open(os.path.join(COURSE_DIR, "course.json")) as _fh:
        CONFIG = json.load(_fh)
    SERIES = CONFIG["series"]
    SOURCE_RE = re.compile(r"^(" + "|".join(sorted({s["folder"] for s in SERIES})) + r")_(\d{4})_(paper|ms)$")


def __getattr__(name):
    """a course's name asked for with no COURSE set: stop with the usage line (never a default course: )"""
    if name in _COURSE_NAMES:
        import sys
        sys.exit(f"set the course: COURSE=<course> {' '.join(sys.argv)}  (one of courses/*/)")
    raise AttributeError(name)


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


def two_parts(name):
    """two papers (or sections), the numbering starting again in part 2"""
    return series(name)["parts"] >= 2


def is_mcq(paper, part, q):
    s = series(paper)
    if s["parts"] < 2:
        return q <= s["mcq"]
    return part == 1 and s["mcq"] > 0 and (not s.get("written_after_mcq") or q <= s["mcq"])   # (two written papers: none)


def calculator(paper, part):
    """a calculator allowed in the question's paper (course.json "calculator": one for every part, or a list by part;
    absent: allowed)"""
    c = series(paper).get("calculator", True)
    return c[part - 1] if isinstance(c, list) else c


def source_label(paper, part, q):
    """where a question is from, as people say it: 'Higher 2024 Paper 2 Q3' (a part named in the series' "part_names":
    'AH (old) 2012 Section C Biotechnology Q1')"""
    s = series(paper)
    names = s.get("part_names")
    return s["label"].format(year=year_of(paper), part=names[part - 1] if names else part, q=q)


def question_id(paper, part, q):
    """site-wide question id, e.g. modern_2024_p2_q3"""
    return f"{paper_key(paper)}_p{part}_q{q}"


def list_papers():
    """the question papers the course's index has (index/<paper key>.json), newest first"""
    names = [f[:-5] + "_paper" for f in os.listdir(INDEX_DIR) if f.endswith(".json") and SOURCE_RE.match(f[:-5] + "_paper")]
    return sorted(names, key=lambda n: (-year_of(n), n))


# ---------------------------------------------------------------- cached loaders
@lru_cache(maxsize=None)
def load_paper_index(key):
    """a paper's index file, index/<key>.json (the TypeScript index: docs/converter/2_index.md, "The index file"); the
    loaders below give the old files' shapes from it"""
    return json.load(open(os.path.join(INDEX_DIR, key + ".json")))


def _key(name):
    return re.sub(r"_(paper|ms|supp)$", "", name)


@lru_cache(maxsize=None)
def load_index(name):
    """question index: [{part, q, page, box, segments: [{page, rect}], text}]"""
    return [{"part": e["part"], "q": e["q"], "page": e["page"], "box": e["box"], "segments": e["regions"], "text": e["text"]}
            for e in load_paper_index(_key(name))["questions"]]


def load_supplements(paper):
    """the paper's supplementary sheets: [{n, title, pages: [{page, turn, head?}], for, spread, text}]"""
    path = os.path.join(INDEX_DIR, _key(paper) + ".json")
    return load_paper_index(_key(paper))["supplements"] if os.path.exists(path) else []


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


def load_question(qid):
    """a question as the pipeline exported it (EXPORT_DIR: format 1, docs/format.md)"""
    return json.load(open(os.path.join(EXPORT_DIR, f"{qid}.json")))


@lru_cache(maxsize=None)
def catalogue():
    """the questions the site shows, as the site lists them (pipeline/tools/export-site.ts): each question of the
    classification files (classification/<paper>.json) with its id, source paper, type and marks, the parts its index
    file prints (label, parent, and marks from the classification file: None for a part marked by its parts), the
    supplementary sheets it uses (supp) and its identical copies' sources (also_in), the newest series' first, newest
    year first; a copy merged into another (classification/identical.json), and a question its series leaves out
    (course.json left_out), left out"""
    rank = {s["id"]: i for i, s in enumerate(SERIES)}
    entries = []
    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        printed = {(e["part"], e["q"]): e for e in load_paper_index(paper_key(paper))["questions"]}
        supp = {}
        for s in load_supplements(paper):
            for f in s["for"]:
                supp.setdefault((f.get("part"), f["q"]), []).append(s["n"])   # (a paper's numbering may start again in its part 2)
        for e in json.load(open(path)):
            marks = {p["label"]: p["marks"] for p in e["parts"]}
            tree = printed[(e["part"], e["q"])].get("parts", []) if e["type"] == "written" else []
            entries.append({"id": question_id(paper, e["part"], e["q"]), "source": {"paper": paper}, "part": e["part"], "q": e["q"],
                            "type": e["type"], "marks": e["marks"], "also_in": [],
                            "parts": [{"label": p["label"], "parent": p["parent"], "marks": marks.get(p["label"])} for p in tree],
                            **({"supp": held} if (held := supp.get((e["part"], e["q"])) or supp.get((None, e["q"]))) else {})})
    ordered = sorted(entries, key=lambda e: (rank[series_of(e["source"]["paper"])], -year_of(e["source"]["paper"])))
    merged = load_json(os.path.join(CLASSIFICATION_DIR, "identical.json"), {}).get("merged", {})
    by_id = {e["id"]: e for e in ordered}
    for e in ordered:
        if merged.get(e["id"]) in by_id:
            by_id[merged[e["id"]]]["also_in"].append(source_label(e["source"]["paper"], e["part"], e["q"]))
    return [e for e in ordered if e["id"] not in merged and not left_out(e["source"]["paper"], e["part"], e["q"])]


def alternatives(parts, lettered=False):
    """each alternative's marks by its letter where a question's parts are alternatives, a candidate answering one
    ("Attempt either A or B": top-level labels in capitals, pipeline/index/labels.ts isAlternative; or, lettered, its
    "(a) OR (b)" parts: the index's alternatives, N5 History 2022-23), else {}"""
    out = {}
    if parts and (lettered or all(re.match(r"^[A-Z](\.|$)", p["label"]) for p in parts)):
        for p in parts:
            out[p["label"][0]] = out.get(p["label"][0], 0) + (p["marks"] or 0)
    return out if len(out) > 1 else {}


def left_out(paper, part, q):
    """a question its series leaves out (course.json left_out, pipeline/core/course.ts leftOut): by number, by part,
    printed under a heading whose title says one of its headings (the index's context: History's essays), worth its
    marks or more (Higher Sociology's essay), or of its sections, the index's (AH Business Management's Section 1)"""
    lo = series(paper).get("left_out", {})
    if [part, q] in lo.get("q", []) or part in lo.get("parts", []):
        return True
    e = next((x for x in load_paper_index(_key(paper))["questions"] if x["part"] == part and x["q"] == q), {})
    if e.get("unmapped") or e.get("removed") or e.get("software") or e.get("marks") == 0:   # (it names a map extract its
        return True                                # paper has no file of: pipeline/index/maps.ts; its picture removed for
                                                   # copyright: removed.ts; answered on a computer: software.ts; no marks: its
                                                   # parts lost with a page its only copy lacks)
    if (lo.get("marks") and (e.get("marks") or 0) >= lo["marks"]) or e.get("section") in lo.get("sections", []):
        return True
    if not lo.get("headings"):
        return False
    titles = [t.upper() for t in (e.get("context", {}).get("section"), e.get("context", {}).get("part")) if t]
    return any(h.upper() in t for h in lo["headings"] for t in titles)


def load_json(path, default=None):
    return json.load(open(path)) if os.path.exists(path) else default


@lru_cache(maxsize=None)
def stamp_pattern():
    """the copy's stamp in a page's margin (shared/vocabulary.json "stamp": scotpapers.com's), from its first words to
    its last or the text's end"""
    st = load_json(os.path.join(SHARED_DIR, "vocabulary.json"))["stamp"]
    return re.compile(re.escape(st["start"]) + r".*?(?:" + re.escape(st["end"]) + r"|$)")


def save_json(path, data, indent=1):
    """written whole or not at all: a temporary file beside it, then replaced (a kill or a full disk mid-write left a
    labels file cut short)"""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.tmp"
    try:
        with open(tmp, "w") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=indent)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
