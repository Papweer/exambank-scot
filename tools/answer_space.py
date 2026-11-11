"""Each part's answer space in the separate answer booklet a course is answered in (course.json "answers": "booklet":
AH Mathematics, Higher and AH Design and Manufacture, AH Computing Science; or a series': old and revised AH Biology),
read from the SQA's own booklets where they are published, papers/<folder>/<year>_booklet.pdf (each paper's booklet in
turn, as its question paper): a page's QUESTION NUMBER margin prints where each answer
starts ("4.(a)", "13.(a)" over "(i)", "14."), and a page carrying one on, "12." over "(cont)". A part's space runs from
its number to the next one on the page or the foot of the writing area, with the pages it carries on to.

  COURSE=ah-mathematics .venv/bin/python tools/answer_space.py   -> courses/<course>/answer_space.json
      {"spaces": {"<question id>": {"<part label>": pt}}, "per_mark": pt}: per_mark, the booklets' median space a mark
      over every part they give, for the questions of papers whose booklets are not published (pipeline/tools/export-site.ts)

A course none of whose booklets is published (Higher and AH Design and Manufacture, AH Computing Science) takes per_mark
from the course course.json "answer_space_like" names, one answered in its papers: the median space a mark of its
exported parts (its development export, courses/<that course>/pipeline/export/q/; N5 Design and Manufacture's answer
spaces, the same subject's writing). A course only some of whose series are answered in a booklet (a series' own
"answers": "booklet": old and revised AH Biology) is its own like course, its other series' parts.
"""
import json, os, re, statistics, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import COURSE_DIR, PAPERS_DIR, CLASSIFICATION_DIR, CONFIG, SERIES, SHARED_DIR, ROOT, question_id, save_json

with open(os.path.join(SHARED_DIR, "vocabulary.json")) as _fh:
    ROMAN = json.load(_fh)["labels"]["roman"]           # a sub-part's roman numeral (i-viii), the pipeline's pattern

OUT = os.path.join(COURSE_DIR, "answer_space.json")
MARGIN = 125          # pt: the QUESTION NUMBER column's right edge (its numbers start 60-70 pt in)
TOP, FOOT = 70.0, 760.0    # pt: a page's writing area (its first number at 77, its rules down to 760)
NUMBER = re.compile(r"^(\d{1,2})\.((?:\([a-z]+\))*)$")      # "13.(a)", "14."
SUB = re.compile(rf"^((?:\({ROMAN}\))+)$")                    # "(i)" under it


def marks_of(paper):
    """{(part, q): {label: marks}} from the classification files' facts"""
    path = os.path.join(CLASSIFICATION_DIR, paper + ".json")
    if not os.path.exists(path):
        return {}
    return {(e["part"], e["q"]): {p["label"]: p["marks"] for p in e["parts"]} for e in json.load(open(path))}


