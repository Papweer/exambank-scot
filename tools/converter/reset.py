"""Re-setting (docs/converter_plan.md, stage 10): the documents not set in Trebuchet 2010 (the Imprint papers, the 2015
paper, the schemes) moved onto the modern look, deterministically.

  needed(src) -> bool
  reset(q, side) -> report: the assembled question's pieces of that side ("paper" or "ms") re-set in place:
    1. text at SIZE pt (`sqa-font`): the style's size becomes SIZE and every run's own size is scaled with it; the
       Imprint papers take the modern papers' spacing (lf, ps, scripts), the others keep theirs (ps scaled);
    2. each paragraph keeps its printed breaks; a line that no longer fits its width (the widest of its printed width
       and the room to its right) is re-broken from there until the breaks meet the printed ones again; justified
       paragraphs become ragged right;
    3. figure labels keep their printed width (set smaller if they no longer fit it), anchored at the side they line
       up with (a column of tick numbers on their right, left, or centre);
    4. compaction: each object keeps its printed gap to the nearest object above it that overlaps it horizontally,
       so everything under shortened text moves up; a slot moves with the line of the text it stands beside; a table's
       rows grow or shrink with their cells' text.
    5. the Imprint papers onto the modern grid: each level's text column (after the number, a part label, a sub-part
       label…) at the modern papers' place (GRID), labels with their level, other objects with the column they start in.
  The report: {"rebroken": [paragraph ids], "shrunk": [label ids], "overlaps": [(id, id)], "grid": {level: shift}} --
  `overlaps` lists objects that overlap after re-setting and did not before (the invariant checks.reset holds).
"""
import re
from converter import layout
from converter.faces import family
from converter.profile import profile
from converter.sections import style_of

SIZE = 11.0
MODERN = "modern_2026_paper"   # the modern papers' spacing, for the Imprint papers
ALIGN_TOL = 0.75               # pt: labels whose edges agree this well line up


def needed(src):
    return profile(src)["body"]["font"] != "Trebuchet2010"


def target(src, style):
    """the re-set style and the scale of every printed size"""
    k = SIZE / style["size"]
    new = {**style, "size": SIZE, "ps": round(style["ps"] * k, 2)}
    if family(profile(src)["body"]["font"] or "").startswith("imprint"):
        m = style_of(MODERN)
        new.update(lf=m["lf"], ps=m["ps"], sup=m["sup"], sub=m["sub"])
    return new, k


# ---- paragraphs -------------------------------------------------------------------------------------------------

def _scale_runs(o, k):
    for para in o.get("paras", []):
        for r in para["runs"]:
            if "size" in r:
                r["size"] = round(r["size"] * k, 2)
            if "_ph" in r:                                # a formula's printed box, until MathJax measures it
                r["_ph"] = {kk: round(v * k, 2) for kk, v in r["_ph"].items()}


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
    break falls where a printed one was, then the printed lines again -> (para, rebroken)"""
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
        if nxt is not None and (nxt == end or (nxt < end and not flowing)):
            end, flowing = nxt, False                     # a printed break: kept (and the flow has met it again)
        elif end < len(words):
            flowing = True                                # broken early: fill on until a break meets a printed one
        line = [r for w in words[start:end - 1] for r in w] + _strip(words[end - 1])
        out += _merge(line)
        if end < len(words):
            out.append({"lb": 1})
        start, first = end, False
    return {**para, "runs": out}, True


LABEL_WORDS = 3      # a one-line text of this many words or fewer is a label: set smaller to fit, never broken


SHRINK_MIN = 0.6     # a label is set no smaller than this share of its size


def _shrink(o, style, w0, w1):
    """every run set smaller so the text's width w1 becomes w0 (not below SHRINK_MIN)"""
    f = max(SHRINK_MIN, w0 / w1)
    for para in o["paras"]:
        for r in para["runs"]:
            if "s" in r or "tex" in r:
                r["size"] = round(layout.size(r, style) * f, 2)


def _label(o):
    return len(o["paras"]) == 1 and not any(r.get("lb") or r.get("br") for r in o["paras"][0]["runs"]) and \
        len(" ".join(r.get("s", "x") for r in o["paras"][0]["runs"]).split()) <= LABEL_WORDS


