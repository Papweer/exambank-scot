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
              "·": r"{\cdot}", "•": r"\text{•}", "−": "-", "∞": r"\infty", "√": r"\surd", "°": r"^{\circ}", "Δ": r"\Delta", "⇒": r"\Rightarrow",
              "∑": r"\sum", "∫": r"\int", "≠": r"\ne", "÷": r"\div", "∴": r"\therefore", "′": "'", "%": r"\%",
              "{": r"\{", "}": r"\}", "&": r"\&", "#": r"\#", "_": r"\_", "^": r"\hat{}", "~": r"\sim", "∼": r"\sim"}
GREEK = {"α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "ε": "varepsilon", "θ": "theta", "λ": "lambda", "μ": "mu",
         "ν": "nu", "π": "pi", "ρ": "rho", "σ": "sigma", "τ": "tau", "φ": "phi", "ϕ": "phi", "ω": "omega", "Ω": "Omega",
         "Σ": "Sigma", "η": "eta", "κ": "kappa", "ξ": "xi", "χ": "chi", "ψ": "psi", "ζ": "zeta", "Φ": "Phi", "Λ": "Lambda",
         "Θ": "Theta", "Γ": "Gamma", "Π": "Pi", "Ψ": "Psi"}
BINARY = set("=+−×÷±≈→<>≤≥∝⇒")


def tex_char(c):
    if c in SYMBOL_TEX:
        t = SYMBOL_TEX[c]
        return t + " " if re.search(r"\\[A-Za-z]+$", t) else t     # "\times s", never "\timess"
    if c in GREEK:
        return "\\" + GREEK[c] + " "
    return c


def tex_text(s):
    """a short plain string (an index) as LaTeX"""
    return "".join(tex_char(c) for c in s)


OVER = set()          # ids of glyphs under an overline (the bar of d̄); set by text.paragraph_blocks for the piece


def tokens(glyphs, prof, base_fam):
    r"""glyphs of one level (x order) -> LaTeX: letters grouped into upright words, spaces from the gaps; a glyph
    under an overline is \bar{} (several in a row: \overline{})"""
    glyphs = list(glyphs)
    barred = [g for g in glyphs if id(g) in OVER]
    if barred:
        # each run of overlined glyphs becomes one token, set as its own group
        out, run = [], []
        def close():
            if run:
                inner = tokens(run, prof, base_fam) if len(run) > 1 else (run[0].c if run[0].c.isalnum() and run[0].c.isascii() else tex_char(run[0].c))
                out.append((r"\bar{" if len(run) == 1 else r"\overline{") + inner + "}")
                run.clear()
        rest = []
        for g in glyphs:
            if id(g) in OVER and not g.is_space:
                if rest:
                    out.append(tokens(rest, prof, base_fam)); rest = []
                run.append(g)
            else:
                close(); rest.append(g)
        close()
        if rest:
            out.append(tokens(rest, prof, base_fam))
        return "".join(out)
    out, word, prev, last = [], [], None, None          # last: the last glyph that is not a space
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
        elif last is not None and out and out[-1] == r"\ " and g.x0 - last.x1 > prof["word_high"] * last.space:
            out[-1] = r"\quad "                         # a space glyph, then more white: set apart (a mark: "2as    ½")
        if g.c.isalpha() and g.c.isascii() and not g.italic:
            word.append(g)
        else:
            flush()
            out.append(g.c if g.c.isalnum() and g.c.isascii() else tex_char(g.c))
        prev = last = g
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
    # a stack of prescripts (nuclear notation: mass number over atomic number, set digit by digit) is one segment
    # pair: the pre-superscript digits and the pre-subscript digits, in x order
    merged = []
    for lvl, gs in segs:
        if lvl in ("presup", "presub") and merged and merged[-1][0] in ("prestack",):
            merged[-1][1].setdefault(lvl, []).extend(gs)
        elif lvl in ("presup", "presub"):
            merged.append(("prestack", {lvl: list(gs)}))
        else:
            merged.append((lvl, gs))
    segs = merged
    fam = prof["body_family"]
    out = []
    for i, (lvl, gs) in enumerate(segs):
        if lvl == "prestack":
            sup = tokens(sorted(gs.get("presup", []), key=lambda g: g.x0), prof, prof["body_family"])
            sub = tokens(sorted(gs.get("presub", []), key=lambda g: g.x0), prof, prof["body_family"])
            out.append("{}^{" + sup + "}_{" + sub + "}")
            continue
        t = tokens(gs, prof, fam)
        if i and not lvl:                     # the gap from the segment before (a script) to this one
            prev = segs[i - 1][1]
            prev = [g for v in prev.values() for g in v] if isinstance(prev, dict) else prev
            if segs[i - 1][0] == "prestack":
                out.append("")                 # a prescript sits against its element: no space
                continue_gap = False
            a = [g for g in prev if not g.is_space] if segs[i - 1][0] != "prestack" else []
            b = [g for g in gs if not g.is_space]
            if a and b:
                gap = b[0].x0 - max(g.x1 for g in a)
                sp = max(g.space for g in a)
                if gap > prof["word_high"] * sp:
                    out.append(r"\quad")
                elif gap >= prof["word_gap"] * sp and b[0].c not in BINARY:
                    out.append(r"\ ")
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
    for _ in range(4):                     # one script set in pieces ("E_k before"): one script
        tex = re.sub(r"_\{([^{}]*)\}\s*_\{([^{}]*)\}", r"_{\1\\ \2}", tex)
        tex = re.sub(r"\^\{([^{}]*)\}\s*\^\{([^{}]*)\}", r"^{\1\\ \2}", tex)
    return re.sub(r"\s+", " ", tex).strip()


