"""A figure's drawing file (docs/converter.md, "Drawing files"), made from the PDF.

  figure_file(o) -> drawing(…) for a figure object, from what assembly recorded in it (`_src`, `_draw`, `_others`)
  drawing(src, page, box, kind, others, own) -> (file content, check): svg() or, for a figure of more than RASTER_AT
  drawings, png() (the text-free page rendered within the box at RASTER px per pt: same look, a small file); kept on
  disk (store.py) by everything it is made from: the PDF (size and time), the page, the box, the kind, the other
  objects' lines, this module's code and PyMuPDF's version.
  layer(src, page, kind) -> a page with its text redacted or all but its text, as a one-page PDF (kept on disk)
  svg(doc, page, box, others) -> (svg text, check): the page copied into a scratch document with all its text
  redacted (layer: made once per page and reused by its figures); line art outside the box removed (redactions of the four
  rectangles round it, removing only what they cover) and pictures lying wholly outside it; the cropbox set to the
  box; SVG written; other objects' line art in the box (an underline, a formula's bar or radical: they draw it
  themselves) taken out of the SVG (_unpaint: each part of a path, its subpaths grouped as page.py groups them, whose
  box is one of theirs; MuPDF's redaction cannot: it keeps a path unless its box with the stroke is covered, and a
  mitred stroke's box grows by its width times the miter limit, so old AH Mathematics' hairline radicals, filled and
  stroked, stayed and were drawn twice). check: {"ok", "drawings": [before, after] the cropping, "pictures": [before,
  after] it (those showing in the box: one reaching past it stays), "text": glyphs left, "lost": the figure's own
  drawings taken with other objects' lines, "kept": other objects' lines left in it}; ok when the cropping keeps
  everything in the box, nothing is lost or kept, and no text remains (so the file never needs the papers' fonts). png() takes the other objects' lines off the page (a redaction, as above).
  A figure's drawn text (glyphs: in a face the site has nothing like) is drawn over it as outlines, from the page's own
  text with every other character redacted (`glyphs`: [asked, drawn] in the check).
"""
import functools, hashlib, json, os, re
from collections import Counter
import numpy as np
import pymupdf
from common import pdf_path
from converter.page import pages, drawings as shapes, _parts
from converter.store import Store, code_stamp

PAD = 1.0          # pt round the box
RASTER_AT = 5000   # drawings: a figure drawn with more is a picture instead (2023 P2 Q9's vending machine, 74,000
                   # strokes, made a 30 MB SVG): PNG at RASTER px per pt from the text-free page
RASTER = 4
OTHER_PAD = 0.75   # pt round another object's line (its stroke), for the PNG's redaction
SAME_BOX = 0.1     # pt: a part of the SVG's paths with another object's line's box, each edge this close, is that line
HELD = 1.0         # pt: a character whose middle lies this near a drawn glyph's box is that glyph (MuPDF's box for a
                   # 2 pt letter is its font's, 6.5 pt tall: Higher Computing Science 2019 Q9's card)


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
    """the page's drawings and the page with all its text redacted (a figure's page can hold 100,000 drawings:
    2023 P2 Q9)"""
    if (src, page) not in _PAGES:
        rects = [d["r"] for d in pages(src)[page]["drawings"]]      # (the cache's shapes: the text takes none away)
        _PAGES.clear()                                               # (one page at a time is enough)
        _PAGES[(src, page)] = (rects, layer(src, page, "textless"))
    return _PAGES[(src, page)]


LAYERS = {"textless": {"images": pymupdf.PDF_REDACT_IMAGE_NONE, "graphics": pymupdf.PDF_REDACT_LINE_ART_NONE,
                       "text": pymupdf.PDF_REDACT_TEXT_REMOVE},          # all but its text (figure files, the
          "textonly": {"images": pymupdf.PDF_REDACT_IMAGE_REMOVE,        # comparison's line art); its text alone
                       "graphics": pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED,   # (the comparison's words,
                       "text": pymupdf.PDF_REDACT_TEXT_NONE}}                       # faces.py's glyphs)


