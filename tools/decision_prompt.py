"""Prompt assembly and vocabulary parsing for Gemini Decision 2 (docs/courses/decision.md)."""
from functools import lru_cache
import hashlib, os, re, sys

from common import COURSE_DIR, CONFIG, SHARED_DIR
import classify, taxonomy

PROMPT = os.path.join(COURSE_DIR, "decision.md")
_HEAD_RE = re.compile(r"^([A-Z][A-Z ,]+)\n\n(.*?)(?=\n[A-Z][A-Z ,]+(?:\n|\Z)|\Z)", re.S | re.M)
_YEAR_RE = re.compile(r"\b20[0-2]\d\b")
_REPORT_META_RE = re.compile(r"\bcourse_reports\.json\b|\btools/reports\.py\b|\bdefine \"most\"|\bInternet Archive\b")


def parse_sections(text):
    """ordered {HEADING: body} from a prompt file, plus any text before the first heading"""
    first = _HEAD_RE.search(text)
    preamble = text[:first.start()].strip() if first else text.strip()
    return preamble, {m.group(1).strip(): m.group(2).strip() for m in _HEAD_RE.finditer(text)}


def section(text, head, required=True):
    """a prompt section's body: from its capital heading to the next one"""
    val = parse_sections(text)[1].get(head)
    if val is None and required:
        sys.exit(f"prompt has no {head} section")
    return val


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
    return out + ([cur] if cur else [])


def _trailing_paren_split(rest):
    """split 'Name (detail)' into (Name, detail) only when the first '(' matches the final ')'"""
    if not rest.endswith(")") or "(" not in rest:
        return None
    start, depth = rest.index("("), 0
    for i in range(start, len(rest)):
        depth += (rest[i] == "(") - (rest[i] == ")")
        if depth == 0:
            return (rest[:start].strip(), rest[start + 1:-1].strip()) if i == len(rest) - 1 and start else None
    return None


def _topic_list_from_taxonomy(vocab):
    """build TOPIC LIST lines from courses/<course>/taxonomy.md"""
    entries = [(m.group(1), m.group(2).strip())
               for raw in classify.section(vocab, "Topics").splitlines()
               if (m := re.match(r"^- `([A-Z]+\.[a-z_]+)`\s*—\s*(.+)$", raw.strip()))]
    lines = []
    for code, rest in entries:
        pm = _trailing_paren_split(rest)
        if pm:
            lines.append(f"- `{code}`: {pm[0].rstrip('.')}. {pm[1].rstrip('.')}.")
        elif ": " in rest and len(rest.split(": ", 1)[1]) > 40:
            name, detail = rest.split(": ", 1)
            lines.append(f"- `{code}`: {name.strip().rstrip('.')}. {detail.strip().rstrip('.')}.")
        else:
            lines.append(f"- `{code}`: {rest.rstrip('.')}.")
    return "\n".join(lines)


def _strip_year_parens(text):
    """drop top-level (...) spans citing a report year, handling nested part-label parentheses"""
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
    """clean taxonomy.md's Challenging section: principles lead, drop report meta-text and year citations"""
    body = classify.section(vocab, "Challenging")
    if not body:
        return None
    kept = []
    for para in body.split("\n\n"):
        if _REPORT_META_RE.search(para) and not para.lstrip().startswith(("-", "Not challenging", "Challenging", "Most candidates", "Only some")):
            continue
        cleaned = re.sub(r"\s*\(\s*`(?:true|false)`\s*\)", "", _strip_year_parens(para))
        cleaned = re.sub(r" {2,}", " ", re.sub(r"(\n) (?![ -])", r"\1", re.sub(r" +([,.;:])", r"\1", cleaned))).strip()
        if cleaned:
            kept.append(cleaned)
    lead = (
        "A part is challenging when fewer than half of a typical year's candidates would gain its marks: the course "
        "reports' 'some' or 'a few' candidates. Judge from the task and the traps its marks turn on, not from length "
        "or an unusual setting. Standard practised tasks stay not challenging."
    )
    return lead + ("\n\n" + "\n\n".join(kept) if kept else "")


