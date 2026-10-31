#!/usr/bin/env python3
"""Cambria Math's printed widths, for formulas Word set (docs/converter/4_formulas.md, "A formula's own settings"): the
most common of each character's letter boxes in the papers, as tools/sqa_font.py takes a text face's, written into
shared/mathjax/advances.json's "word" ({code point: em}). We draw Word's formulas in the traced Times and house digits;
Cambria Math is a wider face (digits 0.554 em all alike, x 0.532, t 0.395), so they drew narrow by its letters' differences,
which is why a width table and no spacing rule fits them. A width is a measured fact; no outline is read.
    tools/word_widths.py          run on the run machine: it reads every paper and scheme"""
import collections
import glob
import json
import os
import re

import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = os.path.join(ROOT, "shared", "mathjax", "advances.json")
SEEN = 5                # prints a character needs for its width to be taken
MIN_SIZE = 7            # pt: smaller boxes round too coarsely to say a width


def widths(pdfs):
    found = collections.defaultdict(collections.Counter)
    for pdf in pdfs:
        doc = pymupdf.open(pdf)
        if not any("cambria" in f[3].lower() and "math" in f[3].lower().replace(" ", "") for page in doc for f in page.get_fonts()):
            continue
        for page in doc:
            for sp in page.get_texttrace():
                if "cambria" not in sp["font"].lower() or "math" not in sp["font"].lower() or sp.get("type") == 3 or sp["size"] < MIN_SIZE:
                    continue
                if abs(sp["dir"][1]) >= 1e-3 or sp["dir"][0] <= 0:
                    continue
                for u, _, _, b in sp["chars"]:
                    if u > 32:
                        found[u][round((b[2] - b[0]) / sp["size"], 3)] += 1
    return found


def main():
    pdfs = sorted(glob.glob(os.path.join(ROOT, "courses", "*", "papers", "*", "*.pdf")))
    found = widths(pdfs)
    table = {str(u): c.most_common(1)[0][0] for u, c in sorted(found.items()) if sum(c.values()) >= SEEN and c.most_common(1)[0][0] > 0}
    with open(FILE) as fh:
        data = json.load(fh)
    data["word"] = table
    with open(FILE, "w") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    agree = [c.most_common(1)[0][1] / sum(c.values()) for u, c in found.items() if str(u) in table]
    print(f"{len(table)} characters of {len(found)}; a character's commonest width holds {min(agree):.2f} of its prints at the least")


if __name__ == "__main__":
    main()
