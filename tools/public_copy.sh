#!/usr/bin/env bash
# The public repository, made from this one: a fresh clone of main with every path tools/public_exclude.txt names
# taken out of the whole history by git filter-repo (the SQA's files, generated data, working notes), then checked.
# This repository is never touched and nothing is pushed: push the copy yourself once you have read the report
# (git -C <folder> push origin main; the report says whether it moves the public main on without a force).
#
#   tools/public_copy.sh [folder]    (default ../public-copy, beside this repository: a disk with about 4 GB free,
#                                     never /tmp: RAM)
# The folder is made anew each time: one already there is replaced only if it is an earlier copy (its origin the public
# repository); anything else there stops the script.
set -euo pipefail
src=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
public=https://github.com/Papweer/exambank-scot.git
out=${1:-$(dirname "$src")/public-copy}
case $(realpath -m "$out") in "$src"|"$src"/*) echo "the copy must be outside $src" >&2; exit 1;; esac
if [ -e "$out" ]; then
  [ "$(git -C "$out" remote get-url origin 2>/dev/null)" = "$public" ] || { echo "$out is there and is not an earlier copy: move it" >&2; exit 1; }
  rm -rf "$out"
fi

git clone --quiet --no-local --single-branch --no-tags --branch main "$src" "$out"
cd "$out"
git filter-repo --force --invert-paths --paths-from-file "$src/tools/public_exclude.txt"

# Older versions of the files kept name audit ids and private notes, which point at files a reader can't open: taken out
# of every version, in order (a bracket of ids alone, ids opening or closing a bracket, an id leading a line, any left).
# This script and the exclude list name the patterns, so are left as they are; HEAD's files have none, so must come out
# unchanged. (The commit messages were cleaned in this repository itself.)
id='(?:audit )?\b(?:SHELL|PRJ|RCP|EDT|BRP|BLD|TXT|MTH|NC|PLT|SAS|RDX|QSC|BUG|SPC|REV|QTE|RD|PB|CRV|DOC|MAL|LIN|GIV|EXP|HST|FOB|SKL|DUP|TMS|CHK|CNV|FRM|WEB|ACC|REP|PIP|ANS)-[A-Z]?[0-9]+[a-z]?\b(?: \([a-z ]+\))?(?: rows? [0-9]+)?'
ids="$id(?:(?:,| and| to) $id)*"
rules=$(mktemp) && trap 'rm -f "$rules"' EXIT
cat > "$rules" <<EOF
regex:[ \t]*\(${ids}(?:'s [a-z ]+)?\)==>
regex:\(${ids}(?:, |; )==>(
regex:(?:, |; )${ids}(?=\))==>
regex:(?m)^(\s*(?:- |// |# )?)${ids}: ==>\1
regex:${ids}(?:'s)?==>
regex:[ \t]*\((?:see )?(?:docs/)?audit/[A-Za-z0-9_./-]*\)==>
regex:(?:docs/)?audit/[A-Za-z0-9_./-]*==>
regex:[ \t]*\((?:docs/)?bugs-and-issues(?:\.md)?\)==>
EOF
tree=$(git rev-parse HEAD^{tree})
git filter-repo --force --replace-text "$rules" --file-info-callback '
  if filename in (b"tools/public_copy.sh", b"tools/public_exclude.txt"):
    return (filename, mode, blob_id)
  if blob_id not in value.data:
    contents = value.get_contents_by_identifier(blob_id)
    new = contents if value.is_binary(contents) else value.apply_replace_text(contents)
    value.data[blob_id] = blob_id if new == contents else value.insert_file_with_contents(new)
  return (filename, mode, value.data[blob_id])'
[ "$(git rev-parse HEAD^{tree})" = "$tree" ] || { echo "taking the ids out changed HEAD's files: fix the rules" >&2; exit 1; }
git reflog expire --expire=now --all && git gc --quiet --prune=now --aggressive

# checks: no path the list names in any commit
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
# every version of every file and every commit message, not only HEAD's: what was committed and later removed is
# still published
python3 - <<'EOF'
import re, subprocess, collections
KINDS = {
    "credentials, LAN addresses, home folders, run machines": rb"sk-ant-[A-Za-z0-9]|192\.168\.[0-9]|/home/[a-z]+/|ssh (trinity|neo)",
    "audit ids and working notes": rb"\bPRJ-[0-9]|\b(?!UTF-|SHA-|ISO-)[A-Z]{2,4}-[0-9]{2,}\b|\baudit/|bugs-and-issues",
}
KINDS = {k: re.compile(v) for k, v in KINDS.items()}
SELF = ("tools/public_copy.sh", "tools/public_exclude.txt")       # (they name the patterns)
path = {}
for line in subprocess.run(["git", "rev-list", "--all", "--objects"], capture_output=True).stdout.splitlines():
    sha, _, name = line.partition(b" ")
    if name: path.setdefault(sha.decode(), name.decode())
head = set(subprocess.run(["git", "ls-tree", "-r", "--format=%(objectname)", "HEAD"], capture_output=True, text=True).stdout.split())
found = {k: collections.defaultdict(set) for k in KINDS}    # kind -> {"HEAD" | "older" | "messages": places}
cat = subprocess.Popen(["git", "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
for sha, name in path.items():
    if name in SELF: continue
    cat.stdin.write(sha.encode() + b"\n"); cat.stdin.flush()
    _, kind, size = cat.stdout.readline().split()
    data = cat.stdout.read(int(size)); cat.stdout.read(1)
    if kind != b"blob" or b"\0" in data[:8000]: continue
    for k, r in KINDS.items():
        if r.search(data): found[k]["HEAD" if sha in head else "older"].add(name)
for rec in subprocess.run(["git", "log", "--all", "--format=%h%x00%B%x01"], capture_output=True).stdout.split(b"\x01"):
    h, _, body = rec.strip().partition(b"\0")
    for k, r in KINDS.items():
        if r.search(body): found[k]["messages"].add(h.decode())
for k, where in found.items():
    said = "; ".join(f"{len(v)} in {w} ({', '.join(sorted(v)[:5])}{', …' if len(v) > 5 else ''})" for w, v in where.items() if v)
    print(f"{k} in the whole history: {said or 'none'}")
EOF
echo "authors: $(git log --format='%an <%ae>' | sort -u | tr '\n' ';')"
echo "history: $(git rev-list --count HEAD) commits, $(du -sh .git | cut -f1); main at $(git rev-parse --short HEAD)"
git remote remove origin 2>/dev/null || true
git remote add origin "$public" && git fetch --quiet origin main
if git merge-base --is-ancestor origin/main HEAD; then echo "the public main ($(git rev-parse --short origin/main)) moves on to it without a force"
else echo "NOT a fast-forward of the public main ($(git rev-parse --short origin/main)): a push would need a force"; fi
