"""Builds the design lab (docs/editor_plan.md, "Order of work", step 4): a page with the shared app (app.js), the
decided structure (structure.css), the navigation bar (nav.js, nav.css), the page in its design round with what is
still open as options (now colours: themes.js, themes.css, options.json; Browse, Practice, the paper builder and My
library decided: browse.js, practice.js, builder.js, library.js and their stylesheets),
the prototype's own controls (proto.css), sqa-font, the rendering core (site/js/core) and the course index inlined
(with the relationships typeset by the converter's MathJax from relationships.json, and the command words each
question uses); the questions themselves in one file per paper (build/data/<paper>.json, with their drawings), fetched as the page needs them, and the data and
relationships sheets' pages (build/data/res/). It runs locally (the paper files are fetched, so it needs a server);
a tablet on the same network opens it at this computer's address:
    .venv/bin/python design/lab/build.py     -> design/lab/build/index.html, design/lab/build/data/
    python3 -m http.server 8100 -d design/lab/build      then open http://localhost:8100
Drawings over HEAVY bytes (photographs and dense plots drawn as paths, 39 files, 24 MB together) go in as JPEG
images here, to keep the prototype small; the site draws every drawing from its vector file.
"""
import base64
import json
import re
import sys
from pathlib import Path

import pymupdf

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
SITE = ROOT / "site"
DATA = SITE / "data" / "higher-physics"
OUT = HERE / "build" / "index.html"
PAPERS = HERE / "build" / "data"
CORE = ["fontmetrics", "maths", "layout", "piece", "scheme"]     # in dependency order
HEAVY = 150_000
COMMANDS = [                                              # command words that ask for the same thing, as one choice
    ("calculate", "Calculate or determine", r"\b(Calculate|Determine|Estimate)\b"),
    ("state", "State, name or identify", r"\b(State|Name|Identify|Give)\b"),
    ("explain", "Explain or justify", r"\b(Explain|Justify)\b"),
    ("show", "Show that", r"\bShow (that|by)\b"),
    ("describe", "Describe", r"\bDescribe\b"),
    ("suggest", "Suggest or predict", r"\b(Suggest|Predict)\b"),
    ("draw", "Sketch or draw", r"\b(Sketch|Draw|Plot)\b|\bComplete the (diagram|sketch|graph)|\bAdd a line|\bMark on\b"),
    ("compare", "Compare", r"\bCompare\b"),
]
INDEX_KEYS = ["id", "source", "type", "marks", "unit", "topics", "kind", "difficulty", "in_spec", "formulas", "answer", "parts"]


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


def drawings_of(obj, out):
    if isinstance(obj, dict):
        if obj.get("t") == "img" and obj.get("src", "").startswith("q/"):
            out.add(obj["src"])
        for v in obj.values():
            drawings_of(v, out)
    elif isinstance(obj, list):
        for v in obj:
            drawings_of(v, out)


def relationships(taxonomy):
    """The relationships as Browse shows them: {key: {svg}} for a formula (typeset by the converter's MathJax, the
    `tex` of relationships.json), {key: {text}} for the rest."""
    sys.path.insert(0, str(ROOT / "tools"))
    from converter import mathjax
    words = json.loads((HERE / "relationships.json").read_text())
    keys = [k for fs in taxonomy["formulas"].values() for k in fs]
    done = mathjax.typeset([{"id": k, "tex": words[k]["tex"], "size": 10} for k in set(keys) if "tex" in words[k]])
    strip = lambda svg: re.sub(r' (data-[\w-]+|role|focusable)="[^"]*"', "", svg)
    return {k: {"svg": strip(done[k]["svg"])} if k in done else {"text": words[k]["text"]} for k in keys}


def write_papers(index):
    """One file per paper: its questions in full and their drawings ({questions: {id: q}, figs: {src: drawing}})."""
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
        chunk = {"questions": questions, "figs": {src: drawing(src) for src in sorted(srcs)}}
        out = PAPERS / f"{paper}.json"
        out.write_text(json.dumps(chunk, ensure_ascii=False, separators=(",", ":")))
        sizes[paper] = out.stat().st_size
    return sizes


def write_sheets():
    """The data sheet's and the relationships sheet's pages, as res/<sheet>-<n>.png beside the paper files."""
    out = PAPERS / "res"
    out.mkdir(parents=True, exist_ok=True)
    for sheet in ("datasheet", "relationships"):
        for page in sorted((DATA / "res" / sheet).glob("page-*.png")):
            (out / f"{sheet}-{page.stem.split('-')[1]}.png").write_bytes(page.read_bytes())


def main():
    index = json.loads((DATA / "index.json").read_text())
    taxonomy = json.loads((DATA / "taxonomy.json").read_text())
    search = json.loads((DATA / "search.json").read_text())
    sizes = write_papers(index)
    write_sheets()
    data = {
        "index": [{k: e[k] for k in INDEX_KEYS} for e in index],
        "search": search,
        "taxonomy": {k: taxonomy[k] for k in ("units", "topics", "kinds", "series", "formulas")},
        "relationships": relationships(taxonomy),
        "commands": {"choices": [[c, name] for c, name, _ in COMMANDS],
                     "of": {qid: [c for c, _, rx in COMMANDS if re.search(rx, text)] for qid, text in search.items()}},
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
                .replace("/*NAV_CSS*/", "\n".join((HERE / f).read_text() for f in ("nav.css", "browse.css", "practice.css", "builder.css", "cover.css", "library.css", "themes.css")))
                .replace("/*PROTO_CSS*/", (HERE / "proto.css").read_text())
                .replace("/*CORE*/", bundle_core())
                .replace("/*DATA*/", js(data))
                .replace("/*OPTIONS*/", (HERE / "options.json").read_text().replace("</", "<\\/"))
                .replace("/*APP*/", "\n".join((HERE / f).read_text() for f in ("app.js", "nav.js", "browse.js", "practice.js", "formats.js", "builder.js", "cover.js", "library.js", "themes.js"))))
    OUT.write_text(page)
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size / 1e6:.1f} MB; {len(sizes)} paper files, "
          f"{sum(sizes.values()) / 1e6:.1f} MB (largest {max(sizes.values()) / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
