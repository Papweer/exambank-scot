"""Content -> the site's question files (docs/converter_plan.md, "The rendering core needed now").

  dev(ids) -> paths: the development export, courses/<course>/review/site/q/<id>.json (not in git), which the
              development pages (tools/devsite/) load exactly as the site will load its own export
Milestone 3 exports what assembly gives (text, formula placeholders, slots with the original's text in `_fill`);
export_site.py will reuse this for the site (maths cache, drawing files) once the converter is complete.
"""
import json, os
from common import COURSE_DIR
from converter import assemble

DEV_DIR = os.path.join(COURSE_DIR, "review", "site")


def dev(ids):
    os.makedirs(os.path.join(DEV_DIR, "q"), exist_ok=True)
    paths = []
    for qid in ids:
        q = assemble.question(qid)
        path = os.path.join(DEV_DIR, "q", f"{qid}.json")
        with open(path, "w") as fh:
            json.dump(q, fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        paths.append(path)
    return paths
