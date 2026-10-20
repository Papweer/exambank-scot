"""Enlarged copies brought back to A4: a paper published only as its A3 enlargement (scotpapers' AH Computing Science
2018: every page 841.89 x 1190.55 pt, its 11 pt text set at 15.6) is scaled back onto A4 pages, so every tool's sizes
and places (in points, tuned on A4 papers) hold. Each page keeps its content, vectors and text as they were, drawn
at 1/sqrt(2) (PyMuPDF's Page.show_pdf_page); the file is rewritten in place.

  .venv/bin/python tools/to_a4.py PDF…
"""
import os, sys
import pymupdf

A4 = pymupdf.Rect(0, 0, 595.276, 841.89)                  # (the SQA's A4, as its other papers have it)


def to_a4(path):
    src = pymupdf.open(path)
    if all(abs(p.rect.width - A4.width) < 2 and abs(p.rect.height - A4.height) < 2 for p in src):
        return 0
    out = pymupdf.open()
    for p in src:
        out.new_page(width=A4.width, height=A4.height).show_pdf_page(A4, src, p.number)
    tmp = path + ".tmp"
    out.save(tmp, garbage=3, deflate=True)
    out.close()
    os.replace(tmp, path)
    return len(src)


if __name__ == "__main__":
    for path in sys.argv[1:]:
        print(path, f"{to_a4(path)} pages scaled to A4")
