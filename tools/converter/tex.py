"""A formula's LaTeX (docs/converter.md, "Lines, runs and maths").

  latex(formula, page, size) -> (tex, expect): the formula maths.py found (its glyphs and drawn rules on that page)
  as LaTeX, and what MathJax must typeset for it to be right: [(character, place, x, y)] with place its position in
  the structure, as tools/mathcheck.mjs reports it ("" on the baseline, "sup", "sub", "num", "den", "rad" joined by
  "/"), y its baseline's offset from the formula's (pt, down; None for a tall bracket) and size the glyph's printed
  size as a share of the formula's (None where MathJax sets its own: brackets, radicals, big operators, accents).

Read outside in: the widest rule is a fraction bar (glyphs above and below it within its width) or a root's vinculum
(a √ at its left end; what sits under it is the radicand); what is left beside it is a line. A line's baseline is
that of its largest glyphs; smaller glyphs above or below it are scripts of the glyph before them (or, set before
their base and stacked, prescripts: ²³⁸₉₂U). Bracket pieces stacked at one x are one tall bracket (\\left( \\right)).
Italic letters are variables; upright letters are \\mathrm (units, labels, function names); upright Greek (the Symbol
font's) is \\mathrm{λ}; a gap of a word space between two operands keeps a space, a wider one \\quad.
"""
import math, re, statistics, unicodedata
from converter.maths import NUMBER, stepped, FUNCTIONS, BAR_MAX, BRACKET, ACCENTS, INTEGRAL_PIECES, OVER_HEADS, drawn_surd, with_scripts, tall_glyph, \
    segments, radicals, stacks, bracket_of, surd_before, overlined, accents, level_subscripts, cancels, over_arrows, \
    limits_of, sized, joined_rows
from converter.symbols import BINARY, RELATIONS, canon as _canon
from converter.geometry import centre_x

SYMBOL_TEX = {"×": r"\times", "→": r"\rightarrow", "←": r"\leftarrow", "≈": r"\approx", "≤": r"\le", "≥": r"\ge",
              "±": r"\pm", "∓": r"\mp", "∝": r"\propto", "·": r"{\cdot}", "∙": r"{\cdot}", "⋅": r"{\cdot}", "−": "-",
              "–": "-", "∞": r"\infty", "°": r"^{\circ}", "⇒": r"\Rightarrow", "∑": r"\sum", "∫": r"\int", "≠": r"\ne",
              "÷": r"\div", "∴": r"\therefore", "′": "'", "%": r"\%", "{": r"\{", "}": r"\}", "&": r"\&", "#": r"\#",
              "_": r"\_", "~": r"\sim", "∼": r"\sim", "√": r"\surd", "∆": r"\Delta", "Δ": r"\Delta", "ℏ": r"\hbar",
              "∘": r"\circ", "⊗": r"\otimes", "⊙": r"\odot", "↑": r"\uparrow", "↓": r"\downarrow", "∠": r"\angle",
              "…": r"\ldots", "≡": r"\equiv", "∂": r"\partial", "∇": r"\nabla", "|": r"\vert", "\\": r"\backslash",
              "⟶": r"\longrightarrow", "⟹": r"\Longrightarrow", '"': r'\text{"}',   # (a quote: in maths a double prime)
              "↿": r"\upharpoonleft", "⇂": r"\downharpoonright", "⥮": r"\upharpoonleft\!\downharpoonright"}   # (an
              # orbital box's electrons, one or a pair: old AH Chemistry's, set in Cambria Math)
LONG = {"→": "⟶", "⇒": "⟹"}   # an arrow printed long (its head after a shaft of extenders) and its long form
LEFT, RIGHT = {"(": r"\left(", "[": r"\left[", "{": r"\left\{"}, {")": r"\right)", "]": r"\right]", "}": r"\right\}"}
BIG_OPS = {"∫": r"\int", "∑": r"\sum", "∏": r"\prod", "∮": r"\oint"}


def _large(op, body):
    """a big operator printed large (BIG times its line or more: MathType's 1.5 em) in display style, the rest of its
    formula as it was: \\mathop{\\displaystyle\\int} (MathJax draws it in Symbol's shape at 1.5 em: mathjax_glyphs.py);
    one stacked from pieces (_integrals: MathType's around a fraction, 2.9 em in 2016 AH scheme Q13), as tall as its
    pieces' boxes, at the size switch nearest its height, \\mathop{\\huge\\displaystyle\\int} (its limits as they were;
    a glyph's box is no measure of its ink)"""
    tall = (op["bb"][3] - op["bb"][1]) / (LARGE_OP * body) if body and op.get("stacked") else 1.0
    switch = min(SIZE_SWITCHES, key=lambda s: abs(math.log(s[1] / tall)))[0] if tall >= SIZE_SWITCHES[0][1] - 0.1 else ""
    return r"\mathop{" + switch + r"\displaystyle" + BIG_OPS[op["c"]] + "}"


LARGE_OP = 1.53        # em: a display operator's height (Symbol's ∫ at 1.5 em: shared/mathjax/glyphs.json "largeop")
SIZE_SWITCHES = ((r"\large", 1.2), (r"\Large", 1.44), (r"\LARGE", 1.728), (r"\huge", 2.074), (r"\Huge", 2.488))

BIG = 1.2              # a big operator this much larger than its line's text has its limits over and under it
                       # (MathType's ∫ in the AH schemes, "s = ∫₀⁸ v dt": the ∫ at 1.5 em, 31 pt from limit to limit;
                       # MathJax's \int\limits 29 pt, in display style 35)
TIGHT = 0.08           # em: a dash closer than this to both its neighbours joins them ("s–t"): no binary spacing
FULL = 0.85            # share of the formula's size: a glyph this big or bigger is set at full size (not a script's)
QUAD = 1.0             # em: a gap wider than this between two items is a quad (\quad)
RAISED = 0.45          # em: a small fraction's bar this far over its line's baseline or more: an exponent
LOWERED = 0.1          # em: and this far under it or more: a subscript
SPACE = 0.22           # em: a gap wider than this is a space (\ ), except by an operator (MathJax spaces those)
SIGNS = "+−-±∓"        # operators MathJax takes for a sign, spacing nothing, when they open a formula


def canon(c):
    """a character as both sides are compared: maths italic letters as letters, minus signs, dots and spaces alike"""
    c = unicodedata.normalize("NFKC", c)
    return _canon(c).replace("-", "−").replace("–", "−").replace("⟶", "→").replace("⟹", "⇒").replace("⥮", "↿⇂")


TEX_FUNCTIONS = {"sin", "cos", "tan", "sec", "cot", "csc", "sinh", "cosh", "tanh", "arcsin", "arccos", "arctan", "log",
                 "ln", "lg", "exp", "lim", "max", "min", "det", "arg"}    # MathJax's own; others as \\operatorname (cosec)
_BY_LENGTH = sorted(FUNCTIONS, key=lambda n: (-len(n), n))


def _upright(word, text=True):
    """an upright word's LaTeX: function names as operators (\\cos, \\operatorname{cosec}; the longest first, and run
    together as MathType sets them, "lnsin", or after one letter, "isin" in r(cos θ + i sin θ)), any other word
    \\text{} (three letters or more, where text) or \\mathrm{} ("sine", "since": a name with letters after it is a word)"""
    parts, k = [], 0
    while k < len(word):
        name = next((n for n in _BY_LENGTH if word.startswith(n, k)), None)
        if name:
            parts.append(name)
            k += len(name)
        elif parts and parts[-1] not in FUNCTIONS:
            parts[-1] += word[k]
            k += 1
        else:
            parts.append(word[k])
            k += 1
    names = [n in FUNCTIONS for n in parts]
    if any(names) and names[-1] and all(n or len(t) == 1 for n, t in zip(names, parts)):
        return "".join((("\\" + t) if t in TEX_FUNCTIONS else r"\operatorname{" + t + "}") if n else r"\mathrm{" + t + "}"
                       for n, t in zip(names, parts))
    return (r"\text{" if text and len(word) >= 3 else r"\mathrm{") + word + "}"


_FUNCTION = re.compile(r"(?:\\mathrm\{[A-Za-z]\})*(?:\\([a-z]+)|\\operatorname\{([a-z]+)\})(?:[\^_]\{.*\})*")


def _is_function(piece):
    """a piece of a line that is a function name (with its scripts): MathJax spaces it itself"""
    m = _FUNCTION.fullmatch(piece)
    return bool(m) and (m.group(1) or m.group(2)) in FUNCTIONS


def _greek(c):
    return "Ͱ" <= c <= "Ͽ"


def _italic(g):
    return g["i"] or "\U0001d400" <= g["c"] <= "\U0001d7ff"


def _bold(g):
    """a letter printed bold (a vector's i, j, k: AH Mathematics 2016 Q14): \\mathbf, \\boldsymbol where italic"""
    return bool(g.get("b")) and unicodedata.normalize("NFKC", g["c"])[:1].isalpha()


