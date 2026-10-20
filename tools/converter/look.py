"""What the eye sees, object by object, on both sides of every question, re-set documents too (docs/converter.md,
"The comparison"): the pieces and scheme frames as the site draws them (tools/shoot.mjs: whole, the text alone, the
drawings alone, and where each object and formula was drawn) against the original. Text in another face cannot be
matched letter by letter, but formulas (MathJax's Termes and Symbol against MathType's Times and Symbol), pictures,
lines and labels can.

  formula(...) -> report: a formula's ink against its printed ink at the size the site sets it (a re-set document's
      printed size times its scale), aligned column by column (an elastic alignment: MathJax spaces a formula a
      little differently everywhere; a glyph drawn in the wrong place or size, missing or extra, leaves ink of one
      side the other cannot explain), and as tall (no weight: a stroke is a pixel or two at this scale)
  pictures(...) -> [report]: each picture and figure drawing drawn as printed (an empty drawing file: the ℕ AH
      Mathematics 2016's scheme Q10 prints as a picture)
  collisions(...) -> [report]: text running into a rule or a drawing where it did not as printed (old 2007 scheme
      Q28's working into its brace)
  slots(...) -> [report]: each label, number and mark a scheme shows reads as printed
Each check gives {"items": [report], "n": how many it looked at} (pictures, collisions and slots list only what
differs; formulas every formula, with its measures, for tuning): a report {"ok", "why", "box": where it is drawn
(pt, the piece's frame), "marks": [box] where it differs}.
"""
import collections, functools, re
import numpy as np
import pymupdf
from common import pdf_path
from converter.page import pages as doc_pages

SCALE = 3               # px per pt: the screenshots' (compare.SCALE)
INK = 170               # grey level below which a pixel is ink (a formula's thin strokes, a fraction's bar)
TOL_Y = 0.08            # em: a column's ink is explained by the other side's within this up or down (MathJax's
                        # Termes letters stand a little higher or lower than MathType's Times)
TOL_X = 1               # px: and this far across
STRETCH = 0.5           # px of ink: what the alignment pays to stretch or squeeze by a column (spacing differs a
                        # little everywhere; a glyph drawn far from its place costs more than its ink)
FAR = 0.15              # em: ink of one side with none of the other's this close, where the alignment puts it, is
BLOB = 0.025            # em²: (this much of it in one place) a difference the eye sees: a script or a limit out of
                        # place, a bracket's missing length, a letter missing or extra (nearer, a face's own shapes:
                        # MathJax's Termes against MathType's Times, a radical's tick)
SIZE = 1.3              # a formula drawn this much taller or shorter than printed (its ink's height)
PAD = 0.3               # em round a formula's printed box, to take in what its glyphs' boxes do not (a radical's tick)
CROSS = 0.02            # em²: text ink over a line, more than as printed, that is a collision
LINE_INK = 110          # grey level below which a drawing's pixel is a line's (a mid-grey fill under a label is no
                        # line: Higher 2022 P2 Q1's pitch)
PICTURE = 0.25          # share of a picture's printed ink at least drawn
SHAPE = 0.8             # share of each side's ink matching (compare._match) for a picture to be drawn as printed


# ---- the original, page by page ------------------------------------------------------------------------------

class Originals:
    """the original pages a comparison needs, rendered at a zoom: whole, their text alone and their line art and
    pictures alone (the last few kept: questions come paper by paper)"""

    def __init__(self, keep=6):
        self.keep, self.cache = keep, collections.OrderedDict()

    def page(self, doc, page, zoom):
        key = (doc, page, round(zoom, 4))
        if key in self.cache:
            self.cache.move_to_end(key)
            return self.cache[key]
        from converter.drawings import layer
        src = pymupdf.open(pdf_path(doc))
        out = {"whole": _render(src, page, zoom)}
        src.close()
        for kind, name in (("text", "textonly"), ("lines", "textless")):     # (made once, kept on disk: the
            out[kind] = _render(pymupdf.open("pdf", layer(doc, page, name)), 0, zoom)   # redaction is slow)
        self.cache[key] = out
        while len(self.cache) > self.keep:
            self.cache.popitem(last=False)
        return out


