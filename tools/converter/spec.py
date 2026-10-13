"""A question's pieces, from the indexes (archived convert_common.item_spec did the same for the reflowing draft).

  spec(qid) -> {id, paper, ms, part, q, type, answer, number: {page, box}, segments, ms_segments,
                parts: [{label, parent}], pieces: [Piece], ms_pieces: [Piece]}
  Piece: {key, regions: [{page, rect}], labels: [{part, page, box, text}]}

Multiple choice: one piece, `stem`, from the question's segments. Written: `stem` plus one piece per part that prints
text (its regions); a question without parts is one `stem` piece. Marking pieces: one per scheme row with regions,
keyed by its part (which may be a parent: old Higher 2015 Q26's row belongs to (b)(ii)); a question without parts
takes its row from the scheme index (`q`). Labels go to the piece whose regions hold them (a parent without regions
prints its label on its first child's line). Bands of the question's segments that no region covers go to the piece
running on from the page before (see _fill_gaps). The scheme's boundaries keep to its table's rules: between two
questions (_ms_bounds) and two rows (_snap_rows), a boundary moves up to the rule above a first line that stands higher
than the index put it, and a boundary with no rule near it moves up above a line it would cut.
"""
import glob, hashlib, os
from converter.geometry import centre_in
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


def _attach(pieces, labels):
    for lab in labels:
        for p in pieces:
            if any(r["page"] == lab["page"] and centre_in(lab["box"], r["rect"], 1.0) for r in p["regions"]):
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
    out["ms_segments"] = _ms_bounds(paper).get(q, [])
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
    moved = {sg["page"]: sg["rect"][3] for sg, was in zip(out["ms_segments"], next(
        (x["segments"] for x in msi["written"] if x["q"] == q), [])) if sg["rect"][3] < was["rect"][3]}
    ms_pieces = [{"key": label, "regions": _within(regions, moved), "labels": []}
                 for label, regions in pidx["ms"].items() if regions]
    _attach(ms_pieces, [{"part": label, "page": lab["page"], "box": lab["rect"], "text": lab["text"]}
                        for label, lab in (pidx.get("ms_lab") or {}).items() if lab])
    out["ms_pieces"] = _snap_rows(_fill_gaps(ms_pieces, out["ms_segments"], lead_key="q"), out["ms"])
    return out


SNAP = 40.0          # pt: a marking row's boundary moves up to a table rule at most this far above it
FRAME = 6.0          # pt: the rule opening the table may lie this far above the band before a question's first part
CUT = 1.5            # pt: a glyph reaching this far across a boundary both ways is a line it cuts


_bounds = {}


def _ms_bounds(paper):
    """each written question's marking segments (the scheme index's), the boundary between two questions on one page
    moved up to the table's rule above the later one when text starts between them (its first line set higher than
    the line its number is on: a fraction's numerator) -> {q: [segment]} (copies: the index's are shared)"""
    if paper not in _bounds:
        segs = {x["q"]: [{**sg, "rect": list(sg["rect"])} for sg in x["segments"]] for x in load_ms_index(paper)["written"]}
        ms = ms_of(paper)
        if ms:
            from converter.page import pages
            order = sorted(((sg["page"], sg["rect"][1], q, sg) for q, ss in segs.items() for sg in ss), key=lambda t: t[:2])
            for (pa, _, qa, a), (pb, _, qb, b) in zip(order, order[1:]):
                if pa != pb or qa == qb or a["rect"][3] < b["rect"][1] - 1.0:
                    continue
                pg, y_b = pages(ms)[pb], b["rect"][1]
                y = max((y for y in _row_rules(pg) if max(y_b - SNAP, a["rect"][1] + 2.0) < y < y_b), default=None)
                if y is not None and any(y < g["bb"][1] < y_b for g in pg["glyphs"] if not g["c"].isspace()):
                    a["rect"][3] = b["rect"][1] = round(y - 2.0, 2)
        _bounds[paper] = segs
    return {q: [{**sg, "rect": list(sg["rect"])} for sg in ss] for q, ss in _bounds[paper].items()}


def _within(regions, moved):
    """regions cut at a question's bottom moved up ({page: y}: the next question's first line stood higher)"""
    out = []
    for r in regions:
        y = moved.get(r["page"])
        if y is None or r["rect"][3] <= y:
            out.append(r)
        elif r["rect"][1] < y:
            out.append({**r, "rect": [r["rect"][0], r["rect"][1], r["rect"][2], y]})
    return out


ROW_RULE = 0.4       # a row's rule spans this share of the page or more
JOINTS = 0.8         # share of its span a row's rule draws: an old scheme rules each column apart, gaps at the joints


