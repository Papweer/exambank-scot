"""The automatic checks (docs/converter.md, "Checks"), each a report with "ok" (convert.py's stages).

  coverage(spec) -> report: every glyph, drawing and picture inside the question's area (its segments on the question
  paper, its marking rows' segments in the scheme) is accounted for exactly once: furniture, a slot, or content in
  exactly one piece. Reported: lost (in the question's area but in no piece), doubled (in two pieces), split (a
  drawing spread over two pieces), unnamed glyphs, totals that differ from the question's marks, a scheme showing no
  text, and content on the question's pages that lies in no question at all (an index error).
  layout(spec) -> every text line placed by the layout model where the original printed it
  maths(spec, secs) -> every formula's LaTeX compiles and MathJax sets the original's characters in the same places
  reset(spec, before, q) -> the re-setting's invariants: characters kept, no new overlaps
  structure(spec, q) -> options, tables, slots, parts and figures (their drawing files' checks) as the question needs
"""
import re, statistics, unicodedata
from collections import Counter
import numpy as np
import catalogue
from common import CONFIG, load_index
from converter import lines
from converter.page import pages
from converter.furniture import furniture, totals
from converter.slots import slots
from converter.options import KEYS
from converter import layout as model
from converter.geometry import centre, point_in

from converter.sections import EDGE  # (an item this close outside a region's edge, a table's top rule, still
                                     # belongs to it: the pieces take their items by the same rule)
SPLIT = 2.0        # pt of a drawing's box that must lie in each of two pieces for it to count as split
NUMBERS = {3: "three", 4: "four", 5: "five", 6: "six"}


def _overlap(b, rect):
    w = min(b[2], rect[2]) - max(b[0], rect[0])
    h = min(b[3], rect[3]) - max(b[1], rect[1])
    return w > SPLIT and h > SPLIT


_marks = None
_units = None


def question_marks(qid):
    global _marks
    if _marks is None:
        _marks = {e["id"]: (1 if e["type"] == "mcq" else e["marks"]) for e in catalogue.load()}
    return _marks.get(qid)


def marked_parts(qid):
    """the parts the classification gives marks of their own (a part marked with another has none: old AH 2007's
    (A) and (B) under one mark printed at (B)), or None"""
    global _units
    if _units is None:
        _units = {e["id"]: {p["label"] for p in e["parts"] if p.get("marks")} for e in catalogue.load()}
    return _units.get(qid)


def _side(src, segments, pieces, slot_glyphs):
    rep = {"lost": [], "doubled": [], "split": [], "unnamed": [], "counted": Counter()}
    pgs, furn = pages(src), furniture(src)
    for pno in sorted({s["page"] for s in segments}):
        pg, f = pgs[pno], furn[pno]
        areas = [s["rect"] for s in segments if s["page"] == pno]
        regions = [(p["key"], r["rect"]) for p in pieces for r in p["regions"] if r["page"] == pno]
        def owners(b):
            c = centre(b)
            own = sorted({k for k, r in regions if point_in(c, r)})
            return own or sorted({k for k, r in regions if point_in(c, r, pad=EDGE)})
        for g in pg["glyphs"]:
            if g["c"].isspace() or not any(point_in(centre(g["bb"]), a) for a in areas):
                continue
            if g["n"] in f["glyphs"]:
                rep["counted"]["furniture"] += 1; continue
            if (src, pno, g["n"]) in slot_glyphs:
                rep["counted"]["slot"] += 1; continue
            own = owners(g["bb"])
            where = {"page": pno, "c": g["c"], "at": [g["x"], g["y"]], "font": g["f"]}
            if not own:
                rep["lost"].append(where)
            elif len(own) > 1:
                rep["doubled"].append({**where, "pieces": own})
            else:
                rep["counted"]["glyph"] += 1
                if g["c"] == "�":
                    rep["unnamed"].append({**where, "piece": own[0]})
        _items_side(rep, pno, "drawing", pg["drawings"], areas, regions, f["drawings"])
        _items_side(rep, pno, "picture", pg["pictures"], areas, regions, ())
    rep["counted"] = dict(rep["counted"])
    return rep


