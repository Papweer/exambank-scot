"""Phase 4, step 1: the automatic draft of a question as text blocks.

  python tools/convert_draft.py dev            the development bank (tools/convert_banks.json)
  python tools/convert_draft.py test           the test bank
  python tools/convert_draft.py modern_2019_p2_q8
  python tools/convert_draft.py dev --show     also print the draft as readable text

For every piece of the question (see convert_common.py) the text layer (PyMuPDF "dict" spans), the drawings and the
images inside its regions are turned into blocks: paragraphs with bold / italic / superscript / subscript runs,
multiple-choice options, tables from ruled grids, figures (clusters of drawings with the labels inside them, cropped
as SVG) and display maths (lines that are operators, stacked small runs or fraction bars: left as a `math` block with
a rough LaTeX draft and the positioned glyphs for the model). Every block that needs a closer look carries a flag.
Marking rows are split into their columns (expected response / max mark / additional guidance) by the table rules.

The draft is layered, bottom up:
  draft_spans.py    spans and drawings of a page region; tall-bracket pieces merged into one span
  draft_lines.py    spans -> lines (scripts attached) -> styled runs; a line's margin, indent, alignment, gap
  draft_math.py     maths lines, rough LaTeX, fractions, brackets
  draft_figures.py  drawing clusters -> figures (with their labels), tables, fraction bars, underlines
  draft_blocks.py   lines -> paragraphs, options, maths, brace groups, flowed round the figures and tables
  this file         a piece: furniture stripped, figures and tables found, the text flowed; a marking row split into
                    its columns and each column drafted as a piece; the files written
"""
import argparse, collections, math, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import SITE_DIR, HEADER_WORDS, load_pdf, load_json, save_json, parse_source
from convert_common import CONVERT_DIR, bank_ids, item_spec, out_path, block_text, walk
from crops import SvgRenderer
from draft_spans import FONT_MAPS, spans_in, shapes_in, merge_bracket_pieces
from draft_lines import LABEL_RE, OPTION_LETTERS, body_size, group_lines, line_runs, strip_leading_labels
from draft_spans import union_rect, clusters
from draft_figures import classify_clusters, merge_figures, figure_box, attach_underlines, pad_box, fig_align, text_whiteouts, table_block, dedupe
from draft_blocks import Flags, flow

PNG_DPI = 110
MARKS_COLUMN = 34                     # the width of the marks column at the right of a question's text (pt)
SPACE_CAPTION = ("space", "for", "working", "and", "answer")
FURNITURE_RE = re.compile(r"^(\[Turn over|\[END OF|page \d+$|Page \w+$|\[X\d|\*X\d|\(continued\)|MARKS$|Marks$|DO NOT( WRITE)?( IN)?( THIS)?( MARGIN)?$|WRITE IN( THIS)?( MARGIN)?$|THIS( MARGIN)?$|MARGIN$|SECTION [AB]\b|Write your answers to questions|SPACE FOR ANSWER)")
OLD_SCHEME_YEAR = 2015                # schemes before this print the marks inside the response column


# ---------------------------------------------------------------- a piece
class Piece:
    """all the material of one piece of a question: spans, shapes, page geometry"""

    def __init__(self, doc, src, regions, spans=None, shapes=None, merge=True):
        self.src = src
        self.regions = regions
        self.W = doc[regions[0]["page"]].rect.width if regions else 595
        self.right = max(reg["rect"][2] for reg in regions) if regions else self.W
        self.top = min(reg["rect"][1] for reg in regions) if regions else 0
        self.fig_text = ""
        if spans is None:
            spans, shapes = [], []
            for reg in regions:
                page = doc[reg["page"]]
                spans += spans_in(page, reg["rect"], reg["page"], src)
                shapes += [(reg["page"], s) for s in shapes_in(page, reg["rect"])]
        if merge:                                      # a marking row merges per column (its own text size and lines)
            spans = merge_brackets(spans, shapes)
        self.spans, self.shapes = spans, shapes
        self.body = body_size(spans)

    def column(self, spans, x0, x1, rule_xs, row_ys):
        """the piece of one marking-scheme column: its spans and the drawings wholly within it, without the
        table's own rules (a row rule is drawn in pieces, one per label column; a column rule in segments)"""
        on_rule = lambda s: any(abs(s.rect.x0 - x) < 2 or abs(s.rect.x1 - x) < 2 for x in rule_xs)
        on_row = lambda s: any(abs(s.rect.y0 - y) <= 1 for y in row_ys)
        keep = lambda s: x0 - 3 <= s.rect.x0 and s.rect.x1 <= x1 + 3 and not on_rule(s) and \
            (s.kind != "h" or (s.rect.width < 0.9 * (x1 - x0) and not on_row(s)))
        sub = Piece(None, self.src, [], spans, [(p, s) for p, s in self.shapes if keep(s)])
        sub.W, sub.right, sub.top, sub.regions = self.W, self.right, self.top, self.regions
        sub.body = body_size(spans) if spans else self.body      # the column's own text size (maths set smaller than the labels)
        return sub