def _row_rules(pg):
    """the heights of a page's row rules: its horizontal rules at one height (to a point), together spanning ROW_RULE
    of the page with gaps only at the column joints"""
    groups = []
    for d in sorted((d for d in pg["drawings"] if d["k"] == "h"), key=lambda d: d["r"][1] + d["r"][3]):
        y = (d["r"][1] + d["r"][3]) / 2
        if groups and y - groups[-1][0] <= 1.0:
            groups[-1][1].append((d["r"][0], d["r"][2]))
        else:
            groups.append([y, [(d["r"][0], d["r"][2])]])
    out = []
    for y, spans in groups:
        x0, x1 = min(a for a, _ in spans), max(b for _, b in spans)
        drawn, end = 0.0, x0
        for a, b in sorted(spans):
            if b > end:
                drawn += b - max(a, end)
                end = b
        if x1 - x0 >= ROW_RULE * pg["w"] and drawn >= JOINTS * (x1 - x0):
            out.append(y)
    return out


def _snap_rows(pieces, ms):
    """a boundary between two marking rows on a page moved up to the table's rule above it when text starts between
    the rule and the boundary: the index puts a row's boundary just above its label, and a row whose first lines
    stand above its label ("'s' or 'd' acceptable" over "(b)"; a guidance line and the mark set a little higher than
    the label, cut by the boundary) would lose them to the row before. A rule between the boundary and the lower
    row's label is the rows' border already (the label set just under it, the boundary a little above it)."""
    if not pieces or not ms:
        return pieces
    from converter.page import pages
    pgs = pages(ms)
    for p in pieces:                                      # (the index's regions are shared: copies changed)
        p["regions"] = [{**r, "rect": list(r["rect"])} for r in p["regions"]]
    regions = [(p, r) for p in pieces for r in p["regions"]]
    for p1, r1 in regions:
        for p2, r2 in regions:
            if p1 is p2 or r1["page"] != r2["page"] or abs(r1["rect"][3] - r2["rect"][1]) > 0.5:
                continue                                  # (two rows meeting: a row's own regions are one row)
            y_b, pg = r2["rect"][1], pgs[r2["page"]]
            ys = _row_rules(pg)
            label = min((lab["box"] for lab in p2["labels"] if lab["page"] == r2["page"]
                         and r2["rect"][1] - 2.0 <= lab["box"][1] <= r2["rect"][3]), key=lambda b: b[1], default=None)
            below = label[1] + label[3] if label else y_b * 2 + 4.0      # (twice the label's centre)
            if any(y_b - 2.0 <= y and 2 * y <= below for y in ys):
                continue                                  # (a rule on the boundary or above the label: as ruled)
            low = r1["rect"][1] - FRAME if p1["key"] == "q" else r1["rect"][1] + 2.0   # (the band before the first
            y = max((y for y in ys if max(y_b - SNAP, low) < y < y_b), default=None)   # part: the rule opening the
            glyphs = [g for g in pg["glyphs"] if not g["c"].isspace()]                  # table counts)
            new = None
            if y is not None and any(y < g["bb"][1] < y_b for g in glyphs):   # the rule just above: the rows' border
                new = max(round(y - 2.0, 2), r1["rect"][1])   # (a rule higher up holds the upper row's own lines);
            elif y is None:                                   # just above it, the lower row's top border
                cut = [g["bb"][1] for g in glyphs if g["bb"][1] < y_b - CUT and g["bb"][3] > y_b + CUT
                       and r2["rect"][0] <= (g["bb"][0] + g["bb"][2]) / 2 <= r2["rect"][2]]
                if cut and min(cut) - 1.0 > r1["rect"][1] + 2.0:
                    new = round(min(cut) - 1.0, 2)            # no rule to keep to: above a line it would cut
            if new is not None:
                r1["rect"] = [r1["rect"][0], r1["rect"][1], r1["rect"][2], new]
                r2["rect"] = [r2["rect"][0], new, r2["rect"][2], r2["rect"][3]]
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
            ys = _row_rules(pg)
            if any(abs(y - y_b) <= 2.0 for y in ys):
                continue                                  # (a rule on the boundary: the rows are as ruled)
            rules = [y for y in ys if max(y_b - SNAP, r1["rect"][1] + 2.0) < y < y_b]
            y = max(rules, default=None)                  # the rule just above: the rows' border (a rule higher up
            if y is not None and any(y < g["bb"][1] < y_b  # holds the upper row's own lines below it)
                                     for g in pg["glyphs"] if not g["c"].isspace()):   # (text starting between)
                y = round(y - 2.0, 2)                     # (just above it: the rule is the lower row's top border)
                r1["rect"] = [r1["rect"][0], r1["rect"][1], r1["rect"][2], y]
                r2["rect"] = [r2["rect"][0], y, r2["rect"][2], r2["rect"][3]]
    return pieces
