"""The draft of one question in the block format of convert_common.py, built from the stages of the typeset package
(docs/draft_redesign.md): profile -> page model -> piece (cleaned) -> layout (tables, figures, flow) -> blocks.

A marking row is a piece of the scheme's table: its columns are cut by the table's vertical rules and named by the
header row printed on the page ("Expected response", "Max mark", "Additional guidance"); each column is drafted as a
piece of its own, set in the column's box."""
import collections, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import pymupdf
from common import load_pdf, save_json
from convert_common import CONVERT_DIR, item_spec, out_path, walk, standard_marks, standard_bullets, standard_roots
from typeset.piece import Piece, PLine
from typeset.layout import layout, FLOW_TOL, cuts, overlap, components, Region
from typeset.lines import page_lines
from typeset.glyphs import font_maps
from typeset.profile import furniture_key
from typeset import text as T
from typeset.text import Column, Ink

PNG_DPI = 110
FIG_PAD = 3            # pt of room round a figure's drawing and labels (strokes, arrow heads reach past the geometry)


class Flags:
    def __init__(self):
        self.items = []

    def add(self, code, note=""):
        self.items.append({"code": code, "note": note})


# ---------------------------------------------------------------- columns
def column_of(piece, lines):
    """the column the flow lines are set in: their common left edge, and the right edge the column's lines reach
    on the page (lines of the page that start at that edge)"""
    if not lines:
        return Column(0, piece.W)
    left = lines[0].x0                    # where the piece's text starts (option letters hang left of it)
    # the right edge of the text frame of the piece's page, measured over the document, when there is one
    frame = piece.prof.get("frames", {}).get(str(piece.regions[0]["page"])) if piece.regions else None
    if frame is not None and frame[1] > left:
        # a display line may be centred on the text or on the piece's frame from its own label (the question number
        # or part label hanging left of the text)
        outer = min((r[0] for page, r in piece.label_boxes() for reg in piece.regions if page == reg["page"] and
                     pymupdf.Rect(reg["rect"]).contains(pymupdf.Point((r[0] + r[2]) / 2, (r[1] + r[3]) / 2))), default=None)
        outer = outer if outer is not None and outer < left else None
    # the column's own edge: the lines of the page that start where its text starts reach it (a question's text box
    # can be narrower than its page's frame: lines wrap at this edge)
    right = max(l.x1 for l in lines)
    for reg in piece.regions:
        rect = pymupdf.Rect(reg["rect"])
        for l in page_lines(piece.src, reg["page"])[0]:
            if abs(l.x0 - left) <= FLOW_TOL and rect.x0 - 1 <= l.x0 and l.x1 <= rect.x1 + 1:
                right = max(right, l.x1)
    if frame is not None and frame[1] > left:
        return Column(left, max(frame[1], max(l.x1 for l in lines)), outer, wrap=right)
    return Column(left, right)


# ---------------------------------------------------------------- figures
def fig_block(piece, region, renderer, fig_dir, name, n, column):
    box = region.box
    page = load_pdf(piece.src)[region.page]
    box = pymupdf.Rect(box.x0 - FIG_PAD, box.y0 - FIG_PAD, box.x1 + FIG_PAD, box.y1 + FIG_PAD) & page.rect
    fn = f"{name}-{n}.svgz"
    if renderer is not None:
        mine = {id(g) for l in region.lines for g in l.glyphs}
        whiteouts = [pymupdf.Rect(g.x0, g.top, g.x1, g.bottom) for l in piece.lines if l.page == region.page
                     for g in l.glyphs if id(g) not in mine and not g.is_space]
        renderer.write(piece.src, page, box, whiteouts, os.path.join(fig_dir, fn))
    mid = (box.x0 + box.x1) / 2
    al = "left"
    if column is not None and column.right - column.left > 0:
        cm = (column.left + column.right) / 2
        if abs(mid - cm) <= 0.05 * (column.right - column.left):
            al = "center"
        elif box.x0 - column.left > column.right - box.x1:
            al = "right"
    return {"t": "fig", "file": fn, "w": round(box.width, 2), "h": round(box.height, 2), "page": region.page,
            "box": [round(v, 1) for v in box], "align": al}


# ---------------------------------------------------------------- tables
# what a table cell's text shows of its alignment: its own reading (center | right | None), whether it stands clear of
# the left rule, whether its margins are even, where it starts and ends, and whether it stands clear of the right rule
CellFacts = collections.namedtuple("CellFacts", "blocks align clear even x0 x1 clear_right")


