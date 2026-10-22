"""The slots of a question: where the builder puts its number, its part labels and its marks (the printed ones are
recognised and left out of the pieces' text).

  slots(spec) -> [{kind: num | label | marks, part, page, box, glyphs: [n], text, doc, steps?: the marks printed by
                  steps or paragraphs ("2,2": [2, 2])}]
"""
import os, re
from collections import Counter
from common import COURSE_DIR, load_json, paper_key
from vocabulary import LETTER, ROMAN, CAPITAL, SUBROMAN
from converter import lines
from converter.page import pages, by_height, band
from converter.profile import profile, ALONE
from converter.geometry import centre_in

SCRIPT_MAX = 0.8       # of the body's size: a digit smaller than this is a script, never a mark (a subscript ending a
                       # line at the marks column's edge: N5 2014 Q3's "A₂?", old 2008 Q12's)
CLOSE = {(paper, qkey): v["marks"] for paper, qs in load_json(os.path.join(COURSE_DIR, "parts_overrides.json"), {}).items()
         for qkey, v in qs.items() if "marks" in v}   # marks set too close to their line's text: [[page, y]]
MARK = re.compile(r"^\d{1,2}(?:,\d{1,2})*$")      # a part's mark, or its steps' ("2,2": old AH Mathematics 2008 Q15 (a))
TOTAL = re.compile(r"^\(?\d{1,2}(?:,\d{1,2})*\)?$")   # a question's without parts: its total ("(3)", the old papers),
                                                   # or a paragraph's mark (old AH Mathematics 2009 Q12's "1,1", "2")


def _glyphs_in(src, page, box, pad=0.5):
    """the printed glyphs whose centres lie in box (grown by pad), in page order"""
    return [g for _, g in band(by_height(src, page)[0], box, pad) if not g["c"].isspace() and centre_in(g["bb"], box, pad)]


def _label_glyphs(src, lab):
    """a part label's printed glyphs: those in its index box, or, where that box sits a glyph off the label ("b)" of
    "(b)": 4 of the index's 2742), the run beside it on its line (within an em) that spells the label"""
    gs = _glyphs_in(src, lab["page"], lab["box"])
    want = lab["text"].replace(" ", "")
    if not gs or lines.text(gs).replace(" ", "") == want:
        return gs
    b, em = lab["box"], gs[0]["sz"]
    near = sorted(_glyphs_in(src, lab["page"], [b[0] - em, b[1], b[2] + em, b[3]]), key=lambda g: g["x"])
    for k in range(len(near) - len(want) + 1):
        run = near[k:k + len(want)]
        if "".join(g["c"] for g in run) == want and run[0]["bb"][0] < b[2] and run[-1]["bb"][2] > b[0]:
            return run
    return gs


TOKEN = re.compile(rf"\((?:{LETTER}|{ROMAN}|{CAPITAL}|{SUBROMAN})\)")   # one part's label in a label printed for several


def _label_parts(lab, gs, key):
    """a printed label as its parts' labels, each on its own glyphs: "(b)(i)" over row b.i is (b)'s and (b)(i)'s (old
    2013 scheme Q30: both slots on the whole word drew "(b)" over "(i)"; its "(b)(ii)" showed "(ii)" alone); a label
    of one part as it is -> [(part, glyphs)]"""
    if not gs:
        return []
    text, keys = "".join(g["c"] for g in gs), key.split(".")
    tokens = [m.span() for m in TOKEN.finditer(text)]
    if len(tokens) < 2 or len(tokens) != len(keys) or "".join(text[a:b] for a, b in tokens) != text.replace(" ", ""):
        return [(lab["part"], gs)]
    return [(".".join(keys[:k + 1]), gs[a:b]) for k, (a, b) in enumerate(tokens)]


def _piece_of(pieces, pno, box):
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    for p in pieces:
        for r in p["regions"]:
            x0, y0, x1, y1 = r["rect"]
            if r["page"] == pno and x0 <= cx <= x1 and y0 <= cy <= y1:
                return p
    return None


_slots = [None, None]   # (the spec, its slots): asked for once per piece, computed once per question


def slots(spec):
    """the question's slots on the question paper and in its marking rows"""
    if _slots[0] is spec:
        return _slots[1]
    out = _slots_of(spec)
    _slots[:] = [spec, out]
    return out


