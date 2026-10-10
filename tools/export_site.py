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
  site/img/fig/<id>/*.svgz      figure crops of the text conversion; site/data/content.json the text blocks
  site/img/datasheet.png, relationships-N.png + site/data/sheets.json   the SQA sheets for papers
  site/fonts/                 one web font per face (f_<Face>.ttf|otf) and fonts.css
"""
import argparse, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import (SITE_DIR, PAPERS_DIR, MIN_YEAR, year_of, series_of, source_label, question_entry, load_ms_index,
                    load_parts_index, load_pdf, pdf_path, is_modern, load_json, save_json)
import catalogue, taxonomy, fonts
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


CONVERT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "convert")
STRIP = {"raw", "page", "box", "flags", "layer", "png", "fig_text"}


def _clean(blocks):
    if blocks is None:
        return None                                      # a table's open corner cell
    out = []
    for b in (blocks if isinstance(blocks, list) else []):
        if not isinstance(b, dict):
            continue
        c = {k: v for k, v in b.items() if k not in STRIP}
        if b.get("t") == "table":
            c["rows"] = [[_clean(cell) for cell in row] for row in b.get("rows", [])]
        elif b.get("t") in ("opts", "list"):
            c["items"] = [[letter, _clean(bl)] for letter, bl in b.get("items", [])]
        elif b.get("t") == "brace":
            c["lines"], c["label"] = _clean(b.get("lines")), _clean(b.get("label"))
        out.append(c)
    return out


def content_record(qid):
    """the question as text blocks (tools/convert): the model's answer when there is one, else the draft; the figure
    crops are copied to site/img/fig/<id>/. None when the question has not been drafted."""
    model = load_json(os.path.join(CONVERT_DIR, "model", qid + ".json"))
    draft = load_json(os.path.join(CONVERT_DIR, "draft", qid + ".json"))
    if not draft:
        return None
    pieces, review = {}, {}
    for name in draft["order"]:
        p = draft["pieces"][name]
        m = (model or {}).get("pieces", {}).get(name)
        blocks = m["blocks"] if m else p["blocks"]
        if m and m.get("review"):
            review[name] = m["review"]
        pieces[name] = {"blocks": _clean(blocks), **({"heading": True} if p.get("heading") else {})}
    ms = {}
    for name, r in draft["ms"].items():
        m = (model or {}).get("ms", {}).get(name)
        row = m if m else r
        if not (row.get("answer") or row.get("guidance")):
            continue
        ms[name] = {"answer": _clean(row.get("answer")), "mark": row.get("mark"), "guidance": _clean(row.get("guidance")), "colw": row.get("colw") or r.get("colw")}
        if m and m.get("review"):
            review["ms:" + name] = m["review"]
    nflags = sum(len(p.get("flags", [])) for sec in ("pieces", "ms") for p in draft[sec].values())
    fig_src, fig_dst = os.path.join(CONVERT_DIR, "fig", qid), os.path.join(IMG_DIR, "fig", qid)
    if os.path.isdir(fig_src):
        os.makedirs(fig_dst, exist_ok=True)
        for f in os.listdir(fig_src):
            if not os.path.exists(os.path.join(fig_dst, f)) or os.path.getmtime(os.path.join(fig_src, f)) > os.path.getmtime(os.path.join(fig_dst, f)):
                shutil.copy2(os.path.join(fig_src, f), os.path.join(fig_dst, f))
    return {"src": "model" if model else "draft", "order": draft["order"], "parents": draft.get("parents", {}),
            "pieces": pieces, "ms": ms, "flags": nflags, **({"review": review} if review else {})}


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
    content = {r["id"]: c for r in records if (c := content_record(r["id"]))}
    save_json(os.path.join(DATA_DIR, "content.json"), content, indent=None)
    print(f"content: {len(content)} of {len(records)} questions as text ({sum(1 for c in content.values() if c['src'] == 'model')} from the model pass, the rest drafts)")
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
    """the SQA data sheet (page 2 of the latest paper) and relationships sheet (past_papers/relationships_sheet.pdf,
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
        print("no past_papers/relationships_sheet.pdf: papers cannot include the relationships sheet")
    save_json(os.path.join(DATA_DIR, "sheets.json"), sheets)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data-only", action="store_true", help="rebuild the JSON files, reusing existing crops and fonts")
    ap.add_argument("--rerender-parts", action="store_true", help="with --data-only: re-crop the stems, parts and marking rows")
    args = ap.parse_args()
    main(args.data_only, args.rerender_parts)
