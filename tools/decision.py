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
MOST_ASKED = 1000      # questions in one request: the API refuses more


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


def questions(prompt, qid, cur, tag="", rels=True):
    """the request's questions for one question, and {question key: (label, field, code)} for the yes-or-no ones; tag
    names the question within a batch ("q3_", asked of as "question 3"), rels False asks for no relationships"""
    topics, kinds, codes = vocabulary(prompt)
    names = {t: d.split(". ")[0] for t, d in topics.items() if t != "OFF.wording"}
    e = next(x for x in catalogue() if x["id"] == qid)
    labels = [label for label, _ in classify.units(e)]
    now = {p["label"]: p for p in cur.get("parts", [])}
    whole = f"question {tag[1:-1]}" if tag else "the question"
    qs, keys = {}, {}
    for n, label in enumerate(labels):
        p = f"{tag}p{n}"
        where = whole if label == "q" else f"{whole + ', ' if tag else ''}part {classify.printed(label)}"
        qs[f"{p}_topic"] = {"type": "choice", "criteria": names,
                            "instructions": f"Which is the main topic of {where}, as TOPICS and TOPIC LIST define?"}
        for i, t in enumerate(topics):
            keys[f"{p}_t{i}"] = (label, "topics", t)
            qs[f"{p}_t{i}"] = {"type": "noul", "instructions": f"Does {where} need `{t}`, as TOPICS defines?"}
        qs[f"{p}_kind"] = {"type": "choice", "criteria": kinds,
                           "instructions": f"Which kind of task does {where} set, as KIND OF TASK defines?"}
        for i, (r, meaning) in enumerate(codes.items() if rels else ()):
            keys[f"{p}_r{i}"] = (label, "relationships", r)
            qs[f"{p}_r{i}"] = {"type": "noul", "instructions": f"Does {where} use `{r}`"
                               + (f" ({meaning})" if meaning else "") + ", as RELATIONSHIPS defines?"}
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


def answer(labels, keys, a, tag=""):
    """the answers as labels: each part's main topic first in its topics, every yes-or-no list sorted by probability
    with its probabilities kept, on_course from the parts' OFF topics"""
    out = {"parts": []}
    for n, label in enumerate(labels):
        p, part = f"{tag}p{n}", {"label": label}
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


def request(prompt, qids, rels=True):
    """one request for several questions: the prompt, then each question under its own heading; [(qid, tag, labels,
    keys)] to read the answers back"""
    asks, texts, qs = [], [], {}
    for j, qid in enumerate(qids, 1):
        tag = f"q{j}_" if len(qids) > 1 else ""
        labels, these, keys = questions(prompt, qid, classify.current(qid) or {}, tag, rels)
        e = next(x for x in catalogue() if x["id"] == qid)
        text = classify.question_text(e, load_question(qid))
        texts.append(f"QUESTION {j} OF {len(qids)}\n\n{text}" if tag else text)
        qs.update(these)
        asks.append((qid, tag, labels, keys))
    lead = "" if len(qids) == 1 else (f"\nThere are {len(qids)} questions below, each under its own heading "
                                      f"\"QUESTION n OF {len(qids)}\". Each question you're asked names the question "
                                      "it's about. Judge each question on its own.\n")
    return asks, {"model": MODEL, "input": prompt + lead + "\n" + "\n\n".join(texts), "questions": qs}


def show(args):
    _, body = request(open(args.prompt or PROMPT).read(), args.ids, not args.no_relationships)
    qs = body["questions"]
    print(f"{' '.join(args.ids)}: {len(qs)} questions, {len(body['input'])} characters of input, "
          f"{sum(len(json.dumps(q, ensure_ascii=False)) for q in qs.values())} of questions",
          dict(Counter(re.sub(r"^(q\d+_)?p\d+_", "", k).rstrip("0123456789") for k in qs)))
    for k in list(qs)[:3] + [k for k in qs if k.endswith(("_given", "_challenging"))][:2]:
        print(" ", k, json.dumps(qs[k], ensure_ascii=False)[:300])


def prompt_hash(text):
    return hashlib.sha256(text.encode()).hexdigest()[:12]


