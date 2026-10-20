"""Before/after checks for converter changes (docs/converter.md, "Checking a change"): a snapshot of what the converter
produced for some questions, and the differences from it after a change.

  python tools/regress.py save NAME [ids… | --sample | --testset | --all] [--every-course]
  python tools/regress.py diff NAME [ids… | --sample | --testset | --all] [--every-course]
  python tools/regress.py sweep NAME [--limit S]   every course with a snapshot NAME: its sample converted (all
                                                    stages), then compared with the snapshot -- the check before a
                                                    full run, in a few minutes for all the courses

A snapshot holds, per question, its stage reports (review/<id>.<stage>.json), its exported question file
(review/site/q/<id>.json), a digest of each of its figure files and the seconds its stages took
(review/<id>.times.json), in courses/<course>/cache/regress/NAME/ (not in git). `diff` prints, per question: each
check it now passes or fails that it did not; each stage report's first differing JSON paths; its text, paragraph by
paragraph, where it changed (a paragraph changed only in its spaces counted, not shown: fixed spaces show as ⁶ ⁸ ⁿ ᵐ
for a sixth, an eighth, a thin and an en space); how many other paths of the question file differ (ids renumbered,
places moved: shown with --paths); its figure files changed; then the questions now much slower (over twice as long
and SLOWER s more: code made slow shows here, on the sample's heaviest questions, before a full run meets it), and
per check how many questions pass now that failed and fail now that passed. It exits 1 when anything differs or is
slower. It only reads what the stages wrote: run them first (python tools/convert.py … --stage …). The course is
COURSE's; --every-course does the same for each course in turn.
"""
import argparse, difflib, glob, hashlib, json, os, re, subprocess, sys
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


SPACES = {"\u2006": "⁶", "\u2009": "ⁿ", "\u2002": "ᵐ"}   # fixed spaces as the text diff shows them (an eighth space:
SPACES["\u2008"] = "⁸"                                        # U+2008, InDesign's punctuation space at an eighth)
SPACE_MARKS = re.compile(r"[\s⁶⁸ⁿᵐ]|\\ ")


def texts(question):
    """the question's paragraphs as text lines, "where: text" (a formula as $LaTeX$, a script marked ^ or _ after it)"""
    out = []
    def walk(x, where):
        if isinstance(x, dict):
            for p in x.get("paras", []):
                out.append(where + ": " + "".join(
                    "".join(SPACES.get(c, c) for c in r["s"]) + ("^" if r.get("sup") else "") + ("_" if r.get("sub") else "")
                    if "s" in r else f"${r['tex']}$" if "tex" in r else "" for r in p["runs"]))
            for k, v in x.items():
                if k != "paras":
                    walk(v, where)
        elif isinstance(x, list):
            for v in x:
                walk(v, where)
    for side in ("pieces", "ms"):
        for key, piece in ((question or {}).get(side) or {}).items():
            walk(piece, f"{side}/{key}")
    return out


def text_changes(a, b):
    """the paragraphs that differ -> (how many hunks differ only in their spaces, [(removed, added)] the others)"""
    spaces, other = 0, []
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            continue
        gone, came = a[i1:i2], b[j1:j2]
        bare = lambda lines: "".join(SPACE_MARKS.sub("", l.split(": ", 1)[-1]) for l in lines)
        if bare(gone) == bare(came):
            spaces += 1
        else:
            other.append((gone, came))
    return spaces, other


def verdict(report):
    return None if not report else report.get("ok")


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
    ap.add_argument("--paths", action="store_true", help="diff: the question file's differing paths too")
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
    flips = {st: {True: [], False: []} for st in STAGES}     # (passes now, fails now)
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
        for st in STAGES:
            v0, v1 = verdict(before.get(st)), verdict(now.get(st))
            if v0 is not None and v1 is not None and v0 != v1:
                flips[st][v1].append(qid)
                print(f"{qid} {st}: {'passes now' if v1 else 'FAILS NOW'}")
        for part in (*STAGES, "question", "figures"):        # (times compared above, never as differences)
            diffs = list(differences(before.get(part), now.get(part)))
            if not diffs:
                continue
            changed += 1
            if part == "question":
                spaces, other = text_changes(texts(before.get(part)), texts(now.get(part)))
                if spaces or other:
                    print(f"{qid} text: {len(other)} paragraph change{'s' * (len(other) != 1)}"
                          + (f", {spaces} in spaces alone" if spaces else ""))
                    for gone, came in other[:SHOWN]:
                        print("\n".join([f"    - {l[:200]}" for l in gone] + [f"    + {l[:200]}" for l in came]))
                if not args.paths:
                    print(f"{qid} question: {len(diffs)} path{'s' * (len(diffs) > 1)} differ (--paths shows them)")
                    continue
            print(f"{qid} {part}: {len(diffs)} difference{'s' * (len(diffs) > 1)}")
            for p, x, y in diffs[:SHOWN]:
                print(f"    {p}: {_short(x)} -> {_short(y)}")
    for qid, t0, t1 in slower:
        print(f"{qid} slower: {t0:.1f} s -> {t1:.1f} s")
    tally = [f"{st} +{len(f[True])} -{len(f[False])}" for st, f in flips.items() if f[True] or f[False]]
    if tally:                                               # (passes now / fails now, per check)
        print("\nchecks (passing now +, failing now -): " + ", ".join(tally))
        for st, f in flips.items():
            if f[False]:
                print(f"  {st} fails now: {' '.join(f[False])}")
    timing = f"; {was:.0f} s in the snapshot, {now_s:.0f} s now" if was else ""
    print(f"\n{len(ids)} questions compared with {args.name}{timing}: "
          + ", ".join([f"{changed} files differ"] * bool(changed) + [f"{len(slower)} slower"] * bool(slower))
          + ("identical" if not (changed or slower) else ""))
    sys.exit(1 if changed or slower else 0)


if __name__ == "__main__":
    main()
