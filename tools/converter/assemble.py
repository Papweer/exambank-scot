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
from converter import tables, options, figures, drawings, reset, scheme, spacing, mathjax, answers
from converter import runs as runs_mod
from converter.spec import spec as make_spec
from converter.geometry import centre_in, lines_of
from common import COURSE

R = lambda v: round(float(v), 2)
SIZE_TOL = 0.05         # pt: a size this close to the style's is the style's


def formula_run(src, pno, ph, style, turned=False, after=""):
    """a formula as its run keeps it -> (run, how it was read, what MathJax must set for it: the rules' expected glyphs
    or None). The run: its LaTeX (maths_model.choose: a hand fix, the model's verified reading, else the rules'), its
    printed box and where it was printed (the comparison crops it from there), its size where not the text's, its own
    settings (its scripts' and numbers' share of its size, its arrows' length, its digits' and upright letters'
    faces) and its spacing fitted to where its glyphs were printed (the rules' reading, not turned text). after: the text
    printed straight after it (the model reads a crop, which can hold the stop or comma printed after it as text:
    2019 Q5's "t > 0, find"). The export and the maths check both take formulas from here: the check judges what is
    drawn"""
    from converter.maths_model import choose, key_of
    from converter import repair
    t, how, expect = choose(src, pno, ph, style["size"])
    if how == "model":
        m = re.search(r"([.,])\s*$", t)
        if m and after.lstrip()[:1] == m.group(1):
            t = t[:m.start()].rstrip()
    run = {"tex": t, "_ph": {"w": R(ph["w"]), "h": R(ph["h"]), "d": R(ph["d"])},
           "_src": {"doc": src, "page": pno, "glyphs": ph["glyphs"], "drawings": ph["drawings"],
                    "box": [R(v) for v in ph["box"]], "y": R(ph["y"]), "size": R(ph["size"])}}
    if abs(ph["size"] - style["size"]) > SIZE_TOL:
        run["size"] = R(ph["size"])
    for k in ("ss", "num", "arrow", "digits", "letters"):
        if ph.get(k):
            run[k] = ph[k]
    run.update(repair.get(key_of(src, pno, ph), t) or {})   # (drawn at the height printed, where the look found it so)
    if expect and not turned:
        run.update(spacing.fit(t, expect, ph["size"], mathjax.own(run)))
    return run, how, expect


def _clean_runs(rs, src, pno, style, turned=False):
    out = []
    for i, r in enumerate(rs):
        if r.get("ph"):                                   # a formula (formula_run)
            after = rs[i + 1].get("s", "") if i + 1 < len(rs) else ""
            out.append(formula_run(src, pno, r["ph"], style, turned, after)[0])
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
    if "steps" in sl:
        obj["steps"] = sl["steps"]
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
    """an object (page coordinates) reaching past its region (a figure by its ink: its box has the drawing file's
    margin, drawings.PAD, round it)"""
    x1 = o.get("_x1", o["x"] + o.get("w", 0.0))
    out = OUT + (drawings.PAD if o["t"] == "group" and o.get("role") == "figure" else 0.0)
    return o["y"] < rect[1] - out or o["y"] + o["_h"] > rect[3] + out or o["x"] < rect[0] - out or x1 > rect[2] + out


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
            elif side == "ms" and o["t"] == "text" and (marks := _mark_slots(o, piece["key"])) and (
                    cell["box"][2] - cell["box"][0] <= MARKS_COL or (margin is not None and abs(o.get("_x1", 0) - margin) <= style["size"])):
                cell["children"] += marks
                continue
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


def _nest(objs):
    """a table printed inside another's cell (a scheme's results table in its answer: AH 2025 Q5 (c)) made that
    cell's child, placed in it: the cell holds it, its row growing with it when re-set -> the objects left"""
    tables = sorted((o for o in objs if o["t"] == "table"), key=lambda t: t["w"] * t["_h"])
    inner = set()
    for k, t in enumerate(tables):
        for u in tables[k + 1:]:
            cx = [u["x"] + sum(u["cols"][:c]) for c in range(len(u["cols"]) + 1)]
            cy = [u["y"] + sum(u["rows"][:r]) for r in range(len(u["rows"]) + 1)]
            cell = next((c for c in u["cells"] if cx[c["c"]] - 1 <= t["x"] and t["x"] + t["w"] <= cx[c["c"] + c.get("cs", 1)] + 1
                         and cy[c["r"]] - 1 <= t["y"] and t["y"] + t["_h"] <= cy[c["r"] + c.get("rs", 1)] + 1), None)
            if cell is not None:
                t["x"], t["y"] = R(t["x"] - cx[cell["c"]]), R(t["y"] - cy[cell["r"]])
                t["from"] = [t["x"], t["y"], R(t["x"] + t["w"]), R(t["y"] + t["_h"])]
                cell["children"].append(t)
                inner.add(id(t))
                break
    return [o for o in objs if id(o) not in inner]


