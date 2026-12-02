#!/usr/bin/env python3
"""Rewrites the code's comments a batch of files at a time.

  rewrite.py next [--slot N] [path prefix…] [--budget CHARS]   prints the rules and the next files to read
  rewrite.py apply [--slot N]                                  applies work/edits-N.txt to slot N's batch
  rewrite.py status                                            what is left, by folder

Sessions running side by side each take a slot (default 1): `next` claims its files under a lock, so no two slots get
the same file, and a slot's `next` gives back whatever that slot claimed and did not apply.

A file is written back only when its code, with comments ignored, is unchanged (esbuild's output without whitespace or
comments for TS, JS and CSS; the AST without docstrings for Python) and its tool directives are all still there. A file
that fails stays as it was and is listed for fixing by hand. HTML and shell files are not covered.
"""
import ast, fcntl, io, json, os, re, subprocess, sys, tokenize
from collections import Counter
from contextlib import contextmanager

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WORK = os.path.join(HERE, "work")
PROGRESS, LOCK = os.path.join(WORK, "progress.json"), os.path.join(WORK, "lock")
batch_file = lambda slot: os.path.join(WORK, f"batch-{slot}.json")
edits_file = lambda slot: os.path.join(WORK, f"edits-{slot}.txt")
ESBUILD = os.path.join(ROOT, "node_modules", ".bin", "esbuild")
KINDS = {".ts": "ts", ".js": "js", ".mjs": "js", ".py": "py", ".css": "css"}
# Comments read by tools: esbuild drops them, so the code check alone would not notice one deleted.
DIRECTIVE = re.compile(r"^#!|coding[:=]|@ts-|eslint|prettier-ignore|/// <reference|[@#]__PURE__|noqa|type: ?ignore|"
                       r"pragma|SPDX|@license|/\*!|c8 ignore|istanbul|fmt: ?(off|on|skip)|pylint|#(end)?region|"
                       r"@type\b|@typedef|@template|@callback|@import|@satisfies|@param|@returns?\b")

RULES = """\
RULES. Delete by default: well over half of the comments go. Keep one only when a careful reader, without it, would
likely misread or break the code: why it is done this way, a hidden constraint, an edge case or a side effect. Delete
any that says what the code does, restates a name or a type (most comments on fields and variables), or records a
person, a date, an audit id, a ticket, a session, an example paper, or a decision and its history.
Keep an exported function's edge cases its signature does not show: what it gives for empty, missing or other input.
Keep a short reason in a block left empty on purpose (an empty catch).
Do not edit a comment for style alone: a kept comment stays as it is unless what it says needs fixing. A comment you
write is a short, plain sentence naming its subject, placed above the line it explains, within 120 columns.
Never touch a tool's directive (@ts-…, eslint, noqa, type: ignore, JSDoc types such as @type, @typedef, @param) or code.

DO: read each file below with Read, then write {edits}:
  == path/of/file.ts
  12-14:
  <the lines that replace lines 12 to 14, exactly as they are to stand, indentation included>
  40:
A range with no lines after it deletes those lines. To drop a trailing comment, give its line again without it. Line
numbers are the file's as Read shows them; ranges must not overlap. A file with no entry keeps every comment.
Then run: python3 tools/comments/rewrite.py apply --slot {slot}
Other sessions work in this tree at the same time: commit with the command apply prints (only this batch's files), and
if git reports a lock or a rejected push, run it again."""


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def save(path, data):
    os.makedirs(WORK, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)


def progress():
    prog = load(PROGRESS, {})
    for k in ("done", "hand"):
        prog.setdefault(k, [])
    prog.setdefault("taken", {})
    return prog


@contextmanager
def locked():
    """progress.json read and written by one slot at a time."""
    os.makedirs(WORK, exist_ok=True)
    with open(LOCK, "w") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        yield


def slot_of(args):
    if "--slot" in args:
        k = args.index("--slot")
        return args[k + 1], args[:k] + args[k + 2:]
    return "1", args


def tracked():
    out = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    here = os.path.relpath(HERE, ROOT) + "/"
    return sorted(p for p in out.split("\0") if os.path.splitext(p)[1] in KINDS and not p.startswith(here))


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


# A full parser is not installed (TypeScript 7 ships no JS API), so TypeScript's comments are found by this scanner. It
# guesses regex against division from the previous token; a wrong guess fails the check, which is the safe side.
REGEX_AFTER_WORD = {"return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do",
                    "else", "yield", "await"}


