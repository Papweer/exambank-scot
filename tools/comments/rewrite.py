#!/usr/bin/env python3
"""Rewrites the code's comments a batch at a time.

  rewrite.py next [path prefix…] [--budget CHARS]   prints the rules and the next comments, each with its code
  rewrite.py apply                                  applies work/edits.txt to the batch `next` printed
  rewrite.py status                                 what is left, by folder

A file is written back only when its code, with comments ignored, is unchanged: esbuild's output without whitespace or
comments for TS, JS and CSS, the AST without docstrings for Python. A file that fails stays as it was and is listed for
fixing by hand. HTML and shell files are not scanned.
"""
import ast, bisect, hashlib, io, json, os, re, subprocess, sys, textwrap, tokenize

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WORK = os.path.join(HERE, "work")
BATCH, PROGRESS, EDITS = (os.path.join(WORK, n) for n in ("batch.json", "progress.json", "edits.txt"))
ESBUILD = os.path.join(ROOT, "node_modules", ".bin", "esbuild")
WIDTH = 120
CONTEXT = 8
KINDS = {".ts": "ts", ".js": "js", ".mjs": "js", ".py": "py", ".css": "css"}
# These comments are read by tools, so they are never offered for deletion.
DIRECTIVE = re.compile(r"^#!|coding[:=]|@ts-|eslint|prettier-ignore|/// <reference|[@#]__PURE__|noqa|type: ?ignore|"
                       r"pragma|SPDX|@license|^/\*!|c8 ignore|istanbul|fmt: ?(off|on|skip)|pylint|#(end)?region|"
                       r"@type\b|@typedef|@template|@callback|@import|@satisfies")

RULES = f"""\
RULES. Most comments go. Keep or rewrite one only when the code cannot say it: why it is done this way, a hidden
constraint, an edge case or a side effect a reader would otherwise miss. Delete any that says what the code does or
repeats a name, and never keep a person, a date, an audit id, a ticket, a session, or a decision and its history. A
rewrite is short and plain: the why only. When the code shown is not enough to judge, keep the comment rather than open
the file.
Keep an exported function's edge cases its signature does not show: what it gives for empty, missing or other input.
Keep a short reason in a block left empty on purpose (an empty catch).
A kept or rewritten comment reads on its own: a sentence naming its subject, not a clause cut from a longer one, and not
wrapped whole in (…).
REPLY by writing {os.path.relpath(EDITS, ROOT)}, one line per comment you keep: `N =` keeps comment N as it is, `N: text`
rewrites it (lines indented by two spaces carry on the text). Every id left out is deleted.
Then run: python3 tools/comments/rewrite.py apply
Lines marked | hold the comment; the others are the code around it."""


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


def tracked():
    out = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    here = os.path.relpath(HERE, ROOT) + "/"
    return sorted(p for p in out.split("\0") if os.path.splitext(p)[1] in KINDS and not p.startswith(here))


# ---------------------------------------------------------------- scanning
# Each scanner yields (start offset, end offset, style). Offsets, not rows, because a JS block comment can sit mid-line.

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


def css_comments(src):
    n, i = len(src), 0
    while i < n:
        c = src[i]
        if src.startswith("/*", i):
            j = src.find("*/", i + 2)
            j = n if j < 0 else j + 2
            yield i, j, "/*"
            i = j
        elif c in "'\"":
            i += 1
            while i < n and src[i] != c and src[i] != "\n":
                i += 2 if src[i] == "\\" else 1
            i += 1
        else:
            i += 1


def py_comments(src, starts):
    for t in tokenize.generate_tokens(io.StringIO(src).readline):
        if t.type == tokenize.COMMENT:
            a = starts[t.start[0] - 1] + t.start[1]
            yield a, a + len(t.string), "#"


def docstring_owners(tree):
    for node in ast.walk(tree):
        if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)) and node.body:
            first = node.body[0]
            if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant) and isinstance(first.value.value, str):
                yield node, first


