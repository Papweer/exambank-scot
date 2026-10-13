"""Chunks -> runs (docs/converter_plan.md, stage 4; the run format of editor_plan.md "Objects").

  runs(chunk, ctx) -> [run]: {"s": text} with optional b, i, u, sup, sub, size, color; a formula is {"tex": None, "ph":
  its placeholder}, its LaTeX given by assembly (maths_model.choose). Runs carry `_g` (their glyphs, for the checks
  and the layout model's own-font widths); assembly drops it.
  underline_rules(glyphs, drawings) -> the indices of a region's rules that underline text (what runs mark `u` and
      assembly claims)
  underlined(glyph, rules) -> the glyph has a rule just under it

Style from the font flags; scripts from the line model; `size` where a run's size differs from what the style gives
it (the body size, or a script's share of the body size); `color` where it is not black; underline from a rule just under
the text. A word space the PDF left out (words placed apart, no space glyph) is put back. Characters stay as printed.
"""
import bisect
from converter import lines
from converter.maths import PLACEHOLDER

MISSING_SPACE = 0.5      # share of a word space: a wider gap without a space glyph is a space
SPACE_KIND = 0.02        # em: a space whose gap is this close to a special space's width is that space
UNDER = (0.3, 0.35)      # an underline lies between 0.3 pt and 0.35 em under the baseline
UNDER_MIN = 2.0          # pt: and is no shorter (a dot is no underline)
JOIN = 0.75              # pt: a line ending this close to another drawing's line joins it (a wire, an arrow's shaft)
LOOKALIKES = {"\u0245": "Λ", "\u01a9": "Σ", "\u2794": "→"}   # Latin letters typed for Greek ones (the Λb and Σ
                                                             # baryons), a Wingdings arrow: when
                                               # sqa-font lacks them


def underlined(g, rules):
    if g["dir"] != [1.0, 0.0] or g["c"].isspace():
        return False
    cx = (g["bb"][0] + g["bb"][2]) / 2
    return any(r[0] - 0.5 <= cx <= r[2] + 0.5 and g["y"] + UNDER[0] <= (r[1] + r[3]) / 2 <= g["y"] + UNDER[1] * g["sz"]
               for r in rules)


def _attrs(g, ctx):
    a = {}
    if g["c"] == PLACEHOLDER:
        return {"maths": 1}
    if g["b"]:
        a["b"] = 1
    if g["i"]:
        a["i"] = 1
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
    if not ctx.get("spaces"):
        return " "
    before = next((g for g in reversed(chunk[:k]) if not g["c"].isspace()), None)
    after = next((g for g in chunk[k + 1:] if not g["c"].isspace()), None)
    if before is None or after is None or chunk[k - 1]["c"].isspace() or chunk[k + 1]["c"].isspace():
        return " "
    gap = (lines.along(after)[0] - lines.along(before)[1]) / chunk[k]["sz"]
    best = min(ctx["spaces"], key=lambda c: abs(ctx["spaces"][c] - gap))
    return best if abs(ctx["spaces"][best] - gap) <= SPACE_KIND else " "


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
    """the indices of a region's rules that underline text: horizontal, UNDER_MIN long or more, with glyphs just above
    them and no longer than what stands over them (underlines), and standing alone (a wire, an arrow's shaft or a
    graph's line under a label joins other lines at its ends: 2012 P1 Q31's "12 V", 2008 P1 Q21's "30 m s⁻¹"); each
    tried against the glyphs whose baselines lie within an em above it, found by bisection"""
    printed = sorted(((g["y"], k, g) for k, g in enumerate(glyphs) if not g["c"].isspace()), key=lambda t: (t[0], t[1]))
    ys = [t[0] for t in printed]
    big = max((g["sz"] for _, _, g in printed), default=0.0)
    out = set()
    for i, d in drawings:
        r = d["r"]
        if d["k"] != "h" or r[2] - r[0] < UNDER_MIN:
            continue
        mid = (r[1] + r[3]) / 2
        near = printed[bisect.bisect_left(ys, mid - big - 1e-6):bisect.bisect_left(ys, mid)]
        if underlines(r, [g for _, _, g in near]) and not _joined(i, d, drawings):
            out.add(i)
    return out


