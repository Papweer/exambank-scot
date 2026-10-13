"""Review data (docs/converter_plan.md, "Review pages and the development server"). Milestone 1: review images.

  images(spec) -> paths: each piece's original regions rendered by PyMuPDF to PNG at SCALE px per pt, in
  courses/<course>/review/img/<id>/<piece>-<n>.png (marking pieces: ms-<piece>-<n>.png); not in git.
"""
import json, os
import pymupdf
from common import COURSE_DIR, pdf_path

SCALE = 3
REVIEW_DIR = os.path.join(COURSE_DIR, "review")
IMG_DIR = os.path.join(REVIEW_DIR, "img")


def images(spec):
    out_dir = os.path.join(IMG_DIR, spec["id"])
    os.makedirs(out_dir, exist_ok=True)
    paths = []
    for prefix, src, pieces in (("", spec["paper"], spec["pieces"]), ("ms-", spec["ms"], spec["ms_pieces"])):
        if not pieces:
            continue
        doc = pymupdf.open(pdf_path(src))
        for p in pieces:
            for i, r in enumerate(p["regions"]):
                pix = doc[r["page"]].get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE), clip=pymupdf.Rect(r["rect"]), alpha=False)
                path = os.path.join(out_dir, f"{prefix}{p['key']}-{i}.png")
                pix.save(path)
                paths.append(path)
    return paths


def question_png(qid, side, mark=None, scale=2):
    """the whole original of a question (side "paper") or its marking (side "ms"), cropped exactly as the converted
    question is framed: each piece's frame (its source regions at the frame's origin and width, from the development
    export) rendered, the pieces stacked in the question's order with a gap of GAP pt as the review page stacks the
    converted ones; the formula at `mark` (page, [x0, y0, x1, y1]) outlined -> (PNG bytes, the outline's top in px or
    None); None when the question has no such side"""
    import numpy as np
    path = os.path.join(REVIEW_DIR, "site", "q", f"{qid}.json")
    if not os.path.exists(path):
        return None
    q = json.load(open(path))
    pieces = q["pieces"] if side == "paper" else q["ms"]
    if not pieces:
        return None
    order = ["stem"] + [p["label"] for p in q.get("parts", [])]
    rank = lambda k: (order.index(k) if k in order else len(order), k)
    docs, parts, mark_y, y = {}, [], None, 0
    for key in sorted(pieces, key=rank):
        piece = pieces[key]
        W, H = int(np.ceil(piece["w"])) * scale, int(np.ceil(piece["h"])) * scale
        canvas = np.full((H, W, 3), 255, np.uint8)
        srcs = piece["source"]
        for k, s in enumerate(srcs):
            top, bottom = s["dy"], (srcs[k + 1]["dy"] if k + 1 < len(srcs) else piece["h"])
            doc = docs.setdefault(s["doc"], pymupdf.open(pdf_path(s["doc"])))
            page = doc[s["page"]]
            clip = pymupdf.Rect(s["at"][0], s["at"][1], s["at"][0] + piece["w"], s["at"][1] + bottom - top)
            if mark is not None and mark[0] == s["page"] and pymupdf.Rect(mark[1]).intersects(clip):
                shape = page.new_shape()
                shape.draw_rect(pymupdf.Rect(mark[1]) + (-2.5, -2.5, 2.5, 2.5))
                shape.finish(color=(0.85, 0.1, 0.1), width=1.2)
                shape.commit()
                mark_y = y + (top + mark[1][1] - clip.y0) * scale
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=clip, alpha=False)
            a = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, pix.n)[..., :3]
            y0 = int(round(top * scale))
            h, w = min(a.shape[0], H - y0), min(a.shape[1], W)
            if h > 0:
                canvas[y0:y0 + h, :w] = a[:h, :w]
        parts.append(canvas)
        y += H + GAP * scale
    w = max(a.shape[1] for a in parts)
    out = np.full((sum(a.shape[0] for a in parts) + GAP * scale * (len(parts) - 1), w, 3), 255, np.uint8)
    y = 0
    for a in parts:
        out[y:y + a.shape[0], :a.shape[1]] = a
        y += a.shape[0] + GAP * scale
    return pymupdf.Pixmap(pymupdf.csRGB, w, out.shape[0], out.tobytes(), 0).tobytes("png"), mark_y


GAP = 6              # pt between pieces (the review page's converted stack)


QUESTION_LIST = os.path.join(REVIEW_DIR, "site", "questions.json")


