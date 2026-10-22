"""The site's dataset for one course (format 1: docs/data_format.md).

  python tools/export_site.py

reads the converter's development export (courses/<course>/review/site/q/: run `python tools/convert.py --all --stage
all` first), the course's classification (classification/<paper>.json, through tools/catalogue.py) and its course.json,
and writes

  site/data/courses.json                 [{id, name, level, subject}], every course exported and classified, by
                                         level (a course exported for its classification to read stays out)
  site/data/<course>/index.json          one entry per question: what Browse, Practice and the builder filter by
  site/data/<course>/search.json         {id: plain text} for free-text search
  site/data/<course>/taxonomy.json       the course's vocabulary for the filters, with its relationships typeset as
                                         the relationships sheet prints them (the course's relationships.json)
  site/data/<course>/profile.json        the course's series, exam, sample question… (profile(): what the site shows)
  site/data/<course>/q/<id>.json         the full question (format 1), its formulas typeset (`maths`), its credits
                                         (`credits`: its paper's acknowledgements, tools/credits.py)
  site/data/<course>/q/<id>/             its drawing files
  site/data/<course>/res/<id>.json       the course's sheets (data sheet, relationships sheet) as pages of images
  site/data/<course>/res/<id>/           their page images
  site/data/<course>/res/<folder>_<year>-supp.json   a paper's supplementary sheets (Graphic Communication's), each
                                         sheet's pages as images (in res/<folder>_<year>-supp/), the questions it serves;
                                         an index entry's `supp`, the sheets of its paper it uses

Questions are the converter's as extracted, with the words a printed paper lost put back from the course's
text_overrides.json (converter/export.py). The fonts (site/fonts/sqa-font-*, its metrics) are tools/sqa_font.py's.
"""
import glob, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import COURSE, CONFIG, COURSE_DIR, SITE_DIR, PAPERS_DIR, source_label, calculator, newest_paper, load_pdf, load_json, save_json, \
    series, question_entry
import catalogue, taxonomy
from converter import mathjax
from converter.export import DEV_DIR

OUT = os.path.join(SITE_DIR, "data", COURSE)
SUP = dict(zip("⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺", "0123456789−+"))


def public(x):
    """a question as the site gets it: the converter's working keys (`_…`) left out"""
    if isinstance(x, dict):
        return {k: public(v) for k, v in x.items() if not k.startswith("_")}
    if isinstance(x, list):
        return [public(v) for v in x]
    return x


def given_runs(text):
    """a given (plain text, powers as superscript characters or ^x) as runs"""
    runs = []
    k = 0
    while k < len(text):
        c, sup = text[k], False
        if c == "^" and k + 1 < len(text):
            k, c, sup = k + 1, text[k + 1], True
        elif c in SUP:
            c, sup = SUP[c], True
        if runs and bool(runs[-1].get("sup")) == sup:
            runs[-1]["s"] += c
        else:
            runs.append({"s": c, **({"sup": 1} if sup else {})})
        k += 1
    return runs


def plain(q):
    """a question's words, for search: its text runs and its formulas' characters, stem and parts in order"""
    out = []
    def walk(objs):
        for o in objs:
            for para in o.get("paras", []):
                out.append(" ".join(r.get("s") or re.sub(r"\\[A-Za-z]+|[{}^_\\]", " ", r.get("tex", "")) for r in para["runs"]))
            walk(o.get("children", []))
            for cell in o.get("cells", []):
                walk(cell["children"])
    for piece in q["pieces"].values():
        walk(piece["objects"])
    return re.sub(r"\s+", " ", " ".join(out)).strip()


