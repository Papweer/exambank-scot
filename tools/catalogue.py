"""The question catalogue: every question of the course's papers as its classification file holds it, with the labels
a question takes from its parts, identical questions merged.

A question in classification/<paper>.json has: part, q, type, marks, its marked parts (a multiple-choice question, or
a written one not split into parts, is one part "q"), each with its label, marks and the fields of
shared/classification/fields.md, and whether the question is on the course (on_course, course_note). A repeat of a
question kept elsewhere has its facts only. load() adds: paper, id, the question's text and its labels from its parts'
(labels()); merge_identical() adds also_in.
"""
import difflib, glob, json, os, re
from common import CLASSIFICATION_DIR, SERIES, year_of, series_of, source_label, question_id, question_entry

SERIES_RANK = {s["id"]: i for i, s in enumerate(SERIES)}   # which copy of a repeated question to keep: the newest series'


def labels(e):
    """a question's labels from its parts' (fields.md): its topics and skills, the content unit and the kind with
    most marks, every relationship; routine and challenging only for a question that is one part, as its part's
    ({} when unlabelled)"""
    parts = [p for p in e["parts"] if "topic" in p]
    if not parts:
        return {}
    units, kinds = {}, {}
    for p in parts:
        u = p["topic"].split(".")[0]
        units[u] = units.get(u, 0) + p["marks"]
        kinds[p["kind"]] = kinds.get(p["kind"], 0) + p["marks"]
    content = {u: m for u, m in units.items() if u != "SKILLS"} or units
    one = [p["label"] for p in e["parts"]] == ["q"]
    return {"unit": max(content, key=content.get), "kind": max(kinds, key=kinds.get),
            "topics": list(dict.fromkeys(t for p in parts for t in [p["topic"], *p["skills"]])),
            "relationships": list(dict.fromkeys(r for p in parts for r in p["relationships"])),
            **({"routine": parts[0]["routine"], "challenging": parts[0]["challenging"]} if one else {})}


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


def load():
    """every question of the course's papers, with its paper, id, text and labels"""
    out = []
    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        for e in json.load(open(path)):
            e.update(paper=paper, id=question_id(paper, e["part"], e["q"]),
                     text=question_entry(paper, e["part"], e["q"])["text"], **labels(e))
            out.append(e)
    return out


def merge_identical(entries, mcq_threshold=0.9, written_threshold=0.85, found=False):
    """drop repeats of the same question (re-used across papers, or printed in both the old and the revised Higher
    of one year), keeping the copy from the cleanest series. The merges are reviewed data since stage 0
    (classification/identical.json, which tools/oracle.py wrote): they apply as they stand; found (oracle.py) finds
    them anew, two questions the same when their words mostly overlap, or their characters nearly all do (a written
    question must also carry the same marks: the two Highers sometimes shared a stem with different parts). Returns
    (kept, merged_into) where merged_into maps a dropped id to the kept id; kept entries list the other sources in
    also_in."""
    ordered = sorted(entries, key=lambda e: (SERIES_RANK[series_of(e["paper"])], -year_of(e["paper"])))
    path = os.path.join(CLASSIFICATION_DIR, "identical.json")
    if not found and os.path.exists(path):
        merged_into = json.load(open(path))["merged"]
        by_id = {e["id"]: e for e in ordered}
        kept = [e for e in ordered if e["id"] not in merged_into]
        for e in kept:
            e.setdefault("also_in", [])
        for e in ordered:
            if e["id"] in merged_into and merged_into[e["id"]] in by_id:
                by_id[merged_into[e["id"]]]["also_in"].append(source_label(e["paper"], e["part"], e["q"]))
        return kept, {k: v for k, v in merged_into.items() if k in by_id}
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
