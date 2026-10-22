"""The TypeScript rewrite's page oracle (stage 1, task 1.8; deleted at stage 5): Python's page caches as JSON lines, so
the TypeScript never reads a pickle.

  python tools/pages_json.py COURSE [SOURCE...]    one line per page: {"source", "page", "w", "h", "glyphs",
                                                   "drawings", "pictures"}, every source's pages in order
  ... --measures                                   and before each source's pages its measures (task 2.7): {"source",
                                                   "measures": {profile, text, furniture, totals, footer}}, from the
                                                   kept caches (footer: common.footer_y per page, from the word cache)
"""
import gzip, json, os, pickle, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def measures(course, base, source):
    os.environ["COURSE"] = course
    sys.path.insert(0, os.path.join(ROOT, "tools"))
    from common import load_words, footer_y   # noqa: E402 (reads COURSE)
    out = {}
    for kind in ("profile", "text", "furniture", "totals"):
        path = os.path.join(base, f"{source}.{kind}.pkl.gz")
        if os.path.exists(path):
            with gzip.open(path, "rb") as fh:
                out[kind] = pickle.load(fh)[1]
    if "totals" in out:
        out["totals"] = {p: [[v, list(b)] for v, b in ts] for p, ts in out["totals"].items()}
    try:
        out["footer"] = [footer_y(w) for w in load_words(source)]
    except FileNotFoundError:
        pass
    return out


def main():
    args = [a for a in sys.argv[1:] if a != "--measures"]
    course, wanted, with_measures = args[0], set(args[1:]), "--measures" in sys.argv
    base = os.path.join(ROOT, "courses", course, "cache", "convert", "pages")
    for source in sorted(os.listdir(base)):
        folder = os.path.join(base, source)
        if not os.path.isdir(folder) or (wanted and source not in wanted):
            continue
        pages = sorted((f for f in os.listdir(folder) if f.split(".")[0].isdigit()), key=lambda f: int(f.split(".")[0]))
        if with_measures:
            sys.stdout.write(json.dumps({"source": source, "measures": measures(course, base, source)}, ensure_ascii=False, default=list) + "\n")
        for f in pages:
            with gzip.open(os.path.join(folder, f), "rb") as fh:
                page = pickle.load(fh)
            sys.stdout.write(json.dumps({"source": source, "page": int(f.split(".")[0]), **page}, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