def _text(o, style, k, room, report=None, strict=False):
    """a text object re-set in place -> rebroken"""
    _scale_runs(o, k)
    if _label(o):
        o["paras"] = [{kk: v for kk, v in p.items() if not (kk == "align" and v == "j")} for p in o["paras"]]
        w1 = max((p["x"] + p["width"] for p in layout.place_runs(o, style)), default=0.0)
        fit = room if strict else max(room, o.get("w", 0.0))
        if w1 > fit + 0.5 and w1 > 0 and fit > 0:
            _shrink(o, style, fit, w1)
            if report is not None:
                report["shrunk"].append(o.get("id"))
        elif w1 > o.get("w", 0.0):
            o["w"] = round(w1, 2)
        return False
    rebroken = False
    paras = []
    for para in o["paras"]:
        para = {kk: v for kk, v in para.items() if not (kk == "align" and v == "j")}       # ragged right
        para, rb = _rebreak(para, style, room if strict else max(room, o.get("w", 0.0)))   # (a marking cell: its own width)
        rebroken |= rb
        paras.append(para)
    o["paras"] = paras
    widths = [p["x"] + p["width"] for p in layout.place_runs(o, style)]
    if rebroken:
        o["w"] = round(room if strict else max(o.get("w", 0.0), room), 2)
    elif widths and max(widths) > o.get("w", 0.0) and not any(p.get("align") in ("c", "r") for p in o["paras"]):
        o["w"] = round(max(widths), 2)
    return rebroken


def _height(o, style):
    """a text object's height as the layout model sets it (its last line's box bottom)"""
    placed = layout.place_runs(o, style)
    if not placed:
        return 0.0
    last = placed[-1]
    runs = [p["run"] for p in last["runs"]]
    return last["baseline"] - layout.first(runs, style) + layout.step(runs, style)


def _lines_top(o, style):
    """each line's top in a text object (the slots beside it go with these)"""
    out = []
    for p in layout.place_runs(o, style):
        runs = [q["run"] for q in p["runs"]]
        out.append(p["baseline"] - layout.first(runs, style))
    return out


# ---- objects ----------------------------------------------------------------------------------------------------

def _box(o):
    f = o.get("from")
    return list(f) if f else [o["x"], o["y"], o["x"] + o.get("w", 0.0), o["y"] + o.get("h", 0.0)]


def _overlap_x(a, b, tol=0.5):
    return a[0] < b[2] + tol and b[0] < a[2] + tol


STOP_TOL = 4.0       # pt: an object starting this far inside a text's printed box still stops it (a brace beside it)


def _obstacles(piece):
    """every object's printed box in the piece's frame (texts, slots, figures: what a widened line must not reach)"""
    from converter.assemble import walk
    out, at = [], {}
    for o, ox, oy in walk(piece["objects"]):
        at[id(o)] = (ox, oy)
        if o["t"] in ("text", "slot", "group", "img"):
            b = _box(o)
            out.append((o, [b[0] + ox, b[1] + oy, b[2] + ox, b[3] + oy]))
    return out, at


def _room(o, obstacles, at, right, strict=False):
    """the room a text object has, in the piece's frame: to the nearest object right of it on its lines (in a table
    cell or not), or to `right` (its cell's or the frame's edge)"""
    ox, oy = at.get(id(o), (0.0, 0.0))
    b0 = _box(o)
    b = [b0[0] + ox, b0[1] + oy, b0[2] + ox, b0[3] + oy]
    edge = b[0] + 12.0 if strict else b[2] - STOP_TOL     # (in a marking cell anything right of the text's start
    stops = [p[0] for q, p in obstacles if q is not o and p[0] >= edge and p[0] > b[0] + 1.0   # stops it: the cell is
             and p[1] < b[3] - 1.0 and b[1] < p[3] - 1.0]                                      # narrower than printed)
    return min(stops + [right + ox]) - b[0] - 2.0


def _labels(group, style, k, report):
    """a figure's labels: at the scaled size, set smaller when wider than printed; anchored to their column's side"""
    texts = [c for c in group["children"] if c["t"] == "text"]
    for c in texts:
        _scale_runs(c, k)
        w0 = c.get("w", 0.0)
        w1 = max((p["x"] + p["width"] for p in layout.place_runs(c, style)), default=0.0)
        if w1 > w0 + 0.25 and w1 > 0:                     # the printed width kept: every run a little smaller
            _shrink(c, style, w0, w1)
            report["shrunk"].append(c.get("id"))
            w1 = max((p["x"] + p["width"] for p in layout.place_runs(c, style)), default=0.0)
        right = [d for d in texts if d is not c and abs((d["x"] + d.get("w", 0)) - (c["x"] + w0)) <= ALIGN_TOL]
        left = [d for d in texts if d is not c and abs(d["x"] - c["x"]) <= ALIGN_TOL]
        if right and not left:
            c["x"] = round(c["x"] + w0 - w1, 2)
        elif not left:
            c["x"] = round(c["x"] + (w0 - w1) / 2, 2)
        c["w"] = round(w1, 2)