def _items_side(rep, pno, kind, items, areas, regions, furniture_items):
    """the drawings or pictures of a page in coverage's report, as the glyphs are (each in an area: furniture, or in
    one piece, lost or doubled; one counted whose box lies across two pieces split), every test made on all the
    items at once: a page of 100,000 drawings (Higher 2023 P2 Q9's graph grid) in a moment"""
    if not items:
        return
    b = np.array([d["r"] for d in items], dtype=float)
    cx, cy = (b[:, 0] + b[:, 2]) / 2, (b[:, 1] + b[:, 3]) / 2
    def inside(r, pad=0.0):
        return (r[0] - pad <= cx) & (cx <= r[2] + pad) & (r[1] - pad <= cy) & (cy <= r[3] + pad)
    shown = np.zeros(len(items), bool)
    for a in areas:
        shown |= inside(a)
    keys = sorted({k for k, _ in regions})
    own = {k: np.zeros(len(items), bool) for k in keys}
    near = {k: np.zeros(len(items), bool) for k in keys}
    over = {k: np.zeros(len(items), bool) for k in keys}
    for k, r in regions:
        own[k] |= inside(r)
        near[k] |= inside(r, EDGE)
        over[k] |= ((np.minimum(b[:, 2], r[2]) - np.maximum(b[:, 0], r[0]) > SPLIT)
                    & (np.minimum(b[:, 3], r[3]) - np.maximum(b[:, 1], r[1]) > SPLIT))
    n_own = sum(own[k].astype(int) for k in keys) if keys else np.zeros(len(items), int)
    n_near = sum(near[k].astype(int) for k in keys) if keys else np.zeros(len(items), int)
    n_over = sum(over[k].astype(int) for k in keys) if keys else np.zeros(len(items), int)
    furn = np.zeros(len(items), bool)
    for i in furniture_items:
        if i < len(items):
            furn[i] = True
    furn &= shown
    owned = np.where(n_own > 0, n_own, n_near)                 # (in a piece, or else within EDGE of one)
    rest = shown & ~furn
    counted = rest & (owned == 1)
    first = {}                                                  # (the report's counts in the order they first come)
    for name, mask in (("furniture", furn), (kind, counted)):
        hits = np.flatnonzero(mask)
        if len(hits):
            first[name] = (hits[0], len(hits))
    for name, (_, n) in sorted(first.items(), key=lambda t: t[1][0]):
        rep["counted"][name] += int(n)
    def pieces(i, masks):
        return [k for k in keys if masks[k][i]]
    for i in np.flatnonzero(rest & (owned != 1)):
        where = {"page": pno, "kind": kind, "box": items[i]["r"]}
        if owned[i] == 0:
            rep["lost"].append(where)
        else:
            rep["doubled"].append({**where, "pieces": pieces(i, own if n_own[i] else near)})
    for i in np.flatnonzero(counted & (n_over > 1)):
        rep["split"].append({"page": pno, "kind": kind, "box": items[i]["r"], "pieces": pieces(i, over)})


def _outside(src, all_segments, pnos):
    """content on these pages that lies in no question's segments"""
    out, pgs, furn = [], pages(src), furniture(src)
    for pno in pnos:
        areas = [s["rect"] for s in all_segments if s["page"] == pno]
        stray = [g for g in pgs[pno]["glyphs"] if not g["c"].isspace() and g["n"] not in furn[pno]["glyphs"]
                 and not any(point_in(centre(g["bb"]), a) for a in areas)]
        for row in lines.rows(stray):
            out.append({"page": pno, "text": lines.text(row)[:60], "at": lines.box(row)[:2]})
    return out


def coverage(spec):
    sl = slots(spec)
    slot_glyphs = {(s["doc"], s["page"], n) for s in sl for n in s["glyphs"]}
    paper, ms = spec["paper"], spec["ms"]
    report = {"id": spec["id"], "paper": _side(paper, spec["segments"], spec["pieces"], slot_glyphs)}
    if spec["ms_pieces"]:
        report["ms"] = _side(ms, spec["ms_segments"], spec["ms_pieces"], slot_glyphs)
    all_q = [s for e in load_index(paper) for s in e["segments"]]
    report["outside"] = _outside(paper, all_q, sorted({s["page"] for s in spec["segments"]}))
    # totals printed for the question (old and revised papers) must equal its marks; one inside another question's
    # region is that one's (the question before's, printed just over this one's top: old AH Chemistry 2007 P2 Q1's (4))
    others = [s for e in load_index(paper) if (e["part"], e["q"]) != (spec["part"], spec["q"]) for s in e["segments"]]
    found = [v for pno, ts in totals(paper).items() for v, b in ts
             if any(s["page"] == pno and point_in(centre(b), s["rect"], pad=20) for s in spec["segments"])
             and not any(s["page"] == pno and point_in(centre(b), s["rect"]) for s in others)]
    marks = question_marks(spec["id"])
    report["totals"] = {"printed": found, "marks": marks, "ok": all(v == marks for v in found)}
    report["slots"] = Counter(s["kind"] for s in sl)
    leaves = {p["label"] for p in spec["parts"]} - {p["parent"] for p in spec["parts"] if p["parent"]}
    with_marks = {s["part"] for s in sl if s["kind"] == "marks"}
    units = marked_parts(spec["id"])                     # (a part marked with another prints no mark)
    report["missing_marks"] = sorted(l for l in leaves - with_marks if units is None or l in units) \
        if spec["type"] == "written" else []
    if spec["ms_segments"]:                              # (a scheme showing nothing: its row taken by the question
        report["ms_empty"] = not report.get("ms", {}).get("counted", {}).get("glyph")   # beside it, Higher Computing
                                                         # Science 2023 Q1's by Q2's)
    report["ok"] = not (report["paper"]["lost"] or report["paper"]["doubled"] or report["paper"]["unnamed"]
                        or (report.get("ms") and (report["ms"]["lost"] or report["ms"]["doubled"] or report["ms"]["unnamed"]))
                        or report.get("ms_empty")
                        or report["outside"] or not report["totals"]["ok"] or report["missing_marks"])
    return report


