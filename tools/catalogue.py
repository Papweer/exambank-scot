"""The question catalogue: classification merged with relationships and part annotations, identical questions merged.

A catalogue entry (from the course's catalogue/<paper>.json) has: paper, part, q, type, marks, unit, topics, kind, difficulty,
simple, in_spec, spec_notes, summary, parts. load() adds: id, formulas (from the course's formulas/) and the question
text; merge_identical() adds also_in.
"""
import difflib, glob, json, os, re
from common import (CATALOGUE_DIR, FORMULAS_DIR, PARTS_META_DIR, MIN_YEAR,
                    year_of, series_of, source_label, question_id, question_entry, load_json)

SERIES_RANK = {"current": 0, "cfe": 1, "revised": 2, "old": 3}   # which copy of a repeated question to keep


def _body(text):
    """the question's text without its printed number"""
    return re.sub(r"^\s*\d+\.\s*", "", text)


def _tokens(text):
    return set(re.findall(r"[a-z]{3,}|\d+", _body(text).lower()))


def _jaccard(a, b):
    return len(a & b) / max(1, len(a | b))


def _same_text(a, b, threshold=0.95):
    """the two texts are the same question set twice (characters compared without spaces: old papers glue words)"""
    sa, sb = (re.sub(r"\s+", "", _body(t).lower()) for t in (a, b))
    return difflib.SequenceMatcher(None, sa, sb, autojunk=False).ratio() >= threshold


def load(min_year=MIN_YEAR):
    """all catalogue entries from papers of min_year onwards, with id / formulas / text attached"""
    out = []
    for path in sorted(glob.glob(os.path.join(CATALOGUE_DIR, "*.json"))):
        entries = json.load(open(path))
        if not entries or year_of(entries[0]["paper"]) < min_year:
            continue
        paper = entries[0]["paper"]
        formulas = {(x["part"], x["q"]): x for x in load_json(os.path.join(FORMULAS_DIR, paper + ".json"), [])}
        for e in entries:
            e["id"] = question_id(paper, e["part"], e["q"])
            e["formulas"] = formulas.get((e["part"], e["q"]), {}).get("formulas", [])
            e["text"] = question_entry(paper, e["part"], e["q"])["text"]
            e["marks"] = e.get("marks") or (1 if e["type"] == "mcq" else 0)
            out.append(e)
    return out


def parts_meta(paper):
    """{'<part>_<q>': {label: {marks, topic, formulas, kind, depends_on, given}}} for one paper"""
    return load_json(os.path.join(PARTS_META_DIR, paper[:-len("_paper")] + ".json"), {})


def merge_identical(entries, mcq_threshold=0.9, written_threshold=0.85):
    """drop repeats of the same question (re-used across papers, or printed in both the old and the revised Higher
    of one year), keeping the copy from the cleanest series. Two questions are the same when their words mostly
    overlap, or their characters nearly all do (a written question must also carry the same marks: the two Highers
    sometimes shared a stem with different parts). Returns (kept, merged_into) where merged_into maps a dropped id
    to the kept id; kept entries list the other sources in also_in."""
    ordered = sorted(entries, key=lambda e: (SERIES_RANK[series_of(e["paper"])], -year_of(e["paper"])))
    kept, merged_into, tokens = [], {}, {}
    for e in ordered:
        t = _tokens(e["text"])
        limit = mcq_threshold if e["type"] == "mcq" else written_threshold
        def same(k):
            j = _jaccard(t, tokens[k["id"]])
            return j >= limit or (j >= 0.7 and (e["type"] == "mcq" or k["marks"] == e["marks"]) and _same_text(k["text"], e["text"]))
        dup = next((k for k in kept if k["type"] == e["type"] and same(k)), None)
        if dup:
            dup.setdefault("also_in", []).append(source_label(e["paper"], e["part"], e["q"]))
            merged_into[e["id"]] = dup["id"]
        else:
            e.setdefault("also_in", [])
            kept.append(e)
            tokens[e["id"]] = t
    return kept, merged_into

