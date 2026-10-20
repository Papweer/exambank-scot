"""Formulas: which glyphs and drawings form one (docs/converter.md, "Lines, runs and maths").

Each is held as a placeholder glyph (character U+FFFC, key `maths`) with its printed box, so lines, runs and sections
treat a formula as one wide character; tex.py writes its LaTeX.

  constructs(glyphs, drawings, size) -> [construct]: fraction bars with what sits on and under them, radicals with
      what sits under their vinculum, tall brackets built from pieces with what they enclose
  formulas(glyphs, drawings, body, widest, size) -> (glyphs with each formula replaced by its placeholder, [formula])

A formula is real maths only: glyphs in a maths face (italic, or a face only formulas use), constructs, and variables
(an italic run of the body face that is one letter inside upright text, or a formula of letters and digits joined by
= + − × / ( )). A maths face's upright glyphs make a formula two or more together (MathType's "3.00 × 10⁸"); one
alone (a unit's Ω, a ½) is text. Body-face digits and operators, and Symbol-font
characters, join a formula only between two of its glyphs: "where v = 3·0 m s⁻¹" makes only v maths.
"""
import bisect, json, math, re, statistics
from common import CONFIG, MATHJAX_STYLE, MATHJAX_GLYPHS
from converter import lines
from converter.faces import family, role, formula_face, MATHS, MATHS_ONLY
from converter.geometry import centre_x, joins
from converter.symbols import BINARY

BRACKET = {"⎛": "(", "⎜": "(", "⎝": "(", "⎞": ")", "⎟": ")", "⎠": ")", "⎡": "[", "⎢": "[", "⎣": "[", "⎤": "]",
           "⎥": "]", "⎦": "]", "⎧": "{", "⎨": "{", "⎩": "{", "⎫": "}", "⎬": "}", "⎭": "}", "⎪": None}
PIECES = set(BRACKET)  # a tall bracket's pieces, each with the bracket it builds (a brace's extender ⎪: either side)
TOPS, FEET = set("⎛⎞⎡⎤⎧⎫"), set("⎝⎠⎣⎦⎩⎭")      # the pieces a tall bracket starts and ends with
ARROWS = set("→←↔⇒⇐⇔⎯")
ACCENTS = {"˙": r"\dot", "^": r"\hat", "~": r"\tilde", "→": r"\vec"}   # MathType's accents (MT Extra's "nosp"
                                                                        # glyphs): set over a glyph, not beside it
OPERATORS = set("=+−-×÷/()[]·∙⋅.,:<>≤≥≈±∝→←⇒")
ENDS = set("=<>≤≥≈≠≡∝→←⇒+−-×÷±")   # signs that end a fraction's part where it runs on past its bar (_extent)
FORMULA = re.compile(r"^[\wα-ωΑ-Ω]+([=+−\-×/()]+[\wα-ωΑ-Ω()]*)+$")
BAR_MAX = 1.5          # pt: a fraction bar or vinculum is no thicker
NUM = 1.1              # em: a numerator's baseline sits within this above its bar; a denominator's within 1.5 em under
DEN = 1.5
OVERHANG = 0.25        # em: a fraction's part may stand this far past either end of its bar
LEVEL = 0.6            # pt: a stroke whose ends differ this little in height is level (a bar, a vinculum)
SURD_GAP = 0.4         # em: a √ glyph whose right edge is this close to a bar's start is the bar's radical sign
OVER_SIZE = 0.5        # of the text's size: an overline's glyphs are no smaller (the papers' overlined formulas: 0.72
                       # and up; a dial's 4 pt numbers under its ticks are labels: 2020 P1 Q17)
SURD_WIDE = 1.0        # em of its radicand: a radical sign drawn as line art is no wider (the papers': 0.24-0.76; a
                       # diagram's slanted plate meeting a bar over a label is 2.3: revised 2012 P1 Q23's metal grid)
BAR_LENGTH = (2.0, 250.0)   # pt: a bar is at least this long (shorter: a dot, a tick) and no longer (a rule across
                            # the column)
PLACEHOLDER = "￼"
CASE = 0.85            # of the text's size: a fraction of numbers set no larger is a case fraction (Higher
                       # Chemistry 2015's ½ at 0.82, the other papers' at 0.63)
QUOTES = "“”‘"   # double quotation marks and an opening single one: the text's (a ’ may be a prime)
_STYLE = json.load(open(MATHJAX_STYLE))
SCRIPT = _STYLE["script"]   # MathJax's script share of a formula's size (fitted)
NUMBER = _STYLE["number"]   # the papers' numbers are set at this share of the maths size (MathType: 11 pt in 12 pt);
                            # a formula whose numbers are nearer its letters' size carries "num": 1.0 (most schemes')
SCRIPT_KEEP = 0.015         # a formula whose scripts differ from SCRIPT by this much carries its own share (`ss`)
FULL = 0.85                 # of a fraction's or root's largest glyph: its glyphs this big are full size (not scripts)
LINKED = 0.75               # em: a fraction part's row this far from the last row joined or less is the part's
                            # (with no bar between: a line of working over a numerator stands 0.86 em up and more)
HEADS = set("→←↔⇒⇐⇔")       # an arrow's head (with the extenders "⎯" set against it: a long one, tex.py's
                            # \longrightarrow)
_ARROWS = json.load(open(MATHJAX_GLYPHS))["arrows"]
ARROW = _ARROWS[str(ord("→"))][2]          # em: MathJax's arrow (Symbol's, as the papers print it) and a long one's
LONG_ARROW = _ARROWS[str(ord("⟶"))][2]
ARROW_KEEP = 0.05           # em: a formula whose arrows were printed this much longer or shorter keeps their length


def segments(d):
    """a horizontal rule's drawing split into its separate segments (Word draws the bars of two fractions side by
    side as one drawing): one copy of the drawing per run of touching segments"""
    if d["k"] != "h":
        return [d]
    segs = sorted((min(it[1], it[3]), max(it[1], it[3]), (it[2] + it[4]) / 2) for it in d["items"]
                  if it[0] == "l" and abs(it[2] - it[4]) < LEVEL)
    if len(segs) < 2:
        return [d]
    runs = []
    for a, b, y in segs:
        if runs and a <= runs[-1][1] + 0.5:                   # (touching: half a point apart at most)
            runs[-1][1] = max(runs[-1][1], b)
        else:
            runs.append([a, b, y])
    if len(runs) < 2:
        return [d]
    return [{**d, "r": [a, d["r"][1], b, d["r"][3]]} for a, b, y in runs]


def _bars(drawings):
    """the rules that may be a fraction's bar or a root's vinculum: level, thin, solid (a dashed one is a diagram's:
    N5 2025 P2 Q14's layer lines between its labels "pipe being investigated" and "earth layer"); a rule drawn in steps
    one bar (stepped: its index the first piece's, every piece in its "steps")"""
    return [(ids[0], {**s, "steps": ids}) if len(ids) > 1 else (ids[0], s)
            for ids, s in stepped([(i, s) for i, d in drawings if not d.get("dash") for s in segments(d)
                                   if s["k"] == "h" and s["r"][3] - s["r"][1] <= BAR_MAX])
            if BAR_LENGTH[0] <= s["r"][2] - s["r"][0] <= BAR_LENGTH[1]]


STEP = 1.5             # pt: rules end to end with their heights this close are one rule drawn in steps
RISE = 0.3             # pt: ... when they stand at two heights this far apart (the papers' steps: 0.9-1.0 pt)


def stepped(rules):
    """rules drawn in steps, end to end at heights within STEP, as one each: an underline stepping down under a
    subscript (revised Higher 2013 scheme Q30's "V₂ – V₁"), Word's fraction bar under "R_f" (old Higher 2013 scheme
    Q24's R_f/R_i), judged whole -> [(indices, rule)]; rules: [(index, drawing)]. A rule steps between two heights,
    a piece of it as long as a bar: rules end to end at one height are a rule drawn in pieces, each judged alone
    (graph paper's lines drawn a square at a time: Higher 2023 P2 Q9's 34,451), and short strokes climbing through
    many heights a graph's curve"""
    chains, ends = [], {}                  # ends: the chains by their last piece's end, in half points and steps (a
    for n, (i, d) in enumerate(sorted(rules, key=lambda t: t[1]["r"][0])):   # rule's chain ends in the nine round its
        x0, y0, x1, y1 = d["r"]                                              # start)
        m = (y0 + y1) / 2
        kx, ky = math.floor(2 * x0), math.floor(m / STEP)
        ch = None
        for a in (kx - 1, kx, kx + 1):
            for b in (ky - 1, ky, ky + 1):
                for c in ends.get((a, b), ()):
                    _, _, _, cm, cx1 = c[-1]
                    if abs(x0 - cx1) <= 0.5 and abs(m - cm) < STEP and x1 > cx1 and (ch is None or c[0][0] < ch[0][0]):
                        ch = c                                               # (the first begun)
        if ch is None:
            ch = []
            chains.append(ch)
        else:
            k = (math.floor(2 * ch[-1][4]), math.floor(ch[-1][3] / STEP))
            ends[k] = [c for c in ends[k] if c is not ch]
        ch.append((n, i, d, m, x1))
        ends.setdefault((math.floor(2 * x1), ky), []).append(ch)
    out = []
    for ch in chains:
        heights = sorted(p[3] for p in ch)
        levels = 1 + sum(b - a >= RISE for a, b in zip(heights, heights[1:]))
        if levels != 2 or max(p[2]["r"][2] - p[2]["r"][0] for p in ch) < BAR_LENGTH[0]:
            out.extend(([p[1]], p[2]) for p in ch)
            continue
        rs = [p[2]["r"] for p in ch]
        out.append(([p[1] for p in ch], {**ch[0][2], "r": [rs[0][0], min(r[1] for r in rs), rs[-1][2], max(r[3] for r in rs)],
                                         "items": [it for p in ch for it in p[2].get("items", [])]}))
    return out


class _Near:
    """a region's glyphs by height, for the few a drawing or a bar can reach: a page of thousands of strokes (a graph's
    grid drawn a square at a time) asks for each its own, not every glyph each time. Each answer is a superset, in the
    glyphs' order, for the caller's own test"""

    def __init__(self, glyphs):
        self.glyphs = glyphs
        by_top = sorted(range(len(glyphs)), key=lambda k: glyphs[k]["bb"][1])
        self._tops, self._by_top = [glyphs[k]["bb"][1] for k in by_top], by_top
        by_base = sorted(range(len(glyphs)), key=lambda k: glyphs[k]["y"])
        self._bases, self._by_base = [glyphs[k]["y"] for k in by_base], by_base
        self.tall = max((g["bb"][3] - g["bb"][1] for g in glyphs), default=0.0)
        self.big = max((g["sz"] for g in glyphs), default=0.0)
        self.small = min((g["sz"] for g in glyphs), default=0.0)

    def boxes_in(self, y0, y1):
        """the glyphs whose boxes can reach into the band y0..y1"""
        lo, hi = bisect.bisect_left(self._tops, y0 - self.tall - 1.0), bisect.bisect_right(self._tops, y1 + 1.0)
        return [self.glyphs[k] for k in sorted(self._by_top[lo:hi])]

    def baselines_in(self, y0, y1):
        """the glyphs whose baselines lie in y0..y1"""
        lo, hi = bisect.bisect_left(self._bases, y0), bisect.bisect_right(self._bases, y1)
        return [self.glyphs[k] for k in sorted(self._by_base[lo:hi])]


def constructs(glyphs, drawings, size):
    """[{"glyphs": [glyph], "drawings": [index], "box": [x0, y0, x1, y1], "axis": y}] (glyphs and drawings unrowed):
    what stands on and under bars, roots drawn as one shape, tall brackets, arrows over glyphs; overlapping ones
    merged"""
    horiz = [g for g in glyphs if g["dir"] == [1.0, 0.0] and not g["c"].isspace()]
    bars = _bars(drawings)
    return _merge(_on_bars(horiz, drawings, bars, size) + _drawn_roots(horiz, drawings) + _tall_brackets(horiz, drawings)
                  + _tall_integrals(horiz, bars) + _outlined(drawings, size, horiz)
                  + [{"glyphs": run + over, "drawings": [], "axis": None} for run, over in over_arrows(horiz)]
                  + _limited(horiz, bars) + _labelled_arrows(horiz), drawings, size)


ARROW_HEADS = "→←⟶⟵"
ARROW_LABEL = 1.5      # em of its arrow: a label's baseline is no further over the arrow's (or under it)
TEXT_APART = 0.8       # em of its arrow: a row nearer it than this is no line of text (a line's baseline is 1.2 em
                       # from the next): what stands over the arrow on it is a label, whatever else is on the row (a
                       # nuclide's mass numbers on its labels' baseline: Higher 2016 P1 Q10)