def table_block(piece, t, prof, letters):
    xs, ys = t.cells
    rows = []
    cell_lines = collections.defaultdict(list)
    for l in t.lines:
        cx, cy = (l.x0 + l.x1) / 2, (l.top + l.bottom) / 2
        ci = max((i for i, x in enumerate(xs) if x <= cx), default=0)
        ri = max((i for i, y in enumerate(ys) if y <= cy), default=0)
        cell_lines[(min(ri, len(ys) - 2), min(ci, len(xs) - 2))].append(l)
    cells = collections.defaultdict(list)       # column -> [CellFacts]
    for ri in range(len(ys) - 1):
        row = []
        for ci in range(len(xs) - 1):
            ls = T.merge_rows(cell_lines.get((ri, ci), []))
            if not ls:
                row.append([]); continue
            # the cell's own box: text centred in it is centred
            col = Column(xs[ci], xs[ci + 1])
            blocks = T.paragraph_blocks(ls, col, prof, piece.ink)
            space = ls[0].glyphs[0].space
            lm = min(l.x0 for l in ls) - xs[ci]; rm = xs[ci + 1] - max(l.x1 for l in ls)
            mids, starts = [(l.x0 + l.x1) / 2 for l in ls], [l.x0 for l in ls]
            if abs(lm - rm) <= 2 * space and lm > 2 * space:
                al = "center"
            elif len(ls) >= 2 and max(mids) - min(mids) <= space and max(starts) - min(starts) > 2 * space:
                al = "center"           # lines of different widths on one centre (a wrapped heading)
            elif rm < lm and lm > 3 * space:
                al = "right"
            else:
                al = None
            for b in blocks:
                b.pop("indent", None)
                b.pop("align", None)
            cells[ci].append(CellFacts(blocks, al, lm > 2 * space, abs(lm - rm) <= space, min(l.x0 for l in ls),
                                       max(l.x1 for l in ls), rm > 2 * space))
            row.append(blocks)
        if letters:
            letter = letters.get(ri)
            row = [[{"t": "p", "runs": [{"s": letter}]}] if letter else []] + row
        if any(row):
            rows.append(row)
    # a column is aligned as a whole. Cells that all start at one x but end at different ones are set left; cells
    # that end at one x well inside the column are centred (the block format has no inset right edge); otherwise
    # a cell that reads as left but stands clear of its left rule (a coefficient hanging out left of a centred
    # variable) takes the alignment the column's other cells show
    for col_cells in cells.values():
        starts, ends = [c.x0 for c in col_cells], [c.x1 for c in col_cells]
        shared_left = len(col_cells) >= 2 and max(starts) - min(starts) <= 1 and max(ends) - min(ends) > 2
        # numbers set flush right on an edge inside the column (not on its rule) stand in its middle: centred
        # (a heading above them may end elsewhere: the cells sharing the edge are most of the column)
        edge = collections.Counter(round(e) for e in ends).most_common(1)[0][0]
        flush = [c for c in col_cells if abs(c.x1 - edge) <= 1]
        inset = {id(c) for c in flush} if len(flush) >= 2 and 3 * len(flush) >= 2 * len(col_cells) and \
            max(c.x0 for c in flush) - min(c.x0 for c in flush) > 2 and all(c.clear_right for c in flush) else set()
        votes = collections.Counter(c.align for c in col_cells if c.align)
        common = votes.most_common(1)[0][0] if votes and not shared_left else None
        for c in col_cells:
            al = c.align
            if shared_left:
                al = None
            elif id(c) in inset:
                al = "center"
            elif al is None and common and (c.clear or (c.even and common == "center")):
                al = common             # (a cell its text all but fills, evenly, follows a centred column)
            for b in c.blocks:
                if al:
                    b["align"] = al
    # the open corner of a "which row" table: no rules round its top-left cell (the row letters set left of the grid,
    # or in the grid's first column, A to E, under an empty cell with no rule on its top or left edge)
    if rows and letters and not rows[0][0] and not rows[0][1:2] == [[]]:
        rows[0][0] = None
    elif rows and not letters and rows[0] and rows[0][0] == [] and len(xs) > 2 and len(ys) > 2 and open_corner(t, xs, ys) \
            and all(len(r[0]) == 1 and "".join(x.get("s", "") for x in r[0][0].get("runs", [])).strip() in T.OPTION_LETTERS
                    for r in rows[1:]):
        rows[0][0] = None
    colw = [round(xs[i + 1] - xs[i], 1) for i in range(len(xs) - 1)]
    if letters:
        colw = [round(xs[0] - min(l.x0 for l in letters_lines(letters, piece)) + 6, 1)] + colw
    return {"t": "table", "rows": rows, "colw": colw, "rowh": [round(ys[i + 1] - ys[i], 1) for i in range(len(ys) - 1)],
            "page": t.page, "box": [round(v, 1) for v in t.box]}


def open_corner(t, xs, ys):
    """no rule along the top or the left edge of the grid's top-left cell"""
    def ruled(kind, at, lo, hi):
        return any(r.kind == kind and abs(((r.y0 + r.y1) / 2 if kind == "h" else (r.x0 + r.x1) / 2) - at) <= 2 and
                   overlap(*((r.x0, r.x1) if kind == "h" else (r.y0, r.y1)), lo, hi) > 0.5 * (hi - lo) for r in t.shapes)
    return not ruled("h", ys[0], xs[0], xs[1]) and not ruled("v", xs[0], ys[0], ys[1])


def letters_lines(letters, piece):
    return [l for l in piece.lines if l.text in letters.values()] or [piece.lines[0]]