def _number_slot(objs, qnum):
    """a marking region without a table of its own (a row cut at its (A), (B) sub-items, its rules the next region's:
    old 2007 scheme Q10 (a)(i)(A)): the question's number, its leftmost text, is the number slot, as in a table's first
    column"""
    texts = [o for o in objs if o["t"] == "text"]
    for k, o in enumerate(objs):
        if o["t"] == "text" and scheme.plain(o).rstrip(".") == str(qnum) and o["x"] <= min(t["x"] for t in texts) + 0.5:
            objs[k] = {"t": "slot", "k": "num", "x": o["x"], "y": o["y"], "_h": o["_h"], "_fill": o["paras"][0]["runs"][0]}


def _mark_slots(o, part):
    """a text that is only max marks, one to a line ("1" over "1": old AH Mathematics 2008 Q15 (c)'s marks for its two
    lines of working, set as one text) -> its marks slots, each at its line; or None"""
    rows = [""]
    for k, p in enumerate(o["paras"]):
        rows += [""] if k else []
        for r in p["runs"]:
            if "tex" in r:
                return None
            if r.get("br") or r.get("lb"):
                rows.append("")
            rows[-1] += r.get("s", "")
    rows = [s.strip() for s in rows]
    if not all(scheme.NUMBER.match(s) for s in rows):
        return None
    lns = o.get("_sec", {}).get("_lines") or []
    if len(lns) == len(rows):                             # (each at its printed line, as tall as one)
        ys = [o["y"] + ln["base"] - lns[0]["base"] for ln in lns]
        h = o["_h"] - (ys[-1] - o["y"])
    else:
        h = o["_h"] / len(rows)
        ys = [o["y"] + k * h for k in range(len(rows))]
    words = lambda k, y: [[w[0], w[1], R(w[2] - (y - o["y"])), w[3], 0] for w in o.get("_words", []) if w[4] == k]
    return [{"t": "slot", "k": "marks", "part": part, "x": o["x"], "y": R(y), "_h": h, "_fill": {"s": s},
             "_words": words(k, y)} for k, (y, s) in enumerate(zip(ys, rows))]   # (its line's printed words: a
                                                                                  # mark made text keeps them)


def _margin_marks(src, region, objs, part, style):
    """a marking row without a marks column in a table (old and revised schemes, set out without rules): the numbers
    standing at the scheme's inner margin are its marks"""
    edge = profile(src)["marks"].get(region["page"] % 2)
    if edge is None:
        return
    objs[:] = [s for o in objs for s in ((o["t"] == "text" and abs(o.get("_x1", 0) - edge) <= style["size"]
                                           and _mark_slots(o, part)) or [o])]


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
    text's own (rules that underline it, the circles of its circled numbers: sqa-font draws them), and in a scheme
    the table's own rules and their junctions -> (claimed, formulas', the text's, the scheme's rules)"""
    claimed = {i for o in objs if o["t"] == "table" for i in o.get("_draw", [])}
    texts = runs_mod.underline_rules(gs, ds) | {g["ring"] for g in gs if "ring" in g}
    formula_d = {i for s in secs for p in s["paras"] for r in p["runs"] if r.get("ph") for i in r["ph"]["drawings"]}
    claimed |= formula_d | texts
    ruled = (_table_rules(ds, rect, pages(src)[page]["w"]) | _junctions(ds)) - claimed if side == "ms" else set()
    return claimed | ruled, formula_d, texts, ruled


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


def _drawn_by(d, tables_now, near=1.5):
    """a rule (a drawing) that one of the tables' own rules draws: along one of its segments, within near pt"""
    if d["k"] not in ("h", "v"):
        return False
    x0, y0, x1, y1 = d["r"]
    for t in tables_now:
        cx = [t["x"] + sum(t["cols"][:c]) for c in range(len(t["cols"]) + 1)]
        cy = [t["y"] + sum(t["rows"][:r]) for r in range(len(t["rows"]) + 1)]
        rules = t.get("rules") or {"h": [[e, 0, len(t["cols"])] for e in range(len(cy))],
                                   "v": [[e, 0, len(t["rows"])] for e in range(len(cx))]}
        if d["k"] == "h" and any(abs((y0 + y1) / 2 - cy[e]) <= near and x0 >= cx[c0] - near and x1 <= cx[c1] + near
                                 for e, c0, c1 in rules["h"]):
            return True
        if d["k"] == "v" and any(abs((x0 + x1) / 2 - cx[e]) <= near and y0 >= cy[r0] - near and y1 <= cy[r1] + near
                                 for e, r0, r1 in rules["v"]):
            return True
    return False


