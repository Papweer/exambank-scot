"""How candidates did, part by part, from the course reports (Qualifications Scotland's examiners' reports): the facts
the classification's "challenging" label is checked against (docs/courses/classification.md, "Challenging,
from the statistics and the reports").

  python tools/reports.py           courses/<course>/reports/<paper prefix>.pdf -> courses/<course>/course_reports.json
  python tools/reports.py --show    every entry as read (its part, its band, how it was read, its comment's opening),
                                    to check the reading by eye

Read: the reports that name parts one by one under "Question paper 1 / 2" (2019, 2022-2025; N5's "Section 1/2: …"; AH's
one "Question paper" or "Component 1"), each comment under a heading naming one part or several ("Question 2(a)(i)",
"Q5(b)", "Questions 3(a), (b)(ii)", "Q10(c)(i), (ii)", "Question 1(a) and (b)", "Questions 10(a)(i)A, B", "Questions
1(c)(i)(ii), 4(f), and 4(h)"; 2026's "1(a)(i)" on a line of its own: `heading`), up to the coursework's comments
("Assignment", "Project": none on the papers' parts).
From 2022 they define their words: "most" over 70% (2025: 70% or more), "many" 50-69%, "some" 25-49%, "a few" under 25%;
2019 uses the same words undefined. An entry's band is the first such word in its comment's first sentence, turned round
when that clause says candidates could not ("Many candidates could not …": some), lowered by a smaller one later in the
sentence or in a "However, …" or a "Few candidates …" after it, for what the part asks in full ("Many could sketch the graph, although only some
correctly": some); in the list of parts found demanding, "Many candidates referred to …" (what they did instead of the
task) turned round too, and in the list of parts done well, the task's own words ("described … poor practice") never
turn it; a comment with no such word but "did well" is "most", one saying candidates "had difficulty" or that it "was
not answered well" is "a few"; anything else stays unread (band null). A reference to a part with parts of its own ("Question 1(a)") covers its
marked parts, except those the same report comments on by themselves. Kept: the facts only ({"<id>:<label>": [{year,
band, list, broad}]}, `list` the report's "performed well" or "found demanding", `broad` when the comment's heading
named more than the part), never the reports' words. The prose reports (2015-2018, 2007; their lists of questions done
well and found demanding) are read by hand: courses/<course>/reports/prose.json, {"<id>:<label>": challenging or not},
beside these in `classify.py challenging`.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import COURSE_DIR, CONFIG, source_label, question_id, save_json, catalogue, series

REPORTS = os.path.join(COURSE_DIR, "reports")
OUT = os.path.join(COURSE_DIR, "course_reports.json")
READ = CONFIG.get("reports_by_part", [])      # the reports that name parts one by one (reports/<paper prefix>.pdf)
BANDS = [("most", r"\b(vast majority|almost all|nearly all|most)\b"),
         ("many", r"\b(many|the majority|over half|more than half|just over half|a large (?:number|proportion)|"
                  r"a significant (?:number|proportion))\b"),
         ("some", r"\b(some|about half|approximately half|around half|less than half|fewer than half)\b"),
         ("a few", r"\b(a few|few|very few|only a few|a minority|a small number)\b")]
ORDER = [band for band, _ in BANDS]
TURNED = {"most": "a few", "many": "some", "some": "many", "a few": "most"}
DID = (r"(?:(?:correctly|successfully|then|also|fully)\s+)?"
       r"(?:were\s+able|could\b(?!\s*not)|able\b|managed|went on to|justified|explained|showed|gave|stated|identified|"
       r"described|completed|calculated|determined|derived|drew|sketched|suggested|took account|made it clear|"
       r"included|obtained|gained|processed|equated|factorised|differentiated|integrated|simplified|solved|checked|"
       r"expressed|evaluated|interpreted|proved|communicated|reached|arrived|selected|knew|understood|recognised|answered)"
       r"(?![^.,;]*?\b(?:incorrect(?! statement)|incorrectly|wrong|wrongly)\b)")   # (doing the task, not "stated
                                            # incorrectly"; "could choose an incorrect statement" is the task, the
                                            # multiple choice asking for it: AH Chemistry 2022 Q4)
LATER = (r"(?:,|\b(?:but|although|however|and|while|with)\b)[^.;]*?\b(?:only\s+)?{}\s+"
         r"(?:(?:of\s+)?(?:these\s+|those\s+|the\s+)?candidates\s+)?" + DID)
                                            # a lower band later in the sentence, for what the part asks in full
COULD_NOT = re.compile(r"did not|could not|couldn.t|cannot|were unable|unable to|not able|gave answers indicating|"
                       r"failed to|struggled|found it difficult|(?:were|seemed|appeared) not\b|were careless|incorrect(?! statement)|"
                       r"\bpoor|(?:were|appeared to be|seemed)(?: \w+ly)? unfamiliar|unaware|"
                       r"(?<!at least a )\blimited (?:knowledge|understanding)|\bone or no\b|\b0 or 1 marks?\b|"
                       r"imprecise|made (?:an? |basic |\w+ )?errors?\b|"
                       r"\berred\b|\bomitted\b|lost (?:the |a )?marks?|\bas if\b|\brather than\b|\bretained\b|"
                       r"\bin the wrong\b|found [^.,;]{0,40}?\b(?:difficult|demanding|challenging)\b", re.I)
                                            # ("Many candidates were not aware of …", "… seemed not to realise …",
                                            # "Most candidates gave surplus incorrect information", "… offered poor …";
                                            # AH Mathematics' slips: "… a geometric sequence as if it were arithmetic",
                                            # "… the general term rather than the expansion", "… retained the limits",
                                            # "Many candidates found proof by induction difficult"; Design and
                                            # Manufacture's "were clearly unfamiliar", "demonstrated a limited
                                            # knowledge", "made one or no valid points", "achieving 0 or 1 mark")
WELL = re.compile(r"(?<!not )(?:did (particularly |very )?well|performed well|coped well|answered well|done well|"
                  r"were successful|responded well)", re.I)          # (not "This question was not answered well")
HARD = re.compile(r"had difficulty|found [^.,;]{0,40}?\b(difficult|challenging|demanding)|struggled|poorly|"
                  r"not (?:answered|done|performed) well", re.I)


def read_band(comment, listed=None):
    """(band or None, how): how = "word", "turned", "later", "well", "hard" or None (listed: the report's list the
    comment stands in, "well" or "demanding")"""
    said = re.split(r"(?<=\.)\s", comment)
    i = 1 if len(said) > 1 and (re.match(r"This question (required|asked)|Candidates were asked", said[0]) or (
        re.match(r"[A-Z][a-z]+ing\b(?![^.]*\bcandidates\b)", said[0])
        and re.match(r"(?:Most|Many|Some|Few|A few|Very few|Only (?:a few|some)|Almost all)\b", said[1]))) else 0
    first = said[i]                                    # (N5 2025: what the question asked, then how candidates did;
                                                       #  N5 Design and Manufacture 2022's "Candidates were asked …";
                                                       #  Environmental Science's topic phrase, "Stating a role of …",
                                                       #  a sentence with no candidates in it, the next naming a band)
    then = said[i + 1] if len(said) > i + 1 and re.match(r"However,|Only (?:some|a few)\b|(?:Very )?[Ff]ew candidates\b(?! gained (?:partial|\d marks? for only))",
                                                    said[i + 1]) else ""
                                                       # ("Few candidates checked the endpoints …"; not a minority's
                                                       #  partial credit, N5 Chemistry 2025 Q10(b)(iii))
    main = first.split(",", 1)[1] if re.match(r"(although|while|despite)\b", first, re.I) and "," in first else first
    for text in dict.fromkeys([main, first]):          # ("Although most could …, many did not …": the main clause
        band, how = _band(text, then, listed)          # says it; the whole sentence when the main clause names no
        if band:                                       # band: "Although many …, when …, only some …")
            after = _however(then)
            if after and ORDER.index(after) > ORDER.index(band):    # ("Many could identify it. However, many could
                return after, "later"                               # not explain …": some)
            return band, how
    return None, None


def _however(text):
    """the band a "However, …" sentence gives the part: the share doing the task ("few showed …"), or turned round
    when they could not ("many could not explain …": some); none for a minority's slip ("a few used the wrong …")"""
    found = [(m.start(), band, m) for band, rx in BANDS for m in [re.search(rx, text, re.I)] if m]
    if not text or not found:
        return None
    _, band, m = min(found, key=lambda f: f[0])
    if re.match(r"\s+(?:of\s+(?:the\s+|these\s+)?)?(?:candidates\s+)?(?:then\s+)?" + DID, text[m.end():], re.I):
        return band
    clause = re.split(r",? but |;", text[m.start():], maxsplit=1)[0]
    return TURNED[band] if COULD_NOT.search(clause) else None


