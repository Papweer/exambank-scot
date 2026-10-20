"""Turned pages made upright: a page the PDF turns for display (/Rotate: old Higher Chemistry's 2007-2010 marking
instructions, portrait pages showing a landscape table) gets the turn written into its content instead, so every tool
reads its text the way it is seen. The pages look exactly as before (PyMuPDF's Page.remove_rotation); the file is
rewritten in place.

  .venv/bin/python tools/derotate.py PDF…
"""
import os, sys
import pymupdf


def derotate(path):
    doc = pymupdf.open(path)
    turned = [p.number for p in doc if p.rotation]
    if not turned:
        return 0
    for n in turned:
        doc[n].remove_rotation()
    tmp = path + ".tmp"
    doc.save(tmp, garbage=1, deflate=True)
    doc.close()
    os.replace(tmp, path)
    return len(turned)


if __name__ == "__main__":
    for path in sys.argv[1:]:
        print(path, f"{derotate(path)} pages made upright")
