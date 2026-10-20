"""Glyphs -> rows -> lines (scripts attached) -> chunks -> words.

A row is the glyphs on one baseline along their own direction (rotated text is grouped along its direction, so a
sideways axis title is a row of its own); a word is a run of a row's glyphs between spaces or wide gaps.
A line is a row with its scripts: a smaller row sitting just above or below it, beside its glyphs, is its
superscripts or subscripts (each glyph's `lv`: 1 above, -1 below, 0 on the baseline). Nuclear prescripts (⁴₂He) are
scripts like any other; a row of signs and brackets alone is never a base.
A chunk is a run of a line's glyphs with no gap wider than the document's widest word space and no vertical rule
between them (a tab is a space followed by a jump, so it cuts a chunk too; after a label such as "•", "I" or "1." any
jump beyond a word space does).
"""
import bisect, re, statistics
from common import CONFIG
from converter.symbols import BINARY
from converter.faces import CODE, family
from collections import defaultdict

BASELINE = 0.5        # pt: glyphs whose baselines differ by less than this share a row
WORD_GAP = 0.2        # em: a gap wider than this between glyphs without a space separates words


def axes(g):
    c, s = g["dir"]
    return c * g["x"] + s * g["y"], -s * g["x"] + c * g["y"]      # (along the baseline, across it)


def rows(glyphs):
    """[[glyph, …]] in reading order: rows grouped by direction and baseline, each sorted along its direction"""
    by_dir = defaultdict(list)
    for g in glyphs:
        by_dir[tuple(g["dir"])].append(g)
    out = []
    for d, gs in by_dir.items():                          # (each glyph's axes worked out once; sorted as tuples
        placed = sorted((*reversed(axes(g)), k) for k, g in enumerate(gs))   # with its place: a page's thousands)
        cur, base = [], None
        for across, al, k in placed:
            if cur and abs(across - base) > BASELINE:
                out.append(cur); cur = []
            if not cur:
                base = across
            cur.append((al, len(cur), gs[k]))
        if cur:
            out.append(cur)
    out = _primes([_on_letters([g for _, _, g in sorted(r)]) for r in out])
    out.sort(key=lambda r: (min(g["bb"][1] for g in r), min(g["bb"][0] for g in r)))
    return out


PRIMES = "′″‴"
PRIME_RISE = 0.15     # em: MathType sets a prime this far above its letter's baseline at most (0.06 em)


def _primes(rows):
    """a row of primes alone, a little above another row's baseline and within its glyphs, joins it: MathType raises
    its primes (AH Mathematics 2025 P1 Q2's "f′(x)", the ′ 0.7 pt up: a row of its own, lost from the formula)"""
    lone = [r for r in rows if all(g["c"] in PRIMES for g in r) and r[0]["dir"] == [1.0, 0.0]]
    if not lone:
        return rows
    flat = [r for r in rows if r not in lone and r[0]["dir"] == [1.0, 0.0]]
    out = [r for r in rows if r not in lone]
    for r in lone:
        p = r[0]
        home = next((t for t in flat if 0 < t[0]["y"] - p["y"] <= PRIME_RISE * p["sz"]
                     and min(g["bb"][0] for g in t) < p["bb"][0] < max(g["bb"][2] for g in t) + 1.0), None)
        if home is None:
            out.append(r)
        else:
            home.extend(r)
            home.sort(key=lambda g: g["bb"][0])
    return out


ON_LETTER = 0.5       # pt: a space centred this far inside a letter of its row lies on it


def _on_letters(row):
    """a row without the spaces that lie on its letters (another span's spaces a fraction of a point off the
    baseline, set over a word: old 2008 P1 Q28's "Anyw here – c an be"); a word space lies between them"""
    if not any(g["c"].isspace() for g in row):
        return row
    ink = []                                              # the row's letters, those touching one another as one
    for a, e in sorted(along(g) for g in row if not g["c"].isspace()):
        if ink and a <= ink[-1][1] + 0.3:
            ink[-1][1] = max(ink[-1][1], e)
        else:
            ink.append([a, e])
    starts = [x0 for x0, _ in ink]
    def on(g):                                            # (the ink is in order and apart: only the last run starting
        a, e = along(g)                                   # before the space's middle can hold it)
        c = (a + e) / 2
        k = bisect.bisect_left(starts, c - ON_LETTER) - 1
        return k >= 0 and ink[k][0] + ON_LETTER < c < ink[k][1] - ON_LETTER
    return [g for g in row if not (g["c"].isspace() and on(g))]