# The command words a part asks with, its subject family's (the SQA's in the sciences; mathematics' as the maintainer
# approved them, 2026-10-19), those asking for the same thing as one (the site's profile names them: site/js/
# profiles.js, `commands`). A task verb counts at a sentence's start or after a lead-in: a clause ending in a comma
# ("Using the graph, determine"), "and" ("State … and explain"), "must" / "should" / "also" ("You must justify"),
# "Use … to" ("Use the graph to calculate"), or a phrase with no comma ("Using your graph state", "For this signal
# calculate:"); in mathematics after "to" and "hence" too ("Use the Euclidean algorithm to find", "Hence find"), a
# method the question names being a command of its own.
FAMILY_COMMANDS = {
    "sciences": [
        ("calculate", r"calculate|determine|estimate|find|establish|give (?:an )?estimate"),
        ("state", r"state|name|identify|write(?! your answers?\b)|balance (?:the|this|each)\b|"
                  r"give(?! (?:an )?estimate)(?! (?:a |an |one |two )?(?:reasons?|explanations?)\b)"),
        ("explain", r"explain|justify|give (?:a |an |one |two )?(?:reasons?|explanations?)"),
        ("show", r"show(?:,? by calculation,?)? that|show by calculation|show (?:whether|the \w+ (?:on|of|in) )"),
        ("describe", r"describe"), ("suggest", r"suggest|predict"),
        ("draw", r"sketch|draw|redraw|plot|complete the (?:\w+ ){0,3}(?:diagram|sketch|graph|drawing)|add (?:a|another) line|mark on|label|circle"),
        ("compare", r"compare")],
    "mathematics": [
        ("find", r"find|calculate|determine|evaluate|obtain|work out|estimate"),
        ("express", r"express|simplify|expand|factorise|factorize|rewrite|write (?!down)(?:\w+ ){0,5}in (?:the )?form"),
        ("solve", r"solve"),
        ("calculus", r"differentiate|integrate"),
        ("show", r"show(?:,? by \w+,?)? that|verify"),
        ("prove", r"prove|disprove|(?:give|find|provide) a counter-?example|decide whether"),
        ("state", r"state|write down|give(?! (?:a |an |one )?reasons?)|identify|name"),
        ("sketch", r"sketch|draw|plot|show (?:\w+ ){0,5}on (?:an? )?(?:argand )?diagram|illustrate|mark on"),
        ("explain", r"explain|justify|give (?:a |an |one )?reasons?|comment|interpret|describe"),
        ("use", r"(?:use|using) (?:the |a |an |your )?(?:\w+(?:-\w+)? ){0,4}(?:algorithm|theorem|rule|method|substitution|"
                r"formula|integration|differentiation|elimination|expansion|series|induction)|by (?:\w+ ){0,2}"
                r"(?:induction|contradiction|contrapositive|parts)")],
    "computing": [
        ("write", r"write(?! your answers?\b)(?! down)|implement|amend|edit (?:the|this)|correct (?:the|this|line)|"
                  r"(?:using|in) (?:a|an|the) (?:programming|mark-?up|scripting|query) language"),
        ("design", r"design|refine|using a design (?:technique|notation)|draw (?:a |an |the )?(?:\w+ ){0,2}(?:wireframe|"
                   r"diagram|flowchart|chart)|create (?:a |an )?(?:wireframe|query design)"),
        ("complete", r"complete"),
        ("calculate", r"calculate|convert|determine|work out|show (?:all )?(?:your )?working"),
        ("state", r"state|name|identify|give(?! (?:a |an |one |two )?(?:reasons?|explanations?)\b)"),
        ("describe", r"describe"),
        ("explain", r"explain|justify|give (?:a |an |one |two )?(?:reasons?|explanations?)"),
        ("compare", r"compare")],
    "technologies": [                                    # (Graphic Communication, Design and Manufacture)
        ("state", r"state|name|identify|select|list|give(?! (?:a |an |one |two |three )?(?:reasons?|explanations?)\b)"),
        ("outline", r"outline"),
        ("describe", r"describe"),
        ("explain", r"explain|justify|give (?:a |an |one |two |three )?(?:reasons?|explanations?)"),
        ("discuss", r"discuss|evaluate"),
        ("compare", r"compare"),
        ("calculate", r"calculate|determine|work out"),
        ("draw", r"sketch|draw|annotate|apply (?:\w+ ){0,2}(?:hatching|conventions?)|add (?:\w+ ){0,3}(?:hatching|dimensions|"
                 r"symbols?|conventions?)|complete (?:the |a )?(?:\w+ ){0,3}(?:view|drawing|section|sketch|development|elevation|plan)|"
                 r"circle|label")],
}
COMMANDS = FAMILY_COMMANDS[CONFIG.get("family", "sciences")]
_VERB = "|".join(f"(?P<{c}>{w})" for c, w in COMMANDS)
_LEADS = r"|(?<=\bto )|(?<=\bhence )" if CONFIG.get("family") == "mathematics" else ""
_AT = re.compile(r"(?:^|(?<=, )|(?<=\band )|(?<=\bmust )|(?<=\bshould )|(?<=\balso )" + _LEADS + r")(?:" + _VERB + r")\b", re.I)
_USE = re.compile(r"^(?:use|using)\b[^.,]*?\bto (?:" + _VERB + r")\b", re.I)
_LED = re.compile(r"^(?:using|by|on|for)\b[^,]*?\b(?:" + _VERB + r")\b", re.I)


