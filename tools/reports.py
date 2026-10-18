"""How candidates did, part by part, from the course reports (Qualifications Scotland's examiners' reports): the facts
the classification's "challenging" label is checked against (courses/<course>/taxonomy.md, "Challenging").

  python tools/reports.py           courses/<course>/reports/<paper prefix>.pdf -> courses/<course>/course_reports.json
  python tools/reports.py --show    every entry as read (its part, its band, how it was read, its comment's opening),
                                    to check the reading by eye

Read: the reports that name parts one by one under "Question paper 1 / 2" (2019, 2022-2025). From 2022 they define
their words: "most" over 70% (2025: 70% or more), "many" 50-69%, "some" 25-49%, "a few" under 25%; 2019 uses the same
words undefined. An entry's band is the first such word in its comment's first sentence, turned round when that
clause says candidates could not ("Many candidates could not …": some); a comment with no such word but "did well" is
"most", one saying candidates "had difficulty" is "a few"; anything else stays unread (band null). A reference to a
part with parts of its own ("Question 1(a)") covers its marked parts. Kept: the facts only ({"<id>:<label>": [{year,
band, list}]}, `list` the report's "performed well" or "found demanding"), never the reports' words. The 2015-2018
and 2007 reports are prose: read by hand for the classification guide, not here.
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import COURSE, COURSE_DIR, CONFIG, SITE_DIR, source_label, question_id, save_json

REPORTS = os.path.join(COURSE_DIR, "reports")
OUT = os.path.join(COURSE_DIR, "course_reports.json")
READ = CONFIG.get("reports_by_part", [])      # the reports that name parts one by one (reports/<paper prefix>.pdf)
BANDS = [("most", r"\b(vast majority|almost all|nearly all|most)\b"),
         ("many", r"\b(many|the majority|over half|more than half|just over half|a large (?:number|proportion)|"
                  r"a significant (?:number|proportion))\b"),
         ("some", r"\b(some|about half|approximately half|around half|less than half|fewer than half)\b"),
         ("a few", r"\b(a few|few|very few|only a few|a minority|a small number)\b")]
TURNED = {"most": "a few", "many": "some", "some": "many", "a few": "most"}
COULD_NOT = re.compile(r"did not|could not|couldn.t|cannot|were unable|unable to|not able|gave answers indicating|"
                       r"failed to|struggled|found it difficult|(?:were|seemed|appeared) not\b", re.I)
                                            # ("Many candidates were not aware of …", "… seemed not to realise …")
WELL = re.compile(r"did (particularly |very )?well|performed well|coped well|answered well|done well|were successful|"
                  r"responded well", re.I)
HARD = re.compile(r"had difficulty|found (it|this|these) (difficult|challenging|demanding)|struggled|poorly", re.I)


def read_band(comment):
    """(band or None, how): how = "word", "turned", "well", "hard" or None"""
    said = re.split(r"(?<=\.)\s", comment)
    first = said[1] if re.match(r"This question (required|asked)", said[0]) and len(said) > 1 else said[0]
                                                       # (N5 2025: what the question asked, then how candidates did)
    if re.match(r"(although|while|despite)\b", first, re.I) and "," in first:   # ("Although most could …, many did
        first = first.split(",", 1)[1]                                         # not …": the main clause says it)
    if re.match(r"\s*candidates\b", first, re.I):          # ("Candidates had difficulty …, despite many …")
        if HARD.search(first[:45]):
            return "a few", "hard"
        if WELL.search(first[:45]):
            return "most", "well"
    found = [(m.start(), band, m) for band, rx in BANDS for m in [re.search(rx + r"\s+(?:of (?:the )?)?candidates\b", first, re.I)] if m] \
        or [(m.start(), band, m) for band, rx in BANDS for m in [re.search(rx, first[:70], re.I)] if m]
    if found:
        _, band, m = min(found, key=lambda f: f[0])
        clause = re.split(r",? but |although|;|, while", first[m.start():], maxsplit=1)[0]
        return (TURNED[band], "turned") if COULD_NOT.search(clause) else (band, "word")
    if WELL.search(first):
        return "most", "well"
    if HARD.search(first):
        return "a few", "hard"
    return None, None


def marked(index, qid, label):
    """the marked parts a reference covers (a part with parts of its own: all of them; a part the paper does not have,
    "5(a)(i)" where (a) has none: its nearest marked ancestor; one whose letter the question has not, a report's slip
    such as N5 2023's "7(c)": none, so it is listed as not in the bank)"""
    e = index.get(qid)
    if not e:
        return []
    if e["type"] == "mcq" or not e["parts"]:
        return ["q"]
    labels = [p["label"] for p in e["parts"] if p["marks"]]
    if not label:
        return labels
    while label:
        covered = [l for l in labels if l == label or l.startswith(label + ".")]
        if covered:
            return covered
        label = label.rpartition(".")[0]
    return []


LISTED = re.compile(r"Questions ((?:\d+,\s*)*\d+ and \d+) were answered (?:particularly |very )?well \(with most candidates")


def _listed_well(chunk):
    """the questions a list says most candidates answered (N5 2019's multiple choice: "Questions 2, 5, 6 … and 25
    were answered particularly well (with most candidates selecting the correct response)")"""
    m = LISTED.search(re.sub(r"\s+", " ", chunk))
    return [int(n) for n in re.findall(r"\d+", m.group(1))] if m else []


def entries(paper, index, kept):
    """[(qid, label or None when not in the bank, reference, band, how, list, comment)] of one report (kept: a repeated
    question's source label -> the id of the copy the bank keeps)"""
    year = int(paper.split("_")[-1])
    text = "\n".join(p.get_text() for p in pymupdf.open(os.path.join(REPORTS, paper + ".pdf")))
    start = re.search(r"Section\s*2\s*:\s*comments on candidate", text) or re.search(r"Section 2", text)
    if not start:
        print(f"{paper}: no \"Section 2\" (the comments on the question papers): nothing read")
        return []
    text = text[start.start():]
    end = re.search(r"Section\s*3\s*:\s*preparing", text) or re.search(r"Section 3", text)
    text = text[:end.start()] if end else text           # (not at an assignment's "Section 3(b)" inside it: N5's)
    out, which, listed = [], None, "well"
    for chunk in re.split(r"\n\s*(?=Question (?:paper\s*[12]|\d)|Section\s*[12]\s*:\s*(?:objective|restricted))", text):
        nxt = "demanding" if "found demanding" in chunk else "well" if "performed well in" in chunk else None
        m = re.match(r"Question paper\s*([12])|Section\s*([12])\s*:\s*(?:objective|restricted)", chunk.strip())
        if m:                                             # (a paper, or N5's paper's section: "Section 1: objective test")
            which = m.group(1) or m.group(2)
            for q in _listed_well(chunk):                 # N5 2019's "Questions 2, 5, … were answered particularly well"
                qid = question_id(paper + "_paper", int(which), q)
                qid = qid if qid in index else kept.get(source_label(paper + "_paper", int(which), q), qid)
                for l in marked(index, qid, "") or [None]:
                    out.append((qid, l, f"{year} P{which} Q{q}", "most", "list", listed, "answered particularly well"))
        m = re.match(r"Question (\d+)((?:\s?\([a-zA-Z]+\))*)\s*(.*)", chunk.strip(), re.S)
        if m and which:
            q, top = m.group(1), ".".join(re.findall(r"\(([a-zA-Z]+)\)", m.group(2)))
            for sub in re.split(r"\n\s*(?=(?:\([a-z]+\))+(?:\([ivxA-D]+\))*\s)", "\n" + m.group(3)):   # ("(a)(i) …" within)
                sm = re.match(r"((?:\([a-zA-Z]+\))+)\s*(.*)", sub.strip(), re.S)
                label = ".".join(x for x in [top] + re.findall(r"\(([a-zA-Z]+)\)", sm.group(1)) if x) if sm else top
                comment = re.sub(r"\s+", " ", sm.group(2) if sm else sub).strip()
                if not comment:
                    continue
                band, how = read_band(comment)
                qid = question_id(paper + "_paper", int(which), int(q))
                qid = qid if qid in index else kept.get(source_label(paper + "_paper", int(which), int(q)), qid)
                ref = f"{year} P{which} Q{q}" + "".join(f"({x})" for x in label.split(".") if x)
                for l in marked(index, qid, label) or [None]:
                    out.append((qid, l, ref, band, how, listed, comment))
        if nxt:
            listed = nxt
    return out


def main():
    index = {e["id"]: e for e in json.load(open(os.path.join(SITE_DIR, "data", COURSE, "index.json")))}
    kept = {label: e["id"] for e in index.values() for label in e.get("also_in", [])}
    facts, unread, missing = {}, 0, []
    for paper in READ:
        for qid, label, ref, band, how, listed, comment in entries(paper, index, kept):
            if "--show" in sys.argv:
                print(f"{ref:22} {str(label):8} {str(band):6} {str(how):7} {listed:9} | {comment[:110]}")
            if label is None:
                missing.append(ref)
            elif band is None:
                unread += 1
            else:
                facts.setdefault(f"{qid}:{label}", []).append({"year": int(paper[-4:]), "band": band, "list": listed})
    save_json(OUT, dict(sorted(facts.items())))
    print(f"{len(facts)} parts with a band -> {OUT}; {unread} comments read no band; not in the bank: {missing}")


if __name__ == "__main__":
    main()
