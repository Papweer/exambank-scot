"""Lines -> text sections (docs/converter_plan.md, stage 8; editor_plan.md "Text sections").

  piece_items(spec, side, piece) -> per region: (page, glyphs, drawings) of the piece, furniture and slots left out
  sections(spec) -> {"paper" | "ms": {piece key: [section]}}

A line joins the paragraph above when it starts at its left edge, sits at the predicted step below (layout.step: lf x
the largest size on it) and neither has anything beside it; the predicted paragraph step (plus ps) starts a new
paragraph in the same section; any other gap, an object in between, or a line with something beside it ends the
section. A break is soft when the next line's first word would not have fitted before the column's right edge, hard
when it would, hard when unsure (no known edge). A paragraph whose lines (all but its last) end at the edge with
stretched spaces is justified.

Milestone 2 keeps sections in page coordinates (x, y of the section's box on its page; `page`); assembly moves them
into the piece's frame. Each section keeps `_lines` (its chunks' glyphs and measured positions) for the checks.
"""
import bisect, math, re, statistics
from converter import lines, layout
from converter.page import pages
from converter.furniture import furniture, slots
from converter.profile import profile, text as text_profile
from converter.faces import family
from converter.maths import formulas
from converter.runs import runs as make_runs, UNDER_MIN

STEP_TOL = 0.4          # pt: a line sits at the predicted baseline within this (the layout check allows 0.5)
SPECIAL_SPACES = {"\u2006": 1 / 6, "\u2009": 1 / 8, "\u200a": 1 / 24}
# InDesign's fixed spaces narrower than a word space (em), when sqa-font has them at that width: a gap that narrow is
# one of them (a word space only ever stretches; wider fixed spaces cannot be told from stretched word spaces)
EDGE_TOL = 0.6          # pt: a justified line ends at the edge within this
NEAR_EDGE = 4.0         # em: a section whose longest line ends this close to the column's edge was set to it


def _centre_in(b, rect, pad=0.0):
    cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    return rect[0] - pad <= cx <= rect[2] + pad and rect[1] - pad <= cy <= rect[3] + pad


MARKLIKE = re.compile(r"^\(?[0-9½¼¾]{1,3}\)?[•●+]?$")   # a mark beside a line ("1", "½", "(2)"): the line still stands
                                                          # alone in its column (a scheme's paragraph continues past it)


_by_y = {}


def _page_by_y(src, page):
    """a page's glyphs and drawings by the height of their centres: ([centre y], [(centre y, index, item)]) each, made
    once a process (a region takes the items in its band, not every item of the page)"""
    if (src, page) not in _by_y:
        pg = pages(src)[page]
        out = []
        for items, box in ((pg["glyphs"], "bb"), (pg["drawings"], "r")):
            placed = sorted((((it[box][1] + it[box][3]) / 2, k, it) for k, it in enumerate(items)), key=lambda t: (t[0], t[1]))
            out.append(([t[0] for t in placed], placed))
        _by_y[(src, page)] = out
    return _by_y[(src, page)]


def _band(index, rect, pad):
    """the items whose centres can lie in rect (grown by pad), in page order: (index, item)"""
    ys, placed = index
    lo, hi = bisect.bisect_left(ys, rect[1] - pad - 1e-6), bisect.bisect_right(ys, rect[3] + pad + 1e-6)
    return sorted(((k, it) for _, k, it in placed[lo:hi]), key=lambda t: t[0])


_items = [None, {}]   # (the spec, {(side, piece key): items}): asked for by sections() and assembly, made once


def piece_items(spec, side, piece):
    """a piece's material, region by region: [(page, rect, glyphs, drawings as (index, drawing))], the furniture and
    slots left out"""
    if _items[0] is not spec:
        _items[:] = [spec, {}]
    key = (side, piece["key"])
    if key not in _items[1]:
        _items[1][key] = _piece_items(spec, side, piece)
    return _items[1][key]


def _piece_items(spec, side, piece):
    src = spec["paper"] if side == "paper" else spec["ms"]
    fu = furniture(src)
    sl = {(s["page"], n) for s in slots(spec) if s["doc"] == src for n in s["glyphs"]}
    out = []
    for r in piece["regions"]:
        f = fu[r["page"]]
        by_glyph, by_drawing = _page_by_y(src, r["page"])
        gs = [g for _, g in _band(by_glyph, r["rect"], 1.5) if _centre_in(g["bb"], r["rect"], 1.5) and g["n"] not in f["glyphs"]
              and (r["page"], g["n"]) not in sl and not (g["c"].isspace() and not _centre_in(g["bb"], r["rect"]))]
        ds = [(i, d) for i, d in _band(by_drawing, r["rect"], 1.5) if _centre_in(d["r"], r["rect"], 1.5) and i not in f["drawings"]]
        out.append((r["page"], r["rect"], gs, ds))
    return out