def words(row):
    """[[glyph, …]] split at spaces and at gaps wider than WORD_GAP em"""
    out, cur, prev = [], [], None
    for g in row:
        if g["c"].isspace():
            if cur:
                out.append(cur); cur = []
            prev = g
            continue
        if cur and prev is not None and not prev["c"].isspace():
            gap = axes(g)[0] - (axes(prev)[0] + (prev["bb"][2] - prev["bb"][0]))
            if gap > WORD_GAP * g["sz"]:
                out.append(cur); cur = []
        cur.append(g); prev = g
    if cur:
        out.append(cur)
    return out


def text(glyphs):
    return "".join(g["c"] for g in glyphs)


def box(items):
    """the union box of glyphs (their bb) or drawings / pictures (their r)"""
    x0, y0, x1, y1 = zip(*(i["bb"] if "bb" in i else i["r"] for i in items))
    return [min(x0), min(y0), max(x1), max(y1)]


SCRIPT_SIZE = 0.88     # a script is set smaller than this share of its base's size
SUP = (0.12, 0.8)      # a superscript's baseline sits this far above its base's, in base sizes
SUB = (0.04, 0.55)     # a subscript's this far below
NEAR = 0.6             # em: a script starts (or, before its base, ends) within this of a base glyph
TIE = 0.1              # em: two bases whose baselines a script stands this alike from are as near
APART = 3.0            # em: a row splits into segments at gaps wider than this before scripts are attached
WORDS = 3              # words: a segment of this many is text, never a script (it joins a line on its level)


def along(g):
    """(start, end) of a glyph along its line (a level glyph's at once: called a million times a run)"""
    d = g["dir"]
    if d[1] == 0.0 and d[0] == 1.0 and "adv" not in g:
        b = g["bb"]
        return g["x"], g["x"] + (b[2] - b[0])
    a = axes(g)[0]
    return a, a + advance(g)


def advance(g):
    """a glyph's advance along its line. A rotated glyph's box is the upright box around it: a box w x h turned by the
    angle is w|cos| + h|sin| wide and w|sin| + h|cos| tall, which gives w back (unless it is turned near 45°)"""
    if "adv" in g:
        return g["adv"]
    c, s = abs(g["dir"][0]), abs(g["dir"][1])
    b = g["bb"]
    bw, bh = b[2] - b[0], b[3] - b[1]
    if s < 0.01:
        return bw
    if c < 0.01:
        return bh
    if abs(c * c - s * s) > 0.2:
        return max((bw * c - bh * s) / (c * c - s * s), 0.0)
    return c * bw + s * bh


def baseline(row):
    return statistics.median(axes(g)[1] for g in row)


def _size(row):
    return statistics.median(g["sz"] for g in row if not g["c"].isspace()) if any(not g["c"].isspace() for g in row) \
        else row[0]["sz"]


def _apart(row):
    """a row split at gaps wider than APART em"""
    out, cur, end = [], [], None
    for g in row:
        a, e = along(g)
        if cur and a - end > APART * g["sz"]:
            out.append(cur); cur = []
        cur.append(g); end = e if len(cur) == 1 else max(end, e)
    if cur:
        out.append(cur)
    return out


