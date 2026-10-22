"""The TypeScript rewrite's page oracle (stage 1, task 1.8; deleted at stage 5): Python's page caches as JSON lines, so
the TypeScript never reads a pickle.

  python tools/pages_json.py COURSE [SOURCE...]    one line per page: {"source", "page", "w", "h", "glyphs",
                                                   "drawings", "pictures"}, every source's pages in order
"""
import gzip, json, os, pickle, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    course, wanted = sys.argv[1], set(sys.argv[2:])
    base = os.path.join(ROOT, "courses", course, "cache", "convert", "pages")
    for source in sorted(os.listdir(base)):
        folder = os.path.join(base, source)
        if not os.path.isdir(folder) or (wanted and source not in wanted):
            continue
        pages = sorted((f for f in os.listdir(folder) if f.split(".")[0].isdigit()), key=lambda f: int(f.split(".")[0]))
        for f in pages:
            with gzip.open(os.path.join(folder, f), "rb") as fh:
                page = pickle.load(fh)
            sys.stdout.write(json.dumps({"source": source, "page": int(f.split(".")[0]), **page}, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
