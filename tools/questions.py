"""Step 2: find every question in each paper and the page regions it occupies.

Output <course>/index/<paper>.json: [{part, q, page, box, segments: [{page, rect}], text}]
  box      the printed question number's word box (the converter's number slot)
  segments the page regions in reading order; two-column pages (older multiple choice) give column-wide regions

Question numbers are found as 'N.' tokens at the left of a column, in increasing order. Manual fixes for papers
where the number is unreadable go in the course's question_overrides.json: {paper: [[q, page, x, y], ...]}."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (INDEX_DIR, COURSE_DIR, list_papers, load_pdf, load_words, is_modern, is_mcq, two_parts, mcq_count,
                    footer_y, line_top,
                    page_text, words_in, reading_order, load_json, save_json)

NUM = re.compile(r"^(\d{1,2})[.,]$")
OVERRIDES = load_json(os.path.join(COURSE_DIR, "question_overrides.json"), {})


# ---------------------------------------------------------------- page layout
def marks_header_top(pages):
    """typical y of the 'MARKS' column header in a modern paper (used for pages that lack one)"""
    tops = sorted(w[1] for pg in pages for w in pg["words"] if w[4].upper() == "MARKS" and w[1] < pg["h"] * 0.1 and w[0] > pg["w"] * 0.7)
    return tops[len(tops) // 2] if tops else None


def header_y(pg, default_top=None):
    """top of the usable page area: the 'MARKS' header if present, else the paper's usual header, else 3%"""
    ys = [w[1] for w in pg["words"] if w[4].upper() == "MARKS" and w[1] < pg["h"] * 0.1 and w[0] > pg["w"] * 0.7]
    if ys:
        return min(ys) - 2
    if default_top is not None:
        return default_top - 2
    return pg["h"] * 0.03


def candidates(pg):
    """question-number tokens that start a line at the left of a column"""
    W, ws, out = pg["w"], pg["words"], []
    for w in ws:
        m = NUM.match(w[4].strip())
        if not m or not (w[0] < W * 0.16 or W * 0.45 < w[0] < W * 0.58):
            continue
        right_col = w[0] > W * 0.45
        cy = (w[1] + w[3]) / 2
        same_line = [v for v in ws if v is not w and v[1] - 2 < cy < v[3] + 2]
        lefts = [v for v in same_line if v[2] <= w[0] + 1 and (not right_col or w[0] - v[2] < 20)]
        rights = [v for v in same_line if 0 <= v[0] - w[2] < 45]
        alone = all(v[0] - w[2] > 100 for v in same_line)   # (alone on its line but for a figure's labels: a
        if not lefts and (rights or alone and not right_col):   # photograph or a graph follows, old AH Maths 2007 Q16)
            out.append({"q": int(m.group(1)), "x": w[0], "y": w[1], "box": w[:4]})
    return out


def override_candidates(paper, page_no, cands):
    out = []
    for q, p, x, y in OVERRIDES.get(paper, []):
        if p == page_no:
            cands[:] = [c for c in cands if c["q"] != q]
            out.append({"q": q, "x": x, "y": y, "box": [x - 2, y - 2, x + (16 if q > 9 else 11), y + 11]})
    return out


def two_column(paper, pg, cands):
    """older papers print Section A in two columns: a right-column number (1-20) and no Section B numbers (a paper
    without multiple choice never)"""
    if is_modern(paper) or not mcq_count(paper):
        return False
    return any(c["x"] > pg["w"] * 0.42 and c["q"] <= 20 for c in cands) and not any(c["q"] >= 21 for c in cands)


_dividers = {}


