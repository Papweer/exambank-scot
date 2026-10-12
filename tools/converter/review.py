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
