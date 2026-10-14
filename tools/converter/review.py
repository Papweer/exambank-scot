"""Review data (docs/converter_plan.md, "Review pages and the development server"); all of it under
courses/<course>/review/, not in git.

  images(spec) -> paths: each piece's original regions rendered by PyMuPDF to PNG at SCALE px per pt, in
  review/img/<id>/<piece>-<n>.png (marking pieces: ms-<piece>-<n>.png)
  question_png(qid, side, mark) -> the original of a question, framed as the converted one is (the dev server's)
  question_list(ids) -> review/site/questions.json, what the questions review page lists and filters by
  save_report(qid, name, data) -> review/<id>.<name>.json, a stage's report
  maths_list(ids) -> review/site/maths.json, every formula beside its original (the maths review page)
"""
import json, os, re
import pymupdf
from common import COURSE_DIR, pdf_path

SCALE = 3
REVIEW_DIR = os.path.join(COURSE_DIR, "review")
IMG_DIR = os.path.join(REVIEW_DIR, "img")


def images(spec):
    out_dir = os.path.join(IMG_DIR, spec["id"])
    os.makedirs(out_dir, exist_ok=True)
    paths = []
    for prefix, src, pieces in (("", spec["paper"], spec["pieces"]), ("ms-", spec["ms"], spec["ms_pieces"])):
        if not pieces:
            continue
        doc = pymupdf.open(pdf_path(src))
        for p in pieces:
            for i, r in enumerate(p["regions"]):
                pix = doc[r["page"]].get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE), clip=pymupdf.Rect(r["rect"]), alpha=False)
                path = os.path.join(out_dir, f"{prefix}{p['key']}-{i}.png")
                pix.save(path)
                paths.append(path)
    return paths


def question_png(qid, side, mark=None, scale=2):
    """the whole original of a question (side "paper") or its marking (side "ms"), cropped exactly as the converted
    question is framed: each piece's frame (its source regions from the frame's left edge, x0, to its width, from the
    development export) rendered, the pieces stacked in the question's order with a gap of GAP pt and their number
    edges in line, as the review page stacks the converted ones; the formula at `mark` (page, [x0, y0, x1, y1]) outlined -> (PNG bytes, the outline's top in px or
    None); None when the question has no such side"""
    import numpy as np
    path = os.path.join(REVIEW_DIR, "site", "q", f"{qid}.json")
    if not os.path.exists(path):
        return None
    q = json.load(open(path))
    pieces = q["pieces"] if side == "paper" else q["ms"]
    if not pieces:
        return None
    order = ["stem"] + [p["label"] for p in q.get("parts", [])]
    rank = lambda k: (order.index(k) if k in order else len(order), k)
    docs, parts, mark_y, y = {}, [], None, 0
    left = min([0.0] + [p.get("x0", 0.0) for p in pieces.values()])     # (the pieces' number edges in line)
    for key in sorted(pieces, key=rank):
        piece = pieces[key]
        x0 = min(0.0, piece.get("x0", 0.0))                           # (its frame's left edge: content printed left
        W, H = int(np.ceil(piece["w"] - x0)) * scale, int(np.ceil(piece["h"])) * scale   # of the number edge)
        canvas = np.full((H, W, 3), 255, np.uint8)
        srcs = piece["source"]
        for k, s in enumerate(srcs):
            top, bottom = s["dy"], (srcs[k + 1]["dy"] if k + 1 < len(srcs) else piece["h"])
            doc = docs.setdefault(s["doc"], pymupdf.open(pdf_path(s["doc"])))
            page = doc[s["page"]]
            clip = pymupdf.Rect(s["at"][0] + x0, s["at"][1], s["at"][0] + piece["w"], s["at"][1] + bottom - top)
            if mark is not None and mark[0] == s["page"] and pymupdf.Rect(mark[1]).intersects(clip):
                shape = page.new_shape()
                shape.draw_rect(pymupdf.Rect(mark[1]) + (-2.5, -2.5, 2.5, 2.5))
                shape.finish(color=(0.85, 0.1, 0.1), width=1.2)
                shape.commit()
                mark_y = y + (top + mark[1][1] - clip.y0) * scale
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=clip, alpha=False)
            a = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, pix.n)[..., :3]
            y0 = int(round(top * scale))
            h, w = min(a.shape[0], H - y0), min(a.shape[1], W)
            if h > 0:
                canvas[y0:y0 + h, :w] = a[:h, :w]
        parts.append((canvas, int(round((x0 - left) * scale))))
        y += H + GAP * scale
    w = max(off + a.shape[1] for a, off in parts)
    out = np.full((sum(a.shape[0] for a, _ in parts) + GAP * scale * (len(parts) - 1), w, 3), 255, np.uint8)
    y = 0
    for a, off in parts:
        out[y:y + a.shape[0], off:off + a.shape[1]] = a
        y += a.shape[0] + GAP * scale
    return pymupdf.Pixmap(pymupdf.csRGB, w, out.shape[0], out.tobytes(), 0).tobytes("png"), mark_y