POS_TOL = 0.5          # pt: a line's start and baseline as the model places them
WIDTH_TOL = 0.5        # pt: a line's width as the model measures it (kerning only for pairs seen in the papers)
WORD_TOL = 0.5         # pt: a word's width, in documents not set in Trebuchet 2010 (checked word by word: they are
                       # re-set, and their spacing varies within a line: old justification, Word's equation spacing)
WORD_BREAK = 0.03      # em: a gap this wide between two glyphs (no space glyph) separates words for that check
DRIFT = 0.002          # share of a line's width more for that check (Word rounds its glyph positions)
OVERLAP = 0.03         # em: letters overlapping more than this were set at another program's widths (MathType)


def _tracking(rec, own):
    """the line's tracking (em per letter pair): the median gap between letters of a word beyond their kerning"""
    gaps, prev = [], None
    for r in rec["runs"]:
        for c, g in zip(r.get("s", ""), r.get("_g", [])):
            if g is None or c.isspace() or g["dir"] != [1.0, 0.0]:
                prev = None
                continue
            if prev is not None and prev["f"] == g["f"] and prev["lv"] == g["lv"] == 0 and abs(prev["sz"] - g["sz"]) < 0.01:
                gap = (lines.along(g)[0] - lines.along(prev)[1]) / g["sz"]
                if abs(gap) < WORD_BREAK:
                    gaps.append(gap - own.get("kern", {}).get(g["f"], {}).get(prev["c"] + g["c"], 0.0))
            prev = g
    return statistics.median(gaps) if len(gaps) >= 5 else 0.0


def _word_widths(rec, style, own):
    """[(model width, printed width, condensed)] of each word of a line (runs' glyphs split at spaces, formulas and
    gaps), the model with the line's own tracking (re-setting drops it); condensed: its letters overlap (MathType sets
    numbers in the text font at its own, tighter widths)"""
    track = _tracking(rec, own)
    out, word = [], []
    def close():
        printed = [(g, r) for g, r in word if g is not None]
        if printed:
            gs = [g for g, _ in printed]
            pseudo = []
            for g, r in printed:                              # the word as runs of its own (one glyph each, kerned in run)
                if pseudo and pseudo[-1][1] is r:
                    pseudo[-1][0]["s"] += g["_c"]; pseudo[-1][0]["_g"].append(g)
                else:
                    pseudo.append(({**r, "s": g["_c"], "_g": [g]}, r))
            m = sum(model.run_width(p, style, own) for p, _ in pseudo) + track * sum(g["sz"] for g in gs[1:])
            overlap = any(lines.along(b)[0] - lines.along(a)[1] < -OVERLAP * b["sz"] for a, b in zip(gs, gs[1:]))
            out.append((m, lines.along(gs[-1])[1] - lines.along(gs[0])[0], overlap))
        word.clear()
    prev = None
    for r in rec["runs"]:
        if r.get("ph") or r.get("tab") or "s" not in r:
            close(); prev = None
            continue
        for c, g in zip(r["s"], r["_g"]):
            if g is None or c.isspace():
                close(); prev = None
                continue
            if prev is not None and lines.along(g)[0] - lines.along(prev)[1] > WORD_BREAK * g["sz"]:
                close()
            word.append(({**g, "_c": c}, r))
            prev = g
    close()
    return out