def layer(src, page, kind):
    """a page as a one-page PDF with its text redacted ("textless") or all but its text ("textonly"): MuPDF's
    whole-page redaction, 40 s for 2023 P2 Q9's 100,000 drawings, made once and kept on disk by what decides it, the
    PDF (size and time), the page and this code"""
    if kind not in _kept:
        import inspect
        _kept[kind] = Store(kind, hashlib.sha1((inspect.getsource(layer) + json.dumps(LAYERS[kind], sort_keys=True)
                                                + pymupdf.VersionBind).encode()).hexdigest())
    path = pdf_path(src)
    key = json.dumps([src, os.path.getsize(path), int(os.path.getmtime(path)), page])
    pdf = _kept[kind].get_many([key]).get(key)
    if pdf is None:
        doc = pymupdf.open(path)
        out = pymupdf.open()
        out.insert_pdf(doc, from_page=page, to_page=page)
        pg = out[0]
        pg.add_redact_annot(pg.rect, fill=False)
        pg.apply_redactions(**LAYERS[kind])
        pdf = out.tobytes()
        _kept[kind].put_many({key: pdf})
    return pdf


_kept = {}


def figure_file(o):
    """a figure object's drawing file and check, from what it records: its page, box and file kind, its drawings
    (`_draw`) and the other objects' lines in its box (`_others`)"""
    src, page = o["_src"]["doc"], o["_src"]["page"]
    drawn = pages(src)[page]["drawings"]
    return drawing(src, page, o["_box"], o["children"][0]["src"].rsplit(".", 1)[1], o.get("_others", ()),
                   [drawn[i]["r"] for i in o.get("_draw", ())], o.get("_glyphs", ()))


def drawing(src, page, box, kind, others=(), own=(), glyphs=()):
    """the figure's drawing file: (SVG text, check) or, for kind "png", (PNG bytes, check); glyphs: the boxes of the
    text it draws (in a face the site has nothing like: furniture's "drawn text"), drawn from the page as outlines"""
    if "store" not in _kept:
        from converter import page as page_mod
        _kept["store"] = Store("figures", code_stamp(__file__, page_mod.__file__) + pymupdf.VersionBind)
    path = pdf_path(src)
    digest = lambda rs: hashlib.sha1(np.asarray(list(rs), float).reshape(-1).tobytes()).hexdigest()   # (the boxes'
                                                                         # numbers as bytes: 100,000 keyed in a moment)
    key = json.dumps([src, os.path.getsize(path), int(os.path.getmtime(path)), page, list(box), kind, digest(others),
                      digest(own), digest(glyphs)])
    got = _kept["store"].get_many([key]).get(key)
    if got is None:
        got = png(src, page, box, others, own, glyphs) if kind == "png" else svg(src, page, box, others, own, glyphs)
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


def _glyphs_only(src, page, glyphs):
    """a page holding only these glyphs (their boxes): its text alone (layer "textonly"), every other character
    redacted: a span holding none of them by its middle band, one holding some (or whose band runs through one)
    character by character (a redaction a character: seconds a page) -> (the one-page document, how many characters it
    holds)"""
    doc = pymupdf.open("pdf", layer(src, page, "textonly"))
    pg, keep = doc[0], [pymupdf.Rect(b) + (-HELD, -HELD, HELD, HELD) for b in glyphs]
    spans = lambda: [sp for blk in pg.get_text("rawdict", flags=pymupdf.TEXTFLAGS_RAWDICT)["blocks"] if blk.get("type") == 0
                     for ln in blk["lines"] for sp in ln["spans"]]
    middle = lambda r: (r.tl + r.br) / 2
    for sp in spans():
        chars = [ch for ch in sp["chars"] if ch["c"].strip()]
        held = [any(k.contains(middle(pymupdf.Rect(ch["bbox"]))) for k in keep) for ch in chars]
        r = pymupdf.Rect(sp["bbox"])
        band = pymupdf.Rect(r.x0, middle(r).y - 0.05, r.x1, middle(r).y + 0.05)
        if not any(held) and chars and not any(band.intersects(k) for k in keep):   # (unless it runs through one:
            pg.add_redact_annot(band, fill=False)                                      #  Higher 2019 Q9's 2 pt card
            continue                                                                   #  text in a 7 pt line)
        for ch, h in zip(chars, held):
            if not h:
                c = middle(pymupdf.Rect(ch["bbox"]))
                pg.add_redact_annot(pymupdf.Rect(c.x - 0.05, c.y - 0.05, c.x + 0.05, c.y + 0.05), fill=False)
    pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
                        text=pymupdf.PDF_REDACT_TEXT_REMOVE)
    return doc, sum(1 for sp in spans() for ch in sp["chars"] if ch["c"].strip())