def _between_bases(segs):
    """a row's segment of scripts split where a letter or digit it could be a script of (larger, its baseline a
    script's rise or drop away) stands between two of its glyphs: scripts either side of a base are two (a mark's "•¹"
    and the "²" of "ar²" after it, on one baseline: 2024 AH Mathematics scheme Q3), each to find its own base"""
    big = sorted((g for sg in segs for g in sg if g["c"].isalnum()), key=lambda g: along(g)[0])
    starts = [along(g)[0] for g in big]
    out = []
    for sg in segs:
        sz, cut = max(g["sz"] for g in sg), [0]
        y, d = baseline(sg), tuple(sg[0]["dir"])
        scripted = lambda h: SUP[0] * h["sz"] <= axes(h)[1] - y <= SUP[1] * h["sz"] or \
            SUB[0] * h["sz"] <= y - axes(h)[1] <= SUB[1] * h["sz"]
        for k in range(1, len(sg)):
            a1, b0 = along(sg[k - 1])[1], along(sg[k])[0]
            if b0 - a1 >= 0.3 * sz and any(SCRIPT_SIZE * h["sz"] > sz and tuple(h["dir"]) == d and along(h)[1] <= b0 + 0.5
                                           and scripted(h)
                                           for h in big[bisect.bisect_left(starts, a1 - 0.5):bisect.bisect_left(starts, b0)]):
                cut.append(k)
        out += [sg[a:b] for a, b in zip(cut, cut[1:] + [len(sg)])]
    return out


def lines(glyphs):
    """[[glyph, …]] in reading order: rows with their scripts attached, each glyph a copy carrying `lv`"""
    segs = _between_bases([[{**g, "lv": 0} for g in seg] for r in rows(glyphs) for seg in _apart(r)])
    segs = _raised_points(segs)
    segs = _loose_brackets(segs)
    segs = _loose_operators(segs)
    info = [(baseline(sg), _size(sg), along(sg[0])[0], max(along(g)[1] for g in sg), tuple(sg[0]["dir"])) for sg in segs]
    base_ok = [any(g["c"].isalnum() for g in sg) for sg in segs]
    worded = [len(text(sg).split()) >= WORDS for sg in segs]
    home = {}
    for i, (b, sz, a0, a1, d) in enumerate(info):
        best = None
        for j, (bb, bsz, b0, b1, bd) in enumerate(info):
            if j == i or bd != d or not base_ok[j] or sz > SCRIPT_SIZE * bsz:
                continue
            up = bb - b
            lv = 1 if SUP[0] * bsz <= up <= SUP[1] * bsz else -1 if SUB[0] * bsz <= -up <= SUB[1] * bsz else 0
            if not lv or a0 > b1 + NEAR * bsz or a1 < b0 - NEAR * bsz:
                continue
            touching = [h for h in segs[j] if not h["c"].isspace() and (abs(a0 - along(h)[1]) <= NEAR * bsz
                        or abs(a1 - along(h)[0]) <= NEAR * bsz or (a0 < along(h)[1] and a1 > along(h)[0]))]
            if not touching:
                continue                                  # a script touches a base glyph (after it, before it, over it)
            gap = lambda h: max(0.0, a0 - along(h)[1], along(h)[0] - a1)
            if sz > SCRIPT_SIZE * min(touching, key=gap)["sz"]:
                continue                                  # (and is smaller than it: 2007 Q21's ")" set as small as
                                                          # its "(", a little higher, round a slanting arrow)
            near = min(gap(h) for h in touching)           # the nearest in height, or where two are as near (TIE
            tie = abs(abs(up) - abs(best[2])) <= TIE * bsz if best else False   # em), the one it is set against
            if best is None or (abs(up) < abs(best[2]) and not tie) or (tie and near < best[3]):   # ("I₁d₁² = I₂d₂²
                best = (j, lv, up, near)                   # is…": its subscripts under the formula, not the text)
        if best is not None:                              # (words are no one's script: text beside a formula set
            home[i] = (best[0], 0 if worded[i] else best[1], best[2])   # larger and lower, AH Mathematics 2025 scheme
                                                                         # Q14's, is the formula's line, on its level)
    def root(i):
        seen = set()
        while i in home and i not in seen:
            seen.add(i); i = home[i][0]
        return i
    def level(i, r):                                      # the levels summed along its chain of bases (a script
        lv = 0                                            # of a script of a script…)
        while i != r:
            lv += home[i][1]; i = home[i][0]
        return lv
    out = {}
    for i, sg in enumerate(segs):
        r = root(i)
        if r != i:
            lv = level(i, r)
            for g in sg:
                g["lv"] = lv
        out.setdefault(r, []).extend(sg)
    result = [sorted(v, key=lambda g: axes(g)[0]) for v in out.values()]
    result.sort(key=lambda ln: (min(g["bb"][1] for g in ln if g["lv"] == 0) if any(g["lv"] == 0 for g in ln)
                                else min(g["bb"][1] for g in ln), min(g["bb"][0] for g in ln)))
    return result


