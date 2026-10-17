"""Builds the editor's design prototypes for a round (docs/editor_design.md): the website itself (site/build.py, which
it runs first), with the prototype's own bar on top, which switches the round's concepts. Never part of the site. Its
page is design/editor/build/index.html; the site's data, MathJax and MathLive are linked from site/build/. It runs
locally, on its own port, so a tablet on the same network can open it at this computer's address:
    .venv/bin/python design/editor/build.py [--serve]      (--serve: then serve it on port 8101)
"""
import importlib.util
import os
import sys
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
OUT = HERE / "build"
PORT = 8101

spec = importlib.util.spec_from_file_location("site_build", ROOT / "site" / "build.py")
site = importlib.util.module_from_spec(spec)
spec.loader.exec_module(site)


def main():
    site.main()
    OUT.mkdir(exist_ok=True)
    page = (site.OUT / "index.html").read_text()
    extra = f"<style>{(HERE / 'proto.css').read_text()}</style>\n<script>{(HERE / 'proto.js').read_text()}</script>\n"
    (OUT / "index.html").write_text(page + extra)
    for name in ["data", "mathjax", "mathlive"]:               # (the site's own, as built)
        link = OUT / name
        if not link.is_symlink():
            os.symlink(os.path.relpath(site.OUT / name, OUT), link)
    print(f"{(OUT / 'index.html').relative_to(ROOT)}: the site with the prototype's bar")


if __name__ == "__main__":
    main()
    if "--serve" in sys.argv:
        import functools
        from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
        print(f"serving on http://localhost:{PORT} (every address of this computer)")
        ThreadingHTTPServer(("", PORT), functools.partial(SimpleHTTPRequestHandler, directory=str(OUT))).serve_forever()