_GLYPH_DEF = re.compile(r'<path id="font_[^"]*" d="[^"]*"/>')
_GLYPH_USE = re.compile(r'<use data-text="([^"]*)" xlink:href="#font_[^"]*" transform="matrix\(([^)]*)\)"[^>]*/>')


@functools.lru_cache(maxsize=4)
def _page_glyphs(src, page):
    """a page's drawn text (furniture's "drawn text") as outlines, once for its figures: the page holding only it
    (_glyphs_only) written as SVG with its text as paths, of which only the glyphs' outlines and places are kept (the
    page keeps what a redaction cannot take, a masked picture's soft mask: drawn over the figure, a tablet's glare
    came out twice, AH Computing Science 2022 Q11) -> (the SVG's head, its outlines, [(a glyph's origin, its use)])"""
    from converter.furniture import furniture
    marked = furniture(src)[page]["glyphs"]
    doc, _ = _glyphs_only(src, page, [g["bb"] for g in pages(src)[page]["glyphs"] if marked.get(g["n"]) == "drawn text"])
    s = doc[0].get_svg_image(text_as_path=True)
    uses = [(tuple(float(v) for v in m.group(2).split(",")[4:6]), m.group(0)) for m in _GLYPH_USE.finditer(s)
            if m.group(1).strip()]
    return s[:s.index(">", s.index("<svg")) + 1], "".join(_GLYPH_DEF.findall(s)), uses


def _draw_glyphs(pg, src, page, glyphs):
    """the glyphs (their boxes) drawn over the page, as outlines from the paper's own -> how many of them have an outline
    drawn"""
    if not glyphs:
        return 0
    head, defs, uses = _page_glyphs(src, page)
    near = lambda x, y, g: any(b[0] - g <= x <= b[2] + g and b[1] - g <= y <= b[3] + g for b in glyphs)
    mine = [u for (x, y), u in uses if near(x, y, 1.0)]
    svg_doc = pymupdf.open("svg", (head + "<defs>" + defs + "</defs>" + "".join(mine) + "</svg>").encode())
    pg.show_pdf_page(pg.mediabox, pymupdf.open("pdf", svg_doc.convert_to_pdf()), 0)
    origins = [o for o, _ in uses]                        # (each glyph asked for with an outline drawn from its own
    unnamed = {tuple(g["bb"]) for g in pages(src)[page]["glyphs"] if g["c"] == "\ufffd"}   # box: an icon font's
    return sum(1 for b in glyphs if tuple(b) in unnamed or any(b[0] - HELD <= x <= b[2] + HELD and b[1] - HELD <= y <= b[3] + HELD
                                                               for x, y in origins))
    # (an icon font's glyphs the text layer leaves out, N5 Graphic Communication 2023 Q1's compass, count by their
    #  outlines; a glyph the PDF cannot name may print nothing, a mock page's line ends in its face, 2023 Q2)