def divider(paper, page_no, pg):
    """x of the rule between the two columns (pixel analysis), else a clear vertical gap near the middle"""
    key = (paper, page_no)
    if key in _dividers:
        return _dividers[key]
    import pymupdf
    page = load_pdf(paper)[page_no]
    W, H = pg["w"], page.rect.height
    clip = pymupdf.Rect(W * 0.40, H * 0.08, W * 0.60, H * 0.90)
    pix = page.get_pixmap(dpi=72, clip=clip, colorspace=pymupdf.csGRAY)
    w, h, sm = pix.width, pix.height, pix.samples
    ink = [sum(1 for y in range(h) if sm[y * w + x] < 170) for x in range(w)]
    sx = clip.width / w

    def crossed(x):   # words straddling this x (a rule is never crossed by text)
        X = clip.x0 + (x + 0.5) * sx
        return sum(1 for v in pg["words"] if v[0] < X - 1 and v[2] > X + 1 and H * 0.16 < v[1] < H * 0.9)

    best = next((x for x in sorted(range(w), key=lambda x: -ink[x]) if ink[x] > h * 0.3 and crossed(x) == 0), None)
    if best is not None:
        d = clip.x0 + (best + 0.5) * sx
    else:
        right = [c["x"] for c in candidates(pg) if c["x"] > W * 0.45]
        if right:
            d = min(right) - 8
        else:
            free = [x for x in range(w) if crossed(x) == 0]
            mid = (W * 0.5 - clip.x0) / sx
            d = clip.x0 + ((min(free, key=lambda x: abs(x - mid)) if free else mid) + 0.5) * sx
    _dividers[key] = d
    return d