def _compact(objs, heights, style, anchors):
    """new y for each object: its printed gap kept to the nearest object above it that overlaps it horizontally; an
    object level with a line of a text beside it goes with that line (anchors: id -> (text object, line index)).
    Slots are placed last and are nobody's neighbour above; anchored texts are placed in reading order, after their
    anchor (always to their left)"""
    order = sorted(objs, key=lambda o: (_box(o)[1], _box(o)[0]))
    new_y, done = {}, []
    def along(o):
        t, line = anchors[id(o)]
        tops = _lines_top(t, style)
        return new_y[id(t)] + (tops[min(line, len(tops) - 1)] if tops else 0.0) + o.get("_dy", 0.0)
    for o in order:
        if (o["t"] == "slot" and id(o) in anchors) or o.get("_ride"):
            continue
        b = _box(o)
        if id(o) in anchors and id(anchors[id(o)][0]) in new_y:
            new_y[id(o)] = along(o)
        else:
            above = [p for p in done if _box(p)[3] <= b[1] + 0.5 and _overlap_x(_box(p), b)]
            new_y[id(o)] = max(new_y[id(p)] + heights[id(p)] + (b[1] - _box(p)[3]) for p in above) if above else o["y"]
        done.append(o)
    for o in objs:
        if o.get("_ride"):                                # a text on a scaled figure: with the figure
            new_y[id(o)] = new_y[id(o["_ride"][0])] + o["_ride"][1]
        elif o["t"] == "slot" and id(o) in anchors:
            new_y[id(o)] = along(o)
    for o in objs:
        o["y"] = round(new_y[id(o)], 2)


LEVEL = 2.0          # pt: a text whose top is this close to a line's top of the text on its left stands on that line


def _slot_lines(objs, old_style):
    """what goes with a line of a text beside it: each slot (its text: the nearest whose box holds it), and each text
    level with a line of a text on its left (marks and notes columns) -> {id: (that text, the printed line; -1: the
    last line, which stays the last)}"""
    out = {}
    texts = [o for o in objs if o["t"] == "text"]
    for s in (o for o in objs if o["t"] in ("slot", "text")):
        sb = _box(s)
        if s["t"] == "slot":
            cy = (sb[1] + sb[3]) / 2
            owner = [t for t in texts if _box(t)[1] - 1.0 <= cy <= _box(t)[3] + 1.0]
            if not owner:
                continue
            t = min(owner, key=lambda t: min(abs(_box(t)[0] - sb[2]), abs(_box(t)[2] - sb[0])))
        else:
            left = [t for t in texts if t is not s and _box(t)[2] <= sb[0] + 1.0
                    and any(abs(_box(t)[1] + top - sb[1]) <= LEVEL for top in _lines_top_old(t, old_style))]
            if not left:
                continue
            t = max(left, key=lambda t: _box(t)[2])
        tops = _lines_top_old(t, old_style)
        rel = sb[1] - _box(t)[1]
        line = max((n for n, top in enumerate(tops) if top <= rel + 2.0), default=0)
        last = line == len(tops) - 1
        s["_dy"] = rel - tops[line] if tops else 0.0
        out[id(s)] = (t, -1 if last else line)
    return out


_OLD = {}


def _lines_top_old(t, old_style):
    return _OLD.get(id(t)) or [0.0]


def _piece(piece, old_style, style, k, report):
    objs = piece["objects"]
    obstacles, at = _obstacles(piece)
    for o in objs:                                        # the printed lines, before anything changes
        if o["t"] == "text":
            _OLD[id(o)] = _lines_top(o, old_style)
    slots_of = _slot_lines(objs, old_style)
    heights = {}
    for o in objs:
        b = _box(o)
        if o.get("_done"):                                # (set already: a marking cell's per-line marks)
            heights[id(o)] = _height(o, style)
            continue
        if o["t"] == "text":
            if _text(o, style, k, _room(o, obstacles, at, piece["w"], piece.get("_cell")), report, strict=piece.get("_cell")):
                report["rebroken"].append(o.get("id"))
            heights[id(o)] = _height(o, style)
        elif o["t"] == "table":
            heights[id(o)] = _table(o, old_style, style, k, report, obstacles, at)
        elif o["t"] == "group":
            if o.get("role") == "figure":
                _labels(o, style, k, report)
            else:
                for c in o["children"]:
                    if c["t"] == "text":
                        _text(c, style, k, max(c.get("w", 0.0), o.get("w", 0.0) - c["x"]))
            heights[id(o)] = o.get("_hnew", b[3] - b[1])
        else:
            heights[id(o)] = (b[3] - b[1]) * (k if o["t"] == "slot" else 1.0)
    bottom0 = max((_box(o)[3] for o in objs), default=0.0)
    _compact(objs, heights, style, {sid: (t, len(_lines_top(t, style)) - 1 if line < 0 else line)
                                    for sid, (t, line) in slots_of.items()})
    for o in objs:
        o.pop("_dy", None)
    bottom = max((o["y"] + heights[id(o)] for o in objs), default=0.0)
    piece["h"] = round(bottom + (piece["h"] - bottom0), 2)
    _overlaps(objs, heights, report)


