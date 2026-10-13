"""The slots of a question: where the builder puts its number, its part labels and its marks (the printed ones are
recognised and left out of the pieces' text).

  slots(spec) -> [{kind: num | label | marks, part, page, box, glyphs: [n], text, doc}]
"""
import re
from converter import lines
from converter.page import pages, by_height, band
from converter.profile import profile, ALONE
from converter.geometry import centre_in


def _glyphs_in(src, page, box, pad=0.5):
    """the printed glyphs whose centres lie in box (grown by pad), in page order"""
    return [g for _, g in band(by_height(src, page)[0], box, pad) if not g["c"].isspace() and centre_in(g["bb"], box, pad)]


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
        for p in pieces:
            for lab in p["labels"]:
                gs = _glyphs_in(src, lab["page"], lab["box"])
                if gs:
                    out.append({"kind": "label", "part": lab["part"], "page": lab["page"], "box": lines.box(gs),
                                "glyphs": [g["n"] for g in gs], "text": lines.text(gs), "doc": src})
    prof = profile(paper)                                   # marks: digits at the marks column, inside the question
    partless = not spec["parts"]                            # (its total, "(3)", is its mark: the old papers)
    for seg in spec["segments"]:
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
            mark = re.match(r"^\(?\d{1,2}\)?$" if partless else r"^\d{1,2}$", lines.text(w))
            if mark and any(abs(b[2] - e) <= w[0]["sz"] for e in edges) and \
                    (len(ws) == 1 or b[0] - lines.box(ws[-2])[2] >= ALONE * w[0]["sz"]):
                piece = _piece_of(spec["pieces"], pno, b)
                out.append({"kind": "marks", "part": piece["key"] if piece and piece["key"] != "stem" else None,
                            "page": pno, "box": b, "glyphs": [g["n"] for g in w], "text": lines.text(w), "doc": paper})
    return out
