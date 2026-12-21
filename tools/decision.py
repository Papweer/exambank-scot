"""Gemini Decision 2's labels for a course's questions (docs/courses/decision.md).

The prompt is assembled from taxonomy.md, shared/classification/kinds/<family>.md and fields.md, with any capital-headed
section in courses/<course>/decision.md overriding its generated counterpart (a complete decision.md still works as is).
Answers, samples and reports live in courses/<course>/classification/decision/.

  COURSE=<course> .venv/bin/python tools/decision.py prompt [--out FILE] [--no-topic]
  … decision.py sample [--per-paper N] [--old-off N] [--old-on N] [--seed S]
  … decision.py sample --fresh N [--seed S]
  … decision.py add ID…
  … decision.py show ID… [--prompt F] [--no-topic]
  … decision.py run NAME [--all] [--unlabelled] [--batch N] [--prompt F] [--only ID…] [--paid] [--per-minute T] [--no-pass2] [--no-topic]
  … decision.py report NAME [--against OTHER] [--challenging-threshold T]
  … decision.py escalate NAME [--out FILE] [--challenging-threshold T]
  … decision.py diff NAME [--challenging-threshold T]
  … decision.py apply NAME [--write] [--challenging-threshold T]

Pass 1 asks each part's main topic (choice), its SKILLS.* topics (yes/no), a secondary-topic gate (yes/no), kind
(choice), depends_on (yes/no), existing given (yes/no), material (choice, where configured), older wording (yes/no,
where the prompt defines it), challenging (yes/no, where labelled), and dated (yes/no per question, where configured).
Pass 2 automatically asks per-topic yes/no only for parts whose secondary-topic gate reaches EXTRA_GATE or whose
main-topic probability falls below TOPIC_SPLIT_GATE (on Modern Languages, only extra_p >= LANGUAGES_EXTRA_GATE).
OFF.* topics are always asked whenever the course has them.
Relationships and routine stay as the recorded model answers made them.
"""
import argparse, glob, hashlib, json, os, random, re, sys, time
from collections import Counter
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (COURSE, COURSE_DIR, CLASSIFICATION_DIR, CONFIG, SHARED_DIR,
                    load_json, save_json, catalogue, load_question, question_id)
import classify, gemini, taxonomy

PROMPT = os.path.join(COURSE_DIR, "decision.md")
OUT = os.path.join(CLASSIFICATION_DIR, "decision")
SAMPLE = os.path.join(OUT, "sample.json")
UNLABELLED = set(CONFIG.get("unlabelled", []))
MATERIALS = classify.MATERIALS
DATES = classify.DATES
REPORTED = tuple(p + "_" for p in CONFIG.get("reports_by_part", []))
MODEL = "gemini-decision-2"
MOST_ASKED = 1000       # questions in one request: the API refuses more
FREE_MAX_TOKENS = 44000 # estimated input token cap per free-tier request (under 50k/min limit)
CHARS_PER_TOKEN = 3.6   # conservative character-to-token ratio covering prose, code and LaTeX
TOKENS_PER_ASK = 30     # per-ask API overhead on top of input and question JSON text
EXTRA_GATE = 0.10       # secondary-topic gate threshold triggering Pass 2
LANGUAGES_EXTRA_GATE = 0.20 # languages Pass 2 gate (skips TOPIC_SPLIT_GATE)
TEXT_TOPIC_CONFIDENCE = 0.50 # languages text-level topic share below which escalate flags low_confidence
TOPIC_SPLIT_GATE = 0.85 # main-topic probability below which Pass 2 also checks secondary topics
CHALLENGING_THRESHOLD = float(CONFIG.get("challenging_threshold", 0.5))
SCHEMA_VERSION = 3

MATERIAL_NAMES = {
    "uses": "Marks require the material",
    "helps": "Material helps earn marks",
    "context": "Material only sets the scene",
    "none": "No material",
}


# ---------- the sample ----------

def labelled():
    """{id: classification entry} of every labelled question the site lists"""
    out = {}
    for e in catalogue():
        cur = classify.current(e["id"])
        if cur and cur.get("parts") and all(p.get("topic") for p in cur["parts"]):
            out[e["id"]] = cur
    return out


def evidence():
    """{part key: challenging} where the statistics or the reports settle it: classify.reports_say, less the parts a
    report heading covers with others"""
    return {k: hard for k, (hard, doubt) in classify.reports_say().items() if "heading" not in doubt}


def sample(args):
    cur, ev = labelled(), evidence()
    have = load_json(SAMPLE, {"first": [], "fresh": []})
    taken = set(have["first"]) | set(have["fresh"])
    if not args.fresh and have["first"]:
        sys.exit(f"{SAMPLE} has a first sample: add to it (add), or take fresh questions (--fresh N)")
    pick, ids = random.Random(args.seed), []
    if cur and REPORTED:
        for paper in REPORTED:
            qs = sorted(q for q, e in cur.items() if q.startswith(paper) and q not in taken
                        and any(f"{q}:{p['label']}" in ev for p in e["parts"]))
            for part in sorted({re.search(r"_p\d+_", q).group() for q in qs}):
                these = [q for q in qs if part in q]
                ids += pick.sample(these, min(args.fresh or args.per_paper, len(these)))
        if not args.fresh:
            old = sorted(q for q in cur if not q.startswith(REPORTED))
            off = [q for q in old if cur[q].get("on_course") in ("no", "partial")]
            on = [q for q in old if cur[q].get("on_course") == "yes"]
            ids += pick.sample(off, min(args.old_off, len(off))) + pick.sample(on, min(args.old_on, len(on)))
    else:                                               # (unclassified course or one with no part-by-part reports)
        pool = sorted(e["id"] for e in catalogue() if e["id"] not in taken)
        by_paper = {}
        for qid in pool:
            by_paper.setdefault(qid.rsplit("_q", 1)[0], []).append(qid)
        for qs in by_paper.values():
            ids += pick.sample(qs, min(args.fresh or args.per_paper, len(qs)))
    have["fresh" if args.fresh else "first"] += sorted(ids)
    os.makedirs(OUT, exist_ok=True)
    save_json(SAMPLE, have)
    print(f"{len(ids)} questions into {SAMPLE}")


def add(args):
    known = {e["id"] for e in catalogue()}
    bad = [q for q in args.ids if q not in known]
    if bad:
        sys.exit(f"not a kept question: {' '.join(bad)}")
    have = load_json(SAMPLE, {"first": [], "fresh": []})
    have["first"] = sorted(set(have["first"]) | set(args.ids))
    os.makedirs(OUT, exist_ok=True)
    save_json(SAMPLE, have)


# ---------- the prompt ----------

_HEAD_RE = re.compile(r"^([A-Z][A-Z ,]+)\n\n(.*?)(?=\n[A-Z][A-Z ,]+(?:\n|\Z)|\Z)", re.S | re.M)


def parse_sections(text):
    """ordered {HEADING: body} from a prompt file, plus any text before the first heading"""
    first = _HEAD_RE.search(text)
    preamble = text[:first.start()].strip() if first else text.strip()
    sections = {}
    for m in _HEAD_RE.finditer(text):
        sections[m.group(1).strip()] = m.group(2).strip()
    return preamble, sections


def section(text, head, required=True):
    """a prompt section's body: from its capital heading to the next one"""
    m = re.search(rf"^{re.escape(head)}\n\n(.*?)(?=\n[A-Z][A-Z ,]+(?:\n|\Z)|\Z)", text, re.S | re.M)
    if not m:
        if required:
            sys.exit(f"prompt has no {head} section")
        return None
    return m.group(1).strip()


def _collapse_bullets(text):
    """join wrapped markdown bullets '- `code` — ...' into one '- `code`: ...' line each"""
    out, cur = [], None
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.match(r"^- `([^`]+)`\s*[—:-]\s*(.*)$", line)
        if m:
            if cur:
                out.append(cur)
            cur = f"- `{m.group(1)}`: {m.group(2).strip()}"
        elif cur and not line.startswith("#"):
            cur += " " + line
    if cur:
        out.append(cur)
    return out


def _trailing_paren_split(rest):
    """split 'Name (detail)' into (Name, detail) only when the first '(' matches the final ')'"""
    if not rest.endswith(")") or "(" not in rest:
        return None
    start = rest.index("(")
    depth = 0
    for i in range(start, len(rest)):
        depth += (rest[i] == "(") - (rest[i] == ")")
        if depth == 0:
            return (rest[:start].strip(), rest[start + 1:-1].strip()) if i == len(rest) - 1 and start else None
    return None


def _is_bare_off(entries):
    """true when the course has only one series and its only OFF.* entry is a bare catch-all OFF.other"""
    if len(CONFIG.get("series", [])) > 1:
        return False
    offs = [(c, r) for c, r in entries if c.startswith("OFF.")]
    return len(offs) == 1 and offs[0][0] == "OFF.other" and len(offs[0][1]) < 80