RAISED = (0.15, 0.4)   # em: a decimal point printed as a full stop raised this far above its digits' baseline


def _raised_points(segs):
    """a full stop set on a raised baseline between two digits of a row is that row's decimal point "·" (the Imprint
    papers raise a full stop instead of using a middle dot); a line's points may share that baseline (old 2007 scheme
    Q23's "0·48 – 0·08"), each taken on its own"""
    for k, sg in enumerate(segs):
        if not sg or any(g["c"] != "." for g in sg):
            continue
        for d in list(sg):
            a0, a1 = along(d)
            for j, other in enumerate(segs):
                if j == k or len(other) < 2 or tuple(other[0]["dir"]) != tuple(d["dir"]) or all(g["c"] == "." for g in other):
                    continue
                up = baseline(other) - axes(d)[1]
                if not RAISED[0] * d["sz"] <= up <= RAISED[1] * d["sz"]:
                    continue
                left = [g for g in other if g["c"].isdigit() and abs(along(g)[1] - a0) <= 0.2 * d["sz"]]
                right = [g for g in other if g["c"].isdigit() and abs(along(g)[0] - a1) <= 0.2 * d["sz"]]
                if left and right:                        # (digits against it, 0.2 em off at most): on the row's
                                                          # baseline from now on (lines() can run again)
                    other.append({**d, "c": "·", "raised": True, "y": round(baseline(other), 2) if d["dir"] == [1.0, 0.0] else d["y"]})
                    other.sort(key=lambda g: axes(g)[0])
                    sg.remove(d)
                    break
    return [sg for sg in segs if sg]


BRACKET_DRIFT = 0.25   # em: a bracket set larger by MathType sits this far off the baseline of what it encloses
                       # (0.2 round a 1.5 em ∫: the 2026 AH scheme's "s = (∫ v.dt)")


def _loose_brackets(segs):
    """brackets alone on a baseline of their own (MathType sets them larger, a little lower) belong to the row they
    stand against"""
    moved = set()                                         # (both brackets of a pair can stand on that baseline)
    for k, sg in enumerate(segs):
        if not sg or any(g["c"] not in "()[]{}" for g in sg):   # (each must stand against the row: a line's
            continue                                              # brackets may share one baseline, four of them)
        def against(b, other):                            # level with the row and within 0.6 em of one of its glyphs
            a0, a1 = along(b)
            return abs(baseline(other) - axes(b)[1]) <= BRACKET_DRIFT * b["sz"] and \
                any(abs(along(g)[0] - a1) <= 0.6 * b["sz"] or abs(along(g)[1] - a0) <= 0.6 * b["sz"] for g in other)
        for j, other in enumerate(segs):
            if j == k or j in moved or tuple(other[0]["dir"]) != tuple(sg[0]["dir"]) or len(other) < 2 \
                    or not all(against(b, other) for b in sg):
                continue
            other.extend({**b, "y": round(baseline(other), 2) if b["dir"] == [1.0, 0.0] else b["y"]} for b in sg)
            other.sort(key=lambda g: axes(g)[0])
            moved.add(k)
            break
    return [sg for k, sg in enumerate(segs) if k not in moved]


BIG_OPS = "∫∑∏∮"
BIG = 1.2              # a big operator is set this much larger than its row or more
DROP = (-0.1, 0.45)    # em of the operator: how far under its row's baseline MathType sets it (centred on the axis)