def _band(text, then, listed=None):
    if re.match(r"\s*candidates\b", text, re.I):          # ("Candidates had difficulty …, despite many …")
        if HARD.search(text[:45]):
            return "a few", "hard"
        if WELL.search(text[:45]):
            return "most", "well"
    found = [(m.start(), band, m) for band, rx in BANDS for m in [re.search(rx + r"\s+(?:of (?:the )?)?candidates\b", text, re.I)] if m] \
        or [(m.start(), band, m) for band, rx in BANDS for m in [re.search(rx, text[:70], re.I)] if m]
    if found:
        _, band, m = min(found, key=lambda f: f[0])
        split = re.split(r"(,? but |although|;|, while)", text[m.start():], maxsplit=1)
        clause, after = split[0], split[2] if len(split) > 2 else ""
        if re.match(r"(?:they\s+)?(?:were unable|could not|did not|failed to)\b", after.strip(), re.I) \
                and not COULD_NOT.search(clause):         # (the same candidates failing the rest of the task: "Many
            return TURNED[band], "turned"                   # could X, but were unable to Y": AH Mathematics 2023)
        clause = re.split(r"\b(?:why|whether|how|which|what|when|that)\b", clause, maxsplit=1)[0]
                                                   # (not "… a reason why the reading did not reach zero")
        before = text[max(0, m.start() - 40):m.start()]       # ("… were answered incorrectly by over half of …")
        if (COULD_NOT.search(clause) or COULD_NOT.search(before)) and not (
                listed == "well" and re.match(r"(?:\s+(?:of (?:the )?)?candidates)?\s+" + DID, text[m.end():], re.I)):
            return TURNED[band], "turned"             # (in the list of parts done well, candidates doing the task:
                                                      #  its words, "Most candidates described two examples of poor
                                                      #  practice", "… publishing online rather than printing")
        if listed == "demanding" and band in ("most", "many") and m.group(0).lower().endswith("candidates") and \
                not re.match(r"\s+(?:only\s+)?(?:were\s+)?" + DID, text[m.end():], re.I):
            return TURNED[band], "turned"             # (in the list of parts found demanding, what they did instead:
                                                      #  "Many candidates referred to 'callipers' …", "Many candidates
                                                      #  only outlined one reason", N5 Design and Manufacture)
        rest = text[m.end():] + ", " + then            # ("Many could sketch it, although only some correctly", "…
        lower = [b for b, rx in BANDS[ORDER.index(band) + 1:] if re.search(LATER.format(rx), rest, re.I)]
        return (lower[-1], "later") if lower else (band, "word")         # but of these, only some could …")
    if WELL.search(text):
        return "most", "well"
    if HARD.search(text):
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


