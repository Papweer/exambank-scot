"""Step 3: index each marking scheme: the multiple-choice answer key and the rows for each written question.

Output <course>/index/<group>_<year>_ms.json: {"mcq": {"1": "B", ...}, "written": [{part, q, segments: [{page, rect}]}]}
Written questions match the paper index's part and number (two parts: Paper 2 Q1..N after a multiple-choice Paper 1,
or both papers' Q1..N when both are written (Mathematics); one: from the last multiple-choice question's next, Q21..N,
or Q1..N in a paper without multiple choice)."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (INDEX_DIR, MAX_PAGES, list_papers, load_pdf, load_words, load_index, two_parts, mcq_count, ms_of, footer_y, page_text,
                    reading_order, save_json)

NUM = re.compile(r"^(\d{1,2})[.,]?(?=\(|$)")
TABLE_HEADER = ("Question", "Sample", "Answers", "Answer")



def same_line(a, b):
    return abs((a[1] + a[3]) / 2 - (b[1] + b[3]) / 2) < 5


def page_key(pg, n):
    """a page's 'N.' followed on the same line by a lone letter A-E"""
    key, ws = {}, pg["words"]
    for w in ws:
        m = NUM.match(w[4].strip())
        if not m or not 1 <= int(m.group(1)) <= n or str(int(m.group(1))) in key:
            continue
        right = sorted([v for v in ws if same_line(v, w) and 0 < v[0] - w[2] < 160], key=lambda v: v[0])
        if right and re.fullmatch(r"[A-E]", right[0][4].strip()):
            key[str(int(m.group(1)))] = right[0][4].strip()
    return key


def mcq_key(pages, n):
    """the answer key and the pages it is on: the page holding most of it, and the pages after it while it is
    incomplete (the general instructions before it can read as a key: old Higher Chemistry 2007's "2 A right answer
    followed by a wrong answer…")"""
    keys = [page_key(pg, n) for pg in pages]
    if not keys:
        return {}, []
    best = max(range(len(keys)), key=lambda i: len(keys[i]))
    key, on = dict(keys[best]), [best]
    for i in range(best + 1, len(keys)):
        if len(key) >= n or len(keys[i]) < 5:
            break
        for q, letter in keys[i].items():
            key.setdefault(q, letter)
        on.append(i)
    return key, on


def content_top(pg):
    ys = [w[1] for w in pg["words"] if w[1] > pg["h"] * 0.02]
    return max(pg["h"] * 0.03, min(ys) - 5) if ys else pg["h"] * 0.03


_spans = {}


def bold(name, page, box):
    """the word at box on the page set in bold (its span's font)"""
    if (name, page) not in _spans:
        _spans[name, page] = [(s["bbox"], bool(s["flags"] & 16) or "bold" in s["font"].lower())
                              for b in load_pdf(name)[page].get_text("dict")["blocks"] for l in b.get("lines", [])
                              for s in l["spans"]]
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    return next((b for (x0, y0, x1, y1), b in _spans[name, page] if x0 <= cx <= x1 and y0 <= cy <= y1), None)


_RULES = {}


def row_rule(name, page, y):
    """the table rule a scheme's row starts under: the lowest horizontal rule 100 pt wide or more within 16 pt above
    its number (a row's border drawn in pieces, each long enough), or None"""
    if (name, page) not in _RULES:
        _RULES[(name, page)] = [d["rect"].y1 for d in load_pdf(name)[page].get_drawings()
                                if d["rect"].width >= 100 and d["rect"].height <= 2]
    above = [r for r in _RULES[(name, page)] if y - 16 <= r <= y + 1]
    return max(above) if above else None