def units_of(path, src):
    """The file's comments as units: a run of line comments in one column is one unit, and so is a trailing comment
    with the lines of comment that carry it on below in its column."""
    kind = KINDS[os.path.splitext(path)[1]]
    lines = src.splitlines(keepends=True)
    starts = [0]
    for line in lines:
        starts.append(starts[-1] + len(line))
    rc = lambda off: (bisect.bisect_right(starts, off) - 1, off - starts[bisect.bisect_right(starts, off) - 1])
    raw = {"ts": js_comments, "js": js_comments, "css": css_comments}.get(kind)
    found = list(raw(src)) if raw else list(py_comments(src, starts))
    units = []
    for a, b, style in found:
        text = src[a:b]
        if DIRECTIVE.search(text):
            units.append(None)
            continue
        (r0, c0), (r1, c1) = rc(a), rc(max(a, b - 1))
        c1 += 1
        before, after = lines[r0][:c0].strip(), lines[r1][c1:].strip()
        if before and after:
            if r0 != r1:
                units.append(None)
                continue
            k = "inline"
        else:
            k = "trail" if before else "block"
        prev = units[-1] if units else None
        if (k == "block" and style in ("//", "#") and prev and prev["style"] == style and prev["kind"] in ("block", "trail")
                and prev["end"] == r0 - 1 and prev["col"] == c0):
            prev["end"] = r0
            continue
        units.append({"kind": k, "style": style, "row": r0, "end": r1, "col": c0, "ecol": c1})
    units = [u for u in units if u]
    if kind == "py":
        for owner, doc in docstring_owners(ast.parse(src)):
            r0, r1 = doc.lineno - 1, doc.end_lineno - 1
            if lines[r0][:doc.col_offset].strip() or lines[r1][doc.end_col_offset:].strip():
                continue
            units.append({"kind": "doc", "style": '"""', "row": r0, "end": r1, "col": doc.col_offset,
                          "alone": len(owner.body) == 1 and not isinstance(owner, ast.Module),
                          "head": None if isinstance(owner, ast.Module) else owner.lineno - 1})
        units.sort(key=lambda u: u["row"])
    return units, lines


# ---------------------------------------------------------------- the check

