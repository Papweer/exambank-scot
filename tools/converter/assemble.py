"""Objects -> the question file (docs/converter.md, "Assembly"; docs/data_format.md).

  question(qid, resetting=True, sp=None, secs=None) -> the question: each piece's objects in its frame (text
      sections with formulas as LaTeX, slots, tables, option groups, figures with their drawing files' sources), the
      marking pieces as scheme rows (scheme.py); re-set (reset.py) unless resetting is False. A run that already has
      the spec and sections passes them in. A formula run keeps `_ph`, its printed box, for the checks.
  re_set(q) -> q re-set in place (a run checks the question before and after)
  objects(piece) / walk(objs) -> every object with its offset from the piece's frame (table cells' contents too)
  strokes(drawing) -> its boxes, one per run of joined path items

Frames: a piece's x = 0 is the document's question-number edge (marking pieces: the marking table's left rule), its
y = 0 the top of its first object's box; `w` runs to the column's right edge (the table's right rule); `x0` (negative,
where it has one) is its left edge when something is printed left of the number edge (a figure's labels in the margin,
a two-digit number). A second
region (a page break) is stacked under the first one paragraph step lower; its offset is the source's `dy`, and each
source keeps `at`, the page point its frame origin sits on, so the original can be shown and compared.
Object ids run o1, o2… in reading order over the pieces in order. Each extracted object keeps `from`, its box in the
piece's frame. Coordinates are rounded to 0.01 pt.
"""
import math, re
from collections import Counter
import catalogue
from converter import layout
from converter.page import pages
from converter.slots import slots
from converter.profile import profile
from converter.textprofile import text_profile
from converter.sections import sections, style_of, fit, piece_items
from converter import tables, options, figures, drawings, reset, scheme, spacing, mathjax
from converter import runs as runs_mod
from converter.spec import spec as make_spec
from converter.geometry import centre_in, lines_of
from common import COURSE

R = lambda v: round(float(v), 2)
SIZE_TOL = 0.05         # pt: a size this close to the style's is the style's


def _clean_runs(rs, src, pno, style, turned=False):
    from converter.maths_model import choose
    out = []
    for i, r in enumerate(rs):
        if r.get("ph"):                                   # a formula: its LaTeX (the model's where the rules failed),
            ph = r["ph"]                                  # and its printed box for the checks
            t, how, expect = choose(src, pno, ph, style["size"])
            if how == "model":                            # the model reads a crop, which can hold the stop or comma
                after = rs[i + 1].get("s", "") if i + 1 < len(rs) else ""     # printed after it as text (2019
                m = re.search(r"([.,])\s*$", t)                                 # Q5's "t > 0, find")
                if m and after.lstrip()[:1] == m.group(1):
                    t = t[:m.start()].rstrip()
            run = {"tex": t, "_ph": {"w": R(ph["w"]), "h": R(ph["h"]), "d": R(ph["d"])}}
            if abs(ph["size"] - style["size"]) > SIZE_TOL:
                run["size"] = R(ph["size"])
            for k in ("ss", "num", "arrow"):                  # its scripts and numbers at their printed share of its
                if ph.get(k):                                 # size, its arrows at their printed length (not a
                    run[k] = ph[k]                            # labelled arrow's: its label sets it)
            if re.search(r"\\x(right|left)arrow", t):
                run.pop("arrow", None)
            if expect and not turned:                         # its spacing as printed (the rules' reading: where its
                run.update(spacing.fit(t, expect, ph["size"], mathjax.own(run)))   # glyphs were; not turned text)
            out.append(run)
        else:
            out.append({k: v for k, v in r.items() if not k.startswith("_")})
    return out


def _printed_words(sec):
    """where a text's words were printed, in reading order: [x0, x1, baseline, size, line] from its origin (a formula
    is a word, or part of one where nothing spaces it off; line: its printed line's number), for the re-setting (each
    line's room, the overlap check)"""
    out = []
    for k, rec in enumerate(sec["_lines"]):
        word = []
        for g in rec["glyphs"] + [None]:
            if g is None or g["c"].isspace():
                if word:
                    out.append([R(min(h["bb"][0] for h in word) - sec["x"]), R(max(h["bb"][2] for h in word) - sec["x"]),
                                R(rec["base"] - sec["y"]), R(max(h["sz"] for h in word)), k])
                word = []
            else:
                word.append(g)
    return out


