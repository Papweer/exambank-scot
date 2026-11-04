"""Reading a classification review run before it is merged (docs/courses/classification.md, "Reading a review run"):
each changed question with its changes, the review's reasons, the question and its marking instructions; the reader's
decisions laid on the latest answers; the merge checked against them. COURSE= as classify.py. Work files go to --dir.

  python tools/review_run.py changes          the latest run's changed questions -> DIR/<course>-review.json, a tally
  python tools/review_run.py show A B         changed questions A to B-1: the changes, the review's note, the question
  python tools/review_run.py apply WHY_KEPT [WHY_HAND]   DIR/<course>-decisions.txt onto the latest answers (the run's
                                              kept_before and by_hand), then any on_course its topics contradict
  python tools/review_run.py verify           after merge: each change in the classification files is the review's or a
                                              decision (notes reworded outside the changed questions are listed apart)
  python tools/review_run.py site             after export-site: which keys changed in site/data/<course>
  python tools/review_run.py audit            the decisions as rows for 

Questions printed again:
  python tools/review_run.py repeats          pairs the identical.json merges have not taken: words 90% alike (select's
                                              REPEAT), same type and marks, not of one paper; whether their labels agree
                                              and the words only one has. A candidate only: Classical Studies' stems
                                              repeat over other sources, a paper's sections over other religions

A course reviewed by hand, without a run (a few questions):
  python tools/review_run.py read [ids…]      select's questions (or those named): the labels as they stand, what
                                              check.py finds against them, the question and its marking instructions;
                                              a wrong label is put right in the classification file, its field added
                                              to the question's or part's "fixed"
  python tools/review_run.py done ids…        the questions read recorded in runs.json as a hand review, so select
                                              never names them again (each question reviewed once)

DIR/<course>-decisions.txt, one decision a line; any change not listed is taken as the review gave it:
  <qid> <label>.<field> keep             # why     (the earlier label stays: a part's field, e.g. b.ii.kind)
  <qid> Q.on_course keep                 # why     (a question's field; its course_note is kept with it)
  <qid> <label>.<field> = <json value>   # why     (a value by hand, e.g. = "SKILLS.data", = "partial")
"""
import argparse, collections, glob, json, os, re, subprocess, sys
import classify
from common import COURSE, save_json

FAM = lambda t: "OFF" if t.startswith("OFF") else "SKILLS" if t.startswith("SKILLS") else "content"
FIELDS = ["topic", "skills", "kind", "relationships", "depends_on", "given"] + (["material"] if classify.MATERIALS else [])
LINE = re.compile(r"(\S+) (\S+) (keep|= (.*?))\s*(?:#\s*(.*))?$")


def latest():
    run = classify.store()["runs"][-1]
    if "answers" not in run:
        sys.exit(f"{run['batch']} not collected yet: python tools/classify.py collect {run['batch']}")
    return run


def head(path):
    return json.loads(subprocess.run(["git", "show", f"HEAD:{path}"], capture_output=True, text=True).stdout)


def changes(d):
    run = latest(); A = run["answers"]
    index = {e["id"]: e for e in classify.catalogue()}
    out, fch, oc, moves = [], collections.Counter(), collections.Counter(), collections.Counter()
    for q in run["questions"]:
        if q not in A:
            continue
        e = classify.current(q); a = A[q]; ch = []
        if a["on_course"] != e.get("on_course", "yes"):
            ch.append(("Q", "on_course", e.get("on_course"), a["on_course"])); oc[f"{e.get('on_course')}→{a['on_course']}"] += 1
        if classify.DATES and a.get("dated") != e.get("dated", False):   # (a course whose answers date: its question's dated)
            ch.append(("Q", "dated", e.get("dated", False), a.get("dated"))); fch["dated"] += 1
        for p in e["parts"]:
            k = f"{q}:{p['label']}"
            for f in FIELDS if k in A else []:
                old, new = p.get(f), A[k].get(f)
                if f == "given" and (old or "").strip() == (new or "").strip() or old == new:
                    continue
                ch.append((p["label"], f, old, new)); fch[f] += 1
                if f == "topic": moves[f"{FAM(old)}→{FAM(new)}"] += 1
                if f == "kind": moves[f"{old}→{new}"] += 1
        if ch:
            out.append({"q": q, "changes": ch, "note": a.get("review_note", ""), "course_note": a.get("course_note", ""),
                        "old_note": e.get("course_note", ""), "text": classify.question_text(index[q], classify.load_question(q)),
                        "parts": {p["label"]: {f: p.get(f) for f in FIELDS} for p in e["parts"]}})
    json.dump(out, open(os.path.join(d, f"{COURSE}-review.json"), "w"), ensure_ascii=False, indent=0)
    print(f"{COURSE}: {len(out)} of {len(run['questions'])} questions changed (batch {run['batch']}, usage {run.get('usage')})")
    print(f"  fields {dict(fch)}\n  on_course {dict(oc)}\n  moves {moves.most_common(16)}")