def style_of(src):
    prof, tp = profile(src), text_profile(src)
    return {"size": prof["body"]["size"] or 11.0, "lf": tp["lf"], "ps": tp["ps"],
            "sup": {"size": tp["sup"]["size"] or 0.67, "up": tp["sup"]["up"] or 0.4},
            "sub": {"size": tp["sub"]["size"] or 0.67, "down": tp["sub"]["down"] or 0.25}, "space": tp["space"]}


def own_of(src):
    """the document's own measures, for the layout check"""
    prof, tp = profile(src), text_profile(src)
    return {"sqa": prof["body"]["font"] == "Trebuchet2010", "space": tp["space"], "kern": tp["kern"]}


def _line_records(src, page, rect, gs, ds):
    prof, tp = profile(src), text_profile(src)
    body = family(prof["body"]["font"] or "")
    size = prof["body"]["size"] or 11.0
    from converter import tables as tables_mod                # a table's rules are its own, never a fraction's
    taken = {i for g in tables_mod.grids(ds, rect, words=[g["bb"] for g in gs if not g["c"].isspace()]) for i in g["drawings"]}
    glyphs, found = formulas(gs, [(i, d) for i, d in ds if i not in taken], body, tp["widest"], size,
                             has_char=layout.has_char, where=(src, page))
    vrules = [d["r"] for _, d in ds if d["k"] == "v"]
    hrules = [d["r"] for _, d in ds if d["k"] == "h" and d["r"][2] - d["r"][0] >= UNDER_MIN]   # (underlines)
    m = layout.metrics()["Regular"]
    ctx = {"size": size, "space": tp["space"], "sup": tp["sup"]["size"] or 0.67, "sub": tp["sub"]["size"] or 0.67,
           "rules": hrules, "has_char": layout.has_char, "spaces": {c: m["adv"][c] / m["upem"] for c, nominal in SPECIAL_SPACES.items()
                                       if c in m["adv"] and abs(m["adv"][c] / m["upem"] - nominal) < 0.01}}
    recs = []
    marklike = lambda c: MARKLIKE.match("".join(g["c"] for g in c if not g["c"].isspace())) is not None
    for k, ln in enumerate(lines.lines(glyphs)):
        if not any(not g["c"].isspace() for g in ln):
            continue
        cs = lines.chunks(ln, tp["widest"], vrules, tp["space"])
        base = lines.line_baseline(ln)
        for c in cs:
            printed = [g for g in c if not g["c"].isspace()]
            gaps = [x for x in lines._space_gaps(c) if not any(abs(x - w) <= 0.02 for w in ctx["spaces"].values())]
            rs = make_runs(c, {**ctx, "justified": len(gaps) >= 2 and max(gaps) - min(gaps) <= lines.UNIFORM
                                                    and min(gaps) > tp["space"] + 0.02})
            if not rs:
                continue
            x1 = max(lines.along(g)[1] for g in printed)
            def apart(d):                                 # in another cell: a column rule between them on this line
                dx = lines.along([g for g in d if not g["c"].isspace()][0])[0]
                return any(x1 - 0.5 <= (r[0] + r[2]) / 2 <= dx + 0.5 and r[1] <= base <= r[3] for r in vrules)
            others = [d for d in cs if d is not c and not apart(d)]
            beside = c is cs[0] and len(cs) > 1 and all(marklike(d) and lines.along([g for g in d if not g["c"].isspace()][0])[0]
                                                        > x1 for d in others)
            recs.append({"glyphs": c, "runs": rs, "base": base, "line": k, "alone": len(cs) == 1 or bool(beside),
                         "x0": lines.along(printed[0])[0], "x1": max(lines.along(g)[1] for g in printed),
                         "dir": tuple(printed[0]["dir"]), "page": page,
                         "top": min(g["bb"][1] for g in printed), "bottom": max(g["bb"][3] for g in printed)})
    return _hanging(recs, vrules), found