def _sentences(objs, in_figure=False):
    """a piece's sentences: its text objects' paragraphs, and those inside figures that are whole sentences (the
    question's words a figure took as labels, "Calculate:"), never a label or an option's content"""
    out = []
    for o in objs:
        if o["t"] == "text":
            for para in o["paras"]:
                text = re.sub(r"\s+", " ", "".join(r.get("s") or r.get("tex") or " " for r in para["runs"])).strip()
                out += [s for s in re.split(r"(?<=[.?!:;])\s+", text) if s and (not in_figure or s[-1] in ".:?")]
        elif o["t"] == "group" and o.get("role") != "option":
            out += _sentences(o["children"], in_figure=True)
    return out


def commands(piece):
    """the command words a piece's own text asks with, in COMMANDS order"""
    found = set()
    for s in _sentences((piece or {}).get("objects", [])):
        ms = list(_AT.finditer(s)) or [m for m in (_USE.match(s) or _LED.match(s),) if m]
        found.update(m.lastgroup for m in ms)
    return [c for c, _ in COMMANDS if c in found]


# A course answered in a separate answer booklet (course.json "answers": "booklet": AH Mathematics) has each marked
# part's space in it: the SQA's booklet's where it is published, else its marks at the booklets' space a mark, never
# more than a page's writing area (tools/answer_space.py)
ANSWER_SPACE = load_json(os.path.join(COURSE_DIR, "answer_space.json"), None) if CONFIG.get("answers") == "booklet" else None
PAGE_SPACE = 690.0


def booklet_space(e, label, marks):
    got = ANSWER_SPACE["spaces"].get(e["id"], {}).get(label)
    if got is None and marks:
        got = min(PAGE_SPACE, round(marks * ANSWER_SPACE["per_mark"], 1))
    return got


def question(e, dev):
    """the site's question: the converter's, with its source label, classification and parts' metadata (a marked
    part's command words its own, else its nearest ancestor's: the stem's last)"""
    q = public(dev)
    q["source"]["label"] = source_label(e["paper"], e["part"], e["q"])
    own = {key: commands(piece) for key, piece in q["pieces"].items()}
    parent = {p["label"]: p.get("parent") or "stem" for p in q.get("parts", [])}

    def asked(label):
        while label and not own.get(label):
            label = parent.get(label)
        return own.get(label, [])

    marked, parts = {p["label"]: p for p in e["parts"]}, []
    for p in q.get("parts", []):
        m = marked.get(p["label"], {})
        space = booklet_space(e, p["label"], m.get("marks")) if ANSWER_SPACE else dev["pieces"].get(p["label"], {}).get("_space")
        ruled = None if ANSWER_SPACE else dev["pieces"].get(p["label"], {}).get("_space_style")
        parts.append({**p, "marks": m.get("marks"), **({"space": space} if space is not None else {}),
                      **({"space_style": ruled} if ruled else {}),
                      "meta": {"topic": m.get("topic"), "skills": m.get("skills", []), "kind": m.get("kind"),
                               "formulas": m.get("relationships", []), "routine": m.get("routine"),
                               "challenging": m.get("challenging"), "commands": asked(p["label"]) if m.get("marks") else []},
                      **({"depends_on": m["depends_on"]} if m.get("depends_on") else {}),
                      **({"given": given_runs(m["given"])} if m.get("given") else {})})
    q["parts"] = parts
    if not parts and q["type"] == "written" and not ANSWER_SPACE:     # (a question that is one part: its stem's space)
        stem = dev["pieces"].get("stem", {})
        q.update({"space": stem.get("_space", 0.0), **({"space_style": stem["_space_style"]} if stem.get("_space_style") else {})})
    asks = {c for p in parts for c in p["meta"]["commands"]} if parts else set(asked("stem"))
    q["meta"] = {**{k: e.get(k) for k in ("unit", "topics", "kind")},
                 **{k: e[k] for k in ("routine", "challenging") if k in e},    # (a question that is one part: its part's)
                 "in_spec": e.get("on_course"), "spec_notes": e.get("course_note"), "formulas": e.get("relationships", []),
                 "commands": [c for c, _ in COMMANDS if c in asks]}
    return q


