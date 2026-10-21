"""Builds the editor's design prototype for a round (docs/editor.md, "The design rounds"): the website as built
(site/build/, by site/build.py; --site builds it first) with the prototype's own bar on top, which switches the round's
concepts. Never part of the site: its page is design/editor/build/index.html, everything else linked from site/build/,
and proto.js and proto.css linked from here, so a change to them needs only a reload. It runs locally, on its own
port, so a tablet on the same network can open it at this computer's address:
    .venv/bin/python design/editor/build.py [--site] [--serve]      (--serve: then serve it on port 8101)
"""
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
SITE = ROOT / "site" / "build"
OUT = HERE / "build"
PORT = 8101


def main():
    if "--site" in sys.argv:
        subprocess.run([sys.executable, str(ROOT / "site" / "build.py")], check=True)
    if not (SITE / "index.html").exists():
        raise SystemExit("No site build: run .venv/bin/python site/build.py (or this with --site)")
    OUT.mkdir(exist_ok=True)
    for old in OUT.iterdir():                               # (links to the site's files as they are now)
        if old.is_symlink():
            old.unlink()
    for f in SITE.iterdir():
        if f.name != "index.html":
            os.symlink(os.path.relpath(f, OUT), OUT / f.name)
    for f in ["proto.js", "proto.css"]:
        os.symlink(os.path.relpath(HERE / f, OUT), OUT / f)
    page = (SITE / "index.html").read_text()                # (after the site's: its styles and functions over the site's)
    (OUT / "index.html").write_text(page + '<link rel="stylesheet" href="proto.css">\n<script src="proto.js"></script>\n')
    print(f"{(OUT / 'index.html').relative_to(ROOT)}: the site with the prototype's bar")


if __name__ == "__main__":
    main()
    if "--serve" in sys.argv:
        os.execv(sys.executable, [sys.executable, str(ROOT / "site" / "serve.py"), "--port", str(PORT), "--dir", str(OUT)])
