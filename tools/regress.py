"""Before/after checks for converter changes (docs/converter.md, "Checking a change"): a snapshot of what the converter
produced for some questions, and the differences from it after a change.

  python tools/regress.py save NAME [ids… | --sample | --testset | --all] [--every-course]
  python tools/regress.py diff NAME [ids… | --sample | --testset | --all] [--every-course]
  python tools/regress.py sweep NAME [--limit S]   every course with a snapshot NAME: its sample converted (all
                                                    stages), then compared with the snapshot -- the check before a
                                                    full run, in a few minutes for all the courses

A snapshot holds, per question, its stage reports (review/<id>.<stage>.json), its exported question file
(review/site/q/<id>.json), a digest of each of its figure files and the seconds its stages took
(review/<id>.times.json), in courses/<course>/cache/regress/NAME/ (not in git). `diff` prints, per question and file,
the first differing JSON paths, and the questions now much slower (over twice as long and SLOWER s more: code made
slow shows here, on the sample's heaviest questions, before a full run meets it), and exits 1 when anything differs
or is slower. It only reads what the stages wrote: run them first (python tools/convert.py … --stage …). The course
is COURSE's; --every-course does the same for each course in turn.
"""
import argparse, glob, hashlib, json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import CACHE_DIR
from convert import STAGES as RUN_STAGES, pick_ids
from converter.export import DEV_DIR
from converter.review import REVIEW_DIR

STAGES = [S.name for S in RUN_STAGES if S.name != "questions"]     # (those that write a report)
SNAP_DIR = os.path.join(CACHE_DIR, "regress")
SHOWN = 6            # differing paths shown per file
SLOWER = 5.0         # s: a question taking over twice as long as in the snapshot, and this much more, is slower
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load(path):
    try:
        with open(path) as fh:
            return json.load(fh)
    except FileNotFoundError:
        return None


def _figures(qid):
    """{file name: sha1} of the question's exported figure files"""
    folder = os.path.join(DEV_DIR, "q", qid)
    if not os.path.isdir(folder):
        return {}
    out = {}
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), "rb") as fh:
            out[name] = hashlib.sha1(fh.read()).hexdigest()
    return out


def snapshot(qid):
    """what the converter last produced for a question: {"<stage>": report, "question": file, "figures": digests}"""
    out = {st: _load(os.path.join(REVIEW_DIR, f"{qid}.{st}.json")) for st in STAGES}
    out["question"] = _load(os.path.join(DEV_DIR, "q", f"{qid}.json"))
    out["figures"] = _figures(qid)
    out["times"] = _load(os.path.join(REVIEW_DIR, f"{qid}.times.json"))
    return out


def differences(a, b, path=""):
    """the JSON paths where a and b differ, with both values"""
    if type(a) is not type(b):
        yield path or "/", a, b
    elif isinstance(a, dict):
        for k in sorted(set(a) | set(b), key=str):
            p = f"{path}/{k}"
            if k not in a or k not in b:
                yield p, a.get(k, "<absent>"), b.get(k, "<absent>")
            else:
                yield from differences(a[k], b[k], p)
    elif isinstance(a, list):
        if len(a) != len(b):
            yield f"{path}[len]", len(a), len(b)
        for i, (x, y) in enumerate(zip(a, b)):
            yield from differences(x, y, f"{path}[{i}]")
    elif a != b:
        yield path or "/", a, b


def _short(v):
    s = json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else v
    return s if len(s) <= 70 else s[:67] + "…"


def courses(name=None):
    """every course (with a snapshot NAME, when named)"""
    out = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(os.path.join(ROOT, "courses", "*", "course.json")))
    return [c for c in out if not name or os.path.isdir(os.path.join(ROOT, "courses", c, "cache", "regress", name))]


