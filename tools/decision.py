"""Gemini Decision 2's labels for a sample of a course's questions, compared with the labels as they stand and with the
course reports (docs/courses/decision.md). The prompt is courses/<course>/decision.md; the sample, the answers and the
reports are in courses/<course>/classification/decision/.

  COURSE=<course> .venv/bin/python tools/decision.py sample [--per-paper N] [--old-off N] [--old-on N] [--seed S]
                                  the first sample: N questions of each paper the reports cover part by part, with
                                  report evidence for some part, and older questions off and on the course
  … decision.py sample --fresh N [--seed S]   N more of each such paper, not yet sampled, scored apart as fresh
  … decision.py add ID…           questions added to the first sample by hand
  … decision.py show ID           the request for one question, not sent: how many questions and a few of them
  … decision.py run NAME [--only ID…] [--per-minute T]   asks Decision 2 about each sampled question not yet answered,
                                  answers in NAME.json; one NAME is one prompt (its hash is kept with each answer)
  … decision.py report NAME       agreement with the current labels, challenging against the reports and statistics,
                                  results by confidence; every difference in NAME.md
"""
import argparse, hashlib, json, os, random, re, sys, time
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import COURSE, COURSE_DIR, CLASSIFICATION_DIR, CONFIG, load_json, save_json, catalogue, load_question
import classify, gemini

PROMPT = os.path.join(COURSE_DIR, "decision.md")
OUT = os.path.join(CLASSIFICATION_DIR, "decision")
SAMPLE = os.path.join(OUT, "sample.json")
UNLABELLED = set(CONFIG.get("unlabelled", []))
REPORTED = tuple(p + "_" for p in CONFIG.get("reports_by_part", []))    # ("modern_2022_", …): the report papers
MODEL = "gemini-decision-2"


# ---------- the sample ----------

def labelled():
    """{id: classification entry} of every labelled question the site lists"""
    out = {}
    for e in catalogue():
        cur = classify.current(e["id"])
        if cur and cur.get("parts") and all(p.get("topic") for p in cur["parts"]):
            out[e["id"]] = cur
    return out


def evidence():
    """{part key: challenging} where the statistics or the reports settle it: classify.reports_say, less the parts a
    report heading covers with others"""
    return {k: hard for k, (hard, doubt) in classify.reports_say().items() if "heading" not in doubt}


def sample(args):
    cur, ev = labelled(), evidence()
    have = load_json(SAMPLE, {"first": [], "fresh": []})
    taken = set(have["first"]) | set(have["fresh"])
    if not args.fresh and have["first"]:
        sys.exit(f"{SAMPLE} has a first sample: add to it (add), or take fresh questions (--fresh N)")
    pick, ids = random.Random(args.seed), []
    for paper in REPORTED:
        qs = sorted(q for q, e in cur.items() if q.startswith(paper) and q not in taken
                    and any(f"{q}:{p['label']}" in ev for p in e["parts"]))
        for part in sorted({re.search(r"_p\d+_", q).group() for q in qs}):
            these = [q for q in qs if part in q]
            ids += pick.sample(these, min(args.fresh or args.per_paper, len(these)))
    if not args.fresh:
        old = sorted(q for q in cur if not q.startswith(REPORTED))
        off = [q for q in old if cur[q].get("on_course") in ("no", "partial")]
        on = [q for q in old if cur[q].get("on_course") == "yes"]
        ids += pick.sample(off, min(args.old_off, len(off))) + pick.sample(on, min(args.old_on, len(on)))
    have["fresh" if args.fresh else "first"] += sorted(ids)
    os.makedirs(OUT, exist_ok=True)
    save_json(SAMPLE, have)
    print(f"{len(ids)} questions into {SAMPLE}")


def add(args):
    have, known = load_json(SAMPLE, {"first": [], "fresh": []}), labelled()
    bad = [q for q in args.ids if q not in known]
    if bad:
        sys.exit(f"not a labelled question: {' '.join(bad)}")
    have["first"] = sorted(set(have["first"]) | set(args.ids))
    os.makedirs(OUT, exist_ok=True)
    save_json(SAMPLE, have)


