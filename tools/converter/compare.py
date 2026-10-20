"""The comparison with the original (docs/converter.md, "The comparison"): what clears items without the user, and
where the reviewer should look.

  comparable(ids) -> all of them, both sides (a re-set side by what does not hang on its face: look.py; a paper side
      in the house font word by word too); stale(ids) -> those whose export changed since they were last compared
      (export.digest, both sides) or whose comparison code did (checker)
  render(ids) -> each piece and scheme frame of the development export drawn by the rendering core
      (tools/devsite/pieces.html, Chromium at SCALE px per pt, tools/shoot.mjs): whole, its text alone and its
      drawings alone, with where each object and formula was drawn
  question(qid, renders) -> report: the original's regions drawn by PyMuPDF at the same scale, the removed
      furniture and everything outside the piece's regions painted white; a paper side in the house font compared
      with the render word by word at the places the layout model gives (layout.place_runs), with the question's own
      maths cache. A word is cleared when its ink matches the original's within TOL px of position (each side's ink
      lies within TOL of the other's, after the best shift of at most SHIFT px; a word of symbols alone, whose shape
      is its font's, by its place: SYMBOL_DRIFT); a text object is cleared when all its words are and its formulas
      match by their ink (the same number of separate marks). Words are cut from the original where it printed them
      and from the render where the model put them, so text after a formula may move by the difference between
      MathJax's width and the printed one (a line may run past its box by DRIFT at most; moved back, nothing is
      wrong); a superscript or subscript is compared apart from its base; a rotated word is compared over its
      upright box. Every piece and frame, either side, also by what the eye sees (look.py: formulas, pictures,
      collisions, slots). Reports: courses/<course>/review/<id>.compare.json, with the digest of what was compared
      (the review list trusts a report only while it matches the export: review.compared); images in review/cmp/
      (not in git).
"""
import functools, json, os, shutil, socket, subprocess, threading
import numpy as np
import pymupdf
from common import COURSE, COURSE_DIR, ROOT, SITE_DIR, pdf_path
from converter import export, layout, look
from converter.store import code_stamp
from converter.page import pages
from converter.furniture import furniture
from converter.profile import profile
from converter.faces import HOUSE
from converter.spec import parse_id

SCALE = 3
SHIFT = 2               # px: the best alignment of a word is searched this far each way
SHIFT_X = 6             # px: and across, this far for a word that fails within SHIFT (2 pt: spacing a reader does not
                        # see, 2016 P2 Q5's sentence set tighter; a missing space, 3 pt, still fails)
TOL = 2                 # px: ink matches ink this close (two thirds of a point: MathType's "+" a little larger, a
                        # superscript minus a pixel higher, which the user's review found no difference)
CLEAR = 0.93            # share of each side's ink that must match
TINY = 30               # px of ink: a word with less on both sides (".", ",") needs only CLEAR_TINY (one stray
CLEAR_TINY = 0.75       # pixel of the letter before it is a ninth of a full stop)
SYMBOL_DRIFT = 0.25     # em: a word of symbols alone ("=", "+", "−", "."), its characters vouched for by the text, that
SYMBOL_CLEAR = 0.85     # fails by its shape is judged by its place: this share of its drawn ink within TOL of the
                        # original's after a shift of up to SYMBOL_DRIFT up or down and SHIFT_X across (the papers'
                        # Symbol "=" and "+" sit up to 0.2 em lower than sqa-font's Trebuchet ones, which the user's
                        # review found correct; the original's ink beside it, an italic f's hook by a full stop, does
                        # not count against it; a symbol drawn 0.35 em off its place still fails)
LIGHT = 215             # grey level above which a pixel is a light word's ink (white text on a dark shape)
DRIFT = 2.25            # pt: a line pushed on by a wider formula may run this far past its box (accepted: 1.75 + 0.5)
MARK_INK = 200          # grey level below which a pixel counts for a formula's marks (thin strokes stay whole)
MARKS_TOL = 1           # marks a formula's ink may differ by (antialiasing, a hyphen against MathJax's minus); the
                        # maths check compares its characters exactly and outline characters are found apart
