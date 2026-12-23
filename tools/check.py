"""Consistency checks across the pipeline data (run after editing a classification file or the course's vocabulary).

  python tools/check.py        prints problems and exits non-zero if any are found
"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import CLASSIFICATION_DIR, load_index, load_parts_index, is_mcq, catalogue, question_id, alternatives, load_paper_index
import decision_prompt, taxonomy

problems = []


def problem(msg):
    problems.append(msg)


def main():
    tax = taxonomy.load()
    topics, kinds, codes = set(tax["topics"]), set(tax["kinds"]), taxonomy.formula_codes()
    skills = {t for t in topics if t.startswith("SKILLS.")}
    has_off = any(t.startswith("OFF.") for t in topics)
    shown = set(taxonomy.relationships())
    for c in sorted(codes - shown):
        problem(f"relationships.json: no LaTeX or words for {c}")
    for c in sorted(shown - codes):
        problem(f"relationships.json: {c} is no taxonomy code")
    try:
        decision_prompt.course_sections()
    except SystemExit as e:
        problem(e)
    labelled = {}
    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        entries = json.load(open(path))
        labelled.update({question_id(paper, e["part"], e["q"]): "on_course" in e and all("topic" in p for p in e["parts"])
                         for e in entries})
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
            lettered = any(x["part"] == e["part"] and x["q"] == e["q"] and x.get("alternatives") for x in load_paper_index(paper[:-len("_paper")])["questions"])
            alts = alternatives(e["parts"], lettered)               # (alternatives: each one's marks are the question's)
            if alts and set(alts.values()) != {e["marks"]}:
                problem(f"{at}: alternatives of {alts} marks, the question has {e['marks']}")
            elif not alts and sum(p["marks"] for p in e["parts"]) != e["marks"]:     # (a part marked with another: none of its own)
                problem(f"{at}: part marks sum to {sum(p['marks'] for p in e['parts'])}, the question has {e['marks']}")
            for i, p in enumerate(e["parts"]):
                if "topic" not in p:
                    continue
                if p["topic"] not in topics or not set(p["skills"]) <= skills or p["kind"] not in kinds:
                    problem(f"{at} {p['label']}: unknown topic, skill or kind")
                if p["topic"].startswith("SKILLS.") and p["topic"] not in p["skills"]:   # (fields.md: its skill as its topic too)
                    problem(f"{at} {p['label']}: topic {p['topic']} not among its skills")
                sec = p.get("secondary_topics", [])
                if sec:
                    if not isinstance(sec, list) or len(sec) != len(set(sec)):
                        problem(f"{at} {p['label']}: secondary_topics must be a unique list")
                    elif any(t not in topics or t == p["topic"] or t.startswith(("SKILLS.", "OFF.")) for t in sec):
                        problem(f"{at} {p['label']}: invalid secondary_topics {sec}")
                    elif p["topic"].startswith("OFF."):
                        problem(f"{at} {p['label']}: off-course part has secondary_topics {sec}")
                if not set(p["relationships"]) <= codes:
                    problem(f"{at} {p['label']}: unknown relationship code")
                if not set(p["depends_on"]) <= set(mine[:i]):
                    problem(f"{at} {p['label']}: depends on {p['depends_on']}, not all of them earlier parts")
                if p["given"] and not p["depends_on"]:              # (one with no given: it needs a drawn graph)
                    problem(f"{at} {p['label']}: a given, but it depends on no part")
            if e.get("on_course", "yes") not in ("yes", "partial", "no"):
                problem(f"{at}: on_course {e['on_course']}")
            # on_course against the parts' topics: "no" with a part on the course,
            # "partial" without a marked part off it and one on it (a question of one marked part is yes or no), "yes" with
            # a marked part off it, anything but "yes" in a course whose taxonomy has no OFF topic
            got = [p for p in e["parts"] if "topic" in p]
            off = [p["topic"].startswith("OFF.") for p in got]
            marked = [o for p, o in zip(got, off) if p["marks"] > 0]
            if e.get("on_course") in ("no", "partial") and not has_off:
                problem(f"{at}: on_course {e['on_course']}, but the course's taxonomy has no OFF topic")
            elif e.get("on_course") == "no" and got and not all(off):
                problem(f"{at}: on_course no, but {[p['label'] for p, o in zip(got, off) if not o]} on the course")
            elif e.get("on_course") == "partial" and got and all(marked):
                problem(f"{at}: on_course partial, but every marked part off it")
            elif e.get("on_course", "yes") == "yes" and any(marked):
                problem(f"{at}: on_course yes, but {[p['label'] for p, o in zip(got, off) if o and p['marks'] > 0]} off it")
            elif e.get("on_course") == "partial" and got and not any(marked):
                problem(f"{at}: on_course partial, but no marked part off it" + (" (one marked part: yes or no)" if len(marked) == 1 else ""))
    # identical copies (identical.json): the same facts (type, marks, parts and their marks), and never two of one paper,
    # whose alternative sections print a question twice (AH Computing Science 2025's Database and Web)
    facts = {question_id(os.path.basename(f)[:-len(".json")], e["part"], e["q"]): (e["type"], e["marks"], [(p["label"], p["marks"]) for p in e["parts"]])
             for f in glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json")) for e in json.load(open(f))}
    same = os.path.join(CLASSIFICATION_DIR, "identical.json")   # (a course with no question set twice has none)
    merged = json.load(open(same)).get("merged", {}) if os.path.exists(same) else {}
    for dropped, kept in sorted(merged.items()):
        if dropped not in facts or kept not in facts:
            problem(f"identical.json: {dropped} or {kept} is no question of the classification")
        elif facts[dropped] != facts[kept]:
            problem(f"identical.json: {dropped} is not {kept}'s copy: {facts[dropped]} against {facts[kept]}")
        elif dropped.rsplit("_q", 1)[0] == kept.rsplit("_q", 1)[0]:
            problem(f"identical.json: {dropped} and {kept} are one paper's (its alternative sections each print it)")
    unlabelled = [e["id"] for e in catalogue() if not labelled[e["id"]]]
    if unlabelled:
        problem(f"{len(unlabelled)} questions on the site without every label (by hand, or classify.py merge): "
                f"{' '.join(unlabelled[:5])}")

    for p in problems:
        print(p)
    print(f"{len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