def layout(spec, secs=None):
    """every line of every text section placed by the layout model (the document's own fonts) against the original:
    {"lines": n, "bad": [{side, piece, page, text, dx, dy, dw}], "unkerned": lines InDesign set without kerning,
    "condensed": lines with words set at MathType's widths, "ok"}"""
    from converter.sections import sections, style_of, own_of
    secs = secs or sections(spec)
    rep = {"lines": 0, "bad": []}
    for side, pieces in secs.items():
        src = spec["paper"] if side == "paper" else spec["ms"]
        style, own = style_of(src), own_of(src)
        for key, ss in pieces.items():
            for sec in ss:
                for (x, y, w), rec in zip(model.place(sec, style, own), sec["_lines"]):
                    rep["lines"] += 1
                    actual_w = rec["x1"] - rec["x0"]
                    if "rot" in sec:
                        dx = dy = 0.0
                    else:
                        dx, dy = sec["x"] + x - rec["x0"], sec["y"] + y - rec["base"]
                    if own["sqa"]:
                        dw = w - actual_w
                        if abs(dw) > WIDTH_TOL:                  # InDesign can turn kerning off (some figure labels)
                            plain = model.line_width(rec["runs"], rec.get("hang") or 0.0, style, {**own, "unkerned": True}) - actual_w
                            if abs(plain) <= WIDTH_TOL:
                                rep["unkerned"] = rep.get("unkerned", 0) + 1
                                dw = plain
                    else:                                    # re-set later: its words, not its word spacing
                        words = _word_widths(rec, style, own)
                        tight = [w for w in words if w[2] and abs(w[0] - w[1]) > WORD_TOL]
                        if tight:
                            rep["condensed"] = rep.get("condensed", 0) + 1
                        dw = max((m - a for m, a, c in words if not c), key=abs, default=0.0)
                    tol = WIDTH_TOL if own["sqa"] else WORD_TOL + DRIFT * actual_w
                    if any("\u2460" <= c <= "\u2473" for r in rec["runs"] for c in r.get("s", "")):
                        dw = 0.0                                 # (a circled number: a digit printed in a circle drawn
                                                                 # round it, or a dingbat at its own size; sqa-font's
                                                                 # is wider, and so is its line, by design)
                    if abs(dx) > POS_TOL or abs(dy) > POS_TOL or abs(dw) > tol:
                        rep["bad"].append({"side": side, "piece": key, "page": rec["page"], "dx": round(dx, 2),
                                           "dy": round(dy, 2), "dw": round(dw, 2),
                                           "text": "".join(r.get("s", "⟨maths⟩") for r in rec["runs"])[:70]})
    rep["ok"] = not rep["bad"]
    return rep


PIECE_CHARS = {"⎛": "(", "⎜": "(", "⎝": "(", "⎞": ")", "⎟": ")", "⎠": ")", "⎡": "[", "⎢": "[", "⎣": "[", "⎤": "]",
               "⎥": "]", "⎦": "]", "⎧": "{", "⎨": "{", "⎩": "{", "⎫": "}", "⎬": "}", "⎭": "}", "⎪": "{", "∘": "°",
               "⎷": "√",                                       # (a tall radical's foot: MathJax builds it in pieces)
               "⌠": "∫", "⎮": "", "⌡": "",                     # (a tall integral's pieces: one ∫)
               "⃗": "→",                                       # (MathJax's \vec: a combining arrow over its letter)
               "⎯": "", "¯": "", "‾": "", "ˉ": "",            # an arrow's extender; an overline's bar (a rule)
               "⁡": "", "⁢": ""}


def by_place(items, size=None):
    """[(char, place, x, y, size)] -> {place: [(char, y, x, size)] in x order} (size: the glyph's share of the
    formula's size, or None); bracket pieces as one bracket (within 2 pt, or 0.15 em of a formula of that size:
    MathJax's extender stands that far from its bracket's top and foot), spaces left out, a prime counted on the
    baseline wherever it was set (MathJax raises it), a bold letter as its bold form (tex.bold_form: printed bold, set
    bold)"""
    near = max(2.0, 0.15 * size) if size else 2.0
    from converter.tex import canon, bold_form
    norm = []
    for c, place, x, y, s in items:
        c = PIECE_CHARS.get(c, c)
        bold = bool(c) and unicodedata.name(c[0], "").startswith("MATHEMATICAL BOLD")
        c = canon(c) if c else c
        if bold and len(c) == 1 and c.isalpha():          # (a bold letter: its weight compared with it)
            c = bold_form(c)
        if not c or c.isspace():
            continue
        if c == "°" or all(ch in "'′" for ch in c):         # MathJax raises these whatever the original did, and
            for k in range(len(c)):                             # sets a double prime as one ″ (canon: two primes)
                norm.append(("'" if c != "°" else "°", "", x + k * 0.01, None, None))
            continue
        norm.append((c, place, x, y, s))
    out = {}
    for c, place, x, y, s in sorted(norm, key=lambda t: (t[1], t[2])):
        seq = out.setdefault(place, [])
        if seq and c in "()[]{}√|" and (seq[-1][0] == c or c + seq[-1][0] in ("{}", "}{")) and abs(seq[-1][2] - x) < near:
            continue                                          # one tall bracket (or radical) drawn in pieces (Termes
                                                              # extends a right brace with a left one's piece)
        seq.append((c, y, x, None if c in "()[]{}√|" else s))
    for p, seq in out.items():                                # (an arrow longer than MathJax's ⟶ is drawn from its two
        if p.rsplit("/", 1)[-1] == "over" and sorted(c for c, *_ in seq) == ["←", "→"]:   # ends: over glyphs, and a
            out[p] = [max(seq, key=lambda t: t[2])]                                       # labelled one on its line)
        else:
            out[p] = [t for k, t in enumerate(seq) if not (t[0] == "←" and k + 1 < len(seq) and seq[k + 1][0] == "→")]
    return out


