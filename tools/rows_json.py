"""The TypeScript rewrite's rows oracle (stage 1, tasks 2.3-2.5; deleted at stage 5): Python's rows, lines and chunks of
chosen pages, read from the page caches through converter.lines alone (it opens no store).

  COURSE=C python tools/rows_json.py C SOURCE:PAGE...    one line per page: {"source", "page", "rows": [[[c, x, y]...]...]}
"""
import gzip, json, os, pickle, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from converter import lines  # noqa: E402

ident = lambda g: [g["c"], g["x"], g["y"]]


def main():
    course = sys.argv[1]
    for spec in sys.argv[2:]:
        source, page = spec.rsplit(":", 1)
        with gzip.open(os.path.join(ROOT, "courses", course, "cache", "convert", "pages", source, f"{page}.pkl.gz"), "rb") as fh:
            pg = pickle.load(fh)
        rows = lines.rows(pg["glyphs"])
        out = {"source": source, "page": int(page), "rows": [[ident(g) for g in r] for r in rows],
               "words": [[[ident(g) for g in w] for w in lines.words(r)] for r in rows],
               "lines": [[[g["c"], g["x"], g["y"], g["lv"]] for g in ln] for ln in lines.lines(pg["glyphs"])]}
        sys.stdout.write(json.dumps(out, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
