"""A figure's drawing file (docs/converter_plan.md, "Drawing files"), regenerated from the PDF whenever needed.

  drawing(doc, page, box, kind) -> (file content, check): svg() or, for a figure of more than RASTER_AT drawings,
  png() (the text-free page rendered within the box at RASTER px per pt: same look, a small file).
  svg(doc, page, box) -> (svg text, check): the page copied into a scratch document; one whole-page redaction that
  removes text only (drawings and pictures stay exactly; made once per page and reused by its figures); line art outside the box removed (redactions of the four
  rectangles round it, removing only what they cover), pictures lying wholly outside it removed; the cropbox set to
  the box; others: the boxes of other objects' line art inside it (an underline, a formula's bar: drawn by them)
  removed (what lies wholly within each, grown by OTHER_PAD); SVG written. check: {"ok", "drawings": [before, after], "text": glyphs left} -- the drawings and pictures
  inside the box are the same before and after, and no text remains (so the file never needs the papers' fonts).
"""
import pymupdf
from common import pdf_path

PAD = 1.0          # pt round the box
RASTER_AT = 5000   # drawings: a figure drawn with more is a picture instead (2023 P2 Q9's vending machine, 74,000
                   # strokes, made a 30 MB SVG): PNG at RASTER px per pt from the text-free page
RASTER = 4
OTHER_PAD = 0.75   # pt round another object's line (its stroke)


def _inside(rect, box):
    return box.contains(rect) or (rect & box).get_area() >= 0.5 * max(rect.get_area(), 1e-6)


_PAGES = {}         # (src, page) -> (the page's drawing rects, the page without its text as a one-page PDF)


def _page(src, page):
    """the page's drawings and the page with all its text redacted, made once per page (a figure's page can hold
    100,000 drawings: 2023 P2 Q9)"""
    if (src, page) not in _PAGES:
        doc = pymupdf.open(pdf_path(src))
        out = pymupdf.open()
        out.insert_pdf(doc, from_page=page, to_page=page)
        pg = out[0]
        rects = [d["rect"] for d in pg.get_drawings()]
        pg.add_redact_annot(pg.rect, fill=False)                     # the text, all of it
        pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
                            text=pymupdf.PDF_REDACT_TEXT_REMOVE)
        _PAGES.clear()                                               # (one page at a time is enough)
        _PAGES[(src, page)] = (rects, out.tobytes())
    return _PAGES[(src, page)]


def drawing(src, page, box, kind, others=()):
    """the figure's drawing file: ("svg", text, check) or, for kind "png", (bytes, check)"""
    return png(src, page, box, others) if kind == "png" else svg(src, page, box, others)


def _without(pg, others):
    """other objects' line art taken off the page -> the boxes it was taken from (what lies wholly in one went)"""
    boxes = [pymupdf.Rect(r) + (-OTHER_PAD, -OTHER_PAD, OTHER_PAD, OTHER_PAD) for r in others]
    for r in boxes:
        pg.add_redact_annot(r, fill=False)
    if boxes:
        pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
                            text=pymupdf.PDF_REDACT_TEXT_NONE)
    return boxes


def _count(rects, b, gone):
    """the drawings a figure's file should hold: in its box, not another object's"""
    return sum(1 for r in rects if _inside(r + (-0.5, -0.5, 0.5, 0.5), b) and not any(g.contains(r) for g in gone))


def png(src, page, box, others=()):
    """the figure as a picture: the text-free page rendered within the box (nothing outside it can show)"""
    rects, pdf = _page(src, page)
    pg = pymupdf.open("pdf", pdf)[0]
    gone = _without(pg, others)
    b = (pymupdf.Rect(box) + (-PAD, -PAD, PAD, PAD)) & pg.rect
    left = sum(len(sp["chars"]) for blk in pg.get_text("rawdict", flags=pymupdf.TEXTFLAGS_RAWDICT, clip=b)["blocks"]
               if blk.get("type") == 0 for ln in blk["lines"] for sp in ln["spans"])
    n = _count(rects, b, gone)
    pix = pg.get_pixmap(matrix=pymupdf.Matrix(RASTER, RASTER), clip=b, alpha=False)
    return pix.tobytes("png"), {"ok": left == 0, "drawings": [n, n], "text": left, "raster": True}


def svg(src, page, box, others=()):
    rects, pdf = _page(src, page)
    out = pymupdf.open("pdf", pdf)
    pg = out[0]
    b = pymupdf.Rect(box) + (-PAD, -PAD, PAD, PAD)
    before = _count(rects, b, _without(pg, others))
    full = pg.rect
    for r in (pymupdf.Rect(full.x0, full.y0, full.x1, b.y0), pymupdf.Rect(full.x0, b.y1, full.x1, full.y1),
              pymupdf.Rect(full.x0, b.y0, b.x0, b.y1), pymupdf.Rect(b.x1, b.y0, full.x1, b.y1)):
        if not r.is_empty:
            pg.add_redact_annot(r, fill=False)
    for im in pg.get_image_info(xrefs=True):                         # pictures wholly outside the box
        if not (pymupdf.Rect(im["bbox"]) & b).get_area():
            pg.add_redact_annot(pymupdf.Rect(im["bbox"]), fill=False)
    pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_REMOVE_UNLESS_INVISIBLE,
                        graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED, text=pymupdf.PDF_REDACT_TEXT_NONE)
    after = sum(1 for d in pg.get_drawings() if _inside(d["rect"] + (-0.5, -0.5, 0.5, 0.5), b))
    left = sum(len(sp["chars"]) for blk in pg.get_text("rawdict", flags=pymupdf.TEXTFLAGS_RAWDICT)["blocks"]
               if blk.get("type") == 0 for ln in blk["lines"] for sp in ln["spans"])
    pg.set_cropbox(b & pg.mediabox)
    text = pg.get_svg_image(text_as_path=False)
    check = {"ok": before == after and left == 0, "drawings": [before, after], "text": left}
    return text, check
