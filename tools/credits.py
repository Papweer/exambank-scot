"""Step 2c: each paper's acknowledgements (its "Acknowledgement of copyright" page, on the question paper and on the
supplementary sheets: the photographs, logos and designs of others it prints), carried to the questions they name.

  COURSE=<course> python tools/credits.py [--print]

Output <course>/index/<folder>_<year>_credits.json, for a paper that prints any: {question id: [credit]}
  text    the credit as printed ("Rob Byron/shutterstock.com", "Images and reference to … Reproduced by kind
          permission of …"), its lines joined; the paper's "SQA has made every effort to trace the owners …
          Please contact …" left out (the setter's own note, its address theirs)
  parts   the parts it names ("Question 4(b)": ["b"]; none: the whole question)
  what    the rest of its reference, where it says more ("Fig 4A", "Magazine Layout", "Supplementary sheet")

A credit's lines are one where a line wrapped (the next line's first word would not have fitted on it, or it ends in a
word broken at its hyphen); any other line ends its credit, so the photographs listed one a line under "Question 17"
are a credit each. --print shows every credit for
checking, and a CHECK line for each credit to look at: one naming parts its question lacks, or a picture's where its
question prints none (a credit the paper numbers wrongly). The course's credit_overrides.json moves one to its question:
{paper: {"Q14 (a)": "Q13"}}, the reference as the CHECK line gives it, to the question and parts it is for."""
import argparse, glob, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import COURSE_DIR, INDEX_DIR, PAPERS_DIR, SERIES, load_index, load_json, load_parts_index, question_id, save_json
from supplements import refs

OVERRIDES = load_json(os.path.join(COURSE_DIR, "credit_overrides.json"), {})

ACK = re.compile(r"acknowledge?ment", re.I)
HEADING = re.compile(r"^acknowledge?ments?(ofcopyright)?:?$", re.I)     # (matched without spaces)
REF = re.compile(r"^(?:(supplementary\s+sheets?)\s+(?:\d+[a-z]?\s+)?for\s+use\s+with\s+)?(?:(?:section|paper)\s+(\d)\s+)?"
                 r"(?:questions?\s*|q\s*)(\d{1,2})(?![\d.,])[ ]*(.*)$", re.I)     # (the rest: a tab, the column beside)
LEAD = re.compile(r"^((?:\s*(?:\([a-z]{1,4}\)|and\b|to\b|,))*)\s*(.*)$")   # the parts a reference names, then the rest
SEP = re.compile(r"^(.*?)\s*(?:\t|(?:^|\s)[–—-]\s|[–—]\s?|:\s|\s-$)\s*(.*)$")     # between a reference and its credit
FURNITURE = re.compile(r"^(\*X\d+\*|\[?BLANK PAGE\]?|DO NOT WRITE ON THIS PAGE|Looking for more resources\?.*|page\s+\S+|"
                       r"\[[A-Z]\d+/\d+/\d+\]|\[(Turn over|END OF .*)\]?)$", re.I)    # (a piece of a line: the page's
                                                  #  furniture; the margin's words, right of the column, are left out)
EFFORT = re.compile(r"^(SQA|Qualifications Scotland) has made every effort", re.I)   # the setter's note, to its address
ADDRESS = re.compile(r"(\.uk|\.scot)\.?$")
URL = re.compile(r"https?://|www\.")
STOCK = re.compile(r"/\s*(shutterstock|pexels|pixabay)(\.com)?$", re.I)     # (a stock picture's credit ends there: the next
                                                                      #  line another's, however long its first word)
SECTION = re.compile(r"^(?:section|paper)\s+(\d)$", re.I)
SPACES = re.compile(r"[  -​ ]")
CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f]")                        # (a stray \x07 before a line: AH GC 2022)
GAP = 20             # pt: text further right than this on a line is another column (the credit beside its reference)


def rows(page):
    """the page's text lines, top to bottom, each as its pieces: [[(text, x0, x1)]], a piece's text set apart from the
    next by more than GAP (another column)"""
    found = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                text = CONTROL.sub("", SPACES.sub(" ", s["text"]))   # (a tab kept: the column beside)
                if text.strip():                          # (its box short of its trailing spaces: a space a quarter em)
                    x0, y0, x1, y1 = s["bbox"]
                    found.append(((x0, y0, max(x0, x1 - (len(text) - len(text.rstrip())) * 0.25 * s["size"]), y1), text))
    found.sort(key=lambda f: ((f[0][1] + f[0][3]) / 2, f[0][0]))
    out, line = [], []
    for box, text in found:
        if line and abs((box[1] + box[3]) / 2 - (line[-1][0][1] + line[-1][0][3]) / 2) > 3:
            out.append(line)
            line = []
        line.append((box, text))
    if line:
        out.append(line)
    result = []
    for line in out:
        line.sort(key=lambda f: f[0][0])
        pieces = [[line[0][1], line[0][0][0], line[0][0][2]]]
        for (box, text) in line[1:]:
            gap, last = box[0] - pieces[-1][2], pieces[-1]
            if gap > GAP:
                pieces.append([text, box[0], box[2]])
            else:                                         # (a space where the next span stands apart)
                last[0] += (" " if gap > 1 and not last[0].endswith(" ") and not text.startswith(" ") else "") + text
                last[2] = box[2]
        result.append([(re.sub(r"[ ]+", " ", t).strip(" "), x0, x1) for t, x0, x1 in pieces])
    return result


