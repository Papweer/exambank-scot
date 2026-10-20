"""How candidates did, part by part, measured: the item statistics the SQA prints after its marking instructions (the
merged schemes of 2014-2026 carry them): Section 1's multiple-choice analysis (each option's share of candidates, the
key's being the share right) and, from 2022, Section 2's marks data analysis (each part's average mark as a share of
its marks). `classify.py challenging` takes them before the course reports' words: a part is challenging when under
half of candidates got it right (its share under 50%), as the reports' "some" and "a few" say.

  COURSE=<course> .venv/bin/python tools/itemstats.py     # courses/<course>/item_stats.json

Kept: {"<id>:<label>": {"year", "pct"}} (a multiple-choice question's label "q", Section 2's item "Q1ciiiA" the part
"c.iii.A"), the facts only.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import COURSE_DIR, CLASSIFICATION_DIR, list_papers, ms_of, pdf_path, question_id, two_parts, save_json, load_json

OUT = os.path.join(COURSE_DIR, "item_stats.json")
ITEM = re.compile(r"^Q(\d{1,2})([a-z]?)((?:iv|ix|v?i{0,3}|x)?)([A-F]?)((?:IV|I{1,3})?)$")   # "Q1ciiiA", "Q4", "Q7aiiAI"


def tables(path):
    """[(kind, [tokens])] for each statistics page of a scheme: "mc" (Multiple Choice Analysis) or "marks" (Marks Data
    Analysis), its words in reading order"""
    out = []
    for page in pymupdf.open(path):
        head = " ".join(page.get_text().split()[:12])
        kind = "mc" if "Multiple Choice Analysis" in head else "marks" if "Marks Data Analysis" in head else None
        if kind:
            words = sorted(page.get_text("words"), key=lambda w: (round(w[1] / 3), w[0]))
            out.append((kind, [w[4] for w in words]))
    return out


def multiple_choice(tokens):
    """{question number: share right} from a multiple-choice analysis: rows "n key A B C D [missing invalid]", the
    options' letters as the header names them"""
    letters, k = [], tokens.index("Key") + 1 if "Key" in tokens else len(tokens)
    while k < len(tokens) and tokens[k] == "ABCDE"[len(letters):][:1]:                 # (the header's: A, B, C …)
        letters.append(tokens[k])
        k += 1
    extra = sum(1 for t in ("Missing", "Invalid") if t in tokens[:40])
    out, k = {}, 0
    while k < len(tokens):
        t = tokens[k]
        if re.fullmatch(r"\d{1,2}", t) and k + 1 < len(tokens) and tokens[k + 1] in letters:
            vals = tokens[k + 2:k + 2 + len(letters) + extra]
            if len(vals) == len(letters) + extra and all(re.fullmatch(r"\d{1,3}(?:\.\d+)?", v) for v in vals):
                out[int(t)] = float(vals[letters.index(tokens[k + 1])])
                k += 2 + len(vals)
                continue
        k += 1
    return out


def marks_data(tokens):
    """{(question number, label): share of the marks} from a marks data analysis: rows "Q1ai max average 65.1% …" """
    out = {}
    for k, t in enumerate(tokens):
        m = ITEM.match(t)
        if m and k + 3 < len(tokens) and re.fullmatch(r"\d{1,2}", tokens[k + 1]) and tokens[k + 3].endswith("%"):
            label = ".".join(g for g in m.groups()[1:] if g) or "q"
            out[(int(m.group(1)), label)] = float(tokens[k + 3].rstrip("%"))
    return out


def main():
    out, labels, unknown = {"_about": "The item statistics after each scheme (tools/itemstats.py): the share of "
                                      "candidates right (multiple choice) or of the marks gained (Section 2), per part."}, set(), []
    for path in [os.path.join(CLASSIFICATION_DIR, f) for f in sorted(os.listdir(CLASSIFICATION_DIR)) if f.endswith("_paper.json")]:
        paper = os.path.basename(path)[:-len(".json")]
        for e in load_json(path, []):
            labels |= {f"{question_id(paper, e['part'], e['q'])}:{p['label']}" for p in e["parts"]}
    for paper in list_papers():
        if not paper.endswith("_paper") or not os.path.exists(pdf_path(ms_of(paper))):
            continue
        year = int(paper.split("_")[-2])
        found = 0
        for kind, tokens in tables(pdf_path(ms_of(paper))):
            rows = {(q, "q"): v for q, v in multiple_choice(tokens).items()} if kind == "mc" else marks_data(tokens)
            part = 1 if kind == "mc" or not two_parts(paper) else 2
            for (q, label), pct in rows.items():
                key = f"{question_id(paper, part, q)}:{label}"
                if key in labels:
                    out[key] = {"year": year, "pct": pct}
                    found += 1
                else:
                    unknown.append(key)
        if found:
            print(f"{paper}: {found} parts")
    save_json(OUT, out)
    print(f"{len(out) - 1} parts -> {OUT}; not a labelled part: {len(unknown)} {unknown[:12]}")


if __name__ == "__main__":
    main()