INK = 140               # grey level below which a pixel is ink
FIG_INK = 220           # ... in a figure (hairlines, a graph's grid, come out lighter or darker in each renderer)
CMP_DIR = os.path.join(COURSE_DIR, "review", "cmp")
_kept = []              # (look.Originals: the original pages rendered once a process, made when first wanted)


def _pages():
    if not _kept:
        _kept.append(look.Originals())
    return _kept[0]
LINE_PAD = 2            # px: the original's line art, grown by this, is left out of the words' ink (a label beside a
                        # line: the best shift of the label must not be spoilt by the line); figures are compared whole
MATHS_PAD = 1           # px: and so are formulas, each side's own grown by this (compared by their marks instead: a
                        # word beside one would otherwise be judged on MathJax's glyphs against MathType's)
MATHS_OVERHANG = 0.2    # em: and no word is judged on ink this close beside a formula outside its own box
CHECKER = [__file__, os.path.join(ROOT, "tools", "converter", "layout.py"), os.path.join(ROOT, "tools", "shoot.mjs"),
           os.path.join(ROOT, "tools", "devsite", "pieces.html"), os.path.join(SITE_DIR, "fonts", "sqa-font-metrics.json")] \
    + [os.path.join(SITE_DIR, "js", "core", f) for f in ("fontmetrics.js", "layout.js", "maths.js", "piece.js")]


@functools.lru_cache(maxsize=None)
def checker():
    """the stamp of what makes a comparison: this code, the layout model, the page that draws the pieces and the
    rendering core (a report made by another is out of date); read once a process"""
    return code_stamp(*CHECKER)


def _free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    return port


def _shoot(ids, workers):
    import serve
    port = _free_port()
    threading.Thread(target=serve.serve, args=(port,), daemon=True).start()
    job = {"base": f"http://127.0.0.1:{port}", "course": COURSE, "ids": ids, "out": os.path.join(CMP_DIR, "render"),
           "workers": workers}
    res = subprocess.run(["node", os.path.join(ROOT, "tools", "shoot.mjs")], input=json.dumps(job), capture_output=True,
                         text=True, cwd=ROOT, timeout=3600)
    if res.returncode != 0:
        raise RuntimeError(res.stderr[-2000:])
    out = json.loads(res.stdout)
    if out["errors"]:
        raise RuntimeError("page errors: " + "; ".join(out["errors"][:5]))
    return out["written"]


def _gray(pix):
    """a pixmap as a grey image (uint8; converted in PyMuPDF: a colour image's channels averaged in Python took a
    comparison's time)"""
    if pix.colorspace is None or pix.colorspace.n != 1 or pix.alpha:
        pix = pymupdf.Pixmap(pymupdf.csGRAY, pix) if pix.colorspace and pix.colorspace.n != 1 else pix
        if pix.alpha:
            pix = pymupdf.Pixmap(pix, 0)
    return np.frombuffer(pix.samples_mv, np.uint8).reshape(pix.height, pix.stride)[:, :pix.width].copy()   # (its own:
                                                                               # the pixmap's memory goes with it)


