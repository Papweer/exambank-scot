"""The draft before and after a change, across the whole catalogue: how many drafts changed, which kinds of change
(by signature) and sample ids of each, so a heuristic tuned on the banks is checked on all 815 questions.

  python tools/convert_sweep.py <commit>          compare tools/convert/draft/ (current, after `convert_draft.py full`)
                                                  with the drafts committed at <commit>
  python tools/convert_sweep.py <commit> --show +overline   print draft-versus-draft diffs for the ids of one signature

Signatures: +/-<block type> (a block type gained or lost), +/-left-bracket, +/-frac, +/-overline, +/-qquad,
+option-figures, +null-cell, script-runs (sup/sub runs changed), layer-text (the text layer's characters changed),
flag <code> a->b. Whitespace-only differences count as "other". Read the samples of every signature that could
hide a regression (lost fractions, lost braces, figures merged or split, maths turned into prose) before accepting
a change; the goldens only cover the banks."""
import argparse, collections, difflib, json, os, random, re, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT
from convert_common import CONVERT_DIR, walk, catalogue_ids
from convert_diff import lines_of


def essence(item):
    """the draft without its volatile fields"""
    def blocks(bl):
        if bl is None:
            return None                                  # a table's open corner
        out = []
        for b in bl:
            b = dict(b)
            b.pop("raw", None); b.pop("page", None); b.pop("box", None)
            if b["t"] == "table":
                b["rows"] = [[blocks(c) for c in row] for row in b["rows"]]
            if b["t"] in ("opts", "list"):
                b["items"] = [[l, blocks(x)] for l, x in b["items"]]
            if b["t"] == "brace":
                b["lines"], b["label"] = blocks(b["lines"]), blocks(b["label"])
            out.append(b)
        return out
    return {"type": item["type"], "answer": item["answer"], "order": item["order"],
            "pieces": {n: {"blocks": blocks(p["blocks"]), "flags": sorted(f["code"] for f in p["flags"]), "layer": p["layer"]} for n, p in item["pieces"].items()},
            "ms": {n: {"answer": blocks(r["answer"]), "mark": r["mark"], "guidance": blocks(r["guidance"]), "flags": sorted(f["code"] for f in r["flags"])} for n, r in item["ms"].items()}}


def blocks_of(item):
    for p in item["pieces"].values():
        yield from walk(p["blocks"])
    for r in item["ms"].values():
        yield from walk(r["answer"]); yield from walk(r["guidance"])


def texs(item):
    for b in blocks_of(item):
        if b.get("t") == "math":
            yield b.get("tex", "")
        for r in b.get("runs", []) if b.get("t") == "p" else []:
            if "tex" in r:
                yield r["tex"]


def signature(a, b):
    """the kinds of change between draft a (before) and b (after)"""
    sig = set()
    ta, tb = " ".join(texs(a)), " ".join(texs(b))
    count = lambda t, pat: len(re.findall(pat, t))
    for label, pat in (("overline", r"\\bar\{"), ("left-bracket", r"\\left"), ("qquad", r"\\qquad"), ("frac", r"\\frac")):
        if count(tb, pat) > count(ta, pat): sig.add("+" + label)
        if count(tb, pat) < count(ta, pat): sig.add("-" + label)
    kinds = lambda it: collections.Counter(x.get("t") for x in blocks_of(it))
    ka, kb = kinds(a), kinds(b)
    for k in set(ka) | set(kb):
        if kb[k] > ka[k]: sig.add(f"+{k}")
        if kb[k] < ka[k]: sig.add(f"-{k}")
    optfig = lambda it: any(x.get("t") == "opts" and any(y.get("t") == "fig" for _, bl in x["items"] for y in bl) for x in blocks_of(it))
    if optfig(b) and not optfig(a): sig.add("+option-figures")
    nulls = lambda it: sum(1 for x in blocks_of(it) if x.get("t") == "table" for row in x["rows"] for c in row if c is None)
    if nulls(b) > nulls(a): sig.add("+null-cell")
    flags = lambda it: collections.Counter(f["code"] for p in it["pieces"].values() for f in p["flags"]) + collections.Counter(f["code"] for r in it["ms"].values() for f in r["flags"])
    fa, fb = flags(a), flags(b)
    for k in set(fa) | set(fb):
        if fb[k] != fa[k]: sig.add(f"flag {k} {fa[k]}->{fb[k]}")
    scripts = lambda it: sum(1 for x in blocks_of(it) if x.get("t") == "p" for r in x["runs"] if r.get("sub") or r.get("sup"))
    if scripts(b) != scripts(a): sig.add("script-runs")
    norm = lambda s: re.sub(r"\s+", "", s)
    if any(norm(a["pieces"].get(n, {}).get("layer", "")) != norm(b["pieces"].get(n, {}).get("layer", "")) for n in set(a["pieces"]) | set(b["pieces"])):
        sig.add("layer-text")
    return sig


def show_diff(qid, a, b):
    print(f"\n#### {qid}")
    for n in a["order"]:
        d = [l for l in difflib.unified_diff(lines_of(a["pieces"][n]["blocks"]), lines_of(b["pieces"].get(n, {}).get("blocks")), lineterm="", n=0) if not l.startswith(("---", "+++", "@@"))]
        if d: print(f"  piece {n}:"); [print("    " + l[:180]) for l in d[:8]]
    for n in a["ms"]:
        for col in ("answer", "guidance"):
            d = [l for l in difflib.unified_diff(lines_of(a["ms"][n][col]), lines_of(b["ms"].get(n, {}).get(col)), lineterm="", n=0) if not l.startswith(("---", "+++", "@@"))]
            if d: print(f"  ms {n} {col}:"); [print("    " + l[:180]) for l in d[:8]]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("commit", help="the git commit whose drafts are the 'before'")
    ap.add_argument("--show", help="print the diffs of the ids carrying this signature")
    ap.add_argument("--limit", type=int, default=8, help="how many diffs --show prints")
    a = ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        tar = subprocess.run(["git", "-C", ROOT, "archive", a.commit, "tools/convert/draft"], capture_output=True, check=True).stdout
        subprocess.run(["tar", "-x", "-C", tmp], input=tar, check=True)
        before = os.path.join(tmp, "tools", "convert", "draft")
        changed, by_sig, examples, pairs = 0, collections.Counter(), collections.defaultdict(list), {}
        ids = catalogue_ids()
        for qid in ids:
            pa, pb = os.path.join(before, qid + ".json"), os.path.join(CONVERT_DIR, "draft", qid + ".json")
            if not os.path.exists(pa) or not os.path.exists(pb):
                continue
            x, y = json.load(open(pa)), json.load(open(pb))
            if essence(x) == essence(y):
                continue
            changed += 1
            for s in signature(x, y) or {"other"}:
                by_sig[s] += 1; examples[s].append(qid)
            pairs[qid] = (x, y)
        if a.show:
            for qid in examples.get(a.show, [])[:a.limit]:
                show_diff(qid, *pairs[qid])
            return
        print(f"{changed} of {len(ids)} drafts changed since {a.commit}")
        random.seed(1)
        for s, n in by_sig.most_common():
            print(f"  {n:4}  {s:40} e.g. {', '.join(random.sample(examples[s], min(4, len(examples[s]))))}")


if __name__ == "__main__":
    main()