def bold_form(c):
    """a letter as its mathematical bold character (i -> 𝐢), as MathJax names a bold glyph: the maths check compares
    letters so, their weight with them (checks.by_place)"""
    m = re.fullmatch(r"(?:LATIN|GREEK) (SMALL|CAPITAL) LETTER (\w+)", unicodedata.name(c, ""))
    try:
        return unicodedata.lookup(f"MATHEMATICAL BOLD {m.group(1)} {m.group(2)}") if m else c
    except KeyError:
        return c


def _want(g):
    """a glyph as the maths check expects MathJax to set it (canon; a bold letter as its bold form)"""
    c = canon(g["c"])
    return bold_form(c) if _bold(g) and len(c) == 1 else c


def _cy(g):
    return (g["bb"][1] + g["bb"][3]) / 2


def _bars(ds):
    """a formula's bars: a rule drawn in steps is one bar (maths.stepped), its pieces kept in it ("pieces")"""
    out = []
    for ids, d in stepped([(k, d) for k, d in enumerate(ds) if d["k"] == "h" and d["r"][3] - d["r"][1] <= BAR_MAX]):
        out.append(d if len(ids) == 1 else {**d, "pieces": [ds[k] for k in ids]})
    return out


def _without(ds, bar):
    """the drawings but a bar (and its pieces, a stepped bar's)"""
    pieces = {id(p) for p in bar.get("pieces", [])}
    return [d for d in ds if d is not bar and id(d) not in pieces]


def latex(f, page, size):
    size = f.get("size") or size                             # the formula's own size (a scheme's working is scaled)
    by_n = {g["n"]: g for g in page["glyphs"]}
    chars = f.get("chars", {})
    gs = [{**by_n[n], "c": chars.get(n, by_n[n]["c"])} for n in f["glyphs"] if n in by_n]
    gs += f.get("drawn", [])                                 # brackets drawn as shapes
    gs = [g for g in gs if not g["c"].isspace()]
    over = {id(g) for run, _ in over_arrows(gs) for g in run}   # (an arrow over several glyphs: _line makes it a token)
    gs = _integrals(_long_arrows(accents(gs), skip=over))
    gs = cancels(gs, [(i, page["drawings"][i]) for i in f["drawings"]])     # (struck through: \\cancel, its stroke
    struck = {g["cancel"] for g in gs if g.get("cancel") is not None}       # no rule of the formula's)
    ds = [(i, s) for i in f["drawings"] if i not in struck for s in segments(page["drawings"][i])]
    for idx, bar, sign, bars in radicals([(i, page["drawings"][i]) for i in f["drawings"] if i not in struck]):   # a root drawn with its
        ds = [(i, d) for i, d in ds if i not in idx]           # vinculum: its drawings (every segment of them) make one
        ds.append((None, {"k": "h", "r": bar, "items": [], "sign": sign}))   # bar, the rules they hold besides theirs
        ds += [(None, b) for b in bars]
    ds = [d for _, d in ds]
    if not gs:                                               # (a formula drawn in outlines alone: the model reads it)
        return "", []
    box = f.get("box")                                       # the page's other rules over the formula: never a bar
    if box:                                                  # of it, but a matrix holds none between its rows
        ds += [{"k": "rule", "r": d["r"]} for i, d in enumerate(page["drawings"]) if d["k"] == "h"
               and i not in f["drawings"] and box[0] <= d["r"][0] and d["r"][2] <= box[2] and box[1] <= d["r"][1] <= box[3]]
    expect = []
    tex = _block(gs, ds, "", expect, size)
    base = f["y"]
    expect = [(c, p, x, None if y is None else y - base, None if s is None else s / size) for c, p, x, y, s in expect]
    return prescripts(tex.strip()), expect


def _integrals(gs):
    """a tall integral drawn in pieces, ⌠ over ⎮ over ⌡ at one x (AH Mathematics 2019, 2022 and 2025 schemes'
    ∫ of a fraction), as one ∫ over their height, sized so that it is a big operator (_big_ops: its limits over and
    under it)"""
    pieces = sorted((g for g in gs if g["c"] in INTEGRAL_PIECES), key=lambda g: g["bb"][1])
    if not pieces:
        return gs
    stacks_, out = [], [g for g in gs if g["c"] not in INTEGRAL_PIECES]
    for g in pieces:
        st = next((s for s in stacks_ if abs(s[0]["bb"][0] - g["bb"][0]) < 1.5 and s[-1]["c"] != "⌡"
                   and g["bb"][1] - s[-1]["bb"][3] < 0.5 * g["sz"]), None)
        (st.append(g) if st is not None else stacks_.append([g]))
    for st in stacks_:
        top, bot = min(g["bb"][1] for g in st), max(g["bb"][3] for g in st)
        x0, x1 = min(g["bb"][0] for g in st), max(g["bb"][2] for g in st)
        out.append({**st[0], "c": "∫", "bb": [x0, top, x1, bot], "y": st[-1]["y"], "sz": (bot - top) / 1.1, "stacked": True})
    return out


def _long_arrows(gs, skip=()):
    """an arrow's head after a shaft of extenders "⎯" (Symbol draws a long arrow in pieces: old Higher 2010 P1's
    "⎯⎯→") as one long arrow from the shaft's start, \\longrightarrow; its extenders left out (skip: an arrow set
    over glyphs)"""
    out, shaft = [], set()
    for g in gs:
        if g["c"] in LONG and id(g) not in skip:
            x0, grown = g["bb"][0], True
            while grown:
                grown = False
                for h in gs:
                    if h["c"] == "⎯" and id(h) not in shaft and id(h) not in skip and abs(h["y"] - g["y"]) < 0.5 and h["bb"][0] < x0 and \
                            h["bb"][2] > x0 - 0.3 * g["sz"]:              # (set against it or under it: MathType
                                                                          #  overlaps a head and its last piece)
                        x0, grown = h["bb"][0], True
                        shaft.add(id(h))
            if x0 < g["bb"][0]:
                g = {**g, "c": LONG[g["c"]], "x": x0, "bb": [x0] + g["bb"][1:]}
        out.append(g)
    return [g for g in out if id(g) not in shaft]


def _group(t, k):
    """the TeX argument at k -> (its content, the index after it) or (None, k)"""
    if k >= len(t):
        return None, k
    if t[k] == "{":
        depth = 0
        for j in range(k, len(t)):
            depth += (t[j] == "{") - (t[j] == "}")
            if depth == 0:
                return t[k + 1:j], j + 1
        return None, k
    if t[k] == "\\":
        m = re.match(r"\\[A-Za-z]+|\\.", t[k:])
        return m.group(0), k + len(m.group(0))
    return t[k], k + 1


def _base(t, k):
    """the atom a prescript stands before, at k: a command with its argument ("\\mathrm{He}"), a group or a character"""
    if k >= len(t) or t[k] in " ^_}&":
        return None, k
    if t[k] == "\\":
        m = re.match(r"\\[A-Za-z]+", t[k:])
        if not m:
            return None, k
        end = k + len(m.group(0))
        if end < len(t) and t[end] == "{":
            arg, end2 = _group(t, end)
            if arg is not None:
                return t[k:end2], end2
        return m.group(0), end
    if t[k] == "{":
        arg, end = _group(t, k)
        return (arg, end) if arg is not None else (None, k)
    return t[k], k + 1


def prescripts(t):
    """{}^{a}_{b}X as \\prescript{a}{b}{X} (mathtools): TeX sets scripts after an empty base flush left, MathType and
    the papers flush right, against the atom ("²⁰⁸₈₂Pb": the 82 under the 08)"""
    out, i = [], 0
    while True:
        j = t.find("{}", i)
        if j < 0:
            out.append(t[i:])
            return "".join(out)
        k, sup, sub = j + 2, None, None
        while k < len(t) and t[k] in "^_":
            arg, end = _group(t, k + 1)
            if arg is None:
                break
            if t[k] == "^":
                sup = arg
            else:
                sub = arg
            k = end
        base, end = _base(t, k)
        if (sup is None and sub is None) or base is None:
            out.append(t[i:j + 2]); i = j + 2
            continue
        out.append(t[i:j] + r"\prescript{" + (sup or "") + "}{" + (sub or "") + "}{" + base + "}")
        i = end


MATRIX_ROW = 0.5       # em: baselines further apart than this are a matrix's rows
COLUMN_GAP = 0.45      # em: a gap this wide down every row of a matrix parts its columns (MathType: ~0.9 em)
ENVIRONMENT = {"(": "pmatrix", "[": "bmatrix"}
CLOSES = {"(": ")", "[": "]"}