def _section_object(sec, style, src):
    obj = {"t": "text", "x": sec["x"], "y": sec["y"], "w": sec["w"],
           "paras": [{**{k: v for k, v in p.items() if k != "runs"},
                      "runs": _clean_runs(p["runs"], src, sec["page"], style, "rot" in sec)} for p in sec["paras"]]}
    for k in ("rot", "ps"):
        if k in sec:
            obj[k] = sec[k]
    places = layout.place(sec, style)
    last = places[-1][1] if places else 0.0
    obj["_x1"] = max(ln["x1"] for ln in sec["_lines"]) if sec.get("_lines") else obj["x"] + obj["w"]
    if "rot" not in sec and sec.get("_lines"):
        obj["_words"] = _printed_words(sec)
    obj["_lines"] = len(sec.get("_lines", [])) or 1
    obj["_wide"] = max((ln["x1"] - ln["x0"] for ln in sec.get("_lines", [])), default=0.0) >= WIDE
    if "rot" in sec:                                      # a turned label's box on the page
        gs = [g for ln in sec["_lines"] for g in ln["glyphs"] if not g["c"].isspace()]
        obj["_page_box"] = [min(g["bb"][0] for g in gs), min(g["bb"][1] for g in gs),
                            max(g["bb"][2] for g in gs), max(g["bb"][3] for g in gs)]
    m = layout.metrics()["Regular"]
    obj["_h"] = last + (-m["descent"] / m["upem"]) * style["size"]
    if "rot" not in sec:                                  # its formulas' reach past its lines' (a fraction's
        reach = _reach(sec, style, obj["_h"])              # numerator over its first line, its denominator under
        if reach != (0.0, 0.0):                            # its last: what frames and rows must hold, 2016 Q8's
            obj["_reach"] = reach                          # "Δx Δp ≥ h/4π" ending its stem)
    return obj


def _reach(sec, style, h):
    """how far a text's formulas print above its top and below its bottom (h), by where the layout model sets their
    lines -> (above, below), in pt"""
    above = below = 0.0
    for ln in layout.place_runs(sec, style):
        for p in ln["runs"]:
            ph = p["run"].get("ph")
            if ph:
                above = max(above, ph["h"] - ln["baseline"])
                below = max(below, ln["baseline"] + ph["d"] - h)
    return (R(above), R(below)) if above > 0.5 or below > 0.5 else (0.0, 0.0)


def _slot_object(sl, src, style):
    pg = pages(src)[sl["page"]]
    by_n = {g["n"]: g for g in pg["glyphs"]}
    gs = [by_n[n] for n in sl["glyphs"] if n in by_n]
    base = max(g["y"] for g in gs) if gs else sl["box"][3]
    sz = max((g["sz"] for g in gs), default=style["size"])
    bold = bool(gs) and all(g["b"] for g in gs if not g["c"].isspace())
    run = {"s": sl["text"], **({"b": 1} if bold else {}),
           **({"size": R(sz)} if abs(sz - style["size"]) > SIZE_TOL else {})}
    obj = {"t": "slot", "k": sl["kind"], "x": R(sl["box"][0]), "y": R(base - layout.first([run], style))}
    if sl["kind"] != "num":
        obj["part"] = sl["part"]
    obj["_fill"] = run                                    # the original's text, for the development page only
    obj["_h"] = (base - obj["y"]) + 0.25 * sz             # (to a quarter em under its baseline: its descent)
    return obj


