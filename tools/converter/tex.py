"""A formula's LaTeX (docs/converter_plan.md, stage 4: "LaTeX").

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
import json, os, re, statistics, unicodedata
from converter.maths import PIECES, FUNCTIONS, drawn_surd, _under, segments, radicals
from converter.symbols import canon as _canon

SYMBOL_TEX = {"×": r"\times", "→": r"\rightarrow", "←": r"\leftarrow", "≈": r"\approx", "≤": r"\le", "≥": r"\ge",
              "±": r"\pm", "∓": r"\mp", "∝": r"\propto", "·": r"{\cdot}", "∙": r"{\cdot}", "⋅": r"{\cdot}", "−": "-",
              "–": "-", "∞": r"\infty", "°": r"^{\circ}", "⇒": r"\Rightarrow", "∑": r"\sum", "∫": r"\int", "≠": r"\ne",
              "÷": r"\div", "∴": r"\therefore", "′": "'", "%": r"\%", "{": r"\{", "}": r"\}", "&": r"\&", "#": r"\#",
              "_": r"\_", "~": r"\sim", "∼": r"\sim", "√": r"\surd", "∆": r"\Delta", "Δ": r"\Delta", "ℏ": r"\hbar",
              "∘": r"\circ", "⊗": r"\otimes", "⊙": r"\odot", "↑": r"\uparrow", "↓": r"\downarrow", "∠": r"\angle",
              "…": r"\ldots", "≡": r"\equiv", "∂": r"\partial", "∇": r"\nabla", "|": r"\vert", "\\": r"\backslash"}
BINARY = set("=+−-×÷±∓≈→←≤≥∝⇒≠≡<>∼")
BRACKET = {"⎛": "(", "⎜": "(", "⎝": "(", "⎞": ")", "⎟": ")", "⎠": ")", "⎡": "[", "⎢": "[", "⎣": "[", "⎤": "]",
           "⎥": "]", "⎦": "]", "⎧": "{", "⎨": "{", "⎩": "{", "⎫": "}", "⎬": "}", "⎭": "}", "⎪": None}
LEFT, RIGHT = {"(": r"\left(", "[": r"\left[", "{": r"\left\{"}, {")": r"\right)", "]": r"\right]", "}": r"\right\}"}
BAR_MAX = 1.5
SCRIPT = json.load(open(os.path.join(os.path.dirname(__file__), "..", "mathjax_style.json")))["script"]   # MathJax's
SCRIPT_KEEP = 0.015    # a formula whose printed scripts differ from SCRIPT by this much carries its own share (`ss`)
TIGHT = 0.08           # em: a dash closer than this to both its neighbours joins them ("s–t"): no binary spacing


def canon(c):
    """a character as both sides are compared: maths italic letters as letters, minus signs, dots and spaces alike"""
    c = unicodedata.normalize("NFKC", c)
    return _canon(c).replace("-", "−").replace("–", "−")


def _greek(c):
    return "Ͱ" <= c <= "Ͽ"


def _italic(g):
    return g["i"] or "\U0001d400" <= g["c"] <= "\U0001d7ff"


def _cx(g):
    return (g["bb"][0] + g["bb"][2]) / 2


def _cy(g):
    return (g["bb"][1] + g["bb"][3]) / 2


def _bars(ds):
    return [d for d in ds if d["k"] == "h" and d["r"][3] - d["r"][1] <= BAR_MAX]


def latex(f, page, size):
    by_n = {g["n"]: g for g in page["glyphs"]}
    chars = f.get("chars", {})
    gs = [{**by_n[n], "c": chars.get(n, by_n[n]["c"])} for n in f["glyphs"] if n in by_n]
    gs += f.get("drawn", [])                                 # brackets drawn as shapes
    gs = [g for g in gs if not g["c"].isspace()]
    ds = [s for i in f["drawings"] for s in segments(page["drawings"][i])]
    for idx, bar, sign in radicals([(i, page["drawings"][i]) for i in f["drawings"]]):   # a root drawn with its vinculum
        ds = [d for d in ds if d is not None and not any(d is page["drawings"][j] for j in idx)]
        ds.append({"k": "h", "r": bar, "items": [], "sign": sign})
    expect = []
    tex = _block(gs, ds, "", expect, size)
    base = f["y"]
    expect = [(c, p, x, None if y is None else y - base) for c, p, x, y in expect]
    return tex.strip(), expect


def script_scale(f, page):
    """the share of the formula's size its scripts were printed at (MathType: 58% to 67% by paper), rounded to 0.01,
    or None when it has no scripts or they are at MathJax's own share"""
    by_n = {g["n"]: g for g in page["glyphs"]}
    sizes = [by_n[n]["sz"] for n in f["glyphs"] if n in by_n and not by_n[n]["c"].isspace()]
    if not sizes:
        return None
    small = [s for s in sizes if 0.4 * f["size"] <= s < 0.8 * f["size"]]    # (a tall bracket's size says nothing)
    if not small:
        return None
    ss = round(statistics.median(small) / f["size"], 2)
    return ss if abs(ss - SCRIPT) >= SCRIPT_KEEP else None


