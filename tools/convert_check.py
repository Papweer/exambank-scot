"""Phase 4, step 3: the automatic checks on a converted item (the model's answer, or the draft when there is none).

  python tools/convert_check.py dev            -> tools/convert/checks/<id>.json  {ok, failed: [..], detail: {..}}

Checks, each failure sending the item to review:
  layer      the letters and digits of every piece and marking row match the text layer as a multiset
             (after normalising the symbol fonts and the decimal points; a � in the layer is a wildcard)
  katex      every LaTeX fragment compiles (tools/js/katex_check.mjs)
  numbers    numbers that the marking row shares with the question are spelt the same in both
  structure  every piece and marking row of the draft is present; figures are the draft's own, unchanged
"""
import argparse, collections, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import TOOLS_DIR, load_json, save_json
from convert_common import CONVERT_DIR, bank_ids, load_draft, load_model, block_text, counted, out_path, canon, walk


def texs(blocks):
    for b in walk(blocks):
        if b.get("t") == "math":
            yield b.get("tex", "")
        if b.get("t") == "p":
            for r in b.get("runs", []):
                if "tex" in r:
                    yield r["tex"]


def layer_check(layer, blocks, fig_text=""):
    """-> None when the multiset of letters and digits matches, else a description. Extra characters are allowed
    when a figure's labels account for them (the model may restate a label the figure crop lost)."""
    want = collections.Counter(counted(layer))
    have = collections.Counter(counted(block_text(blocks)))
    wild = canon(layer).count("\ufffd")
    missing = want - have
    extra = have - want - collections.Counter(counted(fig_text))
    n_extra = sum(extra.values())
    if not missing and n_extra <= wild:
        return None
    desc = []
    if missing:
        desc.append("missing " + "".join(f"{c}×{n}" if n > 1 else c for c, n in sorted(missing.items())))
    if n_extra > wild:
        desc.append("extra " + "".join(f"{c}×{n}" if n > 1 else c for c, n in sorted(extra.items())))
    return "; ".join(desc)


NUM_RE = re.compile(r"\d+(?:[.·]\d+)+")


def numbers_check(item, draft):
    """numbers (with a decimal part) that appear in both a part and its marking row must agree in spelling"""
    failed = []
    for name, row in item.get("ms", {}).items():
        q_blocks = item["pieces"].get(name, {}).get("blocks") if name in item["pieces"] else None
        if q_blocks is None:
            continue
        nums = lambda text: {n.replace("·", ".") for n in NUM_RE.findall(canon(text))}
        qn = nums(block_text(q_blocks))
        rn = nums(block_text(row.get("answer", [])) + " " + block_text(row.get("guidance", [])))
        layer_q = nums(draft["pieces"][name]["layer"])
        for n in rn & qn:
            if n not in layer_q:
                failed.append(f"{name}: {n} not in the question's text layer")
    return failed


def katex_check(fragments):
    if not fragments:
        return []
    r = subprocess.run(["node", os.path.join(TOOLS_DIR, "js", "katex_check.mjs")], input=json.dumps(fragments), capture_output=True, text=True)
    if r.returncode != 0:
        return [f"katex check did not run: {r.stderr[:200]}"]
    return json.loads(r.stdout)


def structure_check(item, draft):
    failed = []
    for name in draft["order"]:
        if name not in item.get("pieces", {}):
            failed.append(f"piece {name} missing")
    for name in draft["ms"]:
        if draft["ms"][name]["png"] and name not in item.get("ms", {}):
            failed.append(f"marking row {name} missing")
    draft_figs = {b["file"] for p in draft["pieces"].values() for b in walk(p["blocks"]) if b["t"] == "fig"}
    draft_figs |= {b["file"] for r in draft["ms"].values() for b in walk(r["answer"] + r["guidance"]) if b["t"] == "fig"}
    item_figs = {b.get("file") for p in item.get("pieces", {}).values() for b in walk(p.get("blocks")) if b.get("t") == "fig"}
    item_figs |= {b.get("file") for r in item.get("ms", {}).values() for b in walk(r.get("answer", []) + r.get("guidance", [])) if b.get("t") == "fig"}
    for f in item_figs - draft_figs:
        failed.append(f"figure {f} is not one of the draft's crops")
    sizes = {b["file"]: (b["w"], b["h"]) for p in draft["pieces"].values() for b in walk(p["blocks"]) if b["t"] == "fig"}
    sizes.update({b["file"]: (b["w"], b["h"]) for r in draft["ms"].values() for b in walk(r["answer"] + r["guidance"]) if b["t"] == "fig"})
    for f in draft_figs - item_figs:
        if min(sizes.get(f, (99, 99))) >= 20:                       # slivers (a brace, a rule) may go
            failed.append(f"figure {f} dropped")
    return failed


def check(qid, store="model"):
    """the checks on the answer in tools/convert/<store>/ (the draft when there is none); results to checks/ for
    the default store, checks-<model>/ for another model's"""
    draft = load_draft(qid)
    model = load_json(os.path.join(CONVERT_DIR, store, qid + ".json")) if store != "model" else load_model(qid)
    item = model if model else {"pieces": {n: {"blocks": p["blocks"]} for n, p in draft["pieces"].items()},
                                "ms": {n: {"answer": r["answer"], "mark": r["mark"], "guidance": r["guidance"]} for n, r in draft["ms"].items()}}
    failed, detail = [], {"source": "model" if model else "draft"}
    for name, p in draft["pieces"].items():
        blocks = item["pieces"].get(name, {}).get("blocks", [])
        bad = layer_check(p["layer"], blocks, p.get("fig_text", ""))
        if bad:
            failed.append(f"layer {name}: {bad}")
    for name, r in draft["ms"].items():
        row = item.get("ms", {}).get(name, {})
        bad = layer_check(r["layer"], row.get("answer", []) + row.get("guidance", []))
        if bad:
            failed.append(f"layer ms {name}: {bad}")
    frags = [t for p in item["pieces"].values() for t in texs(p.get("blocks"))] + \
            [t for r in item.get("ms", {}).values() for t in texs(r.get("answer", []) + r.get("guidance", []))]
    errs = katex_check(frags)
    for t, e in zip(frags, errs):
        if e:
            failed.append(f"katex: {t[:60]} → {e}")
    failed += numbers_check(item, draft)
    failed += structure_check(item, draft)
    detail["latex_fragments"] = len(frags)
    result = {"ok": not failed, "failed": failed, "detail": detail}
    save_json(out_path("checks" if store == "model" else "checks-" + store[len("model-"):], qid + ".json"), result)
    return result


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("bank")
    ap.add_argument("--model", help="check another model's answers (tools/convert/model-<name>/), e.g. claude-sonnet-5")
    a = ap.parse_args()
    for q in bank_ids(a.bank):
        r = check(q, "model-" + a.model if a.model else "model")
        print(f"{q}: {'ok' if r['ok'] else 'FAILED'}" + ("" if r["ok"] else "\n  " + "\n  ".join(r["failed"])))