def _frame(side, src, region, objs):
    page, rect = region["page"], region["rect"]
    prof, tp = profile(src), text_profile(src)
    vrules = [d["r"] for d in pages(src)[page]["drawings"] if d["k"] == "v"
              and rect[0] - 1 <= d["r"][0] <= rect[2] + 1 and d["r"][1] < rect[3] and d["r"][3] > rect[1]]
    if side == "paper":
        fx = prof["number_x"].get(page % 2, rect[0])
        right = tp["right"].get(page % 2, rect[2])
    else:
        fx = min((v[0] for v in vrules), default=rect[0])
        right = max((v[2] for v in vrules), default=rect[2])
    fy = min((o["y"] - o.get("_reach", (0.0, 0.0))[0] for o in objs), default=rect[1])
    widest = max((o["x"] + o.get("w", 0.0) for o in objs), default=right)
    return fx, fy, max(right, widest) - fx                 # never narrower than what it holds (Paper 1's wider column)


OUT = 3.0            # pt: an object reaching further than this past its region's edge is cut by the crop


def _outside(o, rect):
    """an object (page coordinates) reaching past its region"""
    x1 = o.get("_x1", o["x"] + o.get("w", 0.0))
    return o["y"] < rect[1] - OUT or o["y"] + o["_h"] > rect[3] + OUT or o["x"] < rect[0] - OUT or x1 > rect[2] + OUT


MARKS_COL = 50.0        # pt: a table column no wider than this, holding only whole numbers, is the marks column


def _tables(side, src, piece, rno, items, secs, objs, style, qnum=None):
    """the tables of a piece's region: their cells take the objects whose middle they hold (placed relative to the
    cell), each section in a cell wraps at the cell's inner edge, and a marks column's numbers become marks slots"""
    region = piece["regions"][rno]
    page, rect, gs, ds = items
    exclude = {i for s in secs for p in s["paras"] for r in p["runs"] if r.get("ph") for i in r["ph"]["drawings"]}
    margin = profile(src)["marks"].get(region["page"] % 2) if side == "ms" else None
    words = [g["bb"] for g in gs if not g["c"].isspace()]
    out = []
    for grid in tables.grids(ds, exclude, words, side == "ms"):
        xs, ys, past = grid["xs"], list(grid["ys"]), style["size"]
        if ys[0] < rect[1] - past and ys[1] > rect[1] + 1.0:         # a table whose rules run on a line or more past
            ys[0] = rect[1]                                          # the region (a row cut at its (A), (B)
        if ys[-1] > rect[3] + past and ys[-2] < rect[3] - 1.0:       # sub-items: old 2007 scheme Q10 (a)(i)) begins
            ys[-1] = rect[3]                                         # and ends with it
        cells = []
        for cell in grid["cells"]:
            r, c, rs, cs = cell["r"], cell["c"], cell.get("rs", 1), cell.get("cs", 1)
            cells.append({**cell, "box": [xs[c], ys[r], xs[c + cs], ys[r + rs]], "children": []})
        for o in list(objs):
            cx, cy = o["x"] + o.get("w", 0.0) / 2 if o["t"] != "slot" else o["x"] + 2, o["y"] + o["_h"] / 2
            cell = next((cl for cl in cells if cl["box"][0] - 0.5 <= cx <= cl["box"][2] + 0.5 and cl["box"][1] - 0.5 <= cy <= cl["box"][3] + 0.5), None)
            if cell is None:
                continue
            objs.remove(o)
            if o["t"] == "text" and "_sec" in o and not o.get("rot"):     # wrap at the cell's inner edge
                pad = max(o["x"] - cell["box"][0], 1.0)
                fit(o["_sec"], cell["box"][2] - pad, style)
                o.update(_section_object(o["_sec"], style, src))
            if side == "ms" and o["t"] == "text" and cell["c"] == 0 and scheme.plain(o).rstrip(".") == str(qnum):
                o = {"t": "slot", "k": "num", "x": o["x"], "y": o["y"], "_h": o["_h"], "_fill": o["paras"][0]["runs"][0]}
            elif side == "ms" and o["t"] == "text" and scheme.NUMBER.match(scheme.plain(o)) and (
                    cell["box"][2] - cell["box"][0] <= MARKS_COL or (margin is not None and abs(o.get("_x1", 0) - margin) <= style["size"])):
                o = {"t": "slot", "k": "marks", "part": piece["key"], "x": o["x"], "y": o["y"], "_h": o["_h"],
                     "_fill": {"s": scheme.plain(o)}}
            cell["children"].append(o)
        for cell in cells:
            x0, y0 = cell["box"][0], cell["box"][1]
            for o in cell["children"]:
                o["x"], o["y"] = R(o["x"] - x0), R(o["y"] - y0)
                o["from"] = [o["x"], o["y"], R(o["x"] + o.get("w", 0.0)), R(o["y"] + o["_h"])]
                o.pop("_sec", None)
            del cell["box"]
        out.append({"t": "table", "x": xs[0], "y": ys[0], "w": R(xs[-1] - xs[0]), "_h": ys[-1] - ys[0], "_draw": grid["drawings"],
                    "cols": [R(b - a) for a, b in zip(xs, xs[1:])], "rows": [R(b - a) for a, b in zip(ys, ys[1:])],
                    "cells": [c for c in cells], "rules": grid["rules"], "stroke": grid["stroke"]})
    return out


