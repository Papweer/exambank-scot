"""Re-setting (docs/converter.md, "Re-setting"): the documents not set in the house font (the Imprint papers, the
papers and schemes in Trebuchet MS or Times) moved onto the modern look, deterministically.

  needed(src) -> bool
  target(src, style) -> (the re-set style, the scale of every printed size)
  reset(q, side) -> report: the assembled question's pieces of that side ("paper" or "ms") re-set in place:
    1. text at SIZE pt (`sqa-font`): the style's size becomes SIZE and every run's own size is scaled with it; the
       Imprint papers take the modern papers' spacing (lf, ps, scripts), the others keep theirs (ps scaled);
    2. each paragraph keeps its printed breaks; a line that no longer fits its width (the widest of its printed width
       and the room to its right) is re-broken from there until the breaks meet the printed ones again; justified
       paragraphs become ragged right; code (a text printing only code) keeps its lines, a side's code all at one
       size, the largest at which each fits its room (sqa-code is wider than the Times it replaces);
    3. figure labels keep their printed width (set smaller if they no longer fit it), anchored at the side they line
       up with (a column of tick numbers on their right, left, or centre);
    4. compaction: each object keeps its printed gap to the nearest object above it that overlaps it horizontally,
       so everything under shortened text moves up; a slot moves with the line of the text it stands beside; a table's
       rows grow or shrink with their cells' text.
    5. the Imprint papers onto the modern grid: each level's text column (after the number, a part label, a sub-part
       label…) at the modern papers' place (GRID), labels with their level, other objects with the column they start in.
  The report: {"rebroken": [paragraph ids], "shrunk": [label ids], "fitted": [ids of texts set a little smaller to
  keep their breaks], "code": the share of its printed size the side's code is set at (where less than 1),
  "overlaps": [{"piece", "ids": [id, id], "what": [name, name], "at": [box]}], "grid": {level: shift}} -- `overlaps`
  lists the pairs of objects that overlap after re-setting and did not before (the invariant checks.reset holds), each
  named as a reviewer would (a word, a figure…) and where they meet in its piece's frame.
  What each text printed is measured once, before it is re-set, into the side's Setting.
"""
import json, re
from common import newest_paper
from vocabulary import LETTER, ROMAN, CAPITAL
from converter import layout, mathjax
from converter.faces import family, CODE, HOUSE
from converter.profile import profile
from converter.sections import style_of
from converter.geometry import object_box

SIZE = 11.0
ALIGN_TOL = 0.75               # pt: labels whose edges agree this well line up


def needed(src):
    """a document not in the house font, or printing its code in a face sqa-code is not (Computing Science's 2014-2017
    papers, Times: its code lines change width)"""
    prof = profile(src)
    return prof["body"]["font"] != HOUSE or any(f not in CODE for f in prof.get("code", []))


def _imprint(src):
    """set in Imprint (the old and revised papers): these take the modern papers' spacing and grid"""
    return family(profile(src)["body"]["font"] or "").startswith("imprint")


def target(src, style):
    """the re-set style (formulas measured as MathJax sets them: `typeset`) and the scale of every printed size"""
    scale = SIZE / style["size"]
    new = {**style, "size": SIZE, "ps": round(style["ps"] * scale, 2), "typeset": True}
    if _imprint(src):
        m = style_of(newest_paper())                       # (the modern papers' spacing: the newest paper's)
        new.update(lf=m["lf"], ps=m["ps"], sup=m["sup"], sub=m["sub"])
    return new, scale


# ---- paragraphs -------------------------------------------------------------------------------------------------

def _scale_runs(o, scale):
    for para in o.get("paras", []):
        for r in para["runs"]:
            if "size" in r:
                r["size"] = round(r["size"] * scale, 2)
            if "_ph" in r:                                # a formula's printed box, until MathJax measures it
                r["_ph"] = {k: round(v * scale, 2) for k, v in r["_ph"].items()}


def _words(runs):
    """a paragraph line's runs -> words: [[fragment run]], each word ending where a space allows a break"""
    words, cur = [], []
    for r in runs:
        if "s" not in r:
            cur.append(r)
            continue
        for piece in re.split(r"(?<= )(?=\S)", r["s"]):
            cur.append({**r, "s": piece})
            if piece.endswith(" "):
                words.append(cur)
                cur = []
    if cur:
        words.append(cur)
    return words


def _strip(word):
    """a word without its trailing spaces (a line ends there)"""
    if word and "s" in word[-1]:
        return word[:-1] + [{**word[-1], "s": word[-1]["s"].rstrip(" ")}]
    return word


def _merge(frags):
    out = []
    for r in frags:
        if out and "s" in r and "s" in out[-1] and {k: v for k, v in r.items() if k != "s"} == \
                {k: v for k, v in out[-1].items() if k != "s"}:
            out[-1] = {**out[-1], "s": out[-1]["s"] + r["s"]}
        elif "s" not in r or r["s"]:
            out.append(dict(r))
    return out


def _rebreak(para, style, room):
    """the paragraph's lines kept while they fit `room`; from the first that does not, filled word by word until a
    break falls where a printed one was, then the printed lines again -> (para, rebroken). The words carried on end
    their line with the next printed line when they fit with all of it (the flow meets the print again there), and
    never join a printed line that is a lone "or" or "and" (old 2011 scheme Q23 (a)(ii): "(perfect) vacuum OR Some")"""
    lines = layout.lines_of(para)
    hang = para.get("hang", 0.0)
    if all(layout.line_width(ln, hang, style) + (hang if n else 0.0) <= room + 0.5 for n, ln in enumerate(lines)):
        return para, False
    words, printed = [], set()                            # the paragraph's words; printed breaks before word n
    for n, ln in enumerate(lines):
        if n and words:
            last = words[-1]
            if "s" in last[-1] and not last[-1]["s"].endswith(("-", "–")):
                last[-1] = {**last[-1], "s": last[-1]["s"] + " "}   # the space the printed break took
            printed.add(len(words))
        words += _words(ln)
    out, start, first, flowing = [], 0, True, False
    while start < len(words):
        end = start + 1
        while end < len(words):
            trial = [r for w in words[start:end] for r in w] + _strip(words[end])
            if layout.line_width(_merge(trial), hang if first else 0.0, style) + (0.0 if first else hang) > room + 0.5:
                break
            end += 1
        nxt = min((b for b in printed if b > start), default=None)
        if nxt is not None and nxt <= end:
            after = min((b for b in printed if b > nxt), default=len(words))
            if not flowing or nxt == end or _connective(words[nxt:after]):
                end = nxt                                 # a printed break: kept (and the flow has met it again)
            elif after <= end:
                end = after                               # the carried words with the whole next printed line
        flowing = end < len(words) and end not in printed   # broken early: fill on until a break meets a printed one
        line = [r for w in words[start:end - 1] for r in w] + _strip(words[end - 1])
        out += _merge(line)
        if end < len(words):
            out.append({"lb": 1})
        start, first = end, False
    return {**para, "runs": out}, True


