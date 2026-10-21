"""A document's measured typography, so no later stage carries a fixed size or gap.

What the furniture, the slots and the frames need: the body face and size, the question-number edge and the marks
and totals columns (per page parity: left and right pages can sit 28 pt apart), and the faces it prints code in
(Courier New; and a course's older code face where it prints the most code, at the size it prints it: Times in Computing
Science 2014-2017, `code_size`). The text's own spacing is measured in textprofile.py.
"""
import re, statistics
from collections import Counter, defaultdict
from common import load_index, parse_source
from converter import lines
from converter.page import pages, kept
from converter.faces import CODE, OLD_CODE, family

DIGITS = re.compile(r"^\d{1,2}$")
TOTAL = re.compile(r"^\(\d{1,2}\)$")
ALONE = 1.5           # em: a mark stands at least this far from the text before it on its row


def _cluster_edge(xs):
    """the right edge most candidates share (median of the biggest 2 pt cluster)"""
    if not xs:
        return None
    xs = sorted(xs)
    best = max((xs[i:j] for i in range(len(xs)) for j in [next((k for k in range(i, len(xs)) if xs[k] - xs[i] > 2.0), len(xs))]),
               key=len)
    return round(statistics.median(best), 2)


def _clusters(xs, tol=2.0):
    """[(median, count)] of the 2 pt clusters of right edges, left to right"""
    out = []
    for x in sorted(xs):
        if out and x - out[-1][-1] <= tol:
            out[-1].append(x)
        else:
            out.append([x])
    return [(round(statistics.median(c), 2), len(c)) for c in out]


MS_NUMBER = re.compile(r"^\(?\d{1,2}\)?\s*[•●+]?$")   # a scheme's margin number: "2", "(6)", "2•", "3+"
OLD_CODE_MIN = 200    # letters: a course's older code face (course.json "code_faces": Times) prints a document's code
                      # where it prints this many at one size, more than in Courier (Higher 2017's listings in Times,
                      # a few names in Courier); only at that size (AH 2017's mock web form in Times 15 pt is no code,
                      # nor N5 2017-19's mock pages in Times 9-12 pt beside their Courier listings)


@kept("profile")
def profile(src):
    pgs = pages(src)
    faces = Counter()
    marks, totals, edges = defaultdict(list), defaultdict(list), defaultdict(list)
    is_paper = parse_source(src)[2] == "paper"
    for pno, pg in enumerate(pgs):
        for g in pg["glyphs"]:
            if g["c"].isalpha():
                faces[(g["f"], g["sz"])] += 1
        for row in lines.rows(pg["glyphs"]):
            ws = lines.words(row)
            if not ws:
                continue
            last = ws[-1]
            t, b = lines.text(last), lines.box(last)
            if b[0] < pg["w"] * 0.75:
                continue
            prev = lines.box(ws[-2])[2] if len(ws) > 1 else None
            if prev is not None and b[0] - prev < ALONE * last[0]["sz"]:
                continue
            if not is_paper:                                    # a scheme's margin columns: marks, then totals
                if MS_NUMBER.match(t):
                    edges[pno % 2].append(b[2])
            elif DIGITS.match(t):
                marks[pno % 2].append(b[2])
            elif TOTAL.match(t):
                totals[pno % 2].append(b[2])
    (font, size), _ = faces.most_common(1)[0] if faces else ((None, None), 0)
    number_x = {}
    if is_paper:
        xs = defaultdict(list)
        for e in load_index(src):
            xs[e["page"] % 2].append(e["box"][0])
        number_x = {p: round(statistics.median(v), 2) for p, v in xs.items()}
    if not is_paper:                                            # schemes set out without rules (old, revised): the
        for p, v in edges.items():                              # inner margin's marks, the outer margin's totals
            cols = [c for c in _clusters(v) if c[1] >= 5]
            if cols:
                marks[p] = [cols[0][0]] * 3
                if len(cols) > 1:
                    totals[p] = [cols[-1][0]] * 2
    printed = {family(f) for f, _ in faces}
    code, code_size = sorted(printed & CODE), {}
    old = Counter()                                             # a course's older code face (Times) at each size
    for (f, sz), n in faces.items():
        if family(f) in OLD_CODE:
            old[(family(f), round(sz, 1))] += n
    if old:
        (fam, sz), n = old.most_common(1)[0]
        if n >= OLD_CODE_MIN and n > sum(n for (f, _), n in faces.items() if family(f) in CODE):
            code.append(fam)
            code_size[fam] = sz
    out = {"body": {"font": font, "size": size}, "number_x": number_x, "code": code, "code_size": code_size,
           "marks": {p: _cluster_edge(v) for p, v in marks.items() if len(v) >= 3},
           "totals": {p: _cluster_edge(v) for p, v in totals.items() if len(v) >= 2}}
    return out
