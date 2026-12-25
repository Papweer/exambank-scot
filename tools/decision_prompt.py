"""Prompt assembly and vocabulary parsing for Gemini Decision 2 (docs/courses/decision.md)."""
from collections import Counter
from functools import lru_cache
import hashlib, os, re, sys

from common import COURSE_DIR, CONFIG, SHARED_DIR, catalogue
import classify, taxonomy
from decision_eval import load_current_map

PROMPT = os.path.join(COURSE_DIR, "decision.md")
SHARED = os.path.join(SHARED_DIR, "classification", "decision.md")
FAMILY = os.path.join(SHARED_DIR, "classification", "decision", CONFIG["family"] + ".md")
_HEAD_RE = re.compile(r"^([A-Z][A-Z ,]+)\n\n(.*?)(?=\n[A-Z][A-Z ,]+(?:\n|\Z)|\Z)", re.S | re.M)
_TOPIC_RE = re.compile(r"^- `([A-Z]+\.[a-z_]+)`: (.+)$", re.M)
COURSE_SECTIONS = ("TOPICS", "TOPIC LIST", "KIND OF TASK", "CHALLENGING")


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


def course_sections():
    """the course's own instructions, or its family's where its courses share them; stops on a heading or a topic that
    doesn't belong, and on a topic left out"""
    path = PROMPT if os.path.exists(PROMPT) else FAMILY
    if not os.path.exists(path):
        sys.exit(f"{CONFIG['name']} has no decision.md")
    preamble, own = parse_sections(open(path).read())
    if preamble or (odd := set(own) - set(COURSE_SECTIONS)):
        sys.exit(f"{path}: only {', '.join(COURSE_SECTIONS)} belong here: {preamble[:60] or ' '.join(sorted(odd))}")
    listed, topics = [c for c, _ in _TOPIC_RE.findall(own.get("TOPIC LIST", ""))], taxonomy.load()["topics"]
    if sorted(listed) != sorted(topics):
        sys.exit(f"{path}: TOPIC LIST isn't taxonomy.md's: {' '.join(sorted(set(listed) ^ set(topics))) or 'a topic twice'}")
    return own


def _topic_list(own):
    """TOPIC LIST with each topic's name from taxonomy.md, under its unit's"""
    tax, body = taxonomy.load(), dict(_TOPIC_RE.findall(own["TOPIC LIST"]))
    return "\n\n".join(
        "\n".join([f"{unit}: {name}", *(f"- `{t}`: {tax['topics'][t].rstrip('.')}. {body[t]}"
                                       for t in tax["topics"] if t.startswith(unit + "."))])
        for unit, name in tax["units"].items())


def _kinds():
    """fields.md's rule, then the family's kinds, each on one line, after any text of its own"""
    rule = classify.section(open(os.path.join(SHARED_DIR, "classification", "fields.md")).read(), "Kind")
    intro, _, listed = ("\n" + taxonomy.kinds()[1]).partition("\n- `")
    lines = [" ".join(x.split()).replace("` — ", "`: ", 1) for x in listed.split("\n- `")]
    return "\n\n".join(filter(None, [rule.strip(), intro.strip(), "\n".join(f"- `{x}" for x in lines)]))


def _relationships():
    """fields.md's rule, then taxonomy.md's notes and codes, a code that shows no formula of its own with its printed one"""
    if not taxonomy.formula_codes():
        return None
    rule = classify.section(open(os.path.join(SHARED_DIR, "classification", "fields.md")).read(), "Relationships")
    vocab = open(os.path.join(COURSE_DIR, "taxonomy.md")).read()
    notes, _, listed = classify.section(vocab, "Relationships").strip().partition("\n\n")
    printed = taxonomy.relationships()

    def gloss(m):
        r = printed.get(m[1])
        return m[0] if not r or re.search("[=≥]", m[1]) else f"{m[0]} ({'$' + r['tex'] + '$' if 'tex' in r else r['text']})"

    return "\n\n".join([rule.strip(), notes, re.sub(r"`([^`]+)`(?=,|$)", gloss, listed, flags=re.M)])


def relationship_codes(prompt):
    """the course's relationship codes, in its list's order, when the prompt defines them"""
    if section(prompt, "RELATIONSHIPS", required=False) is None:
        return []
    return list(dict.fromkeys(c for codes in taxonomy.load()["formulas"].values() for c in codes))


def lacks_challenging(part):
    """whether a run asks for the part's `challenging`: one already set never changes"""
    return "challenging" not in classify.UNLABELLED and part.get("challenging") is None


def _some_lack_challenging():
    now = {(qid, p["label"]): p for qid, e in load_current_map().items() for p in e.get("parts", [])}
    return any(lacks_challenging(now.get((e["id"], label), {})) for e in catalogue() for label, _ in classify.units(e))


def assemble_prompt(path=None, no_topic=False):
    """the shared instructions with the course's own under the same headings (or --prompt used verbatim)"""
    if path:
        return open(path).read()
    intro, shared = parse_sections(open(SHARED).read())
    own, topics = course_sections(), taxonomy.load()["topics"]
    join = lambda *bodies: "\n\n".join(filter(None, bodies))
    has = lambda unit: any(t.startswith(unit + ".") for t in topics)
    fields = open(os.path.join(SHARED_DIR, "classification", "fields.md")).read()
    sections = {
        "HOW THE QUESTION IS GIVEN": shared["HOW THE QUESTION IS GIVEN"],
        "TOPICS": not no_topic and join(shared["TOPICS"], has("SKILLS") and shared["SKILLS TOPICS"],
                                        has("OFF") and shared["OFF TOPICS"], own.get("TOPICS")),
        "TOPIC LIST": not no_topic and _topic_list(own),
        "KIND OF TASK": join(_kinds(), own.get("KIND OF TASK")),
        "RELATIONSHIPS": _relationships(),
        "DEPENDS ON": shared["DEPENDS ON"],
        "MATERIAL": classify.MATERIALS and classify.section(fields, "Material"),
        "CHALLENGING": _some_lack_challenging() and join(shared["CHALLENGING"], own.get("CHALLENGING")),
    }
    parts = [intro.replace("{course}", CONFIG["name"]), *(f"{h}\n\n{body}" for h, body in sections.items() if body)]
    return "\n\n".join([*parts, "THE QUESTION"]) + "\n"


@lru_cache(maxsize=8)
def vocabulary(prompt):
    """({topic: name}, {kind: short name}): a topic whose name another unit also uses has its unit's after it"""
    listed = dict(re.findall(r"^- `(\w+\.\w+)`: (.*)$", section(prompt, "TOPIC LIST", required=False) or "", re.M))
    kinds = dict(re.findall(r"^- `(\w+)`: (.*)$", section(prompt, "KIND OF TASK"), re.M))
    tax = taxonomy.load()
    if bad := (set(listed) - set(tax["topics"])) | (set(kinds) - set(tax["kinds"])):
        sys.exit(f"prompt has codes the taxonomy doesn't: {' '.join(sorted(bad))}")
    names = {t: tax["topics"][t] for t in listed}
    count = Counter(names.values())
    return ({t: f"{n} ({tax['units'][t.split('.')[0]]})" if count[n] > 1 else n for t, n in names.items()},
            {k: re.split(r"[.:;(]\s|, with ", d)[0] for k, d in kinds.items()})


def prompt_hash(text):
    return hashlib.sha256(text.encode()).hexdigest()[:12]
