"""A document's measured typography (archived typeset/profile.py), so no later stage carries a fixed size or gap.

What the furniture, the slots and the frames need: the body face and size, the question-number edge and the marks
and totals columns (per page parity: left and right pages can sit 28 pt apart). What the text needs (text(src)):
  space    the body font's word space (em)
  widest   the widest word space (em, from one printed glyph to the next across a space): what most justified lines
           stretch their spaces to; a wider gap (a tab's jump, a value set apart) cuts a chunk, unless every space of
           the line is that wide (a line stretched further, up to UNIFORM_MAX em: lines.chunks)
  lf, ps   the line step (lf x the largest size on the line, InDesign's auto leading; Word documents step by their
           fonts' line heights, which lf approximates) and the extra step at a paragraph's start (pt)
  sup, sub a script's size and its baseline's offset, as shares of its base's size
  symbol   the size of Symbol-font characters in text, as a share of the body size (12 pt × in 11 pt text)
  decimal  the decimal point the document prints ("·" or ".")
  justified the share of lines whose word spaces are stretched
  right    per page parity, the text column's right edge (papers)
  kern     the document's own kerning, {font: {pair: em}} (pairs seen twice or more whose gaps agree), for the layout
           check of text not set in sqa-font
"""
import re, statistics
import numpy as np
from collections import Counter, defaultdict
from common import load_index, parse_source
from converter import lines
from converter.page import pages, kept

DIGITS = re.compile(r"^\d{1,2}$")
TOTAL = re.compile(r"^\(\d{1,2}\)$")
ALONE = 1.5           # em: a mark stands at least this far from the text before it on its row
WIDEST_MAX = 1.0      # em: no word space is wider
KERN_MIN, KERN_AGREE = 0.005, 0.8    # em: a document's own kerning pair, and the share of its occurrences that agree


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


_cache = {}


@kept("profile")
def profile(src):
    if src in _cache:
        return _cache[src]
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
    out = {"body": {"font": font, "size": size}, "number_x": number_x,
           "marks": {p: _cluster_edge(v) for p, v in marks.items() if len(v) >= 3},
           "totals": {p: _cluster_edge(v) for p, v in totals.items() if len(v) >= 2}}
    _cache[src] = out
    return out


def _mode(values, step):
    """the most common value, binned by `step` (ties: the smaller)"""
    c = Counter(round(v / step) for v in values)
    return round(min(c, key=lambda k: (-c[k], k)) * step, 4) if c else None


_text_cache = {}