def table_letters(piece, t, flow):
    """option letters set left of a table's rows ("which row" questions) -> {row index: letter}, their lines"""
    xs, ys = t.cells
    out, used = {}, []
    for l in piece.lines:
        if id(l) not in flow or l.text not in T.OPTION_LETTERS or l.x1 > xs[0] + 1 or l.page != t.page:
            continue
        cy = (l.top + l.bottom) / 2
        ri = max((i for i, y in enumerate(ys) if y <= cy), default=None)
        if ri is not None and ri < len(ys) - 1:
            out[ri] = l.text; used.append(l)
    return out, used


# ---------------------------------------------------------------- a piece
def text_ink(piece, rules):
    """the drawn marks that belong to the piece's text (Ink): the glyphs under its underlines and over-lines, its
    fraction bars and root signs. The lines a bar or a root sign crosses or sits beside are maths (tag 'frac')."""
    under = {id(g) for s in piece.shapes if rules.get(id(s)) == "underline" for l in piece.lines for g in l.glyphs
             if g.page == s.page and g.oy - 0.5 <= (s.y0 + s.y1) / 2 <= g.bottom + 0.5 and overlap(g.x0, g.x1, s.x0, s.x1) > 0.5 * g.w}
    over = {id(g) for s in piece.shapes if rules.get(id(s)) == "overline" for l in piece.lines for g in l.glyphs
            if g.page == s.page and g.top - 0.25 * g.size <= (s.y0 + s.y1) / 2 < g.oy and overlap(g.x0, g.x1, s.x0, s.x1) > 0.5 * g.w}
    bars = [s for s in piece.shapes if rules.get(id(s)) == "fraction"]
    for r in piece.radicals:                              # lines under a root sign or beside it are maths
        for l in piece.lines:
            if l.page == r.page and overlap(l.top, l.bottom, r.y, r.bottom) > 0 and overlap(l.x0, l.x1, r.x0 - 30, r.x1 + 30) > 0:
                l.tags.add("frac")
    for b in bars:
        y = (b.y0 + b.y1) / 2
        for l in piece.lines:
            if l.page != b.page:
                continue
            sp = piece.prof["word_high"] * (l.glyphs[0].space if l.glyphs else 3)
            above_below = overlap(l.x0, l.x1, b.x0, b.x1) > 0 and l.top - l.size <= y <= l.bottom + l.size
            beside = l.top <= y <= l.bottom and (0 <= b.x0 - l.x1 <= sp or 0 <= l.x0 - b.x1 <= sp)   # "Mean AB =" on the bar's row
            if above_below or beside:
                l.tags.add("frac")
    return Ink(under, over, bars, piece.radicals)