def entries(page):
    """the page's acknowledgements: [(q, section, for a supplementary sheet, ref words, [credit lines as (text, x0, x1)])]
    in printed order"""
    rs = rows(page)
    start = next((k for k, r in enumerate(rs) if HEADING.match(re.sub(r"\s", "", " ".join(t for t, *_ in r)))), None)
    if start is None:
        return []
    out, skip, under = [], False, None
    for pieces in rs[start + 1:]:
        pieces = [p for p in pieces if not FURNITURE.match(p[0].strip()) and p[1] < page.rect.width * 0.85]   # (not the margin's)
        if not pieces:
            continue
        text, x0, x1 = "\t".join(t for t, *_ in pieces), pieces[0][1], pieces[-1][2]
        flat = re.sub(r"\s+", " ", text).strip()
        if EFFORT.match(flat):
            skip = True
        if skip:                                          # (the note to the end of its address: "question.papers@" over
            skip = not ADDRESS.search(flat)               #  "qualifications.gov.scot.", H D&M 2026)
            continue
        if SECTION.match(flat):                           # (a heading over the section's credits: H D&M 2019)
            under = int(SECTION.match(flat).group(1))
            continue
        m = REF.match(text) if x0 < page.rect.width * 0.2 else None
        if m:
            sheet, section, q, rest = m.groups()
            sep = SEP.match(rest)
            ref, credit = (sep.group(1), sep.group(2)) if sep else (rest, "")
            if not sep and len(LEAD.match(rest).group(2)) > 30:     # (no reference words: the credit, on its line)
                ref, credit = "", rest
            out.append([int(q), int(section) if section else under, bool(sheet), ref.strip(), []])
            if credit.strip():
                out[-1][4].append((credit.replace("\t", " ").strip(), x1 - len(credit) * (x1 - x0) / len(text), x1))
        elif out:
            out[-1][4].append((flat, x0, x1))
    return out


def joined(lines, right):
    """a reference's lines as its credits: a line runs on into the next where the next one's first word would not have
    fitted on it (the line wrapped), or where it ends in a word broken at its hyphen, a comma or a dash; else it ends its
    credit (the photographs listed one a line under "Question 17"; an address under an address, H GC 2022; a line after
    one ending at a stock library's name, "Dziurek/shutterstock.com" under "Christian Bertrand/shutterstock.com")"""
    out, prev = [], None
    for text, x0, x1 in lines:
        first = len(text.split()[0]) * (x1 - x0) / max(1, len(text))     # (its first word's width, about)
        last = out[-1] if out else ""
        url = re.search(r"(https?://|www\.|\.com|/)\S*$", last)
        runs = re.search(r"([A-Za-z]-|[,:;–—])$", last)   # (a word broken at its hyphen, a line ending on a comma or a dash)
        if prev is not None and (runs or prev + first + 3 > right and not (url and URL.match(text)) and not STOCK.search(last)):
            tight = url and not runs and not (last.endswith(".") and text[0].isupper()) or last.endswith("-")   # (an address
            out[-1] = last + ("" if tight else " ") + text                                      #  broken: no space; nor a word's)
        else:
            out.append(text)
        prev = x1
    return [re.sub(r"\s+", " ", t).strip().lstrip("`").strip() for t in out]   # (a stray ` before one: N5 D&M 2018)


def named_by(hits, lines, paper, problems):
    """the question a number names in a paper numbering its sections apart, the section not said (old Higher
    Chemistry's "Question 8"): the one whose words the credit shares most (an extract's title), else the last (a
    written question's; multiple choice seldom prints anyone else's)"""
    words = lambda t: {w for w in re.findall(r"[a-z]{5,}", t.lower())} - {"image", "images", "taken", "reproduced", "permission", "shutterstock"}
    said = words(" ".join(t for t, *_ in lines))
    score = [len(said & words(e.get("text", ""))) for e in hits]
    if score.count(max(score)) > 1:
        problems.append(f"{paper}: Q{hits[0]['q']} could be any of parts {[e['part'] for e in hits]}: the last taken")
        return hits[-1]
    return hits[score.index(max(score))]


