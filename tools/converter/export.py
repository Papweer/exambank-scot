"""Assembled questions -> the development export, courses/<course>/review/site/q/<id>.json and its drawing files,
which the development pages (tools/devsite/) draw as the site draws its own and tools/export_site.py turns into the
site's dataset (docs/converter.md, "The development export").

  collect(q, qs, jobs, sp) per question, then write(qs, jobs) once: one MathJax batch for every formula
  maths_cache(q) -> its formulas typeset by MathJax ({key: w, h, d, svg}), shipped with the question file
  figures_out(q) -> its figures' drawing files (drawings.py) beside the question file
  originals_out(q, sp) -> a course shown as printed: each frame's original (originals.py) and its files
  fixed(q) -> the words a printed paper lost put back by hand (the course's text_overrides.json)
What assembly gives, without its working keys (READ lists the private ones something reads).
"""
import hashlib, json, os
from common import COURSE_DIR, CONFIG, load_json
from converter import assemble, layout, drawings, mathjax

DEV_DIR = os.path.join(COURSE_DIR, "review", "site")
# Words a printed paper lost (text cut off at a cell's foot, say: nothing of them is in the PDF, so no rule can read
# them), put back by hand: {question id: [{piece ("stem", "a.i", or "ms.<key>" for a marking row), after (the words a
# run ends with, once in the piece), runs (text runs and line breaks put in after it), why}]}
TEXT_OVERRIDES = load_json(os.path.join(COURSE_DIR, "text_overrides.json"), {})
READ = {"_fill", "_ph", "_src", "_at", "_check", "_far", "_long", "_reset", "_space", "_space_style"}   # the private keys something reads from an exported question (the
                                                      # pages: a slot's printed text, a formula's printed box; the
                                                      # comparison: where a formula and an object were printed; the
                                                      # review tools: figure checks, the re-setting report; the
                                                      # site's export: a piece's answer space)


def _public(x):
    """a question as written: private keys (assembly's working: `_draw`, `_ink`, `_src`…) left out unless read"""
    if isinstance(x, dict):
        return {k: _public(v) for k, v in x.items() if not k.startswith("_") or k in READ}
    if isinstance(x, list):
        return [_public(v) for v in x]
    return x


def _jobs(q, jobs):
    for key, style_key in (("pieces", "style"), ("ms", "ms_style")):
        for piece in q.get(key, {}).values():
            for o, _, _ in assemble.objects(piece):
                for para in o.get("paras", []):
                    for r in para["runs"]:
                        if "tex" in r:
                            k = layout.maths_key(r, q[style_key])
                            jobs.setdefault(k, {"id": k, "tex": r["tex"], "size": layout.size(r, q[style_key]),
                                                **mathjax.own(r)})
    return jobs


def maths_cache(q, typeset=True):
    """{key: {"w", "h", "d", "svg"}} of the question's formulas, typeset by MathJax (tools/mathcheck.mjs); also put in
    layout.MATHS, so the converter measures them as the site does"""
    jobs = _jobs(q, {})
    if typeset:
        _typeset(jobs)
    return {k: layout.MATHS[k] for k in sorted(jobs) if k in layout.MATHS}


def _typeset(jobs):
    res = mathjax.typeset([j for k, j in sorted(jobs.items()) if k not in layout.MATHS])
    for k, r in res.items():
        layout.MATHS[k] = {"w": round(r.get("w", 0), 3), "h": round(r.get("h", 0), 3), "d": round(r.get("d", 0), 3),
                           "svg": r.get("svg", ""), "ok": r["ok"]}      # (LaTeX MathJax could not typeset: nothing drawn)


def digest(qid):
    """a digest of what the development export draws a question from, both sides: its pieces and scheme frames (the
    header row too), their styles, the formulas they hold and their figure files (the comparison keeps the digest of
    what it compared: one of an older export is out of date)"""
    path = os.path.join(DEV_DIR, "q", f"{qid}.json")
    if not os.path.exists(path):
        return None
    q = json.load(open(path))
    frames = [(p, q["style"]) for p in q["pieces"].values()] + \
        [(p, q.get("ms_style")) for p in [*q.get("ms", {}).values(), *([q["ms_head"]] if q.get("ms_head") else [])]]
    h = hashlib.sha1(json.dumps([q["pieces"], q.get("ms"), q.get("ms_head"), q["style"], q.get("ms_style")],
                                sort_keys=True, ensure_ascii=False).encode())
    keys, files = set(), []
    for piece, style in frames:
        for o, _, _ in assemble.objects(piece):
            keys |= {layout.maths_key(r, style) for p in o.get("paras", []) for r in p["runs"] if "tex" in r}
            if o["t"] == "img":
                files.append(o["src"])
    h.update(json.dumps([q.get("maths", {}).get(k) for k in sorted(keys)], sort_keys=True, ensure_ascii=False).encode())
    for src in sorted(set(files)):
        with open(os.path.join(DEV_DIR, src), "rb") as fh:
            h.update(fh.read())
    return h.hexdigest()