def section(e, q):
    """the exam's section a question is from, the course.json "exam"'s key: a calculator paper's ("calc", "noncalc":
    Mathematics' Paper 1 and Paper 2), the section it is printed in where its series names them ("sections", by the
    number printed: Computing Science's "core", then "database" or "web"), the section taking its unit where one does
    (the exam's "units": an older paper's database questions, printed among the rest), or its type's (the sciences'
    "mcq", "written"; a course of named sections, its first)"""
    exam = CONFIG.get("exam", {})
    if "calc" in exam:
        return "calc" if calculator(e["paper"], e["part"]) else "noncalc"
    named = series(e["paper"]).get("sections")
    printed = question_entry(e["paper"], e["part"], e["q"]).get("section") if named else None
    if printed:
        return named[printed - 1]
    by_unit = next((k for k, x in exam.items() if e.get("unit") in x.get("units", [])), None)
    if by_unit:
        return by_unit
    return q["type"] if q["type"] in exam or not exam else next(iter(exam))


def index_entry(e, q):
    return {"id": e["id"], "source": q["source"], "also_in": e["also_in"], "type": q["type"], "section": section(e, q), "marks": q["marks"],
            **q["meta"], "answer": q.get("answer"),
            "parts": [{"label": p["label"], "parent": p.get("parent"), "marks": p["marks"], "space": p.get("space"),
                       **p["meta"], "depends_on": p.get("depends_on", []), "given": p.get("given")} for p in q["parts"]]}


def relationships(codes):
    """the relationships as Browse shows them: {code: {svg}} for a formula (typeset by the converter's MathJax, as a
    question's formulas are), {code: {text}} for the rest"""
    words = taxonomy.relationships()
    done = mathjax.typeset([{"id": k, "tex": words[k]["tex"], "size": 10} for k in codes if "tex" in words.get(k, {})])
    strip = lambda svg: re.sub(r' (data-[\w-]+|role|focusable)="[^"]*"', "", svg)
    return {k: {"svg": strip(done[k]["svg"])} if k in done else {"text": words.get(k, {}).get("text", k)} for k in sorted(codes)}


def sheet_png(page, path):
    """a sheet page as an image, without its printed "page NN" footer (the paper numbers its own pages) -> (w, h) pt"""
    footer = [w[1] for w in page.get_text("words") if w[4] == "page" and w[1] > page.rect.height * 0.9]
    clip = pymupdf.Rect(0, 0, page.rect.width, (min(footer) - 6) if footer else page.rect.height)
    page.get_pixmap(dpi=130, clip=clip).save(path)
    return round(clip.width, 2), round(clip.height, 2)