def _joined(i, d, drawings):
    """another drawing's line passes within JOIN of either end of rule d (drawing i); a thin rule within 1.5 pt of its
    height is no other (an underline drawn in pieces, stepping down under a subscript: revised 2013 P1 Q30's
    "V₂ – V₁")"""
    r = d["r"]
    y = (r[1] + r[3]) / 2
    for j, e in drawings:
        b = e["r"]
        if j == i or (e["k"] == "h" and b[3] - b[1] <= 1.5 and abs((b[1] + b[3]) / 2 - y) <= 1.5):
            continue
        for x in (r[0], r[2]):
            if b[0] - JOIN <= x <= b[2] + JOIN and b[1] - JOIN <= y <= b[3] + JOIN \
                    and any(_distance(x, y, s) <= JOIN for s in _lines_of(e)):
                return True
    return False


def _lines_of(d):
    """a drawing's path as straight segments (x0, y0, x1, y1); a curve by its control polygon"""
    for it in d["items"]:
        if it[0] == "l":
            yield tuple(it[1:5])
        elif it[0] == "re":
            x0, y0, x1, y1 = it[1:5]
            yield from ((x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0))
        elif it[0] in ("c", "qu"):
            pts = [(it[k], it[k + 1]) for k in (1, 3, 5, 7)] + ([(it[1], it[2])] if it[0] == "qu" else [])
            yield from ((a[0], a[1], b[0], b[1]) for a, b in zip(pts, pts[1:]))


def _distance(x, y, s):
    """from the point (x, y) to the segment s"""
    x0, y0, x1, y1 = s
    dx, dy = x1 - x0, y1 - y0
    t = max(0.0, min(1.0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))) if dx or dy else 0.0
    return ((x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2) ** 0.5


def runs(chunk, ctx):
    """ctx: {"size": body size, "space": word space (em), "sup", "sub": script size shares, "rules": [underline boxes]
    (the region's: underline_rules),
    "spaces": {space character: em} the special spaces sqa-font has}"""
    out, prev, spaced = [], None, False          # prev: (the last printed glyph, its attributes)
    def inherit():
        return {k: v for k, v in prev[1].items() if k not in ("maths", "u", "sup", "sub")} if prev and not prev[1].get("maths") else {}
    for k, g in enumerate(chunk):
        if g["c"].isspace():
            a = inherit()
            if g["lv"]:
                a["sup" if g["lv"] > 0 else "sub"] = 1
            if underlined({**g, "c": "x"}, ctx["rules"]):
                a["u"] = 1
            _add(out, _space_char(chunk, k, ctx), a, g)
            spaced = True
            continue
        a = _attrs(g, ctx)
        if prev is not None and not spaced and g["lv"] == prev[0]["lv"] == 0 \
                and lines.along(g)[0] - lines.along(prev[0])[1] > MISSING_SPACE * ctx["space"] * g["sz"]:
            _add(out, " ", inherit(), None)                       # words placed apart without a space glyph
        if a.get("maths"):
            out.append({"tex": None, "ph": g["maths"], "_g": [g]})
        else:
            c = g["c"]
            if c in LOOKALIKES and not ctx.get("has_char", lambda c: True)(c):
                c = LOOKALIKES[c]
            _add(out, c, a, g)
        prev, spaced = (g, a), False
    while out and "s" in out[-1] and not out[-1]["s"].strip():
        out.pop()
    return out


def _add(out, ch, a, g):
    key = {k: v for k, v in a.items() if k != "maths"}
    last = out[-1] if out else None
    if last is not None and "s" in last and {k: v for k, v in last.items() if k not in ("s", "_g")} == key:
        last["s"] += ch
        last["_g"].append(g)
    else:
        out.append({"s": ch, **key, "_g": [g]})       # g is None for a space put back
