"""Builds the website into site/build/, a static site to serve as it is (a local server, or a host such as GitHub
Pages: README, "Website"): one page holding the app (its scripts, js/, and stylesheets, css/; the rendering core,
js/core/; sqa-font; the list of courses), and a data folder for each course that has questions (data/courses.json,
data/<course>/), fetched when the course is chosen:
    build/index.html
    build/data/<course>/course.json        the course's index, search text, taxonomy, typeset relationships (from the
                                           dataset: tools/export_site.py), its sheets and papers
    build/data/<course>/papers/<paper>.json    a paper's questions in full, with their drawings
    build/data/<course>/res/<sheet>-<n>.png    the pages of its data and relationships sheets
    build/mathjax/, build/mathlive/        MathJax 4 (TeX in, SVG out, the Termes font) and MathLive, from node_modules:
                                           loaded by the question editor the first time a formula is changed
Each data file is fetched with a hash of its contents (?v=), so a browser never mixes a new build with files it kept
from an old one. The files are fetched, so the site needs a server (a tablet on the same network opens it at this
computer's address):
    .venv/bin/python site/build.py
    python3 -m http.server 8100 -d site/build      then open http://localhost:8100
Drawings over HEAVY bytes (photographs and dense plots drawn as paths) go in as JPEG images, to keep the files small.
"""
import base64
import hashlib
import json
import re
import shutil
from pathlib import Path

import numpy as np
import pymupdf

SITE = Path(__file__).parent
ROOT = SITE.parent
OUT = SITE / "build"
CORE = ["fontmetrics", "maths", "layout", "piece", "scheme"]     # in dependency order
SCRIPTS = ["ui.js", "app.js", "profiles.js", "bank.js", "sample.js", "nav.js", "themes.js", "browse.js", "practice.js", "booklet.js",
           "builder.js", "cover.js", "library.js", "editor.js", "edmaths.js", "edtext.js", "edtables.js", "eddetails.js", "edpage.js"]
                                                                 # (one scope: a file's top level may use only those before it)
STYLES = ["structure.css", "nav.css", "themes.css", "browse.css", "practice.css", "builder.css", "cover.css", "library.css",
          "editor.css"]
MATHJAX = [("mathjax/startup.js", "startup.js"), ("mathjax/core.js", "core.js"), ("mathjax/input/tex.js", "input/tex.js"),   # (the loader,
           ("mathjax/input/tex/extensions", "input/tex/extensions"), ("mathjax/output/svg.js", "output/svg.js"),        #  TeX in, SVG
           ("@mathjax/mathjax-termes-font/svg.js", "termes/svg.js"), ("@mathjax/mathjax-termes-font/svg", "termes/svg")]  #  out: no menu or speech)
MATHLIVE = [("mathlive/mathlive.min.mjs", "mathlive.min.mjs"), ("mathlive/fonts", "fonts")]
HEAVY = 150_000
INDEX_KEYS = ["id", "v", "source", "type", "marks", "unit", "topics", "kind", "routine", "challenging", "in_spec", "formulas",
              "commands", "answer", "parts"]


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


def version(data):
    """What a data file is fetched with (?v=): a hash of its contents."""
    return hashlib.sha256(data).hexdigest()[:10]


def drawing(path):
    """A drawing for a paper file: the SVG's text, or a JPEG (as a data URI) for a heavy one."""
    if path.suffix != ".svg":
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


def write_papers(data, index, out):
    """One file per paper: its questions in full and their drawings ({questions: {id: q}, figs: {src: drawing}});
    returns {paper: (size, version)}. Each index entry gets its question's version (v): a copy of it in someone's bank
    knows from it when the bank's question has changed."""
    out.mkdir(parents=True)
    by_paper, papers, entries = {}, {}, {e["id"]: e for e in index}
    for e in index:
        by_paper.setdefault(e["source"]["paper"], []).append(e["id"])
    for paper, ids in by_paper.items():
        questions, srcs = {}, set()
        for qid in ids:
            raw = (data / "q" / f"{qid}.json").read_bytes()
            q = json.loads(raw)
            entries[qid]["v"] = version(raw)
            drawings_of(q, srcs)
            questions[qid] = q
        body = json.dumps({"questions": questions, "figs": {s: drawing(data / s) for s in sorted(srcs)}},
                          ensure_ascii=False, separators=(",", ":")).encode()
        (out / f"{paper}.json").write_bytes(body)
        papers[paper] = (len(body), version(body))
    return papers


def ink_box(path):
    """Where a page image has anything printed: (x0, y0, x1, y1) in pixels, and its size (the whole page if blank)."""
    pix = pymupdf.Pixmap(str(path))
    gray = pymupdf.Pixmap(pymupdf.csGRAY, pymupdf.Pixmap(pix, 0) if pix.alpha else pix)
    ink = np.frombuffer(gray.samples, np.uint8).reshape(gray.height, gray.stride)[:, :gray.width] < 200
    rows, cols = np.flatnonzero(ink.any(1)), np.flatnonzero(ink.any(0))
    box = (cols[0], rows[0], cols[-1] + 1, rows[-1] + 1) if len(rows) else (0, 0, gray.width, gray.height)
    return [int(v) for v in box], (gray.width, gray.height)