SIZE_TOL = 1.3         # a glyph printed this many times larger or smaller than MathJax sets it is in the wrong place of
                       # the structure (a script of a script read as its base's: "x^{5x2}"; a numerator read as a
                       # prescript; a line of working read as a fraction's part); correct readings stay within 1.12
SIZED_APART = set("∫∑∏∮→←↔⇒⟶⟹")   # MathType sizes these as it will (big operators, arrows: their own length)
SCRIPT_SIGNS = set("−+±=")          # and the signs of its scripts (old schemes' exponents: a full-size minus)
PLACE_TOL = 0.5        # em: a glyph's height over the baseline as MathJax sets it, against the original (MathType sets
                       # an exponent after a closing bracket at the bracket's top, up to 0.46 em above TeX's: Higher
                       # 2017 scheme Q5's "(3·14 × 10¹¹)²" at its printed script share; a script read on the wrong
                       # side of its base is 0.6 em or more off)
TALL = 1.05          # a formula's look failing with its height this much off is tried at the printed height (repair.py)
WIDE = 1.1           # ... where it is drawn as wide as printed, within this (a letter drawn taller and wider is at the
                     # wrong size, not squashed: old Higher 2010 scheme Q14's "v", stretched twice as tall, passed)
SY = (0.6, 1.5)      # ... and the height printed is within these of its own


_looked = []            # (look.Originals: the printed pages a process's maths checks crop formulas from)


def _look(f, r):
    """a formula drawn as the export draws it (MathJax's SVG, rasterised) against its printed ink, both at its printed
    size (look.py) -> report {"ok", "why", "measure", "marks"}"""
    from converter import look
    if not _looked:
        _looked.append(look.Originals())
    ph = f["ph"]
    src = {"doc": f["src"], "page": f["page"], "glyphs": ph["glyphs"], "drawings": ph["drawings"], "box": ph["box"],
           "y": ph["y"], "size": ph["size"]}
    O, bo, _ = look.printed_formula(src, look.SCALE, _looked[0])
    R, br = look.svg_ink(r["svg"], ph["size"], look.SCALE, f.get("sy", 1.0))
    return look.compare_formula(O, bo, R, br, ph["size"] * look.SCALE)


