"""The automatic checks (docs/converter_plan.md, "Checks"). Milestone 1: coverage. Milestone 2: layout.

  coverage(spec) -> report: every glyph, drawing and picture inside the question's area (its segments on the question
  paper, its marking rows' segments in the scheme) is accounted for exactly once: furniture, a slot, or content in
  exactly one piece. Reported: lost (in the question's area but in no piece), doubled (in two pieces), split (a
  drawing spread over two pieces), unnamed glyphs, totals that differ from the question's marks, and content on the
  question's pages that lies in no question at all (an index error).
"""
import statistics
from collections import Counter
import catalogue
from common import load_index
from converter import lines
from converter.page import pages
from converter.furniture import furniture, slots, totals
from converter import layout as model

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


POS_TOL = 0.5          # pt: a line's start and baseline as the model places them
WIDTH_TOL = 0.5        # pt: a line's width as the model measures it (kerning only for pairs seen in the papers)
WORD_TOL = 0.5         # pt: a word's width, in documents not set in Trebuchet 2010 (checked word by word: they are
                       # re-set, and their spacing varies within a line: old justification, Word's equation spacing)
WORD_BREAK = 0.03      # em: a gap this wide between two glyphs (no space glyph) separates words for that check
DRIFT = 0.002          # share of a line's width more for that check (Word rounds its glyph positions)
OVERLAP = 0.03         # em: letters overlapping more than this were set at another program's widths (MathType)


def _tracking(rec, own):
    """the line's tracking (em per letter pair): the median gap between letters of a word beyond their kerning"""
    gaps, prev = [], None
    for r in rec["runs"]:
        for c, g in zip(r.get("s", ""), r.get("_g", [])):
            if g is None or c.isspace() or g["dir"] != [1.0, 0.0]:
                prev = None
                continue
            if prev is not None and prev["f"] == g["f"] and prev["lv"] == g["lv"] == 0 and abs(prev["sz"] - g["sz"]) < 0.01:
                gap = (lines.along(g)[0] - lines.along(prev)[1]) / g["sz"]
                if abs(gap) < WORD_BREAK:
                    gaps.append(gap - own.get("kern", {}).get(g["f"], {}).get(prev["c"] + g["c"], 0.0))
            prev = g
    return statistics.median(gaps) if len(gaps) >= 5 else 0.0


def _word_widths(rec, style, own):
    """[(model width, printed width, condensed)] of each word of a line (runs' glyphs split at spaces, formulas and
    gaps), the model with the line's own tracking (re-setting drops it); condensed: its letters overlap (MathType sets
    numbers in the text font at its own, tighter widths)"""
    track = _tracking(rec, own)
    out, word, runs_of = [], [], []
    def close():
        printed = [(g, r) for g, r in word if g is not None]
        if printed:
            gs = [g for g, _ in printed]
            pseudo = []
            for g, r in printed:                              # the word as runs of its own (one glyph each, kerned in run)
                if pseudo and pseudo[-1][1] is r:
                    pseudo[-1][0]["s"] += g["_c"]; pseudo[-1][0]["_g"].append(g)
                else:
                    pseudo.append(({**r, "s": g["_c"], "_g": [g]}, r))
            m = sum(model.run_width(p, style, own) for p, _ in pseudo) + track * sum(g["sz"] for g in gs[1:])
            overlap = any(lines.along(b)[0] - lines.along(a)[1] < -OVERLAP * b["sz"] for a, b in zip(gs, gs[1:]))
            out.append((m, lines.along(gs[-1])[1] - lines.along(gs[0])[0], overlap))
        word.clear()
    prev = None
    for r in rec["runs"]:
        if r.get("ph") or r.get("tab") or "s" not in r:
            close(); prev = None
            continue
        for c, g in zip(r["s"], r["_g"]):
            if g is None or c.isspace():
                close(); prev = None
                continue
            if prev is not None and lines.along(g)[0] - lines.along(prev)[1] > WORD_BREAK * g["sz"]:
                close()
            word.append(({**g, "_c": c}, r))
            prev = g
    close()
    return out


def layout(spec, secs=None):
    """every line of every text section placed by the layout model (the document's own fonts) against the original:
    {"lines": n, "bad": [{side, piece, page, text, dx, dy, dw}], "unkerned": lines InDesign set without kerning,
    "condensed": lines with words set at MathType's widths, "ok"}"""
    from converter.sections import sections, style_of, own_of
    secs = secs or sections(spec)
    rep = {"lines": 0, "bad": []}
    for side, pieces in secs.items():
        src = spec["paper"] if side == "paper" else spec["ms"]
        style, own = style_of(src), own_of(src)
        for key, ss in pieces.items():
            for sec in ss:
                for (x, y, w), rec in zip(model.place(sec, style, own), sec["_lines"]):
                    rep["lines"] += 1
                    actual_w = rec["x1"] - rec["x0"]
                    if "rot" in sec:
                        dx = dy = 0.0
                    else:
                        dx, dy = sec["x"] + x - rec["x0"], sec["y"] + y - rec["base"]
                    if own["sqa"]:
                        dw = w - actual_w
                        if abs(dw) > WIDTH_TOL:                  # InDesign can turn kerning off (some figure labels)
                            plain = model.line_width(rec["runs"], rec.get("hang") or 0.0, style, {**own, "unkerned": True}) - actual_w
                            if abs(plain) <= WIDTH_TOL:
                                rep["unkerned"] = rep.get("unkerned", 0) + 1
                                dw = plain
                    else:                                    # re-set later: its words, not its word spacing
                        words = _word_widths(rec, style, own)
                        tight = [w for w in words if w[2] and abs(w[0] - w[1]) > WORD_TOL]
                        if tight:
                            rep["condensed"] = rep.get("condensed", 0) + 1
                        dw = max((m - a for m, a, c in words if not c), key=abs, default=0.0)
                    tol = WIDTH_TOL if own["sqa"] else WORD_TOL + DRIFT * actual_w
                    if abs(dx) > POS_TOL or abs(dy) > POS_TOL or abs(dw) > tol:
                        rep["bad"].append({"side": side, "piece": key, "page": rec["page"], "dx": round(dx, 2),
                                           "dy": round(dy, 2), "dw": round(dw, 2),
                                           "text": "".join(r.get("s", "⟨maths⟩") for r in rec["runs"])[:70]})
    rep["ok"] = not rep["bad"]
    return rep