def merge_brackets(spans, shapes):
    """tall-bracket glyph pieces -> one span per bracket (draft_spans), the fraction bars among the drawings telling
    an ordinary bracket in a denominator from a tall one"""
    bars = [sh.rect for _, sh in shapes if sh.kind == "h" and sh.rect.width < 90]
    return merge_bracket_pieces(spans, body_size(spans), bars)


def strip_furniture(piece, spec, flags):
    """drop the question number, the marks column, captions and page furniture from a question piece's spans"""
    kept = []
    number_box = spec["number_box"]
    for ln in group_lines(piece.spans, piece.body):
        text = ln["text"]
        if FURNITURE_RE.match(text) and len(ln["spans"]) <= 6:
            continue                                               # a line that is page furniture
        if text.lower().split()[:5] == list(SPACE_CAPTION):
            continue
        spans = list(ln["spans"])
        # the marks column: a short number (or a bracketed total) ending the line, well to the right of the text
        while spans and re.fullmatch(r"\(?\d{1,2}\)?", spans[-1].text.strip()) and spans[-1].x0 > 0.72 * piece.W and \
                (len(spans) == 1 or spans[-1].x0 - spans[-2].x1 > 28 or (spans[-1].bold and spans[-1].x0 > piece.right - MARKS_COLUMN)):
            spans.pop()
        for i, s in enumerate(spans):
            t = s.text.strip()
            if not t:
                continue
            if t.upper() in HEADER_WORDS and s.x0 > piece.right - 40:
                continue
            if s.page == number_box[4] and abs(s.x0 - number_box[0]) < 8 and abs(s.y0 - number_box[1]) < 5 and re.match(rf"^{spec['q']}([.,]|$)", t):
                rest = re.sub(rf"^{spec['q']}[.,]?\s*", "", t)             # 'N.' or merged 'N.(a)'
                if i + 1 < len(spans) and spans[i + 1].text.strip() in (".", ",") and spans[i + 1].x0 - s.x1 < 4:
                    spans[i + 1].with_text("")                              # the full stop set as its own span
                if not rest:
                    continue
                s.with_text(s.text[len(s.text) - len(rest):])
            if not s.text.strip():
                continue
            if s.unknown:
                flags.add("unknown-glyph", f"{s.unknown} unreadable character(s) in {s.text!r}")
            kept.append(s)
    piece.spans = kept


def is_brace(r, group, piece, x0, x1):
    """a thin, tall drawing beside lines of text in a scheme column: a brace grouping them (with its tick)"""
    return r.height > 1.5 * piece.body and r.width < 0.3 * (x1 - x0) and all(sh.rect.width < 0.12 * (x1 - x0) or sh.rect.height < 3 for sh in group)


def record_brace(r, piece, braces, flags):
    """a brace's side and extent; the short spans on its outer side are its labels"""
    side = "right" if any(s.x1 <= r.x0 + 2 and r.y0 - piece.body <= s.base <= r.y1 + piece.body for s in piece.spans) else "left"
    for s in piece.spans:
        outer = s.x0 >= (r.x0 + r.x1) / 2 - 1 if side == "right" else s.x1 <= (r.x0 + r.x1) / 2 + 1
        if outer and r.y0 - piece.body <= s.base <= r.y1 + piece.body and len(s.text.strip()) <= 30:
            s.bl = True
    braces.append({"y0": r.y0, "y1": r.y1, "x": r.x0, "side": side})
    flags.add("brace", f"a brace {side} of the lines at y={r.y0:.0f}-{r.y1:.0f}")