def _number_slot(objs, qnum):
    """a marking region without a table of its own (a row cut at its (A), (B) sub-items, its rules the next region's:
    old 2007 scheme Q10 (a)(i)(A)): the question's number, its leftmost text, is the number slot, as in a table's first
    column"""
    texts = [o for o in objs if o["t"] == "text"]
    for k, o in enumerate(objs):
        if o["t"] == "text" and scheme.plain(o).rstrip(".") == str(qnum) and o["x"] <= min(t["x"] for t in texts) + 0.5:
            objs[k] = {"t": "slot", "k": "num", "x": o["x"], "y": o["y"], "_h": o["_h"], "_fill": o["paras"][0]["runs"][0]}


def _margin_marks(src, region, objs, part, style):
    """a marking row without a marks column in a table (old and revised schemes, set out without rules): the numbers
    standing at the scheme's inner margin are its marks"""
    edge = profile(src)["marks"].get(region["page"] % 2)
    if edge is None:
        return
    for k, o in enumerate(objs):
        if o["t"] == "text" and scheme.NUMBER.match(scheme.plain(o)) and abs(o.get("_x1", 0) - edge) <= style["size"]:
            objs[k] = {"t": "slot", "k": "marks", "part": part, "x": o["x"], "y": o["y"], "_h": o["_h"],
                       "_fill": {"s": scheme.plain(o)}}


WIDE = 120.0            # pt: a one-line section this wide, at a body text edge, is body text (not a label)
class _Figures:
    """a question's figures: numbered across its pieces, their files in the question's folder"""

    def __init__(self, qid):
        self.qid, self.n = qid, 0


INK_MAX = 100        # strokes: a figure drawn with more stops text by its box (a diagram, not a brace)


def strokes(d):
    """a drawing's boxes, one per run of joined path items (one drawing can hold two braces far apart)"""
    out, cur, end = [], None, None
    for it in d.get("items", []):
        pts = [v for v in it[1:] if isinstance(v, (int, float))]
        xs, ys = pts[0::2], pts[1::2]
        if not xs:
            continue
        start = (xs[0], ys[0])
        if cur is None or it[0] == "re" or end is None or abs(start[0] - end[0]) > 0.5 or abs(start[1] - end[1]) > 0.5:
            # (an item starting within half a point of where the last ended continues it)
            cur = [min(xs), min(ys), max(xs), max(ys)]
            out.append(cur)
        else:
            cur[:] = [min(cur[0], *xs), min(cur[1], *ys), max(cur[2], *xs), max(cur[3], *ys)]
        end = None if it[0] == "re" else (xs[-1], ys[-1])
    return out or [list(d["r"])]