def _topic_list_from_taxonomy():
    """build TOPIC LIST lines from courses/<course>/taxonomy.md"""
    vocab = open(os.path.join(COURSE_DIR, "taxonomy.md")).read()
    entries = []
    for raw in classify.section(vocab, "Topics").splitlines():
        m = re.match(r"^- `([A-Z]+\.[a-z_]+)`\s*—\s*(.+)$", raw.strip())
        if m:
            entries.append((m.group(1), m.group(2).strip()))
    drop_off = _is_bare_off(entries)
    lines = []
    for code, rest in entries:
        if drop_off and code == "OFF.other":
            continue
        pm = _trailing_paren_split(rest)
        if pm:
            name, detail = pm[0].rstrip("."), pm[1].rstrip(".")
            lines.append(f"- `{code}`: {name}. {detail}.")
        elif ": " in rest and len(rest.split(": ", 1)[1]) > 40:
            name, detail = rest.split(": ", 1)
            lines.append(f"- `{code}`: {name.strip().rstrip('.')}. {detail.strip().rstrip('.')}.")
        else:
            lines.append(f"- `{code}`: {rest.rstrip('.')}.")
    return "\n".join(lines)


def _kinds_from_family():
    """build KIND OF TASK section from shared/classification/kinds/<family>.md"""
    _, text = taxonomy.kinds()
    intro = text.split("\n- `", 1)[0].strip()
    bullets = _collapse_bullets(text)
    return (intro + "\n\n" if intro else "") + "\n".join(bullets)


def _field_section(heading):
    text = open(os.path.join(SHARED_DIR, "classification", "fields.md")).read()
    return classify.section(text, heading)


_YEAR_RE = re.compile(r"\b20[0-2]\d\b")
_REPORT_META_RE = re.compile(r"\bcourse_reports\.json\b|\btools/reports\.py\b|\bdefine \"most\"|\bInternet Archive\b")


def _strip_year_parens(text):
    """drop top-level (...) spans that cite a report year (e.g. '(2022 Q7(a): few; 2023 Q10(a))'), handling nested
    part-label parentheses cleanly"""
    out, i, n = [], 0, len(text)
    while i < n:
        if text[i] == "(":
            depth, j = 1, i + 1
            while j < n and depth:
                depth += (text[j] == "(") - (text[j] == ")")
                j += 1
            if depth == 0 and _YEAR_RE.search(text[i:j]):
                if out and out[-1] == " ":
                    out.pop()
                i = j
                continue
        out.append(text[i])
        i += 1
    return "".join(out)


def _challenging_from_taxonomy(vocab):
    """clean taxonomy.md's Challenging section for Decision 2: principles lead, drop report meta-paragraphs and
    parenthetical exam citations so question IDs never leak into the prompt"""
    body = classify.section(vocab, "Challenging")
    if not body:
        return None
    kept = []
    for para in body.split("\n\n"):
        if _REPORT_META_RE.search(para) and not para.lstrip().startswith(("-", "Not challenging", "Challenging", "Most candidates", "Only some")):
            continue
        cleaned = _strip_year_parens(para)
        cleaned = re.sub(r"\s*\(\s*`(?:true|false)`\s*\)", "", cleaned)
        cleaned = re.sub(r" +([,.;:])", r"\1", cleaned)
        cleaned = re.sub(r"(\n) (?![ -])", r"\1", cleaned)
        cleaned = re.sub(r" {2,}", " ", cleaned).strip()
        if cleaned:
            kept.append(cleaned)
    lead = (
        "A part is challenging when fewer than half of a typical year's candidates would gain its marks: the course "
        "reports' 'some' or 'a few' candidates. Judge from the task and the traps its marks turn on, not from length "
        "or an unusual setting. Challenging is separate from routine. Standard practised tasks stay not challenging."
    )
    return lead + ("\n\n" + "\n\n".join(kept) if kept else "")


def _taxonomy_intro_notes(vocab):
    """split course-specific intro prose before the topic list in taxonomy.md's ## Topics into (topics, kinds, dated)
    guidance paragraphs, stripping inline exam-question citations"""
    body = classify.section(vocab, "Topics")
    if not body:
        return [], [], []
    intro = re.split(r"(?:^|\n)(?:### |- `[A-Z]+\.)", body, maxsplit=1)[0].strip()
    if not intro:
        return [], [], []
    t_notes, k_notes, d_notes = [], [], []
    for para in re.split(r"\n\s*\n", intro):
        cleaned = re.sub(r",?\s*\b20[0-2]\d\s+Q\d+(?:\([a-z0-9]+\))*", "", para.strip())
        cleaned = re.sub(r" +([,.;:])", r"\1", cleaned)
        cleaned = re.sub(r" {2,}", " ", cleaned).strip()
        if not cleaned:
            continue
        if re.match(r"^(Kinds in this course|In (?:National 5|Higher|Advanced Higher):)", cleaned):
            k_notes.append(cleaned)
        elif re.match(r"^(?:A question is dated|Whether a question is dated)", cleaned):
            d_notes.append(cleaned)
        else:
            t_notes.append(cleaned)
    return t_notes, k_notes, d_notes


def assemble_prompt(path=None, no_topic=False):
    """assemble a Decision 2 prompt from taxonomy.md and shared/classification/, with any section in
    courses/<course>/decision.md (or --prompt) overriding its generated counterpart. With no_topic=True,
    omit TOPICS and TOPIC LIST so Pass 1 skips topic, skill and secondary-topic asks."""
    override_path = path or (PROMPT if os.path.exists(PROMPT) else None)
    preamble, overrides = parse_sections(open(override_path).read()) if override_path else ("", {})
    if path:                                            # (--prompt: use the given file verbatim)
        return open(path).read()

    name = CONFIG["name"]
    vocab = open(os.path.join(COURSE_DIR, "taxonomy.md")).read()
    topic_list = "" if no_topic else _topic_list_from_taxonomy()
    has_skills = (not no_topic) and any(t.startswith("SKILLS.") for t in taxonomy.load()["topics"])
    has_off = "- `OFF." in topic_list
    t_notes, k_notes, d_notes = _taxonomy_intro_notes(vocab)

    intro = preamble or (
        f"You label questions from SQA {name} exam papers (now set by Qualifications Scotland) for a question bank. "
        f"Teachers use the labels to build papers, and pupils use them to practise. Judge each label as an experienced "
        f"{name} teacher and marker would: one who knows the current course, its past papers and the course reports."
    )
    topics_body = "" if no_topic else (
        "A part's main topic is the topic from TOPIC LIST that its marks primarily test. Most parts need one topic. "
        "A part needs a second content topic besides its main topic only when a pupil who has learned every other "
        "topic of the course, but not that second topic, couldn't gain all its marks. Earlier levels of the same "
        "subject and tools taught inside the main topic add no extra topic."
        + ("\n\nA part needs a `SKILLS` topic when a mark specifically tests that skill. A part whose marks test only "
           "a skill, with no content of its own, takes that skill as its main topic." if has_skills else "")
        + ("\n\nThe `OFF` topics are content the current course no longer teaches. A part takes an `OFF` topic when "
           "its marks test that dropped content itself, whatever the paper's age." if has_off else "")
        + ("\n\n" + "\n\n".join(t_notes) if t_notes else "")
    )
    kinds_body = _kinds_from_family() + ("\n\n" + "\n\n".join(k_notes) if k_notes else "")
    defaults = [
        ("HOW THE QUESTION IS GIVEN",
         "The question follows these definitions, as its paper prints it in plain text: its paper and series at the "
         "top, then the stem, then each part with its label and marks. Formulas are LaTeX between $ signs, a diagram "
         "or photograph is shown by its labels in [brackets], a table row by row, and multiple-choice options by their "
         "letters. The marking instructions follow, part by part: the expected answer, the working that earns each "
         "mark and what else is accepted. Read them to see what each part really needs.\n\n"
         "A marked part is what the marking instructions give marks to. A multiple-choice question, or a written "
         "question not split into parts, is one marked part. Judge each marked part on its own, given what the parts "
         "before it have set up."),
    ]
    if not no_topic:
        defaults += [("TOPICS", topics_body), ("TOPIC LIST", topic_list)]
    defaults += [
        ("KIND OF TASK", kinds_body),
        ("DEPENDS ON",
         "A part depends on an earlier part when it can't be answered or understood without it: it uses that part's "
         "result (a value or conclusion that part asked the candidate to find, or a 'show that' value), or asks about "
         "that part's working or answer. A part doesn't depend on one it only shares the stem or sources with.\n\n"
         "When a paper leaves out the parts a part depends on, it prints a sentence in their place: the given. The "
         "given states each result the part needs, with the value from the marking instructions' answer to that part "
         "and its unit. A part that needs the candidate's own graph, drawing or open choice has no given."),
    ]
    if MATERIALS:
        defaults.append(("MATERIAL", _field_section("Material")))
    if DATES:
        dated_body = _field_section("Dated") + ("\n\n" + "\n\n".join(d_notes) if d_notes else "")
        defaults.append(("DATED", dated_body))
    if "challenging" not in UNLABELLED:
        ch_body = _challenging_from_taxonomy(vocab)
        if ch_body:
            defaults.append(("CHALLENGING", ch_body))

    parts = [intro]
    emitted = set()
    for head, body in defaults:
        val = overrides.get(head, body)
        if val:
            parts.append(f"{head}\n\n{val}")
            emitted.add(head)
    skip_heads = set()
    if no_topic:
        skip_heads |= {"TOPICS", "TOPIC LIST"}
    if "challenging" in UNLABELLED:
        skip_heads.add("CHALLENGING")
    if not MATERIALS:
        skip_heads.add("MATERIAL")
    if not DATES:
        skip_heads.add("DATED")
    for head, val in overrides.items():                 # (keep any extra custom sections such as OLDER WORDING)
        if head not in emitted and head not in skip_heads and head != "THE QUESTION" and val:
            parts.append(f"{head}\n\n{val}")
    parts.append("THE QUESTION")
    return "\n\n".join(parts) + "\n"


