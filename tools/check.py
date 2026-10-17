"""Consistency checks across the pipeline data (run after editing a classification file or the course's vocabulary).

  python tools/check.py        prints problems and exits non-zero if any are found
"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import COURSE_DIR, CLASSIFICATION_DIR, MIN_YEAR, year_of, load_index, load_parts_index, is_mcq, load_json
import catalogue, taxonomy

problems = []


def problem(msg):
    problems.append(msg)


def main():
    tax = taxonomy.load()
    topics, kinds, codes = set(tax["topics"]), set(tax["kinds"]), taxonomy.formula_codes()
    skills = {t for t in topics if t.startswith("SKILLS.")}
    shown = set(load_json(os.path.join(COURSE_DIR, "relationships.json"), {})) - {"_about"}
    for c in sorted(codes - shown):
        problem(f"relationships.json: no LaTeX or words for {c}")
    for c in sorted(shown - codes):
        problem(f"relationships.json: {c} is no taxonomy code")
    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        if year_of(paper) < MIN_YEAR:
            continue
        entries = json.load(open(path))
        if [(e["part"], e["q"]) for e in entries] != [(e["part"], e["q"]) for e in load_index(paper)]:
            problem(f"{paper}: the questions are not the index's, in its order")
        pindex = load_parts_index(paper)
        for e in entries:
            at = f"{paper} {e['part']}/{e['q']}"
            if e["type"] != ("mcq" if is_mcq(paper, e["part"], e["q"]) else "written"):
                problem(f"{at}: type {e['type']} contradicts the paper layout")
            indexed = pindex.get(f"{e['part']}_{e['q']}", {}).get("parts", [])
            mine = [p["label"] for p in e["parts"]]
            if mine != ["q"]:
                if e["type"] == "mcq":
                    problem(f"{at}: a multiple-choice question with parts")
                if mine != [p["label"] for p in indexed if p["label"] in mine]:
                    problem(f"{at}: parts {mine} are not the parts index's, in its order")
            if sum(p["marks"] for p in e["parts"]) != e["marks"]:     # (a part marked with another: no marks of its own)
                problem(f"{at}: part marks sum to {sum(p['marks'] for p in e['parts'])}, the question has {e['marks']}")
            for i, p in enumerate(e["parts"]):
                if "topic" not in p:
                    continue
                if p["topic"] not in topics or not set(p["skills"]) <= skills or p["kind"] not in kinds:
                    problem(f"{at} {p['label']}: unknown topic, skill or kind")
                if not set(p["relationships"]) <= codes:
                    problem(f"{at} {p['label']}: unknown relationship code")
                if not set(p["depends_on"]) <= set(mine[:i]):
                    problem(f"{at} {p['label']}: depends on {p['depends_on']}, not all of them earlier parts")
                if p["given"] and not p["depends_on"]:              # (one with no given: it needs a drawn graph)
                    problem(f"{at} {p['label']}: a given, but it depends on no part")
            if e.get("on_course", "yes") not in ("yes", "partial", "no"):
                problem(f"{at}: on_course {e['on_course']}")
    kept, _ = catalogue.merge_identical(catalogue.load())
    unlabelled = [e["id"] for e in kept if "on_course" not in e or not all("topic" in p for p in e["parts"])]
    if unlabelled:
        problem(f"{len(unlabelled)} questions on the site without every label (tools/classify.py run, then merge): "
                f"{' '.join(unlabelled[:5])}")

    for p in problems:
        print(p)
    print(f"{len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
