"""Publishes the website on Cloudflare Workers: builds it (build.py) into a folder of its own, so site/build and a
build under way there are left alone, every course built again, and deploys that with Wrangler (site/wrangler.jsonc: the Worker, the page at
every address without a file, the domain). The new version takes over at once, never half uploaded.
    .venv/bin/python site/publish.py [--dry-run] [--unchecked]
Once, before the first: npx wrangler login (or CLOUDFLARE_API_TOKEN in the environment). --dry-run builds and checks
everything but uploads nothing.

Nothing is published that the checks stop: site/data with changes not committed (what goes
public is a commit's); a course the export manifest (site/data/manifest.json, export-site's) does not record, or records
as made by more than one converter; a Wrong verdict, or a malformed side no holding OK verdict clears, in a question the site shows
(pipeline/tools/verdicts.ts --gate, which reads the review files and reports on this machine). A dry run says what they
found and goes on; --unchecked publishes past them, saying so. The papers' fonts in the finished build
(pipeline/tools/fontcheck.ts) stop it always.
"""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import build

CONFIG = build.SITE / "wrangler.jsonc"


def checks():
    """What stops a publish: a list of reasons, empty where nothing does"""
    out = []
    dirty = subprocess.run(["git", "status", "--porcelain", "--", "site/data"], cwd=build.ROOT, capture_output=True, text=True).stdout.split("\n")
    if dirty := [line for line in dirty if line.strip()]:
        out.append(f"site/data has {len(dirty)} changes not committed ({dirty[0].strip()}…): commit the export first")
    listed = [c["id"] for c in json.loads((build.SITE / "data" / "courses.json").read_text())]
    path = build.SITE / "data" / "manifest.json"
    made = json.loads(path.read_text()) if path.exists() else {}
    if unrecorded := [c for c in listed if c not in made]:
        out.append(f"{len(unrecorded)} courses the export manifest does not record ({', '.join(unrecorded[:4])}…): export them with export-site")
    if mixed := [c for c in listed if len(made.get(c, {}).get("stamps", {})) > 1]:
        out.append(f"{len(mixed)} courses made by more than one converter ({', '.join(mixed[:4])}): convert them whole and export again")
    gate = subprocess.run(["node", "pipeline/tools/verdicts.ts", "--all-courses", "--gate", "--strict"], cwd=build.ROOT, capture_output=True, text=True)
    if gate.returncode:
        out.append(f"the review's gate: {(gate.stdout.strip().splitlines() or ['it failed'])[-1]} (node pipeline/tools/verdicts.ts --all-courses --gate)")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--dry-run", action="store_true", help="build and check, but upload nothing")
    ap.add_argument("--unchecked", action="store_true", help="publish past what the checks stop, saying so")
    args = ap.parse_args()
    if stops := checks():
        print("\n".join(f"Not ready: {s}" for s in stops))
        if not args.dry_run and not args.unchecked:
            sys.exit("Nothing published (--unchecked publishes past these)")
        print("Going on anyway: " + ("a dry run" if args.dry_run else "--unchecked"))
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "site"
        build.main(out, fresh=True)                        # (every course built again: nothing taken from a last build)
        sys.stdout.flush()                                 # (the build's lines before Wrangler's)
        if subprocess.run(["node", "pipeline/tools/fontcheck.ts", str(out)], cwd=build.ROOT).returncode:
            sys.exit("Nothing published: the build names or holds the papers' fonts")
        deploy = ["npx", "wrangler", "deploy", "-c", str(CONFIG), "--assets", str(out), *(["--dry-run"] if args.dry_run else [])]
        if subprocess.run(deploy, cwd=build.ROOT).returncode:
            sys.exit("Wrangler failed: nothing published")


if __name__ == "__main__":
    main()