def _connective(words):
    """a printed line that is a lone "or" or "and" (a scheme's alternatives: it keeps its line)"""
    return "".join(r.get("s", "") for w in words for r in w).strip().lower().rstrip(":") in ("or", "and")


LABEL_WORDS = 3      # a one-line text of this many words or fewer is a label: set smaller to fit, never broken


SHRINK_MIN = 0.6     # a label is set no smaller than this share of its size
FIT = 1.10           # a paragraph up to this much wider than its room is set smaller rather than re-broken
FIT_BESIDE = 1.2     # ... up to this much where its room ends at something beside it (a brace round its lines: re-broken,
                     # its lines would leave what the brace holds; old 2007 scheme Q28, Q29 (c) lists, 1.11 and 1.15) or
                     # at a rule (old 2011 scheme header's "Inner Margin", 1.10 in its column)


def _step(o, style):
    """a text's line pitch as the model sets it (its first line's)"""
    placed = layout.place_runs(o, style)
    return layout.step([p["run"] for p in placed[0]["runs"]], _own(o, style)) if placed else 0.0


def _shrink(o, st, w0, w1):
    """every run set smaller so the text's width w1 becomes w0 (not below SHRINK_MIN); its lines as far apart as
    printed, so it takes the room it printed in (2007 Q24 (c): a paragraph's last line, printed under a brace, came
    up beside it; 2011 Q22: a label pushed the next one off its diagram)"""
    f = max(SHRINK_MIN, w0 / w1)
    for para in o["paras"]:
        for r in para["runs"]:
            if "s" in r or "tex" in r:
                r["size"] = round(layout.size(r, st.new) * f, 2)
    o.pop("lf", None)
    now = _step(o, st.new)
    if id(o) in st.pitch and now > 0:
        o["lf"] = round(st.new["lf"] * st.pitch[id(o)] / now, 4)


def _short(o):
    return len(o["paras"]) == 1 and not any(r.get("lb") or r.get("br") for r in o["paras"][0]["runs"]) and \
        len("".join(r.get("s", "x") for r in o["paras"][0]["runs"]).split()) <= LABEL_WORDS   # (runs as printed: "m s⁻¹")


def _ragged(o):
    """a re-set text's justification dropped: its paragraphs ragged right, their stored breaks kept"""
    o["paras"] = [{k: v for k, v in p.items() if not (k == "align" and v in ("j", "ja"))} for p in o["paras"]]


def _code(o):
    """a text that prints only code (a listing's lines, its "Line n" labels): set at one size, its lines as printed"""
    runs = [r for p in o.get("paras", []) for r in p["runs"] if r.get("s", "").strip() or "tex" in r]
    return bool(runs) and all(r.get("font") == "code" for r in runs)


CODE_MIN = 0.7       # a question's code is set no smaller than this share of its printed size (Times to sqa-code: its
                     # lines 1.2-1.5 times as wide; one that still does not fit runs on past its room)


def _code_scale(pieces, st):
    """the size a side's code is set at, as a share of its printed size: the largest at which every text printing
    only code (_code) fits its room (_room's, or its printed width) on its printed lines, all the question's code alike
    (a listing in one size, as printed), from CODE_MIN to 1; a figure's code labels to its strokes or the labels
    beside them (_label_room)"""
    import copy
    f = 1.0
    for piece in pieces.values():
        obstacles, at = _obstacles(piece)
        rules = _rules(piece)
        def measure(o, right, rules=()):
            nonlocal f
            st.note(o)                                    # (what it printed: its room runs from there)
            c = copy.deepcopy(o)
            _scale_runs(c, st.scale)
            _ragged(c)
            widest = max((p["x"] + p["width"] for p in layout.place_runs(c, st.new)), default=0.0)
            room = max(_room(o, st, obstacles, at, right, rules)[0] if right is not None else
                       _label_room(o, group, labels, printed), st.reach.get(id(o)) or 0.0)
            if widest > room > 0:
                f = min(f, room / widest)
        def visit(objs, right, rules=()):
            nonlocal group, labels, printed
            for o in objs:
                if o["t"] == "text" and _code(o):
                    measure(o, right, rules)
                elif o["t"] == "table":
                    for cell in o["cells"]:
                        visit(cell["children"], sum(o["cols"][cell["c"]:cell["c"] + cell.get("cs", 1)]))
                elif o["t"] == "group" and o.get("role") == "figure":
                    group, labels = o, [c for c in o["children"] if c["t"] == "text"]
                    printed = _printed_labels(labels, st)
                    visit(labels, None)
                elif o["t"] == "group":
                    visit(o["children"], piece["w"], rules)
        group, labels, printed = None, [], {}
        visit(piece["objects"], piece["w"], rules)
    return max(CODE_MIN, f)