def _render(doc, page, zoom):
    pix = doc[page].get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), colorspace=pymupdf.csGRAY, alpha=False)
    return np.frombuffer(pix.samples_mv, np.uint8).reshape(pix.height, pix.stride)[:, :pix.width].copy()


def _clip(img, box, zoom):
    """the pixels of a box (pt) in an image at zoom -> (sub-image, row, column of its corner)"""
    H, W = img.shape
    r0, c0 = max(int(np.floor(box[1] * zoom)), 0), max(int(np.floor(box[0] * zoom)), 0)
    r1, c1 = min(int(np.ceil(box[3] * zoom)), H), min(int(np.ceil(box[2] * zoom)), W)
    return img[r0:max(r1, r0), c0:max(c1, c0)], r0, c0


def _mask(shape, boxes, zoom, r0, c0, grow=1):
    """the pixels inside boxes (pt) in a clip whose corner is (r0, c0) at zoom, each grown by `grow` px"""
    m = np.zeros(shape, bool)
    for b in boxes:
        y0, x0 = max(int(np.floor(b[1] * zoom)) - r0 - grow, 0), max(int(np.floor(b[0] * zoom)) - c0 - grow, 0)
        y1, x1 = int(np.ceil(b[3] * zoom)) - r0 + grow, int(np.ceil(b[2] * zoom)) - c0 + grow
        if y1 > y0 and x1 > x0:
            m[y0:y1, x0:x1] = True
    return m


def printed_formula(src, zoom, originals):
    """a formula's printed ink at zoom, alone (its glyphs' ink within their boxes, its drawings' within theirs: the
    words beside it and the rules round it left out) -> (ink, baseline row, the clip's corner in pt)"""
    page = originals.page(src["doc"], src["page"], zoom)
    pg = doc_pages(src["doc"])[src["page"]]
    pad = PAD * src["size"]
    box = [src["box"][0] - pad, src["box"][1] - pad, src["box"][2] + pad, src["box"][3] + pad]
    text, r0, c0 = _clip(page["text"], box, zoom)
    lines, _, _ = _clip(page["lines"], box, zoom)
    by_n = {g["n"]: g for g in pg["glyphs"]}
    glyphs = _mask(text.shape, [by_n[n]["bb"] for n in src["glyphs"] if n in by_n], zoom, r0, c0)
    drawn = _mask(text.shape, [pg["drawings"][i]["r"] for i in src["drawings"] if i < len(pg["drawings"])], zoom, r0, c0)
    ink = ((text < INK) & glyphs) | ((lines < INK) & drawn)
    return ink, src["y"] * zoom - r0, (c0 / zoom, r0 / zoom)


def drawn_formula(text_img, box, h, pad_em, size):
    """a formula's ink as drawn (the text layer's screenshot), within its box (pt, the piece's frame) and a little
    above and below (glyphs reach past the box MathJax gives) -> (ink, baseline row, the clip's corner in pt)"""
    pad = pad_em * size
    sub, r0, c0 = _clip(text_img, [box[0] - 1 / SCALE, box[1] - pad, box[2] + 1 / SCALE, box[3] + pad], SCALE)
    return sub < INK, (box[1] + h) * SCALE - r0, (c0 / SCALE, r0 / SCALE)


SVG_PAD = 300           # MathJax units (thousandths of an em): what a formula's SVG draws past its box (an italic f's
                        # hook, a radical's tick) is taken in


_NESTED = re.compile(r"<svg ([^>]*)>(((?!<svg).)*?)</svg>", re.S)