def _hanging(recs, vrules=()):
    """a line of two chunks, a label and its text ("•", "I", "1." then a tab), is one record: the label, a tab, the text;
    the lines below it start at the text's edge (the paragraph's hang)"""
    by_line = {}
    for r in recs:
        by_line.setdefault((r["page"], r["line"]), []).append(r)
    out = []
    for key, rs in by_line.items():
        rs.sort(key=lambda r: r["x0"])
        label = "".join(x.get("s", "") for x in rs[0]["runs"]).strip() if len(rs) == 2 else ""
        gap = rs[1]["x0"] - rs[0]["x1"] if len(rs) == 2 else 0
        size = max((g["sz"] for g in rs[0]["glyphs"]), default=11.0) if rs else 11.0
        ruled = len(rs) == 2 and any(rs[0]["x1"] - 0.5 <= (v[0] + v[2]) / 2 <= rs[1]["x0"] + 0.5
                                     and v[1] <= rs[0]["base"] and v[3] >= rs[0]["base"] - size for v in vrules)
        if len(rs) == 2 and lines.LABEL.match(label) and rs[0]["dir"] == rs[1]["dir"] == (1.0, 0.0) \
                and gap <= (lines.TAB[1] + 0.3) * size and not ruled:   # a tab's jump, not a table's next column
            a, b = rs
            out.append({**a, "runs": a["runs"] + [{"tab": 1}] + b["runs"], "glyphs": a["glyphs"] + b["glyphs"],
                        "x1": b["x1"], "alone": True, "hang": b["x0"] - a["x0"],
                        "top": min(a["top"], b["top"]), "bottom": max(a["bottom"], b["bottom"])})
        else:
            out.extend(rs)
    return out


def _first_word(rec):
    """the width of a line's first word (a number and its unit count as one) in the line's own measure"""
    gs = [g for g in rec["glyphs"]]
    word = []
    for g in gs:
        if g["c"].isspace():
            if word and not (all(h["c"].isdigit() or h["c"] in ".·" for h in word if h["lv"] == 0)):
                break
            if word:
                word.append(g)
            continue
        word.append(g)
    printed = [g for g in word if not g["c"].isspace()]
    return lines.along(printed[-1])[1] - lines.along(printed[0])[0] if printed else 0.0


def _between(a, b, recs, ds):
    """something lies between line a and line b (b below a) over a's horizontal extent"""
    x0, x1 = min(a["x0"], b["x0"]), max(a["x1"], b["x1"])
    for r in recs:
        if r is not a and r is not b and a["base"] < r["base"] < b["base"] and r["x0"] < x1 and r["x1"] > x0:
            return True
    for _, d in ds:
        y = (d["r"][1] + d["r"][3]) / 2
        if a["base"] + 1 < y < b["top"] - 0.5 and d["r"][0] < x1 and d["r"][2] > x0:
            return True
    return False


def _build(recs, ds, style, right):
    order = sorted(recs, key=lambda r: (r["base"], r["x0"]))
    secs = []
    for rec in order:
        joined = False
        if rec["alone"] and rec["dir"] == (1.0, 0.0):
            for sec in reversed(secs):
                last = sec["_lines"][-1]
                if not last["alone"] or last["dir"] != rec["dir"]:
                    continue
                st = rec["base"] - sec["_model"]                  # from where the model put the line above
                pred = layout.step(rec["runs"], style)
                ps = sec["_ps"] if sec.get("_ps") is not None else style["ps"]
                kind = "line" if abs(st - pred) <= STEP_TOL else "para" if abs(st - pred - ps) <= STEP_TOL else None
                # a line of the paragraph starts at its lines' edge (after a hanging label); a paragraph or an item at the
                # section's left
                start = sec["_x"] + sec["paras"][-1].get("hang", 0.0) if kind == "line" and rec.get("hang") is None else sec["_x"]
                if kind is None or abs(rec["x0"] - start) > STEP_TOL or _between(last, rec, recs, ds):
                    continue
                if rec.get("hang") is not None:                   # a new item is a new paragraph: at the line step
                    want = 0.0 if kind == "line" else style["ps"]  # (the section's ps is 0) or the paragraph step
                    if sec.get("_ps", want) != want:
                        continue
                    sec["_ps"] = want
                elif kind == "para":
                    if sec.get("_ps", style["ps"]) != style["ps"]:
                        continue
                    sec["_ps"] = style["ps"]
                if kind == "para" or rec.get("hang") is not None:
                    sec["paras"].append({"runs": list(rec["runs"]), **({"hang": round(rec["hang"], 2)} if rec.get("hang") else {})})
                else:
                    para = sec["paras"][-1]
                    para["runs"].append({"lb": 1} if _soft(last, rec, right, style) else {"br": 1})
                    para["runs"].extend(rec["runs"])
                sec["_lines"].append(rec)
                sec["_model"] += pred + (0.0 if kind == "line" and rec.get("hang") is None else
                                         (sec["_ps"] if kind == "para" or rec.get("hang") is not None else 0.0))
                joined = True
                break
        if not joined:
            para = {"runs": list(rec["runs"]), **({"hang": round(rec["hang"], 2)} if rec.get("hang") else {})}
            secs.append({"t": "text", "_x": rec["x0"], "paras": [para], "_lines": [rec], "page": rec["page"],
                         "_model": rec["base"]})
    for sec in secs:
        _finish(sec, style, right, recs)
    return secs