_vrules = {}


def _crossing(src, page, rect, ds, tables_now):
    """the page's column rules running into a scheme's region from another part's (old AH 2010 scheme Q8's "Marks
    awarded for" rule, from (a) on into (b)): each region draws its own length of them (`ds`: the drawings the region
    holds, by their middles; furniture and what its tables draw left out) -> [(index, drawing)]"""
    from converter.furniture import furniture
    if (src, page) not in _vrules:                        # (a page's tall thin verticals, listed once: a page of
        thin = lambda r: r[2] - r[0] <= tables.THIN and r[3] - r[1] > 2 * OUT       # graph paper has thousands)
        _vrules[(src, page)] = [(i, d) for i, d in enumerate(pages(src)[page]["drawings"]) if d["k"] == "v" and thin(d["r"])]
    own, fu = {i for i, _ in ds}, furniture(src)[page]["drawings"]
    return [(i, d) for i, d in _vrules[(src, page)] if i not in own and i not in fu and rect[0] <= d["r"][0] <= rect[2]
            and min(d["r"][3], rect[3]) - max(d["r"][1], rect[1]) > OUT and not _drawn_by(d, tables_now)]


def _rule_shapes(ds, ids, rect=None):
    """the drawings of a scheme's rules (ids) as line shapes where printed, page coordinates, cut to the region (rect:
    a column's rule running on into the next part's region is drawn by that part too): a rule drawn as a thin box its
    centre line, as thick as the box; a stroked one at its own width; its colour where not black"""
    out = []
    for i, d in ds:
        if i not in ids or d["k"] not in ("h", "v"):
            continue
        x0, y0, x1, y1 = d["r"]
        if rect is not None:
            x0, x1 = (max(x0, rect[0]), min(x1, rect[2])) if d["k"] == "h" else (x0, x1)
            y0, y1 = (max(y0, rect[1]), min(y1, rect[3])) if d["k"] == "v" else (y0, y1)
            if x1 <= x0 and d["k"] == "h" or y1 <= y0 and d["k"] == "v":
                continue
        width = d["w"] if d.get("stroke") and d.get("w") else (y1 - y0 if d["k"] == "h" else x1 - x0)
        colour = d.get("stroke") if d.get("stroke") else d.get("fill")
        shape = {"t": "shape", "k": "line", "stroke": R(max(width, 0.25)), "_h": 0.0}
        if d["k"] == "h":
            shape.update({"x": R(x0), "y": R((y0 + y1) / 2), "w": R(x1 - x0), "h": 0.0})
        else:
            shape.update({"x": R((x0 + x1) / 2), "y": R(y0), "w": 0.0, "h": R(y1 - y0), "_h": R(y1 - y0)})
        if colour and colour.lower() not in ("#000000", "#000"):
            shape["color"] = colour
        if d.get("dash"):
            shape["dash"] = 1
        out.append(shape)
    return out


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
    for s in (_working_apart(secs, style) if side == "paper" else secs):
        o = _section_object(s, style, src)
        o["_sec"] = s
        by_region.setdefault(s["region"], []).append(o)
        raw.setdefault(s["region"], []).append(s)
    for sl in sls:
        by_region.setdefault(sl["region"], []).append(_slot_object(sl, src, style))
    source, objects, w, bottom, ruled_foot = [], [], None, 0.0, -1.0   # (ruled_foot: its tables' and lines' foot)
    drawn, space, spaces, ruled_space = [], 0.0, [], None
    texts_after = [any(not g["c"].isspace() for g in it[2]) for it in items]   # (which regions print text: a space
    for rno, region in enumerate(piece["regions"]):                              #  with more after it is in the piece)
        objs = by_region.get(rno, [])
        objs += _tables(side, src, piece, rno, items[rno], raw.get(rno, []), objs, style, qnum)
        if side == "ms" and not any(o["t"] == "table" for o in objs):
            _number_slot(objs, qnum)
        if side == "ms" and not any(o.get("k") == "marks" for o, _, _ in walk(objs)):
            _margin_marks(src, region, objs, piece["key"], style)
        page, rect, gs, ds = items[rno]
        claimed, formula_d, texts, ruled = _claims(side, src, page, rect, gs, ds, objs, raw.get(rno, []))
        printed = answers.runs(src, page, rect, gs, ds, claimed) if side == "paper" else []   # (ruled answer space:
        answer_d = {i for r in printed for i in r["d"]}                                       #  no figure's)
        claimed = claimed | answer_d
        if side == "ms":                                  # the scheme's rules its tables do not draw, where printed
            tables_now = [o for o in objs if o["t"] == "table"]
            objs += _rule_shapes(ds, {i for i in (ruled | {j for t in tables_now for j in t.get("_draw", [])}) - _junctions(ds)
                                      if not _drawn_by(dict(ds)[i], tables_now)}, rect)
            crossing = _crossing(src, page, rect, ds, tables_now)
            objs += _rule_shapes(crossing, {i for i, _ in crossing}, rect)
            end = max((o["y"] + o["_h"] for o in objs if o["t"] != "shape"), default=-math.inf)
            objs = [o for o in objs if not (o["t"] == "shape" and o["w"] == 0 and o["y"] >= end - 0.5)]
            # (column rules starting under all the region prints, or in a region printing nothing else: the next
            # question's, under its header, or a page's repeated header over nothing of the part: old AH 2008 scheme
            # Q7 (c))
        pics = [(i, p) for i, p in enumerate(pages(src)[page]["pictures"]) if centre_in(p["r"], rect, 1)] \
            if side == "paper" else _row_pictures(pages(src)[page]["pictures"], rect)
        keep = set()
        if mcq and side == "paper":                      # a multiple-choice question's option letters are no labels
            objs = options.split_letters(objs, style)
            keep = options.letter_ids(objs)
        objs, figs = figures.figures(objs, ds, pics, claimed, start=numbering.n, keep=keep,
                                     glyphs=_drawn_text(src, page, rect) if side == "paper" else ())
        tables_d = {i for o in objs if o["t"] == "table" for i in o.get("_draw", [])}
        figure_d = [i for f in figs for i in f["_draw"]]
        drawn.append(_drawn_record(page, ds, [tables_d | ruled | answer_d, formula_d, texts - tables_d - formula_d,
                                              set(figure_d)], figure_d))
        _figure_files(figs, ds, tables_d | ruled, src, page, numbering)
        objs = _nest(objs)
        for o, _, _ in walk(objs):
            for key in ("_sec", "_x1", "_lines", "_wide", "_page_box", "_draw"):
                if not (o["t"] == "group" and key == "_draw"):
                    o.pop(key, None)
        for o in objs:                                 # what reaches past the region: its crop cuts it (the structure
            if _outside(o, rect) and not (side == "ms" and o["t"] in ("table", "shape")):   # check reports it; a scheme's
                o["_out"] = True                                                            # grid and lines are its own
        if side == "paper":
            _marks_up(objs)
        lowest = max((o["y"] + o["_h"] for o in objs), default=rect[1])
        found = _answer_spaces(objs, printed, answers.notes(src, page, rect), rect, any(texts_after[rno + 1:]),
                               style["size"]) if side == "paper" else []
        end_mid = next((f for f in found if f["at_end"]), None)
        ruled = next((f for f in found if f["trailing"]), None)
        if not end_mid and not (ruled_space and not objs):  # (the blank under it: the part's answer space; ruled,
            space += max(0.0, (ruled["end"] if ruled else rect[3]) - lowest)   #  to its last line, the page's blank
                                                            #  under that no answer space, nor a next page's sliver)
        fx, fy, fw = _frame(side, src, region, objs)
        dy = 0.0 if rno == 0 else R(bottom + style["ps"] + style["lf"] * style["size"] - style["size"])
        if rno and side == "ms" and abs(ruled_foot - bottom) < 1 and any(
                o["t"] in ("table", "shape") and abs(o["y"] - fy) < 1 for o in objs):
            dy = R(bottom)                                  # (a scheme's row run on over a page: its table's rule
                                                            #  there one with the last page's, no gap between, Higher
                                                            #  Graphic Communication 2017 Q4 (a))
        for f in found:                                     # (in the frame: a space inside the piece, or how the
            if f["trailing"]:                               #  part's own answer space is ruled)
                ruled_space = ruled_space or answers.style(f["run"], lowest, f["end"] - lowest, fx)
            else:
                spaces.append({"y": R(f["y"] - fy + dy), "h": R(f["h"]),
                               **({"note": R(f["note"] - fy + dy)} if f.get("note") is not None else {}),
                               **(answers.style(f["run"], f["y"], f["h"], fx) if f["run"] else {"k": "blank"})})
        w = fw if w is None else w
        source.append({"doc": src, "page": region["page"], "rect": [R(v) for v in region["rect"]], "dy": dy,
                       "at": [R(fx), R(fy)]})
        for o in sorted(objs, key=lambda o: (o["y"], o["x"])):
            o["x"], o["y"] = R(o["x"] - fx), R(o["y"] - fy + dy)
            o["from"] = [o["x"], o["y"], R(o["x"] + o.get("w", 0.0)), R(o["y"] + o["_h"])]
            if o["t"] == "text":
                o["w"] = R(o["w"])
            bottom = max(bottom, o["y"] + o["_h"] + o.get("_reach", (0.0, 0.0))[1])
            if o["t"] in ("table", "shape"):
                ruled_foot = max(ruled_foot, o["y"] + o["_h"])
            objects.append(o)
        if end_mid:                                         # (the next region's text below the space)
            bottom = max(bottom, end_mid["y"] - fy + dy + end_mid["h"])
    return {"w": R(w or 0.0), "h": R(bottom), "source": source, "objects": objects, "_drawn": drawn, "_space": R(space),
            **({"_space_style": ruled_space} if ruled_space else {}), **({"spaces": spaces} if spaces else {})}


