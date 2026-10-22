"""Each paper's classification facts for a course without them: every question's part, number, type and marks, and its
marked parts with their marks (docs/classification.md, "Storage"), read from the papers so that a new course's
classification files start from a tool (the converter takes its marks from them; tools/classify.py adds the labels).

  COURSE=<course> .venv/bin/python tools/facts.py           # writes classification/<paper>.json for papers without one
  COURSE=<course> .venv/bin/python tools/facts.py --check   # compares with the course's files and writes nothing

A part's marks are read twice: in the question paper, the numbers in its MARKS column within the part's regions (and
those of its parts the scheme marks with it); in the marking instructions, the numbers under the "Max mark" heading
within the part's rows. Where the two disagree, or either is missing, the part is listed and its paper not written
until its marks are set by hand in facts_overrides.json ({"<paper>": {"<part>_<q>": {"<label>": marks}}}: a label
the scheme gives no row is marked so too, null leaves one unmarked: Higher Graphic Communication 2017 Q4 (a), its
leaves' marks the paper's and one row for them all). A
multiple-choice question is one part, "q", of one mark. A written question's marked parts are those with a row of
their own in the scheme (the parts index), in the paper's order, less those for which neither prints a number (marked
with another: the paper's totals check them); one with none is one part, "q".

The older papers (the "old" layout) centre their marks in a margin column whose place changes from page to page, with
each question's total under them ("(9)"): a page's column is where most of its lone numbers stand, and a question's
parts must add up to its total. Their schemes have a "Max Mark" column from 2010 (2007-2009's give a question's
total only, and the later ones leave some parts' cells empty): without one, a part's marks are the paper's alone,
checked by the question's total.
"""
import argparse, os, re, sys
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (CLASSIFICATION_DIR, COURSE_DIR, is_mcq, is_modern, list_papers, load_index, load_json, series,
                    load_ms_index, ms_segments, load_parts_index, load_words, ms_of, save_json)

DIGITS = re.compile(r"^\d{1,2}$")
MARKS = re.compile(r"^\d{1,2}(?:,\d{1,2})*$")       # a part's marks, or its steps' ("2,2": old AH Mathematics 2008)
TOTAL = re.compile(r"^\((\d{1,2})\)$")
SPACES = "\u00a0\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u200b\u202f\u205f\u3000"
OVERRIDES = os.path.join(COURSE_DIR, "facts_overrides.json")


def _mid(w):
    return (w[1] + w[3]) / 2


def _text(w):
    """a word's text without the Unicode spaces a PDF can set at its ends (N5 Chemistry 2024's scheme: "1" and a
    narrow no-break space, U+202F, one word to MuPDF)"""
    return w[4].strip(SPACES)


def _alone(w, words):
    """a number standing apart on its row: no word ends within one and a half of its heights before it"""
    h = w[3] - w[1]
    return not any(o is not w and abs(_mid(o) - _mid(w)) < h / 2 and w[0] - 1.5 * h < o[2] <= w[0] + 0.5 for o in words)


def marks_edges(paper):
    """the MARKS column's right edge on even and odd pages: the 2 pt band most lone numbers in a page's right quarter
    end in"""
    ends = defaultdict(list)
    for pno, pg in enumerate(load_words(paper)):
        for w in pg["words"]:
            if DIGITS.match(_text(w)) and w[0] > pg["w"] * 0.75 and _alone(w, pg["words"]):
                ends[pno % 2].append(round(w[2]))
    return {p: Counter(e for x in xs for e in (x - 1, x, x + 1)).most_common(1)[0][0] for p, xs in ends.items() if xs}


def marks_centres(paper):
    """the old layout's marks column on each page: the 2 pt band most of the page's lone numbers in its margin (its
    right 15%: a table's numbers stand left of it) are centred in"""
    out = {}
    for pno, pg in enumerate(load_words(paper)):
        xs = [round((w[0] + w[2]) / 2) for w in pg["words"]
              if DIGITS.match(_text(w)) and w[0] > pg["w"] * 0.85 and _alone(w, pg["words"])]
        head = [w for w in pg["words"] if w[4] == "Marks" and w[0] > pg["w"] * 0.75 and w[1] < pg["h"] * 0.15]
        if xs:
            out[pno] = Counter(c for x in xs for c in (x - 1, x, x + 1)).most_common(1)[0][0]
        elif head:                                       # (else the column its "Marks" heading tops: old Higher
            out[pno] = round((head[0][0] + head[0][2]) / 2)   # Chemistry's, at 0.85 of the page)
    return out