def maths(spec, secs):
    """every formula as the export draws it (assemble.formula_run: a hand fix, the model's verified reading or the
    rules', with its own settings and its spacing fitted): its LaTeX compiles; read by the rules, MathJax sets the
    original's characters in the same places of the structure (the places tell what is wrong); and drawn (MathJax's
    SVG, rasterised at its printed size) it looks like the printed formula (look.py: a glyph missing, extra, out of
    place, of another size or weight; turned formulas aside) -> {"formulas": n, "model": n read by hand or the model,
    "looked": n compared by their ink, "bad": [{side, piece, page, tex, text, why, key (maths_model.key_of), looks?:
    {why, measure}}], "ok"} (secs: the question's sections)"""
    from converter.sections import style_of, each_formula
    from converter.assemble import formula_run
    from converter.maths_model import key_of
    from converter.mathjax import typeset, own
    from converter import tex as texmod, repair
    found, jobs = [], []
    for side, piece, src, sec, ph, after in each_formula(spec, secs):
        turned = "rot" in sec
        run, how, expect = formula_run(src, sec["page"], ph, style_of(src), turned, after)
        missing = []
        if how == "rules":                                    # (a hand fix or the model's: no reading to check)
            shown = sorted(texmod.canon(PIECE_CHARS.get(c, c)) for c, *_ in expect if PIECE_CHARS.get(c, c) not in "()[]{}")
            printed = sorted(texmod.canon(PIECE_CHARS.get(c, c)) for c in ph["chars"].values()
                             if not c.isspace() and PIECE_CHARS.get(c, c) not in "()[]{}")
            missing = list((Counter(printed) - Counter(shown)).elements())
        found.append({"side": side, "piece": piece, "page": sec["page"], "tex": run["tex"], "expect": expect, "how": how,
                      "text": ph["text"], "outline": ph.get("outline"), "size": ph["size"], "missing": missing,
                      "key": key_of(src, sec["page"], ph), "ph": ph, "src": src, "turned": turned, "sy": run.get("sy") or 1.0,
                      "own": own(run)})
        jobs.append({"id": f"f{len(found) - 1}", "tex": run["tex"], "size": ph["size"], **own(run)})
    results = typeset(jobs)
    rep = {"formulas": len(found), "model": sum(f["how"] != "rules" for f in found), "looked": 0, "bad": []}
    claimed = {(f["src"], f["page"], i) for f in found for i in f["ph"]["drawings"]}
    for k, f in enumerate(found):
        r = results[f"f{k}"]
        why = None
        if f["outline"]:
            why = "outline character"
        elif not r["ok"]:
            why = "does not compile: " + str(r.get("error"))[:80]
        elif f["missing"]:
            why = "glyphs left out of the LaTeX: " + "".join(f["missing"])[:40]
        elif _unread(f, claimed):
            why = f"a line inside it not read ({_unread(f, claimed)})"
        elif f["how"] == "rules":
            why = _places(f, r)
        looks = None
        if r["ok"] and r.get("svg") and not f["turned"] and not f["outline"]:
            rep["looked"] += 1
            res = _look(f, r)
            m, wide = res.get("measure"), r["w"] / max(f["ph"]["w"], 1e-6)
            sy = round(f["sy"] / m["tall"], 2) if m else 1.0
            if not res["ok"] and m and not 1 / TALL <= m["tall"] <= TALL and 1 / WIDE <= wide <= WIDE \
                    and SY[0] <= sy <= SY[1]:                                # drawn taller or shorter as wide as printed:
                again = typeset([{"id": "a", "tex": f["tex"], "size": f["size"], **{**f["own"], "sy": sy}}])["a"]   # tried
                fixed = _look({**f, "sy": sy}, again)                        # at the height printed (a picture resized
                if fixed["ok"]:                                              # unevenly: repair.py), kept where it passes
                    repair.put(f["key"], f["tex"], {"sy": sy})
                    res = fixed
            if not res["ok"]:
                looks = {"why": res["why"], "measure": res["measure"]}
        if why or looks:
            rep["bad"].append({"side": f["side"], "piece": f["piece"], "page": f["page"], "tex": f["tex"],
                               "text": f["text"], "why": why or f"looks: {looks['why']}", "key": f["key"],
                               **({"looks": looks} if looks else {})})
    from converter.maths import tall_glyph
    for side, pieces in secs.items():                     # maths left in the text: a bracket or bar MathType drew (a
        src = spec["paper"] if side == "paper" else spec["ms"]   # shape, a tall bracket's glyph) that no formula took
        for key, ss in pieces.items():                    # (old AH 2010 scheme Q14's column vectors, read as text and
            for sec in ss:                                # drawn with brackets a line tall: no formula to look at)
                left = [g for rec in sec.get("_lines", []) for g in rec.get("glyphs", [])
                        if "maths" not in g and (g.get("drawn") is not None and g["c"] in "()|" or tall_glyph(g))]
                                                          # (a slash drawn is a slash, text or not)
                if left:
                    rep["bad"].append({"side": side, "piece": key, "page": sec["page"], "tex": "",
                                       "text": "".join(g["c"] for g in left), "key": f"{src}:{sec['page']}:text",
                                       "why": f"maths left as text: {len(left)} bracket{'s' * (len(left) > 1)} or bar "
                                              f"MathType drew, in no formula"})
    rep["ok"] = not rep["bad"]
    return rep


_underlines = {}


def _unread(f, claimed):
    """the lines inside a formula's printed box (0.5 pt round it) that no formula of its question takes and that
    underline nothing: a bar the reading missed (old AH 2011 scheme Q2's ½, its 4 pt bar under a 1 set tight on it,
    read as a bracket's scripts) -> how many (the look cannot see them: it compares the formula's own ink)"""
    from converter.page import pages
    from converter.runs import underline_rules
    pg = pages(f["src"])[f["page"]]
    key = (f["src"], f["page"])
    if key not in _underlines:
        _underlines.clear()
        _underlines[key] = underline_rules(pg["glyphs"], list(enumerate(pg["drawings"])))
    b = f["ph"]["box"]
    return sum(1 for i, d in enumerate(pg["drawings"])
               if b[0] - 0.5 <= d["r"][0] and d["r"][2] <= b[2] + 0.5 and b[1] - 0.5 <= d["r"][1] and d["r"][3] <= b[3] + 0.5
               and (f["src"], f["page"], i) not in claimed and i not in _underlines[key])


def _places(f, r):
    """the rules' reading against MathJax's: the same characters in each place of the structure, each at the printed
    height within its place and at its printed size -> why not, or None"""
    want = by_place(f["expect"], f["size"])
    got = by_place([(g["c"], g["path"], g["x"], g["y"], g["s"]) for g in r["glyphs"]], f["size"])
    text = lambda d: {p: "".join(c for c, *_ in v) for p, v in d.items()}
    tw, tg = text(want), text(got)
    if tw != tg:
        diff = {p: (tw.get(p, ""), tg.get(p, "")) for p in sorted(set(tw) | set(tg)) if tw.get(p) != tg.get(p)}
        return "differs: " + "; ".join(f"{p or 'base'} {a!r} vs {b!r}" for p, (a, b) in diff.items())[:160]
    off, sized = [], []                                       # (a part's own baseline may sit higher or lower: MathType
    for p in want:                                            # stacks fractions taller than TeX), and at its size
        pairs = [(c, y0 - y1) for (c, y0, *_), (_, y1, *_) in zip(want[p], got[p]) if y0 is not None and y1 is not None]
        if pairs:
            shift = statistics.median(d for _, d in pairs)
            off += [(c, abs(d - shift)) for c, d in pairs]
        sized += [(c, p, s0, s1) for (c, _, _, s0), (_, _, _, s1) in zip(want[p], got[p]) if s0 and s1
                  and max(s0 / s1, s1 / s0) > SIZE_TOL and c not in SIZED_APART
                  and not (c in SCRIPT_SIGNS and p.rsplit("/", 1)[-1] in ("sup", "sub"))]
    worst = max(off, key=lambda t: t[1], default=(None, 0.0))
    if worst[1] > PLACE_TOL * f["size"]:
        return f"placed differently: {worst[0]!r} {worst[1]:.1f} pt off"
    if sized:
        c, p, s0, s1 = max(sized, key=lambda t: max(t[2] / t[3], t[3] / t[2]))
        return f"sized differently: {c!r} ({p or 'base'}) printed at {s0:.2f} of the formula, set at {s1:.2f}"
    return None