def js_comments(src):
    # A full parser is not installed (TypeScript 7 ships no JS API). The scanner guesses regex against division from the
    # previous token; a wrong guess shows up as a failed self-check in `next`, and that file is left for hand fixing.
    n, i, prev, braces = len(src), 0, None, []

    def template(i):
        while i < n:
            c = src[i]
            if c == "\\":
                i += 2
            elif c == "`":
                return i + 1, False
            elif c == "$" and src.startswith("{", i + 1):
                return i + 2, True
            else:
                i += 1
        return n, False

    while i < n:
        c = src[i]
        if c.isspace():
            i += 1
        elif src.startswith("//", i):
            j = src.find("\n", i)
            j = n if j < 0 else j
            yield i, j, "//"
            i = j
        elif src.startswith("/*", i):
            j = src.find("*/", i + 2)
            j = n if j < 0 else j + 2
            yield i, j, "/**" if src.startswith("/**", i) and not src.startswith("/**/", i) else "/*"
            i = j
        elif c in "'\"":
            i += 1
            while i < n and src[i] != c and src[i] != "\n":
                i += 2 if src[i] == "\\" else 1
            i, prev = i + 1, "s"
        elif c == "`":
            i, opened = template(i + 1)
            if opened:
                braces.append(0)
            prev = "{" if opened else "s"
        elif c == "{":
            if braces:
                braces[-1] += 1
            i, prev = i + 1, "{"
        elif c == "}":
            if braces and braces[-1] == 0:
                i, opened = template(i + 1)
                if not opened:
                    braces.pop()
                prev = "{" if opened else "s"
            else:
                if braces:
                    braces[-1] -= 1
                i, prev = i + 1, "}"
        elif c == "/" and (prev is None or prev in "(,=:[!&|?{};+-*%<>~^" or prev in REGEX_AFTER_WORD):
            i, cls = i + 1, False
            while i < n and src[i] != "\n" and (cls or src[i] != "/"):
                if src[i] == "\\":
                    i += 1
                elif src[i] == "[":
                    cls = True
                elif src[i] == "]":
                    cls = False
                i += 1
            i += 1
            while i < n and src[i].isalpha():
                i += 1
            prev = "s"
        elif c.isalnum() or c in "_$" or ord(c) > 127:
            j = i
            while j < n and (src[j].isalnum() or src[j] in "_$" or ord(src[j]) > 127):
                j += 1
            word, i = src[i:j], j
            prev = word if word in REGEX_AFTER_WORD else "w"
        else:
            i, prev = i + 1, c


def bare(src):
    """TypeScript with comments and white space removed: esbuild drops types, so they are compared this way."""
    out, last = [], 0
    for a, b, _ in js_comments(src):
        out.append(src[last:a])
        last = b
    out.append(src[last:])
    return re.sub(r"\s+", "", "".join(out))


def canon(path, src):
    """The file's code with comments ignored, or an error."""
    if path.endswith(".d.ts"):
        return bare(src)
    kind = KINDS[os.path.splitext(path)[1]]
    if kind == "py":
        try:
            tree = ast.parse(src)
        except SyntaxError as e:
            return f"error: {e}"
        for node in ast.walk(tree):
            if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)) and node.body:
                first = node.body[0]
                if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant) and isinstance(first.value.value, str):
                    node.body = node.body[1:] or ([] if isinstance(node, ast.Module) else [ast.Pass()])
        return ast.dump(tree)
    r = subprocess.run([ESBUILD, f"--loader={kind}", "--minify-whitespace", "--legal-comments=none", "--log-level=error"],
                       input=src, capture_output=True, text=True)
    if r.returncode:
        return f"error: {r.stderr}"
    return r.stdout + "\0" + bare(src) if kind == "ts" else r.stdout


def comment_size(path, src):
    """Characters of comment text, for showing how much a file kept."""
    kind = KINDS[os.path.splitext(path)[1]]
    if kind in ("ts", "js"):
        return sum(b - a for a, b, _ in js_comments(src))
    if kind == "css":
        return sum(map(len, re.findall(r"/\*.*?\*/", src, re.S)))
    n = sum(len(t.string) for t in tokenize.generate_tokens(io.StringIO(src).readline) if t.type == tokenize.COMMENT)
    for node in ast.walk(ast.parse(src)):
        if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)) and node.body:
            first = node.body[0]
            if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant) and isinstance(first.value.value, str):
                n += len(first.value.value)
    return n


def directives(src):
    return Counter(l.strip() for l in src.splitlines() if DIRECTIVE.search(l))