def _flat(svg):
    """a MathJax SVG with its nested <svg> viewports (a tall bracket's extender, stretched by its viewBox and clipped to
    its piece) made groups: transformed and clipped alike (MuPDF draws a nested viewport's whole content, unclipped:
    an extender as a bar past its bracket)"""
    n = [0]
    def group(m):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
        x, y, w, h = (float(a.get(k, 0)) for k in ("x", "y", "width", "height"))
        vx, vy, vw, vh = (float(v) for v in a.get("viewBox", f"0 0 {w} {h}").split())
        sx, sy = w / vw if vw else 1.0, h / vh if vh else 1.0
        n[0] += 1
        return (f'<clipPath id="flat{n[0]}"><rect x="{x}" y="{y}" width="{w}" height="{h}"/></clipPath>'
                f'<g clip-path="url(#flat{n[0]})"><g transform="translate({x - vx * sx},{y - vy * sy}) scale({sx},{sy})">'
                f'{m.group(2)}</g></g>')
    head, body = svg.split(">", 1)
    while True:                                               # (innermost first; the root's own tag kept apart)
        body2 = _NESTED.sub(group, body)
        if body2 == body:
            return head + ">" + body
        body = body2


def svg_ink(svg, size, zoom, sy=1.0):
    """a formula's ink as MathJax draws it: its SVG (the maths cache's, as the site draws it) rasterised by MuPDF at
    zoom px per pt, the formula at size pt, its height times sy (its vertical scale) -> (ink, baseline row)"""
    m = re.search(r'viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"', svg)
    x, y, w, h = (float(v) for v in m.groups())
    x, y, w, h = x - SVG_PAD, y - SVG_PAD, w + 2 * SVG_PAD, h + 2 * SVG_PAD
    unit = size / 1000.0
    head = re.sub(r'\swidth="[^"]*"', f' width="{w * unit:.3f}pt"', svg.split(">", 1)[0], count=1)
    head = re.sub(r'\sheight="[^"]*"', f' height="{h * unit * sy:.3f}pt"', head, count=1)
    if sy != 1.0 and "preserveAspectRatio" not in head:
        head = head.replace("<svg ", '<svg preserveAspectRatio="none" ', 1)
    head = head.replace(m.group(0), f'viewBox="{x:.1f} {y:.1f} {w:.1f} {h:.1f}"')
    doc = pymupdf.open(stream=_flat(head + ">" + svg.split(">", 1)[1]).encode(), filetype="svg")
    pix = doc[0].get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), colorspace=pymupdf.csGRAY, alpha=False)
    img = np.frombuffer(pix.samples_mv, np.uint8).reshape(pix.height, pix.stride)[:, :pix.width]
    ink = img < INK
    doc.close()
    return ink, -y * unit * zoom * sy


# ---- comparing two formulas --------------------------------------------------------------------------------

def _dilate(m, ry, rx):
    out = m.copy()
    for k in range(1, ry + 1):
        out[k:] |= m[:-k]; out[:-k] |= m[k:]
    if rx:
        o2 = out.copy()
        for k in range(1, rx + 1):
            o2[:, k:] |= out[:, :-k]; o2[:, :-k] |= out[:, k:]
        out = o2
    return out


def _cols(m):
    on = np.flatnonzero(m.any(axis=0))
    return (on[0], on[-1] + 1) if len(on) else (0, 0)


def _register(O, bo, R, br):
    """the two inks on common rows (their baselines on one row), each cut to the columns its ink spans"""
    bo, br = int(round(bo)), int(round(br))
    above, below = max(bo, br), max(O.shape[0] - bo, R.shape[0] - br)
    def place(m, b):
        out = np.zeros((above + below, m.shape[1]), bool)
        out[above - b:above - b + m.shape[0]] = m
        a, z = _cols(out)
        return out[:, a:z], a
    (o, ao), (r, ar) = place(O, bo), place(R, br)
    return o, r, ao, ar, above