def _set_text(o, st, room, report=None, rooms=(), beside=False):
    """a text object re-set in place -> rebroken (rooms: each printed line's own, when something stands beside it;
    beside: an object beside it ends its room; report: where shrunk and fitted texts are noted)"""
    style = st.new
    _scale_runs(o, st.scale)
    if _code(o):                                          # code: its printed lines kept, never re-broken, at the
        _ragged(o)                                        # question's code size
        if st.code < 1.0:
            _shrink(o, st, st.code, 1.0)
        widths = [p["x"] + p["width"] for p in layout.place_runs(o, style)]
        if widths and max(widths) > o.get("w", 0.0):
            o["w"] = round(max(widths), 2)
        return False
    if _short(o):
        _ragged(o)
        w1 = max((p["x"] + p["width"] for p in layout.place_runs(o, style)), default=0.0)
        printed = min(st.reach.get(id(o), o.get("w", 0.0)), object_box(o)[2] - object_box(o)[0])  # (what it printed: its box may
        fit = max(room, printed)                                                     # run to its cell's edge)
        if w1 > fit + 0.5 and w1 > 0 and fit > 0:
            _shrink(o, st, fit, w1)
            if report is not None:
                report["shrunk"].append(o.get("id"))
            w1 = max((p["x"] + p["width"] for p in layout.place_runs(o, style)), default=0.0)   # (its room may be
        if w1 > o.get("w", 0.0):                                                           # wider than its box)
            o["w"] = round(w1, 2)
        return False
    rebroken = False
    _ragged(o)
    limit = max(room, o.get("w", 0.0))
    widest = max((p["x"] + p["width"] for p in layout.place_runs(o, style)), default=0.0)
    if limit < widest <= (FIT_BESIDE if beside else FIT) * limit:   # a little too wide: set a little smaller, every printed
        _shrink(o, st, limit * 0.995, widest)             # line break and place kept (re-breaking would move what
        if report is not None:                            # is drawn beside it: a brace, a diagram)
            report.setdefault("fitted", []).append(o.get("id"))
    paras = []
    for para in o["paras"]:
        para, rb = _rebreak(para, style, limit)
        rebroken |= rb
        paras.append(para)
    o["paras"] = paras
    widths = [p["x"] + p["width"] for p in layout.place_runs(o, style)]
    over = max((w / r for w, r in zip(widths, rooms) if r and not rebroken), default=1.0)
    if over > 1.0:                                        # a line would reach what stands beside it (a brace by
        _shrink(o, st, 0.995, over)                       # two of its lines): set smaller, its lines kept
        if report is not None and o.get("id") not in report.get("fitted", []):
            report.setdefault("fitted", []).append(o.get("id"))
        widths = [p["x"] + p["width"] for p in layout.place_runs(o, style)]
    if rebroken:
        o["w"] = round(max(o.get("w", 0.0), room), 2)
    elif widths and max(widths) > o.get("w", 0.0) and not any(p.get("align") in ("c", "r") for p in o["paras"]):
        o["w"] = round(max(widths), 2)
    return rebroken


def _height(o, style):
    """a text object's height as the layout model sets it (its last line's box bottom)"""
    placed = layout.place_runs(o, style)
    if not placed:
        return 0.0
    last = placed[-1]
    runs, own = [p["run"] for p in last["runs"]], _own(o, style)
    return last["baseline"] - layout.first(runs, own) + layout.step(runs, own)


def _own(o, style):
    """the style a text is set in: its own size, leading and paragraph space where it has them"""
    return {**style, **{k: o[k] for k in ("size", "lf", "ps") if k in o}}


def _lines_top(o, style):
    """each line's top in a text object (the slots beside it go with these)"""
    out = []
    for p in layout.place_runs(o, style):
        runs = [q["run"] for q in p["runs"]]
        out.append(p["baseline"] - layout.first(runs, _own(o, style)))
    return out


# ---- objects ----------------------------------------------------------------------------------------------------

def _overlap_x(a, b, tol=0.5):
    return a[0] < b[2] + tol and b[0] < a[2] + tol


ABOVE_TOL = 2.0      # pt: an object starting above another is above it though their printed boxes overlap this much
STOP_TOL = 4.0       # pt: an object starting this far inside a text's printed box still stops it (a brace beside it)
CLEAR = 1.5          # pt: a line stays at least this far from what stands beside it (old 2007 scheme Q28 (a): printed
                     # against its brace, the site's face drawn there met it)


def _obstacles(piece):
    """what a widened line must not reach, in the piece's frame -> ([(object, box, line or None)], offsets): each
    object's printed box (texts, slots, pictures), a figure by its lines (a bracket's arms reach over the text it
    closes: its vertical stops the text, old 2007 scheme Q28's "trough") or, drawn otherwise, its strokes"""
    from converter.assemble import walk
    out, at, inked = [], {}, set()
    for o, ox, oy in walk(piece["objects"]):
        at[id(o)] = (ox, oy)
        if id(o) in inked:
            continue
        if o["t"] == "group" and (o.get("_segs") or o.get("_ink")) and not o.get("_pics"):
            b = object_box(o)
            for r in o.get("_segs") or o["_ink"]:
                box = [b[0] + ox + r[0], b[1] + oy + r[1], b[0] + ox + r[2], b[1] + oy + r[3]]
                out.append((o, [min(box[0], box[2]), min(box[1], box[3]), max(box[0], box[2]), max(box[1], box[3])],
                            box if o.get("_segs") else None))
            inked |= {id(c) for c in o["children"] if c["t"] == "img"}
            continue
        if o["t"] in ("text", "slot", "group", "img"):
            b = object_box(o)
            out.append((o, [b[0] + ox, b[1] + oy, b[2] + ox, b[3] + oy], None))
    return out, at


def _left_in(box, seg, top, bottom):
    """where an obstacle starts in a band of heights: a box's left edge, a line's leftmost point inside the band;
    None when it does not reach into it"""
    if seg is None:
        return box[0] if box[1] < bottom - 1.0 and top < box[3] - 1.0 else None
    x0, y0, x1, y1 = seg
    lo, hi = max(min(y0, y1), top + 1.0), min(max(y0, y1), bottom - 1.0)
    if lo > hi:
        return None
    if abs(y1 - y0) < 1e-6:
        return min(x0, x1)
    at = lambda y: x0 + (x1 - x0) * (y - y0) / (y1 - y0)
    return min(at(lo), at(hi))