def piece_blocks(piece, renderer, fig_dir, name, flags, mcq=False, column=None):
    tables, figures, flow, rules, braces = layout(piece)
    for page, box in piece.drawn_glyphs:
        flags.add("drawn-glyph", f"a character drawn as an outline, not text: page {page} box {box}")
    if not hasattr(piece, "fig_text"):
        piece.fig_text = []
    piece.ink = text_ink(piece, rules)
    prof = piece.prof
    # braces: the lines level with a brace on its text side are its lines; text on its other side is its label
    brace_elems, in_brace = [], set()
    for comp, text_side in braces:
        bb = (min(s.x0 for s in comp), min(s.y0 for s in comp), max(s.x1 for s in comp), max(s.y1 for s in comp))
        level = lambda l: l.page == comp[0].page and overlap(l.top, l.bottom, bb[1], bb[3]) >= 0.5 * (l.bottom - l.top)
        members = [l for l in piece.lines if id(l) in flow and id(l) not in in_brace and level(l) and
                   (l.x1 <= (bb[0] + bb[2]) / 2 if text_side == "left" else l.x0 >= (bb[0] + bb[2]) / 2)]
        labels = [l for l in piece.lines if id(l) in flow and id(l) not in in_brace and level(l) and l not in members and
                  (l.x0 >= (bb[0] + bb[2]) / 2 if text_side == "left" else l.x1 <= (bb[0] + bb[2]) / 2)]
        if len(members) < 2:
            continue
        in_brace |= {id(l) for l in members + labels}
        brace_elems.append((members, labels, "right" if text_side == "left" else "left", bb))
    flow_lines = T.merge_rows([l for l in piece.lines if id(l) in flow and id(l) not in in_brace])
    col = column or column_of(piece, flow_lines)
    # elements in reading order: (region, y, kind, item)
    elems = [(reg_index(piece, m[0].page, bb[1]), bb[1], "brace", (m, lab, side)) for m, lab, side, bb in brace_elems]
    letter_lines = set()
    for t in tables:
        letters, used = table_letters(piece, t, flow) if mcq else ({}, [])
        letter_lines |= {id(l) for l in used}
        elems.append((reg_index(piece, t.page, t.box.y0), t.box.y0, "table", (t, letters)))
    opt_figs, figs_in_opts = option_figures(piece, figures, flow_lines) if mcq else (None, set())
    if opt_figs:                                    # (figs_in_opts: the figures the options' diagrams were cut from)
        letter_lines |= {id(l) for l, _ in opt_figs}
        y0 = min(f.box.y0 for _, f in opt_figs)
        elems.append((reg_index(piece, opt_figs[0][1].page, y0), y0, "optfigs", opt_figs))
        figures = [f for f in figures if id(f) not in figs_in_opts]
    for f in figures:
        elems.append((reg_index(piece, f.page, f.box.y0), f.box.y0, "fig", f))
    for l in flow_lines:
        if id(l) not in letter_lines:
            elems.append((l.region, l.oy, "line", l))
    elems.sort(key=lambda e: (e[0], e[1]))
    blocks, buf, nfig = [], [], 0
    def flush():
        if buf:
            blocks.extend(text_blocks(buf, col, prof, piece, mcq, flags))
            buf.clear()
    for _, _, kind, it in elems:
        if kind == "line":
            buf.append(it); continue
        flush()
        if kind == "fig":
            fb = fig_block(piece, it, renderer, fig_dir, name, nfig, col); nfig += 1
            bx = it.box
            fb["_g"] = T.box_geom(it.page, reg_index(piece, it.page, bx.y0), bx.y0, bx.y1)
            blocks.append(fb)
            piece.fig_text.append(" ".join("".join(g.c for g in l.glyphs) for l in it.lines))
        elif kind == "table":
            t, letters = it
            tb = table_block(piece, t, prof, letters)
            tb["_g"] = T.box_geom(t.page, reg_index(piece, t.page, t.box.y0), t.box.y0, t.box.y1)
            blocks.append(tb)
        elif kind == "brace":
            members, labels, side = it
            mcol = Column(min(l.x0 for l in members), col.right)
            lines_b = T.paragraph_blocks(T.merge_rows(members), mcol, prof, piece.ink)
            for b in lines_b:
                b.pop("indent", None)
            label_b = T.paragraph_blocks(T.merge_rows(labels), Column(min((l.x0 for l in labels), default=0), col.right), prof,
                                         piece.ink) if labels else []
            for b in label_b:
                b.pop("indent", None); b.pop("align", None)
            blocks.append({"t": "brace", "side": side, "lines": lines_b, "label": label_b, "_g": T.geom(sorted(members + labels, key=lambda l: (l.region, l.oy)))})
        elif kind == "optfigs":
            items = []
            for l, f in it:
                fb = fig_block(piece, f, renderer, fig_dir, name, nfig, None); nfig += 1
                piece.fig_text.append(" ".join("".join(g.c for g in x.glyphs) for x in f.lines))
                fb["align"] = "left"
                items.append([l.text, [fb]])
            top = min(min(l.top for l, _ in it), min(f.box.y0 for _, f in it))
            bottom = max(max(l.bottom for l, _ in it), max(f.box.y1 for _, f in it))
            first = it[0][0]
            blocks.append({"t": "opts", "items": items, **opts_layout([(l.x0, l.oy) for l, _ in it]),
                           "_g": T.box_geom(first.page, first.region, top, bottom)})
    flush()
    blocks = merge_opts(blocks)
    doubts = [d for b in walk(blocks) for d in b.get("_doubt", [])]
    if doubts:
        flags.add("line-break", "a line ending near the column's edge: wrapped (one paragraph) or a new line? " + "; ".join(doubts))
    return T.assign_gaps(blocks, piece)


def reg_index(piece, page, y):
    for i, reg in enumerate(piece.regions):
        r = reg["rect"]
        if reg["page"] == page and r[1] - 1 <= y <= r[3] + 1:
            return i
    return next((i for i, reg in enumerate(piece.regions) if reg["page"] == page), 0)


def option_figures(piece, figures, flow_lines):
    """multiple-choice options drawn as diagrams: letters standing alone, each nearest one figure -> ([(letter line,
    figure)] in letter order, ids of the figures they were cut from), or (None, set()). A figure holding several
    options' drawings is cut between the letters."""
    letters = [l for l in flow_lines if l.text in T.OPTION_LETTERS] + \
              [l for f in figures for l in f.lines if l.text in T.OPTION_LETTERS]
    letters = sorted({id(l): l for l in letters}.values(), key=lambda l: l.text)
    if [l.text for l in letters] != list(T.OPTION_LETTERS[:len(letters)]) or len(letters) < 3 or not figures:
        return None, set()
    first = letters[0]
    figures = [f for f in figures if f.page == first.page and f.box.y1 >= first.top - first.size or f.page > first.page]
    if not figures:
        return None, set()
    # every drawn component and label goes to the letter it is nearest to, right of or below the letter
    parts = []
    for f in figures:
        for comp in components(f.shapes):
            parts.append(("s", comp))
        for l in f.lines:
            if l not in letters:
                parts.append(("l", l))
    own = {id(l): Region("figure", [], []) for l in letters}
    def dist(box, l):
        if box[0] < l.x0 - 2 or box[1] < l.top - 2 * l.size:
            return 1e9                                      # a diagram sits right of and below its letter
        return (box[0] - l.x1) + 2 * max(0, box[1] - l.bottom)
    # drawings go to the letter they sit right of and below; then each label goes to the nearest drawing so placed
    def bx(kind, p):
        return (min(s.x0 for s in p), min(s.y0 for s in p), max(s.x1 for s in p), max(s.y1 for s in p)) if kind == "s" else (p.x0, p.top, p.x1, p.bottom)
    for kind, p in parts:
        if kind != "s":
            continue
        best = min(letters, key=lambda l: dist(bx(kind, p), l))
        if dist(bx(kind, p), best) >= 1e9:
            return None, set()
        own[id(best)].shapes += p
    def gap(a, b):
        return max(b[0] - a[2], a[0] - b[2], 0) + max(b[1] - a[3], a[1] - b[3], 0)
    for kind, p in parts:
        if kind == "s":
            continue
        box = bx(kind, p)
        best = min((l for l in letters if own[id(l)].shapes), key=lambda l: min(gap(box, (s.x0, s.y0, s.x1, s.y1)) for s in own[id(l)].shapes), default=None)
        if best is None:
            return None, set()
        own[id(best)].lines.append(p)
    out = []
    for l in letters:
        r = own[id(l)]
        if not r.shapes:
            return None, set()
        r.page = r.shapes[0].page
        out.append((l, r))
    return out, {id(f) for f in figures}


