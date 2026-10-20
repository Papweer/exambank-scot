"""Review data for the review page (tools/devsite/review.html, served by tools/serve.py; docs/converter.md,
"Review"); all of it under courses/<course>/review/, not in git.

  question_png(qid, side, mark, course) -> the original of a question, framed as the converted one is (the dev
      server's, for any course: course names it, the course the tools run for by default)
  question_list(ids) -> review/site/questions.json, what the review page lists and filters by
  save_report(qid, name, data) -> review/<id>.<name>.json, a stage's report
"""
import json, os, re
import pymupdf
from common import COURSE_DIR, ROOT, pdf_path

REVIEW_DIR = os.path.join(COURSE_DIR, "review")


def _pdf(course, name):
    """a source's PDF ("old_ah_2010_ms") in a course's papers"""
    if course is None:
        return pdf_path(name)
    folder, year, kind = re.fullmatch(r"(.+)_(\d{4})_(paper|ms)", name).groups()
    return os.path.join(ROOT, "courses", course, "papers", folder, f"{year}_{kind}.pdf")


def question_png(qid, side, mark=None, scale=2, course=None):
    """the whole original of a question (side "paper") or its marking (side "ms"), cropped exactly as the converted
    question is framed and stacked as the review page stacks the converted one: each frame (its source regions from
    the frame's left edge, x0, to its width, from the development export) rendered, in the question's order, their
    number edges in line; a paper side's pieces GAP pt apart, a scheme's frames one under the next with its header
    first (as printed: one table, its rules unbroken; each widened by EDGE either side, so a rule on a frame's edge
    shows whole); the formula at `mark` (page, [x0, y0, x1, y1]) outlined -> (PNG bytes, the outline's top in px or
    None); None when the question has no such side"""
    import numpy as np
    review = os.path.join(ROOT, "courses", course, "review") if course else REVIEW_DIR
    path = os.path.join(review, "site", "q", f"{qid}.json")
    if not os.path.exists(path):
        return None
    q = json.load(open(path))
    pieces = q["pieces"] if side == "paper" else q["ms"]
    if not pieces:
        return None
    order = ["stem", "q"] + [p["label"] for p in q.get("parts", [])]     # (a scheme's question row first)
    rank = lambda k: (order.index(k) if k in order else len(order), k)
    frames = [pieces[k] for k in sorted(pieces, key=rank)]
    if side == "ms" and q.get("ms_head"):
        frames.insert(0, q["ms_head"])
    gap, edge = (0.0, EDGE) if side == "ms" else (GAP, 0.0)
    left = min([0.0] + [f.get("x0", 0.0) for f in frames]) - edge     # (the frames' number edges in line)
    docs, blocks, mark_y, y = {}, [], None, 0.0
    for piece in frames:
        x0 = min(0.0, piece.get("x0", 0.0)) - edge                     # (its frame's left edge: content printed left
        W, H = int(np.ceil((piece["w"] + edge - x0) * scale)), int(np.ceil(piece["h"] * scale))   # of the number edge)
        canvas = np.full((H, W, 3), 255, np.uint8)
        srcs = piece["source"]
        for k, s in enumerate(srcs):
            top, bottom = s["dy"], (srcs[k + 1]["dy"] if k + 1 < len(srcs) else piece["h"])
            doc = docs[s["doc"]] if s["doc"] in docs else docs.setdefault(s["doc"], pymupdf.open(_pdf(course, s["doc"])))
            page = doc[s["page"]]
            clip = pymupdf.Rect(s["at"][0] + x0, s["at"][1], s["at"][0] + piece["w"] + edge, s["at"][1] + bottom - top)
            if mark is not None and mark[0] == s["page"] and pymupdf.Rect(mark[1]).intersects(clip):
                shape = page.new_shape()
                shape.draw_rect(pymupdf.Rect(mark[1]) + (-2.5, -2.5, 2.5, 2.5))
                shape.finish(color=(0.85, 0.1, 0.1), width=1.2)
                shape.commit()
                mark_y = (y + top + mark[1][1] - clip.y0) * scale
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=clip, alpha=False)
            a = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, pix.n)[..., :3]
            y0 = int(round(top * scale))
            h, w = min(a.shape[0], H - y0), min(a.shape[1], W)
            if h > 0:
                canvas[y0:y0 + h, :w] = a[:h, :w]
        blocks.append((canvas, int(round((x0 - left) * scale)), int(round(y * scale))))
        y += piece["h"] + gap
    w = max(off + a.shape[1] for a, off, _ in blocks)
    out = np.full((max(top + a.shape[0] for a, _, top in blocks), w, 3), 255, np.uint8)
    for a, off, top in blocks:                            # (the darker where frames meet: neither's rule rubbed out)
        region = out[top:top + a.shape[0], off:off + a.shape[1]]
        np.minimum(region, a, out=region)
    return pymupdf.Pixmap(pymupdf.csRGB, w, out.shape[0], out.tobytes(), 0).tobytes("png"), mark_y


