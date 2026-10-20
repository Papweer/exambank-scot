"""Lines -> text sections (docs/converter.md, "Text sections").

  piece_items(spec, side, piece) -> per region: (page, rect, glyphs, drawings) of the piece, furniture and slots
      left out (made once per question)
  sections(spec) -> {"paper" | "ms": {piece key: [section]}}
  each_formula(spec, secs) -> every formula of the sections: (side, piece key, document, section, its placeholder,
      the text printed straight after it)
  fit(sec, right, style) -> a section's breaks judged again for a column edge found later (a table's cell)
  style_of(src) / own_of(src) -> a document's text style / its own measures (for the layout check)

A line joins the paragraph above when it starts at its left edge, sits at the predicted step below (layout.step: lf x
the largest size on it) and neither has anything beside it; the predicted paragraph step (plus ps) starts a new
paragraph in the same section; any other gap, an object in between, or a line with something beside it ends the
section. A break is soft when the next line's first word would not have fitted before the column's right edge, hard
when it would, hard when unsure (no known edge). A paragraph whose lines (all but its last) end at the edge with
stretched spaces is justified, and so is one whose last line was squeezed to the column's edge; one whose last line is
stretched to the edge carries on in a line set apart from it (a tall formula leads that line further than the model's
step), and every line of it is justified.

Sections are in page coordinates (x, y of the section's box on its page; `page`); assembly moves them into the
piece's frame. Each section keeps `_lines` (its chunks' glyphs and measured positions) for the checks.
"""
import math, re, statistics
from converter import lines, layout
from converter.page import by_height, band, pages
from converter.furniture import furniture
from converter.slots import slots
from converter.profile import profile
from converter.textprofile import text_profile
from converter.faces import family, CODE, HOUSE
from vocabulary import code_line
from converter.maths import formulas, on_diagonal
from converter.runs import runs as make_runs, underline_rules
from converter.options import KEYS
from converter.geometry import centre_in

STEP_TOL = 0.4          # pt: a line sits at the predicted baseline within this (the layout check allows 0.5)
SPECIAL_SPACES = {"\u2006": 1 / 6, "\u2009": 1 / 8, "\u200a": 1 / 24}
WIDE_SPACES = {"\u2002": 1 / 2, "\u2003": 1.0}         # (after an equation's arrow or sign only: runs.WIDE_AFTER)
# InDesign's fixed spaces narrower than a word space (em), when sqa-font has them at that width: a gap that narrow is
# one of them (a word space only ever stretches; wider fixed spaces cannot be told from stretched word spaces)
EDGE_TOL = 0.6          # pt: a justified line ends at the edge within this
NEAR_EDGE = 4.0         # em: a section whose longest line ends this close to the column's edge was set to it


MARKLIKE = re.compile(r"^\(?[0-9½¼¾]{1,3}\)?[•●+]?$")   # a mark beside a line ("1", "½", "(2)"): the line still stands
                                                          # alone in its column (a scheme's paragraph continues past it)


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


EDGE = 1.5           # pt: an item centred this close outside a region is its, when no other piece's region holds it


def _piece_items(spec, side, piece):
    src = spec["paper"] if side == "paper" else spec["ms"]
    fu = furniture(src)
    sl = {(s["page"], n) for s in slots(spec) if s["doc"] == src for n in s["glyphs"]}
    others = [(r["page"], r["rect"]) for p in (spec["pieces"] if side == "paper" else spec["ms_pieces"])
              if p["key"] != piece["key"] for r in p["regions"]]
    def ours(b, page, rect):                          # (a line a boundary cuts is one piece's: coverage counts the same)
        return centre_in(b, rect) or (centre_in(b, rect, EDGE) and
                                      not any(pg == page and centre_in(b, o) for pg, o in others))
    out = []
    for r in piece["regions"]:
        f = fu[r["page"]]
        by_glyph, by_drawing = by_height(src, r["page"])
        gs = [g for _, g in band(by_glyph, r["rect"], EDGE) if ours(g["bb"], r["page"], r["rect"]) and g["n"] not in f["glyphs"]
              and (r["page"], g["n"]) not in sl and not (g["c"].isspace() and not centre_in(g["bb"], r["rect"]))]
        ds = [(i, d) for i, d in band(by_drawing, r["rect"], EDGE) if ours(d["r"], r["page"], r["rect"]) and i not in f["drawings"]]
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
    return {"sqa": prof["body"]["font"] == HOUSE, "space": tp["space"], "kern": tp["kern"]}