def show(d, a, b):
    rows = json.load(open(os.path.join(d, f"{COURSE}-review.json")))
    for i, x in enumerate(rows[a:b], a):
        print(f"\n######## [{i}] {x['q']}")
        for l, f, o, n in x["changes"]:
            print(f"  CHANGE {l}.{f}: {json.dumps(o, ensure_ascii=False)} -> {json.dumps(n, ensure_ascii=False)}")
        print("  WHY:", x["note"])
        if x["course_note"] != x["old_note"]:
            print("  COURSE_NOTE:", x["course_note"])
        print("  NOW:", "; ".join(f"{l}: {p['topic']}/{p['kind']}/{p['skills']}" for l, p in x["parts"].items() if p.get("topic")))
        t = re.sub(r"Scheme columns:[^\n]*\n", "", x["text"]).split("\n", 1)[-1]
        print(t[:3200] + (" …[cut]" if len(t) > 3200 else ""))


def decisions(d):
    path = os.path.join(d, f"{COURSE}-decisions.txt")
    return [LINE.match(l.rstrip("\n")).groups() for l in open(path) if l.strip() and not l.startswith("#")] if os.path.exists(path) else []


def earlier(d):
    """the labels as they stood before the run was merged, from the snapshot `changes` took: {(qid, "Q.field" or
    "label.field"): value}, so that apply can be run again after a merge (the files then hold the review's values)"""
    path = os.path.join(d, f"{COURSE}-review.json")
    if not os.path.exists(path):
        sys.exit(f"no {path}: run `changes` first (before merge), it keeps the labels as they stood")
    out = {}
    for x in json.load(open(path)):
        out[(x["q"], "Q.course_note")] = x["old_note"]
        for l, f, old, _ in x["changes"]:
            out[(x["q"], f"Q.{f}" if l == "Q" else f"{l}.{f}")] = old
        for l, fields in x["parts"].items():
            for f, v in fields.items():
                out.setdefault((x["q"], f"{l}.{f}"), v)
    return out


def apply(d, why_kept, why_hand):
    """the decisions laid on the run's own answers: each time from the answers as collect left them (a decision dropped
    since leaves nothing), a kept label taken from the snapshot `changes` made before the merge, never from the files
    as they stand (after a merge they hold the review's values: audit, 2026-11-04, three courses merged twice)"""
    st = classify.store(); run = st["runs"][-1]; asked = set(run["questions"])
    for key, a in run["answers"].items():                 # (the run's answers again: idempotent)
        st["parts"][key] = json.loads(json.dumps(a))
    before = earlier(d)
    ds = decisions(d); kept, hand = [], {}
    for qid, path, op, val, _ in ds:
        assert qid in asked, f"{qid}: not in the latest run"
        e = classify.current(qid)
        if path.startswith("Q."):
            f, key = path[2:], qid
        else:
            label, f = path.rsplit(".", 1)
            key = f"{qid}:{label}"
        assert key in st["parts"] and f in st["parts"][key], f"{key}: no answer for {f}"
        name = f"{key}.{f}" if ":" in key else f"{key}:{f}"
        if op == "keep":
            assert (qid, path) in before, f"{qid} {path}: not in the snapshot `changes` took"
            st["parts"][key][f] = before[(qid, path)]; kept.append(name)
            if path == "Q.on_course" and not any(q == qid and p == "Q.course_note" for q, p, *_ in ds):
                st["parts"][key]["course_note"] = before[(qid, "Q.course_note")]; kept.append(f"{key}:course_note")
        else:
            st["parts"][key][f] = json.loads(val); hand[name] = st["parts"][key][f]
    for k in ("kept_before", "kept_before_why", "by_hand", "by_hand_why"):   # (an earlier apply's record replaced whole)
        run.pop(k, None)
    if kept:
        run["kept_before"], run["kept_before_why"] = sorted(kept), why_kept
    if hand:
        run["by_hand"], run["by_hand_why"] = dict(sorted(hand.items())), why_hand or why_kept
    save_json(classify.STORE, st)
    print(f"{COURSE}: {len(ds)} decisions; {len(kept)} kept; {len(hand)} by hand")
    bad = []
    for q in run["questions"]:
        e, a = classify.current(q), st["parts"].get(q)
        if a:
            parts = [{**p, "topic": st["parts"][f"{q}:{p['label']}"]["topic"]} if f"{q}:{p['label']}" in st["parts"] else p for p in e["parts"]]
            found = classify.finding({**e, "on_course": a["on_course"], "parts": parts})
            if found:
                bad.append((q, a["on_course"], found))
    print(f"contradictions left: {len(bad)}")
    for b in bad:
        print("  ", b)


