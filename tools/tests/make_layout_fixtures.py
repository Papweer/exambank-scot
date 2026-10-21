"""Writes tools/tests/layout_fixtures.json: text objects of the test set with what the Python layout model places
(layout.place_runs), for tests/layout.test.mjs (the JavaScript twin must place them identically) and
test_layout_fixtures (the Python model must not change unnoticed). Rerun only when the model changes on purpose:
  .venv/bin/python tools/tests/make_layout_fixtures.py"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from converter import assemble, export, layout

HERE = os.path.dirname(__file__)
IDS = ["modern_2026_p1_q1", "modern_2025_p2_q10", "modern_2016_p2_q3", "modern_2026_p2_q3", "modern_2024_p2_q6",
       "old_higher_2010_p1_q10", "revised_higher_2013_p1_q24", "modern_2016_p2_q14", "modern_2019_p2_q4"]   # (a tracked line)


CODE = [   # runs in sqa-code, the code family, and in sqa-serif (the older papers' code, in Times): alone, and beside
           # text on one line
    [{"s": "Line 1  SET total TO 0", "font": "code"}],
    [{"s": "Line "}, {"s": "2", "b": 1}, {"s": "  "}, {"s": "FOR counter FROM 1 TO 10 DO", "font": "code"}, {"lb": 1},
     {"s": "    SET total TO total + counter", "font": "code", "i": 1}],
    [{"s": "Line 3", "font": "serif"}, {"s": "  "}, {"s": "IF <adjacent items> THEN", "font": "serif", "i": 1}, {"lb": 1},
     {"s": "The "}, {"s": "SensorValve", "font": "serif"}, {"s": " class"}],
]


def code_cases(style):
    return [{"id": f"code/{k}", "style": style, "section": {"t": "text", "id": f"c{k}", "x": 0.0, "y": 0.0, "w": 300.0,
                                                          "paras": [{"runs": runs}]}} for k, runs in enumerate(CODE)]


def cases():
    qs = [assemble.question(qid) for qid in IDS]
    for q in qs:
        export.maths_cache(q)                              # formulas measured as typeset (the site's widths)
    out = []
    for q in qs:
        for key, style_key in (("pieces", "style"), ("ms", "ms_style")):
            for piece in q.get(key, {}).values():
                for o in _texts(piece["row"]["body"]["objects"] if "row" in piece else piece["objects"]):
                    out.append({"id": f"{q['id']}/{o['id']}", "style": q[style_key], "section": o})
    return out + code_cases(qs[0]["style"])


def _texts(objects):
    """the text objects among these, those in groups (options, figures) and table cells too"""
    for o in objects:
        if o["t"] == "text":
            yield o
        yield from _texts(o.get("children", []))
        for cell in o.get("cells", []):
            yield from _texts(cell.get("children", []))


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