GAP = 6              # pt between pieces (the review page's converted stack)


QUESTION_LIST = os.path.join(REVIEW_DIR, "site", "questions.json")


def compared(qid):
    """the comparison's verdict on a question's paper side, if it compared what is exported now: {"objects",
    "cleared", "uncleared": [object ids]}"""
    from converter.export import paper_digest
    path = os.path.join(REVIEW_DIR, f"{qid}.compare.json")
    if not os.path.exists(path):
        return None
    rep = json.load(open(path))
    from converter.compare import checker
    if rep.get("checker") != checker() or rep.get("export") is None or rep["export"] != paper_digest(qid):
        return None
    objs = [o for ps in rep["pieces"].values() for o in ps]
    return {"objects": len(objs), "cleared": sum(o["cleared"] for o in objs),
            "uncleared": [o["id"] for o in objs if not o["cleared"]]}


def _report(qid, name):
    path = os.path.join(REVIEW_DIR, f"{qid}.{name}.json")
    return json.load(open(path)) if os.path.exists(path) else None


def todo(qid, q):
    """why each side an exported question has still needs a look -> {side: {"why": [reason], "by": "comparison" |
    "checks", "marks": [{"piece", "box", "title"}]}} (no reason: cleared; by the comparison when it matched the
    original, else by the checks alone; marks: where each reason with a place is drawn, its box in the piece's frame).
    Every side: coverage, maths and structure; a 2016+ paper side also the comparison (current: compared), which
    judges what the eye sees of its lines, so the layout check's lines (the extraction against the original, to half a
    point) count only where nothing compares them; a re-set side the re-setting's invariants and no paragraph re-broken
    (docs/converter_plan.md, "The comparison": re-set pieces); a figure with labels far off, always"""
    from converter.reset import needed
    from converter.assemble import objects
    reports = {n: _report(qid, n) for n in ("coverage", "layout", "maths", "structure", "reset")}
    out = {}
    for side, key in (("paper", "pieces"), ("ms", "ms")):
        if not q.get(key):
            continue
        why, marks = [], []
        at = _Places(q, side)
        reset = needed(q["source"][side])
        c = compared(qid) if side == "paper" and not reset else None
        if any(r is None for r in reports.values()):
            why.append("not checked")
        else:
            cov = reports["coverage"]
            n = sum(len((cov.get(side) or {}).get(k, [])) for k in ("lost", "doubled", "unnamed"))
            if n:
                why.append(f"coverage: {n} items")
            if side == "paper" and (cov["outside"] or not cov["totals"]["ok"] or cov["missing_marks"]):
                why.append("coverage: the question's totals, marks or neighbours")
            lines = [b for b in reports["layout"]["bad"] if b["side"] == side] if c is None else []
            if lines:
                why.append(f"layout: {len(lines)} lines off")
                marks += [m for b in lines for m in at.line(b["piece"], b["text"], _off(b))]
            formulas = [b for b in reports["maths"]["bad"] if b["side"] == side]
            if formulas:
                why.append(f"maths: {len(formulas)} formulas failing")
                marks += [m for b in formulas for m in at.formula(b["piece"], b["tex"], f"maths check: {b['why']}")]
            for b in (b for name in ("structure", "reset") for b in reports[name]["bad"] if b["side"] == side):
                why.append(b["why"])
                marks += [m for box in b["at"] for m in at.box(b["piece"], box, b["why"])] if b.get("at") else \
                    [m for oid in b.get("ids", ()) for m in at.object(b.get("piece"), oid, b["why"])]
        if reset:
            rebroken = q.get("_reset", {}).get(side, {}).get("rebroken", [])
            if rebroken:
                why.append(f"re-set: {len(rebroken)} paragraph{'s' * (len(rebroken) > 1)} re-broken")
                marks += [m for oid in rebroken for m in at.object(None, oid, "re-set: this paragraph was re-broken")]
        elif side == "paper":
            if c is None:
                why.append("not compared")
            elif c["cleared"] < c["objects"]:
                why.append(f"comparison: {c['objects'] - c['cleared']} objects not cleared")
        far = [(name, o["id"]) for name, piece in q[key].items() for o, _, _ in objects(piece)
               if o.get("role") == "figure" and o.get("_far")]
        if far:
            why.append(f"figures: {len(far)} with labels far off")
            marks += [m for name, oid in far for m in at.object(name, oid, "figure: labels far from where they were printed")]
        long = [(name, o["id"]) for name, piece in q[key].items() for o, _, _ in objects(piece) if o.get("_long")]
        if long:
            why.append(f"figures: {len(long)} label{'s' * (len(long) > 1)} of five words or more")
            marks += [m for name, oid in long for m in at.object(name, oid, "figure label of five words or more: "
                                                                               "a sentence the figure took?")]
        out[side] = {"why": why, "by": "checks" if reset else "comparison", **({"marks": marks} if marks else {})}
    return out