def paper_numbers(paper, regions, column, total=False):
    """the MARKS column's numbers within the regions (a region repeating an earlier one word for word, a page the PDF
    has twice, counted once); column: (edges, None) for the current layout's right-aligned numbers, (None, centres)
    for the old layout's centred ones; total: the old layout's question totals "(9)" there instead"""
    pages, out, seen = load_words(paper), [], set()
    edges, centres = column
    for r in regions:
        (_, y0, _, y1) = r["rect"]                       # (a total at a page's foot: its top in the region, or
        ws = [w for w in pages[r["page"]]["words"]       # level with the footer under it: old Higher Chemistry)
              if y0 <= (w[1] if total else _mid(w)) <= y1 + (10 if total else 0)]
        text = " ".join(w[4] for w in ws)
        if text in seen:
            continue
        seen.add(text)
        if total:                                      # ("(12)" is not centred with the marks: its bracket)
            centre = (centres or {}).get(r["page"])
            in_column = lambda w: w[0] > pages[r["page"]]["w"] * 0.85 or centre is not None and abs((w[0] + w[2]) / 2 - centre) <= 4.5
        elif edges is not None:
            edge = edges.get(r["page"] % 2)
            in_column = lambda w: edge is not None and abs(w[2] - edge) <= 2.5
        else:
            centre = centres.get(r["page"])                # (old AH 2013 sets one question's 4 pt from another's)
            in_column = lambda w: centre is not None and abs((w[0] + w[2]) / 2 - centre) <= 4.5
        pattern = TOTAL if total else MARKS
        out += [int(pattern.match(_text(w)).group(1)) if total else sum(int(n) for n in _text(w).split(","))
                for w in ws if pattern.match(_text(w)) and in_column(w)
                and not any(o[4] == "Total" and abs(_mid(o) - _mid(w)) < 4 for o in ws)]   # (not "Total marks 7")
    return out


def max_columns(ms):
    """each scheme page's "Max mark" column, [x0, x1] (a page without the heading: the page before's)"""
    cols, last = [], None
    for pg in load_words(ms):
        ws = pg["words"]
        for w in ws:                                    # ("Max" over "mark", or "Max Mark" on one line)
            mark = next((o for o in ws if w[4] == "Max" and o[4].lower() == "mark" and (
                0 < o[1] - w[1] < 20 and abs(o[0] + o[2] - w[0] - w[2]) < 30 or abs(o[1] - w[1]) < 3 and 0 < o[0] - w[2] < 12)), None)
            if mark:
                last = [min(w[0], mark[0]) - 6, max(w[2], mark[2]) + 6]     # (an AH scheme sets a line's "1" just left of it)
                break
        cols.append(last)
    return cols


def scheme_numbers(ms, regions, cols):
    """the "Max mark" column's numbers within the scheme's regions"""
    pages, out = load_words(ms), []
    for r in regions:
        col, (_, y0, _, y1) = cols[r["page"]], r["rect"]
        out += [int(_text(w)) for w in pages[r["page"]]["words"]
                if col and DIGITS.match(_text(w)) and col[0] <= (w[0] + w[2]) / 2 <= col[1] and y0 <= _mid(w) <= y1]
    return out