def _sides(gs):
    """the tall brackets of a formula's part, each {k, x0, x1, top, bot, ids}: pieces stacked at one x (⎛⎜⎝), or one
    bracket glyph two lines tall or more (drawn by MathType as a shape: drawn_brackets)"""
    out = []
    pieces = [g for g in gs if "tok" not in g and g["c"] in BRACKET]
    for st in stacks(pieces):
        kind = bracket_of(st)
        if kind in ENVIRONMENT or kind in CLOSES.values():
            out.append({"k": kind, "x0": min(g["bb"][0] for g in st), "x1": max(g["bb"][2] for g in st),
                        "top": min(g["bb"][1] for g in st), "bot": max(g["bb"][3] for g in st), "ids": {id(g) for g in st}})
    for g in gs:
        if "tok" not in g and g["c"] in "()[]" and g["bb"][3] - g["bb"][1] >= 1.6 * g["sz"]:
            out.append({"k": g["c"], "x0": g["bb"][0], "x1": g["bb"][2], "top": g["bb"][1], "bot": g["bb"][3], "ids": {id(g)}})
    return sorted(out, key=lambda s: s["x0"])


def _items(gs, ds, size, held=()):
    """a matrix's content as items on its lines: each fraction (its bar, the nearest line over it and under it, the
    fractions and bracket pairs inside it taken in: the narrowest first, so "1/√(1 − v²/c²)" is one item, and
    "[2·99×10⁸]²/[3·0×10⁸]²") one item on the line its bar is the axis of; each root (its sign and bar, its radicand)
    one on its radicand's line; each other glyph one, by its baseline, full-size by the largest of them all (a raised
    minus is a small one) -> [{"gs", "ds", "y", "x0", "x1", "full"}]; held: the bracket pairs' items"""
    found, taken = list(held), set()
    centre_y = lambda it: (min(g["bb"][1] for g in it["gs"]) + max(g["bb"][3] for g in it["gs"])) / 2
    for bar in sorted(_bars(ds), key=lambda d: d["r"][2] - d["r"][0]):
        y = (bar["r"][1] + bar["r"][3]) / 2
        x0, x1 = bar["r"][0], bar["r"][2]
        near = lambda cx, cy: x0 - 0.5 <= cx <= x1 + 0.5 and y - NUM_REACH * size < cy < y + DEN_REACH * size
        part = [g for g in gs if id(g) not in taken and near(centre_x(g), _cy(g))]
        inner = [it for it in found if near((it["x0"] + it["x1"]) / 2, centre_y(it))]
        surd = surd_before([g for g in gs if id(g) not in taken], x0, y)
        if bar.get("sign") or surd:                       # a root: its radicand the first line under its bar
            under = [g for g in part if _cy(g) > y and g not in surd]
            under = [g for g in under if g["bb"][1] <= min(h["bb"][1] for h in under) + LINE * size] if under else []
            below = [it for it in inner if centre_y(it) > y]
            got = under + list(surd) + [g for it in below for g in it["gs"]]
            if not got:
                continue
            taken |= {id(g) for g in got}
            found = [it for it in found if not any(it is i for i in below)]
            found.append({"gs": got, "ds": [bar] + [d for it in below for d in it["ds"]], "full": None,   # (on its
                          "y": max(g["y"] for g in under) if under else max((it["y"] for it in below), default=y + 0.8 * size),   # radicand's line: a fraction's, √(GM/R³))
                          "x0": min([x0] + [g["bb"][0] for g in got]), "x1": max([x1] + [g["bb"][2] for g in got])})
            continue
        over = [g for g in part if _cy(g) < y]            # (the nearest line on each side: a matrix's fractions
        under = [g for g in part if _cy(g) > y]           # stand over one another, row on row)
        over = [g for g in over if g["bb"][3] >= max(h["bb"][3] for h in over) - LINE * size]
        under = [g for g in under if g["bb"][1] <= min(h["bb"][1] for h in under) + LINE * size]
        inner = [it for it in inner if (centre_y(it) < y and (not over or it["gs"][0]["bb"][3] >= min(g["bb"][1] for g in over) - LINE * size))
                 or (centre_y(it) > y and (not under or min(g["bb"][1] for g in it["gs"]) <= max(g["bb"][3] for g in under) + LINE * size))]
        if (over or any(centre_y(it) < y for it in inner)) and (under or any(centre_y(it) > y for it in inner)):
            got = over + under + [g for it in inner for g in it["gs"]]
            taken |= {id(g) for g in over + under}
            found = [it for it in found if not any(it is i for i in inner)]
            found.append({"gs": got, "ds": [bar] + [d for it in inner for d in it["ds"]], "y": y + 0.3 * size, "full": None,
                          "x0": min([x0] + [g["bb"][0] for g in got]), "x1": max([x1] + [g["bb"][2] for g in got])})
    rest = [g for g in gs if id(g) not in taken]
    top = max([g["sz"] for g in gs if g["c"] not in BIG_OPS] + [g["sz"] for it in found for g in it["gs"]], default=size)
    for it in found:                                      # (a fraction set small, an exponent's ½, is no line of its
        if it["full"] is None:                            # own: 2017 AH Mathematics scheme Q6's "(1 − u²)^½")
            it["full"] = max(g["sz"] for g in it["gs"]) >= 0.8 * top
    return found + [{"gs": [g], "ds": [], "y": g["y"], "full": g["sz"] >= 0.8 * top and g["c"] not in BIG_OPS,
                     "x0": g["bb"][0], "x1": g["bb"][2]} for g in rest]     # (a big operator, set large and low, is no
                                                                            # line of its own: 2016 scheme Q9's ∫)


LINE = 0.6             # em: a fraction's or a root's part in a matrix is the line within this of its bar's side
NUM_REACH, DEN_REACH = 1.1, 1.5     # em: a fraction's parts within a matrix (maths.NUM, maths.DEN)


