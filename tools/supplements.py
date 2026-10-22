"""Step 2b: each paper's supplementary sheets (papers/<folder>/<year>_supp.pdf: Graphic Communication prints its
colour layouts, renders and larger drawings on sheets apart from the question paper), the questions they serve and how
each page of them is printed.

  COURSE=<course> python tools/supplements.py

Output <course>/index/<folder>_<year>_supp.json: [{n, title, pages: [{page, turn, head}], spread, for: [{q, parts}]}]
  n       the sheet's printed number ("1", "4a"), or its place among the paper's sheets where they are not numbered
  title   its heading as printed ("Supplementary sheet 1 for use with question 1 (a) (i), (ii) and (iv)")
  pages   its pages (0-based in the PDF), in order: turn, the degrees clockwise a page is turned to be read upright (its
          text running up the page: 90, down it: 270); head, the box of its heading on that page ([x0, y0, x1, y1]: the
          builder prints the sheet under its own heading, the paper's numbers being its own)
  spread  its pages make one picture across the fold (a layout over two facing pages, a site plan): shown side by side
  for     the questions it serves: q, and the parts its heading names ("a", "a.i"; none: the whole question). Its
          heading names them; a question's own words name more ("Refer to supplementary sheet 2", "shown on
          supplementary sheets 4a and 4b", "the supplementary sheet for use with question 5 (a)")
The cover, blank pages and the acknowledgements are no sheet's. A page without a heading is the sheet's before it (its
second page, "(continued)" or not); a heading the sheet before printed too (Higher 2023's "Supplementary sheets for
use with question 2 (a)" on both pages) goes on with it. A paper whose sheets print no headings at all (AH 2016) has
one sheet, for the questions whose words name a supplementary sheet."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import INDEX_DIR, PAPERS_DIR, SERIES, load_index, save_json

HEADING = re.compile(r"^\s*supplementary\s+sheets?\b", re.I)
NUMBER = re.compile(r"^\s*supplementary\s+sheets?\s+(\d+[a-z]?)\b", re.I)
FOR = re.compile(r"for\s+use\s+with\s+questions?\s+(.+)$", re.I)
SPACES = re.compile(r"[ -​  ]")
LETTERS = "abcdefgh"
ROMANS = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"]
EDGE = 0.015         # share of the page's width: ink in this strip at a page's inner edge runs on across the fold


def lines(page):
    """a page's text lines: [(text, box, direction)] in the order the page sets them"""
    out = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            text = SPACES.sub(" ", "".join(s["text"] for s in l["spans"])).strip()
            if text:
                out.append((text, l["bbox"], tuple(round(v) for v in l["dir"])))
    return out


def turn(page):
    """the degrees clockwise the page is turned to be read: its letters' direction, most of them (90: they run up the
    page, as a landscape drawing printed on a portrait page; 270: down it)"""
    count = {}
    for b in page.get_text("rawdict")["blocks"]:
        for l in b.get("lines", []):
            n = sum(len(s["chars"]) for s in l["spans"])
            d = tuple(round(v) for v in l["dir"])
            count[d] = count.get(d, 0) + n
    if not count:
        return 0
    d = max(count, key=count.get)
    return {(0, -1): 90, (0, 1): 270, (-1, 0): 180}.get(d, 0) if count[d] > 0.5 * sum(count.values()) else 0


def kind(page):
    """'cover', 'blank', 'acknowledgements' or None (a sheet's page)"""
    text = page.get_text()
    if page.number == 0 and re.search(r"X\d{3}/\d\d/11", text):
        return "cover"
    if "BLANK PAGE" in text or "DO NOT WRITE ON THIS PAGE" in text or not text.strip() and not page.get_images() and not page.get_drawings():
        return "blank"
    if re.search(r"acknowledge?ments?\b", text[:300], re.I) or re.match(r"\s*Acknowledge?ment of copyright", text, re.I):
        return "acknowledgements"
    return None