def vocabulary(prompt):
    """({topic: line}, {kind: line}, has_wording); stops on codes absent from taxonomy.md"""
    raw_topics = dict(re.findall(r"^- `(\w+\.\w+)`: (.*)$", section(prompt, "TOPIC LIST", required=False) or "", re.M))
    kinds = dict(re.findall(r"^- `(\w+)`: (.*)$", section(prompt, "KIND OF TASK"), re.M))
    known, kind_codes, _ = classify.vocabulary()
    bad = (set(raw_topics) - set(known) - {"OFF.wording"}) | (set(kinds) - set(kind_codes))
    if bad:
        sys.exit(f"prompt has codes the taxonomy doesn't: {' '.join(sorted(bad))}")
    has_wording = ("OFF.wording" in raw_topics) or (section(prompt, "OLDER WORDING", required=False) is not None)
    topics = {t: d for t, d in raw_topics.items() if t != "OFF.wording"}
    return topics, kinds, has_wording


# ---------- building requests (Pass 1 & Pass 2) ----------

def _where(label, tag):
    whole = f"question {tag[1:-1]}" if tag else "the question"
    return whole if label == "q" else f"{whole + ', ' if tag else ''}part {classify.printed(label)}"


def questions(prompt, qid, cur, tag=""):
    """Pass 1 questions for one exam question: main topic (choice), SKILLS.* (noul), secondary-topic gate (noul),
    optional older wording (noul), kind (choice), depends_on (noul), existing given (noul), optional material (choice),
    optional challenging (noul), and optional question-level dated (noul). Always includes OFF.* when the course has
    them."""
    topics, kinds, has_wording = vocabulary(prompt)
    e = next(x for x in catalogue() if x["id"] == qid)
    skills = [t for t in topics if t.startswith("SKILLS.")]
    non_skills = [t for t in topics if not t.startswith("SKILLS.")]
    names = {t: d.split(". ")[0] for t, d in topics.items()}
    kind_names = {k: re.split(r"[.:;(]\s|, with ", d)[0] for k, d in kinds.items()}
    labels = [label for label, _ in classify.units(e)]
    now = {p["label"]: p for p in cur.get("parts", [])}
    wording_sec = "OLDER WORDING" if section(prompt, "OLDER WORDING", required=False) else "TOPICS"
    qs, keys = {}, {}
    for n, label in enumerate(labels):
        p = f"{tag}p{n}"
        where = _where(label, tag)
        if names:
            qs[f"{p}_topic"] = {"type": "choice", "criteria": names, "instructions": f"Which is the main topic of {where}?"}
        for i, t in enumerate(skills):
            keys[f"{p}_s{i}"] = (label, "skills", t)
            qs[f"{p}_s{i}"] = {"type": "noul", "instructions": f"Does {where} need `{t}`?"}
        if len(non_skills) > 1:
            qs[f"{p}_extra"] = {"type": "noul", "instructions":
                f"Does {where} also need a second topic from TOPIC LIST besides its main topic and skills, as TOPICS defines?"}
        if has_wording:
            qs[f"{p}_wording"] = {"type": "noul", "instructions":
                f"Does {where} use older wording that pupils of the current course aren't taught, as {wording_sec} defines?"}
        qs[f"{p}_kind"] = {"type": "choice", "criteria": kind_names,
                           "instructions": f"Which kind of task does {where} set?"}
        for i, other in enumerate(labels[:n]):
            keys[f"{p}_d{i}"] = (label, "depends_on", other)
            qs[f"{p}_d{i}"] = {"type": "noul", "instructions":
                               f"Does {where} depend on part {classify.printed(other)}, as DEPENDS ON defines?"}
        given = now.get(label, {}).get("given")
        if given:
            needs = " and ".join(classify.printed(o) for o in now[label].get("depends_on", []))
            qs[f"{p}_given"] = {"type": "noul", "instructions":
                f"A paper that left out part {needs} would print this given in its place: \"{given}\" Does it state, "
                f"correctly and completely, every result {where} needs, as DEPENDS ON defines the given?"}
        if MATERIALS:
            qs[f"{p}_material"] = {"type": "choice", "criteria": MATERIAL_NAMES,
                                   "instructions": f"How does {where} use the question's material, as MATERIAL defines?"}
        if "challenging" not in UNLABELLED:
            qs[f"{p}_challenging"] = {"type": "noul", "instructions": f"Is {where} challenging, as CHALLENGING defines?"}
    if DATES:
        whole = f"question {tag[1:-1]}" if tag else "the question"
        qs[f"{tag}dated"] = {"type": "noul", "instructions":
            f"Do the answers to {whole} rest on law, guidance, advice or current affairs that have changed since the "
            f"paper was set, as DATED defines?"}
    return labels, qs, keys


def secondary_questions(prompt, qid, parts_to_check, tag=""):
    """Pass 2 questions for parts where extra_p >= EXTRA_GATE: yes/no for every non-skill topic other than the main
    topic, so Pass 2 never contradicts the main topic choice. When context_unit() sets the question's unit by rule,
    only that unit's topics and any OFF.* topics are asked."""
    topics, _, _ = vocabulary(prompt)
    non_skills = [t for t in topics if not t.startswith("SKILLS.")]
    e = next((x for x in catalogue() if x["id"] == qid), None)
    _, unit = classify.context_unit(e) if e else (None, None)
    if unit:
        scoped = [t for t in non_skills if t.startswith(f"{unit}.") or t.startswith("OFF.")]
        if scoped:
            non_skills = scoped
    qs, keys = {}, {}
    for n, (label, main_topic) in enumerate(parts_to_check):
        p = f"{tag}p{n}"
        where = _where(label, tag)
        for i, t in enumerate(t for t in non_skills if t != main_topic):
            keys[f"{p}_x{i}"] = (label, t)
            qs[f"{p}_x{i}"] = {"type": "noul", "instructions": f"Does {where} need `{t}`?"}
    return qs, keys


def _compute_on_course(parts):
    offs = [any(t.startswith("OFF.") for t in p.get("topics", [])) for p in parts]
    return "no" if offs and all(offs) else "partial" if any(offs) else "yes"


def answer(labels, keys, a, tag=""):
    """Pass 1 answers as labels: main topic first in topics, skills and depends_on sorted by probability, optional
    extra_p, older_wording, material, challenging, given_p, and question-level dated and on_course"""
    out = {"parts": []}
    for n, label in enumerate(labels):
        p, part = f"{tag}p{n}", {"label": label}
        for f in ("topic", "kind", "material"):
            if f"{p}_{f}" in a:
                part[f] = a[f"{p}_{f}"]["choice"]
                probs = sorted(a[f"{p}_{f}"]["probabilities"].items(), key=lambda x: -x[1])
                part[f + "_probs"] = {c: round(v, 2) for c, v in probs[:3]}
        skill_probs = {c: round(a[k]["noul"], 2) for k, (l, ff, c) in keys.items() if l == label and ff == "skills"}
        dep_probs = {c: round(a[k]["noul"], 2) for k, (l, ff, c) in keys.items() if l == label and ff == "depends_on"}
        part["depends_on"] = [c for c, v in sorted(dep_probs.items(), key=lambda x: -x[1]) if v >= 0.5]
        part["depends_on_probs"] = {c: v for c, v in dep_probs.items() if v >= 0.05}
        main = part.get("topic")
        picked_skills = [c for c, v in sorted(skill_probs.items(), key=lambda x: -x[1]) if v >= 0.5 and c != main]
        part["topics"] = ([main] if main else []) + picked_skills
        part["topics_probs"] = {c: v for c, v in skill_probs.items() if v >= 0.05}
        if f"{p}_extra" in a:
            part["extra_p"] = round(a[f"{p}_extra"]["noul"], 2)
        if f"{p}_wording" in a:
            part["older_wording_p"] = round(a[f"{p}_wording"]["noul"], 2)
            part["older_wording"] = part["older_wording_p"] >= 0.5
        for f in ("challenging", "given"):
            if f"{p}_{f}" in a:
                part[f + "_p"] = round(a[f"{p}_{f}"]["noul"], 2)
        if "challenging_p" in part:
            part["challenging"] = part["challenging_p"] >= 0.5
        out["parts"].append(part)
    out["on_course"] = _compute_on_course(out["parts"])
    if f"{tag}dated" in a:
        out["dated_p"] = round(a[f"{tag}dated"]["noul"], 2)
        out["dated"] = out["dated_p"] >= 0.5
    return out


