"""The TypeScript rewrite's rows oracle (stage 1, tasks 2.3-2.5; deleted at stage 5): Python's rows, lines and chunks of
chosen pages, read from the page caches through converter.lines alone (it opens no store).

  COURSE=C python tools/rows_json.py C SOURCE[:PAGE]...  one line per page (every page of a source named alone):
                                                         {"source", "page", "rows": [[[c, x, y]...]...], "words",
                                                         "lines", "tp", "chunks", "chunks_mcq", "row_rules"}
row_rules: spec.py's _row_rules (stage 1, task 2.6). Chunks are cut with the document's text profile (its cache), the page's vertical rules, its shapes under 40 pt both
ways as strokes (any input does: both sides get the same), and, in chunks_mcq, the page's line starts.
"""
import gzip, json, os, pickle, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from converter import lines  # noqa: E402

ident = lambda g: [g["c"], g["x"], g["y"]]


def main():
    course = sys.argv[1]
    from converter.spec import _row_rules
    todo = []
    for arg in sys.argv[2:]:
        if ":" in arg:
            todo.append(tuple(arg.rsplit(":", 1)))
        else:
            folder = os.path.join(ROOT, "courses", course, "cache", "convert", "pages", arg)
            todo += [(arg, str(p)) for p in sorted(int(f.split(".")[0]) for f in os.listdir(folder) if f.endswith(".pkl.gz"))]
    for source, page in todo:
        with gzip.open(os.path.join(ROOT, "courses", course, "cache", "convert", "pages", source, f"{page}.pkl.gz"), "rb") as fh:
            pg = pickle.load(fh)
        with gzip.open(os.path.join(ROOT, "courses", course, "cache", "convert", "pages", f"{source}.text.pkl.gz"), "rb") as fh:
            tp = pickle.load(fh)[1]
        rows, lns = lines.rows(pg["glyphs"]), lines.lines(pg["glyphs"])
        vrules = [d["r"] for d in pg["drawings"] if d["k"] == "v"]
        strokes = [d["r"] for d in pg["drawings"] if d["k"] == "shape" and d["r"][2] - d["r"][0] < 40 and d["r"][3] - d["r"][1] < 40]
        starts = {round(lines.along(next(g for g in ln if not g["c"].isspace()))[0], 1) for ln in lns
                  if not all(g["c"].isspace() for g in ln)}
        cut = lambda ln, st: [[[g["x"], g["y"]] for g in c] for c in lines.chunks(ln, tp["widest"], vrules, tp["space"], st, strokes)]
        out = {"source": source, "page": int(page), "rows": [[ident(g) for g in r] for r in rows],
               "words": [[[ident(g) for g in w] for w in lines.words(r)] for r in rows],
               "lines": [[[g["c"], g["x"], g["y"], g["lv"]] for g in ln] for ln in lns],
               "tp": {"widest": tp["widest"], "space": tp["space"]},
               "chunks": [cut(ln, None) for ln in lns], "chunks_mcq": [cut(ln, starts) for ln in lns],
               "row_rules": _row_rules(pg)}
        sys.stdout.write(json.dumps(out, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
