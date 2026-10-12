"""Step 6: export the question bank for the website (site/data, site/img, site/fonts).

  python tools/export_site.py              full export: fonts, every crop, data files (several minutes)
  python tools/export_site.py --data-only  rebuild the JSON only, reusing existing crops and fonts (seconds);
                                           crops that are missing (e.g. newly annotated parts) are still rendered
  python tools/export_site.py --data-only --rerender-parts   also re-crop every stem / part / marking row

Outputs
  site/data/questions.json   one record per distinct question (see record() below)
  site/data/families.json    variant families [{id, members, label}]
  site/data/taxonomy.json    units/topics/kinds/series/formulas for the filter UI
  site/data/fonts.json       web-font maps per source (fonts.build_fonts, merged per face by fonts.merge_faces) plus "_std" stand-ins
  site/img/q|ms|p/<id>/*.svgz   question / marking-scheme / part crops
  site/img/datasheet.png, relationships-N.png + site/data/sheets.json   the SQA sheets for papers
  site/fonts/                 one web font per face (f_<Face>.ttf|otf) and fonts.css; sqa-font-<Style>.ttf, the one
                              text font of the converted questions (tools/sqa_font.py)
"""
import argparse, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import (SITE_DIR, PAPERS_DIR, MIN_YEAR, year_of, series_of, source_label, question_entry, load_ms_index,
                    load_parts_index, load_pdf, pdf_path, is_modern, load_json, save_json)
import catalogue, taxonomy, fonts, sqa_font
from crops import SvgRenderer, text_size

DATA_DIR = os.path.join(SITE_DIR, "data")
IMG_DIR = os.path.join(SITE_DIR, "img")
FONT_DIR = os.path.join(SITE_DIR, "fonts")


def build_font_maps(sources, data_only):
    """extract web fonts for every source (or reuse the stored maps with --data-only)"""
    path = os.path.join(DATA_DIR, "fonts.json")
    if data_only and os.path.exists(path):
        return load_json(path)
    shutil.rmtree(FONT_DIR, ignore_errors=True)
    maps = {src: fonts.build_fonts(pdf_path(src), src, FONT_DIR) for src in sorted(sources)}
    merged = fonts.merge_faces(maps, FONT_DIR)
    maps["_std"] = fonts.install_std_fonts(FONT_DIR)
    save_json(path, maps, indent=None)
    css = [fonts.std_css(maps["_std"], url_prefix=""), fonts.css_for(maps, url_prefix="")]
    open(os.path.join(FONT_DIR, "fonts.css"), "w").write("\n".join(css))
    entries = [v for k, m in maps.items() if k != "_std" for n, v in m.items() if not n.startswith("_")]
    print(f"fonts: {merged['subsets']} embedded subsets of {merged['faces']} faces merged into {merged['fonts']} web fonts "
          f"({len(merged['split'])} faces split into variants), {sum(1 for v in entries if v.get('std'))} stand-ins, "
          f"{sum(1 for v in entries if v.get('error'))} fell back to generic faces")
    for fid, sizes in merged["split"].items():
        print(f"  {fid}: {len(sizes)} variants with {sizes} subsets")
    for what in ("failed", "skipped"):
        for item in merged[what]:
            print(f"  {what}: {item}")
    for style, st in sqa_font.build(FONT_DIR).items():
        print(f"  sqa-font-{style}: {st['chars']} characters ({st['from_2010']} from Trebuchet 2010, the rest from the "
              f"{st['ms_source']}), {st['kern_pairs']} kerned pairs")
    return maps


def record(e, families_by_id, renderer, previous, rerender_parts=False):
    """the site's record for one catalogue entry; crops are rendered unless `previous` already has them"""
    paper = e["paper"]
    idx = question_entry(paper, e["part"], e["q"])
    ms = load_ms_index(paper)
    ms_segments = next((x["segments"] for x in ms["written"] if x["q"] == e["q"]), [])
    prev = previous.get(e["id"])

    if prev:
        q_img, ms_img = prev["q_img"], prev["ms_img"]
    else:
        keep_layout = e["type"] == "written" and is_modern(paper)
        q_img = renderer.segments(paper, idx["segments"], os.path.join(IMG_DIR, "q", e["id"]), e["q"], keep_layout, idx["box"])
        ms_img = renderer.segments(paper[:-len("paper")] + "ms", ms_segments, os.path.join(IMG_DIR, "ms", e["id"]), e["q"], False) if ms_segments and e["type"] == "written" else []

    stem_img, parts = None, e.get("parts") or []
    pidx = load_parts_index(paper).get(f"{e['part']}_{e['q']}")
    if e["type"] == "written" and pidx and pidx["parts"]:
        if prev and not rerender_parts and prev.get("stem_img") is not None and all(p.get("marks") is not None for p in prev["parts"] if p.get("imgs")):
            stem_img, parts = prev["stem_img"], prev["parts"]
        else:
            meta = catalogue.parts_meta(paper).get(f"{e['part']}_{e['q']}", {})
            stem_img, parts = renderer.parts(paper, e["q"], idx["box"] + [idx["page"]], pidx, meta, os.path.join(IMG_DIR, "p", e["id"]))

    return {
        "id": e["id"],
        "source": {"paper": paper, "series": series_of(paper), "year": year_of(paper), "part": e["part"], "q": e["q"],
                   "label": source_label(paper, e["part"], e["q"])},
        "also_in": e["also_in"],
        "type": e["type"], "marks": e["marks"],
        "unit": e["unit"], "topics": e["topics"], "kind": e.get("kind"), "difficulty": e.get("difficulty"),
        "simple": bool(e.get("simple")), "in_spec": e["in_spec"], "spec_notes": e.get("spec_notes", ""),
        "summary": e.get("summary", ""), "summary_clean": e["summary_clean"], "formulas": e["formulas"],
        "answer": ms["mcq"].get(str(e["q"])) if e["type"] == "mcq" else None,
        "fs": text_size(paper, idx["segments"]),
        "fs_ms": text_size(paper[:-len("paper")] + "ms", ms_segments) if e["type"] == "written" else None,
        "q_img": q_img, "ms_img": ms_img, "stem_img": stem_img, "parts": parts,
        "num_font": number_font(paper, idx, renderer.font_maps.get(paper, {})),
        "text": re.sub(r"\s+", " ", e["text"])[:1500],
        "family": e["family"],
        "flags": {"extraction_fixed": bool(e.get("extraction_fixed"))},
    }