def _loose_operators(segs):
    """big operators on a baseline of their own, set larger than the row they stand against and lower (MathType's ∫ at
    1.5 em, its baseline 0.24 em under the text's: old 2007 scheme Q1's "∫ds = ∫(u + at)·dt", the modern schemes'
    "s = ∫ v.dt") belong to that row, on its baseline: the one nearest their own, beside a glyph of it. (What else
    shares their baseline stays: another column's "(½)" level with the guidance's ∫.)"""
    def beside(op, g):
        a0, a1 = along(op)
        return abs(along(g)[0] - a1) <= NEAR * op["sz"] or abs(along(g)[1] - a0) <= NEAR * op["sz"]
    def against(op, other):
        drop = axes(op)[1] - baseline(other)
        return op["sz"] >= BIG * _size(other) and DROP[0] * op["sz"] <= drop <= DROP[1] * op["sz"] and \
            any(beside(op, g) for g in other if not g["c"].isspace())
    for k, sg in enumerate(segs):
        for op in [g for g in sg if g["c"] in BIG_OPS]:
            if any(beside(op, g) for g in sg if g["c"] not in BIG_OPS and not g["c"].isspace()):
                continue                                  # (it stands in its own row)
            homes = [other for j, other in enumerate(segs) if j != k and other and tuple(other[0]["dir"]) == tuple(op["dir"])
                     and any(g["c"].isalnum() for g in other) and against(op, other)]
            if not homes:
                continue
            other = min(homes, key=lambda o: abs(axes(op)[1] - baseline(o)))
            other.append({**op, "y": round(baseline(other), 2) if op["dir"] == [1.0, 0.0] else op["y"]})
            other.sort(key=lambda g: axes(g)[0])
            sg.remove(op)
    return [sg for sg in segs if sg]


def line_baseline(line):
    base = [g for g in line if g["lv"] == 0]
    return baseline(base or line)


UNIFORM = 0.06         # em: word spaces this close to each other are one stretched (justified) space
MISSING = 0.2          # em: a justified line's gap with no space glyph in it (the PDF dropped it) may be this much
                       # wider than its spaces (a letter's overhang: "of|an" 0.883 against 0.773)
PROSE_MAX = 2.5        # em: a justified line of words stretches its spaces no wider (labels across a diagram do)
UNIFORM_MAX = 1.0      # em: no justified line stretches its spaces wider than this


def space_gaps(line):
    """the gaps (em) across the line's spaces, from one printed glyph to the next; never a code face's space, as wide
    as its letters (0.6 em: a program's line is no justified line stretched)"""
    out, prev, spaced = [], None, False
    for g in line:
        if g["c"].isspace():
            spaced = prev is not None and family(g["f"]) not in CODE
            continue
        if spaced and prev["lv"] == g["lv"] == 0:
            out.append((along(g)[0] - along(prev)[1]) / g["sz"])
        prev, spaced = g, False
    return out


LABEL = re.compile(r"^([•–\-*·▪]|[IVX]{1,4}|\(?[a-z]\)|\(?[ivx]{1,4}\)|\d{1,2}[.)])$")
OPTION = re.compile(f"^[{CONFIG.get('options', 'ABCDE')}]$")   # an option's letter: a label only before a jump past the line's spaces (an article
OPTION_JUMP = 0.2                 # "A" in a justified line is spaced as its words are): this many em past their median
TAB = (0.15, 4.0)      # em more than a word space after a label: a tab's jump (bullets, numbered items), up to 4 em


def rule_between(vrules, x0, x1, base, size):
    """a vertical rule [x0, y0, x1, y1] stands between x0 and x1 on a line (baseline `base`, glyphs of `size`): its
    middle between them (0.3 pt either way: a diagram's line through a glyph's edge, 2016 P2 Q4's "of travel", is not
    between), and it crosses the line's lower half em"""
    return any(x0 - 0.3 <= (v[0] + v[2]) / 2 <= x1 + 0.3 and v[1] <= base and v[3] >= base - 0.5 * size for v in vrules)


def _tabbed(cur):
    """a tab character (U+0009) printed after the chunk's last glyph: a jump to a tab stop however short (a code
    listing's "Line 24" before its statement, the stop 0.36 em on: N5 Computing Science 2025 Q12)"""
    for h in reversed(cur):
        if not h["c"].isspace():
            return False
        if h["c"] == "\t":
            return True
    return False