def verify(d):
    run = latest(); A = run["answers"]; asked = set(run["questions"])
    changed = {x["q"] for x in json.load(open(os.path.join(d, f"{COURSE}-review.json")))}
    dec = {(q, p) for q, p, *_ in decisions(d)}
    inside, outside, wrong = collections.Counter(), collections.Counter(), []
    for path in sorted(glob.glob(os.path.join(classify.CLASSIFICATION_DIR, "*_paper.json"))):
        old = {(e["part"], e["q"]): e for e in head(os.path.relpath(path, classify.ROOT))}
        paper = os.path.basename(path)[:-len("_paper.json")]
        for e in json.load(open(path)):
            o = old[(e["part"], e["q"])]; q = f"{paper}_p{e['part']}_q{e['q']}"
            op = {p["label"]: p for p in o["parts"]}
            diffs = [("Q." + f, o.get(f), e.get(f)) for f in set(e) | set(o) if f != "parts" and e.get(f) != o.get(f)]
            diffs += [(f"{p['label']}.{f}", op[p["label"]].get(f), p.get(f)) for p in e["parts"]
                      for f in set(p) | set(op[p["label"]]) if p.get(f) != op[p["label"]].get(f)]
            for path_, a, b in diffs:
                if q not in changed:
                    outside[f"{path_.split('.')[-1]}{'' if q in asked else ' (not asked!)'}"] += 1; continue
                inside[path_.split(".")[-1]] += 1
                rv = A[q].get(path_[2:]) if path_.startswith("Q.") else A[f"{q}:{path_.rsplit('.', 1)[0]}"].get(path_.rsplit(".", 1)[1])
                if b != rv and (q, path_) not in dec and not (path_ == "Q.course_note" and (q, "Q.on_course") in dec):
                    wrong.append((q, path_, a, b, rv))
    print(f"{COURSE}: in the changed questions {dict(inside)}; outside them {dict(outside)} (should be course_note only)")
    print(f"neither the review's nor decided: {len(wrong)}")
    for w in wrong[:20]:
        print("  ", w)


def site(_):
    files = subprocess.run(["git", "diff", "--name-only", "--", f"site/data/{COURSE}/"], capture_output=True, text=True).stdout.split()
    keys = collections.Counter()
    def walk(a, b, path):
        if isinstance(a, dict) and isinstance(b, dict):
            for k in set(a) | set(b):
                if a.get(k) != b.get(k): walk(a.get(k), b.get(k), f"{path}.{k}")
        elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
            for x, y in zip(a, b):
                if x != y: walk(x, y, path + "[]")
        else:
            keys[path] += 1
    for f in files:
        walk(head(f), json.load(open(f)), "index" if f.endswith("index.json") else "q")
    print(f"{len(files)} files; changed keys (labels only: meta, spec_notes, in_spec, topics, unit, kind, depends_on, given):")
    for k, v in keys.most_common():
        print(f"  {v} {k}")
    new = subprocess.run(["git", "ls-files", "--others", "--exclude-standard", "--", f"site/data/{COURSE}/"], capture_output=True, text=True).stdout.split()
    if new:                                         # (export-site copies every file of a question's development export
        print(f"{len(new)} untracked files (figures no question draws, from a stale local export): do not add them;"   # folder)
              " commit the changed files by name")
        for f in new[:10]:
            print("  ", f)
    if subprocess.run(["git", "diff", "--quiet", "--", "site/data/manifest.json"]).returncode:
        print("site/data/manifest.json changed: the export read a local convert run other than the committed one; with the "
              "question bodies unchanged, git restore it")


def audit(d):
    A = latest()["answers"]; files = {}
    fmt = lambda v: "—" if v in ("", [], None) else (", ".join(v) if isinstance(v, list) else str(v))
    print("| Part | Label | Earlier | The review's | Decided | Why |\n|---|---|---|---|---|---|")
    for qid, path, op, val, why in decisions(d):
        paper, part, q = re.match(r"(.+)_p(\d+)_q(\d+)$", qid).groups()
        rel = os.path.relpath(os.path.join(classify.CLASSIFICATION_DIR, f"{paper}_paper.json"), classify.ROOT)
        e = next(x for x in files.setdefault(rel, head(rel)) if x["part"] == int(part) and x["q"] == int(q))
        if path.startswith("Q."):
            f, label, old, rev = path[2:], "", e.get(path[2:], ""), A[qid].get(path[2:], "")
        else:
            label, f = path.rsplit(".", 1)
            old, rev = next(p for p in e["parts"] if p["label"] == label).get(f), A[f"{qid}:{label}"].get(f)
        if f == "course_note":
            old = rev = "(note)"
        decided = "kept" if op == "keep" else "set: " + ("(new note)" if f == "course_note" else fmt(json.loads(val)))
        print(f"| `{qid}{':' + label if label else ''}` | {f} | {fmt(old)} | {fmt(rev)} | {decided} | {why or ''} |")


