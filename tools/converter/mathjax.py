"""MathJax for the converter (tools/mathcheck.mjs): LaTeX in, typeset formulas out.

  typeset(jobs) -> {id: result}   jobs: [{id, tex, size, script?, rel?, bin?, num?, arrow?, digits?, letters?}]; a result
                                  as mathcheck.mjs gives it (ok, error, w, h, d, glyphs, rules, svg)
  own(run) -> the job's settings of a formula's run (what it has of its own: `ss`, `rel`, `bin`, `num`, `arrow`,
      `digits`, `letters`)
  ident(run) -> (LaTeX, its settings): the formula as MathJax sets it, whatever its size

Each formula is typeset once at size 1 and kept on disk (courses/<course>/cache/convert/mathjax.sqlite) by its LaTeX
and its own settings. Another size scales what was kept exactly as mathcheck.mjs scales it: every length there is
v / 1000 * size; v / 1000 is kept and the product is made here, the same two floating-point operations, so a kept
result equals a fresh one bit for bit (the SVG does not depend on the size). What is not kept is typeset by one node
process kept open for the run (mathcheck.mjs --serve). The cache empties itself when mathcheck.mjs, its tuning files
(shared/mathjax/) or MathJax's version change; a tuning study (MATHJAX_TUNE set: fit_mathjax.py) bypasses it.
"""
import atexit, json, os, subprocess, tempfile
from common import ROOT, MATHJAX_STYLE, MATHJAX_GLYPHS
from converter.store import Store, code_stamp

MATHCHECK = os.path.join(ROOT, "tools", "mathcheck.mjs")
INPUTS = [MATHCHECK, MATHJAX_STYLE, MATHJAX_GLYPHS,
          os.path.join(ROOT, "node_modules", "mathjax", "package.json"),
          os.path.join(ROOT, "node_modules", "@mathjax", "mathjax-termes-font", "package.json")]


OWN = {"ss": "script", "rel": "rel", "bin": "bin", "num": "num", "arrow": "arrow", "digits": "digits",   # a run's own
       "letters": "letters"}
                    # settings and a job's names for them: its scripts' share of its size, the space either side of its
                    # relations and of its binary operators (em), its numbers' share of its size, its arrows' length
                    # (em), its digits' face ("serif": Times's), its upright letters' ("sans": the house font's)
                    # (docs/data_format.md)


def own(run):
    """a formula's run's settings for its job: what MathJax sets it with (OWN) and its vertical scale (`sy`: applied to
    MathJax's result, not part of what is kept: _sized)"""
    out = {j: run[k] for k, j in OWN.items() if run.get(k) is not None}
    if run.get("sy"):
        out["sy"] = run["sy"]
    return out


def ident(run):
    return (run["tex"],) + tuple(run.get(k) for k in OWN)


def _tuning():
    return bool(os.environ.get("MATHJAX_TUNE"))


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


_kept = {}


def _store():
    if "store" not in _kept:
        _kept["store"] = Store("mathjax", code_stamp(*INPUTS))
    return _kept["store"]


def _key(job):
    return json.dumps([job["tex"]] + [job.get(j) for j in OWN.values()], ensure_ascii=False)


def _js(x):
    """a number as it comes back from JavaScript's JSON: a whole one without its point (an int here)"""
    return int(x) if isinstance(x, float) and x.is_integer() else x


def _sized(r, job):
    """a result kept at size 1, at the job's size (the products mathcheck.mjs makes) and with its id"""
    size = job["size"]
    out = {**r, "id": job["id"]}
    if "w" in r:
        out["w"], out["h"], out["d"] = _js(r["w"] * size), _js(r["h"] * size), _js(r["d"] * size)
        out["glyphs"] = [{**g, "x": _js(g["x"] * size), "y": _js(g["y"] * size)} for g in r["glyphs"]]
        out["rules"] = [{**x, "x": _js(x["x"] * size), "y": _js(x["y"] * size), "w": _js(x["w"] * size), "h": _js(x["h"] * size)}
                        for x in r["rules"]]
        sy = job.get("sy")
        if sy:                                            # (drawn squashed or stretched to its box: its height and
            out["h"], out["d"] = round(out["h"] * sy, 4), round(out["d"] * sy, 4)    # depth, its glyphs' places)
            out["glyphs"] = [{**g, "y": round(g["y"] * sy, 4)} for g in out["glyphs"]]
            out["rules"] = [{**x, "y": round(x["y"] * sy, 4), "h": round(x["h"] * sy, 4)} for x in out["rules"]]
            out["svg"] = r["svg"].replace("<svg ", '<svg preserveAspectRatio="none" ', 1)
    return out


def typeset(jobs):
    if not jobs:
        return {}
    if _tuning():
        return {r["id"]: r for r in _fresh(jobs)}
    keys = {j["id"]: _key(j) for j in jobs}
    wanted = sorted(set(keys.values()))
    kept = _store().get_many(wanted)
    missing = [key for key in wanted if key not in kept]
    if missing:
        unit = []
        for key in missing:
            tex, *settings = json.loads(key)
            unit.append({"id": key, "tex": tex, "size": 1, **{j: v for j, v in zip(OWN.values(), settings) if v is not None}})
        for r in _fresh(unit):
            kept[r.pop("id")] = r
        _store().put_many({key: kept[key] for key in missing})
    return {j["id"]: _sized(kept[keys[j["id"]]], j) for j in jobs}
