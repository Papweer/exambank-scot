"""A question's pieces, from the indexes (archived convert_common.item_spec did the same for the reflowing draft).

  spec(qid) -> {id, paper, ms, part, q, type, answer, number: {page, box}, segments, ms_segments,
                parts: [{label, parent}], pieces: [Piece], ms_pieces: [Piece]}
  Piece: {key, regions: [{page, rect}], labels: [{part, page, box, text}]}

Multiple choice: one piece, `stem`, from the question's segments. Written: `stem` plus one piece per part that prints
text (its regions); a question without parts is one `stem` piece. Marking pieces: one per scheme row with regions,
keyed by its part (which may be a parent: old Higher 2015 Q26's row belongs to (b)(ii)); a question without parts
takes its row from the scheme index (`q`). Labels go to the piece whose regions hold them (a parent without regions
prints its label on its first child's line). Bands of the question's segments that no region covers go to the piece
running on from the page before (see _fill_gaps).
"""
import glob, hashlib, os
import catalogue
from common import (CATALOGUE_DIR, INDEX_DIR, load_index, load_parts_index, load_ms_index, ms_of, is_mcq)


def parse_id(qid):
    """'old_higher_2015_p1_q26' -> ('old_higher_2015_paper', 1, 26)"""
    head, part, q = qid.rsplit("_", 2)
    return head + "_paper", int(part[1:]), int(q[1:])


_distinct = None


def distinct_ids():
    """the course's distinct questions (the catalogue after merge_identical), in catalogue order; kept on disk until
    the catalogue, the question indexes or the code that compares them change (it compares every pair: a second)"""
    global _distinct
    if _distinct is None:
        from converter.store import Store, module_stamp
        files = sorted(glob.glob(os.path.join(CATALOGUE_DIR, "*.json")) + glob.glob(os.path.join(INDEX_DIR, "*.json")))
        stamp = module_stamp(catalogue.__file__) + hashlib.sha1(
            "".join(f"{f}:{os.path.getsize(f)}:{os.path.getmtime(f)}" for f in files).encode()).hexdigest()
        store = Store("distinct", stamp)
        _distinct = store.get_many(["ids"]).get("ids")
        if _distinct is None:
            kept, _ = catalogue.merge_identical(catalogue.load())
            _distinct = [e["id"] for e in kept]
            store.put_many({"ids": _distinct})
    return _distinct


def _inside(box, rect, pad=1.0):
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    return rect[0] - pad <= cx <= rect[2] + pad and rect[1] - pad <= cy <= rect[3] + pad


def _attach(pieces, labels):
    for lab in labels:
        for p in pieces:
            if any(r["page"] == lab["page"] and _inside(lab["box"], r["rect"]) for r in p["regions"]):
                p["labels"].append(lab)
                break


GAP = 2.0      # pt: a band thinner than this between a segment's top and the first region is no gap


def _fill_gaps(pieces, segments, lead_key=None):
    """give each band of the question's segments that no region covers (a row running on to the next page, above the
    index's first region there) to the piece running at the end of the page before; with lead_key, a band above the
    first region on the first page becomes a piece of its own (a marking row for the whole question)"""
    if not pieces or not segments:
        return pieces
    first_page = min(sg["page"] for sg in segments)
    for sg in sorted(segments, key=lambda sg: (sg["page"], sg["rect"][1])):
        pno, (x0, top, x1, bottom) = sg["page"], sg["rect"]
        on_page = sorted(((r["rect"][1], p) for p in pieces for r in p["regions"] if r["page"] == pno), key=lambda t: t[0])
        first_top = on_page[0][0] if on_page else bottom
        if first_top - top <= GAP:
            continue
        band = {"page": pno, "rect": [x0, top, x1, first_top]}
        before = sorted((((r["page"], r["rect"][1]), p) for p in pieces for r in p["regions"] if r["page"] < pno), key=lambda t: t[0])
        if pno == first_page or not before:
            if lead_key and pno == first_page:
                pieces.insert(0, {"key": lead_key, "regions": [band], "labels": []})
        else:
            before[-1][1]["regions"].append(band)
    for p in pieces:
        p["regions"].sort(key=lambda r: (r["page"], r["rect"][1]))
    return pieces


