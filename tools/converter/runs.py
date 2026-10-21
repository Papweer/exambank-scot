"""Chunks -> runs (docs/converter.md, "Lines, runs and maths"; the run format: docs/data_format.md, "Objects").

  runs(chunk, ctx) -> [run]: {"s": text} with optional b, i, u, sup, sub, size, color, ls; a formula is {"tex": None, "ph":
  its placeholder}, its LaTeX given by assembly (maths_model.choose). Runs carry `_g` (their glyphs, for the checks
  and the layout model's own-font widths); assembly drops it.
  underline_rules(glyphs, drawings) -> the indices of a region's rules that underline text (what runs mark `u` and
      assembly claims)
  underlined(glyph, rules) -> the glyph has a rule just under it

Style from the font flags; scripts from the line model; `size` where a run's size differs from what the style gives
it (the body size, or a script's share of the body size); `color` where it is not black; underline from a rule just under
the text; `ls`, the letter spacing (em) of a line printed condensed or spread (_tracking). A word space the PDF left out (words placed apart, no space glyph) is put back. Characters stay as printed.
"""
import bisect, statistics
from converter import lines, layout
from converter.maths import PLACEHOLDER
from converter.geometry import joins
from converter.symbols import BINARY
from converter.faces import CODE, HOUSE, family, code_font

MISSING_SPACE = 0.5      # share of a word space: a wider gap without a space glyph is a space
TRACK_MIN = 0.004        # em: a run's letters printed this much closer or further apart than the font sets them are
TRACK_PAIRS = 3          # spaced so (a line condensed to fit: 2019 P2 Q4), measured over this many pairs at least
TOGETHER = 0.3           # of the limit: an operator's two gaps this alike are judged together
POINTS = set("·⋅∙.")     # a decimal point between two digits takes no space either side (old 2008 scheme Q26's "7 ⋅5")
SPACE_KIND = 0.02        # em: a space whose gap is this close to a special space's width is that space
NARROW = 0.75            # of a word space: words placed apart this much or less without a space glyph are set with
                         # the fixed spaces that fit, not a word space (a gap nearly a word wide is one stretched)
UNDER = (0.3, 0.35)      # an underline lies between 0.3 pt and 0.35 em under the baseline
UNDER_MIN = 2.0          # pt: and is no shorter (a dot is no underline)
TWINS = dict(zip("ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ", "ABEZHIKMNOPTYX"))   # Greek capitals drawn as Latin ones: in a word of Latin
                       # letters or digits, typed for them (Higher Chemistry 2022's "7Η₂Ο", "Μg(s)")
LOOKALIKES = {"\u0245": "Λ", "\u01a9": "Σ", "\u2794": "→"}   # Latin letters typed for Greek ones (the Λb and Σ
                                                             # baryons), a Wingdings arrow: when
                                               # sqa-font lacks them


def underlined(g, rules):
    if g["dir"] != [1.0, 0.0] or g["c"].isspace():
        return False
    cx = (g["bb"][0] + g["bb"][2]) / 2
    return any(r[0] - 0.5 <= cx <= r[2] + 0.5 and g["y"] + UNDER[0] <= (r[1] + r[3]) / 2 <= g["y"] + UNDER[1] * g["sz"]
               for r in rules)


def _latin_word(chunk, k):
    """the glyph at k stands in a word of Latin letters or digits (its neighbours, scripts included), no Greek letter
    in it but the twins"""
    word = []
    for step in (-1, 1):
        j = k + step
        while 0 <= j < len(chunk) and not chunk[j]["c"].isspace():
            word.append(chunk[j]["c"])
            j += step
    return any(c.isascii() and c.isalnum() for c in word) and not any("\u0370" <= c <= "\u03ff" and c not in TWINS
                                                                      for c in word)


def is_code(g, ctx):
    """a glyph printed in one of the document's code faces (ctx "code"), at its code size where one is set (ctx
    "code_size": a course's older code face, Times, prints prose at other sizes)"""
    fam = family(g["f"])
    return fam in ctx.get("code", CODE) and (fam not in ctx.get("code_size", {}) or abs(g["sz"] - ctx["code_size"][fam]) <= CODE_SIZE_TOL)


CODE_SIZE_TOL = 0.6   # pt


