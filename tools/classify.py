"""A question as plain text for a model, and its challenging labels against how candidates did
(docs/courses/classification.md).

  COURSE=<course> .venv/bin/python tools/classify.py challenging [--apply] [--stats] [--set KEY=yes|no …] [--keep KEY …]

question_text() builds the text from the pipeline's development export (courses/<course>/pipeline/export/q/: run
`node pipeline/run/cli.ts convert` first). decision.py sends it to Gemini Decision 2.

`challenging` checks the labels first against the item statistics after the schemes (item_stats.json, by
tools/itemstats.py: the share of candidates right, or of the marks gained, the part challenging under 50%), then the
part-by-part reports' results (course_reports.json, by tools/reports.py: the part challenging when most of its years
say "some" or "a few") and the prose reports read by hand (reports/prose.json). It lists every label they contradict:
settled when the reports speak of the part by itself and agree with each other (--apply sets those, adding
"challenging" to the part's "fixed"), doubtful when the comment's heading covered more than the part, its years split
evenly, or the two kinds of report disagree (decided by hand: --set KEY=yes|no, or --keep KEY, which records the label
as it stands in "fixed"). Labels already in "fixed" and the open-ended questions' (challenging always) are left as they
are.
"""
import argparse, glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import COURSE, COURSE_DIR, CLASSIFICATION_DIR, CONFIG, series, question_id, load_json, save_json, load_supplements, \
    load_paper_index, stamp_pattern
import taxonomy


def reported_hard(results):
    """the course reports found a part challenging: under half of candidates got it right, in most of its reports"""
    return sum(r["band"] in ("some", "a few") for r in results) * 2 > len(results)


HARD_PCT = 50.0        # %: a part whose item statistics show fewer right (or less of its marks gained) is challenging


def item_stats():
    """{key: {"year", "pct"}}: the item statistics after the schemes (tools/itemstats.py)"""
    return {k: v for k, v in load_json(os.path.join(COURSE_DIR, "item_stats.json"), {}).items() if not k.startswith("_")}


def section(text, heading):
    """a markdown file's section, from its "## <heading>" line to the next "## " ("" when it has none)"""
    m = re.search(r"^## " + re.escape(heading) + r".*?\n(.*?)(?=^## |\Z)", text, re.S | re.M)
    return m.group(1).strip() if m else ""


UNLABELLED = set(CONFIG.get("unlabelled", []))         # (the labels the course leaves out: History's challenging)
MATERIALS = bool(CONFIG.get("materials"))              # (course.json: its questions draw on case studies, articles, booklets)


# ---------- the question as plain text ----------

VS = re.compile("[︀-️]")      # (a sign printed at its second width is the sign and U+FE00: the text as typed)


def printed(label):
    """'a.ii.A' -> '(a)(ii)(A)'"""
    return "".join(f"({p})" for p in label.split("."))


def _runs(para):
    """a paragraph as text: maths as $LaTeX$, a run of scripts as ^{…} or _{…}"""
    out, script = [], None
    for r in para["runs"]:
        mark = "^" if r.get("sup") else "_" if r.get("sub") else None
        if mark != script and script:
            out.append("}")
        if "tex" in r:
            out.append(f"${r['tex']}$")
        elif r.get("s"):
            out.append((mark + "{" if mark and mark != script else "") + r["s"])
        else:
            out.append(" ")
        script = mark if r.get("s") else None
    if script:
        out.append("}")
    return re.sub(r"\s+", " ", re.sub(VS, "", "".join(out))).strip()


def _labels(objs, out):
    for o in objs:
        out += [_runs(p) for p in o.get("paras", [])]
        _labels(o.get("children", []), out)
        for c in o.get("cells", []):
            _labels(c["children"], out)
    return [s for s in out if s]


def lines(objs):
    """a piece's objects as lines of text, top to bottom"""
    out = []
    for o in sorted(objs, key=lambda o: (round(o.get("y", 0)), o.get("x", 0))):
        t = o.get("t")
        if t == "text":
            out += [s for s in (_runs(p) for p in o["paras"]) if s]
        elif t == "group" and o.get("role") == "option":
            out.append(f"{o.get('key', '?')} " + " ".join(lines(o["children"])) if lines(o["children"]) else f"{o.get('key', '?')} [a drawing]")
        elif t == "group":
            labels = _labels(o["children"], [])
            out.append(f"[diagram: {'; '.join(labels)}]" if labels else "[diagram]")
        elif t == "table":
            rows = {}
            for c in o.get("cells", []):
                rows.setdefault(c["r"], []).append((c["c"], " ".join(_labels(c["children"], [])) or "–"))
            keys = o.get("rowkeys") or []
            for r in sorted(rows):
                key = keys[r] + " " if r < len(keys) and keys[r] else ""
                out.append("| " + key + " | ".join(text for _, text in sorted(rows[r])) + " |")
        elif t == "img":
            out.append("[picture]")
    return out


