"""The comparison with the original (docs/converter_plan.md, "The comparison"): what clears items without the user.

  run(ids) -> {id: report}: each piece drawn by the rendering core (tools/devsite/pieces.html, Chromium at SCALE px
  per pt, tools/shoot.mjs) and the original's regions drawn by PyMuPDF at the same scale, the removed furniture and
  everything outside the piece's regions painted white; then compared word by word at the places the layout model
  gives (layout.place_runs). A word is cleared when its ink matches the original's within TOL px of position (each
  side's ink lies within TOL of the other's, after the best shift of at most SHIFT px); a text object is cleared when
  all its words are. Formula placeholders are left out (milestone 4 compares formulas by their ink); a rotated
  word is compared over its upright box. Reports: courses/<course>/review/<id>.compare.json; images in review/cmp/ (not in git).

Milestone 3 compares the 2016+ question papers: the documents drawn in their own font. Re-set documents are checked by
the re-setting invariants (milestone 7).
"""
import json, os, socket, subprocess, threading
import numpy as np
import pymupdf
from common import COURSE, COURSE_DIR, ROOT, pdf_path
from converter import export, layout
from converter.page import pages
from converter.furniture import furniture
from converter.profile import profile

SCALE = 3
SHIFT = 2               # px: the best alignment of a word is searched this far each way
TOL = 1                 # px: ink matches ink this close
CLEAR = 0.93            # share of each side's ink that must match
INK = 140               # grey level below which a pixel is ink
CMP_DIR = os.path.join(COURSE_DIR, "review", "cmp")
TEXT_ONLY = True        # milestone 3: text is compared alone (the originals drawn without their line art and pictures)


def _free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    return port


def _shoot(ids):
    import serve
    port = _free_port()
    threading.Thread(target=serve.serve, args=(port,), daemon=True).start()
    job = {"base": f"http://127.0.0.1:{port}", "course": COURSE, "ids": ids, "out": os.path.join(CMP_DIR, "render")}
    res = subprocess.run(["node", os.path.join(ROOT, "tools", "shoot.mjs")], input=json.dumps(job), capture_output=True,
                         text=True, cwd=ROOT, timeout=3600)
    if res.returncode != 0:
        raise RuntimeError(res.stderr[-2000:])
    out = json.loads(res.stdout)
    if out["errors"]:
        raise RuntimeError("page errors: " + "; ".join(out["errors"][:5]))
    return out["written"]


def _gray(pix):
    a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    return a[..., :3].mean(axis=2) if pix.n >= 3 else a[..., 0].astype(float)


def original(q, side, key):
    """the piece's original as a grey image of its frame (w x h at SCALE), furniture and the outside painted white"""
    piece = (q["pieces"] if side == "paper" else q["ms"])[key]
    W, H = int(np.ceil(piece["w"] * SCALE)), int(np.ceil(piece["h"] * SCALE))
    img = np.full((H, W), 255.0)
    srcs = piece["source"]
    for k, s in enumerate(srcs):
        src_doc = pymupdf.open(pdf_path(s["doc"]))
        doc = pymupdf.open()
        doc.insert_pdf(src_doc, from_page=s["page"], to_page=s["page"])
        page = doc[0]
        if TEXT_ONLY:                                      # drawings and pictures out: figures come with milestone 6
            page.add_redact_annot(page.rect, fill=False)
            page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_REMOVE, text=pymupdf.PDF_REDACT_TEXT_NONE,
                                  graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED)
        fx, fy = s["at"]
        top = s["dy"]
        bottom = srcs[k + 1]["dy"] if k + 1 < len(srcs) else piece["h"]
        clip = pymupdf.Rect(fx, fy, fx + piece["w"], fy + bottom - top)
        shape = page.new_shape()                           # paint out the furniture and what lies outside the region
        fu = furniture(s["doc"])[s["page"]]
        pg = pages(s["doc"])[s["page"]]
        for g in pg["glyphs"]:
            if g["n"] in fu["glyphs"]:
                shape.draw_rect(pymupdf.Rect(g["bb"]))
        # furniture drawings are line art, gone with the rest (TEXT_ONLY); painting their boxes would wipe text inside
        r = pymupdf.Rect(s["rect"])
        for out in (pymupdf.Rect(clip.x0, clip.y0, clip.x1, r.y0), pymupdf.Rect(clip.x0, r.y1, clip.x1, clip.y1),
                    pymupdf.Rect(clip.x0, clip.y0, r.x0, clip.y1), pymupdf.Rect(r.x1, clip.y0, clip.x1, clip.y1)):
            if not out.is_empty:
                shape.draw_rect(out)
        shape.finish(color=None, fill=(1, 1, 1))
        shape.commit()
        pix = page.get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE), clip=clip, alpha=False)
        g = _gray(pix)
        y0 = int(round(top * SCALE))
        h = min(g.shape[0], H - y0); w = min(g.shape[1], W)
        if h > 0:
            img[y0:y0 + h, :w] = g[:h, :w]
        doc.close(); src_doc.close()
    return img


