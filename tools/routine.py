"""Routine or non-routine: a model reads each question with its marking instructions and labels every marked part
(courses/<course>/taxonomy.md, "Routine or non-routine", is the definition it is given). Paid: run only with the
maintainer's go-ahead, reruns included.

  python tools/routine.py run [ids…] [--papers P…] [--text] [--dry] [--force] [--wait S]
                                  one Message Batches request per question (half price), the answers kept; each
                                  question is sent as an image of it and its text (--text: its text alone, a run to
                                  compare with); --dry shows the first request and the size of the run, calling nothing
  python tools/routine.py collect BATCH   the answers of a batch submitted before (when run stopped waiting)
  python tools/routine.py report [--papers P…]   what the answers say: each paper's share of non-routine marks, the
                                  parts the course reports say were meant to be demanding (or not), the unsure ones
  python tools/routine.py compare [BATCH BATCH]   two runs' answers side by side (the last two runs by default)

Answers: courses/<course>/routine_model.json {"parts": {"<id>:<label>": {routine, sure, why}}, "runs": [{batch,
when, model, effort, variant, questions, usage, answers}]} (in git: paid for); "parts" holds the answers of runs with
images, a --text run's stay in its record. The maintainer's verdicts on them: courses/<course>/review.json "routine"
(tools/devsite/review/routine.html). A multiple-choice question, or a written one not split into parts, is one part
labelled "q".
The questions are read from the site's dataset (site/data/<course>/q/), so run tools/export_site.py first.
"""
import argparse, base64, json, os, re, sys, time, urllib.error, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import COURSE, COURSE_DIR, ROOT, SITE_DIR, series_of, load_json, save_json
import taxonomy

MODEL = os.environ.get("ROUTINE_MODEL", "claude-opus-5-5")
EFFORT = "medium"
STORE = os.path.join(COURSE_DIR, "routine_model.json")
DATA = os.path.join(SITE_DIR, "data", COURSE)
API = "https://api.anthropic.com/v1/messages"
MAX_PX = 1800                                          # (an image taller is scaled down to it)

# What the course reports (Qualifications Scotland) say a part was meant to be: a check on the answers, never shown to
# the model. Non-routine: "intended to be demanding", "intended to be a grade A mark", "the unfamiliar relationship",
# the open-ended questions; routine: the C-grade boundary adjusted for it.
STATED = {
    "modern_2015_p1_q20:q": False,       # 2015: "using an unfamiliar equation"
    "modern_2019_p1_q7:q": False,        # 2019: "given the unfamiliar relationship"
    "modern_2019_p2_q4:d": False,        # 2019: "intended to be a demanding question"
    "modern_2022_p1_q5:q": False,        # 2022: "intended to be a grade A mark"
    "modern_2022_p1_q16:q": False,
    "modern_2022_p1_q22:q": False,
    "modern_2022_p1_q25:q": False,       # 2022: "the unfamiliar relationship"
    "modern_2022_p2_q7:c": False,        # 2022: "intended to be a grade A question"
    "modern_2023_p1_q25:q": False,       # 2023: "the unfamiliar relationship"
    "modern_2024_p2_q1:a.iii": False,    # 2024: "intended to be demanding"
    "modern_2024_p2_q3:q": False,        # 2024: the open-ended questions "are intended to be demanding"
    "modern_2024_p2_q7:q": False,
    "modern_2024_p2_q5:b": False,        # 2024: "intended to be a demanding question"
    "modern_2024_p2_q5:c.i": False,
    "modern_2024_p2_q14:b": False,
    "modern_2025_p2_q3:q": False,        # 2025: the open-ended questions "are intended to be demanding"
    "modern_2025_p2_q13:q": False,
    "modern_2024_p2_q2:a.i": True,       # 2024: "an adjustment was made to the C-grade boundary"
}

SCHEMA = {"type": "object", "additionalProperties": False, "required": ["parts"], "properties": {"parts": {
    "type": "array", "items": {"type": "object", "additionalProperties": False, "required": ["label", "routine", "sure", "why"],
                               "properties": {"label": {"type": "string"}, "routine": {"type": "boolean"},
                                              "sure": {"type": "boolean"}, "why": {"type": "string"}}}}}}


