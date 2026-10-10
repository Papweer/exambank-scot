"""Drawings -> figures and tables: classifying the clusters of drawings (table grid, figure, fraction bar, rules),
growing a figure's box to take in its labels, merging split figures, underlines, and a table block from a ruled
grid. Depends on draft_lines and draft_math."""
import collections, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from draft_spans import grow, clusters, union_rect
from draft_lines import OPTION_LETTERS, group_lines, line_runs, raw_runs
from draft_math import math_like, rough_tex


def classify_clusters(piece, flags):
    """shape clusters -> ('table', rect, shapes) | ('figure', rect, shapes) | ('rules', ...) | ('fracbar', rect)"""
    out = []
    shapes = [s for _, s in piece.shapes]
    for group in clusters(shapes):
        r = union_rect(group)
        hs = [s for s in group if s.kind == "h"]
        vs = [s for s in group if s.kind == "v"]
        others = [s for s in group if s.kind in ("other", "image", "rect")]
        xs = sorted({round(s.rect.x0) for s in vs})
        ys = sorted({round(s.rect.y0) for s in hs})
        inside = [s for s in piece.spans if r.contains(pymupdf.Point((s.x0 + s.x1) / 2, s.cy))]
        if len(xs) >= 2 and len(ys) >= 2 and not others and inside:
            out.append(("table", r, group))
        elif not others and not vs and hs and all(s.rect.width < max(90, 0.5 * piece.W) for s in hs) and (len(hs) <= 2 or r.height < 3):
            over = lambda s, h: s.x0 < h.rect.x1 + 2 and s.x1 > h.rect.x0 - 2
            prose = lambda s: len(re.findall(r"[A-Za-z]{3,}", s.text)) >= 2
            # an underline hugs the baseline of a word; a fraction bar sits a third of a line under a short numerator
            wordy = lambda s: re.search(r"[A-Za-z]{2,}", s.text) is not None
            through = any(((s.base - 0.05 * s.size < h.rect.y0 < s.base + 0.3 * s.size and wordy(s)) or (prose(s) and s.y0 < h.rect.y0 < s.y1))
                          and over(s, h) and s.size >= 0.86 * piece.body for h in hs for s in piece.spans)
            # a numerator sits above the bar; a lone digit's baseline may touch it (the ½ of a formula)
            centred = lambda s, h: abs((s.x0 + s.x1) / 2 - (h.rect.x0 + h.rect.x1) / 2) < 0.25 * h.rect.width + 2 and \
                s.x1 - s.x0 < 1.5 * h.rect.width + 4                 # a prose numerator sits centred on its bar and is about as wide
            lone_digit = lambda s, h: s.text.strip().isdigit() and h.rect.width < 1.2 * s.size       # the 1 of a ½ touches its bar
            above = any((-0.3 if lone_digit(s, h) else 0.15) * s.size < h.rect.y0 - s.base < 1.4 * s.size and over(s, h) and (not prose(s) or centred(s, h)) for h in hs for s in piece.spans)
            below = any(0.5 * s.size < s.base - h.rect.y1 < 2.0 * s.size and over(s, h) and (not prose(s) or centred(s, h)) for h in hs for s in piece.spans)
            # a short bar just over a single letter in a line of text is an overline (mean velocity)
            overline = any(overline_of(s, h, piece.spans) for h in hs for s in piece.spans)
            if above and below and not through and not overline:
                out.append(("fracbar", r, group))
            else:
                out.append(("rules", r, group))       # underlines, short separators
        elif not others and not vs and hs and (all(s.rect.width > 0.4 * piece.W for s in hs) or (len(hs) == 1 and r.height < 3) or r.height < 8):
            out.append(("rules", r, group))           # ruled answer lines, separators, a lone underline
        elif r.width < 3 or r.height < 3 or (r.height < 8 and r.width > 0.5 * piece.W):
            out.append(("rules", r, group))
        else:
            out.append(("figure", r, group))
    return out


