"""Step 6: the site's data, format 1 (docs/editor_plan.md, "Data format" and "Site data migration").

  python tools/export_site.py

reads the converter's development export (courses/<course>/review/site/q/: run `python tools/convert.py --all --stage
all` first) and the course's classification (catalogue/, formulas/, parts_meta/, variants/), and writes

  site/data/courses.json                 [{id, name, level, subject}]
  site/data/<course>/index.json          one entry per question: what Browse, Practice and the builder filter by
  site/data/<course>/search.json         {id: plain text} for free-text search
  site/data/<course>/families.json       variant families [{id, members, label}]
  site/data/<course>/taxonomy.json       the course's vocabulary for the filters
  site/data/<course>/q/<id>.json         the full question (format 1), its formulas typeset (`maths`)
  site/data/<course>/q/<id>/             its drawing files
  site/data/<course>/res/<id>.json       the shared sheets (data sheet, relationships sheet) as pieces of page images
  site/data/<course>/res/<id>/           their page images

Questions are the converter's as extracted (no maintainer fixes yet: courses/<course>/content/ will hold those). The
fonts (site/fonts/sqa-font-*, its metrics) are tools/sqa_font.py's.
"""
import os, re, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import COURSE, SITE_DIR, PAPERS_DIR, MIN_YEAR, source_label, load_pdf, load_json, save_json
import catalogue, taxonomy
from converter.export import DEV_DIR

COURSES = {"higher-physics": {"name": "Higher Physics", "level": "Higher", "subject": "Physics"}}
OUT = os.path.join(SITE_DIR, "data", COURSE)
SUP = dict(zip("⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺", "0123456789−+"))


def public(x):
    """a question as the site gets it: the converter's working keys (`_…`) left out"""
    if isinstance(x, dict):
        return {k: public(v) for k, v in x.items() if not k.startswith("_")}
    if isinstance(x, list):
        return [public(v) for v in x]
    return x


def given_runs(text):
    """a given (plain text, powers as superscript characters or ^x) as runs"""
    runs = []
    k = 0
    while k < len(text):
        c, sup = text[k], False
        if c == "^" and k + 1 < len(text):
            k, c, sup = k + 1, text[k + 1], True
        elif c in SUP:
            c, sup = SUP[c], True
        if runs and bool(runs[-1].get("sup")) == sup:
            runs[-1]["s"] += c
        else:
            runs.append({"s": c, **({"sup": 1} if sup else {})})
        k += 1
    return runs


def plain(q):
    """a question's words, for search: its text runs and its formulas' characters, stem and parts in order"""
    out = []
    def walk(objs):
        for o in objs:
            for para in o.get("paras", []):
                out.append(" ".join(r.get("s") or re.sub(r"\\[A-Za-z]+|[{}^_\\]", " ", r.get("tex", "")) for r in para["runs"]))
            walk(o.get("children", []))
            for cell in o.get("cells", []):
                walk(cell["children"])
    for piece in q["pieces"].values():
        walk(piece["objects"])
    return re.sub(r"\s+", " ", " ".join(out)).strip()


def question(e, dev, meta):
    """the site's question: the converter's, with its source label, classification and parts' metadata"""
    q = public(dev)
    q["source"]["label"] = source_label(e["paper"], e["part"], e["q"])
    q["meta"] = {k: e.get(k) for k in ("unit", "topics", "kind", "difficulty", "simple", "in_spec", "spec_notes",
                                       "summary", "summary_clean", "formulas")}
    parts = []
    for p in q.get("parts", []):
        m = meta.get(p["label"], {})
        space = dev["pieces"].get(p["label"], {}).get("_space")
        parts.append({**p, "marks": m.get("marks"), **({"space": space} if space is not None else {}),
                      "meta": {"topic": m.get("topic"), "kind": m.get("kind"), "formulas": m.get("formulas", [])},
                      **({"depends_on": m["depends_on"]} if m.get("depends_on") else {}),
                      **({"given": given_runs(m["given"])} if m.get("given") else {})})
    q["parts"] = parts
    return q


