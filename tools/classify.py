"""The classification's model pass: a model reads each question with its marking instructions and gives every judged
field (docs/courses/classification.md): for each marked part its topic and skills, kind, relationships, the parts it
depends on and what is given when they are left out, routine or not, challenging or not (each unless the course leaves
it out: course.json "unlabelled", History's both); for the question whether it is on the course. The definitions it
is given: shared/classification/fields.md (every course), the subject family's kinds
(shared/classification/kinds/<family>.md, the family in the course's course.json) and the course's own vocabulary
(courses/<course>/taxonomy.md: Topics, Relationships, Routine, Challenging; the relationships as the sheet prints them
from relationships.json). Paid: within the maintainer's budget, through the Batch API, never repeated.

  python tools/classify.py run [ids…] [--papers P…] [--all] [--effort E] [--dry] [--force] [--wait S]
                                  one Message Batches request per question (half price), the answers kept (--force:
                                  asked again where answered), after one ordinary request that puts the instructions in
                                  the cache; --dry shows the first request and the size of the run, calling nothing
  python tools/classify.py run --review --force [--lean | --corrections] ids…   a review of questions labelled before: each asked with its
                                  current labels (its classification file's) and what tools/check.py finds wrong with
                                  them, to keep each label that is right and correct each that is wrong, saying what it
                                  changed and why (review_note, kept in the run's answers, never merged); --lean:
                                  routine and challenging neither shown nor asked, kept as they stand; --corrections:
                                  lean, answered by the parts it changes alone (KEEP for a label kept), laid on the labels
                                  at collect; an answer that does not fit (a part or code the question or course has not,
                                  on_course against its topics) is held for a reading
  python tools/classify.py held [--batch B] [--accept ids…] [--drop ids…]   the answers held: listed with the labels as
                                  they stand and what did not fit; accepted (what fits taken) or dropped (labels kept)
  python tools/classify.py select [--sample F]   the questions a review asks, the course's: an older series' papers, those
                                  not on the course, both copies of a repeat whose labels disagree, a fixed share of the rest
  python tools/classify.py offcheck [--batch B]   a review's partial and no calls whose rarer words the whole
                                  specification prints (its support notes too): the calls to read
  python tools/classify.py collect BATCH   the answers of a batch submitted before (when run stopped waiting)
  python tools/classify.py report [--papers P…]   what the newest answers say: each paper's shares, the maintainer's
                                  labels (review.json) and the course reports they disagree with, the free checks
                                  (relationships in the marking instructions, given values in the answers they come
                                  from)
  python tools/classify.py compare [BATCH BATCH]   two runs' answers side by side (the last two by default)
  python tools/classify.py merge   the newest answers and the maintainer's verdicts into classification/<paper>.json
  python tools/classify.py run --only material [ids…] [--dry]   one field alone, of a course already asked (a course
                                  whose batch ran before the field existed): the questions with a material, the
                                  answers kept apart from the paid labels (runs.json "only"), which it cannot touch
  python tools/classify.py challenging [--apply] [--set KEY=yes|no …] [--keep KEY …]   the merged challenging labels
                                  against what the course reports say of each part (below); --apply sets those the
                                  reports settle, --set and --keep decide the doubtful ones

Each question goes as its text with its marking instructions (an image of it as printed as well changed 3 labels in
162 on the test set, 2026-10-17, for 40% more cost). Answers: courses/<course>/classification/runs.json {"parts":
{"<id>:<label>": part fields, "<id>": question fields}, "runs": [{batch, when, model, effort, prompt, questions, usage,
answers}]} (in git: paid for): "parts" holds the latest answers, a run's record all of its own (`prompt`: a hash of the
instructions it was given). The maintainer's labels for parts: courses/<course>/review.json "routine", "challenging"
(given while classifying Higher Physics; merge puts them over the answers); a question's labels judged wrong on the
review page ("question": "<id>:labels", tools/devsite/review.html) are listed by report, to fix in the classification
file (the fields listed in the question's or part's "fixed"). A multiple-choice question, or a written one not split
into parts, is one part labelled "q". The questions are the pipeline's development export (courses/<course>/pipeline/export/q/:
run `node pipeline/run/cli.ts convert` first), listed as the site lists them (common.catalogue: the classification files,
the index files' parts and supplementary sheets, the identical copies merged).
The model is Sonnet 5.5 (CLASSIFY_MODEL in the environment names another, such as claude-opus-5-5; cost() counts at
each run's model's prices, PRICES). What the
course reports say parts were intended to be (courses/<course>/reports/intended.json) checks the answers, and is never
shown to the model.

Challenging is checked against how candidates did: first the item statistics after the schemes (item_stats.json, by
tools/itemstats.py: the share of candidates right, or of the marks gained, the part challenging under 50%), then the
part-by-part reports' results (course_reports.json, by tools/reports.py: the part challenging when most of its years
say "some" or "a few") and the prose reports read by hand (reports/prose.json). `challenging` lists every merged label they contradict: settled when the reports speak of the
part by itself and agree with each other (--apply sets those, adding "challenging" to the part's "fixed"), doubtful
when the comment's heading covered more than the part, its years split evenly, or the two kinds of report disagree
(decided by hand: --set KEY=yes|no, or --keep KEY, which records the label as it stands in "fixed"). Labels already
in "fixed", the maintainer's in review.json and the open-ended questions' (challenging always) are left as they are.
"""
import argparse, glob, hashlib, json, os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import batches
from common import COURSE, COURSE_DIR, CLASSIFICATION_DIR, CONFIG, ROOT, series, question_id, load_json, save_json, load_supplements, \
    catalogue, load_question, load_paper_index, stamp_pattern
import taxonomy

MODEL = os.environ.get("CLASSIFY_MODEL", "claude-sonnet-5-5")
PRICES = {"claude-opus-5-5": (4, 20), "claude-sonnet-5-5": (2, 10)}   # $ a million tokens, standard input and output
EFFORT = "high"                                        # (medium hardly reasoned; xhigh was no better, 2026-10-17)
STORE = os.path.join(CLASSIFICATION_DIR, "runs.json")
SHARED = os.path.join(ROOT, "shared", "classification")

# What the course reports say a part was meant to be: {"<id>:<label>": routine or not} (reports/intended.json)
STATED = {k: v["routine"] for k, v in load_json(os.path.join(COURSE_DIR, "reports", "intended.json"), {}).items()
          if not k.startswith("_")}


def reported_hard(results):
    """the course reports found a part challenging: under half of candidates got it right, in most of its reports"""
    return sum(r["band"] in ("some", "a few") for r in results) * 2 > len(results)


HARD_PCT = 50.0        # %: a part whose item statistics show fewer right (or less of its marks gained) is challenging


def item_stats():
    """{key: {"year", "pct"}}: the item statistics after the schemes (tools/itemstats.py)"""
    return {k: v for k, v in load_json(os.path.join(COURSE_DIR, "item_stats.json"), {}).items() if not k.startswith("_")}


def section(text, heading):
    """a markdown file's section, from its "## <heading>" line to the next "## " ("" when it has none)"""
    m = re.search(r"^## " + re.escape(heading) + r".*?\n(.*?)(?=^## |\Z)", text, re.S | re.M)
    return m.group(1).strip() if m else ""


def vocabulary():
    """the codes a part's answer may use: topics, kinds, relationships"""
    return sorted(taxonomy.load()["topics"]), taxonomy.kinds()[0], sorted(taxonomy.formula_codes())


# the labels the course leaves out (course.json "unlabelled": History's routine and challenging), each with its sure
# and why: not asked for, not merged, not reported
UNLABELLED = set(CONFIG.get("unlabelled", []))
MATERIALS = bool(CONFIG.get("materials"))              # (course.json: its questions draw on case studies, articles, booklets)
DATES = bool(CONFIG.get("dates"))                      # (course.json: law, advice or current affairs its old answers rest on)
MATERIAL = ["uses", "helps", "context"]
LEAN_DROPS = {"routine", "sure", "why", "challenging", "challenging_sure", "challenging_why"}   # (a lean review leaves them)
DROPPED = {f for g in UNLABELLED for f in {"routine": ("routine", "sure", "why"),
                                           "challenging": ("challenging", "challenging_sure", "challenging_why")}[g]}


def schema(review=False, lean=False):
    """the answer's form; a course without skills topics or relationships (Computing Science has no relationships
    sheet) is asked for neither, and its answers take them empty (collect); one leaving routine or challenging out is
    not asked for them; a review says what it changed (review_note)"""
    topics, kind_codes, codes = vocabulary()
    skills = [t for t in topics if t.startswith("SKILLS.")]
    part = {"label": {"type": "string"}, "topic": {"type": "string", "enum": topics},
            **({"skills": {"type": "array", "items": {"type": "string", "enum": skills}}} if skills else {}),
            "kind": {"type": "string", "enum": kind_codes},
            **({"relationships": {"type": "array", "items": {"type": "string", "enum": codes}}} if codes else {}),
            "depends_on": {"type": "array", "items": {"type": "string"}}, "given": {"type": "string"},
            "routine": {"type": "boolean"}, "sure": {"type": "boolean"}, "why": {"type": "string"},
            "challenging": {"type": "boolean"}, "challenging_sure": {"type": "boolean"}, "challenging_why": {"type": "string"}}
    part = {k: v for k, v in part.items() if k not in DROPPED and not (lean and k in LEAN_DROPS)}
    if MATERIALS:
        part["material"] = {"type": "string", "enum": MATERIAL + ["none"]}
    off = any(t.startswith("OFF.") for t in topics)      # (no off-the-course code: every question on it, fields.md; History's)
    question = {"on_course": {"type": "string", "enum": ["yes", "partial", "no"] if off else ["yes"]}, "course_note": {"type": "string"},
                **({"dated": {"type": "boolean"}, "dated_note": {"type": "string"}} if DATES else {}),
                **({"review_note": {"type": "string"}} if review else {})}
    return {"type": "object", "additionalProperties": False, "required": [*question, "parts"],
            "properties": {**question, "parts": {"type": "array", "items": {"type": "object", "additionalProperties": False,
                                                                            "required": list(part), "properties": part}}}}