def merge_figures(found, gap=40):
    """figure clusters closer than gap are one figure (a diagram split by a label or an arrow); two or more single
    rules of the same width and position (energy levels, a ladder of lines) are a figure too"""
    figs = [(k, r, g) for k, r, g in found if k == "figure"]
    rest = []
    singles = [(k, r, g) for k, r, g in found if k == "rules" and len(g) == 1 and g[0].kind == "h" and 30 < r.width]
    for k, r, g in found:
        if k == "figure" or (k, r, g) in singles:
            continue
        rest.append((k, r, g))
    while singles:
        k, r, g = singles.pop(0)
        same = [(k2, r2, g2) for k2, r2, g2 in singles if abs(r2.x0 - r.x0) < 4 and abs(r2.x1 - r.x1) < 4]
        if same:
            for it in same:
                singles.remove(it)
            figs.append(("figure", union_rect(g + [x for _, _, g2 in same for x in g2]), g + [x for _, _, g2 in same for x in g2]))
        else:
            rest.append((k, r, g))
    def side_by_side(a, b):                      # drawings level with each other (a planet and its star) are one figure
        ov = min(a.y1, b.y1) - max(a.y0, b.y0)
        return ov > 0.5 * min(a.height, b.height) and min(a.height, b.height) > 20 and min(a.width, b.width) > 40    # not a brace
    merged = True
    while merged and len(figs) > 1:
        merged = False
        for i in range(len(figs)):
            for j in range(i + 1, len(figs)):
                if grow(figs[i][1], gap / 2).intersects(grow(figs[j][1], gap / 2)) or side_by_side(figs[i][1], figs[j][1]):
                    figs[i] = ("figure", union_rect([figs[i][1], figs[j][1]]), figs[i][2] + figs[j][2])
                    figs.pop(j); merged = True
                    break
            if merged:
                break
    return rest + figs