def option_figures(piece, r, group, left):
    """a multiple-choice question whose options are diagrams: the option letters at the left margin level with the
    drawing -> [(letter span, the shapes of its diagram)] or None. Each diagram is a connected cluster of drawings
    (the figure merged them by proximity); a cluster belongs to the letter whose band, cut midway between the
    letters, holds its middle."""
    letters = sorted((s for s in piece.spans if s.text.strip() in OPTION_LETTERS and len(s.text.strip()) == 1 and s.x0 < left + 20
                      and r.y0 - piece.body <= s.base <= r.y1 + piece.body), key=lambda s: s.base)
    if len(letters) < 2 or [s.text.strip() for s in letters] != list(OPTION_LETTERS[:len(letters)]):
        return None
    cuts = [(a.base + b.base) / 2 for a, b in zip(letters, letters[1:])]
    band = lambda y: sum(1 for c in cuts if y >= c)
    mine = [[] for _ in letters]
    for part in clusters(group):
        box = union_rect(part)
        mine[band((box.y0 + box.y1) / 2)] += part
    if not all(mine):
        return None
    def gap(s, sh):                                          # the distance between a span's box and a drawing's
        return math.hypot(max(sh.rect.x0 - s.x1, s.x0 - sh.rect.x1, 0), max(sh.rect.y0 - s.y1, s.y0 - sh.rect.y1, 0))
    def nearest(s):                                          # a label belongs to the diagram whose drawings it is closest to
        return min(range(len(mine)), key=lambda i: min(gap(s, sh) for sh in mine[i]))
    return [(letter, shapes, (lambda i: lambda s: nearest(s) == i)(i)) for i, (letter, shapes) in enumerate(zip(letters, mine))]


def piece_blocks(piece, doc, renderer, flags, fig_dir, prefix, column=None, mcq=False, strip=None):
    """the blocks of a piece: figures and tables found among the drawings, then the text flowed round them.
    `column` is the (x0, x1) of a scheme column: figures are clipped to it, a thin tall drawing beside lines of
    text is a brace. `strip(lines)` edits the lines before the flow (a question piece's part labels).
    -> (blocks, the lines as grouped (for the text layer), table span ids, figure span ids)"""
    used, table_ids, pending, braces = set(), set(), [], []
    left = min((s.x0 for s in piece.spans), default=0)
    found = merge_figures(classify_clusters(piece, flags))
    attach_underlines(piece, found)
    nfig = lambda: sum(1 for _, b in pending if b["t"] == "fig") + sum(1 for _, b in pending if b["t"] == "opts" for _ in b["items"])
    def fig_box(r, group, within=None):
        """the box of the figure whose drawings are `group`: grown to its labels (those `within` allows), padded"""
        box, taken = figure_box(piece, r, used, left, within)
        used.update(taken)
        page_no = next(p for p, s in piece.shapes if s in group)
        box = pad_box(box, doc[page_no])
        if column:
            box = pymupdf.Rect(max(box.x0, column[0] + 1.5), box.y0, min(box.x1, column[1] - 1.5), box.y1)     # never the column rules
        return box
    def fig_block(r, group, align=None, n=None, within=None, box=None):
        """crop the figure whose drawings are `group` -> the fig block, file number n"""
        box = box or fig_box(r, group, within)
        page_no = next(p for p, s in piece.shapes if s in group)
        fn = f"{prefix}-{nfig() if n is None else n}.svgz"
        renderer.write(piece.src, doc[page_no], box, text_whiteouts(piece, box, used, page_no), os.path.join(fig_dir, fn))
        if not column:
            inside = [s.text.strip() for s in piece.spans if id(s) in used and box.contains(pymupdf.Point((s.x0 + s.x1) / 2, s.cy))]
            if any(len(t) > 24 for t in inside):
                flags.add("text-in-figure", "; ".join(t for t in inside if len(t) > 24)[:120])
        return box, {"t": "fig", "file": fn, "w": round(box.width, 2), "h": round(box.height, 2), "page": page_no, "box": [round(v, 1) for v in box],
                     "align": align or ("left" if column else fig_align(piece, box, piece.right - MARKS_COLUMN))}
    for kind, r, group in found:
        if kind == "figure" and column and is_brace(r, group, piece, *column):
            record_brace(r, piece, braces, flags)
        elif kind == "figure" and mcq and (opts := option_figures(piece, r, group, left)):
            items = []                                   # one crop per option, its letter outside the crop
            boxes = [fig_box(union_rect(mine), mine, within) for _, mine, within in opts]
            for i, b in enumerate(boxes):                # a crop stops short of the next option's box
                if i > 0 and b.y0 < boxes[i - 1].y1:
                    b.y0 = boxes[i - 1].y1 = (b.y0 + boxes[i - 1].y1) / 2
            for (letter, mine, _), box in zip(opts, boxes):
                used.add(id(letter))
                items.append([letter.text.strip(), [fig_block(union_rect(mine), mine, "left", nfig() + len(items), box=box)[1]]])
            pending.append((r.y0, {"t": "opts", "items": items}))
            flags.add("option-figures", f"{len(items)} options drawn as diagrams")
        elif kind == "figure":
            box, block = fig_block(r, group)
            pending.append((box.y0, block))
        elif kind == "table":
            before = set(used)
            pending.append((r.y0, table_block(piece, r, group, used, flags, None)))
            table_ids |= used - before
        elif kind == "fracbar" and not column:
            flags.add("fraction-bar", f"at y={r.y0:.0f}")
    rest = [s for s in piece.spans if id(s) not in used]
    rot = [s for s in rest if s.rot]
    if rot and not column:
        flags.add("rotated-text", "; ".join(s.text.strip() for s in rot)[:100])
    lines = group_lines([s for s in rest if not s.rot], piece.body)
    # the right edge of the text column: a scheme column's rule, else where the piece's own lines reach (old papers
    # set the text well short of the page's marks column)
    col_right = column[1] - 4 if column else min(piece.right - MARKS_COLUMN, max((ln["x1"] for ln in lines), default=piece.right))
    for ln in lines:
        ln["col_right"] = col_right
    if strip:
        lines = strip(lines)
    bars = [r for kind, r, _ in found if kind == "fracbar"]      # lines adjacent to a fraction bar are maths
    for ln in lines:
        if any(abs(ln["base"] - b.y0) < 1.6 * piece.body and ln["x0"] < b.x1 + 40 and ln["x1"] > b.x0 - 40 for b in bars):
            ln["frac"] = True
    layer_lines = [dict(ln, spans=list(ln["spans"])) for ln in lines]        # the flow takes an option's letter off its line
    blocks = flow(lines, pending, piece.body, flags, bars, mcq, braces)
    return blocks, layer_lines, table_ids, used - table_ids