def _matrices(gs, ds, path, expect, size):
    """matrices and column vectors: a tall bracket facing its pair round items on two lines or more (MathType's
    rows: a fraction is one item on its bar's line, so "(1/x − 3x)" is one line) -> one token each,
    \\begin{pmatrix} … \\end{pmatrix} ([ ]: bmatrix), its rows by their baselines, its columns where a gap runs down
    every row, each cell read as a formula (_block); the glyphs and rules it holds taken out -> (gs, ds)"""
    sides, pairs, open_ = _sides(gs), [], []
    for s in sides:                                        # paired as they nest, each with the nearest open bracket
        if s["k"] in ENVIRONMENT:                          # of its kind and height
            open_.append(s)
            continue
        k = next((k for k in range(len(open_) - 1, -1, -1) if CLOSES[open_[k]["k"]] == s["k"]
                  and abs(s["top"] - open_[k]["top"]) < 0.3 * size and abs(s["bot"] - open_[k]["bot"]) < 0.3 * size), None)
        if k is not None:                                  # (only it: one opened later may be on another row,
            pairs.append((open_.pop(k), s))                # 2018 scheme Q11's cells)
    paired = {id(s) for pair in pairs for s in pair}
    within = lambda a, b: b[0]["x1"] <= a[0]["x0"] and a[1]["x1"] <= b[1]["x0"] \
        and b[0]["top"] < (a[0]["top"] + a[0]["bot"]) / 2 < b[0]["bot"]     # (inside it, not under it: a
                                                                           # denominator's, 2019 scheme Q17)
    for left, right in pairs:
        if any(left["x1"] <= s["x0"] and s["x1"] <= right["x0"] and id(s) not in paired for s in sides):
            continue                                       # (a lone tall bracket inside)
        inner = [g for g in gs if id(g) not in left["ids"] | right["ids"] and "tok" not in g
                 and left["x1"] - 0.5 <= centre_x(g) <= right["x0"] + 0.5 and left["top"] <= _cy(g) <= left["bot"]]
        inner_d = [d for d in ds if _within(d, left["x1"], right["x0"], left["top"], left["bot"])]
        if not inner:
            continue
        sz = max([g["sz"] for g in inner if g["c"].isalnum()] or [size])   # (its own type's size, its letters' largest:
                                                           # a scheme's formula may be read at a smaller one, AH Physics
                                                           # 2026 scheme Q4's; subscripts are smaller, Higher 2024's "L_lamp")
        items, held, held_d = [], set(), set()             # a bracket pair inside is one item on its line, as a
        inside = [p for p in pairs if within(p, (left, right))]   # fraction is ("r(cos(−π/3) + i sin(−π/3))" one
        for l, r in inside:                                # line; 2018 scheme Q11's "cos⁻¹(½)" a cell)
            if any(within((l, r), q) for q in inside):
                continue
            part = [g for g in inner if id(g) in l["ids"] | r["ids"] or (l["x1"] - 0.5 <= centre_x(g) <= r["x0"] + 0.5
                                                                       and l["top"] - 1 <= _cy(g) <= l["bot"] + 1)]
            part_d = [d for d in inner_d if _within(d, l["x1"], r["x0"], l["top"] + 1, l["bot"] - 1)]   # (a bar at its foot is not its own)
            held |= {id(g) for g in part}; held_d |= {id(d) for d in part_d}
            items.append({"gs": part, "ds": part_d, "y": (l["top"] + l["bot"]) / 2 + 0.3 * sz, "full": True,
                          "x0": l["x0"], "x1": r["x1"]})
        items = _items([g for g in inner if id(g) not in held], [d for d in inner_d if id(d) not in held_d], sz, items)
        rows = []                                          # the rows' baselines, from their full-size items
        for y in sorted(it["y"] for it in items if it["full"]):
            if rows and y - rows[-1][-1] <= MATRIX_ROW * sz:
                rows[-1].append(y)
            else:
                rows.append([y])
        if len(rows) < 2:
            continue
        base = [statistics.median(r) for r in rows]
        cut = [(a + b) / 2 for a, b in zip(base, base[1:])]
        def row_of(it):
            y = it["y"] if it["full"] else (it["gs"][0]["bb"][1] + it["gs"][0]["bb"][3]) / 2
            return sum(y > c for c in cut)
        spans = []                                         # the columns: x spans a gap runs down every row between
        for x0, x1 in sorted((it["x0"], it["x1"]) for it in items):
            if spans and x0 - spans[-1][1] < COLUMN_GAP * sz:
                spans[-1][1] = max(spans[-1][1], x1)
            else:
                spans.append([x0, x1])
        bars, kept = {id(d) for d in _bars(ds)}, {id(d) for it in items for d in it["ds"]}
        if any((d["k"] == "rule" or id(d) in bars) and id(d) not in kept and left["x1"] < (d["r"][0] + d["r"][2]) / 2 < right["x0"]
               and base[0] < (d["r"][1] + d["r"][3]) / 2 < base[-1] for d in ds):
            continue                                       # (a rule or bar between its lines no item holds: a fraction
                                                           # the reading left out, "1/√(1 − v²/c²)": AH Physics old
                                                           # 2011 scheme Q1; Higher 2017 scheme Q1's "fₛ(v/(v − vₛ))")
        cells = [[{"gs": [], "ds": []} for _ in spans] for _ in base]
        for it in items:
            col = next(k for k, (a, b) in enumerate(spans) if a <= it["x0"] <= b)
            cell = cells[row_of(it)][col]
            cell["gs"] += it["gs"]; cell["ds"] += it["ds"]
        expect.append((left["k"], path, left["x0"], None, None))
        body = r" \\ ".join(" & ".join(_block(c["gs"], c["ds"], f"{path}/row{i}/col{j}".strip("/"), expect, size)
                                       if c["gs"] else "" for j, c in enumerate(row)) for i, row in enumerate(cells))
        expect.append((right["k"], path, right["x0"], None, None))
        env = ENVIRONMENT[left["k"]]
        used = {id(g) for g in inner} | left["ids"] | right["ids"]
        used_d = {id(d) for d in inner_d}
        seps = _separators(spans, inner_d, left["bot"] - left["top"])
        if seps:                                           # an augmented matrix: a rule down between two columns
            cols = "".join("c" + ("|" if k + 1 in seps else "") for k in range(len(spans)))
            tex = rf"\left{left['k']}\begin{{array}}{{{cols}}}{body}\end{{array}}\right{right['k']}"
        else:
            tex = rf"\begin{{{env}}}{body}\end{{{env}}}"
        tok = {"tok": tex, "c": "", "sz": size, "x0": left["x0"], "x1": right["x1"],
               "y": (left["top"] + left["bot"]) / 2 + 0.3 * size, "bb": [left["x0"], left["top"], right["x1"], left["bot"]]}
        rest = [g for g in gs if id(g) not in used] + [tok]
        return _matrices(rest, [d for d in ds if id(d) not in used_d], path, expect, size)
    return gs, ds


def _separators(spans, ds, height):
    """an augmented matrix's separators: the gaps between its columns (k: between spans k - 1 and k) that upright rules
    run down, over half its height in all (one stroke, or one a row: 2016 AH scheme Q4's) -> {k}"""
    out = set()
    for k in range(1, len(spans)):
        rules = [d for d in ds if d["k"] == "v" and spans[k - 1][1] - 0.5 <= (d["r"][0] + d["r"][2]) / 2 <= spans[k][0] + 0.5]
        if sum(d["r"][3] - d["r"][1] for d in rules) >= 0.5 * height:
            out.add(k)
    return out


def _block(gs, ds, path, expect, size):
    """a formula's part (glyphs, and its rules as drawings) -> its LaTeX: its matrices first, then the widest bar made a
    token (a root with its vinculum, an overline, a fraction), then the rest with that token, until no bar is left
    (_line)"""
    gs, ds = _matrices(gs, ds, path, expect, size)
    gs, ds = _limited(gs, ds, path, expect, size)
    for bar in sorted(_bars(ds), key=lambda d: d["r"][0] - d["r"][2]):        # widest first
        y = (bar["r"][1] + bar["r"][3]) / 2
        rooted = lambda d: d.get("sign") or surd_before(gs, d["r"][0], (d["r"][1] + d["r"][3]) / 2)   # (a root's bar
        stack = [] if rooted(bar) else [v for d in _bars(ds) if d is not bar and not rooted(d)        # holds the rest)
                 and abs(d["r"][0] - bar["r"][0]) <= 1.0 and abs(d["r"][2] - bar["r"][2]) <= 1.0
                 and _apart(gs, bar, v := (d["r"][1] + d["r"][3]) / 2)]   # (two lines between: a nested fraction's one)
        lo = max([(v + y) / 2 for v in stack if v < y], default=-1e9)        # stacked, an evaluation's limits ("[sin⁵θ]"
        hi = min([(v + y) / 2 for v in stack if v > y], default=1e9)         # from π/6 to π/2: 2018 AH scheme Q8), each
        inside = [g for g in gs if bar["r"][0] - 0.5 <= centre_x(g) <= bar["r"][2] + 0.5   # part ending halfway to
                  and lo < _cy(g) < hi]                                                    # theirs
        rest_d = _without(ds, bar)
        start = len(expect)
        made = _root(bar, y, gs, ds, inside, rest_d, path, expect, size)
        if made is None:
            over, under = [g for g in inside if _cy(g) < y], [g for g in inside if _cy(g) > y]
            (num, top), (den, foot) = _joined(over, bar, ds, under), _joined(under, bar, ds, over, down=True)
            if num and den:                                    # with the scripts of their last glyphs ("× 10³")
                num = [g for g in with_scripts(num, gs, y, -1) if "tok" not in g and "tall" not in g]
                den = [g for g in with_scripts(den, gs, y, 1) if "tok" not in g and "tall" not in g]
            if not num and den:
                made = _overline(bar, y, den, path, expect, size)
            elif num and den:
                made = _fraction(bar, y, num, den, rest_d, path, expect, size, max(lo, top), min(hi, foot))
        if made is None:
            continue
        tok, used, used_d = made
        tok["span"] = (start, len(expect))                  # (its glyphs' places: under "sup" if it is raised)
        parts = [g for g in gs if id(g) in used]
        boxes = [g["bb"] for g in parts] + [bar["r"]]
        tok.update({"c": "", "sz": size, "y": y + 0.3 * size,           # (its baseline: 0.3 em under the bar)
                    "bb": [min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)]})
        rest = [g for g in gs if id(g) not in used]
        rest_ds = [d for d in rest_d if id(d) not in used_d]
        return _block(rest + [tok], rest_ds, path, expect, size) if rest else tok["tok"]
    return _line(gs, path, expect, size)


TFRAC = 0.54           # of a formula's size: a fraction set as a script (an exponent, a limit) with letters or digits this
                       # big or bigger is \tfrac (MathJax sets them at a script's size, 0.66; MathType's exponents in the
                       # AH papers 0.61), smaller \frac (a script's script's, 0.44: the 2018 AH scheme's limits, 0.38)


def _script_fraction(tex, glyphs, size):
    """a fraction set as a script (tex: \\frac{…}{…} alone) as \\tfrac where its glyphs are a script's size"""
    if not tex.startswith(r"\frac{"):
        return tex
    end = _group(tex, _group(tex, len(r"\frac"))[1])[1]
    big = max((g["sz"] for g in glyphs if "sz" in g and g.get("c", "").isalnum()), default=0.0) >= TFRAC * size
    return r"\tfrac" + tex[len(r"\frac"):] if end == len(tex) and big else tex


