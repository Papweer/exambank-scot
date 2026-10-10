"""Display maths: recognising a maths line, the rough LaTeX of its runs (scripts, stacked nuclear indices, symbols),
fractions from the bars with their numerators and denominators, and the tall brackets. Depends on draft_lines."""
import collections, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draft_spans import BRACKET_TEX, BRACKET_PAIRS
from draft_lines import script_of, line_runs, char_runs, merge_chars


OPERATORS = set("=×→+−±≈≤≥∝√∞∑∫·")


def math_like(line, in_table=False):
    """a line that is maths set as a display: operators from Symbol fonts, stacked small runs, mostly italic single
    letters; never a line with a run of ordinary words"""
    words = re.findall(r"[A-Za-z]{3,}", line["text"])
    if len(words) >= 3:
        return False
    kinds = {script_of(s, line) for s in line["spans"]} - {None}
    stacked = kinds == {"sup", "sub"}                    # an index above another: nuclear notation, not a value with a power
    if in_table:
        text = line["text"]
        return any(c in text for c in "=→≈≤≥∝") or stacked or bool(line.get("frac"))
    text = line["text"]
    first = line["spans"][0] if line["spans"] else None
    if first is not None and not first.italic and not first.sym and re.match(r"^\s*[a-z]{2,}\b", first.text):
        return bool(line.get("frac"))
    relation = any(c in text for c in "=→≈≤≥∝")
    ops = sum(1 for s in line["spans"] if s.sym and any(c in OPERATORS for c in s.text))
    italics = sum(1 for s in line["spans"] if s.italic and len(s.text.strip()) <= 3)
    sp = sorted(line["spans"], key=lambda s: s.x0)
    spaced = sum(1 for a, b in zip(sp, sp[1:]) if b.x0 - a.x1 > 2.5 * line["size"]) >= 2 and not words   # values set apart along the line
    # a value such as 4·1 × 10^26 J is prose with a superscript, not maths
    return bool(relation or stacked or spaced or (italics >= 2 and ops) or line.get("frac"))


SYMBOL_TEX = {"×": r"\times", "→": r"\rightarrow", "≈": r"\approx", "≤": r"\le", "≥": r"\ge", "±": r"\pm", "∝": r"\propto",
              "·": r"{\cdot}", "−": "-", "∞": r"\infty", "√": r"\sqrt", "°": r"^{\circ}", "Δ": r"\Delta", "∆": r"\Delta"}


GREEK_NAMES = {"α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "ε": "epsilon", "θ": "theta", "λ": "lambda", "μ": "mu",
               "ν": "nu", "π": "pi", "ρ": "rho", "σ": "sigma", "τ": "tau", "φ": "phi", "ω": "omega", "Δ": "Delta", "Ω": "Omega",
               "Σ": "Sigma", "η": "eta", "κ": "kappa", "ξ": "xi", "χ": "chi", "ψ": "psi", "ζ": "zeta", "ι": "iota", "υ": "upsilon"}


def tex_of_run(r):
    """one run as LaTeX: scripts become ^{} _{}, italics are variables, upright words are \\text{}, upright single
    letters \\mathrm{}, symbols their commands"""
    if "tex" in r:
        return r["tex"]
    t = r["s"].strip()
    if not t:
        return ""
    out = []
    for tok in re.findall(r"[A-Za-z]+|\d+(?:[.·]\d+)*|\s+|.", t):
        if tok.isspace():
            out.append(" ")
        elif re.fullmatch(r"[A-Za-z]+", tok):
            if r.get("i") or r.get("sup") or r.get("sub") or len(tok) == 1 and r.get("_sym"):
                out.append(tok)
            elif len(tok) <= 2 and tok[0].isupper():
                out.append(r"\mathrm{" + tok + "}")
            else:
                out.append(r"\text{" + tok + "}")
        elif tok in SYMBOL_TEX:
            out.append(" " + SYMBOL_TEX[tok] + " ")
        elif re.fullmatch(r"[α-ωΑ-Ω]", tok):
            out.append(" \\" + GREEK_NAMES.get(tok, tok) + " ")
        else:
            out.append(tok.replace("·", r"{\cdot}"))
    tex = re.sub(r"\s+", " ", "".join(out)).strip()
    for _ in range(6):
        tex = re.sub(r"\\text\{([^{}]*)\} \\text\{([^{}]*)\}", r"\\text{\1 \2}", tex)
    if r.get("ov"):
        tex = re.sub(r"^([A-Za-z])", r"\\bar{\1}", tex)        # the bar over the (first) letter: mean velocity
    if r.get("sup") or r.get("sub"):
        tex = re.sub(r"(?<=[A-Za-z]{2}) (?=[A-Za-z]{2})", r"\\ ", tex)      # KaTeX drops a bare space: "down slope" keeps its
        return ("^{" if r.get("sup") else "_{") + tex + "}"
    return tex