def refs(text):
    """the questions and parts a heading's "for use with question …" names -> [(q, [part labels])]: "1 (a) (i), (ii) and
    (iv)" -> [(1, [a.i, a.ii, a.iv])]; "3 (b) and 3 (d)"; "1 (a) to 1 (d)", "1 (a) to (f)", "6 (f)–(j)" (ranges); "3 (f) (i)
    to (v)"; "2" (the whole question)"""
    m = FOR.search(text)
    if not m:
        return []
    tail = re.sub(r"[–—]", " to ", m.group(1)).rstrip(". ")
    out, q, letter, prev, start = {}, None, None, None, None    # (start: the label a range runs from)
    for tok in re.findall(r"\d+|\([a-z]+\)|\bto\b|\band\b|,", tail):
        if tok.isdigit():
            if not (start and int(tok) == q):             # ("1 (a) to 1 (d)": the range's end in the same question)
                q, letter, prev, start = int(tok), None, None, None
                out.setdefault(q, [])
        elif q is None:
            continue
        elif tok == "to":
            start = prev
        elif tok in ("and", ","):
            start = None
        else:
            lab = tok[1:-1]                               # (letters run (a) to (h): "(i)" is always a sub-part)
            if lab in LETTERS:
                letter, label = lab, lab
            elif lab in ROMANS:
                label = f"{letter}.{lab}" if letter else lab
            else:
                continue
            run = [label]
            if start:                                     # a range: from the label before "to" to this one
                a, b = start.split("."), label.split(".")
                if len(a) == len(b) == 1:
                    run = list(LETTERS[LETTERS.index(start): LETTERS.index(label) + 1])
                elif len(a) == len(b) == 2 and a[0] == b[0]:
                    run = [f"{a[0]}.{r}" for r in ROMANS[ROMANS.index(a[1]): ROMANS.index(b[1]) + 1]]
            out[q] += [x for x in run if x not in out[q]]
            prev, start = label, None
    return [(q, [p for p in ps if not any(o.startswith(p + ".") for o in ps)])   # (a part named with its sub-parts:
            for q, ps in out.items()]                                          #  those)


CROSSING = 5        # drawings across a page's inner edge, and across the next page's, that make a spread
OVER = 5.0          # pt: how far an item runs both sides of the edge to cross it


def spread(doc, a, b):
    """pages a and b make one picture across the fold: a picture, or a few drawings, across a's right edge and across
    b's left (the layout set as one: AH 2022's kayak, its lines across the fold; a site plan; never what lies wholly
    off a page, the facing page's own, which a spread's export leaves on both), or ink in the strip at a's right edge
    and at b's left edge at the same heights (a page's margins are blank: Higher 2024's leaflet, each half placed on
    its own page)"""
    pa, pb = doc[a], doc[b]
    W = pa.rect.width
    across = lambda r, x: r[0] < x - OVER and r[2] > x + OVER
    if (any(across(i["bbox"], W) for i in pa.get_image_info()) and any(across(i["bbox"], 0) for i in pb.get_image_info())
            or sum(across(d["rect"], W) for d in pa.get_drawings()) >= CROSSING
            and sum(across(d["rect"], 0) for d in pb.get_drawings()) >= CROSSING):
        return True
    def edge(page, right):
        r = page.rect
        x0 = r.x1 - r.width * EDGE if right else r.x0
        pix = page.get_pixmap(dpi=36, clip=pymupdf.Rect(x0, r.y0, x0 + r.width * EDGE, r.y1), colorspace=pymupdf.csGRAY)
        w, s = pix.width, pix.samples
        return [any(s[y * pix.stride + x] < 240 for x in range(w)) for y in range(pix.height)]   # (any tint: a plan's pale greens)
    ra, lb = edge(pa, True), edge(pb, False)
    both = sum(1 for x, y in zip(ra, lb) if x and y)
    return both > 0.15 * len(ra) and both > 0.5 * max(1, min(sum(ra), sum(lb)))