def definition():
    """taxonomy.md's section "Routine or non-routine", as the model is given it"""
    text = open(os.path.join(COURSE_DIR, "taxonomy.md")).read()
    m = re.search(r"^## Routine or non-routine.*?\n(.*?)(?=^## )", text, re.S | re.M)
    return m.group(1).strip()


def system(images=True):
    given = ("an image of it as its paper prints it (the diagrams, graphs and tables as a candidate sees them), then "
             "its text" if images else "its text as its paper prints it")
    return f"""You label the parts of SQA Higher Physics exam questions (now set by Qualifications Scotland) as routine or \
non-routine, for a question bank that teachers use to build papers and pupils use to practise. Teachers choose \
routine questions for practising the course's standard tasks and non-routine ones for problem solving, so each \
label must say what the task asks of a candidate, as an experienced Higher Physics teacher who knows the course \
and its past papers would judge it.

The definition the bank uses:

{definition()}

You are given one question: {given}: the stem, then each part with its label and marks; formulas are LaTeX between $ signs, \
a diagram is shown by its labels in [brackets], a table row by row, and multiple-choice options by their letters. \
Its marking instructions follow, part by part: the expected answer, the working that earns each mark and what else \
is accepted. Read them to see what the task really requires (which relationships, how many steps, what \
reasoning), not to judge how hard candidates find it. The question's paper and course version are given at the top.

How to judge a part:
- Work out what a candidate actually has to do for its marks, using the marking instructions.
- Ask whether that task, in this situation, is one the course teaches and its papers set again and again \
(routine), or whether the candidate has to work out an approach the course has not drilled (non-routine).
- A familiar topic does not make a task routine, and a long or fiddly calculation does not make it non-routine.
- Judge each marked part given what the parts before it have set up; a later part can be routine when an \
earlier one was not, and the other way round.

Answer with one entry for every part listed under "Parts to label", using exactly those labels:
- routine: true or false;
- sure: false when an experienced teacher could reasonably call it either way, otherwise true;
- why: one plain sentence of at most 25 words naming what makes it routine or non-routine here (the situation, \
the method, the reasoning), not a summary of the topic."""


# ---------- the question as plain text ----------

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
    return re.sub(r"\s+", " ", "".join(out)).strip()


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


COLUMN = {"response": "expected response", "marks": "marks", "guidance": "additional guidance"}


def scheme_row(row):
    """a marking row's columns, each read top to bottom (a column's objects are those starting within it)"""
    objs, edges, x = row.get("body", {}).get("objects", []), [], 0.0
    for c in row.get("cols") or [{"role": "response", "w": 1e9}]:
        edges.append((x, x + c["w"], c["role"]))
        x += c["w"]
    out = []
    for x0, x1, role in edges:
        text = " ".join(lines([o for o in objs if x0 - 1 <= o.get("x", 0) < x1 - 1]))
        if text:
            out.append(f"{COLUMN.get(role, role)}: {text}")
    return " / ".join(out)


def units(e):
    """a question's marked parts: [(label, marks)]"""
    if e["type"] == "mcq" or not e["parts"]:
        return [("q", e["marks"])]
    return [(p["label"], p["marks"]) for p in e["parts"] if p["marks"]]


def question_text(e, q):
    series = taxonomy.SERIES[series_of(e["source"]["paper"])]
    marked = dict(units(e))
    out = [f"{q['source']['label']} ({series}): {'multiple choice' if e['type'] == 'mcq' else 'written'}, "
           f"{e['marks']} mark{'s' if e['marks'] != 1 else ''}", "", "QUESTION"]
    out += lines(q["pieces"].get("stem", {}).get("objects", []))
    for p in q.get("parts", []):
        head = printed(p["label"]) + (f" [{p['marks']} mark{'s' if p['marks'] != 1 else ''}]" if p.get("marks") else "")
        out.append(" ".join([head] + lines(q["pieces"].get(p["label"], {}).get("objects", []))))
    out += ["", "MARKING INSTRUCTIONS"]
    if e["type"] == "mcq":
        out.append(f"Answer: {q.get('answer')}")
    for key, piece in q.get("ms", {}).items():
        row = piece.get("row", {})
        text = scheme_row(row)
        if text:
            marks = f" [{row['marks']} mark{'s' if str(row['marks']) != '1' else ''}]" if row.get("marks") else ""
            out.append(("" if key == "q" else printed(key)) + marks + " " + text)
    out += ["", "Parts to label: " + ", ".join(f"{l} (printed {printed(l) if l != 'q' else 'the whole question'}, "
                                                f"{m} mark{'s' if m != 1 else ''})" for l, m in marked.items())]
    return "\n".join(out)


