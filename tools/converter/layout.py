"""The layout model: where the site's renderer puts each line of a text section (docs/converter.md, "The layout model").
This is the Python twin of site/js/core/layout.js; the two share fixtures (tools/tests/layout_fixtures.json), so they
cannot drift.

  width(runs, style, own=None) -> pt: a line's width. With sqa-font (what the site draws): each character's advance
      at its run's size, plus sqa-font's kerning pairs within a run (the browser shapes each span on its own) and the
      run's letter spacing (`ls` em after every character, as CSS letter-spacing); a
      formula at MathJax's width once the export has typeset it (MATHS) or, in a style marked `typeset` (the
      re-setting's), from its width at size 1 (TYPESET) exactly as the export will size it; else at its printed
      width. With `own` (the document's own fonts, for the layout
      check): glyphs set in Trebuchet 2010 or Symbol in a Trebuchet 2010 document are measured with sqa-font (whose
      glyphs they are), any other glyph by its own printed advance and the document's own kerning; a space put back
      by its document's word space.
  size(run, style) -> pt: a run's size (its own, a script's share of the body size, or the body size)
  step(line, style) -> pt: from the line above to this one: lf x the largest size on it (line_size)
  first(line, style) -> pt: from a section's top to its first baseline: half-leading + ascent at its largest size
  place(section, style, own=None) -> [(x, baseline, width)] for each line, in the section's frame
  place_runs(section, style, own=None) -> each line with its runs' places (what layout.js place() returns)
"""
import functools, json, os
from common import SITE_DIR
from converter import lines
from converter.faces import HOUSE
from converter.mathjax import ident

METRICS = os.path.join(SITE_DIR, "fonts", "metrics.json")   # sqa-font's faces, sqa-code's and sqa-serif's (tools/sqa_font.py)
_metrics = None
MATHS = {}      # maths_key -> {"w", "h", "d", "svg"}: the typeset formulas the site draws (export fills it; maths.js)
TYPESET = {}    # mathjax.ident (LaTeX, own settings) -> MathJax's width at size 1 (the re-setting fills it first)
OWN_KEY = (("rel", "r"), ("bin", "b"), ("num", "n"), ("arrow", "a"))   # a formula's own settings in its key, after its
                                                                        # script share


def maths_key(run, style):
    """a formula's key in the maths cache: its size, its own settings where it has them (its script share; r, b, n, a:
    the space about its relations and binary operators, its numbers' share, its arrows' length; t: its digits in
    Times's face; l: its upright letters in the house font's; y: its vertical scale) and its LaTeX (maths.js builds the
    same)"""
    return f"{size(run, style):.2f}" + (f"/{run['ss']:.2f}" if run.get("ss") else "") + \
        "".join(f"{p}{run[k]:.2f}" for k, p in OWN_KEY if run.get(k) is not None) + \
        ("t" if run.get("digits") == "serif" else "") + ("l" if run.get("letters") == "sans" else "") + \
        (f"y{run['sy']:.2f}" if run.get("sy") else "") + f"|{run['tex']}"


def metrics():
    global _metrics
    if _metrics is None:
        _metrics = json.load(open(METRICS))
    return _metrics


FONT_PREFIX = {"code": "Code", "serif": "Serif"}   # a run's "font" -> its faces' prefix in the metrics


def face(run):
    """a run's face in the metrics: sqa-font's style, or sqa-code's ("Code" before it) for a run of code, sqa-serif's
    ("Serif") for one in the older papers' Times"""
    b, i = bool(run.get("b")), bool(run.get("i"))
    return FONT_PREFIX.get(run.get("font"), "") + ("BoldItalic" if b and i else "Bold" if b else "Italic" if i else "Regular")


def has_char(c, style_name="Regular"):
    return c in metrics()[style_name]["adv"]


def size(run, style):
    if run.get("size"):
        return run["size"]
    if run.get("ph"):
        return run["ph"]["size"]
    if "tex" in run:
        return style["size"]
    if run.get("sup"):
        return style["size"] * style["sup"]["size"]
    if run.get("sub"):
        return style["size"] * style["sub"]["size"]
    return style["size"]


def script_shift(run, style):
    """a script's baseline shift (pt, down positive): InDesign raises a superscript by `up` x the size it was set at
    before scaling (4.4 pt at 11 pt, 4.8 for a 12 pt Symbol −) and lowers a subscript by `down` x that size"""
    if run.get("sup"):
        return -style["sup"]["up"] * size(run, style) / style["sup"]["size"]
    if run.get("sub"):
        return style["sub"]["down"] * size(run, style) / style["sub"]["size"]
    return 0.0


def text_width(s, style_name, sz):
    return _units(s, style_name) * sz / metrics()[style_name]["upem"]