def _relationships_from_taxonomy(vocab):
    """fields.md's rule, then taxonomy.md's notes and codes, less the line on how a text answer writes none"""
    if not taxonomy.formula_codes():
        return None
    rule = classify.section(open(os.path.join(SHARED_DIR, "classification", "fields.md")).read(), "Relationships")
    listed = re.sub(r"^Use `\[\]`.*\n?", "", classify.section(vocab, "Relationships"), flags=re.M).strip()
    return f"{rule.strip()}\n\n{listed}"


def relationship_codes(prompt):
    """the course's relationship codes, in its list's order, when the prompt defines them"""
    if section(prompt, "RELATIONSHIPS", required=False) is None:
        return []
    return list(dict.fromkeys(c for codes in taxonomy.load()["formulas"].values() for c in codes))


def _taxonomy_intro_notes(vocab):
    """split intro prose before taxonomy.md's topic list into (topics, kinds) guidance paragraphs"""
    body = classify.section(vocab, "Topics")
    intro = re.split(r"(?:^|\n)(?:### |- `[A-Z]+\.)", body, maxsplit=1)[0].strip() if body else ""
    t_notes, k_notes = [], []
    for para in re.split(r"\n\s*\n", intro) if intro else []:
        cleaned = re.sub(r",?\s*\b20[0-2]\d\s+Q\d+(?:\([a-z0-9]+\))*", "", para.strip())
        cleaned = re.sub(r" {2,}", " ", re.sub(r" +([,.;:])", r"\1", cleaned)).strip()
        if not cleaned:
            continue
        if re.match(r"^(Kinds in this course|In (?:National 5|Higher|Advanced Higher):)", cleaned):
            k_notes.append(cleaned)
        else:
            t_notes.append(cleaned)
    return t_notes, k_notes