def original(q, side, key, layer=None):
    """the piece's original as a grey image (uint8) of its frame (from its left edge, x0, to w, by h, at SCALE),
    furniture and the outside painted white (layer "lines": its text removed, the drawings and pictures alone;
    "text": its text alone); key "head" on the scheme's side is its header row. Built from whole pages rendered once
    (look.Originals)"""
    piece = q["pieces"][key] if side == "paper" else q["ms_head"] if key == "head" else q["ms"][key]
    x0 = min(0.0, piece.get("x0", 0.0))
    W, H = int(np.ceil((piece["w"] - x0) * SCALE)), int(np.ceil(piece["h"] * SCALE))
    img = np.full((H, W), 255, np.uint8)
    srcs = piece["source"]
    for k, s in enumerate(srcs):
        full = _pages().page(s["doc"], s["page"], SCALE)[layer or "whole"]
        fx, fy = s["at"]
        top = s["dy"]
        bottom = srcs[k + 1]["dy"] if k + 1 < len(srcs) else piece["h"]
        clip = [fx + x0, fy, fx + piece["w"], fy + bottom - top]
        sub, r0, c0 = look._clip(full, clip, SCALE)
        sub = sub.copy()
        white = []                                         # the furniture (a header row's titles are what it holds;
        if key != "head":                                  # furniture drawings are not painted out: painting their
            fu = furniture(s["doc"])[s["page"]]            # boxes would wipe text inside) and what lies outside
            white += [g["bb"] for g in pages(s["doc"])[s["page"]]["glyphs"] if g["n"] in fu["glyphs"]]   # the region
        r = s["rect"]
        white += [[clip[0], clip[1], clip[2], r[1]], [clip[0], r[3], clip[2], clip[3]],
                  [clip[0], clip[1], r[0], clip[3]], [r[2], clip[1], clip[2], clip[3]]]
        sub[look._mask(sub.shape, [b for b in white if b[2] > b[0] and b[3] > b[1]], SCALE, r0, c0, grow=0)] = 255
        y0 = int(round(top * SCALE))
        h = min(sub.shape[0], H - y0); w = min(sub.shape[1], W)
        if h > 0:
            img[y0:y0 + h, :w] = sub[:h, :w]
    return img


def _dilate(m, r):
    """m grown by r pixels each way, wrapping round its edges as np.roll does: across, then down (a square is the two
    passes in turn), each shift an in-place OR"""
    out = m.copy()
    for axis in (1, 0):
        src = out.copy()
        n = src.shape[axis]
        for s in range(1, min(r, n - 1) + 1):
            for d in (s, -s):                                 # out |= np.roll(src, d, axis), slice by slice
                k = d % n
                if axis == 1:
                    out[:, k:] |= src[:, :n - k]; out[:, :k] |= src[:, n - k:]
                else:
                    out[k:] |= src[:n - k]; out[:k] |= src[n - k:]
    return out


def _match(a, b):
    """how well two ink masks agree: the best over shifts (SHIFT each way, then across to SHIFT_X if that does not
    clear) of the smaller share of each side's ink lying within TOL px of the other's"""
    na, nb = a.sum(), b.sum()
    if na == 0 and nb == 0:
        return 1.0
    if na == 0 or nb == 0:
        return 0.0
    da, db0 = _dilate(a, TOL), _dilate(b, TOL)              # (dilating then shifting is shifting then dilating)
    def best(dxs):
        out = 0.0
        for dy in range(-SHIFT, SHIFT + 1):
            for dx in dxs:
                bs = np.roll(np.roll(b, dy, axis=0), dx, axis=1)
                db = np.roll(np.roll(db0, dy, axis=0), dx, axis=1)
                out = max(out, min((bs & da).sum() / nb, (a & db).sum() / na))
        return out
    score = best(range(-SHIFT, SHIFT + 1))
    if score < CLEAR:
        score = max(score, best([dx for dx in range(-SHIFT_X, SHIFT_X + 1) if abs(dx) > SHIFT]))
    return float(score)


def _placed(a, b, drift):
    """the share of b's ink lying within TOL px of a's, the best over shifts of up to drift px up or down and SHIFT_X
    across (a symbol word's place: _match judges shapes)"""
    nb = b.sum()
    if nb == 0 or a.sum() == 0:
        return 0.0
    r = max(drift, SHIFT_X)
    a, b = np.pad(a, r), np.pad(b, r)                         # (no shift wraps ink round)
    da = _dilate(a, TOL)
    return float(max((np.roll(np.roll(b, dy, axis=0), dx, axis=1) & da).sum() / nb
                     for dy in range(-drift, drift + 1) for dx in range(-SHIFT_X, SHIFT_X + 1)))


def _turned(obj, box):
    """a box in a text object's own frame (x, y as if unturned) -> its upright box in the piece's frame"""
    if not obj.get("rot"):
        return box
    import math
    t = math.radians(obj["rot"]); c, s = math.cos(t), math.sin(t)
    ox, oy = obj["x"], obj["y"]
    pts = []
    for u, v in ((box[0], box[1]), (box[2], box[1]), (box[0], box[3]), (box[2], box[3])):
        u, v = u - ox, v - oy
        pts.append((ox + u * c - v * s, oy + u * s + v * c))
    return [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)]