def _strokes(glyphs, ds, src, page):
    """the slanted lines that cut a line of text (lines.chunks): a structural formula's bonds, as their boxes; not a
    stroke read as a character (a slash), one inside a formula (a cancel), nor a root sign drawn in text (old AH
    Mathematics 2013 scheme Q7's "1 − √3 i": its stroke rises to its vinculum, on the page, which can be outside the
    region, and the short stroke falling to its foot)"""
    read = {g["drawn"] for g in glyphs if "drawn" in g}
    boxes = [g["bb"] for g in glyphs if g.get("maths")]
    inside = lambda r: any(b[0] - 1 <= (r[0] + r[2]) / 2 <= b[2] + 1 and b[1] - 1 <= (r[1] + r[3]) / 2 <= b[3] + 1
                           for b in boxes)
    cands = [(d, on_diagonal(d, 1.5)) for i, d in ds if i not in read and d["k"] == "shape"
             and 3.0 <= d["r"][3] - d["r"][1] <= 40.0 and 1.0 <= d["r"][2] - d["r"][0] <= 40.0 and not inside(d["r"])]
    cands = [(d, up) for d, up in cands if up or on_diagonal(d, 1.5, rising=False)]
    if not cands:
        return []
    starts = {}                                           # the left ends of the page's level lines, by 2 pt cells
    for d in pages(src)[page]["drawings"]:
        if d["k"] == "h":
            starts.setdefault((round(d["r"][0] / 2), round(d["r"][1] / 2)), []).append((d["r"][0], d["r"][1]))
    meets = lambda x, y: any(abs(a - x) <= 2.0 and abs(b - y) <= 2.0 for cx in (-1, 0, 1) for cy in (-1, 0, 1)
                             for a, b in starts.get((round(x / 2) + cx, round(y / 2) + cy), ()))
    roots = [d["r"] for d, up in cands if up and meets(d["r"][2], d["r"][1])]   # (rising to a vinculum)
    foot = lambda r: any(abs(r[2] - q[0]) <= 1.5 and abs(r[3] - q[3]) <= 1.5 and r[3] - r[1] <= 0.6 * (q[3] - q[1])
                         for q in roots)              # (falling to the foot of one: the root's tick)
    return [d["r"] for d, up in cands if not (up and d["r"] in roots) and not (not up and foot(d["r"]))]


def _line_records(src, page, rect, gs, ds, options=False):
    prof, tp = profile(src), text_profile(src)
    body = family(prof["body"]["font"] or "")
    size = prof["body"]["size"] or 11.0
    from converter import tables as tables_mod                # a table's rules are its own, never a fraction's
    taken = {i for g in tables_mod.grids(ds, words=[g["bb"] for g in gs if not g["c"].isspace()]) for i in g["drawings"]}
    glyphs, _ = formulas(gs, [(i, d) for i, d in ds if i not in taken], body, tp["widest"], size,
                             has_char=layout.has_char, where=(src, page))
    vrules = [d["r"] for _, d in ds if d["k"] == "v"]
    strokes = _strokes(glyphs, ds, src, page)
    under = underline_rules(gs, ds)
    hrules = [d["r"] for i, d in ds if i in under]
    m = layout.metrics()["Regular"]
    ctx = {"size": size, "space": tp["space"], "sup": tp["sup"]["size"] or 0.67, "sub": tp["sub"]["size"] or 0.67,
           "rules": hrules, "has_char": layout.has_char, "spaces": {c: m["adv"][c] / m["upem"] for c, nominal in SPECIAL_SPACES.items()
                                       if c in m["adv"] and abs(m["adv"][c] / m["upem"] - nominal) < 0.01},
           "house": body == family(HOUSE),               # (printed in the house font, not re-set)
           "code": set(prof["code"]),                    # (the faces it prints code in)
           "wide": {c: m["adv"][c] / m["upem"] for c, nominal in WIDE_SPACES.items()
                    if c in m["adv"] and abs(m["adv"][c] / m["upem"] - nominal) < 0.01}}
    recs, lns = [], lines.lines(glyphs)
    starts = {round(lines.along(next(g for g in ln if not g["c"].isspace()))[0], 1) for ln in lns
              if not all(g["c"].isspace() for g in ln)} if options else None   # (where the region's lines start:
                                                                              # an option's text)
    for k, ln in enumerate(lns):
        if all(g["c"].isspace() for g in ln):
            continue
        cs = lines.chunks(ln, tp["widest"], vrules, tp["space"], starts, strokes)
        base = lines.line_baseline(ln)
        own = ctx                                         # (a face that printed prose as well as code, Times in
        if ctx["code"] - CODE and not code_line(lines.text(ln)):   # Computing Science's 2014-2017 papers: code only
            own = {**ctx, "code": ctx["code"] & CODE}              # on a line that reads as code)
        for c in cs:
            printed = [g for g in c if not g["c"].isspace()]
            rs = make_runs(c, own)
            if not rs:
                continue
            x1 = max(lines.along(g)[1] for g in printed)
            recs.append({"glyphs": c, "runs": rs, "base": base, "line": k,
                         "alone": len(cs) == 1 or (c is cs[0] and _marks_beside(cs, x1, base, vrules)),
                         "x0": lines.along(printed[0])[0], "x1": x1, "dir": tuple(printed[0]["dir"]), "page": page,
                         "top": min(g["bb"][1] for g in printed), "bottom": max(g["bb"][3] for g in printed)})
    return _hanging(recs, vrules)