def _block(gs, ds, path, expect, size):
    bars = sorted(_bars(ds), key=lambda d: d["r"][0] - d["r"][2])        # widest first
    for bar in bars:
        x0, y, x1 = bar["r"][0], (bar["r"][1] + bar["r"][3]) / 2, bar["r"][2]
        inside = [g for g in gs if x0 - 0.5 <= _cx(g) <= x1 + 0.5]
        surd = [g for g in gs if g["c"] == "√" and abs(g["bb"][2] - x0) <= 0.4 * g["sz"] and g["bb"][1] - 2 <= y <= g["bb"][3]]
        drawn = [ds[i] for i in drawn_surd(list(enumerate(ds)), bar)]
        if bar.get("sign") and not surd:                      # its sign drawn with it
            surd = [{"c": "√", "bb": bar["sign"], "y": None, "sz": size, "i": False}]
        if drawn and not surd:                                # a √ drawn as line art: a pseudo-glyph for it
            surd = [{"c": "√", "bb": [min(d["r"][0] for d in drawn), y, x0, max(d["r"][3] for d in drawn)], "y": None,
                     "sz": size, "i": False}]
        rest_d = [d for d in ds if d is not bar]
        within = lambda d, lo, hi: x0 - 0.5 <= (d["r"][0] + d["r"][2]) / 2 <= x1 + 0.5 and lo < (d["r"][1] + d["r"][3]) / 2 < hi
        if surd:
            bottom = max(g["bb"][3] for g in surd)
            body = [g for g in inside if y < _cy(g) <= bottom + 1]
            body_d = [d for d in rest_d if within(d, y, bottom + 1)]
            for g in surd:
                expect.append(("√", (path + "/rad").strip("/"), g["bb"][0], g["y"]))
            tok = {"tok": r"\sqrt{" + _block(body, body_d, (path + "/rad").strip("/"), expect, size) + "}",
                   "x0": min(g["bb"][0] for g in surd), "x1": x1}
            used = {id(g) for g in body + surd}
            used_d = {id(d) for d in body_d + drawn}
        else:
            num = [g for g in inside if _cy(g) < y]
            den = [g for g in inside if _cy(g) > y]
            if not num and den:                                # an overline: \bar over one glyph, \overline over more
                under = [g for g in den if 0.3 * g["sz"] <= g["y"] - y <= 1.0 * max(g["sz"], size) and _under(g, x0, x1)]
                if not under or (x1 - x0) > max(g["bb"][2] for g in under) - min(g["bb"][0] for g in under) + 0.3 * size:
                    continue                                   # no overline: longer than what is under it
                inner = _line(list(under), path, expect, size)
                tok = {"tok": (r"\bar{" if len(under) == 1 else r"\overline{") + inner + "}", "x0": x0, "x1": x1}
                used, used_d = {id(g) for g in under}, set()
                parts = under
                boxes = [g["bb"] for g in parts] + [bar["r"]]
                tok.update({"c": "", "sz": size, "y": y + 0.3 * size,
                            "bb": [min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)]})
                rest = [g for g in gs if id(g) not in used]
                return _block(rest + [tok], [d for d in rest_d], path, expect, size) if rest else tok["tok"]
            if not num or not den:
                continue
            num_d = [d for d in rest_d if within(d, -1e9, y)]
            den_d = [d for d in rest_d if within(d, y, 1e9)]
            big = statistics.median(g["sz"] for g in num + den) >= 0.85 * size
            tn = _block(num, num_d, (path + "/num").strip("/"), expect, size)
            td = _block(den, den_d, (path + "/den").strip("/"), expect, size)
            tok = {"tok": (r"\dfrac{" if big else r"\frac{") + tn + "}{" + td + "}", "x0": x0, "x1": x1}
            used = {id(g) for g in num + den}
            used_d = {id(d) for d in num_d + den_d}
        parts = [g for g in gs if id(g) in used]
        boxes = [g["bb"] for g in parts] + [bar["r"]]
        tok.update({"c": "", "sz": size, "y": y + 0.3 * size,
                    "bb": [min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)]})
        rest = [g for g in gs if id(g) not in used]
        rest_ds = [d for d in rest_d if id(d) not in used_d]
        return _block(rest + [tok], rest_ds, path, expect, size) if rest else tok["tok"]
    return _line(gs, path, expect, size)