def _table(t, old_style, style, k, report, obstacles, at):
    """a table's cells re-set; each row grows or shrinks with its tallest cell's change"""
    grow = [0.0] * len(t["rows"])
    for cell in t["cells"]:
        kids = cell["children"]
        w = sum(t["cols"][cell["c"]:cell["c"] + cell.get("cs", 1)])
        for o in kids:
            if o["t"] == "text":
                _OLD[id(o)] = _lines_top(o, old_style)
        slots_of = _slot_lines(kids, old_style)
        heights = {}
        for o in kids:
            b = _box(o)
            if o["t"] == "text":
                if _text(o, style, k, _room(o, obstacles, at, w), report):
                    report["rebroken"].append(o.get("id"))
                heights[id(o)] = _height(o, style)
            else:
                heights[id(o)] = (b[3] - b[1]) * (k if o["t"] == "slot" else 1.0)
        before = max((_box(o)[3] for o in kids), default=0.0)
        _compact(kids, heights, style, {sid: (o, len(_lines_top(o, style)) - 1 if line < 0 else line)
                                        for sid, (o, line) in slots_of.items()})
        for o in kids:
            o.pop("_dy", None)
        after = max((o["y"] + heights[id(o)] for o in kids), default=0.0)
        r = cell["r"] + cell.get("rs", 1) - 1                 # a spanning cell's change goes to its last row
        grow[r] = max(grow[r], after - before) if kids else grow[r]
    t["rows"] = [round(max(h + g, 4.0), 2) for h, g in zip(t["rows"], grow)]
    return sum(t["rows"])


def _overlaps(objs, heights, report):
    boxes = [(o, _box(o), [o["x"], o["y"], o["x"] + o.get("w", 0.0), o["y"] + heights[id(o)]]) for o in objs]
    hit = lambda a, b: a[0] < b[2] - 0.5 and b[0] < a[2] - 0.5 and a[1] < b[3] - 0.5 and b[1] < a[3] - 0.5
    for i in range(len(boxes)):
        for j in range(i + 1, len(boxes)):
            (a, a0, a1), (b, b0, b1) = boxes[i], boxes[j]
            if hit(a1, b1) and not hit(a0, b0):
                report["overlaps"].append((a.get("id"), b.get("id")))


GRID = {"num": 25.0, "part": 50.0, "sub": 79.0, "subsub": 101.0}   # pt in the frame: where the modern papers' text
                                                                    # starts after a question number, a part label…
LEVELS = (("part", re.compile(r"^\([a-h]\)$")), ("sub", re.compile(r"^\([ivx]+\)$")), ("subsub", re.compile(r"^\([A-D]\)$")))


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
            d = shift.get(_level(o)) if o["t"] == "slot" and _level(o) else (None if o["t"] == "slot" else of(o["x"]))
            if d is None and o["t"] == "slot":
                continue                                  # (marks stay at the frame's right edge)
            o["x"] = round(o["x"] + d, 2)
            if "from" in o:
                o["from"] = [round(o["from"][0] + d, 2), o["from"][1], round(o["from"][2] + d, 2), o["from"][3]]
    return shift


CELL_PAD = 4.0       # pt: text in a marking cell stops this far inside its right rule
FIG_MARGIN = 8.0     # pt: a text this close to a scaled figure stands on it (an axis's numbers) and scales with it