KEEP = "(unchanged)"                # a corrections answer's word for a label it keeps


def corrections_schema():
    """the answer's form for a review answered by its corrections (run --review --corrections): on_course and its note as
    they should stand, what it changed and why, and each part it changes in the lean form, KEEP open to each label for
    one it keeps"""
    base = schema(True, True)["properties"]
    part = json.loads(json.dumps(base["parts"]["items"]["properties"]))
    for v in part.values():
        if "enum" in v.get("items", v):
            v.get("items", v)["enum"].append(KEEP)
    question = {k: v for k, v in base.items() if k != "parts"}
    return {"type": "object", "additionalProperties": False, "required": [*question, "changed"],
            "properties": {**question, "changed": {"type": "array", "items": {"type": "object", "additionalProperties": False,
                                                                              "required": list(part), "properties": part}}}}


def only_schema():
    """the answer's form for one field asked alone (run --only material): each part's value and nothing else"""
    part = {"label": {"type": "string"}, "material": {"type": "string", "enum": MATERIAL}}
    return {"type": "object", "additionalProperties": False, "required": ["parts"],
            "properties": {"parts": {"type": "array", "items": {"type": "object", "additionalProperties": False,
                                                                "required": list(part), "properties": part}}}}


PART_FIELDS = [f for f in ["topic", "skills", "kind", "relationships", "depends_on", "given", "routine", "sure", "why",
                            "challenging", "challenging_sure", "challenging_why"] if f not in DROPPED] + (["material"] if MATERIALS else [])


def system(lean=False, corrections=False):
    """the instructions; for a lean review (run --review --lean), without routine and challenging, which it leaves as
    they stand; for one answered by its corrections (--corrections, lean too), asking for the parts it changes alone"""
    lean = lean or corrections
    unl = UNLABELLED | ({"routine", "challenging"} if lean else set())
    fields = open(os.path.join(SHARED, "fields.md")).read()
    vocab = open(os.path.join(COURSE_DIR, "taxonomy.md")).read()
    printed_as = "\n".join(f"- `{k}`: " + (f"${v['tex']}$" if "tex" in v else v.get("text", ""))
                           for k, v in taxonomy.relationships().items())
    name = CONFIG["name"]
    _, _, codes = vocabulary()
    skills = any(t.startswith("SKILLS.") for t in taxonomy.load()["topics"])
    rels = f"""Relationships:

{section(vocab, "Relationships")}

The relationships as the course's relationships sheet prints them:
{printed_as}

""" if codes else ""                                    # (none: Computing Science)
    answer = ("topic: one code; skills: the skills codes it also tests (none: an empty list); kind: one code; "
              if skills else "topic: one code; kind: one code;" + (" " if codes else "")) \
        + ("relationships: the codes the part uses (none: an empty list);" if codes else "")
    if not codes:                                        # (the fields' section on relationships, which it has none of)
        fields = re.sub(r"\n## Relationships\n.*?(?=\n## )", "", fields, flags=re.S)
    for g, h in (("routine", "Routine or non-routine"), ("challenging", "Challenging")):
        if g in unl:                              # (and those on the labels it leaves out)
            fields = re.sub(r"\n## " + h + r"\n.*?(?=\n## |\Z)", "", fields, flags=re.S)
    for on, h in ((MATERIALS, "Material"), (DATES, "Dated")):
        if not on:                                       # (and those on what the course is not asked)
            fields = re.sub(r"\n## " + h + r"\n.*?(?=\n## |\Z)", "", fields, flags=re.S)
    if unl >= {"routine", "challenging"}:
        fields = fields.replace(" Routine and challenging stay the parts' own: the site finds a question by its parts and "
                                "shows which match.", "").replace(" what routine and challenging look like in it,", "")
    asks = " and ".join(f"whether it is {g}" for g in ("routine", "challenging") if g not in unl)
    labels = "".join(f"{h} in {name}:\n\n{section(vocab, h)}\n\n" for g, h in (("routine", "Routine or non-routine"),
                     ("challenging", "Challenging")) if g not in unl)
    judge = "".join(t for g, t in (("both", JUDGE_BOTH), ("routine", JUDGE_ROUTINE), ("challenging", JUDGE_CHALLENGING))
                    if (not unl if g == "both" else g not in unl))
    answers = [t for g, t in (("routine", ANSWER_ROUTINE), ("challenging", ANSWER_CHALLENGING)) if g not in unl]
    if MATERIALS:
        answers.append(ANSWER_MATERIAL)
    spec_path = os.path.join(COURSE_DIR, "reference", "course_spec.txt")   # (the current specification's assessed content:
    spec = open(spec_path).read().strip() if os.path.exists(spec_path) else ""   #  what on_course is judged against)
    spec = f"""The current course specification's skills, knowledge and understanding for the course assessment, as the \
SQA prints it (what on_course and the off-the-course codes are judged against: content it does not list is off the course, \
content it lists is on it, whatever the paper's age):

{spec}

""" if spec else ""
    head = f"""You classify the questions of SQA {name} exam papers (now set by Qualifications Scotland) for a question \
bank that teachers use to build papers and pupils use to practise: for each marked part its topic and skills, its kind, \
{"the relationships it needs, " if codes else ""}the earlier parts it depends on and what is given when they are left out{", " + asks if asks else ""}; \
for the whole question whether it is on the current course. Teachers filter \
by these to choose questions and balance a paper, so judge each as an experienced {name} teacher and marker who knows \
the course, its past papers and the SQA's course reports would.

THE FIELDS (every course of the bank)

{fields.split(chr(10), 1)[1].strip()}

KINDS OF TASK ({CONFIG["family"]})

{taxonomy.kinds()[1]}

THIS COURSE: {name}

Topics:

{section(vocab, "Topics")}

{rels}{spec}{labels}THE QUESTION

You are given one question as its paper prints it, in plain text: the stem, then each part with its label and \
marks; formulas are LaTeX between $ signs, a diagram is shown by its labels in [brackets], a table row by row, and \
multiple-choice options by their letters. Its marking instructions follow, part by part: the expected answer, the \
working that earns each mark and what else is accepted. Read them to see what each part really requires ({"which relationships, " if codes else ""}how many steps, what reasoning, what earns each mark). The question's paper and course version are \
given at the top.

How to judge:
- Work out what a candidate actually has to do for each part's marks, step by step, using the marking instructions.
- {"Topic, kind and relationships follow from what the marks are for; the marking instructions' working shows the relationships used." if codes else "Topic and kind follow from what the marks are for."}
- A part depends on an earlier one when it needs that part's result (a "show that" part's value included) or asks \
about that part's working; its given states what it needs as the paper would, with the value from the marking \
instructions' answer to that part.
{judge}- Judge each marked part given what the parts before it have set up.
- On the course: judge the whole question against the current course (the topics' off-the-course codes, and what is \
still on the course).

"""
    if corrections:
        return head + f"""Answer with on_course (yes, partial or no) and course_note (which parts and what content are off the course; empty \
for yes) as they should stand, {ANSWER_DATED if DATES else ""}review_note (which labels you changed and why; empty if none), and changed: \
one entry for each part with a label you change, none for a part whose labels are all right. An entry has the part's label, \
as listed under "Parts to label", and every field: the new value for a label you change, and "{KEEP}" for one you keep \
(["{KEEP}"] for a list). A list you change is written whole, every item it should hold."""
    return head + f"""Answer with on_course (yes, partial or no) and course_note (which parts and what content are off the course; empty \
for yes), {ANSWER_DATED if DATES else ""}and one entry for every part listed under "Parts to label", using exactly those labels:
- {answer}
- depends_on: the labels of the earlier parts it needs (none: an empty list); given: the sentence \
stating those results (empty when it depends on none){";" + chr(10) + (";" + chr(10)).join(answers) if answers else ""}."""


def only_system():
    """the instructions for the material field asked alone: the field's definition and nothing of the labels"""
    fields = open(os.path.join(SHARED, "fields.md")).read()
    return f"""You read questions of SQA {CONFIG["name"]} exam papers (now set by Qualifications Scotland) for a question bank. \
Each question comes with material printed for it, shown under SUPPLEMENTARY SHEETS or SOURCE, and its marking instructions. \
A sheet holding a case study and its sources is one material. For every marked part listed under "Parts to label", say \
what the part does with the material.

{section(fields, "Material").strip()}

Read the material and the marking instructions before you answer: what matters is whether the marks' answers are in \
the material, or easier to reach with it, not whether the question's words name it. Compare each part's expected \
answers with the material. Answer one entry for every part listed, using exactly those labels: {ANSWER_MATERIAL}."""


ANSWER_MATERIAL = "material: uses, helps or context" + (" (none: the question has no material)" if MATERIALS else "")
ANSWER_DATED = "dated (true where its answers rest on law, advice or current affairs that a learner should no longer rely " \
    "on) and dated_note (one short sentence saying what has changed; empty for false), "