def tick_lines(piece):
    """lines() of a tick-box question (Higher Photography's), which prints no letters: each option under the letter the
    export's `ticks` give its box, a table's row by its key"""
    ticks, rest, options = piece["ticks"], [], {t["key"]: [] for t in piece["ticks"]}
    inside = lambda box, x, y: box[0] - 2 <= x <= box[0] + box[2] and box[1] - 2 <= y <= box[1] + box[3]
    at = lambda x, y: next((t["key"] for t in ticks if inside(t["box"], x, y)), None)
    for o in piece["objects"]:
        x, y = o.get("x", 0), o.get("y", 0)
        if o["t"] == "group" and any(inside(t["at"], x + 2, y + 2) for t in ticks):
            continue                                       # (the boxes themselves)
        if o["t"] == "table":
            tops = [y + sum(o["rows"][:r]) for r in range(len(o["rows"]))]
            rest.append({**o, "rowkeys": [at(ticks[0]["box"][0], top + h / 2) or "" for top, h in zip(tops, o["rows"])]})
        else:
            key = at(x, y)
            (options[key] if key else rest).append(o)
    lettered = any(any(o.get("rowkeys", [])) for o in rest)
    return lines(rest) + ([] if lettered else [f"{k} " + (" ".join(lines(on)) or "[a drawing]") for k, on in options.items()])


def units(e):
    """a question's marked parts: [(label, marks)]"""
    if e["type"] == "mcq" or not e["parts"]:
        return [("q", e["marks"])]
    return [(p["label"], p["marks"]) for p in e["parts"] if p["marks"]] or [("q", e["marks"])]   # (labelled items
                                                                  # with no marks of their own: old AH Mathematics 2009 Q13)


SUPP_TEXT = 6000     # characters of a supplementary sheet's words given with a question (a case study and its sources)


def supp_text(e):
    """the words of the supplementary sheets a question uses (Graphic Communication's, printed apart from the paper:
    the index's supplements), each under its heading, cut at SUPP_TEXT characters: what its layouts and drawings say"""
    import pymupdf
    paper = e["source"]["paper"]
    key = paper[:-len("_paper")]
    sheets = load_supplements(paper)
    folder, year = key.rsplit("_", 1)
    doc = pymupdf.open(os.path.join(COURSE_DIR, "papers", folder, f"{year}_supp.pdf"))
    out = []
    for sh in sheets:
        if sh["n"] in e.get("supp", []):
            words = " ".join(re.sub(r"\s+", " ", doc[p["page"]].get_text()) for p in sh["pages"])
            words = stamp_pattern().sub("", words).strip()
            out.append(f"[{sh['title']}: {words[:SUPP_TEXT]}{'…' if len(words) > SUPP_TEXT else ''}]")
    return out


def scheme_rows(q):
    """a question's marking frames in the order of its parts (site/js/core/scheme.js's: "q" first; the export's keys are
    sorted)"""
    order = ["q"] + [p["label"] for p in q.get("parts", [])]
    rank = lambda k: order.index(k) if k in order else len(order)
    return sorted(q.get("ms", {}).items(), key=lambda kv: (rank(kv[0]), kv[0]))