def _labelled_arrows(horiz):
    """an arrow (its head with the extenders "⎯" set against it) with a label set over or under it within its length
    (a decay's "→" with its α over it: Higher 2022 P1 Q13; a reaction's conditions): one construct, so that a label on
    a line of its own stays in its arrow's formula (tex.py writes \\xrightarrow)"""
    arrows, vectors = [], {id(r) for run, _ in over_arrows(horiz) for r in run}
    for h in horiz:
        if h["c"] not in ARROW_HEADS or id(h) in vectors:   # (a vector's arrow is over its letters, never labelled)
            continue
        run, grown = [h], True
        while grown:                                      # (the shaft's pieces end to end on its baseline)
            grown = False
            for e in horiz:
                if e["c"] == EXTENDER and abs(e["y"] - h["y"]) < 0.5 and not any(e is r for r in run) \
                        and any(e["bb"][0] <= r["bb"][2] + 0.3 * h["sz"] and r["bb"][0] <= e["bb"][2] + 0.3 * h["sz"] for r in run):
                    run.append(e)
                    grown = True
        arrows.append((h, run, min(g["bb"][0] for g in run) - 0.1 * h["sz"], max(g["bb"][2] for g in run) + 0.1 * h["sz"]))
    def scripted(g):                                      # set against a letter or digit at a script's rise or drop
        return any(b["c"].isalnum() and lines.SCRIPT_SIZE * b["sz"] > g["sz"]
                   and -0.5 <= g["bb"][0] - b["bb"][2] <= lines.NEAR * b["sz"]
                   and (lines.SUP[0] * b["sz"] <= b["y"] - g["y"] <= lines.SUP[1] * b["sz"]
                        or lines.SUB[0] * b["sz"] <= g["y"] - b["y"] <= lines.SUB[1] * b["sz"]) for b in horiz)
    out = []
    for h, run, x0, x1 in arrows:
        sz = h["sz"]
        spans = [(a0 - sz, a1 + sz) for k, _, a0, a1 in arrows if abs(k["y"] - h["y"]) < 0.5]   # (its line's arrows)
        label = []
        for side in (-1, 1):                              # the nearest row over it, and under it, within its length
            near = [g for g in horiz if not any(g is r for r in run) and not g["c"].isspace() and x0 <= centre_x(g) <= x1
                    and 0.3 * sz < side * (g["y"] - h["y"]) < ARROW_LABEL * sz]
            if not near:
                continue
            y = min(near, key=lambda g: abs(g["y"] - h["y"]))["y"]
            row = [g for g in horiz if not g["c"].isspace() and abs(g["y"] - y) < 0.5]
            if any(scripted(g) for g in row):             # (another formula's scripts, never a label: the exponent of
                continue                                  # the "e" under an arrow of the line above, 2024 AH scheme Q15)
            if abs(y - h["y"]) < TEXT_APART * sz or all(any(a <= centre_x(g) <= b for a, b in spans) for g in row):
                label += [g for g in near if abs(g["y"] - y) < 0.5]   # (further, labels stand alone over their
        if label:                                                     # arrows: a line of text runs on past them)
            out.append({"glyphs": run + label, "drawings": [], "axis": None})
    return out


LIMIT_REACH = 0.3      # em of its line: a big operator's limit stands against its top or foot, within this (MathType's
                       # within a point: the next line's "1/8" an em under the ∫ is no limit, 2016 AH Mathematics Q9)


def limits_of(op, glyphs, bars):
    """what is set over (side -1) and under (+1) a big operator, centred on it, within LIMIT_REACH: its limits ->
    {side: (glyphs, bars)} (bars: [(index, drawing)]). Centred: over its own width (limits set beside it, at its
    top and foot, are its scripts: old AH Mathematics 2014 Q15's "∫^{π/2}", its π/2 across the ∫'s top). A limit is
    the row nearest it and, where a bar stands against that row's far side, the bar and the row beyond (a fraction):
    what lies further is another line's (2024 AH scheme Q8's next ∫, its π/8 under this one's 0)"""
    em = op["sz"] / 1.5                                   # (its line's size: MathType sets ∑ and ∫ at 1.5 em)
    x0, y0, x1, y1 = op["bb"]
    mid = lambda b: x0 - 0.1 * em <= (b[0] + b[2]) / 2 <= x1 + 0.1 * em
    out = {}
    for side in (-1, 1):
        gs = [g for g in glyphs if g is not op and mid(g["bb"]) and side * ((g["bb"][1] + g["bb"][3]) / 2 - (y1 if side > 0 else y0)) > 0]
        reach = [g for g in gs if (g["bb"][1] - y1 if side > 0 else y0 - g["bb"][3]) <= LIMIT_REACH * em]
        out[side] = ([], [])
        if not reach:
            continue
        row = lambda first: [g for g in gs if abs(g["y"] - first["y"]) <= 0.3 * em]
        first = row(min(reach, key=lambda g: side * g["y"]))   # (the nearest: under it the highest, over it the lowest)
        edge = max(g["bb"][3] for g in first) if side > 0 else min(g["bb"][1] for g in first)
        bar = [(i, d) for i, d in bars if mid(d["r"]) and abs((d["r"][1] + d["r"][3]) / 2 - edge) <= 0.3 * em][:1]
        second = []
        if bar:                                           # (beyond a bar against it: the fraction's other part)
            y = (bar[0][1]["r"][1] + bar[0][1]["r"][3]) / 2
            beyond = [g for g in gs if not any(g is f for f in first)
                      and -0.2 * em <= (g["bb"][1] - y if side > 0 else y - g["bb"][3]) <= 0.5 * em]
            second = row(min(beyond, key=lambda g: side * g["y"])) if beyond else []
        out[side] = (first + second, bar)
    return out


def _limited(horiz, bars):
    """a big operator (∫ ∑ ∏ ∮) with limits set over or under it, smaller than its line (a fraction: 2018 AH paper Q8's
    "∫ from π/6 to π/2"; glyphs: 2017 AH paper Q10's ∑ from r = 1 to n): one construct with its limits, which stand on
    lines of their own and would be formulas of their own; bars: _bars'"""
    out = []
    for op in horiz:
        if op["c"] in lines.BIG_OPS:
            lim = limits_of(op, horiz, bars)
            em = op["sz"] / 1.5                          # (its line's size: limits_of)
            small = all(g["sz"] < FULL * em for side in lim for g in lim[side][0])
            if any(lim[side][1] for side in lim) or small and any(lim[side][0] for side in lim):
                out.append({"glyphs": [op] + [g for side in lim for g in lim[side][0]],
                            "drawings": sorted(i for side in lim for i, _ in lim[side][1]), "axis": None})
    return out


EXTENDER = "⎯"                                      # an arrow's extender
OVER_HEADS = {"→": r"\overrightarrow", "←": r"\overleftarrow", "↔": r"\overleftrightarrow"}


def _mathtype_face(g):
    """set in MathType's own fonts (MT Extra, or the anonymous subsets of its exports: "CIDFont+F2")"""
    return family(g["f"]) in ("mt-extra", "mathtype")


def over_arrows(glyphs):
    """arrows set over several glyphs (a vector, AB→), less than an em and a fifth over what they span: MathType's,
    MT Extra's extenders and its head end to end on a baseline of their own (AH Mathematics 2024 P2 Q14), or one arrow
    scaled to the two or three letters under it (old AH Mathematics 2008 Q14's AC→) -> [(the arrow's pieces, the
    glyphs under it)]"""
    out = []
    for h in glyphs:
        if h["c"] not in OVER_HEADS:
            continue
        if not _mathtype_face(h):                         # (one arrow as wide as the letters under it)
            x0, x1 = h["bb"][0], h["bb"][2]
            over = [g for g in glyphs if g is not h and x0 - 0.5 <= centre_x(g) <= x1 + 0.5 and 0 < g["y"] - h["y"] < 1.2 * g["sz"]]
            if 2 <= len(over) <= 3 and all(g["c"].isalpha() and g.get("i") and family(g["f"]) in MATHS for g in over) \
                    and abs(min(g["bb"][0] for g in over) - x0) <= 0.3 * h["sz"] and abs(max(g["bb"][2] for g in over) - x1) <= 0.3 * h["sz"]:
                out.append(([h], over))                   # (a vector's letters are italic in a maths face: the next
                                                          # line's "we" under an arrow in text is no vector)
            continue
        run, grown = [h], True
        while grown:
            grown = False
            for e in glyphs:
                if e["c"] == EXTENDER and _mathtype_face(e) and abs(e["y"] - h["y"]) < 0.5 and not any(e is r for r in run) \
                        and any(e["bb"][0] <= r["bb"][2] + 0.3 * h["sz"] and r["bb"][0] <= e["bb"][2] + 0.3 * h["sz"] for r in run):
                    run.append(e)
                    grown = True
        x0, x1 = min(g["bb"][0] for g in run), max(g["bb"][2] for g in run)
        over = [g for g in glyphs if not any(g is r for r in run) and x0 - 0.5 <= centre_x(g) <= x1 + 0.5
                and 0 < g["y"] - h["y"] < 1.2 * g["sz"]]
        if len(run) > 1 and over:
            out.append((sorted(run, key=lambda g: g["bb"][0]), over))
    return out


def glyphlike(d, size):
    """a character drawn as a filled outline: a filled shape no bigger than a character, with curves or a few corners
    (a digit, a letter, a sign; never a rectangle or a stroke)"""
    r, items = d["r"], d.get("items", [])
    return d["k"] == "shape" and bool(d.get("fill")) and not d.get("stroke") and r[3] - r[1] <= 1.4 * size \
        and r[2] - r[0] <= 1.4 * size and (r[3] - r[1]) * (r[2] - r[0]) > 0 and not all(it[0] == "re" for it in items) \
        and len(items) >= 3


OUTLINE_DETAIL = 10    # path segments a shape, on average: a font's outlines are detailed (14-53 in the 2018 and 2019
                       # papers), a diagram's parts beside a label are not (4-7: a trolley's wheels, a satellite, a dot)


