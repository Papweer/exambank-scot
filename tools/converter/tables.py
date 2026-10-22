"""Ruled grids -> table objects (docs/converter.md, "Tables").

  grids(drawings, exclude, words) -> [grid]: the tables a region's rules form: {"xs", "ys" (edges), "cells":
      [{"r", "c", "rs", "cs"}], "rules": {"h": [[edge, c0, c1]], "v": [[edge, r0, r1]]}, "stroke", "drawings"}

Horizontal and vertical rules that meet or continue each other form a grid; a grid with two column rules or more is a
table. A dashed line is no rule (the dashed boxes of a circuit's cells), nor a white or light grey one. Its column edges are where its vertical rules stand, its row edges where its horizontal rules lie, and the top
and bottom of its vertical rules where a marking row's borders fall outside the region (rows share them). Where an
inner rule is missing between two cells they are one cell (a span). `rules` lists exactly the segments drawn. Rules
that belong to a formula (a fraction bar touches no column rule) are left out, and so is a grid of many lines with
little text in it: a graph's, which stays with its figure.
"""
import statistics
from converter.geometry import centre_in

TOUCH = 1.6          # pt: rules this close meet
THIN = 2.5           # pt: a rule is no thicker
GRAPH = 14           # a grid with more column or row edges than this and few words is a graph's
BEYOND = 3.0         # pt: a table's rules end at its frame; a diagram's lines run on past it
MIN_RULE = 2.0        # pt: a table's rule is no shorter
NARROW = 20.0         # pt: a table of one column is no narrower (2024 AH Mathematics scheme Q3's "|2/3|": bars 10 pt
                      # apart with a fraction's bar between)
ONE_LINE = 20.0       # pt: rules no taller than a line of text, with none across them, hold no table
CELL = 6.0            # pt: the grid rules are bucketed in to find the ones that meet
STUB = 0.25          # a vertical rule shorter than this share of its grid's longest is a neighbouring row's stub
EDGE = 0.05          # share of an inner edge that must be drawn for it to be an edge of the grid at all
DIVIDES = 0.5        # share of a cell's side that must be drawn for it to divide the cell from the next one
LIGHT = 0xA0          # a channel this light or lighter in each: white, or a light grey
HUE = 0x50            # channels this far apart: a colour, no table's rule (they print black or grey)
BORDER = 0.9         # share of a marking table's width its borders cover (a table or a graph inside a cell: far less)


def _cluster(values, tol=1.0):
    out = []
    for v in sorted(values):
        if out and v - out[-1][-1] <= tol:
            out[-1].append(v)
        else:
            out.append([v])
    return [statistics.median(c) for c in out]


def _white(d):
    """stroked in white (or near it): a rule the site would draw black; or in a light grey, a drawing's construction
    lines (an orthographic drawing's projection lines meeting round its views: N5 Graphic Communication 2023 Q1), or
    in a colour: never a table's (its rules print black or grey)"""
    c = d.get("stroke")
    if not (isinstance(c, str) and len(c) == 7):
        return False
    rgb = [int(c[k:k + 2], 16) for k in (1, 3, 5)]
    return min(rgb) >= LIGHT or max(rgb) - min(rgb) > HUE      # (or in a colour: a technical drawing's red dimension
                                                               #  lines and blue centre lines, N5 2026 Q6)


def _rules(drawings, exclude):
    hs, vs = [], []
    for i, d in drawings:
        if i in exclude or d["k"] not in ("h", "v") or d.get("dash") or _white(d):
            continue                                      # (a dashed line is a diagram's: a table's rules are solid;
                                                          #  a white one prints nothing: AH Computing Science 2016
                                                          #  Q2's queue, dotted rules over white ones)
        r = d["r"]
        if max(r[2] - r[0], r[3] - r[1]) < MIN_RULE:
            continue                                      # a dot, not a rule (2023 P2 Q9 piles 69,000 of them)
        if d["k"] == "h" and r[3] - r[1] <= THIN:
            hs.append((i, r[0], r[2], (r[1] + r[3]) / 2, max(r[3] - r[1], d["w"] or 0)))
        elif d["k"] == "v" and r[2] - r[0] <= THIN:
            vs.append((i, r[1], r[3], (r[0] + r[2]) / 2, max(r[2] - r[0], d["w"] or 0)))
    return hs, vs


