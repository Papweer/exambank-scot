"""Page furniture (removed and remembered) and the slots (where the builder puts numbers, labels and marks).

  furniture(src) -> {page: {"glyphs": {n: reason}, "drawings": {i: reason}}}
  totals(src) -> {page: [(value, box)]}: question totals "(9)" printed next to the marks column (old and revised papers)
  slots(spec) -> [{kind: num | label | marks, part, page, box, glyphs: [n], text}]

Furniture: barcodes, the footer (page numbers, "[Turn over", paper codes), header words in header places ("MARKS",
"DO NOT WRITE IN THIS MARGIN", the marking table's column titles), fixed phrases ("Space for working and answer",
"(continued)" with its repeated number, "[BLANK PAGE]", "[END OF …]"), text and drawings repeated at the same place on
three or more pages, white text on white paper (hidden text left in the file), and the totals.
"""
import re
from collections import Counter, defaultdict
from common import FOOTER_RE, load_words, footer_y, parse_source
from converter import lines
from converter.page import pages, kept, by_height, band
from converter.profile import profile, ALONE

BARCODE = re.compile(r"barcode|bc39|3of9", re.I)
# fixed phrases, matched against a row's text without spaces (some PDFs set "[Turn over" without a space glyph)
FIXED = [re.compile(p) for p in (r"^spaceforworkingandanswer", r"\(continued\)", r"^\[blankpage\]", r"^\[endof",
                                 r"^\[turnover", r"^totalmarks?[—–-]", r"^attemptallquestions", r"^section\d+[—–-]",
                                 r"^section[a-z]$", r"^answerquestions\d+[–-]\d+", r"^donotwriteonthispage",
                                 r"^\(anadditionalgraph", r"^additionalspaceforanswers", r"^\[additional")]
MARGIN_WORDS = {"do", "not", "write", "in", "this", "margin"}          # "DO NOT WRITE IN THIS MARGIN", upper case only
HEADER_WORDS = {"question", "expected", "response", "max", "mark", "marks", "additional", "guidance", "sample", "answer", "answers",
                "and", "allocation", "notes", "inner", "outer", "margin", "commentary"}   # marking tables' column titles
CONNECTIVES = {"and"}                 # header words that make no header alone
LABELISH = re.compile(r"^(\d{1,2}\.?|\((?:[a-z]|[ivx]+|[A-D])\)|[a-z]|[ivx]+)$")
TOTAL = re.compile(r"^\((\d{1,2})\)$")
REPEATS = 3
BANDS = (0.12, 0.90, 0.085, 0.85)   # repeated furniture lives above 12% / below 90% of the height, or in a side margin
HEADER_TOP = 0.09                   # the "MARKS" header sits in the top 9% of a page


def _in_bands(b, pg):
    top, bottom, left, right = BANDS
    return b[3] < pg["h"] * top or b[1] > pg["h"] * bottom or b[2] < pg["w"] * left or b[0] > pg["w"] * right


def _row_key(row):
    b = lines.box(row)
    return lines.text(row).strip(), round(b[0]), round(b[1])


SEGMENT_GAP = 3.0   # em: a row splits into separate segments at gaps wider than this


def _segments(row):
    """a row split where its words are far apart (text set apart on one baseline is not one phrase)"""
    out, cur, prev = [], [], None
    for w in lines.words(row):
        b = lines.box(w)
        if cur and prev is not None and b[0] - prev > SEGMENT_GAP * w[0]["sz"]:
            out.append(cur); cur = []
        cur.extend(w); prev = b[2]
    if cur:
        out.append(cur)
    return [s for s in out if lines.text(s).strip()]


def _compact(t):
    return re.sub(r"\s+", "", t).lower()