def printed(obj, style):
    """the text object with its formulas at their printed widths (where the original has its words)"""
    return {**obj, "paras": [{**p, "runs": [{"ph": {**r["_ph"], "size": r.get("size") or style["size"]}} if "tex" in r else r
                                            for r in p["runs"]]} for p in obj["paras"]]}


def formulas_of(obj, style):
    """[(tex, box)] of a text object's formulas where the layout model puts them (typeset, or as printed for an object
    from printed())"""
    out = []
    for line in layout.place_runs(obj, style):
        for p in line["runs"]:
            r = p["run"]
            if "tex" in r or r.get("ph"):
                m = layout.MATHS.get(layout.maths_key(r, style)) if "tex" in r else None
                box = m if m else (r.get("_ph") or r["ph"])
                base = obj["y"] + line["baseline"]
                x = obj["x"] + p["x"]
                out.append((r.get("tex"), _turned(obj, [x, base - box["h"], x + box["w"], base + box["d"]])))
    return out


def components(mask, inner=None):
    """the number of separate marks in an ink mask (8-connected), counting only marks whose centre lies inside `inner`
    (a box in the mask's pixels) if given, and no thin horizontal rules (a fraction bar or an overline: left out on
    both sides, so only the characters are counted)"""
    seen = np.zeros_like(mask, dtype=bool)
    h, w = mask.shape
    n = 0
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]:
            continue
        stack, pts = [(y0, x0)], []
        seen[y0, x0] = True
        while stack:
            y, x = stack.pop()
            pts.append((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not seen[yy, xx]:
                        seen[yy, xx] = True
                        stack.append((yy, xx))
        cy = sum(p[0] for p in pts) / len(pts); cx = sum(p[1] for p in pts) / len(pts)
        ys = [p[0] for p in pts]; xs = [p[1] for p in pts]
        tall, wide = max(ys) - min(ys) + 1, max(xs) - min(xs) + 1
        if tall <= 4 and wide >= 6 * tall:
            continue                                          # a rule (fraction bar, vinculum, minus, equals)
        if inner is None or (inner[0] <= cx <= inner[2] and inner[1] <= cy <= inner[3]):
            n += 1
    return n


def _marks(ink, box, pad=6):
    """the separate marks of a formula's box (its edges' neighbours left out)"""
    H, W = ink.shape
    c0, r0 = max(int(box[0] * SCALE) - pad, 0), max(int(box[1] * SCALE) - pad, 0)
    c1, r1 = min(int(np.ceil(box[2] * SCALE)) + pad, W), min(int(np.ceil(box[3] * SCALE)) + pad, H)
    if c1 <= c0 or r1 <= r0:
        return 0
    inner = [box[0] * SCALE - c0, box[1] * SCALE - r0, box[2] * SCALE - c0, box[3] * SCALE - r0]
    return components(ink[r0:r1, c0:c1], inner)


def words_of(obj, style):
    """[(text, box in the piece's frame, light: set in a light colour)] of a text object's words at the layout model's
    places; a word runs across
    runs ("−0.871") and ends at a space, a formula, a tab or a script's start or end ("s⁻¹" is "s" and "⁻¹": a script
    is placed apart from its base, and a third of a point between them is no difference the eye sees)"""
    m = layout.metrics()
    out = []
    st = {**style, **({"size": obj["size"]} if "size" in obj else {})}
    for line in layout.place_runs(obj, style):
        word, box, level, light = "", None, 0, False
        def close():
            nonlocal word, box, light
            if word.strip():
                out.append((word, _turned(obj, box), light))
            word, box, light = "", None, False
        for p in line["runs"]:
            r = p["run"]
            if r.get("ph") or "s" not in r:
                close()
                continue
            lv = 1 if r.get("sup") else -1 if r.get("sub") else 0
            if lv != level:
                close()
                level = lv
            fm = m[layout.face(r)]
            sz = layout.size(r, st)
            a, d = fm["ascent"] / fm["upem"], -fm["descent"] / fm["upem"]
            base = obj["y"] + line["baseline"] + layout.script_shift(r, st)
            x, s = obj["x"] + p["x"], r["s"]
            for k, c in enumerate(s):                     # (each character's advance, its kerning, its tracking)
                w = layout.text_width(s[:k + 1], layout.face(r), sz) - layout.text_width(s[:k], layout.face(r), sz) \
                    + r.get("ls", 0.0) * sz
                if c.isspace():                               # (a fixed space too: "12 V" is two words)
                    close()
                    x += w + (p["spacing"] if c == " " else 0.0)
                    continue
                b = [x, base - a * sz, x + w, base + d * sz]
                box = b if box is None else [min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3])]
                word += c
                light = light or _light(r.get("color"))
                x += w
        close()
    return out


