"""Objects -> the question file (docs/converter_plan.md, stage 11; editor_plan.md "Data format").

  question(qid) -> the question as format 1 (text sections with formulas as LaTeX, and slots; tables, options and
                   figures come with milestones 5 and 6). A formula run keeps `_ph`, its printed box, for the checks.

Frames: a piece's x = 0 is the document's question-number edge (marking pieces: the marking table's left rule), its
y = 0 the top of its first object's box; `w` runs to the column's right edge (the table's right rule). A second
region (a page break) is stacked under the first one paragraph step lower; its offset is the source's `dy`, and each
source keeps `at`, the page point its frame origin sits on, so the original can be shown and compared.
Object ids run o1, o2… in reading order over the pieces in order. Each extracted object keeps `from`, its box in the
piece's frame. Coordinates are rounded to 0.01 pt.
"""
import catalogue
from converter import layout, tex
from converter.page import pages
from converter.furniture import slots
from converter.profile import profile, text as text_profile
from converter.sections import sections, style_of
from converter.spec import spec as make_spec
from common import COURSE

R = lambda v: round(float(v), 2)


def _clean_runs(rs, src, pno, style):
    from converter.maths_model import override
    page = pages(src)[pno]
    out = []
    for r in rs:
        if r.get("ph"):                                   # a formula: its LaTeX (the model's where the rules failed),
            ph = r["ph"]                                  # and its printed box for the checks
            t = override(src, pno, ph) or tex.latex(ph, page, style["size"])[0]
            run = {"tex": t, "_ph": {"w": R(ph["w"]), "h": R(ph["h"]), "d": R(ph["d"])}}
            if abs(ph["size"] - style["size"]) > 0.05:
                run["size"] = R(ph["size"])
            out.append(run)
        else:
            out.append({k: v for k, v in r.items() if not k.startswith("_")})
    return out


def _section_object(sec, style, src):
    obj = {"t": "text", "x": sec["x"], "y": sec["y"], "w": sec["w"],
           "paras": [{**{k: v for k, v in p.items() if k != "runs"}, "runs": _clean_runs(p["runs"], src, sec["page"], style)}
                     for p in sec["paras"]]}
    for k in ("rot", "ps", "lf", "size"):
        if k in sec:
            obj[k] = sec[k]
    places = layout.place(sec, style)
    last = places[-1][1] if places else 0.0
    m = layout.metrics()["Regular"]
    obj["_h"] = last + (-m["descent"] / m["upem"]) * style["size"]
    return obj


def _slot_object(sl, src, style):
    pg = pages(src)[sl["page"]]
    by_n = {g["n"]: g for g in pg["glyphs"]}
    gs = [by_n[n] for n in sl["glyphs"] if n in by_n]
    base = max(g["y"] for g in gs) if gs else sl["box"][3]
    sz = max((g["sz"] for g in gs), default=style["size"])
    bold = bool(gs) and all(g["b"] for g in gs if not g["c"].isspace())
    run = {"s": sl["text"], **({"b": 1} if bold else {}), **({"size": R(sz)} if abs(sz - style["size"]) > 0.05 else {})}
    obj = {"t": "slot", "k": sl["kind"], "x": R(sl["box"][0]), "y": R(base - layout.first([run], style))}
    if sl["kind"] != "num":
        obj["part"] = sl["part"]
    obj["_fill"] = run                                    # the original's text, for the development page only
    obj["_h"] = (base - obj["y"]) + 0.25 * sz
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
    fy = min((o["y"] for o in objs), default=rect[1])
    widest = max((o["x"] + o.get("w", 0.0) for o in objs), default=right)
    return fx, fy, max(right, widest) - fx                 # never narrower than what it holds (Paper 1's wider column)


def _piece(side, src, piece, secs, sls, style):
    by_region = {}
    for s in secs:
        by_region.setdefault(s["region"], []).append(_section_object(s, style, src))
    for sl in sls:
        by_region.setdefault(sl["region"], []).append(_slot_object(sl, src, style))
    source, objects, w, bottom = [], [], None, 0.0
    for k, region in enumerate(piece["regions"]):
        objs = by_region.get(k, [])
        fx, fy, fw = _frame(side, src, region, objs)
        dy = 0.0 if k == 0 else R(bottom + style["ps"] + style["lf"] * style["size"] - style["size"])
        w = fw if w is None else w
        source.append({"doc": src, "page": region["page"], "rect": [R(v) for v in region["rect"]], "dy": dy,
                       "at": [R(fx), R(fy)]})
        for o in sorted(objs, key=lambda o: (o["y"], o["x"])):
            o["x"], o["y"] = R(o["x"] - fx), R(o["y"] - fy + dy)
            o["from"] = [o["x"], o["y"], R(o["x"] + o.get("w", 0.0)), R(o["y"] + o["_h"])]
            if o["t"] == "text":
                o["w"] = R(o["w"])
            bottom = max(bottom, o["y"] + o["_h"])
            objects.append(o)
    return {"w": R(w or 0.0), "h": R(bottom), "source": source, "objects": objects}


def question(qid):
    sp = make_spec(qid)
    secs = sections(sp)
    sls = slots(sp)
    entry = next((e for e in catalogue.load() if e["id"] == qid), {})
    out = {"format": 1, "course": COURSE, "id": qid, "origin": "official",
           "source": {"paper": sp["paper"], "ms": sp["ms"], "section": f"p{sp['part']}", "q": sp["q"]},
           "type": sp["type"], "marks": entry.get("marks"),
           "parts": [{"label": p["label"], **({"parent": p["parent"]} if p["parent"] else {})} for p in sp["parts"]],
           "pieces": {}, "ms": {}}
    if sp["type"] == "mcq":
        out["answer"] = sp["answer"]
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
                          and r["rect"][0] - 2 <= (sl["box"][0] + sl["box"][2]) / 2 <= r["rect"][2] + 2
                          and r["rect"][1] - 2 <= (sl["box"][1] + sl["box"][3]) / 2 <= r["rect"][3] + 2), None)
            if owner is not None:
                piece_of.setdefault(owner[0], []).append({**sl, "region": owner[1]})
        for p in pieces:
            out[key][p["key"]] = _piece(side, src, p, secs[side].get(p["key"], []), piece_of.get(p["key"], []), style)
    n = 0
    for key in ("pieces", "ms"):
        for piece in out[key].values():
            for o in piece["objects"]:
                n += 1
                o["id"] = f"o{n}"
                o.pop("_h", None)
    return out