def resources():
    """the course's sheets (course.json "sheets": a data sheet, a relationships sheet…) as resources, a page each, an
    image of it: given pages of the newest question paper ("pages"), or every page with text of a file in the course's
    papers folder ("file": the relationships sheet from sqa.org.uk, its cover left out), with its edition and the papers
    sat with an older one where course.json names them ("edition", "older": {"to": year, "note"}: Chemistry's data
    booklet); returns their ids"""
    done = []
    for sheet in CONFIG.get("sheets", []):
        rid = sheet["id"]
        if "file" in sheet:
            path = os.path.join(PAPERS_DIR, sheet["file"])
            if not os.path.exists(path):
                print(f"no papers/{sheet['file']} in the course folder: no {sheet['title'].lower()}")
                continue
            pgs = [p for p in pymupdf.open(path) if len(p.get_text().strip()) >= 200]
        else:
            doc = load_pdf(newest_paper())
            pgs = [doc[n - 1] for n in sheet["pages"]]
        os.makedirs(os.path.join(OUT, "res", rid), exist_ok=True)
        out = []
        for n, page in enumerate(pgs, 1):
            src = f"res/{rid}/page-{n}.png"
            w, h = sheet_png(page, os.path.join(OUT, src))
            out.append({"w": w, "h": h, "objects": [{"id": "o1", "t": "img", "src": src, "x": 0, "y": 0, "w": w, "h": h}]})
        save_json(os.path.join(OUT, "res", f"{rid}.json"), {"format": 1, "course": COURSE, "id": rid,
                                                             "title": sheet["title"], "pages": out,
                                                             **{k: sheet[k] for k in ("edition", "older") if k in sheet}})
        done.append(rid)
    return done


SUPP_DPI = 150      # a supplementary sheet's page as an image: dimensions and small labels read at this
PHOTO = 0.08        # share of a page its pictures cover from which it is a JPEG (a render, a photograph), else a PNG


def supp_image(page, path):
    """a supplementary sheet's page as an image, in colour, without the paper's footer (its "page NN", the copy's
    stamp: scotpapers.com's in its bottom margin) -> (the file's name, w, h pt)"""
    foot = [w[1] for w in page.get_text("words") if w[1] > page.rect.height * 0.9 and (w[4] == "page" or "scotpapers" in w[4]
                                                                                       or w[4].startswith("Looking"))]
    clip = pymupdf.Rect(0, 0, page.rect.width, (min(foot) - 6) if foot else page.rect.height)
    area = sum(pymupdf.Rect(i["bbox"]).intersect(clip).get_area() for i in page.get_image_info())
    pix = page.get_pixmap(dpi=SUPP_DPI, clip=clip, alpha=False)
    if area > PHOTO * clip.get_area():
        path += ".jpg"
        pix.save(path, jpg_quality=85)
    else:
        path += ".png"
        pix.save(path)
    return os.path.basename(path), round(clip.width, 2), round(clip.height, 2)


def supplements(keep):
    """each paper's supplementary sheets (index/<folder>_<year>_supp.json: tools/supplements.py) as resources: the
    pages of each sheet as images (res/<paper>-supp/<sheet>-<k>.png|jpg), with its heading, the questions it serves,
    each page's turn and whether its pages make one picture across the fold -> {paper: [sheet numbers by question]}
    for the index (keep: the questions exported, their papers' sheets the only ones written)"""
    out = {}
    for path in sorted(glob.glob(os.path.join(COURSE_DIR, "index", "*_supp.json"))):
        key = os.path.basename(path)[:-len("_supp.json")]
        paper = f"{key}_paper"
        if paper not in keep:
            continue
        doc = pymupdf.open(os.path.join(PAPERS_DIR, key.rsplit("_", 1)[0], f"{key.rsplit('_', 1)[1]}_supp.pdf"))
        folder = os.path.join(OUT, "res", f"{key}-supp")
        os.makedirs(folder, exist_ok=True)
        sheets = []
        for s in load_json(path):
            pages = []
            for k, pg in enumerate(s["pages"], 1):
                name, w, h = supp_image(doc[pg["page"]], os.path.join(folder, f"{s['n']}-{k}"))
                pages.append({"src": f"res/{key}-supp/{name}", "w": w, "h": h, "turn": pg["turn"],
                              **({"head": pg["head"]} if pg.get("head") else {})})
            sheets.append({"n": s["n"], "title": s["title"], "for": s["for"], "spread": s["spread"], "pages": pages})
        save_json(os.path.join(OUT, "res", f"{key}-supp.json"),
                  {"format": 1, "course": COURSE, "paper": paper, "title": "Supplementary sheets", "sheets": sheets})
        out[paper] = {}
        for s in sheets:
            for f in s["for"]:
                out[paper].setdefault(f["q"], []).append(s["n"])
    return out