def read(ids):
    why = dict(classify.select()) if not ids else {}
    ids = ids or list(why)
    index = {e["id"]: e for e in classify.catalogue()}
    q_fields = ["on_course", "course_note"] + (["dated", "dated_note"] if classify.DATES else [])
    shown = [f for f in classify.LABELS if f not in classify.LEAN_DROPS]
    for q in ids:
        e = classify.current(q)
        print(f"\n######## {q}{' (' + why[q] + ')' if q in why else ''}")
        print("  NOW: " + "; ".join(f"{f}: {json.dumps(e.get(f, ''), ensure_ascii=False)}" for f in q_fields))
        for p in e["parts"]:
            if "topic" in p:
                print(f"  {p['label']}: " + "; ".join(f"{f}: {json.dumps(p.get(f), ensure_ascii=False)}" for f in shown if f in p))
        found = classify.finding(e)
        if found:
            print("  CHECK: " + found)
        t = re.sub(r"Scheme columns:[^\n]*\n", "", classify.question_text(index[q], classify.load_question(q))).split("\n", 1)[-1]
        print(t[:3200] + (" …[cut]" if len(t) > 3200 else ""))


def repeats():
    from common import load_paper_index
    entries = [e for e in classify.catalogue() if classify.current(e["id"])]
    words = {}
    for e in entries:
        paper, part, q = re.match(r"(.+)_p(\d+)_q(\d+)$", e["id"]).groups()
        x = next((x for x in load_paper_index(paper)["questions"] if x["part"] == int(part) and x["q"] == int(q)), {})
        words[e["id"]] = set(re.findall(r"[a-z0-9]+", x.get("text", "").lower()))
    paper_of = lambda i: i.rsplit("_p", 1)[0]
    labels = lambda i: (lambda e: (e.get("on_course"), [(p["label"], p.get("topic")) for p in e["parts"] if "topic" in p]))(classify.current(i))
    n = 0
    for i, a in enumerate(entries):
        for b in entries[i + 1:]:
            wa, wb = words[a["id"]], words[b["id"]]
            if a["type"] != b["type"] or a["marks"] != b["marks"] or len(wa) < 8 or paper_of(a["id"]) == paper_of(b["id"]):
                continue
            sim = len(wa & wb) / len(wa | wb)
            if sim < classify.REPEAT:
                continue
            n += 1
            agree = labels(a["id"]) == labels(b["id"])
            print(f"{a['id']} ~ {b['id']}  {sim:.3f}  labels {'agree' if agree else 'DIFFER'}  only one has: {' '.join(sorted(wa ^ wb)[:20]) or '—'}")
    print(f"# {COURSE}: {n} pairs", file=sys.stderr)


def done(ids):
    import time
    st = classify.store()
    st["runs"].append({"batch": "by-hand-" + time.strftime("%Y-%m-%d"), "when": time.strftime("%Y-%m-%d %H:%M"), "review": True,
                       "by_hand_review": True, "questions": ids, "answers": {q: {"read_by_hand": True} for q in ids}})
    save_json(classify.STORE, st)
    print(f"{COURSE}: {len(ids)} questions recorded as read by hand")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["changes", "show", "apply", "verify", "site", "audit", "read", "done", "repeats"])
    ap.add_argument("args", nargs="*")
    ap.add_argument("--dir", default="/tmp/review-run", help="work files: <course>-review.json, <course>-decisions.txt")
    a = ap.parse_args()
    os.makedirs(a.dir, exist_ok=True)
    if a.cmd == "show":
        show(a.dir, int(a.args[0]), int(a.args[1]))
    elif a.cmd == "repeats":
        repeats()
    elif a.cmd in ("read", "done"):
        (read if a.cmd == "read" else done)(a.args)
    elif a.cmd == "apply":
        apply(a.dir, a.args[0], a.args[1] if len(a.args) > 1 else "")
    else:
        {"changes": changes, "verify": verify, "site": site, "audit": audit}[a.cmd](a.dir)


if __name__ == "__main__":
    main()