def _table_rules(ds, rect, page_w):
    """a marking table's own rules in a row's region: vertical rules (pieces end to end as one) running past the
    region or on from its top or bottom (the row's border), or three or more of the same height spread across the
    page (the table's column rules), and the horizontal rules that end on them or run from one to another (a row's
    border drawn a column at a time across them: revised 2014 scheme Q24); never a figure's (2007 Q22 (d): the column rules and the bottom border, clustered with a small diagram, made one figure
    across the whole table)"""
    chains = _chains(ds)
    vs = [(ids, r) for ids, r in chains if r[3] - r[1] >= 20.0]                # (a column rule: 20 pt+, or a piece
    vs += [(ids, r) for ids, r in chains if r[3] - r[1] < 20.0               # of one running past the region:
           and (r[1] < rect[1] - 0.5 or r[3] > rect[3] + 0.5)]                # revised 2012 scheme Q21's next page)
    by_height = {}                                        # rules of one height (top and bottom within 1 pt)
    for i, r in vs:
        by_height.setdefault((round(r[1]), round(r[3])), []).append(r)
    def spread(r):
        group = [q for dy0 in (-1, 0, 1) for dy1 in (-1, 0, 1)
                 for q in by_height.get((round(r[1]) + dy0, round(r[3]) + dy1), ())
                 if abs(q[1] - r[1]) <= 1.0 and abs(q[3] - r[3]) <= 1.0]
        return len(group) >= 3 and max(g[0] for g in group) - min(g[0] for g in group) >= 0.4 * page_w   # (40%+)
    claimed = [(ids, r) for ids, r in vs if r[1] < rect[1] + 1.0 or r[3] > rect[3] - 1.0 or spread(r)]   # (running
                                                                          # past the region or on from its border)
    table = {i for ids, _ in claimed for i in ids}
    ends = {y for _, r in claimed for y in (r[1], r[3])}
    out = set(table)
    out |= {i for i, d in ds if d["k"] == "h" and any(abs((d["r"][1] + d["r"][3]) / 2 - y) <= 1.5 for y in ends)}
    out |= {i for i, d in ds if d["k"] == "h" and d["r"][2] - d["r"][0] >= BORDER * page_w    # a rule across the table
            and min(abs(d["r"][1] - rect[1]), abs(d["r"][3] - rect[3])) <= 1.5}          # on the region's edge: its
                                                                                          # border (a row cut at its
                                                                                          # (A): old 2007 Q10 (a)(i))
    on = lambda x, y: any(abs(x - (r[0] + r[2]) / 2) <= 1.5 and r[1] - 1.5 <= y <= r[3] + 1.5 for _, r in claimed)
    out |= {i for i, d in ds if d["k"] == "h" and on(d["r"][0], (d["r"][1] + d["r"][3]) / 2)
            and on(d["r"][2], (d["r"][1] + d["r"][3]) / 2)}
    rows = {}                                              # and the rest of such a border: its pieces end to end
    for i, d in ds:                                        # (by height, to half a point)
        if d["k"] == "h":
            rows.setdefault(round(d["r"][1] + d["r"][3]), []).append((i, d["r"]))
    for row in (rows.get(k - 1, []) + rows.get(k, []) + rows.get(k + 1, []) for k in sorted(rows)):
        grown = True
        while grown:
            grown = False
            for i, r in row:
                if i not in out and any(j in out and abs(r[1] + r[3] - q[1] - q[3]) <= 1.0 and r[0] <= q[2] + RULE_JOIN
                                        and q[0] <= r[2] + RULE_JOIN for j, q in row):
                    out.add(i)
                    grown = True
    return out


BORDER = 0.6         # of the page's width: a scheme's rule this long on a row's edge is the row's border
RULE_JOIN = 2.0      # pt: vertical rule pieces at one x this close end to end are one rule (a crossing rule between)


def _chains(ds):
    """the vertical rules, pieces end to end at one x as one (old schemes rule their columns a line at a time) ->
    [(drawing indices, box)]"""
    by_x = {}
    for i, d in ds:
        if d["k"] == "v":
            by_x.setdefault(round((d["r"][0] + d["r"][2]) / 2), []).append((i, d["r"]))
    out, done = [], set()
    for x in sorted(by_x):
        pieces = sorted((p for k in (x - 1, x, x + 1) for p in by_x.get(k, ()) if p[0] not in done), key=lambda p: p[1][1])
        for i, r in pieces:
            done.add(i)
            if out and out[-1][2] == x and r[1] - out[-1][1][3] <= RULE_JOIN and abs(r[0] - out[-1][1][0]) <= 0.6:
                ids, b, _ = out[-1]
                out[-1] = (ids + [i], [min(b[0], r[0]), b[1], max(b[2], r[2]), max(b[3], r[3])], x)
            else:
                out.append(([i], list(r), x))
    return [(ids, b) for ids, b, _ in out]