def _attrs(g, ctx):
    a = {}
    if g["c"] == PLACEHOLDER and "maths" in g:          # (a formula's place; never a printed U+FFFC)
        return {"maths": 1}
    if g["b"]:
        a["b"] = 1
    if g["i"]:
        a["i"] = 1
    if is_code(g, ctx):
        a["font"] = code_font(family(g["f"]))
    if g["lv"] > 0:
        a["sup"] = 1
    elif g["lv"] < 0:
        a["sub"] = 1
    want = ctx["size"] * (ctx["sup"] if g["lv"] > 0 else ctx["sub"]) if g["lv"] else ctx["size"]
    if abs(g["sz"] - want) > (0.3 if g["lv"] else 0.05):
        a["size"] = round(g["sz"], 2)
    if g.get("col"):
        a["color"] = g["col"]
    if underlined(g, ctx["rules"]):
        a["u"] = 1
    return a


def _space_char(chunk, k, ctx):
    """the space a lone space glyph stands for, from the gap it leaves: InDesign's sixth space (1/6 em, "m s⁻¹"), an
    em space…, or a word space (also when the line is justified: its spaces are all stretched alike)"""
    if not ctx.get("spaces") or is_code(chunk[k], ctx):   # (a code face's space is one: sqa-code's, 0.6 em,
        return " "                                         #  Courier's)
    before = next((g for g in reversed(chunk[:k]) if not g["c"].isspace()), None)
    after = next((g for g in chunk[k + 1:] if not g["c"].isspace()), None)
    if before is None or after is None or chunk[k - 1]["c"].isspace() or chunk[k + 1]["c"].isspace():
        return " "
    gap = (lines.along(after)[0] - lines.along(before)[1]) / chunk[k]["sz"]
    spaces = {**ctx["spaces"], **(ctx.get("wide", {}) if _sign(before, after) else {})}
    best = min(spaces, key=lambda c: abs(spaces[c] - gap))
    if abs(spaces[best] - gap) <= SPACE_KIND:
        return best
    if ctx.get("house") and (before.get("maths") or after.get("maths")):   # MathType's padding beside a formula,
        word = (chunk[k]["bb"][2] - chunk[k]["bb"][0]) / chunk[k]["sz"]   # over the word space (AH Mathematics'
                                                                           # "Find dy/dx in": 0.24 em; a paper in
                                                                           # the house font: others are re-set)
        if PADDING[0] <= gap - word <= PADDING[1]:
            return " " + (_spaces_for(gap - word, ctx["spaces"]) or "")
    return _sign_spaces(before, after, gap, ctx) or " "


PADDING = (0.08, 0.6)    # em past a word space beside a formula: MathType's padding, kept as fixed spaces


def _sign(before, after):
    """the gap between two glyphs is beside an equation's sign (WIDE_AFTER, on the baseline)"""
    return before["c"] in WIDE_AFTER and before["lv"] == 0 or after["c"] in WIDE_AFTER and after["lv"] == 0


def _sign_spaces(before, after, gap, ctx):
    """the spaces a gap of gap em beside an equation's sign is set with, when it is WIDE_GAP or wider: one en or em
    space, or several adding up to it; else None"""
    if not ctx.get("wide") or not ctx.get("spaces") or gap < WIDE_GAP or not _sign(before, after):
        return None
    return _spaces_for(gap, {**ctx["spaces"], **ctx["wide"]})


WIDE_GAP = 0.45        # em: a gap beside an equation's sign this wide that no one space matches is set as several
                       # (N5 Chemistry's "+ 2e⁻", 0.75 em; options in columns two ems apart, "NaCl(s)  +  H₂O(ℓ)";
                       # AH Chemistry's "(aq) →", 0.57 em), with or without a space glyph in it
_combos = {}


def _spaces_for(gap, spaces):
    """the fewest spaces (at most five) whose widths add up to gap, within SPACE_KIND, or None"""
    key = tuple(sorted(spaces.items()))
    if key not in _combos:
        import itertools
        found = {}
        chars = sorted(spaces, key=lambda c: -spaces[c])
        for n in range(1, 6):
            for combo in itertools.combinations_with_replacement(chars, n):
                found.setdefault(round(sum(spaces[c] for c in combo), 3), "".join(combo))
        _combos[key] = sorted(found.items())
    fits = [(width, text) for width, text in _combos[key] if abs(width - gap) <= SPACE_KIND]
    return min(fits, key=lambda t: (len(t[1]), abs(t[0] - gap)))[1] if fits else None


WIDE_AFTER = "→⇌+"     # an equation's arrow or plus on the line (never a raised charge's): InDesign's en or em
                       # space after it (Higher Chemistry's "2AlCl₃(aq) + 3K₂CO₃(aq) → Al₂(CO₃)₃(s)") or before it
                       # (N5 Chemistry's "Al³⁺ + 3e⁻ → Al", an em on each side of every sign), never a justified
                       # line's stretched word space


