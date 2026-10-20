"""Fit MathJax's spacing and sizes to the printed formulas (docs/converter.md, "MathJax"): shared/mathjax/style.json.

  .venv/bin/python tools/fit_mathjax.py [--all] [--recollect] [--fit] [--only p1,p2] [--eval JSON]

The formulas (the test set's, or with --all the course's) are collected once into the course's review folder
(fit-testset.json, fit-all.json; --recollect: again): each glyph's character, place in the structure, origin x,
baseline offset and size as printed. Each evaluation typesets them all with MATHJAX_TUNE set and pairs the glyphs by
place and order; the error is the mean of |dx| (the advance between neighbours, em), |dy| (baseline offsets, em) and
|size| (scripts' size share, a number counted at the papers' NUMBER share). --fit searches each parameter in turn
(steps 0.06, 0.03, 0.015) from the current style and prints the best; --only limits the search to the named
parameters. The style serves every course (fitted on Higher Physics' MathType formulas).
"""
import collections, json, os, statistics, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import COURSE_DIR, MATHJAX_STYLE, testset_ids
from converter import spec as SP, sections as SE, tex as T, mathjax as MJ
from converter.page import pages
from converter.maths import _number
from converter.faces import family
from converter.profile import profile

STYLE = MATHJAX_STYLE
CACHE = os.path.join(COURSE_DIR, "review", "fit-{}.json")   # (the formulas collected: the test set's, or all)
SPACES = ("thinmathspace", "mediummathspace", "thickmathspace")
PARAMS = ("sup1", "sup2", "sub1", "sub2", "num1", "denom1", "num2", "denom2", "sup_drop", "sub_drop", "scriptspace",
          "nulldelimiterspace")
DEFAULTS = {"sup1": .413, "sup2": .363, "sub1": .15, "sub2": .247, "num1": .676, "denom1": .686, "num2": .394,
            "denom2": .345, "sup_drop": .386, "sub_drop": .05, "scriptspace": .05, "nulldelimiterspace": .12,
            "thinmathspace": 3 / 18, "mediummathspace": 4 / 18, "thickmathspace": 5 / 18}


def collect(ids):
    found = []
    for qid in ids:
        sp = SP.spec(qid)
        for side, pcs in SE.sections(sp).items():
            src = sp["paper"] if side == "paper" else sp["ms"]
            body = family(profile(src)["body"]["font"] or "")
            for ss in pcs.values():
                for sec in ss:
                    for para in sec["paras"]:
                        for r in para["runs"]:
                            ph = r.get("ph")
                            if not ph or ph.get("outline") or sec.get("rot"):
                                continue
                            pg = pages(src)[sec["page"]]
                            t, expect = T.latex(ph, pg, ph["size"])
                            by = {round(g["bb"][0], 2): g for g in pg["glyphs"] if g["n"] in set(ph["glyphs"])}
                            ex = []
                            for c, p, x, y, _ in expect:
                                g = by.get(round(x, 2))
                                if g is not None and y is not None:
                                    ex.append([T.canon(c), p, g["x"], y, g["sz"], _number(g, body)])
                            found.append({"src": src, "tex": t, "size": ph["size"], "ss": ph.get("ss"), "num": ph.get("num"),
                                          "arrow": ph.get("arrow"), "expect": ex})
    return found


def _matched(f, r):
    W, G = collections.defaultdict(list), collections.defaultdict(list)
    for e in sorted(f["expect"], key=lambda e: e[2]):
        W[e[1]].append(e)
    for g in sorted(r["glyphs"], key=lambda g: g["x"]):
        if g["c"] not in "\u2061\u2062":                 # (MathJax's invisible function application and times:
            G[g["path"]].append(g)                        #  a function name's formula is paired as the check pairs it)
    out = []
    for p in W:
        if len(W[p]) != len(G.get(p, [])) or any(a[0] != T.canon(b["c"]) for a, b in zip(W[p], G[p])):
            return None
        out += list(zip(W[p], G[p]))
    return sorted(out, key=lambda ab: ab[0][2])


def evaluate(found, tune, number, detail=False):
    os.environ["MATHJAX_TUNE"] = json.dumps(tune)
    res = MJ.typeset([{"id": f"f{k}", "tex": f["tex"], "size": f["size"], **MJ.own(f)}
                     for k, f in enumerate(found)])
    dx, dy, ds, by = [], [], [], collections.defaultdict(list)
    for k, f in enumerate(found):
        r = res[f"f{k}"]
        m = r.get("ok") and _matched(f, r)
        if not m:
            continue
        em = f["size"]
        for a, b in m:
            dy.append(abs(a[3] - b["y"]) / em)
            if a[1].split("/")[-1] in ("sup", "sub"):
                ds.append(abs(a[4] / em - b["s"] * ((f.get("num") or number) if a[5] else 1.0)))
        for (a1, b1), (a2, b2) in zip(m, m[1:]):
            e = ((a2[2] - a1[2]) - (b2["x"] - b1["x"])) / em
            dx.append(abs(e))
            if detail:
                by[(a1[0] if not a1[0].isalnum() else "a") + " " + (a2[0] if not a2[0].isalnum() else "a") + " " + a2[1]].append(e)
    mean = lambda v: sum(v) / len(v) if v else 0.0
    if detail:
        for key, v in sorted(by.items(), key=lambda t: -len(t[1]))[:25]:
            print(f"   {key:14} n={len(v):4} median err {statistics.median(v):+.3f}")
    return mean(dx) + mean(dy) + mean(ds), round(mean(dx), 4), round(mean(dy), 4), round(mean(ds), 4), len(dx)


def main():
    args = sys.argv[1:]
    style = json.load(open(STYLE))
    cache = CACHE.format("all" if "--all" in args else "testset")
    if os.path.exists(cache) and "--recollect" not in args:
        found = json.load(open(cache))
    else:
        found = collect(SP.distinct_ids() if "--all" in args else testset_ids())
        json.dump(found, open(cache, "w"))
    cur = json.loads(args[args.index("--eval") + 1]) if "--eval" in args else \
        {k: v for k, v in style.items() if k in ("script", "space", "params", "fence", "close_sup", "surd_gap")}
    print("start", json.dumps(cur), evaluate(found, cur, style["number"], detail=True), flush=True)
    if "--fit" not in args:
        return
    names = args[args.index("--only") + 1].split(",") if "--only" in args else ["script", *SPACES, *PARAMS]
    best = evaluate(found, cur, style["number"])[0]
    for step in (0.06, 0.03, 0.015):
        for name in names:
            where = None if name == "script" else ("space" if name in SPACES else "params")
            for sgn in (-1, 1):
                while True:
                    trial = json.loads(json.dumps(cur))
                    if where is None:
                        trial["script"] = round(cur.get("script", 0.7071) + sgn * step, 4)
                    else:
                        trial.setdefault(where, {})[name] = round(cur.get(where, {}).get(name, DEFAULTS[name]) + sgn * step, 4)
                        if trial[where][name] < 0:
                            break
                    sc = evaluate(found, trial, style["number"])[0]
                    if sc >= best - 1e-4:
                        break
                    best, cur = sc, trial
                    print("  better", round(best, 4), name, json.dumps(cur), flush=True)
    print("FINAL", json.dumps(cur), evaluate(found, cur, style["number"], detail=True))


if __name__ == "__main__":
    main()
