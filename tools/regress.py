"""Before/after checks for converter changes (docs/refactor_plan.md): a snapshot of what the converter produced for some
questions, and the differences from it after a change.

  python tools/regress.py save NAME [ids… | --sample | --testset | --all]
  python tools/regress.py diff NAME [ids… | --sample | --testset | --all]

A snapshot holds, per question, its stage reports (review/<id>.<stage>.json), its exported question file
(review/site/q/<id>.json, as the export writes it: older snapshots holding private keys the export no longer writes
are compared without them) and a digest of each of its figure files, in courses/<course>/cache/regress/NAME/ (not in
git). `diff` prints, per question and file, the first differing JSON paths and exits 1 when anything differs. It only
reads what the stages wrote: run them first (python tools/convert.py … --stage …).
"""
import argparse, hashlib, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import CACHE_DIR
from convert import question_ids
from converter.export import DEV_DIR, _public as public
from converter.review import REVIEW_DIR

STAGES = ("layout", "coverage", "maths", "reset", "structure")
SNAP_DIR = os.path.join(CACHE_DIR, "regress")
SHOWN = 6            # differing paths shown per file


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
    out["question"] = public(_load(os.path.join(DEV_DIR, "q", f"{qid}.json")))
    out["figures"] = _figures(qid)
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("action", choices=["save", "diff"])
    ap.add_argument("name")
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--sample", action="store_true")
    ap.add_argument("--testset", action="store_true")
    ap.add_argument("--all", action="store_true")
    args = ap.parse_args()
    args.failed, args.stage = False, None
    ids = question_ids(args)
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
    changed = 0
    for qid in ids:
        before = _load(os.path.join(folder, f"{qid}.json"))
        if before is None:
            print(f"{qid}: not in snapshot {args.name}")
            changed += 1
            continue
        now = snapshot(qid)
        before["question"] = public(before.get("question"))
        for part in (*STAGES, "question", "figures"):
            diffs = list(differences(before.get(part), now.get(part)))
            if diffs:
                changed += 1
                print(f"{qid} {part}: {len(diffs)} difference{'s' * (len(diffs) > 1)}")
                for p, x, y in diffs[:SHOWN]:
                    print(f"    {p}: {_short(x)} -> {_short(y)}")
    print(f"\n{len(ids)} questions compared with {args.name}: " + (f"{changed} files differ" if changed else "identical"))
    sys.exit(1 if changed else 0)


if __name__ == "__main__":
    main()
