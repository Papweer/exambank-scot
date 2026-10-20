"""Step 1: extract the word boxes of every page of every PDF of the course into <course>/cache/<source>.json.

Each page: {"w", "h", "words": [[x0, y0, x1, y1, text, block, line, word], ...]} in page points. A PDF without a text
layer (a scan) is skipped: the bank only takes papers it can read."""
import os, sys
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import CACHE_DIR, PAPERS_DIR, SOURCE_RE, save_json


def extract(path):
    name = os.path.relpath(path, PAPERS_DIR).replace("/", "_")[:-len(".pdf")]
    out = os.path.join(CACHE_DIR, name + ".json")
    if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(path):      # (a PDF replaced since: read again)
        return name, "cached"
    pages = []
    for page in pymupdf.open(path):
        if page.rotation:                                 # (its text would read sideways to every tool)
            return name, f"skipped: page {page.number + 1} is turned for display; run tools/derotate.py on it"
        words = [list(w[:8]) for w in page.get_text("words")]
        pages.append({"w": page.rect.width, "h": page.rect.height, "words": words})
    if not any(p["words"] for p in pages):
        return name, "skipped: no text layer (a scan)"
    save_json(out, pages, indent=None)
    return name, f"{len(pages)} pages"


def main():
    os.makedirs(CACHE_DIR, exist_ok=True)
    files = []
    for dirpath, _, names in os.walk(PAPERS_DIR):
        for f in sorted(names):
            if SOURCE_RE.match(os.path.relpath(os.path.join(dirpath, f), PAPERS_DIR).replace("/", "_")[:-len(".pdf")]):
                files.append(os.path.join(dirpath, f))
    with ProcessPoolExecutor(8) as ex:
        for name, status in ex.map(extract, files):
            print(name, status)


if __name__ == "__main__":
    main()