# tall brackets are drawn in pieces (top, extensions, bottom) stacked at one x; a stack becomes one bracket
PIECES = {"⎛": "(", "⎜": "(", "⎝": "(", "⎞": ")", "⎟": ")", "⎠": ")", "⎡": "[", "⎢": "[", "⎣": "[", "⎤": "]", "⎥": "]",
          "⎦": "]", "⎧": "{", "⎨": "{", "⎩": "{", "⎫": "}", "⎬": "}", "⎭": "}", "⎪": None}
TALL = {"(": "⟮", ")": "⟯", "[": "⟦", "]": "⟧", "{": "⦃", "}": "⦄"}
TALL_TEX = {"⟮": (r"\left(", "("), "⟯": (r"\right)", ")"), "⟦": (r"\left[", "["), "⟧": (r"\right]", "]"),
            "⦃": (r"\left\{", r"\{"), "⦄": (r"\right\}", r"\}")}


def merge_tall_brackets(lines):
    """bracket pieces stacked at one x -> one bracket glyph on the line nearest the stack's middle"""
    from typeset.piece import PLine
    from typeset.glyphs import Glyph
    pieces = [(g, l) for l in lines for g, lvl in l.items if g.c in PIECES]
    if not pieces:
        return lines
    stacks = []
    for g, l in sorted(pieces, key=lambda p: (round(p[0].x0), p[0].oy)):
        st = next((st for st in stacks if abs(st[0][0].x0 - g.x0) <= 1.5 and g.top - st[-1][0].bottom < g.size), None)
        (st.append((g, l)) if st else stacks.append([(g, l)]))
    drop, add = set(), {}
    for st in stacks:
        kind = next((PIECES[g.c] for g, _ in st if PIECES[g.c]), None)
        if kind is None:
            continue
        mid = (min(g.top for g, _ in st) + max(g.bottom for g, _ in st)) / 2
        holding = [l for l in lines if l.top <= mid <= l.bottom and any(g.c not in PIECES for g, _ in l.items)]
        home = max(holding, key=lambda l: len(l.items)) if holding else min(lines, key=lambda l: abs((l.top + l.bottom) / 2 - mid))
        t = st[0][0]
        b = Glyph()
        for k in Glyph.__slots__:
            setattr(b, k, getattr(t, k))
        b.c = TALL[kind] if len(st) > 1 else kind
        b.top, b.bottom, b.oy = min(g.top for g, _ in st), max(g.bottom for g, _ in st), home.oy
        drop |= {id(g) for g, _ in st}
        add.setdefault(id(home), []).append(b)
    out = []
    for l in lines:
        items = [(g, lvl) for g, lvl in l.items if id(g) not in drop] + [(b, "") for b in add.get(id(l), [])]
        if items:
            m = PLine(items, l.oy, l.size, l.page, l.region)
            m.tags = l.tags
            out.append(m)
    return out


def tall_tex(tex):
    """the tall-bracket placeholders of one line: \\left / \\right when the line holds both sides, else plain"""
    for l, r in (("⟮", "⟯"), ("⟦", "⟧"), ("⦃", "⦄")):
        ok = tex.count(l) == tex.count(r)
        tex = tex.replace(l, TALL_TEX[l][0 if ok else 1] + " ").replace(r, " " + TALL_TEX[r][0 if ok else 1])
    return tex


def lines_tex(lines, prof, bars=(), radicals=()):
    """maths lines (one block) -> LaTeX, lines joined by \\\\; fraction bars among them make \\frac"""
    lines = merge_tall_brackets(lines)
    return r" \\ ".join(tall_tex(t) for t in _lines_tex(lines, prof, bars, radicals).split(r" \\ "))