def _marks_beside(cs, x1, base, vrules):
    """the chunks after a line's first (ending at x1) are marks beside it ("1", "½", "(2)") or in other cells (a
    column rule between): the first still stands alone in its column"""
    for d in cs[1:]:
        printed = [g for g in d if not g["c"].isspace()]
        dx = lines.along(printed[0])[0]
        if lines.rule_between(vrules, x1, dx, base, printed[0]["sz"]):
            continue
        if not (MARKLIKE.match("".join(g["c"] for g in printed)) and dx > x1):
            return False
    return True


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
        ruled = len(rs) == 2 and lines.rule_between(vrules, rs[0]["x1"], rs[1]["x0"], rs[0]["base"], size)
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
    word = []
    for g in rec["glyphs"]:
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


def _build(recs, ds, style, right, options=False):
    """a region's lines, top to bottom -> its text sections: a line continues the latest section whose model carries
    on to it (_step), any other line starts one"""
    secs = []
    for rec in sorted(recs, key=lambda r: (r["base"], r["x0"])):
        if rec["alone"] and rec["dir"] == (1.0, 0.0):
            pred = layout.step(rec["runs"], style)
            for sec in reversed(secs):
                kind = _step(sec, rec, pred, recs, ds, style, options)
                if kind:
                    _add(sec, rec, kind, pred, style, right)
                    break
            else:
                secs.append(_section(rec))
        else:
            secs.append(_section(rec))
    for sec in secs:
        _finish(sec, style, right)
    return secs


def _para(rec):
    return {"runs": list(rec["runs"]), **({"hang": round(rec["hang"], 2)} if rec.get("hang") else {})}


def _section(rec):
    return {"t": "text", "_x": rec["x0"], "paras": [_para(rec)], "_lines": [rec], "page": rec["page"],
            "_model": rec["base"]}


def _letter(rec):
    """a line that is one multiple-choice letter alone"""
    t = "".join(r.get("s", "") for r in rec["runs"]).strip()
    return len(t) == 1 and t in KEYS


def _step(sec, rec, pred, recs, ds, style, options=False):
    """how the section's model carries on to line rec (pred: its predicted line step): "line" (a line step below its
    last line), "para" (a paragraph step), or None: another step, another edge, something printed between, or a
    paragraph step other than the one the section already keeps"""
    last = sec["_lines"][-1]
    if not last["alone"] or last["dir"] != rec["dir"]:
        return None
    if options and _letter(rec) != all(_letter(ln) for ln in sec["_lines"]):   # an option's letter alone joins no
        return None                                               # other text (old Higher Chemistry 2008 Q19's A-D under
                                                                  # their stem, at its edge and paragraph step)
    st = rec["base"] - sec["_model"]                              # from where the model put the line above
    kind = "line" if abs(st - pred) <= STEP_TOL else "para" if abs(st - pred - sec.get("_ps", style["ps"])) <= STEP_TOL \
        else None
    if kind is None:
        return None
    item = rec.get("hang") is not None
    # a line of the paragraph starts at its lines' edge (after a hanging label); a paragraph or an item at the
    # section's left
    start = sec["_x"] + sec["paras"][-1].get("hang", 0.0) if kind == "line" and not item else sec["_x"]
    if abs(rec["x0"] - start) > STEP_TOL or _between(last, rec, recs, ds):
        return None
    if item or kind == "para":                                    # a new paragraph: an item at the line step (the
        ps = 0.0 if kind == "line" else style["ps"]               # section's ps is 0) or at the paragraph step
        if sec.get("_ps", ps) != ps:                              # (one paragraph step per section)
            return None
    return kind


def _add(sec, rec, kind, pred, style, right):
    """line rec added to the section: a new paragraph (a paragraph step, or a new item) or its last paragraph's next
    line, after a soft or a hard break"""
    new = kind == "para" or rec.get("hang") is not None
    if new:
        sec["_ps"] = 0.0 if kind == "line" else style["ps"]
        sec["paras"].append(_para(rec))
    else:
        para = sec["paras"][-1]
        para["runs"].append({"lb": 1} if _soft(sec["_lines"][-1], rec, right, style) else {"br": 1})
        para["runs"].extend(rec["runs"])
    sec["_lines"].append(rec)
    sec["_model"] += pred + (sec["_ps"] if new else 0.0)


