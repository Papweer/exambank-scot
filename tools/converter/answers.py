"""Answer space a question paper prints rather than leaves blank (docs/converter.md, "Answer space"): ruled lines to
write on and empty boxes, found among a region's drawings, so that they are a part's answer space (how tall, how
ruled) rather than its content; and the blank working space under a "Space for working" note.

  runs(src, page, rect, gs, ds, taken) -> [{"k": "lines" | "box", "d": {drawing indices}, "top", "bottom", "x0", "x1",
      "ys": [each line's y] (lines)}] in reading order: a run of answer lines (blank rules reaching the writing area's
      right edge, one under another), or an empty box as wide
  style(run, top, h, fx) -> how a space is drawn, from its top (pt), its height and its frame's x origin: {"k":
      "lines", "first", "pitch", "x0", "x1"} or {"k": "box", "top", "pad", "x0", "x1"}
  WORKING: a note the working space under it is answer space ("Space for working": Higher Computing Science's
      floating-point questions, the answer's template under it)
  notes(src, page, rect) -> [{"top", "bottom"}]: the sciences' "Space for working and answer" notes in the region
      (page furniture, furniture.WORKING_NOTE), top down: the blank under one is answer space

Computing Science's papers rule their answer space (lines 27.35 pt apart, a box for a design or code: course.json
"answer_space": "ruled"), where the sciences leave it blank; whatever a paper writes on a line ("Mantissa ____",
"Change 1 ____") or puts in a box (a CSS rule to complete) is its content.
"""
import functools, re
from common import CONFIG

LINE_W = 1.0       # pt: an answer line is a rule no thicker
EDGE = 0.75        # of the page's width: an answer line or box reaches this far right (the writing area's edge, the
                   # MARKS column beyond: 498.9 pt of 595; AH 2016's 470.3)
MIN_LINE = 100.0   # pt long at least
STEP = 40.0        # pt: one run's lines are no further apart
ON = 9.0           # pt: a glyph's foot this close above a line is written on it; one on a line's baseline left of it,
LABEL = 150.0      # this far, labels it ("Mantissa ____": a template)
MIN_BOX = (150.0, 20.0)   # pt: an answer box is at least this wide and tall
PITCH = 27.35      # pt: the papers' answer lines, where a run has one line only
TAIL = 24.85       # pt: a ruled or boxed space ends this far under its last line or its box at most (the papers' gap
                   # from a part's text to its first line; the page's blank under it is no answer space)
WORKING = re.compile(r"(?:^|\.\s+)space for working\.?\s*$", re.I)   # (alone, or a text's last line: Higher 2019 Q4's
                                                                           #  "… for the exponent. Space for working")


def _near(a, b, tol=2.0):
    return abs(a - b) <= tol


def _black(d):
    """drawn in black (InDesign's rich black included): a picture's grey rules are no answer lines"""
    c = d.get("stroke") or d.get("fill") or "#000000"     # (a rule drawn as a thin filled box: its fill)
    return all(int(c[k:k + 2], 16) <= 0x40 for k in (1, 3, 5)) if isinstance(c, str) and len(c) == 7 else True


def _framed(r, ds, pics, own):
    """inside another drawing's box or a picture's (a mock web page's frame): part of a figure"""
    return any(k not in own and d["k"] == "shape" and d["r"][0] <= r[0] + 1 and d["r"][2] >= r[2] - 1
               and d["r"][1] < r[1] - 1 and d["r"][3] > r[3] + 1 for k, d in ds) \
        or any(p["r"][0] <= r[0] + 1 and p["r"][2] >= r[2] - 1 and p["r"][1] < r[1] and p["r"][3] > r[3] for p in pics)


def _empty(x0, y0, x1, y1, gs, ds, own):
    """nothing printed or drawn inside the box but its own rules"""
    inside = lambda r: x0 + 1 < (r[0] + r[2]) / 2 < x1 - 1 and y0 + 1 < (r[1] + r[3]) / 2 < y1 - 1
    return not any(inside(g["bb"]) for g in gs) and not any(inside(d["r"]) for k, d in ds if k not in own)


def _boxes(hs, vs, shapes, gs, ds, W):
    """empty boxes: a stroked rectangle (AH 2016), or four rules, two of the lines as wide one over the other, joined
    at both ends (the current papers)"""
    out = []
    for i, d in shapes:
        x0, y0, x1, y1 = d["r"]
        if x1 - x0 >= MIN_BOX[0] and y1 - y0 >= MIN_BOX[1] and x1 >= EDGE * W and _empty(x0, y0, x1, y1, gs, ds, {i}):
            out.append({"k": "box", "d": {i}, "top": y0, "bottom": y1, "x0": x0, "x1": x1})
    for i, (ti, t) in enumerate(hs):
        for bi, b in hs[i + 1:]:
            x0, y0, x1, y1 = t["r"][0], t["r"][1], t["r"][2], b["r"][1]
            if not (_near(b["r"][0], x0) and _near(b["r"][2], x1)) or y1 - y0 < MIN_BOX[1] or x1 - x0 < MIN_BOX[0] \
                    or x1 < EDGE * W:
                continue
            side = lambda x: next((vi for vi, v in vs if _near(v["r"][0], x, 2.5) and v["r"][1] <= y0 + 2.5
                                   and v["r"][3] >= y1 - 2.5), None)
            left, right = side(x0), side(x1)
            if left is None or right is None:
                continue
            if not _empty(x0, y0, x1, y1, gs, ds, {ti, bi, left, right}):
                continue                                  # (something in it: a template to complete, not a space)
            out.append({"k": "box", "d": {ti, bi, left, right}, "top": y0, "bottom": y1, "x0": x0, "x1": x1})
            break
    return out