def _answer_spaces(objs, printed, notes, rect, more, gap):
    """a region's answer spaces (page coordinates): each run of answer lines or empty box (answers.runs) and the blank
    under a working note ("Space for working", a text; the sciences' "Space for working and answer", furniture:
    answers.notes), with what is above and below it: the part's own space when nothing follows it in the piece
    (`trailing`: the blank under the content, how it is ruled), else a space inside the piece, from `gap` under the
    content above (or from its note, `note`: the note's top, drawn with the space) to the content below (`at_end`: to
    the region's foot, text following in the next region), where nothing stands beside it; a ruled or boxed space ends
    answers.TAIL under its last line or its box (the page's blank under that is no answer space)
    -> [{"run" (None: blank working space), "y", "h", "note"?, "end", "trailing", "at_end"}]"""
    ends = lambda o: o["y"] + o["_h"]
    text = lambda o: " ".join("".join(r.get("s", "") for r in p["runs"]) for p in o["paras"])
    marks = [dict(r) for r in printed]
    for o in objs:
        if o["t"] == "text" and answers.WORKING.search(text(o)):
            alone = answers.WORKING.match(text(o).strip()) is not None   # (the note a text of its own: _working_apart)
            marks.append({"k": "blank", "top": ends(o), "bottom": ends(o), "note": o["y"] if alone else None})
    marks += [{"k": "blank", "top": n["bottom"], "bottom": n["bottom"]} for n in notes]
    out = []
    for r in sorted(marks, key=lambda r: r["top"]):
        above = max((ends(o) for o in objs if ends(o) <= r["top"] + 1), default=rect[1])
        below = min((o["y"] for o in objs if o["y"] >= r["bottom"] - 1), default=None)
        run = r if r["k"] != "blank" else None
        end = r["bottom"] + min(max(0.0, rect[3] - r["bottom"]), answers.TAIL) if run else rect[3]
        if below is None and not more:
            if run:
                out.append({"run": run, "end": end, "trailing": True, "at_end": False})
            continue
        foot = end if below is None else below
        if not run and foot - above < WORKING_MIN or \
                any(o["y"] < foot - 1 and ends(o) > above + 1 for o in objs):
            continue                                      # (too little blank, or something beside it: no space)
        lead = 0.0 if r.get("note") is not None else min(gap, (foot - above) / 2)   # (a gap kept over it, as between
        out.append({"run": run, "y": above + lead, "h": foot - above - lead,     #  paragraphs, where it is closed)
                    "note": r.get("note"), "trailing": False, "at_end": below is None})
    return out


