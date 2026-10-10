"""The truth set for scoring the draft (docs/draft_redesign.md, "How we know it works").

  python tools/convert_truth.py select              draw the sample (fixed seed) -> banks truth_dev, truth_held
  python tools/convert_truth.py init <id>|<bank>    start a truth file from the model's answer (else the draft)
  python tools/convert_truth.py inspect <id> [piece]   the text lines and drawings of a piece, with page coordinates
  python tools/convert_truth.py check <id>|<bank>   validate truth files (block format; letters against the text layer)

A truth file, tools/convert/truth/<id>.json, is the correct conversion of one question in the block format of
convert_common.py: {"id", "pieces": {name: {"blocks": [...]}}, "ms": {name: {"answer", "mark", "guidance"}},
"status": "draft" | "checked" | "confirmed", "notes": "..."}. "checked" means its author compared every piece with
the original images; "confirmed" means the user approved it in the review page. Figures are {"t": "fig", "page",
"box": [x0, y0, x1, y1]} in PDF points (the box is compared loosely); layout keys (gap, indent, align) are kept only
where the original shows them clearly.

The sample: 20 multiple-choice and 20 written questions from the modern papers, and the same from the old and
revised Higher papers together (one typesetting family), drawn with a fixed seed. Half of each stratum is the
development half; the other half is held out: tools report only its scores, never its diffs.
"""
import argparse, collections, json, os, random, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import load_json, save_json, load_pdf
from convert_common import (CONVERT_DIR, BANKS_PATH, banks, bank_ids, catalogue_ids, item_spec, load_draft, load_model,
                            walk, block_text, counted)

TRUTH_DIR = os.path.join(CONVERT_DIR, "truth")
SEED = 20261010
PER_STRATUM = 20


def truth_path(qid):
    return os.path.join(TRUTH_DIR, qid + ".json")


def load_truth(qid):
    return load_json(truth_path(qid))


def family(qid):
    return "modern" if qid.startswith("modern_") else "old"


def select():
    """the seeded, stratified sample -> truth_dev / truth_held banks (written into tools/convert_banks.json)"""
    strata = collections.defaultdict(list)
    for qid in catalogue_ids():
        strata[(family(qid), item_spec(qid)["type"])].append(qid)
    rng = random.Random(SEED)
    dev, held = [], []
    for key in sorted(strata):
        pick = rng.sample(strata[key], PER_STRATUM)
        dev += pick[::2]; held += pick[1::2]
        print(f"{key[0]:7} {key[1]:8} {len(strata[key]):4} questions -> {len(pick)}")
    b = banks()
    b["truth_dev"], b["truth_held"] = sorted(dev), sorted(held)
    with open(BANKS_PATH, "w") as f:
        json.dump(b, f, indent=1)
    print(f"truth_dev {len(dev)}, truth_held {len(held)}")


def strip(blocks):
    """a block list without the draft's private keys (raw glyphs, flags)"""
    out = []
    for b in blocks or []:
        if not isinstance(b, dict):
            continue
        b = {k: v for k, v in b.items() if k not in ("raw", "keep")}
        if b.get("t") == "table":
            b["rows"] = [[None if c is None else strip(c) for c in row] for row in b.get("rows", [])]
        elif b.get("t") in ("opts", "list"):
            b["items"] = [[letter, strip(bl)] for letter, bl in b.get("items", [])]
        elif b.get("t") == "brace":
            b["lines"], b["label"] = strip(b.get("lines")), strip(b.get("label"))
        out.append(b)
    return out


def init(qid):
    if os.path.exists(truth_path(qid)):
        print(f"{qid}: truth exists, left alone"); return
    d, m = load_draft(qid), load_model(qid)
    src = m or d
    out = {"id": qid, "status": "draft", "notes": "", "from": (m or {}).get("model", "draft"), "pieces": {}, "ms": {}}
    for name in d["order"]:
        p = (src["pieces"].get(name) or d["pieces"][name])
        out["pieces"][name] = {"blocks": strip(p.get("blocks"))}
    for name, r in d["ms"].items():
        r = src["ms"].get(name) or r
        out["ms"][name] = {"answer": strip(r.get("answer")), "mark": r.get("mark"), "guidance": strip(r.get("guidance"))}
    save_json(truth_path(qid), out)
    print(f"{qid}: started from {out['from']}")


