"""Builds the style-round prototype (docs/editor_plan.md, "Order of work", step 4) as one self-contained page:
the shared app (app.js), every concept's stylesheet (concepts/family.css, the B family's skin, under each
concept's own concepts/b*.css), a sample of real questions from the dataset
with their drawings, sqa-font and the rendering core (site/js/core), all inlined, so the page can be published as a
private link and tried on a tablet.
    python design/round1-style/build.py          -> design/round1-style/build/style-concepts.html
"""
import base64
import json
import re
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
SITE = ROOT / "site"
DATA = SITE / "data" / "higher-physics"
OUT = HERE / "build" / "style-concepts.html"

SAMPLE = [  # multiple choice, then written; a family (the oscilloscope traces) to show variants
    "modern_2026_p1_q20", "modern_2022_p1_q18", "old_higher_2008_p1_q10", "modern_2026_p1_q19", "modern_2025_p1_q20",
    "modern_2024_p1_q2", "modern_2026_p1_q8", "modern_2024_p1_q23", "revised_higher_2014_p1_q13", "modern_2026_p1_q14",
    "modern_2026_p2_q3", "modern_2026_p2_q13", "modern_2025_p2_q1", "modern_2024_p2_q11", "modern_2026_p2_q5",
    "modern_2025_p2_q14", "old_higher_2013_p1_q22", "revised_higher_2014_p1_q27",
]
CORE = ["fontmetrics", "maths", "layout", "piece", "scheme"]     # in dependency order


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


def data_uri(path, mime):
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def inline_images(obj, figs):
    """Point every drawing at a data URI (the page fetches nothing)."""
    if isinstance(obj, dict):
        if obj.get("t") == "img" and obj.get("src", "").startswith("q/"):
            src = obj["src"]
            if src not in figs:
                mime = "image/svg+xml" if src.endswith(".svg") else "image/png"
                figs[src] = data_uri(DATA / src, mime)
            obj["src"] = figs[src]
        for v in obj.values():
            inline_images(v, figs)
    elif isinstance(obj, list):
        for v in obj:
            inline_images(v, figs)


def main():
    index = {e["id"]: e for e in json.loads((DATA / "index.json").read_text())}
    families = json.loads((DATA / "families.json").read_text())
    taxonomy = json.loads((DATA / "taxonomy.json").read_text())
    questions, figs = {}, {}
    for qid in SAMPLE:
        q = json.loads((DATA / "q" / f"{qid}.json").read_text())
        inline_images(q, figs)
        questions[qid] = q
    keep = set(SAMPLE)
    data = {
        "index": [index[i] for i in SAMPLE],
        "families": [{**f, "members": [m for m in f["members"] if m in keep]} for f in families
                     if sum(m in keep for m in f["members"]) > 1],
        "taxonomy": {k: taxonomy[k] for k in ("units", "topics", "kinds", "series")},
        "total": len(index),
        "questions": questions,
        "metrics": json.loads((SITE / "fonts" / "sqa-font-metrics.json").read_text()),
    }
    fonts = "\n".join(
        f'@font-face {{ font-family: "sqa-font"; src: url("{data_uri(SITE / "fonts" / f"sqa-font-{face}.ttf", "font/ttf")}"); '
        f"font-weight: {w}; font-style: {s}; }}"
        for face, w, s in [("Regular", "normal", "normal"), ("Bold", "bold", "normal"),
                           ("Italic", "normal", "italic"), ("BoldItalic", "bold", "italic")])
    meta = json.loads((HERE / "concepts" / "concepts.json").read_text())
    family = (HERE / "concepts" / "family.css").read_text()             # (every concept is a variant of B)
    concepts = {c: family + (HERE / "concepts" / f"{c}.css").read_text() for c in meta}
    page = (HERE / "page.html").read_text()
    page = (page.replace("/*FONTS*/", fonts)
                .replace("/*PROTO_CSS*/", (HERE / "proto.css").read_text())
                .replace("/*CORE*/", bundle_core())
                .replace("/*DATA*/", json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/"))
                .replace("/*CONCEPTS*/", json.dumps({"css": concepts, "meta": meta}, ensure_ascii=False).replace("</", "<\\/"))
                .replace("/*APP*/", (HERE / "app.js").read_text()))
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(page)
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size / 1e6:.1f} MB, {len(questions)} questions, {len(figs)} drawings")


if __name__ == "__main__":
    main()