def spec(qid):
    paper, part, q = parse_id(qid)
    entry = next(e for e in load_index(paper) if e["part"] == part and e["q"] == q)
    msi = load_ms_index(paper)
    out = {"id": qid, "paper": paper, "ms": ms_of(paper), "part": part, "q": q,
           "number": {"page": entry["page"], "box": entry["box"]}, "segments": entry["segments"],
           "ms_segments": [], "parts": [], "pieces": [], "ms_pieces": [], "answer": None}
    if is_mcq(paper, part, q):
        out["type"] = "mcq"
        out["answer"] = msi["mcq"].get(str(q))
        out["pieces"] = [{"key": "stem", "regions": entry["segments"], "labels": []}]
        return out
    out["type"] = "written"
    out["ms_segments"] = next((x["segments"] for x in msi["written"] if x["q"] == q), [])
    pidx = load_parts_index(paper).get(f"{part}_{q}") or {"stem": [], "parts": [], "ms": {}, "ms_lab": {}}
    out["parts"] = [{"label": p["label"], "parent": p["parent"]} for p in pidx["parts"]]
    if not pidx["parts"]:
        out["pieces"] = [{"key": "stem", "regions": pidx["stem"] or entry["segments"], "labels": []}]
        if out["ms_segments"]:
            out["ms_pieces"] = [{"key": "q", "regions": out["ms_segments"], "labels": []}]
        return out
    pieces = [{"key": "stem", "regions": pidx["stem"], "labels": []}] if pidx["stem"] else []
    pieces += [{"key": p["label"], "regions": list(p["regions"]), "labels": []} for p in pidx["parts"] if p["regions"]]
    _attach(pieces, [{"part": p["label"], "page": p["lab"]["page"], "box": p["lab"]["rect"], "text": p["lab"]["text"]}
                     for p in pidx["parts"] if p.get("lab")])
    out["pieces"] = _fill_gaps(pieces, entry["segments"])
    ms_pieces = [{"key": label, "regions": list(regions), "labels": []} for label, regions in pidx["ms"].items() if regions]
    _attach(ms_pieces, [{"part": label, "page": lab["page"], "box": lab["rect"], "text": lab["text"]}
                        for label, lab in (pidx.get("ms_lab") or {}).items() if lab])
    out["ms_pieces"] = _snap_rows(_fill_gaps(ms_pieces, out["ms_segments"], lead_key="q"), out["ms"])
    return out


SNAP = 40.0          # pt: a marking row's boundary moves up to a table rule at most this far above it


def _snap_rows(pieces, ms):
    """a boundary between two marking rows on a page moved up to the table's rule above it when text lies between
    the rule and the boundary: the index puts a row's boundary just above its label, and a row whose first lines
    stand above its label ("'s' or 'd' acceptable" over "(b)") would lose them to the row before"""
    if not pieces or not ms:
        return pieces
    from converter.page import pages
    pgs = pages(ms)
    for p in pieces:                                      # (the index's regions are shared: copies changed)
        p["regions"] = [{**r, "rect": list(r["rect"])} for r in p["regions"]]
    regions = [r for p in pieces for r in p["regions"]]
    for r1 in regions:
        for r2 in regions:
            if r1 is r2 or r1["page"] != r2["page"] or abs(r1["rect"][3] - r2["rect"][1]) > 0.5:
                continue
            y_b, pg = r2["rect"][1], pgs[r2["page"]]
            ys = [(d["r"][1] + d["r"][3]) / 2 for d in pg["drawings"]
                  if d["k"] == "h" and d["r"][2] - d["r"][0] >= 0.4 * pg["w"]]
            if any(abs(y - y_b) <= 2.0 for y in ys):
                continue                                  # (a rule on the boundary: the rows are as ruled)
            rules = sorted(y for y in ys if max(y_b - SNAP, r1["rect"][1] + 2.0) < y < y_b)
            for y in reversed(rules):                     # the lowest rule with text between it and the boundary
                if any(y < (g["bb"][1] + g["bb"][3]) / 2 < y_b for g in pg["glyphs"] if not g["c"].isspace()):
                    y = round(y - 2.0, 2)                 # (just above it: the rule is the lower row's top border)
                    r1["rect"] = [r1["rect"][0], r1["rect"][1], r1["rect"][2], y]
                    r2["rect"] = [r2["rect"][0], y, r2["rect"][2], r2["rect"][3]]
                    break
    return pieces