# (system's lines on the labels, each left out with its label)
JUDGE_BOTH = "- Each label is decided on its own definition: routine and challenging are separate.\n"
JUDGE_ROUTINE = """- Routine: ask whether a candidate working at grade C, who has learnt the course and practised its papers, would be \
expected to do all of it as asked (routine), or whether some step needs what marks out a grade A candidate: a step \
or insight particular to this question that it does not lead to, effects to combine, reasoning to build rather than \
recall, an unfamiliar situation (non-routine). Whatever this kind of question needs every time it is set is routine, \
pointed out or not, however often candidates miss it. A familiar topic does not make a part routine either: look for \
a step beyond what the kind of question always needs. A long calculation the question leads the candidate through is \
routine. Only when the definitions leave a part borderline, decide by how candidates do on that kind of task.
"""
JUDGE_CHALLENGING = """- Challenging: find the part's kind of task in the course's lists; it is challenging when it is one of the \
challenging kinds or its marks turn on one of the traps named, otherwise not.
"""
ANSWER_ROUTINE = """- routine: true or false; sure: false when an experienced teacher could reasonably call it either way, otherwise \
true; why: one plain sentence of at most 25 words naming what makes it routine or non-routine here (the situation, \
the method, the reasoning), not a summary of the topic"""
ANSWER_CHALLENGING = """- challenging: true or false; challenging_sure: false when the definitions leave it borderline, otherwise true; \
challenging_why: one plain sentence of at most 25 words naming the kind of task or the trap that decides it"""


# ---------- the question as plain text ----------

VS = re.compile("[︀-️]")      # (a sign printed at its second width is the sign and U+FE00: the text as typed)


def printed(label):
    """'a.ii.A' -> '(a)(ii)(A)'"""
    return "".join(f"({p})" for p in label.split("."))


def _runs(para):
    """a paragraph as text: maths as $LaTeX$, a run of scripts as ^{…} or _{…}"""
    out, script = [], None
    for r in para["runs"]:
        mark = "^" if r.get("sup") else "_" if r.get("sub") else None
        if mark != script and script:
            out.append("}")
        if "tex" in r:
            out.append(f"${r['tex']}$")
        elif r.get("s"):
            out.append((mark + "{" if mark and mark != script else "") + r["s"])
        else:
            out.append(" ")
        script = mark if r.get("s") else None
    if script:
        out.append("}")
    return re.sub(r"\s+", " ", re.sub(VS, "", "".join(out))).strip()


def _labels(objs, out):
    for o in objs:
        out += [_runs(p) for p in o.get("paras", [])]
        _labels(o.get("children", []), out)
        for c in o.get("cells", []):
            _labels(c["children"], out)
    return [s for s in out if s]


def lines(objs):
    """a piece's objects as lines of text, top to bottom"""
    out = []
    for o in sorted(objs, key=lambda o: (round(o.get("y", 0)), o.get("x", 0))):
        t = o.get("t")
        if t == "text":
            out += [s for s in (_runs(p) for p in o["paras"]) if s]
        elif t == "group" and o.get("role") == "option":
            out.append(f"{o.get('key', '?')} " + " ".join(lines(o["children"])) if lines(o["children"]) else f"{o.get('key', '?')} [a drawing]")
        elif t == "group":
            labels = _labels(o["children"], [])
            out.append(f"[diagram: {'; '.join(labels)}]" if labels else "[diagram]")
        elif t == "table":
            rows = {}
            for c in o.get("cells", []):
                rows.setdefault(c["r"], []).append((c["c"], " ".join(_labels(c["children"], [])) or "–"))
            keys = o.get("rowkeys") or []
            for r in sorted(rows):
                key = keys[r] + " " if r < len(keys) and keys[r] else ""
                out.append("| " + key + " | ".join(text for _, text in sorted(rows[r])) + " |")
        elif t == "img":
            out.append("[picture]")
    return out


def units(e):
    """a question's marked parts: [(label, marks)]"""
    if e["type"] == "mcq" or not e["parts"]:
        return [("q", e["marks"])]
    return [(p["label"], p["marks"]) for p in e["parts"] if p["marks"]] or [("q", e["marks"])]   # (labelled items
                                                                  # with no marks of their own: old AH Mathematics 2009 Q13)


SUPP_TEXT = 6000     # characters of a supplementary sheet's words given with a question (a case study and its sources)


def supp_text(e):
    """the words of the supplementary sheets a question uses (Graphic Communication's, printed apart from the paper:
    the index's supplements), each under its heading, cut at SUPP_TEXT characters: what its layouts and drawings say"""
    import pymupdf
    paper = e["source"]["paper"]
    key = paper[:-len("_paper")]
    sheets = load_supplements(paper)
    folder, year = key.rsplit("_", 1)
    doc = pymupdf.open(os.path.join(COURSE_DIR, "papers", folder, f"{year}_supp.pdf"))
    out = []
    for sh in sheets:
        if sh["n"] in e.get("supp", []):
            words = " ".join(re.sub(r"\s+", " ", doc[p["page"]].get_text()) for p in sh["pages"])
            words = stamp_pattern().sub("", words).strip()
            out.append(f"[{sh['title']}: {words[:SUPP_TEXT]}{'…' if len(words) > SUPP_TEXT else ''}]")
    return out


def scheme_rows(q):
    """a question's marking frames in the order of its parts (site/js/core/scheme.js's: "q" first; the export's keys are
    sorted)"""
    order = ["q"] + [p["label"] for p in q.get("parts", [])]
    rank = lambda k: order.index(k) if k in order else len(order)
    return sorted(q.get("ms", {}).items(), key=lambda kv: (rank(kv[0]), kv[0]))


def context_unit(e):
    """the context a question is printed under (History's "Part A — The Wars of Independence, 1286–1328", the index's
    context: pipeline/index/questions.ts G15) and its unit by rule, the taxonomy's unit whose name shares most words
    with its part's and section's titles together (Higher Classical Studies' "Power and freedom" under Greece and under
    Rome; N5's "Pompeii" names one word, "The Roman World" the rest), a unit named as the part first (N5 Modern Studies'
    "Democracy in Scotland" under "Democracy in Scotland and the United Kingdom"), its part's title first where two tie,
    or (None, None)"""
    key = re.sub(r"_paper$", "", e["source"]["paper"])
    entry = next((x for x in load_paper_index(key)["questions"] if x["part"] == e["part"] and x["q"] == e["q"]), {})
    ctx = entry.get("context") or {}
    words = lambda t: set(re.findall(r"[a-z]{3,}", (t or "").lower())) - {"the", "and", "from", "its", "historical"}
    part, section, best = words(ctx.get("part")), words(ctx.get("section")), (0, 0, 0, None)
    for code, name in taxonomy.load()["units"].items():
        n = (part == words(name), len((part | section) & words(name)), len(part & words(name)))
        if n > best[:3]:
            best = (*n, code)
    return (ctx.get("part") or ctx.get("section"), best[3]) if best[1] >= 2 else (None, None)


def question_text(e, q):
    version = series(e["source"]["paper"])["name"]
    marked = dict(units(e))
    out = [f"{q['source']['label']} ({version}):{'multiple choice' if e['type'] == 'mcq' else 'written'}, "
           f"{e['marks']} mark{'s' if e['marks'] != 1 else ''}", "", "QUESTION"]
    title, unit = context_unit(e)
    if unit:                                              # (its context: its unit by rule, the maintainer's decision)
        out[1:1] = [f"Context: {title}. Its unit is {unit}: every part's topic is one of {unit}'s topics."]
    if e.get("supp"):                                     # (its supplementary sheets: what it refers to)
        out += ["SUPPLEMENTARY SHEETS (printed apart from the question, as drawings and layouts)"] + supp_text(e) + [""]
    for key in sorted(k for k in q["pieces"] if k.startswith("source:")):   # (the sources it names: History's)
        out += [f"SOURCE {key.split(':', 1)[1]}"] + lines(q["pieces"][key].get("objects", [])) + [""]
    out += lines(q["pieces"].get("stem", {}).get("objects", []))
    for p in q.get("parts", []):
        head = printed(p["label"]) + (f" [{p['marks']} mark{'s' if p['marks'] != 1 else ''}]" if p.get("marks") else "")
        out.append(" ".join([head] + lines(q["pieces"].get(p["label"], {}).get("objects", []))))
    out += ["", "MARKING INSTRUCTIONS"]
    if e["type"] == "mcq":
        out.append(f"Answer: {q.get('answer')}")
    if q.get("ms_head"):                                  # (the scheme's column titles, as printed over it)
        out.append("Scheme columns: " + " ".join(lines(q["ms_head"]["objects"])))
    for key, piece in scheme_rows(q):
        text = " ".join(lines(piece.get("objects", [])))
        if text:
            marks = f" [{piece['marks']} mark{'s' if str(piece['marks']) != '1' else ''}]" if piece.get("marks") else ""
            out.append(("" if key == "q" else printed(key)) + marks + " " + text)
    out += ["", "Parts to label: " + ", ".join(f"{l} (printed {printed(l) if l != 'q' else 'the whole question'}, "
                                                f"{m} mark{'s' if m != 1 else ''})" for l, m in marked.items())]
    return "\n".join(out)


def current(qid):
    """a question's entry in its classification file (its labels as they stand), or None"""
    paper, part, q = re.match(r"(.+)_p(\d+)_q(\d+)$", qid).groups()
    path = os.path.join(CLASSIFICATION_DIR, paper + "_paper.json")
    return next((e for e in load_json(path, []) if e["part"] == int(part) and e["q"] == int(q)), None) if os.path.exists(path) else None