def structure(spec, q):
    """the assembled question's structure (docs/converter.md, "Checks": Structure): options (one for each of the
    course's letters, the answer among them), tables (each cell's content inside its cell), slots (a number, a label
    for every printed part label, marks for every leaf part on the paper and in the scheme), parts (a piece for every
    part that prints text, a marking row for every leaf part or an ancestor of it) -> {"bad": [{"side": paper | ms,
    "why", "piece"?, "ids"?: the objects it is about}], "ok"}"""
    from converter import assemble
    bad = []
    if q["type"] == "mcq":
        rep = q.get("_options") or {}
        if rep.get("kind") is None:
            wanted = f"{NUMBERS.get(len(KEYS), len(KEYS))}, {KEYS[0]}-{KEYS[-1]}"
            bad.append({"side": "paper", "why": "options: letters " + "".join(rep.get("keys", [])) + f" ({wanted}, wanted)"})
        elif q.get("answer") not in list(KEYS):
            bad.append({"side": "paper", "why": f"options: the answer {q.get('answer')!r} is not a key"})
    slots_of = {"paper": [], "ms": []}
    for side, key in (("paper", "pieces"), ("ms", "ms")):
        for name, piece in q.get(key, {}).items():
            if side == "ms" and piece.get("marks"):         # a marking piece's max mark
                slots_of[side].append((name, {"t": "slot", "k": "marks", "part": name}))
            for o, ox, oy in assemble.objects(piece):
                if o["t"] == "slot":
                    slots_of[side].append((name, o))
                if o["t"] == "table":
                    cx = [sum(o["cols"][:c]) for c in range(len(o["cols"]) + 1)]
                    for cell in o["cells"]:
                        w = cx[cell["c"] + cell.get("cs", 1)] - cx[cell["c"]]
                        for ch in cell["children"]:
                            if ch["x"] < -2 or ch["y"] < -3 or ch["x"] + ch.get("w", 0) > w + 2:
                                bad.append({"side": side, "piece": name, "ids": [ch["id"]],
                                            "why": f"table in {side} {name}: {ch['id']} leaves its cell"})
    from converter import drawings as drawings_mod
    for side, key in (("paper", "pieces"), ("ms", "ms")):     # drawings: each assigned once; figure files sound
        for name, piece in q.get(key, {}).items():
            for d in piece.get("_drawn", []):
                if d["missing"]:
                    bad.append({"side": side, "piece": name, "why": f"drawings in {side} {name}: {len(d['missing'])} "
                                                                     f"assigned to nothing (p{d['page']})"})
                if d["twice"]:
                    bad.append({"side": side, "piece": name,
                                "why": f"drawings in {side} {name}: {len(d['twice'])} assigned twice"})
            for o, _, _ in assemble.objects(piece):
                if o.get("_out"):
                    bad.append({"side": side, "piece": name, "ids": [o["id"]],
                                "why": f"crop: {side} {name} {o['id']} reaches past its region (the crop cuts it)"})
                if o["t"] == "group" and o.get("role") == "figure":
                    _, check = drawings_mod.figure_file(o)     # (the file exported)
                    if not check["ok"]:
                        bad.append({"side": side, "piece": name, "ids": [o["id"]],
                                    "why": f"figure in {side} {name}: drawing file {check}"})
    if not any(o["k"] == "num" for _, o in slots_of["paper"]):
        bad.append({"side": "paper", "why": "slots: no question number"})
    leaves = {p["label"] for p in spec["parts"]} - {p["parent"] for p in spec["parts"] if p["parent"]}
    units = marked_parts(spec["id"])
    if q["type"] == "written":
        column = any(o["k"] == "marks" for _, o in slots_of["ms"] if "id" in o)   # (a mark printed in the scheme)
        for side in ("paper", "ms"):
            if side == "ms" and not column:                # (a scheme with no Max mark column prints no part's mark:
                continue                                   # old AH Mathematics 2007-2012, a "1" by each line of working)
            marked = {o.get("part") or name for name, o in slots_of[side] if o["k"] == "marks"}
            if not spec["parts"]:
                if not any(o["k"] == "marks" for _, o in slots_of[side]) and (side == "paper" or spec["ms_pieces"]):
                    bad.append({"side": side, "why": f"slots: no marks in the {'scheme' if side == 'ms' else 'paper'}"})
                continue
            missing = sorted(l for l in leaves if l not in marked and not any(l.startswith(m + ".") for m in marked)
                             and (units is None or l in units))   # (one marked with another prints no mark)
            if missing and (side == "paper" or spec["ms_pieces"]):
                bad.append({"side": side, "why": f"slots: no marks for {', '.join(missing)} in the "
                                                 f"{'scheme' if side == 'ms' else 'paper'}"})
        rows = {p["key"] for p in spec["ms_pieces"]}
        no_row = sorted(l for l in leaves if not any(l == r or l.startswith(r + ".") for r in rows) and "q" not in rows)
        if no_row and spec["ms_pieces"]:
            bad.append({"side": "ms", "why": "parts: no marking row for " + ", ".join(no_row)})
    if CONFIG.get("originals"):                          # a course shown as printed: each frame's original whole
        bad += _originals(spec, q)
    return {"bad": bad, "ok": not bad}