def draft_piece(doc, spec, name, regions, renderer, flags, fig_dir):
    """-> (blocks, layer text, the text inside the figures)"""
    piece = Piece(doc, spec["paper"], regions)
    strip_furniture(piece, spec, flags)
    blocks, lines, table_ids, fig_ids = piece_blocks(piece, doc, renderer, flags, fig_dir, name, mcq=spec["type"] == "mcq",
                                                     strip=lambda lines: strip_leading_labels(lines, spec, name))
    ordered = sorted(piece.spans, key=lambda s: (s.page, round(s.base), s.x0))
    # the layer in character order (a decimal point set as its own glyph lands inside its number), labels stripped
    layer = " ".join("".join(r.get("s", "") for r in line_runs(ln, piece.body, stack=False)) for ln in lines) + " " + \
            " ".join(s.text for s in ordered if id(s) in table_ids)
    fig_text = " ".join(s.text for s in ordered if id(s) in fig_ids or s.rot)
    return blocks, layer, fig_text


# ---------------------------------------------------------------- marking rows
def ms_columns(piece):
    """x positions of the marking table's vertical rules -> column edges (None: no table). The rules come in
    segments per row; a column is an x where the segments add up to most of the tallest column's height and
    start at the row's top rule, so neither a sketch graph's axis nor a table inside the row counts."""
    heights, starts = collections.Counter(), collections.defaultdict(lambda: 1e9)
    for _, sh in piece.shapes:
        if sh.kind == "v" and sh.rect.height > 4:
            heights[round(sh.rect.x0)] += sh.rect.height
            starts[round(sh.rect.x0)] = min(starts[round(sh.rect.x0)], sh.rect.y0)
    if not heights:
        return None
    top = max(heights.values())
    row_top = min((sh.rect.y0 for _, sh in piece.shapes if sh.kind == "h"), default=piece.top)
    xs = dedupe(sorted(float(x) for x, h in heights.items() if h >= 0.6 * top and starts[x] <= row_top + 3), 4)
    return xs if len(xs) >= 3 else None