def _room(o, st, obstacles, at, right, rules=()):
    """the room a text object has, in the piece's frame: to the nearest object right of it on its lines (in a table
    cell or not), to the next rule beside it (a scheme's column), or to `right` (its cell's or the frame's edge)
    -> (room, whether an object or a rule beside it ends it)"""
    ox, oy = at.get(id(o), (0.0, 0.0))
    b0 = object_box(o)
    right_printed = min(b0[2], b0[0] + st.reach[id(o)]) if id(o) in st.reach else b0[2]   # (what it printed, not its box)
    b = [b0[0] + ox, b0[1] + oy, right_printed + ox, b0[3] + oy]
    starts = [_left_in(p, seg, b[1], b[3]) for q, p, seg in obstacles if q is not o]
    stops = [x for x in starts if x is not None and x >= b[2] - STOP_TOL and x > b[0] + 1.0]
    ruled = [x - 2.0 for x, y0, y1 in rules if x > b[0] + 1.0 and x >= b[2] - STOP_TOL   # (a line stays in its
             and y0 < b[3] - 1.0 and b[1] < y1 - 1.0]                                    # column, beside its rule)
    end = min(stops + ruled + [right + ox])
    if ruled and min(ruled) == end and b0[2] + ox > end:  # (its box running on past the rule: only what it printed
        o["w"] = round(max(right_printed - b0[0], end - 2.0 - b[0]), 2)   # counts, an old header's "Inner Margin")
    return end - b[0] - 2.0, end < right + ox            # (beside: an object or a rule ends it, not its edge)


def _rules(piece):
    """the vertical rules a frame's texts stay beside, in its frame: its line shapes' and its tables' (a text printed
    over a table, a formula reaching above its row) -> [(x, y0, y1)]"""
    out = []
    for o in piece["objects"]:
        if o["t"] == "shape" and o.get("k") == "line" and o["w"] == 0 and o["h"] > 0:
            out.append((o["x"], o["y"], o["y"] + o["h"]))
        elif o["t"] == "table":
            cx = [o["x"] + sum(o["cols"][:c]) for c in range(len(o["cols"]) + 1)]
            cy = [o["y"] + sum(o["rows"][:r]) for r in range(len(o["rows"]) + 1)]
            vs = (o.get("rules") or {}).get("v") or [[e, 0, len(o["rows"])] for e in range(len(cx))]
            out += [(cx[e], cy[r0], cy[r1]) for e, r0, r1 in vs]
    return out


def _line_rooms(o, st, obstacles, at):
    """each printed line's room to what stands beside that line alone (a brace by two lines of a paragraph whose
    longest line runs on under it) -> [room or None]; the lines' printed ends are where their words were printed
    (else the model's in the printed style, scaled to the printed box: an old scheme's Times is narrower than the
    site's face)"""
    old_style = st.old
    ox, oy = at.get(id(o), (0.0, 0.0))
    b0 = object_box(o)
    placed = layout.place_runs(o, old_style)
    widest = max((p["x"] + p["width"] for p in placed), default=0.0)
    if widest <= 0:
        return []
    f = min(1.0, (b0[2] - b0[0]) / widest)
    x, out = b0[0] + ox, []
    printed = {}                                          # each line's printed ends, where its words were kept
    for x0, x1, *_, k in o.get("_words", []):
        a, e = printed.get(k, (x0, x1))
        printed[k] = (min(a, x0), max(e, x1))
    for k, p in enumerate(placed):
        runs = [r["run"] for r in p["runs"]]
        top = b0[1] + oy + p["baseline"] - layout.first(runs, _own(o, old_style))
        bottom = top + layout.step(runs, _own(o, old_style))
        if len(printed) == len(placed):
            start, end = x + printed[k][0], x + printed[k][1]
        else:
            start, end = x + p["x"] * f, x + (p["x"] + p["width"]) * f
        starts = [_left_in(q, seg, top, bottom) for obj, q, seg in obstacles if obj is not o]
        stops = [x for x in starts if x is not None and x >= end - STOP_TOL and x > start + 1.0]
        out.append(min(stops) - x - min(2.0, max(CLEAR, min(stops) - end)) if stops else None)
    return out


def _printed_labels(texts, st):
    """each of a figure's labels' printed width (not its box, which may run on past its text)"""
    return {id(c): min(c.get("w", 0.0), _extent(c, st.old)) for c in texts}


def _label_room(c, group, texts, printed):
    """how far a figure's code label may reach from its left edge, in its figure: to the nearest of the figure's
    strokes or other labels right of what it printed, on its lines (a listing's box, the code beside its "Line n"),
    else to the figure's edge, as far in from it as its leftmost label is from the other"""
    top, end = c["y"], c["x"] + printed[id(c)]
    bottom = top + max(c.get("h", 0.0), 1.0)
    segs = group.get("_segs") or []
    starts = [_left_in([min(a, e), min(b, d), max(a, e), max(b, d)], (a, b, e, d), top, bottom) for a, b, e, d in segs]
    starts += [_left_in(r, None, top, bottom) for r in ([] if segs else group.get("_ink") or [])]
    starts += [d["x"] for d in texts if d is not c and d["y"] < bottom - 1.0 and top < d["y"] + max(d.get("h", 0.0), 1.0) - 1.0]
    stops = [x for x in starts if x is not None and x >= end - STOP_TOL and x > c["x"] + 1.0]
    right = min(stops) - CLEAR if stops else group.get("w", 0.0) - max(0.0, min(d["x"] for d in texts))
    return right - c["x"]


def _labels(group, st):
    """a figure's labels: at the scaled size, set smaller when wider than printed; anchored to their column's side
    (widths are what each label printed, not its box, which may run on past its text). Code keeps its place and the
    question's code size, set smaller alone only where it would reach past its room (_label_room)"""
    texts = [c for c in group["children"] if c["t"] == "text"]
    printed = _printed_labels(texts, st)
    st.pitch.update({id(c): _step(c, st.old) for c in texts})
    rooms = {id(c): _label_room(c, group, texts, printed) for c in texts if _code(c)}
    for c in texts:
        _scale_runs(c, st.scale)
        code = _code(c)
        if code and st.code < 1.0:
            _shrink(c, st, st.code, 1.0)
        _ragged(c)
        w0 = max(printed[id(c)], rooms[id(c)]) if code else printed[id(c)]
        w1 = max((p["x"] + p["width"] for p in layout.place_runs(c, st.new)), default=0.0)
        if w1 > w0 + 0.25 and w1 > 0:                     # the printed width kept: every run a little smaller
            _shrink(c, st, w0, w1)
            st.report["shrunk"].append(c.get("id"))
            w1 = max((p["x"] + p["width"] for p in layout.place_runs(c, st.new)), default=0.0)
        if code:
            c["w"] = round(w1, 2)
            continue
        right = [d for d in texts if d is not c and abs((d["x"] + printed[id(d)]) - (c["x"] + w0)) <= ALIGN_TOL]
        left = [d for d in texts if d is not c and abs(d["x"] - c["x"]) <= ALIGN_TOL]
        if right and not left:
            c["x"] = round(c["x"] + w0 - w1, 2)
        elif not left:
            c["x"] = round(c["x"] + (w0 - w1) / 2, 2)
        c["w"] = round(w1, 2)


