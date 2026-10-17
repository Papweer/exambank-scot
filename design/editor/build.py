"""Builds the question editor's design prototypes (docs/editor_design.md) into design/editor/build/: one page with the
site's look (site/css: structure, nav, themes; site/js: ui.js, themes.js), sqa-font, the rendering core bundled as the
site bundles it, and the prototype's own scripts (the editing basics, the round's concepts, the bar that switches
them); the test set's questions (courses/<course>/testset.json) in one data file with their drawings, fetched as the
site fetches a paper. Never part of the site. It runs locally, on its own port, so a tablet on the same network can
open it at this computer's address:
    .venv/bin/python design/editor/build.py [--serve]      (--serve: then serve it on port 8101)
    python3 -m http.server 8101 -d design/editor/build      then open http://localhost:8101
"""
import importlib.util
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
OUT = HERE / "build"
COURSE = "higher-physics"
PORT = 8101
SITE_SCRIPTS = ["ui.js", "themes.js"]                        # (from site/js, in this order, before the prototype's own)
SCRIPTS = ["editor.js", "frames.js", "proto.js"]
SITE_STYLES = ["structure.css", "nav.css", "themes.css"]
STYLES = ["editor.css", "proto.css"]

spec = importlib.util.spec_from_file_location("site_build", ROOT / "site" / "build.py")   # (the site's own helpers:
site = importlib.util.module_from_spec(spec)                                               #  the core's bundle, drawings)
spec.loader.exec_module(site)


def questions():
    """The test set's questions in full, in its order (with what each covers), the course's taxonomy and the drawings:
    {questions, order: [{id, covers}], taxonomy, figs}."""
    data = ROOT / "site" / "data" / COURSE
    order = [{"id": q["id"], "covers": q["covers"]} for q in json.loads((ROOT / "courses" / COURSE / "testset.json").read_text())["questions"]]
    ids = [q["id"] for q in order]
    qs, srcs = {}, set()
    for qid in ids:
        q = json.loads((data / "q" / f"{qid}.json").read_text())
        site.drawings_of(q, srcs)
        qs[qid] = q
    taxonomy = json.loads((data / "taxonomy.json").read_text())
    return {"questions": qs, "order": order, "taxonomy": {k: taxonomy[k] for k in ("units", "topics", "kinds") if k in taxonomy},
            "figs": {s: site.drawing(data / s) for s in sorted(srcs)}}


def main():
    (OUT / "data").mkdir(parents=True, exist_ok=True)
    body = json.dumps(questions(), ensure_ascii=False, separators=(",", ":")).encode()
    (OUT / "data" / "questions.json").write_bytes(body)
    meta = {"data": f"data/questions.json?v={site.version(body)}",
            "metrics": json.loads((ROOT / "site" / "fonts" / "sqa-font-metrics.json").read_text())}
    fonts = "\n".join(
        f'@font-face {{ font-family: "sqa-font"; src: url("{site.data_uri((ROOT / "site" / "fonts" / f"sqa-font-{face}.ttf").read_bytes(), "font/ttf")}"); '
        f"font-weight: {w}; font-style: {s}; }}"
        for face, w, s in [("Regular", "normal", "normal"), ("Bold", "bold", "normal"),
                           ("Italic", "normal", "italic"), ("BoldItalic", "bold", "italic")])
    js = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    styles = [(ROOT / "site" / "css" / f).read_text() for f in SITE_STYLES] + [(HERE / f).read_text() for f in STYLES]
    scripts = [(ROOT / "site" / "js" / f).read_text() for f in SITE_SCRIPTS] + [(HERE / f).read_text() for f in SCRIPTS]
    page = (HERE / "page.html").read_text()
    for slot, text in [("/*FONTS*/", fonts), ("/*STYLES*/", "\n".join(styles)), ("/*PROTO*/", js(meta)),
                       ("/*CORE*/", site.bundle_core()), ("/*APP*/", "\n".join(scripts))]:
        page = page.replace(slot, text)
    (OUT / "index.html").write_text(page)
    print(f"{(OUT / 'index.html').relative_to(ROOT)}: {(OUT / 'index.html').stat().st_size / 1e6:.1f} MB, "
          f"questions {len(body) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
    if "--serve" in sys.argv:
        import functools
        from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
        print(f"serving on http://localhost:{PORT} (every address of this computer)")
        ThreadingHTTPServer(("", PORT), functools.partial(SimpleHTTPRequestHandler, directory=str(OUT))).serve_forever()