def _originals(spec, q):
    """the frames whose original (originals.py) misses something of what the frame was made from: a glyph, drawing
    or picture the page's SVG did not give, a slot whose printed glyphs were not found (the site would draw its own
    over them), a frame with content and no ink"""
    from converter import originals
    out = []
    for (where, key), (orig, _, c) in originals.frames(q, spec).items():
        side, name = ("paper" if where == "pieces" else "ms"), key or "header"
        frame = q[where] if key is None else q[where][key]
        lost = [f"{k} {c[k][1]} of {c[k][0]}" for k in ("glyphs", "drawings", "pictures") if c[k][0] != c[k][1]]
        if lost:
            out.append({"side": side, "piece": name, "why": f"original of {side} {name}: " + ", ".join(lost) + " found"})
        if c["blank"]:
            out.append({"side": side, "piece": name, "why": f"original of {side} {name}: {len(c['blank'])} glyphs that "
                                                            f"print nothing read as {c['blank']!r}"})
        if c["slots"]:
            out.append({"side": side, "piece": name, "ids": c["slots"],
                        "why": f"original of {side} {name}: slot {', '.join(c['slots'])} not found printed"})
        if orig is None and any(o["t"] != "slot" for o in frame.get("objects", [])):
            out.append({"side": side, "piece": name, "why": f"original of {side} {name}: no ink"})
    return out


def texts(q):
    """each piece's objects and their characters (spaces left out): {(key, piece): {object id: characters}}"""
    from converter import assemble
    chars = lambda o: re.sub(r"\s", "", "".join(r.get("s", "") or r.get("tex", "") or "" for p in o.get("paras", [])
                                                for r in p["runs"]))
    return {(key, name): {o["id"]: chars(o) for o, _, _ in assemble.objects(piece)}
            for key in ("pieces", "ms") for name, piece in q[key].items()}


def reset(spec, before, q):
    """the re-setting's invariants (docs/converter.md, "Re-setting"): every object keeps its characters, no objects
    overlap that did not -> {"ok", "bad": [{"side", "why", "piece"?, "ids"?, "at"?: [where they overlap]}], "rebroken",
    "shrunk", "fitted", "code"? (the smaller side's code size, a share of its printed size, where less than 1)}. before: the question's texts before re-setting (texts()); q: the re-set question"""
    after = texts(q)
    bad = []
    for (key, name), objs in before.items():
        now = after.get((key, name), {})
        side = "paper" if key == "pieces" else "ms"
        if set(objs) != set(now):
            bad.append({"side": side, "piece": name, "why": f"{key} {name}: objects differ"})
        for oid, c in objs.items():
            if oid in now and c != now[oid]:
                bad.append({"side": side, "piece": name, "ids": [oid], "why": f"{key} {name} {oid}: characters changed"})
    rep = q.get("_reset", {})
    for side, r in rep.items():
        for o in r["overlaps"]:
            bad.append({"side": side, "piece": o["piece"], "ids": o["ids"], "at": o["at"],
                        "why": f"{side} {o['piece']}: {o['what'][0]} and {o['what'][1]} overlap after re-setting"})
    code = min((r.get("code", 1.0) for r in rep.values()), default=1.0)
    return {"ok": not bad, "bad": bad, "rebroken": sum(len(r["rebroken"]) for r in rep.values()),
            "shrunk": sum(len(r["shrunk"]) for r in rep.values()), "fitted": sum(len(r.get("fitted", ())) for r in rep.values()),
            **({"code": code} if code < 1.0 else {})}