def _components(hs, vs):
    """groups of rules that meet (an h and a v crossing or touching, or two rules continuing each other)"""
    items = [("h",) + h for h in hs] + [("v",) + v for v in vs]
    parent = list(range(len(items)))
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    def check(a, b):
        ka, _, a0, a1, ap, _ = items[a]
        kb, _, b0, b1, bp, _ = items[b]
        if ka != kb:                                      # an h (span a0..a1 at ap) and a v (span b0..b1 at bp)
            h, v = (items[a], items[b]) if ka == "h" else (items[b], items[a])
            meet = h[2] - TOUCH <= v[4] <= h[3] + TOUCH and v[2] - TOUCH <= h[4] <= v[3] + TOUCH
        else:                                             # continuing each other
            meet = abs(ap - bp) <= TOUCH and a0 <= b1 + TOUCH and b0 <= a1 + TOUCH
        if meet:
            parent[find(a)] = find(b)
    cells = {}                                            # only rules near each other are compared (a page of graph
    for k, (kind, _, s0, s1, p, _) in enumerate(items):   # paper is 75,000 rules: every pair would be billions)
        x0, x1, y0, y1 = (s0, s1, p, p) if kind == "h" else (p, p, s0, s1)
        for cx in range(int((x0 - TOUCH) // CELL), int((x1 + TOUCH) // CELL) + 1):
            for cy in range(int((y0 - TOUCH) // CELL), int((y1 + TOUCH) // CELL) + 1):
                cells.setdefault((cx, cy), []).append(k)
    for ks in cells.values():
        for m, a in enumerate(ks):
            for b in ks[m + 1:]:
                check(a, b)
    # vertical rules of one height stand side by side however far apart (a row whose borders fall outside the
    # region): each joins the first rule seen of its height (by top and bottom, to TOUCH; joining is transitive)
    first = {}
    for k, (kind, _, s0, s1, p, _) in enumerate(items):
        if kind != "v" or s1 - s0 <= 10.0:                  # (rules over 10 pt tall)
            continue
        c0, c1 = int(s0 // TOUCH), int(s1 // TOUCH)
        for key in ((c0 + d0, c1 + d1) for d0 in (-1, 0, 1) for d1 in (-1, 0, 1)):
            j = first.get(key)
            if j is not None and abs(items[j][2] - s0) <= TOUCH and abs(items[j][3] - s1) <= TOUCH:
                parent[find(k)] = find(j)
        first.setdefault((c0, c1), k)
    groups = {}
    for k in range(len(items)):
        groups.setdefault(find(k), []).append(items[k])
    return list(groups.values())


def _covered(segs, at, lo, hi):
    """the share of [lo, hi] that rules at position `at` cover"""
    cover = sorted((max(s0, lo), min(s1, hi)) for p, s0, s1 in segs if abs(p - at) <= TOUCH and s1 > lo and s0 < hi)
    total, end = 0.0, lo
    for a, b in cover:
        if b > end:
            total += b - max(a, end); end = b
    return total / max(hi - lo, 1e-6)


def grids(drawings, exclude=(), words=(), scheme=False):
    """the tables of a region (`words`: the boxes of its text, to tell a graph's grid from a table; `scheme`: a marking
    row's region, whose table's own rules make a grid apart from what is drawn inside its cells even where that
    touches them: a table set on a row's top border, a graph's axis running on to a column rule, N5 2014 Q5(b) and
    2015 Q3(b); only where its own rules make a table by themselves)"""
    hs, vs = _rules(drawings, set(exclude))
    comps = _components(hs, vs)
    heads = [(d["r"], [(it[1], it[2]) for it in d["items"]] + [(it[3], it[4]) for it in d["items"]])
             for _, d in drawings if _head(d)]
    if heads:                                             # (a rule ending in arrowheads is a dimension's line, its
        comps = [c for c in comps if not any(_arrowed(item, heads) for item in c)
                 and not _extensions(c, [b for b, _ in heads])]
    if scheme:                                            # extension lines round it no table's: N5 Graphic
                                                          # Communication 2022 Q2's "50 | 50")
        frame = _frame(hs, vs)
        cols = [v[3] for v in vs if v[0] in frame]
        inner = {v[0] for v in vs if v[0] not in frame and all(abs(v[3] - x) > TOUCH for x in cols)}   # (columns
        out = []                                                                               # inside a cell)
        for c in comps:                                   # a group of rules holding both, split: its frame's and the rest
            ids = {item[1] for item in c}
            if ids & frame and ids & inner:
                split = [cc for keep in (True, False) for cc in _components(
                    [h for h in hs if h[0] in ids and (h[0] in frame) == keep], [v for v in vs if v[0] in ids and (v[0] in frame) == keep])]
                if any(_grid(cc, words) for cc in split if all(item[1] in frame for item in cc)):
                    out += split
                    continue
            out.append(c)
        comps = out
    return [g for g in (_grid(c, words) for c in comps) if g is not None]


HEAD = 8.0            # pt: a filled shape smaller than this each way is an arrowhead
AT_HEAD = 1.5         # pt: a rule's end this near an arrowhead ends in it


def _head(d):
    """an arrowhead: a small triangle filled with ink (a dimension line's, black, grey or red), never a white one (a UML
    class diagram's inheritance arrow, AH Computing Science) nor a piece of a drawn picture (curves, or many sides)"""
    r = d["r"]
    return d["k"] == "shape" and d.get("fill") not in (None, "#ffffff") and r[2] - r[0] < HEAD and r[3] - r[1] < HEAD \
        and 2 <= len(d["items"]) <= 3 and all(it[0] == "l" for it in d["items"])


def _arrowed(item, heads):
    """a rule of a component (k, id, start, end, place, width) ending at both ends in an arrowhead (its box, its
    corners) that points away from it, its tip beyond the rule's end: a dimension line, stopping at its arrowheads'
    bases. A line with one (an arrow), or an arrowhead pointing at the rule's end from outside (another line's arrow
    meeting it), is a diagram's: a UML class diagram's inheritance arrows between its boxes and at a box's row rule (AH
    Computing Science 2023 Q4), whose grid is a table"""
    k, _, s0, s1, p, _ = item
    along = 0 if k == "h" else 1

    def tip(corners):                                     # (the corner alone along the rule, its base's two at one
        at = {}                                           #  place: a whole triangle's or a half's, N5 2014 Q7's
        for c in {(round(c[0], 1), round(c[1], 1)) for c in corners}:     # heads drawn in two halves), or None
            key = next((v for v in at if abs(v - c[along]) <= 0.5), c[along])
            at[key] = at.get(key, 0) + 1
        alone = [v for v, n in at.items() if n == 1]
        return alone[0] if len(at) == 2 and len(alone) == 1 else None

    def away(end, out):
        x, y = (end, p) if k == "h" else (p, end)
        return any(b[0] - AT_HEAD <= x <= b[2] + AT_HEAD and b[1] - AT_HEAD <= y <= b[3] + AT_HEAD
                   and (t := tip(corners)) is not None and (t - end) * out > AT_HEAD for b, corners in heads)
    return away(s0, -1) and away(s1, 1)


def _extensions(comp, heads):
    """upright rules alone, nothing across them, with arrowheads between them: a dimension's extension lines (its
    dimension line, ending short of them in its arrowheads, apart)"""
    if any(item[0] == "h" for item in comp):
        return False
    x0, x1 = min(item[4] for item in comp), max(item[4] for item in comp)
    y0, y1 = min(item[2] for item in comp), max(item[3] for item in comp)
    return any(x0 - AT_HEAD <= b[0] and b[2] <= x1 + AT_HEAD and y0 <= (b[1] + b[3]) / 2 <= y1 for b in heads)


def _frame(hs, vs):
    """a marking table's own rules in a region: its borders (horizontal rules across all but a tenth of its width,
    pieces at one height as one, or where vertical rules across it start or end: a border outside the region) and the
    vertical rules at an x that reach two borders or more (pieces end to end as one, running on past a border or not;
    a rule a figure interrupts reaches one in each piece)"""
    if not hs or not vs:
        return set()
    x0, x1 = min(v[3] for v in vs), max(v[3] for v in vs)
    if x1 - x0 < MIN_RULE:
        return set()
    H = [(h[3], h[1], h[2]) for h in hs]
    across = [y for y in _cluster([h[3] for h in hs], TOUCH) if _covered(H, y, x0, x1) >= BORDER]
    ends = [(y, v[3]) for v in vs for y in (v[1], v[2])]
    joints = [y for y in _cluster([y for y, _ in ends], TOUCH)
              if (lambda xs: len(xs) >= 3 and max(xs) - min(xs) >= BORDER * (x1 - x0))([x for e, x in ends if abs(e - y) <= TOUCH])]
    borders = _cluster(across + joints, TOUCH)
    near = lambda y, ys: any(abs(y - b) <= TOUCH for b in ys)
    out = {h[0] for h in hs if near(h[3], across)}
    chains, chain = [], []
    for v in sorted(vs, key=lambda v: (round(v[3] / TOUCH), v[1])) + [None]:
        if chain and (v is None or abs(v[3] - chain[0][3]) > TOUCH or v[1] > max(c[2] for c in chain) + TOUCH):
            chains.append(chain)
            chain = []
        if v is not None:
            chain.append(v)
    by_x = {}
    for c in chains:
        lo, hi = min(p[1] for p in c) - TOUCH, max(p[2] for p in c) + TOUCH
        by_x.setdefault(round(c[0][3] / TOUCH), []).append((c, {k for k, b in enumerate(borders) if lo <= b <= hi}))
    for parts in by_x.values():                           # the borders its rules reach, together (a rule a figure
        if len(set().union(*(reached for _, reached in parts))) >= 2:       # interrupts reaches one in each piece)
            out |= {p[0] for c, _ in parts for p in c}
    return out


def _runs(V, H):
    """vertical rules end to end at one x as one rule (a column rule drawn line by line in 12.7 pt pieces: revised 2012
    scheme Q22 (c)(ii); a heading's rule ending against it does not part it: revised AH 2014 Q15's table), unless a
    row rule passes through where they meet, or they meet on the grid's top or bottom border (a neighbouring row's
    stub stays apart) -> [[(x, y0, y1)]]"""
    rows = {}                                             # (row rules by height, looked up at each joint)
    for p, h0, h1 in H:
        rows.setdefault(round(p / TOUCH), []).append((p, h0, h1))
    ends = (min(p for p, _, _ in H), max(p for p, _, _ in H)) if H else ()
    def parted(x, y):
        border = any(abs(y - e) <= TOUCH for e in ends)
        return any(abs(p - y) <= TOUCH and (h0 < x - TOUCH and h1 > x + TOUCH or border and h0 - TOUCH <= x <= h1 + TOUCH)
                   for k in (-1, 0, 1) for p, h0, h1 in rows.get(round(y / TOUCH) + k, ()))
    out, end = [], None
    for v in sorted(V, key=lambda v: (round(v[0] / TOUCH), v[1])):
        if out and abs(v[0] - out[-1][0][0]) <= TOUCH and v[1] <= end + TOUCH and not parted(v[0], v[1]):
            out[-1].append(v)
            end = max(end, v[2])
        else:
            out.append([v])
            end = v[2]
    return out


def _grid(comp, words):
    """one group of meeting rules made a table, or None (no table, a graph's grid, a diagram's lines)"""
    H = [(p, s0, s1) for k, i, s0, s1, p, w in comp if k == "h"]
    V = [(p, s0, s1) for k, i, s0, s1, p, w in comp if k == "v"]
    if V:                                                # stubs: the ends of a neighbouring row's rules
        longest = max(s1 - s0 for _, s0, s1 in V)       # (a rule's pieces, end to end, measured together)
        V = [v for r in _runs(V, H) if max(v[2] for v in r) - r[0][1] >= STUB * longest for v in r]
    xs = _cluster([p for p, _, _ in V])
    if len(xs) < 2:
        return None
    ys = _cluster([p for p, _, _ in H] + [s0 for _, s0, _ in V] + [s1 for _, _, s1 in V])
    ys = [y for y in ys if min(s0 for _, s0, _ in V) - TOUCH <= y <= max(s1 for _, _, s1 in V) + TOUCH] or ys
    if len(ys) < 2:
        return None
    # inner edges along which nothing is drawn divide nothing
    xs = [x for k, x in enumerate(xs) if k in (0, len(xs) - 1) or _covered(V, x, ys[0], ys[-1]) > EDGE]
    ys = [y for k, y in enumerate(ys) if k in (0, len(ys) - 1) or _covered(H, y, xs[0], xs[-1]) > EDGE]
    x0, x1, y0, y1 = xs[0], xs[-1], ys[0], ys[-1]
    if any(s0 < x0 - BEYOND or s1 > x1 + BEYOND for _, s0, s1 in H) or \
            any(s0 < y0 - BEYOND or s1 > y1 + BEYOND for _, s0, s1 in V):
        return None                                      # lines running on past the frame: a diagram's
    inside = sum(1 for b in words if centre_in(b, [x0, y0, x1, y1]))
    if (len(xs) > GRAPH or len(ys) > GRAPH) and inside < (len(xs) - 1) * (len(ys) - 1) / 4:
        return None                                      # a graph's grid
    nr, nc = len(ys) - 1, len(xs) - 1
    if nc == 1 and x1 - x0 < NARROW:
        return None                                      # bars round a character: an absolute value round a fraction
    if not H and y1 - y0 < ONE_LINE:
        return None                                      # upright strokes a line tall and nothing across them: a line's
                                                         # bars (2016 AH scheme Q14's "|d₁| = √74, |d₂| = √14")
    right = [[_covered(V, xs[c + 1], ys[r], ys[r + 1]) >= DIVIDES for c in range(nc - 1)] for r in range(nr)]
    below = [[_covered(H, ys[r + 1], xs[c], xs[c + 1]) >= DIVIDES for c in range(nc)] for r in range(nr - 1)]
    owner = {}
    for r in range(nr):                                  # spans: cells joined where no rule divides them
        for c in range(nc):
            if (r, c) in owner:
                continue
            cs = 1
            while c + cs < nc and not right[r][c + cs - 1]:
                cs += 1
            rs = 1
            while r + rs < nr and all(not below[r + rs - 1][cc] for cc in range(c, c + cs)):
                rs += 1
            for rr in range(r, r + rs):
                for cc in range(c, c + cs):
                    owner.setdefault((rr, cc), (r, c, rs, cs))
    cells = sorted({v for v in owner.values()})
    filled = sum(1 for r, c, rs, cs in cells if any(xs[c] <= (b[0] + b[2]) / 2 <= xs[c + cs]
                                                     and ys[r] <= (b[1] + b[3]) / 2 <= ys[r + rs] for b in words))
    if filled < 2:
        return None                                      # boxes in a diagram (a resistor, a frame): no table
    rules = {"h": [], "v": []}
    for e, y in enumerate(ys):                            # the segments drawn, in cells
        run = None
        for c in range(nc):
            drawn = _covered(H, y, xs[c], xs[c + 1]) >= DIVIDES
            if drawn and run is None:
                run = c
            if not drawn and run is not None:
                rules["h"].append([e, run, c]); run = None
        if run is not None:
            rules["h"].append([e, run, nc])
    for e, x in enumerate(xs):
        run = None
        for r in range(nr):
            drawn = _covered(V, x, ys[r], ys[r + 1]) >= DIVIDES
            if drawn and run is None:
                run = r
            if not drawn and run is not None:
                rules["v"].append([e, run, r]); run = None
        if run is not None:
            rules["v"].append([e, run, nr])
    stroke = statistics.median(w for k, i, s0, s1, p, w in comp)
    own = [i for k, i, s0, s1, p, w in comp if any(abs(p - e) <= TOUCH for e in (ys if k == "h" else xs))]
    return {"xs": [round(x, 2) for x in xs], "ys": [round(y, 2) for y in ys],    # (its drawings: the rules on
            "cells": [{"r": r, "c": c, **({"rs": rs} if rs > 1 else {}), **({"cs": cs} if cs > 1 else {})}
                      for r, c, rs, cs in cells],                                    # its edges; a line crossing
            "rules": rules, "stroke": round(stroke, 2), "drawings": sorted(own)}      # one, a scheme's leader line,
                                                                                     # is a figure's)
