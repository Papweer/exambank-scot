"""Step 2: find every question in each paper and the page regions it occupies.

Output <course>/index/<paper>.json: [{part, q, page, box, segments: [{page, rect}], text, section}]
  box      the printed question number's word box (the converter's number slot)
  segments the page regions in reading order; two-column pages (older multiple choice) give column-wide regions
  section  the "SECTION n" the question is printed under, where its series names its sections (course.json
           "sections": Computing Science's Section 1, then Database or Web)

Question numbers are found as 'N.' tokens at the left of a column, in increasing order, set in the face their first
is (a numbered list in a box, in Times, is no question: AH Computing Science 2017 Q2(d)). Manual fixes for papers
where the number is unreadable go in the course's question_overrides.json: {paper: [[q, page, x, y], ...]}."""
import os, re, sys
from functools import lru_cache
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (INDEX_DIR, COURSE_DIR, MAX_PAGES, list_papers, load_pdf, load_words, is_modern, is_mcq, two_parts, mcq_count, series,
                    footer_y, line_top,
                    page_text, words_in, reading_order, load_json, save_json)
from converter.faces import family

NUM = re.compile(r"^(\d{1,2})[.,]$")
JOINED = re.compile(r"^(\d{1,2})\.(?=[A-Z][a-z])")   # a number set against its first word ("31.The": old AH Chemistry 2011)
OVERRIDES = load_json(os.path.join(COURSE_DIR, "question_overrides.json"), {})