def _soft(last, rec, right, style):
    if right is None or last["x1"] > right + EDGE_TOL or last["x1"] < right - NEAR_EDGE * style["size"]:
        return False
    space = layout.text_width(" ", "Regular", style["size"])
    return last["x1"] + space + _first_word(rec) > right + 0.01


def fit(sec, right, style):
    """a section set in a column whose right edge is now known (a table's cell): its width runs to it and each break
    is judged again (soft where the next word would not have fitted)"""
    sec["w"] = round(max(right - sec["x"], max(ln["x1"] for ln in sec["_lines"]) - sec["x"]), 2)
    k = 0
    for para in sec["paras"]:
        n = sum(1 for r in para["runs"] if r.get("lb") or r.get("br"))
        if para.get("align") != "j":
            j, runs = 0, []
            for r in para["runs"]:
                if r.get("lb") or r.get("br"):
                    a, b = sec["_lines"][k + j], sec["_lines"][k + j + 1]
                    r = {"lb": 1} if _soft(a, b, right, style) else {"br": 1}
                    j += 1
                runs.append(r)
            para["runs"] = runs
        k += n + 1


def _finish(sec, style, right, recs):
    first = sec["_lines"][0]
    if sec.pop("_ps", None) == 0.0 and style["ps"]:
        sec["ps"] = 0.0                                           # list items one line pitch apart
    sec["x"] = round(first["x0"], 2)
    sec["y"] = round(first["base"] - layout.first(first["runs"], style), 2)
    ends = [ln["x1"] for ln in sec["_lines"]]
    if right is not None and first["dir"] == (1.0, 0.0) and right - NEAR_EDGE * style["size"] <= max(ends) <= right + EDGE_TOL:
        sec["w"] = round(right - sec["x"], 2)                     # the column's edge (its lines come near it)
    else:
        sec["w"] = round(max(ends) - sec["x"], 2)
    if first["dir"] != (1.0, 0.0):                                # turned about its box's top-left corner
        c, s_ = first["dir"]
        g = next(h for h in first["glyphs"] if not h["c"].isspace())
        f = layout.first(first["runs"], style)
        sec["rot"] = round(math.degrees(math.atan2(s_, c)), 2)
        sec["x"], sec["y"] = round(g["x"] + f * s_, 2), round(g["y"] - f * c, 2)
    i = 0
    for para in sec["paras"]:                                     # justified: every line but the last at the edge
        n = sum(1 for r in para["runs"] if r.get("lb") or r.get("br")) + 1
        lns = sec["_lines"][i:i + n]
        i += n
        ends = [ln["x1"] for ln in lns[:-1]]
        if n >= 2 and max(ends) - min(ends) <= EDGE_TOL and any(_adjusted(ln, style["space"]) for ln in lns[:-1]):
            para["align"] = "j"                                   # its own column's edge (two-column pages too)
            sec["w"] = round(max(ends) - sec["x"], 2)
            para["runs"] = [{"lb": 1} if r.get("br") else r for r in para["runs"]]     # a justified line wrapped
    del sec["_x"], sec["_model"]


def _adjusted(rec, space):
    """the line's word spaces were stretched or squeezed (InDesign squeezes them down to 80% to justify a line)"""
    gaps = lines._space_gaps(rec["glyphs"])
    return bool(gaps) and abs(statistics.median(gaps) - space) > 0.008


def sections(spec):
    out = {}
    for side, pieces in (("paper", spec["pieces"]), ("ms", spec["ms_pieces"])):
        src = spec["paper"] if side == "paper" else spec["ms"]
        style = style_of(src)
        tp = text_profile(src)
        out[side] = {}
        for p in pieces:
            secs = []
            for k, (page, rect, gs, ds) in enumerate(piece_items(spec, side, p)):
                recs, _ = _line_records(src, page, rect, gs, ds)
                right = tp["right"].get(page % 2) if side == "paper" else None
                for sec in _build(recs, ds, style, right):
                    sec["region"] = k
                    secs.append(sec)
            out[side][p["key"]] = secs
    return out
