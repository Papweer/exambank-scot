#!/usr/bin/env bash
# The public repository, made from this one: main with every path tools/public_exclude.txt names taken out of the whole
# history (the SQA's files, generated data, working notes) and working-note ids out of every older version, then checked:
# the commits not yet public, or the whole history when what the checks look for (or the list) changed.
# This repository is never touched and nothing is pushed: push the copy yourself once you have read the report
# (git -C <folder> push origin main; the report says whether it moves the public main on without a force).
#
#   tools/public_copy.sh [folder]    (default ../public-copy, beside this repository: a disk with about 4 GB free,
#                                     never /tmp: RAM)
# One folder, kept: a folder there that is not an earlier copy (its origin the public repository) stops the script.
# The commits since the copy was made are added to it one by one, each made as git filter-repo makes it (the same
# hashes, so the public main moves on without a force). The whole history is made again from a fresh clone by
# filter-repo where that cannot be done: no copy yet, the list or the id rules changed, main rewritten, a merge, or a
# commit header filter-repo would change.
set -euo pipefail
src=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
public=https://github.com/Papweer/exambank-scot.git
out=${1:-$(dirname "$src")/public-copy}
case $(realpath -m "$out") in "$src"|"$src"/*) echo "the copy must be outside $src" >&2; exit 1;; esac
tip=$(git -C "$src" rev-parse main)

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
how=$(cat "$src/tools/public_exclude.txt" "$rules" | sha256sum | cut -c1-16)   # (what the history is made by)
# what the checks look for: the copy's commits not yet public are checked, the whole history when these change
export SECRETS='sk-ant-[A-Za-z0-9]|192\.168\.[0-9]|/home/[a-z]+/|ssh (trinity|neo)'
export NOTES='\bPRJ-[0-9]|\b(?!UTF-|SHA-|ISO-)[A-Z]{2,4}-[0-9]{2,}\b|\baudit/|bugs-and-issues'
seen=$(printf '%s\n' "$SECRETS" "$NOTES" | cat - "$src/tools/public_exclude.txt" | sha256sum | cut -c1-16)

# the copy there brought up to main, or made again whole
whole=yes
if [ -e "$out" ]; then
  [ "$(git -C "$out" remote get-url origin 2>/dev/null)" = "$public" ] || { echo "$out is there and is not an earlier copy: move it" >&2; exit 1; }
  read -r from made made_how made_seen 2>/dev/null < "$out/.git/public-copy-from" || true
  if [ "${made_how:-}" = "$how" ] && [ "$(git -C "$out" rev-parse -q --verify main)" = "${made:-}" ] \
     && git -C "$src" merge-base --is-ancestor "${from:-}" "$tip" 2>/dev/null && [ -z "$(git -C "$out" status --porcelain)" ]; then
    cd "$out"
    if python3 - "$src" "$from" "$made" "$tip" "$rules" "$src/tools/public_exclude.txt" <<'EOF'
# Each commit from..tip (main's) made as filter-repo makes it on the copy: its tree the copy's last one with the
# commit's changes, less the paths the list names and with the ids taken out (the file-info callback's), a commit left
# with nothing changed dropped (--prune-empty auto), its header and message the commit's own with the new tree and
# parent. Exit 3: not done this way (the whole history made instead)
import fnmatch, os, re, subprocess, sys
src, frm, made, tip, rules_file, list_file = sys.argv[1:]
SELF = (b"tools/public_copy.sh", b"tools/public_exclude.txt")

def instead(why):
    print(f"the whole history made again: {why}", file=sys.stderr)
    sys.exit(3)
def git(*args, at=None, inp=None, env=None):
    return subprocess.run(["git", *args], cwd=at, input=inp, env=env, capture_output=True, check=True).stdout

listed = []                                                # (filter-repo's get_paths_from_file and newname)
for line in open(list_file, "rb"):
    line = line.rstrip(b"\r\n")
    if not line or line.startswith(b"#"): continue
    if b"==>" in line: instead("a rename in the list")
    if line.startswith(b"regex:"): listed.append(("regex", re.compile(line[6:])))
    elif line.startswith(b"glob:"): listed.append(("glob", line[5:]))
    else: listed.append(("match", line[8:] if line.startswith(b"literal:") else line))
def matches(exp, path):                                    # (filename_matches: the path or a folder it is in)
    n = len(exp)
    return path.startswith(exp) and (exp.endswith(b"/") or len(path) == n or path[n:n + 1] == b"/")
def kept(path):
    return not any(e.search(path) if kind == "regex" else fnmatch.fnmatch(path, e) if kind == "glob" else matches(e, path)
                   for kind, e in listed)

rules = []                                                 # (get_replace_text: these are all regex:)
for line in open(rules_file, "rb"):
    line = line.rstrip(b"\r\n")
    if not line: continue
    line, repl = line.rsplit(b"==>", 1) if b"==>" in line else (line, b"***REMOVED***")
    if not line.startswith(b"regex:"): instead("an id rule not a regex")
    rules.append((re.compile(line[6:]), repl))
def scrubbed(data):                                        # (is_binary, apply_replace_text)
    if b"\0" in data[:8192]: return data
    for r, repl in rules: data = r.sub(repl, data)
    return data

commits = [l.split() for l in git("rev-list", "--reverse", "--first-parent", "--parents", f"{frm}..{tip}", at=src).decode().splitlines()]
if not commits: sys.exit(0)
if any(len(c) != 2 for c in commits): instead("a merge")
blobs = subprocess.Popen(["git", "cat-file", "--batch"], cwd=src, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
def blob(sha):
    blobs.stdin.write(sha + b"\n"); blobs.stdin.flush()
    size = int(blobs.stdout.readline().split()[2])
    data = blobs.stdout.read(size); blobs.stdout.read(1)
    return data
index = os.path.abspath(".git/public-copy-index")
env = {**os.environ, "GIT_INDEX_FILE": index}
git("read-tree", made, env=env)
parent, tree = made.encode(), git("rev-parse", f"{made}^{{tree}}").strip()
written = 0
for c, p in commits:
    changes, entries = git("diff-tree", "-r", "-z", "--no-renames", p, c, at=src).split(b"\0"), []
    for meta, path in zip(changes[0:-1:2], changes[1::2]):
        _, mode, _, sha, status = meta.split()
        if not kept(path): continue
        if mode == b"160000": instead("a submodule")
        if status == b"D": entries.append(b"0 " + b"0" * 40 + b"\t" + path)
        else:
            data = blob(sha)
            sha = git("hash-object", "-w", "--no-filters", "--stdin", inp=data if path in SELF else scrubbed(data)).strip()
            entries.append(mode + b" " + sha + b"\t" + path)
    git("update-index", "-z", "--index-info", inp=b"".join(e + b"\0" for e in entries), env=env)
    new_tree = git("write-tree", env=env).strip()
    if new_tree == tree and git("rev-parse", f"{c}^{{tree}}", at=src) != git("rev-parse", f"{p}^{{tree}}", at=src):
        continue                                           # (nothing of it public: dropped)
    head, message = git("cat-file", "commit", c, at=src).split(b"\n\n", 1)
    lines = head.split(b"\n")
    if [l.split(b" ")[0] for l in lines] != [b"tree", b"parent", b"author", b"committer"]: instead(f"commit {c[:10]}'s header")
    raw = b"\n".join([b"tree " + new_tree, b"parent " + parent, *lines[2:]]) + b"\n\n" + message
    parent, tree = git("hash-object", "-t", "commit", "-w", "--stdin", inp=raw).strip(), new_tree
    written += 1
os.remove(index)

# HEAD's files as main's, less the list's: what the whole history's check is (the ids rules leave them as they are)
def files(at, rev):
    out = git("ls-tree", "-r", "-z", "--full-tree", rev, at=at).split(b"\0")
    return {path: meta for meta, _, path in (e.partition(b"\t") for e in out if e)}
want = {path: meta for path, meta in files(src, tip).items() if kept(path)}
if files(None, parent) != want:
    print("the copy's files are not main's less the list's: taking the ids out changed some (fix the rules)", file=sys.stderr)
    sys.exit(1)
git("update-ref", "refs/heads/main", parent, made)
print(f"{len(commits)} commits of main added to the copy ({written} made, {len(commits) - written} with nothing public)")
EOF
    then whole=no; git reset --quiet --hard
    else [ $? = 3 ] || exit 1; cd "$src"; fi
  fi
  [ $whole = no ] || rm -rf "$out"
fi

if [ $whole = yes ]; then
git clone --quiet --no-local --single-branch --no-tags --branch main "$src" "$out"
cd "$out"
git reset --quiet --hard "$tip"                            # (main as read above)
git filter-repo --force --invert-paths --paths-from-file "$src/tools/public_exclude.txt"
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
git reflog expire --expire=now --all && git gc --quiet --prune=now
fi

git remote remove origin 2>/dev/null || true
git remote add origin "$public" && git fetch --quiet origin main
if [ "${made_seen:-}" = "$seen" ]; then range=origin/main..main; where="the $(git rev-list --count $range) commits not yet public"
else range=main; where="the whole history"; fi

# checks: no path the list names in any commit
python3 - "$src/tools/public_exclude.txt" "$range" "$where" <<'EOF'
import re, subprocess, sys
plain, rx = [], []
for l in open(sys.argv[1]):
    l = l.strip()
    if l and not l.startswith("#"):
        (rx.append(re.compile(l[6:])) if l.startswith("regex:") else plain.append(l))
paths = set(subprocess.run(["git", "log", sys.argv[2], "--name-only", "--format="], capture_output=True, text=True).stdout.split())
left = sorted(p for p in paths if any(p == x or (x.endswith("/") and p.startswith(x)) for x in plain) or any(r.search(p) for r in rx))
print(f"{len(paths)} paths in {sys.argv[3]}; {len(left)} that the list names{': ' + ', '.join(left[:10]) if left else ''}")
sys.exit(1 if left else 0)
EOF
# every version of every file and every commit message, not only HEAD's: what was committed and later removed is
# still published
python3 - "$range" "$where" <<'EOF'
import os, re, subprocess, collections, sys
rng, where = sys.argv[1:]
KINDS = {
    "credentials, LAN addresses, home folders, run machines": re.compile(os.environb[b"SECRETS"]),
    "audit ids and working notes": re.compile(os.environb[b"NOTES"]),
}
SELF = ("tools/public_copy.sh", "tools/public_exclude.txt")       # (they name the patterns)
path = {}
for line in subprocess.run(["git", "rev-list", "--objects", rng], capture_output=True).stdout.splitlines():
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
for rec in subprocess.run(["git", "log", rng, "--format=%h%x00%B%x01"], capture_output=True).stdout.split(b"\x01"):
    h, _, body = rec.strip().partition(b"\0")
    for k, r in KINDS.items():
        if r.search(body): found[k]["messages"].add(h.decode())
for k, where_found in found.items():
    said = "; ".join(f"{len(v)} in {w} ({', '.join(sorted(v)[:5])}{', …' if len(v) > 5 else ''})" for w, v in where_found.items() if v)
    print(f"{k} in {where}: {said or 'none'}")
EOF
echo "authors in $where: $(git log --format='%an <%ae>' $range | sort -u | tr '\n' ';')"
echo "history: $(git rev-list --count HEAD) commits, $(du -sh .git | cut -f1); main at $(git rev-parse --short HEAD)"
echo "$tip $(git rev-parse main) $how $seen" > .git/public-copy-from   # (main's commit the copy is made to, the copy's, how, what checked)
if git merge-base --is-ancestor origin/main HEAD; then echo "the public main ($(git rev-parse --short origin/main)) moves on to it without a force"
else echo "NOT a fast-forward of the public main ($(git rev-parse --short origin/main)): a push would need a force"; fi
