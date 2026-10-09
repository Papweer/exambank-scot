"""Consistency checks across the pipeline data (run after editing catalogue / formulas / parts_meta / variants files).

  python tools/check.py        prints problems and exits non-zero if any are found
"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (CATALOGUE_DIR, FORMULAS_DIR, PARTS_META_DIR, VARIANTS_DIR, MIN_YEAR, year_of, question_id,
                    load_index, load_parts_index, is_mcq, load_json)
import taxonomy

problems = []


def problem(msg):
    problems.append(msg)


def main():
    tax = taxonomy.load()
    topics, kinds, codes = set(tax["topics"]), set(tax["kinds"]), taxonomy.formula_codes()
    all_ids = set()
    for path in sorted(glob.glob(os.path.join(CATALOGUE_DIR, "*.json"))):
        entries = json.load(open(path))
        if not entries:
            problem(f"{path}: empty")
            continue
        paper = entries[0]["paper"]
        if year_of(paper) < MIN_YEAR:
            continue
        indexed = {(e["part"], e["q"]) for e in load_index(paper)}
        catalogued = {(e["part"], e["q"]) for e in entries}
        if indexed != catalogued:
            problem(f"{paper}: catalogue questions {sorted(catalogued ^ indexed)} do not match the index")
        for e in entries:
            all_ids.add(question_id(paper, e["part"], e["q"]))
            if e["type"] != ("mcq" if is_mcq(paper, e["part"], e["q"]) else "written"):
                problem(f"{paper} {e['part']}/{e['q']}: type {e['type']} contradicts the paper layout")
            for t in e["topics"]:
                if t not in topics:
                    problem(f"{paper} {e['part']}/{e['q']}: unknown topic {t}")
            if e.get("kind") not in kinds:
                problem(f"{paper} {e['part']}/{e['q']}: unknown kind {e.get('kind')}")
            if e["in_spec"] not in ("yes", "partial", "no"):
                problem(f"{paper} {e['part']}/{e['q']}: bad in_spec {e['in_spec']}")

        formulas = load_json(os.path.join(FORMULAS_DIR, paper + ".json"), None)
        if formulas is None:
            problem(f"{paper}: no formulas file")
        else:
            if [(x["part"], x["q"]) for x in formulas] != [(e["part"], e["q"]) for e in entries]:
                problem(f"{paper}: formulas file does not list the same questions in the same order as the catalogue")
            for x in formulas:
                for c in x.get("formulas", []):
                    if c not in codes:
                        problem(f"{paper} {x['part']}/{x['q']}: unknown relationship code {c}")
                if not x.get("summary_clean"):
                    problem(f"{paper} {x['part']}/{x['q']}: missing summary_clean")

        meta = load_json(os.path.join(PARTS_META_DIR, paper[:-len("_paper")] + ".json"), None)
        pindex = load_parts_index(paper)
        if meta is None:
            problem(f"{paper}: no parts_meta file")
        else:
            marks_of = {f"{e['part']}_{e['q']}": e.get("marks") for e in entries}
            for key, parts in pindex.items():
                labels = {p["label"] for p in parts["parts"]} | {"whole"}
                parents = {p["parent"] for p in parts["parts"]}
                m = meta.get(key)
                if m is None:
                    problem(f"{paper} {key}: no part annotations")
                    continue
                for label, ann in m.items():
                    if label not in labels:
                        problem(f"{paper} {key}: annotated part {label} is not in the parts index")
                    if ann.get("topic") not in topics or ann.get("kind") not in kinds:
                        problem(f"{paper} {key} {label}: bad topic/kind")
                    if any(c not in codes for c in ann.get("formulas", [])):
                        problem(f"{paper} {key} {label}: unknown relationship code")
                    if bool(ann.get("depends_on")) != bool(ann.get("given")):
                        problem(f"{paper} {key} {label}: depends_on and given must go together")
                    for d in ann.get("depends_on", []):
                        if d not in m:
                            problem(f"{paper} {key} {label}: depends on unannotated part {d}")
                for p in parts["parts"]:
                    if p["label"] not in parents and p["label"] not in m:
                        problem(f"{paper} {key}: leaf part {p['label']} has no annotation")
                total = sum(a.get("marks") or 0 for a in m.values())
                if marks_of.get(key) and total != marks_of[key]:
                    problem(f"{paper} {key}: part marks sum to {total}, question has {marks_of[key]}")

    seen = set()
    for path in sorted(glob.glob(os.path.join(VARIANTS_DIR, "*.json"))):
        for fam in json.load(open(path)):
            for m in fam["members"]:
                if m in seen:
                    problem(f"{os.path.basename(path)}: {m} is in more than one family")
                seen.add(m)
                if m not in all_ids and year_of(m.split("_p")[0] + "_paper") >= MIN_YEAR:
                    problem(f"{os.path.basename(path)}: unknown question {m}")

    for p in problems:
        print(p)
    print(f"{len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