def _joined(part, bar, ds, other, down=False):
    """what stands over a bar (under it: down) that is its numerator (denominator): its own row, nearest the bar, and
    the rows joined to it (maths.joined_rows: never a line of working over it, an evaluation's limit under it) ->
    (glyphs, where its region ends away from the bar: halfway to the first row left out, whose rules are not its).
    Its own row is the nearest holding a glyph as large as the other part's (a fraction's parts are set alike: not the
    "²" of "(3.00 × 10⁸)²" over its line, nor the 0 under a ½ set small), else the nearest not set as scripts"""
    far = 1e9 if down else -1e9
    rows = {}
    for g in part:
        if "y" in g and "sz" in g:
            rows.setdefault(round(g["y"], 1), []).append(g)
    if len(rows) < 2:
        return part, far
    glyphs = [g for row in rows.values() for g in row if "bb" in g]
    def scripts(row):                                     # a row set after a larger glyph ("10⁻²⁴"'s exponent, nearer
        first = min((g for g in row if "bb" in g), key=lambda g: g["bb"][0], default=None)   # a denominator's bar
        return first is not None and any(                                                     # than its line)
            h["sz"] * 0.8 > first["sz"] and h["bb"][2] - 0.2 * h["sz"] <= first["bb"][0] <= h["bb"][2] + 0.3 * h["sz"]
            for h in glyphs)
    big = max((g["sz"] for g in other if "sz" in g), default=0.0)
    alike = [y_ for y_, row in rows.items() if any(abs(g["sz"] - big) <= 0.2 * big for g in row)]
    plain = alike or [y_ for y_, row in rows.items() if not scripts(row)] or list(rows)
    own = min(plain) if down else max(plain)
    beyond = (lambda y_: y_ > own) if down else (lambda y_: y_ < own)
    others = [(d["r"][1] + d["r"][3]) / 2 for d in _bars(ds) if d is not bar and d["r"][0] < bar["r"][2] and d["r"][2] > bar["r"][0]]
    keep = joined_rows(rows, own, lambda lo, hi: any(lo < v < hi for v in others), down=down)
    out = [g for g in part if "y" not in g or "sz" not in g or round(g["y"], 1) in keep or not beyond(round(g["y"], 1))]
    left = [y_ for y_ in rows if beyond(y_) and y_ not in keep]
    if not left:
        return out, far
    return out, ((min(left) + max(keep)) / 2 if down else (max(left) + min(keep)) / 2)


def _apart(gs, bar, v):
    """two fractions, not one inside the other: between their bars (bar's, and the one at height v) two lines, the
    upper one's denominator and the lower one's numerator, over its width"""
    y = (bar["r"][1] + bar["r"][3]) / 2
    lo, hi = min(y, v), max(y, v)
    between = [g for g in gs if "tok" not in g and "tall" not in g and lo < _cy(g) < hi
               and bar["r"][0] - 0.5 <= centre_x(g) <= bar["r"][2] + 0.5]
    return bool(between) and max(g["y"] for g in between) - min(g["y"] for g in between) > \
        0.5 * max(g["sz"] for g in between)


def _limited(gs, ds, path, expect, size):
    """big operators (∫ ∑ ∏ ∮ larger than BIG times the line's text) with fractions among their limits, read before
    any fraction (the bar under ∫ would take it for a numerator): \\int\\limits_{\\tfrac{π}{6}}^{\\tfrac{π}{2}} (2018 AH
    paper Q8), each limit a formula's part of its own; glyph limits alone are _big_ops' -> (gs, ds)"""
    glyphs = [g for g in gs if "tok" not in g and "tall" not in g]
    body = max((g["sz"] for g in glyphs if g["c"] not in BIG_OPS), default=0.0)
    bars = [(id(d), d) for d in _bars(ds)]
    for op in [g for g in glyphs if g["c"] in BIG_OPS and body and g["sz"] > BIG * body]:
        lim = limits_of(op, glyphs, bars)
        if not any(lim[side][1] for side in lim):
            continue
        expect.append((op["c"], path, op["bb"][0], None, None))   # (its baseline and size MathJax's: not checked)
        tex, used, used_d = _large(op, body) + r"\limits", {id(op)}, set()
        for side, script, place in ((1, "_", "under"), (-1, "^", "over")):
            parts, part_d = lim[side]
            if parts:
                inner = _block(parts, [d for _, d in part_d], (path + "/" + place).strip("/"), expect, size)
                tex += script + "{" + _script_fraction(inner, parts, size) + "}"
                used |= {id(g) for g in parts}
                used_d |= {k for k, _ in part_d}
        bs = [g["bb"] for g in glyphs if id(g) in used] + [d["r"] for k, d in bars if k in used_d]
        tok = {"tok": tex, "c": "", "sz": body, "y": op["y"], "x0": min(b[0] for b in bs), "x1": max(b[2] for b in bs),
               "bb": [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]}
        return _limited([g for g in gs if id(g) not in used] + [tok], [d for d in ds if id(d) not in used_d],
                        path, expect, size)
    return gs, ds


def _within(d, x0, x1, lo, hi):
    """a drawing's centre between x0 and x1 (0.5 pt either way) and strictly between lo and hi"""
    return x0 - 0.5 <= (d["r"][0] + d["r"][2]) / 2 <= x1 + 0.5 and lo < (d["r"][1] + d["r"][3]) / 2 < hi


def _root(bar, y, gs, ds, inside, rest_d, path, expect, size):
    """a bar that is a root's vinculum (a √ glyph against its start, its sign drawn with it, or a √ drawn as line art)
    -> (\\sqrt token, glyphs used, drawings used), or None"""
    x0, x1 = bar["r"][0], bar["r"][2]
    surd = surd_before(gs, x0, y)
    drawn = [ds[i] for i in drawn_surd(list(enumerate(ds)), bar)]
    if bar.get("sign") and not surd:                      # its sign drawn with it
        surd = [{"c": "√", "bb": bar["sign"], "y": None, "sz": size, "i": False}]
    if drawn and not surd:                                # a √ drawn as line art: a pseudo-glyph for it
        surd = [{"c": "√", "bb": [min(d["r"][0] for d in drawn), y, x0, max(d["r"][3] for d in drawn)], "y": None,
                 "sz": size, "i": False}]
    if not surd:
        return None
    bottom = max(g["bb"][3] for g in surd)
    body = [g for g in inside if y < _cy(g) <= bottom + 1]
    body_d = [d for d in rest_d if _within(d, x0, x1, y, bottom + 1)]
    for g in surd:
        expect.append(("√", (path + "/rad").strip("/"), g["bb"][0], g["y"], None))
    tok = {"tok": r"\sqrt{" + _block(body, body_d, (path + "/rad").strip("/"), expect, size) + "}",
           "x0": min(g["bb"][0] for g in surd), "x1": x1}
    return tok, {id(g) for g in body + surd}, {id(d) for d in body_d + drawn}


def _overline(bar, y, den, path, expect, size):
    """a bar over glyphs with nothing on it: \\bar over one glyph, \\overline over more -> (token, glyphs used,
    no drawings), or None when the bar is longer than what is under it"""
    x0, x1 = bar["r"][0], bar["r"][2]
    under = overlined(den, x0, x1, y, size)
    if not under:
        return None
    inner = _line(list(under), path, expect, size)
    return {"tok": (r"\bar{" if len(under) == 1 else r"\overline{") + inner + "}", "x0": x0, "x1": x1}, \
        {id(g) for g in under}, set()


def _fraction(bar, y, num, den, rest_d, path, expect, size, lo=-1e9, hi=1e9):
    """a fraction: \\dfrac when both parts are at full size (each part's largest glyph: subscripts say nothing),
    else \\frac -> (token, glyphs used, drawings used); its parts' rules between lo and hi (a fraction stacked over or
    under it keeps its own)"""
    x0, x1 = bar["r"][0], bar["r"][2]
    num_d = [d for d in rest_d if _within(d, x0, x1, lo, y)]
    den_d = [d for d in rest_d if _within(d, x0, x1, y, hi)]
    full = lambda part: max(g["sz"] / (NUMBER if g["c"].isdigit() or g["c"] in ".,·" else 1.0) for g in part)
    big = min(full(num), full(den)) >= FULL * size                 # (digits by the numbers' share: MathType's 11 pt in
                                                                   # 12 pt, N5 2026 scheme's 11.6 in 13.9)
    tn = _block(num, num_d, (path + "/num").strip("/"), expect, size)
    td = _block(den, den_d, (path + "/den").strip("/"), expect, size)
    share = max(g["sz"] for g in num + den if g["c"].isalnum()) / size if any(g["c"].isalnum() for g in num + den) else 1.0
    return {"tok": (r"\dfrac{" if big else r"\frac{") + tn + "}{" + td + "}", "x0": x0, "x1": x1, "small": not big,
            "share": share}, \
        {id(g) for g in num + den}, {id(d) for d in num_d + den_d}


def _tall(gs):
    """bracket pieces stacked at one x -> one bracket pseudo-glyph each; a modulus's bars drawn as strokes (maths.py's
    drawn_brackets: MathType sizes them to what they hold) -> one each, sized by their printed height"""
    pieces = [g for g in gs if "tok" not in g and g["c"] in BRACKET]
    bars = [g for g in gs if "tok" not in g and (g["c"] == "|" and g.get("drawn") is not None or tall_glyph(g))]
    rest = [g for g in gs if "tok" in g or g["c"] not in BRACKET and not any(g is b for b in bars)]
    for b in bars:                                        # (and a tall bracket's glyph: page.py's _inked)
        rest.append({"tall": b["c"], "x0": b["bb"][0], "x1": b["bb"][2], "h": b["bb"][3] - b["bb"][1]})
    for st in stacks(pieces):
        kind = bracket_of(st)
        if kind:
            rest.append({"tall": kind, "x0": st[0]["bb"][0], "x1": st[0]["bb"][2],
                         "h": max(g["bb"][3] for g in st) - min(g["bb"][1] for g in st)})
    return rest