def write_sheets(course, data, out):
    """The course's sheets (each res/<sheet>.json: its title and pages, a page an image), their pages copied beside
    the paper files: [{id, title, pages: [{src: url?v=, crop, aspect}]}]. A page's crop is the part of it Practice's
    sheets panel shows, as fractions of the page (x0, y0, x1, y1), and aspect that part's width over its height: what is
    printed with a little margin round it, as wide across every page of a sheet (its pages at one size) and as tall as
    each page's own."""
    out.mkdir(parents=True)
    sheets = []
    for manifest in sorted((data / "res").glob("*.json")):
        m = json.loads(manifest.read_text())
        pages = []
        for n, page in enumerate(m["pages"], 1):
            src = next(o["src"] for o in page["objects"] if o.get("t") == "img")
            name = f"{m['id']}-{n}{Path(src).suffix}"
            shutil.copyfile(data / src, out / name)
            pages.append((f"data/{course}/res/{name}?v={version((out / name).read_bytes())}", *ink_box(out / name)))
        x0, x1 = min(b[0] for _, b, _ in pages), max(b[2] for _, b, _ in pages)
        crops = []
        for url, (_, y0, _, y1), (w, h) in pages:
            pad = round(w * 0.025)                        # (the margin kept round what is printed)
            box = [max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)]
            crops.append({"src": url, "crop": [round(box[0] / w, 4), round(box[1] / h, 4), round(box[2] / w, 4), round(box[3] / h, 4)],
                          "aspect": round((box[2] - box[0]) / (box[3] - box[1]), 4)})
        sheets.append({"id": m["id"], "title": m["title"], "pages": crops})
    order = ["datasheet", "relationships"]                 # (the data sheet first, as the papers print them)
    return sorted(sheets, key=lambda s: (order.index(s["id"]) if s["id"] in order else len(order), s["id"]))


def build_course(course):
    """A course's data folder; returns what the page lists of it."""
    cid, data = course["id"], SITE / "data" / course["id"]
    out = OUT / "data" / cid
    index = json.loads((data / "index.json").read_text())
    taxonomy = json.loads((data / "taxonomy.json").read_text())
    search = json.loads((data / "search.json").read_text())
    papers = write_papers(data, index, out / "papers")
    body = {
        "id": cid,
        "index": [{k: e[k] for k in INDEX_KEYS if k in e} for e in index],
        "search": search,
        "taxonomy": {k: taxonomy[k] for k in ("units", "topics", "kinds", "series", "formulas") if k in taxonomy},
        "relationships": taxonomy["relationships"],
        "sheets": write_sheets(cid, data, out / "res"),
        "papers": {paper: v for paper, (_, v) in sorted(papers.items())},
    }
    text = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
    (out / "course.json").write_bytes(text)
    sizes = [size for size, _ in papers.values()]
    print(f"  {cid}: {len(index)} questions, {len(papers)} papers, {sum(sizes) / 1e6:.1f} MB "
          f"(largest {max(sizes) / 1e6:.1f} MB), {len(body['sheets'])} sheets")
    return {**{k: course[k] for k in ("id", "name", "level", "subject")}, "v": version(text)}


def copy_scripts():
    """MathJax's TeX-to-SVG components with the Termes font's SVG data, and MathLive with its fonts, as the packages lay
    them out (npm install puts them in node_modules)."""
    for folder, files in [("mathjax", MATHJAX), ("mathlive", MATHLIVE)]:
        for src, dst in files:
            a, b = ROOT / "node_modules" / src, OUT / folder / dst
            if not a.exists():
                raise SystemExit(f"{a.relative_to(ROOT)} is missing: run npm install")
            if a.is_dir():
                shutil.copytree(a, b, dirs_exist_ok=True)
            else:
                b.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(a, b)


def main():
    if (OUT / "data").exists():
        shutil.rmtree(OUT / "data")
    courses = [build_course(c) for c in json.loads((SITE / "data" / "courses.json").read_text())
               if (SITE / "data" / c["id"] / "index.json").exists()]
    copy_scripts()
    site = {"courses": courses, "metrics": json.loads((SITE / "fonts" / "sqa-font-metrics.json").read_text()),
            "mathjax": {"style": json.loads((ROOT / "tools" / "mathjax_style.json").read_text()),   # (tuned as the converter
                        "glyphs": json.loads((ROOT / "tools" / "mathjax_glyphs.json").read_text())}}  #  tunes it)
    fonts = "\n".join(
        f'@font-face {{ font-family: "sqa-font"; src: url("{data_uri((SITE / "fonts" / f"sqa-font-{face}.ttf").read_bytes(), "font/ttf")}"); '
        f"font-weight: {w}; font-style: {s}; }}"
        for face, w, s in [("Regular", "normal", "normal"), ("Bold", "bold", "normal"),
                           ("Italic", "normal", "italic"), ("BoldItalic", "bold", "italic")])
    js = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    page = (SITE / "page.html").read_text()
    for slot, text in [("/*FONTS*/", fonts), ("/*STYLES*/", "\n".join((SITE / "css" / f).read_text() for f in STYLES)),
                       ("/*SITE*/", js(site)), ("/*CORE*/", bundle_core()),
                       ("/*APP*/", "\n".join((SITE / "js" / f).read_text() for f in SCRIPTS))]:
        page = page.replace(slot, text)
    (OUT / "index.html").write_text(page)
    (OUT / ".nojekyll").touch()                            # (GitHub Pages serves the files as they are)
    print(f"{(OUT / 'index.html').relative_to(ROOT)}: {(OUT / 'index.html').stat().st_size / 1e6:.1f} MB, {len(courses)} course(s)")


if __name__ == "__main__":
    main()