def ms_layout(cols):
    """which columns are which: the widest is the expected response, the narrow ones right of it hold the marks,
    the wide ones after that the guidance. -> {resp, marks, answer: (x0, x1), guidance: (x0, x1) | None, colw}"""
    widths = [(cols[i + 1] - cols[i], i) for i in range(len(cols) - 1)]
    resp = next((i for w, i in widths if w > 100), max(widths)[1])
    marks = sorted(i for w, i in widths if i > resp and w < 70)
    wide_right = [i for w, i in widths if i > resp and w >= 70]
    guidance = (cols[wide_right[0]], cols[wide_right[-1] + 1]) if wide_right else None
    mark_w = (cols[marks[0] + 1] - cols[marks[0]]) if marks else 40
    colw = [round(cols[resp] - cols[0], 1), round(cols[resp + 1] - cols[resp], 1), round(mark_w, 1),
            round(guidance[1] - guidance[0], 1) if guidance else 0]
    return {"resp": resp, "marks": marks, "answer": (cols[resp], cols[resp + 1]), "guidance": guidance, "colw": colw}


def column_of(cols, s):
    cx = (s.x0 + s.x1) / 2
    for i in range(len(cols) - 1):
        if cols[i] <= cx < cols[i + 1]:
            return i
    return len(cols) - 1 if cx >= cols[-1] else -1


def read_mark(marks, cols, first_narrow, flags):
    """the max mark from the spans of the first marks column: the numbers add up (sub-rows (A), (B)...); the
    "(nA)" note beside a mark is not one"""
    text = " ".join(s.text.strip() for s in marks if column_of(cols, s) == first_narrow)
    nums = re.findall(r"\d+|½", re.sub(r"\(\s*\d+\s*A\s*\)", "", text))
    if not nums:
        if marks:
            flags.add("ms-mark-unreadable", text)
        return None
    mark = sum(0.5 if n == "½" else int(n) for n in nums)
    return int(mark) if float(mark).is_integer() else mark


def strip_ms_labels(answer, spec, name, cols, resp, old_format):
    """the question number and part labels printed inside the response column (old schemes) are dropped; in
    old-format schemes the marks at the right of the column become bold "(n)" runs"""
    lab = spec["ms_labels"].get(name)
    for s in answer:
        if lab and s.page == lab["page"] and abs(s.x0 - lab["rect"][0]) < 6 and abs(s.y0 - lab["rect"][1]) < 6:
            s.with_text(re.sub(r"^\s*" + LABEL_RE.pattern[1:-1] + r"\s*", "", s.text))
    if answer:
        left = min(s.x0 for s in answer)
        for s in answer:
            if s.x0 < left + 45 and re.fullmatch(rf"\s*({spec['q']}\.|" + LABEL_RE.pattern[1:-1] + r")\s*", s.text):
                s.with_text("")
    answer = [s for s in answer if s.text.strip()]
    if old_format:
        for s in answer:
            if re.fullmatch(r"\s*\(?(½|1½|2½|\d)(\s+or\s+0)?\)?\s*", s.text) and s.x1 > cols[resp + 1] - 30 and s.x0 > cols[resp] + 60:
                s.as_mark()
    return answer


