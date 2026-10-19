"""A figure's drawing file (docs/converter.md, "Drawing files"), made from the PDF.

  figure_file(o) -> drawing(…) for a figure object, from what assembly recorded in it (`_src`, `_draw`, `_others`)
  drawing(src, page, box, kind, others, own) -> (file content, check): svg() or, for a figure of more than RASTER_AT
  drawings, png() (the text-free page rendered within the box at RASTER px per pt: same look, a small file); kept on
  disk (store.py) by everything it is made from: the PDF (size and time), the page, the box, the kind, the other
  objects' lines, this module's code and PyMuPDF's version.
  svg(doc, page, box, others) -> (svg text, check): the page copied into a scratch document with all its text
  redacted (made once per page and reused by its figures); other objects' line art in the box (an underline, a
  formula's bar or radical: they draw it themselves) removed, what lies wholly within one of their boxes grown by
  OTHER_PAD; line art outside the box removed (redactions of the four rectangles round it, removing only what they
  cover) and pictures lying wholly outside it; the cropbox set to the box; SVG written. check: {"ok", "drawings":
  [before, after] the cropping, "text": glyphs left, "lost": the figure's own drawings taken with other objects'
  lines, "kept": other objects' lines left in it}; ok when the cropping keeps everything in the box, nothing is
  lost or kept, and no text remains (so the file never needs the papers' fonts).
"""
import hashlib, json, os
from collections import Counter
import numpy as np
import pymupdf
from common import pdf_path
from converter.page import pages, drawings as shapes
from converter.store import Store, code_stamp

PAD = 1.0          # pt round the box
RASTER_AT = 5000   # drawings: a figure drawn with more is a picture instead (2023 P2 Q9's vending machine, 74,000
                   # strokes, made a 30 MB SVG): PNG at RASTER px per pt from the text-free page
RASTER = 4
OTHER_PAD = 0.75   # pt round another object's line (its stroke)


def _inside(r, b):
    """a drawing's box grown by half a point, inside the box b: wholly, or by half its area or more (plain numbers:
    PyMuPDF's Rect costs a hundred times more, over a figure's 100,000 drawings; the same answers)"""
    r = (r[0] - 0.5, r[1] - 0.5, r[2] + 0.5, r[3] + 0.5)
    if b[0] <= r[0] <= r[2] <= b[2] and b[1] <= r[1] <= r[3] <= b[3]:
        return True
    w, h = min(r[2], b[2]) - max(r[0], b[0]), min(r[3], b[3]) - max(r[1], b[1])
    inter = w * h if w > 0 and h > 0 else 0.0
    return inter >= 0.5 * max(max(r[2] - r[0], 0) * max(r[3] - r[1], 0), 1e-6)


_PAGES = {}         # (src, page) -> (the page's drawing rects, the page without its text as a one-page PDF)


def _page(src, page):
    """the page's drawings and the page with all its text redacted, made once per page (a figure's page can hold
    100,000 drawings: 2023 P2 Q9)"""
    if (src, page) not in _PAGES:
        rects = [d["r"] for d in pages(src)[page]["drawings"]]      # (the cache's shapes: the text takes none away)
        if "textless" not in _kept:                                  # (kept on disk: the redaction is MuPDF's whole
            import inspect                                           # pass over the page, 40 s for 2023 P2 Q9's, and
            _kept["textless"] = Store("textless", hashlib.sha1(      # the PDF alone decides it, not the code that
                (inspect.getsource(_page) + pymupdf.VersionBind).encode()).hexdigest())   # empties the figures' store)
        path = pdf_path(src)
        key = json.dumps([src, os.path.getsize(path), int(os.path.getmtime(path)), page])
        pdf = _kept["textless"].get_many([key]).get(key)
        if pdf is None:
            doc = pymupdf.open(path)
            out = pymupdf.open()
            out.insert_pdf(doc, from_page=page, to_page=page)
            pg = out[0]
            pg.add_redact_annot(pg.rect, fill=False)                 # the text, all of it
            pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
                                text=pymupdf.PDF_REDACT_TEXT_REMOVE)
            pdf = out.tobytes()
            _kept["textless"].put_many({key: pdf})
        _PAGES.clear()                                               # (one page at a time is enough)
        _PAGES[(src, page)] = (rects, pdf)
    return _PAGES[(src, page)]


_kept = {}


def figure_file(o):
    """a figure object's drawing file and check, from what it records: its page, box and file kind, its drawings
    (`_draw`) and the other objects' lines in its box (`_others`)"""
    src, page = o["_src"]["doc"], o["_src"]["page"]
    drawn = pages(src)[page]["drawings"]
    return drawing(src, page, o["_box"], o["children"][0]["src"].rsplit(".", 1)[1], o.get("_others", ()),
                   [drawn[i]["r"] for i in o.get("_draw", ())])