def chunks(line, widest, vrules=(), space=None, starts=None, strokes=()):
    """a line cut where its glyphs leave a gap wider than `widest` em (the document's widest word space, measured from
    the end of one printed glyph to the start of the next, so a space followed by a tab's jump cuts too; a printed tab
    character always does) or a vertical
    rule [x0, y0, x1, y1] stands between them. A line whose spaces are all alike (three or more) is justified text
    stretched further than usual, and keeps them up to UNIFORM_MAX em (any width when the line is words). starts, in a
    multiple-choice question's piece only: where the region's lines start (an option's letter followed past a word space
    by text starting where an option's next line does, or by a jump with no space glyph where the line's words have
    theirs, is its own chunk, however a justified line stretches its spaces). strokes: slanted lines (a structural
    formula's bonds, as their boxes) that cut a line as a vertical rule does where one stands in a gap of a third of an
    em or more between its glyphs (Higher Chemistry 2016 Q6's "CH₂" and "CH" either side of a bond)."""
    gaps = space_gaps(line)
    if strokes:                                           # (those crossing the line: a graph page has thousands)
        level = [g for g in line if not g["c"].isspace()]
        ys, big = [g["y"] for g in level] or [0.0], max((g["sz"] for g in level), default=0.0)
        strokes = [v for v in strokes if v[1] <= max(ys) and v[3] >= min(ys) - 0.5 * big - 1.0]
    printed = [g["c"] for g in line if not g["c"].isspace()]
    prose = len(printed) >= 12 and sum(c.isalpha() for c in printed) >= 0.6 * len(printed)
    if len(gaps) >= 3 and max(gaps) - min(gaps) <= UNIFORM and max(gaps) <= UNIFORM_MAX:
        widest = max(widest, max(gaps) + MISSING)
    elif prose and len(gaps) >= 3:                        # a justified line of words is one line however far it is
        med = statistics.median(gaps)                     # stretched, its sentence ends a little wider (a row of
        alike = sum(abs(x - med) <= UNIFORM for x in gaps)   # numbers, a scale's, is not prose)
        if alike >= 0.6 * len(gaps) and max(gaps) <= min(2 * med + UNIFORM, PROSE_MAX):
            widest = max(widest, max(gaps) + MISSING)
    if vrules:                                            # (only rules crossing this line can cut it)
        lo = min(g["y"] - g["sz"] * 0.5 for g in line)
        hi = max(g["y"] for g in line)
        vrules = [v for v in vrules if v[1] <= hi and v[3] >= lo]
    out, cur, end = [], [], None
    for g in line:
        if g["c"].isspace():
            if cur:
                cur.append(g)
            continue
        a, e = along(g)
        if cur and end is not None:
            cut = a - end > widest * g["sz"] or _tabbed(cur)
            last = next((h for h in reversed(cur) if not h["c"].isspace()), None)
            if cut and last is not None and last["c"] in BINARY and a - end <= 1.0 * g["sz"]:
                cut = False                               # (an operator binds what follows it: "… + energy")
            if not cut and space is not None and (space + TAB[0]) * g["sz"] < a - end <= (space + TAB[1]) * g["sz"]:
                t = text([h for h in cur if not h["c"].isspace()])
                if LABEL.match(t) or (OPTION.match(t) and (a - end) / g["sz"] > (statistics.median(gaps) if gaps
                                                                                  else space) + OPTION_JUMP):
                    cut = True                            # a label and a tab: the text after it is its own chunk
                elif starts is not None and OPTION.match(t) and (
                        not cur[-1]["c"].isspace() and sum(h["c"].isspace() for h in line) >= 2
                        or len(cur) <= 2 and any(abs(a - s) <= 0.3 for s in starts)):
                    cut = True                            # (a jump with no space glyph where the line's words have
                                                          # theirs is a tab, however far a justified line's spaces
                                                          # stretch: old Higher Chemistry 2010 Q4's "D the minimum …";
                                                          # or one landing where the option's next line starts: old
                                                          # 2012 Q24's "D Benzene undergoes …")
            if not cut and vrules and g["dir"] == [1.0, 0.0]:
                cut = rule_between(vrules, end, a, g["y"], g["sz"])
            if not cut and strokes and g["dir"] == [1.0, 0.0] and a - end >= 0.33 * g["sz"]:
                cut = rule_between(strokes, end, a, g["y"], g["sz"])
            if cut:
                while cur and cur[-1]["c"].isspace():
                    cur.pop()
                out.append(cur); cur = []
        cur.append(g)
        end = e if end is None or len(cur) == 1 else max(end, e)
    while cur and cur[-1]["c"].isspace():
        cur.pop()
    if cur:
        out.append(cur)
    return out