def _light(color):
    """a run's colour is light (white text over a picture or a dark shape)"""
    if not color or not color.startswith("#") or len(color) != 7:
        return False
    r, g, b = (int(color[k:k + 2], 16) for k in (1, 3, 5))
    return 0.299 * r + 0.587 * g + 0.114 * b > 160


def _crop(mask, box, pad=3):
    H, W = mask.shape
    c0, c1 = max(int(box[0] * SCALE) - pad, 0), min(int(np.ceil(box[2] * SCALE)) + pad, W)
    r0, r1 = max(int(box[1] * SCALE) - pad, 0), min(int(np.ceil(box[3] * SCALE)) + pad, H)
    return mask[r0:r1, c0:c1] if c1 > c0 and r1 > r0 else np.zeros((1, 1), bool)


def _same_shape(a, b):
    h, w = max(a.shape[0], b.shape[0]), max(a.shape[1], b.shape[1])
    pa, pb = np.zeros((h, w), bool), np.zeros((h, w), bool)
    pa[:a.shape[0], :a.shape[1]] = a; pb[:b.shape[0], :b.shape[1]] = b
    return pa, pb


def _owners(shape, texts, side, size):
    """which word each pixel of one side belongs to (its index in the piece's order of words), -1 none, -2 by a formula
    (MATHS_OVERHANG either side: MathJax's italic letters overhang their boxes): a word is judged on its own ink, not
    on the edge of the glyph against it (a script split from its base, a full stop by a word)"""
    lab = np.full(shape, -1, np.int32)
    pad = int(round(MATHS_OVERHANG * size * SCALE))
    for _, _, forms in texts:
        for f in forms:
            r0, r1, c0, c1 = _span(f[side], shape, MATHS_PAD, pad)
            lab[r0:r1, c0:c1] = -2
    k = 0
    for _, words, _ in texts:
        for w in words:
            r0, r1, c0, c1 = _span(w[side], shape, 0, 0)
            lab[r0:r1, c0:c1] = k
            k += 1
    return lab


def _span(box, shape, pad_y, pad_x):
    """a box in pt -> (r0, r1, c0, c1) pixel bounds in an image of that shape, grown by the pads in px"""
    H, W = shape
    return (max(int(box[1] * SCALE) - pad_y, 0), min(int(np.ceil(box[3] * SCALE)) + pad_y, H),
            max(int(box[0] * SCALE) - pad_x, 0), min(int(np.ceil(box[2] * SCALE)) + pad_x, W))