LEVEL = {"letter": 0, "roman": 1, "item": 2}
BARE = re.compile(r"[ \t]*\d{1,2}\s?\([a-z]+\)(?:\s?\([a-zA-Z]+\)|[ \t]*,[ \t]*|[ \t]+and[ \t]+|[ \t])*\n")
                     # a heading of its own line without "Question": Qualifications Scotland's 2026 reports' "1(a)(i)",
                     # "2(d) and (e)", "3(b) (i), (ii) and (iii)" (Graphic Communication)
COMPONENT = re.compile(r"(?:Assignment|Project|Portfolio|Component\s*\d\s*:\s*(?:assignment|project|portfolio))"
                       r"(?:[ \t]*[—–-][ \t]*\w+)?[ \t]*(?:\n|$)")
                     # the coursework's heading, a line of its own between a paper's comments and the next list's
                     # (Graphic Communication's "Assignment", AH's "Project", Design and Manufacture's "Assignment —
                     # design", the older reports' "Component 2: assignment"): its "Task 1", "2(c)" no parts of the paper
                     # (a chunk can end at the heading: N5 Health and Food Technology's "1(b)" starts the next)


def heading(text):
    """the parts a comment's heading names and where its comment starts -> ([(question, [labels])], end):
    "Question 2(a)(i)", "Q5(b)", "Questions 3(a), (b)(ii)" (a reference without its number continues the one before
    from its first label's level: 3(b)(ii)), "Q10(c)(i), (ii)", "Question 1(a) and (b)", "Questions 10(a)(i)A, B"
    (AH's sub-items, unbracketed), "Questions\n6(b)(i), (ii)" (a heading broken over two lines)"""
    m = re.match(r"\s*(?:Questions?\b|Q(?=\d))\s*", text) or (re.match(r"\s*", text) if BARE.match(text) else None)
    if not m:
        return [], 0
    k, out = m.end(), []
    while True:
        n = re.match(r"(\d+)", text[k:])
        if n:
            q, levels, k = int(n.group(1)), [None, None, None], k + n.end()
        elif out:
            q, levels = out[-1][0], list(out[-1][1])
        else:
            break
        got, first, last = False, True, None
        while True:
            lm = re.match(r"\s?\(([a-z]+|[A-D])\)", text[k:]) or (re.match(r"([A-D])(?![A-Za-z])", text[k:])
                                                                   if got or (not n and levels[2]) else None)
            if not lm:
                break
            label = lm.group(1)
            both = re.fullmatch(r"([a-h])([ivx]+)", label)
            if both and first and n:                            # ("12(ci)", "13(aii)": AH Mathematics 2022's (c)(i))
                levels[0], levels[1] = both.group(1), both.group(2)
                got, first, k = True, False, k + lm.end()
                continue
            kind = "item" if label.isupper() else "letter" if first and n and re.fullmatch(r"[a-h]", label) \
                else "roman" if re.fullmatch(r"[ivx]+", label) and (levels[0] or not first) else "letter"
            lv = LEVEL[kind]
            if first and not n:                                 # (a continuation: the levels below its first go)
                levels[lv:] = [None] * (3 - lv)
            if last == lv and kind != "letter":                 # (one level twice: a list, "1(c)(i)(ii)" for (c)(i)
                out.append((q, [l for l in levels if l]))       #  and (c)(ii), Higher Graphic Communication 2022)
            levels[lv], last = label, lv
            got, first, k = True, False, k + lm.end()
        if not (n or got):
            break
        out.append((q, [l for l in levels if l]))
        sep = re.match(r"\s*(?:,\s*and\b|,|and\b)\s*", text[k:])     # (", and 4(h)")
        nxt = re.match(r"\s*(?:,\s*and\b|,|and\b)\s*(?:\d|\(|[A-D](?![A-Za-z]))", text[k:])
        if not (sep and nxt):
            break
        k += sep.end()
    return out, k