def _row_pictures(pictures, rect):
    """a scheme region's pictures, each cut to the region: a picture printed in a cell merged across two rows (Higher
    Graphic Communication 2016 Q1 (f)(i) and (ii)'s knob, drawn over both) is each row's part of it, so the rows,
    stacked, show it whole as printed"""
    out = []
    for i, p in enumerate(pictures):
        x0, y0, x1, y1 = p["r"]
        top, foot = max(y0, rect[1]), min(y1, rect[3])
        if (top, foot) == (y0, y1):                     # (within the region's height: by its centre, as on the
            if centre_in(p["r"], rect, 1):              #  paper; however small, old AH Chemistry 2010 Q8's ⇌ drawn
                out.append((i, p))                      #  in strips 0.3 pt tall)
        elif x1 > rect[0] and x0 < rect[2] and foot - top > ROW_PICTURE:
            out.append((i, {**p, "r": [x0, top, x1, foot]}))
    return out


ROW_PICTURE = 3.0    # pt: a picture across a scheme region's edge reaching less far than this into it is the next row's


def _drawn_text(src, page, rect):
    """the region's drawn text (furniture's "drawn text"), each glyph's box"""
    from converter.furniture import furniture
    marked = furniture(src)[page]["glyphs"]
    return [g["bb"] for g in pages(src)[page]["glyphs"] if marked.get(g["n"]) == "drawn text"
            and centre_in(g["bb"], rect, 1)]


