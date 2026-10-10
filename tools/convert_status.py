"""One line per question of a bank: model answer present (with how many pieces and rows it changed), check result,
judge verdict, the model's review notes.
  python tools/convert_status.py [dev|old|test|all|full]   (default: all)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import load_json as load
from convert_common import CONVERT_DIR, bank_ids


def main():
    bank = sys.argv[1] if len(sys.argv) > 1 else "all"
    rows = []
    for qid in bank_ids(bank):
        d = load(os.path.join(CONVERT_DIR, "draft", qid + ".json"))
        c = load(os.path.join(CONVERT_DIR, "checks", qid + ".json"))
        j = load(os.path.join(CONVERT_DIR, "judge", qid + ".json"))
        m = load(os.path.join(CONVERT_DIR, "model", qid + ".json"))
        review = [f"{n}: {p['review']}" for sec in ("pieces", "ms") for n, p in (m or {}).get(sec, {}).items() if p.get("review")]
        nflags = sum(len(p.get("flags", [])) for sec in ("pieces", "ms") for p in (d or {}).get(sec, {}).values())
        ch = (m or {}).get("changed", {}); nchanged = len(ch.get("pieces", [])) + len(ch.get("ms", []))
        rows.append((qid, "y" if d else "n", nflags, f"y({nchanged})" if m else "n", "ok" if c and c["ok"] else ("FAIL" if c else "—"),
                     "; ".join(c["failed"])[:70] if c and not c["ok"] else "", (j or {}).get("verdict", "—"),
                     "; ".join((j or {}).get("differences", []))[:80], " | REVIEW " + "; ".join(review) if review else ""))
    for r in rows:
        print(f"{r[0]:28} draft={r[1]} flags={r[2]:3} model={r[3]:5} checks={r[4]:4} judge={r[6]:9} {r[5]} {r[7]}{r[8]}")
    print(f"\n{len(rows)} items: drafts {sum(r[1] == 'y' for r in rows)}, model answers {sum(r[3].startswith('y') for r in rows)}, "
          f"checks ok {sum(r[4] == 'ok' for r in rows)}, judge identical {sum(r[6] == 'identical' for r in rows)}, "
          f"review notes {sum(bool(r[8]) for r in rows)}")


if __name__ == "__main__":
    main()