def question_list(ids):
    """the questions the review page shows, with what it filters by (its exported files: export.dev) -> how many"""
    import glob
    have = {os.path.basename(p)[:-5] for p in glob.glob(os.path.join(REVIEW_DIR, "site", "q", "*.json"))}
    old = {q["id"]: q for q in json.load(open(QUESTION_LIST))} if os.path.exists(QUESTION_LIST) else {}
    for qid in ids:
        if qid in have:
            q = json.load(open(os.path.join(REVIEW_DIR, "site", "q", f"{qid}.json")))
            old[qid] = {"id": qid, "type": q.get("type"), "marks": q.get("marks"), "paper": q["source"]["paper"],
                        "ms": q["source"]["ms"], "reset": {s: bool(r["rebroken"] or r["shrunk"] or r["overlaps"])
                                                           for s, r in q.get("_reset", {}).items()}}
    items = sorted(old.values(), key=lambda q: q["id"])
    os.makedirs(os.path.dirname(QUESTION_LIST), exist_ok=True)
    with open(QUESTION_LIST, "w") as fh:
        json.dump(items, fh, separators=(",", ":"))
    return len(items)


def save_report(qid, name, data):
    os.makedirs(REVIEW_DIR, exist_ok=True)
    path = os.path.join(REVIEW_DIR, f"{qid}.{name}.json")
    with open(path, "w") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1, sort_keys=True)
    return path


MATHS_IMG = os.path.join(IMG_DIR, "maths")
MATHS_SCALE = 8      # px per pt: the originals as sharp as MathJax's vector render (at 3 the browser's scaling made
                     # them look heavier than they are: measured, the same ink to within the renders' differences)
MATHS_LIST = os.path.join(REVIEW_DIR, "site", "maths.json")


def maths_list(ids, progress=None):
    """the review list of every formula of these questions: its original (a crop of the page, MATHS_IMG), its LaTeX
    and how it was read (rules, model, hand), typeset as the site will draw it -> review/site/maths.json, which
    tools/devsite/review/maths.html shows side by side"""
    import hashlib
    from converter import spec as spec_mod, tex as texmod
    from converter.sections import sections, style_of
    from converter.page import pages
    from converter import maths_model
    os.makedirs(MATHS_IMG, exist_ok=True)
    items, docs = [], {}
    for qid in ids:
        if progress:
            progress(qid)
        sp = spec_mod.spec(qid)
        for side, pcs in sections(sp).items():
            src = sp["paper"] if side == "paper" else sp["ms"]
            size = style_of(src)["size"]
            for key, ss in pcs.items():
                for sec in ss:
                    for para in sec["paras"]:
                        for r in para["runs"]:
                            ph = r.get("ph")
                            if not ph:
                                continue
                            k = maths_model.key_of(src, sec["page"], ph)
                            hand = maths_model._by_hand().get(k)
                            model = maths_model._store().get(k)
                            if hand is not None:
                                how, t = "hand", texmod.prescripts(hand.get("tex") or "")
                            elif model and model.get("ok"):
                                how, t = "model", texmod.prescripts(model["tex"])
                            else:
                                how, t = "rules", texmod.latex(ph, pages(src)[sec["page"]], size)[0]
                            name = hashlib.sha1(k.encode()).hexdigest()[:16] + f"-{MATHS_SCALE}.png"
                            path = os.path.join(MATHS_IMG, name)
                            b = ph["box"]
                            if not os.path.exists(path):
                                doc = docs.setdefault(src, pymupdf.open(pdf_path(src)))
                                pad = 2.0
                                doc[sec["page"]].get_pixmap(matrix=pymupdf.Matrix(MATHS_SCALE, MATHS_SCALE), alpha=False,
                                                            clip=pymupdf.Rect(b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad)).save(path)
                            ssc = ph.get("ss")
                            items.append({"key": k, "qid": qid, "side": side, "piece": key, "page": sec["page"],
                                          "size": round(ph["size"], 2), "tex": t, "how": how, "rotated": "rot" in sec,
                                          **({"ss": ssc} if ssc else {}),
                                          "img": f"img/maths/{name}", "box": [round(b[2] - b[0] + 4, 2), round(b[3] - b[1] + 4, 2)]})
    if progress and hasattr(progress, "hold"):
        progress.hold()
    from converter.mathjax import typeset
    res = typeset([{"id": str(n), "tex": it["tex"], "size": it["size"], **({"script": it["ss"]} if it.get("ss") else {})}
                          for n, it in enumerate(items) if it["tex"]])
    for n, it in enumerate(items):
        r = res.get(str(n))
        if r and r["ok"]:
            it.update(w=round(r["w"], 2), h=round(r["h"], 2), d=round(r["d"], 2), svg=r["svg"])
    if progress:
        progress("typeset")                                   # (the last step: every formula in one MathJax batch)
    os.makedirs(os.path.dirname(MATHS_LIST), exist_ok=True)
    with open(MATHS_LIST, "w") as fh:
        json.dump(items, fh, ensure_ascii=False, separators=(",", ":"))
    return items