def facts(paper, fixes, problems):
    """the paper's facts, its problems listed"""
    ms, cols, modern = ms_of(paper), max_columns(ms_of(paper)), is_modern(paper)
    column = (marks_edges(paper), None) if modern else (None, marks_centres(paper))
    msi = load_ms_index(paper)
    pindex, out = load_parts_index(paper), []
    prints_totals = modern or any(paper_numbers(paper, e["segments"], column, total=True) for e in load_index(paper))
    for e in load_index(paper):
        part, q = e["part"], e["q"]
        if is_mcq(paper, part, q):
            out.append({"part": part, "q": q, "type": "mcq", "marks": 1, "parts": [{"label": "q", "marks": 1}]})
            continue
        key = f"{part}_{q}"
        entry = pindex.get(key, {})
        indexed = entry.get("parts", [])
        labels, rows = [p["label"] for p in indexed], defaultdict(list)
        for label, rs in entry.get("ms", {}).items():     # (a scheme row the paper prints no label for, its "(a)(i)"
            while label and label not in labels:          # for the paper's "(a)": the nearest part it does print)
                label = label.rpartition(".")[0]
            if label and rs:
                rows[label] += rs
        marked = [label for label in labels if label in rows] or ["q"]
        if indexed and not fixes.get(paper, {}).get(key) and paper_numbers(paper, entry.get("stem") or [], column):
            marked = ["q"]                                # (a stem with marks of its own, steps before its parts:
                                                          # the question marked whole, old AH Mathematics 2010 Q16;
                                                          # not a part's mark printed high, set by hand: old AH
                                                          # Physics 2013 Q7 (a))
        regions = {p["label"]: p["regions"] for p in indexed}

        def own(label):                                   # (a marked part's regions and its unmarked parts')
            if label == "q":
                return e["segments"]
            kin = [p["label"] for p in indexed if p["label"] == label or (p["label"].startswith(label + ".")
                   and not any(p["label"] == m or p["label"].startswith(m + ".") for m in marked if m != label
                               and m.startswith(label + ".")))]
            return [r for k in kin for r in regions[k]]

        totals = [] if modern else paper_numbers(paper, e["segments"], column, total=True)
        if not modern and not prints_totals:              # (old AH Mathematics: the scheme's "(7)", "(3,4)", or
            by_part = scheme_totals(ms, ms_segments(msi, part, q))     # none: its parts checked by its Max Mark
            totals = [sum(by_part)] if by_part else None               # column or not at all, the paper by its total)
        fixing = fixes.get(paper, {}).get(key, {})
        marked = [m for m in marked if fixing.get(m, 0) is not None] + [m for m in fixing if m not in marked and fixing[m] is not None]
        marked.sort(key=lambda m: labels.index(m) if m in labels else -1)  # (set by hand: a part marked or not)
        parent_of = {p["label"]: p["parent"] for p in indexed}
        parts = []
        for label in marked:
            fixed = fixing.get(label)
            on_paper = paper_numbers(paper, own(label), column)
            up = parent_of.get(label)
            if not on_paper and up and up not in marked and next(p["label"] for p in indexed if p["parent"] == up) == label:
                on_paper = paper_numbers(paper, regions.get(up, []), column)    # (a part's mark printed on its
                                                          # parent's line, for its first sub-part, which prints none:
                                                          # Higher Graphic Communication 2026 Q1 (h)(i))
            in_scheme = scheme_numbers(ms, ms_segments(msi, part, q) if label == "q" else rows[label], cols)
            if label == "q" and not on_paper:                # (the old layout prints a question without parts its
                on_paper = totals                             # total alone, "(3)")
            if fixed is None and not on_paper and not in_scheme:
                continue                                      # (marked with another: (A) and (B) under one mark
                                                              # printed at (B), old AH 2007; a scheme repeating a part's
                                                              # introduction as a row of its own, old AH 2013)
            if fixed is not None:
                marks = fixed
            elif len(on_paper) == 1 and (in_scheme and on_paper[0] in (in_scheme[0], sum(in_scheme))
                                         or not in_scheme and not modern):   # (checked by the question's total)
                marks = on_paper[0]
            elif len(on_paper) > 1 and not modern and (not in_scheme or sum(on_paper) in (sum(in_scheme), in_scheme[0])):
                marks = sum(on_paper)                     # (an old AH Mathematics part's steps, "Hence …", each its
                                                          # own mark: checked by the question's total)
            elif len(on_paper) > 1 and in_scheme and sum(on_paper) == sum(in_scheme):
                marks = sum(on_paper)                     # (a mark a line the paper prints no label for, the scheme
                                                          # a row each or the part's total: Graphic Communication's
                                                          # "State the name of the line types shown" over three lines)
            else:
                problems.append(f"{paper} {key} {label}: paper {on_paper}, scheme {in_scheme}")
                marks = None
            parts.append({"label": label, "marks": marks})
        out.append({"part": part, "q": q, "type": "written", "marks": sum(p["marks"] or 0 for p in parts),
                    "parts": parts})
        if not modern and totals is not None and (totals or marked != ["q"]):   # (the old layout's total under the
            if totals != [out[-1]["marks"]]:              # question; one part alone may print its mark only: old
                                                          # Higher Chemistry 2014 Q6)
                problems.append(f"{paper} {key}: {out[-1]['marks']} marks read, the paper prints {totals}")
    for part, total in printed_totals(paper).items():
        got = sum(e["marks"] for e in out if e["part"] == part)
        if got != total:
            problems.append(f"{paper} part {part}: {got} marks read, the paper prints {total}")
    return out