def figure_box(piece, r, used, left, within=None):
    """grow a figure's box to take in its labels: rotated runs, runs mostly inside the box, short runs beside it
    (axis titles, leader-line labels); prose lines and option letters at the left margin stay out. `within(span)`
    says whether a span may be this figure's label (one option's diagram among a column of them)."""
    box = pymupdf.Rect(r)
    if within is not None:
        used = used | {id(s) for s in piece.spans if not within(s)}     # a view: the caller's set is untouched
    lines = group_lines([s for s in piece.spans if id(s) not in used and not s.rot], piece.body)     # a rotated run is a label
    words = lambda ln: len(re.findall(r"[A-Za-z]{3,}", ln["text"]))
    # prose: a long wordy line, or a wordy line starting at the text margin (the tail of a paragraph above a graph);
    # the margin is where the wordy lines mostly start
    def garbled(ln):                      # labels set glyph by glyph, overlapping: never prose
        sp = ln["spans"]
        return len(sp) >= 3 and sum(1 for i, a in enumerate(sp) for b in sp[i + 1:] if a.x1 - b.x0 > 1 and b.x1 - a.x0 > 1) >= 2
    # prose starts at or left of the figure (labels right of a figure may be wordy too, and set the margin only when
    # nothing starts left of it)
    wordy_lines = [ln for ln in lines if words(ln) >= 3 and not garbled(ln)]
    starts = collections.Counter(round(ln["x0"]) for ln in wordy_lines if ln["x0"] <= box.x0 + 10) or \
        collections.Counter(round(ln["x0"]) for ln in wordy_lines)
    # the leftmost start shared by two or more wordy lines: a block of labels right of a figure may be the most common
    repeated = [x for x, n in starts.items() if n >= 2]
    margin = min(repeated) if repeated else (starts.most_common(1)[0][0] if starts else left)
    words2 = lambda ln: len(re.findall(r"[A-Za-z]{2,}", ln["text"]))
    long_prose = lambda ln: len(ln["text"]) > 40 and words(ln) >= 3
    def margin_prose(i, ln):
        """a short wordy line at the margin is prose when it has three words, or two words next to a prose line
        (a paragraph's tail or head); a lone two-word line there is a figure label ("frictionless track")"""
        if abs(ln["x0"] - margin) >= 3 or words2(ln) < 2:
            return False
        if words2(ln) >= 3:
            return True
        near = [lines[j] for j in (i - 1, i + 1) if 0 <= j < len(lines) and abs(lines[j]["base"] - ln["base"]) < 1.8 * piece.body]
        return any(long_prose(x) or (words(x) >= 3 and abs(x["x0"] - margin) < 3) for x in near)
    prose_starts = {round(l["x0"]) for l in lines if words(l) >= 3 and not garbled(l)}      # a label may precede the first line
    lead_in = lambda ln: any(abs(ln["x0"] - x) < 3 for x in prose_starts) and ln["text"].rstrip().endswith(":") and words2(ln) >= 1   # "Calculate:"
    caption = lambda ln: re.fullmatch(r"\(?not to scale\)?\.?", ln["text"].strip(), re.I) is not None   # always a figure's own
    prose_lines = [ln for i, ln in enumerate(lines) if not garbled(ln) and not caption(ln) and (long_prose(ln) or margin_prose(i, ln) or lead_in(ln))]
    # the short last line of a paragraph ("table.") sits at the margin right under a prose line
    right = max((ln["x1"] for ln in lines), default=0)
    for i, ln in enumerate(lines):
        if ln in prose_lines or not re.search(r"[.?!:]$", ln["text"].strip()):
            continue
        prev = lines[i - 1] if i > 0 else None
        # the tail of a paragraph: right under a prose line that ran to the right margin, starting at its margin
        after_prose = prev is not None and prev in prose_lines and 0 < ln["base"] - prev["base"] < 1.8 * piece.body and \
            prev["x1"] > right - 0.25 * (right - left) and (abs(ln["x0"] - margin) < 3 or abs(ln["x0"] - prev["x0"]) < 40)
        opens_lower = i == 0 and abs(ln["x0"] - margin) < 3 and re.match(r"^[a-z]", ln["text"].strip()) is not None
        if after_prose or opens_lower:
            prose_lines.append(ln)
    prose = {id(s) for ln in prose_lines for s in ln["spans"]}
    garbage = {id(s) for ln in lines if garbled(ln) for s in ln["spans"]}
    taken = set()
    for _ in range(4):
        changed = False
        for s in piece.spans:
            if id(s) in used or id(s) in prose:
                continue
            sb = pymupdf.Rect(s.x0, s.y0, s.x1, s.y1)
            inter = sb & grow(box, 8)
            frac = inter.get_area() / max(sb.get_area(), 0.01) if not inter.is_empty else 0
            short = len(s.text.strip()) <= 24 or id(s) in garbage
            option_letter = s.text.strip() in OPTION_LETTERS and s.x0 < left + 20
            if re.fullmatch(r"\s*\(\s*(\d|½|1½)\s*\)\s*", s.text):            # a mark "(1)" beside a brace is never a label
                continue
            beside = short and not option_letter and not (sb & pymupdf.Rect(box.x0 - 45, box.y0 - 28, box.x1 + 45, box.y1 + 28)).is_empty
            if s.rot or frac > 0.6 or (short and frac > 0.3) or beside:
                used.add(id(s)); taken.add(id(s)); box = union_rect([box, sb]); changed = True
        if not changed:
            break
    return box, taken


def overline_of(s, h, spans=()):
    """h is a bar drawn over a letter of the short span s ("v" of "vt": mean velocity): short, just above the
    x-height, and the span's line carries text to the left of the bar (a denominator sits alone under its bar)"""
    beside = any(o is not s and abs(o.base - s.base) < 2 and o.x1 < h.rect.x0 - 1 and s.x0 - o.x1 < 3 * s.size and o.text.strip()
                 for o in spans)
    numerator = any(o is not s and 0.1 * o.size < h.rect.y0 - o.base < 0.8 * o.size and o.x0 < h.rect.x1 + 2 and o.x1 > h.rect.x0 - 2
                    and o.text.strip() for o in spans)             # text sitting on the bar from above: a fraction after all
    return 1 <= len(s.text.strip()) <= 3 and s.text.strip().isalpha() and h.rect.width < 1.6 * s.size and \
        0.55 * s.size < s.base - h.rect.y0 < 1.3 * s.size and s.x0 - 2 < (h.rect.x0 + h.rect.x1) / 2 < s.x1 + 2 and beside and not numerator