def context_unit(e):
    """the context a question is printed under (History's "Part A — The Wars of Independence, 1286–1328", the index's
    context: pipeline/index/questions.ts G15) and its unit by rule, the taxonomy's unit whose name shares most words or
    4-digit years with its part's and section's titles together (Higher Classical Studies' "Power and freedom" under
    Greece and under Rome; Higher History's "Britain, 1851–1951"; N5's "Pompeii" names one word, "The Roman World" the
    rest), a unit named as the part first (N5 Modern Studies' "Democracy in Scotland" under "Democracy in Scotland and
    the United Kingdom"), its part's title first where two tie, or (None, None) when no unit shares two tokens or a
    second unit also matches two context tokens outside the best's match without the part title settling it (AH Modern
    Studies' joint unit-and-research sections)"""
    key = re.sub(r"_paper$", "", e["source"]["paper"])
    entry = next((x for x in load_paper_index(key)["questions"] if x["part"] == e["part"] and x["q"] == e["q"]), {})
    ctx = entry.get("context") or {}
    words = lambda t: set(re.findall(r"[a-z]{3,}|\d{4}", (t or "").lower())) - {"the", "and", "from", "its", "historical"}
    part, section = words(ctx.get("part")), words(ctx.get("section"))
    both = part | section
    scored = []
    for code, name in taxonomy.load()["units"].items():
        u = words(name)
        matched = both & u
        scored.append(((part == u, len(matched), len(part & u)), matched, code))
    if not scored:
        return (None, None)
    best_score, best_matched, best_code = max(scored, key=lambda x: x[0])
    if best_score[1] < 2:
        return (None, None)
    if not best_score[0] and any(
        len(m) >= 2 and (m - best_matched) and best_score[2] <= s[2]
        for s, m, c in scored if c != best_code
    ):
        return (None, None)
    return (ctx.get("part") or ctx.get("section"), best_code)


def question_text(e, q):
    version = series(e["source"]["paper"])["name"]
    marked = dict(units(e))
    out = [f"{q['source']['label']} ({version}):{'multiple choice' if e['type'] == 'mcq' else 'written'}, "
           f"{e['marks']} mark{'s' if e['marks'] != 1 else ''}", "", "QUESTION"]
    title, unit = context_unit(e)
    if unit:                                              # (its context: its unit by rule, the maintainer's decision)
        out[1:1] = [f"Context: {title}. Its unit is {unit}: every part's topic is one of {unit}'s topics."]
    if e.get("supp"):                                     # (its supplementary sheets: what it refers to)
        out += ["SUPPLEMENTARY SHEETS (printed apart from the question, as drawings and layouts)"] + supp_text(e) + [""]
    for key in sorted(k for k in q["pieces"] if k.startswith("source:")):   # (the sources it names: History's)
        out += [f"SOURCE {key.split(':', 1)[1]}"] + lines(q["pieces"][key].get("objects", [])) + [""]
    stem = q["pieces"].get("stem", {})
    out += tick_lines(stem) if stem.get("ticks") else lines(stem.get("objects", []))
    for p in q.get("parts", []):
        head = printed(p["label"]) + (f" [{p['marks']} mark{'s' if p['marks'] != 1 else ''}]" if p.get("marks") else "")
        out.append(" ".join([head] + lines(q["pieces"].get(p["label"], {}).get("objects", []))))
    out += ["", "MARKING INSTRUCTIONS"]
    if e["type"] == "mcq":
        out.append(f"Answer: {q.get('answer')}")
    if q.get("ms_head"):                                  # (the scheme's column titles, as printed over it)
        out.append("Scheme columns: " + " ".join(lines(q["ms_head"]["objects"])))
    for key, piece in scheme_rows(q):
        text = " ".join(lines(piece.get("objects", [])))
        if text:
            marks = f" [{piece['marks']} mark{'s' if str(piece['marks']) != '1' else ''}]" if piece.get("marks") else ""
            out.append(("" if key == "q" else printed(key)) + marks + " " + text)
    out += ["", "Parts to label: " + ", ".join(f"{l} (printed {printed(l) if l != 'q' else 'the whole question'}, "
                                                f"{m} mark{'s' if m != 1 else ''})" for l, m in marked.items())]
    return "\n".join(out)


def current(qid):
    """a question's entry in its classification file (its labels as they stand), or None"""
    paper, part, q = re.match(r"(.+)_p(\d+)_q(\d+)$", qid).groups()
    path = os.path.join(CLASSIFICATION_DIR, paper + "_paper.json")
    return next((e for e in load_json(path, []) if e["part"] == int(part) and e["q"] == int(q)), None) if os.path.exists(path) else None


# ---------- challenging ----------

def reports_say():
    """{key: (challenging, doubt or "")}: what the reports say of each part they name (doubt: why it is not settled)"""
    found = load_json(os.path.join(COURSE_DIR, "course_reports.json"), {})
    prose = {k: v for k, v in load_json(os.path.join(COURSE_DIR, "reports", "prose.json"), {}).items()
             if not k.startswith("_")}
    stats = item_stats()
    out = {key: (v["pct"] < HARD_PCT, "") for key, v in stats.items()}    # (measured: before any report's words)
    for key in sorted((set(found) | set(prose)) - set(stats)):
        rs, doubt = found.get(key, []), []
        hard = reported_hard(rs) if rs else prose[key]
        if any(r.get("broad") for r in rs):
            doubt.append("a heading over several parts")
        if rs and sum(r["band"] in ("some", "a few") for r in rs) * 2 == len(rs):
            doubt.append("its years split")
        if rs and key in prose and prose[key] != hard:
            doubt.append("the prose report says otherwise")
        out[key] = (hard, "; ".join(doubt))
    return out