def compare_piece(img_r, img_o, piece, style, lines_o=None):
    """each text object's words (the original's at their printed places, the render's at the model's: text after a
    formula moves by the difference between MathJax's width and the printed one; each word on its own ink) and
    formulas (compared by their ink: the same number of separate marks, which catches a missing or extra character)"""
    from converter.assemble import walk
    objs = []
    ink_r, ink_o = img_r < INK, img_o < INK
    lines = _dilate(lines_o < INK, LINE_PAD) if lines_o is not None else np.zeros_like(ink_o)
    def without(ink):                                         # the render's frame may differ by a pixel or two
        m = np.zeros_like(ink); h, w = min(ink.shape[0], lines.shape[0]), min(ink.shape[1], lines.shape[1])
        m[:h, :w] = lines[:h, :w]
        return ink & ~m
    wink_r, wink_o = without(ink_r), without(ink_o)
    texts, at = [], {}                                        # (object in the piece's frame, [(text, bo, br)], [(tex,
    for o, ox, oy in walk(piece["objects"]):                  # bo, br)]): bo where printed, br where drawn
        if o["t"] == "text":
            o = {**o, "x": o["x"] + ox, "y": o["y"] + oy}     # (a table's cell is placed in it)
            po = printed(o, style)
            at[o["id"]] = len(texts)
            texts.append((o, [(t, bo, br, light) for (t, bo, _), (_, br, light) in zip(words_of(po, style), words_of(o, style))],
                          [(tex, bo, br) for (_, bo), (tex, br) in zip(formulas_of(po, style), formulas_of(o, style))]))
    for mask, side in ((wink_o, 1), (wink_r, 2)):             # formulas: out of the words' ink, each side its own
        for _, _, forms in texts:
            for f in forms:
                r0, r1, c0, c1 = _span(f[side], mask.shape, MATHS_PAD, MATHS_PAD)
                mask[r0:r1, c0:c1] = False
    own_o, own_r = _owners(wink_o.shape, texts, 1, style["size"]), _owners(wink_r.shape, texts, 2, style["size"])
    first, k = {}, 0                                          # each text object's first word in the piece's order
    for i, (_, words, _) in enumerate(texts):
        first[i] = k
        k += len(words)
    for o, ox, oy in walk(piece["objects"]):
        if o["t"] == "group" and o.get("role") == "figure":     # its drawing file passed its check, no label far off,
            img = o["children"][0]                                # and its drawing's ink matches the original's
            box = [ox + o["x"] + img["x"], oy + o["y"] + img["y"]]
            box += [box[0] + img["w"], box[1] + img["h"]]
            score = round(_match(*_same_shape(_crop(img_o < FIG_INK, box), _crop(img_r < FIG_INK, box))), 3)
            ok = bool(o.get("_check", {}).get("ok")) and not o.get("_far") and score >= CLEAR
            objs.append({"id": o["id"], "figure": True, "cleared": ok, "words": [], "formulas": [], "score": score,
                         "why": "" if ok else f"drawing file {o.get('_check')}, labels far {o.get('_far')}, ink {score}"})
            continue
        if o["t"] != "text":
            continue
        i = at[o["id"]]
        o, words, forms = texts[i]
        ws, drift = [], 0.0
        edge = o["x"] + o.get("w", 0.0) + DRIFT if not o.get("rot") and o.get("w") else None
        for j, (text, bo, br, light) in enumerate(words):
            k = first[i] + j
            io, ir = (img_o > LIGHT, img_r > LIGHT) if light else (wink_o, wink_r)
            a = _crop(io, bo) & np.isin(_crop(own_o, bo), (k, -1))
            b = _crop(ir, br) & np.isin(_crop(own_r, br), (k, -1))
            score = round(_match(*_same_shape(a, b)), 3)
            ok = score >= (CLEAR_TINY if 0 < a.sum() < TINY and 0 < b.sum() < TINY else CLEAR)
            placed = None
            if not ok and not any(c.isalnum() for c in text):
                placed = round(_placed(*_same_shape(a, b), round(SYMBOL_DRIFT * style["size"] * SCALE)), 3)
                ok = placed >= SYMBOL_CLEAR
            drift = max(drift, abs(br[0] - bo[0]))
            ws.append({"text": text, "score": score, **({"placed": placed} if placed is not None else {}), "ok": ok,
                       "box": [round(v, 2) for v in br],
                       "shift": round(br[0] - bo[0], 2), **({"past": True} if edge is not None and br[2] > edge else {})})
        fs = []
        for tex, bo, br in forms:
            if o.get("rot"):                                  # its upright box holds its neighbours: the maths check only
                fs.append({"tex": tex, "marks": None, "ok": True, "box": [round(v, 2) for v in br]})
                continue
            no, nr = _marks(img_o < MARK_INK, bo), _marks(img_r < MARK_INK, br)
            fs.append({"tex": tex, "marks": [no, nr], "ok": abs(no - nr) <= MARKS_TOL, "box": [round(v, 2) for v in br],
                       "box_o": [round(v, 2) for v in bo]})
        ok = all(w["ok"] and not w.get("past") for w in ws) and all(f["ok"] for f in fs) \
            and (edge is not None or drift <= DRIFT)              # (a rotated or boxless one: its drift as before)
        objs.append({"id": o["id"], "cleared": ok, "words": ws, "formulas": fs, "drift": round(drift, 2)})
    return objs