def draft_ms_row(doc, spec, name, regions, renderer, flags, fig_dir):
    """-> ({answer, mark, guidance, colw?}, layer text)"""
    piece = Piece(doc, spec["ms_paper"], regions, merge=False)
    if not piece.spans:
        return {"answer": [], "mark": None, "guidance": []}, ""
    for s in piece.spans:
        if s.unknown:
            flags.add("unknown-glyph", f"{s.unknown} unreadable character(s) in {s.text!r}")
    lines = group_lines(piece.spans, piece.body)
    piece.spans = [s for ln in lines if not (FURNITURE_RE.match(ln["text"]) and len(ln["spans"]) <= 3) for s in ln["spans"]]
    old_format = parse_source(spec["paper"])[1] < OLD_SCHEME_YEAR
    cols = ms_columns(piece)
    if cols:
        lay = ms_layout(cols)
        by_col = collections.defaultdict(list)
        for s in piece.spans:                       # columns left of the response hold the number and part labels: dropped
            by_col[column_of(cols, s)].append(s)
        answer = strip_ms_labels(by_col[lay["resp"]], spec, name, cols, lay["resp"], old_format)
        marks = [s for i in lay["marks"] for s in by_col[i]]
        guidance = [s for i, sp in by_col.items() if i > lay["resp"] and i not in lay["marks"] for s in sp]
        mark = read_mark(marks, cols, lay["marks"][0] if lay["marks"] else None, flags)
        if old_format:
            flags.add("ms-old-format", "marks per point inside the response; check the max mark")
        columns = {"answer": lay["answer"], "guidance": lay["guidance"] or (1e9, 1e9)}
    else:
        flags.add("ms-no-table", "marking scheme without column rules; everything taken as the answer")
        answer = [s for s in piece.spans if not (s.x0 < piece.W * 0.2 and (LABEL_RE.match(s.text.strip()) or re.fullmatch(rf"{spec['q']}[.,]?", s.text.strip())))]
        guidance, mark = [], None
        columns = {"answer": (-1e9, 1e9), "guidance": (1e9, 1e9)}
    # a row rule is drawn in pieces (one per label column): the pieces at one y add up to most of the table
    widths = collections.Counter()
    for _, sh in piece.shapes:
        if sh.kind == "h":
            widths[round(sh.rect.y0)] += sh.rect.width
    table_w = (cols[-1] - cols[0]) if cols else piece.W
    row_ys = {y for y, w in widths.items() if w >= 0.6 * table_w}
    row, offsets, layer_spans = {"answer": [], "mark": mark, "guidance": []}, {}, []
    for col, spans in (("answer", answer), ("guidance", guidance)):
        x0, x1 = columns[col]
        sub = piece.column(spans, x0, x1, cols or [], row_ys)
        sub.spans = merge_brackets(sub.spans, sub.shapes)
        blocks, lines, table_ids, _ = piece_blocks(sub, doc, renderer, flags, fig_dir, f"ms-{name}" + ("-g" if col == "guidance" else ""), column=(x0, x1))
        row[col] = blocks
        layer_spans += [s for ln in lines for s in ln["spans"]] + [s for s in spans if id(s) in table_ids]
        # where the column's first line sits below the row's top rule (compared across the columns below)
        offsets[col] = min(ln["base"] for ln in lines) - piece.top if lines and cols else None
    # a column whose first line starts level with a later line of the other column keeps that offset as a gap
    oa, og = offsets["answer"], offsets["guidance"]
    if oa is not None and og is not None:
        for col, extra in (("answer", oa - og), ("guidance", og - oa)):
            blocks = row[col]
            if extra > 0.6 * piece.body and blocks and blocks[0]["t"] != "fig" and "gap" not in blocks[0]:
                blocks[0]["gap"] = round(extra)
    if cols:
        row["colw"] = lay["colw"]
    layer = " ".join(s.text for s in sorted(layer_spans, key=lambda s: (s.page, round(s.base), s.x0)))
    return row, layer


# ---------------------------------------------------------------- rendering the originals
def render_png(doc, regions, path_prefix):
    files = []
    for i, reg in enumerate(regions):
        page = doc[reg["page"]]
        r = pymupdf.Rect(reg["rect"])
        if r.is_empty or r.height < 3:
            continue
        pix = page.get_pixmap(dpi=PNG_DPI, clip=r)
        fn = f"{path_prefix}-{i}.png"
        pix.save(fn)
        files.append(os.path.relpath(fn, CONVERT_DIR))
    return files


class NullRenderer:
    """stands in for the SvgRenderer when the draft is wanted without its files (the tests)"""
    def write(self, *a, **kw):
        pass


