"""Step 4: split each written question into its parts, and its marking scheme into the matching rows.

Output <course>/index/parts_<group>_<year>.json:
{ "<part>_<q>": { "stem": [region...],
                  "parts": [ {"label": "a", "parent": null, "regions": [...]}, {"label": "a.i", "parent": "a", ...} ],
                  "ms": { "a": [region...], "a.i": [...] } } }
A parent part's own regions are its intro text (before its first child); a parent with no regions is just a heading.
Part labels are found as '(a)', '(i)' tokens at the left of the text. Manual fixes go in the course's parts_overrides.json:
{paper: {"<part>_<q>": {"inject": [[page, y, x, letter|null, roman|null], ...]}}} ("ms_inject" the same for a scheme's
labels: a misprinted one); "marks": [[page, y], ...] there
names a mark the converter cannot tell from a number ending the text (set closer to it than converter/slots.py wants).
Each part also records "lab": {"page", "rect", "text"} - the printed label token - so the site can relabel parts
when some are left out of a paper; "ms_lab" holds the same for the marking rows."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vocabulary as V
from facts import marks_edges, paper_numbers
from questions import face_at
from common import (INDEX_DIR, COURSE_DIR, CONFIG, list_papers, load_words, load_index, load_ms_index, ms_segments, line_top, is_modern,
                    is_mcq, ms_of, paper_key, words_in, load_json, save_json, load_pdf)

LETTER = re.compile(rf"^\(({V.LETTER})\)$")                  # (the labels' ranges: vocabulary.py)
CAP = re.compile(rf"^\(({V.CAPITAL})\)$")                      # (A), (B) sub-items inside a part
SUBCAP = re.compile(rf"^\(({V.SUBROMAN})\)$")                 # (I), (II) items inside a sub-item
ROMAN = re.compile(rf"^\(({V.ROMAN})\)$")
BOTH = re.compile(rf"^\(({V.LETTER})\)\(({V.ROMAN})\)$")
BARE_LETTER = re.compile(rf"^{V.LETTER}$")
BARE_ROMAN = re.compile(rf"^({V.ROMAN})$")
OVERRIDES = load_json(os.path.join(COURSE_DIR, "parts_overrides.json"), {})


def classify_label(token, x, W, in_ms, column=None):
    """-> (letter, roman) or None for a part-label token; a capital (A)-(D) sub-item comes back as (None, "A").
    A scheme's bare 'a' / 'i' counts in its label columns: near the page's left, or under its "Question" header
    (column: that header's x span; the 2013 AH schemes set their labels from 72 to 113 pt)"""
    t = re.sub(r"\s+", "", token).replace("\x0b", "(").replace("\x0c", ")")   # pages whose font maps ( ) to control codes
    if in_ms and re.fullmatch(r"I(i{1,2}|v)", t):            # "Ii" for ii (old AH 2010's scheme)
        t = t.lower()
    m = BOTH.match(t)
    if m:
        return m.group(1), m.group(2)
    if LETTER.match(t):
        return LETTER.match(t).group(1), None
    if ROMAN.match(t):
        return None, ROMAN.match(t).group(1)
    if CAP.match(t) or SUBCAP.match(t):
        return None, (CAP.match(t) or SUBCAP.match(t)).group(1)
    under = column is not None and column[0] - 6 <= x <= column[1] + 2
    if in_ms and (x < W * 0.13 or under) and BARE_LETTER.match(t):   # 2015 schemes print bare 'a' / 'i' in the label columns
        return t, None
    if in_ms and (x < W * 0.17 or under) and BARE_ROMAN.match(t):
        return None, t
    return None


def question_column(pg):
    """the x span of a scheme page's "Question" column header (its first row), or None"""
    heads = [w for w in pg["words"] if w[4] == "Question" and w[1] < pg["h"] * 0.2 and w[0] < pg["w"] * 0.3]
    return (heads[0][0], heads[0][2]) if heads else None


def reading_order(labels):
    """[(y, x, ...)] sorted top to bottom, left to right on a line: labels whose y differ by under 4 pt share a line"""
    out, line_y = [], None
    for lab in sorted(labels, key=lambda t: (t[0], t[1])):
        if line_y is None or lab[0] - line_y >= 4:
            line_y = lab[0]
        out.append((line_y, lab[1]) + tuple(lab))
    return [t[2:] for t in sorted(out, key=lambda t: (t[0], t[1]))]


ROMANS = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"]


def drop_stray_romans(found):
    """a bare 'v' in a scheme's label column is usually the velocity symbol: a bare roman label from 'v' up counts
    only when the previous roman label is its predecessor"""
    out, last, cur = [], None, None
    for item in found:
        letter, roman, box = item[3], item[4], item[5]
        if roman and not letter and roman in ROMANS[4:] and box and not box[4].startswith("("):
            if last != ROMANS[ROMANS.index(roman) - 1]:
                continue
        if letter:
            if letter != cur or roman:                 # (a scheme printing the letter on each of its rows, "6 a iv",
                last = roman                           # "6 a v", keeps the sequence)
            cur = letter
        elif roman and roman.islower():
            last = roman
        out.append(item)
    return out


STRAY = {"`", "'", "\u2018", "\u2019", "\u00b4"}            # stray marks a scheme's question column can hold
TOTALS = re.compile(r"^\(?\d{1,2}(?:,\s*\d{1,2})*,?\)?$")    # a question's marks as an old scheme prints them by part


def labels_in(pg, rect, in_ms=False):
    """part labels inside rect that start a line in the label column -> [(y, x, letter, roman, box)];
    box = [x0, y0, x1, y1, text] of the printed token"""
    W = pg["w"]
    words = words_in(pg["words"], rect)
    column = question_column(pg) if in_ms else None
    numbers = [w[0] for w in pg["words"] if re.match(r"^\d{1,2}\.$", w[4]) and w[0] < W * 0.16] if in_ms else []
    out = []
    for w in words:
        lab = classify_label(w[4], w[0], W, in_ms, column)
        if lab and numbers and not w[4].startswith("(") and abs(w[0] - min(numbers)) < 5:
            continue                                   # (a bare letter where the question numbers stand: a formula's,
                                                       # a Mathematics row across the table, "c = −28"; the schemes'
                                                       # bare labels stand 14 pt or more right of them)
        if lab is None or w[0] > W * (0.23 if in_ms else 0.24) and not (lab[1] and lab[1].isupper() and w[0] < W * 0.3):
            continue
        if re.fullmatch(r"[a-hj-uwyz]", w[4].strip()) and any(0 <= v[0] - w[2] < 4 and abs((v[1] + v[3]) / 2 - (w[1] + w[3]) / 2) < 6
                                                            and classify_label(v[4], v[0], W, in_ms, column) is None for v in words):
            continue                                   # (a bare letter set close to what follows is a formula's: "f(x) =",
                                                       # "f′(x)", "e²ˣ", "h = c" in a scheme, AH Mathematics 2018-2024; a
                                                       # label stands apart, or beside the next label: AH Physics old
                                                       # 2011's "b ii A", its "i" by a garbled glyph)
        cy = (w[1] + w[3]) / 2
        line = [v for v in words if v[1] - 2 < cy < v[3] + 2]
        if any(v[2] <= w[0] + 1 and v[4].strip() and classify_label(v[4], v[0], W, in_ms, column) is None
               and not re.match(r"^\d{1,2}\.?$", v[4].strip()) and v[4].strip() not in STRAY
               and not (in_ms and TOTALS.match(v[4].strip())) for v in line):
            continue                                   # something other than labels sits to its left (but for an old
                                                       # scheme's marks by part, "1. (3,4) (a)": old AH Maths 2012; a
                                                       # word of a space alone, U+2003: AH Chemistry 2019 Q9(b)(ii); a
                                                       # stray mark, Higher Computing Science 2021 Q17's "`" by (c))
        if any("continued" in v[4] for v in line):
            continue
        out.append((w[1], w[0], lab[0], lab[1], [w[0], w[1], w[2], w[3], re.sub(r"\s+", "", w[4])]))
    return out


def reprinted(found):
    """a scheme that prints the question again before its answers (old AH Mathematics 2013: "(a) Find A².", "(b)…",
    then the answers' table, its rows labelled "a", "b" in the label column): the bracketed labels before the first
    bare one, each with a bare twin after it, are the question's, and the bare ones mark the rows (the first of each
    label would take the reprinted line, and every answer go to the last part's row)"""
    bare = [k for k, f in enumerate(found) if f[5] and not f[5][4].startswith("(")]
    if not bare:
        return found
    early = [f for f in found[:bare[0]] if f[5] and f[5][4].startswith("(")]
    twins = {(f[3], f[4]) for f in found[bare[0]:] if f[5] and not f[5][4].startswith("(")}
    if early and len(early) == bare[0] and all((f[3], f[4]) in twins for f in early):
        return found[bare[0]:]
    return found


_outlines = {}


def outlines(name, pno):
    """a page's characters drawn as filled outlines, as word boxes with no text (the 2019 AH Mathematics paper draws
    some formulas so: their lines' tops are where line_top looks): small filled shapes with curves"""
    if (name, pno) not in _outlines:
        if len(_outlines) > 64:
            _outlines.clear()
        page = load_pdf(name)[pno]
        _outlines[(name, pno)] = [(d["rect"].x0, d["rect"].y0, d["rect"].x1, d["rect"].y1, "")
                                  for d in page.get_drawings() if d.get("fill") is not None and d.get("color") is None
                                  and d["rect"].height < 40 and d["rect"].width < 60
                                  and any(it[0] == "c" for it in d["items"])]
    return _outlines[(name, pno)]


def stacked(found):
    """a scheme's sub-item label set on the line under its part's label, in the same cell ("(ii)" over "(A)": AH
    2024's scheme; and "(I)" under that "(A)": AH Chemistry 2019-2026): its row starts where that label's does"""
    out = list(found)
    for k in range(1, len(out)):
        si, y, x, letter, roman, box = out[k]
        psi, py, _px, _pletter, proman, pbox = out[k - 1]
        under = proman and (proman.islower() or CAP.match(f"({proman})") and SUBCAP.match(f"({roman})"))
        if roman and roman.isupper() and not letter and psi == si and under and box and pbox \
                and abs(box[0] - pbox[0]) < 12 and -2 < box[1] - pbox[3] < 4:
            out[k] = (si, py, x, letter, roman, box)
    return out


def label_box_near(pg, y, x, letter, roman):
    """the printed label token at an injected (y, x) position: the words there (a garbled font may have split the
    brackets off), named after the injected label"""
    hits = [w for w in pg["words"] if abs(w[1] - y) < 4 and x - 8 <= w[0] <= x + 14 and len(w[4].strip()) <= 5]
    if not hits:
        return None
    return [min(w[0] for w in hits), min(w[1] for w in hits), max(w[2] for w in hits), max(w[3] for w in hits), f"({letter or roman})"]


def build_tree(found):
    """[(seg, y, x, letter, roman, box)] in reading order -> [{label, parent, seg, y, box, intro_only?}].
    A capital (A)-(D) sub-item hangs under the latest leaf (the part or roman sub-part it is printed in), a capital
    roman (I)-(IV) item under the latest sub-item."""
    parts, current, leaf, item = [], None, None, None
    for seg, y, x, letter, roman, box in found:
        if roman and roman.isupper():
            sub = SUBCAP.match(f"({roman})")
            parent = item if sub else leaf
            if parent is None:
                continue
            parts.append({"label": f"{parent}.{roman}", "parent": parent, "seg": seg, "y": y, "box": box})
            if not sub:
                item = f"{leaf}.{roman}"
            continue
        item = None
        if letter and roman:
            parts.append({"label": letter, "parent": None, "seg": seg, "y": y, "box": box, "intro_only": True})
            parts.append({"label": f"{letter}.{roman}", "parent": letter, "seg": seg, "y": y, "box": box})
            current, leaf = letter, f"{letter}.{roman}"
        elif letter:
            parts.append({"label": letter, "parent": None, "seg": seg, "y": y, "box": box})
            current, leaf = letter, letter
        else:
            leaf = f"{current}.{roman}" if current else roman
            parts.append({"label": leaf, "parent": current, "seg": seg, "y": y, "box": box})
    seen, out = set(), []
    for p in parts:                                    # a label repeated on a continuation page keeps its first occurrence
        if p["label"] not in seen:
            seen.add(p["label"])
            out.append(p)
    return out


_RULES = {}


def rule_ys(src, page_no):
    """y positions of the horizontal rules of a marking table page (lines at least 100 pt wide)"""
    key = (src, page_no)
    if key not in _RULES:
        page = load_pdf(src)[page_no]
        ys = []
        for dr in page.get_drawings():
            r = dr["rect"]
            if r.width >= 100 and r.height <= 2:
                ys.append(r.y0)
        _RULES[key] = sorted(ys)
    return _RULES[key]


def snap_to_rule(src, page_no, y):
    """a marking row starts at the table rule just above its label, not at the label's baseline"""
    above = [r for r in rule_ys(src, page_no) if y - 16 <= r <= y + 2]
    return max(above) + 0.5 if above else y


def regions_between(segs, pages, start, end, in_ms=False):
    """regions from (seg, y) start to (seg, y) end (end=None: to the end of the last segment), skipping the page
    furniture at the top of continuation pages"""
    out = []
    s0, y0 = start
    s1, y1 = end if end else (len(segs) - 1, None)
    for si in range(s0, s1 + 1):
        seg = segs[si]
        x0, sy0, x1, sy1 = seg["rect"]
        top = y0 if si == s0 else sy0
        if si != s0:
            pg = pages[seg["page"]]
            heads = V.HEADER_WORDS | V.MARGIN_WORDS | {"marks."}
            top_words = [w for w in pg["words"] if sy0 - 2 <= w[1] <= sy0 + 45]
            if not in_ms:                                 # (a question paper's page: its margin's words)
                furniture = [w[3] for w in top_words if "continued" in w[4] or w[4].strip().lower() in heads]
            else:                                         # (a scheme's: a line of column titles, or "continued" on
                rows = {}                                 #  it; never a sentence with "answer" in it, AH Design and
                for w in top_words:                       #  Manufacture's "An answer which falls into these
                    rows.setdefault(round((w[1] + w[3]) / 2), []).append(w)   # categories …")
                furniture = [w[3] for ws in rows.values()
                             if any("continued" in w[4] for w in ws) or all(w[4].strip().lower() in heads for w in ws)
                             for w in ws]
            if furniture:
                top = max(top, max(furniture) + 2)
                cut = [w[1] for w in pg["words"] if x0 <= w[0] and w[2] <= x1 and w[1] < top < w[3]
                       and not ("continued" in w[4] or w[4].strip().lower() in V.HEADER_WORDS | V.MARGIN_WORDS)] \
                    if not in_ms else []                  # (a question paper's page, with its MARKS header or its
                                                          #  margin's note alone; never a scheme's repeated header)
                if cut:                                   # (never through a line of content: the margin's note reaches
                    top = min(cut) - 1                    #  past a page's first line at 73 pt, Higher Graphic
                                                          #  Communication 2024 Q2's (d))
        bottom = y1 if (si == s1 and y1 is not None) else sy1
        if bottom - top > 3:
            out.append({"page": seg["page"], "rect": [x0, top, x1, bottom]})
    return out


def joined(regions):
    """regions with those meeting on a page made one"""
    out = []
    for r in regions:
        if out and out[-1]["page"] == r["page"] and abs(out[-1]["rect"][3] - r["rect"][1]) <= 0.5:
            out[-1] = {**out[-1], "rect": out[-1]["rect"][:3] + [r["rect"][3]]}
        else:
            out.append(r)
    return out


def split(segs, pages, found, in_ms=False):
    """found labels -> (parts tree with regions, starts); None if no labels"""
    tree = build_tree(found)
    if not tree:
        return None
    starts = [(p["seg"], p["y"]) for p in tree]
    for i, p in enumerate(tree):
        if p.get("intro_only"):
            p["regions"] = []
        else:
            p["regions"] = regions_between(segs, pages, starts[i], starts[i + 1] if i + 1 < len(tree) else None, in_ms)
    return tree, starts


def sub_row_cuts(regions, pages, letters, src):
    """a marking row holding sub-items (A), (B)... -> one list of regions per letter, cut at the letters printed at
    the left of the answer column (the leftmost such letters of the row, in order; a cut at the table rule over a
    letter's line when there is one: AH 2019's "(ii)" printed over its "B"), or None when they are not all there"""
    found = []
    for ri, reg in enumerate(regions):
        for w in words_in(pages[reg["page"]]["words"], reg["rect"]):
            t = re.sub(r"\s+", "", w[4]).strip("()").rstrip(".")       # ("A." in revised Higher Chemistry 2015)
            if t in letters and len(re.sub(r"\s+", "", w[4])) <= 3:
                found.append((ri, w[1], w[0], t))
    if not found:
        return None
    left = min(f[2] for f in found)
    marks = sorted((f for f in found if f[2] - left <= 10), key=lambda f: (f[0], f[1]))   # (old AH 2011: 89, 97 pt)
    if [f[3] for f in marks] != letters:
        return None
    out = []
    for k, (ri, y, _, _) in enumerate(marks):
        cut = lambda ri, y: snap_to_rule(src, regions[ri]["page"], y - 3)
        start = (ri, regions[ri]["rect"][1] if k == 0 else cut(ri, y))
        end = (marks[k + 1][0], cut(marks[k + 1][0], marks[k + 1][1])) if k + 1 < len(marks) else (len(regions) - 1, None)
        part = []
        for rj in range(start[0], end[0] + 1):
            x0, y0, x1, y1 = regions[rj]["rect"]
            top = start[1] if rj == start[0] else y0
            bottom = end[1] if (rj == end[0] and end[1] is not None) else y1
            if bottom - top > 3:
                part.append({"page": regions[rj]["page"], "rect": [x0, top, x1, bottom]})
        out.append(part)
    return out


def injected(labs, pages, page, inject):
    """a region's labels with those parts_overrides.json injects on its page, each in place of a label read where it
    stands (a garbled one that still reads as a label: AH Chemistry 2020 Q4's "(E)" for "(b)")"""
    add = [(y, x, letter, roman, label_box_near(pages[p], y, x, letter, roman)) for p, y, x, letter, roman in inject if p == page]
    return [l for l in labs if not any(abs(l[0] - a[0]) < 4 and abs(l[1] - a[1]) < 8 for a in add)] + add


def slivers_dropped(regions, pages):
    """a row's regions without a sliver after its first that holds no word (under 20 pt: what lies between a page's
    repeated table header and the next row when the row ended on the page before: old AH Chemistry 2013's schemes)"""
    return regions[:1] + [r for r in regions[1:] if r["rect"][3] - r["rect"][1] >= 20
                          or words_in(pages[r["page"]]["words"], r["rect"])]


def figure_letters_dropped(found, segs):
    """a question's letter labels without the figure's: a letter more than 12 pt right of the question's leftmost letter
    on its page labels a diagram's atom or point (old AH Chemistry 2010 Q5's "(c)"); a page's labels line up within 6
    pt, while the next page's may stand 22 pt further right (Revised AH Physics 2015 Q12)"""
    left = {}
    for si, _, x, letter, roman, _ in found:
        if letter and not roman:
            left[segs[si]["page"]] = min(left.get(segs[si]["page"], x), x)
    return [f for f in found if not (f[3] and not f[4] and f[2] - left[segs[f[0]]["page"]] > 12)]


def callouts_dropped(found):
    """a question paper's roman labels before its first letter, where letters follow, are a figure's callouts, no
    parts: "(iii)" beside a flyer's paragraph, its "(i)", "(ii)", "(iv)" and "(v)" elsewhere round it, then "(a)
    Identify the features labelled (i) to (v)" (Higher Graphic Communication 2026 Q5); a question's parts start at (a)"""
    first = next((k for k, f in enumerate(found) if f[3]), None)
    return found if not first else [f for k, f in enumerate(found) if k >= first or f[3] or not f[4]]


def items_dropped(found, segs, pages, paper, column):
    """a part's sub-labels that are no parts but items of its answer: the part prints its mark and none of them prints
    one (Graphic Communication's "(c) Identify … where the following techniques have been used. 4" over "(i) Text
    wrap", "(ii) Reverse"…; "(f) State … how you would assemble … 3" over "(i) Constraint used (ii) Constraint used
    (iii) …" side by side): the labels left out, the scheme's rows for them then the part's (the current layout only:
    its marks stand in one column)"""
    if column is None:
        return found
    tree = split(segs, pages, found)
    if tree is None:
        return found
    tree = tree[0]
    marks = {p["label"]: paper_numbers(paper, p["regions"], (column, None)) for p in tree}
    kids = {}
    for p in tree:
        if p["parent"]:
            kids.setdefault(p["parent"], []).append(p)
    below = lambda p: marks[p["label"]] or any(below(k) for k in kids.get(p["label"], []))   # (its items' marks too)
    drop = {id(k) for parent, ks in kids.items() if marks.get(parent) and not any(below(k) for k in ks) for k in ks}
    if not drop:
        return found
    boxes = {tuple(p["box"][:4]) for p in tree if id(p) in drop and p["box"]}
    return [f for f in found if not (f[5] and tuple(f[5][:4]) in boxes)]


def ninth_letter(found):
    """the ninth part "(i)" after "(h)", read as a sub-part: a roman "(i)" standing where the question's letters stand
    (within LETTER_X of its letters' column) when the letter before it is (h) is the letter i (Higher Graphic
    Communication 2024 Q2, its (i) with sub-parts (i) to (iii); AH Chemistry 2020 Q12's, injected before)"""
    xs = [f[2] for f in found if f[3] and not f[4]]
    if not xs:
        return found
    column, last, out = min(xs), None, []
    for k, f in enumerate(found):
        nxt = found[k + 1] if k + 1 < len(found) else None
        if f[3]:
            last = f[3]
        elif f[4] == "i" and last == "h" and (abs(f[2] - column) <= LETTER_X or nxt and nxt[4] == "i" and not nxt[3]):
            f = f[:3] + ("i", None) + f[5:]               # (or followed by "(i)": a scheme setting a page's columns
            last = "i"                                    #  9 pt further right, N5 Graphic Communication 2014 Q6)
        out.append(f)
    return out


LETTER_X = 4.0       # pt: a label within this of the letters' column stands as a letter does
LEAD_WORDS = 4       # words a line of a part's lead-in has at least (a sentence, never a drawing's label)
PARA_LINES = 4       # lines of a lead-in's paragraph its first sentence ends within


def lead_ins(tree, segs, pages, paper, column):
    """a part's lead-in moved to it from the part before: the text a paper prints before a part's label to set it up
    ("The company uses a cloud storage service." then "(b) Describe two advantages …", its drawing between: Graphic
    Communication and Design and Manufacture introduce most parts so) starts at the label column of the part before
    it or further left, where that part's own lines never stand (they follow its label), under its first line: from
    there to the next label is the next part's (its first part, for a label printed with its sub-part's: "(a)(i)")"""
    for k, p in enumerate(tree[:-1]):
        if not p["regions"] or not p.get("box"):
            continue
        nxt = next((t for t in tree[k + 1:] if not t.get("intro_only")), None)
        if nxt is None or nxt["label"].startswith(p["label"] + "."):
            continue                                      # (a parent's text before its first sub-part is its own
                                                          #  introduction, every sub-part's)
        label_face = face_at(paper, segs[p["seg"]]["page"], p["box"][:4])
        cut, own = None, False                            # (own: past its label's line; a lead-in moved to it
        for ri, r in enumerate(p["regions"]):             #  stands above it)
            rows = []                                     # (its lines: words whose middles are within 3 pt, bold or not)
            for w in sorted(words_in(pages[r["page"]]["words"], r["rect"]), key=lambda w: (w[1] + w[3]) / 2):
                if rows and abs((w[1] + w[3]) / 2 - rows[-1][0]) < 3:
                    rows[-1][1].append(w)
                else:
                    rows.append(((w[1] + w[3]) / 2, [w]))
            for li, (_, ws) in enumerate(rows):
                ws.sort(key=lambda w: w[0])
                y = min(w[1] for w in ws)
                if not own:                                   # (its own first line, and what stands above it)
                    own = r["page"] == segs[p["seg"]]["page"] and y >= p["box"][3] - 1
                    if not own:
                        continue
                para = [ws]                                   # (its paragraph: the lines under it at its left edge)
                for _, nxt_ws in rows[li + 1:li + PARA_LINES]:
                    if not nxt_ws or abs(min(v[0] for v in nxt_ws) - ws[0][0]) >= 1:
                        break
                    para.append(sorted(nxt_ws, key=lambda w: w[0]))
                if ws[0][0] <= p["box"][0] + LETTER_X and len(ws) >= LEAD_WORDS and ws[0][4][:1].isupper() \
                        and any(line[-1][4][-1:] in ".:" for line in para) \
                        and not classify_label(ws[0][4], ws[0][0], pages[r["page"]]["w"], False) \
                        and "continued" not in ws[0][4] and face_at(paper, r["page"], ws[0][:4]) == label_face:
                                                      # (a sentence, ending within its paragraph's first lines, in the
                                                      #  paper's own face: never a mock web page's Times, N5 Computing
                                                      #  2018 Q18; "Ali wants to display …" over three lines, AH
                                                      #  Computing Science 2017 Q4)
                    ink = pages[r["page"]]["words"] + outlines(paper, r["page"])   # (from above its line's formula
                    top = line_top(ink, r["rect"][0], r["rect"][2], y) - 2         #  where that rises over it, AH
                    cut = (ri, max(r["rect"][1], top))                             #  Mathematics 2026 Q5's matrix,
                    break                                                          #  never above its region)
            if cut:
                break
        if not cut:
            continue
        ri, y = cut
        r = p["regions"][ri]
        if column is not None:                            # (never above the part's own mark, printed at its space's
            kept = p["regions"][:ri] + [{**r, "rect": r["rect"][:3] + [y]}]    #  foot: Higher Chemistry 2015 Q6 (b)(i))
            if not paper_numbers(paper, kept, (column, None)) and paper_numbers(paper, p["regions"], (column, None)):
                continue
        moved = ([{**r, "rect": [r["rect"][0], y, r["rect"][2], r["rect"][3]]}] if r["rect"][3] - y > 3 else []) + p["regions"][ri + 1:]
        p["regions"] = p["regions"][:ri] + ([{**r, "rect": r["rect"][:3] + [y]}] if y - r["rect"][1] > 3 else [])
        nxt["regions"] = joined(moved + nxt["regions"])
    return tree


def headed(tree, segs, pages, paper, column):
    """a sub-part's heading printed over its label with the sub-part's mark on it, moved to it from the part before:
    "Figure 1  1" over "(i) ____", "Figure 2  1" over "(ii) ____" (Higher Graphic Communication 2021 Q4 (a)). The
    heading is the last line above the label, at the label's column or right of it (a sub-part's: right of its parent's
    label, its romans set right-aligned further in), a few words without a full stop,
    the label's part printing no mark of its own and no parent. From the last part up: a part that gave its heading
    may take its own from the part before"""
    parents = {p["parent"] for p in tree if p["parent"]}
    for k in range(len(tree) - 1, 0, -1):
        nxt, p = tree[k], tree[k - 1]
        if not nxt.get("box") or nxt["label"] in parents or not p["regions"] or \
                paper_numbers(paper, nxt["regions"], (column, None)):
            continue
        page, (lx, ly) = segs[nxt["seg"]]["page"], nxt["box"][:2]
        r = p["regions"][-1]
        if r["page"] != page:
            continue
        ws = [w for w in words_in(pages[page]["words"], r["rect"]) if w[3] <= ly + 1]
        if not ws:
            continue
        mid = max((w[1] + w[3]) / 2 for w in ws)
        row = sorted((w for w in ws if abs((w[1] + w[3]) / 2 - mid) < 3), key=lambda w: w[0])
        y = min(w[1] for w in row) - 2
        mark = paper_numbers(paper, [{"page": page, "rect": [r["rect"][0], y, r["rect"][2], ly]}], (column, None))
        words = [w for w in row if not re.fullmatch(r"\d{1,2}", w[4])]
        up = next((t for t in tree if t["label"] == nxt["parent"] and t.get("box")), None)
        lo = up["box"][2] if up else lx - LETTER_X
        if len(mark) != 1 or not words or words[0][0] < lo or not words[0][4][:1].isupper() or \
                len(words) >= LEAD_WORDS or words[-1][4][-1:] in ".?:" or \
                (p.get("box") and segs[p["seg"]]["page"] == page and y < p["box"][3]) or y - r["rect"][1] <= 3:
            continue                                      # (never the part's own label line, nor all its region)
        p["regions"] = p["regions"][:-1] + [{**r, "rect": r["rect"][:3] + [y]}]
        nxt["regions"] = joined([{**r, "rect": [r["rect"][0], y, r["rect"][2], r["rect"][3]]}] + nxt["regions"])
    return tree


def _clear(run, ds, pics=(), near=4.0):
    """an answer space with nothing drawn across or beside its lines, across the page (a drawing's long centre line
    through its outlines is no answer line: N5 Design and Manufacture 2019 Q1's sticky label pegs; a line beside a
    picture answers about it, the two one item: N5 Graphic Communication 2017 Q2 (g)'s "Constraint used ____")"""
    if run["k"] != "lines":
        return True
    return not any(i not in run["d"] and d["r"][1] < y + near and d["r"][3] > y - near for i, d in ds for y in run["ys"]) \
        and not any(p["r"][1] < y + near and p["r"][3] > y - near for p in pics for y in run["ys"])


def after_spaces(tree, segs, pages, paper, column):
    """what a paper prints after a part's ruled or boxed answer space and before the next part's label is the next
    part's (its picture, set up before its label: Higher Graphic Communication 2017 Q1 (d)'s handlebars, under (c)'s
    sketch box): a part's own answer space ends it. Not where more answer space or a mark follows (a part answered in
    two places), nor into a part's own sub-part (a course whose papers rule their answer space only)"""
    from converter import answers
    from converter.furniture import furniture
    from converter.page import pages as page_data
    for k, p in enumerate(tree[:-1]):
        nxt = next((t for t in tree[k + 1:] if not t.get("intro_only")), None)
        if nxt is None or nxt["label"].startswith(p["label"] + ".") or not p["regions"]:
            continue
        last = None                                       # (its last answer space: region, foot)
        for ri, r in enumerate(p["regions"]):
            pg = page_data(paper)[r["page"]]
            x0, y0, x1, y1 = r["rect"]
            gs = [g for g in pg["glyphs"] if y0 <= (g["bb"][1] + g["bb"][3]) / 2 <= y1]
            ds = [(i, d) for i, d in enumerate(pg["drawings"]) if y0 - 1 <= d["r"][1] and d["r"][3] <= y1 + 1]
            fu = furniture(paper)[r["page"]]               # (the margin's rules cross every line: furniture)
            found = [f for f in answers.runs(paper, r["page"], r["rect"], gs, ds, set())
                     if _clear(f, [(i, d) for i, d in ds if i not in fu["drawings"]], pg["pictures"])]
            if found:
                last = (ri, max(f["bottom"] for f in found))
        if last is None:
            continue
        ri, foot = last
        r = p["regions"][ri]
        rest = ([{**r, "rect": r["rect"][:1] + [foot + 1] + r["rect"][2:]}] if r["rect"][3] - foot > 3 else []) \
            + p["regions"][ri + 1:]
        if not rest or paper_numbers(paper, rest, (column, None)):
            continue
        inked, more = [], False                           # (what is printed after the space but the page's
        for q in rest:                                    #  furniture: glyphs, drawings, pictures; more answer space)
            pg, (x0, y0, x1, y1) = page_data(paper)[q["page"]], q["rect"]
            fu = furniture(paper)[q["page"]]
            within = lambda b: y0 <= (b[1] + b[3]) / 2 <= y1
            if any(within(g["bb"]) for g in pg["glyphs"] if not g["c"].isspace() and g["n"] not in fu["glyphs"]) \
                    or any(within(d["r"]) for i, d in enumerate(pg["drawings"]) if i not in fu["drawings"]) \
                    or any(within(pc["r"]) for pc in pg["pictures"]):
                inked.append(q)
            gs = [g for g in pg["glyphs"] if within(g["bb"])]
            ds = [(i, d) for i, d in enumerate(pg["drawings"]) if y0 <= d["r"][1] and d["r"][3] <= y1 + 1]
            more = more or any(_clear(f, [(i, d) for i, d in ds if i not in fu["drawings"]], pg["pictures"])
                               for f in answers.runs(paper, q["page"], q["rect"], gs, ds, set()))
        if not inked or more:
            continue
        p["regions"] = p["regions"][:ri] + [{**r, "rect": r["rect"][:3] + [foot + 1]}]
        nxt["regions"] = joined(inked + nxt["regions"])   # (a blank page foot neither's)
    return tree


def ranged(found, words_of):
    """a scheme's row labelled for several parts at once, "(i)" over "to" over "(iv)" in its label cell (Higher Graphic
    Communication 2017 Q4 (a)): one label, the range's parent's (the row marks them together), its two ends dropped"""
    out, skip = [], set()
    for k, f in enumerate(found):
        if k in skip:
            continue
        nxt = found[k + 1] if k + 1 < len(found) else None
        if nxt and f[4] and nxt[4] and not nxt[3] and f[5] and nxt[5] and f[0] == nxt[0]:
            between = [w for w in words_of(f[0]) if w[4] == "to" and abs(w[0] - f[5][0]) < 12 and f[5][3] - 2 < w[1] < nxt[5][1]]
            if between:                                   # (the row is (a)'s: "(a)(i)" set as one token keeps
                if f[3]:                                  #  its letter)
                    out.append(f[:4] + (None,) + f[5:])
                skip.add(k + 1)
                continue
        out.append(f)
    return out


def detect(paper):
    pages, ms_pages = load_words(paper), load_words(ms_of(paper))
    ms_index = load_ms_index(paper)
    key = paper_key(paper)
    column = marks_edges(paper) if is_modern(paper) else None
    out = {}
    for e in load_index(paper):
        if is_mcq(paper, e["part"], e["q"]):
            continue
        qkey = f"{e['part']}_{e['q']}"
        segs = e["segments"]
        found = []
        for si, s in enumerate(segs):                  # (in reading order: AH revised 2014 sets an "(i)" 1 pt above
            labs = injected(labels_in(pages[s["page"]], s["rect"]), pages, s["page"],   # the "(a)" it follows on the
                            OVERRIDES.get(key, {}).get(qkey, {}).get("inject", []))       # line)
            for y, x, letter, roman, box in reading_order(labs):    # (above its line's formula where that rises
                ink = pages[s["page"]]["words"] + outlines(paper, s["page"])   # higher: AH Mathematics 2019 Q16(a)'s
                top = line_top(ink, s["rect"][0], s["rect"][2], y) - 2       # ∫ limit, and Q1's drawn as outlines)
                found.append((si, min(y - 3, top), x, letter, roman, box))
        result = split(segs, pages, items_dropped(ninth_letter(callouts_dropped(figure_letters_dropped(found, segs))), segs,
                                                  pages, paper, column))
        if result is None:
            out[qkey] = {"stem": segs, "parts": [], "ms": {}}
            continue
        tree, starts = result
        if column is not None:                           # (the current layout: its labels in their columns)
            tree = headed(lead_ins(tree, segs, pages, paper, column), segs, pages, paper, column)
            if CONFIG.get("answer_space") == "ruled":    # (a ruled answer space ends its part)
                tree = after_spaces(tree, segs, pages, paper, column)
        stem = regions_between(segs, pages, (0, segs[0]["rect"][1]), starts[0])
        # marking rows
        ms_segs = ms_segments(ms_index, e["part"], e["q"])
        ms_found = []
        msrc = ms_of(paper)
        for si, s in enumerate(ms_segs):
            labs = injected(labels_in(ms_pages[s["page"]], s["rect"], in_ms=True), ms_pages, s["page"],
                            OVERRIDES.get(key, {}).get(qkey, {}).get("ms_inject", []))
            for y, x, letter, roman, box in reading_order(labs):
                ms_found.append((si, snap_to_rule(msrc, s["page"], y - 3), x, letter, roman, box))
        ms_found = ninth_letter(ranged(reprinted(ms_found), lambda si: words_in(ms_pages[ms_segs[si]["page"]]["words"], ms_segs[si]["rect"])))
        letters = {p["label"].split(".")[0] for p in tree}   # a letter naming no part of the question is no label
        ms_found = [f if not f[3] or f[3] in letters else f[:3] + (None,) + f[4:]   # (a state symbol or a unit
                    for f in ms_found if not f[3] or f[3] in letters or f[4]]       # starting a line: "(g)",
        ms_found = stacked(drop_stray_romans(ms_found))                            # Higher Chemistry 2024 Q1(d))
        ms_result = split(ms_segs, ms_pages, ms_found, in_ms=True)
        ms_rows = {p["label"]: slivers_dropped(p["regions"], ms_pages) for p in ms_result[0] if not p.get("intro_only")} \
            if ms_result else {}
        ms_lab = {p["label"]: {"page": ms_segs[p["seg"]]["page"], "rect": p["box"][:4], "text": p["box"][4]}
                  for p in (ms_result[0] if ms_result else []) if p.get("box")}
        # the scheme labels a part's first sub-row with the part's own label (its first (A) sub-row; old AH 2014's
        # "6 b" for 6(b)(i)): that row belongs to the first sub-part
        first = {}
        for p in tree:
            first.setdefault(p["parent"], p)
        for p in tree:
            if p["parent"] and first[p["parent"]] is p and p["label"] not in ms_rows and p["parent"] in ms_rows and \
                    any(q["label"].startswith(p["parent"] + ".") and q["label"] in ms_rows for q in tree if q is not p):
                ms_rows[p["label"]] = ms_rows.pop(p["parent"])
                if p["parent"] in ms_lab:
                    ms_lab[p["label"]] = ms_lab.pop(p["parent"])
        # a row labelled below a part the paper prints without parts of its own is that part's row (the 2015 N5
        # scheme's "9 (a)(i)" for the paper's 9(a)); where that part has its row already, the label was no label
        # and its row runs on (a line's first letter: old AH 2008 scheme Q10 (b)'s "i_pviolet = tan⁻¹ 0·745"; a
        # graph's axis: old AH 2013 Q10's "Current (A)")
        labels = {p["label"] for p in tree}
        for label in [l for l in ms_rows if l not in labels and ms_rows[l]]:
            up = label.rpartition(".")[0]
            if up in labels and not any(p["parent"] == up for p in tree):
                ms_rows[up] = joined(ms_rows.get(up, []) + ms_rows.pop(label))
                ms_lab.pop(label, None)
        # (A)-(D) sub-items are always parts of their own. A scheme that marks them inside the parent's row prints
        # their letters at the left of its answer column: the row is cut there. Without such letters the row stays
        # whole, under the parent.
        caps = [p for p in tree if re.search(r"\.[A-D]$", p["label"])]
        for parent in sorted({p["parent"] for p in caps}):          # (sorted: a set's order is the process's)
            group = [p for p in caps if p["parent"] == parent]
            if all(p["label"] in ms_rows for p in group) or parent not in ms_rows:
                continue
            cut = sub_row_cuts(ms_rows[parent], ms_pages, [p["label"][-1] for p in group], msrc)
            if cut:
                for p, regions in zip(group, cut):
                    ms_rows[p["label"]] = regions
                ms_rows.pop(parent)
                ms_lab.pop(parent, None)
        out[qkey] = {"stem": stem, "ms": ms_rows, "ms_lab": ms_lab,
                     "parts": [{"label": p["label"], "parent": p["parent"], "regions": p["regions"],
                                "lab": {"page": segs[p["seg"]]["page"], "rect": p["box"][:4], "text": p["box"][4]} if p["box"] else None}
                               for p in tree]}
    return out


def main():
    for paper in list_papers():
        result = detect(paper)
        save_json(os.path.join(INDEX_DIR, f"parts_{paper_key(paper)}.json"), result)
        n_parts = sum(len(v["parts"]) for v in result.values())
        single = [k for k, v in result.items() if not v["parts"]]
        missing_rows = []
        for k, v in result.items():
            parents = {p["parent"] for p in v["parts"]}
            leaves = [p["label"] for p in v["parts"] if p["regions"] and p["label"] not in parents and p["label"] not in v["ms"]]
            if leaves:
                missing_rows.append((k, leaves))
        print(f"{paper}: {len(result)} written, {n_parts} parts; single-ask: {single}" + (f"; parts without marking rows: {missing_rows}" if missing_rows else ""))


if __name__ == "__main__":
    main()