def finding(e):
    """what tools/check.py finds wrong with a question's on_course against its parts' topics, as a contradiction to
    resolve, or "" (the review's guard against restating a label: )"""
    topics = vocabulary()[0]
    has_off = any(t.startswith("OFF.") for t in topics)
    got = [p for p in e["parts"] if "topic" in p]
    off = [p["topic"].startswith("OFF.") for p in got]
    marked = [o for p, o in zip(got, off) if p["marks"] > 0]
    on = e.get("on_course", "yes")
    if on in ("no", "partial") and not has_off:
        return f"It is labelled {on}, but this course has no off-the-course codes: every question of it is on the course."
    if on == "no" and got and not all(off):
        return (f"It is labelled no, but part(s) {', '.join(p['label'] for p, o in zip(got, off) if not o)} have topics on the "
                "course: decide whether the question is yes, partial or no, and give every part its topic accordingly.")
    if on == "partial" and len(marked) == 1:
        return "It is labelled partial, but it has one marked part: a question of one marked part is yes or no. Decide which."
    if on == "partial" and got and all(marked):
        return "It is labelled partial, but every marked part has an off-the-course topic: decide whether it is no, or which parts are on the course."
    if on == "partial" and got and not any(marked):
        return ("It is labelled partial, but no marked part has an off-the-course topic: give the parts the note calls off "
                "the course their off-the-course code, or answer yes if the whole question is on the course.")
    return ""


def review_text(qid, lean=False, corrections=False):
    """a question's current labels and the finding against them, for a review (run --review; --lean: routine and
    challenging neither shown nor asked)"""
    e = current(qid)
    if e is None:
        return ""
    fields = ["on_course", "course_note"] + (["dated", "dated_note"] if DATES else [])
    out = ["", "", "THE CURRENT LABELS (from an earlier classification)",
           "Question: " + "; ".join(f"{f}: {json.dumps(e.get(f, ''), ensure_ascii=False)}" for f in fields)]
    shown = [f for f in LABELS if not ((lean or corrections) and f in LEAN_DROPS)]
    for p in e["parts"]:
        out.append(f"Part {p['label']}: " + "; ".join(f"{f}: {json.dumps(p[f], ensure_ascii=False)}" for f in shown if f in p))
    found = finding(e)
    out += ["", "WHAT IS WRONG WITH THEM: " + found if found else "No contradiction was found in them by rule.",
            "", "Review every label against the question, its marking instructions and the instructions: keep each one that "
            "is right and correct each one that is wrong, judging afresh where in doubt. " + (
            f"Give on_course and course_note as they should stand, in changed only the parts you change (\"{KEEP}\" for each "
            "label you keep), and in review_note which labels you changed and why." if corrections else
            "Answer every field as it should stand, and in review_note say which labels you changed and why (empty if none).")]
    return "\n".join(out)


# ---------- the run ----------

def request(qid, text, effort=EFFORT, only=None, review=False, lean=False, corrections=False):
    form = only_schema() if only else corrections_schema() if corrections else schema(review, lean)
    return {"custom_id": qid, "params": {
        "model": MODEL, "max_tokens": 32000, "output_config": {"effort": effort, "format": {"type": "json_schema", "schema": form}},
        "system": [{"type": "text", "text": only_system() if only else system(lean, corrections), "cache_control": {"type": "ephemeral", "ttl": "1h"}}],   # (batches run long)
        "messages": [{"role": "user", "content": text}]}}


def store():
    return load_json(STORE, {"parts": {}, "runs": []})


def chosen(args, index):
    if args.all:
        return index
    ids = set(args.ids)
    for paper in args.papers or []:
        ids |= {e["id"] for e in index if e["source"]["paper"] == paper} or sys.exit(f"no paper {paper}")
    unknown = ids - {e["id"] for e in index}
    if unknown:
        sys.exit(f"not in the dataset: {sorted(unknown)}")
    return [e for e in index if e["id"] in ids]


def labelled():
    """the questions whose classification file labels every part already (by a merge, or by hand: those it never asks)"""
    out = set()
    for path in glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json")):
        paper = os.path.basename(path)[:-len(".json")]
        out |= {question_id(paper, e["part"], e["q"]) for e in json.load(open(path)) if "on_course" in e and all("topic" in p for p in e["parts"])}
    return out


def to_ask(entries, st, done, force=False):
    """(the questions a run asks of those chosen, the batches the chosen wait in): never one in a batch submitted and
    not collected yet (never twice); unless forced, none labelled (done) or with every part answered (st's parts)"""
    pending = {q for r in st["runs"] if not r.get("answers") for q in r.get("questions", [])}
    todo = [e for e in entries if e["id"] not in pending and (force or (e["id"] not in done and
            any(f"{e['id']}:{l}" not in st["parts"] for l, _ in units(e))))]
    ids = {e["id"] for e in entries}
    return todo, [r["batch"] for r in st["runs"] if not r.get("answers") and set(r.get("questions", [])) & ids]


def has_material(e, q):
    return bool(e.get("supp")) or any(k.startswith("source:") for k in q["pieces"])


def only_todo(entries, st, field):
    """the questions a run of one field asks: those with a material, with a part not answered yet, none in a batch
    waiting; the paid labels and their fixes play no part"""
    done, pending = st.get("only", {}).get(field, {}), {q for r in st["runs"] if not r.get("answers") for q in r.get("questions", [])}
    return [e for e in entries if e["id"] not in pending and has_material(e, load_question(e["id"]))
            and any(f"{e['id']}:{l}" not in done for l, _ in units(e))]


def run(args):
    index = catalogue()
    if args.only:
        todo, waiting = only_todo(chosen(args, index), store(), args.only), []
    else:
        todo, waiting = to_ask(chosen(args, index), store(), labelled(), args.force)
    if waiting:
        print(f"left out, in a batch not collected yet: {', '.join(f'python tools/classify.py collect {b}' for b in waiting)}")
    if (args.lean or args.corrections) and not args.review:
        sys.exit("--lean and --corrections are a review's: give --review too")
    reqs = [request(e["id"], question_text(e, load_question(e["id"])) + (review_text(e["id"], args.lean, args.corrections) if args.review else ""),
                    args.effort, args.only, args.review, args.lean, args.corrections) for e in todo]
    n = sum(len(units(e)) for e in todo)
    chars = sum(len(r["params"]["messages"][0]["content"]) for r in reqs)
    instructions = only_system() if args.only else system(args.lean, args.corrections)
    print(f"{len(reqs)} questions, {n} parts; their text ~{chars / 3.5:.0f} tokens, the instructions "
          f"~{len(instructions) / 3.5:.0f} tokens each (cached)")
    if args.dry or not reqs:
        if reqs:
            print("\n----- system -----\n" + instructions + "\n\n----- first question -----\n" + reqs[0]["params"]["messages"][0]["content"])
        return
    # One request first, at the standard price, writes the instructions to the cache: a batch's requests run side by
    # side, and without it most of them wrote the instructions again (2026-10-17: $4.40 of a $5.37 test).
    warm = batches.http(batches.API, {**reqs[0]["params"], "max_tokens": 2000})
    print(f"cache warmed: {warm['usage']}")
    batch = batches.submit(reqs)
    print(f"batch {batch} submitted", flush=True)               # (at once: a paid batch's id is never lost)
    st = store()
    st["runs"].append({"batch": batch, "when": time.strftime("%Y-%m-%d %H:%M"), "model": MODEL, "effort": args.effort,
                       "prompt": hashlib.sha1(instructions.encode()).hexdigest()[:10], "questions": [e["id"] for e in todo],
                       **({"only": args.only} if args.only else {}), **({"review": True} if args.review else {}),
                       **({"lean": True} if args.lean or args.corrections else {}), **({"corrections": True} if args.corrections else {})})
    save_json(STORE, st)
    collect(batch, args.wait, reqs[0], keep_now=False)        # (just warmed up)


def keeper(req):
    """keep the instructions' cache warm while a batch waits: its first request again, cut at 16 tokens (a cache read:
    $0.0093, 2026-10-20), every 45 minutes; the warm-up's hour alone let Higher Chemistry's queued test write the
    instructions per request ($4.92 of $5.69)"""
    def keep():
        u = batches.http(batches.API, {**req["params"], "max_tokens": 16})["usage"]
        inp, out = PRICES[MODEL]
        dollars = (u.get("input_tokens", 0) * inp + u.get("cache_creation_input_tokens", 0) * inp * 2
                   + u.get("cache_read_input_tokens", 0) * 0.2 + u.get("output_tokens", 0) * out) / 1e6
        print(f"  cache kept warm ({time.strftime('%H:%M')}): {u.get('cache_read_input_tokens', 0)} read, "
              f"{u.get('cache_creation_input_tokens', 0)} written, ${dollars:.4f}", flush=True)
    return keep


def first_request(batch_id):
    """the first request of a batch this file recorded (to keep its cache warm), or None"""
    run_ = next((x for x in store()["runs"] if x["batch"] == batch_id), None)
    if not run_ or not run_.get("questions"):
        return None
    index = {e["id"]: e for e in catalogue()}
    qid = run_["questions"][0]
    e = index[qid]
    return request(qid, question_text(e, load_question(qid)), run_.get("effort", EFFORT), run_.get("only"), run_.get("review", False),
                   run_.get("lean", False), run_.get("corrections", False))


