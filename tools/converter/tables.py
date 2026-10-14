"""Ruled grids -> table objects (docs/converter_plan.md, stage 5; editor_plan.md "Objects": table).

  grids(drawings, rect, exclude) -> [grid]: the tables a region's rules form: {"xs", "ys" (edges), "cells":
      [{"r", "c", "rs", "cs"}], "rules": {"h": [[edge, c0, c1]], "v": [[edge, r0, r1]]}, "stroke", "drawings"}

Horizontal and vertical rules that meet or continue each other form a grid; a grid with two column rules or more is a
table. A dashed line is no rule (the dashed boxes of a circuit's cells). Its column edges are where its vertical rules stand, its row edges where its horizontal rules lie, and the top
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
CELL = 6.0            # pt: the grid rules are bucketed in to find the ones that meet
STUB = 0.25          # a vertical rule shorter than this share of its grid's longest is a neighbouring row's stub
EDGE = 0.05          # share of an inner edge that must be drawn for it to be an edge of the grid at all
DIVIDES = 0.5        # share of a cell's side that must be drawn for it to divide the cell from the next one


def _cluster(values, tol=1.0):
    out = []
    for v in sorted(values):
        if out and v - out[-1][-1] <= tol:
            out[-1].append(v)
        else:
            out.append([v])
    return [statistics.median(c) for c in out]


def _rules(drawings, rect, exclude):
    hs, vs = [], []
    for i, d in drawings:
        if i in exclude or d["k"] not in ("h", "v") or d.get("dash"):
            continue                                      # (a dashed line is a diagram's: a table's rules are solid)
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


def grids(drawings, rect, exclude=(), words=()):
    """the tables of a region (`words`: the boxes of its text, to tell a graph's grid from a table)"""
    hs, vs = _rules(drawings, rect, set(exclude))
    out = []
    for comp in _components(hs, vs):
        H = [(p, s0, s1) for k, i, s0, s1, p, w in comp if k == "h"]
        V = [(p, s0, s1) for k, i, s0, s1, p, w in comp if k == "v"]
        if V:                                                # stubs: the ends of a neighbouring row's rules
            longest = max(s1 - s0 for _, s0, s1 in V)
            V = [v for v in V if v[2] - v[1] >= STUB * longest]
        xs = _cluster([p for p, _, _ in V])
        if len(xs) < 2:
            continue
        ys = _cluster([p for p, _, _ in H] + [s0 for _, s0, _ in V] + [s1 for _, _, s1 in V])
        ys = [y for y in ys if min(s0 for _, s0, _ in V) - TOUCH <= y <= max(s1 for _, _, s1 in V) + TOUCH] or ys
        if len(ys) < 2:
            continue
        # inner edges along which nothing is drawn divide nothing
        xs = [x for k, x in enumerate(xs) if k in (0, len(xs) - 1) or _covered(V, x, ys[0], ys[-1]) > EDGE]
        ys = [y for k, y in enumerate(ys) if k in (0, len(ys) - 1) or _covered(H, y, xs[0], xs[-1]) > EDGE]
        x0, x1, y0, y1 = xs[0], xs[-1], ys[0], ys[-1]
        if any(s0 < x0 - BEYOND or s1 > x1 + BEYOND for _, s0, s1 in H) or \
                any(s0 < y0 - BEYOND or s1 > y1 + BEYOND for _, s0, s1 in V):
            continue                                         # lines running on past the frame: a diagram's
        inside = sum(1 for b in words if centre_in(b, [x0, y0, x1, y1]))
        if (len(xs) > GRAPH or len(ys) > GRAPH) and inside < (len(xs) - 1) * (len(ys) - 1) / 4:
            continue                                         # a graph's grid
        nr, nc = len(ys) - 1, len(xs) - 1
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
            continue                                         # boxes in a diagram (a resistor, a frame): no table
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
        out.append({"xs": [round(x, 2) for x in xs], "ys": [round(y, 2) for y in ys],    # (its drawings: the rules on
                    "cells": [{"r": r, "c": c, **({"rs": rs} if rs > 1 else {}), **({"cs": cs} if cs > 1 else {})}
                              for r, c, rs, cs in cells],                                # its edges; a line crossing
                    "rules": rules, "stroke": round(stroke, 2), "drawings": sorted(own)})  # one, a scheme's leader
                                                                                         # line, is a figure's)
    return out