@kept("furniture")
def furniture(src):
    pgs, prof = pages(src), profile(src)
    is_paper = parse_source(src)[2] == "paper"
    words_cache = load_words(src)
    out = {p: {"glyphs": {}, "drawings": {}} for p in range(len(pgs))}
    seen_rows, seen_draw, seen_top = Counter(), Counter(), Counter()
    page_rows = []
    for pno, pg in enumerate(pgs):
        rs = [r for r in lines.rows(pg["glyphs"]) if lines.text(r).strip()]
        page_rows.append(rs)
        for k in {_row_key(r) for r in rs}:
            seen_rows[k] += 1
        for t in {_compact(lines.text(r)) for r in rs if lines.box(r)[1] < BANDS[0] * pg["h"]}:
            seen_top[t] += 1                              # a running heading may sit a line higher or lower
        for k in {(round(d["r"][0]), round(d["r"][1]), round(d["r"][2]), round(d["r"][3])) for d in pg["drawings"]}:
            seen_draw[k] += 1
    for pno, pg in enumerate(pgs):
        mark = out[pno]["glyphs"]
        fy = footer_y(words_cache[pno]) if pno < len(words_cache) else pg["h"] * 0.97
        header_rows, prev = [], None
        for row in (seg for r in page_rows[pno] for seg in _segments(r)):
            t, b = lines.text(row).strip(), lines.box(row)
            c, ws = _compact(t), lines.words(row)
            reason = None
            if all(BARCODE.search(g["f"]) for g in row if not g["c"].isspace()):
                reason = "barcode"
            elif b[1] >= fy and FOOTER_RE.match(t):
                reason = "footer"
            elif any(p.search(c) for p in FIXED):
                reason = "fixed phrase"
            elif c.endswith(("]", ")", ").")) and prev is not None and prev[0] == "fixed phrase" \
                    and prev[1][:1] in "[(" and not prev[1].rstrip(".").endswith(("]", ")")) \
                    and b[1] - prev[2] < 2 * row[0]["sz"]:
                reason = "fixed phrase"                   # the second line of a bracketed phrase ("… Page 36).")
            elif seen_rows[_row_key(row)] >= REPEATS and _in_bands(b, pg):
                reason = "repeated"
            elif b[1] < BANDS[0] * pg["h"] and seen_top[_compact(lines.text(row))] >= REPEATS and len(c) >= 6:
                reason = "repeated"                       # a running heading ("2008 Physics − Higher")
            elif not is_paper and t[:1].isupper() and all(lines.text(w).lower().strip(".:") in HEADER_WORDS for w in ws) \
                    and any(lines.text(w).lower().strip(".:") not in CONNECTIVES for w in ws):
                reason = "header"                         # a marking table's column titles, repeated per table (a lone
                                                          # "AND" between two answers is no title)
            if reason:
                for g in row:
                    mark[g["n"]] = reason
                if reason in ("header", "repeated"):
                    header_rows.append(row)
                prev = (reason, c, b[3])
                continue
            prev = None
            sideways = tuple(row[0]["dir"]) != (1.0, 0.0)
            for w in ws:                                  # header and margin words, word by word
                wt, wb = lines.text(w), lines.box(w)
                low = wt.lower().strip(".")
                if (low == "marks" and (wb[3] < pg["h"] * HEADER_TOP or wb[0] > pg["w"] * BANDS[3])) or \
                        (wt.isupper() and low in MARGIN_WORDS and (wb[0] > pg["w"] * BANDS[3] or sideways)):
                    for g in w:
                        mark[g["n"]] = "header"
            if not is_paper and any(lines.text(w).lower() == "continued" for w in ws):
                lead = []                                 # "12. (b) continued": the label of a row continued from a page before
                for w in ws:
                    lead.append(w)
                    if lines.text(w).lower() == "continued":
                        break
                    if not LABELISH.match(lines.text(w)):
                        lead = []
                        break
                for w in lead:
                    for g in w:
                        mark[g["n"]] = "continued"
            for w in (ws if is_paper else []):            # totals: "(9)" at the totals column
                m = TOTAL.match(lines.text(w))
                edge = prof["totals"].get(pno % 2)
                if m and edge is not None and abs(lines.box(w)[2] - edge) <= w[0]["sz"]:
                    for g in w:
                        mark[g["n"]] = "total"
        fills = [d["r"] for d in pg["drawings"] if d["fill"]] + [im["r"] for im in pg["pictures"]]
        for g in pg["glyphs"]:                        # white text on white paper (hidden text left in the file)
            if g["col"] == "#ffffff":
                cx, cy = (g["bb"][0] + g["bb"][2]) / 2, (g["bb"][1] + g["bb"][3]) / 2
                if not any(r[0] <= cx <= r[2] and r[1] <= cy <= r[3] for r in fills):
                    mark[g["n"]] = "hidden"
        bands = _header_bands(header_rows)
        for i, d in enumerate(pg["drawings"]):
            if any(y0 <= d["r"][1] and d["r"][3] <= y1 for y0, y1 in bands):
                out[pno]["drawings"][i] = "header"          # the header's shading and rules
                continue
            if seen_draw[(round(d["r"][0]), round(d["r"][1]), round(d["r"][2]), round(d["r"][3]))] >= REPEATS and _in_bands(d["r"], pg):
                out[pno]["drawings"][i] = "repeated"
    return out


def _header_bands(rows, join=20.0, below=8.0, above=4.0):
    """the vertical bands of the page's header rows, clustered (rows within `join` pt are one header)"""
    bands = []
    for b in sorted(lines.box(r) for r in rows):
        if bands and b[1] - bands[-1][1] <= join:
            bands[-1][1] = max(bands[-1][1], b[3])
        else:
            bands.append([b[1], b[3]])
    return [(y0 - above, y1 + below) for y0, y1 in bands]


@kept("totals")
def totals(src):
    """{page: [(value, box)]} of the question totals (kept: it reads every page)"""
    out = defaultdict(list)
    for pno, pg in enumerate(pages(src)):
        f = furniture(src)[pno]["glyphs"]
        by_n = {g["n"]: g for g in pg["glyphs"]}
        tot = [by_n[n] for n, r in f.items() if r == "total"]
        for row in lines.rows(tot):
            for w in lines.words(row):
                m = TOTAL.match(lines.text(w))
                if m:
                    out[pno].append((int(m.group(1)), lines.box(w)))
    return out


def _glyphs_in(src, page, box, pad=0.5):
    """the printed glyphs whose centres lie in box (grown by pad), in page order"""
    return [g for _, g in band(by_height(src, page)[0], box, pad) if not g["c"].isspace()
            and box[0] - pad <= (g["bb"][0] + g["bb"][2]) / 2 <= box[2] + pad and box[1] - pad <= (g["bb"][1] + g["bb"][3]) / 2 <= box[3] + pad]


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