def attach_underlines(piece, found):
    """short rules just under a baseline are underlines, recorded on the spans they run beneath; a short bar over a
    single letter is its overline"""
    for kind, r, group in found:
        if kind != "rules":
            continue
        for h in group:
            if h.kind != "h" or h.rect.width > 0.5 * piece.W:
                continue
            for s in piece.spans:
                if s.x0 < h.rect.x1 + 2 and s.x1 > h.rect.x0 - 2 and s.base - 0.05 * s.size < h.rect.y0 < s.base + 0.3 * s.size \
                        and s.size >= 0.86 * piece.body:
                    s.ul.append((h.rect.x0, h.rect.x1))
                elif overline_of(s, h, piece.spans):
                    s.ov.append((h.rect.x0, h.rect.x1))


def pad_box(box, page):
    """a little room round a figure: stroke widths and arrow heads reach past the geometry's bbox"""
    return pymupdf.Rect(max(page.rect.x0, box.x0 - 3), max(page.rect.y0, box.y0 - 3), min(page.rect.x1, box.x1 + 3), min(page.rect.y1, box.y1 + 3))


def fig_align(piece, box, right=None):
    """where the figure sits in the text column: left, center or right"""
    xs = [s for s in piece.spans if not s.rot]
    if not xs:
        return "left"
    left = min(s.x0 for s in xs)
    text_right = max(s.x1 for s in xs)
    right = max(right, text_right) if right is not None else text_right      # old papers set text past the margin guess
    mid = (left + right) / 2
    if abs((box.x0 + box.x1) / 2 - mid) < 0.08 * (right - left):
        return "center"
    return "right" if box.x0 - left > right - box.x1 + 20 else "left"


def text_whiteouts(piece, box, used, page_no):
    """boxes of the text that is not the figure's own but lies inside its crop (the tail of a paragraph beside a
    graph): painted over so the crop does not repeat what the blocks print"""
    out = []
    for s in piece.spans:
        if id(s) in used or s.page != page_no:
            continue
        sb = pymupdf.Rect(s.x0, s.y0, s.x1, s.y1)
        if not (sb & box).is_empty:
            out.append(pymupdf.Rect(s.x0 - 1, s.y0 - 1, s.x1 + 1, s.y1 + 1))
    return out