def underlines(r, glyphs):
    """the glyphs rule r underlines: those just above it (underlined), when it runs no further than what stands over
    it (they and their scripts: "10¹⁴" underlined whole), give or take half an em (a wire under a figure label is no
    underline) -> [glyph], [] when it is none"""
    under = [g for g in glyphs if underlined(g, [r])]
    if not under:
        return []
    em, y = max(g["sz"] for g in under), (r[1] + r[3]) / 2
    over = [g for g in glyphs if not g["c"].isspace() and r[0] - 0.5 <= (g["bb"][0] + g["bb"][2]) / 2 <= r[2] + 0.5
            and y - em <= g["y"] < y]
    return under if r[0] >= min(g["bb"][0] for g in over) - 0.5 * em and r[2] <= max(g["bb"][2] for g in over) + 0.5 * em \
        else []


def underline_rules(glyphs, drawings):
    """the indices of a region's rules that underline text: horizontal, solid (a dashed one is a diagram's: N5 2025 P2
    Q14's layer line under "pipe being investigated"), UNDER_MIN long or more, with glyphs just above them and no
    longer than what stands over them (underlines), and standing alone (a wire, an arrow's shaft or a graph's line
    under a label joins other lines at its ends: 2012 P1 Q31's "12 V", 2008 P1 Q21's "30 m s⁻¹"); each tried against
    the glyphs whose baselines lie within an em above it, found by bisection"""
    printed = sorted(((g["y"], k, g) for k, g in enumerate(glyphs) if not g["c"].isspace()), key=lambda t: (t[0], t[1]))
    ys = [t[0] for t in printed]
    big = max((g["sz"] for _, _, g in printed), default=0.0)
    out = set()
    for i, d in drawings:
        r = d["r"]
        if d["k"] != "h" or d.get("dash") or r[2] - r[0] < UNDER_MIN:
            continue
        mid = (r[1] + r[3]) / 2
        near = printed[bisect.bisect_left(ys, mid - big - 1e-6):bisect.bisect_left(ys, mid)]
        if underlines(r, [g for _, _, g in near]) and not _joined(i, d, drawings):
            out.add(i)
    return out


def _joined(i, d, drawings):
    """another drawing's line passes within geometry.JOIN of either end of rule d (drawing i); a thin rule within 1.5 pt
    of its height is no other (an underline drawn in pieces, stepping down under a subscript: revised 2013 P1 Q30's
    "V₂ – V₁")"""
    r = d["r"]
    y = (r[1] + r[3]) / 2
    for j, e in drawings:
        b = e["r"]
        if j == i or (e["k"] == "h" and b[3] - b[1] <= 1.5 and abs((b[1] + b[3]) / 2 - y) <= 1.5):
            continue
        if joins(r[0], y, e) or joins(r[2], y, e):
            return True
    return False


def runs(chunk, ctx):
    """ctx: {"size": body size, "space": word space (em), "sup", "sub": script size shares, "rules": [underline boxes]
    (the region's: underline_rules),
    "spaces": {space character: em} the special spaces sqa-font has}"""
    out, prev, spaced = [], None, False          # prev: (the last printed glyph, its attributes)
    base = None                                  # (the last printed glyph on the baseline, its attributes)
    def inherit(frm=None):
        frm = frm or prev
        return {k: v for k, v in frm[1].items() if k not in ("maths", "u", "sup", "sub")} if frm and not frm[1].get("maths") else {}
    for k, g in enumerate(chunk):
        if g["c"].isspace():
            a = inherit(base if g["lv"] == 0 and prev and prev[0]["lv"] else None)   # (on the baseline after a script:
            if g["lv"]:                                   # its base's size, not the script's: 2017 P2 Q13's "S₁ is")
                a["sup" if g["lv"] > 0 else "sub"] = 1
            if underlined({**g, "c": "x"}, ctx["rules"]):
                a["u"] = 1
            if is_code(g, ctx):                           # (a space in its own face: a word space after a name set
                a["font"] = code_font(family(g["f"]))     #  in code is the text's, AH Computing Science 2025 Q3's
            else:                                         #  "the Order class", never 0.6 em wide)
                a.pop("font", None)
            for c in _space_char(chunk, k, ctx):            # (several spaces for one gap: each with the glyph)
                _add(out, c, a, g)
            spaced = True
            continue
        a = _attrs(g, ctx)
        if prev is not None and not spaced and g["lv"] == 0:
            # words placed apart without a space glyph (after a script too: a structure's "CH₂ CH"): by an equation's
            # sign, its en, em or more; clearly narrower than a word space (NARROW), the fixed spaces that fit ("Ni²⁺
            # (aq)", 0.14 em); after a script, at its base's size. A formula set against a word or a stop keeps
            # MathType's padding as the fixed spaces that fit ("⟨t⟩.", 0.05 em)
            gap = (lines.along(g)[0] - lines.along(prev[0])[1]) / g["sz"]
            put = ""
            if _apart(chunk, k, ctx):
                narrow = _spaces_for(gap, ctx["spaces"]) if ctx.get("spaces") and gap < NARROW * ctx["space"] else None
                put = _sign_spaces(prev[0], g, gap, ctx) or narrow or " "
            elif ctx.get("house") and (prev[1].get("maths") or a.get("maths")) and ctx.get("spaces") \
                    and gap >= PADDING[0] / 2:
                put = _spaces_for(gap, ctx["spaces"]) or ""
            for c in put:
                _add(out, c, inherit(base if prev[0]["lv"] else None), None)
        if a.get("maths"):
            out.append({"tex": None, "ph": g["maths"], "_g": [g]})
        else:
            c = g["c"]
            if c in LOOKALIKES and not ctx.get("has_char", lambda c: True)(c):
                c = LOOKALIKES[c]
            if c in TWINS and _latin_word(chunk, k):
                c = TWINS[c]
            _add(out, c, a, g)
        prev, spaced = (g, a), False
        if g["lv"] == 0:
            base = prev
    while out and "s" in out[-1] and not out[-1]["s"].strip():
        out.pop()
    for r in out:
        if "s" in r:
            ls = _tracking(r)
            if ls is not None:
                r["ls"] = ls
    return out


