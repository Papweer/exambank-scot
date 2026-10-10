"""Cropping questions out of the PDFs: geometry helpers and SVG rendering.

A *segment* or *region* is {"page": p, "rect": [x0, y0, x1, y1]} in page points. Rendering returns records of the
form {"file", "w", "h"} (points) plus, for question segments, "num": the printed question number's box as fractions
of the crop [x, y, w, h, rest] so the site can draw a new number over the whited-out original.
"""
import base64, gzip, io, os, re, statistics
import pymupdf
from common import HEADER_WORDS, load_pdf, load_words, words_in
import fonts

INK = 200            # grey level below which a pixel counts as ink when trimming
RASTER_FALLBACK = 3_000_000   # SVGs larger than this (pages built from thousands of tiny images) become rasters


# ---------------------------------------------------------------- geometry
def trim(page, rect, keep_top=True):
    """shrink rect vertically to its inked rows (the outer 4% of the width is ignored: column rules, margin lines)"""
    r = pymupdf.Rect(rect)
    pix = page.get_pixmap(dpi=100, clip=r, colorspace=pymupdf.csGRAY)
    w, h, s = pix.width, pix.height, pix.samples
    x0, x1 = int(w * 0.04), int(w * 0.96)
    rows = [y for y in range(h) if sum(1 for x in range(x0, x1) if s[y * w + x] < INK) > 1]
    rows = drop_specks(rows)
    if not rows:
        return None
    k = r.height / h
    y0 = r.y0 if keep_top else r.y0 + max(rows[0] - 1, 0) * k
    return pymupdf.Rect(r.x0, y0, r.x1, min(r.y1, r.y0 + (rows[-1] + 2) * k))


def drop_specks(rows, max_h=6, min_gap=30):
    """ink rows without isolated specks at either end (a page corner mark, a stray dot) separated from the rest by a
    wide blank gap; such a speck would otherwise keep a whole blank answer space in the crop"""
    runs = []
    for y in rows:
        if runs and y - runs[-1][1] <= 1:
            runs[-1][1] = y
        else:
            runs.append([y, y])
    while len(runs) > 1 and runs[-1][1] - runs[-1][0] < max_h and runs[-1][0] - runs[-2][1] >= min_gap:
        runs.pop()
    while len(runs) > 1 and runs[0][1] - runs[0][0] < max_h and runs[1][0] - runs[0][1] >= min_gap:
        runs.pop(0)
    return [y for a, b in runs for y in range(a, b + 1)]


def ink_x_range(page, rect, words=()):
    """leftmost / rightmost inked x inside rect, ignoring the outer 2% (column rules); the page's word boxes widen
    the range when faint text (light serif faces in the old papers) is missed by the raster"""
    r = pymupdf.Rect(rect)
    pix = page.get_pixmap(dpi=100, clip=r, colorspace=pymupdf.csGRAY)
    w, h, sm = pix.width, pix.height, pix.samples
    cols = [x for x in range(int(w * 0.02), int(w * 0.98)) if sum(1 for y in range(h) if sm[y * w + x] < INK) >= 2]
    k = r.width / w
    x0, x1 = (r.x0 + cols[0] * k, r.x0 + (cols[-1] + 1) * k) if cols else (r.x0, r.x1)
    inside = words_in(words, list(r), pad=0) if words else []
    if inside:
        x0, x1 = min([x0] + [v[0] for v in inside]), max([x1] + [v[2] for v in inside])
    return max(x0, r.x0), min(x1, r.x1)


def number_boxes(src, page_no, rect, q, top_only):
    """boxes of the printed question number ('N.', 'N,' or merged 'N.(a)') at the left of rect -> [(box, rest)]"""
    pg = load_words(src)[page_no]
    out = []
    for w in pg["words"]:
        t = w[4].strip()
        m = re.match(rf"^{q}[.,](.*)$", t) or (src.endswith("_ms") and re.match(rf"^{q}()$", t))
        if m and w[0] < rect[0] + 0.16 * pg["w"] and rect[1] - 3 <= w[1] <= rect[3] and (not top_only or w[1] < rect[1] + 40):
            out.append((w[:4], m.group(1)))
    return out


def marks_header_boxes(src, page_no, r):
    """the 'MARKS' column header if it falls inside the crop r (to be whited out)"""
    out = []
    for w in load_words(src)[page_no]["words"]:
        if w[4].strip().upper() in ("MARKS", "MARKS.") and w[0] > r.x0 + r.width * 0.6 and w[3] > r.y0 - 3 and w[1] < r.y0 + 30:
            out.append(pymupdf.Rect(w[0] - 3, w[1] - 5, w[2] + 3, w[3] + 3))
    return out


