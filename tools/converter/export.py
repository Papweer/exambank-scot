"""Content -> the site's question files (docs/converter_plan.md, "The rendering core needed now").

  dev(ids) -> paths: the development export, courses/<course>/review/site/q/<id>.json (not in git), which the
              development pages (tools/devsite/) load exactly as the site will load its own export
Milestone 3 exports what assembly gives (text, formula placeholders, slots with the original's text in `_fill`);
export_site.py will reuse this for the site (maths cache, drawing files) once the converter is complete.
"""
import json, os
from common import COURSE_DIR
from converter import assemble, checks, layout, drawings

DEV_DIR = os.path.join(COURSE_DIR, "review", "site")


def maths_cache(q):
    """{key: {"w", "h", "d", "svg"}} of the question's formulas, typeset by MathJax (tools/mathcheck.mjs); also put in
    layout.MATHS, so the converter measures them as the site does"""
    jobs = {}
    for key, style_key in (("pieces", "style"), ("ms", "ms_style")):
        for piece in q.get(key, {}).values():
            for o, _, _ in assemble.walk(piece["objects"]):
                for para in o.get("paras", []):
                    for r in para["runs"]:
                        if "tex" in r:
                            k = layout.maths_key(r, q[style_key])
                            jobs.setdefault(k, {"id": k, "tex": r["tex"], "size": layout.size(r, q[style_key]),
                                                **({"script": r["ss"]} if r.get("ss") else {})})
    res = checks.typeset([j for k, j in sorted(jobs.items()) if k not in layout.MATHS])
    for k, r in res.items():
        layout.MATHS[k] = {"w": round(r["w"], 3), "h": round(r["h"], 3), "d": round(r["d"], 3), "svg": r.get("svg", ""),
                           "ok": r["ok"]}
    return {k: layout.MATHS[k] for k in sorted(jobs)}


def figures_out(q):
    """each figure's drawing file, next to the question file (drawings.py), and its check in the figure's `_check`"""
    os.makedirs(os.path.join(DEV_DIR, "q", q["id"]), exist_ok=True)
    for key in ("pieces", "ms"):
        for piece in q.get(key, {}).values():
            for o, _, _ in assemble.walk(piece["objects"]):
                if o["t"] == "group" and o.get("role") == "figure":
                    img = o["children"][0]
                    data, check = drawings.drawing(o["_src"]["doc"], o["_src"]["page"], o["_box"], img["src"].rsplit(".", 1)[1])
                    with open(os.path.join(DEV_DIR, img["src"]), "wb") as fh:
                        fh.write(data.encode() if isinstance(data, str) else data)
                    o["_check"] = check


def dev(ids):
    os.makedirs(os.path.join(DEV_DIR, "q"), exist_ok=True)
    paths = []
    for qid in ids:
        q = assemble.question(qid)
        q["maths"] = maths_cache(q)
        figures_out(q)
        path = os.path.join(DEV_DIR, "q", f"{qid}.json")
        with open(path, "w") as fh:
            json.dump(q, fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        paths.append(path)
    return paths