def opts_layout(letters):
    """[(x, baseline)] of the option letters in letter order -> {"cols": 2, "flow": ...} when they stand in two
    columns, else {}"""
    xs = sorted(x for x, _ in letters)
    if len(letters) < 3 or xs[-1] - xs[0] <= 3:
        return {}
    cut = max(range(len(xs) - 1), key=lambda i: xs[i + 1] - xs[i])
    if xs[cut + 1] - xs[cut] <= 3:
        return {}
    (ax, ay), (bx, by) = letters[0], letters[1]
    return {"cols": 2, **({"flow": "row"} if abs(ay - by) < 1 else {})}


def merge_opts(blocks):
    out = []
    for b in blocks:
        if b["t"] == "opts" and out and out[-1]["t"] == "opts" and b["items"] and \
                T.OPTION_LETTERS.index(b["items"][0][0]) == len(out[-1]["items"]):
            out[-1]["items"] += b["items"]
            if out[-1].get("_g") and b.get("_g"):
                out[-1]["_g"] = {"top": out[-1]["_g"]["top"], "bottom": b["_g"]["bottom"]}
        else:
            out.append(b)
    return out


def text_blocks(lines, col, prof, piece, mcq, flags):
    """flow lines between two figures or tables -> blocks; numbered statements as a list; options when the piece
    is a multiple-choice question"""
    st = T.statement_split(lines, prof)
    if st:
        i, j, items = st
        lst = {"t": "list", "items": [[word, T.paragraph_blocks(ls, Column(min(l.x0 for l in ls), col.right), prof, piece.ink)]
                                      for word, ls in items]}
        lst["_g"] = T.geom(lines[i:j])
        for _, bl in lst["items"]:
            for b in bl:
                b.pop("indent", None); b.pop("align", None)
        return text_blocks(lines[:i], col, prof, piece, mcq, flags) + [lst] + text_blocks(lines[j:], col, prof, piece, mcq, flags)
    if mcq:
        seq = T.option_split(lines, prof)
        if seq:
            first_li = seq[0][0]
            head = T.paragraph_blocks(lines[:first_li], col, prof, piece.ink)
            items = []
            for k, (li, g, letter) in enumerate(seq):
                nxt = seq[k + 1] if k + 1 < len(seq) else None
                # the option's text: from right after its letter to the next letter (same line or a later one)
                parts = []
                for lj in range(li, (nxt[0] if nxt else len(lines) - 1) + 1):
                    l = lines[lj]
                    keep = [(gg, lvl) for gg, lvl in l.items if (lj > li or gg.x0 > g.x1) and
                            not (nxt and lj == nxt[0] and gg.x0 >= nxt[1].x0) and not (nxt and lj > nxt[0])]
                    if keep and any(not gg.is_space for gg, _ in keep):
                        parts.append(PLine(keep, l.oy, l.size, l.page, l.region))
                if not parts:
                    items.append([letter, []]); continue
                ocol = Column(min(p.x0 for p in parts), col.right)
                items.append([letter, T.paragraph_blocks(parts, ocol, prof, piece.ink)])
            return head + [{"t": "opts", "items": items, **opts_layout([(g.x0, g.oy) for _, g, _ in seq]),
                            "_g": T.geom(lines[first_li:])}]
    return T.paragraph_blocks(lines, col, prof, piece.ink)


def layer_text(piece):
    return " ".join("".join(g.c for g, _ in sorted(l.items, key=lambda it: it[0].x0)) for l in piece.lines)