def collect(batch_id, wait=3600, req=None, keep_now=True):
    req = req or first_request(batch_id)                # (a wait taken up again, after a restart: the warm-up's hour
    b = batches.wait(batch_id, wait, keeper(req) if req else None, keep_now=keep_now)   # may be nearly over: keep
                                                                                        #  at once)
    if b is None:
        sys.exit(f"still running: python tools/classify.py collect {batch_id}")
    index = {e["id"]: e for e in catalogue()}
    only = next((x.get("only") for x in store()["runs"] if x["batch"] == batch_id), None)
    lean = next((x.get("lean") for x in store()["runs"] if x["batch"] == batch_id), False)
    corrections = next((x.get("corrections") for x in store()["runs"] if x["batch"] == batch_id), False)
    held = {}
    before = store()["parts"]                          # (a lean review's routine and challenging: the answers as they stand)
    usage, problems, got, again = {}, [], {}, []
    for qid, reply in batches.results(b).items():
        if reply is None:
            problems.append(f"{qid}: no answer")
            continue
        text, used = reply
        for k, v in used.items():
            usage[k] = usage.get(k, 0) + v
        want = [l for l, _ in units(index[qid])]
        try:
            answer = json.loads(text)
            if corrections:                               # (laid on the labels as they stand; an answer that does not fit,
                answer, wrong = corrected(qid, answer, want)   # held for a reading: held)
                if wrong:
                    held[qid] = {"answer": json.loads(text), "problems": wrong}
                    continue
            labels = {a["label"] for a in answer["parts"]}
            got.update(taken(qid, answer, want, lean, before, only))
        except (ValueError, KeyError) as ex:
            if corrections:
                held[qid] = {"answer": text, "problems": [f"unreadable answer ({ex})"]}
                continue
            problems.append(f"{qid}: unreadable answer ({ex}): {text[:200]}"); continue
        if labels != set(want):
            problems.append(f"{qid}: labels {sorted(labels)} for {want}")
            again.append(qid)
    st = store()
    run_ = next((x for x in st["runs"] if x["batch"] == batch_id), None)
    if run_ is None:                                      # (a batch this file has no record of: one made for it)
        run_ = {"batch": batch_id, "when": time.strftime("%Y-%m-%d %H:%M"), "model": MODEL}
        st["runs"].append(run_)
    run_.update({"usage": usage, "answers": dict(sorted(got.items())), **({"held": dict(sorted(held.items()))} if held else {})})
    if only:                                              # (apart from the paid labels: merge lays them on, nothing else reads them)
        st.setdefault("only", {}).setdefault(only, {}).update(got)
    else:
        st["parts"] = dict(sorted({**st["parts"], **got}.items()))
    save_json(STORE, st)
    print(f"{len(got)} parts answered; usage {usage} (~${cost(usage, run_.get('model', MODEL)):.2f} at batch prices)")
    for p in problems:
        print("  " + p)
    if held:
        print(f"{len(held)} answers held for a reading (their corrections did not fit): python tools/classify.py held --batch {batch_id}")
    if again:                                             # (asking again costs: only for what a run left unanswered)
        print(f"answered in part, to ask again: python tools/classify.py run {'--only ' + only if only else '--force'} {' '.join(sorted(again))}")


def taken(qid, answer, want, lean=False, before=None, only=None):
    """an answer's entries for the store: the question's fields and each part's, the parts it labels of those asked
    (want); a lean one's routine and challenging those the store holds (before)"""
    out, answers = {}, {a["label"]: a for a in answer["parts"]}
    if not only:
        out[qid] = {"on_course": answer["on_course"], "course_note": answer["course_note"].strip(),
                    **({"dated": answer["dated"], "dated_note": answer["dated_note"].strip()} if DATES else {}),
                    **({"review_note": answer["review_note"].strip()} if "review_note" in answer else {})}
    for l in want:
        if l in answers:
            a = answers[l]
            kept = (before or {}).get(f"{qid}:{l}", {}) if lean else {}
            out[f"{qid}:{l}"] = {only: a[only]} if only else {f: (lambda v: v.strip() if isinstance(v, str) else v)(
                kept[f] if lean and f in LEAN_DROPS and f in kept else a.get(f, [])) for f in PART_FIELDS}
    return out


def corrected(qid, answer, want, force=False):
    """a corrections answer laid on the question's labels as they stand (its classification file's, with the reasons its
    latest answers hold): (an answer in the full form, every part every label; what did not fit: a part it does not have,
    one named twice, a code or a list the course has not, a dependence on a part not before it, on_course against the
    parts' topics as check.py holds it). force: what fits is taken, the rest left (a reading's decision)"""
    e, wrong = current(qid), []
    if e is None:
        return answer, ["no labels to correct: the question is not in its classification file"]
    topics, kind_codes, codes = vocabulary()
    valid = {"topic": set(topics), "kind": set(kind_codes), "skills": {t for t in topics if t.startswith("SKILLS.")},
             "relationships": set(codes), "material": set(MATERIAL) | {"none"}}
    parts = [{"label": p["label"], **{f: p[f] for f in LABELS if f in p}} for p in e["parts"] if p["label"] in want]
    by, seen = {p["label"]: p for p in parts}, set()
    for c in answer.get("changed", []):
        p = by.get(c.get("label"))
        if p is None or c["label"] in seen:
            wrong.append(f"part {c.get('label')!r} " + ("named twice" if p is not None else "not a part of the question")); continue
        seen.add(c["label"])
        for f, v in c.items():
            if f == "label" or v == KEEP or v == [KEEP]:
                continue
            if isinstance(v, list) and KEEP in v:
                wrong.append(f"{c['label']}.{f}: {KEEP!r} among other items {v}"); continue
            bad = (f in valid and (not set(v) <= valid[f] if isinstance(v, list) else v not in valid[f])) or \
                  (f == "depends_on" and not set(v) <= {q["label"] for q in parts[:parts.index(p)]})
            if bad:
                wrong.append(f"{c['label']}.{f}: {v!r} not one the course or the question has"); continue
            p[f] = v.strip() if isinstance(v, str) else v
    full = {**{k: v for k, v in answer.items() if k != "changed"}, "parts": parts}
    if not wrong:
        marks = {p["label"]: p["marks"] for p in e["parts"]}
        found = finding({**e, "on_course": full["on_course"], "parts": [{**q, "marks": marks[q["label"]]} for q in parts]})
        if found:
            wrong.append("on_course against the parts' topics: " + found)
    return full, ([] if force else wrong)


def held(args):
    """a corrections run's answers held for a reading: listed with the labels as they stand, the corrections and what did
    not fit; --accept takes what fits of each named (a reading's decision, the contradiction too), --drop leaves the labels
    as they stand; either way the answer leaves held, recorded under read"""
    st, index = store(), {e["id"]: e for e in catalogue()}
    accept, drop = set(args.accept or []), set(args.drop or [])
    unknown = (accept | drop) - {q for r in st["runs"] for q in r.get("held", {})}
    if unknown:
        sys.exit(f"not held: {' '.join(sorted(unknown))}")
    for r in [r for r in st["runs"] if r.get("held") and (not args.batch or r["batch"] == args.batch)]:
        for qid in list(r["held"]):
            h = r["held"][qid]
            if qid in accept | drop:
                if qid in accept:                         # (an unreadable answer has nothing to take: dropped)
                    if not isinstance(h["answer"], dict):
                        sys.exit(f"{qid}: its answer is unreadable, nothing to accept: --drop it")
                    want = [l for l, _ in units(index[qid])]
                    new = taken(qid, corrected(qid, h["answer"], want, force=True)[0], want, True, st["parts"])
                    r["answers"].update(new)
                    st["parts"].update(new)
                r.setdefault("read", {})[qid] = {**h, "decision": "accepted" if qid in accept else "dropped",
                                                 "when": time.strftime("%Y-%m-%d %H:%M")}
                del r["held"][qid]
                continue
            e = current(qid)
            print(f"\n{qid} (batch {r['batch']}): " + "; ".join(h["problems"]))
            print(f"  now: on_course {e.get('on_course')}; " + "; ".join(f"{p['label']}: {p.get('topic')}, {p.get('kind')}, depends_on {p.get('depends_on')}" for p in e["parts"]))
            a = h["answer"]
            if isinstance(a, dict):
                print(f"  answer: on_course {a.get('on_course')}: {a.get('course_note', '')[:200]}")
                for c in a.get("changed", []):
                    print("    " + c.get("label", "?") + ": " + ", ".join(f"{f} {v}" for f, v in c.items() if f != "label" and v not in (KEEP, [KEEP])))
                print(f"  why: {a.get('review_note', '')[:300]}")
            else:
                print(f"  answer (unreadable): {str(a)[:300]}")
        if not r["held"]:
            del r["held"]
    if accept or drop:
        for r in st["runs"]:
            if "answers" in r:
                r["answers"] = dict(sorted(r["answers"].items()))
        st["parts"] = dict(sorted(st["parts"].items()))
        save_json(STORE, st)
        print("recorded; merge to write the accepted into the classification files")


REPEAT = 0.9                        # a question's words (a set) this like another's, same type and marks: a repeat
SAMPLE = 0.05                       # of the questions left: a review's sample, to see what the rest would yield


