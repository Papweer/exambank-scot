"""MathJax for the converter (tools/mathcheck.mjs): LaTeX in, typeset formulas out.

  typeset(jobs) -> {id: result}   jobs: [{id, tex, size, script?}]; a result as mathcheck.mjs gives it (ok, error,
                                  w, h, d, glyphs, rules, svg)

Each formula is typeset once at size 1 and kept on disk (courses/<course>/cache/convert/mathjax.sqlite) by its LaTeX
and script share. Another size scales what was kept exactly as mathcheck.mjs scales it: every length there is
v / 1000 * size; v / 1000 is kept and the product is made here, the same two floating-point operations, so a kept
result equals a fresh one bit for bit (the SVG does not depend on the size). What is not kept is typeset by one node
process kept open for the run (mathcheck.mjs --serve). The cache empties itself when mathcheck.mjs, its tuning files
or MathJax's version change; a tuning study (MATHJAX_TUNE or MATHJAX_GLYPHS set: fit_mathjax.py) bypasses it.
"""
import atexit, hashlib, json, os, sqlite3, subprocess, tempfile
from common import CACHE_DIR, ROOT

MATHCHECK = os.path.join(ROOT, "tools", "mathcheck.mjs")
STORE = os.path.join(CACHE_DIR, "convert", "mathjax.sqlite")
INPUTS = [MATHCHECK, os.path.join(ROOT, "tools", "mathjax_style.json"), os.path.join(ROOT, "tools", "mathjax_glyphs.json"),
          os.path.join(ROOT, "node_modules", "mathjax", "package.json"),
          os.path.join(ROOT, "node_modules", "@mathjax", "mathjax-termes-font", "package.json")]
CHUNK = 500          # keys per lookup (SQLite's limit on bound parameters is far above it)


def _tuning():
    return bool(os.environ.get("MATHJAX_TUNE")) or os.environ.get("MATHJAX_GLYPHS") == "0"


_node = {}


def _server():
    """the run's node process (started when first needed, closed at exit)"""
    p = _node.get("p")
    if p is None or p.poll() is not None:
        err = tempfile.TemporaryFile(mode="w+")
        p = subprocess.Popen(["node", MATHCHECK, "--serve"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=err,
                             text=True, cwd=ROOT)
        _node.update(p=p, err=err)
        atexit.register(p.stdin.close)
    return p


def _fresh(jobs):
    """the jobs typeset by MathJax now -> [result] in their order"""
    line = json.dumps(jobs)
    if _tuning():                                         # (a tuning study changes MathJax between calls)
        res = subprocess.run(["node", MATHCHECK], input=line, capture_output=True, text=True, cwd=ROOT)
        if res.returncode:
            raise RuntimeError(res.stderr[-2000:])
        return json.loads(res.stdout)
    p = _server()
    p.stdin.write(line + "\n")
    p.stdin.flush()
    out = p.stdout.readline()
    if not out:
        _node["err"].seek(0)
        raise RuntimeError("tools/mathcheck.mjs stopped: " + _node["err"].read()[-2000:])
    return json.loads(out)


_db = {}


def _store():
    """the kept results, emptied when what makes them changes"""
    if "con" not in _db:
        h = hashlib.sha1()
        for path in INPUTS:
            with open(path, "rb") as fh:
                h.update(fh.read())
        os.makedirs(os.path.dirname(STORE), exist_ok=True)
        con = sqlite3.connect(STORE)
        con.execute("create table if not exists kept (key text primary key, result text)")
        con.execute("create table if not exists meta (name text primary key, value text)")
        row = con.execute("select value from meta where name = 'stamp'").fetchone()
        if row is None or row[0] != h.hexdigest():
            con.execute("delete from kept")
            con.execute("insert or replace into meta values ('stamp', ?)", (h.hexdigest(),))
            con.commit()
        _db["con"] = con
    return _db["con"]


def _key(job):
    return json.dumps([job["tex"], job.get("script")], ensure_ascii=False)


def _js(x):
    """a number as it comes back from JavaScript's JSON: a whole one without its point (an int here)"""
    return int(x) if isinstance(x, float) and x.is_integer() else x


def _sized(r, job):
    """a result kept at size 1, at the job's size (the products mathcheck.mjs makes) and with its id"""
    k = job["size"]
    out = {**r, "id": job["id"]}
    if "w" in r:
        out["w"], out["h"], out["d"] = _js(r["w"] * k), _js(r["h"] * k), _js(r["d"] * k)
        out["glyphs"] = [{**g, "x": _js(g["x"] * k), "y": _js(g["y"] * k)} for g in r["glyphs"]]
        out["rules"] = [{**x, "x": _js(x["x"] * k), "y": _js(x["y"] * k), "w": _js(x["w"] * k), "h": _js(x["h"] * k)}
                        for x in r["rules"]]
    return out


def typeset(jobs):
    if not jobs:
        return {}
    if _tuning():
        return {r["id"]: r for r in _fresh(jobs)}
    con = _store()
    keys = {j["id"]: _key(j) for j in jobs}
    wanted = sorted(set(keys.values()))
    kept = {}
    for i in range(0, len(wanted), CHUNK):
        part = wanted[i:i + CHUNK]
        rows = con.execute(f"select key, result from kept where key in ({','.join('?' * len(part))})", part)
        kept.update((k, json.loads(v)) for k, v in rows)
    missing = [k for k in wanted if k not in kept]
    if missing:
        unit = []
        for k in missing:
            tex, script = json.loads(k)
            unit.append({"id": k, "tex": tex, "size": 1, **({"script": script} if script is not None else {})})
        for r in _fresh(unit):
            kept[r.pop("id")] = r
        con.executemany("insert or replace into kept values (?, ?)",
                        [(k, json.dumps(kept[k], ensure_ascii=False)) for k in missing])
        con.commit()
    return {j["id"]: _sized(kept[keys[j["id"]]], j) for j in jobs}