LEAD = ("\nEach question you're asked names the question and the part it's about. \"Does … need `CODE`?\" asks whether "
        "the part needs that topic, as TOPICS defines. The options of \"Which is the main topic\" are TOPIC LIST's, and "
        "those of \"Which kind of task\" are KIND OF TASK's.\n")


LEAD_NO_TOPIC = ("\nEach question you're asked names the question and the part it's about. "
                 "The options of \"Which kind of task\" are KIND OF TASK's.\n")


def _decision_text(entry, q, seen_sources=None, q_num=1):
    """classify.question_text trimmed for Decision 2: drop paper-wide principle:* grids, collapse repeated [diagram]
    lines, and deduplicate identical SOURCE and SUPPLEMENTARY SHEETS blocks within a batch."""
    pieces = dict(q.get("pieces", {}))
    dedup_notes = []
    if seen_sources is not None:
        if entry.get("supp"):
            supp_sig = ("supp", entry["source"]["paper"], tuple(entry["supp"]))
            if supp_sig in seen_sources:
                entry = {**entry, "supp": []}
                dedup_notes.append(f"SUPPLEMENTARY SHEETS (same as QUESTION {seen_sources[supp_sig]} above)")
            else:
                seen_sources[supp_sig] = q_num
        for key in sorted(k for k in pieces if k.startswith("source:")):
            src_text = "\n".join(classify.lines(pieces[key].get("objects", [])))
            sig = (key, src_text)
            if sig in seen_sources:
                pieces.pop(key)
                dedup_notes.append(f"SOURCE {key.split(':', 1)[1]} (same as QUESTION {seen_sources[sig]} above)")
            else:
                seen_sources[sig] = q_num
    ms = {k: v for k, v in q.get("ms", {}).items() if not k.startswith("principle:")}
    had_principle = len(ms) < len(q.get("ms", {}))
    has_other_ms = any(" ".join(classify.lines(v.get("objects", []))) for v in ms.values())
    text = classify.question_text(entry, {**q, "pieces": pieces, "ms": ms})
    if dedup_notes:
        text = text.replace("\nQUESTION\n", "\nQUESTION\n" + "\n".join(dedup_notes) + "\n\n", 1)
    if had_principle and not has_other_ms:
        text = text.replace("\nMARKING INSTRUCTIONS\n", "\nMARKING INSTRUCTIONS\n[Marked against general marking principles / band grid.]\n", 1)
    return re.sub(r"(?:\n\[diagram\]){2,}", "\n[diagram]", text)


def _wrap_batch(prompt, items):
    """items: [(qid, tag, these_qs)] -> request body"""
    texts, qs, seen_sources = [], {}, {}
    by_id = {x["id"]: x for x in catalogue()}
    for j, (qid, tag, these) in enumerate(items, 1):
        text = _decision_text(by_id[qid], load_question(qid), seen_sources if len(items) > 1 else None, j)
        texts.append(f"QUESTION {j} OF {len(items)}\n\n{text}" if tag else text)
        qs.update(these)
    base_lead = LEAD if "\nTOPIC LIST\n" in prompt else LEAD_NO_TOPIC
    lead = base_lead if len(items) == 1 else base_lead + (
        f"There are {len(items)} questions below, each under its own heading "
        f"\"QUESTION n OF {len(items)}\". Judge each question on its own. "
        f"Where a question notes that a SOURCE or SUPPLEMENTARY SHEETS block is the same as an earlier question's, "
        f"that material applies to it too.\n"
    )
    return {"model": MODEL, "input": prompt + lead + "\n" + "\n\n".join(texts), "questions": qs}


def request(prompt, qids):
    """Pass 1 request for one or more questions"""
    asks, items = [], []
    for j, qid in enumerate(qids, 1):
        tag = f"q{j}_" if len(qids) > 1 else ""
        labels, these, keys = questions(prompt, qid, classify.current(qid) or {}, tag)
        items.append((qid, tag, these))
        asks.append((qid, tag, labels, keys))
    return asks, _wrap_batch(prompt, items)


def secondary_request(prompt, targets):
    """Pass 2 request for [(qid, [(label, main_topic), ...])]"""
    asks, items = [], []
    for j, (qid, parts_to_check) in enumerate(targets, 1):
        tag = f"q{j}_" if len(targets) > 1 else ""
        these, keys = secondary_questions(prompt, qid, parts_to_check, tag)
        items.append((qid, tag, these))
        asks.append((qid, keys))
    return asks, _wrap_batch(prompt, items)


def show(args):
    prompt = assemble_prompt(args.prompt, no_topic=args.no_topic)
    _, body = request(prompt, args.ids)
    qs = body["questions"]
    counts = dict(Counter(re.sub(r"^(q\d+_)?(p\d+_)?", "", k).rstrip("0123456789") for k in qs))
    print(f"{' '.join(args.ids)}: {len(qs)} questions, {len(body['input'])} characters of input, "
          f"{sum(len(json.dumps(q, ensure_ascii=False)) for q in qs.values())} of questions", counts)
    shown = list(dict.fromkeys(
        list(qs)[:4] + [k for k in qs if k.endswith(("_extra", "_wording", "_kind", "_material", "_given", "_challenging", "dated"))][:6]
    ))
    for k in shown:
        print(" ", k, json.dumps(qs[k], ensure_ascii=False)[:400])


def prompt_cmd(args):
    text = assemble_prompt(args.prompt, no_topic=args.no_topic)
    if args.out:
        with open(args.out, "w") as fh:
            fh.write(text)
        print(f"wrote {len(text)} characters to {args.out}")
    else:
        sys.stdout.write(text)


def prompt_hash(text):
    return hashlib.sha256(text.encode()).hexdigest()[:12]


def _est_tokens(chars, n_asks):
    return chars / CHARS_PER_TOKEN + TOKENS_PER_ASK * n_asks


def _pack_batches(items, max_q, max_tokens=None, base_chars=0):
    """pack [(item, n_asks, qid, ask_chars)] into batches of at most max_q items, MOST_ASKED asks and (when set)
    max_tokens estimated input tokens"""
    by_id = {x["id"]: x for x in catalogue()} if max_tokens else {}
    batches, cur_seen, cur_chars = [], {}, base_chars
    for item, n, qid, ask_chars in items:
        if n > MOST_ASKED:
            sys.exit(f"single question needs {n} asks (limit {MOST_ASKED}): {item}")
        if max_tokens:
            probe_seen = dict(cur_seen)
            add_chars = ask_chars + len(_decision_text(by_id[qid], load_question(qid), probe_seen, len(batches[-1][0]) + 1 if batches else 1))
        else:
            probe_seen, add_chars = {}, 0
        fits_q = bool(batches) and len(batches[-1][0]) < max_q and batches[-1][1] + n <= MOST_ASKED
        fits_t = (not max_tokens) or (_est_tokens(cur_chars + add_chars, (batches[-1][1] if batches else 0) + n) <= max_tokens)
        if fits_q and fits_t:
            batches[-1] = (batches[-1][0] + [item], batches[-1][1] + n)
            cur_seen, cur_chars = probe_seen, cur_chars + add_chars
        else:
            batches.append(([item], n))
            if max_tokens:
                cur_seen = {}
                cur_chars = base_chars + ask_chars + len(_decision_text(by_id[qid], load_question(qid), cur_seen, 1))
    return batches


def _needs_pass2(part):
    if part.get("extra_checked"):
        return False
    if CONFIG.get("family") == "languages":
        return part.get("extra_p", 0) >= LANGUAGES_EXTRA_GATE
    if part.get("extra_p", 0) >= EXTRA_GATE:
        return True
    main = part.get("topic")
    return bool(main and part.get("topic_probs", {}).get(main, 1.0) < TOPIC_SPLIT_GATE)


def _is_fully_labelled(qid):
    cur = classify.current(qid)
    return bool(cur and "on_course" in cur and cur.get("parts") and all(p.get("topic") and p.get("kind") for p in cur["parts"]))