def _in(course, argv, timeout):
    """a tool run for another course -> (exit code, output)"""
    r = subprocess.run([sys.executable, *argv], env={**os.environ, "COURSE": course}, cwd=ROOT, timeout=timeout,
                       capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def sweep(name, limit):
    """each course's sample converted and compared with its snapshot: one line per course, then what differs"""
    bad = 0
    missing = [c for c in courses() if c not in courses(name)]
    for course in courses(name):
        code, out = _in(course, ["tools/convert.py", "--sample", "--stage", "all", "--limit", str(limit)], 3600)
        summary = [l for l in out.splitlines() if "questions pass" in l or "keep the re-setting" in l
                   or "QuestionTimeout" in l or "Error" in l]
        _, diff = _in(course, ["tools/regress.py", "diff", name, "--sample"], 600)
        lines = diff.strip().splitlines()
        print(f"== {course}: {lines[-1] if lines else 'no diff'}")
        for line in summary:
            print("   " + line.strip())
        if len(lines) > 1:
            print("\n".join("   " + line for line in lines[:-1]))
        bad += bool(lines and not lines[-1].endswith("identical")) or "QuestionTimeout" in out
    if missing:
        print(f"no snapshot {name} for {', '.join(missing)}: python tools/regress.py save {name} --sample --every-course")
    return bad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("action", choices=["save", "diff", "sweep"])
    ap.add_argument("name")
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--sample", action="store_true")
    ap.add_argument("--testset", action="store_true")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--every-course", action="store_true")
    ap.add_argument("--limit", type=int, default=60, help="sweep: a question's time limit (s)")
    args = ap.parse_args()
    if args.action == "sweep":
        sys.exit(1 if sweep(args.name, args.limit) else 0)
    if args.every_course:
        argv = [a for a in sys.argv[1:] if a != "--every-course"]
        codes = []
        for course in courses():
            code, out = _in(course, ["tools/regress.py", *argv], 3600)
            print(f"== {course}\n{out.strip()}")
            codes.append(code)
        sys.exit(max(codes))
    ids = pick_ids(args.ids, args.sample, args.testset, args.all)
    if not ids:
        ap.error("give question ids, --sample, --testset or --all")
    folder = os.path.join(SNAP_DIR, args.name)
    if args.action == "save":
        os.makedirs(folder, exist_ok=True)
        for qid in ids:
            with open(os.path.join(folder, f"{qid}.json"), "w") as fh:
                json.dump(snapshot(qid), fh, ensure_ascii=False, sort_keys=True)
        print(f"saved {len(ids)} questions as {args.name}")
        return
    changed, slower, was, now_s = 0, [], 0.0, 0.0
    for qid in ids:
        before = _load(os.path.join(folder, f"{qid}.json"))
        if before is None:
            print(f"{qid}: not in snapshot {args.name}")
            changed += 1
            continue
        now = snapshot(qid)
        if before.get("times") and now.get("times"):
            t0, t1 = (sum(v for k, v in t.items() if not k.startswith("_")) for t in (before["times"], now["times"]))
            was, now_s = was + t0, now_s + t1
            if t1 > max(2 * t0, t0 + SLOWER):
                slower.append((qid, t0, t1))
        for part in (*STAGES, "question", "figures"):        # (times compared above, never as differences)
            diffs = list(differences(before.get(part), now.get(part)))
            if diffs:
                changed += 1
                print(f"{qid} {part}: {len(diffs)} difference{'s' * (len(diffs) > 1)}")
                for p, x, y in diffs[:SHOWN]:
                    print(f"    {p}: {_short(x)} -> {_short(y)}")
    for qid, t0, t1 in slower:
        print(f"{qid} slower: {t0:.1f} s -> {t1:.1f} s")
    timing = f"; {was:.0f} s in the snapshot, {now_s:.0f} s now" if was else ""
    print(f"\n{len(ids)} questions compared with {args.name}{timing}: "
          + ", ".join([f"{changed} files differ"] * bool(changed) + [f"{len(slower)} slower"] * bool(slower))
          + ("identical" if not (changed or slower) else ""))
    sys.exit(1 if changed or slower else 0)


if __name__ == "__main__":
    main()