SIZED = (r"\big", r"\Big", r"\bigg", r"\Bigg")    # TeX's fixed bracket sizes, and the height MathJax draws each
DRAWN = {"[": (0.88, 1.20, 1.63, 2.05, 2.47),          # (em of ink: plain, then each size; a bracket's, a bar's)
         "|": (0.80, 1.39, 1.66, 2.39, 3.07)}


def _sized(br, h, size, opening):
    """a tall bracket with no partner in its formula (an evaluation's "[" whose "]" ends the next line's, a brace by
    two lines: old AH 2011 scheme Q2) or a drawn bar (2016 AH scheme Q12's |f(x) − c|) at TeX's fixed size nearest
    its printed height h (pt), or plain"""
    tex = {"{": r"\{", "}": r"\}"}.get(br, br)
    heights = DRAWN["|" if br == "|" else "["]
    k = min(range(len(heights)), key=lambda j: abs(heights[j] - h / size))
    return tex if k == 0 else SIZED[k - 1] + ("l" if opening else "r") + tex


def _ch(g):
    """one glyph's LaTeX (with its accent: \\dot{H}; struck through: \\cancel{m})"""
    if g.get("cancel") is not None:
        inner = _ch({k: v for k, v in g.items() if k != "cancel"})
        upright = g["c"].isascii() and g["c"].isalpha() and not _italic(g) and not g.get("acc")
        return r"\cancel{" + (r"\mathrm{" + inner + "}" if upright else inner) + "}"
    if g.get("acc"):
        inner = _ch({k: v for k, v in g.items() if k != "acc"})
        upright = g["c"].isascii() and g["c"].isalpha() and not _italic(g)
        return ACCENTS[g["acc"]["c"]] + "{" + (r"\mathrm{" + inner + "}" if upright else inner) + "}"
    if _bold(g):                                          # (bold: upright \mathbf, italic \boldsymbol)
        inner = _ch({**g, "b": False})
        inner = inner[len(r"\mathrm{"):-1] if inner.startswith(r"\mathrm{") else inner
        return (r"\boldsymbol{" if _italic(g) else r"\mathbf{") + inner + "}"
    c = g["c"]
    if c == "⎯":                                             # an arrow's extender (Symbol draws long arrows in pieces)
        return ""
    if c.isascii() and c.isalpha():
        return c
    if "\U0001d400" <= c <= "\U0001d7ff":
        return unicodedata.normalize("NFKC", c)
    if _greek(c):
        return c if _italic(g) or c.isupper() else r"\mathrm{" + c + "}"
    return SYMBOL_TEX.get(c, c)


def _limit(op, glyphs, side):
    """the run of small glyphs set over (side -1) or under (+1) a big operator and reaching across it: its limit"""
    near = [g for g in glyphs if (op["bb"][1] - g["bb"][3] if side < 0 else g["bb"][1] - op["bb"][3]) > -0.3 * op["sz"]
            and (op["bb"][1] - g["bb"][1] if side < 0 else g["bb"][3] - op["bb"][3]) < op["sz"]]
    seed = [g for g in near if g["bb"][0] < op["bb"][2] and g["bb"][2] > op["bb"][0]]
    if not seed:
        return []
    row = sorted((g for g in near if abs(g["y"] - seed[0]["y"]) < 0.3 * g["sz"]), key=lambda g: g["bb"][0])
    lo, hi, grown = min(g["bb"][0] for g in seed), max(g["bb"][2] for g in seed), True
    while grown:                                           # (along its row: glyphs 0.4 em apart at most)
        grown = False
        for g in row:
            if g["bb"][0] < lo <= g["bb"][2] + 0.4 * g["sz"] or g["bb"][2] > hi >= g["bb"][0] - 0.4 * g["sz"]:
                lo, hi, grown = min(lo, g["bb"][0]), max(hi, g["bb"][2]), True
    return [g for g in row if lo <= g["bb"][0] and g["bb"][2] <= hi]


def _big_ops(items, path, expect):
    """big operators (∫, ∑ larger than the line's text) as tokens with the limits set over and under them
    (\\int\\limits_{0}^{8.0}): left as glyphs they would set the line's size, its text read as scripts"""
    glyphs = [g for g in items if "tok" not in g and "tall" not in g]
    text = [g["sz"] for g in glyphs if g["c"] not in BIG_OPS]
    body = max(text) if text else 0
    out = list(items)
    for op in [g for g in glyphs if g["c"] in BIG_OPS and body and g["sz"] > BIG * body]:
        small = [g for g in out if "tok" not in g and "tall" not in g and g is not op and g["sz"] < FULL * body]
        over, under = _limit(op, small, -1), _limit(op, small, 1)
        expect.append((op["c"], path, op["bb"][0], None, None))   # (its baseline and size MathJax's: not checked)
        tex = _large(op, body) + (r"\limits" if over or under else "")
        if under:
            tex += "_{" + _chars(under, (path + "/under").strip("/"), expect) + "}"
        if over:
            tex += "^{" + _chars(over, (path + "/over").strip("/"), expect) + "}"
        used = {id(g) for g in over + under + [op]}
        bs = [g["bb"] for g in over + under + [op]]
        out = [g for g in out if id(g) not in used] + [{
            "tok": tex, "x0": min(b[0] for b in bs), "x1": max(b[2] for b in bs), "sz": body,
            "bb": [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]}]
    return out


def _over(items, path, expect, size):
    """arrows set over glyphs (maths.over_arrows: a vector's AB→) as tokens, \\overrightarrow{AB}"""
    glyphs = [g for g in items if "tok" not in g and "tall" not in g]
    for run, under in over_arrows(glyphs):
        used = {id(g) for g in run + under}
        head = next(g for g in run if g["c"] in OVER_HEADS)
        inner = _line(sorted(under, key=lambda g: g["bb"][0]), path, expect, size)
        expect.append((canon(head["c"]), (path + "/over").strip("/"), run[0]["bb"][0], None, None))
        bs = [g["bb"] for g in run + under]
        items = [g for g in items if id(g) not in used] + [{
            "tok": OVER_HEADS[head["c"]] + "{" + inner + "}", "c": "", "sz": max(g["sz"] for g in under),
            "y": statistics.median(g["y"] for g in under), "x0": min(b[0] for b in bs), "x1": max(b[2] for b in bs),
            "bb": [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]}]
    return items


LABELLED = {"→": r"\xrightarrow", "⟶": r"\xrightarrow", "←": r"\xleftarrow", "⟵": r"\xleftarrow"}
LABEL = 1.5            # em of its arrow: a label's baseline is no further over the arrow's (or under it)
FULL_LABEL = 0.8       # of its arrow's size: a label printed this big or bigger is set at the formula's size


def _labelled(items, path, expect):
    """an arrow with a label set over it or under it, within its length (a decay's "→" with its β over it: Higher 2020
    P1 Q16; a reaction's conditions) -> \\xrightarrow[under]{over}; a label printed at about its arrow's size (2022
    P1 Q13's α and β) \\textstyle, else a script's, as \\xrightarrow sets it (MathType sizes a label as it will: its
    size not checked)"""
    glyphs = [g for g in items if "tok" not in g and "tall" not in g]
    for a in [g for g in glyphs if g["c"] in LABELLED]:
        x0, x1 = a["bb"][0] - 0.1 * a["sz"], a["bb"][2] + 0.1 * a["sz"]
        within = [g for g in glyphs if g is not a and g["c"] not in LABELLED and x0 <= centre_x(g) <= x1]
        over = [g for g in within if a["y"] - LABEL * a["sz"] < g["y"] < a["y"] - 0.3 * a["sz"] and g["bb"][3] <= _cy(a)]
        under = [g for g in within if a["y"] + 0.3 * a["sz"] < g["y"] < a["y"] + LABEL * a["sz"] and g["bb"][1] >= _cy(a)]
        if not over and not under:
            continue
        expect.append((canon(a["c"]), path, a["bb"][0], None, None))
        parts = {}
        for name, gs in (("over", over), ("under", under)):
            if gs:
                start = len(expect)
                parts[name] = ("\\textstyle " if statistics.median(g["sz"] for g in gs) >= FULL_LABEL * a["sz"] else "") + \
                    _chars(gs, (path + "/" + name).strip("/"), expect)
                expect[start:] = [(c, p, x, y, None) for c, p, x, y, _ in expect[start:]]
        used = {id(g) for g in [a] + over + under}
        bs = [g["bb"] for g in [a] + over + under]
        tok = {"tok": LABELLED[a["c"]] + (f"[{parts['under']}]" if "under" in parts else "") + "{" + parts.get("over", "") + "}",
               "c": a["c"], "sz": a["sz"], "y": a["y"], "x0": min(b[0] for b in bs), "x1": max(b[2] for b in bs),
               "bb": [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]}
        return _labelled([g for g in items if id(g) not in used] + [tok], path, expect)
    return items