def align(O, R, ty):
    """the elastic alignment of two inks' columns (dynamic time warping: each column of one side matched to one or
    more of the other's, in order; a match costs the ink of each column the other's, `ty` px up or down and TOL_X
    across, does not explain; stretching costs STRETCH) -> [(i, j)] the matched columns, in order"""
    dO, dR = _dilate(O, ty, TOL_X).astype(np.float32), _dilate(R, ty, TOL_X).astype(np.float32)
    Of, Rf = O.astype(np.float32), R.astype(np.float32)
    M = (Of.sum(0)[:, None] - Of.T @ dR) + (Rf.sum(0)[None, :] - dO.T @ Rf)
    n, m = M.shape
    D = np.full((n + 1, m + 1), np.inf, np.float32)
    D[0, 0] = 0.0
    step = np.zeros((n, m), np.int8)
    for d in range(n + m - 1):                                # (by anti-diagonals: each from the two before it)
        i = np.arange(max(0, d - m + 1), min(d, n - 1) + 1)
        j = d - i
        c = np.stack([D[i, j], D[i, j + 1] + STRETCH, D[i + 1, j] + STRETCH])
        k = c.argmin(axis=0)
        D[i + 1, j + 1] = M[i, j] + c[k, np.arange(len(i))]
        step[i, j] = k
    path, i, j = [], n - 1, m - 1
    while i >= 0 and j >= 0:
        path.append((i, j))
        k = step[i, j]
        i, j = (i - 1, j - 1) if k == 0 else (i - 1, j) if k == 1 else (i, j - 1)
    return path[::-1]


def _blobs(m):
    """the separate marks of a sparse mask (8-connected) -> [(area, [r0, c0, r1, c1])]"""
    seen, out = np.zeros_like(m), []
    for y0, x0 in zip(*np.nonzero(m)):
        if seen[y0, x0]:
            continue
        stack, n, box = [(y0, x0)], 0, [y0, x0, y0, x0]
        seen[y0, x0] = True
        while stack:
            y, x = stack.pop()
            n += 1
            box = [min(box[0], y), min(box[1], x), max(box[2], y), max(box[3], x)]
            for yy in (y - 1, y, y + 1):
                for xx in (x - 1, x, x + 1):
                    if 0 <= yy < m.shape[0] and 0 <= xx < m.shape[1] and m[yy, xx] and not seen[yy, xx]:
                        seen[yy, xx] = True
                        stack.append((yy, xx))
        out.append((n, [int(box[0]), int(box[1]), int(box[2]) + 1, int(box[3]) + 1]))
    return out


def measure(O, bo, R, br, em):
    """a printed formula's ink (O, its baseline row bo) against its drawn ink (R, br), both at the drawn scale (em: px
    to its size), aligned (align) -> {"far": [[area, box]] of each side's ink the other's cannot explain within FAR
    (em², boxes in px of R's clip; a printed mark's box where the alignment puts it in the drawing), "near": the share
    of each side's ink unexplained within the alignment's tolerance, "tall": drawn ink's height over printed}. No
    weight: at 3 px a point a stroke is a pixel or two, its share surviving an erosion as near noise as not (a bold
    letter is the reading's, checked glyph by glyph: checks.maths)"""
    o, r, ao, ar, top = _register(O, bo, R, br)
    ty, far = max(1, int(round(TOL_Y * em))), max(1, int(round(FAR * em)))
    path = align(o, r, ty)
    ii, jj = np.array([p[0] for p in path]), np.array([p[1] for p in path])
    def unexplained(d):
        dO, dR = _dilate(o, d[0], d[1]), _dilate(r, d[0], d[1])
        cover_o, cover_r = np.zeros_like(o), np.zeros_like(r)   # (each column's ink the matched columns of the
        np.logical_or.at(cover_o.T, ii, dR.T[jj])                #  other side explain, together)
        np.logical_or.at(cover_r.T, jj, dO.T[ii])
        return o & ~cover_o, r & ~cover_r
    near_o, near_r = unexplained((ty, TOL_X))
    far_o, far_r = unexplained((far, far))
    j_of = {}                                                  # (a printed column's place in the drawing)
    for i, j in path:
        j_of.setdefault(i, j)
    def drawn_box(b, printed):                                 # a registered box ([r0, c0, r1, c1]) in R's clip,
        if printed:                                            # [x0, y0, x1, y1]
            b = [b[0], j_of.get(b[1], 0), b[2], j_of.get(b[3] - 1, 0) + 1]
        return [int(b[1] + ar), int(b[0] - top + round(br)), int(b[3] + ar), int(b[2] - top + round(br))]
    out = {"far": [[[round(n / em / em, 4), drawn_box(b, printed)] for n, b in _blobs(m)]
                   for m, printed in ((far_o, True), (far_r, False))],
           "near": [round(float(near_o.sum() / max(o.sum(), 1)), 3), round(float(near_r.sum() / max(r.sum(), 1)), 3)]}
    rows = [_cols(o.T), _cols(r.T)]                            # (its ink's rows: how tall it is drawn)
    out["tall"] = round((rows[1][1] - rows[1][0]) / max(rows[0][1] - rows[0][0], 1), 3)
    return out


