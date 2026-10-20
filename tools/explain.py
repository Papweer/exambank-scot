"""One question as the converter reads it, in text: what to look at before reaching into the converter's internals
(docs/converter.md, "Running"; the review page shows the same drawn, tools/devsite/review.html).

  COURSE=<course> .venv/bin/python tools/explain.py ID [--side paper|ms] [--piece KEY] [--formulas] [--glyphs]
                                                        [--match TEXT] [--rows]

  default     the question's pieces and their regions, each text's lines with its formulas inline as ⟦LaTeX⟧, and
              the slots (number, labels, marks)
  --formulas  every formula: where it is, how it was read (rules, model, hand), its LaTeX, its size and own settings,
              and the maths check's verdict
  --glyphs    with each formula listed, its printed glyphs: character, font family, size (and share of the formula's),
              baseline offset from the formula's (pt, down), box
  --match     only the formulas whose LaTeX or printed text holds TEXT
  --rows      each marking row: its columns (role, width, printed title), its max mark, its rules
"""
import argparse, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from converter import spec as spec_mod, checks
from converter.sections import sections, style_of, each_formula
from converter.maths_model import choose, key_of
from converter.page import pages
from converter.faces import family


def _box(b):
    return "[" + ", ".join(f"{v:.1f}" for v in b) + "]"


def _text(runs):
    out = []
    for r in runs:
        if r.get("ph"):
            out.append("⟦" + (r.get("tex") or r["ph"]["text"]) + "⟧")
        elif r.get("tab"):
            out.append("⇥")
        elif r.get("lb") or r.get("br"):
            out.append(" ⏎ ")
        else:
            out.append(r.get("s", ""))
    return "".join(out)


def overview(sp, secs, args):
    print(f"{sp['id']}  {sp['type']}  parts: {', '.join(p['label'] for p in sp['parts']) or '-'}"
          + (f"  answer {sp['answer']}" if sp.get("answer") else ""))
    for side, pieces in (("paper", sp["pieces"]), ("ms", sp["ms_pieces"])):
        if args.side not in (None, side):
            continue
        src = sp["paper"] if side == "paper" else sp["ms"]
        for p in pieces:
            if args.piece not in (None, p["key"]):
                continue
            regions = "; ".join(f"p{r['page']} {_box(r['rect'])}" for r in p["regions"])
            print(f"\n{side} {p['key']}  ({src}: {regions})")
            for sec in secs[side].get(p["key"], []):
                print(f"  text at {sec['x']:.1f},{sec['y']:.1f} w {sec['w']:.1f}" + (f" turned {sec['rot']}°" if "rot" in sec else ""))
                for para in sec["paras"]:
                    print("    " + _text(para["runs"])[:400])
    from converter.slots import slots
    print("\nslots: " + "; ".join(f"{s['kind']} {s.get('part') or ''} {s['text']!r} ({'paper' if s['doc'] == sp['paper'] else 'ms'} "
                                  f"p{s['page']})" for s in slots(sp)))


def formulas(sp, secs, args):
    verdict = {b["key"]: b["why"] for b in checks.maths(sp, secs)["bad"]}
    for side, key, src, sec, ph, _ in each_formula(sp, secs):
        if args.side not in (None, side) or args.piece not in (None, key):
            continue
        style = style_of(src)
        tex, how, _ = choose(src, sec["page"], ph, style["size"])
        if args.match and args.match not in tex and args.match not in ph["text"]:
            continue
        k = key_of(src, sec["page"], ph)
        own = {n: ph[n] for n in ("ss", "num", "arrow", "outline") if ph.get(n)}
        print(f"\n{side} {key} p{sec['page']} {_box(ph['box'])}  {how}  size {ph['size']:.2f}"
              + (f"  {own}" if own else "") + f"\n  {tex}\n  printed: {ph['text']}\n  check: {verdict.get(k, 'ok')}"
              + f"\n  key: {k}")
        if args.glyphs:
            by_n = {g["n"]: g for g in pages(src)[sec["page"]]["glyphs"]}
            for n in sorted(ph["glyphs"], key=lambda n: by_n[n]["bb"][0] if n in by_n else 0):
                g = by_n.get(n)
                if g is None:
                    continue
                print(f"    {ph['chars'].get(n, g['c'])!r:6} {family(g['f']):12} {g['sz']:6.2f} ({g['sz'] / ph['size']:.2f})"
                      f"  base {g['y'] - ph['y']:+6.2f}  {'b' if g['b'] else ' '}{'i' if g['i'] else ' '}  {_box(g['bb'])}")
            for d in ph.get("drawn", []):
                print(f"    {d['c']!r:6} drawn        {_box(d['bb'])}")
            if ph["drawings"]:
                print(f"    drawings: {ph['drawings']}")


def rows(sp, args):
    from convert import Build
    q = Build(sp["id"]).question
    for key, piece in (q.get("ms") or {}).items():
        if args.piece not in (None, key):
            continue
        tables = [o for o in piece["objects"] if o["t"] == "table"]
        shapes = [o for o in piece["objects"] if o["t"] == "shape"]
        print(f"ms {key}: marks {piece.get('marks')}; frame {piece['w']:.1f} x {piece['h']:.1f}, {len(piece['objects'])} objects; "
              + "; ".join(f"table at {t['x']:.1f},{t['y']:.1f} cols {[round(c) for c in t['cols']]} rows {[round(r) for r in t['rows']]}"
                          for t in tables) + (f"; {len(shapes)} lines" if shapes else ""))
    head = q.get("ms_head")
    if head and args.piece is None:
        print(f"ms head: frame {head['w']:.1f} x {head['h']:.1f}, {len(head['objects'])} objects")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("id")
    ap.add_argument("--side", choices=("paper", "ms"))
    ap.add_argument("--piece")
    ap.add_argument("--formulas", action="store_true")
    ap.add_argument("--glyphs", action="store_true")
    ap.add_argument("--match")
    ap.add_argument("--rows", action="store_true")
    args = ap.parse_args()
    sp = spec_mod.spec(args.id)
    secs = sections(sp)
    if args.formulas or args.glyphs or args.match:
        formulas(sp, secs, args)
    elif args.rows:
        rows(sp, args)
    else:
        overview(sp, secs, args)


if __name__ == "__main__":
    main()