def _tall(gs):
    """bracket pieces stacked at one x -> one bracket pseudo-glyph each"""
    pieces = [g for g in gs if "tok" not in g and g["c"] in BRACKET]
    rest = [g for g in gs if "tok" in g or g["c"] not in BRACKET]
    stacks = []
    for g in sorted(pieces, key=lambda g: (g["bb"][1], g["bb"][0])):   # top down: each piece continues the one above it
        st = next((s for s in stacks if abs(s[0]["bb"][0] - g["bb"][0]) < 1.5
                   and -1.5 * g["sz"] < g["bb"][1] - s[-1]["bb"][3] < g["sz"]), None)
        (st.append(g) if st is not None else stacks.append([g]))
    for st in stacks:
        kind = next((BRACKET[g["c"]] for g in st if BRACKET[g["c"]]), None)
        if kind:
            rest.append({"tall": kind, "x0": st[0]["bb"][0], "x1": st[0]["bb"][2]})
    return rest


def _ch(g):
    """one glyph's LaTeX"""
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


def _line(items, path, expect, size):
    items = _tall(items)
    glyphs = [g for g in items if "tok" not in g and "tall" not in g]
    toks = [t for t in items if "tok" in t or "tall" in t]
    if glyphs:
        top = max(g["sz"] for g in glyphs)
        main = [g for g in glyphs if g["sz"] >= 0.85 * top]
        base_y = statistics.median(g["y"] for g in main)
    else:
        base_y = 0.0
    for g in glyphs:                                         # each glyph's level on this line
        d = base_y - g["y"]
        small = g["sz"] < 0.8 * top                            # a script, however little it is raised or lowered
        g["_lv"] = 0 if not small and abs(d) < 0.15 * g["sz"] else \
            (0 if abs(d) < 0.02 * top else 1 if d > 0 else -1)          # (MathType raises a full-size − sometimes)
    seq = sorted(glyphs + toks, key=lambda t: t["bb"][0] if "bb" in t else t["x0"])
    atoms = []                                               # [{"base": item or None, "sup": [], "sub": [], "pre": bool}]
    pending = {1: [], -1: []}
    for it in seq:
        lv = it.get("_lv", 0)
        if lv == 0:
            atoms.append({"base": it, "sup": pending[1], "sub": pending[-1], "pre": bool(pending[1] or pending[-1]), "post": {1: [], -1: []}})
            pending = {1: [], -1: []}
            continue
        prev = atoms[-1] if atoms else None
        if prev is not None and prev["base"] is not None and prev["base"].get("c") not in BINARY:   # (an operator takes
            end = prev["base"]["bb"][2] if "bb" in prev["base"] else prev["base"]["x1"]               # no scripts here)
            if it["bb"][0] - end <= 0.6 * it["sz"] or prev["post"][lv] or prev["post"][-lv]:
                prev["post"][lv].append(it)
                continue
        pending[lv].append(it)
    if pending[1] or pending[-1]:
        atoms.append({"base": None, "sup": pending[1], "sub": pending[-1], "pre": True, "post": {1: [], -1: []}})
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
            if gap > 1.0 * em:
                flush(); out.append(r"\quad ")
            elif gap > 0.22 * em and c not in BINARY and prev_c not in BINARY and c is not None and prev_c is not None:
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
            k = b["tall"]
            out.append(pre + ((LEFT if k in LEFT else RIGHT)[k] if has_left and has_right else (r"\{" if k == "{" else r"\}" if k == "}" else k)) + post)
            expect.append((k, path, b["x0"], None))
        else:
            expect.append((canon(c), path, b["bb"][0], b["y"]))
            upright = c.isascii() and c.isalpha() and not _italic(b)
            post = _scripts(a["post"][1], a["post"][-1], path, expect)
            if upright and not post:                         # (after its prescripts: ⁴₂He is {}^{4}_{2}\mathrm{He})
                if pre:
                    flush(); out.append(pre)
                upright_run.append(c)
            elif upright:
                flush(); out.append(pre + r"\mathrm{" + c + "}" + post)
            elif c in "·∙⋅" and not pre and not post:                 # a product's dot, spaced as MathType spaces it;
                flush(); out.append(r"{\cdot}" if tight(n, b["sz"]) else r"\cdot")    # a decimal point set tight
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
    out = [t for k, t in enumerate(out) if not (t == r"\ " and any(                     # MathJax spaces a function name
        0 <= m < len(out) and out[m][1:] in FUNCTIONS for m in (k - 1, k + 1)))]      # itself
    return _join(out)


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
        if prev is not None and g["bb"][0] - prev["bb"][2] > 0.25 * g["sz"]:
            flush()
            out.append(r"\ ")
        letter = unicodedata.normalize("NFKC", g["c"])
        if letter.isascii() and letter.isalpha():
            k = "it" if _italic(g) else "rm"
            if kind is not None and k != kind:
                flush()
            run.append(letter); kind = k
        else:
            flush()
            out.append(_ch(g))
        prev = g
    flush()
    return _join(out)