def judge(m):
    """a formula's measures (measure) -> (ok, why, marks: [box] where it differs): ink of one side the other cannot
    explain within FAR, BLOB em² in one place; drawn SIZE times taller or shorter"""
    why, marks = [], []
    for side, name in ((0, "printed, not drawn"), (1, "drawn, not printed")):
        big = [(a, b) for a, b in m["far"][side] if a >= BLOB]
        if big:
            why.append(f"{name}: {len(big)} mark{'s' * (len(big) > 1)} (up to {max(a for a, _ in big):.3f} em²)")
            marks += [b for _, b in big]
    if not 1 / SIZE <= m["tall"] <= SIZE:
        why.append(f"drawn {m['tall']:.2f} times as tall as printed")
    return not why, "; ".join(why), marks


def compare_formula(O, bo, R, br, em):
    """a printed formula's ink against its drawn ink (measure, judge) -> {"ok", "why", "measure", "marks": [box px in
    R's clip]}"""
    if not O.any() or not R.any():
        return {"ok": not O.any() and not R.any(), "why": "nothing drawn" if O.any() else "nothing printed" if R.any() else "",
                "measure": None, "marks": []}
    m = measure(O, bo, R, br, em)
    ok, why, marks = judge(m)
    return {"ok": ok, "why": why, "measure": m, "marks": marks}


# ---- objects: pictures, collisions, labels ----------------------------------------------------------------

def _ink_in(img, box, zoom=SCALE, level=INK):
    sub, _, _ = _clip(img, box, zoom)
    return sub < level


def pictures(frame, meta, graphics_r, lines_o):
    """each picture and figure drawing of a frame drawn as printed: some of its ink at all (an empty drawing file),
    and the same shape (it is drawn at its printed size: re-setting moves pictures, never scales them)"""
    from converter.assemble import walk
    from converter.compare import _match, _same_shape
    out, n = [], 0
    for o, _, _ in walk(frame["objects"]):
        if o["t"] != "img" or o.get("id") not in meta["objects"] or "_at" not in o:
            continue
        n += 1
        a = _ink_in(lines_o, _el(o["_at"], meta), level=220)
        b = _ink_in(graphics_r, meta["objects"][o["id"]], level=220)
        box = _pt(meta["objects"][o["id"]], meta)
        if a.sum() < 20:                                          # (nothing printed to compare: a white shape)
            continue
        if b.sum() < PICTURE * a.sum():
            out.append({"id": o["id"], "ok": False, "why": f"picture drawn empty or faint ({int(b.sum())} px of ink, "
                        f"{int(a.sum())} printed)", "box": box, "marks": [box]})
            continue
        score = _match(*_same_shape(a, b))
        if score < SHAPE:
            out.append({"id": o["id"], "ok": False, "why": f"picture drawn differently (ink match {score:.2f})",
                        "box": box, "marks": [box]})
    return {"items": out, "n": n}


