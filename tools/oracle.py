"""The TypeScript rewrite's oracle, stage 0 (docs/typescript_rewrite.md, section 9): what Python's last run knew that
the snapshot (tools/regress.py save py-final --all) does not keep. Deleted with the Python converter in stage 5.

  python tools/oracle.py identical   classification/identical.json: the identical-question merges as reviewed data
                                     ({dropped id: kept id}), so the rewrite keeps every question's id without
                                     recomputing them (difflib and Python's regexes decide 13 of 371 merges)
  python tools/oracle.py glyphs      cache/oracle/glyph_keys.json: where each glyph named by hand in
                                     shared/glyph_names.json ("keys") is printed, {old key: [[source, page, x, y,
                                     character as coded, font]]}, so the new reader can key those glyphs afresh
The course is COURSE's, as for every tool; run each for every course.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import CACHE_DIR, CLASSIFICATION_DIR, COURSE

PER_KEY = 20         # places kept per key and course (the new reader keys a glyph from any one of them)


def identical():
    import catalogue
    _, merged_into = catalogue.merge_identical(catalogue.load(), found=True)
    path = os.path.join(CLASSIFICATION_DIR, "identical.json")
    out = {"about": "Identical questions merged, each dropped question's id with the id of the copy kept "
                    "(tools/catalogue.py merge_identical, 2026-10-22): reviewed data from here on.",
           "merged": dict(sorted(merged_into.items()))}
    with open(path, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print(f"{COURSE}: {len(merged_into)} merges -> {path}")


def glyphs():
    from converter import names
    hand = json.load(open(names.BY_HAND))
    wanted = set(hand.get("keys", {}))
    found, live = {}, set()
    for source, path in sorted(names.course_sources().items()):
        for page, x, y, ch, font, key, _gname in names._traced(path, live):
            outline = key[1] if key else None              # (a trace's key: (vote key, outline key, has ink))
            if outline in wanted and len(found.setdefault(outline, [])) < PER_KEY:
                found[outline].append([source, page, x, y, ch, font])
    folder = os.path.join(CACHE_DIR, "oracle")
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "glyph_keys.json"), "w") as fh:
        json.dump(dict(sorted(found.items())), fh, ensure_ascii=False, indent=1)
    print(f"{COURSE}: {len(found)} of {len(wanted)} hand-named keys printed in this course")


if __name__ == "__main__":
    {"identical": identical, "glyphs": glyphs}[sys.argv[1]]()