def _marks_up(objs):
    """a region's mark printed at the foot of its part's answer space, blank between it and the part's last content
    (old and Revised Higher Chemistry; Higher Physics 2015 P2 Q11 (c)(iii)), set beside that content's last line, as
    the papers print it elsewhere: the blank under it is the part's answer space, not its content"""
    marks = [o for o in objs if o["t"] == "slot" and o.get("k") == "marks"]
    content = [o for o in objs if not (o["t"] == "slot" and o.get("k") == "marks")]
    if len(marks) != 1 or not content:
        return
    s, end = marks[0], max(o["y"] + o["_h"] for o in content)
    if s["y"] - end > MARK_FOOT:
        s["y"] = R(end - s["_h"])


MARK_FOOT = 20.0     # pt: a mark this far under everything else in its region was printed at the foot of its space


def _working_apart(secs, style):
    """a "Space for working" note printed as its text's last paragraph (Higher Computing Science 2019 Q4, 2022 Q2:
    "… 8 bits for the exponent." / "Space for working") set apart as a text of its own, to go with the space under it
    (_answer_spaces)"""
    out = []
    for s in secs:
        paras = s.get("paras") or []
        last = "".join(r.get("s", "") for r in paras[-1]["runs"]).strip() if paras else ""
        n = 1 + sum(1 for r in paras[-1]["runs"] if r.get("lb") or r.get("br")) if paras else 0
        if len(paras) < 2 or "rot" in s or not answers.WORKING.match(last) or n >= len(s.get("_lines", [])):
            out.append(s)
            continue
        lines, first = s["_lines"], s["_lines"][-n]
        out.append({**s, "paras": paras[:-1], "_lines": lines[:-n]})
        out.append({**s, "paras": paras[-1:], "_lines": lines[-n:], "_x": first["x0"], "_model": first["base"],
                    "x": round(first["x0"], 2), "y": round(first["base"] - layout.first(first["runs"], style), 2),
                    "w": round(max(ln["x1"] for ln in lines[-n:]) - first["x0"], 2)})
    return out


WORKING_MIN = 20.0   # pt: a working note leaves this much blank at least for it to be a space


HEAD_GAP = 3.0       # pt: a scheme's header row ends this close above its first row's region, or anywhere above it
HEAD_JOIN = 4.0      # pt: a header's drawings this close one under another are one header (old AH 2010 scheme's rule
                     # 3.5 pt under its "Marks awarded for" column rule)


