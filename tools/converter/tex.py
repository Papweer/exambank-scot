"""A formula's LaTeX (docs/converter.md, "Lines, runs and maths").

  latex(formula, page, size) -> (tex, expect): the formula maths.py found (its glyphs and drawn rules on that page)
  as LaTeX, and what MathJax must typeset for it to be right: [(character, place, x, y)] with place its position in
  the structure, as tools/mathcheck.mjs reports it ("" on the baseline, "sup", "sub", "num", "den", "rad" joined by
  "/") and y its baseline's offset from the formula's (pt, down; None for a tall bracket).

Read outside in: the widest rule is a fraction bar (glyphs above and below it within its width) or a root's vinculum
(a √ at its left end; what sits under it is the radicand); what is left beside it is a line. A line's baseline is
that of its largest glyphs; smaller glyphs above or below it are scripts of the glyph before them (or, set before
their base and stacked, prescripts: ²³⁸₉₂U). Bracket pieces stacked at one x are one tall bracket (\\left( \\right)).
Italic letters are variables; upright letters are \\mathrm (units, labels, function names); upright Greek (the Symbol
font's) is \\mathrm{λ}; a gap of a word space between two operands keeps a space, a wider one \\quad.
"""
import re, statistics, unicodedata
from converter.maths import FUNCTIONS, BAR_MAX, BRACKET, ACCENTS, drawn_surd, with_scripts, segments, radicals, \
    stacks, bracket_of, surd_before, overlined, accents, level_subscripts, cancels
from converter.symbols import BINARY, canon as _canon
from converter.geometry import centre_x

SYMBOL_TEX = {"×": r"\times", "→": r"\rightarrow", "←": r"\leftarrow", "≈": r"\approx", "≤": r"\le", "≥": r"\ge",
              "±": r"\pm", "∓": r"\mp", "∝": r"\propto", "·": r"{\cdot}", "∙": r"{\cdot}", "⋅": r"{\cdot}", "−": "-",
              "–": "-", "∞": r"\infty", "°": r"^{\circ}", "⇒": r"\Rightarrow", "∑": r"\sum", "∫": r"\int", "≠": r"\ne",
              "÷": r"\div", "∴": r"\therefore", "′": "'", "%": r"\%", "{": r"\{", "}": r"\}", "&": r"\&", "#": r"\#",
              "_": r"\_", "~": r"\sim", "∼": r"\sim", "√": r"\surd", "∆": r"\Delta", "Δ": r"\Delta", "ℏ": r"\hbar",
              "∘": r"\circ", "⊗": r"\otimes", "⊙": r"\odot", "↑": r"\uparrow", "↓": r"\downarrow", "∠": r"\angle",
              "…": r"\ldots", "≡": r"\equiv", "∂": r"\partial", "∇": r"\nabla", "|": r"\vert", "\\": r"\backslash",
              "⟶": r"\longrightarrow", "⟹": r"\Longrightarrow", '"': r'\text{"}'}   # (a quote: in maths a double prime)
LONG = {"→": "⟶", "⇒": "⟹"}   # an arrow printed long (its head after a shaft of extenders) and its long form
LEFT, RIGHT = {"(": r"\left(", "[": r"\left[", "{": r"\left\{"}, {")": r"\right)", "]": r"\right]", "}": r"\right\}"}
BIG_OPS = {"∫": r"\int", "∑": r"\sum", "∏": r"\prod", "∮": r"\oint"}
BIG = 1.2              # a big operator this much larger than its line's text has its limits over and under it
                       # (MathType's ∫ in the AH schemes, "s = ∫₀⁸ v dt": the ∫ at 1.5 em, 31 pt from limit to limit;
                       # MathJax's \int\limits 29 pt, in display style 35)
TIGHT = 0.08           # em: a dash closer than this to both its neighbours joins them ("s–t"): no binary spacing
FULL = 0.85            # share of the formula's size: a glyph this big or bigger is set at full size (not a script's)
QUAD = 1.0             # em: a gap wider than this between two items is a quad (\quad)
SPACE = 0.22           # em: a gap wider than this is a space (\ ), except by an operator (MathJax spaces those)


def canon(c):
    """a character as both sides are compared: maths italic letters as letters, minus signs, dots and spaces alike"""
    c = unicodedata.normalize("NFKC", c)
    return _canon(c).replace("-", "−").replace("–", "−").replace("⟶", "→").replace("⟹", "⇒")


def _greek(c):
    return "Ͱ" <= c <= "Ͽ"


def _italic(g):
    return g["i"] or "\U0001d400" <= g["c"] <= "\U0001d7ff"


def _cy(g):
    return (g["bb"][1] + g["bb"][3]) / 2


def _bars(ds):
    return [d for d in ds if d["k"] == "h" and d["r"][3] - d["r"][1] <= BAR_MAX]