def _group(o, st, room=None):
    """a group's contents re-set: a figure's labels, or an option's texts and the figures inside it (a "which row"
    table drawn as a figure in an option) -> how much taller it grew. An option's text has the room it has in its
    piece (room(text): _room's, to what stands beside it), not only its printed width; one that is re-broken all the
    same pushes what is under it in the option down, and the option grows (old AH Chemistry 2007 Q23's option B,
    "… decreases in / mass.", ran into option C)"""
    if o.get("role") == "figure":
        _labels(o, st)
        return 0.0
    grown = 0.0
    for c in o["children"]:
        if c["t"] == "text":
            st.note(c)
            r = max(c.get("w", 0.0), o.get("w", 0.0) - c["x"])
            if room is not None:
                r = max(r, room(c)[0])
            b = object_box(c)
            if _set_text(c, st, r, st.report):
                st.report["rebroken"].append(c.get("id"))
                more = _height(c, st.new) - (b[3] - b[1])
                if more > 0.5:
                    for d in o["children"]:
                        if d is not c and d["y"] >= c["y"] + 1.0:
                            d["y"] = round(d["y"] + more, 2)
                            if d.get("from"):
                                d["from"] = [d["from"][0], d["from"][1] + more, d["from"][2], d["from"][3] + more]
                    grown += more
        elif c["t"] == "group":
            grown += _group(c, st)
    if grown:
        o["h"] = round(o.get("h", 0.0) + grown, 2)
    return grown


def _compact(objs, heights, was, style, anchors):
    """new y for each object: its printed gap kept to the nearest object above it that overlaps it horizontally (the
    gap as the layout model sets the printed text, was: id -> its bottom then, so an object that only moved or grew
    pushes, never the model's own leading against the printed boxes); an
    object level with a line of a text beside it goes with that line (anchors: id -> (text object, line index)).
    Slots are placed last and are nobody's neighbour above; anchored texts are placed in reading order, after their
    anchor (always to their left)"""
    order = sorted(objs, key=lambda o: (object_box(o)[1], object_box(o)[0]))
    new_y, done = {}, []
    def along(o):
        t, line = anchors[id(o)]
        tops = _lines_top(t, style)
        return new_y[id(t)] + (tops[min(line, len(tops) - 1)] if tops else 0.0) + o.get("_dy", 0.0)
    for o in order:
        if o["t"] == "slot" and id(o) in anchors and id(anchors[id(o)][0]) not in new_y:
            continue                                      # (its line is placed later: the slot goes at the end)
        b = object_box(o)
        above = [p for p in done if object_box(p)[3] <= b[1] + ABOVE_TOL and object_box(p)[1] < b[1] - ABOVE_TOL
                 and _overlap_x(object_box(p), b)]              # (lines printed a little into each other count)
        gapped = max(new_y[id(p)] + heights[id(p)] + (o["y"] - was[id(p)]) for p in above) if above else o["y"]
        if id(o) in anchors and id(anchors[id(o)][0]) in new_y:
            new_y[id(o)] = max(along(o), gapped) if above else along(o)   # (with its line, never into what is above)
        else:
            new_y[id(o)] = gapped
        done.append(o)
    for o in objs:
        if o["t"] == "slot" and id(o) in anchors and id(o) not in new_y:
            new_y[id(o)] = along(o)
    for o in objs:
        o["y"] = round(new_y[id(o)], 2)


def _was(objs, old_style):
    """each object's bottom as printed: a text's as the layout model sets it in the printed style, else its box's
    (from its printed top: one moved since, into its row, has moved)"""
    return {id(o): object_box(o)[3] if o["t"] != "text" else object_box(o)[1] + _height(o, old_style) for o in objs}


LEVEL = 2.0          # pt: a text whose top is this close to a line's top of the text on its left stands on that line


def _slot_lines(objs, st):
    """what goes with a line of a text beside it: each slot (its text: the nearest whose box holds it), and each text
    level with a line of a text on its left (marks and notes columns) -> {id: (that text, the printed line; -1: the
    last line, which stays the last)}"""
    out = {}
    texts = [o for o in objs if o["t"] == "text"]
    for s in (o for o in objs if o["t"] in ("slot", "text")):
        sb = object_box(s)
        if s["t"] == "slot":
            cy = (sb[1] + sb[3]) / 2
            owner = [t for t in texts if object_box(t)[1] - 1.0 <= cy <= object_box(t)[3] + 1.0
                     and object_box(t)[1] <= sb[1] + LEVEL]       # (a line at or above it, not a text starting below it)
            if not owner:
                continue
            t = min(owner, key=lambda t: min(abs(object_box(t)[0] - sb[2]), abs(object_box(t)[2] - sb[0])))
        else:
            def ends_before(t):                           # the line of t level with s printed before s starts (its
                if t is s or object_box(t)[0] >= sb[0]:   # longest line may run on past s: an old scheme's "(1)" by
                    return None                           # the short last line of its working)
                for n, top in enumerate(st.printed_tops(t)):
                    if abs(object_box(t)[1] + top - sb[1]) <= LEVEL:
                        end = object_box(t)[2] if object_box(t)[2] <= sb[0] + 1.0 else st.line_end(t, n)
                        return end if end is not None and end <= sb[0] + 1.0 else None
                return None
            left = [(t, e) for t in texts for e in [ends_before(t)] if e is not None]
            if not left:
                continue
            t = max(left, key=lambda te: te[1])[0]
        tops = st.printed_tops(t)
        rel = sb[1] - object_box(t)[1]
        line = max((n for n, top in enumerate(tops) if top <= rel + 2.0), default=0)
        last = line == len(tops) - 1 and len(tops) > 1  # (a multi-line text's last line stays its last)
        s["_dy"] = rel - tops[line] if tops else 0.0
        out[id(s)] = (t, -1 if last else line)
    return out