def _load_png(path):
    pix = pymupdf.Pixmap(path)
    return _gray(pix)


def comparable(ids):
    """the questions the comparison takes: all of them, both sides (a re-set side by what does not hang on its face:
    look.py; a paper side in the house font word by word too)"""
    return list(ids)


def stale(ids):
    """the questions with no comparison of what is exported now"""
    out = []
    for qid in ids:
        path = os.path.join(COURSE_DIR, "review", f"{qid}.compare.json")
        old = json.load(open(path)) if os.path.exists(path) else {}
        if old.get("checker") != checker() or old.get("export") != export.digest(qid):
            out.append(qid)
    return out


RENDER_DIR = os.path.join(CMP_DIR, "render")
KINDS = ("formulas", "pictures", "collisions", "slots")     # what look.py checks in each piece


def render(ids, workers=6):
    """every paper piece and scheme frame of the questions (as the development export has them) drawn by the
    rendering core, `workers` browser pages side by side, into RENDER_DIR (each piece's shots and where its objects
    were drawn: tools/shoot.mjs) -> the pieces drawn"""
    shutil.rmtree(RENDER_DIR, ignore_errors=True)          # (no piece of an older run is read)
    return _shoot(ids, workers)


_index = {}             # (the last render's pieces by question: the folder listed once a process)


def _rendered(qid):
    """a question's pieces drawn by the last render -> {name: the path of its files, without their endings}"""
    if not _index and os.path.isdir(RENDER_DIR):
        for f in os.listdir(RENDER_DIR):
            if f.endswith(".json"):
                _index.setdefault(f.split("--")[0], {})[f[:-5]] = os.path.join(RENDER_DIR, f[:-5])
    return _index.get(qid, {})


def question(qid, renders=None):
    """one question compared with its original (its pieces as the last render drew them, or as `renders` names them)
    -> {"pieces": {"paper/<piece>": [object report]} (a paper side in the house font, word by word), "look":
    {"<side>/<piece>": {"formulas", "pictures", "collisions", "slots"}} (every piece and scheme frame: look.py)}"""
    renders = renders if renders is not None else _rendered(qid)
    q = json.load(open(os.path.join(export.DEV_DIR, "q", f"{qid}.json")))
    layout.MATHS.update(q.get("maths", {}))                # its formulas as the site draws them (whatever ran before)
    rep = {"pieces": {}, "look": {}, "export": export.digest(qid), "checker": checker()}
    os.makedirs(os.path.join(CMP_DIR, "orig"), exist_ok=True)
    frames = [("paper", name, piece, q["style"]) for name, piece in q["pieces"].items()] + \
        [("ms", name, piece, q["ms_style"]) for name, piece in (q.get("ms") or {}).items()] + \
        ([("ms", "head", q["ms_head"], q["ms_style"])] if q.get("ms_head") else [])
    for side, name, frame, style in frames:
        base = renders.get(f"{qid}--{side}--{name}")
        if base is None:
            continue
        meta = json.load(open(base + ".json"))
        whole_r, text_r, graphics_r = (_load_png(base + end) for end in (".png", "--text.png", "--graphics.png"))
        src = q["source"]["paper" if side == "paper" else "ms"]
        lines_o, text_o = original(q, side, name, "lines"), original(q, side, name, "text")
        if side == "paper" and profile(src)["body"]["font"] == HOUSE:
            img_o = original(q, side, name)
            pymupdf.Pixmap(pymupdf.csGRAY, img_o.shape[1], img_o.shape[0], img_o.astype(np.uint8).tobytes(),
                           0).save(os.path.join(CMP_DIR, "orig", f"{qid}--paper--{name}.png"))
            # (the images start at the frame's left edge: compared there, reported in the frame)
            x0 = min(0.0, frame.get("x0", 0.0))
            framed = {**frame, "objects": [{**o, "x": o["x"] - x0} for o in frame["objects"]]}
            rep["pieces"][f"paper/{name}"] = _moved(compare_piece(whole_r, img_o, framed, style, lines_o), x0)
        k = look.doc_scale(src)
        fs = formulas_look(frame, meta, text_r, style, k, q.get("maths", {}))
        rep["look"][f"{side}/{name}"] = {
            "formulas": {"items": fs, "n": len(fs)},
            "pictures": look.pictures(frame, meta, graphics_r, lines_o),
            "collisions": look.collisions(frame, meta, text_r, graphics_r, text_o, lines_o, k, style["size"]),
            "slots": look.slots(frame, meta, style) if side == "ms" else {"items": [], "n": 0}}
    return rep


