"""Golden-file tests of the automatic draft (phase 4, step 1): the quick check after any change to the draft.

  python tools/convert_test.py                 draft the golden banks (dev, old, braces) in memory, in parallel, and
                                               compare with tests/convert/golden/<id>.json (about ten seconds)
  python tools/convert_test.py --update        accept the current drafts as the golden files (after checking them)
  python tools/convert_test.py <id> ...        only these questions

Nothing is written under tools/convert/ (no PNGs, no figure files): run convert_draft.py for those. The comparison
ignores the fields that change without meaning (png paths, regions, flag notes, glyph positions) and reports the
first differing block of each piece, so a heuristic change that breaks a known case is caught."""
import json, multiprocessing, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, load_json, save_json
from convert_common import GOLDEN_BANKS, bank_ids

GOLDEN_DIR = os.path.join(ROOT, "tests", "convert", "golden")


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
            if b["t"] == "opts":
                b["items"] = [[l, blocks(x)] for l, x in b["items"]]
            if b["t"] == "brace":
                b["lines"], b["label"] = blocks(b["lines"]), blocks(b["label"])
            out.append(b)
        return out
    return {"type": item["type"], "answer": item["answer"], "order": item["order"],
            "pieces": {n: {"blocks": blocks(p["blocks"]), "flags": sorted(f["code"] for f in p["flags"]), "layer": p["layer"]} for n, p in item["pieces"].items()},
            "ms": {n: {"answer": blocks(r["answer"]), "mark": r["mark"], "guidance": blocks(r["guidance"]), "flags": sorted(f["code"] for f in r["flags"])} for n, r in item["ms"].items()}}


def diff(a, b, path=""):
    """the first difference between two JSON values as 'path: ours != golden', None when equal"""
    if type(a) != type(b):
        return f"{path}: {json.dumps(a, ensure_ascii=False)[:80]} != {json.dumps(b, ensure_ascii=False)[:80]}"
    if isinstance(a, dict):
        for k in sorted(set(a) | set(b)):
            if k not in a or k not in b:
                return f"{path}.{k}: {'missing' if k not in a else 'extra'}"
            d = diff(a[k], b[k], f"{path}.{k}")
            if d:
                return d
    elif isinstance(a, list):
        if len(a) != len(b):
            return f"{path}: {len(a)} items, golden {len(b)}"
        for i, (x, y) in enumerate(zip(a, b)):
            d = diff(x, y, f"{path}[{i}]")
            if d:
                return d
    elif a != b:
        return f"{path}: {json.dumps(a, ensure_ascii=False)[:80]} != golden {json.dumps(b, ensure_ascii=False)[:80]}"
    return None


def _init():
    import convert_draft
    convert_draft.load_fonts()


def _draft(qid):
    import convert_draft
    return qid, essence(convert_draft.draft(qid, write=False))


def main():
    update = "--update" in sys.argv
    ids = [a for a in sys.argv[1:] if not a.startswith("--")] or list(dict.fromkeys(q for b in GOLDEN_BANKS for q in bank_ids(b)))
    t = time.time()
    with multiprocessing.get_context("fork").Pool(min(len(ids), os.cpu_count() or 1), initializer=_init) as pool:
        drafts = dict(pool.imap_unordered(_draft, ids))
    failed = 0
    for qid in ids:
        e, path = drafts[qid], os.path.join(GOLDEN_DIR, qid + ".json")
        if update:
            save_json(path, e); print(f"{qid}: golden written"); continue
        g = load_json(path)
        if g is None:
            print(f"{qid}: no golden file (run with --update)"); failed += 1; continue
        bad = diff(e, g)
        print(f"{qid}: {'ok' if not bad else 'DIFFERS ' + bad}")
        failed += bool(bad)
    print(f"{len(ids)} drafts in {time.time() - t:.1f}s, {failed} differ")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