def read(path, paper):
    """{(part, q, label): pt} from one year's booklets, joined in paper order"""
    doc = pymupdf.open(path)
    starts, part = [], 0                                  # [(part, q, label or "q", page, y)]
    for pno, page in enumerate(doc):
        words = sorted((w for w in page.get_text("words") if w[0] < MARGIN), key=lambda w: (round(w[1]), w[0]))
        text = " ".join(w[4] for w in page.get_text("words"))
        if "Answer booklet" in text and "Fill in these boxes" in text:     # a booklet's cover: the next paper's
            part += 1
            continue
        if "ADDITIONAL SPACE" in text.upper() or "QUESTION NUMBER" not in text:
            if starts and starts[-1][3] >= 0:
                starts.append((None, None, None, pno, TOP))              # (the answers end where it starts)
            continue
        for k, w in enumerate(words):
            m = NUMBER.match(w[4])
            if not m:
                continue
            q, labels = int(m.group(1)), re.findall(r"\(([a-z]+)\)", m.group(2))
            below = next((v[4] for v in words[k + 1:k + 3] if abs(v[0] - w[0]) < 14 and 0 < v[1] - w[1] < 18), "")
            if below == "(cont)":
                continue
            labels += re.findall(rf"\(({ROMAN})\)", below) if SUB.match(below) else []
            starts.append((part, q, ".".join(labels) or "q", pno, w[1]))
    out = {}
    order = sorted(starts, key=lambda s: (s[3], s[4]))
    for i, s in enumerate(order):
        if s[0] is None:
            continue
        nxt = order[i + 1] if i + 1 < len(order) else None
        end_page, end_y = (nxt[3], nxt[4]) if nxt else (len(doc) - 1, FOOT)
        pages = [p for p in range(s[3], end_page + 1)
                 if "QUESTION NUMBER" in " ".join(w[4] for w in doc[p].get_text("words"))]
        space = 0.0
        for p in pages:
            top = s[4] if p == s[3] else TOP
            bottom = min(end_y, FOOT) if p == end_page else FOOT
            space += max(0.0, bottom - top)
        out[(s[0], s[1], s[2])] = round(space, 1)
    return out


def main():
    spaces, per_mark = {}, []
    for s in SERIES:
        folder = os.path.join(PAPERS_DIR, s["folder"])
        for f in sorted(os.listdir(folder)):
            m = re.fullmatch(r"(\d{4})_booklet\.pdf", f)
            if not m:
                continue
            paper = f"{s['folder']}_{m.group(1)}_paper"
            if not (s.get("from", 0) <= int(m.group(1)) <= s.get("to", 9999)):
                continue
            got, marks = read(os.path.join(folder, f), paper), marks_of(paper)
            missing = []
            for (part, q), labels in marks.items():
                qid = question_id(paper, part, q)
                for label, mk in labels.items():
                    pt = got.get((part, q, label))
                    if pt is None and label != "q":            # (a part the booklet gives with its parent's space)
                        parent = label.rpartition(".")[0]
                        pt = got.get((part, q, parent or "q"))
                    if pt is None:
                        missing.append(f"{part}_{q} {label}")
                        continue
                    spaces.setdefault(qid, {})[label] = pt
                    if mk:
                        per_mark.append(pt / mk)
            print(f"{paper}: {sum(len(v) for k, v in spaces.items() if k.startswith(paper[:-6]))} parts"
                  + (f"; not in the booklet: {missing}" if missing else ""))
    like = CONFIG.get("answer_space_like")
    if not per_mark and like:                               # (no booklet published: the like course's answer spaces)
        folder = os.path.join(ROOT, "courses", like, "pipeline", "export", "q")
        with open(os.path.join(ROOT, "courses", like, "course.json")) as fh:
            like_series = json.load(fh)["series"]

        def on_paper(qid):
            """a question of a series answered on its paper: not one answered in a booklet of its own (AH Biology like
            itself, its old and revised papers answered in an answer book)"""
            folder, year = re.match(r"^(.+)_(\d{4})_p\d+_q\d+$", qid).groups()
            s = next(s for s in like_series if s["folder"] == folder and s.get("from", 0) <= int(year) <= s.get("to", 9999))
            return s.get("answers") != "booklet"

        for f in sorted(f for f in os.listdir(folder) if f.endswith(".json") and not f.endswith(".work.json") and on_paper(f[:-5])):
            per_mark += [p["space"] / p["marks"] for p in json.load(open(os.path.join(folder, f))).get("parts", [])
                         if p.get("marks") and p.get("space")]
        print(f"no booklet published: {len(per_mark)} parts of {like}")
    rate = round(statistics.median(per_mark), 1) if per_mark else None
    save_json(OUT, {"spaces": spaces, "per_mark": rate})
    print(f"{sum(len(v) for v in spaces.values())} parts; median {rate} pt a mark -> {OUT}")


if __name__ == "__main__":
    main()