def index_entry(e, q):
    return {"id": e["id"], "source": q["source"], "also_in": e["also_in"], "type": q["type"], "marks": q["marks"],
            **q["meta"], "answer": q.get("answer"), "family": e["family"],
            "parts": [{"label": p["label"], "parent": p.get("parent"), "marks": p["marks"], "space": p.get("space"),
                       **p["meta"], "depends_on": p.get("depends_on", []), "given": p.get("given")} for p in q["parts"]]}


def sheet_png(page, path):
    """a sheet page as an image, without its printed "page NN" footer (the paper numbers its own pages) -> (w, h) pt"""
    footer = [w[1] for w in page.get_text("words") if w[4] == "page" and w[1] > page.rect.height * 0.9]
    clip = pymupdf.Rect(0, 0, page.rect.width, (min(footer) - 6) if footer else page.rect.height)
    page.get_pixmap(dpi=130, clip=clip).save(path)
    return round(clip.width, 2), round(clip.height, 2)


def resources():
    """the data sheet (page 2 of the latest paper) and the relationships sheet (the course's
    papers/relationships_sheet.pdf, from sqa.org.uk) as resources: a page each, an image of it"""
    pages = {"datasheet": ("Data sheet", [load_pdf("modern_2026_paper")[1]])}
    rel = os.path.join(PAPERS_DIR, "relationships_sheet.pdf")
    if os.path.exists(rel):
        pages["relationships"] = ("Relationships sheet",
                                  [p for p in pymupdf.open(rel) if len(p.get_text().strip()) >= 200])   # (not the cover)
    else:
        print("no papers/relationships_sheet.pdf in the course folder: no relationships sheet")
    for rid, (title, pgs) in pages.items():
        os.makedirs(os.path.join(OUT, "res", rid), exist_ok=True)
        out = []
        for n, page in enumerate(pgs, 1):
            src = f"res/{rid}/page-{n}.png"
            w, h = sheet_png(page, os.path.join(OUT, src))
            out.append({"w": w, "h": h, "objects": [{"id": "o1", "t": "img", "src": src, "x": 0, "y": 0, "w": w, "h": h}]})
        save_json(os.path.join(OUT, "res", f"{rid}.json"), {"format": 1, "course": COURSE, "id": rid, "title": title,
                                                             "pages": out})
    return sorted(pages)


def main():
    entries = catalogue.load(MIN_YEAR)
    kept, merged_into = catalogue.merge_identical(entries)
    families = catalogue.attach_families(kept, merged_into)
    missing = [e["id"] for e in kept if not os.path.exists(os.path.join(DEV_DIR, "q", f"{e['id']}.json"))]
    if missing:
        sys.exit(f"{len(missing)} questions have no converter export (run tools/convert.py --all --stage all): {missing[:5]}")
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(os.path.join(OUT, "q"))
    index, search, figures = [], {}, 0
    for e in kept:
        dev = load_json(os.path.join(DEV_DIR, "q", f"{e['id']}.json"))
        meta = catalogue.parts_meta(e["paper"]).get(f"{e['part']}_{e['q']}", {})
        q = question(e, dev, meta)
        save_json(os.path.join(OUT, "q", f"{e['id']}.json"), q, indent=None)
        files = os.path.join(DEV_DIR, "q", e["id"])
        if os.path.isdir(files):
            shutil.copytree(files, os.path.join(OUT, "q", e["id"]))
            figures += len(os.listdir(files))
        index.append(index_entry(e, q))
        search[e["id"]] = plain(q)
    save_json(os.path.join(OUT, "index.json"), index, indent=None)
    save_json(os.path.join(OUT, "search.json"), search, indent=None)
    save_json(os.path.join(OUT, "families.json"), families)
    save_json(os.path.join(OUT, "taxonomy.json"), taxonomy.load())
    res = resources()
    courses = load_json(os.path.join(SITE_DIR, "data", "courses.json"), [])
    courses = [c for c in courses if c["id"] != COURSE] + [{"id": COURSE, **COURSES[COURSE]}]
    save_json(os.path.join(SITE_DIR, "data", "courses.json"), sorted(courses, key=lambda c: c["id"]))
    print(f"{len(entries)} questions -> {len(kept)} distinct ({len(merged_into)} identical copies merged); "
          f"{len(families)} variant families; {figures} drawing files; resources {', '.join(res)} -> {OUT}")


if __name__ == "__main__":
    main()
