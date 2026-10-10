"""Checks over the whole catalogue that need no truth (docs/draft_redesign.md, "How we know it works").

  python tools/convert_invariants.py                every draft in tools/convert/draft/
  python tools/convert_invariants.py --store draft-old
  python tools/convert_invariants.py --list lost    the questions failing one check (lost, extra, katex, marks,
                                                    empty), worst first

  lost / extra   every letter and digit of a piece's text (after page furniture, marks and labels are removed) must
                 appear exactly once, in its blocks or among the labels inside its figures: letters missing (text
                 lost) or added (text duplicated, or invented)
  katex          every maths fragment compiles with KaTeX as the site renders it
  marks          the marking rows' marks add up to the catalogue's mark for the question
  empty          a piece or row with printed text and no blocks

A change to the draft is kept only when no count here gets worse (and the held-out scores do not fall)."""
import argparse, collections, csv, json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, TOOLS_DIR, load_json
from convert_common import CONVERT_DIR, catalogue_ids, walk, block_text, counted, parse_id


def catalogue_marks():
    out = {}
    with open(os.path.join(ROOT, "question_catalogue.csv")) as f:
        for row in csv.DictReader(f):
            base = row["paper"][:-len("_paper")]
            try:
                out[f"{base}_p{row['part']}_q{row['q']}"] = float(row["marks"])
            except ValueError:
                pass
    return out


def texs(blocks):
    for b in walk(blocks):
        if b.get("t") == "math":
            yield b.get("tex", "")
        for r in b.get("runs", []) if b.get("t") == "p" else []:
            if "tex" in r:
                yield r["tex"]


def katex_errors(fragments):
    if not fragments:
        return []
    r = subprocess.run(["node", os.path.join(TOOLS_DIR, "js", "katex_check.mjs")], input=json.dumps(fragments),
                       capture_output=True, text=True)
    if r.returncode:
        sys.exit("katex check did not run: " + r.stderr[:300])
    return json.loads(r.stdout)


def check(item, marks):
    """-> {check: amount} for one draft, and the maths fragments"""
    out = collections.Counter()
    frags = []
    units = [(p.get("layer", ""), p.get("fig_text", ""), p.get("blocks")) for p in item["pieces"].values()] + \
            [(r.get("layer", ""), r.get("fig_text", ""), (r.get("answer") or []) + (r.get("guidance") or [])) for r in item["ms"].values()]
    for layer, fig_text, blocks in units:
        have = collections.Counter(counted(block_text(blocks))) + collections.Counter(counted(fig_text))
        want = collections.Counter(counted(layer))
        out["lost"] += sum((want - have).values())
        out["extra"] += sum((have - want).values())
        if layer.strip() and not blocks and not fig_text.strip():
            out["empty"] += 1
        frags += list(texs(blocks))
    if item["ms"] and item["id"] in marks:
        got = sum(r.get("mark") or 0 for r in item["ms"].values())
        out["marks"] += abs(got - marks[item["id"]]) > 0.01
    return out, frags


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--store", default="draft")
    ap.add_argument("--list")
    a = ap.parse_args()
    marks = catalogue_marks()
    per, all_frags, owners = {}, [], []
    for qid in catalogue_ids():
        item = load_json(os.path.join(CONVERT_DIR, a.store, qid + ".json"))
        if not item:
            continue
        c, frags = check(item, marks)
        per[qid] = c
        all_frags += frags; owners += [qid] * len(frags)
    for qid, err in zip(owners, katex_errors(all_frags)):
        if err:
            per[qid]["katex"] += 1
    if a.list:
        for qid, c in sorted(per.items(), key=lambda kv: -kv[1][a.list]):
            if c[a.list]:
                print(f"{c[a.list]:5}  {qid}")
        return
    tot = sum(per.values(), collections.Counter())
    failing = {k: sum(1 for c in per.values() if c[k]) for k in ("lost", "extra", "katex", "marks", "empty")}
    print(f"{len(per)} drafts ({a.store})")
    for k in ("lost", "extra", "katex", "marks", "empty"):
        print(f"  {k:6} {tot[k]:6} in {failing[k]:4} questions")


if __name__ == "__main__":
    main()