def png(src, page, box, others=(), own=(), glyphs=()):
    """the figure as a picture: the text-free page rendered within the box (nothing outside it can show), the drawn
    text over it"""
    rects, pdf = _page(src, page)
    pg = pymupdf.open("pdf", pdf)[0]
    b = (pymupdf.Rect(box) + (-PAD, -PAD, PAD, PAD)) & pg.rect
    kept, faults = _others_off(pg, rects, b, others, own)
    n = len(kept)
    left = sum(len(sp["chars"]) for blk in pg.get_text("rawdict", flags=pymupdf.TEXTFLAGS_RAWDICT, clip=b)["blocks"]
               if blk.get("type") == 0 for ln in blk["lines"] for sp in ln["spans"])
    drawn = _draw_glyphs(pg, src, page, glyphs)
    pix = pg.get_pixmap(matrix=pymupdf.Matrix(RASTER, RASTER), clip=b, alpha=False)
    return pix.tobytes("png"), {"ok": left == 0 and not faults and drawn == len(glyphs), "drawings": [n, n], "text": left,
                                "raster": True, **({"glyphs": [len(glyphs), drawn]} if glyphs else {}), **faults}


_PATH = re.compile(r'<path ((?:[^>]*?\s)?)d="([^"]*)"([^>]*?)/>')
_TRANSFORM = re.compile(r'transform="matrix\(([^)]*)\)"')
_NUM = re.compile(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[A-Za-z]")
_HIDDEN = re.compile(r"<(clipPath|mask|pattern|symbol|defs)\b.*?</\1>", re.S)     # paths that only clip, mask or
                                                                                 # repeat: never drawn as they stand


def _subpaths_of(d, m):
    """an SVG path's subpaths -> [(their text, their items as PyMuPDF's drawings give them, through matrix m)], or None
    for a path this cannot read (MuPDF writes absolute M, L, H, V, C and Z)"""
    toks, out, k = _NUM.findall(d), [], 0
    at = start = None
    cmd, piece, items = None, [], []
    pt = lambda x, y: pymupdf.Point(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
    def close():
        if piece:
            out.append((" ".join(piece), items))
    while k < len(toks):
        t = toks[k]
        if t.isalpha():
            if t not in "MLHVCZ":
                return None
            cmd = t
            k += 1
            if cmd == "M":
                close()
                piece, items = ["M"], []
            elif cmd == "Z":
                piece.append("Z")
                at = start
                continue
            else:
                piece.append(cmd)
            continue
        if cmd is None or at is None and cmd != "M":
            return None
        n = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "Z": 0}[cmd]
        if n == 0 or k + n > len(toks) or any(v.isalpha() for v in toks[k:k + n]):
            return None
        v = [float(x) for x in toks[k:k + n]]
        piece.extend(toks[k:k + n])
        k += n
        if cmd == "M":
            at = start = (v[0], v[1])
            cmd = "L"                                     # (numbers after a moveto are lines)
            continue
        nxt = (v[0], at[1]) if cmd == "H" else (at[0], v[0]) if cmd == "V" else (v[-2], v[-1])
        if cmd == "C":
            items.append(("c", pt(*at), pt(v[0], v[1]), pt(v[2], v[3]), pt(*nxt)))
        else:
            items.append(("l", pt(*at), pt(*nxt)))
        at = nxt
    close()
    return out


def _bounds(items):
    """a path's true box, as PyMuPDF gives a drawing's (a curve by its extremes, not its control points)"""
    xs, ys = [], []
    for it in items:
        xs += [it[1].x, it[-1].x]
        ys += [it[1].y, it[-1].y]
        if it[0] == "c":
            for axis, out in ((0, xs), (1, ys)):
                a, b, c, d = (p[axis] for p in it[1:5])
                qa, qb, qc = -a + 3 * b - 3 * c + d, 2 * (a - 2 * b + c), b - a     # (the derivative / 3)
                ts = [-qc / qb] if abs(qa) < 1e-12 and abs(qb) > 1e-12 else []
                if abs(qa) >= 1e-12:
                    disc = qb * qb - 4 * qa * qc
                    if disc >= 0:
                        ts = [(-qb + sgn * disc ** 0.5) / (2 * qa) for sgn in (1, -1)]
                out += [(1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d
                        for t in ts if 0 < t < 1]
    return min(xs), min(ys), max(xs), max(ys)


def _unpaint(text, origin, others, own):
    """other objects' lines taken out of a figure's SVG -> (svg text, {"lost", "kept"}): each path's parts (its
    subpaths within page.SPLIT of each other, as page.drawings parts the page's paths) whose box is the box of one of
    the other objects' lines, each edge within SAME_BOX (a fill and its stroke are two paths of one drawing: both go),
    removed; a path left without subparts goes. Boxes are compared in page coordinates (the SVG's from the cropbox's
    corner, origin). lost: the figure's own drawings that were in the file and are not now; kept: the other objects'
    lines in the box that no part matched"""
    if not others:
        return text, {}
    near = lambda a, b: all(abs(x - y) <= SAME_BOX for x, y in zip(a, b))
    hidden = [m.span() for m in _HIDDEN.finditer(text)]
    found, gone, left, edits = set(), [], [], []
    for mt in _PATH.finditer(text):
        if any(a <= mt.start() < b for a, b in hidden):
            continue
        attrs = mt.group(1) + mt.group(3)
        tm = _TRANSFORM.search(attrs)
        m = [float(v) for v in re.split(r"[ ,]+", tm.group(1).strip())] if tm else [1, 0, 0, 1, 0, 0]
        m[4] += origin[0]
        m[5] += origin[1]
        subs = _subpaths_of(mt.group(2), m)
        if not subs:
            continue
        owner = {id(it): k for k, (_, its) in enumerate(subs) for it in its}
        items = [it for _, its in subs for it in its]
        if not items:
            continue
        rect = _bounds(items)
        drop = set()
        for its, box in _parts({"items": items, "rect": rect}):
            hit = [k for k, o in enumerate(others) if near(box, o)]
            (gone if hit else left).append(box)
            if hit:
                found.update(hit)
                drop.update(owner[id(it)] for it in its)
        if drop:
            keep = [sp for k, (sp, _) in enumerate(subs) if k not in drop]
            edits.append((mt.span(), f'<path {mt.group(1)}d="{" ".join(keep)}"{mt.group(3)}/>' if keep else ""))
    for (a, b), new in reversed(edits):
        text = text[:a] + new + text[b:]
    lost = sum(1 for r in own if any(near(g, r) for g in gone) and not any(near(l, r) for l in left))
    kept = sum(1 for k, o in enumerate(others) if k not in found and any(near(l, o) for l in left))
    return text, {k: v for k, v in (("lost", lost), ("kept", kept)) if v}


JPEG_QUALITY = 90


def _rgb_pictures(doc, pg):
    """the page's CMYK pictures made RGB JPEGs, as the PDF draws them: an SVG carries a JPEG as it is, and a browser
    decodes an Adobe CMYK JPEG (Photoshop's, inverted, with its APP14 marker) as the negative of what a PDF reader
    draws (Graphic Communication's renders: N5 2024 Q1's packaging, black); the picture's soft mask kept"""
    for xref in sorted({im[0] for im in pg.get_images(full=True)}):
        try:
            pix = pymupdf.Pixmap(doc, xref)
        except (RuntimeError, ValueError):
            continue
        if not pix.colorspace or pix.colorspace.n != 4:
            continue
        rgb = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.Pixmap(pix, 0) if pix.alpha else pix)
        doc.update_stream(xref, rgb.tobytes("jpeg", jpg_quality=JPEG_QUALITY), compress=False)
        for key, value in (("Filter", "/DCTDecode"), ("ColorSpace", "/DeviceRGB"), ("BitsPerComponent", "8"),
                           ("Decode", "null"), ("DecodeParms", "null")):
            doc.xref_set_key(xref, key, value)


def svg(src, page, box, others=(), own=(), glyphs=()):
    rects, pdf = _page(src, page)
    out = pymupdf.open("pdf", pdf)
    pg = out[0]
    _rgb_pictures(out, pg)
    b = pymupdf.Rect(box) + (-PAD, -PAD, PAD, PAD)
    bt = tuple(b)
    before = _distinct([r for r in rects if _inside(r, bt)])
    full = pg.rect
    pictures = lambda: sum(1 for im in pg.get_image_info() if (pymupdf.Rect(im["bbox"]) & b).get_area())
    shown = pictures()
    for r in (pymupdf.Rect(full.x0, full.y0, full.x1, b.y0), pymupdf.Rect(full.x0, b.y1, full.x1, full.y1),
              pymupdf.Rect(full.x0, b.y0, b.x0, b.y1), pymupdf.Rect(b.x1, b.y0, full.x1, b.y1)):
        if not r.is_empty:
            pg.add_redact_annot(r, fill=False)
    pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE,    # (line art; a picture reaching past the box stays:
                        graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,   # 2016 AH scheme Q10's ℕ, a mask
                        text=pymupdf.PDF_REDACT_TEXT_NONE)                         # clipped to its letter)
    boxes = [pymupdf.Rect(im["bbox"]) for im in pg.get_image_info()]
    inside = [r for r in boxes if (r & b).get_area()]
    outside = [r for r in boxes if not (r & b).get_area() and not any((r & k).get_area() for k in inside)]
    for r in outside:                                                # pictures wholly outside the box (a redaction
                                                                     # takes every picture it overlaps: one overlapping
                                                                     # a picture inside stays, N5 2024 P2 Q14's)
        pg.add_redact_annot(r, fill=False)
    if outside:
        pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_REMOVE_UNLESS_INVISIBLE,
                            graphics=pymupdf.PDF_REDACT_LINE_ART_NONE, text=pymupdf.PDF_REDACT_TEXT_NONE)
    kept = pictures()
    after = _distinct([d["r"] for d in shapes(pg) if _inside(d["r"], bt)])
    same = len(before) == len(after) and len(_distinct(before + after)) == len(before)
    left = sum(len(sp["chars"]) for blk in pg.get_text("rawdict", flags=pymupdf.TEXTFLAGS_RAWDICT)["blocks"]
               if blk.get("type") == 0 for ln in blk["lines"] for sp in ln["spans"])
    drawn = _draw_glyphs(pg, src, page, glyphs)          # (its drawn text, as outlines: no font in the file)
    crop = b & pg.mediabox
    pg.set_cropbox(crop)
    text, faults = _unpaint(pg.get_svg_image(text_as_path=False), (crop.x0, crop.y0),
                            [o for o in others if _inside(o, bt)], [r for r in own if _inside(r, bt)])
    cmyk = _cmyk_jpegs(text)
    check = {"ok": same and kept == shown and left == 0 and not faults and drawn == len(glyphs) and not cmyk,
             "drawings": [len(before), len(after)], "pictures": [shown, kept], "text": left,
             **({"glyphs": [len(glyphs), drawn]} if glyphs else {}), **({"cmyk": cmyk} if cmyk else {}), **faults}
    return text, check


_JPEG = re.compile(r'data:image/jpeg;base64,([A-Za-z0-9+/=\s]+)')


def _cmyk_jpegs(text):
    """how many of the file's pictures are CMYK JPEGs (a browser draws an Adobe one as its negative: _rgb_pictures
    makes them RGB, and none should be left)"""
    import base64
    n = 0
    for m in _JPEG.finditer(text):
        head = base64.b64decode(re.sub(r"\s", "", m.group(1)[:8000]) + "===")[:6000]
        i = 2
        while i + 9 < len(head):                          # (the frame header's component count)
            if head[i] != 0xFF:
                i += 1
                continue
            if head[i + 1] in (0xC0, 0xC1, 0xC2):
                n += head[i + 9] == 4
                break
            i += 2 + (head[i + 2] << 8 | head[i + 3])
    return n