def run(args):
    prompt = open(args.prompt or PROMPT).read()
    vocabulary(prompt)
    path = os.path.join(OUT, f"{args.name}.json")
    asked = {"prompt": prompt_hash(prompt), "batch": args.batch, "relationships": not args.no_relationships}
    got = load_json(path, {})
    other = {json.dumps({k: r.get(k) for k in asked}) for r in got.values()} - {json.dumps(asked)}
    if other:
        sys.exit(f"{path} was asked another way ({' '.join(sorted(other))}): give this run a new name")
    have = load_json(SAMPLE, {"first": [], "fresh": []})
    todo = [q for q in have["first"] + have["fresh"] if q not in got and (not args.only or q in args.only)]
    batches = []
    for qid in todo:                                    # (at most --batch questions, and MOST_ASKED questions asked)
        n = len(questions(prompt, qid, classify.current(qid) or {}, "q1_", asked["relationships"])[1])
        if batches and len(batches[-1][0]) < args.batch and batches[-1][1] + n <= MOST_ASKED:
            batches[-1] = (batches[-1][0] + [qid], batches[-1][1] + n)
        else:
            batches.append(([qid], n))
    print(f"{COURSE} {args.name}: {len(todo)} to ask in {len(batches)} requests, {len(got)} done", flush=True)
    for qids, _ in batches:
        start = time.time()
        asks, body = request(prompt, qids, asked["relationships"])
        r = gemini.post("decisions", body)
        used = (r.get("usage") or {}).get("total_input_tokens", args.per_minute)
        for position, (qid, tag, labels, keys) in enumerate(asks):
            got[qid] = {"answer": answer(labels, keys, r["answers"], tag), "usage": r.get("usage"),
                        "seconds": round(time.time() - start, 1), **asked, "position": position, "of": len(qids)}
        save_json(path, got)
        print(f"  {' '.join(qids) if len(qids) < 3 else f'{qids[0]} … {qids[-1]}'}: {time.time() - start:.0f}s, "
              f"{used} tokens", flush=True)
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
    shared = {}
    for r in got.values():
        if r.get("usage"):
            shared[json.dumps(r["usage"], sort_keys=True)] = (r["usage"]["total_input_tokens"], r.get("of", 1))
    if shared:
        print(f"input tokens a question: {sum(t for t, _ in shared.values()) / sum(n for _, n in shared.values()):.0f}")
    if args.against:
        against(got, load_json(os.path.join(OUT, f"{args.against}.json"), {}), args.against, ev)
    print(out)


def against(got, base, name, ev):
    """the answers part by part against another run's: the fields that differ, how far challenging moved, the
    confident flips, and agreement by place in the request"""
    same, moved, flips, by_place = Counter(), [], [], {}
    fields = ("topic", "kind", "topics", "challenging", "routine")
    for qid, rec in got.items():
        if qid not in base:
            continue
        theirs = {p["label"]: p for p in base[qid]["answer"]["parts"]}
        third = min(2, rec.get("position", 0) * 3 // rec.get("of", 1))
        for p in rec["answer"]["parts"]:
            o = theirs[p["label"]]
            ok = True
            for f in fields:
                if f in p and f in o:
                    a, b = (set(p[f]) - {"OFF.wording"}, set(o[f]) - {"OFF.wording"}) if f == "topics" else (p[f], o[f])
                    same[f, a == b] += 1
                    ok &= a == b
            if "challenging_p" in p and "challenging_p" in o:
                moved.append(abs(p["challenging_p"] - o["challenging_p"]))
                if (p["challenging"] != o["challenging"]) and min(conf(p["challenging_p"]), conf(o["challenging_p"])) >= 0.85:
                    flips.append(f"{qid}:{p['label']} {o['challenging_p']:.2f} → {p['challenging_p']:.2f}")
            key = f"{qid}:{p['label']}"
            place = by_place.setdefault(("first", "middle", "last")[third], Counter())
            place["parts"] += 1
            place["agree"] += ok
            if key in ev and "challenging" in p:
                place["evidence"] += 1
                place["right"] += p["challenging"] == ev[key]
                place["right before"] += o.get("challenging") == ev[key]
    print(f"against {name}, part by part:")
    for f in fields:
        if same[f, True] + same[f, False]:
            print(f"  {f:12} {same[f, True]}/{same[f, True] + same[f, False]} the same")
    if moved:
        print(f"  challenging moved {sum(moved) / len(moved):.3f} on average, {sum(m >= 0.2 for m in moved)} parts by 0.2 or more")
    print(f"  confident challenging flips (0.85 or more both times): {len(flips)}", *flips, sep="\n    ")
    print("  by place in the request (every field the same; challenging right against the evidence, now and before):")
    for k in ("first", "middle", "last"):
        if k in by_place:
            c = by_place[k]
            print(f"    {k:6} third: {c['agree']}/{c['parts']} the same; {c['right']}/{c['evidence']} right, before {c['right before']}/{c['evidence']}")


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
    for name in ("show", "run"):
        s = sub.add_parser(name)
        s.add_argument("name" if name == "run" else "ids", nargs=None if name == "run" else "+")
        s.add_argument("--prompt", help="a prompt file in place of courses/<course>/decision.md")
        s.add_argument("--no-relationships", action="store_true")
    s.add_argument("--batch", type=int, default=1, help="questions to a request")
    s.add_argument("--only", nargs="*")
    s.add_argument("--per-minute", type=int, default=50000, help="input tokens a minute (the free tier's)")
    s = sub.add_parser("report")
    s.add_argument("name")
    s.add_argument("--against", help="another run, compared part by part")
    args = ap.parse_args()
    {"sample": sample, "add": add, "show": show, "run": run, "report": report}[args.cmd](args)


if __name__ == "__main__":
    main()