def cmd_next(args):
    slot, args = slot_of(args)
    budget = 50000
    if "--budget" in args:
        k = args.index("--budget")
        budget, args = int(args[k + 1]), args[:k] + args[k + 2:]
    with locked():
        prog = progress()
        prog["taken"] = {p: s for p, s in prog["taken"].items() if s != slot}
        skip = set(prog["done"]) | set(prog["hand"]) | set(prog["taken"])
        batch, size = [], 0
        for path in tracked():
            if path in skip or args and not any(path.startswith(a.rstrip("/")) for a in args):
                continue
            n = len(read(path))
            if batch and size + n > budget:
                break
            batch.append(path)
            size += n
        prog["taken"].update({p: slot for p in batch})
        save(PROGRESS, prog)
    for f in (batch_file(slot), edits_file(slot)):
        if os.path.exists(f):
            os.remove(f)
    if not batch:
        print("nothing left" + (f" under {' '.join(args)}" if args else ""))
        return
    save(batch_file(slot), batch)
    rules = RULES.format(edits=os.path.relpath(edits_file(slot), ROOT), slot=slot)
    print(rules + f"\n\nFILES ({size} characters):\n" + "\n".join(batch))


def parse_edits(file):
    edits, path, cur = {}, None, None
    with open(file, encoding="utf-8") as f:
        for line in f.read().splitlines():
            if line.startswith("== "):
                path, cur = line[3:].strip(), None
                edits.setdefault(path, [])
            elif m := re.fullmatch(r"(\d+)(?:-(\d+))?:", line):
                if path is None:
                    sys.exit(f"edits: a range before any == path: {line!r}")
                cur = [int(m[1]), int(m[2] or m[1]), []]
                edits[path].append(cur)
            elif cur is not None:
                cur[2].append(line)
            elif line.strip():
                sys.exit(f"edits: cannot read {line!r}")
    for ranges in edits.values():
        for r in ranges:
            while r[2] and not r[2][-1].strip():
                r[2].pop()
    return edits


def cmd_apply(args):
    slot, _ = slot_of(args)
    batch = load(batch_file(slot), None)
    if not batch:
        sys.exit(f"no batch in slot {slot}: run next first")
    edits = parse_edits(edits_file(slot)) if os.path.exists(edits_file(slot)) else {}
    stray = sorted(set(edits) - set(batch))
    if stray:
        sys.exit(f"edits: not in this batch: {stray}")
    prog = {"done": [], "hand": []}
    written = []
    for path in batch:
        ranges = sorted(edits.get(path, []))
        if ranges:
            src = read(path)
            lines = src.split("\n")
            bad = [r for r in ranges if not 1 <= r[0] <= r[1] <= len(lines)]
            bad += [b for a, b in zip(ranges, ranges[1:]) if b[0] <= a[1]]
            if bad:
                print(f"FAILED {path}: ranges out of the file or overlapping: {[r[:2] for r in bad]}")
                prog["hand"].append(path)
                continue
            for a, b, new in reversed(ranges):
                lines[a - 1:b] = new
            out = "\n".join(lines)
            if canon(path, out) != canon(path, src):
                print(f"FAILED {path}: its code would change; left as it was and listed for hand fixing")
                prog["hand"].append(path)
                continue
            if directives(out) != directives(src):
                print(f"FAILED {path}: a tool directive would change; left as it was and listed for hand fixing")
                prog["hand"].append(path)
                continue
            with open(os.path.join(ROOT, path), "w", encoding="utf-8") as f:
                f.write(out)
            written.append(path)
            before, after = comment_size(path, src), comment_size(path, out)
            print(f"{path}: kept {after / max(1, before):.0%} of its comment text ({before} -> {after} characters)")
            for a, b, new in ranges:
                for k, l in enumerate(new):
                    if len(l) > 120:
                        print(f"  line {a + k} of the new lines is {len(l)} columns: rewrap it to 120")
        prog["done"].append(path)
    with locked():
        shared = progress()
        shared["done"] += prog["done"]
        shared["hand"] += prog["hand"]
        shared["taken"] = {p: s for p, s in shared["taken"].items() if p not in batch}
        save(PROGRESS, shared)
    os.remove(batch_file(slot))
    print(f"{len(written)} files rewritten, {len(batch) - len(written)} unchanged or failed")
    if written:
        print("Commit with: git commit -m \"<message>\" -- " + " ".join(written) + " && git push")


def cmd_status(_):
    prog = progress()
    skip = set(prog["done"]) | set(prog["hand"])
    if prog["taken"]:
        print(f"taken: {len(prog['taken'])} files by slots {' '.join(sorted(set(prog['taken'].values())))}")
    left = Counter()
    for path in tracked():
        if path not in skip:
            left["/".join(path.split("/")[:2])] += len(read(path))
    for top, n in left.most_common():
        print(f"{n:9} {top}")
    print(f"{sum(left.values()):9} characters left")
    if prog["hand"]:
        print("by hand:", *prog["hand"], sep="\n  ")
    print("not covered: HTML and shell files")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    {"next": cmd_next, "apply": cmd_apply, "status": cmd_status}.get(cmd, lambda _: sys.exit(__doc__))(sys.argv[2:])