def assemble_prompt(path=None, no_topic=False):
    """assemble a Decision 2 prompt from taxonomy.md and shared/classification/, with any section in
    courses/<course>/decision.md overriding its generated counterpart (or --prompt used verbatim)."""
    if path:
        return open(path).read()
    preamble, overrides = parse_sections(open(PROMPT).read()) if os.path.exists(PROMPT) else ("", {})
    name = CONFIG["name"]
    vocab = open(os.path.join(COURSE_DIR, "taxonomy.md")).read()
    fields_text = open(os.path.join(SHARED_DIR, "classification", "fields.md")).read() if classify.MATERIALS else ""
    topic_list = "" if no_topic else _topic_list_from_taxonomy(vocab)
    has_skills = (not no_topic) and any(t.startswith("SKILLS.") for t in taxonomy.load()["topics"])
    t_notes, k_notes = _taxonomy_intro_notes(vocab)

    intro = preamble or (
        f"You label questions from SQA {name} exam papers (now set by Qualifications Scotland) for a question bank. "
        f"Teachers use the labels to build papers, and pupils use them to practise. Judge each label as an experienced "
        f"{name} teacher and marker would: one who knows the current course, its past papers and the course reports."
    )
    topics_body = "" if no_topic else "\n\n".join(filter(None, [
        "A part's main topic is the topic from TOPIC LIST that its marks primarily test. Most parts need one topic. "
        "A part needs a second content topic besides its main topic only when a pupil who has learned every other "
        "topic of the course, but not that second topic, couldn't gain all its marks. Earlier levels of the same "
        "subject and tools taught inside the main topic add no extra topic.",
        "A part needs a `SKILLS` topic when a mark specifically tests that skill. The main topic is a content topic "
        "whenever any mark needs something the course teaches, even when most of its marks test a skill. A part takes "
        "a skill as its main topic only when none of its marks does: a value read from a graph, a mean, or a control "
        "that any experiment would have." if has_skills else "",
        "The `OFF` topics are content the current course no longer teaches. A part takes an `OFF` topic when "
        "its marks test that dropped content itself, whatever the paper's age." if "- `OFF." in topic_list else "",
        *t_notes,
    ]))
    _, kinds_text = taxonomy.kinds()
    kinds_intro = kinds_text.split("\n- `", 1)[0].strip()
    kinds_body = "\n\n".join(filter(None, [kinds_intro, "\n".join(_collapse_bullets(kinds_text)), *k_notes]))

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
        *([] if no_topic else [("TOPICS", topics_body), ("TOPIC LIST", topic_list)]),
        ("KIND OF TASK", kinds_body),
        ("RELATIONSHIPS", _relationships_from_taxonomy(vocab)),
        ("DEPENDS ON",
         "A part depends on an earlier part when it can't be answered or understood without it: it uses that part's "
         "result (a value or conclusion that part asked the candidate to find, or a 'show that' value), or asks about "
         "that part's working or answer. A part doesn't depend on one it only shares the stem or sources with.\n\n"
         "When a paper leaves out the parts a part depends on, it prints a sentence in their place: the given. The "
         "given states each result the part needs, with the value from the marking instructions' answer to that part "
         "and its unit. A part that needs the candidate's own graph, drawing or open choice has no given."),
    ]
    if classify.MATERIALS:
        defaults.append(("MATERIAL", classify.section(fields_text, "Material")))
    if "challenging" not in classify.UNLABELLED and (ch_body := _challenging_from_taxonomy(vocab)):
        defaults.append(("CHALLENGING", ch_body))

    parts, emitted = [intro], set()
    for head, body in defaults:
        if val := overrides.get(head, body):
            parts.append(f"{head}\n\n{val}")
            emitted.add(head)
    skip = ({"THE QUESTION"}
            | ({"TOPICS", "TOPIC LIST"} if no_topic else set())
            | ({"CHALLENGING"} if "challenging" in classify.UNLABELLED else set())
            | (set() if classify.MATERIALS else {"MATERIAL"}))
    for head, val in overrides.items():
        if head not in emitted and head not in skip and val:
            parts.append(f"{head}\n\n{val}")
    return "\n\n".join([*parts, "THE QUESTION"]) + "\n"


def _short_topic_name(code, rest, tax_topics):
    """Short choice label for a topic: prefer taxonomy.md's name when the prompt line starts with it, avoiding splits
    inside abbreviations like 'a.c. circuits' or 'Donald S. Murray'."""
    name = tax_topics.get(code, "")
    if name:
        bare = name.rstrip(".")
        if rest == name or rest == bare or rest.startswith(bare + "."):
            return name
    return re.split(r"(?<!\b[A-Z])(?<!\b[ad]\.c)\. ", rest, maxsplit=1)[0]


@lru_cache(maxsize=8)
def vocabulary(prompt):
    """({topic: short name}, {kind: short name}); stops on codes absent from taxonomy.md"""
    raw_topics = dict(re.findall(r"^- `(\w+\.\w+)`: (.*)$", section(prompt, "TOPIC LIST", required=False) or "", re.M))
    raw_kinds = dict(re.findall(r"^- `(\w+)`: (.*)$", section(prompt, "KIND OF TASK"), re.M))
    known, kind_codes, _ = classify.vocabulary()
    bad = (set(raw_topics) - set(known)) | (set(raw_kinds) - set(kind_codes))
    if bad:
        sys.exit(f"prompt has codes the taxonomy doesn't: {' '.join(sorted(bad))}")
    tax_topics = taxonomy.load()["topics"]
    return ({t: _short_topic_name(t, d, tax_topics) for t, d in raw_topics.items()},
            {k: re.split(r"[.:;(]\s|, with ", d)[0] for k, d in raw_kinds.items()})


def prompt_hash(text):
    return hashlib.sha256(text.encode()).hexdigest()[:12]