def rough_tex(line, runs=None):
    """a first LaTeX guess for a maths line: a sup and a sub run on the same x make a stacked index"""
    runs = runs if runs is not None else line_runs(line, line["size"], keep_pos=True)
    parts, i = [], 0
    while i < len(runs):
        r = runs[i]
        if (r.get("sup") or r.get("sub")) and "_x0" in r:
            # a stack of scripts: the sup and sub runs up to the next base, overlapping in x (nuclear notation)
            j = i
            while j + 1 < len(runs) and (runs[j + 1].get("sup") or runs[j + 1].get("sub")) and "_x0" in runs[j + 1] and \
                    runs[j + 1]["_x0"] < max(x["_x1"] for x in runs[i:j + 1]) + 0.5:
                j += 1
            stack = runs[i:j + 1]
            sups = [x for x in stack if x.get("sup")]
            subs = [x for x in stack if x.get("sub")]
            if sups and subs:
                sup_t = "".join(x["s"].strip() for x in sorted(sups, key=lambda x: x["_x0"]))
                sub_t = "".join(x["s"].strip() for x in sorted(subs, key=lambda x: x["_x0"]))
                prescript = j + 1 < len(runs) and not runs[j + 1].get("sup") and not runs[j + 1].get("sub")
                parts.append(("{}" if prescript else "") + tex_of_run({"s": sup_t, "sup": 1}) + tex_of_run({"s": sub_t, "sub": 1}))
                i = j + 1
                continue
        if (r.get("sub") or r.get("sup")) and i + 1 < len(runs) and runs[i + 1].get("sub") and "_sz" in r and "_sz" in runs[i + 1] \
                and runs[i + 1]["_sz"] < 0.8 * r["_sz"] and runs[i + 1].get("_b", 0) > r.get("_b", 0) + 0.1 * r["_sz"]:   # smaller and lower
            inner = tex_of_run({**runs[i + 1], "sub": None, "sup": None})
            outer = tex_of_run({**r, "sub": None, "sup": None})
            parts.append(("_{" if r.get("sub") else "^{") + outer + "_{" + inner + "}}")
            i += 2
            continue
        if line is not None and i > 0 and "_x0" in r and "_x1" in runs[i - 1] and r["_x0"] - runs[i - 1]["_x1"] > 2.5 * line["size"] \
                and not re.fullmatch(r"\s*\(?\s*(\d|½|1½|2½)(\s+or\s+0)?\s*\)?\s*", "".join(x.get("s", "") for x in runs[i:])) and not (i == 1 and r.get("_sym")):
            parts.append(r"\qquad")                                    # values set apart along the line keep their space (not a mark)
        parts.append(tex_of_run(r))
        i += 1
    tex = " ".join(p for p in parts if p)
    if line is not None:
        tex = bracket_tex(tex)
    tex = re.sub(r"\^\{-\} *\^\{(\d+)\}", r"^{-\1}", tex)
    for _ in range(4):                                                       # scripts set in several faces: one script
        tex = re.sub(r"_\{([^{}]*)\} *_\{([^{}]*)\}", r"_{\1\2}", tex)
        tex = re.sub(r"\^\{([^{}]*)\} *\^\{([^{}]*)\}", r"^{\1\2}", tex)
    tex = re.sub(r"\s*\(\s*(\d|½)\s*\)\s*$", r" \\quad (\1)", tex)              # a mark ends the line
    tex = re.sub(r"\s+(½|1)\s*$", lambda m: " \\quad " + m.group(1), tex) if re.search(r"[=)]\s+(½|1)\s*$", tex) else tex
    return re.sub(r"\s+", " ", tex).strip()