def _soft(last, rec, right, style):
    if right is None or last["x1"] > right + EDGE_TOL or last["x1"] < right - NEAR_EDGE * style["size"]:
        return False
    space = layout.text_width(" ", "Regular", style["size"])
    return last["x1"] + space + _first_word(rec) > right + 0.01


def fit(sec, right, style):
    """a section set in a column whose right edge is now known (a table's cell): its width runs to it and each break
    is judged again (soft where the next word would not have fitted)"""
    sec["w"] = round(max(right - sec["x"], max(ln["x1"] for ln in sec["_lines"]) - sec["x"]), 2)
    first = 0                                                     # the paragraph's first line
    for para in sec["paras"]:
        n = sum(1 for r in para["runs"] if r.get("lb") or r.get("br"))
        if para.get("align") not in ("j", "ja"):
            j, runs = 0, []
            for r in para["runs"]:
                if r.get("lb") or r.get("br"):
                    a, b = sec["_lines"][first + j], sec["_lines"][first + j + 1]
                    r = {"lb": 1} if _soft(a, b, right, style) else {"br": 1}
                    j += 1
                runs.append(r)
            para["runs"] = runs
        first += n + 1


def _finish(sec, style, right):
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
        ends = [ln["x1"] for ln in lns]
        # the last line at the column's edge with its spaces changed was fitted too: squeezed (InDesign fits a
        # justified paragraph's last line when it would run over, and never stretches it), or stretched, when the
        # paragraph carries on in a line set apart from it (one a tall formula leads further than the model's step)
        last = _spacing(lns[-1], style["space"]) if right is not None and abs(ends[-1] - right) <= EDGE_TOL else 0
        fitted = ends if last else ends[:-1]
        if fitted and max(fitted) - min(fitted) <= EDGE_TOL and \
                (last or any(_spacing(ln, style["space"]) for ln in lns[:-1])):
            para["align"] = "ja" if last > 0 else "j"             # its own column's edge (two-column pages too)
            sec["w"] = round(max(fitted) - sec["x"], 2)
            para["runs"] = [{"lb": 1} if r.get("br") else r for r in para["runs"]]     # a justified line wrapped
        elif len(sec["paras"]) == 1 and n == 1 and len(lines.space_gaps(lns[0]["glyphs"])) >= 3 \
                and _spacing(lns[0], style["space"]) > 0:
            para["align"] = "ja"                                  # a line alone whose spaces are all stretched: a
            sec["w"] = round(ends[0] - sec["x"], 2)               # justified paragraph's first line, cut from the rest
                                                                  # (beside another column: N5 Chemistry 2016's two
                                                                  # procedures side by side, a two-column option)
    del sec["_x"], sec["_model"]


def _spacing(rec, space):
    """how the line's word spaces were set: 1 stretched, -1 squeezed (InDesign squeezes them down to 80% to justify a
    line), 0 as the document sets them (their median within 0.008 em of its space)"""
    gaps = lines.space_gaps(rec["glyphs"])
    d = statistics.median(gaps) - space if gaps else 0.0
    return 0 if abs(d) <= 0.008 else 1 if d > 0 else -1


def each_formula(spec, secs):
    """every formula of a question's sections, in order: (side, piece key, document, section, its placeholder `ph`,
    the text printed straight after it)"""
    for side, pieces in secs.items():
        src = spec["paper"] if side == "paper" else spec["ms"]
        for key, ss in pieces.items():
            for sec in ss:
                for para in sec["paras"]:
                    rs = para["runs"]
                    for i, r in enumerate(rs):
                        if r.get("ph"):
                            yield side, key, src, sec, r["ph"], rs[i + 1].get("s", "") if i + 1 < len(rs) else ""


def sections(spec):
    out = {}
    for side, pieces in (("paper", spec["pieces"]), ("ms", spec["ms_pieces"])):
        src = spec["paper"] if side == "paper" else spec["ms"]
        style = style_of(src)
        tp = text_profile(src)
        out[side] = {}
        for p in pieces:
            secs = []
            for rno, (page, rect, gs, ds) in enumerate(piece_items(spec, side, p)):
                options = side == "paper" and spec["type"] == "mcq"     # (a multiple-choice question's piece)
                recs = _line_records(src, page, rect, gs, ds, options)
                right = tp["right"].get(page % 2) if side == "paper" else None
                for sec in _build(recs, ds, style, right, options):
                    sec["region"] = rno
                    secs.append(sec)
            out[side][p["key"]] = secs
    return out