def challenging(args):
    """the challenging labels against the reports (reports_say), set or listed (module docstring)"""
    if "challenging" in UNLABELLED:
        sys.exit(f"{COURSE} leaves challenging out (course.json \"unlabelled\")")
    found = load_json(os.path.join(COURSE_DIR, "course_reports.json"), {})
    said = reports_say()
    stats = item_stats()
    decide = {k: v == "yes" for k, v in (x.rsplit("=", 1) for x in args.set or [])}
    keep = set(args.keep or [])
    if set(decide) - set(said) or keep - set(said):
        sys.exit(f"not a part the reports name: {sorted((set(decide) | keep) - set(said))}")
    files, agree, settled, doubtful, by_hand, changed = {}, 0, [], [], [], set()
    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        files[path] = json.load(open(path))
        for e in files[path]:
            for p in e["parts"]:
                key = f"{question_id(paper, e['part'], e['q'])}:{p['label']}"
                if key not in said or "challenging" not in p:
                    continue
                hard, doubt = said[key]
                if key in decide or key in keep:
                    p["challenging"] = decide.get(key, p["challenging"])
                    p["fixed"] = sorted(set(p.get("fixed", [])) | {"challenging"})
                    changed.add(path)
                    continue
                if p.get("kind") == "open":                 # (an open-ended question: challenging, always, by
                    continue                                 #  every course's guidance; most gain a mark)
                if p["challenging"] == hard:
                    agree += 1
                elif "challenging" in p.get("fixed", []) and not (args.stats and key in stats):
                    by_hand.append(key)                      # (--stats: a label set by hand from the reports' words
                                                             #  gives way to the measured statistics)
                elif doubt:
                    doubtful.append((key, p["challenging"], doubt))
                else:
                    settled.append((key, hard))
                    if args.apply:
                        p["challenging"] = hard
                        p["fixed"] = sorted(set(p.get("fixed", [])) | {"challenging"})
                        changed.add(path)
    for path in changed:
        save_json(path, files[path])
    n = agree + len(settled) + len(doubtful) + len(by_hand)
    word = lambda h: "challenging" if h else "not"
    print(f"challenging against the item statistics and the course reports: {agree}/{n} agree"
          + (f", {len(decide) + len(keep)} decided now" if decide or keep else ""))
    if settled:
        print(f"\n{'set' if args.apply else 'to set (--apply)'}: {len(settled)}, the statistics or the reports speaking of the part alone")
        for key, hard in settled:
            print(f"  {key}: {word(not hard)} -> {word(hard)}  [{_evidence(key, found)}]")
    if doubtful:
        print(f"\nto decide (--set KEY=yes|no, --keep KEY): {len(doubtful)}")
        for key, now, doubt in doubtful:
            print(f"  {key}: labelled {word(now)}; reports {word(said[key][0])} ({doubt})  [{_evidence(key, found)}]")
    if by_hand:
        print(f"\nlabelled by hand against them: {len(by_hand)} ({', '.join(by_hand[:8])}{', …' if len(by_hand) > 8 else ''})")


def _evidence(key, found):
    prose = load_json(os.path.join(COURSE_DIR, "reports", "prose.json"), {})
    stats = item_stats()
    out = [f"{stats[key]['pct']:g}% {stats[key]['year']}"] if key in stats else []
    out += [f"{r['band']} {r['year']}{' (heading over more)' if r.get('broad') else ''}" for r in found.get(key, [])]
    if key in prose:
        out.append(f"prose: {'challenging' if prose[key] else 'not'}")
    return ", ".join(out)


def main():
    ap = argparse.ArgumentParser()
    h = ap.add_subparsers(dest="cmd", required=True).add_parser("challenging")
    h.add_argument("--apply", action="store_true")
    h.add_argument("--stats", action="store_true", help="labels set by hand from the reports give way to the item statistics")
    h.add_argument("--set", nargs="*")
    h.add_argument("--keep", nargs="*")
    challenging(ap.parse_args())


if __name__ == "__main__":
    main()