def _case(items, path, expect):
    """a case fraction, "½" set as a smaller digit raised at a slash's upper left and one lowered at its lower right
    (the slash a glyph or drawn: Higher 2014-2015 schemes' "E = ½ × 0·16 × 5000") -> {}^{1}/_{2}"""
    glyphs = [g for g in items if "tok" not in g and "tall" not in g]
    top = max((g["sz"] for g in _main(glyphs)), default=0.0)
    for sl in [g for g in glyphs if g["c"] in "/⁄"]:
        cx, cy = centre_x(sl), _cy(sl)
        meets = lambda g: g["bb"][0] < sl["bb"][2] + 0.5 and sl["bb"][0] - 0.5 < g["bb"][2] and g["bb"][1] < sl["bb"][3] \
            and sl["bb"][1] < g["bb"][3]
        small = [g for g in glyphs if g["c"].isalnum() and g["sz"] < 0.8 * top and meets(g)]
        up = [g for g in small if centre_x(g) < cx and _cy(g) < cy]
        down = [g for g in small if centre_x(g) > cx and _cy(g) > cy]
        if not up or not down:
            continue
        tex = "{}^{" + _chars(up, (path + "/sup").strip("/"), expect) + "}/_{" + _chars(down, (path + "/sub").strip("/"), expect) + "}"
        expect.append(("/", path, sl["bb"][0], None, None))
        used = {id(g) for g in [sl] + up + down}
        bs = [g["bb"] for g in [sl] + up + down]
        tok = {"tok": tex, "c": "", "sz": top, "y": max(g["y"] for g in up), "x0": min(b[0] for b in bs),
               "x1": max(b[2] for b in bs),
               "bb": [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]}
        return _case([g for g in items if id(g) not in used] + [tok], path, expect)
    return items


def _line(items, path, expect, size):
    """one line of a formula (glyphs, and tokens already made LaTeX: fractions, roots, tall brackets) -> its LaTeX;
    expect gets each character with its place, for the maths check"""
    items = _tall(_big_ops(_case(_labelled(_over(items, path, expect, size), path, expect), path, expect), path, expect))
    glyphs = [g for g in items if "tok" not in g and "tall" not in g]
    toks = [t for t in items if "tok" in t or "tall" in t]
    levels = _levels(glyphs)
    main = [g["y"] for g in _main(glyphs)]
    order = sorted(glyphs + toks, key=lambda t: t["bb"][0] if "bb" in t else t["x0"])
    before = {id(b): a for a, b in zip(order, order[1:])}
    for t in toks if main else []:                       # a small fraction set raised after its base is its exponent
        if t.get("small"):                               # ("e^{½x}", "(t + 1)^{−½}", "8^{⅓}": its bar 0.45 em over the
            bar = t["y"] - 0.3 * t["sz"]                 # baseline or more; on the axis, 0.25 em, it is a fraction),
            base = statistics.median(main)               # one set under the baseline its subscript (an evaluation's
            lv = 1 if bar < base - RAISED * t["sz"] else -1 if bar > base + LOWERED * t["sz"] else 0   # lower limit)
            if lv < 0 and not _closes(before.get(id(t))):   # (after an opening bracket, a fraction set low is the
                lv = 0                                     # bracket's content: "t(½)")
            if lv:
                levels[id(t)] = lv
                a, b = t["span"]
                expect[a:b] = [(c, "/".join(q for q in (path, "sup" if lv > 0 else "sub", p[len(path):].strip("/")) if q),
                                x, y, s) for c, p, x, y, s in expect[a:b]]
    atoms = _atoms(sorted(glyphs + toks, key=lambda t: t["bb"][0] if "bb" in t else t["x0"]), levels)
    out = _emit(atoms, toks, path, expect, size)
    out = [t for k, t in enumerate(out) if not (t == r"\ " and any(                    # MathJax spaces a function name
        0 <= m < len(out) and _is_function(out[m]) for m in (k - 1, k + 1)))]          # itself
    return _join(out)


RISE = 0.25            # em: a script set as large as its base still rises this much (2025 AH P2 Q11's x², 0.39 em); a
                       # font's own baselines differ less (Imprint's "d" 0.16 em under its "y" in old AH 2014 Q8's d²y)
MAIN = 0.9             # of a line's largest glyph: its glyphs this big set its baseline (a script of a script is 0.86 of
                       # the script in Word's equations: old AH Mathematics 2013 scheme's x³ in "x³/3")


def _main(glyphs):
    """a line's largest glyphs, which set its baseline: never what MathType scales to what it holds (a bracket, a big
    operator, centred on the axis on a baseline of its own: "e^{∫P(x)dx}"'s ∫ as large as its e), unless the line has
    nothing else"""
    plain = sized(glyphs)
    top = max((g["sz"] for g in plain), default=0.0)
    return [g for g in plain if g["sz"] >= MAIN * top]


def _closes(item):
    """an item a subscript can follow: a closing bracket (an evaluation's "]"), a letter or digit, a token"""
    if item is None:
        return False
    if "tall" in item:
        return item["tall"] in ")]}"
    c = item.get("c", "")
    return "tok" in item and not c or c in ")]}" or c.isalnum()


def _levels(glyphs):
    """each glyph's level on its line, by id: 0 on the baseline, 1 raised (a superscript), -1 lowered"""
    levels = {}
    if not glyphs:
        return levels
    main = _main(glyphs)
    top = max(g["sz"] for g in main)
    base_y = statistics.median(g["y"] for g in main)
    if max(g["y"] for g in main) - min(g["y"] for g in main) > RISE * top and not any(   # (its largest glyphs on two
            a["bb"][0] < b["bb"][2] and b["bb"][0] < a["bb"][2] and abs(a["y"] - b["y"]) > RISE * top   # baselines, a
            for a in main for b in main):                      # script's script MathType set as large as the script:
        base_y = min(main, key=lambda g: g["bb"][0])["y"]      # its first one's, "e^{x²}", AH Mathematics 2025 P2 Q11;
                                                               # never glyphs set one over the other: a script follows
                                                               # its base, and "2" over "0" are an ∫'s limits)
    subs = level_subscripts(glyphs)                            # (a subscript set on its letter's baseline: T_kelvin)
    for g in glyphs:
        if id(g) in subs:
            levels[id(g)] = -1
            continue
        d = base_y - g["y"]
        small = g["sz"] < 0.8 * top                            # a script, however little it is raised or lowered
        levels[id(g)] = 0 if not small and (abs(d) < 0.15 * g["sz"] or g["c"] in "()[]{}·" or g["c"] in BIG_OPS
                                            or g["c"] in RELATIONS) else \
            (0 if abs(d) < 0.02 * top else 1 if d > 0 else -1)          # (MathType raises a full-size − sometimes; a
                                                                        # full-size bracket or relation is never a
                                                                        # script: N5 2026 scheme Q12's "(" 0.16 em under
                                                                        # its "E", old AH Physics 2011 scheme Q6's "="
                                                                        # set on its "f_obs"'s subscript's baseline)
    for g in glyphs:                                           # a big operator is at its operand's level, raised or
        if g["c"] in BIG_OPS and levels[id(g)] == 0:           # lowered with it ("e^{∫P(x)dx}": its ∫ the size of e)
            nxt = min((h for h in glyphs if h["bb"][0] >= g["bb"][2] - 0.5 and h is not g), key=lambda h: h["bb"][0],
                      default=None)
            if nxt is not None and levels[id(nxt)] and (base_y - g["y"]) * levels[id(nxt)] > 0.15 * nxt["sz"]:
                levels[id(g)] = levels[id(nxt)]
    return levels


def _atoms(seq, levels):
    """the line's items in x order -> [{"base": item or None, "sup", "sub": scripts before it (prescripts when
    "pre"), "post": {1: [], -1: []} scripts after it}]"""
    atoms = []
    pending = {1: [], -1: []}
    for it in seq:
        lv = levels.get(id(it), 0)
        if lv == 0:
            atoms.append({"base": it, "sup": pending[1], "sub": pending[-1], "pre": bool(pending[1] or pending[-1]), "post": {1: [], -1: []}})
            pending = {1: [], -1: []}
            continue
        prev = atoms[-1] if atoms else None
        if prev is not None and prev["base"] is not None and prev["base"].get("c") not in BINARY:   # (an operator takes
            end = prev["base"]["bb"][2] if "bb" in prev["base"] else prev["base"]["x1"]               # no scripts here)
            if it["bb"][0] - end <= 0.6 * it["sz"] or prev["post"][lv] or prev["post"][-lv]:   # (just after it)
                prev["post"][lv].append(it)
                continue
        pending[lv].append(it)
    if pending[1] or pending[-1]:
        atoms.append({"base": None, "sup": pending[1], "sub": pending[-1], "pre": True, "post": {1: [], -1: []}})
    return atoms


