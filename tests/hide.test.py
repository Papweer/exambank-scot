"""The takedown route (site/hide.py's site/hidden.json, as site/build.py applies it): AH Engineering
Science built with a question, a picture of another, a page of its data booklet and a page of a supplementary sheet
hidden. The question is gone from the course's index, search and pages, and so is the supplementary sheet only it
uses; the picture and both pages are grey boxes saying they were removed, the pages with no text layer.
    .venv/bin/python tests/hide.test.py   (run by npm test; a few seconds)
"""
import json
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "site"))
import build  # noqa: E402

COURSE = "ah-engineering-science"
QUESTION, SHEET = "modern_2026_p1_q2", ("modern_2026_paper", "1")   # (its supplementary sheet 1, which no other question uses)
PAGES = ["data-3", "modern_2025-supp-3-1"]
REMOVED = "removed at its owner"

failed = 0


def check(ok, what, info=""):
    global failed
    failed += not ok
    print(f"{'ok  ' if ok else 'FAIL'} {what}{'' if ok or not info else f': {info}'}")


data = build.SITE / "data" / COURSE
index = json.loads((data / "index.json").read_text())
check(sum(SHEET[1] in e.get("supp", []) and e["source"]["paper"] == SHEET[0] for e in index) == 1, "the sheet the test hides with its question is that question's alone")


def figs_of(qid):
    figs = set()
    build.drawings_of(json.loads((data / "q" / f"{qid}.json").read_text()), figs)
    return sorted(figs)


pictured = next(e["id"] for e in index if e["id"] != QUESTION and figs_of(e["id"]))
picture = figs_of(pictured)[0]

out = HERE / "out" / "hide"
shutil.rmtree(out, ignore_errors=True)
out.mkdir(parents=True)
build.HIDDEN = out / "hidden.json"
build.HIDDEN.write_text(json.dumps({COURSE: {"questions": {QUESTION: "test"}, "pictures": {picture: "test"}, "pages": {p: "test" for p in PAGES}}}))
try:
    build.build_course(next(c for c in json.loads((build.SITE / "data" / "courses.json").read_text()) if c["id"] == COURSE), out,
                       build.page_template()[0])
    built, pages_at = out / "data" / COURSE, out / COURSE / "question"
    course = json.loads(next(built.glob("course.*.json")).read_text())
    check(QUESTION not in {e["id"] for e in course["index"]} and QUESTION not in course["search"] and QUESTION not in course["files"]
          and not (pages_at / f"{QUESTION}.html").exists(), "a hidden question is in no index, search or page")
    supps = course["supps"].get(SHEET[0], [])
    check(SHEET[1] not in {s["n"] for s in supps} and supps and not list((built / "res").glob(f"{SHEET[0].removesuffix('_paper')}-supp-{SHEET[1]}-*")),
          "the supplementary sheet only it uses is gone with it, listed nowhere and its pages not served", json.dumps([s["n"] for s in supps]))
    q = json.loads(re.search(r'id="q-data"[^>]*>(.*?)</script>', (pages_at / f"{pictured}.html").read_text(), re.S).group(1))
    check(REMOVED in q["figs"][picture], "a hidden picture is a grey box saying it was removed")
    pages = {p["src"].split("/")[-1].split("?")[0]: p for s in course["sheets"] for p in s["pages"]}
    pages |= {p["src"].split("/")[-1].split("?")[0]: p for ss in course["supps"].values() for s in ss for p in s["pages"]}
    for name in PAGES:
        page = pages.get(f"{name}.svg")
        check(page and REMOVED in (built / "res" / f"{name}.svg").read_text() and "text" not in page and "full" not in page
              and not list((built / "res").glob(f"{name}.png")) and not list((built / "res").glob(f"{name}.jp*g")),
              f"a hidden sheet page ({name}) is a grey box saying it was removed, with no text layer", json.dumps(page))
finally:
    shutil.rmtree(out, ignore_errors=True)
print(f"{failed} failed" if failed else "hide: all passed")
sys.exit(1 if failed else 0)