JUNCTION = 1.0       # pt: a drawing no bigger than this both ways, touching two of a table's rules, is where they meet


def _junctions(ds):
    """a scheme table's rule junctions (2012 P1 Q21: tiny squares where its rules meet, each taken for a figure that
    swallowed the text beside it)"""
    rules = [d["r"] for _, d in ds if d["k"] in ("h", "v") and max(d["r"][2] - d["r"][0], d["r"][3] - d["r"][1]) > 2 * JUNCTION]
    touch = lambda a, b: a[0] <= b[2] + 0.1 and b[0] <= a[2] + 0.1 and a[1] <= b[3] + 0.1 and b[1] <= a[3] + 0.1
    return {i for i, d in ds if d["r"][2] - d["r"][0] <= JUNCTION and d["r"][3] - d["r"][1] <= JUNCTION
            and sum(touch(d["r"], r) for r in rules) >= 2}


def _claims(side, src, page, rect, gs, ds, objs, secs):
    """a region's drawings that are no figure's: its tables' rules, its formulas' (bars, roots, drawn brackets), the
    rules that underline text, and in a scheme the table's own rules and their junctions -> (claimed, formulas',
    underlines, the scheme's rules)"""
    claimed = {i for o in objs if o["t"] == "table" for i in o.get("_draw", [])}
    underlines = runs_mod.underline_rules(gs, ds)
    formula_d = {i for s in secs for p in s["paras"] for r in p["runs"] if r.get("ph") for i in r["ph"]["drawings"]}
    claimed |= formula_d | underlines
    ruled = (_table_rules(ds, rect, pages(src)[page]["w"]) | _junctions(ds)) - claimed if side == "ms" else set()
    return claimed | ruled, formula_d, underlines, ruled


def _figure_files(figs, ds, rules, src, page, numbering):
    """each new figure's file and what it draws: its source page, its strokes (`_ink`), the other objects' lines in
    its box (`_others`: drawn by them, not by the figure; a table's rules stay, the scheme draws them in the same
    place), its file's name and kind"""
    for f in figs:
        numbering.n += 1
        f["_src"] = {"doc": src, "page": page}
        own, (x0, y0, x1, y1) = set(f["_draw"]), f["_box"]
        ink = [r for i, d in ds if i in own for r in strokes(d)] if len(own) <= INK_MAX else []
        if 0 < len(ink) <= INK_MAX:                   # its strokes, from its frame's corner (a drawing of thousands:
            f["_ink"] = [[R(r[0] - f["x"]), R(r[1] - f["y"]), R(r[2] - f["x"]), R(r[3] - f["y"])] for r in ink]
            segs = [s for i, d in ds if i in own for s in lines_of(d)]           # (and its lines, a curve by its
            if len(segs) <= INK_MAX:                                              # control polygon, for the
                f["_segs"] = [[R(a - f["x"]), R(b - f["y"]), R(c - f["x"]), R(e - f["y"])]   # re-setting's word
                              for a, b, c, e in segs]                                        # overlap check)
        f["_others"] = [d["r"] for i, d in ds if i not in own and i not in rules     # its box stands for them)
                        and d["r"][0] <= x1 + 1 and d["r"][2] >= x0 - 1 and d["r"][1] <= y1 + 1 and d["r"][3] >= y0 - 1]
        kind = "png" if len(f["_draw"]) > drawings.RASTER_AT else "svg"      # (a vast drawing is a picture)
        f["children"][0]["src"] = f"q/{numbering.qid}/{f['children'][0]['src']}.{kind}"


def _drawn_record(page, ds, owners, figure_d):
    """a region's drawings: those assigned to nothing, and those assigned twice (the structure check reads it)"""
    every = {i for i, _ in ds}
    return {"page": page, "missing": sorted(every - set().union(*owners)),
            "twice": sorted({i for i in every if sum(i in o for o in owners) > 1}
                            | {i for i, n in Counter(figure_d).items() if n > 1})}