def credits(merged_into):
    """each question's credits (tools/credits.py: index/<folder>_<year>_credits.json), an identical copy's with them
    once: {question id: [credit]}"""
    found, out = {}, {}
    for path in glob.glob(os.path.join(COURSE_DIR, "index", "*_credits.json")):
        found.update(load_json(path))
    for qid, cs in sorted(found.items(), key=lambda x: x[0] in merged_into):   # (each kept question's own first)
        own = out.setdefault(merged_into.get(qid, qid), [])
        own += [c for c in cs if c not in own]
    return out


def profile(sheets):
    """what the site needs of the course beyond its questions (site/js/profiles.js puts it over its family's defaults):
    its subject family, its series, the share codes' order, the multiple-choice letters, its units' short names, the exam's sections
    (marks, minutes), Section 1's sample question, where answers are written ("booklet": a separate answer booklet)
    and its sheets in the order a paper prints them"""
    return {**{k: CONFIG[k] for k in ("family", "series", "share_codes", "options", "units_short", "exam", "sample", "answers") if k in CONFIG},
            "sheets": sheets}


def main():
    entries = catalogue.load()
    kept, merged_into = catalogue.merge_identical(entries)
    missing = [e["id"] for e in kept if not os.path.exists(os.path.join(DEV_DIR, "q", f"{e['id']}.json"))]
    if missing:
        sys.exit(f"{len(missing)} questions have no converter export (run tools/convert.py --all --stage all): {missing[:5]}")
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(os.path.join(OUT, "q"))
    index, search, figures, credited = [], {}, 0, credits(merged_into)
    for e in kept:
        dev = load_json(os.path.join(DEV_DIR, "q", f"{e['id']}.json"))
        q = question(e, dev)
        if credited.get(e["id"]):
            q["credits"] = credited[e["id"]]
        save_json(os.path.join(OUT, "q", f"{e['id']}.json"), q, indent=None)
        files = os.path.join(DEV_DIR, "q", e["id"])
        if os.path.isdir(files):
            shutil.copytree(files, os.path.join(OUT, "q", e["id"]))
            figures += len(os.listdir(files))
        index.append(index_entry(e, q))
        search[e["id"]] = plain(q)
    supp = supplements({e["paper"] for e in kept})       # (each question's supplementary sheets: its paper's that name it)
    for x, e in zip(index, kept):
        if supp.get(e["paper"], {}).get(e["q"]):
            x["supp"] = supp[e["paper"]][e["q"]]
    save_json(os.path.join(OUT, "index.json"), index, indent=None)
    save_json(os.path.join(OUT, "search.json"), search, indent=None)
    tax = taxonomy.load()                                 # (the site's names for the units where the course has its own:
    save_json(os.path.join(OUT, "taxonomy.json"), {**tax, "units": {**tax["units"], **CONFIG.get("unit_names", {})},   # course.json
                                                   "relationships": relationships(taxonomy.formula_codes())})               # "unit_names")
    res = resources()
    save_json(os.path.join(OUT, "profile.json"), profile(res))
    courses = [c for c in load_json(os.path.join(SITE_DIR, "data", "courses.json"), []) if c["id"] != COURSE]
    unlabelled = sum(1 for e in index if e.get("topics") is None)
    if unlabelled:              # (exported for its classification to read, a course stays off the site until labelled:
        print(f"{unlabelled} questions not classified yet: the course stays out of site/data/courses.json")
    else:                       #  a question without labels breaks Browse)
        courses.append({k: CONFIG[k] for k in ("id", "name", "level", "subject")})
    order = ["National 5", "Higher", "Advanced Higher"]          # (the first is the one a first visit opens)
    save_json(os.path.join(SITE_DIR, "data", "courses.json"),
              sorted(courses, key=lambda c: (order.index(c["level"]) if c["level"] in order else 3, c["subject"])))
    print(f"{len(entries)} questions -> {len(kept)} distinct ({len(merged_into)} identical copies merged); "
          f"{figures} drawing files; resources {', '.join(res)} -> {OUT}")


if __name__ == "__main__":
    main()