# ---------- the prompt ----------

def section(text, head):
    """a prompt section's body: from its capital heading to the next one"""
    m = re.search(rf"^{head}\n\n(.*?)(?=\n[A-Z][A-Z ,]+\n|\Z)", text, re.S | re.M)
    if not m:
        sys.exit(f"{PROMPT} has no {head} section")
    return m.group(1)


def vocabulary(prompt):
    """({topic: its TOPIC LIST line}, {kind: its line}, {relationship: its meaning in taxonomy.md}); a code the
    taxonomy doesn't have stops it"""
    topics = dict(re.findall(r"^- `(\w+\.\w+)`: (.*)$", section(prompt, "TOPIC LIST"), re.M))
    kinds = dict(re.findall(r"^- `(\w+)`: (.*)$", section(prompt, "KIND OF TASK"), re.M))
    known, kind_codes, codes = classify.vocabulary()
    bad = (set(topics) - set(known) - {"OFF.wording"}) | (set(kinds) - set(kind_codes))
    if bad:
        sys.exit(f"{PROMPT} has codes the taxonomy doesn't: {' '.join(sorted(bad))}")
    text = classify.section(open(os.path.join(COURSE_DIR, "taxonomy.md")).read(), "Relationships")
    meaning = dict(re.findall(r"`([^`]+)` \(((?:[^()]|\([^()]*\))*)\)", text))
    return topics, kinds, {c: meaning.get(c, "") for c in codes}


def questions(prompt, qid, cur):
    """the request's questions for one question, and {question key: (label, field, code)} for the yes-or-no ones"""
    topics, kinds, rels = vocabulary(prompt)
    main = {t: d for t, d in topics.items() if t != "OFF.wording"}
    e = next(x for x in catalogue() if x["id"] == qid)
    labels = [label for label, _ in classify.units(e)]
    now = {p["label"]: p for p in cur.get("parts", [])}
    qs, keys = {}, {}
    for n, label in enumerate(labels):
        p, where = f"p{n}", "the question" if label == "q" else f"part {classify.printed(label)}"
        qs[f"{p}_topic"] = {"type": "choice", "criteria": main,
                            "instructions": f"Which is the main topic of {where}, as TOPICS defines?"}
        for i, t in enumerate(topics):
            keys[f"{p}_t{i}"] = (label, "topics", t)
            qs[f"{p}_t{i}"] = {"type": "noul", "instructions":
                f"Does {where} need older wording's topic `OFF.wording`, as TOPICS defines older wording?" if t == "OFF.wording" else
                f"Does {where} need the topic `{t}` ({topics[t].split('. ')[0]}), as TOPICS defines: would a pupil "
                f"who has learned every other topic, but not this one, be unable to gain all its marks?"}
        qs[f"{p}_kind"] = {"type": "choice", "criteria": kinds,
                           "instructions": f"Which kind of task does {where} set, as KIND OF TASK defines?"}
        for i, (r, meaning) in enumerate(rels.items()):
            keys[f"{p}_r{i}"] = (label, "relationships", r)
            qs[f"{p}_r{i}"] = {"type": "noul", "instructions": f"Must the candidate use the relationship `{r}`"
                               + (f" ({meaning})" if meaning else "") + f" for the marks of {where}, as RELATIONSHIPS defines?"}
        for i, other in enumerate(labels[:n]):
            keys[f"{p}_d{i}"] = (label, "depends_on", other)
            qs[f"{p}_d{i}"] = {"type": "noul", "instructions":
                               f"Does {where} depend on part {classify.printed(other)}, as DEPENDS ON defines?"}
        given = now.get(label, {}).get("given")
        if given:
            needs = " and ".join(classify.printed(o) for o in now[label].get("depends_on", []))
            qs[f"{p}_given"] = {"type": "noul", "instructions":
                f"A paper that left out part {needs} would print this given in its place: \"{given}\" Does it state, "
                f"correctly and completely, every result {where} needs, as DEPENDS ON defines the given?"}
        for f, head in (("routine", "ROUTINE OR NON-ROUTINE"), ("challenging", "CHALLENGING")):
            if f not in UNLABELLED:
                qs[f"{p}_{f}"] = {"type": "noul", "instructions": f"Is {where} {f}, as {head} defines?"}
    return labels, qs, keys