def run(args):
    prompt = assemble_prompt(args.prompt, no_topic=args.no_topic)
    vocabulary(prompt)
    path = os.path.join(OUT, f"{args.name}.json")
    asked = {"prompt": prompt_hash(prompt), "batch": args.batch, "schema": SCHEMA_VERSION}
    per_minute = args.per_minute or (1000000 if args.paid else 50000)
    got = load_json(path, {})
    other = {json.dumps({k: r.get(k) for k in asked}) for r in got.values()} - {json.dumps(asked)}
    if other:
        sys.exit(f"{path} was asked another way ({' '.join(sorted(other))}): give this run a new name")
    if args.all:
        pool = [e["id"] for e in catalogue()]
    else:
        have = load_json(SAMPLE, {"first": [], "fresh": []})
        pool = have["first"] + have["fresh"]
    if args.unlabelled:
        pool = [q for q in pool if not _is_fully_labelled(q)]
    todo = [q for q in pool if q not in got and (not args.only or q in args.only)]
    max_tokens = None if args.paid else FREE_MAX_TOKENS
    p1_items = []
    for qid in todo:
        these = questions(prompt, qid, classify.current(qid) or {}, "q1_")[1]
        p1_items.append((qid, len(these), qid, len(json.dumps(these, ensure_ascii=False)) if max_tokens else 0))
    batches = _pack_batches(p1_items, args.batch, max_tokens=max_tokens, base_chars=len(prompt) + 500)
    tier = "PAID" if args.paid else "free"
    print(f"{COURSE} {args.name} (Pass 1, {tier}): {len(todo)} to ask in {len(batches)} requests, {len(got)} done", flush=True)
    next_ready = 0.0
    for idx, (qids, _) in enumerate(batches):
        if next_ready > time.time():
            time.sleep(next_ready - time.time())
        start = time.time()
        asks, body = request(prompt, qids)
        r = gemini.post("decisions", body, paid=args.paid)
        used = (r.get("usage") or {}).get("total_input_tokens", per_minute)
        for position, (qid, tag, labels, keys) in enumerate(asks):
            got[qid] = {"answer": answer(labels, keys, r["answers"], tag), "usage": r.get("usage"),
                        "seconds": round(time.time() - start, 1), **asked, "position": position, "of": len(qids)}
        save_json(path, got)
        print(f"  {' '.join(qids) if len(qids) < 3 else f'{qids[0]} … {qids[-1]}'}: {time.time() - start:.0f}s, "
              f"{used} tokens", flush=True)
        next_ready = start + used / per_minute * 60 + 1

    if args.no_pass2:
        return
    # Pass 2: secondary non-skill topics (languages: extra_p >= LANGUAGES_EXTRA_GATE; others: EXTRA_GATE or top-1 < TOPIC_SPLIT_GATE)
    targets = []
    for qid in (pool if not args.only else [q for q in pool if q in args.only]):
        rec = got.get(qid)
        if not rec:
            continue
        check = [(p["label"], p.get("topic")) for p in rec["answer"]["parts"] if _needs_pass2(p)]
        if check:
            these = secondary_questions(prompt, qid, check, "q1_")[0]
            if these:
                targets.append(((qid, check), len(these), qid, len(json.dumps(these, ensure_ascii=False)) if max_tokens else 0))
    if not targets:
        return
    p2_batches = _pack_batches(targets, args.batch, max_tokens=max_tokens, base_chars=len(prompt) + 500)
    print(f"{COURSE} {args.name} (Pass 2, {tier}): {sum(len(c) for (_, c), _, _, _ in targets)} parts across {len(targets)} "
          f"questions in {len(p2_batches)} requests", flush=True)
    for batch_targets, _ in p2_batches:
        if next_ready > time.time():
            time.sleep(next_ready - time.time())
        start = time.time()
        asks, body = secondary_request(prompt, batch_targets)
        r = gemini.post("decisions", body, paid=args.paid)
        used = (r.get("usage") or {}).get("total_input_tokens", per_minute)
        for qid, keys in asks:
            ans = got[qid]["answer"]
            by_label = {p["label"]: p for p in ans["parts"]}
            grouped = {}
            for k, (label, topic_code) in keys.items():
                grouped.setdefault(label, {})[topic_code] = round(r["answers"][k]["noul"], 2)
            for label, probs in grouped.items():
                part = by_label[label]
                part["topics_probs"].update({t: v for t, v in probs.items() if v >= 0.05})
                main = part.get("topic")
                extras = [t for t, v in sorted(part["topics_probs"].items(), key=lambda x: -x[1])
                          if v >= 0.5 and t != main]
                part["topics"] = ([main] if main else []) + extras
                part["extra_checked"] = True
            ans["on_course"] = _compute_on_course(ans["parts"])
            got[qid]["pass2_usage"] = r.get("usage")
            got[qid]["pass2_of"] = len(batch_targets)
        save_json(path, got)
        print(f"  pass2 {len(batch_targets)} qs: {time.time() - start:.0f}s, {used} tokens", flush=True)
        next_ready = start + used / per_minute * 60 + 1


# ---------- reporting, escalation, diff & apply ----------

def conf(p):
    return max(p, 1 - p)


def _wording_prob(part):
    if "older_wording_p" in part:
        return part["older_wording_p"]
    return part.get("topics_probs", {}).get("OFF.wording", 0)


def _challenging_threshold(args=None):
    val = getattr(args, "challenging_threshold", None)
    return CHALLENGING_THRESHOLD if val is None else float(val)


def _challenging_at(part, thr=0.5):
    if "challenging_p" in part:
        return part["challenging_p"] >= thr
    return part.get("challenging")


def _challenging_metrics(rows, thr=0.5):
    """formatted summary line with precision, recall, F1 and always-no baseline at threshold thr"""
    tp = sum(1 for pc, hard, *_ in rows if pc >= thr and hard)
    fp = sum(1 for pc, hard, *_ in rows if pc >= thr and not hard)
    fn = sum(1 for pc, hard, *_ in rows if pc < thr and hard)
    tn = sum(1 for pc, hard, *_ in rows if pc < thr and not hard)
    prec = tp / (tp + fp) if (tp + fp) else 0.0
    rec = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
    tot = tp + fp + fn + tn
    return f"{tp + tn}/{tot} (TP={tp} FP={fp} FN={fn} TN={tn}, P={prec:.2f} R={rec:.2f} F1={f1:.2f}, always-no={tn + fp}/{tot})"


def _best_challenging_threshold(rows):
    """sweep 0.10..0.90 (step 0.05) for highest F1, breaking ties toward 0.50"""
    def score(thr):
        tp = sum(1 for pc, hard, *_ in rows if pc >= thr and hard)
        fp = sum(1 for pc, hard, *_ in rows if pc >= thr and not hard)
        fn = sum(1 for pc, hard, *_ in rows if pc < thr and hard)
        f1 = 2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) else 0.0
        return (round(f1, 6), -abs(thr - 0.5))
    best = max((round(t / 100, 2) for t in range(10, 91, 5)), key=score)
    return best, _challenging_metrics(rows, best)


def _resolve_answers(got):
    """For Modern Languages, give every part of a reading text one topic by summing per-part topic_probs across the
    text (Paper 1 questions sharing a source:case at Higher/AH; each question on its own at N5 and on Paper 2/3
    writing). Returns (resolved_got, text_stats) where text_stats maps each text's first qid to (qids, winner,
    share, text_probs). Non-language courses are returned unchanged."""
    if CONFIG.get("family") != "languages":
        return got, {}
    by_id = {x["id"]: x for x in catalogue()}
    groups = {}
    for qid in sorted(got):
        e = by_id.get(qid)
        if e and e["part"] == 1:
            sc = load_question(qid).get("pieces", {}).get("source:case")
            if sc:
                src_text = "\n".join(classify.lines(sc.get("objects", [])))
                gkey = (e["source"]["paper"], 1, src_text)
            else:
                gkey = (qid,)
        else:
            gkey = (qid,)
        groups.setdefault(gkey, []).append(qid)
    resolved, text_stats = {}, {}
    for qids in groups.values():
        totals = Counter()
        for qid in qids:
            for p in got[qid]["answer"]["parts"]:
                for t, v in p.get("topic_probs", {}).items():
                    totals[t] += v
        if not totals:
            for qid in qids:
                resolved[qid] = got[qid]
            continue
        grand = sum(totals.values())
        ranked = sorted(totals.items(), key=lambda kv: (-kv[1], kv[0]))
        winner, win_sum = ranked[0]
        share = win_sum / grand if grand else 0.0
        text_probs = {t: round(v / grand, 2) for t, v in ranked[:3]} if grand else {}
        text_stats[qids[0]] = (qids, winner, share, text_probs)
        for qid in qids:
            rec = got[qid]
            ans = rec["answer"]
            new_parts = []
            for p in ans["parts"]:
                np = dict(p)
                if "topic_probs" in p:
                    np["topic"] = winner
                    np["topic_probs"] = text_probs
                    np["topics"] = [winner] + [t for t in p.get("topics", [])[1:] if t != winner]
                new_parts.append(np)
            resolved[qid] = {**rec, "answer": {**ans, "parts": new_parts, "on_course": _compute_on_course(new_parts)}}
    return resolved, text_stats


