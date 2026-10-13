"""Writes tools/tests/layout_fixtures.json: text objects of the test set with what the Python layout model places
(layout.place_runs), for tests/layout.test.mjs (the JavaScript twin must place them identically) and
test_layout_fixtures (the Python model must not change unnoticed). Rerun only when the model changes on purpose:
  .venv/bin/python tools/tests/make_layout_fixtures.py"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from converter import assemble, export, layout

HERE = os.path.dirname(__file__)
IDS = ["modern_2026_p1_q1", "modern_2025_p2_q10", "modern_2016_p2_q3", "modern_2026_p2_q3", "modern_2024_p2_q6",
       "old_higher_2010_p1_q10", "revised_higher_2013_p1_q24"]


def cases():
    qs = [assemble.question(qid) for qid in IDS]          # all re-set before any formula is typeset (re-setting
    for q in qs:                                          # measures formulas by their printed boxes until then)
        export.maths_cache(q)                              # formulas measured as typeset
    out = []
    for q in qs:
        for key, style_key in (("pieces", "style"), ("ms", "ms_style")):
            for piece in q.get(key, {}).values():
                for o in (piece["row"]["body"]["objects"] if "row" in piece else piece["objects"]):
                    if o["t"] == "text":
                        out.append({"id": f"{q['id']}/{o['id']}", "style": q[style_key], "section": o})
    return out


def placed(section, style):
    return [{"x": round(p["x"], 4), "baseline": round(p["baseline"], 4), "width": round(p["width"], 4),
             "runs": [[round(r["x"], 4), round(r["width"], 4)] for r in p["runs"]]} for p in layout.place_runs(section, style)]


if __name__ == "__main__":
    cs = cases()
    for c in cs:
        c["expect"] = placed(c["section"], c["style"])
    maths = {k: {"w": v["w"], "h": v["h"], "d": v["d"]} for k, v in sorted(layout.MATHS.items())}
    with open(os.path.join(HERE, "layout_fixtures.json"), "w") as fh:
        json.dump({"maths": maths, "cases": cs}, fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    print(len(cs), "cases")