def fraction_tex(group, bars, body):
    """lines around fraction bars -> LaTeX with \\frac: each bar takes the characters above and below it within its
    x-range as numerator and denominator; what is left is grouped by line (one equation per line) with the fractions
    placed by x; marks "(1)" go to the end of their line."""
    bars = sorted(bars, key=lambda b: (b.width, b.x0))              # narrow bars first: an inner fraction before the one around it
    chars = [c for ln in group for c in char_runs(ln, body)]
    pieces, taken = [], set()
    mid = lambda c: (c["_x0"] + c["_x1"]) / 2
    def assemble(items):                             # characters and fraction pieces in x order -> LaTeX
        parts, buf = [], []
        for it in sorted(items, key=lambda it: it["x"] if "tex" in it else it["_x0"]):
            if "tex" in it:
                if buf:
                    parts.append(rough_tex(None, merge_chars(buf, body))); buf = []
                parts.append(it["tex"])
            else:
                buf.append(it)
        if buf:
            parts.append(rough_tex(None, merge_chars(buf, body)))
        return " ".join(p for p in parts if p)
    for bar in bars:
        tol = lambda c: 8 if c["s"] in BRACKET_TEX else 3           # a bracket round a numerator / denominator reaches past the bar
        # a tall bracket belongs to a numerator / denominator only when it fits inside that band
        # a tall bracket belongs to a numerator / denominator only when it fits inside that band and hugs the bar
        in_num = lambda c: (c["_y0"] > bar.y0 - 3.4 * body and bar.y0 - 0.8 * body < c["_y1"] < bar.y0 + 0.3 * body) if c["s"] in BRACKET_TEX else (bar.y0 - 1.6 * body < c["_yb"] < bar.y0)
        in_den = lambda c: (bar.y1 - 0.3 * body < c["_y0"] < bar.y1 + 0.8 * body and c["_y1"] < bar.y1 + 3.4 * body) if c["s"] in BRACKET_TEX else (bar.y1 < c["_yb"] - 0.3 * body < bar.y1 + 1.6 * body)
        num = [c for c in chars if id(c) not in taken and in_num(c) and bar.x0 - tol(c) <= mid(c) <= bar.x1 + tol(c)]
        den = [c for c in chars if id(c) not in taken and in_den(c) and bar.x0 - tol(c) <= mid(c) <= bar.x1 + tol(c)]
        # only the line nearest the bar: the text line above a fraction is not its numerator ("Alternative method:")
        def nearest(part, above):
            plain = [c for c in part if c["s"] not in BRACKET_TEX]
            if not plain:
                return part
            edge = max(c["_yb"] for c in plain) if above else min(c["_yb"] for c in plain)
            return [c for c in part if c["s"] in BRACKET_TEX or abs(c["_yb"] - edge) < 0.9 * body]
        num, den = nearest(num, True), nearest(den, False)
        # an inner fraction already built sits in the numerator or denominator of a wider bar around it
        inner_num = [pc for pc in pieces if not pc.get("used") and bar.y0 - 2.6 * body < pc["y"] < bar.y0 and bar.x0 - 3 <= pc["x0"] and pc["x1"] <= bar.x1 + 3]
        inner_den = [pc for pc in pieces if not pc.get("used") and bar.y1 < pc["y"] < bar.y1 + 2.6 * body and bar.x0 - 3 <= pc["x0"] and pc["x1"] <= bar.x1 + 3]
        if not (num or inner_num) or not (den or inner_den):
            continue
        for part in (num, den):                       # a numerator sits above its line: not a superscript (an exponent inside it still is)
            if not part:
                continue
            plain = [c for c in part if not c.get("sup") and not c.get("sub")] or part
            modal = collections.Counter(round(c["_yb"]) for c in plain).most_common(1)[0][0]
            for c in part:
                if abs(c["_yb"] - modal) < 0.2 * body:
                    c.pop("sup", None); c.pop("sub", None)
        for c in num + den:
            taken.add(id(c))
        for pc in inner_num + inner_den:
            pc["used"] = True
        tex = r"\frac{" + assemble(num + inner_num) + "}{" + assemble(den + inner_den) + "}"
        pieces.append({"x": bar.x0, "x0": bar.x0, "x1": bar.x1, "y": (bar.y0 + bar.y1) / 2, "tex": tex})
    pieces = [pc for pc in pieces if not pc.get("used")]
    if not pieces:
        return None
    rest = [c for c in chars if id(c) not in taken]
    lines = {}
    for c in rest:
        lines.setdefault(round(c["_y"]), []).append(c)
    ys = sorted(lines)
    for i, y in enumerate(ys):                        # a mark set level with a numerator belongs to the fraction's line
        if re.fullmatch(r"\(?(½|1½|\d)\)?", "".join(c["s"] for c in lines[y]).strip()) and len(ys) > 1:
            other = ys[i + 1] if i + 1 < len(ys) and ys[i + 1] - y < 2.2 * body else (ys[i - 1] if i > 0 and y - ys[i - 1] < 2.2 * body else None)
            if other is not None:
                lines[other].extend(lines.pop(y))
    ys = sorted(lines)
    piece_line = {}
    for pc in pieces:                       # attach each fraction to the main line running through its bar
        y = min(ys, key=lambda y: abs(y - pc["y"])) if ys else None
        if y is None or abs(y - pc["y"]) > 1.2 * body:
            y = round(pc["y"]); lines.setdefault(y, []); ys = sorted(lines)
        lines[y].append(pc); piece_line[id(pc)] = y
    for y in sorted(lines):                 # an "=" set level with the bar but on a numerator's baseline: the fraction's line
        if any("tex" in it for it in lines[y]) or len(lines[y]) > 3 or any(c["s"].isalpha() for c in lines[y]):
            continue                        # (a few symbols only: a text label beside the fraction keeps its own lines)
        near = next((pc for pc in pieces if all(abs(c["_yb"] - pc["y"]) < 0.9 * body for c in lines[y]) and piece_line[id(pc)] != y), None)
        if near is not None:
            lines[piece_line[id(near)]].extend(lines.pop(y))
    out = []
    for y in sorted(lines):
        out.append(bracket_tex(assemble(lines[y])))
    return re.sub(r"\s+", " ", r" \\ ".join(out)).strip()


def bracket_tex(tex):
    """the bracket placeholders of one line: \\left/\\right when the line balances them, plain brackets otherwise;
    a word before a variable keeps its space ("Accept f")"""
    tex = re.sub(r"(\\text\{[^{}]*\}) (?=[A-Za-z\d(]|\\(?!quad|qquad|hspace)[A-Za-z])", r"\1\\ ", tex)   # not before a mark or a line break
    tex = re.sub(r"([A-Za-z\d})]) (\\text\{)", r"\1\\ \2", tex)                                          # "ma anywhere": the space before a word
    tex = re.sub(r"(\\mathrm\{[^{}]*\}) (?=[A-Za-z])", r"\1\\ ", tex)                                      # "I u = 0": the gap after a roman numeral
    for l, r in BRACKET_PAIRS:
        balanced = tex.count(l) == tex.count(r)
        tex = tex.replace(l, BRACKET_TEX[l][0 if balanced else 1] + " ").replace(r, " " + BRACKET_TEX[r][0 if balanced else 1])
    return tex