def _dilate(m, r):
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out |= np.roll(np.roll(m, dy, axis=0), dx, axis=1)
    return out


def _match(a, b):
    """how well two ink masks agree: the best over shifts of the smaller share of each side's ink lying within TOL px
    of the other's"""
    na, nb = a.sum(), b.sum()
    if na == 0 and nb == 0:
        return 1.0
    if na == 0 or nb == 0:
        return 0.0
    da = _dilate(a, TOL)
    best = 0.0
    for dy in range(-SHIFT, SHIFT + 1):
        for dx in range(-SHIFT, SHIFT + 1):
            bs = np.roll(np.roll(b, dy, axis=0), dx, axis=1)
            db = _dilate(bs, TOL)
            best = max(best, min((bs & da).sum() / nb, (a & db).sum() / na))
    return float(best)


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


def words_of(obj, style):
    """[(text, box in the piece's frame)] of a text object's words at the layout model's places; a word runs across
    runs ("−0.871", "m s⁻¹") and ends at a space, a formula or a tab"""
    m = layout.metrics()
    out = []
    st = {**style, **({"size": obj["size"]} if "size" in obj else {})}
    for line in layout.place_runs(obj, style):
        word, box = "", None
        def close():
            nonlocal word, box
            if word.strip():
                out.append((word, _turned(obj, box)))
            word, box = "", None
        for p in line["runs"]:
            r = p["run"]
            if r.get("ph") or "s" not in r:
                close()
                continue
            fm = m[layout.face(r)]
            sz = layout.size(r, st)
            a, d = fm["ascent"] / fm["upem"], -fm["descent"] / fm["upem"]
            base = obj["y"] + line["baseline"] + layout.script_shift(r, st)
            x, s = obj["x"] + p["x"], r["s"]
            for k, c in enumerate(s):
                w = layout.text_width(s[:k + 1], layout.face(r), sz) - layout.text_width(s[:k], layout.face(r), sz)
                if c == " ":
                    close()
                    x += w + p["spacing"]
                    continue
                b = [x, base - a * sz, x + w, base + d * sz]
                box = b if box is None else [min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3])]
                word += c
                x += w
        close()
    return out


def compare_piece(img_r, img_o, piece, style):
    objs = []
    H, W = img_o.shape
    ink_r, ink_o = img_r < INK, img_o < INK
    for o in piece["objects"]:
        if o["t"] != "text":
            continue
        ws = []
        for text, (x0, y0, x1, y1) in words_of(o, style):
            c0, c1 = max(int(x0 * SCALE) - 3, 0), min(int(np.ceil(x1 * SCALE)) + 3, W)
            r0, r1 = max(int(y0 * SCALE) - 3, 0), min(int(np.ceil(y1 * SCALE)) + 3, H)
            if c1 <= c0 or r1 <= r0:
                ws.append({"text": text, "score": 0.0}); continue
            a = ink_o[r0:r1, c0:c1]
            b = ink_r[r0:r1, c0:c1] if r1 <= img_r.shape[0] and c1 <= img_r.shape[1] else np.zeros_like(a)
            ws.append({"text": text, "score": round(_match(a, b), 3), "box": [round(v, 2) for v in (x0, y0, x1, y1)]})
        objs.append({"id": o["id"], "cleared": all(w["score"] >= CLEAR for w in ws), "words": ws})
    return objs


def _load_png(path):
    pix = pymupdf.Pixmap(path)
    return _gray(pix)


def run(ids):
    ids = [q for q in ids if profile(q.rsplit("_", 2)[0] + "_paper")["body"]["font"] == "Trebuchet2010"]
    export.dev(ids)
    files = _shoot(ids)
    by_name = {os.path.basename(f)[:-4]: f for f in files}
    reports = {}
    for qid in ids:
        q = json.load(open(os.path.join(export.DEV_DIR, "q", f"{qid}.json")))
        rep = {"pieces": {}}
        for side, key, style in (("paper", "pieces", q.get("style")), ("ms", "ms", q.get("ms_style"))):
            src = q["source"]["paper"] if side == "paper" else q["source"]["ms"]
            if side == "ms" or profile(src)["body"]["font"] != "Trebuchet2010":
                continue                                          # re-set documents: milestone 7
            for name, piece in q[key].items():
                f = by_name.get(f"{qid}--{side}--{name}")
                if f is None:
                    continue
                img_o = original(q, side, name)
                img_r = _load_png(f)
                os.makedirs(os.path.join(CMP_DIR, "orig"), exist_ok=True)
                pymupdf.Pixmap(pymupdf.csGRAY, img_o.shape[1], img_o.shape[0], img_o.astype(np.uint8).tobytes(),
                               0).save(os.path.join(CMP_DIR, "orig", f"{qid}--{side}--{name}.png"))
                rep["pieces"][f"{side}/{name}"] = compare_piece(img_r, img_o, piece, style)
        reports[qid] = rep
    return reports
