"""Chunks -> runs (docs/converter_plan.md, stage 4; the run format of editor_plan.md "Objects").

  runs(chunk, ctx) -> [run]: {"s": text} with optional b, i, u, sup, sub, size, color; a formula is {"tex": None, "ph":
  its placeholder} until milestone 4 gives it LaTeX. Runs carry `_g` (their glyphs, for the checks and the layout
  model's own-font widths); assembly drops it.

Style from the font flags; scripts from the line model; `size` where a run's size differs from what the style gives
it (the body size, or a script's share of the body size); `color` where it is not black; underline from a rule just under
the text. A word space the PDF left out (words placed apart, no space glyph) is put back. Characters stay as printed.
"""
from converter import lines
from converter.maths import PLACEHOLDER

MISSING_SPACE = 0.5      # share of a word space: a wider gap without a space glyph is a space
SPACE_KIND = 0.02        # em: a space whose gap is this close to a special space's width is that space
UNDER = (0.3, 0.35)      # an underline lies between 0.3 pt and 0.35 em under the baseline
UNDER_MIN = 2.0          # pt: and is no shorter (a dot is no underline)
LOOKALIKES = {"\u0245": "Λ", "\u01a9": "Σ", "\u2794": "→"}   # Latin letters typed for Greek ones (the Λb and Σ
                                                             # baryons), a Wingdings arrow: when
                                               # sqa-font lacks them


def _underlined(g, rules):
    if g["dir"] != [1.0, 0.0] or g["c"].isspace():
        return False
    cx = (g["bb"][0] + g["bb"][2]) / 2
    return any(r[0] - 0.5 <= cx <= r[2] + 0.5 and g["y"] + UNDER[0] <= (r[1] + r[3]) / 2 <= g["y"] + UNDER[1] * g["sz"]
               for r in rules)


def _attrs(g, base_size, ctx):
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
    if _underlined(g, ctx["rules"]):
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


def _underlines(chunk, rules):
    """the rules that can underline this chunk: no longer than its text (a wire under a figure label is not one)"""
    printed = [g for g in chunk if not g["c"].isspace()]
    if not printed:
        return []
    x0, x1 = min(g["bb"][0] for g in printed), max(g["bb"][2] for g in printed)
    em = max(g["sz"] for g in printed)
    return [r for r in rules if r[0] >= x0 - 0.5 * em and r[2] <= x1 + 0.5 * em]


def runs(chunk, ctx):
    """ctx: {"size": body size, "space": word space (em), "sup", "sub": script size shares, "rules": [h-rule boxes],
    "spaces": {space character: em} the special spaces sqa-font has, "justified": the line's spaces are stretched}"""
    base = [g for g in chunk if g["lv"] == 0 and not g["c"].isspace()]
    base_size = max((g["sz"] for g in base), default=ctx["size"])
    ctx = {**ctx, "rules": _underlines(chunk, ctx["rules"])}
    out, prev, spaced = [], None, False          # prev: (the last printed glyph, its attributes)
    def inherit():
        return {k: v for k, v in prev[1].items() if k not in ("maths", "u", "sup", "sub")} if prev and not prev[1].get("maths") else {}
    for k, g in enumerate(chunk):
        if g["c"].isspace():
            a = inherit()
            if g["lv"]:
                a["sup" if g["lv"] > 0 else "sub"] = 1
            if _underlined({**g, "c": "x"}, ctx["rules"]):
                a["u"] = 1
            _add(out, _space_char(chunk, k, ctx), a, g)
            spaced = True
            continue
        a = _attrs(g, base_size, ctx)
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
