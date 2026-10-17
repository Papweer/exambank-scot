"""The classification vocabulary, parsed from the course's taxonomy.md so the markdown stays the single source of truth."""
import os, re
from functools import lru_cache
from common import COURSE_DIR, SHARED_DIR, load_json

UNITS = {"ODU": "Our Dynamic Universe", "PW": "Particles and Waves", "ELEC": "Electricity",
         "SKILLS": "Skills", "OFF": "Off-spec (old course)"}
SERIES = {"current": "Higher (2019-)", "cfe": "Higher CfE (2015-18)", "revised": "Revised Higher (2012-15)",
          "old": "Old Higher (2007-15)"}

_TOPIC_LINE = re.compile(r"- `([A-Z]+\.[a-z_]+)` — ([^(]+)")
_FORMULA_GROUP = re.compile(r"^([A-Za-z ]+?): (`.*)")


@lru_cache(maxsize=None)
def load():
    """{units, topics: {code: name}, kinds, series, formulas: {group: [codes]}}"""
    topics, formulas, group, in_formulas = {}, {}, None, False
    for line in open(os.path.join(COURSE_DIR, "taxonomy.md")):
        m = _TOPIC_LINE.match(line)
        if m:
            topics[m.group(1)] = m.group(2).strip()
        if line.startswith("## Relationships"):
            in_formulas = True
        elif line.startswith("## "):
            in_formulas = False
        elif in_formulas:
            m = _FORMULA_GROUP.match(line.strip())
            if m:
                group = m.group(1)
                formulas[group] = re.findall(r"`([^`]+)`", m.group(2))
            elif line.startswith("`") and group:
                formulas[group] += re.findall(r"`([^`]+)`", line)
    return {"units": UNITS, "topics": topics, "kinds": kinds()[0], "series": SERIES, "formulas": formulas}


def course():
    """the course's course.json: its id, name, level, subject and family"""
    return load_json(os.path.join(COURSE_DIR, "course.json"))


@lru_cache(maxsize=None)
def kinds():
    """the subject family's kinds of task (shared/classification/kinds/<family>.md): (codes, the file's text)"""
    text = open(os.path.join(SHARED_DIR, "classification", "kinds", course()["family"] + ".md")).read()
    return re.findall(r"^- `([a-z_]+)`", text, re.M), text.split("\n", 1)[1].strip()


def formula_codes():
    return {c for codes in load()["formulas"].values() for c in codes}