class _Late(Exception):
    pass


def compare_paper(args):
    """a paper's questions compared in a worker process of a run (convert.py run_compare; the worker ends after it:
    the paper's documents and pages leave memory with it), each within `limit` seconds -> [(qid, report or None, why
    it failed or None)]"""
    import signal
    qids, limit = args
    out = []
    for qid in qids:
        def late(*_):
            raise _Late(f"compare: {qid} took over {limit} s (find what is slow)")
        signal.signal(signal.SIGALRM, late)
        signal.alarm(limit)
        try:
            out.append((qid, question(qid), None))
        except _Late as e:
            out.append((qid, None, str(e)))
        finally:
            signal.alarm(0)
    return out


def formulas_look(frame, meta, text_r, style, k, maths):
    """each formula of a frame as drawn (where the page put it) against its printed ink (look.compare_formula) ->
    [{"text", "k", "tex", "ok", "why", "unexplained", "box", "marks"}] (boxes in the frame's coordinates)"""
    from converter.assemble import walk
    texts = {o["id"]: o for o, _, _ in walk(frame["objects"]) if o["t"] == "text"}
    out = []
    for f in meta["formulas"]:
        o = texts.get(f["text"])
        runs = [r for p in (o or {}).get("paras", []) for r in p["runs"] if "tex" in r]
        if f["k"] >= len(runs) or not runs[f["k"]].get("_src"):
            continue
        run, box = runs[f["k"]], look._pt(f["box"], meta)
        item = {"text": f["text"], "k": f["k"], "tex": run["tex"], "box": box}
        st = {**style, **({"size": o["size"]} if "size" in o else {})}
        m = maths.get(layout.maths_key(run, st))
        if f["missing"] or not m or not m.get("svg"):
            out.append({**item, "ok": False, "why": "not typeset", "unexplained": [1.0, 1.0], "marks": [box]})
            continue
        src = run["_src"]
        O, bo, _ = look.printed_formula(src, SCALE * k, _pages())
        R, br, (cx, cy) = look.drawn_formula(text_r, f["box"], m["h"], 0.25, layout.size(run, st))
        res = look.compare_formula(O, bo, R, br, src["size"] * k * SCALE)
        marks = [look._pt([cx + b[0] / SCALE, cy + b[1] / SCALE, cx + b[2] / SCALE, cy + b[3] / SCALE], meta)
                 for b in res.pop("marks")]
        out.append({**item, **res, "marks": marks})
    return out


def _moved(objs, dx):
    """an object report's boxes moved dx across"""
    for o in objs:
        for item in o["words"] + o["formulas"]:
            for k in ("box", "box_o"):
                if k in item:
                    item[k] = [round(item[k][0] + dx, 2), item[k][1], round(item[k][2] + dx, 2), item[k][3]]
    return objs