def number_font(paper, idx, font_map):
    """the face, size (pt) and weight of the printed question number: {family, size, bold}, so the site can redraw
    the number in the paper's own style"""
    page = load_pdf(paper)[idx["page"]]
    spans = [s for b in page.get_text("dict", clip=pymupdf.Rect(idx["box"])).get("blocks", []) for l in b.get("lines", []) for s in l["spans"] if s["text"].strip()]
    if not spans:
        return None
    s = spans[0]
    v = fonts.resolve_font(s["font"], font_map, font_map.get("_pages", {}).get(str(idx["page"])))
    return {"family": v.get("family") if v else None, "size": round(s["size"], 1), "bold": bool(s["flags"] & 16) or "bold" in s["font"].lower()}


def main(data_only, rerender_parts=False):
    entries = catalogue.load(MIN_YEAR)
    kept, merged_into = catalogue.merge_identical(entries)
    families = catalogue.attach_families(kept, merged_into)
    print(f"{len(entries)} questions -> {len(kept)} distinct ({len(merged_into)} identical copies merged); "
          f"{len(families)} variant families covering {sum(len(f['members']) for f in families)} questions")

    sources = {e["paper"] for e in kept} | {e["paper"][:-len("paper")] + "ms" for e in kept}
    font_maps = build_font_maps(sources, data_only)
    renderer = SvgRenderer(font_maps)

    previous = {}
    questions_path = os.path.join(DATA_DIR, "questions.json")
    if data_only and os.path.exists(questions_path):
        previous = {x["id"]: x for x in load_json(questions_path)}
        if rerender_parts:
            shutil.rmtree(os.path.join(IMG_DIR, "p"), ignore_errors=True)
    else:
        shutil.rmtree(IMG_DIR, ignore_errors=True)
    os.makedirs(IMG_DIR, exist_ok=True)

    families_by_id = {f["id"]: f for f in families}
    records = []
    for n, e in enumerate(kept):
        records.append(record(e, families_by_id, renderer, previous, rerender_parts))
        if n % 100 == 0 and not data_only:
            print(f"  {n}/{len(kept)} {e['id']}", flush=True)
    save_json(questions_path, records, indent=None)
    save_json(os.path.join(DATA_DIR, "families.json"), families)
    save_json(os.path.join(DATA_DIR, "taxonomy.json"), taxonomy.load())
    export_sheets()
    print("done")


def sheet_png(page, path):
    """a sheet page as an image, without its printed "page NN" footer (the paper numbers its own pages)"""
    footer = [w[1] for w in page.get_text("words") if w[4] == "page" and w[1] > page.rect.height * 0.9]
    clip = pymupdf.Rect(0, 0, page.rect.width, (min(footer) - 6) if footer else page.rect.height)
    page.get_pixmap(dpi=130, clip=clip).save(path)


def export_sheets():
    """the SQA data sheet (page 2 of the latest paper) and relationships sheet (the course's papers/relationships_sheet.pdf,
    downloaded separately from sqa.org.uk) as page images, listed in site/data/sheets.json for the paper view/PDF"""
    sheet_png(load_pdf("modern_2026_paper")[1], os.path.join(IMG_DIR, "datasheet.png"))
    sheets = {"datasheet": ["img/datasheet.png"], "relationships": []}
    rel = os.path.join(PAPERS_DIR, "relationships_sheet.pdf")
    if os.path.exists(rel):
        doc = pymupdf.open(rel)
        for i, page in enumerate(doc):
            if len(page.get_text().strip()) < 200:       # the cover page
                continue
            sheet_png(page, os.path.join(IMG_DIR, f"relationships-{i + 1}.png"))
            sheets["relationships"].append(f"img/relationships-{i + 1}.png")
    else:
        print("no papers/relationships_sheet.pdf in the course folder: papers cannot include the relationships sheet")
    save_json(os.path.join(DATA_DIR, "sheets.json"), sheets)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data-only", action="store_true", help="rebuild the JSON files, reusing existing crops and fonts")
    ap.add_argument("--rerender-parts", action="store_true", help="with --data-only: re-crop the stems, parts and marking rows")
    args = ap.parse_args()
    main(args.data_only, args.rerender_parts)
