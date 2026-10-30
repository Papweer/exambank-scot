"""Odd page sizes brought to A4: every tool's sizes and places are in points, tuned on A4 papers.

- Enlarged copies: a paper published only as its A3 enlargement (scotpapers' AH Computing Science 2018: every page
  841.89 x 1190.55 pt, its 11 pt text set at 15.6) or a print at 105% (old Higher Mathematics 2007-08's schemes, 626 x
  886 pt) is scaled back onto A4 pages.
- US Letter (AH Mathematics of Mechanics 2017's scheme, 612 x 792 pt): the same 11 pt text on another sheet, centred on
  A4 at its own size.
- A page already A4 stays as it is, landscape pages too (old Higher Mathematics' schemes bind one or two in).

Each page keeps its content, vectors and text as they were (PyMuPDF's Page.show_pdf_page); the file is rewritten in
place.

  .venv/bin/python tools/to_a4.py PDF…
"""
import os, sys
import pymupdf

A4 = pymupdf.Rect(0, 0, 595.276, 841.89)                  # (the SQA's A4, as its other papers have it)


LETTER = (612, 792)


def is_a4(r):
    return abs(r.width - A4.width) < 2 and abs(r.height - A4.height) < 2 or abs(r.width - A4.height) < 2 and abs(r.height - A4.width) < 2


def to_a4(path):
    src = pymupdf.open(path)
    if all(is_a4(p.rect) for p in src):
        return 0
    out = pymupdf.open()
    changed = 0
    for p in src:
        if is_a4(p.rect):
            out.new_page(width=p.rect.width, height=p.rect.height).show_pdf_page(p.rect, src, p.number)
            continue
        changed += 1
        page = out.new_page(width=A4.width, height=A4.height)
        if abs(p.rect.width - LETTER[0]) < 2 and abs(p.rect.height - LETTER[1]) < 2:
            x, y = (A4.width - p.rect.width) / 2, (A4.height - p.rect.height) / 2
            page.show_pdf_page(pymupdf.Rect(x, y, x + p.rect.width, y + p.rect.height), src, p.number)
        else:
            page.show_pdf_page(A4, src, p.number)
    tmp = path + ".tmp"
    out.save(tmp, garbage=3, deflate=True)
    out.close()
    os.replace(tmp, path)
    return changed


if __name__ == "__main__":
    for path in sys.argv[1:]:
        print(path, f"{to_a4(path)} pages scaled to A4")