# ---------------------------------------------------------------- page layout
def marks_header_top(pages):
    """typical y of the 'MARKS' column header in a modern paper (used for pages that lack one)"""
    tops = sorted(w[1] for pg in pages for w in pg["words"] if w[4].upper() == "MARKS" and w[1] < pg["h"] * 0.1 and w[0] > pg["w"] * 0.7)
    return tops[len(tops) // 2] if tops else None


def header_y(pg, default_top=None):
    """top of the usable page area: the 'MARKS' header if present, else the paper's usual header, else 3%"""
    ys = [w[1] for w in pg["words"] if w[4].upper() == "MARKS" and w[1] < pg["h"] * 0.1 and w[0] > pg["w"] * 0.7]
    if ys:                                                 # (the old layout's "Marks" heads its margin column only:
        if any(w[4] == "Marks" for w in pg["words"] if w[1] == min(ys)):    # text left of it may start higher,
            ys += [w[1] for w in pg["words"] if w[1] < min(ys) - 2 and w[0] < pg["w"] * 0.6   # revised Higher
                   and pg["h"] * 0.03 < w[1] and "continued" not in w[4]]                   # Chemistry 2015 Q10(b)(iii))
        return min(ys) - 2
    if default_top is not None:
        return default_top - 2
    return pg["h"] * 0.03


@lru_cache(maxsize=64)
def spans(paper, page_no):
    """a page's text spans, read once: [(box, text, bold, the family of its face)]"""
    return [(s["bbox"], s["text"], bool(s["flags"] & 16 or "Bold" in s["font"]), family(s["font"]))
            for b in load_pdf(paper)[page_no].get_text("dict")["blocks"] for l in b.get("lines", []) for s in l["spans"]]


def bold_numbers(paper, page_no):
    """the boxes of the numbers a page prints bold (every series prints its question numbers bold)"""
    return [box for box, text, bold, _ in spans(paper, page_no) if bold and NUM.match(text.strip())]


def face_at(paper, page_no, box):
    """the family of the typeface a word at box is set in ("trebuchet": Trebuchet2010-Bold, TrebuchetMS)"""
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    return next((f for (x0, y0, x1, y1), _, _, f in spans(paper, page_no) if x0 <= cx <= x1 and y0 <= cy <= y1), None)


def candidates(pg, bold=()):
    """question-number tokens that start a line at the left of a column: followed on their line by a word near them,
    alone on it, or printed bold (a structure or an equation set well along the line follows: old Higher Chemistry
    2015 Q23, Higher 2020 P1 Q22)"""
    W, ws, out = pg["w"], pg["words"], []
    for w in ws:
        cy = (w[1] + w[3]) / 2
        same_line = [v for v in ws if v is not w and v[1] - 2 < cy < v[3] + 2]
        stop = next((v for v in same_line if v[4] == "." and 0 <= v[0] - w[2] < 3), None) if w[4].isdigit() else None
        if stop:                                           # its stop set apart ("17 .": revised Higher Chemistry 2012)
            same_line.remove(stop)
            w = [w[0], min(w[1], stop[1]), stop[2], max(w[3], stop[3]), w[4] + "."]
        m, joined = NUM.match(w[4].strip()), False
        if not m and JOINED.match(w[4]):
            m, joined = JOINED.match(w[4]), True
        if not m or not (w[0] < W * 0.16 or W * 0.45 < w[0] < W * 0.58):
            continue
        right_col = w[0] > W * 0.45
        strong = any(b[0] - 3 < w[0] and (joined or w[2] < b[2] + 3) and b[1] < cy < b[3] for b in bold)
        lefts = [v for v in same_line if v[2] <= w[0] + 1 and (not right_col or w[0] - v[2] < (5 if strong else 20))]
        rights = [w] if joined else [v for v in same_line if 0 <= v[0] - w[2] < 45]
        alone = all(v[0] - w[2] > 100 for v in same_line)   # (alone on its line but for a figure's labels: a
        if not lefts and (rights or alone and not right_col or strong):  # photograph or a graph follows, old AH Maths 2007 Q16)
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
    """older papers print Section A in two columns: a right-column number of a multiple-choice question and none past
    them (Section B's, where its numbering runs on: old Higher Physics' 21-30; old Higher Chemistry's Section A runs
    to 40, its Section B starting again at 1 in one column); a paper without multiple choice never"""
    n = mcq_count(paper)
    if is_modern(paper) or not n:
        return False
    return any(c["x"] > pg["w"] * 0.42 and c["q"] <= n for c in cands) and not any(c["q"] > n for c in cands)


_dividers, _spans, _zones = {}, {}, {}   # (paper, page): the rule's x; the stretches it is drawn over (the columns'
                                         # bands); the zones the page's questions start in


def divider(paper, page_no, pg):
    """x of the rule between the two columns (pixel analysis), else a clear vertical gap near the middle"""
    key = (paper, page_no)
    if key in _dividers:
        return _dividers[key]
    _spans[key] = None
    import pymupdf
    page = load_pdf(paper)[page_no]
    W, H = pg["w"], page.rect.height
    clip = pymupdf.Rect(W * 0.40, H * 0.08, W * 0.60, H * 0.90)
    pix = page.get_pixmap(dpi=72, clip=clip, colorspace=pymupdf.csGRAY)
    w, h, sm = pix.width, pix.height, pix.samples
    ink = [sum(1 for y in range(h) if sm[y * w + x] < 170) for x in range(w)]
    sx, sy = clip.width / w, clip.height / h

    def runs(x):      # the stretches of ink down this column of pixels a tenth of it long or more: [(top, bottom)]
        out, start, last = [], None, None
        for y in range(h):
            if sm[y * w + x] < 170:
                if start is not None and y - last > 4:
                    out.append((start, last + 1))
                    start = None
                if start is None:
                    start = y
                last = y
        if start is not None:
            out.append((start, last + 1))
        return [r for r in out if r[1] - r[0] >= h * 0.1]

    def crossed(x, top=0, bottom=h):   # words straddling this x beside the rule (a rule is never crossed by text;
        X = clip.x0 + (x + 0.5) * sx   # a question set across the page above or under the columns crosses its x)
        y0, y1 = max(H * 0.16, clip.y0 + top * sy), min(H * 0.9, clip.y0 + bottom * sy)
        return sum(1 for v in pg["words"] if v[0] < X - 1 and v[2] > X + 1 and y0 < v[1] < y1)

    def rule(x):      # the column's stretches if it is the rule: a long one, nothing crossing it (a dashed rule: its ink)
        rs = runs(x)
        if not rs and ink[x] > h * 0.3:
            rs = [(0, h)]
        if rs and (ink[x] > h * 0.3 or max(b - t for t, b in rs) >= h * 0.15) and not any(crossed(x, *r) for r in rs):
            return rs

    best = next(((x, rs) for x in sorted(range(w), key=lambda x: -ink[x]) if ink[x] > h * 0.1 for rs in [rule(x)] if rs),
                None)
    vector = _vector_rule(page, pg, clip)                 # (a rule the pixels miss: 0.5 pt between two pixel columns,
    if vector and (best is None or abs(vector[0] - (clip.x0 + (best[0] + 0.5) * sx)) > 2   # where a table's border
                   and vector[2] > sum(b - t for t, b in best[1]) * sy):                    # on one was taken)
        d, _spans[key] = vector[0], vector[1]
    elif best is not None:
        d = clip.x0 + (best[0] + 0.5) * sx
        _spans[key] = [(0 if t == 0 else clip.y0 + t * sy, H if b >= h else clip.y0 + b * sy) for t, b in best[1]]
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


def _vector_rule(page, pg, clip):
    """the rule between the columns as the page draws it: the vertical lines inside the clip at one x, joined where
    under 6 pt apart, a sixth of the page long in all and crossed by no word -> (x, [(top, bottom)], length) or None
    (old AH Chemistry 2013, Revised AH 2014: a 0.5 pt rule the 72 dpi pixels lose)"""
    lines = []
    for dr in page.get_drawings():
        for it in dr["items"]:
            if it[0] == "l" and abs(it[1].x - it[2].x) < 0.6 and abs(it[1].y - it[2].y) > 20:
                x, y0, y1 = (it[1].x + it[2].x) / 2, min(it[1].y, it[2].y), max(it[1].y, it[2].y)
            elif it[0] == "re" and it[1].width < 1.5 and it[1].height > 20:
                x, y0, y1 = (it[1].x0 + it[1].x1) / 2, it[1].y0, it[1].y1
            else:
                continue
            if clip.x0 < x < clip.x1:
                lines.append((x, y0, y1))
    found = None
    for x in sorted({round(l[0]) for l in lines}):
        spans = []
        for _, y0, y1 in sorted((l for l in lines if abs(l[0] - x) <= 1), key=lambda l: l[1]):
            if spans and y0 - spans[-1][1] < 6:
                spans[-1] = (spans[-1][0], max(spans[-1][1], y1))
            else:
                spans.append((y0, y1))
        length = sum(b - t for t, b in spans)
        crossed = any(v[0] < x - 1 and v[2] > x + 1 and t < v[1] < b for v in pg["words"] for t, b in spans)
        if length >= page.rect.height / 6 and not crossed and (found is None or length > found[2]):
            found = (x, spans, length)
    return found


def bands(paper, page_no, pg):
    """[(top, bottom)] of a two-column page's columns: the stretches of the rule between them (old Higher Chemistry
    sets a question across the page above or under them: old 2012 Q7, revised 2015 Q11 and Q14); None without a rule"""
    divider(paper, page_no, pg)
    return _spans[(paper, page_no)]


def band_at(paper, page_no, pg, y):
    """the band of a two-column page that y is in: (top, bottom), or None"""
    return next(((t, b) for t, b in bands(paper, page_no, pg) or [] if t - 10 < y < b), None)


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
        cands = candidates(pg, bold_numbers(paper, pi))
        cands += override_candidates(paper, pi, cands)
        two = two_column(paper, pg, cands)
        spans = bands(paper, pi, pg) if two else None
        for c in cands:                       # each in its zone of the page: a band of columns (by its top) or, set
            c["col"] = 1 if (two and c["x"] > pg["w"] * 0.42) else 0              # across the page outside them,
            c["two"], c["zone"] = two, 0                                         # its own
            if spans:
                inside = band_at(paper, pi, pg, c["y"])
                if inside:
                    c["zone"] = inside[0]
                elif c["col"] == 1:
                    c["zone"] = max([t for t, b in spans if t <= c["y"]], default=0)
                else:
                    c["two"], c["wide"], c["zone"] = False, True, c["y"]
        for c in sorted(cands, key=lambda c: (c["zone"], c["col"], c["y"])):
            if restarts and c["q"] == 1 and expected > restart_after and part == 1 and anchors and pi > anchors[-1]["page"]:
                part, expected = 2, 1          # Paper 2 restarts the numbering
            last = anchors[-1] if anchors else None
            if last and last["part"] == part and not (c["col"] or c["two"] or last["col"] or last["two"]) \
                    and c["x"] - last["x"] > 12:   # (a numbered step inside a question, indented: old AH Chemistry
                continue                           # 2011 Q5's procedure, "6. Stopper the flask"; numbers drift 7 pt)
            c["face"] = face_at(paper, pi, c["box"])
            if anchors and None not in (anchors[0]["face"], c["face"]) and c["face"] != anchors[0]["face"]:
                continue                       # (set in another face than the paper's first question number: a
                                               # numbered algorithm in a box, AH Computing Science 2017 Q2(d)'s "3.")
            if expected <= c["q"] <= expected + 3:
                anchors.append(dict(c, page=pi, part=part))
                expected = c["q"] + 1
                _zones.setdefault((paper, pi), set()).add(c["zone"])
    return anchors


OPEN, CLOSE = "([{", ")]}"


def start_y(pg, a, x0, x1):
    """a question's top: 6 pt above its number, or above its first line's formula where that rises higher (a
    fraction's numerator: AH Mathematics 2025 P1 Q2's "(2x³ + x)/…"), or a matrix's rows over the line, between a
    bracket pair on it (old AH Mathematics 2011 Q4's first row, a line above its "4.")"""
    top = min(a["y"] - 6, line_top(pg["words"], x0, x1, a["y"]) - 2)
    line = sorted((w for w in pg["words"] if w[1] < a["box"][3] and w[3] > a["box"][1] and x0 <= w[0] <= x1),
                  key=lambda w: w[0])                     # (what stands on its line, reaching above or below it)
    for k, w in enumerate(line):
        if w[4] in OPEN and w[3] - w[1] > 1.5 * (a["box"][3] - a["box"][1]):     # (a tall bracket, rows inside it)
            shut = next((v for v in line[k + 1:] if v[4] == CLOSE[OPEN.index(w[4])]), None)
            if shut:
                rows = [v[1] for v in pg["words"] if w[2] <= v[0] and v[2] <= shut[0] and a["y"] - 25 < v[1] < a["y"] - 2]
                top = min([top] + [y - 2 for y in rows])
    return top


def segments_for(paper, pages, a, nxt, default_top):
    """the regions from anchor a up to the next anchor (or the end of the question)"""
    segs, p, col, y0, zone = [], a["page"], a["col"], None, a.get("zone", 0)
    while True:
        pg = pages[p]
        two = a["two"] if p == a["page"] else (two_column(paper, pg, candidates(pg)) or bool(nxt and nxt["page"] == p and nxt["two"]))
        x0, x1 = column_range(paper, pages, p, col, two, is_mcq(paper, a["part"], a["q"]))
        if y0 is None:
            y0 = start_y(pg, a, x0, x1)
        later = two and nxt and nxt["page"] == p and nxt.get("zone", 0) > zone    # the next starts lower down, in
        if nxt and nxt["page"] == p and (not two or nxt["col"] == col) and not later:   # columns or across the page
            y1 = start_y(pg, nxt, x0, x1)
            continuation = not (p == a["page"] and col == a["col"])
            if not (continuation and two and col == 1 and y1 - y0 < 70):
                segs.append({"page": p, "rect": [x0, y0, x1, cut_turn(pg, x0, x1, y0, y1)]})
            break
        bottom = footer_y(pg, turn=not two)
        here = band_at(paper, p, pg, y0) if two else None
        if here and any(z > here[0] for z in _zones.get((paper, p), ())):   # a column ends with its band's rule
            bottom = min(bottom, here[1])                  # where a question follows under it (the rule may stop
                                                           # short of the column's last line: old 2007 Q4's "D")
        if later:
            bottom = min(bottom, start_y(pg, nxt, x0, x1) if nxt.get("wide") else nxt["zone"] - 2)
        segs.append({"page": p, "rect": [x0, y0, x1, cut_turn(pg, x0, x1, y0, bottom)]})
        if two and col == 0:
            col, y0 = 1, max(header_y(pg, default_top), here[0] if here else 0)
            continue
        if later:
            break
        p += 1
        col, zone = 0, 0
        if p >= len(pages) or len(segs) > MAX_PAGES:
            break
        if (nxt is None or nxt["part"] != a["part"]) and ends_paper(pages, p):
            break
        while p < len(pages) - 1 and "BLANK PAGE" in page_text(pages[p]) and not (nxt and nxt["page"] == p):
            p += 1                                         # (a blank page between two questions is neither's: N5
                                                           #  Computing Science 2026's page 14, in Q11 (g) before)
        y0 = header_y(pages[p], default_top)
        if nxt and nxt["page"] == p and nxt["y"] - y0 < 20 and (not nxt["two"] or nxt["col"] == 0):
            break
    return segs


def preambles(pages):
    """the lines that set up several questions ("Questions 24 and 25 refer to the equation shown.", "Questions 3 to 5
    relate to …": Chemistry's multiple choice) -> [(page, x, y, [question numbers])]"""
    out = []
    for pi, pg in enumerate(pages):
        ws = reading_order(pg["words"])
        for k, w in enumerate(ws):
            if w[4] != "Questions":
                continue
            nums, rng, j = [], False, k + 1
            while j < len(ws) and abs(ws[j][1] - w[1]) < 3 and re.fullmatch(r"and|to|,|\d{1,2},?", ws[j][4]):
                t = ws[j][4].rstrip(",")
                if t == "to":
                    rng = True
                elif t.isdigit():
                    nums += list(range(nums[-1] + 1, int(t) + 1)) if rng and nums else [int(t)]
                    rng = False
                j += 1
            if len(nums) > 1 and j < len(ws) and ws[j][4] in ("refer", "relate"):
                out.append((pi, w[0], w[1], nums))
    return out


def shared(out, pages, part_of):
    """each preamble given to the questions it sets up: the first's region starts at it (the question before ends
    above it), and each of the others has it, down to the first's number, as its first region"""
    for pi, x, y, nums in preambles(pages):
        qs = {q["q"]: q for q in out if q["part"] == part_of(pi, y) and q["q"] in nums}
        first = qs.get(nums[0])
        if not first or first["segments"][0]["page"] != pi or first["segments"][0]["rect"][1] < y:
            continue
        x0, top, x1, _ = first["segments"][0]["rect"]
        if not x0 - 2 <= x <= x1:
            continue
        for q in out:                                    # (the question before: it ends above the preamble)
            q["segments"] = [dict(s, rect=[s["rect"][0], s["rect"][1], s["rect"][2], y - 4])
                             if s["page"] == pi and s["rect"][0] - 2 <= x <= s["rect"][2] and s["rect"][1] < y < s["rect"][3]
                             else s for s in q["segments"]]
            q["segments"] = [s for s in q["segments"] if s["rect"][3] - s["rect"][1] > 6]
        block = {"page": pi, "rect": [x0, y - 4, x1, top]}
        first["segments"][0]["rect"][1] = y - 4
        for n in nums[1:]:
            if n in qs:
                qs[n]["segments"] = [dict(block, rect=list(block["rect"]))] + qs[n]["segments"]


_edge_ink = {}


def edge_chars(paper, page_no, W):
    """the boxes of the characters a page prints in its outer margins (x under 4% or over 97% of its width), those a
    word list leaves out too (Imprint's glyphs coded as control characters: old AH Chemistry 2010)"""
    key = (paper, page_no)
    if key not in _edge_ink:
        _edge_ink[key] = [c["bbox"] for b in load_pdf(paper)[page_no].get_text("rawdict")["blocks"]
                          for l in b.get("lines", []) for s in l["spans"] for c in s["chars"]
                          if not c["c"].isspace() and (c["bbox"][0] < W * 0.04 or c["bbox"][2] > W * 0.97)]
    return _edge_ink[key]


def widened(paper, pages, segs):
    """a two-column page's segments reaching out to what is printed beyond their outer edge, within their own height
    (a diagram's labels past the column's margin: old AH Chemistry 2010's "R" at x 17, 2015's at x 581)"""
    for s in segs:
        pg, (x0, y0, x1, y1) = pages[s["page"]], s["rect"]
        W = pg["w"]
        if abs(x0 - W * 0.04) >= 0.5 and abs(x1 - W * 0.97) >= 0.5:
            continue
        inside = [w for w in pg["words"] + [list(b) for b in edge_chars(paper, s["page"], W)]
                  if y0 <= (w[1] + w[3]) / 2 <= y1]
        if abs(x0 - W * 0.04) < 0.5:
            s["rect"][0] = min([x0] + [w[0] - 1 for w in inside if w[0] < x0 and w[2] > x0 - 30])
        if abs(x1 - W * 0.97) < 0.5:
            s["rect"][2] = max([x1] + [w[2] + 1 for w in inside if w[2] > x1 and w[0] < x1 + 30])
    return segs


SECTION = re.compile(r"^SECTION (\d)\b")


def printed_sections(pages):
    """where the paper's sections start: [(page, y, n)] for each "SECTION n — …" heading after the cover (never its
    "[END OF SECTION n]")"""
    out = []
    for pi, pg in enumerate(pages[1:], 1):
        for line in lines_of(pg):
            m = SECTION.match(line[1])
            if m and not out or m and int(m.group(1)) == out[-1][2] + 1:
                out.append((pi, line[0], int(m.group(1))))
    return out


def lines_of(pg):
    """a page's lines of words, top to bottom: [(y, text)]"""
    rows = {}
    for w in sorted(pg["words"], key=lambda w: (round(w[1]), w[0])):
        rows.setdefault(round(w[1]), []).append(w[4])
    return [(y, " ".join(ws)) for y, ws in sorted(rows.items())]


AHEAD = re.compile(r"^(?:For\s+questions?\s+1\b|Refer\s+to\s+(?:the\s+)?supplementary\s+sheets?\b.*\bquestions?\s+1\b)")
                     # (never an instruction: "Answer questions 1–20 on the answer sheet"; "Refer to supplementary sheet
                     #  1 for use with question 1.", AH Graphic Communication 2025)


def ahead(q, pages):
    """the lines a page prints above its first question's number to set it up, from one naming it ("For questions
    1 (a) to (f), refer to the information provided on supplementary sheets 1 and 2.", then the leaflet the question is
    on: Higher Graphic Communication 2025 and 2026, question 1's number half way down its page; "Refer to supplementary
    sheet 1 for use with question 1.", AH 2025): its first region starts there"""
    s = q["segments"][0]
    x0, y0, x1, _ = s["rect"]
    rows = {}
    for w in pages[s["page"]]["words"]:
        if x0 - 40 <= w[0] < x1 and w[3] <= y0:
            rows.setdefault(round(w[1]), []).append(w)
    for y in sorted(rows):
        if AHEAD.search(" ".join(w[4] for w in sorted(rows[y], key=lambda w: w[0]))):
            s["rect"] = [min(x0, min(w[0] for w in rows[y]) - 2), y - 3, x1, s["rect"][3]]
            return


def build(paper):
    pages = load_words(paper)
    default_top = marks_header_top(pages) if is_modern(paper) else None
    anchors = find_anchors(paper, pages)
    starts = printed_sections(pages) if series(paper).get("sections") else []   # (a series naming its sections: the
    out = []                                                                    #  section each question is printed in)
    for i, a in enumerate(anchors):
        nxt = anchors[i + 1] if i + 1 < len(anchors) else None
        segs = segments_for(paper, pages, a, nxt, default_top)
        out.append({"part": a["part"], "q": a["q"], "page": a["page"], "box": a["box"], "segments": segs})
        if starts:
            out[-1]["section"] = max([n for pi, y, n in starts if (pi, y) <= (a["page"], a["y"])], default=1)
    def part_of(pi, y):                                  # (the part a place on the paper is in: its next question's)
        later = [a for a in anchors if (a["page"], a["y"]) >= (pi, y)]
        return later[0]["part"] if later else anchors[-1]["part"]
    shared(out, pages, part_of)
    for q in out:                                        # (what is printed above a part's first question to set it up)
        if q["q"] == 1:
            ahead(q, pages)
    for q in out:
        q["segments"] = widened(paper, pages, q["segments"])     # (a preamble's diagram too)
        q["text"] = " | ".join(" ".join(w[4] for w in reading_order(words_in(pages[s["page"]]["words"], s["rect"])))
                               for s in q["segments"])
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