def _head(sp, style):
    """the header row printed over the question's first marking piece, as a frame of its own from its left rule:
    its shading as rects, its rules as lines, its titles as texts. Its band: furniture's header drawings nearest
    above the piece's first region, grown to the rules and shading overlapping them (a cell's shading reaches past
    the header's text rows) -> the frame, or None (a scheme printing none: old AH Mathematics)"""
    from converter.furniture import furniture
    from converter.sections import _line_records, _build
    first = sp["ms_pieces"][0]["regions"][0]
    src, page, top = sp["ms"], first["page"], first["rect"][1]
    pg, fu = pages(src)[page], furniture(src)[page]
    marked = sorted((d["r"] for i, d in enumerate(pg["drawings"]) if fu["drawings"].get(i) == "header"
                     and d["r"][1] < top + HEAD_GAP), key=lambda r: r[1])
    if not marked:
        return None
    bands = []                                            # (the header rows' drawings, clustered top to bottom: a
    for r in marked:                                      # rule set a little under its titles' column rules joins them)
        if bands and r[1] <= bands[-1][3] + HEAD_JOIN:
            b = bands[-1]
            bands[-1] = [min(b[0], r[0]), b[1], max(b[2], r[2]), max(b[3], r[3])]
        else:
            bands.append(list(r))
    band = max(bands, key=lambda b: b[3])
    ruled = lambda d: d["k"] in ("h", "v") or (d["k"] == "shape" and d.get("fill") and d["fill"].lower() not in ("#ffffff", "#fff"))
    grown = True
    while grown:                                          # (the rules and shading it overlaps, within its width)
        grown = False
        for d in pg["drawings"]:
            r = d["r"]
            if ruled(d) and r[0] >= band[0] - 1 and r[2] <= band[2] + 1 and r[1] < band[3] - 0.5 and r[3] > band[1] + 0.5 \
                    and r[3] <= top + HEAD_GAP and (r[1] < band[1] or r[3] > band[3]):
                band = [band[0], min(band[1], r[1]), band[2], max(band[3], r[3])]
                grown = True
    within = lambda r: r[0] >= band[0] - 1 and r[2] <= band[2] + 1 and r[1] >= band[1] - 0.5 and r[3] <= band[3] + 0.5
    ds = [(i, d) for i, d in enumerate(pg["drawings"]) if ruled(d) and within(d["r"])]
    gs = [g for g in pg["glyphs"] if centre_in(g["bb"], band) and not g["c"].isspace()]
    fx = min((d["r"][0] for _, d in ds if d["k"] == "v"), default=band[0])
    fy = band[1]
    objs = [{"t": "shape", "k": "rect", "x": R(d["r"][0]), "y": R(d["r"][1]), "w": R(d["r"][2] - d["r"][0]),
             "h": R(d["r"][3] - d["r"][1]), "fill": d["fill"]} for _, d in ds if d["k"] == "shape"]
    objs += _rule_shapes(ds, {i for i, d in ds if d["k"] in ("h", "v")})
    for sec in _build(_line_records(src, page, band, gs, ds), ds, style, None):
        o = _section_object(sec, style, src)                  # (its printed words kept: the re-setting measures them)
        objs.append({k: v for k, v in o.items() if not k.startswith("_") or k in ("_h", "_words")})
    for o in objs:                                        # (each with its printed box, as a piece's objects)
        o["x"], o["y"] = R(o["x"] - fx), R(o["y"] - fy)
        o["from"] = [o["x"], o["y"], R(o["x"] + o.get("w", 0.0)), R(o["y"] + o.pop("_h", o.get("h", 0.0)))]
    return {"w": R(band[2] - fx), "h": R(band[3] - fy), "objects": objs,
            "source": [{"doc": src, "page": page, "rect": [R(v) for v in band], "dy": 0.0, "at": [R(fx), R(fy)]}]}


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
        fills = [o["_fill"] for p in out[key].values() for o, _, _ in walk(p["objects"]) if o["t"] == "slot" and o["k"] == "label"]
        if side == "ms" and fills:                        # (a scheme's labels as printed: bold in the old physics
            most = lambda f: 2 * sum(1 for x in fills if f(x)) > len(fills)          # schemes, bare in the revised
            look = {k: 1 for k, f in (("b", lambda x: x.get("b")), ("bare", lambda x: "(" not in x.get("s", ""))) if most(f)}
            if look:                                      # ones' columns, "e" | "ii"; a paper's take the modern look)
                out["ms_style"]["label"] = look
        nums = [o["_fill"] for p in out[key].values() for o, _, _ in walk(p["objects"]) if o["t"] == "slot" and o["k"] == "num"]
        if side == "ms" and nums:                         # (its number as printed: without a stop, AH 2017's "12";
            look = {**({"bare": 1} if not any(f.get("s", "").endswith(".") for f in nums) else {}),   # regular, old
                    **({"b": 0} if not any(f.get("b") for f in nums) else {})}                         # 2007's "28.")
            if look:
                out["ms_style"]["num"] = look
    head = _head(sp, style_of(sp["ms"])) if sp["ms_pieces"] else None
    first = next((out["ms"][p["key"]] for p in sp["ms_pieces"] if p["key"] in out["ms"]), None)
    if head is not None and first is not None and abs(head["source"][0]["at"][0] - first["source"][0]["at"][0]) > 0.01:
        dx = R(head["source"][0]["at"][0] - first["source"][0]["at"][0])   # (on the pieces' origin: their leftmost
        for o in head["objects"]:                                          # rule, which the header may not print)
            o["x"] = R(o["x"] + dx)
            o["from"] = [R(o["from"][0] + dx), o["from"][1], R(o["from"][2] + dx), o["from"][3]]
        head["source"][0]["at"][0] = first["source"][0]["at"][0]
        head["w"] = R(head["w"] + dx)
    _edges_aligned([*out["ms"].values(), *([head] if head is not None else [])])
    for frame in [*out["pieces"].values(), *out["ms"].values(), *([head] if head is not None else [])]:
        for o, ox, oy in walk(frame["objects"]):           # each object's printed box in its frame, while each has its
            f = o.get("from") or [o["x"], o["y"], o["x"] + o.get("w", 0.0), o["y"] + o.get("_h", o.get("h", 0.0))]
            o["_at"] = [R(ox + o["x"]), R(oy + o["y"]), R(ox + o["x"] + f[2] - f[0]), R(oy + o["y"] + f[3] - f[1])]
    n = 0                                                  # height (the comparison finds it there: re-setting moves it)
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
    if head is not None:
        number(head["objects"])
    scheme.schemes(out, head, {p["label"]: p["marks"] for p in entry.get("parts", []) if p.get("marks")})
    return re_set(out) if resetting else out


