"""Step 3: index each marking scheme: the multiple-choice answer key and the rows for each written question.

Output <course>/index/<group>_<year>_ms.json: {"mcq": {"1": "B", ...}, "written": [{q, segments: [{page, rect}]}]}
Written question numbers match the paper index (two parts: Paper 2 Q1..N; one: from the last multiple-choice
question's next, Q21..N, or Q1..N in a paper without multiple choice)."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (INDEX_DIR, list_papers, load_words, load_index, two_parts, mcq_count, ms_of, footer_y, page_text,
                    reading_order, save_json)

NUM = re.compile(r"^(\d{1,2})[.,]?(?=\(|$)")
TABLE_HEADER = ("Question", "Sample", "Answers", "Answer")


def same_line(a, b):
    return abs((a[1] + a[3]) / 2 - (b[1] + b[3]) / 2) < 5


def mcq_key(pages, n):
    """'N.' followed on the same line by a lone letter A-E"""
    key = {}
    for pg in pages:
        ws = pg["words"]
        for w in ws:
            m = NUM.match(w[4].strip())
            if not m or not 1 <= int(m.group(1)) <= n or str(int(m.group(1))) in key:
                continue
            right = sorted([v for v in ws if same_line(v, w) and 0 < v[0] - w[2] < 160], key=lambda v: v[0])
            if right and re.fullmatch(r"[A-E]", right[0][4].strip()):
                key[str(int(m.group(1)))] = right[0][4].strip()
        if len(key) == n:
            break
    return key


def content_top(pg):
    ys = [w[1] for w in pg["words"] if w[1] > pg["h"] * 0.02]
    return max(pg["h"] * 0.03, min(ys) - 5) if ys else pg["h"] * 0.03


def written_rows(pages, first_q, last_q, start_page):
    """[{q, segments}] for Q first_q..last_q: each runs from its number to the next question's number"""
    W = pages[0]["w"]
    anchors, expected, column = [], first_q, None
    for pi in range(start_page, len(pages)):
        pg = pages[pi]
        found = []
        for w in pg["words"]:
            m = NUM.match(w[4].strip())
            if not m or w[0] > W * 0.16:
                continue
            if any(same_line(v, w) and v[2] <= w[0] for v in pg["words"] if v is not w):
                continue
            found.append((w[1], int(m.group(1)), w[0]))
        for y, n, x in sorted(found):
            if column is not None and x - column > 15:          # (never right of the first one's column: a formula's
                continue                                        # "9·63 × 10⁶" in old AH 2008's answers; Revised AH
                                                                # 2013's last pages set it further left)
            if expected <= n <= min(expected + 2, last_q):
                anchors.append({"q": n, "page": pi, "y": y})
                expected, column = n + 1, x if column is None else column
    out = []
    for i, a in enumerate(anchors):
        nxt = anchors[i + 1] if i + 1 < len(anchors) else None
        segs, p, y0 = [], a["page"], a["y"] - 9
        while p < len(pages) and len(segs) < 8:
            pg = pages[p]
            if nxt and nxt["page"] == p:
                end = nxt["y"] - 5
                header = [w[1] for w in pg["words"] if w[4] in TABLE_HEADER and nxt["y"] - 50 < w[1] < nxt["y"] - 2 and w[0] < W * 0.5]
                if header:                      # a table header row just above the next question belongs to it
                    end = min(header) - 4
                if end - y0 > 15:
                    segs.append({"page": p, "rect": [0, y0, W, end]})
                break
            segs.append({"page": p, "rect": [0, y0, W, footer_y(pg)]})
            p += 1
            if p < len(pages):
                this, prev = page_text(pages[p]), page_text(pages[p - 1])
                if nxt is None and ("[END" in prev or "END OF" in prev or len(pages[p]["words"]) < 10 or ("Paper 2" in this and "Marking" in this)):
                    break
                y0 = content_top(pages[p])
        out.append({"q": a["q"], "segments": segs})
    return out


EACH = re.compile(r"Instructions for each question|Sample answer and mark allocation", re.I)


def rows_begin(pg):
    """the page heading the scheme's rows ("Part Two: Marking Instructions for each Question"; 2007-2009's table
    header "Sample answer and mark allocation"): its general principles, numbered lists among them, come first and
    speak of the "Marking Instructions for each question" in their text"""
    return EACH.search(" ".join(w[4] for w in reading_order(pg["words"])[:15]))


def build(paper):
    ms = ms_of(paper)
    pages = load_words(ms)
    n, two = mcq_count(paper), two_parts(paper)
    key = mcq_key(pages, n)
    if n:                                                   # the written rows follow the answer key
        key_page = next((pi for pi, pg in enumerate(pages) if len(mcq_key([pg], n)) >= 5), 0)
        start = key_page + 1 if two else key_page
    else:
        start = next((pi for pi, pg in enumerate(pages) if rows_begin(pg)), 0)
    questions = load_index(paper)
    last = max(q["q"] for q in questions if q["part"] == (2 if two else 1))
    rows = written_rows(pages, 1 if two else n + 1, last, start)
    return ms, {"mcq": key, "written": rows}


def main():
    for paper in list_papers():
        name, result = build(paper)
        save_json(os.path.join(INDEX_DIR, name + ".json"), result)
        answers = "".join(result["mcq"].get(str(i), "?") for i in range(1, mcq_count(paper) + 1))
        print(f"{name}: mcq {answers}  written Q{result['written'][0]['q']}-{result['written'][-1]['q']} ({len(result['written'])})")


if __name__ == "__main__":
    main()