@kept("text")
def text(src):
    if src in _text_cache:
        return _text_cache[src]
    from converter.furniture import furniture                 # furniture needs profile(): imported here
    prof = profile(src)
    body, bsz = prof["body"]["font"], prof["body"]["size"] or 11.0
    is_paper = parse_source(src)[2] == "paper"
    spaces, line_gaps, steps, paras = [], [], [], []
    sup, sub, symbol, ends = [], [], [], defaultdict(list)
    dots = Counter()
    pair_gaps = defaultdict(list)                             # (font, pair) -> [gap em]: the document's own kerning
    for pno, pg in enumerate(pages(src)):
        gl = pg["glyphs"]
        for a, b in zip(gl, gl[1:]):
            if a["f"] == b["f"] and a["dir"] == b["dir"] == [1.0, 0.0] and abs(a["y"] - b["y"]) < 0.01 \
                    and abs(a["sz"] - b["sz"]) < 0.01 and not a["c"].isspace() and not b["c"].isspace() and a["sz"]:
                gap = (b["x"] - a["bb"][2]) / a["sz"]
                if -0.2 < gap < 0.06:
                    pair_gaps[(a["f"], a["c"] + b["c"])].append(gap)
        fu = furniture(src)[pno]["glyphs"]
        lns = [ln for ln in lines.lines([g for g in pg["glyphs"] if g["n"] not in fu])
               if ln[0]["dir"] == [1.0, 0.0] and any(not g["c"].isspace() for g in ln)]
        for ln in lns:
            base = [g for g in ln if g["lv"] == 0 and not g["c"].isspace()]
            if not base:
                continue
            bsize = statistics.median(g["sz"] for g in base)
            gaps = []
            for a, b, c in zip(ln, ln[1:], ln[2:]):
                if b["c"] == " " and not a["c"].isspace() and not c["c"].isspace() and a["lv"] == c["lv"] == 0:
                    gaps.append((lines.along(c)[0] - lines.along(a)[1]) / c["sz"])
                    if b["f"] == body:
                        spaces.append((b["bb"][2] - b["bb"][0]) / b["sz"])
            letters = sum(g["c"].isalpha() for g in base)
            if len(gaps) >= 3 and letters >= 0.6 * len(base):   # prose: its usual space (not a table row of values)
                line_gaps.append(statistics.median(gaps))
            bl = lines.line_baseline(ln)
            for g in ln:
                if g["lv"] and not g["c"].isspace():
                    (sup if g["lv"] > 0 else sub).append((g["sz"] / bsize, abs(bl - lines._axes(g)[1]) / bsize))
                elif g["f"].lower().startswith("symbol") and g["sz"] and not g["c"].isspace():
                    symbol.append(g["sz"] / bsz)
            t = lines.text(ln)
            dots["·"] += len(re.findall(r"\d[·∙⋅]\d", t))
            dots["."] += len(re.findall(r"\d\.\d", t))
            if is_paper and abs(bsize - bsz) < 0.2:
                ends[pno % 2].append(max(lines.along(g)[1] for g in base))
        firsts = defaultdict(list)                            # consecutive lines starting at the same x: the steps
        for ln in lns:
            base = [g for g in ln if g["lv"] == 0 and not g["c"].isspace()]
            if base:
                firsts[round(min(g["bb"][0] for g in base))].append((lines.line_baseline(ln), max(g["sz"] for g in base)))
        for v in firsts.values():
            v.sort()
            for (b1, _), (b2, s2) in zip(v, v[1:]):
                if 0 < b2 - b1 < 1.4 * s2:
                    steps.append((b2 - b1) / s2)
                elif b2 - b1 < 2.0 * s2:
                    paras.append((b2 - b1, s2))
    space = round(statistics.median(spaces), 4) if spaces else 0.28
    lf = _mode([v for v in steps if 1.0 <= v <= 1.4], 0.005) or 1.2
    ps = _mode([st - lf * sz for st, sz in paras if st - lf * sz > 1.0], 0.05) or 0.0
    widest = round(min(max(float(np.quantile(line_gaps, 0.95)) + 0.05, space + 0.1), WIDEST_MAX), 4) if line_gaps else space + 0.3
    med = lambda v, i: round(statistics.median(x[i] for x in v), 4) if v else None
    right = {}
    for par, v in ends.items():
        mk = prof["marks"].get(par)
        v = [e for e in v if mk is None or e < mk - 2 * bsz]
        if len(v) >= 10:
            right[par] = round(float(np.quantile(v, 0.98)), 2)
    kern = defaultdict(dict)
    for (font, pair), v in pair_gaps.items():
        if v:                                                # inside a word, any gap is kerning (pairs seen once too)
            m = statistics.median(v)
            if abs(m) >= KERN_MIN and sum(abs(x - m) <= KERN_MIN for x in v) >= KERN_AGREE * len(v):
                kern[font][pair] = round(m, 4)
    out = {"space": space, "widest": widest, "lf": lf, "ps": ps, "kern": dict(kern),
           "sup": {"size": med(sup, 0), "up": med(sup, 1)}, "sub": {"size": med(sub, 0), "down": med(sub, 1)},
           "symbol": round(statistics.median(symbol), 4) if symbol else 1.0,
           "decimal": "·" if dots["·"] >= dots["."] else ".",
           "justified": round(sum(g > space + 0.03 for g in line_gaps) / len(line_gaps), 3) if line_gaps else 0.0,
           "right": right}
    _text_cache[src] = out
    return out