def _scale_group(g, f, report, style):
    """a figure (or any group) scaled by f about its top left: its drawing, its labels' places and sizes"""
    for c in g["children"]:
        c["x"], c["y"] = round(c["x"] * f, 2), round(c["y"] * f, 2)
        for key in ("w", "h", "_h"):
            if key in c:
                c[key] = round(c[key] * f, 2)
        for para in c.get("paras", []):
            for r in para["runs"]:
                if "s" in r or "tex" in r:
                    r["size"] = round(layout.size(r, style) * f, 2)       # (at the printed size: scaled with
                                                                          # the text after)
    b = _box(g)
    for key in ("w", "h", "_h"):
        if key in g:
            g[key] = round(g[key] * f, 2)
    g["_hnew"] = round((b[3] - b[1]) * f, 2)             # its printed box stays (gaps are measured from it)
    report.setdefault("scaled", []).append((g.get("id"), round(f, 3)))


def _cell(frame, old, new, k, report):
    """a marking cell re-set at its modern width: its per-line marks ("½", "1", "(1)") kept to its right edge, then
    the rest re-set to the room left of them"""
    from converter.sections import MARKLIKE
    w = frame["w"] - CELL_PAD
    marks = [o for o in frame["objects"] if o["t"] == "text" and MARKLIKE.match(re.sub(r"\s", "", "".join(
        r.get("s", "") for p in o["paras"] for r in p["runs"])) or "") and _box(o)[0] > 0.5 * frame["w"]]
    for o in marks:
        _scale_runs(o, k)
        mw = max((p["x"] + p["width"] for p in layout.place_runs(o, new)), default=0.0)
        dx = (w - mw) - o["x"]
        o["x"], o["w"] = round(o["x"] + dx, 2), round(mw, 2)
        if "from" in o:
            f = o["from"]
            o["from"] = [round(w - mw, 2), f[1], round(w, 2), f[3]]
        o["_done"] = True
    for o in frame["objects"]:                            # a figure wider than the cell: scaled to fit it, with the
        if o["t"] == "group" and o["x"] + o.get("w", 0.0) > w + 0.5 and o.get("w"):    # texts standing on it
            f = max(0.3, (w - max(o["x"], 0.0)) / o["w"])
            gb = [o["x"] - FIG_MARGIN, o["y"] - FIG_MARGIN, o["x"] + o["w"] + FIG_MARGIN, o["y"] + o.get("h", 0.0) + FIG_MARGIN]
            on = [t for t in frame["objects"] if t["t"] == "text" and t is not o and not t.get("_done")
                  and gb[0] <= (_box(t)[0] + _box(t)[2]) / 2 <= gb[2] and gb[1] <= (_box(t)[1] + _box(t)[3]) / 2 <= gb[3]]
            gx, gy = max(o["x"], 0.0), o["y"]
            _scale_group(o, f, report, old)
            o["x"] = gx
            for t in on:                                  # each at its place on the drawing, set f smaller (and k)
                t["_ride"] = (o, round((t["y"] - gy) * f, 2))
                t["x"], t["y"] = round(gx + (t["x"] - gx) * f, 2), round(gy + (t["y"] - gy) * f, 2)
                for para in t["paras"]:
                    for r in para["runs"]:
                        if "s" in r or "tex" in r:
                            r["size"] = round(layout.size(r, old) * f * k, 2)
                t["w"] = round(max((p["x"] + p["width"] for p in layout.place_runs(t, new)), default=0.0), 2)
                t["_done"] = True
    frame["w"], w0 = w, frame["w"]
    frame["_cell"] = True
    _piece(frame, old, new, k, report)
    frame["w"] = w0
    frame.pop("_cell", None)
    for o in frame["objects"]:
        for key in ("_done", "_ride", "_hnew"):
            o.pop(key, None)


def reset(q, side):
    key, skey = ("pieces", "style") if side == "paper" else ("ms", "ms_style")
    src = q["source"]["paper" if side == "paper" else "ms"]
    report = {"rebroken": [], "shrunk": [], "overlaps": []}
    if not q.get(key) or not needed(src):
        return report
    old = q[skey]
    new, k = target(src, old)
    _OLD.clear()
    if side == "paper" and family(profile(src)["body"]["font"] or "").startswith("imprint"):
        report["grid"] = _grid(q, key)                    # (before re-setting: the room to the right is measured after)
    for piece in q[key].values():
        if "row" in piece:                                # a marking row: its cells, each a frame of its own width
            for cell in ("response", "guidance"):
                if piece["row"][cell]["objects"]:
                    _cell(piece["row"][cell], old, new, k, report)
        else:
            _piece(piece, old, new, k, report)
    q[skey] = {kk: new[kk] for kk in ("size", "lf", "ps", "sup", "sub")}
    return report