def written_rows(pages, first_q, last_q, start_page, part, name):
    """[{part, q, segments}] for Q first_q..last_q: each runs from its number to the next question's number. Every
    question number of a scheme is set alike, bold or not, as its first is: a number set otherwise is a note's
    (Mathematics numbers the notes under a row "1.", "2." in the question column, on through the question), unless
    it is the next question's and a part "(a)" follows it on its line (AH Chemistry 2016's Q9, set regular), or it
    opens the table under a page's header (Higher Graphic Communication 2016's Q4, a question without parts)"""
    wide = lambda pg: max(pages[0]["w"], pg["w"])          # (a page wider than the cover: old Higher Chemistry's
    anchors, expected, column, weight = [], first_q, None, None          # landscape tables)
    for pi in range(start_page, len(pages)):
        pg = pages[pi]
        found = []
        head = [w for w in pg["words"] if w[4] == "Question" and w[0] < wide(pg) * 0.16]
        under = lambda x: any(h[0] - 2 <= x <= h[2] for h in head)   # (under the page's "Question" heading: the table
                                                                      #  set further right from a page on, AH Computing
                                                                      #  Science 2017's from page 5)
        for w in pg["words"]:
            m = NUM.match(w[4].strip())
            if not m or w[0] > wide(pg) * 0.16:
                continue
            if any(same_line(v, w) and v[2] <= w[0] for v in pg["words"] if v is not w):
                continue
            parted = any(same_line(v, w) and 0 <= v[0] - w[2] < 30 and v[4].startswith("(a)") for v in pg["words"])
            found.append((w[1], int(m.group(1)), w[0], w[:4], parted))
        for y, n, x, box, parted in sorted(found):
            if column is not None and x - column > 15 and not under(x):   # (never right of the first one's column: a formula's
                continue                                        # "9·63 × 10⁶" in old AH 2008's answers; Revised AH
                                                                # 2013's last pages set it further left)
            if expected <= n <= min(expected + 2, last_q):
                b = bold(name, pi, box)
                first_row = any(0 < y - h[3] < 40 for h in head) and not any(
                    h[3] < v[1] < y - 1 and v[0] < wide(pg) * 0.16 for h in head for v in pg["words"])
                if weight is not None and b is not None and b != weight and not ((parted or first_row) and n == expected):
                    continue
                anchors.append({"q": n, "page": pi, "y": y})
                expected, column = n + 1, x if column is None else column
                weight = b if weight is None else weight
    out = []
    for i, a in enumerate(anchors):
        nxt = anchors[i + 1] if i + 1 < len(anchors) else None
        rule = row_rule(name, a["page"], a["y"])          # (from under its row's top rule: never a sliver of the row
        segs, p, y0 = [], a["page"], rule + 0.1 if rule is not None else a["y"] - 9   # above, Higher GC 2015 Q3)
        while p < len(pages) and len(segs) < MAX_PAGES:
            pg = pages[p]
            if nxt and nxt["page"] == p:
                end = nxt["y"] - 5
                header = [w[1] for w in pg["words"] if w[4] in TABLE_HEADER and max(nxt["y"] - 50, a["y"] if a["page"] == p else 0) < w[1] < nxt["y"] - 2
                          and w[0] < wide(pg) * 0.5]
                if header:                      # a table header row just above the next question belongs to it (one
                                                # under this question's number: N5 Computing Science 2022's one-line Q1
                                                # under the table's header, cut to nothing before)
                    end = min(header) - 4
                if end - y0 > 15:
                    segs.append({"page": p, "rect": [0, y0, wide(pg), end]})
                break
            segs.append({"page": p, "rect": [0, y0, wide(pg), footer_y(pg)]})
            p += 1
            if p < len(pages):
                this, prev = page_text(pages[p]), page_text(pages[p - 1])
                if nxt is None and ("[END" in prev or "END OF" in prev or len(pages[p]["words"]) < 10 or ("Paper 2" in this and "Marking" in this)):
                    break
                y0 = content_top(pages[p])
        if segs:                                          # (a "Total marks 24" row closing the question's table ends
            last = segs[-1]                               #  its rows above it: its text is furniture, its cells would
            x0, y0, x1, y1 = last["rect"]                 #  be an empty row, N5 Design and Manufacture 2014's)
            ws = pages[last["page"]]["words"]
            tot = [w for w in ws if w[4] == "Total" and y0 < w[1] < y1 and any(
                v[4].lower() == "marks" and abs(v[1] - w[1]) < 2 and 0 < v[0] - w[2] < 8 for v in ws)]
            rule = row_rule(name, last["page"], tot[-1][1]) if tot else None
            if rule is not None and rule - y0 > 15:
                last["rect"] = [x0, y0, x1, rule + 0.1]
            elif rule is not None and len(segs) > 1:      # (the row alone on a page of its own)
                segs.pop()
        out.append({"part": part, "q": a["q"], "segments": segs})
    return out


EACH = re.compile(r"Instructions for each question|Sample answer and mark allocation", re.I)
PRINCIPLES = re.compile(r"General Marking Principles")


def rows_begin(pg):
    """the page heading the scheme's rows ("Part Two: Marking Instructions for each Question"; 2007-2009's table
    header "Sample answer and mark allocation"): its general principles, numbered lists among them, come first and
    speak of the "Marking Instructions for each question" in their text"""
    return EACH.search(" ".join(w[4] for w in reading_order(pg["words"])[:15]))


def build(paper):
    ms = ms_of(paper)
    pages = load_words(ms)
    n, two = mcq_count(paper), two_parts(paper)
    key, on = mcq_key(pages, n) if n else ({}, [])
    questions = load_index(paper)
    last = {p: max(q["q"] for q in questions if q["part"] == p) for p in {q["part"] for q in questions}}
    if n:                                                   # the written rows follow the answer key
        start = on[-1] + 1 if two else on[0]
        rows = written_rows(pages, 1 if two else n + 1, last[2 if two else 1], start, 2 if two else 1, ms)
    else:                                                   # each paper's rows from its own heading: two written
        begins = [pi for pi, pg in enumerate(pages) if rows_begin(pg)]          # papers, Paper 2's after its cover
        principles = [pi for pi, pg in enumerate(pages) if PRINCIPLES.search(" ".join(w[4] for w in reading_order(pg["words"])[:15]))]
        start = begins[0] if begins else principles[-1] + 1 if principles else 0   # (old AH Mathematics 2007-2011:
                                                                                # no heading, the rows after the
                                                                                # principles' numbered page)
        rows = written_rows(pages, 1, last[1], start, 1, ms)
        if two:
            cover = next(pi for pi, pg in enumerate(pages) if pi > start and "Paper 2" in page_text(pg)
                         and "Marking" in page_text(pg))
            rows += written_rows(pages, 1, last[2], next(pi for pi in begins if pi > cover), 2, ms)
    return ms, {"mcq": key, "written": rows}


def main():
    for paper in list_papers():
        name, result = build(paper)
        save_json(os.path.join(INDEX_DIR, name + ".json"), result)
        answers = "".join(result["mcq"].get(str(i), "?") for i in range(1, mcq_count(paper) + 1))
        by = {}
        for w in result["written"]:
            by.setdefault(w["part"], []).append(w["q"])
        print(f"{name}: mcq {answers}  written " + ", ".join(f"part {p} Q{v[0]}-{v[-1]} ({len(v)})" for p, v in by.items()))


if __name__ == "__main__":
    main()
