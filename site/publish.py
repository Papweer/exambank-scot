"""Publishes the website to a static host such as GitHub Pages: builds it (build.py) for the path the host serves it at,
then pushes it to a branch of a git repository as that branch's only commit, over whatever was there (so old builds
never pile up in its history).
    .venv/bin/python site/publish.py REMOTE [--branch gh-pages] [--base /<repository>/]
REMOTE is a remote of this repository (origin, its gh-pages branch then holding the site) or the URL of a repository
kept only for the site (a public one, so this repository can stay private). On GitHub, once: Settings > Pages >
"Deploy from a branch", that branch, / (root); the site is then at https://<user>.github.io/<repository>/, so its base
is /<repository>/ (/ for a repository named <user>.github.io, or on a domain of its own: give --base /).
"""
import argparse
import datetime
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import build


def pages_base(url):
    """Where GitHub Pages serves a repository's site: /<repository>/, or / for <user>.github.io (None: not GitHub)."""
    m = re.search(r"github\.com[:/]+([^/]+)/([^/]+?)(?:\.git)?/?$", url)
    if not m:
        return None
    user, repo = m.groups()
    return "/" if repo.lower() == f"{user.lower()}.github.io" else f"/{repo}/"


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("remote", help="a remote of this repository, or a repository's URL")
    ap.add_argument("--branch", default="gh-pages", help="the branch the host serves (default gh-pages)")
    ap.add_argument("--base", help="the path the host serves the site at (default: GitHub Pages' for the repository)")
    args = ap.parse_args()
    named = subprocess.run(["git", "remote", "get-url", args.remote], cwd=build.ROOT, capture_output=True, text=True)
    url = named.stdout.strip() if named.returncode == 0 else args.remote
    base = args.base or pages_base(url)
    if not base:
        sys.exit(f"Not a GitHub repository ({url}): give the path the site is served at, --base /…/")
    with tempfile.TemporaryDirectory() as tmp:
        build.main(base, Path(tmp))
        git = lambda *a: subprocess.run(["git", *a], cwd=tmp, check=True)
        git("init", "-q", "-b", args.branch)
        git("add", "-A")
        git("commit", "-q", "-m", f"The website as built on {datetime.date.today()}")
        git("push", "--force", url, f"{args.branch}:{args.branch}")
    print(f"Published the site (served at {base}) to {url} ({args.branch})")


if __name__ == "__main__":
    main()