def _piece(side, src, piece, items, secs, sls, style, numbering, qnum=None, mcq=False):
    """a piece assembled: its sections and slots made objects region by region, its tables, figures and options
    found, every object placed in the piece's frame (regions stacked) -> {"w", "h", "source", "objects", "_drawn",
    "_space": the blank its regions leave under what they print (pt: the answer space the paper gave a part)}"""
    by_region, raw = {}, {}
    for s in secs:
        o = _section_object(s, style, src)
        o["_sec"] = s
        by_region.setdefault(s["region"], []).append(o)
        raw.setdefault(s["region"], []).append(s)
    for sl in sls:
        by_region.setdefault(sl["region"], []).append(_slot_object(sl, src, style))
    source, objects, w, bottom = [], [], None, 0.0
    drawn, space = [], 0.0
    for rno, region in enumerate(piece["regions"]):
        objs = by_region.get(rno, [])
        objs += _tables(side, src, piece, rno, items[rno], raw.get(rno, []), objs, style, qnum)
        if side == "ms" and not any(o["t"] == "table" for o in objs):
            _number_slot(objs, qnum)
        if side == "ms" and not any(o.get("k") == "marks" for o, _, _ in walk(objs)):
            _margin_marks(src, region, objs, piece["key"], style)
        page, rect, gs, ds = items[rno]
        claimed, formula_d, underlines, ruled = _claims(side, src, page, rect, gs, ds, objs, raw.get(rno, []))
        pics = [(i, p) for i, p in enumerate(pages(src)[page]["pictures"]) if centre_in(p["r"], rect, 1)]
        keep = set()
        if mcq and side == "paper":                      # a multiple-choice question's option letters are no labels
            objs = options.split_letters(objs, style)
            keep = options.letter_ids(objs)
        objs, figs = figures.figures(objs, ds, pics, claimed, start=numbering.n, keep=keep)
        tables_d = {i for o in objs if o["t"] == "table" for i in o.get("_draw", [])}
        figure_d = [i for f in figs for i in f["_draw"]]
        drawn.append(_drawn_record(page, ds, [tables_d | ruled, formula_d, underlines - tables_d - formula_d, set(figure_d)],
                                   figure_d))
        _figure_files(figs, ds, tables_d | ruled, src, page, numbering)
        for o, _, _ in walk(objs):
            for key in ("_sec", "_x1", "_lines", "_wide", "_page_box", "_draw"):
                if not (o["t"] == "group" and key == "_draw"):
                    o.pop(key, None)
        for o in objs:                                 # what reaches past the region: its crop cuts it (the structure
            if _outside(o, rect):                     # check reports it)
                o["_out"] = True
        space += max(0.0, rect[3] - max((o["y"] + o["_h"] for o in objs), default=rect[1]))   # (the blank under it)
        fx, fy, fw = _frame(side, src, region, objs)
        dy = 0.0 if rno == 0 else R(bottom + style["ps"] + style["lf"] * style["size"] - style["size"])
        w = fw if w is None else w
        source.append({"doc": src, "page": region["page"], "rect": [R(v) for v in region["rect"]], "dy": dy,
                       "at": [R(fx), R(fy)]})
        for o in sorted(objs, key=lambda o: (o["y"], o["x"])):
            o["x"], o["y"] = R(o["x"] - fx), R(o["y"] - fy + dy)
            o["from"] = [o["x"], o["y"], R(o["x"] + o.get("w", 0.0)), R(o["y"] + o["_h"])]
            if o["t"] == "text":
                o["w"] = R(o["w"])
            bottom = max(bottom, o["y"] + o["_h"] + o.get("_reach", (0.0, 0.0))[1])
            objects.append(o)
    return {"w": R(w or 0.0), "h": R(bottom), "source": source, "objects": objects, "_drawn": drawn, "_space": R(space)}


_entries = {}


