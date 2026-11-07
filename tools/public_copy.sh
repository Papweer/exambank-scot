#!/usr/bin/env bash
# The public repository, made from this one: a fresh clone of main with every path tools/public_exclude.txt names
# taken out of the whole history by git filter-repo (the SQA's files, generated data, working notes), then checked.
# This repository is never touched and nothing is pushed: push the copy yourself once you have read the report.
#
#   tools/public_copy.sh <a new folder outside this repository, on a disk with about 4 GB free (never /tmp: RAM)>
set -euo pipefail
src=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
out=${1:?usage: tools/public_copy.sh <new folder>}
[ -e "$out" ] && { echo "$out exists: name a new folder" >&2; exit 1; }
case $(realpath -m "$out") in "$src"|"$src"/*) echo "the copy must be outside $src" >&2; exit 1;; esac

git clone --quiet --no-local --single-branch --no-tags --branch main "$src" "$out"
cd "$out"
git filter-repo --force --invert-paths --paths-from-file "$src/tools/public_exclude.txt"
git reflog expire --expire=now --all && git gc --quiet --prune=now --aggressive

# checks: no path the list names in any commit, no credential or private address in the files kept
python3 - "$src/tools/public_exclude.txt" <<'EOF'
import re, subprocess, sys
plain, rx = [], []
for l in open(sys.argv[1]):
    l = l.strip()
    if l and not l.startswith("#"):
        (rx.append(re.compile(l[6:])) if l.startswith("regex:") else plain.append(l))
paths = set(subprocess.run(["git", "log", "--all", "--name-only", "--format="], capture_output=True, text=True).stdout.split())
left = sorted(p for p in paths if any(p == x or (x.endswith("/") and p.startswith(x)) for x in plain) or any(r.search(p) for r in rx))
print(f"{len(paths)} paths in the copy's history; {len(left)} that the list names{': ' + ', '.join(left[:10]) if left else ''}")
sys.exit(1 if left else 0)
EOF
hits=$(git grep -I -l -E 'sk-ant-[A-Za-z0-9]|192\.168\.[0-9]|/home/[a-z]+/|ssh (trinity|neo)' HEAD -- . ':!tools/public_copy.sh' || true)
echo "credentials, LAN addresses, home folders, run machines in HEAD's files: ${hits:-none}"
notes=$(git grep -I -l -E '\bPRJ-[0-9]|\baudit [A-Z]{2,4}-[0-9]|\baudit/|bugs-and-issues' HEAD -- . ':!tools/public_copy.sh' ':!tools/public_exclude.txt' || true)
echo "audit ids and working notes named in HEAD's files: ${notes:-none}"
echo "authors: $(git log --format='%an <%ae>' | sort -u | tr '\n' ';')"
echo "history: $(git rev-list --count HEAD) commits, $(du -sh .git | cut -f1); main at $(git rev-parse --short HEAD)"
