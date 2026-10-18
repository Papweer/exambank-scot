"""A formula's own spacing (docs/converter.md, "MathJax"): the space either side of its relations (=, ≈, <, →) and of
its binary operators (+, −, ×, ±), fitted to where its paper printed them.

  fit(tex, expect, size, own) -> {"rel": em, "bin": em}, each only where the formula's differs from the style's

MathJax sets every formula with one style, fitted to the papers' formulas on average (shared/mathjax/style.json:
thickmathspace either side of a relation, mediummathspace of a binary operator), but the papers space theirs one way
here and another there (MathType's spacing, a typed space, none), so a formula's width may differ from its printed one
by a tenth. Each formula is typeset with the style (its own script and number shares kept: `own`) and paired with its
printed glyphs place by place (checks.by_place); each glyph has drifted from where the paper set it, against the
first glyph, by what MathJax sets differently before it (its spaces, and its fractions and scripts too: a fraction
with a subscripted denominator comes out wider), and every relation or binary operator on the baseline that TeX
spaces moves everything after it by its space either side. The two spaces that best line up all the formula's glyphs
(least squares, held towards the style's: RIDGE) are its own where they differ from the style's by KEEP or more: the
run's `rel` and `bin` (docs/data_format.md), which the site's MathJax and the editor use, and which the editor
changes. (So a formula set tight, its fractions against its "=", gets tight spaces: N5 2026 scheme Q5's
"1/R_T = 1/R_1 + 1/R_2 = 1/36 + 1/36 = 18", whose last "=" an arrow points at.)
"""
import json
from common import MATHJAX_STYLE
from converter import mathjax

_SPACE = json.load(open(MATHJAX_STYLE))["space"]
STYLE = {"rel": _SPACE["thickmathspace"], "bin": _SPACE["mediummathspace"]}
RELATIONS = set("=≈≠<>≤≥→←↔⇒⇐⇔∝≡∼")      # (as checks.by_place reads them: a long arrow is its head)
BINARIES = set("+−×±∓÷")
OPENING, CLOSING = set("([{"), set(")]}")
KEEP = 0.03        # em: a formula set this much wider or narrower about its operators than the style keeps its own
MOST = 0.6         # em: no space is wider (a wider gap is not spacing: a misread, a formula's parts set apart)
RIDGE = 1.0        # the fit's pull towards the style's spaces (as one glyph more where they are right): a formula
                   # with few glyphs after its operators is not spaced out of shape by them


def fit(tex, expect, size, own):
    if not expect:
        return {}
    from converter.checks import by_place
    r = mathjax.typeset([{"id": "f", "tex": tex, "size": size, **own}])["f"]
    if not r.get("ok"):
        return {}
    want = by_place(expect, size)
    got = by_place([(g["c"], g["path"], g["x"], g["y"]) for g in r["glyphs"]], size)
    if {p: [c for c, *_ in v] for p, v in want.items()} != {p: [c for c, *_ in v] for p, v in got.items()}:
        return {}                                         # (not set alike: the maths check names it)
    seq = sorted((x0, c, p, x1) for p in want for (c, _, x0), (_, _, x1) in zip(want[p], got[p]))
    spaced = {"rel": [], "bin": []}                       # where TeX spaces one: before the glyph each space precedes
    for k, (_, c, place, _) in enumerate(seq):
        a, b = seq[k - 1][1] if k else None, seq[k + 1][1] if k + 1 < len(seq) else None
        if place:
            continue
        if c in RELATIONS and a not in RELATIONS and b not in RELATIONS:
            kind = "rel"
        elif c in BINARIES and a and b and a not in RELATIONS | BINARIES | OPENING and b not in RELATIONS | BINARIES | CLOSING:
            kind = "bin"                                  # (binary: TeX sets a sign after "=" or "(" as unary)
        else:
            continue
        spaced[kind] += [k] * (a is not None) + [k + 1] * (b is not None)   # (nothing beside it: no space there)
    kinds = [kind for kind in ("rel", "bin") if spaced[kind]]
    if not kinds:
        return {}
    drift = [((px - seq[0][0]) - (mx - seq[0][3])) / size for px, _, _, mx in seq]     # (em)
    count = {kind: [sum(1 for at in spaced[kind] if at <= k) for k in range(len(seq))] for kind in kinds}
    m = [[sum(x * y for x, y in zip(count[p], count[q])) + RIDGE * (p == q) for q in kinds] for p in kinds]
    v = [sum(x * d for x, d in zip(count[p], drift)) for p in kinds]
    if len(kinds) == 1:
        delta = [v[0] / m[0][0]]
    else:
        det = m[0][0] * m[1][1] - m[0][1] * m[1][0]
        delta = [(v[0] * m[1][1] - v[1] * m[0][1]) / det, (v[1] * m[0][0] - v[0] * m[1][0]) / det]
    return {kind: round(min(MOST, max(0.0, STYLE[kind] + d)), 2) for kind, d in zip(kinds, delta) if abs(d) >= KEEP}