def text_size(src, regions):
    """median word height (pt) inside regions: the paper's effective text size, used to normalise display scale"""
    hs = []
    for reg in regions:
        for w in words_in(load_words(src)[reg["page"]]["words"], reg["rect"], pad=0):
            t = w[4].strip()
            if len(t) > 2 and t.upper() not in HEADER_WORDS:
                hs.append(w[3] - w[1])
    return round(statistics.median(hs), 2) if hs else None


def ms_left_edge(src, regions, q):
    """x where a marking-scheme crop should start: the vertical rule just left of the first text column (the question
    number column is otherwise empty, and the number itself is whited out), else just left of the first word"""
    doc = load_pdf(src)
    minx = None
    for reg in regions:
        for w in words_in(load_words(src)[reg["page"]]["words"], reg["rect"], pad=0):
            t = w[4].strip()
            if not re.match(rf"^{q}[.,]?$", t) and not re.match(r"^\d{1,2}\.$", t):
                minx = w[0] if minx is None else min(minx, w[0])
    if minx is None:
        return None
    reg = regions[0]
    page = doc[reg["page"]]
    r = pymupdf.Rect(max(0, minx - 40), reg["rect"][1], minx, reg["rect"][3])
    if r.width > 2 and r.height > 10:
        pix = page.get_pixmap(dpi=72, clip=r, colorspace=pymupdf.csGRAY)
        w, h, sm = pix.width, pix.height, pix.samples
        rules = [x for x in range(w) if sum(1 for y in range(h) if sm[y * w + x] < 160) > h * 0.6]
        if rules:
            return r.x0 + rules[-1] * r.width / w - 1
    return minx - 6


ANSWER_SPACE = ("space", "for", "working", "and", "answer")


def split_answer_spaces(src, page_no, rect):
    """cut rect at every 'Space for working and answer' caption -> the rects between them (the captions are
    dropped; the blank answer space below each is trimmed away by trim(), so a trailing space disappears and an
    inner one - between sub-items (A) and (B) - closes up)"""
    words = words_in(load_words(src)[page_no]["words"], rect, pad=0)
    lines = {}
    for w in words:
        lines.setdefault(round(w[1] / 4), []).append(w)
    captions = [line for _, line in sorted(lines.items())
                if tuple(w[4].strip().lower() for w in sorted(line, key=lambda w: w[0]))[:5] == ANSWER_SPACE]
    out, top = [], rect[1]
    for line in captions:
        y0, y1 = min(w[1] for w in line) - 2, max(w[3] for w in line) + 2
        if y0 - top > 3:
            out.append([rect[0], top, rect[2], y0])
        top = y1
    if rect[3] - top > 3:
        out.append([rect[0], top, rect[2], rect[3]])
    return out


def has_content(src, page_no, r):
    """any non-furniture word inside r (continuation areas can be blank answer space)"""
    return any(w[4].strip().upper() not in HEADER_WORDS for w in words_in(load_words(src)[page_no]["words"], list(r), pad=0))