GAP = 6              # pt between pieces (the review page's converted stack)
EDGE = 1.0           # pt either side of a scheme's frames (its outer rules, a header frame of no width round its rule)


QUESTION_LIST = os.path.join(REVIEW_DIR, "site", "questions.json")


def compared(qid):
    """the comparison's verdict on a question, if it compared what is exported now: {"objects", "cleared",
    "uncleared": [object ids] (a paper side in the house font, word by word), "look": {kind: [differing, checked]}
    (compare.KINDS, both sides), "bad": {side: [(piece, kind, report)]}}"""
    from converter.export import digest
    from converter.compare import checker, KINDS
    path = os.path.join(REVIEW_DIR, f"{qid}.compare.json")
    if not os.path.exists(path):
        return None
    rep = json.load(open(path))
    if rep.get("checker") != checker() or rep.get("export") is None or rep["export"] != digest(qid):
        return None
    objs = [o for ps in rep["pieces"].values() for o in ps]
    look, bad = {k: [0, 0] for k in KINDS}, {"paper": [], "ms": []}
    for name, kinds in rep.get("look", {}).items():
        side, piece = name.split("/", 1)
        for k in KINDS:
            c = kinds.get(k) or {"items": [], "n": 0}
            items = [i for i in c["items"] if not i["ok"]]
            look[k][0] += len(items)
            look[k][1] += c["n"]
            bad[side] += [(piece, k, i) for i in items]
    return {"objects": len(objs), "cleared": sum(o["cleared"] for o in objs),
            "uncleared": [o["id"] for o in objs if not o["cleared"]], "look": look, "bad": bad}


LOOK = {"formulas": "formula{s} drawn unlike the original", "pictures": "picture{s} not drawn as printed",
        "collisions": "text{s} running into a line", "slots": "label{s} not as printed"}


def look_said(rep):
    """a comparison report's differences in a few words ("" none)"""
    from converter.compare import KINDS
    n = {k: sum(1 for kinds in rep.get("look", {}).values() for i in (kinds.get(k) or {}).get("items", []) if not i["ok"])
         for k in KINDS}
    return ", ".join(f"{v} {LOOK[k].format(s='s' * (v > 1))}" for k, v in n.items() if v)


def _report(qid, name):
    path = os.path.join(REVIEW_DIR, f"{qid}.{name}.json")
    return json.load(open(path)) if os.path.exists(path) else None


def todo(qid, q):
    """why each side an exported question has still needs a look -> {side: {"why": [reason], "by": "comparison" |
    "checks", "marks": [{"piece", "box", "title"}]}} (no reason: cleared; by the comparison when it matched the
    original, else by the checks alone; marks: where each reason with a place is drawn, its box in the piece's frame).
    Every side: coverage, maths and structure; a paper side in the house font also the comparison (current: compared), which
    judges what the eye sees of its lines, so the layout check's lines (the extraction against the original, to half a
    point) count only where nothing compares them; a re-set side the re-setting's invariants and no paragraph re-broken
    (docs/converter.md, "Re-setting"); a figure with labels far off, always"""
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
        cmp = compared(qid)
        c = cmp if side == "paper" and not reset else None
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
        if cmp is None:
            if reset or side == "ms":                     # (a paper side in the house font said so above)
                why.append("not compared")
        else:                                             # (look.py: what the eye sees, any face)
            from converter.compare import KINDS
            for k in KINDS:
                items = [(piece, i) for piece, kind, i in cmp["bad"][side] if kind == k]
                if items:
                    why.append(f"look: {len(items)} {LOOK[k].format(s='s' * (len(items) > 1))}")
                    marks += [m for piece, i in items for b in (i.get("marks") or [i["box"]])
                              for m in at.box(piece, b, f"look: {i['why']}")]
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
        self.pieces = q["pieces"] if side == "paper" else {**q["ms"], **({"head": q["ms_head"]} if q.get("ms_head") else {})}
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
    """the questions the review page shows, with what it filters by (from the development export), the sides each
    has and why each still needs a look (todo), and the comparison's objects not cleared where it is current -> how
    many (a run of some questions keeps the others' entries; a question no longer in the course leaves the list)"""
    import glob
    from converter import spec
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
    live = set(spec.distinct_ids())
    items = sorted((q for q in old.values() if q["id"] in live), key=lambda q: q["id"])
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
