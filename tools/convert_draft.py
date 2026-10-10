"""Phase 4, step 1: the automatic draft of each question as text blocks (docs/draft_redesign.md; the stages are the
modules of tools/typeset/).

  python tools/convert_draft.py truth_dev           a bank (tools/convert_banks.json), or full, or one question id
  python tools/convert_draft.py truth_dev --show    also print each draft as readable text
  python tools/convert_draft.py full -j 8           eight processes

Writes tools/convert/draft/<id>.json, the figure crops (fig/<id>/) and the originals rendered for the review
(png/<id>/). Score the drafts with convert_score.py."""
import argparse, os, sys, traceback
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from convert_common import bank_ids, block_text

_R = None


def one(qid, write=True):
    global _R
    from typeset import draft as D
    if _R is None and write:
        _R = D.renderer()
    try:
        item = D.draft(qid, _R, write)
        n = sum(len(p["flags"]) for p in item["pieces"].values()) + sum(len(r["flags"]) for r in item["ms"].values())
        return qid, None, item if not write else None, n
    except Exception:
        return qid, traceback.format_exc(), None, 0


def show(item):
    def fmt(blocks, ind="  "):
        out = []
        for b in blocks or []:
            lay = "".join(f"[{k}={b[k]}]" for k in ("align", "indent", "gap") if k in b)
            if b["t"] == "p":
                out.append(ind + lay + "".join(fmt_run(r) for r in b["runs"]))
            elif b["t"] == "math":
                out.append(ind + lay + "$$ " + b["tex"])
            elif b["t"] == "fig":
                out.append(ind + f"[fig {b.get('file')} {b.get('box')} {b.get('align')}]")
            elif b["t"] == "table":
                out.append(ind + "[table]")
                for row in b["rows"]:
                    out.append(ind + "  | " + " | ".join("∅" if c is None else block_text(c).strip() for c in row))
            elif b["t"] in ("opts", "list"):
                for letter, bl in b["items"]:
                    out.append(ind + f"{letter}  " + " / ".join(fmt(bl, "")))
            elif b["t"] == "brace":
                out.append(ind + f"[brace {b['side']}] " + " / ".join(fmt(b['label'], "")))
                out += fmt(b["lines"], ind + "  ")
        return out
    lines = [f"=== {item['id']} ({item['type']})"]
    for name in item["order"]:
        p = item["pieces"][name]
        lines.append(f"--- {name}" + (f"   flags: {[f['code'] for f in p['flags']]}" if p["flags"] else ""))
        lines += fmt(p["blocks"])
    for name, r in item["ms"].items():
        lines.append(f"--- ms {name}  mark={r['mark']}" + (f"   flags: {[f['code'] for f in r['flags']]}" if r["flags"] else ""))
        lines += fmt(r["answer"])
        if r["guidance"]:
            lines.append("  guidance:")
            lines += fmt(r["guidance"], "    ")
    return "\n".join(lines)


def fmt_run(r):
    if "tex" in r:
        return f"${r['tex']}$"
    s = r["s"]
    if r.get("sup"): s = "^" + s
    if r.get("sub"): s = "_" + s
    if r.get("u"): s = f"__{s}__"
    if r.get("b"): s = f"**{s}**"
    if r.get("i"): s = f"*{s}*"
    return s


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("bank")
    ap.add_argument("--show", action="store_true")
    ap.add_argument("-j", type=int, default=os.cpu_count())
    a = ap.parse_args()
    ids = bank_ids(a.bank)
    failed = []
    with ProcessPoolExecutor(max_workers=max(1, min(a.j, len(ids)))) as ex:
        for qid, err, _, nflags in ex.map(one, ids, chunksize=1):
            if err:
                failed.append(qid); print(f"{qid}: FAILED\n{err}")
    print(f"{len(ids) - len(failed)} drafted, {len(failed)} failed")
    if a.show:
        from common import load_json
        from convert_common import CONVERT_DIR
        for qid in ids:
            item = load_json(os.path.join(CONVERT_DIR, "draft", qid + ".json"))
            if item:
                print(show(item))


if __name__ == "__main__":
    main()
