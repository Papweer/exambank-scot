"""The layout model: where the site's renderer puts each line of a text section (docs/converter_plan.md, stage 9).
Its Python twin of site/js/core/layout.js (milestone 3) shares fixtures with it, so the two cannot drift.

  width(runs, style, own=None) -> pt: a line's width. With sqa-font (what the site draws): each character's advance
      at its run's size, plus sqa-font's kerning pairs within a run (the browser shapes each span on its own); a
      formula at its width (milestone 2: its printed width). With `own` (the document's own fonts, for the layout
      check): glyphs set in Trebuchet 2010 or Symbol in a Trebuchet 2010 document are measured with sqa-font (whose
      glyphs they are), any other glyph by its own printed advance and the document's own kerning; a space put back
      by its document's word space.
  size(run, style) -> pt: a run's size (its own, a script's share of the body size, or the body size)
  step(line, style) -> pt: from the line above to this one: lf x the largest size on it (line_size)
  first(line, style) -> pt: from a section's top to its first baseline: half-leading + ascent at its largest size
  place(section, style, own=None) -> [(x, baseline, width)] for each line, in the section's frame
"""
import json, os
from common import SITE_DIR
from converter import lines

METRICS = os.path.join(SITE_DIR, "fonts", "sqa-font-metrics.json")
_metrics = None


def metrics():
    global _metrics
    if _metrics is None:
        _metrics = json.load(open(METRICS))
    return _metrics


def face(run):
    b, i = bool(run.get("b")), bool(run.get("i"))
    return "BoldItalic" if b and i else "Bold" if b else "Italic" if i else "Regular"


def has_char(c, style_name="Regular"):
    return c in metrics()[style_name]["adv"]


def size(run, style):
    if run.get("size"):
        return run["size"]
    if run.get("ph"):
        return run["ph"]["size"]
    if run.get("sup"):
        return style["size"] * style["sup"]
    if run.get("sub"):
        return style["size"] * style["sub"]
    return style["size"]


def text_width(s, style_name, sz):
    m = metrics()[style_name]
    adv, kern, upem = m["adv"], m["kern"], m["upem"]
    w = sum(adv.get(c, adv.get("?", upem // 2)) for c in s)
    w += sum(kern.get(a + b, 0) for a, b in zip(s, s[1:]))
    return w * sz / upem


def _sqa_glyph(g, own):
    return g is not None and own.get("sqa") and (g["f"].startswith("Trebuchet2010") or g["f"].lower().startswith("symbol"))


def run_width(run, style, own=None):
    if run.get("ph"):
        return run["ph"]["w"]
    sz = size(run, style)
    if own is None:
        return text_width(run["s"], face(run), sz)
    m = metrics()[face(run)]
    w, prev, prev_g = 0.0, None, None
    for c, g in zip(run["s"], run["_g"]):
        if g is not None and prev_g is not None and not _sqa_glyph(g, own) and prev_g["f"] == g["f"]:
            w += own.get("kern", {}).get(g["f"], {}).get(prev_g["c"] + c, 0.0) * g["sz"]     # the document's own kerning
        prev_g = g if g is not None and not c.isspace() else None
        if g is None:
            w += own["space"] * sz
            prev = None
        elif c != " " and c.isspace():                       # a fixed space: its own width wherever it was printed
            w += m["adv"].get(c, m["adv"][" "]) * g["sz"] / m["upem"]
            prev = None
        elif _sqa_glyph(g, own):
            w += m["adv"].get(c, m["upem"] // 2) * g["sz"] / m["upem"]
            if prev is not None and not own.get("unkerned"):
                w += m["kern"].get(prev + c, 0) * g["sz"] / m["upem"]
            prev = c
        else:
            w += lines._advance(g)
            prev = None
    return w


def width(runs, style, own=None):
    return sum(run_width(r, style, own) for r in runs)


def line_size(runs, style):
    """the size a line is led by: its largest run, a script counted at the size it was set at before scaling (InDesign
    leads a line holding a 12 pt superscript − at 14.4)"""
    def nominal(r):
        if r.get("sup"):
            return size(r, style) / style["sup"]
        if r.get("sub"):
            return size(r, style) / style["sub"]
        return size(r, style)
    return max((nominal(r) for r in runs if "s" in r or r.get("ph")), default=style["size"])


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


def place(section, style, own=None):
    """[(x, baseline, width)] for each line of a text section, relative to its x, y"""
    out, y = [], None
    style = {**style, **{k: section[k] for k in ("size", "lf", "ps") if k in section}}
    for k, para in enumerate(section["paras"]):
        hang = para.get("hang", 0.0)
        for n, ln in enumerate(lines_of(para)):
            if y is None:
                y = first(ln, style)
            else:
                y += step(ln, style) + (style["ps"] if n == 0 else 0.0)
            w = line_width(ln, hang, style, own)
            x = hang if n > 0 else 0.0
            if para.get("align") == "c":
                x = (section["w"] - w) / 2
            elif para.get("align") == "r":
                x = section["w"] - w
            elif para.get("align") == "j" and n < len(lines_of(para)) - 1:
                w = section["w"]
            out.append((x, y, w))
    return out