def report(args):
    raw_got = load_json(os.path.join(OUT, f"{args.name}.json"), {})
    if not raw_got:
        sys.exit(f"no answers in {args.name}.json")
    got, _ = _resolve_answers(raw_got)
    thr = _challenging_threshold(args)
    fresh = set(load_json(SAMPLE, {}).get("fresh", []))
    ev, raw = evidence(), load_json(os.path.join(CLASSIFICATION_DIR, "runs.json"), {"parts": {}})["parts"]
    agree, wrong, rows, multi, wording, leaks = Counter(), [], [], [], [], []
    ch = {}
    lines = [f"# {CONFIG['name']}, Decision 2, {args.name}", ""]
    for qid, rec in sorted(got.items()):
        e, a = classify.current(qid), rec["answer"]
        if not e:
            continue
        theirs, diffs = {p["label"]: p for p in a["parts"]}, []
        if e.get("on_course"):
            agree["on_course", a["on_course"] == e.get("on_course")] += 1
            if a["on_course"] != e.get("on_course"):
                diffs.append(f"- on_course: now `{e.get('on_course')}`, decision `{a['on_course']}`")
                if e.get("on_course") in ("no", "partial") and a["on_course"] == "yes":
                    leaks.append(qid)
        if "dated" in a and "dated" in e:
            agree["dated", a["dated"] == bool(e.get("dated"))] += 1
            if a["dated"] != bool(e.get("dated")):
                wrong.append(("dated", conf(a["dated_p"])))
                diffs.append(f"- dated: now `{bool(e.get('dated'))}`, decision `{a['dated']}` ({a['dated_p']:.2f})")
        for p in e["parts"]:
            if p["label"] not in theirs:
                continue
            q, key = theirs[p["label"]], f"{qid}:{p['label']}"
            for f in ("topic", "kind"):
                if f in q and p.get(f):
                    agree[f, q[f] == p.get(f)] += 1
                    if q[f] != p.get(f):
                        wrong.append((f, q[f + "_probs"][q[f]]))
                        diffs.append(f"- {p['label']} {f}: now `{p.get(f)}`, decision `{q[f]}` "
                                     f"({', '.join(f'{k} {v:.2f}' for k, v in q[f + '_probs'].items())})")
            if "material" in q and (p.get("material") or q["material"] != "none"):
                cur_mat = p.get("material") or "none"
                agree["material", q["material"] == cur_mat] += 1
                if q["material"] != cur_mat:
                    wrong.append(("material", q["material_probs"][q["material"]]))
                    diffs.append(f"- {p['label']} material: now `{cur_mat}`, decision `{q['material']}` "
                                 f"({', '.join(f'{k} {v:.2f}' for k, v in q['material_probs'].items())})")
            if "topics" not in q:
                q = {**q, "topics": [q["topic"], *q.get("skills", [])],
                     "topics_probs": {**q.get("skills_probs", {}), q["topic"]: q["topic_probs"][q["topic"]]}}
            now, mine = {p.get("topic"), *p.get("skills", [])} - {None}, set(q["topics"]) - {"OFF.wording"}
            if now:
                agree["topics", now == mine] += 1
                for c in sorted(now ^ mine):
                    v = q["topics_probs"].get(c, q.get("topic_probs", {}).get(c, 0))
                    wrong.append(("topics", conf(v)))
                    diffs.append(f"- {p['label']} topics: `{c}` now {'in' if c in now else 'out'}, decision {v:.2f}")
            if len(mine) > 1:
                multi.append((key, {t: q["topics_probs"].get(t, q.get("topic_probs", {}).get(t, 0)) for t in q["topics"] if t != "OFF.wording"}))
            wp = _wording_prob(q)
            if wp >= 0.15:
                wording.append((key, wp))
            if p.get("topic"):
                for f in [f for f in ("relationships", "depends_on") if f in q]:
                    odd = sorted(set(p.get(f, [])) ^ set(q[f]))
                    agree[f, not odd] += 1
                    for c in odd:
                        v = q[f + "_probs"].get(c, 0)
                        wrong.append((f, conf(v)))
                        diffs.append(f"- {p['label']} {f}: `{c}` now {'in' if c in p.get(f, []) else 'out'}, decision {v:.2f}")
            if "given_p" in q:
                agree["given", q["given_p"] >= 0.5] += 1
                if q["given_p"] < 0.85:
                    diffs.append(f"- {p['label']} given {q['given_p']:.2f}: {p['given']}")
            elif q["depends_on"] and not p.get("given"):
                diffs.append(f"- {p['label']} depends on {q['depends_on']} but has no given")
            if "routine" in q and p.get("routine") is not None:
                agree["routine", q["routine"] == p["routine"]] += 1
                if q["routine"] != p["routine"]:
                    wrong.append(("routine", conf(q["routine_p"])))
                    diffs.append(f"- {p['label']} routine: now `{p['routine']}`, decision {q['routine_p']:.2f}")
            if "challenging" in q and key in ev:
                hard, group = ev[key], "fresh" if qid in fresh else "first sample"
                for who, v in (("Decision 2", _challenging_at(q, thr)), ("current labels", p.get("challenging")),
                               ("earlier model", raw.get(key, {}).get("challenging"))):
                    ch.setdefault(who, Counter())[v == hard] += 1
                    ch.setdefault(f"{who}, {group}", Counter())[v == hard] += 1
                rows.append((q["challenging_p"], hard, key, qid in fresh, p.get("kind")))
        if diffs:
            lines += [f"**{qid}**", *diffs, ""]
    if rows:
        lines += ["## Challenging against the reports and statistics", "",
                  "| Decision 2 | Evidence | Part | Kind |", "|---|---|---|---|"]
        for pc, hard, key, new, kind in sorted(rows, key=lambda r: -abs(r[0] - r[1])):
            lines.append(f"| {pc:.2f}{'' if (pc >= thr) == hard else ' ✗'} | {'yes' if hard else 'no'} | "
                         f"{key}{' (fresh)' if new else ''} | {kind} |")
    if multi:
        lines += ["", "## Parts with two or more topics", ""]
        lines += [f"- {k}: " + ", ".join(f"`{t}` {v:.2f}" for t, v in ts.items()) for k, ts in multi]
    if wording:
        lines += ["", "## Older wording at 0.15 or more", ""] + [f"- {k}: {w:.2f}" for k, w in wording]
    out = os.path.join(OUT, f"{args.name}.md")
    with open(out, "w") as fh:
        fh.write("\n".join(lines) + "\n")

    print(f"{len(got)} questions. Agreement with the current labels:")
    for f in ("on_course", "topic", "topics", "kind", "material", "dated", "relationships", "depends_on", "given", "routine"):
        if agree[f, True] + agree[f, False]:
            print(f"  {f:14} {agree[f, True]}/{agree[f, True] + agree[f, False]}")
    if leaks:
        print(f"WARNING: {len(leaks)} off-course leak(s) (now off/partial -> decision yes): {', '.join(leaks)}")
    print(f"parts with two or more topics: {len(multi)}; older wording at 0.15 or more: {len(wording)}")
    if rows:
        fresh_rows = [r for r in rows if r[3]]
        first_rows = [r for r in rows if not r[3]]
        if not fresh_rows:
            print("WARNING: no fresh holdout questions in this run — challenging scores may overfit the prompt")
        at = f" (threshold {thr:.2f})" if thr != 0.5 else ""
        print(f"challenging against the reports and statistics{at}:")
        print(f"  Decision 2 (all):        {_challenging_metrics(rows, thr)}")
        if first_rows and fresh_rows:
            print(f"  Decision 2 (first):      {_challenging_metrics(first_rows, thr)}")
            print(f"  Decision 2 (fresh):      {_challenging_metrics(fresh_rows, thr)}")
        if thr != 0.5:
            cal_target = fresh_rows or rows
            label = "fresh" if fresh_rows else "all"
            print(f"  Decision 2 ({label} @0.50): {_challenging_metrics(cal_target, 0.5)}")
        cal_rows = fresh_rows or rows
        cal_label = "fresh" if fresh_rows else "all"
        best_thr, best_summary = _best_challenging_threshold(cal_rows)
        print(f"  best F1 ({cal_label} @{best_thr:.2f}):   {best_summary}")
        for who in ("current labels", "earlier model"):
            if who in ch:
                c = ch[who]
                print(f"  {who:24} {c[True]}/{c[True] + c[False]}")
        print(f"Decision 2's challenging calibration ({cal_label}, actually challenging / total):")
        for lo, hi in ((0.0, 0.1), (0.1, 0.3), (0.3, 0.5), (0.5, 0.7), (0.7, 0.9), (0.9, 1.01)):
            band = [r for r in cal_rows if lo <= r[0] < hi]
            if band:
                hits = sum(1 for r in band if r[1])
                print(f"  {lo:.1f}–{min(hi, 1):.1f}: {hits:3}/{len(band):<3} ({100 * hits / len(band):4.1f}%)")
        print("Decision 2's challenging by its confidence:")
        for lo, hi in ((0.9, 1.01), (0.8, 0.9), (0.7, 0.8), (0.5, 0.7)):
            band = [r for r in rows if lo <= conf(r[0]) < hi]
            print(f"  {lo:.1f}–{min(hi, 1):.1f}: {sum((r[0] >= 0.5) == r[1] for r in band)}/{len(band)} right")
    print("differences from the current labels (at 0.85 or more):")
    for f in ("topic", "topics", "kind", "material", "dated", "relationships", "depends_on", "routine"):
        cs = [c for g, c in wrong if g == f]
        if cs:
            print(f"  {f:14} {len(cs):3} ({sum(c >= 0.85 for c in cs)})")
    p1_shared, p2_shared = {}, {}
    for r in got.values():
        if r.get("usage"):
            p1_shared[json.dumps(r["usage"], sort_keys=True)] = (r["usage"]["total_input_tokens"], r.get("of", 1))
        if r.get("pass2_usage"):
            p2_shared[json.dumps(r["pass2_usage"], sort_keys=True)] = (r["pass2_usage"]["total_input_tokens"], r.get("pass2_of", 1))
    if p1_shared:
        total_tok = sum(t for t, _ in p1_shared.values()) + sum(t for t, _ in p2_shared.values())
        p2_tok = sum(t for t, _ in p2_shared.values())
        n_qs = sum(n for _, n in p1_shared.values())
        extra = f" (Pass 2: {p2_tok} tokens)" if p2_tok else ""
        print(f"input tokens a question: {total_tok / n_qs:.0f}{extra}")
    if args.against:
        base, _ = _resolve_answers(load_json(os.path.join(OUT, f"{args.against}.json"), {}))
        against(got, base, args.against, ev)
    print(out)