def select(sample=SAMPLE):
    """the questions a review asks, the course's: those from an older series' papers (any folder
    but the current papers'), those not on the course ("partial", "no"), both copies of a repeat whose labels disagree
    (on_course or a part's topic), and a fixed share of the rest (the same each time: by each id's hash); never one
    labelled by hand (a question whose parts have no answers), nor one a review has asked (each question once: its
    answer, held or read) -> [(id, reason)]"""
    st, entries = store(), catalogue()
    reviewed = {q for r in st["runs"] if r.get("review") for k in ("answers", "held", "read") for q in r.get(k, {}) if ":" not in q}
    now = {e["id"]: current(e["id"]) for e in entries}
    answered = lambda e: all(f"{e['id']}:{l}" in st["parts"] for l, _ in units(e))
    words = {}
    for e in entries:
        paper, part, q = re.match(r"(.+)_p(\d+)_q(\d+)$", e["id"]).groups()
        x = next((x for x in load_paper_index(paper)["questions"] if x["part"] == int(part) and x["q"] == int(q)), {})
        words[e["id"]] = set(re.findall(r"[a-z0-9]+", x.get("text", "").lower()))
    labels = lambda qid: (now[qid].get("on_course"), tuple(p.get("topic") for p in now[qid]["parts"]))
    out = {}
    for e in entries:
        if not answered(e) or now[e["id"]] is None:
            continue
        if not e["id"].startswith("modern_"):
            out[e["id"]] = "older series"
        elif now[e["id"]].get("on_course", "yes") != "yes":
            out[e["id"]] = "not yes"
    ids = [e for e in entries if answered(e) and now[e["id"]] is not None]
    for i, a in enumerate(ids):                         # (repeats whose labels disagree: both copies)
        for b in ids[i + 1:]:
            wa, wb = words[a["id"]], words[b["id"]]
            if a["type"] != b["type"] or a["marks"] != b["marks"] or not wa or len(wa & wb) / len(wa | wb) < REPEAT:
                continue
            if labels(a["id"]) != labels(b["id"]):
                for e in (a, b):
                    out.setdefault(e["id"], "repeat, labels differ")
    for e in ids:
        if e["id"] not in out and int(hashlib.sha1(e["id"].encode()).hexdigest()[:8], 16) / 0xffffffff < sample:
            out[e["id"]] = "sample"
    return sorted((q, why) for q, why in out.items() if q not in reviewed)


def offcheck(batch=None):
    """a review's off-the-course calls against the whole specification (reference/course_spec.pdf, its support notes too):
    each question it answered partial or no, the rarer words of its note (one to three times in the specification) that
    the specification prints, where (key areas or only the support notes) -> [(id, on_course, note, [(word, where)])],
    the calls to read by hand"""
    import subprocess
    pdf = os.path.join(COURSE_DIR, "reference", "course_spec.pdf")
    if not os.path.exists(pdf):
        return []
    full = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True).stdout.lower()
    key_path = os.path.join(COURSE_DIR, "reference", "course_spec.txt")
    key = open(key_path).read().lower() if os.path.exists(key_path) else ""
    st = store()
    run_ = next((r for r in reversed(st["runs"]) if (batch is None and r.get("review") and r.get("answers")) or r.get("batch") == batch), None)
    if run_ is None:
        return []
    common = {"course", "current", "content", "specification", "question", "questions", "parts", "older", "which", "their",
              "these", "there", "where", "would", "about", "under", "named", "names", "listed", "lists", "candidate", "candidates"}
    out = []
    for qid in run_["questions"]:
        a = run_["answers"].get(qid, {})
        if a.get("on_course") not in ("partial", "no"):
            continue
        ws = {w for w in re.findall(r"[a-z][a-z-]{5,}", a.get("course_note", "").lower()) if w not in common}
        found = [(w, "key areas" if w in key else "support notes") for w in sorted(ws) if 1 <= full.count(w) <= 3]
        if found:
            out.append((qid, a["on_course"], a.get("course_note", ""), found))
    return out


def cost(usage, model=MODEL):
    """dollars at the model's batch prices: half its standard input and output prices (PRICES), 1-hour cache writes at
    twice the batch input price, cache reads half of $0.20 a million tokens"""
    inp, out = PRICES[model]
    return (usage.get("input_tokens", 0) * inp / 2 + usage.get("cache_creation_input_tokens", 0) * inp
            + usage.get("cache_read_input_tokens", 0) * 0.1 + usage.get("output_tokens", 0) * out / 2) / 1e6


# ---------- the classification files ----------

LABELS = [f for f in ["topic", "skills", "kind", "relationships", "depends_on", "given", "routine", "challenging"] if f not in DROPPED] + (["material"] if MATERIALS else [])


def merge():
    """the newest answers, and the maintainer's labels in review.json over them, into classification/<paper>.json: a
    question's type and marks and its parts' labels and marks stay as the file has them, and so does every field a
    question or a part lists in its "fixed" (a maintainer's edit); a repeat of a question kept elsewhere takes none"""
    st = store()
    answers, only = st["parts"], st.get("only", {})
    review = load_json(os.path.join(COURSE_DIR, "review.json"), {})
    verdicts = {f: {k: v["status"] == f for k, v in review.get(f, {}).items()} for f in ("routine", "challenging")}
    kept = {e["id"] for e in catalogue()}
    labelled, missing = 0, []
    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        entries = json.load(open(path))
        for e in entries:
            qid = question_id(paper, e["part"], e["q"])
            if qid not in kept:
                continue
            if qid in answers:                      # (a review's note stays in runs.json)
                e.update({k: v for k, v in answers[qid].items() if k not in e.get("fixed", []) and k != "review_note"})
            for p in e["parts"]:
                key = f"{qid}:{p['label']}"
                for f in DROPPED:                   # (a label the course leaves out, as answered before it did)
                    p.pop(f, None)
                if DROPPED & set(p.get("fixed", [])):
                    p["fixed"] = [f for f in p["fixed"] if f not in DROPPED]
                    if not p["fixed"]:
                        del p["fixed"]
                if key in answers:                  # (its fields of the time: a batch before a field's own has none)
                    p.update({f: answers[key][f] for f in LABELS if f in answers[key] and f not in p.get("fixed", [])})
                for f, values in only.items():      # (a field asked alone; a hand-labelled part takes it too)
                    if key in values and f not in p.get("fixed", []):
                        p[f] = values[key][f]
                if p.get("material") == "none":     # (no material: nothing to say)
                    del p["material"]
                if p.get("topic", "").startswith("SKILLS.") and p["topic"] not in p.get("skills", []):
                    p["skills"] = [p["topic"]] + p.get("skills", [])   # (a part with no content of its own: its skill as
                                                                        #  its topic and among its skills, fields.md)
                for f, v in verdicts.items():
                    if key in v:
                        p[f] = v[key]
            if qid in answers and all(f"{qid}:{p['label']}" in answers for p in e["parts"]):
                labelled += 1
            else:
                missing.append(qid)
        save_json(path, entries)
    print(f"{labelled} questions labelled; {len(missing)} kept questions without every answer"
          f"{': ' + ' '.join(missing[:10]) if missing else ''}")


def reports_say():
    """{key: (challenging, doubt or "")}: what the reports say of each part they name (doubt: why it is not settled)"""
    found = load_json(os.path.join(COURSE_DIR, "course_reports.json"), {})
    prose = {k: v for k, v in load_json(os.path.join(COURSE_DIR, "reports", "prose.json"), {}).items()
             if not k.startswith("_")}
    stats = item_stats()
    out = {key: (v["pct"] < HARD_PCT, "") for key, v in stats.items()}    # (measured: before any report's words)
    for key in sorted((set(found) | set(prose)) - set(stats)):
        rs, doubt = found.get(key, []), []
        hard = reported_hard(rs) if rs else prose[key]
        if any(r.get("broad") for r in rs):
            doubt.append("a heading over several parts")
        if rs and sum(r["band"] in ("some", "a few") for r in rs) * 2 == len(rs):
            doubt.append("its years split")
        if rs and key in prose and prose[key] != hard:
            doubt.append("the prose report says otherwise")
        out[key] = (hard, "; ".join(doubt))
    return out


def challenging(args):
    """the merged challenging labels against the reports (reports_say), set or listed (module docstring)"""
    if "challenging" in UNLABELLED:
        sys.exit(f"{COURSE} leaves challenging out (course.json \"unlabelled\")")
    found = load_json(os.path.join(COURSE_DIR, "course_reports.json"), {})
    said, mine = reports_say(), load_json(os.path.join(COURSE_DIR, "review.json"), {}).get("challenging", {})
    stats = item_stats()
    decide = {k: v == "yes" for k, v in (x.rsplit("=", 1) for x in args.set or [])}
    keep = set(args.keep or [])
    if set(decide) - set(said) or keep - set(said):
        sys.exit(f"not a part the reports name: {sorted((set(decide) | keep) - set(said))}")
    files, agree, settled, doubtful, by_hand, changed = {}, 0, [], [], [], set()
    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        files[path] = json.load(open(path))
        for e in files[path]:
            for p in e["parts"]:
                key = f"{question_id(paper, e['part'], e['q'])}:{p['label']}"
                if key not in said or "challenging" not in p:
                    continue
                hard, doubt = said[key]
                if key in decide or key in keep:
                    p["challenging"] = decide.get(key, p["challenging"])
                    p["fixed"] = sorted(set(p.get("fixed", [])) | {"challenging"})
                    changed.add(path)
                    continue
                if p.get("kind") == "open":                 # (an open-ended question: challenging, always, by
                    continue                                 #  every course's guidance; most gain a mark)
                if p["challenging"] == hard:
                    agree += 1
                elif key in mine or "challenging" in p.get("fixed", []) and not (args.stats and key in stats):
                    by_hand.append(key)                      # (--stats: a label set by hand from the reports' words
                                                             #  gives way to the measured statistics, never yours)
                elif doubt:
                    doubtful.append((key, p["challenging"], doubt))
                else:
                    settled.append((key, hard))
                    if args.apply:
                        p["challenging"] = hard
                        p["fixed"] = sorted(set(p.get("fixed", [])) | {"challenging"})
                        changed.add(path)
    for path in changed:
        save_json(path, files[path])
    n = agree + len(settled) + len(doubtful) + len(by_hand)
    word = lambda h: "challenging" if h else "not"
    print(f"challenging against the item statistics and the course reports: {agree}/{n} agree"
          + (f", {len(decide) + len(keep)} decided now" if decide or keep else ""))
    if settled:
        print(f"\n{'set' if args.apply else 'to set (--apply)'}: {len(settled)}, the statistics or the reports speaking of the part alone")
        for key, hard in settled:
            print(f"  {key}: {word(not hard)} -> {word(hard)}  [{_evidence(key, found)}]")
    if doubtful:
        print(f"\nto decide (--set KEY=yes|no, --keep KEY): {len(doubtful)}")
        for key, now, doubt in doubtful:
            print(f"  {key}: labelled {word(now)}; reports {word(said[key][0])} ({doubt})  [{_evidence(key, found)}]")
    if by_hand:
        print(f"\nlabelled by hand against them: {len(by_hand)} ({', '.join(by_hand[:8])}{', …' if len(by_hand) > 8 else ''})")


