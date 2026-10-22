"""A question's pieces, from the indexes.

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
from common import (CLASSIFICATION_DIR, INDEX_DIR, load_parts_index, load_ms_index, ms_segments, ms_of, is_mcq,
                    question_entry)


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
        files = sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json")) + glob.glob(os.path.join(INDEX_DIR, "*.json")))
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
LEAD_MIN = 10.0  # pt: a band above a scheme's first row thinner than this, holding words, is no row of its own but the
                 # top of that row's line (a fraction's numerator over the old AH schemes' "1 a  v = ds/dt": they rule
                 # no rows; an empty one is the gap above a modern scheme's table)


def _inked(src, band):
    """some word of the document lies in the band"""
    from common import load_words
    x0, y0, x1, y1 = band["rect"]
    return any(w[3] > y0 + 0.5 and w[1] < y1 - 0.5 and w[2] > x0 and w[0] < x1 for w in load_words(src)[band["page"]]["words"])


def _crossed(src, page, y):
    """a picture or a drawing of the page crossing the line at y (by more than CUT both ways), not the page's furniture
    (the margin's rules cross every line)"""
    from converter.furniture import furniture
    from converter.page import pages
    pg, fu = pages(src)[page], furniture(src)[page]["drawings"]
    return any(b[1] < y - CUT and b[3] > y + CUT
               for b in [p["r"] for p in pg["pictures"]] + [d["r"] for i, d in enumerate(pg["drawings"]) if i not in fu])


def _fill_gaps(pieces, segments, lead_key=None, src=None):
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
            if lead_key and pno == first_page and on_page and first_top - top < LEAD_MIN and src and _inked(src, band):
                r = next(r for r in on_page[0][1]["regions"] if r["page"] == pno and r["rect"][1] == first_top)
                r["rect"] = [r["rect"][0], top, r["rect"][2], r["rect"][3]]
            elif lead_key and pno == first_page:
                pieces.insert(0, {"key": lead_key, "regions": [band], "labels": []})
            elif not lead_key and pno == first_page and on_page and src and _inked(src, band):
                r = next(r for r in on_page[0][1]["regions"] if r["page"] == pno and r["rect"][1] == first_top)
                r["rect"] = [r["rect"][0], top, r["rect"][2], r["rect"][3]]   # (a paper's: what its index region
                                                            # starts above the first part's line for, the first part's:
                                                            # old AH Mathematics 2011 Q4's matrix row over "4. (a)")
        elif not lead_key and on_page and (on_page[0][1] is before[-1][1] or (src and _crossed(src, pno, first_top))):
                                                            # the same piece's region under it, on the paper: one
            r = next(r for r in on_page[0][1]["regions"]    # region (a figure beside a "(continued)" heading reaches
                     if r["page"] == pno and r["rect"][1] == first_top)   # into the band: AH 2020 Q16's graph; a
                                                            # scheme's band holds its table's header); or a picture or
                                                            # drawing of the region under it reaching up into the band:
                                                            # the band its region's (Higher Graphic Communication 2017
                                                            # Q1 (d)'s handlebars at a page's top)
            r["rect"] = [r["rect"][0], top, r["rect"][2], r["rect"][3]]
        elif (band := _past_header(src, band) if lead_key and src else band) is not None:
            before[-1][1]["regions"].append(band)           # (never a scheme page's repeated header: its words
                                                            # furniture, its shading and rules would show as an empty
                                                            # row, old AH Chemistry's set lower on each page)
    for p in pieces:
        p["regions"].sort(key=lambda r: (r["page"], r["rect"][1]))
    return pieces


def _past_header(src, band):
    """a scheme page's band less the repeated header it prints at its top: the band as it is unless all its text is
    that header's (a "(continued)" line is its row's) and it has no picture; else what lies under the header if
    anything is drawn there (the empty foot of a row run on: revised Higher 2012 Q22's cells), or None"""
    from converter.furniture import furniture
    from converter.page import pages
    pg, fu = pages(src)[band["page"]], furniture(src)[band["page"]]
    x0, y0, x1, y1 = band["rect"]
    within = lambda b, top=y0: x0 <= (b[0] + b[2]) / 2 <= x1 and top <= (b[1] + b[3]) / 2 <= y1
    text = [g for g in pg["glyphs"] if not g["c"].isspace() and within(g["bb"])]
    if not text or any(fu["glyphs"].get(g["n"]) not in ("header", "repeated") for g in text) \
            or any(within(p["r"]) for p in pg["pictures"]):
        return band
    foot = max([g["bb"][3] for g in text] + [d["r"][3] for i, d in enumerate(pg["drawings"])
                                             if within(d["r"]) and fu["drawings"].get(i) in ("header", "repeated")])
    if any(within(d["r"], foot) for i, d in enumerate(pg["drawings"]) if i not in fu["drawings"]):
        return {**band, "rect": [x0, foot, x1, y1]}
    return None


def spec(qid):
    paper, part, q = parse_id(qid)
    entry = question_entry(paper, part, q)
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
    out["ms_segments"] = _ms_bounds(paper).get((part, q), [])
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
    out["pieces"] = _snap_parts(_fill_gaps(pieces, entry["segments"], src=paper), paper)
    moved = {sg["page"]: sg["rect"][3] for sg, was in zip(out["ms_segments"], ms_segments(msi, part, q))
             if sg["rect"][3] < was["rect"][3]}
    ms_pieces = [{"key": label, "regions": _within(regions, moved), "labels": []}
                 for label, regions in pidx["ms"].items() if regions]
    if not ms_pieces and out["ms_segments"]:            # (a scheme labelling none of the paper's parts marks the
        ms_pieces = [{"key": "q", "regions": out["ms_segments"], "labels": []}]   # question whole: old AH
                                                        # Mathematics 2009 Q13's (i) and (ii), its scheme shown empty)
    _attach(ms_pieces, [{"part": label, "page": lab["page"], "box": lab["rect"], "text": lab["text"]}
                        for label, lab in (pidx.get("ms_lab") or {}).items() if lab])
    out["ms_pieces"] = _snap_rows(_fill_gaps(ms_pieces, out["ms_segments"], lead_key="q", src=out["ms"]), out["ms"])
    return out


SNAP = 40.0          # pt: a marking row's boundary moves up to a table rule at most this far above it
LONE = 14.0          # pt: an item alone on its line this close above a part's boundary may be the next part's
TOUCH = 6.0          # pt: ... when the next part's ink reaches within this of its foot, under or beside it
TALL = 20.0          # pt: an item taller than this is no glyph (a rule, a figure)
FRAME = 6.0          # pt: the rule opening the table may lie this far above the band before a question's first part
CUT = 1.5            # pt: a glyph reaching this far across a boundary both ways is a line it cuts


_bounds = {}


def _ms_bounds(paper):
    """each written question's marking segments (the scheme index's), the boundary between two questions on one page
    moved up to the table's rule above the later one when text starts between them (its first line set higher than
    the line its number is on: a fraction's numerator), never above the earlier one's text (that rule its own row's:
    the later one would take it, Higher Computing Science 2023 Q1 into Q2's) -> {q: [segment]} (copies: the index's
    are shared)"""
    if paper not in _bounds:
        segs = {(x["part"], x["q"]): [{**sg, "rect": list(sg["rect"])} for sg in x["segments"]]
                for x in load_ms_index(paper)["written"]}
        from converter.page import pages
        ms = ms_of(paper)
        order = sorted(((sg["page"], sg["rect"][1], q, sg) for q, ss in segs.items() for sg in ss), key=lambda t: t[:2])
        for (pa, _, qa, a), (pb, _, qb, b) in zip(order, order[1:]):
            if pa != pb or qa == qb or a["rect"][3] < b["rect"][1] - 1.0:
                continue
            pg, y_b = pages(ms)[pb], b["rect"][1]
            y = max((y for y in _row_rules(pg) if max(y_b - SNAP, a["rect"][1] + 2.0) < y < y_b), default=None)
            if y is None:
                continue
            inked = [g["bb"] for g in pg["glyphs"] if not g["c"].isspace()]
            if any(y < bb[1] < y_b for bb in inked) and any(a["rect"][1] < bb[1] and bb[3] < y for bb in inked):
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


def _snap_parts(pieces, paper):
    """a boundary between two parts on a page moved up above what the part below prints over it: an item (a glyph,
    or a drawing no taller than a glyph) just above the boundary, alone on its line in the part above and touching
    the part below's ink (2019's formulas, drawn as outlines: a power's "2" over d²y/dx², set higher than the index's
    boundary under (a)'s dy/dx, went with (a), and stood alone between the parts once they were drawn apart)"""
    from converter.page import pages
    from converter.furniture import furniture
    pgs, fu = pages(paper), furniture(paper)
    for p in pieces:                                      # (the index's regions are shared: copies changed)
        p["regions"] = [{**r, "rect": list(r["rect"])} for r in p["regions"]]
    regions = [(p, r) for p in pieces for r in p["regions"]]
    for p1, r1 in regions:
        for p2, r2 in regions:
            if p1 is p2 or r1["page"] != r2["page"] or abs(r1["rect"][3] - r2["rect"][1]) > 0.5:
                continue
            pg, f, y_b = pgs[r1["page"]], fu[r1["page"]], r2["rect"][1]
            items = [g["bb"] for g in pg["glyphs"] if not g["c"].isspace() and g["n"] not in f["glyphs"]] + \
                    [d["r"] for i, d in enumerate(pg["drawings"]) if d["k"] == "shape" and i not in f["drawings"]]
            upper = [b for b in items if centre_in(b, r1["rect"])]
            lower = [b for b in items if centre_in(b, r2["rect"])]
            lone = [b for b in upper if y_b - LONE <= (b[1] + b[3]) / 2 and b[3] - b[1] <= TALL
                    and not any(o is not b and min(o[3], b[3]) - max(o[1], b[1]) > 0.3 * (b[3] - b[1]) for o in upper)
                    and any(o[0] < b[2] + 2.0 and o[2] > b[0] - 2.0 and o[1] < b[3] + TOUCH and o[3] > b[1] for o in lower)]
            if not lone:
                continue
            new = round(min(b[1] for b in lone) - 0.5, 2)
            moving = [b for b in upper if (b[1] + b[3]) / 2 >= new]
            if new > r1["rect"][1] + 2.0 and all(any(b is m for m in lone) for b in moving):
                r1["rect"] = [r1["rect"][0], r1["rect"][1], r1["rect"][2], new]
                r2["rect"] = [r2["rect"][0], new, r2["rect"][2], r2["rect"][3]]
    return pieces


def _snap_rows(pieces, ms):
    """a boundary between two marking rows on a page moved up to the table's rule above it when text starts between
    the rule and the boundary: the index puts a row's boundary just above its label, and a row whose first lines
    stand above its label ("'s' or 'd' acceptable" over "(b)"; a guidance line and the mark set a little higher than
    the label, cut by the boundary) would lose them to the row before. A rule between the boundary and the lower
    row's label is the rows' border already (the label set just under it, the boundary a little above it)."""
    if not pieces:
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