def _emit(atoms, toks, path, expect, size):
    """the atoms as LaTeX pieces: spaces from the gaps between them, upright letters as words, scripts after and
    before their bases, a product's dot told from a decimal point, a dash joining two names"""
    out, prev_end, prev_c, bars = [], None, None, 0
    has_left = any("tall" in t and t["tall"] in LEFT for t in toks)
    has_right = any("tall" in t and t["tall"] in RIGHT for t in toks)
    upright_run = []
    def flush(post=""):                                    # a word of three letters or more is text ("Accept"); the
        if upright_run:                                    # scripts of its last letter are the word's ("cos³θ": \cos^{3})
            out.append(_upright("".join(upright_run)) + post)
            upright_run.clear()
    ends = [None if a["base"] is None else (a["base"]["bb"][0] if "bb" in a["base"] else a["base"]["x0"],
                                            a["base"]["bb"][2] if "bb" in a["base"] else a["base"]["x1"]) for a in atoms]
    def tight(n, em):                                      # set against what stands on both sides of it ("s–t")
        return 0 < n < len(atoms) - 1 and ends[n - 1] and ends[n + 1] and \
            ends[n][0] - ends[n - 1][1] < TIGHT * em and ends[n + 1][0] - ends[n][1] < TIGHT * em
    for n, a in enumerate(atoms):
        b = a["base"]
        start = None if b is None else (b["bb"][0] if "bb" in b else b["x0"])
        c = b.get("c") if b is not None and "bb" in b else None
        if prev_end is not None and start is not None:      # spaces from the gaps
            gap = start - prev_end
            em = b["sz"] if "sz" in b else size
            if a["pre"]:                                     # its prescripts stand before it: "+ ²₁H"
                gap = min([start] + [g["bb"][0] for g in a["sup"] + a["sub"]]) - prev_end
            if gap > QUAD * em:
                flush(); out.append(r"\quad ")
            elif gap > SPACE * em and c not in BINARY and prev_c not in BINARY and c is not None and prev_c is not None:
                flush(); out.append(r"\ ")
            elif gap > SPACE * em and n == 1 and prev_c and prev_c in SIGNS and not path:   # a sign opening the formula,
                flush(); out.append(r"\ ")                          # spaced by none in MathJax: its printed gap
                                                                     # (Higher Chemistry 2016 Q16's "+ ⁷⁄₂O₂"; a
                                                                     # relation is spaced anyway, "= ½")
        pre = ""
        if a["pre"] and (a["sup"] or a["sub"]):
            pre = "{}" + _scripts(a["sup"], a["sub"], path, expect)
        if b is None:
            flush(); out.append(pre)
            continue
        post = _scripts(a["post"][1], a["post"][-1], path, expect) if "tok" in b or "tall" in b else ""
        if "tok" in b:                                       # a fraction, root or bar, with any scripts after it
            flush(); out.append(pre + "{" + b["tok"] + "}" + post if post else pre + b["tok"])
        elif "tall" in b:
            flush()
            br = b["tall"]
            opening = br in "([{" or br == "|" and bars % 2 == 0
            bars += br == "|"
            out.append(pre + ((LEFT if br in LEFT else RIGHT)[br] if has_left and has_right and br != "|" else
                              _sized(br, b.get("h", 0.0), size, opening)) + post)
            expect.append((br, path, b["x0"], None, None))
        else:
            expect.append((_want(b), path, b["bb"][0], b["y"], b.get("sz")))
            _expect_accent(b, path, expect)
            upright = c.isascii() and c.isalpha() and not _italic(b) and not b.get("acc") and b.get("cancel") is None \
                and not _bold(b)
            post = _scripts(a["post"][1], a["post"][-1], path, expect)
            if upright:                                      # (after its prescripts: ⁴₂He is {}^{4}_{2}\mathrm{He})
                if pre:
                    flush(); out.append(pre)
                if post and not _is_function(_upright("".join(upright_run) + c)):
                    flush(); out.append(r"\mathrm{" + c + "}" + post)   # (a unit's letter: "m s⁻¹" as printed)
                else:
                    upright_run.append(c)
                    if post:
                        flush(post)
            elif c in "·∙⋅" and not pre and not post:                 # a product's dot, spaced as MathType spaces it;
                decimal = tight(n, b["sz"]) or (str(prev_c).isdigit() and n + 1 < len(atoms) and atoms[n + 1]["base"] is not None
                                                and str(atoms[n + 1]["base"].get("c", "")).isdigit())  # a decimal point:
                flush(); out.append(r"{\cdot}" if decimal else r"\cdot")                             # between digits
            elif c in "-–−" and not pre and not post and tight(n, b["sz"]):
                flush(); out.append(r"\text{" + c + "}" if c != "−" else "{-}")    # a dash joining two names, no binary minus
            else:
                flush(); out.append(pre + _ch(b) + post)
            prev_c = c
            prev_end = max([b["bb"][2]] + [g["bb"][2] for g in a["post"][1] + a["post"][-1]])
            continue
        prev_c = None
        prev_end = max([b["bb"][2] if "bb" in b else b["x1"]] + [g["bb"][2] for g in a["post"][1] + a["post"][-1]])
    flush()
    return out


def _expect_accent(g, path, expect):
    """an accented glyph's accent, where MathJax sets it: over its base"""
    if g.get("acc"):
        a = g["acc"]
        expect.append((canon(a["c"]), (path + "/over").strip("/"), a["bb"][0], a["y"], None))


def _join(parts):
    """the pieces of a line joined; a control word never runs into the letter after it ("\\times s")"""
    tex = ""
    for t in parts:
        if re.search(r"\\[A-Za-z]+$", tex) and t[:1].isalpha():
            tex += " "
        tex += t
    return tex


def _scripts(sup, sub, path, expect):
    out = ""
    if sub:
        out += "_{" + _chars(sub, (path + "/sub").strip("/"), expect) + "}"
    if sup:
        out += "^{" + _chars(sup, (path + "/sup").strip("/"), expect) + "}"
    return out


def _chars(gs, path, expect):
    """a script's glyphs -> LaTeX: words of letters as one \\mathrm{} or \\mathit{} ("rest"); a script with scripts of
    its own (smaller glyphs raised or lowered in it: "x^{5x²}", "Δp_{x_{min}}") read as a line of its own (_line); a
    function name an operator only with an operand after it ("e^{cot x ln x}"), else a label ("v_{(max)}", "R_min")"""
    glyphs = [g for g in gs if "tok" not in g]
    if len(glyphs) > 1 and any(_levels(glyphs).values()):
        return _line(gs, path, expect, max(g["sz"] for g in _main(glyphs)))
    out, run, kind, prev = [], [], None, None
    def flush(nxt=None):
        nonlocal run, kind
        if run:
            word = "".join(run)
            operand = nxt is not None and (nxt.isalnum() or nxt in "([{")
            if kind.startswith("bf"):                     # (bold: upright \mathbf, italic \boldsymbol)
                out.append((r"\boldsymbol{" if kind == "bfit" else r"\mathbf{") + word + "}")
            else:
                out.append(_upright(word, text=False) if kind == "rm" and operand else r"\mathrm{" + word + "}"
                           if kind == "rm" else word if len(word) == 1 else r"\mathit{" + word + "}")
        run, kind = [], None
    for g in sorted(gs, key=lambda g: g["bb"][0]):
        c = unicodedata.normalize("NFKC", g.get("c", "") or "x")[:1]
        if "tok" in g:                                    # (a fraction raised as an exponent: its digits at the
            flush(c)                                      # script's size, as MathType sets them, not a script's script's)
            out.append("{" + (_script_fraction(g["tok"], [{"sz": g["share"] * g["sz"], "c": "x"}], g["sz"])
                              if g.get("small") else g["tok"]) + "}")
            prev = g
            continue
        expect.append((_want(g), path, g["bb"][0], g["y"], g.get("sz")))
        _expect_accent(g, path, expect)
        if prev is not None and g["bb"][0] - prev["bb"][2] > 0.25 * g["sz"]:       # (a quarter em: a space)
            flush(c)
            out.append(r"\ ")
        letter = unicodedata.normalize("NFKC", g["c"])
        if letter.isascii() and letter.isalpha() and not g.get("acc"):
            face = ("bf" if _bold(g) else "") + ("it" if _italic(g) else "rm")
            if kind is not None and face != kind:
                flush(letter[:1])
            run.append(letter); kind = face
        else:
            flush(c)
            out.append(_ch(g))
        prev = g
    flush()
    return _join(out)