def _evidence(key, found):
    prose = load_json(os.path.join(COURSE_DIR, "reports", "prose.json"), {})
    stats = item_stats()
    out = [f"{stats[key]['pct']:g}% {stats[key]['year']}"] if key in stats else []
    out += [f"{r['band']} {r['year']}{' (heading over more)' if r.get('broad') else ''}" for r in found.get(key, [])]
    if key in prose:
        out.append(f"prose: {'challenging' if prose[key] else 'not'}")
    return ", ".join(out)


# ---------- the free checks ----------

GREEK = {"alpha": "α", "beta": "β", "gamma": "γ", "Delta": "Δ", "delta": "δ", "epsilon": "ε", "theta": "θ",
         "lambda": "λ", "mu": "μ", "pi": "π", "rho": "ρ", "sigma": "σ", "phi": "φ", "omega": "ω", "Omega": "Ω"}


def _plain(text):
    """LaTeX and words as one comparable string: Greek letters as characters, \\dfrac as \\frac, no \\left/\\right,
    \\text{…} as its words, decimal points as ".", no braces, spaces or alignment marks"""
    text = re.sub(r"\\(" + "|".join(GREEK) + r")(?![A-Za-z])", lambda m: GREEK[m.group(1)], text)
    text = text.replace("\\dfrac", "\\frac").replace("\\left", "").replace("\\right", "").replace("′", "'")
    text = text.replace("\\times", "×").replace("−", "-").replace("\\\\", "").replace("&", "")
    text = re.sub(r"\\(?:mathit|mathrm|text|textit)\{([^{}]*)\}", r"\1", text)
    text = re.sub(r"\{\\cdot\}|[·∙⋅]|\\cdot", ".", text)
    return re.sub(r"[{}\s]|\\(?= )", "", re.sub(VS, "", text))


def _finder(tex):
    """what finds a relationship in marking instructions: its first equation, before any "or", spacing or "+ ..." """
    text = re.split(r"\\text\{|\\quad|\+\.\.\.|\+\\dots", tex)[0]
    return _plain("=".join(text.split("=")[:2]))


MAIN = re.compile(r"Alternative|OR|Accept")             # (marking instructions: the main method comes first)


def marking(q, label):
    """a part's marking instructions as one string (LaTeX and words)"""
    out = []

    def walk(objs):
        for o in objs:
            for para in o.get("paras", []):
                out.extend(r.get("tex") or r.get("s") or " " for r in para["runs"])
            walk(o.get("children", []))
            for cell in o.get("cells", []):
                walk(cell["children"])
    walk(q.get("ms", {}).get(label, {}).get("objects", []))
    return _plain("".join(out))


def _numbers(text):
    """the numbers in a plain string, each as a float's text (4·0 and 4 alike); the sign of a power (10⁻⁴) dropped"""
    return {str(float(n)) for n in re.findall(r"\d+(?:\.\d+)?", text)}


def given_in(given, sources):
    """a given carries a value from the answers it comes from: one of its numbers is in them (a given with no
    number, a conclusion or a graph, cannot be checked so)"""
    return bool(_numbers(_plain(given)) & _numbers(sources))


def checks(answers, index, label=""):
    """the free checks on a set of answers: relationships in the marking instructions, given values in the answers
    they come from, depends_on pointing backwards"""
    tex = {k: f for k, v in taxonomy.relationships().items()     # (none for a row that starts in words: AH
           if "tex" in v and (f := _finder(v["tex"]))}             # Mathematics' rotation matrix)
    tagged = found = untagged = given = given_found = backwards = depends = 0
    for e in index.values():
        if e["type"] == "mcq" or not any("relationships" in answers.get(f"{e['id']}:{l}", {}) for l, _ in units(e)):
            continue
        q = load_question(e["id"])
        order = [l for l, _ in units(e)]
        for i, (l, _) in enumerate(units(e)):
            a = answers.get(f"{e['id']}:{l}")
            if not a or "relationships" not in a:
                continue
            ms = marking(q, l)
            main = MAIN.split(ms)[0]
            for code, t in tex.items():
                if code in a["relationships"]:
                    tagged += 1
                    found += t in ms
                elif t in main:
                    untagged += 1
            for d in a["depends_on"]:
                depends += 1
                backwards += d in order[:i]
            if a["given"] and a["depends_on"]:
                given += 1
                given_found += given_in(a["given"], "".join(marking(q, d) for d in a["depends_on"]))
    print(f"  {label}: relationships tagged and written in the marking instructions {found}/{tagged}, written there but "
          f"not tagged {untagged}; depends_on on an earlier part {backwards}/{depends}; given's value in the answer it "
          f"comes from {given_found}/{given}")


# ---------- what the answers say ----------

def report(args):
    index = catalogue()
    st = {k: {f: v for f, v in a.items() if f not in DROPPED} for k, a in store()["parts"].items()}   # (labels the
                                                    # course leaves out, as answered before it did, unreported)
    papers = args.papers or sorted({e["source"]["paper"] for e in index if any(f"{e['id']}:{l}" in st for l, _ in units(e))})
    for paper in papers:
        es = [e for e in index if e["source"]["paper"] == paper]
        done = [(e, l, m) for e in es for l, m in units(e) if f"{e['id']}:{l}" in st]
        if not done:
            continue
        total = sum(m for _, _, m in done)
        whole = len(done) == sum(len(units(e)) for e in es)
        shown = []
        if "routine" not in UNLABELLED:
            non = sum(m for e, l, m in done if not st[f"{e['id']}:{l}"]["routine"])
            unsure = sum(1 for e, l, _ in done if not st[e["id"] + ":" + l]["sure"])
            shown.append(f"{non}/{total} marks non-routine ({non / total:.0%}); {unsure} unsure")
        if "challenging" not in UNLABELLED:
            hard = sum(1 for e, l, _ in done if st[e["id"] + ":" + l].get("challenging"))
            shown.append(f"{hard}/{len(done)} parts challenging ({hard / len(done):.0%})")
        print(f"{paper}: {len(done)} parts{'' if whole else ' (not the whole paper)'}" + (", " + "; ".join(shown) if shown else ""))
    review = load_json(os.path.join(COURSE_DIR, "review.json"), {})
    wrong = sorted((k[:-len(":labels")], v.get("note", "")) for k, v in review.get("question", {}).items()
                   if k.endswith(":labels") and v["status"] == "wrong")
    if wrong:
        print(f"\nlabels judged wrong on the review page ({len(wrong)}; fix them in the classification files):")
        for qid, note in wrong:
            print(f"  {qid}: {note}")
    if "routine" not in UNLABELLED:
        verdicts = review.get("routine", {})
        mine = [(k, v["status"] == "routine", st[k]) for k, v in sorted(verdicts.items()) if k in st]
        print(f"\nthe maintainer's labels: {sum(1 for _, v, a in mine if a['routine'] == v)}/{len(mine)} agree")
        for k, v, a in mine:
            if a["routine"] != v:
                print(f"  {k}: yours {'routine' if v else 'non-routine'}; answer {'routine' if a['routine'] else 'non-routine'}"
                      f"{'' if a['sure'] else ' (unsure)'}: {a['why']}")
        said = [(k, v, st[k]) for k, v in STATED.items() if k in st]
        agree = sum(1 for _, v, a in said if a["routine"] == v)
        print(f"\nthe course reports' statements: {agree}/{len(said)} agree")
        for k, v, a in said:
            if a["routine"] != v:
                print(f"  {k}: report says {'routine' if v else 'non-routine'}; answer {'routine' if a['routine'] else 'non-routine'}"
                      f"{'' if a['sure'] else ' (unsure)'}: {a['why']}")
    found = load_json(os.path.join(COURSE_DIR, "course_reports.json"), {})
    pairs = [(k, reported_hard(found[k]), a) for k, a in st.items() if k in found and "challenging" in a]
    if pairs:
        both = sum(1 for _, h, a in pairs if h and a["challenging"])
        said_hard, called_hard = sum(1 for _, h, _ in pairs if h), sum(1 for _, _, a in pairs if a["challenging"])
        agree = sum(1 for _, h, a in pairs if h == a["challenging"])
        print(f"\nchallenging, against the course reports' results ({len(pairs)} parts): {agree}/{len(pairs)} agree "
              f"({agree / len(pairs):.0%}); of the {said_hard} the reports find challenging, {both} labelled so; of the "
              f"{called_hard} labelled challenging, {both} are")
        for k, h, a in pairs:
            if h != a["challenging"]:
                results = ", ".join(r["band"] + " " + str(r["year"]) for r in found[k])
                print(f"  {k}: reports {results}; answer {'challenging' if a['challenging'] else 'not'}"
                      f"{'' if a['challenging_sure'] else ' (unsure)'}: {a['challenging_why']}")
    stats = item_stats()
    pairs = [(k, stats[k]["pct"], a) for k, a in st.items() if k in stats and "challenging" in a and a.get("kind") != "open"]
    if pairs:
        agree = sum(1 for _, pct, a in pairs if (pct < HARD_PCT) == a["challenging"])
        print(f"\nchallenging, against the item statistics ({len(pairs)} parts, open-ended aside): {agree}/{len(pairs)} "
              f"agree ({agree / len(pairs):.0%}); {sum(1 for _, pct, _ in pairs if pct < HARD_PCT)} under {HARD_PCT:g}%, "
              f"{sum(1 for _, _, a in pairs if a['challenging'])} labelled challenging")
    prose = {k: v for k, v in load_json(os.path.join(COURSE_DIR, "reports", "prose.json"), {}).items()
             if not k.startswith("_") and k in st and "challenging" in st[k]}
    if prose:
        agree = sum(1 for k, v in prose.items() if st[k]["challenging"] == v)
        print(f"\nchallenging, against the prose reports read by hand ({len(prose)} parts): {agree}/{len(prose)} agree")
        for k, v in prose.items():
            if st[k]["challenging"] != v:
                print(f"  {k}: report {'challenging' if v else 'not'}; answer "
                      f"{'challenging' if st[k]['challenging'] else 'not'}: {st[k]['challenging_why']}")
    print()
    checks({k: v for k, v in st.items() if "topic" in v}, {e["id"]: e for e in index}, "free checks")