def either(text):
    """the marks a cover's total leaves out because the candidate answers one of two: a section's own choice ("SECTION 2
    — 15 marks Attempt EITHER Part A OR Part B", "… EITHER question 1 OR question 2": each section counted once), or a
    choice of sections ("Attempt EITHER Section 2 OR Section 3", each "SECTION 2 — Database design and development — 25
    marks": the other one's marks, Computing Science from 2021)"""
    own = sum(int(n) for n in dict(re.findall(r"SECTION (\d)\s*[—–-]\s*(\d+)\s*marks\s*(?:Candidates should )?attempt EITHER",
                                              text, re.I)).values())      # (AH Design and Manufacture 2022-23's
                                                                          # "Candidates should attempt EITHER question 1
                                                                          # OR question 2")
    marks = dict(re.findall(r"SECTION (\d)\s*[—–-]\s*(?:[^—–]{1,80}?[—–-]\s*)?(\d+)\s*marks", text))
    pairs = set(re.findall(r"Attempt EITHER Section (\d) OR Section (\d)", text, re.I))
    return own + sum(int(marks.get(b, 0)) for a, b in pairs)


def printed_totals(paper):
    """the marks the paper prints for each part: its booklets' covers in order ("Total marks — 25", then 130; a
    booklet's first page repeats its cover's) where there is one a part, else its sections' headings ("SECTION 2 — 90
    marks"), else the series' own (a paper printing none: old AH Mathematics' 100). A section the candidate answers
    one part of ("SECTION 2 — 15 marks Attempt EITHER Part A OR Part B": Mathematics 2021's Paper 2) holds both
    parts' marks"""
    pages = [" ".join(w[4] for w in pg["words"]) for pg in load_words(paper)]
    parts = sorted({e["part"] for e in load_index(paper)})
    covers = []                                           # [(page, marks)], a repeat on the next pages dropped
    for pi, text in enumerate(pages):
        for m in re.findall(r"Total marks\s*[—–-]\s*(\d+)", text):
            if not covers or covers[-1][1] != int(m):
                covers.append((pi, int(m)))
    if len(covers) == len(parts):
        ends = [pi for pi, _ in covers[1:]] + [len(pages)]
        return {part: marks + either(" ".join(pages[pi:end])) for part, (pi, marks), end in zip(parts, covers, ends)}
    sections = {int(n): int(m) for n, m in re.findall(r"SECTION (\d)\s*[—–-]\s*(\d+)\s*marks", " ".join(pages))}
    if sections:
        return sections
    marks = series(paper).get("marks")
    return {parts[0]: marks} if marks and len(parts) == 1 else {}


def scheme_totals(ms, regions):
    """a question's total as an old AH Mathematics scheme (2010-2012) prints it under its number, "(7)", or by part,
    "(3,4)", "(5, 1,3)": the numbers, or none"""
    pages = load_words(ms)
    for r in regions[:1]:
        pg = pages[r["page"]]
        (_, y0, _, y1) = r["rect"]
        num = next((w for w in sorted(pg["words"], key=lambda w: w[1]) if y0 <= _mid(w) <= y1
                    and re.match(r"^\d{1,2}\.$", w[4]) and w[0] < pg["w"] * 0.2), None)
        if num is None:
            return []
        under = " ".join(w[4] for w in sorted(pg["words"], key=lambda w: (round(w[1]), w[0]))
                         if abs(w[0] - num[0]) < 8 and num[3] - 2 < w[1] < num[3] + 40)
        m = re.match(r"\((\d{1,2}(?:\s*,\s*\d{1,2})*)\)", under)
        if m:
            return [int(n) for n in re.split(r"\s*,\s*", m.group(1))]
    return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="compare with the classification files, write nothing")
    args = ap.parse_args()
    fixes = load_json(OVERRIDES, {})
    for paper in sorted(list_papers()):
        path = os.path.join(CLASSIFICATION_DIR, paper + ".json")
        problems = []
        mine = facts(paper, fixes, problems)
        if args.check:
            have = load_json(path)
            if have is None:
                print(f"{paper}: no classification file")
                continue
            for a, b in zip(mine, have):
                got = (a["type"], a["marks"], [(p["label"], p["marks"]) for p in a["parts"]])
                was = (b["type"], b["marks"], [(p["label"], p["marks"]) for p in b["parts"]])
                if got != was:
                    problems.append(f"{paper} {a['part']}_{a['q']}: read {got}, file {was}")
            print(f"{paper}: {len(mine)} questions, {len(problems)} differences")
        elif os.path.exists(path):
            print(f"{paper}: has a classification file (left as it is)")
            continue
        elif not problems:
            save_json(path, mine)
            print(f"{paper}: {len(mine)} questions, {sum(e['marks'] for e in mine)} marks written")
        else:
            print(f"{paper}: not written, {len(problems)} parts to settle in facts_overrides.json")
        for p in problems:
            print("   ", p)


if __name__ == "__main__":
    main()
