"""A document's text spacing, measured from all its pages (the layout model, the line splitting and the layout check
read it), kept with the document's other measures (page.kept):

  text_profile(src) ->
  space    the body font's word space (em)
  widest   the widest word space (em, from one printed glyph to the next across a space): what most justified lines
           stretch their spaces to; a wider gap (a tab's jump, a value set apart) cuts a chunk, unless every space of
           the line is that wide (a line stretched further, up to UNIFORM_MAX em: lines.chunks)
  lf, ps   the line step (lf x the largest size on the line, InDesign's auto leading; Word documents step by their
           fonts' line heights, which lf approximates) and the extra step at a paragraph's start (pt)
  sup, sub a script's size and its baseline's offset, as shares of its base's size
  right    per page parity, the text column's right edge (papers)
  kern     the document's own kerning, {font: {pair: em}} (pairs seen twice or more whose gaps agree), for the layout
           check of text not set in sqa-font
"""
import statistics
import numpy as np
from collections import Counter, defaultdict
from common import parse_source
from converter import lines
from converter.page import pages, kept
from converter.profile import profile
from converter.furniture import furniture

WIDEST_MAX = 1.0      # em: no word space is wider
KERN_MIN, KERN_AGREE = 0.005, 0.8    # em: a document's own kerning pair, and the share of its occurrences that agree


def _mode(values, step):
    """the most common value, binned by `step` (ties: the smaller)"""
    c = Counter(round(v / step) for v in values)
    return round(min(c, key=lambda k: (-c[k], k)) * step, 4) if c else None


@kept("text")
def text_profile(src):
    prof = profile(src)
    body, bsz = prof["body"]["font"], prof["body"]["size"] or 11.0
    is_paper = parse_source(src)[2] == "paper"
    spaces, line_gaps, steps, paras = [], [], [], []
    sup, sub, ends = [], [], defaultdict(list)
    pair_gaps = defaultdict(list)                             # (font, pair) -> [gap em]: the document's own kerning
    for pno, pg in enumerate(pages(src)):
        gl = pg["glyphs"]
        for a, b in zip(gl, gl[1:]):
            if a["f"] == b["f"] and a["dir"] == b["dir"] == [1.0, 0.0] and abs(a["y"] - b["y"]) < 0.01 \
                    and abs(a["sz"] - b["sz"]) < 0.01 and not a["c"].isspace() and not b["c"].isspace() and a["sz"]:
                gap = (b["x"] - a["bb"][2]) / a["sz"]
                if -0.2 < gap < 0.06:                        # (inside a word: set tight or kerned, no space)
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
            if abs(bsize - bsz) <= 0.25 * bsz:                   # (scripts of body-size lines only: the cover's
                for g in ln:                                     # 114 pt logo H took its paper code's 18 pt letters
                    share = g["sz"] / bsize                      # for subscripts, and 20 of them made 2020's
                    if g["lv"] and not g["c"].isspace() and 0.45 <= share <= 0.85:   # subscripts 0.40 of their base)
                        (sup if g["lv"] > 0 else sub).append((share, abs(bl - lines.axes(g)[1]) / bsize))
            if is_paper and abs(bsize - bsz) < 0.2:             # (body text's lines: where the column ends)
                ends[pno % 2].append(max(lines.along(g)[1] for g in base))
        firsts = defaultdict(list)                            # consecutive lines starting at the same x: the steps
        for ln in lns:
            base = [g for g in ln if g["lv"] == 0 and not g["c"].isspace()]
            if base:
                firsts[round(min(g["bb"][0] for g in base))].append((lines.line_baseline(ln), max(g["sz"] for g in base)))
        for v in firsts.values():
            v.sort()
            for (b1, _), (b2, s2) in zip(v, v[1:]):
                if 0 < b2 - b1 < 1.4 * s2:                       # a line step (1.4 x the size at most)
                    steps.append((b2 - b1) / s2)
                elif b2 - b1 < 2.0 * s2:                         # a paragraph's (2 x at most; further: a gap)
                    paras.append((b2 - b1, s2))
    space = round(statistics.median(spaces), 4) if spaces else 0.28
    lf = _mode([v for v in steps if 1.0 <= v <= 1.4], 0.005) or 1.2
    ps = _mode([st - lf * sz for st, sz in paras if st - lf * sz > 1.0], 0.05) or 0.0
    # the widest word space: what nearly all prose lines (95%) stretch theirs to, and a little more; at least a
    # tenth of an em over the plain space
    widest = round(min(max(float(np.quantile(line_gaps, 0.95)) + 0.05, space + 0.1), WIDEST_MAX), 4) if line_gaps else space + 0.3
    med = lambda v, i: round(statistics.median(x[i] for x in v), 4) if v else None
    right = {}
    for par, v in ends.items():
        mk = prof["marks"].get(par)
        v = [e for e in v if mk is None or e < mk - 2 * bsz]   # (lines ending clear of the marks column)
        if len(v) >= 10:
            right[par] = round(float(np.quantile(v, 0.98)), 2)   # where nearly every line ends (2% run over)
    kern = defaultdict(dict)
    for (font, pair), v in pair_gaps.items():
        if v:                                                # inside a word, any gap is kerning (pairs seen once too)
            m = statistics.median(v)
            if abs(m) >= KERN_MIN and sum(abs(x - m) <= KERN_MIN for x in v) >= KERN_AGREE * len(v):
                kern[font][pair] = round(m, 4)
    out = {"space": space, "widest": widest, "lf": lf, "ps": ps, "kern": dict(kern),
           "sup": {"size": med(sup, 0), "up": med(sup, 1)}, "sub": {"size": med(sub, 0), "down": med(sub, 1)},
           "right": right}
    return out
