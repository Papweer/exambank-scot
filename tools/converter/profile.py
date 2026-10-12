"""A document's measured typography (archived typeset/profile.py), so no later stage carries a fixed size or gap.

Milestone 1 measures what the furniture, the slots and the frames need: the body face and size, the question-number
edge and the marks and totals columns (per page parity: left and right pages can sit 28 pt apart). Milestone 2 adds
the line steps (lf, ps), word gaps, scripts, symbol ratio, column edges, decimal point and justification.
"""
import re, statistics
from collections import Counter, defaultdict
from common import load_index, parse_source
from converter import lines
from converter.page import pages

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


_cache = {}


def profile(src):
    if src in _cache:
        return _cache[src]
    pgs = pages(src)
    faces = Counter()
    marks, totals = defaultdict(list), defaultdict(list)
    is_paper = parse_source(src)[2] == "paper"
    for pno, pg in enumerate(pgs):
        for g in pg["glyphs"]:
            if g["c"].isalpha():
                faces[(g["f"], g["sz"])] += 1
        for row in (lines.rows(pg["glyphs"]) if is_paper else []):     # schemes have no marks column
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
            if DIGITS.match(t):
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
    out = {"body": {"font": font, "size": size}, "number_x": number_x,
           "marks": {p: _cluster_edge(v) for p, v in marks.items() if len(v) >= 3},
           "totals": {p: _cluster_edge(v) for p, v in totals.items() if len(v) >= 2}}
    _cache[src] = out
    return out