class Setting:
    """one side of a question being re-set: the printed style (`old`) and the new one, the scale between them (`scale`),
    the report, and what each text printed, measured in the printed style before anything moves: its lines' tops,
    how far its lines reach and its line pitch (by the text's id: the objects stay the same ones while re-set)"""

    def __init__(self, old, new, scale, report):
        self.old, self.new, self.scale, self.report = old, new, scale, report
        self.tops, self.reach, self.pitch, self.ends = {}, {}, {}, {}
        self.piece, self.hits = None, {}                  # (the piece being re-set; the overlaps found, by pair)
        self.code = 1.0                                   # (the side's code size: _code_scale)

    def note(self, o):
        """a text's printed lines, before it changes"""
        self.tops[id(o)] = _lines_top(o, self.old)
        self.reach[id(o)] = max((w[1] for w in o.get("_words", [])), default=None) or _extent(o, self.old)
        self.pitch[id(o)] = _step(o, self.old)
        ends = {}
        for w in o.get("_words", []):
            ends[w[4]] = max(ends.get(w[4], w[1]), w[1])
        self.ends[id(o)] = ends

    def printed_tops(self, t):
        return self.tops.get(id(t)) or [0.0]

    def line_end(self, t, n):
        """where a text's printed line n ended, in the frame (None: its words were not kept)"""
        x1 = self.ends.get(id(t), {}).get(n)
        return None if x1 is None else object_box(t)[0] + x1

    def overlap(self, a, b, box, what):
        """a and b overlap at box (in the piece's frame) after re-setting, as they did not as printed: the report's
        entry for the pair, one more place for it when it has one already (not one inside a place it has)"""
        hit = self.hits.get(_pair(a, b))
        if hit is None:
            hit = self.hits[_pair(a, b)] = {"piece": self.piece, "ids": [a.get("id"), b.get("id")], "what": what, "at": []}
            self.report["overlaps"].append(hit)
        box = [round(v, 2) for v in box]
        if not any(c[0] <= box[0] and c[1] <= box[1] and box[2] <= c[2] and box[3] <= c[3] for c in hit["at"]):
            hit["at"].append(box)


def _pair(a, b):
    return (id(a), id(b)) if id(a) < id(b) else (id(b), id(a))


def _what(o):
    """an object as a reviewer would name it: a text by its first words"""
    if o["t"] == "text":
        ws = " ".join("".join(r.get("s", " " * ("br" in r)) for r in p["runs"]) for p in o.get("paras", [])).split()
        return f'"{" ".join(ws[:4])}{"…" if len(ws) > 4 else ""}"' if ws else "a formula"
    if o["t"] == "slot":
        return {"marks": "a mark", "num": "the question number", "label": "a part label"}.get(o.get("k"), "a slot")
    return "a figure" if o.get("role") == "figure" else f"a {o['t']}"


def _meet(a, b):
    return [max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])]


def _frame(objs, st, room, other):
    """a frame's objects (a piece's, a table cell's) re-set in place and compacted: each text's printed lines noted
    first, each text re-set to its room (room(o) -> (room, an object beside it ends it, its lines' own rooms)), anything
    else sized by other(o)
    -> its height -> (heights, the printed bottoms the compaction kept: `was`, the frame's bottom before compaction)"""
    for o in objs:
        if o["t"] == "text":
            st.note(o)
    slots_of = _slot_lines(objs, st)
    heights, was = {}, _was(objs, st.old)
    for o in objs:
        if o["t"] == "text":
            r, beside, rooms = room(o)
            if _set_text(o, st, r, st.report, rooms, beside):
                st.report["rebroken"].append(o.get("id"))
            heights[id(o)] = _height(o, st.new)
        else:
            heights[id(o)] = other(o)
    before = max((object_box(o)[3] for o in objs), default=0.0)   # (an object with no printed box: as it is now)
    _compact(objs, heights, was, st.new, {sid: (t, len(_lines_top(t, st.new)) - 1 if line < 0 else line)
                                          for sid, (t, line) in slots_of.items()})
    for o in objs:
        o.pop("_dy", None)
    return heights, was, before


def _piece(piece, st):
    objs = piece["objects"]
    obstacles, at = _obstacles(piece)
    def other(o):
        b = object_box(o)
        if o["t"] == "table":
            return _table(o, st, obstacles, at)
        if o["t"] == "group":
            return b[3] - b[1] + _group(o, st, lambda c: _room(c, st, obstacles, at, piece["w"], rules))
        return (b[3] - b[1]) * (st.scale if o["t"] == "slot" else 1.0)
    rules = _rules(piece)
    heights, was, bottom0 = _frame(objs, st, lambda o: (*_room(o, st, obstacles, at, piece["w"], rules),
                                                        _line_rooms(o, st, obstacles, at)), other)
    bottom = max((o["y"] + heights[id(o)] for o in objs), default=0.0)
    piece["h"] = round(bottom + (piece["h"] - bottom0), 2)
    _overlaps(objs, heights, st, was)


def _table(t, st, obstacles, at):
    """a table's cells re-set; each row grows or shrinks with its tallest cell's change"""
    grow = [0.0] * len(t["rows"])
    for cell in t["cells"]:
        kids = cell["children"]
        w = sum(t["cols"][cell["c"]:cell["c"] + cell.get("cs", 1)])
        heights, _, before = _frame(kids, st, lambda o: (*_room(o, st, obstacles, at, w), _line_rooms(o, st, obstacles, at)),
                                    lambda o: _table(o, st, obstacles, at) if o["t"] == "table" else   # (one in its cell)
                                    (object_box(o)[3] - object_box(o)[1]) * (st.scale if o["t"] == "slot" else 1.0))
        after = max((o["y"] + heights[id(o)] for o in kids), default=0.0)
        r = cell["r"] + cell.get("rs", 1) - 1                 # a spanning cell's change goes to its last row
        grow[r] = max(grow[r], after - before) if kids else grow[r]
    t["rows"] = [round(max(h + g, 4.0), 2) for h, g in zip(t["rows"], grow)]
    return sum(t["rows"])


