"""Ruled grids -> table objects (docs/converter_plan.md, stage 5; editor_plan.md "Objects": table).

  grids(drawings, rect, exclude) -> [grid]: the tables a region's rules form: {"xs", "ys" (edges), "cells":
      [{"r", "c", "rs", "cs"}], "rules": {"h": [[edge, c0, c1]], "v": [[edge, r0, r1]]}, "stroke", "drawings"}

Horizontal and vertical rules that meet or continue each other form a grid; a grid with two column rules or more is a
table. Its column edges are where its vertical rules stand, its row edges where its horizontal rules lie, and the top
and bottom of its vertical rules where a marking row's borders fall outside the region (rows share them). Where an
inner rule is missing between two cells they are one cell (a span). `rules` lists exactly the segments drawn. Rules
that belong to a formula (a fraction bar touches no column rule) are left out, and so is a grid of many lines with
little text in it: a graph's, which stays with its figure (milestone 6).
"""
import statistics

TOUCH = 1.6          # pt: rules this close meet
THIN = 2.5           # pt: a rule is no thicker
GRAPH = 14           # a grid with more column or row edges than this and few words is a graph's
BEYOND = 3.0         # pt: a table's rules end at its frame; a diagram's lines run on past it
STUB = 0.25          # a vertical rule shorter than this share of its grid's longest is a neighbouring row's stub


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
        if i in exclude or d["k"] not in ("h", "v"):
            continue
        r = d["r"]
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
    for a in range(len(items)):
        for b in range(a + 1, len(items)):
            ka, _, a0, a1, ap, _ = items[a]
            kb, _, b0, b1, bp, _ = items[b]
            if ka != kb:                                  # an h (span a0..a1 at ap) and a v (span b0..b1 at bp)
                h, v = (items[a], items[b]) if ka == "h" else (items[b], items[a])
                meet = h[2] - TOUCH <= v[4] <= h[3] + TOUCH and v[2] - TOUCH <= h[4] <= v[3] + TOUCH
            else:                                         # continuing each other, or (vertical) standing side by side
                meet = abs(ap - bp) <= TOUCH and a0 <= b1 + TOUCH and b0 <= a1 + TOUCH  # over one height: a row whose
                if not meet and ka == "v":                                             # borders fall outside the region
                    meet = abs(a0 - b0) <= TOUCH and abs(a1 - b1) <= TOUCH and a1 - a0 > 10.0
            if meet:
                parent[find(a)] = find(b)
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
        xs = [x for k, x in enumerate(xs) if k in (0, len(xs) - 1) or _covered(V, x, ys[0], ys[-1]) > 0.05]
        ys = [y for k, y in enumerate(ys) if k in (0, len(ys) - 1) or _covered(H, y, xs[0], xs[-1]) > 0.05]
        x0, x1, y0, y1 = xs[0], xs[-1], ys[0], ys[-1]
        if any(s0 < x0 - BEYOND or s1 > x1 + BEYOND for _, s0, s1 in H) or \
                any(s0 < y0 - BEYOND or s1 > y1 + BEYOND for _, s0, s1 in V):
            continue                                         # lines running on past the frame: a diagram's
        inside = sum(1 for b in words if x0 <= (b[0] + b[2]) / 2 <= x1 and y0 <= (b[1] + b[3]) / 2 <= y1)
        if (len(xs) > GRAPH or len(ys) > GRAPH) and inside < (len(xs) - 1) * (len(ys) - 1) / 4:
            continue                                         # a graph's grid
        nr, nc = len(ys) - 1, len(xs) - 1
        right = [[_covered(V, xs[c + 1], ys[r], ys[r + 1]) >= 0.5 for c in range(nc - 1)] for r in range(nr)]
        below = [[_covered(H, ys[r + 1], xs[c], xs[c + 1]) >= 0.5 for c in range(nc)] for r in range(nr - 1)]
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
                drawn = _covered(H, y, xs[c], xs[c + 1]) >= 0.5
                if drawn and run is None:
                    run = c
                if not drawn and run is not None:
                    rules["h"].append([e, run, c]); run = None
            if run is not None:
                rules["h"].append([e, run, nc])
        for e, x in enumerate(xs):
            run = None
            for r in range(nr):
                drawn = _covered(V, x, ys[r], ys[r + 1]) >= 0.5
                if drawn and run is None:
                    run = r
                if not drawn and run is not None:
                    rules["v"].append([e, run, r]); run = None
            if run is not None:
                rules["v"].append([e, run, nr])
        stroke = statistics.median(w for k, i, s0, s1, p, w in comp)
        out.append({"xs": [round(x, 2) for x in xs], "ys": [round(y, 2) for y in ys],
                    "cells": [{"r": r, "c": c, **({"rs": rs} if rs > 1 else {}), **({"cs": cs} if cs > 1 else {})}
                              for r, c, rs, cs in cells],
                    "rules": rules, "stroke": round(stroke, 2), "drawings": sorted(i for k, i, *_ in comp)})
    return out


def cell_at(grid, x, y):
    """the cell of a grid holding a point, or None"""
    xs, ys = grid["xs"], grid["ys"]
    for cell in grid["cells"]:
        r, c = cell["r"], cell["c"]
        rs, cs = cell.get("rs", 1), cell.get("cs", 1)
        if xs[c] - 0.5 <= x <= xs[c + cs] + 0.5 and ys[r] - 0.5 <= y <= ys[r + rs] + 0.5:
            return cell
    return None