# ---------- the run ----------

def _key():
    with open(os.path.join(ROOT, ".env")) as fh:
        for line in fh:
            if line.startswith("ANTHROPIC_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise RuntimeError("no ANTHROPIC_API_KEY in .env")


def _http(url, body=None, raw=False):
    req = urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(),
                                 method="GET" if body is None else "POST",
                                 headers={"x-api-key": _key(), "anthropic-version": "2023-06-01", "content-type": "application/json"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                data = r.read()
            return data if raw else json.loads(data)
        except urllib.error.HTTPError as ex:
            if ex.code in (429, 500, 502, 503, 529) and attempt < 4:
                time.sleep(10 * (attempt + 1)); continue
            raise RuntimeError(f"API error {ex.code}: {ex.read()[:400]!r}")
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            if attempt < 4:
                time.sleep(10 * (attempt + 1)); continue
            raise


def image(qid):
    """the question's paper side as printed (the review's crop), at 1.5 px per pt and at most MAX_PX tall: PNG bytes"""
    from converter.review import question_png
    pix = pymupdf.Pixmap(question_png(qid, "paper", scale=2)[0])
    f = min(0.75, MAX_PX / pix.height)
    return pymupdf.Pixmap(pix, int(pix.width * f), int(pix.height * f), None).tobytes("png")


def request(qid, text, images=True):
    picture = [{"type": "image", "source": {"type": "base64", "media_type": "image/png",
                                            "data": base64.b64encode(image(qid)).decode()}}] if images else []
    return {"custom_id": qid, "params": {
        "model": MODEL, "max_tokens": 16000, "output_config": {"effort": EFFORT, "format": {"type": "json_schema", "schema": SCHEMA}},
        "system": [{"type": "text", "text": system(images), "cache_control": {"type": "ephemeral"}}],
        "messages": [{"role": "user", "content": picture + [{"type": "text", "text": text}]}]}}


def _text(req):
    return req["params"]["messages"][0]["content"][-1]["text"]


def store():
    return load_json(STORE, {"parts": {}, "runs": []})


def chosen(args, index):
    ids = set(args.ids)
    for paper in args.papers or []:
        ids |= {e["id"] for e in index if e["source"]["paper"] == paper} or sys.exit(f"no paper {paper}")
    unknown = ids - {e["id"] for e in index}
    if unknown:
        sys.exit(f"not in the dataset: {sorted(unknown)}")
    return [e for e in index if e["id"] in ids]


def run(args):
    index = json.load(open(os.path.join(DATA, "index.json")))
    st = store()
    images = not args.text                                # (a text run is a comparison: every question it is given)
    todo = [e for e in chosen(args, index)
            if args.force or args.text or any(f"{e['id']}:{l}" not in st["parts"] for l, _ in units(e))]
    reqs = [request(e["id"], question_text(e, json.load(open(os.path.join(DATA, "q", f"{e['id']}.json")))), images)
            for e in todo]
    n = sum(len(units(e)) for e in todo)
    chars = sum(len(_text(r)) for r in reqs)
    pixels = 0
    for r in reqs:
        for c in r["params"]["messages"][0]["content"]:
            if c["type"] == "image":
                pix = pymupdf.Pixmap(base64.b64decode(c["source"]["data"]))
                pixels += pix.width * pix.height
    print(f"{len(reqs)} questions, {n} parts; text ~{chars / 3.5:.0f} tokens, images ~{pixels / 750:.0f} tokens, the "
          f"instructions ~{len(system(images)) / 3.5:.0f} tokens each (cached)")
    if args.dry or not reqs:
        if reqs:
            print("\n----- system -----\n" + system(images) + "\n\n----- first question -----\n" + _text(reqs[0]))
        return
    batch = _http(API + "/batches", {"requests": reqs})
    st = store()                                          # (another run may have saved while the images were made)
    st["runs"].append({"batch": batch["id"], "when": time.strftime("%Y-%m-%d %H:%M"), "model": MODEL, "effort": EFFORT,
                       "variant": "images" if images else "text", "questions": [e["id"] for e in todo]})
    save_json(STORE, st)
    print(f"batch {batch['id']} submitted")
    collect(batch["id"], args.wait)


def collect(batch_id, wait=3600):
    t0 = time.time()
    while True:
        b = _http(f"{API}/batches/{batch_id}")
        if b["processing_status"] == "ended":
            break
        if time.time() - t0 > wait:
            sys.exit(f"still {b['processing_status']} ({b['request_counts']}): python tools/routine.py collect {batch_id}")
        time.sleep(30)
    index = {e["id"]: e for e in json.load(open(os.path.join(DATA, "index.json")))}
    usage, problems, got = {}, [], {}
    for line in _http(b["results_url"], raw=True).decode().splitlines():
        r = json.loads(line)
        qid, res = r["custom_id"], r["result"]
        if res["type"] != "succeeded":
            problems.append(f"{qid}: {res['type']} {json.dumps(res.get('error', ''))[:200]}")
            continue
        msg = res["message"]
        for k, v in msg.get("usage", {}).items():
            if isinstance(v, int):
                usage[k] = usage.get(k, 0) + v
        text = "".join(c.get("text", "") for c in msg["content"] if c["type"] == "text")
        try:
            answers = {a["label"]: a for a in json.loads(text)["parts"]}
        except (ValueError, KeyError) as ex:
            problems.append(f"{qid}: unreadable answer ({ex}): {text[:200]}"); continue
        want = [l for l, _ in units(index[qid])]
        if set(answers) != set(want):
            problems.append(f"{qid}: labels {sorted(answers)} for {want}")
        for l in want:
            if l in answers:
                a = answers[l]
                got[f"{qid}:{l}"] = {"routine": a["routine"], "sure": a["sure"], "why": a["why"].strip()}
    st = store()
    run_ = next((x for x in st["runs"] if x["batch"] == batch_id), {})
    run_.update({"usage": usage, "answers": dict(sorted(got.items()))})
    if run_.get("variant", "images") == "images":
        st["parts"] = dict(sorted({**st["parts"], **got}.items()))
    save_json(STORE, st)
    print(f"{len(got)} parts answered; usage {usage} (~${cost(usage):.2f} at batch prices)")
    for p in problems:
        print("  " + p)


def cost(usage):
    """dollars at Opus 5.5's batch prices (half the standard $4 in, $20 out per million tokens)"""
    return (usage.get("input_tokens", 0) * 2 + usage.get("cache_creation_input_tokens", 0) * 2.5
            + usage.get("cache_read_input_tokens", 0) * 0.1 + usage.get("output_tokens", 0) * 10) / 1e6


# ---------- what the answers say ----------

def report(args):
    index = json.load(open(os.path.join(DATA, "index.json")))
    st = store()["parts"]
    papers = args.papers or sorted({e["source"]["paper"] for e in index if any(f"{e['id']}:{l}" in st for l, _ in units(e))})
    for paper in papers:
        es = [e for e in index if e["source"]["paper"] == paper]
        done = [(e, l, m) for e in es for l, m in units(e) if f"{e['id']}:{l}" in st]
        if not done:
            continue
        total = sum(m for _, _, m in done)
        non = sum(m for e, l, m in done if not st[f"{e['id']}:{l}"]["routine"])
        whole = len(done) == sum(len(units(e)) for e in es)
        unsure = sum(1 for e, l, _ in done if not st[e["id"] + ":" + l]["sure"])
        print(f"{paper}: {len(done)} parts{'' if whole else ' (not the whole paper)'}, {non}/{total} marks non-routine "
              f"({non / total:.0%}); {unsure} unsure")
    said = [(k, v, st[k]) for k, v in STATED.items() if k in st]
    agree = sum(1 for _, v, a in said if a["routine"] == v)
    print(f"\nthe course reports' statements: {agree}/{len(said)} agree")
    for k, v, a in said:
        if a["routine"] != v:
            print(f"  {k}: report says {'routine' if v else 'non-routine'}; answer {'routine' if a['routine'] else 'non-routine'}"
                  f"{'' if a['sure'] else ' (unsure)'}: {a['why']}")


def shares(answers, index):
    """{paper: (non-routine marks, marks)} over the papers a run answered whole"""
    out = {}
    for paper in sorted({e["source"]["paper"] for e in index}):
        us = [(f"{e['id']}:{l}", m) for e in index if e["source"]["paper"] == paper for l, m in units(e)]
        if all(k in answers for k, _ in us):
            out[paper] = (sum(m for k, m in us if not answers[k]["routine"]), sum(m for _, m in us))
    return out


def compare(args):
    """two runs' answers side by side: how often they agree, each one's paper shares, the course reports' statements
    and cost, then every part they label differently with both reasons"""
    index = json.load(open(os.path.join(DATA, "index.json")))
    runs = {r["batch"]: r for r in store()["runs"] if r.get("answers")}
    a, b = [runs[x] for x in args.batches] if args.batches else list(runs.values())[-2:]
    name = lambda r: f"{r.get('variant', 'images')} ({r['batch'][-6:]})"
    both = sorted(set(a["answers"]) & set(b["answers"]))
    same = [k for k in both if a["answers"][k]["routine"] == b["answers"][k]["routine"]]
    mcq = {e["id"] for e in index if e["type"] == "mcq"}
    print(f"{name(a)} and {name(b)}: {len(same)}/{len(both)} parts labelled alike "
          f"(multiple choice {sum(1 for k in same if k.split(':')[0] in mcq)}/{sum(1 for k in both if k.split(':')[0] in mcq)})")
    for r in (a, b):
        ans = r["answers"]
        said = [k for k in STATED if k in ans]
        sh = ", ".join(f"{p} {n}/{t} ({n / t:.0%})" for p, (n, t) in shares(ans, index).items())
        print(f"  {name(r)}: non-routine marks {sh}; reports' statements {sum(1 for k in said if ans[k]['routine'] == STATED[k])}"
              f"/{len(said)}; unsure {sum(1 for v in ans.values() if not v['sure'])}; ~${cost(r.get('usage', {})):.2f} "
              f"(output {r.get('usage', {}).get('output_tokens', 0)} tokens)")
    print()
    for k in both:
        x, y = a["answers"][k], b["answers"][k]
        if x["routine"] != y["routine"]:
            mark = lambda v: ("routine" if v["routine"] else "NON-ROUTINE") + ("" if v["sure"] else " (unsure)")
            stated = f"  [report: {'routine' if STATED[k] else 'non-routine'}]" if k in STATED else ""
            print(f"{k}{stated}\n  {name(a)}: {mark(x)}: {x['why']}\n  {name(b)}: {mark(y)}: {y['why']}")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("ids", nargs="*")
    r.add_argument("--papers", nargs="*")
    r.add_argument("--dry", action="store_true")
    r.add_argument("--text", action="store_true")
    r.add_argument("--force", action="store_true")
    r.add_argument("--wait", type=int, default=3600)
    c = sub.add_parser("collect")
    c.add_argument("batch")
    c.add_argument("--wait", type=int, default=3600)
    p = sub.add_parser("report")
    p.add_argument("--papers", nargs="*")
    m = sub.add_parser("compare")
    m.add_argument("batches", nargs="*")
    args = ap.parse_args()
    if args.cmd == "run":
        run(args)
    elif args.cmd == "collect":
        collect(args.batch, args.wait)
    elif args.cmd == "compare":
        compare(args)
    else:
        report(args)


if __name__ == "__main__":
    main()