def entries(paper, index, kept):
    """[(qid, label or None when not in the bank, reference, band, how, list, comment, broad)] of one report (kept: a
    repeated question's source label -> the id of the copy the bank keeps; broad: the comment's heading names more
    than this part, the whole question or a part with parts of its own)"""
    year = int(paper.split("_")[-1])
    text = "\n".join(p.get_text() for p in pymupdf.open(os.path.join(REPORTS, paper + ".pdf")))
    start = re.search(r"Section\s*2\s*:\s*comments on candidate", text) or re.search(r"\nHow candidates performed", text) \
        or re.search(r"Section 2", text)                  # (2026 on, Qualifications Scotland's: "How candidates performed")
    if not start:
        print(f"{paper}: no \"Section 2\" (the comments on the question papers): nothing read")
        return []
    text = text[start.start():]
    end = re.search(r"Section\s*3\s*:\s*preparing", text) or re.search(r"\nPreparing candidates for", text) \
        or re.search(r"Section 3", text)
    text = text[:end.start()] if end else text           # (not at an assignment's "Section 3(b)" inside it: N5's)
    out, listed = [], None                              # (a report without the two lists: AH Mathematics 2022-2025)
    which = "1" if series(paper + "_paper")["parts"] == 1 else None   # (one paper, no "Question paper" heading: AH Mathematics of Mechanics)
    chunks = []
    for chunk in re.split(r"\n\s*(?=Question paper|Questions?\s*\d|Questions\s*\n|Q\d|Component\s*1|Component\s*2\s*:\s*question paper|"
                          r"Section\s*[12]\s*(?::\s*(?:objective|restricted)|\((?:multiple|extended|restricted))|Paper\s*[12]\s*\(|"
                          + BARE.pattern + "|" + COMPONENT.pattern + ")", text):
        if chunks and re.match(r"\d{1,2}\s?\(", chunk) and re.search(r"(?:\bQuestions?|\band|,)\s*$", chunks[-1]):
            chunks[-1] += "\n" + chunk                   # (a heading broken over lines: "Questions 1 and" over
        else:                                             #  "9(a)(i)", Higher Physics 2019)
            chunks.append(chunk)
    for chunk in chunks:
        nxt = "demanding" if "found demanding" in chunk or "did not perform well" in chunk else \
            "well" if "performed well" in chunk else None
        m = re.match(r"Question paper\s*([12])?|Component\s*([12])|"
                     r"Section\s*([12])\s*(?::\s*(?:objective|restricted)|\((?:multiple|extended|restricted))|"
                     r"Paper\s*([12])\s*\(", chunk.strip())
        if m:                                             # (a paper, N5's paper's section: "Section 1: objective test",
                                                          # AH Chemistry's "Section 2 (extended-response)",
            which = next((g for g in m.groups() if g), "1")   # AH's one paper: "Question paper"; AH Mathematics 2022's
                                                              # "Paper 1 (non-calculator)")
            if m.group(2) and series(paper + "_paper")["parts"] == 1:
                which = "1"                               # (a component's number is no paper's: AH's "Component 2:
                                                          #  question paper", its project being component 1)
            numbers = series(paper + "_paper").get("paper_numbers")   # (the printed paper each part is: Higher History's
            if numbers:                                               #  part 1 its Paper 2, part 2 its Paper 1)
                which = str(numbers.index(int(which)) + 1) if int(which) in numbers else None
                if which is None:
                    continue
            for q in _listed_well(chunk):                 # N5 2019's "Questions 2, 5, … were answered particularly well"
                qid = question_id(paper + "_paper", int(which), q)
                qid = qid if qid in index else kept.get(source_label(paper + "_paper", int(which), q), qid)
                for l in marked(index, qid, "") or [None]:
                    out.append((qid, l, f"{year} P{which} Q{q}", "most", "list", listed, "answered particularly well",
                                False))
        if COMPONENT.match(chunk):                        # (the coursework's comments: none on the papers' parts)
            which = None
        refs, k = heading(chunk)
        if refs and which:
            rest = chunk[k:]
            if len(refs) == 1:                            # ("In part (a), … In part (b), …": AH Mathematics 2024)
                rest = re.sub(r"(?:(?<=\.)|^)\s*In parts? ((?:\([a-z]+\))+)[,:]?\s*", r"\n\1 ", rest)
            own = f"(?:{refs[0][0]})?" if len(refs) == 1 else ""   # (its number before them: "1(a) Some …", AH
            subs = re.split(rf"\n\s*(?={own}(?:\([a-z]+\))+(?:\([ivxA-D]+\))*\s)", "\n" + rest) if len(refs) == 1 \
                else [rest]                               #  Design and Manufacture 2023)
            for sub in subs:                              # ("(a)(i) …" within one question's comment)
                sm = re.match(rf"{own}((?:\([a-zA-Z]+\))+)\s*(.*)", sub.strip(), re.S) if len(refs) == 1 else None
                comment = re.sub(r"\s+", " ", sm.group(2) if sm else sub).strip()
                if not comment:
                    continue
                band, how = read_band(comment, listed)
                for q, labels in refs:
                    label = ".".join(labels + (re.findall(r"\(([a-zA-Z]+)\)", sm.group(1)) if sm else []))
                    qid = question_id(paper + "_paper", int(which), q)
                    qid = qid if qid in index else kept.get(source_label(paper + "_paper", int(which), q), qid)
                    ref = f"{year} P{which} Q{q}" + "".join(f"({x})" for x in label.split(".") if x)
                    for l in marked(index, qid, label) or [None]:
                        broad = l not in (None, "q") and l != label and (not label or l.startswith(label + "."))
                        out.append((qid, l, ref, band, how, listed, comment, broad))
        if nxt:
            listed = nxt
    exact = {(e[0], e[1]) for e in out if not e[7]}     # (a part's own comment over a broader heading's: 2022's
    return [e for e in out if not (e[7] and (e[0], e[1]) in exact)]     # "Question 2(a),(b)" and "2(b)(ii)")


def main():
    index = {e["id"]: e for e in catalogue()}
    kept = {label: e["id"] for e in index.values() for label in e.get("also_in", [])}
    facts, unread, missing = {}, 0, []
    for paper in READ:
        for qid, label, ref, band, how, listed, comment, broad in entries(paper, index, kept):
            if "--show" in sys.argv:
                print(f"{ref:22} {str(label):8} {str(band):6} {str(how):7} {listed or "":9} {'broad' if broad else '':5} | "
                      f"{comment[:110]}")
            if label is None:
                missing.append(ref)
            elif band is None:
                unread += 1
            else:
                facts.setdefault(f"{qid}:{label}", []).append({"year": int(paper[-4:]), "band": band, "list": listed,
                                                               **({"broad": True} if broad else {})})
    save_json(OUT, dict(sorted(facts.items())))
    print(f"{len(facts)} parts with a band -> {OUT}; {unread} comments read no band; not in the bank: {missing}")


if __name__ == "__main__":
    main()