def latex(f, page, size):
    size = f.get("size") or size                             # the formula's own size (a scheme's working is scaled)
    by_n = {g["n"]: g for g in page["glyphs"]}
    chars = f.get("chars", {})
    gs = [{**by_n[n], "c": chars.get(n, by_n[n]["c"])} for n in f["glyphs"] if n in by_n]
    gs += f.get("drawn", [])                                 # brackets drawn as shapes
    gs = _long_arrows(accents([g for g in gs if not g["c"].isspace()]))
    gs = cancels(gs, [(i, page["drawings"][i]) for i in f["drawings"]])     # (struck through: \\cancel, its stroke
    struck = {g["cancel"] for g in gs if g.get("cancel") is not None}       # no rule of the formula's)
    ds = [(i, s) for i in f["drawings"] if i not in struck for s in segments(page["drawings"][i])]
    for idx, bar, sign, bars in radicals([(i, page["drawings"][i]) for i in f["drawings"] if i not in struck]):   # a root drawn with its
        ds = [(i, d) for i, d in ds if i not in idx]           # vinculum: its drawings (every segment of them) make one
        ds.append((None, {"k": "h", "r": bar, "items": [], "sign": sign}))   # bar, the rules they hold besides theirs
        ds += [(None, b) for b in bars]
    ds = [d for _, d in ds]
    expect = []
    tex = _block(gs, ds, "", expect, size)
    base = f["y"]
    expect = [(c, p, x, None if y is None else y - base) for c, p, x, y in expect]
    return prescripts(tex.strip()), expect


def _long_arrows(gs):
    """an arrow's head after a shaft of extenders "⎯" (Symbol draws a long arrow in pieces: old Higher 2010 P1's
    "⎯⎯→") as one long arrow from the shaft's start, \\longrightarrow; its extenders left out"""
    out, shaft = [], set()
    for g in gs:
        if g["c"] in LONG:
            x0, grown = g["bb"][0], True
            while grown:
                grown = False
                for h in gs:
                    if h["c"] == "⎯" and id(h) not in shaft and abs(h["y"] - g["y"]) < 0.5 and h["bb"][0] < x0 and \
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


def _block(gs, ds, path, expect, size):
    """a formula's part (glyphs, and its rules as drawings) -> its LaTeX: the widest bar first made a token (a root
    with its vinculum, an overline, a fraction), then the rest with that token, until no bar is left (_line)"""
    for bar in sorted(_bars(ds), key=lambda d: d["r"][0] - d["r"][2]):        # widest first
        y = (bar["r"][1] + bar["r"][3]) / 2
        inside = [g for g in gs if bar["r"][0] - 0.5 <= centre_x(g) <= bar["r"][2] + 0.5]
        rest_d = [d for d in ds if d is not bar]
        made = _root(bar, y, gs, ds, inside, rest_d, path, expect, size)
        if made is None:
            num, den = [g for g in inside if _cy(g) < y], [g for g in inside if _cy(g) > y]
            if num and den:                                    # with the scripts of their last glyphs ("× 10³")
                num = [g for g in with_scripts(num, gs, y, -1) if "tok" not in g and "tall" not in g]
                den = [g for g in with_scripts(den, gs, y, 1) if "tok" not in g and "tall" not in g]
            if not num and den:
                made = _overline(bar, y, den, path, expect, size)
            elif num and den:
                made = _fraction(bar, y, num, den, rest_d, path, expect, size)
        if made is None:
            continue
        tok, used, used_d = made
        parts = [g for g in gs if id(g) in used]
        boxes = [g["bb"] for g in parts] + [bar["r"]]
        tok.update({"c": "", "sz": size, "y": y + 0.3 * size,           # (its baseline: 0.3 em under the bar)
                    "bb": [min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)]})
        rest = [g for g in gs if id(g) not in used]
        rest_ds = [d for d in rest_d if id(d) not in used_d]
        return _block(rest + [tok], rest_ds, path, expect, size) if rest else tok["tok"]
    return _line(gs, path, expect, size)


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
        expect.append(("√", (path + "/rad").strip("/"), g["bb"][0], g["y"]))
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


def _fraction(bar, y, num, den, rest_d, path, expect, size):
    """a fraction: \\dfrac when both parts are at full size (each part's largest glyph: subscripts say nothing),
    else \\frac -> (token, glyphs used, drawings used)"""
    x0, x1 = bar["r"][0], bar["r"][2]
    num_d = [d for d in rest_d if _within(d, x0, x1, -1e9, y)]
    den_d = [d for d in rest_d if _within(d, x0, x1, y, 1e9)]
    big = min(max(g["sz"] for g in num), max(g["sz"] for g in den)) >= FULL * size
    tn = _block(num, num_d, (path + "/num").strip("/"), expect, size)
    td = _block(den, den_d, (path + "/den").strip("/"), expect, size)
    return {"tok": (r"\dfrac{" if big else r"\frac{") + tn + "}{" + td + "}", "x0": x0, "x1": x1}, \
        {id(g) for g in num + den}, {id(d) for d in num_d + den_d}


