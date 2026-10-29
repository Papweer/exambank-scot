"""The course's classification vocabulary, parsed from its taxonomy.md so the markdown stays the one source: its
"### CODE — Name" headings under "## Topics" are the units, the "- `UNIT.topic` — Name" lines the topics, and the
"## Relationships" section the relationship codes; the subject family's kinds of task (shared/classification/kinds/
<family>.md); and each relationship as the course's sheet prints it (relationships.json)."""
import os, re
from functools import lru_cache
from common import COURSE_DIR, SHARED_DIR, CONFIG, load_json

_UNIT_LINE = re.compile(r"### ([A-Z]+) — (.+)")
_TOPIC_LINE = re.compile(r"- `([A-Z]+\.[a-z_]+)` — ([^(]+)")
_FORMULA_GROUP = re.compile(r"^([A-Za-z][A-Za-z '&-]*?): (`.*)")     # (Chemistry's "Nature's chemistry")


@lru_cache(maxsize=None)
def load():
    """{units: {code: name}, topics: {code: name}, kinds, formulas: {group: [codes]}}"""
    units, topics, formulas, group, section = {}, {}, {}, None, None
    for line in open(os.path.join(COURSE_DIR, "taxonomy.md")):
        if line.startswith("## "):
            section = line[3:].split()[0]                  # (Topics, Relationships, Routine, Challenging)
            continue
        m = _UNIT_LINE.match(line)
        if m and section == "Topics":
            units[m.group(1)] = m.group(2).strip()
        m = _TOPIC_LINE.match(line)
        if m:
            topics[m.group(1)] = m.group(2).strip()
        if section == "Relationships":
            m = _FORMULA_GROUP.match(line.strip())
            if m:
                group = m.group(1)
                formulas[group] = re.findall(r"`([^`]+)`", m.group(2))
            elif line.startswith("`") and group:
                formulas[group] += re.findall(r"`([^`]+)`", line)
    return {"units": units, "topics": topics, "kinds": kinds()[0], "formulas": formulas}


@lru_cache(maxsize=None)
def kinds():
    """the subject family's kinds of task (shared/classification/kinds/<family>.md): (codes, the file's text)"""
    text = open(os.path.join(SHARED_DIR, "classification", "kinds", CONFIG["family"] + ".md")).read()
    bad = [c for c in re.findall(r"^- `([^`]+)`", text, re.M) if not re.fullmatch(r"[a-z_]+", c)]
    if bad:                                              # (a code the answers cannot carry: Geography's "case-study")
        raise SystemExit(f"kinds/{CONFIG['family']}.md: codes are lower-case letters and underscores, not {', '.join(bad)}")
    return re.findall(r"^- `([a-z_]+)`", text, re.M), text.split("\n", 1)[1].strip()


def formula_codes():
    return {c for codes in load()["formulas"].values() for c in codes}


@lru_cache(maxsize=None)
def relationships():
    """each relationship as the course's relationships sheet prints it: {code: {"tex": LaTeX} or {"text": words}}"""
    return {k: v for k, v in load_json(os.path.join(COURSE_DIR, "relationships.json"), {}).items() if not k.startswith("_")}