# ---------------------------------------------------------------- marking rows
# the header words of the schemes' tables: modern "Question | Expected response | Max mark | Additional guidance";
# old "Sample Answer and Mark Allocation | Notes | Inner Margin (the part's mark) | Outer Margin (the question's total)"
HEADER_NAMES = (("answer", re.compile(r"Expected|Sample|Answer|Response", re.I)), ("mark", re.compile(r"^(Max|mark|Marks?|Inner)$", re.I)),
                ("guidance", re.compile(r"Additional|guidance|Notes", re.I)), ("total", re.compile(r"^Outer$", re.I)))
LABEL_TEXT = re.compile(r"^(\d{1,2}\.|\([a-h]\)|\((i|ii|iii|iv|v|vi|vii|viii)\)|\([A-D]\))+$")


def ms_columns(piece):
    """the table's vertical rules in the row -> column edges, and which column is which, from the header words
    printed on the row's page (else: the widest column is the answer, narrow ones right of it the marks)"""
    vs = [s for s in piece.shapes if s.kind == "v"]
    if not vs:
        return None, None
    # a column rule runs the full height of the row (Word draws it in segments); a table inside a cell has shorter
    # rules of its own
    # a column rule starts at the row's top edge on its page (a table inside a cell starts lower) and runs a good
    # part of the way down (a figure or a merged cell may interrupt it)
    tops = {}
    for reg in piece.regions:
        tops[reg["page"]] = min(tops.get(reg["page"], 1e9), reg["rect"][1])
    first_y = collections.defaultdict(lambda: 1e9)
    cover = collections.defaultdict(float)
    for s in vs:
        key = (s.page, round((s.x0 + s.x1) / 2))
        cover[key] += s.y1 - s.y0
        first_y[key] = min(first_y[key], s.y0)
    full = collections.defaultdict(float)
    for (pg, x), h in cover.items():
        full[pg] = max(full[pg], h)
    xs = cuts(sorted({float(x) for (pg, x), h in cover.items()
                      if h >= 0.9 * full[pg] or (first_y[(pg, x)] <= tops[pg] + 3 and h >= 0.3 * full[pg])}), 2.0)
    if len(xs) < 3:
        return None, None
    names = {}
    page = piece.regions[0]["page"]
    furn = {(f["text"], f["x"], f["y"]) for f in piece.prof["furniture"]}
    repeated = lambda l: any(t == furniture_key(l.text.replace(" ", "")) and abs(x - l.x0) <= 4 and abs(y - l.oy) <= 4 for t, x, y in furn)
    for l in page_lines(piece.src, page)[0]:
        for nm, pat in HEADER_NAMES:
            # the header row: above the row, or (a row continued on a new page) repeated at the top of every page
            if pat.search(l.text) and (l.oy < piece.regions[0]["rect"][1] + 1 or repeated(l)):
                cx = (l.x0 + l.x1) / 2
                ci = max((i for i, x in enumerate(xs) if x <= cx), default=None)
                if ci is not None and ci < len(xs) - 1 and nm not in names.values():
                    names.setdefault(ci, nm)
    if "answer" not in names.values():
        # no header on this page (a row continued from the page before): the header words repeated on the
        # scheme's other pages, by their x
        for f in piece.prof["furniture"]:
            for nm, pat in HEADER_NAMES:
                if pat.search(f["text"]) and nm not in names.values():
                    ci = max((i for i, x in enumerate(xs) if x <= f["x"] + 4), default=None)
                    if ci is not None and ci < len(xs) - 1 and ci not in names:
                        names[ci] = nm
                    break
    if "answer" not in names.values():
        widths = [(xs[i + 1] - xs[i], i) for i in range(len(xs) - 1)]
        resp = max(widths)[1]
        names = {resp: "answer"}
        right = [i for w, i in widths if i > resp]
        if right:
            names[min(right, key=lambda i: xs[i + 1] - xs[i])] = "mark"
            for i in right:
                if i not in names:
                    names[i] = "guidance"
    return xs, names


def row_rules(piece, xs):
    """the y of the table's row rules: horizontal segments at one y that together span most of the table (Word
    draws a row rule in pieces, one per cell)"""
    width = collections.Counter()
    for s in piece.shapes:
        if s.kind == "h":
            width[round((s.y0 + s.y1) / 2)] += s.x1 - s.x0
    return [y for y, w in width.items() if w >= 0.6 * (xs[-1] - xs[0])]