def _tall(gs):
    """bracket pieces stacked at one x -> one bracket pseudo-glyph each"""
    pieces = [g for g in gs if "tok" not in g and g["c"] in BRACKET]
    rest = [g for g in gs if "tok" in g or g["c"] not in BRACKET]
    for st in stacks(pieces):
        kind = bracket_of(st)
        if kind:
            rest.append({"tall": kind, "x0": st[0]["bb"][0], "x1": st[0]["bb"][2]})
    return rest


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
        expect.append((op["c"], path, op["bb"][0], None))   # (its baseline MathJax's: not checked)
        tex = BIG_OPS[op["c"]] + (r"\limits" if over or under else "")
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


def _line(items, path, expect, size):
    """one line of a formula (glyphs, and tokens already made LaTeX: fractions, roots, tall brackets) -> its LaTeX;
    expect gets each character with its place, for the maths check"""
    items = _tall(_big_ops(items, path, expect))
    glyphs = [g for g in items if "tok" not in g and "tall" not in g]
    toks = [t for t in items if "tok" in t or "tall" in t]
    atoms = _atoms(sorted(glyphs + toks, key=lambda t: t["bb"][0] if "bb" in t else t["x0"]), _levels(glyphs))
    out = _emit(atoms, toks, path, expect, size)
    out = [t for k, t in enumerate(out) if not (t == r"\ " and any(                    # MathJax spaces a function name
        0 <= m < len(out) and out[m][1:] in FUNCTIONS for m in (k - 1, k + 1)))]      # itself
    return _join(out)


def _levels(glyphs):
    """each glyph's level on its line, by id: 0 on the baseline, 1 raised (a superscript), -1 lowered"""
    levels = {}
    if not glyphs:
        return levels
    top = max(g["sz"] for g in glyphs)
    main = [g for g in glyphs if g["sz"] >= FULL * top]
    base_y = statistics.median(g["y"] for g in main)
    subs = level_subscripts(glyphs)                            # (a subscript set on its letter's baseline: T_kelvin)
    for g in glyphs:
        if id(g) in subs:
            levels[id(g)] = -1
            continue
        d = base_y - g["y"]
        small = g["sz"] < 0.8 * top                            # a script, however little it is raised or lowered
        levels[id(g)] = 0 if not small and (abs(d) < 0.15 * g["sz"] or g["c"] in "()[]{}") else \
            (0 if abs(d) < 0.02 * top else 1 if d > 0 else -1)          # (MathType raises a full-size − sometimes; a
                                                                        # full-size bracket is never a script: N5 2026
                                                                        # scheme Q12's "(" 0.16 em under its "E")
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
    out, prev_end, prev_c = [], None, None
    has_left = any("tall" in t and t["tall"] in LEFT for t in toks)
    has_right = any("tall" in t and t["tall"] in RIGHT for t in toks)
    upright_run = []
    def flush():                                           # a word of three letters or more is text ("Accept")
        if upright_run:
            word = "".join(upright_run)
            out.append("\\" + word if word in FUNCTIONS else (r"\text{" if len(word) >= 3 else r"\mathrm{") + word + "}")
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
            out.append(pre + ((LEFT if br in LEFT else RIGHT)[br] if has_left and has_right else
                              (r"\{" if br == "{" else r"\}" if br == "}" else br)) + post)
            expect.append((br, path, b["x0"], None))
        else:
            expect.append((canon(c), path, b["bb"][0], b["y"]))
            _expect_accent(b, path, expect)
            upright = c.isascii() and c.isalpha() and not _italic(b) and not b.get("acc") and b.get("cancel") is None
            post = _scripts(a["post"][1], a["post"][-1], path, expect)
            if upright and not post:                         # (after its prescripts: ⁴₂He is {}^{4}_{2}\mathrm{He})
                if pre:
                    flush(); out.append(pre)
                upright_run.append(c)
            elif upright:
                flush(); out.append(pre + r"\mathrm{" + c + "}" + post)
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
        expect.append((canon(a["c"]), (path + "/over").strip("/"), a["bb"][0], a["y"]))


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
    """a script's glyphs (one level) -> LaTeX: words of letters as one \\mathrm{} or \\mathit{} ("rest")"""
    out, run, kind, prev = [], [], None, None
    def flush():
        nonlocal run, kind
        if run:
            word = "".join(run)
            out.append(word if kind == "it" and len(word) == 1 else (r"\mathit{" if kind == "it" else r"\mathrm{") + word + "}")
        run, kind = [], None
    for g in sorted(gs, key=lambda g: g["bb"][0]):
        expect.append((canon(g["c"]), path, g["bb"][0], g["y"]))
        _expect_accent(g, path, expect)
        if prev is not None and g["bb"][0] - prev["bb"][2] > 0.25 * g["sz"]:       # (a quarter em: a space)
            flush()
            out.append(r"\ ")
        letter = unicodedata.normalize("NFKC", g["c"])
        if letter.isascii() and letter.isalpha() and not g.get("acc"):
            face = "it" if _italic(g) else "rm"
            if kind is not None and face != kind:
                flush()
            run.append(letter); kind = face
        else:
            flush()
            out.append(_ch(g))
        prev = g
    flush()
    return _join(out)