def canon(path, src):
    kind = KINDS[os.path.splitext(path)[1]]
    if kind == "py":
        try:
            tree = ast.parse(src)
        except SyntaxError as e:
            return f"error: {e}"
        for owner, _ in list(docstring_owners(tree)):
            owner.body = owner.body[1:] or ([] if isinstance(owner, ast.Module) else [ast.Pass()])
        return ast.dump(tree)
    if path.endswith(".d.ts"):
        # esbuild rejects declarations without bodies, so these are compared as text, trusting the scanner.
        return re.sub(r"\s+", "", strip_all(src, path))
    r = subprocess.run([ESBUILD, f"--loader={kind}", "--minify-whitespace", "--legal-comments=none", "--log-level=error"],
                       input=src, capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else f"error: {r.stderr}"


def strip_all(src, path):
    """The file with every scanned comment removed, for checking the scanner found only comments."""
    units, lines = units_of(path, src)
    return edit(lines, units, {})[0]


# ---------------------------------------------------------------- applying

def wrap(text, indent, style, kind):
    pad = " " * indent
    if style == '"""':
        body = textwrap.wrap(text, WIDTH - indent - 6) or [""]
        body[0] = '"""' + body[0]
        body[-1] += '"""'
        return [f"{pad}{l}\n" for l in body]
    if style in ("/*", "/**") and (kind == "css" or style == "/**"):
        one = f"{pad}{style} {text} */"
        if len(one) <= WIDTH:
            return [one + "\n"]
        return [f"{pad}{style}\n"] + [f"{pad} * {l}\n" for l in textwrap.wrap(text, WIDTH - indent - 3)] + [f"{pad} */\n"]
    mark = "#" if style == "#" else "//"
    return [f"{pad}{mark} {l}\n" for l in textwrap.wrap(text, WIDTH - indent - len(mark) - 1)]


def edit(lines, units, acts, kind="ts"):
    """acts: unit index -> "keep" or new text; a unit not in acts is deleted. Returns the new text and, for each old row,
    its row in the new text (for carrying a part-done file's progress over)."""
    slots = [[l] for l in lines]
    for i in sorted(range(len(units)), key=lambda i: -units[i]["row"]):
        u, act = units[i], acts.get(i)
        if act == "keep":
            continue
        r0, r1, line = u["row"], u["end"], lines[u["row"]]
        nl = "\n" if line.endswith("\n") else ""
        if u["kind"] == "inline":
            left, right = line[:u["col"]].rstrip(" "), line[u["ecol"]:].lstrip(" ")
            if act is None:
                gap = " " if left and right and left[-1] not in "([{" and right[0] not in ",;)]}" else ""
                slots[r0] = [left + gap + right]
            else:
                slots[r0] = [f"{left} /* {act} */ {right}"]
            continue
        for r in range(r0 + 1, r1 + 1):
            slots[r] = []
        if u["kind"] == "trail":
            code = line[:u["col"]].rstrip()
            if act is None:
                slots[r0] = [code + nl]
            else:
                mark = "# {}" if u["style"] == "#" else "/* {} */" if kind == "css" else "// {}"
                same = line[:u["col"]] + mark.format(act)
                indent = len(line) - len(line.lstrip())
                slots[r0] = [same + "\n"] if len(same) <= WIDTH else wrap(act, indent, u["style"], kind) + [code + nl]
            continue
        if act is not None:
            slots[r0] = wrap(act, u["col"], u["style"], kind)
            continue
        slots[r0] = [" " * u["col"] + "pass\n"] if u.get("alone") else []
        before = next((s[-1] for s in reversed(slots[:r0]) if s), None)
        follow = slots[r1 + 1] if r1 + 1 < len(slots) else None
        opens = before is None or not before.strip() or before.rstrip().endswith(("{", ":", "(", "[")) or u["kind"] == "doc"
        if opens and follow == [lines[r1 + 1]] and not lines[r1 + 1].strip():
            slots[r1 + 1] = []
    rows, out = [], []
    for s in slots:
        rows.append(len(out))
        out.extend(s)
    rows.append(len(out))
    return "".join(out), rows


# ---------------------------------------------------------------- commands

def render(units, todo, lines, first, budget):
    """The lines around each comment in todo, each line once (comments close together share their code), until the
    budget runs out. Context after a comment stops at the next comment, so a comment's lines carry only its own id."""
    clip = lambda l: l.rstrip("\n")[:160]
    out, size, shown, n = [], 0, -1, 0
    for k in todo:
        u = units[k]
        nxt = units[k + 1]["row"] if k + 1 < len(units) else len(lines)
        a = u["row"]
        if u["kind"] == "doc" and u["head"] is not None:
            a = u["head"]
        elif u["kind"] in ("block", "trail"):
            p = next((r for r in range(u["row"] - 1, -1, -1) if lines[r].strip()), None)
            if p is not None and u["row"] - p <= 2:
                a = p
        b = u["end"]
        if u["kind"] in ("block", "doc"):
            while b + 1 < min(nxt, u["end"] + 1 + CONTEXT) and lines[b + 1].strip():
                b += 1
        part = ["…"] if a > shown + 1 and out else []
        for r in range(max(a, shown + 1), b + 1):
            tag = f"#{first + n}| " if r == u["row"] else "  | " if u["row"] < r <= u["end"] else "    "
            part.append(tag + clip(lines[r]))
        cost = sum(len(x) + 1 for x in part)
        if n and size + cost > budget:
            break
        out += part
        size, shown, n = size + cost, max(shown, b), n + 1
    return "\n".join(out), n


def cmd_next(args):
    budget = 120000
    if "--budget" in args:
        k = args.index("--budget")
        budget, args = int(args[k + 1]), args[:k] + args[k + 2:]
    prog = load(PROGRESS, {"done": {}, "hand": []})
    batch, text, n = [], [], 0
    for path in tracked():
        if args and not any(path.startswith(a.rstrip("/")) for a in args):
            continue
        done = prog["done"].get(path, -1)
        if done is True or path in prog["hand"]:
            continue
        with open(os.path.join(ROOT, path), encoding="utf-8") as f:
            src = f.read()
        units, lines = units_of(path, src)
        todo = [k for k, u in enumerate(units) if u["row"] > done]
        if not todo:
            prog["done"][path] = True
            continue
        if canon(path, src) != canon(path, strip_all(src, path)):
            print(f"skipped {path}: the scanner misread it; fix its comments by hand", file=sys.stderr)
            prog["hand"].append(path)
            continue
        left = budget - sum(map(len, text))
        if text and left <= 0:
            break
        body, count = render(units, todo, lines, n + 1, left)
        batch.append({"path": path, "sha": hashlib.sha1(src.encode()).hexdigest(), "first": n + 1,
                      "units": todo[:count], "complete": count == len(todo)})
        text.append(f"== {path}\n" + body)
        n += count
        if not batch[-1]["complete"] or sum(map(len, text)) >= budget:
            break
    save(PROGRESS, prog)
    if not batch:
        print("nothing left" + (f" under {' '.join(args)}" if args else ""))
        return
    save(BATCH, batch)
    if os.path.exists(EDITS):
        os.remove(EDITS)
    print(RULES + "\n\n" + "\n\n".join(text))
    print(f"\n({n} comments in {len(batch)} files)")


def parse_edits():
    acts, cur = {}, None
    with open(EDITS, encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            m = re.match(r"(\d+)\s*(=|:)\s*(.*)$", line.rstrip("\n"))
            if m and not line[0].isspace():
                cur = int(m[1])
                acts[cur] = "keep" if m[2] == "=" else m[3].strip()
            elif line[0].isspace() and cur is not None and acts[cur] != "keep":
                acts[cur] += " " + line.strip()
            else:
                sys.exit(f"edits: cannot read {line!r}")
    bad = [k for k, v in acts.items() if v != "keep" and "*/" in v]
    if bad:
        sys.exit(f"edits: */ inside the text of {bad}")
    return acts


def cmd_apply(_):
    batch = load(BATCH, None)
    if not batch:
        sys.exit("no batch: run next first")
    acts = parse_edits()
    total = sum(len(f["units"]) for f in batch)
    stray = sorted(k for k in acts if not 1 <= k <= total)
    if stray:
        sys.exit(f"edits: no comment {stray} in this batch of {total}")
    prog = load(PROGRESS, {"done": {}, "hand": []})
    deleted = kept = rewritten = 0
    for f in batch:
        path = f["path"]
        with open(os.path.join(ROOT, path), encoding="utf-8") as fh:
            src = fh.read()
        if hashlib.sha1(src.encode()).hexdigest() != f["sha"]:
            print(f"skipped {path}: changed since next")
            continue
        units, lines = units_of(path, src)
        mine = {k: f["first"] + j for j, k in enumerate(f["units"])}
        file_acts = {k: acts[n] for k, n in mine.items() if n in acts}
        file_acts.update({k: "keep" for k in range(len(units)) if k not in mine})
        new, rows = edit(lines, units, file_acts, KINDS[os.path.splitext(path)[1]])
        if canon(path, new) != canon(path, src):
            print(f"FAILED {path}: its code would change; left as it was and listed for hand fixing")
            prog["hand"].append(path)
            continue
        with open(os.path.join(ROOT, path), "w", encoding="utf-8") as fh:
            fh.write(new)
        for k in f["units"]:
            a = file_acts.get(k)
            kept += a == "keep"
            deleted += a is None
            rewritten += a not in (None, "keep")
        last = units[f["units"][-1]]["end"]
        prog["done"][path] = True if f["complete"] else rows[last + 1] - 1
    save(PROGRESS, prog)
    os.remove(BATCH)
    print(f"deleted {deleted}, rewrote {rewritten}, kept {kept}")


def cmd_status(_):
    prog = load(PROGRESS, {"done": {}, "hand": []})
    left = {}
    for path in tracked():
        done = prog["done"].get(path, -1)
        if done is True or path in prog["hand"]:
            continue
        with open(os.path.join(ROOT, path), encoding="utf-8") as f:
            units, _ = units_of(path, f.read())
        n = sum(u["row"] > done for u in units)
        if n:
            top = "/".join(path.split("/")[:2])
            left[top] = left.get(top, 0) + n
    for top, n in sorted(left.items(), key=lambda kv: -kv[1]):
        print(f"{n:6} {top}")
    print(f"{sum(left.values()):6} comments left")
    if prog["hand"]:
        print("by hand:", *prog["hand"], sep="\n  ")
    print("not scanned: HTML and shell files")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    {"next": cmd_next, "apply": cmd_apply, "status": cmd_status}.get(cmd, lambda _: sys.exit(__doc__))(sys.argv[2:])