def drawing(src, page, box, kind, others=(), own=()):
    """the figure's drawing file: (SVG text, check) or, for kind "png", (PNG bytes, check)"""
    if "store" not in _kept:
        from converter import page as page_mod
        _kept["store"] = Store("figures", code_stamp(__file__, page_mod.__file__) + pymupdf.VersionBind)
    path = pdf_path(src)
    digest = lambda rs: hashlib.sha1(np.asarray(list(rs), float).reshape(-1).tobytes()).hexdigest()   # (the boxes'
                                                                         # numbers as bytes: 100,000 keyed in a moment)
    key = json.dumps([src, os.path.getsize(path), int(os.path.getmtime(path)), page, list(box), kind, digest(others),
                      digest(own)])
    got = _kept["store"].get_many([key]).get(key)
    if got is None:
        got = png(src, page, box, others, own) if kind == "png" else svg(src, page, box, others, own)
        _kept["store"].put_many({key: got})
    return got


def _without(pg, others):
    """other objects' line art taken off the page (what lies wholly in one of their boxes, grown by OTHER_PAD; PyMuPDF
    leaves some paths, a filled-and-stroked line among them: the file's check then fails)"""
    for r in others:
        pg.add_redact_annot(pymupdf.Rect(r) + (-OTHER_PAD, -OTHER_PAD, OTHER_PAD, OTHER_PAD), fill=False)
    if others:
        pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
                            text=pymupdf.PDF_REDACT_TEXT_NONE)


def _key(r):
    """a drawing's box as the page cache keeps it (page.r2)"""
    return round(float(r[0]), 2), round(float(r[1]), 2), round(float(r[2]), 2), round(float(r[3]), 2)


SAME = 0.05       # pt: boxes this close are one (a redaction rewrites the page's numbers a little: 242.025 -> 242.02496)


def _distinct(boxes):
    """the boxes, those within SAME of one already taken left out (a shape drawn twice in one place, a fill under its
    outline, counts once)"""
    out, grid = [], {}                                    # (by their corner on a SAME grid: a figure's 74,000)
    for r in boxes:
        gx, gy = round(r[0] / SAME), round(r[1] / SAME)
        near = [o for dx in (-1, 0, 1) for dy in (-1, 0, 1) for o in grid.get((gx + dx, gy + dy), ())]
        if not any(all(abs(a - c) <= SAME for a, c in zip(r, o)) for o in near):
            out.append(r)
            grid.setdefault((gx, gy), []).append(r)
    return out


def _others_off(pg, rects, b, others, own):
    """other objects' line art taken off the page (_without) -> (the boxes of the drawings left in the box, _distinct;
    the file's faults: {"lost": the figure's own drawings taken with them, "kept": their lines left in it}); own: the
    figure's drawings' boxes, others: theirs, as the page cache keeps them"""
    bt = tuple(b)
    inside = lambda r: _inside(r, bt)
    before = [r for r in rects if inside(r)]
    if not others:
        return _distinct(before), {}
    _without(pg, others)
    mid = [d["r"] for d in shapes(pg) if inside(d["r"])]
    was, now = Counter(map(_key, before)), Counter(map(_key, mid))
    lost = sum(max(0, min(n, was[k]) - min(n, now[k])) for k, n in Counter(_key(r) for r in own if inside(r)).items())
    kept = sum(1 for o in others if inside(o) and now[_key(o)])
    return _distinct(mid), {k: v for k, v in (("lost", lost), ("kept", kept)) if v}


def png(src, page, box, others=(), own=()):
    """the figure as a picture: the text-free page rendered within the box (nothing outside it can show)"""
    rects, pdf = _page(src, page)
    pg = pymupdf.open("pdf", pdf)[0]
    b = (pymupdf.Rect(box) + (-PAD, -PAD, PAD, PAD)) & pg.rect
    kept, faults = _others_off(pg, rects, b, others, own)
    n = len(kept)
    left = sum(len(sp["chars"]) for blk in pg.get_text("rawdict", flags=pymupdf.TEXTFLAGS_RAWDICT, clip=b)["blocks"]
               if blk.get("type") == 0 for ln in blk["lines"] for sp in ln["spans"])
    pix = pg.get_pixmap(matrix=pymupdf.Matrix(RASTER, RASTER), clip=b, alpha=False)
    return pix.tobytes("png"), {"ok": left == 0 and not faults, "drawings": [n, n], "text": left, "raster": True, **faults}


def svg(src, page, box, others=(), own=()):
    rects, pdf = _page(src, page)
    out = pymupdf.open("pdf", pdf)
    pg = out[0]
    b = pymupdf.Rect(box) + (-PAD, -PAD, PAD, PAD)
    before, faults = _others_off(pg, rects, b, others, own)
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
    bt = tuple(b)
    after = _distinct([d["r"] for d in shapes(pg) if _inside(d["r"], bt)])
    same = len(before) == len(after) and len(_distinct(before + after)) == len(before)
    left = sum(len(sp["chars"]) for blk in pg.get_text("rawdict", flags=pymupdf.TEXTFLAGS_RAWDICT)["blocks"]
               if blk.get("type") == 0 for ln in blk["lines"] for sp in ln["spans"])
    pg.set_cropbox(b & pg.mediabox)
    text = pg.get_svg_image(text_as_path=False)
    check = {"ok": same and left == 0 and not faults, "drawings": [len(before), len(after)], "text": left,
             **faults}
    return text, check