def answer(labels, keys, a):
    """the answers as labels: each part's main topic first in its topics, every yes-or-no list sorted by probability
    with its probabilities kept, on_course from the parts' OFF topics"""
    out = {"parts": []}
    for n, label in enumerate(labels):
        p, part = f"p{n}", {"label": label}
        for f in ("topic", "kind"):
            part[f] = a[f"{p}_{f}"]["choice"]
            probs = sorted(a[f"{p}_{f}"]["probabilities"].items(), key=lambda x: -x[1])
            part[f + "_probs"] = {c: round(v, 2) for c, v in probs[:3]}
        for f in ("topics", "relationships", "depends_on"):
            probs = {c: round(a[k]["noul"], 2) for k, (l, ff, c) in keys.items() if l == label and ff == f}
            part[f] = [c for c, v in sorted(probs.items(), key=lambda x: -x[1]) if v >= 0.5]
            part[f + "_probs"] = {c: v for c, v in probs.items() if v >= 0.05}
        part["topics"] = [part["topic"], *(t for t in part["topics"] if t != part["topic"])]   # (the main topic always)
        for f in ("routine", "challenging", "given"):
            if f"{p}_{f}" in a:
                part[f + "_p"] = round(a[f"{p}_{f}"]["noul"], 2)
                if f != "given":
                    part[f] = part[f + "_p"] >= 0.5
        out["parts"].append(part)
    offs = [any(t.startswith("OFF.") for t in p["topics"]) for p in out["parts"]]
    out["on_course"] = "no" if all(offs) else "partial" if any(offs) else "yes"
    return out


def request(prompt, qid, cur):
    labels, qs, keys = questions(prompt, qid, cur)
    e = next(x for x in catalogue() if x["id"] == qid)
    text = classify.question_text(e, load_question(qid))
    return labels, keys, {"model": MODEL, "input": prompt + "\n" + text, "questions": qs}


def show(args):
    prompt = open(PROMPT).read()
    _, _, body = request(prompt, args.id, classify.current(args.id) or {})
    qs = body["questions"]
    print(f"{args.id}: {len(qs)} questions, {len(body['input'])} characters of input",
          dict(Counter(k.split("_", 1)[1].rstrip("0123456789") for k in qs)))
    for k in list(qs)[:3] + [k for k in qs if k.endswith(("_given", "_challenging"))][:2]:
        print(" ", k, json.dumps(qs[k], ensure_ascii=False)[:300])


def prompt_hash(text):
    return hashlib.sha256(text.encode()).hexdigest()[:12]


def run(args):
    prompt = open(PROMPT).read()
    vocabulary(prompt)
    path, h = os.path.join(OUT, f"{args.name}.json"), prompt_hash(prompt)
    got = load_json(path, {})
    other = {r.get("prompt") for r in got.values()} - {h}
    if other:
        sys.exit(f"{path} was asked with another prompt ({' '.join(sorted(map(str, other)))}): give the new prompt a new name")
    have = load_json(SAMPLE, {"first": [], "fresh": []})
    todo = [q for q in have["first"] + have["fresh"] if q not in got and (not args.only or q in args.only)]
    print(f"{COURSE} {args.name}: {len(todo)} to ask, {len(got)} done", flush=True)
    for qid in todo:
        start = time.time()
        labels, keys, body = request(prompt, qid, classify.current(qid) or {})
        r = gemini.post("decisions", body)
        got[qid] = {"answer": answer(labels, keys, r["answers"]), "usage": r.get("usage"),
                    "seconds": round(time.time() - start, 1), "prompt": h}
        save_json(path, got)
        used = (r.get("usage") or {}).get("total_input_tokens", args.per_minute)
        print(f"  {qid} {time.time() - start:.0f}s, {used} tokens", flush=True)
        time.sleep(max(0, start + used / args.per_minute * 60 + 1 - time.time()))    # (under the per-minute limit)