def _extent(o, style):
    """how far a text's lines reach (its box may run to its cell's edge, its text not)"""
    if o["t"] != "text":
        return o.get("w", 0.0)
    return max((p["x"] + p["width"] for p in layout.place_runs(o, style)), default=0.0)


def _overlaps(objs, heights, st, was):
    """objects overlapping after re-setting that did not before, each measured by what it prints (a text's depth as
    the model sets it in the printed style, as compaction keeps it: was)"""
    def printed(o):
        b = object_box(o)
        bottom = max(b[3], was.get(id(o), b[3]))
        return [b[0], b[1], b[0] + min(b[2] - b[0], st.reach.get(id(o), b[2] - b[0])), bottom] if o["t"] == "text" else b
    boxes = []
    for o in objs:
        if o["t"] == "group" and o.get("_segs") and not o.get("_pics"):
            continue                                      # (a figure with lines: by them, word against line, below)
        if o["t"] == "group" and o.get("_ink") and not o.get("_pics"):     # a figure by its strokes
            f = object_box(o)
            boxes += [(o, [f[0] + r[0], f[1] + r[1], f[0] + r[2], f[1] + r[3]],
                       [o["x"] + r[0], o["y"] + r[1], o["x"] + r[2], o["y"] + r[3]]) for r in o["_ink"]]
        else:
            boxes.append((o, printed(o), [o["x"], o["y"], o["x"] + _extent(o, st.new), o["y"] + heights[id(o)]]))
    depth = lambda a, b: max(0.0, min(a[3], b[3]) - max(a[1], b[1])) if a[0] < b[2] and b[0] < a[2] else 0.0
    hit = lambda a, b, t: a[0] < b[2] - t and b[0] < a[2] - t and a[1] < b[3] - t and b[1] < a[3] - t   # (printed contact
                                                                          # counts as before; after needs 1 pt more)
    worded = {id(o) for o in objs if o["t"] == "text" and _word_boxes(o, st)}   # (two texts by their words, below: a
    for i in range(len(boxes)):                           # text's box holds its longest line's reach on every line, and
        for j in range(i + 1, len(boxes)):                # a note printed beside a shorter line lies inside it)
            (a, a0, a1), (b, b0, b1) = boxes[i], boxes[j]
            if id(a) in worded and id(b) in worded:
                continue
            if a is not b and hit(a1, b1, 1.0) and depth(a1, b1) > depth(a0, b0) + 1.0:   # (new, or grown by more than 1 pt)
                st.overlap(a, b, _meet(a1, b1), [_what(a), _what(b)])
    _word_overlaps(objs, boxes, st)


WORD_HIT = 1.0       # pt: a word reaching this much further into another object's word or stroke after re-setting
                     # than as printed overlaps it (glyph boxes touch where their ink does not)


def _word_overlaps(objs, boxes, st):
    """a text's words by their own boxes (a text's box holds them all, and what printed beside one of its lines lay
    inside it): a word overlapping another object's word, stroke or slot after re-setting that it did not touch as
    printed by more than WORD_HIT (the brace beside "I d² = constant", a prescript left beside its formula)"""
    items = []                                            # (object, its word's or slot's box as printed, now, the word)
    for o in objs:
        words = _word_boxes(o, st) if o["t"] == "text" else None
        if words:
            items += [(o, a, b, w) for a, b, w in words]
    if not items:
        return
    lines = []                                            # (object, a line of a figure as printed, now)
    for o in objs:
        if o["t"] == "group" and o.get("_segs"):
            (fx, fy), (nx, ny) = object_box(o)[:2], (o["x"], o["y"])
            lines += [(o, [fx + a, fy + b, fx + c, fy + d], [nx + a, ny + b, nx + c, ny + d]) for a, b, c, d in o["_segs"]]
    items += [(o, a, b, None) for o, a, b in boxes if o["t"] != "text" and not (o["t"] == "group" and o.get("_segs"))]
    known = set(st.hits)                                  # (pairs whole boxes found overlapping: placed already)
    def note(a, b, box, what):
        if a is not b and _pair(a, b) not in known:
            st.overlap(a, b, box, what)
    named = lambda o, w: f'"{w}"' if w else _what(o)
    items.sort(key=lambda t: t[2][0])
    for i, (a, a0, a1, aw) in enumerate(items):
        for b, b0, b1, bw in items[i + 1:]:
            if b1[0] >= a1[2]:
                break
            if _depth(a1, b1) > _depth(a0, b0) + WORD_HIT:   # (two words: both marked; a word in a box: the word)
                at = [min(a1[0], b1[0]), min(a1[1], b1[1]), max(a1[2], b1[2]), max(a1[3], b1[3])] if aw and bw else \
                    a1 if aw else b1 if bw else _meet(a1, b1)
                note(a, b, at, [named(a, aw), named(b, bw)])
    for b, s0, s1 in lines:                               # a figure's lines through words
        lo, hi = min(s1[0], s1[2]), max(s1[0], s1[2])
        for a, a0, a1, aw in items:
            if a1[0] <= hi and a1[2] >= lo and a["t"] == "text" and _through(s1, a1) > _through(s0, a0) + WORD_HIT:
                note(a, b, a1, [named(a, aw), "a line of a figure"])


def _depth(a, b):
    """how far two boxes reach into each other (the lesser way)"""
    return max(0.0, min(min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])))


def _through(seg, box, steps=24):
    """how far a line passes into a box: the furthest any point of it lies inside, from the box's nearest side"""
    x0, y0, x1, y1 = seg
    best = 0.0
    for k in range(steps + 1):
        x, y = x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps
        best = max(best, min(x - box[0], box[2] - x, y - box[1], box[3] - y))
    return best


