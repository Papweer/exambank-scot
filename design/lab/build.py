"""Builds the design lab (docs/editor_plan.md, "Order of work", step 4): a page with the shared app (app.js), the
decided structure (structure.css), the navigation bar (nav.js, nav.css), the page in its design round with what is
still open as options (now Browse: browse.js, browse.css, options.json), the prototype's own controls (proto.css),
sqa-font, the rendering core (site/js/core) and the course index inlined; the questions themselves in one file per
paper (build/data/<paper>.json, with their drawings), fetched as the page needs them. Published as a private link
with the paper files beside it, so it can be tried on a tablet.
    .venv/bin/python design/lab/build.py     -> design/lab/build/browse.html, design/lab/build/data/*.json
Drawings over HEAVY bytes (photographs and dense plots drawn as paths, 39 files, 24 MB together) go in as JPEG
images here, to keep the prototype small; the site draws every drawing from its vector file.
"""
import base64
import json
import re
from pathlib import Path

import pymupdf

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
SITE = ROOT / "site"
DATA = SITE / "data" / "higher-physics"
OUT = HERE / "build" / "browse.html"
PAPERS = HERE / "build" / "data"
CORE = ["fontmetrics", "maths", "layout", "piece", "scheme"]     # in dependency order
HEAVY = 150_000
COMMANDS = r"\b(State|Calculate|Determine|Explain|Describe|Show that|Sketch|Suggest|Estimate|Name|Identify|Complete|Draw|Use|Using|Compare|Justify|Predict|Comment|Plot)\b"
INDEX_KEYS = ["id", "source", "type", "marks", "unit", "topics", "kind", "difficulty", "in_spec", "summary_clean", "formulas", "answer", "family", "parts"]


def bundle_core():
    """The core's ES modules as one script: each module a function scope returning its exports, imports read from
    the modules before it (the core's imports are all `import { … } from "./x.js"`)."""
    out = ["const CORE = {};"]
    for name in CORE:
        src = (SITE / "js" / "core" / f"{name}.js").read_text()
        src = re.sub(r'^import \{([^}]*)\} from "\./(\w+)\.js";',
                     lambda m: f"const {{{m.group(1)}}} = CORE.{m.group(2)};", src, flags=re.M)
        exports = re.findall(r"^export (?:async )?(?:function|const|let) (\w+)", src, flags=re.M)
        src = re.sub(r"^export ", "", src, flags=re.M)
        out.append(f"CORE.{name} = (() => {{\n{src}\nreturn {{ {', '.join(exports)} }};\n}})();")
    return "\n".join(out)


def data_uri(data, mime):
    return f"data:{mime};base64,{base64.b64encode(data).decode()}"


def drawing(src):
    """A drawing for the paper files: the SVG's text, or a JPEG (as a data URI) for a heavy one."""
    path = DATA / src
    if not src.endswith(".svg"):
        return data_uri(path.read_bytes(), "image/png")
    if path.stat().st_size <= HEAVY:
        return path.read_text()
    page = pymupdf.open(path)[0]
    return data_uri(page.get_pixmap(matrix=pymupdf.Matrix(2, 2), alpha=False).tobytes("jpeg", jpg_quality=82), "image/jpeg")


def count_objects(obj, kind):
    if isinstance(obj, dict):
        return (obj.get("t") == kind) + sum(count_objects(v, kind) for v in obj.values())
    if isinstance(obj, list):
        return sum(count_objects(v, kind) for v in obj)
    return 0


def drawings_of(obj, out):
    if isinstance(obj, dict):
        if obj.get("t") == "img" and obj.get("src", "").startswith("q/"):
            out.add(obj["src"])
        for v in obj.values():
            drawings_of(v, out)
    elif isinstance(obj, list):
        for v in obj:
            drawings_of(v, out)


def write_papers(index, derived):
    """One file per paper: its questions in full and their drawings ({questions: {id: q}, figs: {src: drawing}}); what
    Browse can filter by that the index lacks goes into `derived`: drawings and tables in the question."""
    PAPERS.mkdir(parents=True, exist_ok=True)
    for old in PAPERS.glob("*.json"):
        old.unlink()
    by_paper = {}
    for e in index:
        by_paper.setdefault(e["source"]["paper"], []).append(e["id"])
    sizes = {}
    for paper, ids in by_paper.items():
        questions, srcs = {}, set()
        for qid in ids:
            q = json.loads((DATA / "q" / f"{qid}.json").read_text())
            drawings_of(q, srcs)
            questions[qid] = q
            derived[qid] = {"figs": count_objects(q["pieces"], "img"), "tables": count_objects(q["pieces"], "table")}
        chunk = {"questions": questions, "figs": {src: drawing(src) for src in sorted(srcs)}}
        out = PAPERS / f"{paper}.json"
        out.write_text(json.dumps(chunk, ensure_ascii=False, separators=(",", ":")))
        sizes[paper] = out.stat().st_size
    return sizes


def main():
    index = json.loads((DATA / "index.json").read_text())
    families = json.loads((DATA / "families.json").read_text())
    taxonomy = json.loads((DATA / "taxonomy.json").read_text())
    search = json.loads((DATA / "search.json").read_text())
    derived = {}
    sizes = write_papers(index, derived)
    for qid, text in search.items():                      # (the command words the question uses, its length)
        derived[qid]["words"] = len(text.split())
        derived[qid]["commands"] = sorted({"Use" if w == "Using" else w for w in re.findall(COMMANDS, text)})
    data = {
        "index": [{k: e[k] for k in INDEX_KEYS} for e in index],
        "search": search,
        "families": families,
        "taxonomy": {k: taxonomy[k] for k in ("units", "topics", "kinds", "series", "formulas")},
        "derived": derived,
        "total": len(index),
        "papers": sorted(sizes),
        "metrics": json.loads((SITE / "fonts" / "sqa-font-metrics.json").read_text()),
    }
    fonts = "\n".join(
        f'@font-face {{ font-family: "sqa-font"; src: url("{data_uri((SITE / "fonts" / f"sqa-font-{face}.ttf").read_bytes(), "font/ttf")}"); '
        f"font-weight: {w}; font-style: {s}; }}"
        for face, w, s in [("Regular", "normal", "normal"), ("Bold", "bold", "normal"),
                           ("Italic", "normal", "italic"), ("BoldItalic", "bold", "italic")])
    js = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    page = (HERE / "page.html").read_text()
    page = (page.replace("/*FONTS*/", fonts)
                .replace("/*STRUCTURE_CSS*/", (HERE / "structure.css").read_text())
                .replace("/*NAV_CSS*/", (HERE / "nav.css").read_text() + "\n" + (HERE / "browse.css").read_text())
                .replace("/*PROTO_CSS*/", (HERE / "proto.css").read_text())
                .replace("/*CORE*/", bundle_core())
                .replace("/*DATA*/", js(data))
                .replace("/*OPTIONS*/", (HERE / "options.json").read_text().replace("</", "<\\/"))
                .replace("/*APP*/", "\n".join((HERE / f).read_text() for f in ("app.js", "nav.js", "browse.js"))))
    OUT.write_text(page)
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size / 1e6:.1f} MB; {len(sizes)} paper files, "
          f"{sum(sizes.values()) / 1e6:.1f} MB (largest {max(sizes.values()) / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