def _off(b):
    """a layout-check line's difference in words"""
    said = [f"{abs(v)} pt {more if v > 0 else less}" for v, more, less in
            ((b["dx"], "right of where it was printed", "left of where it was printed"),
             (b["dy"], "lower than printed", "higher than printed"), (b["dw"], "wider than printed", "narrower than printed"))
            if abs(v) > 0.01]
    return "layout check: this line is drawn " + ", ".join(said)


def _plain(s):
    """characters as compared across stages: no spaces, no formula stand-ins"""
    return re.sub(r"\s|⟨maths⟩", "", s)


class _Places:
    """where things are drawn on one side of an exported question, found when first asked for: each piece's text
    lines and formula runs placed by the layout model (the typeset formulas' widths), boxes in the piece's frame"""

    def __init__(self, q, side):
        self.pieces = q["pieces"] if side == "paper" else q["ms"]
        self.style = q["style"] if side == "paper" else q["ms_style"]
        self.maths, self.placed, self.used = q.get("maths", {}), {}, set()

    def _of(self, name):
        if name not in self.placed:
            from converter import layout
            from converter.assemble import objects
            layout.MATHS.update(self.maths)
            m = layout.metrics()["Regular"]
            a, d = m["ascent"] / m["upem"], -m["descent"] / m["upem"]
            lines, runs, boxes = [], [], {}
            for o, ox, oy in objects(self.pieces[name]):
                if o["t"] == "text":
                    for ln in layout.place_runs(o, self.style):
                        sz = layout.line_size([p["run"] for p in ln["runs"]], self.style)
                        x, base = ox + o["x"], oy + o["y"] + ln["baseline"]
                        top, bottom = base - a * sz, base + d * sz
                        box = [x + ln["x"], top, x + ln["x"] + ln["width"], bottom]
                        lines.append((o["id"], _plain("".join(p["run"].get("s", "") for p in ln["runs"])), box))
                        runs += [(p["run"]["tex"], [x + p["x"], top, x + p["x"] + p["width"], bottom])
                                 for p in ln["runs"] if "tex" in p["run"]]
                        b = boxes.get(o["id"])
                        boxes[o["id"]] = box if b is None else [min(b[0], box[0]), min(b[1], box[1]),
                                                                max(b[2], box[2]), max(b[3], box[3])]
                elif "w" in o and "h" in o:
                    boxes[o["id"]] = [ox + o["x"], oy + o["y"], ox + o["x"] + o["w"], oy + o["y"] + o["h"]]
            self.placed[name] = (lines, runs, boxes)
        return self.placed[name]

    def _mark(self, name, box, title):
        return [{"piece": name, "box": [round(v, 2) for v in box], "title": title}]

    def line(self, name, text, title):
        """the line a check names by its text (the first not yet marked), else the text it falls in (re-broken)"""
        if name not in self.pieces:
            return []
        want = _plain(text)
        lines, _, boxes = self._of(name)
        for k, (oid, chars, box) in enumerate(lines):
            if want and chars.startswith(want) and (name, k) not in self.used:
                self.used.add((name, k))
                return self._mark(name, box, title)
        whole = {}
        for oid, chars, _ in lines:
            whole[oid] = whole.get(oid, "") + chars
        oid = next((oid for oid, chars in whole.items() if want and want in chars), None)
        return self._mark(name, boxes[oid], title) if oid else []

    def formula(self, name, tex, title):
        if name not in self.pieces:
            return []
        return next((self._mark(name, box, title) for t, box in self._of(name)[1] if t == tex), [])

    def box(self, name, box, title):
        """a place a check names by its box in the piece's frame"""
        return self._mark(name, box, title) if name in self.pieces else []

    def object(self, name, oid, title):
        """an object by its id (in the named piece, or in whichever has it)"""
        for n in ([name] if name in self.pieces else self.pieces):
            box = self._of(n)[2].get(oid)
            if box:
                return self._mark(n, box, title)
        return []