def _edges_aligned(frames):
    """a scheme's tables, and its header's and loose rules, set on one left edge, its first row table's, and one right
    edge, the widest of those near the first's, where within EDGE_SNAP of them: Word indents a scheme's tables a point
    or two apart (AH Design and Manufacture's band tables under their rows, 1.3 pt in and 2 pt short; a page's table
    narrower than the last's), which on screen reads as a step in the rule. A table moves whole and its last column
    takes up the right edge; a rule moves to the edge, a rule along it keeps its other end"""
    tables = [o for f in frames for o in f["objects"] if o["t"] == "table"]
    if not tables:
        return
    near = lambda a, b: a != b and abs(a - b) <= EDGE_SNAP
    left = tables[0]["x"]                                 # (the right edge the widest near the first's: a table only
    right = R(tables[0]["x"] + sum(tables[0]["cols"]))    #  grows to it, its text never crowded)
    right = max([right] + [R(t["x"] + sum(t["cols"])) for t in tables if abs(t["x"] + sum(t["cols"]) - right) <= EDGE_SNAP])
    for f in frames:
        for o in f["objects"]:
            if o["t"] == "table":
                if near(o["x"], left):
                    dx = left - o["x"]
                    o["x"] = left
                    if o.get("from"):
                        o["from"] = [R(o["from"][0] + dx), o["from"][1], R(o["from"][2] + dx), o["from"][3]]
                end = o["x"] + sum(o["cols"])
                if near(R(end), right):
                    o["cols"][-1] = R(o["cols"][-1] + right - end)
                    if o.get("from"):
                        o["from"][2] = R(o["from"][0] + sum(o["cols"]))
            elif o["t"] == "shape" and o.get("k") in ("line", "rect"):
                w = o.get("w", 0.0)
                if w <= RULE_W:                            # (an upright rule, drawn as a line or a thin box)
                    for edge in (left, right):
                        if near(o["x"], edge) or near(R(o["x"] + w), edge):
                            o["x"] = R(edge - (w if near(R(o["x"] + w), edge) and not near(o["x"], edge) else 0.0))
                            break
                else:                                       # (a rule or a shading along the edge: its ends on them)
                    x1 = R(o["x"] + w)
                    if near(o["x"], left):
                        o["x"], o["w"] = left, R(x1 - left)
                    if near(R(o["x"] + o["w"]), right):
                        o["w"] = R(right - o["x"])
                if o.get("from"):
                    o["from"] = [o["x"], o["from"][1], R(o["x"] + o.get("w", 0.0)), o["from"][3]]


RULE_W = 1.5         # pt: a box no wider than this is an upright rule
EDGE_SNAP = 10.0     # pt: a scheme's table or rule edge this near its first row table's is set on it (a page's table
                     # 4.2 pt narrower than the last's, its band table 3.3 pt more: AH Design and Manufacture 2022
                     # Q1 (c), 8.7 pt in all)


def re_set(q):
    """the question re-set (reset.py), in place: the documents not in Trebuchet 2010; then each frame widened to hold
    what is printed left of its origin (`x0`): a question piece's number edge, a scheme's leftmost rule (old AH 2010
    scheme Q8's working, left of its "Marks awarded for" column)"""
    q["_reset"] = {side: reset.reset(q, side) for side in ("paper", "ms")}
    for piece in [*q["pieces"].values(), *q["ms"].values(), *([q["ms_head"]] if q.get("ms_head") else [])]:
        x0 = min((o["x"] for o in piece["objects"]), default=0.0)
        if x0 < -X0_MIN:
            piece["x0"] = float(math.floor(x0))           # (whole points: the frame's origin stays on the pixel grid)
    return q


X0_MIN = 0.1         # pt: a piece's frame reaches left of its number edge (x0) only for content further left than this


def objects(piece):
    """every object of a piece (a question's or its scheme's) with its offset from its frame"""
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
