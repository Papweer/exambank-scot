"""Every line a marking scheme prints against the site's text: what no comparison of objects can see, a line simply absent.

Each frame of a question's scheme says which regions of which pages it was made from (`source`). A line printed in those
regions must be in that question's text on the site, whole, or at least two of its three parts of it (a formula in a line
breaks it up). Text of the page only, read by PyMuPDF: nothing of any font.

  .venv/bin/python pipeline/tools/scheme-lines.py [course ...]     every course on the site, or those named

Each course prints its lines not found, of its lines read, those with two or more ordinary words absent from the question
(certainly lost) marked `!`; the others are mostly formulas, whose words are set otherwise. A line's whole words can all
stand elsewhere in its question, so read the unmarked ones too: Higher History's "Award up to 6 marks (3 marks per source)"
was found by one of them (2026-10-30, 53 lines classed as a page's furniture).
"""

import glob, json, os, re, sys
import pymupdf

SHOW = 12                                                  # (each course's lines printed)
FURNITURE = re.compile(r"END OF MARKING INSTRUCTIONS|has been removed|scotpapers\.com", re.I)   # (a scheme's own lines or a source's stamp, no question's)


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower().replace("ﬁ", "fi").replace("ﬂ", "fl"))


# TeX's named operators, which print their names (\sin as "sin"); every other command prints no letters of its own
OPERATORS = {"arccos", "arcsin", "arctan", "arg", "cos", "cosh", "cot", "coth", "csc", "deg", "det", "dim", "exp", "gcd",
             "hom", "inf", "ker", "lg", "lim", "liminf", "limsup", "ln", "log", "max", "min", "Pr", "sec", "sin", "sinh",
             "sup", "tan", "tanh"}


def tex_letters(tex):
    """a formula's letters as drawn: an operator's name, \\operatorname's own (its braces), no kern's length"""
    tex = re.sub(r"\\m?kern\s*[-+]?[\d.]+\s*[a-z]{2}\s?", "", tex)   # (cos\kern0.13em ec: cosec)
    tex = re.sub(r"\\operatorname\*?", "", tex)
    return re.sub(r"\\([a-zA-Z]+)", lambda m: m.group(1) if m.group(1) in OPERATORS else "", tex)


def words(o, acc):
    """the text a question's scheme holds: its runs' and its formulas' letters"""
    if isinstance(o, dict):
        if isinstance(o.get("s"), str):
            acc.append(o["s"])
        if isinstance(o.get("tex"), str):
            acc.append(tex_letters(o["tex"]))
        for v in o.values():
            words(v, acc)
    elif isinstance(o, list):
        for v in o:
            words(v, acc)
    return acc


def replaced(course):
    """the lines changed by hand, the course's text_overrides.json: a misprint put right is no line lost (AH History 2016
    Q8's scheme, printed under Q7's heading) -> {question: {line, normalised}}"""
    path = f"courses/{course}/text_overrides.json"
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf8") as fh:
        return {q: {norm(e.get("was", "")) for e in edits} for q, edits in json.load(fh).items()}


def scan(course):
    """-> ([(question, page, line, words absent)], lines read)"""
    docs, pages, lost, read, changed = {}, {}, [], 0, replaced(course)

    def lines(doc, pg):
        if (doc, pg) not in pages:
            folder, year = doc.rsplit("_", 2)[:2]
            path = f"courses/{course}/papers/{folder}/{year}_ms.pdf"
            d = docs.setdefault(path, pymupdf.open(path))
            turn = d[pg].rotation_matrix                   # (a landscape scheme's lines, in the regions' upright page)
            pages[doc, pg] = [(" ".join(s["text"] for s in l["spans"]).strip(), pymupdf.Rect(l["bbox"]) * turn)
                              for b in d[pg].get_text("dict")["blocks"] for l in b.get("lines", [])]
        return pages[doc, pg]

    for f in sorted(glob.glob(f"site/data/{course}/q/*.json")):
        with open(f, encoding="utf8") as fh:
            q = json.load(fh)
        ms = q.get("ms") or {}
        have = norm("".join(words(ms, []) + words(q.get("ms_head"), [])))
        regions = {(s["doc"], s["page"], tuple(s["rect"])) for v in ms.values() if isinstance(v, dict) for s in v.get("source") or []}
        seen = set()
        for doc, pg, (x0, y0, x1, y1) in sorted(regions):
            for t, b in lines(doc, pg):
                cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
                if not (x0 - 1 <= cx <= x1 + 1 and y0 - 1 <= cy <= y1 + 1):
                    continue
                if len(t.split()) < 5 or sum(c.isalpha() for c in t) < 18 or t in seen:   # (a sentence, not a line of working)
                    continue
                seen.add(t)
                if FURNITURE.search(t):
                    continue
                read += 1
                n, third = norm(t), max(6, len(norm(t)) // 3)
                if n in have or n[len(n) // 5:-(len(n) // 5) or None] in have or n in changed.get(os.path.basename(f)[:-5], ()):
                    continue
                if sum(p in have for p in (n[:third], n[third:2 * third], n[2 * third:])) >= 2:
                    continue
                absent = sum(w not in have for w in re.findall(r"[a-z]{4,}", t.lower()))
                lost.append((os.path.basename(f)[:-5], pg + 1, t, absent))
    return lost, read


def main():
    with open("site/data/courses.json") as fh:
        courses = sys.argv[1:] or [c["id"] for c in json.load(fh)]
    total = certain = 0
    for course in courses:
        lost, read = scan(course)
        sure = sum(a >= 2 for *_, a in lost)
        total += read
        certain += sure
        print(f"{course}: {len(lost)} not found of {read}, {sure} certainly lost")
        for q, pg, t, a in sorted(lost, key=lambda x: -x[3])[:SHOW]:
            print(f"  {'!' if a >= 2 else ' '} {q} p{pg}: {t[:96]}")
    print(f"{len(courses)} courses, {total} lines, {certain} certainly lost")
    sys.exit(1 if certain else 0)


if __name__ == "__main__":
    main()