def _slots_of(spec):
    out = []
    paper, ms = spec["paper"], spec["ms"]
    pgs = pages(paper)
    n = spec["number"]
    gs = _glyphs_in(paper, n["page"], n["box"])
    if gs:
        out.append({"kind": "num", "part": None, "page": n["page"], "box": lines.box(gs), "glyphs": [g["n"] for g in gs],
                    "text": lines.text(gs), "doc": paper})
    for side, src, pieces in (("paper", paper, spec["pieces"]), ("ms", ms, spec["ms_pieces"])):
        if not pieces:
            continue
        seen = set()
        for p in pieces:
            for lab in p["labels"]:
                for part, gs in _label_parts(lab, _label_glyphs(src, lab), p["key"]):
                    if (lab["page"], gs[0]["n"]) not in seen:
                        seen.add((lab["page"], gs[0]["n"]))
                        out.append({"kind": "label", "part": part, "page": lab["page"], "box": lines.box(gs),
                                    "glyphs": [g["n"] for g in gs], "text": lines.text(gs), "doc": src})
    prof = profile(paper)                                   # marks: digits at the marks column, inside the question
    partless = not spec["parts"]                            # (its total, "(3)", is its mark: the old papers)
    close = CLOSE.get((paper_key(paper), f"{spec['part']}_{spec['q']}"), [])
    body = prof["body"]["size"] or 11.0
    for seg in spec["segments"] if spec["type"] != "mcq" else []:     # (multiple choice prints no marks)
        pno, edge = seg["page"], prof["marks"].get(seg["page"] % 2)
        edges = [e for e in (edge, prof.get("totals", {}).get(pno % 2) if partless else None) if e is not None]
        if not edges:
            continue
        x0, y0, x1, y1 = seg["rect"]
        inside = [g for g in pgs[pno]["glyphs"] if x0 - 40 <= g["bb"][0] and g["bb"][2] <= x1 + 40 and y0 <= g["y"] <= y1]
        for row in lines.rows(inside):
            ws = lines.words(row)
            if not ws:
                continue
            w = ws[-1]
            b = lines.box(w)
            mark = (TOTAL if partless else MARK).match(lines.text(w))
            if mark and w[0]["sz"] >= SCRIPT_MAX * body and any(abs(b[2] - e) <= w[0]["sz"] for e in edges) and \
                    (len(ws) == 1 or b[0] - lines.box(ws[-2])[2] >= ALONE * w[0]["sz"]
                     or any(pno == pg and abs(b[1] - y) <= 3 for pg, y in close)):
                piece = _piece_of(spec["pieces"], pno, b)
                out.append({"kind": "marks", "part": piece["key"] if piece and piece["key"] != "stem" else None,
                            "page": pno, "box": b, "glyphs": [g["n"] for g in w], "text": lines.text(w), "doc": paper})
    if spec["parts"]:                                       # a stem prints no mark of a question with parts: one set
        own = {s["part"] for s in out if s["kind"] == "marks"}   # at its last line is the next part's, when that
        for s in out:                                       # prints none (old AH 2013 Q7's "1" over "(a) Define…")
            if s["kind"] != "marks" or s["part"] is not None:
                continue
            mid = (s["box"][1] + s["box"][3]) / 2
            below = [(r["rect"][1] - mid, p["key"]) for p in spec["pieces"] if p["key"] != "stem"
                     for r in p["regions"] if r["page"] == s["page"] and 0 <= r["rect"][1] - mid <= body]
            if below and min(below)[1] not in own:
                s["part"] = min(below)[1]
                own.add(s["part"])
        first = {}                                          # a mark printed on a parent's line is its first sub-part's,
        for p in spec["parts"]:                             # when that prints none (Higher Graphic Communication 2026
            if p["parent"]:                                 # Q1 (h): "State the name of the crop …  2" over "(i) Image
                first.setdefault(p["parent"], p["label"])   # 1 / Image 2", then "(ii) Describe … 2"; facts.py's rule)
        for s in out:
            if s["kind"] == "marks" and s["part"] in first and first[s["part"]] not in own:
                s["part"] = first[s["part"]]
                own.add(s["part"])
    marked = Counter(s["part"] for s in out if s["kind"] == "marks")   # a mark printed by steps ("2,2"), or one of a
    for s in out:                                           # part's (a question's without parts) marking its paragraphs
        if s["kind"] == "marks" and ("," in s["text"] or marked[s["part"]] > 1):   # (old AH Mathematics 2007 Q6's
            s["steps"] = [int(n) for n in s["text"].strip("()").split(",")]       # "2", "2", "1"): its numbers kept
    return out