def against(got, base, name, ev):
    """the answers part by part against another run's"""
    same, moved, flips, by_place = Counter(), [], [], {}
    fields = ("topic", "kind", "topics", "material", "challenging", "routine")
    for qid, rec in got.items():
        if qid not in base:
            continue
        theirs = {p["label"]: p for p in base[qid]["answer"]["parts"]}
        third = min(2, rec.get("position", 0) * 3 // rec.get("of", 1))
        for p in rec["answer"]["parts"]:
            if p["label"] not in theirs:
                continue
            o = theirs[p["label"]]
            ok = True
            for f in fields:
                if f in p and f in o:
                    a, b = (set(p[f]) - {"OFF.wording"}, set(o[f]) - {"OFF.wording"}) if f == "topics" else (p[f], o[f])
                    same[f, a == b] += 1
                    ok &= a == b
            if "challenging_p" in p and "challenging_p" in o:
                moved.append(abs(p["challenging_p"] - o["challenging_p"]))
                if (p["challenging"] != o["challenging"]) and min(conf(p["challenging_p"]), conf(o["challenging_p"])) >= 0.85:
                    flips.append(f"{qid}:{p['label']} {o['challenging_p']:.2f} → {p['challenging_p']:.2f}")
            key = f"{qid}:{p['label']}"
            place = by_place.setdefault(("first", "middle", "last")[third], Counter())
            place["parts"] += 1
            place["agree"] += ok
            if key in ev and "challenging" in p:
                place["evidence"] += 1
                place["right"] += p["challenging"] == ev[key]
                place["right before"] += o.get("challenging") == ev[key]
    print(f"against {name}, part by part:")
    for f in fields:
        if same[f, True] + same[f, False]:
            print(f"  {f:12} {same[f, True]}/{same[f, True] + same[f, False]} the same")
    if moved:
        print(f"  challenging moved {sum(moved) / len(moved):.3f} on average, {sum(m >= 0.2 for m in moved)} parts by 0.2 or more")
    print(f"  confident challenging flips (0.85 or more both times): {len(flips)}", *flips, sep="\n    ")
    print("  by place in the request (every field the same; challenging right against the evidence, now and before):")
    for k in ("first", "middle", "last"):
        if k in by_place:
            c = by_place[k]
            print(f"    {k:6} third: {c['agree']}/{c['parts']} the same; {c['right']}/{c['evidence']} right, before {c['right before']}/{c['evidence']}")


def _proposed_part(q, existing, thr=0.5):
    """map a Decision 2 part answer to *_paper.json fields"""
    main = q.get("topic")
    topics = [t for t in q.get("topics", []) if t != "OFF.wording"]
    skills = [t for t in topics if t.startswith("SKILLS.")]
    if main and main.startswith("SKILLS.") and main not in skills:
        skills = [main] + skills
    other_content = [] if (main and main.startswith("OFF.")) else [
        t for t in dict.fromkeys(topics) if t != main and not t.startswith(("SKILLS.", "OFF."))
    ]
    out = {}
    if main:
        out["topic"] = main
        out["secondary_topics"] = other_content
        out["skills"] = skills
    if "kind" in q:
        out["kind"] = q["kind"]
    if "depends_on" in q:
        out["depends_on"] = q["depends_on"]
    if ("challenging" in q or "challenging_p" in q) and "challenging" not in UNLABELLED:
        out["challenging"] = _challenging_at(q, thr)
    if MATERIALS and "material" in q:
        out["material"] = None if q["material"] == "none" else q["material"]
    return out, other_content


def escalate(args):
    """Stage 3 escalation manifest: items needing text generation or human review"""
    raw_got = load_json(os.path.join(OUT, f"{args.name}.json"), {})
    if not raw_got:
        sys.exit(f"no answers in {args.name}.json")
    got, text_stats = _resolve_answers(raw_got)
    thr = _challenging_threshold(args)
    items = {"needs_given": [], "needs_dated_note": [], "fixed_conflict": [], "low_confidence": []}
    for qid, rec in sorted(got.items()):
        cur = classify.current(qid) or {}
        cur_parts = {p["label"]: p for p in cur.get("parts", [])}
        q_fixed = set(cur.get("fixed", []))
        a = rec["answer"]
        if a.get("dated") and not cur.get("dated_note"):
            items["needs_dated_note"].append({"id": qid, "dated_p": a.get("dated_p")})
        if "on_course" in q_fixed and a.get("on_course") != cur.get("on_course"):
            items["fixed_conflict"].append({"id": qid, "field": "on_course",
                                            "fixed": cur.get("on_course"), "decision": a.get("on_course")})
        if qid in text_stats:
            qids, winner, share, text_probs = text_stats[qid]
            if share < TEXT_TOPIC_CONFIDENCE:
                breakdown = ", ".join(f"{t} {v:.2f}" for t, v in text_probs.items())
                items["low_confidence"].append({
                    "text": qids[0] if len(qids) == 1 else f"{qids[0]}..{qids[-1]}",
                    "questions": qids,
                    "reasons": [f"text topic {winner} ({share:.2f}; {breakdown})"],
                })
        for p in a["parts"]:
            label = p["label"]
            key = f"{qid}:{label}"
            cp = cur_parts.get(label, {})
            p_fixed = set(cp.get("fixed", []))
            if p.get("depends_on") and (not cp.get("given") or set(p["depends_on"]) != set(cp.get("depends_on", []))):
                items["needs_given"].append({"part": key, "depends_on": p["depends_on"], "reason": "missing or changed dependency"})
            elif "given_p" in p and p["given_p"] < 0.70:
                items["needs_given"].append({"part": key, "depends_on": p.get("depends_on", []),
                                             "given_p": p["given_p"], "given": cp.get("given"), "reason": "low given confidence"})
            # High-confidence conflicts with existing fixed fields
            proposed, _ = _proposed_part(p, cp, thr)
            for f in ("topic", "kind", "material", "challenging"):
                if f not in p_fixed or f not in proposed:
                    continue
                cur_val = cp.get(f)
                if proposed[f] == cur_val:
                    continue
                prob = (p["challenging_p"] if proposed[f] else 1 - p["challenging_p"]) if f == "challenging" else p.get(f + "_probs", {}).get(p.get(f), 0)
                if prob >= 0.90:
                    items["fixed_conflict"].append({"part": key, "field": f, "fixed": cur_val,
                                                    "decision": proposed[f], "p": prob})
            # Low-confidence high-stakes calls (languages topic uncertainty is scored per text above)
            reasons = []
            if not text_stats and "topic_probs" in p and p["topic_probs"].get(p["topic"], 1) < 0.70:
                reasons.append(f"topic {p['topic']} ({p['topic_probs'].get(p['topic'])})")
            if "material_probs" in p and p["material_probs"].get(p["material"], 1) < 0.70:
                reasons.append(f"material {p['material']} ({p['material_probs'].get(p['material'])})")
            off_doubt = {t: v for t, v in p.get("topics_probs", {}).items() if t.startswith("OFF.") and 0.30 <= v <= 0.70}
            if off_doubt:
                reasons.append(f"off doubt {off_doubt}")
            if reasons:
                items["low_confidence"].append({"part": key, "reasons": reasons})
    out_path = args.out or os.path.join(OUT, f"{args.name}-escalate.json")
    save_json(out_path, items)
    print(f"{COURSE} {args.name} escalation ({len(got)} questions):")
    for k, vals in items.items():
        print(f"  {k:18} {len(vals)}")
    print(out_path)


def _diff_and_apply(name, write=False, thr=0.5):
    raw_got = load_json(os.path.join(OUT, f"{name}.json"), {})
    if not raw_got:
        sys.exit(f"no answers in {name}.json")
    got, text_stats = _resolve_answers(raw_got)
    kept = {e["id"] for e in catalogue()}
    changes, blocked, leaks, other_topics_count = Counter(), Counter(), [], 0
    conflicts = []
    runs_path = os.path.join(CLASSIFICATION_DIR, "runs.json")
    st = load_json(runs_path, {"parts": {}, "runs": []}) if write else None

    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        entries = json.load(open(path))
        dirty = False
        for e in entries:
            qid = question_id(paper, e["part"], e["q"])
            if qid not in kept or qid not in got:
                continue
            a = got[qid]["answer"]
            q_fixed = set(e.get("fixed", []))
            if DATES and "dated" in a and bool(a["dated"]) != bool(e.get("dated")):
                if "dated" in q_fixed:
                    blocked["dated"] += 1
                else:
                    changes["dated"] += 1
                    if write:
                        e["dated"] = a["dated"]
                        e.setdefault("dated_note", "")
                        dirty = True
            theirs = {p["label"]: p for p in a["parts"]}
            for p in e["parts"]:
                if p["label"] not in theirs:
                    continue
                q = theirs[p["label"]]
                p_fixed = set(p.get("fixed", []))
                proposed, other_content = _proposed_part(q, p, thr)
                eff_topic = p.get("topic") if "topic" in p_fixed else proposed.get("topic", p.get("topic"))
                if "secondary_topics" in proposed:
                    proposed["secondary_topics"] = [] if (eff_topic and eff_topic.startswith("OFF.")) else [
                        t for t in proposed["secondary_topics"] if t != eff_topic
                    ]
                    other_content = proposed["secondary_topics"]
                if other_content:
                    other_topics_count += 1
                for f, val in proposed.items():
                    cur_val = (p.get(f) or []) if f == "secondary_topics" else p.get(f)
                    if val == cur_val:
                        continue
                    if f in p_fixed:
                        blocked[f] += 1
                        prob = (q["challenging_p"] if val else 1 - q["challenging_p"]) if f == "challenging" else q.get(f + "_probs", {}).get(q.get(f), 0)
                        if prob >= 0.90:
                            conflicts.append(f"{qid}:{p['label']} {f}: fixed `{cur_val}`, decision `{val}` ({prob:.2f})")
                    else:
                        changes[f] += 1
                        if write:
                            if f == "material" and val is None:
                                p.pop("material", None)
                            elif f == "secondary_topics" and not val:
                                p.pop("secondary_topics", None)
                            else:
                                p[f] = val
                            dirty = True
                if write:
                    p.setdefault("skills", [])
                    p.setdefault("relationships", [])
                    p.setdefault("given", "")
                    if not p.get("depends_on"):
                        p["given"] = ""
                    key = f"{qid}:{p['label']}"
                    stored = {**q, **({"challenging": proposed["challenging"]} if "challenging" in proposed else {})}
                    st["parts"][key] = {**st["parts"].get(key, {}), **stored}
            # Derive paper-file on_course from resulting part main topics so check.py stays consistent
            # even when a part's topic was kept by fixed (full topics/on_course stay in runs.json).
            next_topics = [
                p.get("topic") if "topic" in set(p.get("fixed", [])) else theirs.get(p["label"], {}).get("topic", p.get("topic"))
                for p in e["parts"]
            ]
            marked_off = [bool(t and t.startswith("OFF.")) for t, p in zip(next_topics, e["parts"]) if p["marks"] > 0]
            all_off = [bool(t and t.startswith("OFF.")) for t in next_topics if t]
            target_oc = "no" if all_off and all(all_off) else "partial" if any(marked_off) else "yes"
            if target_oc != e.get("on_course"):
                if "on_course" in q_fixed:
                    blocked["on_course"] += 1
                    conflicts.append(f"{qid} on_course: fixed `{e.get('on_course')}`, decision `{target_oc}`")
                else:
                    changes["on_course"] += 1
                    if e.get("on_course") in ("no", "partial") and target_oc == "yes":
                        leaks.append(qid)
                    if write:
                        e["on_course"] = target_oc
                        e.setdefault("course_note", "")
                        dirty = True
            if write:
                st["parts"][qid] = {**st["parts"].get(qid, {}), "on_course": a["on_course"],
                                    **({"dated": a["dated"], "dated_p": a["dated_p"]} if "dated" in a else {})}
        if write and dirty:
            save_json(path, entries)

    if write:
        run_rec = {
            "batch": f"decision-{name}",
            "when": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "model": MODEL,
            "prompt": next(iter(got.values())).get("prompt"),
            "questions": sorted(got),
            "answers": {qid: rec["answer"] for qid, rec in sorted(got.items())},
        }
        if thr != 0.5:
            run_rec["challenging_threshold"] = thr
        st["runs"].append(run_rec)
        save_json(runs_path, st)

    missing = len(kept - set(got))
    mode = "APPLIED" if write else "DRY RUN"
    thr_note = f", challenging>={thr:.2f}" if thr != 0.5 else ""
    print(f"{COURSE} {name} [{mode}{thr_note}]: {len(kept & set(got))}/{len(kept)} kept questions covered ({missing} missing)")
    if changes:
        print("  changes:", ", ".join(f"{k}={v}" for k, v in sorted(changes.items())))
    else:
        print("  changes: none")
    if blocked:
        print("  kept by fixed:", ", ".join(f"{k}={v}" for k, v in sorted(blocked.items())))
    if other_topics_count:
        print(f"  parts with secondary topics: {other_topics_count}")
    if leaks:
        print(f"  WARNING off-course leaks ({len(leaks)}): {', '.join(leaks[:10])}")
    if conflicts:
        print(f"  high-confidence conflicts with fixed ({len(conflicts)}):")
        for c in conflicts[:15]:
            print(f"    {c}")
    if not write:
        print("Run `decision.py apply NAME --write` to write non-fixed changes into runs.json and *_paper.json.")


def diff_cmd(args):
    _diff_and_apply(args.name, write=False, thr=_challenging_threshold(args))


def apply_cmd(args):
    _diff_and_apply(args.name, write=args.write, thr=_challenging_threshold(args))


def main():
    if not COURSE:
        sys.exit("set COURSE=<course>")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("prompt")
    s.add_argument("--prompt", help="a prompt file in place of courses/<course>/decision.md")
    s.add_argument("--out", help="write the assembled prompt to a file")
    s.add_argument("--no-topic", action="store_true", help="omit TOPICS and TOPIC LIST")
    s = sub.add_parser("sample")
    s.add_argument("--per-paper", type=int, default=4)
    s.add_argument("--old-off", type=int, default=8)
    s.add_argument("--old-on", type=int, default=7)
    s.add_argument("--fresh", type=int, default=0)
    s.add_argument("--seed", type=int, default=2)
    s = sub.add_parser("add")
    s.add_argument("ids", nargs="+")
    for name in ("show", "run"):
        s = sub.add_parser(name)
        s.add_argument("name" if name == "run" else "ids", nargs=None if name == "run" else "+")
        s.add_argument("--prompt", help="a prompt file in place of courses/<course>/decision.md")
        s.add_argument("--no-topic", action="store_true", help="skip topic, skill and secondary-topic asks (topics set by rule)")
    s.add_argument("--all", action="store_true", help="run across every kept question in the course")
    s.add_argument("--unlabelled", action="store_true", help="only questions missing on_course, topic or kind")
    s.add_argument("--batch", type=int, default=20, help="questions to a request")
    s.add_argument("--only", nargs="*")
    s.add_argument("--paid", action="store_true", help="use GEMINI_API_KEY_PAID (requires approval)")
    s.add_argument("--per-minute", type=int, default=None, help="input tokens a minute (default 50000 free, 1000000 paid)")
    s.add_argument("--no-pass2", action="store_true", help="skip Pass 2 secondary-topic lookup")
    s = sub.add_parser("report")
    s.add_argument("name")
    s.add_argument("--against", help="another run, compared part by part")
    s.add_argument("--challenging-threshold", type=float, default=None, help="override challenging_p cutoff (default course.json or 0.5)")
    s = sub.add_parser("escalate")
    s.add_argument("name")
    s.add_argument("--out", help="path to write escalation JSON")
    s.add_argument("--challenging-threshold", type=float, default=None, help="override challenging_p cutoff (default course.json or 0.5)")
    s = sub.add_parser("diff")
    s.add_argument("name")
    s.add_argument("--challenging-threshold", type=float, default=None, help="override challenging_p cutoff (default course.json or 0.5)")
    s = sub.add_parser("apply")
    s.add_argument("name")
    s.add_argument("--write", action="store_true", help="write changes to runs.json and *_paper.json")
    s.add_argument("--challenging-threshold", type=float, default=None, help="override challenging_p cutoff (default course.json or 0.5)")
    args = ap.parse_args()
    {
        "prompt": prompt_cmd,
        "sample": sample,
        "add": add,
        "show": show,
        "run": run,
        "report": report,
        "escalate": escalate,
        "diff": diff_cmd,
        "apply": apply_cmd,
    }[args.cmd](args)


if __name__ == "__main__":
    main()
