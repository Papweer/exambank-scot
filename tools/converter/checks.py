"""The automatic checks (docs/converter_plan.md, "Checks"). Milestone 1: coverage.

  coverage(spec) -> report: every glyph, drawing and picture inside the question's area (its segments on the question
  paper, its marking rows' segments in the scheme) is accounted for exactly once: furniture, a slot, or content in
  exactly one piece. Reported: lost (in the question's area but in no piece), doubled (in two pieces), split (a
  drawing spread over two pieces), unnamed glyphs, totals that differ from the question's marks, and content on the
  question's pages that lies in no question at all (an index error).
"""
from collections import Counter
import catalogue
from common import load_index
from converter import lines
from converter.page import pages
from converter.furniture import furniture, slots, totals

SPLIT = 2.0        # pt of a drawing's box that must lie in each of two pieces for it to count as split
EDGE = 1.5         # pt: an item this close outside a region's edge (a table's top rule) still belongs to it


def _centre(b):
    return (b[0] + b[2]) / 2, (b[1] + b[3]) / 2


def _inside(pt, rect, pad=0.0):
    return rect[0] - pad <= pt[0] <= rect[2] + pad and rect[1] - pad <= pt[1] <= rect[3] + pad


def _overlap(b, rect):
    w = min(b[2], rect[2]) - max(b[0], rect[0])
    h = min(b[3], rect[3]) - max(b[1], rect[1])
    return w > SPLIT and h > SPLIT


_marks = None


def question_marks(qid):
    global _marks
    if _marks is None:
        _marks = {e["id"]: (1 if e["type"] == "mcq" else e["marks"]) for e in catalogue.load()}
    return _marks.get(qid)


def _side(src, segments, pieces, slot_glyphs):
    rep = {"lost": [], "doubled": [], "split": [], "unnamed": [], "counted": Counter()}
    pgs, furn = pages(src), furniture(src)
    for pno in sorted({s["page"] for s in segments}):
        pg, f = pgs[pno], furn[pno]
        areas = [s["rect"] for s in segments if s["page"] == pno]
        regions = [(p["key"], r["rect"]) for p in pieces for r in p["regions"] if r["page"] == pno]
        def owners(b):
            c = _centre(b)
            own = sorted({k for k, r in regions if _inside(c, r)})
            return own or sorted({k for k, r in regions if _inside(c, r, pad=EDGE)})
        for g in pg["glyphs"]:
            if g["c"].isspace() or not any(_inside(_centre(g["bb"]), a) for a in areas):
                continue
            if g["n"] in f["glyphs"]:
                rep["counted"]["furniture"] += 1; continue
            if (src, pno, g["n"]) in slot_glyphs:
                rep["counted"]["slot"] += 1; continue
            own = owners(g["bb"])
            where = {"page": pno, "c": g["c"], "at": [g["x"], g["y"]], "font": g["f"]}
            if not own:
                rep["lost"].append(where)
            elif len(own) > 1:
                rep["doubled"].append({**where, "pieces": own})
            else:
                rep["counted"]["glyph"] += 1
                if g["c"] == "�":
                    rep["unnamed"].append({**where, "piece": own[0]})
        for kind, items in (("drawing", pg["drawings"]), ("picture", pg["pictures"])):
            for i, d in enumerate(items):
                b = d["r"]
                if not any(_inside(_centre(b), a) for a in areas):
                    continue
                if kind == "drawing" and i in f["drawings"]:
                    rep["counted"]["furniture"] += 1; continue
                own = owners(b)
                spread = sorted({k for k, r in regions if _overlap(b, r)})
                where = {"page": pno, "kind": kind, "box": b}
                if not own:
                    rep["lost"].append(where)
                elif len(own) > 1:
                    rep["doubled"].append({**where, "pieces": own})
                else:
                    rep["counted"][kind] += 1
                    if len(spread) > 1:
                        rep["split"].append({**where, "pieces": spread})
    rep["counted"] = dict(rep["counted"])
    return rep


def _outside(src, all_segments, pnos):
    """content on these pages that lies in no question's segments"""
    out, pgs, furn = [], pages(src), furniture(src)
    for pno in pnos:
        areas = [s["rect"] for s in all_segments if s["page"] == pno]
        stray = [g for g in pgs[pno]["glyphs"] if not g["c"].isspace() and g["n"] not in furn[pno]["glyphs"]
                 and not any(_inside(_centre(g["bb"]), a) for a in areas)]
        for row in lines.rows(stray):
            out.append({"page": pno, "text": lines.text(row)[:60], "at": lines.box(row)[:2]})
    return out


def coverage(spec):
    sl = slots(spec)
    slot_glyphs = {(s["doc"], s["page"], n) for s in sl for n in s["glyphs"]}
    paper, ms = spec["paper"], spec["ms"]
    report = {"id": spec["id"], "paper": _side(paper, spec["segments"], spec["pieces"], slot_glyphs)}
    if spec["ms_pieces"]:
        report["ms"] = _side(ms, spec["ms_segments"], spec["ms_pieces"], slot_glyphs)
    all_q = [s for e in load_index(paper) for s in e["segments"]]
    report["outside"] = _outside(paper, all_q, sorted({s["page"] for s in spec["segments"]}))
    # totals printed for the question (old and revised papers) must equal its marks
    found = [v for pno, ts in totals(paper).items() for v, b in ts
             if any(s["page"] == pno and _inside(_centre(b), s["rect"], pad=20) for s in spec["segments"])]
    marks = question_marks(spec["id"])
    report["totals"] = {"printed": found, "marks": marks, "ok": all(v == marks for v in found)}
    report["slots"] = Counter(s["kind"] for s in sl)
    leaves = {p["label"] for p in spec["parts"]} - {p["parent"] for p in spec["parts"] if p["parent"]}
    with_marks = {s["part"] for s in sl if s["kind"] == "marks"}
    report["missing_marks"] = sorted(leaves - with_marks) if spec["type"] == "written" else []
    report["ok"] = not (report["paper"]["lost"] or report["paper"]["doubled"] or report["paper"]["unnamed"]
                        or (report.get("ms") and (report["ms"]["lost"] or report["ms"]["doubled"] or report["ms"]["unnamed"]))
                        or report["outside"] or not report["totals"]["ok"] or report["missing_marks"])
    return report