def _outlined(drawings, size, horiz=()):
    """formulas whose characters are all drawn as outlines inside a line of text (AH Mathematics 2018 and 2019: the
    papers' MathType set as paths, no text: "Differentiate f(x) = x⁶ cot 5x."): three filled character shapes or more,
    within half an em of one another (short rules, its "=" and "−", linking them), half an em tall or more, a curve
    among them,
    with a word of the text on their line within an em and a half before or after them (a diagram's arrowheads and
    dots stand apart from any line), all of one colour, detailed (OUTLINE_DETAIL), no text among them, and the rules
    among them (fraction bars): one construct each, marked, for the model to read (tex.py reads no outline)"""
    shapes = [(i, d) for i, d in drawings if glyphlike(d, size)]
    text = [g for g in horiz if g["c"].isalnum() or g["c"] in ".,:;"]
    if len(shapes) < 3 or not text:
        return []
    first_link = len(shapes)                               # (MathType's "=" and "−" are short rules: they link the
    shapes += [(i, d) for i, d in drawings if d["k"] == "h" and d["r"][2] - d["r"][0] <= size   # shapes either side,
               and d["r"][3] - d["r"][1] <= 0.25 * size]                                        # counted as none)
    cell = max(size, 1.0)                                  # (a grid of an em: only near shapes are looked at)
    grid = {}
    for k, (_, d) in enumerate(shapes):
        r = d["r"]
        for gx in range(int(r[0] // cell), int(r[2] // cell) + 1):
            for gy in range(int(r[1] // cell), int(r[3] // cell) + 1):
                grid.setdefault((gx, gy), set()).add(k)

    def near(r, dx, dy):
        """the shapes not yet taken within dx across and dy down of the box r"""
        out = set()
        for gx in range(int((r[0] - dx) // cell), int((r[2] + dx) // cell) + 1):
            for gy in range(int((r[1] - dy) // cell), int((r[3] + dy) // cell) + 1):
                out |= grid.get((gx, gy), set())
        return [k for k in out if r[0] - dx < shapes[k][1]["r"][2] and shapes[k][1]["r"][0] < r[2] + dx
                and r[1] - dy < shapes[k][1]["r"][3] and shapes[k][1]["r"][1] < r[3] + dy]

    def take(k, back=False):
        r = shapes[k][1]["r"]
        for gx in range(int(r[0] // cell), int(r[2] // cell) + 1):
            for gy in range(int(r[1] // cell), int(r[3] // cell) + 1):
                (grid[(gx, gy)].add if back else grid[(gx, gy)].discard)(k)

    found = []                                             # [(shape keys, box)] of the formulas taken
    anchors = [([g["bb"][0], g["y"] - 0.5 * size, g["bb"][2], g["y"]], 3) for g in text]
    while anchors:                                         # (grown from the shapes beside a word, then beside a
        a, least = anchors.pop(0)                          # formula taken: its other half, "(2x² −" before "d/x³)⁷"
        for seed in near(a, 1.5 * size, 0):                # past a minus drawn as a rule: 2019 Q9; a diagram's
            if seed not in grid.get((int(shapes[seed][1]["r"][0] // cell), int(shapes[seed][1]["r"][1] // cell)), ()):
                continue                                   # thousands of shapes away from any text are never looked
            ks, todo = [], [seed]                          # at; a cluster of more than a line's 60 is a picture's,
            take(seed)                                     # given up)
            while todo and len(ks) <= 60:
                k = todo.pop()
                ks.append(k)
                for n in near(shapes[k][1]["r"], 0.5 * size, 0.5 * size):
                    take(n)
                    todo.append(n)
            if len(ks) > 60:
                continue                                   # (a picture's: its shapes stay taken)
            r = [min(shapes[k][1]["r"][0] for k in ks), min(shapes[k][1]["r"][1] for k in ks),
                 max(shapes[k][1]["r"][2] for k in ks), max(shapes[k][1]["r"][3] for k in ks)]
            ds = [shapes[k][1] for k in ks if k < first_link]
            if len(ds) < least or r[3] - r[1] < (0.5 * size if least > 1 else 0) or not any(it[0] == "c" for d in ds for it in d["items"]) \
                    or len({d["fill"] for d in ds}) > 1 or sum(len(d["items"]) for d in ds) < OUTLINE_DETAIL * len(ds) \
                    or any(r[0] < centre_x(h) < r[2] and r[1] < (h["bb"][1] + h["bb"][3]) / 2 < r[3] for h in horiz):
                for k in ks:    # (a drawing's shading has several colours, its parts a few strokes each; a formula of
                    take(k, back=True)   # text with a drawn root sign or arrow, old AH Mathematics' schemes, holds
                continue                 # text: an outlined one holds none; its shapes are there for a formula
                                         # found later to take: 2019 Q5's "+ 7)" two shapes beside "and")
            found.append((ks, r))
            anchors.append((r, 1))                         # (a piece beside a formula taken is its, however small: the
                                                           # "x" of 2019 Q5's "x = ln(2t + 7)")
    groups = []                                            # (the halves of one formula, an em and a half apart on one
    for ks, r in found:                                    # line: one formula)
        g = next((g for g in groups if g[1][0] - 1.5 * size < r[2] and r[0] < g[1][2] + 1.5 * size
                  and g[1][1] < r[3] and r[1] < g[1][3]), None)
        if g:
            g[0].extend(ks)
            g[1][:] = [min(g[1][0], r[0]), min(g[1][1], r[1]), max(g[1][2], r[2]), max(g[1][3], r[3])]
        else:
            groups.append((list(ks), list(r)))
    out = []
    for ks, r in groups:                                   # (with the rules among them: fraction bars, a minus, a
        rules = [i for i, d in drawings if d["k"] in ("h", "v") and r[0] - 1 <= d["r"][0] and d["r"][2] <= r[2] + 1   # tall
                 and r[1] - 1 <= d["r"][1] and d["r"][3] <= r[3] + 1]                                                # bracket's middle)
        out.append({"glyphs": [], "drawings": sorted([shapes[k][0] for k in ks] + rules), "axis": (r[1] + r[3]) / 2, "outline": True})
    return out


INTEGRAL_PIECES = "⌠⎮⌡"   # a tall integral's top, extension and foot (MathType sets them on their own baselines)


def _tall_integrals(horiz, bars):
    """a tall integral drawn in pieces stacked at one x, ⌠ over ⎮ over ⌡ (AH Mathematics 2019, 2022 and 2025
    schemes): one construct with its limits (as _limited's: 2016 AH scheme Q13's 3 and 4 against its foot and top),
    so that its pieces stay in its formula (tex.py reads them as one ∫); bars: _bars'"""
    out = []
    for g in sorted((g for g in horiz if g["c"] == "⌠"), key=lambda g: g["bb"][1]):
        st, grown = [g], True
        while grown:
            grown = False
            for h in horiz:
                if h["c"] in INTEGRAL_PIECES[1:] and h not in st and abs(h["bb"][0] - g["bb"][0]) < 1.5 \
                        and st[-1]["c"] != "⌡" and -0.6 * h["sz"] < h["bb"][1] - st[-1]["bb"][3] < 0.5 * h["sz"]:
                    st.append(h); grown = True
                    break
        if len(st) > 1:
            op = {"c": "∫", "sz": 1.5 * g["sz"], "y": st[-1]["y"],     # (as one ∫ at MathType's 1.5 em: limits_of)
                  "bb": [min(h["bb"][0] for h in st), st[0]["bb"][1], max(h["bb"][2] for h in st), st[-1]["bb"][3]]}
            lim = limits_of(op, horiz, bars)
            if not any(lim[side][1] for side in lim) and any(h["sz"] >= FULL * g["sz"] for side in lim for h in lim[side][0]):
                lim = {}                                  # (a line's text over it is no limit)
            out.append({"glyphs": st + [h for side in lim for h in lim[side][0]],
                        "drawings": sorted(i for side in lim for i, _ in lim[side][1]),
                        "axis": (st[0]["bb"][1] + st[-1]["bb"][3]) / 2})
    return out


def _on_bars(horiz, drawings, bars, size):
    """each bar's construct, narrowest first: a root whose sign is drawn as line art, an overline, a fraction, or a
    √ glyph with its vinculum"""
    out, marks, near = [], _marks(horiz), _Near(horiz)
    reach = max(near.big, size)                            # (what a bar can hold: NUM and 1.2 em over it, DEN under)
    surds = [g for g in horiz if g["c"] == "√"]
    shapes = _by_right(drawings)
    for i, d in sorted(bars, key=lambda t: t[1]["r"][2] - t[1]["r"][0]):
        x0, y, x1 = d["r"][0], (d["r"][1] + d["r"][3]) / 2, d["r"][2]
        inside = [g for g in near.baselines_in(y - 1.25 * reach, y + DEN * reach + 0.1)
                  if x0 - 0.5 <= centre_x(g) <= x1 + 0.5 and id(g) not in marks]
        em = max([size] + [g["sz"] for g in inside if g["c"].isalnum() and abs(g["y"] - y) <= NUM * reach])   # (its
        # parts' size, not the text's: MathType's 12 pt in an 11 pt scheme, 2017 AH Q3's e^{x²−1} 1.1 em over its bar)
        above = [g for g in inside if 0 < y - g["y"] <= NUM * max(g["sz"], em)    # (its box may reach a font's
                 and (g["bb"][3] <= y + 1.0 or y - g["y"] > 0.05 * g["sz"]              # descent under the bar, old AH
                      and g["bb"][3] <= y + 0.25 * g["sz"])]       # Mathematics 2015 Q1's "2/x", old 2011 scheme Q2's
                                                                   # ½ set tight on its 4 pt bar, where its baseline is
                                                                   # clear of it: a graph's line through a label's "1",
                                                                   # Higher 2024 Q14's, is no bar)
        below = _first_line([g for g in inside if 0 < g["y"] - y <= DEN * max(g["sz"], size)    # (its box may reach a
                             and g["bb"][1] >= y - max(1.0, 0.3 * g["sz"])])   # font's ascent over the bar: old AH 2011
                                                                               # scheme Q2's ½, a 4 pt bar at 7 pt)
        before = surd_before(surds, x0, y)
        drawn = drawn_surd(drawings, d, shapes)
        if below and drawn and any(g["c"].isalnum() for g in below) \
                and x0 - min(dict(drawings)[j]["r"][0] for j in drawn) <= SURD_WIDE * max(g["sz"] for g in below):
            out.append({"glyphs": below, "drawings": [i] + drawn, "axis": None})   # a radical sign drawn as line art
            continue                                                           # (what is above it is another's)
        under = overlined(inside, x0, x1, y, size)
        over_it = [g for g in inside if 0 < y - g["y"] <= 1.2 * max(g["sz"], size)]   # (an overline has nothing on it;
        if under and over_it:                             # a line above running on past it stands on nothing of its:
            rows = {}                                     # N5 2018 scheme Q2's "s = v̄t" under the working's last line;
            for g in over_it:                             # what sits on it, an underlined word, always does)
                rows.setdefault(round(g["y"], 1), []).append(g)
            pad = max(1.0, OVERHANG * size)
            over_it = [g for row in rows.values() for g in row          # (on it: an underlined word; just over it,
                       if y - g["y"] <= 0.35 * g["sz"] or y - g["bb"][3] <= 0.5 * g["sz"]   # its own row: a numerator;
                       and (lambda e: x0 - pad <= e[0] and e[1] <= x1 + pad)(_extent(row, horiz, marks))]   # N5 2023
                                                          # scheme Q1's v̄ under another line's v̄ is neither)
        runs_on = lambda: any(j != i and e["k"] == "h" and abs((e["r"][1] + e["r"][3]) / 2 - y) < 0.5   # (nor runs on
                              and (abs(e["r"][2] - x0) < 1.0 or abs(e["r"][0] - x1) < 1.0) for j, e in drawings)   # into
        if under and not over_it and not before and not runs_on():   # another rule: graph paper's lines, drawn a
                                                                     # square at a time over a label)
            out.append({"glyphs": under, "drawings": [i], "axis": None, "segs": {i: d["r"]}})     # an overline (v̄)
            continue
        over = max(1.0, OVERHANG * size)                  # (a part typed with spaces may stand a little past its
                                                          # bar: old 2007 scheme Q10's "λℓ" over "2d")
        if above:                                         # a line of text over the numerator, running on past the
            rows = {}                                     # bar, is no numerator (a fraction set in a paragraph, its
            for g in above:                               # line above within reach: revised AH 2014 Q3's "1/6" under
                rows.setdefault(round(g["y"], 1), []).append(g)   # "…of a planet"); its own line, nearest the bar, is
            scripts = lambda row: all(any(h["sz"] * 0.8 > g["sz"] and h["bb"][2] - 0.2 * h["sz"] <= g["bb"][0]
                                          <= h["bb"][2] + 0.3 * h["sz"] for h in above) for g in row)
            own = max((y_ for y_, row in rows.items() if not scripts(row)), default=max(rows))   # kept, whatever runs
                                                                  # on from it (the nearest row not set as scripts
                                                                  # after others: "V₂ – V₁"'s line, not its "₂ ₁")
            if len(rows) > 1:
                within = lambda row: (lambda e: x0 - over <= e[0] and e[1] <= x1 + over)(_extent(row, horiz, marks))
                keep = joined_rows(rows, own, lambda lo, hi: any(j != i and e["r"][0] < x1 and e["r"][2] > x0
                                                                and lo < (e["r"][1] + e["r"][3]) / 2 < hi for j, e in bars),
                                   within)
                above = [g for y_, row in rows.items() if y_ in keep or y_ > own and within(row) for g in row]
        above = _raised(above, horiz, [e for j, e in bars if j != i])   # (the scripts of its scripts: e^{x²−1}'s ²)
        ea, eb = (_extent(above, horiz, marks) if above else None), (_extent(below, horiz, marks) if below else None)
        worded = lambda part: any(g["c"].isalnum() for g in part)   # (a bracket's piece over the next line's d̄ is no
                                                                    # numerator: Higher 2024 scheme Q8 (c)(i))
        stepped = any("\u2460" <= g["c"] <= "\u2473" for g in above + below)   # (a step's circled number over or
                                                                    # under it: a reaction's arrow with its
                                                                    # conditions, AH Chemistry 2016 Q8's "Step ①" / "AlCl₃")
        if ea and eb and not stepped and not _pieced(set(d.get("steps", [i])), d, above, horiz, drawings, size) and worded(above) and worded(below) and x0 - over <= min(ea[0], eb[0]) \
                and max(ea[1], eb[1]) <= x1 + over and (x1 - x0) - (wide := max(ea[1] - ea[0], eb[1] - eb[0])) <= \
                (min(1.5 * size, max(0.6 * size, 1.5 * wide)) if all(g["sz"] <= 0.8 * size for g in above + below)
                 else 1.5 * size):
                                                          # a fraction (one of small type no wider than its widest
                                                          # part by much: two small labels over and under a long line
                                                          # are a structural formula's carbon numbers by its bond,
                                                          # Higher Chemistry 2015 Q13's "HO²₃C"; a part's drawn root
                                                          # sign is not in its extent: AH Mathematics' 1/√2)
            above, below = with_scripts(above, horiz, y, -1), with_scripts(below, horiz, y, 1)
            steps = d.get("steps", [i])                   # (a bar drawn in steps: every piece its)
            out.append({"glyphs": above + below, "drawings": list(steps), "axis": y,
                        "segs": {k: dict(drawings)[k]["r"] for k in steps} if len(steps) > 1 else {i: d["r"]}})
        elif below and before:                                    # a radical: √ glyph and vinculum
            out.append({"glyphs": before + below, "drawings": [i], "axis": None})
    return out


def joined_rows(rows, own, bar_between, ok=lambda row: True, down=False):
    """the rows of a fraction's part ({baseline: [glyph]}, its own row nearest the bar at baseline own) that are its:
    going away from the bar (up from a numerator's own row; down from a denominator's), each within LINKED of the last
    joined (a script) or with a bar between it and the own row (bar_between(upper, lower): a fraction's in the part,
    "√(1/9 − x²)") or at its axis (what stands beside such a fraction: 2024 AH scheme Q6's "2/t · t − …" over t²), and
    ok; a line further off is another's (old AH Mathematics 2010 scheme Q12's "x = p/q − 2" over "= (p − 2q)/q", its q
    0.88 em up; 2017 AH scheme Q6's "[…]₀^½", its 0 under the ½) -> {baseline}"""
    keep, last = {own}, own
    for y_ in sorted((y_ for y_ in rows if (y_ > own if down else y_ < own)), reverse=not down):
        near = (y_ - last) if down else (last - y_)
        across = (own, y_) if down else (y_, own)
        top = min(g["bb"][1] + 0.2 * g["sz"] for g in rows[y_] if "bb" in g) if any("bb" in g for g in rows[y_]) else y_
        if not ok(rows[y_]) or near > LINKED * max(g["sz"] for g in rows[last]) and not bar_between(*across) \
                and not bar_between(top, y_):
            break
        keep.add(y_)
        last = y_
    return keep


def _raised(part, horiz, others=()):
    """a part with the scripts set on its glyphs, and theirs: smaller, raised under an em, starting at a glyph's right
    edge (2017 AH scheme Q3's e^{x²−1}, its ² raised past its numerator's reach); never a glyph hanging from another
    bar (others: a denominator's, old AH Mathematics 2011 scheme Q3's small "dy/dx" over the next line's "2x")"""
    have, part, grown = {id(g) for g in part}, list(part), True
    hangs = lambda g: any(e["r"][0] - 0.5 <= centre_x(g) <= e["r"][2] + 0.5
                          and abs(g["bb"][1] - (e["r"][1] + e["r"][3]) / 2) <= 0.3 * g["sz"] for e in others)
    while grown:
        grown = False
        for g in horiz:
            if id(g) not in have and any(g["sz"] < 0.85 * h["sz"] and h["y"] - 0.9 * h["sz"] <= g["y"] < h["y"] - 0.2 * h["sz"]
                                         and h["bb"][2] - 0.2 * h["sz"] <= g["bb"][0] <= h["bb"][2] + 0.3 * h["sz"] for h in part) \
                    and not hangs(g):
                part.append(g)
                have.add(id(g))
                grown = True
    return part


MARK_CHARS = set("0123456789½¼¾")


def _marks(horiz):
    """a scheme's marks among the glyphs, "(½)", "(1)", "(1½)": set apart, never a fraction's (old 2007 scheme Q3's
    "(½)" on its denominator's line, under the long bar of a substitution) -> {id}"""
    out, rows = set(), {}
    for g in horiz:
        rows.setdefault(round(g["y"], 1), []).append(g)
    for row in rows.values():
        row.sort(key=lambda g: g["bb"][0])
        for k, g in enumerate(row):
            j = k + 1
            while j < len(row) and row[j]["c"] in MARK_CHARS:
                j += 1
            if g["c"] != "(" or not 1 < j - k <= 4 or j >= len(row) or row[j]["c"] != ")":
                continue
            run = row[k:j + 1]
            if all(b["bb"][0] - a["bb"][2] <= 0.3 * a["sz"] for a, b in zip(run, run[1:])) and \
                    (k == 0 or g["bb"][0] - row[k - 1]["bb"][2] >= 0.3 * g["sz"]):
                out |= {id(h) for h in run}
    return out


def _first_line(below):
    """what is under a bar: its first line (found by its letters and digits, not a raised point), what is set into it
    (scripts) and what reaches well into what is taken (a tall bracket, the lines it holds: N5 2023 Q10's "1/((2.0 ×
    10⁻⁴)/9)"); the line under it is no denominator's (2026 AH scheme Q13's working set at 7 pt, its "W = QV" a line
    under a denominator, within DEN of the 11 pt body)"""
    if not below:
        return below
    top = max(g["sz"] for g in below)
    full = [g for g in below if g["c"].isalnum() and g["sz"] >= FULL * top] or below
    first = min(g["y"] for g in full)
    foot = max(g["bb"][3] for g in full if abs(g["y"] - first) <= 0.2 * g["sz"])
    kept = {id(g) for g in below if (g["bb"][1] + g["bb"][3]) / 2 < foot}
    grown = True
    while grown:
        bottom = max([foot] + [g["bb"][3] for g in below if id(g) in kept])
        more = {id(g) for g in below if id(g) not in kept and g["bb"][1] < bottom - 0.25 * g["sz"]}
        kept |= more
        grown = bool(more)
    return [g for g in below if id(g) in kept]


def _pieced(steps, d, above, horiz, drawings, size):
    """bar d (drawing i, `above` what stands on it) is a piece of an underline broken at its spaces, no fraction's
    bar: another rule at its height an em or less from an end, and the line it underlines running on over the gap
    (old Higher 2013 Q30's "1·00 × 10⁻⁴" over "3·142 × 10⁻¹⁹", its "×" over the gap; fractions side by side have
    nothing on their numerators' line between them: "a/3 + b/2", its "+" lower, "1/2π √(k/m)", its √ a sign)"""
    x0, y, x1 = d["r"][0], (d["r"][1] + d["r"][3]) / 2, d["r"][2]
    lines = [a["y"] for a in above]
    for j, e in drawings:
        if j in steps or e["k"] != "h" or abs((e["r"][1] + e["r"][3]) / 2 - y) >= 0.6:
            continue
        gap = (e["r"][2], x0) if 0 <= x0 - e["r"][2] <= size else (x1, e["r"][0]) if 0 <= e["r"][0] - x1 <= size else None
        if gap and any(gap[0] <= centre_x(g) <= gap[1] and g["bb"][3] <= y + 1.0
                       and any(abs(g["y"] - b) <= 0.1 * g["sz"] for b in lines) for g in horiz
                       if not g["c"].isspace() and g["c"] not in PIECES and g["c"] not in "()[]{}"):   # (a bracket
                                                                     # between fractions: 2016 AH scheme Q16)
            return True
    return False


def surd_before(glyphs, x0, y):
    """the √ glyphs set against a bar that starts at x0 (at height y): its radical sign, set as a character"""
    return [g for g in glyphs if g["c"] == "√" and abs(g["bb"][2] - x0) <= SURD_GAP * g["sz"] and g["bb"][1] - 2 <= y <= g["bb"][3]]


def overlined(glyphs, x0, x1, y, size):
    """the glyphs a bar from x0 to x1 (at height y) is an overline of: right under it (their baselines 0.3 to 1 em
    down), at least OVER_SIZE of the text's size, and the bar no longer than they are; [] when it is no overline"""
    under = [g for g in glyphs if 0.3 * g["sz"] <= g["y"] - y <= 1.0 * max(g["sz"], size) and lies_under(g, x0, x1)
             and g["sz"] >= OVER_SIZE * size]
    if not under or (x1 - x0) > max(g["bb"][2] for g in under) - min(g["bb"][0] for g in under) + 0.3 * size:
        return []
    xs = sorted((g["bb"][0], g["bb"][2]) for g in under)
    if any(b[0] - a[1] > size for a, b in zip(xs, xs[1:])):   # (what an overline covers is one run: an axis drawn over
        return []                                              # "(0)" at one end and "f" at the other is none)
    return under


def _drawn_roots(horiz, drawings):
    """roots drawn as one shape with their vinculum, hugging what they hold"""
    out = []
    for idx, bar, sign, _ in radicals(drawings):
        body = [g for g in horiz if bar[0] - 0.5 <= centre_x(g) <= bar[2] + 0.5 and bar[1] < (g["bb"][1] + g["bb"][3]) / 2 <= sign[3] + 1]
        em = max((g["sz"] for g in body), default=0.0)
        snug = bool(body) and min(g["y"] - bar[1] for g in body) <= 1.6 * em and sign[2] - sign[0] <= 1.5 * em \
            and sign[3] >= max(g["y"] for g in body) - 0.2 * em   # the radicand right under the bar, the sign about a
                                                                  # character wide and reaching the radicand's foot
        if snug and any(g["c"].isalnum() for g in body):     # a root hugs what it holds (a diagram's lines over a label,
            out.append({"glyphs": body, "drawings": idx, "axis": None})        # or over a lone +, make no root)
    return out


def _tall_brackets(horiz, drawings=()):
    """tall brackets: pieces stacked at one x, a left one paired with the right one level with it, and what they
    enclose: glyphs, and the upright rules between them down half their height or more (an augmented matrix's
    separator, one stroke or one a row: 2016 AH scheme Q4's, tex.py's _separators)"""
    out = []
    sts = sorted(stacks([g for g in horiz if g["c"] in PIECES]) + [[g] for g in horiz if tall_glyph(g)],
                 key=lambda st: st[0]["bb"][0])
    lefts = [st for st in sts if _opens(st)]
    rights = [st for st in sts if not _opens(st)]
    used = set()
    for left in lefts:
        top, bot = min(g["bb"][1] for g in left), max(g["bb"][3] for g in left)
        right = next((r for r in rights if id(r) not in used and r[0]["bb"][0] > left[0]["bb"][0]
                      and _overlap_v(r, top, bot) >= 0.5), None)          # (level: half its height or more)
        if right is not None:
            used.add(id(right))
        xr = right[0]["bb"][2] if right else left[0]["bb"][2]
        mid = [g for g in horiz if left[0]["bb"][2] - 0.5 <= centre_x(g) <= xr and top - 1 <= (g["bb"][1] + g["bb"][3]) / 2 <= bot + 1
               and g["c"] not in PIECES and not any(g is h for h in left + (right or []))]   # (a tall glyph: its own)
        rules = [i for i, d in drawings if right and d["k"] == "v" and left[0]["bb"][2] < d["r"][0] and d["r"][2] < right[0]["bb"][0]
                 and top - 1 <= d["r"][1] and d["r"][3] <= bot + 1]
        down = {}                                          # (their length at each x: one stroke, or one a row)
        for i in rules:
            r = dict(drawings)[i]["r"]
            down[round(r[0])] = down.get(round(r[0]), 0.0) + r[3] - r[1]
        rules = [i for i in rules if down[round(dict(drawings)[i]["r"][0])] >= 0.5 * (bot - top)]
        out.append({"glyphs": left + (right or []) + mid, "drawings": rules, "axis": (top + bot) / 2})
    for right in rights:
        if id(right) not in used:
            top, bot = min(g["bb"][1] for g in right), max(g["bb"][3] for g in right)
            out.append({"glyphs": list(right), "drawings": [], "axis": (top + bot) / 2})
    return out


def with_scripts(part, horiz, bar, side):
    """a fraction's part with the scripts of its last glyphs, though they run past the bar ("× 10³" ending a numerator):
    small glyphs set just after the part, on its side of the bar (side -1: above, 1: below), not set against a glyph
    of their own (the "T" of the "R_T" over a numerator: N5 2022 scheme Q6's working, "1/R_T" over "1/R_T")"""
    part = list(part)
    after = lambda g, h: h["bb"][2] - 0.2 * h["sz"] <= g["bb"][0] <= h["bb"][2] + 0.3 * h["sz"]
    grown = True
    while grown:
        grown = False
        hi = max(g["bb"][2] for g in part)
        big = max(g["sz"] for g in part)
        top, bottom = min(g["bb"][1] for g in part), max(g["bb"][3] for g in part)
        for g in horiz:
            if any(g is h for h in part) or g["sz"] >= 0.8 * big or not (hi - 0.2 * big <= g["bb"][0] <= hi + 0.3 * big):
                continue
            cy = (g["bb"][1] + g["bb"][3]) / 2
            if top - 0.5 * big <= cy <= bottom + 0.3 * big and ((cy < bar) if side < 0 else (cy > bar)) \
                    and not any(h["sz"] * 0.8 > g["sz"] and h["bb"][1] <= cy <= h["bb"][3] and after(g, h)
                                and not any(h is p for p in part) for h in horiz):
                part.append(g)
                grown = True
    return part


def lies_under(g, x0, x1):
    """a glyph lies under a bar: at least 60% of its width (a mean's bar over v need not reach the t after it)"""
    w = g["bb"][2] - g["bb"][0]
    return w > 0 and (min(g["bb"][2], x1) - max(g["bb"][0], x0)) >= 0.6 * w


def drawn_brackets(glyphs, drawings):
    """brackets MathType drew as shapes rather than characters: narrow, tall, beside the text of a line, in facing
    pairs -> pseudo-glyphs "(" or ")" (by which way the curve bows) on the line they stand against, with their
    drawing's index; a modulus's bars drawn as upright strokes, a character tall, in pairs (2016 AH scheme Q13's
    "ln|x + 4|") -> "|"; and slanted strokes drawn as slashes (Word's "½", "V²/R = 2·7²/3·6") -> "/" (_slash)"""
    out = []
    horiz = [g for g in glyphs if g["dir"] == [1.0, 0.0] and not g["c"].isspace()]
    near = _Near(horiz)
    touching = None
    falling = []                                          # (a structural formula's bonds leaning the other way, found
    def bonds():                                          #  once a slash is in question: graph pages hold thousands)
        if not falling:
            falling.append([d["r"] for _, d in drawings if d["k"] == "shape" and d["r"][3] - d["r"][1] >= 3.0
                            and d["r"][2] - d["r"][0] >= 1.0 and on_diagonal(d, rising=False)])
        return falling[0]
    for i, d in drawings:
        r = d["r"]
        w, h = r[2] - r[0], r[3] - r[1]
        if d["k"] == "v" and near.glyphs and len(d["items"]) == 1 and 0.8 * near.small <= h <= 3.0 * near.big:
            bar = _bar(near, r, i)
            if bar:
                touching = touching or _Touching(drawings)
                if not touching.any(i, r):                # (a stroke meeting another is a diagram's: a graph's grid
                    out.append(bar)                       # beside its labels, N5 2024 P2 Q1)
            continue
        strokes = [it for it in d["items"] if it[0] == "l"]
        if d["k"] == "shape" and len(strokes) >= 2 and len(strokes) == len(d["items"]) and all(
                (it[1] - it[3]) * (it[2] - it[4]) < 0 and abs(it[2] - it[4]) > 3.0 for it in strokes):   # rising, 3 pt+
            found = [_slash(near, [min(it[1], it[3]), min(it[2], it[4]), max(it[1], it[3]), max(it[2], it[4])],
                            [(it[1], it[2]), (it[3], it[4])], i, d, drawings, bonds) for it in strokes]
            if all(f is not False for f in found):           # several slashes drawn as one shape ("V²/R = 2·7²/3·6"):
                for k_, f in enumerate(found):               # every stroke a slash's shape
                    if f:
                        out.append({**f, "n": _drawn_n(i, 1 + k_)})
            continue
        slashy = not (h < 0.5 * near.small or h > 2.0 * near.big or w > 1.3 * near.big or w < 0.2 * h)
        curvy = any(it[0] == "c" for it in d["items"]) and not (w > 0.45 * near.big or h < 0.8 * near.small or h < 2.0 * w)
        if not near.glyphs or not slashy and not curvy:   # (neither a slash nor a bracket at any size here: a graph's
            continue                                       # lines, a figure's outlines)
        if d["k"] == "shape" and h > 0 and w > 0 and on_diagonal(d):   # a slash, stroked or filled
            f = _slash(near, list(r), [(r[0], r[3]), (r[2], r[1])], i, d, drawings, bonds)
            if f:
                out.append({**f, "n": _drawn_n(i)})
            continue
        if d["k"] != "shape" or w <= 0 or h <= 0 or not any(it[0] == "c" for it in d["items"]):
            continue
        if w > 0.45 * near.big or h < 0.8 * near.small or h < 2.0 * w:   # (too wide or short for any size here: the
            continue                                                      # test below fails for every glyph's)
        beside = [g for g in near.boxes_in(r[1], r[3]) if g["bb"][1] < r[3] and g["bb"][3] > r[1]
                  and _gap(g["bb"], r) < 0.5 * g["sz"]]
        if not any(g["c"].isalnum() for g in beside):
            continue
        sz = statistics.median(g["sz"] for g in beside)
        if not (w <= 0.45 * sz and h >= 0.8 * sz and h >= 2.0 * w):  # narrow and tall (a circle round a charge's
            continue                                                 # sign is no bracket)
        pts = [(it[k], it[k + 1]) for it in d["items"] if it[0] == "c" for k in (1, 3, 5, 7)]
        mid_y = (r[1] + r[3]) / 2
        middle = min(pts, key=lambda p: abs(p[1] - mid_y))
        c = "(" if middle[0] < (r[0] + r[2]) / 2 else ")"
        base = statistics.median(g["y"] for g in beside)
        out.append({"c": c, "f": "drawn", "sz": sz, "b": False, "i": False, "col": None, "dir": [1.0, 0.0],
                    "x": r[0], "y": base, "bb": [r[0], r[1], r[2], r[3]], "sq": 0, "n": _drawn_n(i), "drawn": i})
    return [g for g in out if g["c"] == "/" or _paired(g, out)]


def _slash(near, bb, ends, i, d, drawings, bonds=lambda: []):
    """a slanted stroke as a slash -> its pseudo-glyph; None when it is no slash where it stands; False when it has no
    slash's shape. A slash is the size of a character and leans (a fifth as far across as it rises, at least), stands
    beside a letter or digit along that glyph's height (either side: it may end a line), and stands alone: a line
    joined to another drawing at an end is the diagram's (an angle's ray, a wire: 2016 P2 Q10's line by "18°"), and a
    line meeting a label at its corner is a leader line (2011 P1 Q22's "new")"""
    w, h = bb[2] - bb[0], bb[3] - bb[1]
    if not near.glyphs or h < 0.5 * near.small or h > 2.0 * near.big or w > 1.3 * near.big or w < 0.2 * h:
        return False                                      # (no slash's shape at any size here: the test below fails)
    near = [g for g in near.boxes_in(bb[1], bb[3]) if g["bb"][1] < bb[3] and g["bb"][3] > bb[1]
            and _gap(g["bb"], bb) < 0.4 * g["sz"]]
    sz = statistics.median(g["sz"] for g in near) if near else None
    if sz is None or not (0.5 * sz <= h <= 2.0 * sz and w <= 1.3 * sz and w >= 0.2 * h):
        return False
    beside = [g for g in near if g["c"].isalnum()
              and min(g["bb"][3], bb[3]) - max(g["bb"][1], bb[1]) >= 0.5 * (g["bb"][3] - g["bb"][1])]
    if not beside:
        return None
    if any(g["bb"][0] + 0.15 * (g["bb"][2] - g["bb"][0]) <= x <= g["bb"][2] - 0.15 * (g["bb"][2] - g["bb"][0])
           and g["bb"][1] <= y <= g["bb"][3] for g in near if g["c"].isalnum() for x, y in ends):
        return None                                       # (an end inside a glyph: a structural formula's bond into
                                                          # its atom, Higher Chemistry 2015 Q13's ring, its O-C bond a
                                                          # thin filled band; a slash's ends stand beside its letters,
                                                          # revised Higher 2013 P1 Q24's "v/c")
    if any(max(_gap(r, bb), r[1] - bb[3], bb[1] - r[3]) < 1.5 * sz for r in bonds()):   # (a stroke leaning the other
                                                          # way near it, across or up: a structural
        return None                                       # formula's bonds, Higher Chemistry 2016 Q6's zigzag)
    if any(j != i and not all(abs(a - b) < 0.5 for a, b in zip(e["r"], d["r"])) and joins(x, y, e)
           for j, e in drawings for x, y in ends):           # (its own stroke and fill aside)
        return None
    return {"c": "/", "f": "drawn", "sz": sz, "b": False, "i": False, "col": None, "dir": [1.0, 0.0], "x": bb[0],
            "y": max(g["y"] for g in near), "bb": bb, "sq": 0, "drawn": i}


class _Touching:
    """which drawings meet a box: the drawings by the CELL-pt cells their boxes cover (a page's 100,000 grid strokes in
    a moment), asked only where a stroke might be a bar"""
    CELL = 10.0

    def __init__(self, drawings):
        self.cells = {}
        for i, d in drawings:
            r = d["r"]
            for cx in range(int(r[0] // self.CELL), int(r[2] // self.CELL) + 1):
                for cy in range(int(r[1] // self.CELL), int(r[3] // self.CELL) + 1):
                    self.cells.setdefault((cx, cy), []).append((i, r))

    def any(self, i, r, pad=0.5):
        """another drawing's box meets r grown by pad"""
        b = (r[0] - pad, r[1] - pad, r[2] + pad, r[3] + pad)
        for cx in range(int(b[0] // self.CELL), int(b[2] // self.CELL) + 1):
            for cy in range(int(b[1] // self.CELL), int(b[3] // self.CELL) + 1):
                for j, e in self.cells.get((cx, cy), ()):
                    if j != i and e[0] <= b[2] and b[0] <= e[2] and e[1] <= b[3] and b[1] <= e[3]:
                        return True
        return False


def _bar(near, r, i):
    """an upright stroke as a modulus's bar -> its pseudo-glyph, or None: a character tall (0.8 to 3 em of the glyphs
    beside it), a letter or digit within half an em of it along most of its height"""
    beside = [g for g in near.boxes_in(r[1], r[3]) if g["bb"][1] < r[3] and g["bb"][3] > r[1] and _gap(g["bb"], r) < 0.5 * g["sz"]
              and min(g["bb"][3], r[3]) - max(g["bb"][1], r[1]) >= 0.5 * (g["bb"][3] - g["bb"][1])]
    if not any(g["c"].isalnum() for g in beside):
        return None
    sz = statistics.median(g["sz"] for g in beside)
    if not 0.8 * sz <= r[3] - r[1] <= 3.0 * sz:
        return None
    return {"c": "|", "f": "drawn", "sz": sz, "b": False, "i": False, "col": None, "dir": [1.0, 0.0], "x": r[0],
            "y": statistics.median(g["y"] for g in beside), "bb": [r[0] - 0.3, r[1], r[2] + 0.3, r[3]], "sq": 0,
            "n": _drawn_n(i), "drawn": i}


def _paired(g, drawn):
    """a drawn bracket has its partner drawn too, facing it on its line, as brackets enclose (a lone curve beside a
    label is an angle's arc or a diagram's line: 2016 P1 Q13's ") 36°", 2015 P2 Q12's "(θ"); a bar, another bar on
    its line apart from it (a lone stroke beside a label is a tick or a rule)"""
    if g["c"] == "|":
        return any(h is not g and h["c"] == "|" and abs(h["bb"][0] - g["bb"][0]) >= 0.3 * g["sz"]
                   and min(g["bb"][3], h["bb"][3]) - max(g["bb"][1], h["bb"][1]) >= 0.5 * (g["bb"][3] - g["bb"][1])
                   for h in drawn)
    for h in drawn:
        if h["c"] in "()" and h["c"] != g["c"]:
            left, right = (g, h) if g["c"] == "(" else (h, g)
            overlap = min(left["bb"][3], right["bb"][3]) - max(left["bb"][1], right["bb"][1])
            if left["bb"][2] <= right["bb"][0] and overlap >= 0.5 * min(g["bb"][3] - g["bb"][1], h["bb"][3] - h["bb"][1]):
                return True
    return False


def _drawn_n(i, k=0):
    """a pseudo-glyph's number: drawing i's slash or bracket (k 0), or the k-th slash of a shape of several; below
    every page glyph's (0 up), construct's (-1 down) and formula's (-1000 down), and never another drawing's"""
    return -5000 - 100 * i - k


def _flat_at(e, y, x1):
    """the drawing holds a level line at height y ending at x1: a vinculum there"""
    return any(it[0] == "l" and abs(it[2] - it[4]) < LEVEL and abs((it[2] + it[4]) / 2 - y) < 1.0
               and abs(max(it[1], it[3]) - x1) < 1.5 for it in e["items"])


def _sign_strokes(drawings, foot, taken):
    """the strokes a radical sign is drawn in before its up-stroke, each starting where the next one ends, from the
    up-stroke's foot leftwards -> (their drawings' indices, their items' points, the level lines those drawings hold
    besides: bars of their own)"""
    idx, pts, bars, at = [], [], [], foot
    for _ in range(4):
        hit = None
        for j, e in drawings:
            if j in taken or j in idx or e["k"] != "shape":
                continue
            for it in e["items"]:
                if it[0] == "l" and abs(it[2] - it[4]) >= LEVEL:
                    ends = [(it[1], it[2]), (it[3], it[4])]
                    near = [k for k, p in enumerate(ends) if abs(p[0] - at[0]) < 0.8 and abs(p[1] - at[1]) < 0.8]
                    if near and ends[1 - near[0]][0] < at[0]:
                        hit = (j, e, it, ends[1 - near[0]])
                        break
            if hit:
                break
        if not hit:
            break
        j, e, it, at = hit
        idx.append(j)
        pts += [(it[1], it[2]), (it[3], it[4])]
        w = e.get("w") or 0.5
        bars += [{"k": "h", "r": [min(o[1], o[3]), (o[2] + o[4]) / 2 - w / 2, max(o[1], o[3]), (o[2] + o[4]) / 2 + w / 2],
                  "items": [o]} for o in e["items"] if o is not it and o[0] == "l" and abs(o[2] - o[4]) < LEVEL
                 and abs(o[3] - o[1]) >= BAR_LENGTH[0]]
    return idx, pts, bars


def radicals(drawings):
    """roots drawn as one shape with their vinculum (Word): [(indices, bar box, sign box, bars)] -- a shape whose
    highest stroke is a horizontal one at least 3 pt long, with slanted strokes left of it; its duplicates (the same box
    stroked and filled, the whole sign filled as one outline beside its strokes, or its vinculum drawn again as a rule)
    go with it, and the strokes chained to its foot (the 2007-2009 AH schemes and the 2026 one draw the sign in three:
    a tick, a down-stroke, the up-stroke with the vinculum). bars: the level lines those strokes' drawings hold
    besides, rules of their own (one path holds the tick and the fraction bar under the vinculum)"""
    out, used = [], set()
    for i, d in drawings:
        if i in used or d["k"] != "shape":
            continue
        ls = [it for it in d["items"] if it[0] == "l"]
        flat = [it for it in ls if abs(it[2] - it[4]) < LEVEL and abs(it[3] - it[1]) >= 3.0
                and min(it[2], it[4]) <= d["r"][1] + 1.0]
        slant = [it for it in ls if abs(it[2] - it[4]) >= LEVEL and abs(it[1] - it[3]) >= 0.3]   # (not upright)
        if not flat or not slant:
            continue
        top = max(flat, key=lambda it: abs(it[3] - it[1]))
        bx0, bx1 = min(top[1], top[3]), max(top[1], top[3])
        if not (bx0 - 1.0 <= max(max(it[1], it[3]) for it in slant) <= bx0 + 1.0):
            continue                                         # the slants end where the vinculum starts
        y = (top[2] + top[4]) / 2
        same = [j for j, e in drawings if (e["k"] == "shape" and all(abs(a - b) < 1.0 for a, b in zip(e["r"], d["r"])))
                or (e["k"] == "h" and abs((e["r"][1] + e["r"][3]) / 2 - y) < 1.0          # the vinculum stroked again
                    and bx0 - 1.0 <= e["r"][0] and e["r"][2] <= bx1 + 1.0)
                or (e["k"] == "shape" and j not in used and e["r"][0] >= d["r"][0] - 6.0 and _flat_at(e, y, bx1))]
        foot = max(((it[k], it[k + 1]) for it in slant for k in (1, 3)), key=lambda p: p[1])
        chain, pts, bars = _sign_strokes(drawings, foot, used | set(same))
        sign_box = [d["r"][0] - 1.0, y - 1.0, bx0 + 1.0, d["r"][3] + 1.5]
        chain += [j for j, e in drawings if e["k"] == "shape" and j not in used and j not in same and j not in chain
                  and j != i and all(sign_box[k] <= e["r"][k] for k in (0, 1)) and all(e["r"][k] <= sign_box[k] for k in (2, 3))]
                                                              # (strokes inside a sign filled as one outline: the 2025
        used.update(same + chain)                             # and 2026 AH schemes draw it both ways)
        x_sign = min([d["r"][0]] + [p[0] for p in pts])
        out.append((sorted(same + chain), [bx0, y, bx1, y], [x_sign, y, bx0, d["r"][3]], bars))
    return out


def _gap(a, b):
    """the horizontal gap between two boxes (0 where they overlap)"""
    return max(0.0, b[0] - a[2], a[0] - b[2])


def on_diagonal(d, tol=1.0, rising=True):
    """every point of the drawing lies along its box's rising diagonal (a slash: a stroke, or a thin filled band), or
    its falling one (rising=False)"""
    x0, y0, x1, y1 = d["r"]
    if not rising:
        y0, y1 = y1, y0
    pts = []
    for it in d["items"]:
        if it[0] == "l":
            pts += [(it[1], it[2]), (it[3], it[4])]
        elif it[0] == "re":
            return False
        elif it[0] == "c":
            pts += [(it[k], it[k + 1]) for k in (1, 3, 5, 7)]
    if not pts:
        return False
    length = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
    return all(abs((y1 - y0) * (p[0] - x0) + (x1 - x0) * (p[1] - y1)) / length <= tol for p in pts)


def _by_right(drawings):
    """the shapes by their right edges: ([right], [(index, drawing)]), for drawn_surd"""
    placed = sorted(((d["r"][2], k) for k, (_, d) in enumerate(drawings) if d["k"] == "shape"))
    return [r for r, _ in placed], [drawings[k] for _, k in placed]


def drawn_surd(drawings, bar, shapes=None):
    """the indices of the line art forming a √ at the bar's left end (Word and MathType draw some roots): shapes
    whose right edge meets the bar's left end and that reach down from it (shapes: _by_right's, made once for many
    bars)"""
    x0, y = bar["r"][0], (bar["r"][1] + bar["r"][3]) / 2
    if shapes is not None:
        rights, items = shapes
        cands = items[bisect.bisect_left(rights, x0 - 2.0 - 1e-9):bisect.bisect_right(rights, x0 + 2.0 + 1e-9)]
    else:
        cands = drawings
    main = [(i, d) for i, d in cands if d is not bar and d["k"] == "shape" and abs(d["r"][2] - x0) <= 2.0
            and d["r"][1] - 2.0 <= y <= d["r"][1] + 2.0 and d["r"][3] - y > 3.0]
    if not main:
        return []
    got = {i for i, _ in main}
    grown = True
    while grown:                       # with the strokes and outlines touching it that start left of the vinculum
        grown = False
        ub = [min(drawings_r(drawings, got, 0)) - 1, min(drawings_r(drawings, got, 1)) - 1,
              max(drawings_r(drawings, got, 2)) + 1, max(drawings_r(drawings, got, 3)) + 1]
        for i, d in drawings:
            r = d["r"]
            if i in got or d is bar or d["k"] not in ("shape", "h") or r[0] >= x0 - 0.5:
                continue
            if r[0] <= ub[2] and r[2] >= ub[0] and r[1] <= ub[3] and r[3] >= ub[1] and r[1] >= y - 2.0:
                got.add(i); grown = True
    return sorted(got)


def drawings_r(drawings, idx, k):
    return [d["r"][k] for i, d in drawings if i in idx]


OPERATOR_ROOM = 0.35  # em more a formula may leave beside an operator than the widest word space
FUNCTIONS = {"sin", "cos", "tan", "sec", "cot", "csc", "cosec", "sinh", "cosh", "tanh", "arcsin", "arccos", "arctan",
             "log", "ln", "lg", "exp", "lim", "max", "min", "det", "arg"}   # upright words that are maths (\\sin): set
                                                                            # against a formula
TOUCH = 0.15           # em: glyphs this close are set against each other
OUTLINE_INSIDE = 0.8   # share of a shape's box inside a formula's box for it to be a character drawn as an outline


def _extent(part, horiz, marks=()):
    """(left, right) of a numerator or denominator with the text running on from it along its rows (glyphs 0.4 em
    apart at most: a word space): a fraction's parts end within its bar, and the bar is not much longer than the wider
    of them (a table rule has longer text above and below it). A relation or operator sign ends a part: what stands
    beyond it is the equation's other side or another term (old 2007 scheme Q10's "if optical path difference = λ"
    over "2", an underlined λ; Q3's "E = -GMm" over "r"), and so does a mark ("(½)": marks)"""
    rows = {round(g["y"], 1) for g in part}
    row_glyphs = sorted((g for g in horiz if round(g["y"], 1) in rows and g["c"] not in PIECES and g["c"] not in ENDS
                         and id(g) not in marks),
                        key=lambda g: g["bb"][0])
    lo, hi = min(g["bb"][0] for g in part), max(g["bb"][2] for g in part)
    grown = True
    while grown:
        grown = False
        for g in row_glyphs:
            if (g["bb"][0] < lo <= g["bb"][2] + 0.4 * g["sz"]) or (g["bb"][2] > hi >= g["bb"][0] - 0.4 * g["sz"]):
                lo, hi, grown = min(lo, g["bb"][0]), max(hi, g["bb"][2]), True
    return lo, hi


def stacks(pieces):
    """bracket pieces stacked into tall brackets, top down: a piece continues the stack whose first piece stands at
    its x (1.5 pt) and whose foot it starts at (from 1.5 em above it to 0.5 em below), unless that stack is ended (its
    foot piece set) and the piece starts another (two brackets set one under the other: N5 2022's four) -> [[piece]]"""
    out = []
    for g in sorted(pieces, key=lambda g: (g["bb"][1], g["bb"][0])):
        st = next((s for s in out if abs(s[0]["bb"][0] - g["bb"][0]) < 1.5
                   and -1.5 * g["sz"] < g["bb"][1] - max(h["bb"][3] for h in s) < 0.5 * g["sz"]
                   and not (g["c"] in TOPS and any(h["c"] in FEET for h in s))), None)
        (st.append(g) if st is not None else out.append([g]))
    return out


def bracket_of(stack):
    """the bracket a stack of pieces builds ("(", "]", "{"…), or None (extenders alone); a tall bracket glyph alone,
    its own"""
    return next((BRACKET.get(g["c"], g["c"]) for g in stack if BRACKET.get(g["c"], g["c"])), None)


TALL_GLYPH = 1.3       # of its size: a bracket glyph whose ink is this tall is a tall bracket (page.py's _inked: the old
                       # AH Mathematics schemes' RO_MathPhys "(" round a column vector)


def tall_glyph(g):
    return g.get("c") in "()[]{}" and len(g["c"]) == 1 and g["bb"][3] - g["bb"][1] >= TALL_GLYPH * g["sz"]


def _opens(stack):
    return bracket_of(stack) in ("(", "[", "{", None)          # (extenders alone: as the left ones were taken)


def _overlap_v(stack, top, bot):
    t, b = min(g["bb"][1] for g in stack), max(g["bb"][3] for g in stack)
    return max(0.0, min(b, bot) - max(t, top)) / max(min(b - t, bot - top), 1e-6)


def _box(c, drawings):
    """a construct's box: its glyphs and its drawings (a bar only as far as its own segment of the drawing)"""
    by_i, segs = dict(drawings), c.get("segs", {})
    bs = [g["bb"] for g in c["glyphs"]] + [segs.get(i, by_i[i]["r"]) for i in c["drawings"]]
    return [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]


def _merged_segs(a, b):
    """two constructs' bar segments as one: a drawing either holds whole is whole; one segment each spans both"""
    out = {}
    for i in set(a["drawings"]) | set(b["drawings"]):
        held = [c["segs"][i] if i in c.get("segs", {}) else None for c in (a, b) if i in c["drawings"]]
        if all(r is not None for r in held):
            out[i] = [min(r[0] for r in held), held[0][1], max(r[2] for r in held), held[0][3]]
    return out


MERGE = 0.25           # of the shorter construct's height: two constructs whose boxes overlap by this much are one


def _merge(cs, drawings, size):
    """constructs that share a glyph or drawing, or whose boxes overlap by MERGE or more, are one (a fraction inside a
    bracket, a fraction in a numerator; never two lines of working, whose glyphs' em boxes overlap a little: old AH
    Mathematics 2010 scheme Q12's "x = p/q − 2" over "= (p − 2q)/q"); so are two of script size stacked at one x, half
    their height apart or less, against a construct that spans them both (an evaluation's limits by its tall bracket,
    "[2 sin⁵θ]" from π/6 to π/2: 2018 AH scheme Q8; never case fractions on lines one under another, "½mv²")"""
    for c in cs:
        c["box"] = _box(c, drawings)
    shared = lambda c, d: bool({id(g) for g in c["glyphs"]} & {id(g) for g in d["glyphs"]} or set(c["drawings"]) & set(d["drawings"]))
    small = lambda c: c["glyphs"] and all(g["sz"] <= 0.7 * size for g in c["glyphs"])
    stacked = lambda A, B: abs(A[0] - B[0]) <= 1.0 and abs(A[2] - B[2]) <= 1.0 and \
        max(A[1], B[1]) - min(A[3], B[3]) <= 0.5 * min(A[3] - A[1], B[3] - B[1]) and any(
            min(A[0], B[0]) - 2.0 <= c["box"][2] <= min(A[0], B[0]) + 0.5 and c["box"][1] < min(A[3], B[3])
            and c["box"][3] > max(A[1], B[1]) for c in cs if c["box"] is not A and c["box"] is not B)
    merged = True
    while merged:
        merged = False
        for a in range(len(cs)):
            for b in range(a + 1, len(cs)):
                A, B = cs[a]["box"], cs[b]["box"]
                if A[0] < B[2] and B[0] < A[2] and A[1] < B[3] and B[1] < A[3] and (
                        min(A[3], B[3]) - max(A[1], B[1]) >= MERGE * min(A[3] - A[1], B[3] - B[1]) or shared(cs[a], cs[b])) \
                        or stacked(A, B) and small(cs[a]) and small(cs[b]):
                    keep = cs[a] if (A[2] - A[0]) >= (B[2] - B[0]) else cs[b]
                    other = cs[b] if keep is cs[a] else cs[a]
                    ids = {id(g) for g in keep["glyphs"]}
                    keep["glyphs"] += [g for g in other["glyphs"] if id(g) not in ids]
                    keep["segs"] = _merged_segs(keep, other)
                    keep["drawings"] = sorted(set(keep["drawings"]) | set(other["drawings"]))
                    keep["outline"] = keep.get("outline") or other.get("outline")
                    keep["box"] = _box(keep, drawings)
                    cs.remove(other)
                    merged = True
                    break
            if merged:
                break
    return cs


def _italic_seeds(line, body):
    """the glyphs of the line's italic runs (body face) that are maths: one letter inside upright text, or a formula"""
    seeds = set()
    at = {id(g): k for k, g in enumerate(line)}
    runs, cur = [], []
    for g in line:
        txt = role(g, body) == "text"
        if txt and g["i"] and not g["c"].isspace():
            cur.append(g)
        elif g["c"].isspace() and cur:
            continue
        else:
            if cur:
                runs.append(cur)
            cur = []
    if cur:
        runs.append(cur)
    for run in runs:
        base = [g for g in run if g["lv"] == 0]
        t = "".join(g["c"] for g in base)
        if len(base) == 1 and base[0]["c"].isalpha():
            i0, i1 = at[id(run[0])], at[id(run[-1])]
            near = [g for g in line[:i0][::-1] if not g["c"].isspace()][:1] + [g for g in line[i1 + 1:] if not g["c"].isspace()][:1]
            if any(not h["i"] for h in near) and not any(h["i"] and role(h, body) == "text" for h in near):
                seeds.update(id(g) for g in run)
        elif FORMULA.match(t) and any(c in "=+−-×/" for c in t) and not re.search(r"[A-Za-z]{3,}", t):
            seeds.update(id(g) for g in run)
    return seeds


def _stacked(line):
    """scripts set one above the other (a superscript over a subscript: nuclear notation ²³⁸₉₂U, also after a base)
    and the base beside them: maths, since text runs cannot stack"""
    out = set()
    sup = [g for g in line if g["lv"] > 0 and not g["c"].isspace()]
    sub = [g for g in line if g["lv"] < 0 and not g["c"].isspace()]
    for a in sup:
        for b in sub:
            if lines.along(a)[0] < lines.along(b)[1] - 0.5 and lines.along(b)[0] < lines.along(a)[1] - 0.5:
                out.update((id(a), id(b)))
    if out:
        printed = [g for g in line if not g["c"].isspace()]
        stack = set(out)
        touch = lambda a, b: lines.along(b)[0] - lines.along(a)[1] < 0.2 * max(a["sz"], b["sz"])   # (b against a's end)
        word = lambda k: printed[k]["c"].islower() and k + 1 < len(printed) and printed[k + 1]["lv"] == 0 \
            and printed[k + 1]["c"].isalpha() and touch(printed[k], printed[k + 1])   # (a lower-case letter running on)
        for k, g in enumerate(printed):                    # the base beside the stack, touching it: before it (⁴₂He
            if g["lv"] == 0 and ((k + 1 < len(printed) and id(printed[k + 1]) in stack     # after "particle ") or after it,
                                  and touch(g, printed[k + 1]))                            # never a word's first letter (the
                                 or (k > 0 and id(printed[k - 1]) in stack and touch(printed[k - 1], g)   # "is" after
                                     and not word(k))):                                    # "d₂²"; "2 ¹₀n" keeps its n)
                out.add(id(g))
                nxt = printed[k + 1] if k + 1 < len(printed) else None      # an element's second letter: ²⁰⁸₈₂Pb
                if g["c"].isupper() and nxt is not None and nxt["lv"] == 0 and nxt["c"].islower() and nxt["c"].isalpha() \
                        and lines.along(nxt)[0] - lines.along(g)[1] < 0.2 * g["sz"]:
                    out.add(id(nxt))
        for g in line:                                     # every script of a stack, not only the overlapping ones
            if g["lv"] != 0 and not g["c"].isspace() and any(id(h) in out and h["lv"] == g["lv"] for h in line
                                                              if abs(lines.along(h)[0] - lines.along(g)[1]) < 0.3 * g["sz"]
                                                              or abs(lines.along(g)[0] - lines.along(h)[1]) < 0.3 * g["sz"]):
                out.add(id(g))
    return out


def _set_apart_words(line, body, seeds):
    """(start, end) of the upright words of two letters or more set in a maths face with a space (or the line's end)
    on both sides: MathType's text style ("to produce nucleus"), which is text; an element symbol touching its
    scripts ("⁴₂He") is not set apart"""
    out, k = [], 0
    while k < len(line):
        g = line[k]
        plain = lambda h: h["lv"] == 0 and h["c"].isalpha() and not h["i"] and role(h, body) == "maths" \
            and id(h) not in seeds and h.get("cancel") is None                    # (a struck letter is maths)
        if plain(g):
            j = k
            while j < len(line) and plain(line[j]):
                j += 1
            before = line[k - 1] if k > 0 else None
            after = line[j] if j < len(line) else None
            apart = lambda h: h is None or h["c"].isspace() or (h["c"] in ".,;:" and h is after)
            word = "".join(h["c"] for h in line[k:j])
            if j - k >= 2 and apart(before) and apart(after) and word not in FUNCTIONS:
                out.append((k, j))
            k = j
        else:
            k += 1
    return out


def _kind(g, body, seeds, has_char):
    """"seed" (makes a formula), "maths" (joins at either end), "between" (joins only between), or None"""
    if g.get("construct") or g.get("acc") or g.get("cancel") is not None or g.get("drawn") is not None and g["c"] in "|()" \
            or tall_glyph(g):                             # (brackets and a modulus's bars drawn as shapes, a tall
        return "seed"                                     # bracket's glyph: MathType's)
    if g["b"] and (g["c"].isdigit() or g["c"] in "()"):   # (a scheme's mark, "(1)" in bold, is never a formula's: AH
        return None                                       # 2020 Q7 (b)(i)'s set 6 pt after an exponent)
    if g["c"].isspace() or g["c"] in ".,;:":              # (an italic full stop after an italic variable is the sentence's)
        return "between"
    if g["c"] in QUOTES:                                  # quotation marks are the text's, in whatever font (AH Mathematics
        return None                                       # 2025 scheme Q14's “P(x) = −2/x”; a ’ may be a prime)
    if id(g) in seeds:                                    # a variable, a stacked script or its base (⁴₂α)
        return "seed"
    r = role(g, body)
    if r == "maths":
        return "seed" if g["i"] or family(g["f"]) in MATHS_ONLY else "maths"
    if r == "symbol":
        return "seed" if g["c"] in PIECES or not has_char(g["c"]) else "between"
    if g["c"].isdigit() or g["c"] in OPERATORS:
        return "between"
    return None


def accents(glyphs):
    """MathType's accents, each with the glyph it is set over: centred over its width, raised less than an em over its
    baseline (N5 2023's Ḣ, a recurring decimal's dot) -> the glyphs without them, each base a copy holding its "acc\""""
    acc, long = {}, {id(g) for run, _ in over_arrows(glyphs) for g in run}   # (an arrow over several: over_arrows)
    for a in glyphs:
        if a["c"] in ACCENTS and _mathtype_face(a) and id(a) not in long:
            under = [g for g in glyphs if g["c"] not in ACCENTS and not g["c"].isspace()
                     and g["bb"][0] <= centre_x(a) <= g["bb"][2] and 0 < g["y"] - a["y"] < g["sz"]]
            if under:
                acc[id(min(under, key=lambda g: g["y"] - a["y"]))] = a
    if not acc:
        return glyphs
    gone = {id(a) for a in acc.values()}
    return [dict(g, acc=acc[id(g)]) if id(g) in acc else g for g in glyphs if id(g) not in gone]


CANCEL_LONG = 2.0    # em of its glyph: a stroke cancelling it is no longer
CANCEL_OFF = 0.2     # em: and passes this close to its middle


def _cancellable(c):
    """a Latin or Greek letter or a digit ("º", a letter to Python, is no such)"""
    return c.isascii() and c.isalnum() or "α" <= c <= "ω" or "Α" <= c <= "Ω"


def cancels(glyphs, drawings):
    """working struck through by hand: one straight slanting stroke across a letter or digit, through its middle,
    alone over it and joined to no other drawing (old 2007 scheme Q3's "½ m̸v² = GMm̸/r"; a diagram's line meets
    another: old Higher 2010 Q28's line through "30º") -> the glyphs, each struck one a copy holding "cancel": the
    stroke's drawing (tex.py sets it \\cancel)"""
    struck, big, near = {}, max((g["sz"] for g in glyphs), default=0.0), None
    for i, d in drawings:
        items = d.get("items") or []
        if d["k"] != "shape" or len(items) != 1 or items[0][0] != "l":
            continue
        _, x0, y0, x1, y1 = items[0]
        b, length = d["r"], ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
        if abs(x1 - x0) < 1.0 or abs(y1 - y0) < 1.0 or length > CANCEL_LONG * big:
            continue
        cy = lambda g: (g["bb"][1] + g["bb"][3]) / 2
        near = near or _Near(glyphs)
        under = [g for g in near.boxes_in(b[1] - 1, b[3] + 1) if not g["c"].isspace() and b[0] - 1 <= centre_x(g) <= b[2] + 1
                 and b[1] - 1 <= cy(g) <= b[3] + 1]
        if len(under) != 1 or id(under[0]) in struck or not _cancellable(under[0]["c"]):
            continue
        g = under[0]
        off = abs((x1 - x0) * (y0 - cy(g)) - (x0 - centre_x(g)) * (y1 - y0)) / length
        if length <= CANCEL_LONG * g["sz"] and off <= CANCEL_OFF * g["sz"] and \
                not any(j != i and joins(x, y, e) for j, e in drawings for x, y in ((x0, y0), (x1, y1))):
            struck[id(g)] = i
    if not struck:
        return glyphs
    return [dict(g, cancel=struck[id(g)]) if id(g) in struck else g for g in glyphs]


def formulas(glyphs, drawings, body, widest, size, has_char=lambda c: True, where=None):
    """glyphs (with lv) of one piece, its drawings [(index, drawing)] -> (glyphs with each formula replaced by a
    placeholder glyph, the formulas); where: (document, page), to ask whether a formula was said not to be one (by the
    model or by hand); has_char: whether sqa-font has a character (one it lacks, in Symbol, is maths). A course whose
    papers set no formulas (course.json "formulas": false: Computing Science, where text over a rule over text is a
    box of a diagram, a UML class or an entity, never a fraction) has none"""
    if not CONFIG.get("formulas", True):
        return glyphs, []
    glyphs = accents(glyphs)                                    # (an accented glyph is maths: _kind)
    glyphs = cancels(glyphs, drawings)                          # (and a struck one)
    struck = {g["cancel"] for g in glyphs if g.get("cancel") is not None}
    rest_d = [(i, d) for i, d in drawings if i not in struck]   # (a cancel's stroke is no slash, no construct's)
    glyphs = glyphs + drawn_brackets(glyphs, rest_d)
    cons = constructs(glyphs, rest_d, size)
    taken = {id(g) for c in cons for g in c["glyphs"]}
    outlined = {k for c in cons if c.get("outline") for k in c["drawings"]}    # (characters drawn as outlines: _outlined)
    rest = [g for g in glyphs if id(g) not in taken]
    out, found = [], []
    shapes = [(i, d) for i, d in drawings if d["k"] == "shape"]
    for ln in lines.lines(rest + _construct_glyphs(cons, rest, widest, size)):
        kinds = _kinds(ln, body, has_char)
        i = 0
        while i < len(ln):
            if kinds[i] not in ("seed", "maths"):
                out.append(ln[i]); i += 1
                continue
            i, last, end_bracket = _span(ln, kinds, i, out, body, widest)
            members = ln[i:last + 1]
            mathsy = sum(1 for m in range(i, last + 1) if kinds[m] in ("seed", "maths") and not ln[m]["c"].isspace())
            if any(kinds[m] == "seed" for m in range(i, last + 1)) or mathsy >= 2:     # MathType: two glyphs or more
                f = _placeholder(members, len(found), body, where, size)
                if where is not None and _not_formula(where, f):
                    for g in members:                        # said not to be one: back to its glyphs, constructs
                        out.extend(g["construct"]["glyphs"] if g.get("construct") else [g])          # taken apart
                else:
                    _mark_outline(f, shapes, outlined)
                    found.append(f["maths"]); out.append(f)
            else:
                out.extend(members)
            if end_bracket is not None:
                out.append(end_bracket); last += 1
            i = last + 1
    return out, found


OWN_ROW = 0.45   # em under a construct's bar: its own line's baseline lies within this (MathType's 0.22-0.31 em under
                 # the bar, Higher Physics; a denominator's 0.6 em and more)


def _construct_glyphs(cons, rest, widest, size):
    """a placeholder glyph for each construct (a fraction, a root, a tall bracket), on the baseline of the row it
    stands in (the nearest whose baseline lies by its axis), so lines() puts it in its line"""
    rows = lines.rows([g for g in rest if g["dir"] == [1.0, 0.0] and not g["c"].isspace()])
    pseudo, homeless = [], []
    for k, c in enumerate(cons):
        x0, y0, x1, y1 = c["box"]
        sz = statistics.median(g["sz"] for g in c["glyphs"]) if c["glyphs"] else size
        axis = c["axis"] if c["axis"] is not None else (y0 + y1) / 2
        near = lambda r: min(min(abs(g["bb"][0] - x1), abs(g["bb"][2] - x0)) for g in r) <= (widest + 0.5) * sz
        # its row: one beside it whose baseline lies 0.1 em above its axis to 0.7 em below, the nearest to 0.3 em
        # below (a text line's baseline by a fraction's axis), one of brackets alone only where no other is (they
        # join the row they stand against: lines._loose_brackets; 2015 scheme Q1's "s = ½(u + v)t"), one of scripts
        # only where no row of its size is (old AH Mathematics 2015 scheme Q1's "⁵C₂(x²/3)³": the bracket on C's
        # row, not its subscript's); none: there
        home = [r for r in rows if axis - 0.1 * sz <= lines.baseline(r) <= axis + 0.7 * sz and near(r)]
        if not home:                                      # none beside it: its own line, inside it (a tall
            inner = [g for g in c["glyphs"] if g["dir"] == [1.0, 0.0] and not g["c"].isspace()   # bracket's, a root's:
                     and g["c"] not in PIECES and g["c"] not in INTEGRAL_PIECES and g["c"] not in "()[]{}|"]   # "(m = …)"),
            reach = 0.7 if c["axis"] is None else OWN_ROW     # nearer a bar than a denominator ever is
            bars = list(c.get("segs", {}).values())
            beside = lambda g: all(not b[0] <= (g["bb"][0] + g["bb"][2]) / 2 <= b[2] for b in bars)
            home = [r for r in lines.rows(inner) if axis - 0.1 * sz <= lines.baseline(r) <= axis + reach * sz
                    and max(g["sz"] for g in r) >= lines.SCRIPT_SIZE * sz             # (never a part's subscripts,
                    and any(beside(g) for g in r)]                                    #  nor a part: "½" alone)
        base = lines.baseline(min(home, key=lambda r: (all(g["c"] in "()[]{}" for g in r),
                                                       max(g["sz"] for g in r) < lines.SCRIPT_SIZE * sz,
                                                       abs(lines.baseline(r) - axis - 0.3 * sz)))) if home else axis + 0.3 * sz
        pseudo.append({"c": PLACEHOLDER, "f": "construct", "sz": sz, "b": False, "i": False, "col": None, "dir": [1.0, 0.0],
                       "x": x0, "y": round(base, 2), "bb": [x0, y0, x1, y1], "sq": min((g["sq"] for g in c["glyphs"]), default=0),
                       "n": -1 - k, "construct": c})
        if not home:
            homeless.append((pseudo[-1], axis, sz))
    for p, axis, sz in homeless:                          # no text beside it: the line of a construct set against it
        x0, x1 = p["bb"][0], p["bb"][2]                   # (MathType's tall ∫ in pieces before "1/(12 − V) dV = ∫ k dt":
        by = [q for q in pseudo if q is not p and axis - 0.1 * sz <= q["y"] <= axis + 0.7 * sz   # 2019 AH scheme Q13)
              and min(abs(q["bb"][0] - x1), abs(q["bb"][2] - x0)) <= (widest + 0.5) * sz]
        if by:
            p["y"] = min(by, key=lambda q: min(abs(q["bb"][0] - x1), abs(q["bb"][2] - x0)))["y"]
    return pseudo


def _kinds(ln, body, has_char):
    """each glyph of a line's part in a formula (_kind), MathType's text-style words made text"""
    seeds = _italic_seeds(ln, body) | _stacked(ln)
    kinds = [_kind(g, body, seeds, has_char) for g in ln]
    for a, b in _set_apart_words(ln, body, seeds):        # MathType's text style: words are text
        for m in range(a, b):
            kinds[m] = None
    return kinds


def _span(ln, kinds, i, out, body, widest):
    """the formula a seed or maths glyph at ln[i] starts: grown right over formula glyphs and what lies between them,
    then back left over what is set against it; the glyphs it takes back are popped from `out`, and the text's
    brackets round a whole formula are left out of it -> (first, last, the closing bracket left out or None)"""
    start = last = i                                     # grow over formula glyphs and what lies between them;
    k, spaced = i + 1, False                             # digits, operators and brackets set against it with
    while k < len(ln):                                   # no space glyph between are MathType's too
        g = ln[k]
        prev = max((h for h in ln[i:k] if not h["c"].isspace()), key=lambda h: lines.along(h)[1])
        room = widest + (OPERATOR_ROOM if g["c"] in BINARY or prev["c"] in BINARY else 0.0)
        gap = [h for h in ln[i:k + 1] if h["c"].isspace() and lines.along(h)[0] >= lines.along(prev)[1] - 0.01]
        own = lines.along(gap[0])[1] - lines.along(gap[0])[0] if len(gap) == 1 and role(gap[0], body) == "maths" else 0.0
        if lines.along(g)[0] - lines.along(prev)[1] > room * max(g["sz"], prev["sz"]) + own:
            break                                        # (MathType leaves more room round = in display; one
                                                         # space glyph of its own is inside: "+ ¹₀n")
        if g["c"].isspace():
            spaced = True
        elif kinds[k] in ("seed", "maths") or (g["lv"] != 0 and k == last + 1 and g["c"] not in QUOTES):
            last, spaced = k, False
        elif kinds[k] == "between":
            if not spaced:
                last = k
        else:
            break
        k += 1
    while last > i and ln[last]["c"] in ".,;:" and (last + 1 == len(ln) or ln[last + 1]["c"].isspace()):
        last -= 1                                        # a sentence's full stop is not the formula's
    def reaches(a, b):                                   # MathType's spacing, as the growth to the right allows
        room = widest + (OPERATOR_ROOM if a["c"] in BINARY or b["c"] in BINARY else 0.0)
        return lines.along(b)[0] - lines.along(a)[1] <= room * max(a["sz"], b["sz"])
    while i > 0 and out and out[-1] is ln[i - 1] and (_in_number(ln[i - 1], ln[i]) or _base_of(ln[i - 1], ln[i])
                                                       or _prescript(ln, i)
                                                       or (kinds[i - 1] == "between" and not ln[i - 1]["c"].isspace()
                                                           and ln[i - 1]["c"] not in ".,;:" and (_touch(ln[i - 1], ln[i])
                                                           or (_mathtype(ln[i]) and reaches(ln[i - 1], ln[i]))))):
        i -= 1; out.pop()                                # never start inside a number ("0" + ".159"), nor after
                                                         # the base of a script, nor after a sign or bracket set
                                                         # against it (MathType's "−9.8", "(2×"), nor after a
                                                         # prescript ("ₐn_g")
    n = _function_before(ln, i, out)
    if n:                                                # a function name set against it: "sinθ"
        del out[-n:]; i -= n
    depth = sum((g["c"] == "(") - (g["c"] == ")") for g in ln[i:last + 1])
    k = last + 1
    while depth > 0 and k < len(ln) and kinds[k] is not None:    # close the brackets the formula opened
        depth += (ln[k]["c"] == "(") - (ln[k]["c"] == ")")
        if depth == 0:
            last = k
        k += 1
    if depth > 0:                                        # a bracket it cannot close is the text's: "563×10⁻⁹(m)"
        opened = []
        for m in range(i, last + 1):
            if ln[m]["c"] == "(":
                opened.append(m)
            elif ln[m]["c"] == ")" and opened:
                opened.pop()
        if opened and opened[0] < start:                 # (taken going left: the formula starts after it, what
            out.extend(ln[i:opened[0] + 1])              # lies before given back; never ending before its seed:
            i = opened[0] + 1                            # 2017 AH Mathematics Q14's "+(9", read over and over)
            opened = opened[1:]
        cut = opened[0] - 1 if opened else last
        while cut > i and ln[cut]["c"].isspace():
            cut -= 1
        if cut >= i:
            last = cut
    depth = sum((g["c"] == "(") - (g["c"] == ")") for g in ln[i:last + 1])
    while depth < 0 and i > 0 and out and out[-1] is ln[i - 1] and ln[i - 1]["c"] == "(" and reaches(ln[i - 1], ln[i]):
        i -= 1; out.pop(); depth += 1                    # the bracket it closes, set before it: "(y₂ − y₁)/(x₂ − x₁)"
    end_bracket = None
    if last > i + 1 and ln[i]["c"] == "(" and ln[last]["c"] == ")" and role(ln[i], body) == role(ln[last], body) == "text" \
            and all(sum((g["c"] == "(") - (g["c"] == ")") for g in ln[i:m + 1]) > 0 for m in range(i, last)):
        out.append(ln[i]); i += 1; last -= 1             # the text's brackets round a whole formula: "(s–t)"
        end_bracket = ln[last + 1]
    while last + 1 < len(ln) and _in_number(ln[last], ln[last + 1]):
        last += 1                                        # nor end inside one
    return i, last, end_bracket


def _not_formula(where, f):
    from converter.maths_model import not_formula          # (maths_model reads the pages: imported when asked)
    return not_formula(where[0], where[1], f["maths"])


def _mark_outline(f, shapes, outlined=frozenset()):
    """a character drawn as an outline inside the formula (not in the LaTeX): the formula is marked (its own drawings
    taken as outlined characters, _outlined: the 2018 and 2019 papers' formulas; a drawn root sign or bracket is read)"""
    fb = f["maths"]["box"]
    if outlined & set(f["maths"]["drawings"]):
        f["maths"]["outline"] = True
    for k, d in shapes:
        b = d["r"]
        if k in f["maths"]["drawings"] or (b[2] - b[0]) * (b[3] - b[1]) <= 0 or all(it[0] == "re" for it in d["items"]):
            continue                                       # (a rectangle is no character: a graph's grid square, a
                                                           # shaded box behind a formula)
        ix = max(0.0, min(b[2], fb[2]) - max(b[0], fb[0])) * max(0.0, min(b[3], fb[3]) - max(b[1], fb[1]))
        if ix >= OUTLINE_INSIDE * (b[2] - b[0]) * (b[3] - b[1]):
            f["maths"]["outline"] = True


def _mathtype(g):
    """a glyph in a MathType face (no space glyphs between its formula's glyphs: what stands next to it with no space
    glyph between, within MathType's spacing, is the formula's: "3.33×10⁻⁶ × sin 24.0")"""
    return family(g["f"]) in MATHS_ONLY or family(g["f"]) == "symbol" or g["f"].startswith("CIDFont")


def _touch(a, b):
    """b is set against a (no room between them)"""
    return lines.along(b)[0] - lines.along(a)[1] <= TOUCH * max(a["sz"], b["sz"])


def _function_before(ln, i, out):
    """the number of glyphs before ln[i] that are a function name set against it (a word of its own), or 0"""
    for n in range(6, 1, -1):
        if i - n < 0 or len(out) < n or any(out[-n + m] is not ln[i - n + m] for m in range(n)):
            continue
        word = ln[i - n:i]
        if "".join(g["c"] for g in word) in FUNCTIONS and all(g["lv"] == 0 for g in word) \
                and (i - n == 0 or not ln[i - n - 1]["c"].isalpha()) and _touch(word[-1], ln[i]):
            return n
    return 0


LEVEL_SUB = 0.75     # of its letter's size: a glyph this small or smaller, on its baseline right after it, is its subscript


def level_subscripts(glyphs):
    """small letters and digits set on a letter's own baseline right after it (0.6 em of their size apart at most),
    not lowered, brackets round them as small: its subscript (2016 scheme Q7's "T_kelvin = b/λ_peak", the words at 0.58
    of the letters; Higher 2016 scheme's "R(LDR)") -> {id}"""
    out, base, prev = set(), None, None
    for g in sorted((g for g in glyphs if not g["c"].isspace() and g["dir"] == [1.0, 0.0]), key=lambda g: g["bb"][0]):
        if base is not None and (g["c"].isalnum() or g["c"] in "()") and g["sz"] <= LEVEL_SUB * base["sz"] \
                and abs(g["y"] - base["y"]) <= 0.02 * base["sz"] and g["bb"][0] - prev["bb"][2] <= 0.6 * g["sz"]:
            out.add(id(g))
        else:
            base = g if g["c"].isalpha() else None
        prev = g
    return out


def _base_of(a, b):
    """a is the base of script b: on the baseline, touching it"""
    return a["lv"] == 0 and b["lv"] != 0 and not a["c"].isspace() \
        and lines.along(b)[0] - lines.along(a)[1] < TOUCH * b["sz"]


def _prescript(ln, i):
    """ln[i - 1] is a script set against ln[i] as its prescript: before it, touching it, with no base of its own
    (the refractive index from air to glass, ₐn_g)"""
    a, b = ln[i - 1], ln[i]
    return a["lv"] != 0 and b["lv"] == 0 and not a["c"].isspace() and _touch(a, b) and \
        not (i >= 2 and _base_of(ln[i - 2], a))


def _in_number(a, b):
    """b follows a inside one number: both digits or decimal points, touching (a tenth of an em apart at most)"""
    num = lambda g: g["c"].isdigit() or g["c"] in ".·∙"
    return num(a) and num(b) and a["lv"] == b["lv"] and lines.along(b)[0] - lines.along(a)[1] < 0.1 * b["sz"]


def _number(g, body):
    """a digit (or decimal point) of the text face: MathType's "Number" style, set at NUMBER of the maths size"""
    return (g["c"].isdigit() or g["c"] in ".,·") and role(g, body) == "text"


def scaled(g):
    """a glyph MathType scales to what it holds or stands beside (a bracket, a big operator, a radical sign, a tall
    bracket's or integral's piece): never a formula's size (∑'s 18 pt in "∑(r² + ⅓r)", "(−3x)⁴"'s 10.9 pt brackets
    round its 8.3 pt letters)"""
    return g["c"] in "()[]{}|√" or g["c"] in lines.BIG_OPS or g["c"] in PIECES or g["c"] in INTEGRAL_PIECES


def sized(glyphs):
    """the glyphs a formula's size and baseline go by: never what MathType scales (scaled), unless the rest are its
    limits alone, smaller and one over the other, set after it or over and under it (an evaluation's "]" with its "t"
    over its "0", what it closes a formula of its own: old AH Physics 2012 scheme Q2; a lone "∫₀ᵗ"; an ∫ with π/8
    over it and 0 under it, 2024 AH Mathematics scheme Q8), or there is nothing else"""
    plain = [g for g in glyphs if not scaled(g)]
    big = [g for g in glyphs if scaled(g) and g["c"] not in "([{√"]     # (what takes limits: a closing bracket, a big
    if not plain or not big or max(g["sz"] for g in plain) >= 0.8 * max(b["sz"] for b in big):   # operator; never a
        return plain or glyphs                                          # radical sign before its radicand)
    end = max(b["bb"][2] for b in big)
    limit = lambda g: g["bb"][0] >= end - 0.5 or any(b["bb"][0] <= (g["bb"][0] + g["bb"][2]) / 2 <= b["bb"][2]
                                                      and (g["bb"][3] <= b["bb"][1] + 0.5 or g["bb"][1] >= b["bb"][3] - 0.5)
                                                      for b in big)
    if all(limit(g) for g in plain) and any(a["bb"][0] < b["bb"][2] and b["bb"][0] < a["bb"][2]
                                            and abs(a["y"] - b["y"]) > 0.5 * a["sz"] for a in plain for b in plain):
        return glyphs
    return plain


def _arrow_length(gs, sz):
    """its arrows' printed length (em of its size, their median: N5 2014 scheme's "88 → 44 → 22" set in 16 pt arrows,
    1.33 em), where one differs from what MathJax draws by ARROW_KEEP or more (an arrow with extenders is a long one)
    -> length or None"""
    lengths, off = [], False
    for g in gs:
        if g["c"] not in HEADS:
            continue
        a0, a1 = lines.along(g)
        grown = True
        while grown:                                              # (the shaft's pieces either side, set against it)
            grown = False
            for h in gs:
                if h["c"] == "⎯" and abs(h["y"] - g["y"]) < 0.5:
                    b0, b1 = lines.along(h)
                    if (b0 < a0 and b1 > a0 - 0.3 * g["sz"]) or (b1 > a1 and b0 < a1 + 0.3 * g["sz"]):   # (or under it)
                        a0, a1, grown = min(a0, b0), max(a1, b1), True
        length = (a1 - a0) / sz
        long = (a1 - a0) - (lines.along(g)[1] - lines.along(g)[0]) > 0.5
        lengths.append(length)
        off |= abs(length - (LONG_ARROW if long else ARROW)) >= ARROW_KEEP
    return round(statistics.median(lengths), 2) if off else None


def _placeholder(members, k, body="", where=None, text_size=None):
    gs, draws = [], []
    for g in members:
        if g.get("construct"):
            gs += g["construct"]["glyphs"]; draws += g["construct"]["drawings"]
            draws += [h["cancel"] for h in g["construct"]["glyphs"] if h.get("cancel") is not None]
            draws += [h["drawn"] for h in g["construct"]["glyphs"] if h.get("drawn") is not None]   # (a slash or
                                                                 # bracket drawn in a part: "324/(1 − ⅓)", 2016 AH)
            draws += [h["ring"] for h in g["construct"]["glyphs"] if "ring" in h]
        elif g.get("drawn") is not None:
            draws.append(g["drawn"])                             # a bracket drawn as a shape
            gs.append(g)
        elif not g["c"].isspace():
            gs.append(g)
            if g.get("cancel") is not None:
                draws.append(g["cancel"])                        # (the stroke cancelling it)
            if "ring" in g:
                draws.append(g["ring"])                          # (a circled number's circle: page._circled)
            if g.get("acc"):
                gs.append(g["acc"])                              # (its accent: tex.py pairs them again)
    on_line = [g for g in members if not g["c"].isspace()]
    a0 = min(lines.along(g)[0] for g in on_line)                  # its extent along the line
    a1 = max(lines.along(g)[1] for g in on_line)
    boxes = [g["bb"] for g in on_line] + [g["bb"] for g in gs]
    box = [min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)]
    lead = max(sized(on_line), key=lambda g: g["sz"])               # (its levels are its line's: its largest
    base = [g for g in on_line if g["lv"] == lead["lv"]] or on_line  # glyph's is its base)
    first = min(base, key=lambda g: lines.along(g)[0])
    ox, oy = first["x"], first["y"]                                # its origin: where its first glyph starts
    if first is not on_line[0] and first.get("construct") is None:
        c, s = first["dir"]
        shift = lines.along(first)[0] - a0                          # back along the line to the formula's start
        ox, oy = ox - c * shift, oy - s * shift
    y = statistics.median(g["y"] for g in base)
    # its size: its maths faces' (variables, operators) on its line, not an arrow a scheme prints large (N5 2014's
    # "88 → 44 → 22"); none there, its fractions' and roots' full-size glyphs' (never a fraction's own median: 1/36's
    # is its digits'); only numbers, theirs at NUMBER of it; an arrow alone, its own. Its numbers' share of it:
    # MathType's NUMBER, or 1.0 where they are nearer its letters' size (most schemes')
    # (never its subscripts on the line, nor what MathType scales: scaled(); its full-size glyphs alone, not letters
    # set smaller on its line: "Imax"'s "max", lowered too little to be a script)
    subs = level_subscripts(base)
    kept = {id(g) for g in sized(base)}
    plain = [g for g in base if not g.get("construct") and id(g) not in subs and id(g) in kept]
    inner = [h for g in base if g.get("construct") for h in sized(g["construct"]["glyphs"])]
    if plain or any(h["c"] not in lines.BIG_OPS and h["sz"] >= FULL * max(k["sz"] for k in inner) / 1.5 for h in inner):
        inner = [h for h in inner if h["c"] not in lines.BIG_OPS]    # (a big operator's 1.5 em is no size of the
                                                                     # formula's, but where it has nothing else)
    top = max((h["sz"] for h in inner), default=0.0)
    full = [h for h in inner if h["sz"] >= FULL * top]
    letters = [g for g in plain + full if not _number(g, body) and g["c"] not in ARROWS]
    lead = max(letters, key=lambda g: g["sz"], default=None)      # (smaller letters off its largest's baseline are
    maths = [g["sz"] for g in letters if g["sz"] >= 0.8 * lead["sz"] or abs(g["y"] - lead["y"]) <= 0.02 * lead["sz"]] \
        if lead else []                                            # scripts it did not see: "Imax"'s "max"; "[u⁵]₁/₂"'s
                                                                   # limit; a large ε beside the rest is no size)
    numbers = [g["sz"] for g in plain if _number(g, body)] or [h["sz"] for h in full if _number(h, body)]
    sz = statistics.median(maths) if maths else statistics.median(numbers) / NUMBER if numbers else \
        statistics.median(g["sz"] for g in base)
    share = 1.0 if maths and numbers and statistics.median(numbers) / sz >= (NUMBER + 1) / 2 else NUMBER
    if text_size and not plain and inner and all(_number(h, body) for h in inner) \
            and max(h["sz"] for h in inner) <= CASE * text_size \
            and formula_face(where, [g for g in gs if g["c"].isdigit()]) != "serif":
        sz = text_size / NUMBER                   # a case fraction: numbers set small in a line of text ("½N₂(g)":
                                                  # Higher Chemistry's equations) are its scripts, a text-style
                                                  # fraction at its size, as the "½" of "1½" is (never a serif
                                                  # scheme's fraction set tight on its bar: old AH Mathematics')
    arrow = _arrow_length(gs, sz)
    own = [g["sz"] / (share if _number(g, body) else 1.0) for g in gs if g["c"].isalnum()]   # each letter and digit
                                                                                                # at maths size
    small = [s for s in own if 0.4 * sz <= s < 0.8 * sz]                         # (a script's size: its scripts'
    small = [s for s in small if s >= 0.9 * max(small)]                          # own, not their scripts': "E_k"
    ss = round(statistics.median(small) / sz, 2) if small else None              # before") share of it
    # its digits' face: Times's (as the Word schemes print them) where most of its digits are printed in a serif face,
    # else the house font's (MathType's Trebuchet); its upright letters': the house font's where most are printed in a
    # sans face (typed in Trebuchet: units, nuclides, the 2022 Higher paper's decay series), else Termes's (Times's)
    serif = formula_face(where, [g for g in gs if g["c"].isdigit()]) == "serif"
    sans = formula_face(where, [g for g in gs if len(g["c"]) == 1 and g["c"].isalpha() and not g.get("i")
                                and (g["c"].isascii() or "\u0391" <= g["c"] <= "\u03c9")]) == "sans"
    f = {"glyphs": sorted(g["n"] for g in gs), "drawings": sorted(set(draws)), "box": box, "y": y,
         "size": sz, **({"ss": ss} if ss and abs(ss - SCRIPT) >= SCRIPT_KEEP else {}),
         **({"digits": "serif"} if serif else {}), **({"letters": "sans"} if sans else {}),
         **({"num": share} if share != NUMBER else {}), **({"arrow": arrow} if arrow else {}), "w": round(a1 - a0, 2), "h": round(y - box[1], 2), "d": round(box[3] - y, 2), "k": k,
         "text": "".join(g["c"] for g in sorted(gs, key=lambda g: lines.along(g)[0])),
         "chars": {g["n"]: g["c"] for g in gs},            # as read (a raised full stop is "·")
         "drawn": [{k: v for k, v in g.items() if k != "lv"} for g in gs if g.get("drawn") is not None]}
    return {"c": PLACEHOLDER, "f": "maths", "sz": sz, "b": False, "i": False, "col": None, "dir": on_line[0]["dir"],
            "x": ox, "y": oy, "bb": box, "adv": a1 - a0, "sq": min(g["sq"] for g in on_line), "n": -1000 - k, "lv": 0,
            "maths": f}