def _lines_tex(lines, prof, bars=(), radicals=()):
    mine = [b for b in bars if any(l.page == b.page and l.top - l.size <= (b.y0 + b.y1) / 2 <= l.bottom + l.size for l in lines)]
    roots = [r for r in radicals if any(l.page == r.page and l.top - l.size <= r.y <= l.bottom + l.size for l in lines)]
    if mine or roots:
        return fraction_tex(lines, mine, prof, roots)
    return r" \\ ".join(line_tex(l.items, prof) for l in lines)


def fraction_tex(lines, bars, prof, radicals=()):
    """the numerator of a bar is the line whose base glyphs rest on it, within one size above it and within its
    width, with their scripts; the denominator the line whose base glyphs hang from it. Narrow bars first, so an
    inner fraction is built before the one round it."""
    taken = set()
    pieces = []
    def part(bar, y, above):
        inx = lambda g: bar.x0 - 1 <= g.cx <= bar.x1 + 1
        out = []
        for l in lines:
            if l.page != bar.page:
                continue
            base = [g for g, lvl in l.items if not lvl and not g.is_space and inx(g) and id(g) not in taken]
            if not base:
                continue
            rests = (lambda g: g.oy <= y + 0.5 and y - g.bottom < g.size) if above else (lambda g: g.top >= y - 0.5 and g.top - y < g.size)
            if any(rests(g) for g in base):
                out += [(g, lvl) for g, lvl in l.items if inx(g) and id(g) not in taken and not g.is_space]
        return out
    constructs = [("frac", b, b.x1 - b.x0) for b in bars] + [("sqrt", r, r.x1 - r.x0) for r in radicals]
    for kind, bar, _ in sorted(constructs, key=lambda c: c[2]):        # inner ones first
        if kind == "sqrt":
            r = bar
            inr = lambda g: r.bx0 - 1 <= g.cx <= r.x1 + 1 and g.top >= r.y - 0.5 and g.bottom <= r.bottom + 1.5
            content = [(g, lvl) for l in lines if l.page == r.page for g, lvl in l.items if inr(g) and id(g) not in taken and not g.is_space]
            inner = [p for p in pieces if not p.get("used") and r.bx0 - 1 <= p["x0"] and p["x1"] <= r.x1 + 1 and r.y < p["y"] <= r.bottom + 1 and p["page"] == r.page]
            if not content and not inner:
                continue
            for g, _ in content:
                taken.add(id(g))
            for p in inner:
                p["used"] = True
            tex = r"\sqrt{" + assemble(promote(content), inner, prof) + "}"
            pieces.append({"x0": r.x0, "x1": r.x1, "y": (r.y + r.bottom) / 2, "page": r.page, "tex": tex})
            continue
        y = (bar.y0 + bar.y1) / 2
        num, den = part(bar, y, True), part(bar, y, False)
        inner = [p for p in pieces if not p.get("used") and bar.x0 - 1 <= p["x0"] and p["x1"] <= bar.x1 + 1 and p["page"] == bar.page
                 and abs(p["y"] - y) < 1.5 * max((l.size for l in lines), default=12)]     # its bar a line from this one
        inner_num = [p for p in inner if p["y"] < y]
        inner_den = [p for p in inner if p["y"] > y]
        if not (num or inner_num) or not (den or inner_den):
            continue
        for g, _ in num + den:
            taken.add(id(g))
        for p in inner_num + inner_den:
            p["used"] = True
        tex = r"\frac{" + assemble(promote(num), inner_num, prof) + "}{" + assemble(promote(den), inner_den, prof) + "}"
        pieces.append({"x0": bar.x0, "x1": bar.x1, "y": y, "page": bar.page, "tex": tex})
    pieces = [p for p in pieces if not p.get("used")]
    # each fraction sits on the line whose glyphs are left beside it, its bar at the line's maths axis (above the
    # baseline): the line with glyphs left whose box holds the bar, nearest by baseline; a fraction with no such
    # line is a line of its own
    rest = {id(l): [(g, lvl) for g, lvl in l.items if id(g) not in taken] for l in lines}
    home = {}
    for p in pieces:
        cands = [l for l in lines if l.page == p["page"] and rest[id(l)] and l.top <= p["y"] <= l.bottom]
        if cands:
            home[id(p)] = min(cands, key=lambda l: abs(l.oy - p["y"]))
    rows = []                      # (y, items, pieces)
    for l in lines:
        mine = [p for p in pieces if home.get(id(p)) is l]
        if rest[id(l)] or mine:
            rows.append((l.oy, rest[id(l)], mine))
    for p in pieces:
        if id(p) not in home:
            rows.append((p["y"], [], [p]))
    rows.sort(key=lambda r: r[0])
    out = [assemble(its, mine, prof) for _, its, mine in rows]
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