def runs(src, page, rect, gs, ds, taken):
    """the region's printed answer space, in reading order (module docstring); none in a course whose papers leave it
    blank (course.json "answer_space": "ruled" where they rule it: a science's diagrams have long black lines too, an
    energy level's)"""
    if CONFIG.get("answer_space") != "ruled":
        return []
    from converter.page import pages
    W, pics = pages(src)[page]["w"], pages(src)[page]["pictures"]
    inside = lambda r: rect[1] - 1 <= (r[1] + r[3]) / 2 <= rect[3] + 1
    hs = sorted([(i, d) for i, d in ds if i not in taken and d["k"] == "h" and (d.get("w") or 0) <= LINE_W and _black(d)
                 and abs(d["r"][3] - d["r"][1]) < 0.6 and inside(d["r"])], key=lambda t: t[1]["r"][1])
    vs = [(i, d) for i, d in ds if i not in taken and d["k"] == "v" and (d.get("w") or 0) <= LINE_W and inside(d["r"])]
    shapes = [(i, d) for i, d in ds if i not in taken and d["k"] == "shape" and d.get("stroke") and not d.get("fill")
              and [it[0] for it in d.get("items", [])] == ["re"] and (d.get("w") or 0) <= LINE_W and _black(d) and inside(d["r"])]
    printed = [g for g in gs if not g["c"].isspace()]
    boxes = [b for b in _boxes(hs, vs, shapes, printed, ds, W) if not _framed([b["x0"], b["top"], b["x1"], b["bottom"]], ds, pics, b["d"])]
    in_box = {i for b in boxes for i in b["d"]}
    lines = []
    for i, d in hs:
        x0, y, x1 = d["r"][0], d["r"][1], d["r"][2]
        if i in in_box or x1 < EDGE * W or x1 - x0 < MIN_LINE or _framed(d["r"], ds, pics, {i}):
            continue
        if any(x0 - 1 <= (g["bb"][0] + g["bb"][2]) / 2 <= x1 + 1 and y - ON <= g["bb"][3] <= y + 2 for g in printed):
            continue                                      # (written on: a value, a filled line)
        if any(abs(g["bb"][3] - y) <= ON and x0 - LABEL <= g["bb"][2] <= x0 + 2 for g in printed):
            continue                                      # (labelled: "Mantissa ____", a template)
        if any((_near(v["r"][0], x0, 2.5) or _near(v["r"][0], x1, 2.5)) and v["r"][1] - 2.5 <= y <= v["r"][3] + 2.5
               for _, v in vs):
            continue                                      # (a table's or a box's rule)
        lines.append((i, d))
    out = []
    for i, d in lines:
        last = out[-1] if out and out[-1]["k"] == "lines" else None
        if last and _near(last["x0"], d["r"][0], 3) and _near(last["x1"], d["r"][2], 3) and d["r"][1] - last["ys"][-1] <= STEP:
            last["d"].add(i); last["ys"].append(d["r"][1]); last["bottom"] = d["r"][1]
        else:
            out.append({"k": "lines", "d": {i}, "top": d["r"][1], "bottom": d["r"][1], "x0": d["r"][0], "x1": d["r"][2],
                        "ys": [d["r"][1]]})
    return sorted(out + boxes, key=lambda r: r["top"])


def style(run, top, h, fx):
    """how a space is drawn, measured from its top (page y; h tall) and its frame's x origin fx: a box from `top` to
    `pad` above the space's foot, lines from `first` every `pitch` (as many as its height holds)"""
    x = {"x0": round(run["x0"] - fx, 2), "x1": round(run["x1"] - fx, 2)}
    if run["k"] == "box":
        return {"k": "box", "top": round(run["top"] - top, 2), "pad": round(max(0.0, top + h - run["bottom"]), 2), **x}
    ys = run["ys"]
    pitch = (ys[-1] - ys[0]) / (len(ys) - 1) if len(ys) > 1 else PITCH
    return {"k": "lines", "first": round(ys[0] - top, 2), "pitch": round(pitch, 2), **x}


def notes(src, page, rect):
    """the region's "Space for working and answer" notes, each a row's box, top down (module docstring)"""
    return [n for n in _page_notes(src, page) if rect[0] - 1 <= (n["x0"] + n["x1"]) / 2 <= rect[2] + 1
            and rect[1] - 1 <= (n["top"] + n["bottom"]) / 2 <= rect[3] + 1]


@functools.lru_cache(maxsize=64)
def _page_notes(src, page):
    """a page's working notes, once (a region's are among them)"""
    from converter.furniture import furniture
    from converter.page import pages
    from converter import lines
    marked = furniture(src)[page]["glyphs"]
    gs = [g for g in pages(src)[page]["glyphs"] if marked.get(g["n"]) == "working note" and not g["c"].isspace()]
    return sorted(({"top": min(g["bb"][1] for g in row), "bottom": max(g["bb"][3] for g in row),
                    "x0": min(g["bb"][0] for g in row), "x1": max(g["bb"][2] for g in row)} for row in lines.rows(gs)),
                  key=lambda n: n["top"])