# ---------- the report ----------

def conf(p):
    return max(p, 1 - p)


def report(args):
    got = load_json(os.path.join(OUT, f"{args.name}.json"), {})
    if not got:
        sys.exit(f"no answers in {args.name}.json")
    fresh = set(load_json(SAMPLE, {}).get("fresh", []))
    ev, raw = evidence(), load_json(os.path.join(CLASSIFICATION_DIR, "runs.json"), {"parts": {}})["parts"]
    agree, wrong, rows, multi, wording = Counter(), [], [], [], []
    ch = {}
    lines = [f"# {CONFIG['name']}, Decision 2, {args.name}", ""]
    for qid, rec in sorted(got.items()):
        e, a = classify.current(qid), rec["answer"]
        theirs, diffs = {p["label"]: p for p in a["parts"]}, []
        agree["on_course", a["on_course"] == e.get("on_course")] += 1
        if a["on_course"] != e.get("on_course"):
            diffs.append(f"- on_course: now `{e.get('on_course')}`, decision `{a['on_course']}`")
        for p in e["parts"]:
            q, key = theirs[p["label"]], f"{qid}:{p['label']}"
            for f in ("topic", "kind"):
                agree[f, q[f] == p.get(f)] += 1
                if q[f] != p.get(f):
                    wrong.append((f, q[f + "_probs"][q[f]]))
                    diffs.append(f"- {p['label']} {f}: now `{p.get(f)}`, decision `{q[f]}` "
                                 f"({', '.join(f'{k} {v:.2f}' for k, v in q[f + '_probs'].items())})")
            if "topics" not in q:                           # (an answer of the old form: one topic and its skills)
                q = {**q, "topics": [q["topic"], *q.get("skills", [])],
                     "topics_probs": {**q.get("skills_probs", {}), q["topic"]: q["topic_probs"][q["topic"]]}}
            now, mine = {p.get("topic"), *p.get("skills", [])} - {None}, set(q["topics"]) - {"OFF.wording"}
            agree["topics", now == mine] += 1
            for c in sorted(now ^ mine):
                v = q["topics_probs"].get(c, 0)
                wrong.append(("topics", conf(v)))
                diffs.append(f"- {p['label']} topics: `{c}` now {'in' if c in now else 'out'}, decision {v:.2f}")
            if len(mine) > 1:
                multi.append((key, {t: q["topics_probs"].get(t, 0) for t in q["topics"]}))
            if q["topics_probs"].get("OFF.wording", 0) >= 0.15:
                wording.append((key, q["topics_probs"]["OFF.wording"]))
            for f in ("relationships", "depends_on"):
                odd = sorted(set(p.get(f, [])) ^ set(q[f]))
                agree[f, not odd] += 1
                for c in odd:
                    v = q[f + "_probs"].get(c, 0)
                    wrong.append((f, conf(v)))
                    diffs.append(f"- {p['label']} {f}: `{c}` now {'in' if c in p.get(f, []) else 'out'}, decision {v:.2f}")
            if "given_p" in q:
                agree["given", q["given_p"] >= 0.5] += 1
                if q["given_p"] < 0.85:
                    diffs.append(f"- {p['label']} given {q['given_p']:.2f}: {p['given']}")
            elif q["depends_on"] and not p.get("given"):
                diffs.append(f"- {p['label']} depends on {q['depends_on']} but has no given")
            if "routine" in q and p.get("routine") is not None:
                agree["routine", q["routine"] == p["routine"]] += 1
                if q["routine"] != p["routine"]:
                    wrong.append(("routine", conf(q["routine_p"])))
                    diffs.append(f"- {p['label']} routine: now `{p['routine']}`, decision {q['routine_p']:.2f}")
            if "challenging" in q and key in ev:
                hard, group = ev[key], "fresh" if qid in fresh else "first sample"
                for who, v in (("Decision 2", q["challenging"]), ("current labels", p.get("challenging")),
                               ("earlier model", raw.get(key, {}).get("challenging"))):
                    ch.setdefault(who, Counter())[v == hard] += 1
                    ch.setdefault(f"{who}, {group}", Counter())[v == hard] += 1
                rows.append((q["challenging_p"], hard, key, qid in fresh, p.get("kind")))
        if diffs:
            lines += [f"**{qid}**", *diffs, ""]
    if rows:
        lines += ["## Challenging against the reports and statistics", "",
                  "| Decision 2 | Evidence | Part | Kind |", "|---|---|---|---|"]
        for pc, hard, key, new, kind in sorted(rows, key=lambda r: -abs(r[0] - r[1])):
            lines.append(f"| {pc:.2f}{'' if (pc >= 0.5) == hard else ' ✗'} | {'yes' if hard else 'no'} | "
                         f"{key}{' (fresh)' if new else ''} | {kind} |")
    if multi:
        lines += ["", "## Parts with two or more topics", ""]
        lines += [f"- {k}: " + ", ".join(f"`{t}` {v:.2f}" for t, v in ts.items()) for k, ts in multi]
    if wording:
        lines += ["", "## Older wording at 0.15 or more", ""] + [f"- {k}: {w:.2f}" for k, w in wording]
    out = os.path.join(OUT, f"{args.name}.md")
    with open(out, "w") as fh:
        fh.write("\n".join(lines) + "\n")

    print(f"{len(got)} questions. Agreement with the current labels:")
    for f in ("on_course", "topic", "topics", "kind", "relationships", "depends_on", "given", "routine"):
        if agree[f, True] + agree[f, False]:
            print(f"  {f:14} {agree[f, True]}/{agree[f, True] + agree[f, False]}")
    print(f"parts with two or more topics: {len(multi)}; older wording at 0.15 or more: {len(wording)}")
    if rows:
        print("challenging against the reports and statistics:")
        for who, c in sorted(ch.items()):
            print(f"  {who:30} {c[True]}/{c[True] + c[False]}")
        print("Decision 2's challenging by its confidence:")
        for lo, hi in ((0.9, 1.01), (0.8, 0.9), (0.7, 0.8), (0.5, 0.7)):
            band = [r for r in rows if lo <= conf(r[0]) < hi]
            print(f"  {lo:.1f}–{min(hi, 1):.1f}: {sum((r[0] >= 0.5) == r[1] for r in band)}/{len(band)} right")
    print("differences from the current labels (at 0.85 or more):")
    for f in ("topic", "topics", "kind", "relationships", "depends_on", "routine"):
        cs = [c for g, c in wrong if g == f]
        if cs:
            print(f"  {f:14} {len(cs):3} ({sum(c >= 0.85 for c in cs)})")
    tokens = [r["usage"]["total_input_tokens"] for r in got.values() if r.get("usage")]
    if tokens:
        print(f"input tokens a question: {sum(tokens) / len(tokens):.0f}")
    print(out)


def main():
    if not COURSE:
        sys.exit("set COURSE=<course>")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sample")
    s.add_argument("--per-paper", type=int, default=4)
    s.add_argument("--old-off", type=int, default=8)
    s.add_argument("--old-on", type=int, default=7)
    s.add_argument("--fresh", type=int, default=0)
    s.add_argument("--seed", type=int, default=2)
    s = sub.add_parser("add")
    s.add_argument("ids", nargs="+")
    s = sub.add_parser("show")
    s.add_argument("id")
    s = sub.add_parser("run")
    s.add_argument("name")
    s.add_argument("--only", nargs="*")
    s.add_argument("--per-minute", type=int, default=50000, help="input tokens a minute (the free tier's)")
    s = sub.add_parser("report")
    s.add_argument("name")
    args = ap.parse_args()
    {"sample": sample, "add": add, "show": show, "run": run, "report": report}[args.cmd](args)


if __name__ == "__main__":
    main()