def _pt(b, meta):
    """a box from the page's list (pt from the piece's corner: where both images start) in the frame's coordinates"""
    ox, oy = meta["origin"]
    return [round(b[0] - ox, 2), round(b[1] - oy, 2), round(b[2] - ox, 2), round(b[3] - oy, 2)]


def _el(b, meta):
    """a box in the frame's coordinates (a printed one: `_at`) from the piece's corner"""
    ox, oy = meta["origin"]
    return [b[0] + ox, b[1] + oy, b[2] + ox, b[3] + oy]


def collisions(frame, meta, text_r, graphics_r, text_o, lines_o, scale, size):
    """text running into a rule or a drawing: each text's and label's ink over the drawings' (grown by a pixel) as
    drawn, against the same as printed (ink areas scaled by the document's scale squared)"""
    from converter.assemble import walk
    over_r = (text_r < INK) & _dilate(graphics_r < LINE_INK, 1, 1)
    over_o = (text_o < INK) & _dilate(lines_o < LINE_INK, 1, 1)
    em2 = (size * SCALE) ** 2
    out, n = [], 0
    for o, _, _ in walk(frame["objects"]):
        if o["t"] not in ("text", "slot") or o.get("id") not in meta["objects"] or "_at" not in o:
            continue
        n += 1
        box = _pt(meta["objects"][o["id"]], meta)
        b = meta["objects"][o["id"]]
        sub, r0, c0 = _clip(over_r, b, SCALE)
        n_r = int(sub.sum())
        n_o = int(_clip(over_o, _el(o["_at"], meta), SCALE)[0].sum() * scale * scale)
        if n_r - n_o >= CROSS * em2:
            ys, xs = np.nonzero(sub)
            at = [round((c0 + xs.min()) / SCALE - meta["origin"][0], 2), round((r0 + ys.min()) / SCALE - meta["origin"][1], 2),
                  round((c0 + xs.max() + 1) / SCALE - meta["origin"][0], 2), round((r0 + ys.max() + 1) / SCALE - meta["origin"][1], 2)]
            out.append({"id": o["id"], "ok": False, "why": f"runs into a line or a drawing ({n_r} px of ink over one, "
                        f"{n_o} as printed)", "box": box, "marks": [at]})
    return {"items": out, "n": n}


def _plain(s):
    return "".join((s or "").split()).strip("()").rstrip(".•●+").strip("()")


def slots(frame, meta, style):
    """each label, number and mark a scheme frame shows reads as printed (brackets, a stop and an old margin's "•"
    aside: the scheme's own look is its style's)"""
    from converter.assemble import walk
    out, n = [], 0
    for o, _, _ in walk(frame["objects"]):
        if o["t"] != "slot" or o.get("id") not in meta["slots"] or not o.get("_fill"):
            continue
        n += 1
        shown, printed = meta["slots"][o["id"]], o["_fill"].get("s", "")
        if o["k"] == "num" and not shown:
            continue                                                  # (a number shown once, in the first frame)
        if _plain(shown) != _plain(printed):
            box = _pt(meta["objects"][o["id"]], meta)
            out.append({"id": o["id"], "ok": False, "why": f"shows \"{shown}\", printed \"{printed}\"", "box": box,
                        "marks": [box]})
    return {"items": out, "n": n}


@functools.lru_cache(maxsize=None)
def doc_scale(src):
    """how much larger the site sets a document than it was printed: a re-set one at the house size (reset.target),
    else as printed"""
    from converter.reset import needed, SIZE as HOUSE_SIZE
    from converter.sections import style_of
    return HOUSE_SIZE / style_of(src)["size"] if needed(src) else 1.0