def pictured(doc, e):
    """the question prints a picture on its regions: an image (a photograph, a scan), or vector art (a coloured fill, or
    a path of many curves: a stock icon, a product life cycle graph in colour), never plain lines and grey"""
    for seg in e["segments"]:
        page, r = doc[seg["page"]], pymupdf.Rect(seg["rect"])
        if any(r.intersects(i["bbox"]) for i in page.get_image_info() if i["bbox"][2] - i["bbox"][0] > 20):
            return True
        for d in page.get_drawings():
            fill = d.get("fill")
            if r.intersects(d["rect"]) and (fill and max(fill) - min(fill) > 0.2 or sum(it[0] == "c" for it in d["items"]) >= 12):
                return True
    return False


PICTURE = re.compile(r"shutterstock|image|photo|picture|logo|pexels|pixabay", re.I)   # (a credit for a picture)


def read(paper, docs):
    """{question id: [credit]} for a paper and its supplementary sheets (one credit printed on both: once)"""
    index = load_index(paper)
    parts_index = load_parts_index(paper)
    out, problems = {}, []
    for doc in docs:
        for page in doc:
            if not ACK.search(page.get_text()):           # (most pages: their plain text is enough to pass over)
                continue
            found = entries(page)
            if not found:
                continue
            right = max([page.rect.width * 0.9] + [x1 for *_, lines in found for *_, x1 in lines])   # (the column's edge)
            for q, section, sheet, ref, lines in found:
                key = f"Q{q} {ref}".strip()                   # (as credit_overrides.json names it)
                if key in OVERRIDES.get(paper, {}):           # (a credit the paper numbers wrongly: where its picture is)
                    m = re.match(r"Q(\d+)\s*(.*)$", OVERRIDES[paper][key])
                    q, ref = int(m.group(1)), m.group(2)
                hits = [e for e in index if e["q"] == q and (section is None or len({x["part"] for x in index}) == 1 or e["part"] == section)]
                if not hits:
                    problems.append(f"{paper}: no question {q} (section {section})")
                    continue
                e = hits[0] if len(hits) == 1 else named_by(hits, lines, paper, problems)
                lead, what = LEAD.match(ref).groups()
                on_sheet = sheet or doc is not docs[0]       # (the sheets' own page: their pictures')
                what = " ".join(w for w in ("Supplementary sheet" if on_sheet else "", what.strip(" –—-:")) if w)
                named = refs(f"for use with question {q} {lead}") if lead.strip() else []
                parts = named[0][1] if named else []
                known = {p["label"] for p in parts_index.get(f"{e['part']}_{q}", {}).get("parts", [])}
                if any(p not in known for p in parts):
                    problems.append(f"{paper}: {key!r} names parts {parts}, the question has {sorted(known)}")
                    parts = [p for p in parts if p in known]
                texts = joined(lines, right)
                if doc is docs[0] and "supplementary" not in what.lower() and any(PICTURE.search(t) for t in texts) and not pictured(doc, e):
                    problems.append(f"{paper}: {key!r} {texts[0][:40]!r}: the question prints no picture")
                for text in texts:
                    credit = {"text": text, **({"parts": parts} if parts else {}), **({"what": what} if what else {})}
                    lst = out.setdefault(question_id(paper, e["part"], q), [])
                    if credit not in lst and not (doc is not docs[0] and any(c["text"] == text and c.get("parts") == credit.get("parts")
                                                                         for c in lst)):   # (one printed twice, on the paper
                                                          #  and on its sheets: once, the paper's)
                        lst.append(credit)
    return out, problems


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--print", action="store_true", help="show every credit")
    args = ap.parse_args()
    total, problems = 0, []
    for folder in sorted({s["folder"] for s in SERIES}):
        for path in sorted(glob.glob(os.path.join(PAPERS_DIR, folder, "*_paper.pdf"))):
            year = os.path.basename(path)[:4]
            paper, target = f"{folder}_{year}_paper", os.path.join(INDEX_DIR, f"{folder}_{year}_credits.json")
            if not os.path.exists(os.path.join(INDEX_DIR, paper + ".json")):
                continue
            supp = os.path.join(PAPERS_DIR, folder, f"{year}_supp.pdf")
            credits, found = read(paper, [pymupdf.open(p) for p in (path, supp) if os.path.exists(p)])
            problems += found
            if credits:
                save_json(target, credits)
                total += sum(map(len, credits.values()))
            elif os.path.exists(target):
                os.remove(target)
            if args.print:
                for qid, cs in credits.items():
                    for c in cs:
                        print(f"{qid:24} {('(' + ')('.join(c['parts']) + ')') if c.get('parts') else '':10} {c.get('what', ''):22} {c['text']}")
    for p in problems:
        print("CHECK", p)
    print(f"{total} credits")


if __name__ == "__main__":
    main()