def column_range(paper, pages, page_no, col, two_col, mcq=False):
    """(x0, x1) of a question's region on this page"""
    pg = pages[page_no]
    W = pg["w"]
    if two_col:
        d = divider(paper, page_no, pg)
        return (W * 0.04, d - 3) if col == 0 else (d + 3, W * 0.97)
    if not is_modern(paper):
        return (0, W)
    # modern answer booklets: stop at the MARKS column, but never clip body text that runs wider
    marks = [w[2] for w in pg["words"] if w[4].upper() == "MARKS" and w[0] > W * 0.7 and w[1] < pg["h"] * 0.1]
    if not marks and mcq:                                  # a multiple-choice page has no MARKS column to stop at (a
        return (24, W - 24)                                # table or drawing may run wider than the booklets' text)
    if not marks:
        every = sorted(w[2] for q in pages for w in q["words"] if w[4].upper() == "MARKS" and w[0] > W * 0.7 and w[1] < q["h"] * 0.1)
        marks = every[len(every) // 2: len(every) // 2 + 1]
    if not marks:
        return (0, W)
    body = [w[2] for w in pg["words"] if w[4].upper() not in ("MARKS", "DO", "NOT", "WRITE", "IN", "THIS", "MARGIN")
            and w[0] < W * 0.92 and pg["h"] * 0.06 < w[1] < pg["h"] * 0.92]
    return (24, max([max(marks) + 1] + [x + 2 for x in body]))


def cut_turn(pg, x0, x1, y0, y1):
    """end a segment above any '[Turn over' / '[END OF' inside it"""
    ys = [w[1] - 3 for w in pg["words"] if w[4].startswith(("[Turn", "[END")) and x0 - 5 <= w[0] <= x1 and y0 < w[1] < y1]
    return min(ys + [y1])


def ends_paper(pages, p):
    prev, this = page_text(pages[p - 1]), page_text(pages[p])
    return ("[END" in prev or "END OF" in prev or re.search(r"Total marks\s*[—–-]", this) or "BLANK PAGE" in this
            or "ADDITIONAL SPACE" in this.upper() or "Acknowledgement" in this or len(pages[p]["words"]) < 8)


# ---------------------------------------------------------------- build
def find_anchors(paper, pages):
    """question numbers in reading order with their page, column and part"""
    restarts = two_parts(paper)                             # (Paper 2's numbering starts again)
    # Paper 2 starts at its cover ("Paper 2" with its "Total marks") or where the numbering restarts, once Paper 1 has
    # had its questions: a multiple-choice Paper 1 has 20 or more (a restart after 12 is Paper 2's); a written one
    # (Mathematics' 7-9) any
    cover_after, restart_after = (20, 12) if mcq_count(paper) else (1, 1)
    anchors, expected, part = [], 1, 1
    for pi, pg in enumerate(pages):
        txt = page_text(pg)
        if restarts and "Paper 2" in txt and pi > 3 and expected > cover_after and part == 1 and "Total marks" in txt:
            part, expected = 2, 1
        if not anchors and re.search(r"Read [Cc]arefully", txt):   # an old cover, before the first question: its
            continue                                       # instructions are numbered "1." too (old AH Mathematics
                                                           # 2007-2011; a question may say "read carefully")
        cands = candidates(pg)
        cands += override_candidates(paper, pi, cands)
        two = two_column(paper, pg, cands)
        for c in cands:
            c["col"] = 1 if (two and c["x"] > pg["w"] * 0.42) else 0
            c["two"] = two
        for c in sorted(cands, key=lambda c: (c["col"], c["y"])):
            if restarts and c["q"] == 1 and expected > restart_after and part == 1 and anchors and pi > anchors[-1]["page"]:
                part, expected = 2, 1          # Paper 2 restarts the numbering
            if expected <= c["q"] <= expected + 3:
                anchors.append(dict(c, page=pi, part=part))
                expected = c["q"] + 1
    return anchors


def start_y(pg, a, x0, x1):
    """a question's top: 6 pt above its number, or above its first line's formula where that rises higher (a
    fraction's numerator: AH Mathematics 2025 P1 Q2's "(2x³ + x)/…")"""
    return min(a["y"] - 6, line_top(pg["words"], x0, x1, a["y"]) - 2)


def segments_for(paper, pages, a, nxt, default_top):
    """the regions from anchor a up to the next anchor (or the end of the question)"""
    segs, p, col, y0 = [], a["page"], a["col"], None
    while True:
        pg = pages[p]
        two = a["two"] if p == a["page"] else (two_column(paper, pg, candidates(pg)) or bool(nxt and nxt["page"] == p and nxt["two"]))
        x0, x1 = column_range(paper, pages, p, col, two, is_mcq(paper, a["part"], a["q"]))
        if y0 is None:
            y0 = start_y(pg, a, x0, x1)
        if nxt and nxt["page"] == p and (not two or nxt["col"] == col):
            y1 = start_y(pg, nxt, x0, x1)
            continuation = not (p == a["page"] and col == a["col"])
            if not (continuation and two and col == 1 and y1 - y0 < 70):
                segs.append({"page": p, "rect": [x0, y0, x1, cut_turn(pg, x0, x1, y0, y1)]})
            break
        segs.append({"page": p, "rect": [x0, y0, x1, cut_turn(pg, x0, x1, y0, footer_y(pg))]})
        if two and col == 0:
            col, y0 = 1, header_y(pg, default_top)
            continue
        p += 1
        col = 0
        if p >= len(pages) or len(segs) > 8:
            break
        if (nxt is None or nxt["part"] != a["part"]) and ends_paper(pages, p):
            break
        y0 = header_y(pages[p], default_top)
        if nxt and nxt["page"] == p and nxt["y"] - y0 < 20 and (not nxt["two"] or nxt["col"] == 0):
            break
    return segs


def build(paper):
    pages = load_words(paper)
    default_top = marks_header_top(pages) if is_modern(paper) else None
    anchors = find_anchors(paper, pages)
    out = []
    for i, a in enumerate(anchors):
        nxt = anchors[i + 1] if i + 1 < len(anchors) else None
        segs = segments_for(paper, pages, a, nxt, default_top)
        text = " | ".join(" ".join(w[4] for w in reading_order(words_in(pages[s["page"]]["words"], s["rect"]))) for s in segs)
        out.append({"part": a["part"], "q": a["q"], "page": a["page"], "box": a["box"], "segments": segs, "text": text})
    return out


def main():
    os.makedirs(INDEX_DIR, exist_ok=True)
    for paper in list_papers():
        qs = build(paper)
        save_json(os.path.join(INDEX_DIR, paper + ".json"), qs)
        missing = [(q["part"], n) for a, q in zip(qs, qs[1:]) if a["part"] == q["part"] for n in range(a["q"] + 1, q["q"])]
        parts = {}
        for q in qs:
            parts.setdefault(q["part"], []).append(q["q"])
        summary = ", ".join(f"part {p}: Q{min(v)}-{max(v)} ({len(v)})" for p, v in parts.items())
        print(f"{paper}: {summary}" + (f"  MISSING {missing}" if missing else ""))


if __name__ == "__main__":
    main()
