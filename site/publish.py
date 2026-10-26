"""Publishes the website on Cloudflare Workers: builds it (build.py) into a folder of its own, so site/build and a
build under way there are left alone, and deploys that with Wrangler (site/wrangler.jsonc: the Worker, the page at
every address without a file, the domain). The new version takes over at once, never half uploaded.
    .venv/bin/python site/publish.py [--dry-run]
Once, before the first: npx wrangler login (or CLOUDFLARE_API_TOKEN in the environment). --dry-run builds and checks
everything but uploads nothing.
"""
import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

import build

CONFIG = build.SITE / "wrangler.jsonc"


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--dry-run", action="store_true", help="build and check, but upload nothing")
    args = ap.parse_args()
    if not build.CONTACT and not args.dry_run:
        sys.exit("No contact address (CONTACT in site/build.py): the site gives one for mistakes and takedowns; nothing published")
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "site"
        build.main(out)
        sys.stdout.flush()                                 # (the build's lines before Wrangler's)
        deploy = ["npx", "wrangler", "deploy", "-c", str(CONFIG), "--assets", str(out), *(["--dry-run"] if args.dry_run else [])]
        if subprocess.run(deploy, cwd=build.ROOT).returncode:
            sys.exit("Wrangler failed: nothing published")


if __name__ == "__main__":
    main()