def figures_out(q):
    """each figure's drawing file next to the question file (drawings.py), written only when its bytes change, and its
    check in the figure's `_check`; files of figures the question no longer has removed"""
    folder = os.path.join(DEV_DIR, "q", q["id"])
    os.makedirs(folder, exist_ok=True)
    written = set()
    for key in ("pieces", "ms"):
        for piece in q.get(key, {}).values():
            for o, _, _ in assemble.objects(piece):
                if o["t"] == "group" and o.get("role") == "figure":
                    img = o["children"][0]
                    data, check = drawings.figure_file(o)
                    data = data.encode() if isinstance(data, str) else data
                    path = os.path.join(DEV_DIR, img["src"])
                    if not (os.path.exists(path) and os.path.getsize(path) == len(data) and _read(path) == data):
                        with open(path, "wb") as fh:
                            fh.write(data)
                    written.add(os.path.basename(path))
                    o["_check"] = check
    for name in os.listdir(folder):
        if name.startswith("fig-") and name not in written:
            os.remove(os.path.join(folder, name))


def _read(path):
    with open(path, "rb") as fh:
        return fh.read()


def fixed(q, overrides=None):
    """q with its text overrides put in (once: a run already followed by them is left), in place -> q: each line they
    add grows the piece (or marking row) by a line, moves down what lies under the text and carries a row's column
    rules that reached its foot to its new foot; one whose words are no longer found is said, not applied"""
    for fix in (TEXT_OVERRIDES if overrides is None else overrides).get(q["id"], []):
        where, key = ("ms", fix["piece"][3:]) if fix["piece"].startswith("ms.") else ("pieces", fix["piece"])
        piece = q.get(where, {}).get(key)
        spots = [(o, para["runs"], k) for o, _, _ in (assemble.objects(piece) if piece else []) for para in o.get("paras", [])
                 for k, r in enumerate(para["runs"]) if r.get("s", "").endswith(fix["after"])]
        if len(spots) != 1:
            print(f"text_overrides.json: {q['id']} {fix['piece']}: \"{fix['after']}\" found {len(spots)} times, not 1: not applied")
            continue
        o, runs, k = spots[0]
        if runs[k + 1:k + 1 + len(fix["runs"])] == fix["runs"]:
            continue
        runs[k + 1:k + 1] = [dict(r) for r in fix["runs"]]
        style = q.get("ms_style" if where == "ms" else "style", {})
        grow = sum(1 for r in fix["runs"] if r.get("lb") or r.get("br")) * o.get("lf", style.get("lf", 1.2)) * o.get("size", style.get("size", 11.0))
        _grow(piece, o, grow)
    return q


def _grow(frame, o, grow):
    """a frame grown by `grow` pt under its text o: a table holding o grows the row of o's cell, and what lies under
    that row moves down; a text of the frame's own moves what starts under it, across from it; vertical rules running
    across where it grew run on; the frame as much taller"""
    holder = next((t for t in frame["objects"] if t["t"] == "table"
                   and any(ch is o for cell in t["cells"] for ch in cell["children"])), None)
    if holder is not None:
        cell = next(c for c in holder["cells"] if any(ch is o for ch in c["children"]))
        r = cell["r"] + cell.get("rs", 1) - 1
        at = holder["y"] + sum(holder["rows"][:r + 1])     # (the row's foot, before it grows)
        holder["rows"][r] = round(holder["rows"][r] + grow, 2)
        under = lambda other: other is not holder and other.get("y", 0) >= at - 0.01
    else:
        at = o["y"]
        under = lambda other: other is not o and other.get("y", 0) > o["y"] and other["x"] < o["x"] + o["w"] \
            and o["x"] < other["x"] + other.get("w", 0)
    for other in frame["objects"]:
        if other["t"] == "shape" and other.get("w", 0) == 0 and other["y"] < at < other["y"] + other.get("h", 0):
            other["h"] = round(other["h"] + grow, 2)       # (a column's rule across it: on to the new foot)
        elif under(other):
            other["y"] = round(other["y"] + grow, 2)
    frame["h"] = round(frame["h"] + grow, 2)


def originals_out(q, sp):
    """a course shown as printed (course.json "originals"): each frame's original (originals.py) in its `orig`, its
    files written beside the question file (only when their bytes change); files of frames it no longer has removed"""
    from converter import originals
    folder = os.path.join(DEV_DIR, "q", q["id"])
    os.makedirs(folder, exist_ok=True)
    written = set()
    for (where, key), (orig, files, _) in originals.frames(q, sp).items():
        frame = q[where] if key is None else q[where][key]
        if orig is None:
            frame.pop("orig", None)
            continue
        frame["orig"] = orig
        for name, text in files.items():
            data, path = text.encode(), os.path.join(folder, name)
            if not (os.path.exists(path) and os.path.getsize(path) == len(data) and _read(path) == data):
                with open(path, "wb") as fh:
                    fh.write(data)
            written.add(name)
    for name in os.listdir(folder):
        if name.startswith("orig-") and name not in written:
            os.remove(os.path.join(folder, name))


def collect(q, qs, jobs, sp=None):
    """an assembled question taken for the export: its figure files written (and its originals, for a course shown
    as printed: sp, its spec), its formulas listed for the batch"""
    figures_out(q)
    if CONFIG.get("originals") and sp is not None:
        originals_out(q, sp)
    _jobs(q, jobs)
    qs.append(q)


def write(qs, jobs):
    """the collected questions' formulas typeset in one MathJax batch, then each question's file written -> paths"""
    os.makedirs(os.path.join(DEV_DIR, "q"), exist_ok=True)
    _typeset(jobs)
    paths = []
    for q in qs:
        q["maths"] = maths_cache(q, typeset=False)
        path = os.path.join(DEV_DIR, "q", f"{q['id']}.json")
        with open(path, "w") as fh:
            json.dump(fixed(_public(q)), fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        paths.append(path)
    return paths
