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


def save_report(qid, name, data):
    os.makedirs(REVIEW_DIR, exist_ok=True)
    path = os.path.join(REVIEW_DIR, f"{qid}.{name}.json")
    with open(path, "w") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1, sort_keys=True)
    return path


MATHS_IMG = os.path.join(IMG_DIR, "maths")
MATHS_LIST = os.path.join(REVIEW_DIR, "site", "maths.json")


def maths_list(ids):
    """the review list of every formula of these questions: its original (a crop of the page, MATHS_IMG), its LaTeX
    and how it was read (rules, model, hand), typeset as the site will draw it -> review/site/maths.json, which
    tools/devsite/review/maths.html shows side by side"""
    import hashlib
    from converter import spec as spec_mod, tex as texmod, checks
    from converter.sections import sections, style_of
    from converter.page import pages
    from converter import maths_model
    os.makedirs(MATHS_IMG, exist_ok=True)
    items, docs = [], {}
    for qid in ids:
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
                                how, t = "hand", hand.get("tex")
                            elif model and model.get("ok"):
                                how, t = "model", model["tex"]
                            else:
                                how, t = "rules", texmod.latex(ph, pages(src)[sec["page"]], size)[0]
                            name = hashlib.sha1(k.encode()).hexdigest()[:16] + ".png"
                            path = os.path.join(MATHS_IMG, name)
                            b = ph["box"]
                            if not os.path.exists(path):
                                doc = docs.setdefault(src, pymupdf.open(pdf_path(src)))
                                pad = 2.0
                                doc[sec["page"]].get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE), alpha=False,
                                                            clip=pymupdf.Rect(b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad)).save(path)
                            items.append({"key": k, "qid": qid, "side": side, "piece": key, "page": sec["page"],
                                          "size": round(ph["size"], 2), "tex": t, "how": how, "rotated": "rot" in sec,
                                          "img": f"img/maths/{name}", "box": [round(b[2] - b[0] + 4, 2), round(b[3] - b[1] + 4, 2)]})
    res = checks.typeset([{"id": str(n), "tex": it["tex"], "size": it["size"]} for n, it in enumerate(items) if it["tex"]])
    for n, it in enumerate(items):
        r = res.get(str(n))
        if r and r["ok"]:
            it.update(w=round(r["w"], 2), h=round(r["h"], 2), d=round(r["d"], 2), svg=r["svg"])
    os.makedirs(os.path.dirname(MATHS_LIST), exist_ok=True)
    with open(MATHS_LIST, "w") as fh:
        json.dump(items, fh, ensure_ascii=False, separators=(",", ":"))
    return items