def mentioned(paper):
    """the sheets each question's words name: {q: [sheet numbers]} ("supplementary sheet 2", "supplementary sheets 2 and
    3", "supplementary sheets 1 to 3", "sheets 4a and 4b"), and the questions naming an unnumbered one: {q: [None]}"""
    out = {}
    for e in load_index(paper):
        text = SPACES.sub(" ", e.get("text", ""))
        for m in re.finditer(r"supplementary\s+sheets?((?:\s*(?:\d+[a-z]?|,|and|to))*)", text, re.I):
            nums = re.findall(r"\d+[a-z]?|to", m.group(1))
            found = []
            for k, t in enumerate(nums):
                if t == "to" and found and k + 1 < len(nums) and nums[k + 1].isdigit() and found[-1].isdigit():
                    found += [str(n) for n in range(int(found[-1]) + 1, int(nums[k + 1]))]
                elif t != "to":
                    found.append(t)
            out.setdefault(e["q"], [])
            out[e["q"]] += found or [None]
    return out


def build(folder, year):
    path = os.path.join(PAPERS_DIR, folder, f"{year}_supp.pdf")
    doc = pymupdf.open(path)
    sheets = []
    for page in doc:
        if kind(page):
            continue
        heads = [(t, box) for t, box, _ in lines(page) if HEADING.match(t)]
        t = turn(page)
        if heads:
            text, box = heads[0]
            cont = re.search(r"\(continued\)", text, re.I)
            if sheets and (cont or text == sheets[-1]["title"]):
                sheets[-1]["pages"].append({"page": page.number, "turn": t, "head": [round(v, 2) for v in box]})
                continue
            num = NUMBER.match(text)
            sheets.append({"n": num.group(1) if num else str(len(sheets) + 1), "title": text,
                           "pages": [{"page": page.number, "turn": t, "head": [round(v, 2) for v in box]}],
                           "for": [{"q": q, "parts": parts} for q, parts in refs(text)]})
        elif sheets:
            sheets[-1]["pages"].append({"page": page.number, "turn": t})
        else:                                             # (sheets printed without headings: one, for the questions
            sheets.append({"n": "1", "title": "Supplementary sheet", "pages": [{"page": page.number, "turn": t}],
                           "for": []})                   #  naming it)
    for s in sheets:
        p = [x["page"] for x in s["pages"]]
        s["spread"] = len(p) == 2 and p[1] == p[0] + 1 and spread(doc, *p)
    paper = f"{folder}_{year}_paper"
    numbered = {s["n"]: s for s in sheets}
    for q, ns in sorted(mentioned(paper).items()):
        for n in ns:
            if n is None:                                 # (an unnumbered one: the sheets for the question already, or
                targets = [s for s in sheets if any(f["q"] == q for f in s["for"])] or sheets[:1] * (len(sheets) == 1)
            else:                                         #  the paper's only sheet)
                targets = [numbered[n]] if n in numbered else []
            for s in targets:
                if not any(f["q"] == q for f in s["for"]):
                    s["for"].append({"q": q, "parts": []})
    for s in sheets:
        s["for"].sort(key=lambda f: f["q"])
    return sheets


def main():
    folders = sorted({s["folder"] for s in SERIES})
    for folder in folders:
        for f in sorted(os.listdir(os.path.join(PAPERS_DIR, folder))):
            m = re.fullmatch(r"(\d{4})_supp\.pdf", f)
            if not m:
                continue
            sheets = build(folder, int(m.group(1)))
            save_json(os.path.join(INDEX_DIR, f"{folder}_{m.group(1)}_supp.json"), sheets)
            print(f"{folder}_{m.group(1)}_supp: " + "; ".join(
                f"{s['n']} p{'+'.join(str(x['page'] + 1) for x in s['pages'])}"
                + "".join(f"↻{x['turn']}" for x in s["pages"] if x["turn"])[:12] + (" spread" if s["spread"] else "")
                + " for " + (", ".join(f"Q{f['q']}" + (f"({','.join(f['parts'])})" if f["parts"] else "") for f in s["for"]) or "NONE")
                for s in sheets))


if __name__ == "__main__":
    main()
