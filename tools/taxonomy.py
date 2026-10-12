"""The classification vocabulary, parsed from the course's taxonomy.md so the markdown stays the single source of truth."""
import os, re
from functools import lru_cache
from common import COURSE_DIR

UNITS = {"ODU": "Our Dynamic Universe", "PW": "Particles and Waves", "ELEC": "Electricity",
         "SKILLS": "Skills", "OFF": "Off-spec (old course)"}
KINDS = ["recall", "formula", "graph", "calculation", "explanation", "experimental", "open"]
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
    return {"units": UNITS, "topics": topics, "kinds": KINDS, "series": SERIES, "formulas": formulas}


def topic_order():
    return list(load()["topics"])


def topic_name(code):
    return load()["topics"].get(code, code)


def formula_codes():
    return {c for codes in load()["formulas"].values() for c in codes}