@functools.lru_cache(maxsize=None)
def _units(s, style_name):
    """a string's width in font units: advances and kerning (whole numbers; the same string recurs in every pass)"""
    m = metrics()[style_name]
    adv, kern, upem = m["adv"], m["kern"], m["upem"]
    w = sum(adv.get(c, adv.get("?", upem // 2)) for c in s)
    return w + sum(kern.get(a + b, 0) for a, b in zip(s, s[1:]))


def _sqa_glyph(g, own):
    return g is not None and own.get("sqa") and (g["f"].startswith(HOUSE) or g["f"].lower().startswith("symbol"))


def run_width(run, style, own=None):
    if run.get("ph"):
        return run["ph"]["w"]
    if "tex" in run:                                      # typeset (what the site draws), else as printed
        if own is None:
            m = MATHS.get(maths_key(run, style))
            if m:
                return m["w"]
            unit = TYPESET.get(ident(run)) if style.get("typeset") else None
            if unit is not None:                          # (the product and rounding the export's MATHS holds)
                return round(unit * size(run, style), 3)
        return run["_ph"]["w"]
    sz = size(run, style)
    track = run.get("ls", 0.0) * sz * len(run["s"])       # (letter spacing: after every character, as CSS sets it)
    if own is None:
        return text_width(run["s"], face(run), sz) + track
    m = metrics()[face(run)]
    w, prev, prev_g = 0.0, None, None
    for c, g in zip(run["s"], run["_g"]):
        if g is not None and prev_g is not None and not _sqa_glyph(g, own) and prev_g["f"] == g["f"]:
            w += own.get("kern", {}).get(g["f"], {}).get(prev_g["c"] + c, 0.0) * g["sz"]     # the document's own kerning
        prev_g = g if g is not None and not c.isspace() else None
        if g is None:                                     # (a space put back: a word space, or a fixed one by an
            w += (m["adv"].get(c, m["adv"][" "]) / m["upem"] if c != " " and c.isspace() else own["space"]) * sz
            prev = None                                   #  equation's sign, runs._sign_spaces)
        elif c != " " and c.isspace():                       # a fixed space: its own width wherever it was printed
            w += m["adv"].get(c, m["adv"][" "]) * g["sz"] / m["upem"]
            prev = None
        elif _sqa_glyph(g, own):
            w += m["adv"].get(c, m["upem"] // 2) * g["sz"] / m["upem"]
            if prev is not None and not own.get("unkerned"):
                w += m["kern"].get(prev + c, 0) * g["sz"] / m["upem"]
            prev = c
        else:
            w += lines.advance(g)
            prev = None
    return w + track


def width(runs, style, own=None):
    return sum(run_width(r, style, own) for r in runs)


def line_size(runs, style):
    """the size a line is led by: its largest run, a script counted at the size it was set at before scaling (InDesign
    leads a line holding a 12 pt superscript − at 14.4)"""
    def nominal(r):
        if r.get("sup"):
            return size(r, style) / style["sup"]["size"]
        if r.get("sub"):
            return size(r, style) / style["sub"]["size"]
        return size(r, style)
    return max((nominal(r) for r in runs if "s" in r or r.get("ph") or "tex" in r), default=style["size"])


def step(runs, style):
    return style["lf"] * line_size(runs, style)


def first(runs, style):
    m = metrics()["Regular"]
    a, d = m["ascent"] / m["upem"], -m["descent"] / m["upem"]
    s = line_size(runs, style)
    return (style["lf"] * s - (a + d) * s) / 2 + a * s


def lines_of(para):
    """a paragraph's runs split at its breaks -> [[run]]"""
    out = [[]]
    for r in para["runs"]:
        if r.get("lb") or r.get("br"):
            out.append([])
        else:
            out[-1].append(r)
    return out


def line_width(ln, hang, style, own=None):
    """a line's width; a tab jumps to the paragraph's hang (the first line of a hanging item)"""
    for k, r in enumerate(ln):
        if r.get("tab"):
            return max(width(ln[:k], style, own), hang) + width(ln[k + 1:], style, own)
    return width(ln, style, own)


def _spaces(run):
    return run.get("s", "").count(" ")


def place_runs(section, style, own=None):
    """[{"x", "baseline", "width", "runs": [{"run", "x", "width", "spacing"}]}] for each line of a text section,
    relative to its x, y (layout.js place() gives the same)"""
    style = {**style, **{k: section[k] for k in ("size", "lf", "ps") if k in section}}
    out, y = [], None
    for para in section["paras"]:
        hang = para.get("hang", 0.0)
        lns = lines_of(para)
        for n, ln in enumerate(lns):
            y = first(ln, style) if y is None else y + step(ln, style) + (style["ps"] if n == 0 else 0.0)
            w = line_width(ln, hang, style, own)
            x, spacing = (hang if n > 0 else 0.0), 0.0
            if para.get("align") == "c":
                x = (section["w"] - w) / 2
            elif para.get("align") == "r":
                x = section["w"] - w
            elif para.get("align") in ("j", "ja"):
                count = sum(_spaces(r) for r in ln)
                if para["align"] == "ja" or n < len(lns) - 1:   # fitted to w: every line but the last (all: ja)
                    if count:
                        spacing = (section["w"] - x - w) / count
                    w = section["w"] - x
                elif count and x + w > section["w"]:             # the last squeezed when it would run over
                    spacing = (section["w"] - x - w) / count
                    w = section["w"] - x
            placed, cx = [], x
            for r in ln:
                if r.get("tab"):
                    cx = max(cx, hang)
                    continue
                rw = run_width(r, style, own) + spacing * _spaces(r)
                placed.append({"run": r, "x": cx, "width": rw, "spacing": spacing})
                cx += rw
            out.append({"x": x, "baseline": y, "width": w, "runs": placed})
    return out


def place(section, style, own=None):
    """[(x, baseline, width)] for each line of a text section, relative to its x, y"""
    return [(p["x"], p["baseline"], p["width"]) for p in place_runs(section, style, own)]