# ---------------------------------------------------------------- SVG output
class SvgRenderer:
    """writes gzipped SVG crops with real text, fonts remapped to the extracted web fonts"""

    def __init__(self, font_maps):
        self.font_maps = font_maps      # source name -> fonts.build_fonts() result

    def write(self, src, page, r, whiteouts, out_path):
        media = page.mediabox
        page.set_cropbox(r & media)
        svg = page.get_svg_image(text_as_path=False)
        page.set_cropbox(media)
        svg = fonts.fix_unnamed_glyphs(svg, page, origin=(r.x0, r.y0))
        svg = fonts.rewrite_svg_fonts(svg, self.font_maps.get(src, {}), page=page.number)
        if len(svg) > RASTER_FALLBACK:
            svg = self._raster_svg(page, r)
        rects = "".join(f'<rect x="{b.x0 - r.x0:.2f}" y="{b.y0 - r.y0:.2f}" width="{b.width:.2f}" height="{b.height:.2f}" fill="#fff"/>'
                        for b in whiteouts if not (b & r).is_empty)
        svg = svg.replace("</svg>", rects + "</svg>")
        with gzip.GzipFile(out_path, "wb", compresslevel=6, mtime=0) as gz, io.TextIOWrapper(gz, encoding="utf-8") as fh:   # mtime 0: a re-run writes identical bytes
            fh.write(svg)

    @staticmethod
    def _raster_svg(page, r):
        pix = page.get_pixmap(dpi=150, clip=r)
        b64 = base64.b64encode(pix.tobytes("png")).decode()
        size = f'width="{r.width:.2f}" height="{r.height:.2f}"'
        return (f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" {size} '
                f'viewBox="0 0 {r.width:.2f} {r.height:.2f}"><image {size} xlink:href="data:image/png;base64,{b64}"/></svg>')

    # -- whole questions / whole marking schemes
    def segments(self, src, segments, out_dir, q, keep_layout, first_box=None):
        """crop each segment of a question (or marking scheme); the printed question number is whited out.
        keep_layout keeps each page's answer space (current-format written questions)."""
        doc = load_pdf(src)
        os.makedirs(out_dir, exist_ok=True)
        rects = []
        for i, s in enumerate(segments):
            page = doc[s["page"]]
            r = trim(page, s["rect"], keep_top=(i == 0 or keep_layout))
            if r is None or r.height < 4:
                continue
            if keep_layout:
                r = pymupdf.Rect(r.x0, r.y0, r.x1, s["rect"][3])
            if i > 0 and not has_content(src, s["page"], r):
                continue
            rects.append((i, s, r))
        if not rects:
            return []
        # a common horizontal range so continuation pages line up
        xs = [ink_x_range(doc[s["page"]], r, load_words(src)[s["page"]]["words"]) for _, s, r in rects]
        x0 = min(x[0] for x in xs) - 4
        x1 = max(x[1] for x in xs) + 4
        if src.endswith("_ms"):
            left = ms_left_edge(src, segments, q)
            if left is not None:
                x0 = max(x0, left)
        if first_box is not None:
            x0 = min(x0, first_box[0] - 3)
        out = []
        for i, s, r in rects:
            page = doc[s["page"]]
            r = pymupdf.Rect(max(r.x0, x0), r.y0, min(r.x1, x1), r.y1)
            boxes = [(first_box, "")] if (i == 0 and first_box is not None) else number_boxes(src, s["page"], list(r), q, i > 0)
            whiteouts, numpos = [], None
            for b, rest in boxes:
                bx = pymupdf.Rect(b[0] - 1, b[1] - 1, b[2] + 2, b[3] + 1)
                whiteouts.append(bx)
                if numpos is None:
                    numpos = [round((bx.x0 - r.x0) / r.width, 4), round((bx.y0 - r.y0) / r.height, 4),
                              round(bx.width / r.width, 4), round(bx.height / r.height, 4), rest]
            whiteouts += marks_header_boxes(src, s["page"], r)
            fn = f"{len(out)}.svgz"
            self.write(src, page, r, whiteouts, os.path.join(out_dir, fn))
            out.append({"file": fn, "w": round(r.width, 2), "h": round(r.height, 2), "num": numpos})
        return out

    # -- parts
    def regions(self, src, regions, out_dir, prefix, xr, whiteout_box=None, labels=(), number=None):
        """crop arbitrary regions (a stem, a part, a marking row) trimmed to ink, within the x-range xr.
        whiteout_box (the printed question number) is painted over on whichever crop contains it and recorded there
        as "num": [x, y, w, h, ""] (fractions of the crop) so the site can draw the paper's own number in its place.
        labels [(key, {page, rect, text})] are printed part labels; each is recorded on the crop containing it as
        key: [x, y, w, h, text], fractions of the crop, so the site can draw a new label over it.
        number: the question number to look for in each region (marking rows carry it in their first column);
        found, it is painted over and recorded as "num" like whiteout_box."""
        doc = load_pdf(src)
        os.makedirs(out_dir, exist_ok=True)
        out = []
        pieces = [(reg, rect) for reg in regions for rect in split_answer_spaces(src, reg["page"], reg["rect"])]
        for i, (reg, rect) in enumerate(pieces):
            page = doc[reg["page"]]
            r = trim(page, rect, keep_top=False)
            if r is None or r.height < 4:
                continue
            r = pymupdf.Rect(max(r.x0, xr[0]), r.y0, min(r.x1, xr[1]), r.y1)
            if r.width < 10:
                continue
            whiteouts, numpos = [], None
            found = []
            if whiteout_box is not None and reg["page"] == whiteout_box[4]:
                found = [(whiteout_box[:4], "")]
            elif number is not None:
                found = number_boxes(src, reg["page"], list(r), number, False)[:1]
            for b, rest in found:
                bx = pymupdf.Rect(b[0] - 1, b[1] - 1, b[2] + 2, b[3] + 1)
                if not (bx & r).is_empty:
                    whiteouts.append(bx)
                    numpos = [round((bx.x0 - r.x0) / r.width, 4), round((bx.y0 - r.y0) / r.height, 4),
                              round(bx.width / r.width, 4), round(bx.height / r.height, 4), rest]
            fn = f"{prefix}-{len(out)}.svgz"
            self.write(src, page, r, whiteouts, os.path.join(out_dir, fn))
            entry = {"file": fn, "w": round(r.width, 2), "h": round(r.height, 2)}
            if numpos:
                entry["num"] = numpos
            for key, label in labels:
                if not label or label["page"] != reg["page"]:
                    continue
                b = pymupdf.Rect(label["rect"][0] - 1, label["rect"][1] - 1, label["rect"][2] + 2, label["rect"][3] + 1) & r
                if not b.is_empty and b.height > 2:
                    entry[key] = [round((b.x0 - r.x0) / r.width, 4), round((b.y0 - r.y0) / r.height, 4),
                                  round(b.width / r.width, 4), round(b.height / r.height, 4), label["text"]]
            out.append(entry)
        return out

    def parts(self, paper, q, number_box, parts_index, meta, out_dir):
        """stem + part crops and each part's marking rows for one written question -> (stem, parts);
        number_box = [x0, y0, x1, y1, page] of the printed question number"""
        msrc = paper[:-len("paper")] + "ms"
        doc, mdoc = load_pdf(paper), load_pdf(msrc)
        all_regions = parts_index["stem"] + [r for p in parts_index["parts"] for r in p["regions"]]
        xs = [ink_x_range(doc[r["page"]], r["rect"], load_words(paper)[r["page"]]["words"]) for r in all_regions]
        xr = (min([x[0] for x in xs] + [number_box[0] - 3]) - 4, max(x[1] for x in xs) + 4)
        ms_rows = [r for rows in parts_index["ms"].values() for r in rows]
        mxs = [ink_x_range(mdoc[r["page"]], r["rect"], load_words(msrc)[r["page"]]["words"]) for r in ms_rows]
        mxr = (min(x[0] for x in mxs) - 4, max(x[1] for x in mxs) + 4) if mxs else (0, 9999)
        stem = self.regions(paper, parts_index["stem"], out_dir, "stem", xr, whiteout_box=number_box)
        parts, headings = [], set()
        for p in parts_index["parts"]:
            m = meta.get(p["label"], {})
            rows = parts_index["ms"].get(p["label"], [])
            left = ms_left_edge(msrc, rows, q) if rows else None
            row_range = (max(mxr[0], left), mxr[1]) if left is not None else mxr
            # a parent without regions is a bare "(a)" heading printed on its first child's line: that label is recorded
            # on the child as "plab" so both can be redrawn
            labels = [("lab", p.get("lab"))]
            if not p["regions"]:
                headings.add(p["label"])
            elif p["parent"] in headings:
                headings.discard(p["parent"])
                labels.append(("plab", next(x.get("lab") for x in parts_index["parts"] if x["label"] == p["parent"])))
            imgs = self.regions(paper, p["regions"], out_dir, p["label"], xr, whiteout_box=number_box, labels=labels)
            boxes = {k: im.pop(k) for im in imgs for k in ("lab", "plab") if k in im}
            # the marking rows print the same labels in their first columns, and the question number on the first row
            ms_lab = parts_index.get("ms_lab", {})
            ms_labels = [("lab", ms_lab.get(p["label"]))] + ([("plab", ms_lab.get(p["parent"]))] if p["parent"] else [])
            first_rows = rows and not any(x["ms_imgs"] for x in parts)      # the number is printed on the question's first row only
            ms_imgs = self.regions(msrc, rows, out_dir, "ms-" + p["label"], row_range, labels=ms_labels, number=q if first_rows else None)
            ms_boxes = {k: im.pop(k) for im in ms_imgs for k in ("lab", "plab") if k in im}
            # the answer space the paper gave this part: its regions' height less what the crops keep (pt)
            space = sum(r["rect"][3] - r["rect"][1] for r in p["regions"]) - sum(im["h"] for im in imgs)
            parts.append({"label": p["label"], "parent": p["parent"], "space": round(max(0.0, space), 1),
                          "marks": m.get("marks"), "topic": m.get("topic"), "formulas": m.get("formulas") or [],
                          "kind": m.get("kind"), "depends_on": m.get("depends_on") or [], "given": m.get("given") or "",
                          "lab": boxes.get("lab"), "plab": boxes.get("plab"),
                          "ms_lab": ms_boxes.get("lab"), "ms_plab": ms_boxes.get("plab"),
                          "imgs": imgs, "ms_imgs": ms_imgs})
        return stem, parts