def _word_boxes(o, st):
    """a text's words as printed and as now set, paired in order -> [(box then, box now, the word)], or None when they
    do not pair (a box: from 0.7 em above its baseline to 0.2 em below; a formula in a word: its LaTeX)"""
    then = o.get("_words")
    if not then:
        return None
    box = lambda x0, x1, base, sz: [x0, base - 0.7 * sz, x1, base + 0.2 * sz]
    fx, fy = object_box(o)[:2]
    now = []
    for ln in layout.place_runs(o, st.new):
        word = None                                       # [x0, x1, size, text] of the word being read
        for p in ln["runs"]:
            r, sz = p["run"], layout.size(p["run"], st.new)
            if "tex" in r:
                word = [o["x"] + p["x"], o["x"] + p["x"] + p["width"], sz, r["tex"]] if word is None else \
                    [word[0], o["x"] + p["x"] + p["width"], max(word[2], sz), word[3] + r["tex"]]
                continue
            x = o["x"] + p["x"]
            for k, part in enumerate(re.split(r"( +)", r.get("s", ""))):
                w = layout.text_width(part, layout.face(r), sz) + (p["spacing"] * len(part) if part.startswith(" ") else 0.0)
                if part.startswith(" ") or not part:
                    if part and word is not None:
                        now.append((box(word[0], word[1], o["y"] + ln["baseline"], word[2]), word[3])); word = None
                else:
                    word = [x, x + w, sz, part] if word is None else [word[0], x + w, max(word[2], sz), word[3] + part]
                x += w
        if word is not None:
            now.append((box(word[0], word[1], o["y"] + ln["baseline"], word[2]), word[3]))
    if len(now) != len(then):
        return None
    return [(box(fx + x0, fx + x1, fy + base, sz), b, w) for (x0, x1, base, sz, _), (b, w) in zip(then, now)]


GRID = {"num": 25.0, "part": 50.0, "sub": 79.0, "subsub": 101.0}   # pt in the frame: where the modern papers' text
                                                                    # starts after a question number, a part label…
LEVELS = (("part", re.compile(rf"^\({LETTER}\)$")), ("sub", re.compile(rf"^\({ROMAN}\)$")), ("subsub", re.compile(rf"^\({CAPITAL}\)$")))


def _level(slot):
    if slot["k"] == "num":
        return "num"
    t = slot.get("_fill", {}).get("s", "")
    return next((lv for lv, rx in LEVELS if rx.match(t)), None)


def _grid(q, key):
    """the Imprint papers onto the modern grid: each level's text column shifted to the modern papers' (GRID); a
    label moves with its level's text, everything else with the column it starts in -> {level: shift}"""
    import statistics
    own = {}
    for piece in q[key].values():
        objs = piece["objects"]
        for sl in (o for o in objs if o["t"] == "slot"):
            lv = _level(sl)
            beside = [o for o in objs if o["t"] in ("text", "slot") and abs(o["y"] - sl["y"]) < 3 and o["x"] > sl["x"]]
            nxt = min(beside, key=lambda o: o["x"], default=None)      # its text: the next thing on its line (not
            if lv and nxt is not None and nxt["t"] == "text":          # "(a)" followed by "(i)")
                own.setdefault(lv, []).append(nxt["x"])
    cols = sorted((statistics.median(v), lv) for lv, v in own.items())
    if not cols:
        return {}
    shift = {lv: round(GRID[lv] - x, 2) for x, lv in cols}
    def of(x):                                            # the column an object starts in: the last text edge at or
        s = shift[cols[0][1]]                            # before it (to a point)
        for cx, lv in cols:
            if x >= cx - 1.0:
                s = shift[lv]
        return s
    for piece in q[key].values():
        for o in piece["objects"]:
            if o["t"] == "slot" and (o["k"] == "marks" or _level(o) and _level(o) not in shift):
                continue                                  # (marks stay at the frame's right edge)
            d = shift[_level(o)] if o["t"] == "slot" and _level(o) else of(o["x"])   # (an option's letter: its
                                                                                     # column's, as its table's)
            o["x"] = round(o["x"] + d, 2)
            if "from" in o:
                o["from"] = [round(o["from"][0] + d, 2), o["from"][1], round(o["from"][2] + d, 2), o["from"][3]]
    return shift


def _typeset(pieces):
    """the formulas of a side's pieces typeset by MathJax at size 1 (kept on disk: mathjax.py), so the re-set style
    measures them as the site will draw them (layout.TYPESET); the printed style keeps their printed widths"""
    from converter.assemble import objects
    jobs = {}
    for piece in pieces.values():
        for o, _, _ in objects(piece):
            for para in o.get("paras", []):
                for r in para["runs"]:
                    if "tex" in r and mathjax.ident(r) not in layout.TYPESET:
                        k = json.dumps(mathjax.ident(r), ensure_ascii=False)
                        jobs[k] = {"id": k, "tex": r["tex"], "size": 1, **mathjax.own(r)}
    for k, r in mathjax.typeset([jobs[k] for k in sorted(jobs)]).items():
        if "w" in r:
            layout.TYPESET[tuple(json.loads(k))] = r["w"]


def reset(q, side):
    key, skey = ("pieces", "style") if side == "paper" else ("ms", "ms_style")
    src = q["source"]["paper" if side == "paper" else "ms"]
    report = {"rebroken": [], "shrunk": [], "overlaps": []}
    if not q.get(key) or not needed(src):
        return report
    old = q[skey]
    new, scale = target(src, old)
    st = Setting(old, new, scale, report)
    _typeset(q[key])
    st.code = round(_code_scale(q[key], st), 3)
    if st.code < 1.0:
        report["code"] = st.code
    if side == "paper" and _imprint(src):
        report["grid"] = _grid(q, key)                    # (before re-setting: the room to the right is measured after)
    for st.piece, piece in q[key].items():
        _piece(piece, st)
    if side == "ms" and q.get("ms_head"):                 # (the scheme's header row, its titles re-set alike)
        st.piece = "head"
        _piece(q["ms_head"], st)
    q[skey] = {**old, **{k: new[k] for k in ("size", "lf", "ps", "sup", "sub")}}   # (its labels' weight kept)
    return report
