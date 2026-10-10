"""What the model changed: the draft against the model's answer, piece by piece, as a readable diff.

  python tools/convert_diff.py paper2                       the default store (tools/convert/model/)
  python tools/convert_diff.py paper2 --model claude-sonnet-5   another model's store (model-<name>/)
  python tools/convert_diff.py paper2 --notes               only the model's notes and review remarks

Blocks are printed one per line in the form convert_draft.py --show uses (runs with **bold** / *italic* / ^sup
/ _sub, maths as $$ tex, figures, tables); only the pieces and rows the answer lists as changed are shown.
Use it after a model run to find what the draft got wrong, before fixing the draft rather than the answers."""
import argparse, difflib, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import load_json
from convert_common import CONVERT_DIR, bank_ids, load_draft, block_text
from convert_draft import fmt_run


def lines_of(blocks, ind=""):
    out = []
    for b in blocks or []:
        t = b.get("t")
        lay = "".join(f"[{k}={b[k]}]" for k in ("align", "indent", "gap", "keep") if k in b)
        if t == "p":
            out.append(ind + lay + "".join(fmt_run(r) for r in b.get("runs", [])))
        elif t == "math":
            out.append(ind + lay + "$$ " + (b.get("tex") or ""))
        elif t == "fig":
            out.append(ind + f"[fig {b.get('file')} {b.get('w')}x{b.get('h')} {b.get('align', '')}]")
        elif t == "table":
            out.append(ind + "[table]")
            for row in b.get("rows", []):
                out.append(ind + "  | " + " | ".join("∅" if c is None else block_text(c).strip() + "".join(f"[{x.get('align')}]" for x in c if x.get("align")) for c in row))
        elif t in ("opts", "list"):
            for letter, bl in b.get("items", []):
                out.append(ind + f"{letter}  " + " / ".join(lines_of(bl)))
        elif t == "brace":
            out.append(ind + f"[brace {b.get('side')}] " + " / ".join(lines_of(b.get("label"))))
            out += lines_of(b.get("lines"), ind + "  ")
    return out


def show_diff(title, a, b):
    d = [l for l in difflib.unified_diff(lines_of(a), lines_of(b), "draft", "model", lineterm="", n=1) if not l.startswith(("---", "+++"))]
    print(f"  --- {title}")
    for l in d:
        print("     " + l)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("bank")
    ap.add_argument("--model", help="another model's store, e.g. claude-sonnet-5")
    ap.add_argument("--notes", action="store_true")
    a = ap.parse_args()
    store = "model-" + a.model if a.model else "model"
    for qid in bank_ids(a.bank):
        d, m = load_draft(qid), load_json(os.path.join(CONVERT_DIR, store, qid + ".json"))
        if not d or not m:
            continue
        ch = m.get("changed", {"pieces": [], "ms": []})
        if not ch["pieces"] and not ch["ms"]:
            continue
        print(f"== {qid}  ({m.get('model')}, out {m.get('usage', {}).get('output_tokens', '?')} tokens)")
        for n in ch["pieces"]:
            p = m["pieces"].get(n, {})
            for k in ("notes", "review"):
                if p.get(k):
                    print(f"  {n} {k}: {p[k]}")
            if not a.notes:
                show_diff(n, d["pieces"][n]["blocks"], p.get("blocks"))
        for n in ch["ms"]:
            r = m["ms"].get(n, {})
            for k in ("notes", "review"):
                if r.get(k):
                    print(f"  ms {n} {k}: {r[k]}")
            if not a.notes:
                for col in ("answer", "guidance"):
                    if lines_of(d["ms"][n][col]) != lines_of(r.get(col)):
                        show_diff(f"ms {n} {col}", d["ms"][n][col], r.get(col))
                if d["ms"][n].get("mark") != r.get("mark"):
                    print(f"  --- ms {n} mark: {d['ms'][n].get('mark')} -> {r.get('mark')}")


if __name__ == "__main__":
    main()
