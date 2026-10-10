"""Annotations for the (A)-(D) sub-parts that tools/parts.py splits off (labels such as c.ii.A).

  python tools/parts_meta_split.py            write the missing entries and list them for review

A split leaf takes its parent's topic, kind and relationships; its marks come from the marking scheme's mark
column; when its text refers to an earlier sub-part ("as in (c)(ii)(B)") it depends on that part and is given
that part's first marking-scheme line. The parent, now only a heading, loses its own entry. Entries written here
carry "review": "split" until someone has looked at them."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import PARTS_META_DIR, CATALOGUE_DIR, list_sources, load_parts_index, load_json, save_json, load_pdf, load_words, words_in
import draft_legacy as convert_draft
from draft_legacy import Piece, ms_columns, group_lines, line_runs, dedupe

convert_draft.FONT_MAPS.update(load_json(os.path.join(os.path.dirname(PARTS_META_DIR), "..", "site", "data", "fonts.json"), {}) or {})


def row_mark_and_text(msrc, regions):
    """(max mark, first line of the expected response) of a marking row"""
    doc = load_pdf(msrc)
    piece = Piece(doc, msrc, regions)
    if not piece.spans:
        return None, ""
    cols = ms_columns(piece)
    if not cols:
        return None, ""
    widths = [(cols[i + 1] - cols[i], i) for i in range(len(cols) - 1)]
    resp = next((i for w, i in widths if w > 100), max(widths)[1])
    narrow = sorted(i for w, i in widths if i > resp and w < 70)
    def col_of(s):
        cx = (s.x0 + s.x1) / 2
        return next((i for i in range(len(cols) - 1) if cols[i] <= cx < cols[i + 1]), -1)
    marks = " ".join(s.text for s in piece.spans if narrow and col_of(s) == narrow[0])
    nums = re.findall(r"\d+|½", marks)
    mark = sum(0.5 if n == "½" else int(n) for n in nums) if nums else None
    if mark is not None and float(mark).is_integer():
        mark = int(mark)
    answer = [s for s in piece.spans if col_of(s) == resp and not re.fullmatch(r"\s*\([A-Za-z]+\)\s*", s.text)]
    lines = group_lines(answer, piece.body)
    first = "".join(r.get("s", "") for r in line_runs(lines[0], piece.body)).strip() if lines else ""
    return mark, first


def part_text(paper, regions):
    pages = load_words(paper)
    return " ".join(w[4] for reg in regions for w in words_in(pages[reg["page"]]["words"], reg["rect"]))


def exported_parts():
    """{(paper, '<part>_<q>'): {label: part record}} from the site's last export: the parents' annotations survive
    there after their entries have been replaced by their children's"""
    out = {}
    for q in load_json(os.path.join(os.path.dirname(PARTS_META_DIR), "..", "site", "data", "questions.json"), []):
        out[(q["source"]["paper"], f"{q['source']['part']}_{q['source']['q']}")] = {p["label"]: p for p in q.get("parts") or []}
    return out


def main():
    written = []
    exported = exported_parts()
    for paper in list_sources("paper"):
        path = os.path.join(PARTS_META_DIR, paper[:-len("_paper")] + ".json")
        meta = load_json(path, None)
        if meta is None:
            continue
        pidx = load_parts_index(paper)
        msrc = paper[:-len("paper")] + "ms"
        cat = {f"{e['part']}_{e['q']}": e for e in load_json(os.path.join(CATALOGUE_DIR, paper + ".json"), [])}
        totals = {k: e.get("marks") for k, e in cat.items()}
        changed = False
        for key, parts in pidx.items():
            m = meta.setdefault(key, {})
            parents = {p["parent"] for p in parts["parts"]}
            split_parents = {x["parent"] for x in parts["parts"] if re.search(r"\.[A-D]$", x["label"])}
            originals = {par: dict(m[par]) for par in split_parents if par in m}      # before the parent entry goes
            for p in parts["parts"]:
                label = p["label"]
                if not re.search(r"\.[A-D]$", label) or label in parents or (label in m and not str(m[label].get("review", "")).startswith("split")):
                    continue
                parent = originals.get(p["parent"]) or m.get(p["parent"]) or exported.get((paper, key), {}).get(p["parent"]) or m.get(label) or {}
                mark, _ = row_mark_and_text(msrc, parts["ms"].get(label, []))
                text = part_text(paper, p["regions"])
                depends, given = [], ""
                for ref in re.findall(r"\(([A-D])\)", text):
                    dep = f"{p['parent']}.{ref}"
                    if dep != label and dep in {x["label"] for x in parts["parts"]} and dep not in depends:
                        depends.append(dep)
                if depends:
                    _, first = row_mark_and_text(msrc, parts["ms"].get(depends[0], []))
                    given = f"From ({depends[0].split('.')[-1]}): {first}" if first else ""
                    if not given:
                        depends = []
                q = cat.get(key, {})
                m[label] = {"marks": mark, "topic": parent.get("topic") or (q.get("topics") or [None])[0],
                            "formulas": list(parent.get("formulas", [])),
                            "kind": parent.get("kind") or q.get("kind"), "depends_on": depends, "given": given, "review": "split"}
                written.append((paper, key, label, mark, depends, given))
                changed = True
            for par in split_parents:
                kids = [x["label"] for x in parts["parts"] if x["parent"] == par]
                if par in m:
                    del m[par]; changed = True                  # the parent is a heading now
                # the children's marks must add up to what the parent had
                want = (originals.get(par) or {}).get("marks")
                if want is None and totals.get(key):
                    others = sum(a.get("marks") or 0 for l, a in m.items() if l not in kids)
                    want = totals[key] - others
                got = [m[k].get("marks") for k in kids if k in m]
                if want is not None and kids and all(g is not None for g in got) and sum(got) != want:
                    rest = want - sum(got[:-1])
                    m[kids[-1]]["marks"] = rest if rest > 0 else None
                    for k in kids:
                        m[k]["review"] = "split: marks"
                    changed = True
                # parts that depended on the parent now depend on its children
                for label, ann in m.items():
                    if par in ann.get("depends_on", []):
                        ann["depends_on"] = [d for d in ann["depends_on"] if d != par] + [k for k in kids if k not in ann["depends_on"]]
                        changed = True
        if changed:
            save_json(path, meta)
    for w in written:
        print(f"{w[0]} {w[1]} {w[2]}: marks={w[3]} depends_on={w[4]} given={w[5]!r}")
    print(f"{len(written)} entries written (marked review: split)")


if __name__ == "__main__":
    main()
