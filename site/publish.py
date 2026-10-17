"""Publishes the website to a static host such as GitHub Pages: builds it (build.py), then pushes site/build/ to a branch
of a git repository as that branch's only commit, over whatever was there (so old builds never pile up in its history).
    .venv/bin/python site/publish.py REMOTE [--branch gh-pages] [--no-build]
REMOTE is a remote of this repository (origin, its gh-pages branch then holding the site) or the URL of a repository
kept only for the site (a public one, so this repository can stay private). On GitHub, once: Settings > Pages >
"Deploy from a branch", that branch, / (root); the site is then at https://<user>.github.io/<repository>/.
"""
import argparse
import datetime
import shutil
import subprocess
import sys
import tempfile

import build


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("remote", help="a remote of this repository, or a repository's URL")
    ap.add_argument("--branch", default="gh-pages", help="the branch the host serves (default gh-pages)")
    ap.add_argument("--no-build", action="store_true", help="publish site/build/ as it is")
    args = ap.parse_args()
    if not args.no_build:
        build.main()
    if not (build.OUT / "index.html").exists():
        sys.exit("Nothing built: run site/build.py")
    named = subprocess.run(["git", "remote", "get-url", args.remote], cwd=build.ROOT, capture_output=True, text=True)
    url = named.stdout.strip() if named.returncode == 0 else args.remote
    with tempfile.TemporaryDirectory() as tmp:
        shutil.copytree(build.OUT, tmp, dirs_exist_ok=True)
        git = lambda *a: subprocess.run(["git", *a], cwd=tmp, check=True)
        git("init", "-q", "-b", args.branch)
        git("add", "-A")
        git("commit", "-q", "-m", f"The website as built on {datetime.date.today()}")
        git("push", "--force", url, f"{args.branch}:{args.branch}")
    print(f"Published site/build/ to {url} ({args.branch})")


if __name__ == "__main__":
    main()