def inspect(qid, only=None):
    """lines of text (baseline, x-range, font, size) and drawings (kind, box) of each piece and marking row"""
    import pymupdf
    spec = item_spec(qid)
    for kind, src, pieces in (("piece", spec["paper"], spec["pieces"]), ("ms", spec["ms_paper"], spec["ms"])):
        doc = load_pdf(src)
        for name, regions in pieces.items():
            if only and name != only and f"ms-{name}" != only:
                continue
            for reg in regions:
                page = doc[reg["page"]]
                r = pymupdf.Rect(reg["rect"])
                print(f"=== {kind} {name}  page {reg['page']}  region {[round(v, 1) for v in r]}")
                d = page.get_text("dict", clip=r)
                rows = []
                for b in d["blocks"]:
                    for l in b.get("lines", []):
                        for s in l["spans"]:
                            if s["text"].strip():
                                rows.append((round(s["origin"][1], 1), round(s["bbox"][0], 1), round(s["bbox"][2], 1), s["font"].split("+")[-1], round(s["size"], 1), s["text"]))
                for y, x0, x1, font, size, text in sorted(rows):
                    print(f"  y={y:6} x={x0:6}-{x1:6} {font[:24]:24} {size:4} {text!r}")
                for dr in page.get_drawings():
                    q = pymupdf.Rect(dr["rect"])
                    if q.intersects(r) and (q.width > 3 or q.height > 3):
                        print(f"  draw {dr['type']:2} {[round(v, 1) for v in q]}")


FORMAT_KEYS = {"p": {"runs"}, "math": {"tex"}, "fig": {"box", "page"}, "table": {"rows"}, "opts": {"items"}, "list": {"items"}, "brace": {"lines", "side"}}


def check(qid):
    """problems with a truth file: unknown block types, missing keys, letters not on the page"""
    t, d = load_truth(qid), load_draft(qid)
    if not t:
        return [f"no truth file"]
    probs = []
    for where, blocks, layer in [(f"piece {n}", p["blocks"], d["pieces"][n].get("layer", "") + " " + d["pieces"][n].get("fig_text", ""))
                                 for n, p in t["pieces"].items()] + \
                                [(f"ms {n} {col}", r[col], d["ms"][n].get("layer", "")) for n, r in t["ms"].items() for col in ("answer", "guidance")]:
        for b in walk(blocks):
            need = FORMAT_KEYS.get(b.get("t"))
            if need is None:
                probs.append(f"{where}: unknown block {b.get('t')!r}")
            elif need - set(b):
                probs.append(f"{where}: {b['t']} block lacks {sorted(need - set(b))}")
        extra = collections.Counter(counted(block_text(blocks))) - collections.Counter(counted(layer))
        if extra:
            probs.append(f"{where}: characters not in the text layer: {''.join(sorted(extra.elements()))[:60]}")
    if set(t["pieces"]) != set(d["pieces"]) or set(t["ms"]) != set(d["ms"]):
        probs.append("pieces or rows differ from the question's")
    return probs


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["select", "init", "inspect", "check"])
    ap.add_argument("target", nargs="?")
    ap.add_argument("piece", nargs="?")
    a = ap.parse_args()
    if a.cmd == "select":
        select()
    elif a.cmd == "inspect":
        inspect(a.target, a.piece)
    else:
        for qid in bank_ids(a.target):
            if a.cmd == "init":
                init(qid)
            else:
                probs = check(qid)
                print(f"{qid}: {'ok' if not probs else ''}" + "".join(f"\n  {p}" for p in probs))


if __name__ == "__main__":
    main()
