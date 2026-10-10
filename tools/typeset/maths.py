"""Maths lines -> LaTeX (docs/draft_redesign.md, stage E).

A maths line's glyphs are read in x order with their script levels from the line model: an italic letter is a
variable, upright letters are \\mathrm (a unit, an element, a label), a run of upright letters in the body face is
\\text, symbols take their commands. A gap of a word space between two operands keeps a space (a value and its unit);
a gap wider than any word space is \\quad (values set apart, a mark at the end of a line).

Fractions come from the drawn bars: the glyphs right above a bar within its width are the numerator, those right
below it the denominator (narrower bars first, so a fraction inside another is built before the outer one). What is
left on the line through the bar is the line, with each fraction placed by x."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

SYMBOL_TEX = {"×": r"\times", "→": r"\rightarrow", "≈": r"\approx", "≤": r"\le", "≥": r"\ge", "±": r"\pm", "∝": r"\propto",
              "·": r"{\cdot}", "−": "-", "∞": r"\infty", "√": r"\surd", "°": r"^{\circ}", "Δ": r"\Delta", "⇒": r"\Rightarrow",
              "∑": r"\sum", "∫": r"\int", "≠": r"\ne", "÷": r"\div", "∴": r"\therefore", "′": "'", "%": r"\%", "½": r"\tfrac{1}{2}",
              "{": r"\{", "}": r"\}", "&": r"\&", "#": r"\#", "_": r"\_", "^": r"\hat{}", "~": r"\sim", "∼": r"\sim"}
GREEK = {"α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "ε": "varepsilon", "θ": "theta", "λ": "lambda", "μ": "mu",
         "ν": "nu", "π": "pi", "ρ": "rho", "σ": "sigma", "τ": "tau", "φ": "phi", "ϕ": "phi", "ω": "omega", "Ω": "Omega",
         "Σ": "Sigma", "η": "eta", "κ": "kappa", "ξ": "xi", "χ": "chi", "ψ": "psi", "ζ": "zeta", "Φ": "Phi", "Λ": "Lambda",
         "Θ": "Theta", "Γ": "Gamma", "Π": "Pi", "Ψ": "Psi"}
BINARY = set("=+−×÷±≈→<>≤≥∝⇒")


def tex_char(c):
    if c in SYMBOL_TEX:
        return SYMBOL_TEX[c]
    if c in GREEK:
        return "\\" + GREEK[c] + " "
    return c


def tex_text(s):
    """a short plain string (an index) as LaTeX"""
    return "".join(tex_char(c) for c in s)


def tokens(glyphs, prof, base_fam):
    """glyphs of one level (x order) -> LaTeX: letters grouped into upright words, spaces from the gaps"""
    out, word, prev = [], [], None
    def flush():
        if not word:
            return
        txt = "".join(g.c for g in word)
        if len(word) >= 2 and all(g.fam == base_fam and not g.italic for g in word) and len(txt) >= 3:
            out.append(r"\text{" + txt + "}")
        else:
            out.append(r"\mathrm{" + txt + "}")
        word.clear()
    for g in glyphs:
        if g.is_space:
            flush()
            if out and out[-1] != r"\ ":
                out.append(r"\ ")
            prev = None
            continue
        if prev is not None:
            gap = g.x0 - prev.x1
            if gap > prof["word_high"] * prev.space:
                flush(); out.append(r"\quad ")
            elif gap >= prof["word_gap"] * prev.space and prev.c not in BINARY and g.c not in BINARY:
                flush(); out.append(r"\ ")
        if g.c.isalpha() and g.c.isascii() and not g.italic:
            word.append(g)
        else:
            flush()
            out.append(g.c if g.c.isalnum() and g.c.isascii() else tex_char(g.c))
        prev = g
    flush()
    tex = "".join(out)
    return re.sub(r"(\\ )+$", "", re.sub(r"^(\\ )+", "", tex))


def line_tex(items, prof):
    """[(glyph, level)] -> LaTeX with scripts"""
    items = sorted(items, key=lambda it: it[0].x0)
    segs = []
    for g, lvl in items:
        if segs and segs[-1][0] == lvl:
            segs[-1][1].append(g)
        else:
            segs.append((lvl, [g]))
    fam = prof["body_family"]
    out = []
    for i, (lvl, gs) in enumerate(segs):
        t = tokens(gs, prof, fam)
        if not lvl:
            out.append(t)
            continue
        kind = lvl.split(".")[-1]
        depth = lvl.count(".") + 1
        if kind.startswith("pre"):
            out.append("{}" + ("^{" if kind == "presup" else "_{") + t + "}")
        else:
            out.append(("^{" if kind == "sup" else "_{") + t + "}")
    tex = " ".join(x for x in out if x)
    tex = re.sub(r"\s+([\^_])", r"\1", tex)
    return re.sub(r"\s+", " ", tex).strip()


def lines_tex(lines, prof, bars=()):
    """maths lines (one block) -> LaTeX, lines joined by \\\\; fraction bars among them make \\frac"""
    mine = [b for b in bars if any(l.page == b.page and l.top - l.size <= (b.y0 + b.y1) / 2 <= l.bottom + l.size for l in lines)]
    if mine:
        return fraction_tex(lines, mine, prof)
    return r" \\ ".join(line_tex(l.items, prof) for l in lines)


def fraction_tex(lines, bars, prof):
    items = [(g, lvl, l) for l in lines for g, lvl in l.items]
    taken = set()
    pieces = []
    for bar in sorted(bars, key=lambda b: b.x1 - b.x0):
        y = (bar.y0 + bar.y1) / 2
        inx = lambda g: bar.x0 - 1 <= g.cx <= bar.x1 + 1
        num = [(g, lvl) for g, lvl, l in items if id(g) not in taken and inx(g) and g.bottom <= y + 0.5 and y - g.bottom < g.size]
        den = [(g, lvl) for g, lvl, l in items if id(g) not in taken and inx(g) and g.top >= y - 0.5 and g.top - y < g.size]
        inner = [p for p in pieces if not p.get("used") and bar.x0 - 1 <= p["x0"] and p["x1"] <= bar.x1 + 1 and p["page"] == bar.page]
        inner_num = [p for p in inner if p["y"] < y]
        inner_den = [p for p in inner if p["y"] > y]
        if not (num or inner_num) or not (den or inner_den):
            continue
        # numerator and denominator lines: the line nearest the bar on each side
        num = nearest(num, above=True)
        den = nearest(den, above=False)
        for g, _ in num + den:
            taken.add(id(g))
        for p in inner_num + inner_den:
            p["used"] = True
        def part(gl, inn):
            return assemble(promote(gl), inn, prof)
        tex = r"\frac{" + part(num, inner_num) + "}{" + part(den, inner_den) + "}"
        pieces.append({"x0": bar.x0, "x1": bar.x1, "y": y, "page": bar.page, "tex": tex})
    pieces = [p for p in pieces if not p.get("used")]
    rest = [l for l in lines]
    out = []
    for l in rest:
        its = [(g, lvl) for g, lvl in l.items if id(g) not in taken]
        mine = [p for p in pieces if p["page"] == l.page and l.top <= p["y"] <= l.bottom + 0.5 * l.size and not p.get("placed")]
        for p in mine:
            p["placed"] = True
        if its or mine:
            out.append(assemble(its, mine, prof))
    for p in pieces:
        if not p.get("placed"):
            out.append(p["tex"])
    return r" \\ ".join(x for x in out if x)


def nearest(part, above):
    """only the line of glyphs nearest the bar (the text line above a fraction is not its numerator)"""
    if not part:
        return part
    base = [g.oy for g, lvl in part if not lvl] or [g.oy for g, _ in part]
    edge = max(base) if above else min(base)
    size = max(g.size for g, _ in part)
    return [(g, lvl) for g, lvl in part if abs(g.oy - edge) < 0.9 * size or (lvl and abs(g.oy - edge) < 1.5 * size)]


def promote(items):
    """a numerator or denominator sits on its own baseline: its glyphs on the part's main baseline are its base"""
    if not items:
        return items
    base = [g for g, lvl in items if not lvl] or [g for g, _ in items]
    oy = max(set(round(g.oy) for g in base), key=lambda y: sum(1 for g in base if round(g.oy) == y))
    return [(g, "" if abs(g.oy - oy) < 1 else lvl) for g, lvl in items]


def assemble(items, pieces, prof):
    """glyph items and built fractions on one line -> LaTeX in x order"""
    parts, buf = [], []
    entries = sorted([("g", it[0].x0, it) for it in items] + [("f", p["x0"], p) for p in pieces], key=lambda e: e[1])
    for kind, _, v in entries:
        if kind == "g":
            buf.append(v)
        else:
            if buf:
                parts.append(line_tex(buf, prof)); buf = []
            parts.append(v["tex"])
    if buf:
        parts.append(line_tex(buf, prof))
    return " ".join(p for p in parts if p)