def question(qid, resetting=True, sp=None, secs=None):
    """the question assembled (and re-set): its spec and sections made here unless a run that already has them passes
    them in (assembly changes the sections: whatever else reads them reads them first)"""
    sp = sp or make_spec(qid)
    numbering = _Figures(qid)
    secs = secs or sections(sp)
    sls = slots(sp)
    if not _entries:                                      # (the catalogue read once a process, not once a question)
        _entries.update({e["id"]: e for e in catalogue.load()})
    entry = _entries.get(qid, {})
    out = {"format": 1, "course": COURSE, "id": qid, "origin": "official",
           "source": {"paper": sp["paper"], "ms": sp["ms"], "section": f"p{sp['part']}", "q": sp["q"]},
           "type": sp["type"], "marks": entry.get("marks"),
           "parts": [{"label": p["label"], **({"parent": p["parent"]} if p["parent"] else {})} for p in sp["parts"]],
           "pieces": {}, "ms": {}}
    if sp["type"] == "mcq":
        out["answer"] = sp["answer"]
    out["_options"] = None
    for side, pieces, key in (("paper", sp["pieces"], "pieces"), ("ms", sp["ms_pieces"], "ms")):
        src = sp["paper"] if side == "paper" else sp["ms"]
        if not pieces:
            continue
        style = style_of(src)
        if side == "paper":
            out["style"] = {k: style[k] for k in ("size", "lf", "ps", "sup", "sub")}
        else:
            out["ms_style"] = {k: style[k] for k in ("size", "lf", "ps", "sup", "sub")}
        piece_of = {}
        for sl in sls:
            if sl["doc"] != src:
                continue
            owner = next(((p["key"], k) for p in pieces for k, r in enumerate(p["regions"]) if r["page"] == sl["page"]
                          and centre_in(sl["box"], r["rect"], 2)), None)
            if owner is not None:
                piece_of.setdefault(owner[0], []).append({**sl, "region": owner[1]})
        for p in pieces:
            out[key][p["key"]] = _piece(side, src, p, piece_items(sp, side, p), secs[side].get(p["key"], []),
                                        piece_of.get(p["key"], []), style, numbering, sp["q"], sp["type"] == "mcq")
        if sp["type"] == "mcq" and side == "paper" and "stem" in out[key]:
            stem = out[key]["stem"]
            stem["objects"], out["_options"] = options.options(stem["objects"])
    n = 0
    def number(objs):
        nonlocal n
        for o in objs:
            n += 1
            o["id"] = f"o{n}"
            o.pop("_h", None)
            for cell in o.get("cells", []):
                number(cell["children"])
            number(o.get("children", []))
    for key in ("pieces", "ms"):
        for piece in out[key].values():
            number(piece["objects"])
    scheme.rows(out)                                      # marking pieces -> rows (the renderer draws the table)
    return re_set(out) if resetting else out


def re_set(q):
    """the question re-set (reset.py), in place: the documents not in Trebuchet 2010; then each question piece's frame
    widened to hold what is printed left of its number edge (`x0`)"""
    q["_reset"] = {side: reset.reset(q, side) for side in ("paper", "ms")}
    for piece in q["pieces"].values():
        x0 = min((o["x"] for o in piece["objects"]), default=0.0)
        if x0 < -X0_MIN:
            piece["x0"] = float(math.floor(x0))           # (whole points: the frame's origin stays on the pixel grid)
    return q


X0_MIN = 0.1         # pt: a piece's frame reaches left of its number edge (x0) only for content further left than this


def objects(piece):
    """every object of a piece with its offset from its frame: a marking row's body, or a piece's objects"""
    if "row" in piece:
        yield from walk(piece["row"]["body"]["objects"])
    else:
        yield from walk(piece["objects"])


def walk(objects, ox=0.0, oy=0.0):
    """every object with its offset from the piece's frame (an object in a table's cell is placed in the cell)"""
    for o in objects:
        yield o, ox, oy
        if o["t"] == "table":
            cx = [sum(o["cols"][:c]) for c in range(len(o["cols"]) + 1)]
            cy = [sum(o["rows"][:r]) for r in range(len(o["rows"]) + 1)]
            for cell in o["cells"]:
                yield from walk(cell["children"], ox + o["x"] + cx[cell["c"]], oy + o["y"] + cy[cell["r"]])
        elif o["t"] == "group":
            yield from walk(o["children"], ox + o["x"], oy + o["y"])