def table_furniture(s, rule_xs, row_ys):
    """a drawing that is the table's, not the row's content: a column rule, a piece of a row rule, a joint where
    rules meet (Word's half-point squares), a cell's grey shading"""
    cx, cy = (s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2
    if s.kind == "v" and any(abs(cx - x) < 2 for x in rule_xs):
        return True
    if s.kind in ("h", "rect") and s.y1 - s.y0 <= 2 and any(abs(cy - y) <= 1.5 for y in row_ys):
        return True
    if s.x1 - s.x0 <= 2 and s.y1 - s.y0 <= 2:
        return True
    if s.kind == "rect" and s.fill is not None and s.stroke is None and min(s.fill) > 0.5 and max(s.fill) < 0.97:
        return True
    return False


def strip_row_labels(lines, letter=None, number=None):
    """the question number and part labels printed in the answer column (old schemes): lines that are only labels,
    left of where the column's text starts (the question number also printed bare, "26", where it is the question's
    own number); and in a row cut from a scheme row at its sub-item letters (A), (B), that letter where it starts
    the row"""
    if letter and lines:
        first = min(lines, key=lambda l: (l.oy, l.x0))
        base = [g for g, lvl in sorted(first.items, key=lambda it: it[0].x0) if not lvl and not g.is_space]
        if base and base[0].c == letter and (len(base) == 1 or base[1].x0 - base[0].x1 >= base[0].space * 0.5):
            drop = id(base[0])
            items = [(g, lvl) for g, lvl in first.items if id(g) != drop]
            lines = [l for l in lines if l is not first]
            if any(not g.is_space for g, _ in items):
                lines.append(PLine(items, first.oy, first.size, first.page, first.region))
    labels = [l for l in lines if LABEL_TEXT.match(l.text.replace(" ", ""))]
    rest = [l for l in lines if l not in labels]
    if not rest:
        return lines
    # where the column's text starts: the lines that do not begin with a label set apart from their text (the text
    # after the label counts), nor are the question's number printed bare
    head = {id(l): lead_label(l) for l in rest}
    bare = lambda l: number is not None and l.text.strip() == str(number)
    margin = min(((head[id(l)][0] if head[id(l)] else l.x0) for l in rest if not bare(l)), default=min(l.x0 for l in rest))
    out = []
    for l in lines:
        if l in labels and (l.x1 <= margin or l.x0 <= margin):
            continue
        if bare(l) and l.x1 < margin:
            continue                                       # the question's number, wholly left of the text
        cut = head.get(id(l))
        if cut is not None and cut[1] <= margin:
            # the question number or a label at the start of a line, left of where the text starts ("23.  v² = …")
            l = PLine([(g, lvl) for g, lvl in l.items if g.x0 >= cut[0]], l.oy, l.size, l.page, l.region)
        out.append(l)
    return out


def lead_label(l):
    """a label at the start of a line, set apart from the text after it by more than a space -> (where that text
    starts, where the label ends), else None"""
    base = [g for g, lvl in sorted(l.items, key=lambda it: it[0].x0) if not lvl and not g.is_space]
    for k in range(1, len(base)):
        a, b = base[k - 1], base[k]
        if b.x0 - a.x1 > 2 * a.space:
            text = "".join(g.c for g in base[:k])
            return (b.x0 - 0.5, a.x1) if LABEL_TEXT.match(text) else None
    return None


def draft_ms_row(spec, name, regions, renderer, fig_dir, flags):
    piece = Piece(spec["ms_paper"], regions, None).clean(marks=False)
    # the part labels the scheme prints at the start of the row (recorded by the parts index)
    piece.strip_labels([(lab["page"], lab["rect"]) for lab in (spec.get("ms_labels") or {}).values() if lab])
    lab = spec.get("ms_labels", {}).get(name)
    xs, names = ms_columns(piece)
    row = {"answer": [], "mark": None, "guidance": []}
    if xs is None:
        flags.add("ms-no-table", "no column rules: everything taken as the answer")
        piece.scheme = True
        row["answer"] = piece_blocks(piece, renderer, fig_dir, f"ms-{name}", flags)
        return row, layer_text(piece)
    by_col = collections.defaultdict(list)
    for l in piece.lines:
        cx = (l.x0 + l.x1) / 2
        ci = max((i for i, x in enumerate(xs) if x <= cx), default=-1)
        by_col[ci].append(l)
    row_ys = row_rules(piece, xs)
    layers, figs = [], []
    for ci, nm in names.items():
        if nm == "mark":
            # the max mark: the numbers of the column added up (sub-rows); "(2A)" notes the application marks
            text = re.sub(r"\(\s*\d+\s*A\s*\)", " ", " ".join(l.text for l in by_col.get(ci, [])))
            nums = re.findall(r"\d+(?:·5)?|½", text)
            if nums:
                tot = sum(0.5 if n == "½" else float(n.replace("·", ".")) for n in nums)
                row["mark"] = int(tot) if tot == int(tot) else tot
            continue
        if nm not in ("answer", "guidance"):
            continue
        sub = Piece.__new__(Piece)
        sub.__dict__.update(piece.__dict__)
        sub.lines = by_col.get(ci, [])
        if nm == "answer":
            last = name.split(".")[-1]
            sub.lines = strip_row_labels(sub.lines, last if re.fullmatch(r"[A-D]", last) else None, spec.get("q"))
        x0, x1 = xs[ci], xs[ci + 1]
        sub.shapes = [s for s in piece.shapes if x0 - 1 <= (s.x0 + s.x1) / 2 <= x1 + 1 and not table_furniture(s, xs, row_ys)]
        if not sub.lines and not sub.shapes:
            continue                                     # (a column may hold only a sketch)
        # the cell: its text starts where the row's own lines start (labels already taken off) and ends where the
        # column's longest lines on the page end (old schemes set marks inside the column, so no symmetric padding)
        left = min(l.x0 for l in sub.lines) if sub.lines else x0
        col_lines = [l for reg in regions for l in page_lines(piece.src, reg["page"])[0] if x0 < l.x0 and l.x1 < x1]
        right = max([T.core_end(l.glyphs) for l in col_lines] + [T.core_x1(l) for l in sub.lines] + [left + 1])   # marks left out
        # lines wrap where the column's lines of words end (not a bracket piece, a lone mark or the page footer)
        wrap = max([T.core_end(l.glyphs) for l in col_lines if T.prose(l)] + [T.core_x1(l) for l in sub.lines if T.prose(l)] + [left + 1])
        col = Column(left, right, wrap=min(wrap, right))
        sub.fig_text = []
        sub.scheme = True
        row[nm] = piece_blocks(sub, renderer, fig_dir, f"ms-{name}" + ("-g" if nm == "guidance" else ""), flags, column=col)
        # a drawing in a marking row is drawn working, a diagram, or a small mark (an arrow, a tick) the block format
        # cannot place: the model pass decides which
        for b in walk(row[nm]):
            if b.get("t") == "fig":
                small = b["w"] < 3 * sub.body and b["h"] < 3 * sub.body
                flags.add("scheme-figure", f"{nm} {b['file']} box {b['box']}" + (" (small: an arrow or mark?)" if small else ""))
        layers.append(layer_text(sub)); figs.append(" ".join(sub.fig_text))
    row["answer"], row["guidance"] = standard_marks(row["answer"]), standard_marks(row["guidance"])   # bold, bracketed
    row["answer"], row["guidance"] = (standard_roots(standard_bullets(row[c])) for c in ("answer", "guidance"))
    # the widths the renderer lays a scheme row out with: the label columns together, the answer, the mark, the guidance
    by_name = {nm: ci for ci, nm in names.items()}
    width = lambda nm: round(xs[by_name[nm] + 1] - xs[by_name[nm]], 1) if nm in by_name else 0
    row["colw"] = [round(xs[by_name["answer"]] - xs[0], 1) if "answer" in by_name else 0, width("answer"), width("mark"), width("guidance")]
    row["fig_text"] = " ".join(f for f in figs if f)
    return row, " ".join(layers)          # the layer of the answer and guidance columns: what the blocks must hold


# ---------------------------------------------------------------- the question
def render_png(src, regions, prefix):
    files = []
    doc = load_pdf(src)
    for i, reg in enumerate(regions):
        r = pymupdf.Rect(reg["rect"])
        if r.is_empty or r.height < 3:
            continue
        pix = doc[reg["page"]].get_pixmap(dpi=PNG_DPI, clip=r)
        fn = f"{prefix}-{i}.png"
        pix.save(fn)
        files.append(os.path.relpath(fn, CONVERT_DIR))
    return files


def draft(qid, renderer=None, write=True):
    spec = item_spec(qid)
    fig_dir = os.path.join(CONVERT_DIR, "fig", qid)
    png_dir = os.path.join(CONVERT_DIR, "png", qid)
    if write:
        os.makedirs(fig_dir, exist_ok=True); os.makedirs(png_dir, exist_ok=True)
    else:
        renderer = None
    out = {"id": qid, "type": spec["type"], "paper": spec["paper"], "answer": spec["answer"], "pieces": {}, "ms": {},
           "order": list(spec["pieces"]), "parents": spec["parents"]}
    for name, regions in spec["pieces"].items():
        flags = Flags()
        if not regions:
            out["pieces"][name] = {"blocks": [], "flags": [], "layer": "", "png": [], "heading": True}
            continue
        piece = Piece(spec["paper"], regions, spec).clean()
        blocks = standard_roots(standard_bullets(piece_blocks(piece, renderer, fig_dir, name, flags, mcq=spec["type"] == "mcq")))
        out["pieces"][name] = {"blocks": blocks, "flags": flags.items, "layer": layer_text(piece), "fig_text": " ".join(piece.fig_text),
                               "png": render_png(spec["paper"], regions, os.path.join(png_dir, name)) if write else [], "regions": regions}
        if not blocks:
            out["pieces"][name]["heading"] = True
    for name, regions in spec["ms"].items():
        flags = Flags()
        if not regions:
            out["ms"][name] = {"answer": [], "mark": None, "guidance": [], "flags": [], "layer": "", "png": []}
            continue
        row, layer = draft_ms_row(spec, name, regions, renderer, fig_dir, flags)
        out["ms"][name] = {**row, "flags": flags.items, "layer": layer,
                           "png": render_png(spec["ms_paper"], regions, os.path.join(png_dir, "ms-" + name)) if write else [], "regions": regions}
    if write:
        used = {b.get("file") for p in out["pieces"].values() for b in walk(p["blocks"])} | \
               {b.get("file") for r in out["ms"].values() for col in ("answer", "guidance") for b in walk(r[col])}
        for fn in os.listdir(fig_dir):
            if fn not in used:
                os.remove(os.path.join(fig_dir, fn))
        save_json(out_path("draft", qid + ".json"), out)
    return out


def renderer():
    from crops import SvgRenderer
    return SvgRenderer(font_maps())