def table_block(piece, r, group, used, flags, bi):
    """cells from the rule grid; each cell's spans become one paragraph"""
    xs = sorted({round(s.rect.x0, 1) for s in group if s.kind == "v"})
    ys = sorted({round(s.rect.y0, 1) for s in group if s.kind == "h"})
    xs = dedupe(xs); ys = dedupe(ys)
    if r.x0 < xs[0] - 3: xs.insert(0, r.x0)
    if r.x1 > xs[-1] + 3: xs.append(r.x1)
    if r.y0 < ys[0] - 3: ys.insert(0, r.y0)
    if r.y1 > ys[-1] + 3: ys.append(r.y1)
    cells = {}
    inside = []
    for s in piece.spans:
        if id(s) in used:
            continue
        p = pymupdf.Point((s.x0 + s.x1) / 2, s.cy)
        if not r.contains(p):
            continue
        ci = max(i for i, x in enumerate(xs) if x <= p.x + 0.5) if any(x <= p.x + 0.5 for x in xs) else 0
        ri = max(i for i, y in enumerate(ys) if y <= p.y + 0.5) if any(y <= p.y + 0.5 for y in ys) else 0
        cells.setdefault((ri, ci), []).append(s)
        used.add(id(s)); inside.append(s)
    nrows, ncols = len(ys) - 1, len(xs) - 1
    colw = [round(xs[i + 1] - xs[i], 1) for i in range(ncols)]
    rowh = [round(ys[i + 1] - ys[i], 1) for i in range(nrows)]
    aligns = {}
    letters = {}
    for s in piece.spans:
        if id(s) in used or s.text.strip() not in OPTION_LETTERS or len(s.text.strip()) != 1:
            continue
        if r.x0 - 60 < s.x1 <= r.x0 + 2 and r.y0 <= s.cy <= r.y1:
            ri = max((i for i, y in enumerate(ys) if y <= s.cy), default=None)
            if ri is not None and ri < nrows:
                letters[ri] = s; used.add(id(s)); inside.append(s)
    rows = []
    for ri in range(nrows):
        row = [[{"t": "p", "runs": [{"s": letters[ri].text.strip()}]}] if ri in letters else []] if letters else []
        for ci in range(ncols):
            sp = cells.get((ri, ci), [])
            if sp:
                lines = group_lines(sp, piece.body)
                cx0, cx1 = xs[ci], xs[ci + 1]
                tx0, tx1 = min(s.x0 for s in sp), max(s.x1 for s in sp)
                if abs((tx0 + tx1) / 2 - (cx0 + cx1) / 2) < max(4, 0.12 * (cx1 - cx0)) and tx0 - cx0 > 4:
                    aligns[(ri, ci)] = "center"
                elif cx1 - tx1 < 6 and tx0 - cx0 > 8:
                    aligns[(ri, ci)] = "right"
                elif tx1 - tx0 > 0.72 * (cx1 - cx0):
                    aligns[(ri, ci)] = None                     # text that fills the cell says nothing about alignment
                blocks = [{"t": "p", "runs": line_runs(ln, piece.body)} for ln in lines]
                blocks = [b for b in blocks if b["runs"]]
                for ln, b in zip(lines, blocks):
                    if math_like(ln, in_table=True) and len(ln["spans"]) > 1:
                        b["t"], b["tex"], b["raw"] = "math", rough_tex(ln), raw_runs(ln)
                        b.pop("runs", None)
                        flags.add("maths-in-table", ln["text"], bi)
                row.append(blocks)
            else:
                row.append([])
        if any(row):
            rows.append(row)
        else:
            rowh[ri] = None
    rowh = [h for h in rowh if h is not None]
    # a column is aligned as most of its body cells are (the header follows the body); a column with no body text
    # (to be filled in by the candidate) is aligned as its header
    for ci in range(ncols):
        votes = collections.Counter(aligns.get((ri, ci), "left") for ri in range(1, nrows) if (ri, ci) in cells and aligns.get((ri, ci), "left") is not None)
        al = votes.most_common(1)[0][0] if votes else (aligns.get((0, ci)) or "left")
        for ri, row in enumerate(rows):
            cell_al = (aligns.get((0, ci)) or al) if ri == 0 else al          # a header is often centred over left-set text
            if cell_al != "left":
                for b in row[ci + (1 if letters else 0)]:         # the option letters, when present, are column 0
                    b["align"] = cell_al
    # the open corner: a "which row" table whose top-left cell has no rules on its outer sides is drawn without it
    if rows and rows[0] and not letters and not rows[0][0]:
        edge_v = any(s.kind == "v" and abs(s.rect.x0 - xs[0]) < 3 and s.rect.y0 < ys[1] - 2 for s in group)
        edge_h = any(s.kind == "h" and abs(s.rect.y0 - ys[0]) < 3 and s.rect.x0 < xs[1] - 2 for s in group)
        if not edge_v and not edge_h:
            rows[0][0] = None
    if letters:
        colw = [max(12.0, min(s.x1 - s.x0 for s in letters.values()) + 12)] + colw
    if letters:
        flags.add("option-table", "option letters as the first column", bi)
    if any(s.unknown for s in inside):
        flags.add("unknown-glyph", "in table", bi)
    return {"t": "table", "rows": rows, "colw": colw, "rowh": rowh, "page": piece.regions[0]["page"], "box": [round(v, 1) for v in r]}


def dedupe(vals, tol=2.5):
    out = []
    for v in vals:
        if not out or v - out[-1] > tol:
            out.append(v)
    return out