def question_list(ids):
    """the questions the review page shows, with what it filters by (its exported files: export.dev), the sides each
    has and why each still needs a look (todo), and the comparison's objects not cleared where it is current -> how
    many"""
    import glob
    have = {os.path.basename(p)[:-5] for p in glob.glob(os.path.join(REVIEW_DIR, "site", "q", "*.json"))}
    old = {q["id"]: q for q in json.load(open(QUESTION_LIST))} if os.path.exists(QUESTION_LIST) else {}
    for qid in ids:
        if qid in have:
            q = json.load(open(os.path.join(REVIEW_DIR, "site", "q", f"{qid}.json")))
            old[qid] = {"id": qid, "type": q.get("type"), "marks": q.get("marks"), "paper": q["source"]["paper"],
                        "ms": q["source"]["ms"], "reset": {s: bool(r["rebroken"] or r["shrunk"] or r["overlaps"])
                                                           for s, r in q.get("_reset", {}).items()}}
            verdict = compared(qid)
            if verdict:
                old[qid]["compare"] = verdict
            old[qid]["todo"] = todo(qid, q)
    items = sorted(old.values(), key=lambda q: q["id"])
    os.makedirs(os.path.dirname(QUESTION_LIST), exist_ok=True)
    with open(QUESTION_LIST, "w") as fh:
        json.dump(items, fh, separators=(",", ":"))
    return len(items)


def save_report(qid, name, data):
    os.makedirs(REVIEW_DIR, exist_ok=True)
    path = os.path.join(REVIEW_DIR, f"{qid}.{name}.json")
    with open(path, "w") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1, sort_keys=True)
    return path


MATHS_IMG = os.path.join(IMG_DIR, "maths")
MATHS_SCALE = 8      # px per pt: the originals as sharp as MathJax's vector render (at 3 the browser's scaling made
                     # them look heavier than they are: measured, the same ink to within the renders' differences)
MATHS_LIST = os.path.join(REVIEW_DIR, "site", "maths.json")


def maths_list(ids, progress=None):
    """the review list of every formula of these questions: its original (a crop of the page, MATHS_IMG), its LaTeX
    and how it was read (rules, model, hand), typeset as the site will draw it -> review/site/maths.json, which
    tools/devsite/review/maths.html shows side by side"""
    import hashlib
    from converter import spec as spec_mod
    from converter.sections import sections, style_of, each_formula
    from converter import maths_model
    os.makedirs(MATHS_IMG, exist_ok=True)
    items, docs = [], {}
    for qid in ids:
        sp = spec_mod.spec(qid)
        for side, piece, src, sec, ph in each_formula(sp, sections(sp)):
            key = maths_model.key_of(src, sec["page"], ph)
            t, how = maths_model.choose(src, sec["page"], ph, style_of(src)["size"])
            name = hashlib.sha1(key.encode()).hexdigest()[:16] + f"-{MATHS_SCALE}.png"
            path = os.path.join(MATHS_IMG, name)
            b = ph["box"]
            if not os.path.exists(path):
                doc = docs.setdefault(src, pymupdf.open(pdf_path(src)))
                pad = 2.0
                doc[sec["page"]].get_pixmap(matrix=pymupdf.Matrix(MATHS_SCALE, MATHS_SCALE), alpha=False,
                                            clip=pymupdf.Rect(b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad)).save(path)
            items.append({"key": key, "qid": qid, "side": side, "piece": piece, "page": sec["page"],
                          "size": round(ph["size"], 2), "tex": t, "how": how, "rotated": "rot" in sec,
                          **({"ss": ph["ss"]} if ph.get("ss") else {}),
                          "img": f"img/maths/{name}", "box": [round(b[2] - b[0] + 4, 2), round(b[3] - b[1] + 4, 2)]})
        if progress:
            progress(qid)                                     # (after it: a time limit names the question at work)
    if progress and hasattr(progress, "hold"):
        progress.hold()
    from converter.mathjax import typeset
    res = typeset([{"id": str(n), "tex": it["tex"], "size": it["size"], **({"script": it["ss"]} if it.get("ss") else {})}
                          for n, it in enumerate(items) if it["tex"]])
    for n, it in enumerate(items):
        r = res.get(str(n))
        if r and r["ok"]:
            it.update(w=round(r["w"], 2), h=round(r["h"], 2), d=round(r["d"], 2), svg=r["svg"])
    if progress:
        progress("typeset")                                   # (the last step: every formula in one MathJax batch)
    os.makedirs(os.path.dirname(MATHS_LIST), exist_ok=True)
    with open(MATHS_LIST, "w") as fh:
        json.dump(items, fh, ensure_ascii=False, separators=(",", ":"))
    return items