# ---------------------------------------------------------------- main
def draft(qid, renderer=None, write=True):
    """the draft of one question: tools/convert/draft/<id>.json, png/<id>/ (the originals), fig/<id>/ (the crops).
    With write=False nothing is written and the item is only returned (renderer unused)."""
    spec = item_spec(qid)
    doc, mdoc = load_pdf(spec["paper"]), load_pdf(spec["ms_paper"])
    fig_dir = os.path.join(CONVERT_DIR, "fig", qid)
    png_dir = os.path.join(CONVERT_DIR, "png", qid)
    if write:
        os.makedirs(fig_dir, exist_ok=True); os.makedirs(png_dir, exist_ok=True)
    else:
        renderer = NullRenderer()
    pngs = (lambda d, regions, prefix: render_png(d, regions, prefix)) if write else (lambda d, regions, prefix: [])
    out = {"id": qid, "type": spec["type"], "paper": spec["paper"], "answer": spec["answer"], "pieces": {}, "ms": {},
           "order": list(spec["pieces"]), "parents": spec["parents"]}
    for name, regions in spec["pieces"].items():
        flags = Flags()
        if not regions:
            out["pieces"][name] = {"blocks": [], "flags": [], "layer": "", "png": [], "heading": True}
            continue
        blocks, layer, fig_text = draft_piece(doc, spec, name, regions, renderer, flags, fig_dir)
        out["pieces"][name] = {"blocks": blocks, "flags": flags.items, "layer": layer, "fig_text": fig_text,
                               **({"heading": True} if not blocks and not layer.strip() else {}),
                               "png": pngs(doc, regions, os.path.join(png_dir, name)), "regions": regions}
    for name, regions in spec["ms"].items():
        flags = Flags()
        row, layer = draft_ms_row(mdoc, spec, name, regions, renderer, flags, fig_dir)
        out["ms"][name] = {**row, "flags": flags.items, "layer": layer,
                           "png": pngs(mdoc, regions, os.path.join(png_dir, "ms-" + name)), "regions": regions}
    if write:
        for fn in os.listdir(fig_dir):          # figures from an earlier run that this one did not write
            if not any(b.get("file") == fn for b in all_blocks(out)):
                os.remove(os.path.join(fig_dir, fn))
        save_json(out_path("draft", qid + ".json"), out)
    return out


def all_blocks(item):
    for p in item["pieces"].values():
        yield from walk(p["blocks"])
    for r in item["ms"].values():
        yield from walk(r["answer"]); yield from walk(r["guidance"])


def show(item):
    """the draft as readable text"""
    def fmt(blocks, ind="  "):
        lines = []
        for b in blocks:
            if b["t"] == "p":
                lines.append(ind + ("[c] " if b.get("align") else "") + "".join(fmt_run(r) for r in b["runs"]))
            elif b["t"] == "math":
                lines.append(ind + "$$ " + b["tex"])
            elif b["t"] == "fig":
                lines.append(ind + f"[fig {b['file']} {b['w']}x{b['h']}]")
            elif b["t"] == "table":
                lines.append(ind + "[table]")
                for row in b["rows"]:
                    lines.append(ind + "  | " + " | ".join(block_text(c).strip() for c in row))
            elif b["t"] == "opts":
                for letter, bl in b["items"]:
                    lines.append(ind + f"{letter}  " + " / ".join(fmt(bl, "")))
            elif b["t"] == "brace":
                lines.append(ind + f"[brace {b['side']}] " + " / ".join(fmt(b["label"], "")))
                lines += fmt(b["lines"], ind + "  ")
        return lines
    out = [f"=== {item['id']} ({item['type']})" + (f" answer {item['answer']}" if item["answer"] else "")]
    for name in item["order"]:
        p = item["pieces"][name]
        out.append(f"--- {name}" + (" (heading)" if p.get("heading") else "") + (f"   flags: {[f['code'] for f in p['flags']]}" if p["flags"] else ""))
        out += fmt(p["blocks"])
    for name, r in item["ms"].items():
        out.append(f"--- ms {name}  mark={r['mark']}" + (f"   flags: {[f['code'] for f in r['flags']]}" if r["flags"] else ""))
        out += fmt(r["answer"])
        if r["guidance"]:
            out.append("  guidance:")
            out += fmt(r["guidance"], "    ")
    return "\n".join(out)


def fmt_run(r):
    if "tex" in r:
        return f"${r['tex']}$"
    s = r["s"]
    if r.get("sup"): s = "^" + s
    if r.get("sub"): s = "_" + s
    if r.get("b"): s = f"**{s}**"
    if r.get("i"): s = f"*{s}*"
    return s


def load_fonts():
    """the web-font maps the figure renderer and the glyph naming need (site/data/fonts.json)"""
    if not FONT_MAPS:
        FONT_MAPS.update(load_json(os.path.join(SITE_DIR, "data", "fonts.json")))
    return FONT_MAPS


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("bank", help="dev | old | braces | test | all | full | a question id")
    ap.add_argument("--show", action="store_true")
    args = ap.parse_args()
    renderer = SvgRenderer(load_fonts())
    for qid in bank_ids(args.bank):
        item = draft(qid, renderer)
        nflags = sum(len(p["flags"]) for p in item["pieces"].values()) + sum(len(r["flags"]) for r in item["ms"].values())
        print(f"{qid}: {len(item['pieces'])} pieces, {len(item['ms'])} marking rows, {nflags} flags")
        if args.show:
            print(show(item))


if __name__ == "__main__":
    main()