def shares(answers, index):
    """{paper: (non-routine marks, marks)} over the papers a run answered whole"""
    out = {}
    for paper in sorted({e["source"]["paper"] for e in index}):
        us = [(f"{e['id']}:{l}", m) for e in index if e["source"]["paper"] == paper for l, m in units(e)]
        if all(k in answers for k, _ in us):
            out[paper] = (sum(m for k, m in us if not answers[k]["routine"]), sum(m for _, m in us))
    return out


def run_name(r):
    """a run as the comparison and the review page name it: when, effort, and its images if it sent them"""
    return f"{r['when']}, {r['effort']}{', with images' if r.get('variant') == 'images' else ''}"


def compare(args):
    """two runs' answers side by side: how often they agree, each one's paper shares, the course reports' statements
    and cost, then every part they label differently with both reasons"""
    if "routine" in UNLABELLED:
        sys.exit(f"{COURSE} leaves routine out (course.json \"unlabelled\"): nothing to compare")
    index = catalogue()
    runs = {r["batch"]: r for r in store()["runs"] if r.get("answers") and not r.get("only")}
    a, b = [runs[x] for x in args.batches] if args.batches else list(runs.values())[-2:]
    both = sorted(k for k in set(a["answers"]) & set(b["answers"]) if ":" in k)        # (parts; a question's own: no colon)
    same = [k for k in both if a["answers"][k]["routine"] == b["answers"][k]["routine"]]
    mcq = {e["id"] for e in index if e["type"] == "mcq"}
    print(f"{run_name(a)} and {run_name(b)}: {len(same)}/{len(both)} parts labelled alike "
          f"(multiple choice {sum(1 for k in same if k.split(':')[0] in mcq)}/{sum(1 for k in both if k.split(':')[0] in mcq)})")
    hard = [k for k in both if "challenging" in a["answers"][k] and "challenging" in b["answers"][k]]
    print(f"  challenging labelled alike on {sum(1 for k in hard if a['answers'][k]['challenging'] == b['answers'][k]['challenging'])}"
          f"/{len(hard)} parts")
    mine = load_json(os.path.join(COURSE_DIR, "review.json"), {}).get("routine", {})
    found = load_json(os.path.join(COURSE_DIR, "course_reports.json"), {})
    for r in (a, b):
        ans = r["answers"]
        said = [k for k in STATED if k in ans]
        yours = [k for k in mine if k in ans]
        rep_ = [k for k in ans if k in found and "challenging" in ans[k]]
        sh = ", ".join(f"{p} {n}/{t} ({n / t:.0%})" for p, (n, t) in shares(ans, index).items())
        print(f"  {run_name(r)}: non-routine marks {sh}; your labels {sum(1 for k in yours if (mine[k]['status'] == 'routine') == ans[k]['routine'])}"
              f"/{len(yours)}; reports' statements {sum(1 for k in said if ans[k]['routine'] == STATED[k])}/{len(said)}; "
              f"challenging as the reports {sum(1 for k in rep_ if reported_hard(found[k]) == ans[k]['challenging'])}/{len(rep_)}; "
              f"unsure {sum(1 for k, v in ans.items() if ':' in k and not v['sure'])}; ~${cost(r.get('usage', {}), r.get('model', MODEL)):.2f} "
              f"(output {r.get('usage', {}).get('output_tokens', 0)} tokens)")
    print()
    mark = lambda v: ("routine" if v["routine"] else "NON-ROUTINE") + ("" if v["sure"] else " (unsure)")
    hmark = lambda v: ("challenging" if v["challenging"] else "not") + ("" if v["challenging_sure"] else " (unsure)")
    for k in both:
        x, y = a["answers"][k], b["answers"][k]
        if x["routine"] != y["routine"]:
            stated = f"  [report: {'routine' if STATED[k] else 'non-routine'}]" if k in STATED else ""
            print(f"{k} routine{stated}\n  {run_name(a)}: {mark(x)}: {x['why']}\n  {run_name(b)}: {mark(y)}: {y['why']}")
    for k in hard:
        x, y = a["answers"][k], b["answers"][k]
        if x["challenging"] != y["challenging"]:
            result = f"  [reports: {', '.join(r['band'] + ' ' + str(r['year']) for r in found[k])}]" if k in found else ""
            print(f"{k} challenging{result}\n  {run_name(a)}: {hmark(x)}: {x['challenging_why']}\n  {run_name(b)}: {hmark(y)}: {y['challenging_why']}")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("ids", nargs="*")
    r.add_argument("--papers", nargs="*")
    r.add_argument("--all", action="store_true")
    r.add_argument("--dry", action="store_true")
    r.add_argument("--effort", default=EFFORT, choices=["low", "medium", "high", "xhigh", "max"])
    r.add_argument("--force", action="store_true")
    r.add_argument("--review", action="store_true", help="each question with its current labels and what check.py finds wrong, to keep or correct")
    r.add_argument("--lean", action="store_true", help="a review leaving routine and challenging as they stand (neither shown nor asked)")
    r.add_argument("--corrections", action="store_true", help="a lean review answered by the parts it changes alone; one that does not fit is held")
    r.add_argument("--only", choices=["material"], help="this one field alone, kept apart from the paid labels")
    r.add_argument("--wait", type=int, default=3600)
    c = sub.add_parser("collect")
    c.add_argument("batch")
    c.add_argument("--wait", type=int, default=3600)
    p = sub.add_parser("report")
    p.add_argument("--papers", nargs="*")
    m = sub.add_parser("compare")
    m.add_argument("batches", nargs="*")
    sub.add_parser("merge")
    h = sub.add_parser("challenging")
    h.add_argument("--apply", action="store_true")
    h.add_argument("--stats", action="store_true", help="labels set by hand from the reports give way to the item statistics")
    h.add_argument("--set", nargs="*")
    h.add_argument("--keep", nargs="*")
    sel = sub.add_parser("select", help="the questions a review asks: older series, not on the course, repeats that disagree, a sample")
    sel.add_argument("--sample", type=float, default=SAMPLE)
    off = sub.add_parser("offcheck", help="a review's off-the-course calls whose words the whole specification prints")
    off.add_argument("--batch")
    hd = sub.add_parser("held", help="a corrections run's answers held for a reading: list, --accept or --drop them")
    hd.add_argument("--batch")
    hd.add_argument("--accept", nargs="*")
    hd.add_argument("--drop", nargs="*")
    args = ap.parse_args()
    if args.cmd == "run":
        run(args)
    elif args.cmd == "collect":
        collect(args.batch, args.wait)
    elif args.cmd == "compare":
        compare(args)
    elif args.cmd == "merge":
        merge()
    elif args.cmd == "challenging":
        challenging(args)
    elif args.cmd == "select":
        got = select(args.sample)
        for qid, why in got:
            print(qid, why)
        counts = {}
        for _, why in got:
            counts[why] = counts.get(why, 0) + 1
        print(f"# {len(got)} of {len(catalogue())}: {counts}", file=sys.stderr)
    elif args.cmd == "held":
        held(args)
    elif args.cmd == "offcheck":
        for qid, on, note, found in offcheck(args.batch):
            print(f"{qid} ({on}): {', '.join(f'{w} [{where}]' for w, where in found)}\n    {note}")
    else:
        report(args)


if __name__ == "__main__":
    main()