def _tracking(run):
    """how much further apart (em, negative: closer) than sqa-font sets them a run's letters were printed (InDesign's
    tracking: a line condensed to fit its column), where the papers' own font set them (Trebuchet 2010, sqa-font's
    widths) -> its letter spacing, or None"""
    m = layout.metrics()[layout.face(run)]
    gs, gaps = run["_g"], []
    for a, b in zip(gs, gs[1:]):
        if a is None or b is None or a["c"].isspace() or b["c"].isspace() or a["dir"] != [1.0, 0.0] \
                or not a["f"].startswith(HOUSE) or b["f"] != a["f"] or abs(a["sz"] - b["sz"]) > 0.01 \
                or a["c"] not in m["adv"]:
            continue
        set_at = (m["adv"][a["c"]] + m["kern"].get(a["c"] + b["c"], 0)) * a["sz"] / m["upem"]
        gaps.append((b["x"] - a["x"] - set_at) / a["sz"])
    if len(gaps) < TRACK_PAIRS:
        return None
    ls = statistics.median(gaps)
    return round(ls, 3) if abs(ls) >= TRACK_MIN else None


def _apart(chunk, k, ctx):
    """a space was left out between chunk[k] and the glyph before it: their gap is wider than MISSING_SPACE of a word
    space; a decimal point between two digits takes none, and an operator set without a space glyph either side, its
    two gaps alike (within TOGETHER of the limit), is judged by them together (revised 2014 scheme Q21's
    "1730 ± 30 N": 1.56 pt before, 1.60 after, the limit between; "(× 10⁶" keeps its one space)"""
    g, p = chunk[k], chunk[k - 1]
    gap = lambda a, b: lines.along(b)[0] - lines.along(a)[1]
    limit = MISSING_SPACE * ctx["space"] * g["sz"]
    at = lambda i: chunk[i] if 0 <= i < len(chunk) else None
    digit = lambda h: h is not None and h["c"].isdigit()
    if (g["c"] in POINTS and digit(p) and digit(at(k + 1))) or (p["c"] in POINTS and digit(g) and digit(at(k - 2))):
        return False
    for i in (k, k - 1):                                  # the operator: this glyph or the one before
        op, before, after = at(i), at(i - 1), at(i + 1)
        if op is not None and op["c"] in BINARY and before is not None and after is not None \
                and not before["c"].isspace() and not after["c"].isspace() and before["lv"] == after["lv"] == 0:
            g0, g1 = gap(before, op), gap(op, after)
            if abs(g0 - g1) <= TOGETHER * limit:
                return (g0 + g1) / 2 > limit
    return gap(p, g) > limit


def _add(out, ch, a, g):
    key = {k: v for k, v in a.items() if k != "maths"}
    last = out[-1] if out else None
    if last is not None and "s" in last and {k: v for k, v in last.items() if k not in ("s", "_g")} == key:
        last["s"] += ch
        last["_g"].append(g)
    else:
        out.append({"s": ch, **key, "_g": [g]})       # g is None for a space put back
