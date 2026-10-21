"""Glyph comparisons for the review page's Glyphs tab: two fonts' drawings of the same characters, rendered at one
origin and measured, the characters drawn far apart flagged.

  .venv/bin/python tools/glyph_compare.py              every comparison whose fonts are there
  .venv/bin/python tools/glyph_compare.py code traced  those named

A comparison (COMPARISONS) has a reference and a candidate font per style and the characters to compare. Each
character is rendered from both by FreeType (unhinted, `px` pixels per em, at one origin) and measured:
- "dist": how far the outlines get from each other: the most pixels either drawing's edge has to grow (each step its
  8 neighbours) to cover the other's, in em;
- "ink": the share of the ink only one of them draws (pixels in one and not the other, over pixels in either);
- "adv": both advance widths (em), which must agree for a line to be laid out as before.
A character is flagged when its dist or its ink passes the comparison's limits, or its widths differ by more than
ADV_TOL em; one the candidate lacks is listed as missing. "used" counts its occurrences in the questions
(site/data/<course>/q/), in code or in text as the comparison's characters are. Written to
tools/devsite/glyphs/<comparison>/: report.json and the two fonts' files (ref-<Style>, cand-<Style>: the review page draws
them over each other); tools/devsite/glyphs/index.json lists the comparisons written.
"""
import argparse, glob, json, os, shutil, sys
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import freetype
import numpy as np
from fontTools.ttLib import TTFont
import fonts
import trace_font
from common import ROOT, SITE_DIR

OUT = os.path.join(ROOT, "tools", "devsite", "glyphs")    # (served by tools/serve.py; not in git)
STYLES = ("Regular", "Bold", "Italic", "BoldItalic")
COURIER = {"Regular": "cour.ttf", "Bold": "courbd.ttf", "Italic": "couri.ttf", "BoldItalic": "courbi.ttf"}
CURSOR = os.path.join(ROOT, "cache", "font_sources", "tex-gyre-cursor")
CURSOR_FILES = {"Regular": "regular", "Bold": "bold", "Italic": "italic", "BoldItalic": "bolditalic"}
ADV_TOL = 0.001                 # em: advances further apart move every character after them
CANVAS = (-0.5, 1.75, -0.6, 1.5)  # em: left, right, below and above the origin (a glyph reaching further is cut)


def code_chars(style):
    """sqa-code's characters (its metrics)"""
    return set(json.load(open(os.path.join(SITE_DIR, "fonts", "metrics.json")))["Code" + style]["adv"])


COMPARISONS = {
    "code": {"title": "Code: TeX Gyre Cursor against Courier New", "ref": "Courier New", "cand": "TeX Gyre Cursor",
             "files": lambda s: (fonts.installed(COURIER[s]), os.path.join(CURSOR, f"texgyrecursor-{CURSOR_FILES[s]}.otf")),
             "chars": code_chars, "used": "code", "px": 200, "dist": 0.04, "ink": 0.5},
    "trebuchet-1998": {"title": "Trebuchet MS: Core fonts 1.22 (1998) against the installed 5.15", "ref": "Trebuchet MS 5.15",
                       "cand": "Trebuchet MS 1.22", "files": lambda s: (fonts.installed(trace_font.SYSTEM_FILES[s]),
                                                                        trace_font.core_file(s)),
                       "chars": trace_font.chars, "used": "text", "px": 400, "dist": 0.004, "ink": 0.02},
    "traced": {"title": "Traced against its source", "ref": "source", "cand": "traced",
               "files": lambda s: (trace_font.source(s), trace_font.traced_file(s)),
               "chars": lambda s: set(), "used": "text", "px": 2048, "dist": 0.0015, "ink": 0.01},
}


def usage():
    """{"code" | "text": {style: Counter of characters}} over every course's questions"""
    out = {"code": defaultdict(Counter), "text": defaultdict(Counter)}
    def walk(o):
        if isinstance(o, dict):
            s = o.get("s")
            if isinstance(s, str) and "tex" not in o:
                style = ("Bold" if o.get("b") else "") + ("Italic" if o.get("i") else "") or "Regular"
                out["code" if o.get("font") == "code" else "text"][style].update(s)
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    for path in glob.glob(os.path.join(SITE_DIR, "data", "*", "q", "*.json")):
        with open(path) as fh:
            walk(json.load(fh))
    return out


class Drawn:
    """a font's characters as ink on the comparison's canvas, px pixels per em"""
    def __init__(self, path, px):
        self.face, self.px = freetype.Face(path), px
        self.face.set_pixel_sizes(px, px)
        self.cmap = set(TTFont(path, lazy=True).getBestCmap())
        l, r, b, t = CANVAS
        self.w, self.h, self.x0, self.y0 = round((r - l) * px), round((t - b) * px), round(-l * px), round(t * px)

    def ink(self, ch):
        """(bool array, advance in em)"""
        self.face.load_char(ch, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
        g = self.face.glyph
        a, out = trace_font.ink(g), np.zeros((self.h, self.w), bool)
        if a.size:
            x, y = self.x0 + g.bitmap_left, self.y0 - g.bitmap_top
            xs, ys = slice(max(0, x), min(self.w, x + a.shape[1])), slice(max(0, y), min(self.h, y + a.shape[0]))
            out[ys, xs] = a[ys.start - y:ys.stop - y, xs.start - x:xs.stop - x]
        return out, g.advance.x / 64 / self.px


def edges(a):
    """a drawing's edge pixels (ink with a blank 4-neighbour)"""
    p = np.pad(a, 1)
    return a & ~(p[1:-1, 1:-1] & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:])


def reach(p, q, limit):
    """how many pixels q has to grow by (each step its 8 neighbours) to cover p, at most limit (a distance in pixels,
    the largest of |dx| and |dy|; within the two drawings' box, as the shortest such path between them is)"""
    grown, k = q, 0
    while (p & ~grown).any() and k < limit:
        g = np.pad(grown, 1)
        grown = (g[1:-1, 1:-1] | g[:-2, 1:-1] | g[2:, 1:-1] | g[1:-1, :-2] | g[1:-1, 2:]
                 | g[:-2, :-2] | g[:-2, 2:] | g[2:, :-2] | g[2:, 2:])
        k += 1
    return k


def measure(a, b, px):
    """(dist, ink) of two drawings (dist None when one of them is blank and the other is not)"""
    either = a | b
    if not either.any():
        return 0.0, 0.0
    if not a.any() or not b.any():
        return None, 1.0
    ys, xs = np.nonzero(either)
    box = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    ea, eb, limit = edges(a)[box], edges(b)[box], round(px / 4)
    dist = max(reach(ea, eb, limit), reach(eb, ea, limit)) / px
    return round(dist, 5), round(float((a ^ b).sum() / either.sum()), 4)


def compare(name, used):
    """one comparison written; -> its index entry, or None when its fonts are not all there"""
    spec = COMPARISONS[name]
    files = {s: spec["files"](s) for s in STYLES}
    files = {s: f for s, f in files.items() if all(p and os.path.exists(p) for p in f)}
    if not files:
        print(f"{name}: skipped (fonts not there)")
        return None
    out_dir = os.path.join(OUT, name)
    shutil.rmtree(out_dir, ignore_errors=True)
    os.makedirs(out_dir)
    report = {"title": spec["title"], "ref": spec["ref"], "cand": spec["cand"], "px": spec["px"],
              "limits": {"dist": spec["dist"], "ink": spec["ink"], "adv": ADV_TOL}, "styles": {}}
    for style, (ref_path, cand_path) in files.items():
        ref, cand = Drawn(ref_path, spec["px"]), Drawn(cand_path, spec["px"])
        chars = spec["chars"](style) or {chr(u) for u in cand.cmap}
        chars = sorted(c for c in chars if ord(c) in ref.cmap and not c.isspace() and ord(c) > 0x20)
        rows, missing, counts = [], [], used[spec["used"]][style]
        for c in chars:
            if ord(c) not in cand.cmap:
                missing.append(c)
                continue
            (a, adv_a), (b, adv_b) = ref.ink(c), cand.ink(c)
            dist, ink = measure(a, b, spec["px"])
            flag = [k for k, bad in (("dist", dist is None or dist > spec["dist"]), ("ink", ink > spec["ink"]),
                                     ("adv", abs(adv_a - adv_b) > ADV_TOL)) if bad]
            rows.append({"c": c, "dist": dist, "ink": ink, "adv": [round(adv_a, 4), round(adv_b, 4)],
                         "used": counts.get(c, 0), "flag": flag})
        rows.sort(key=lambda r: (not r["flag"], -(r["dist"] if r["dist"] is not None else 9)))
        ext = lambda p: os.path.splitext(p)[1]
        shutil.copyfile(ref_path, os.path.join(out_dir, f"ref-{style}{ext(ref_path)}"))
        shutil.copyfile(cand_path, os.path.join(out_dir, f"cand-{style}{ext(cand_path)}"))
        report["styles"][style] = {"ref": f"ref-{style}{ext(ref_path)}", "cand": f"cand-{style}{ext(cand_path)}",
                                   "chars": rows, "missing": "".join(missing),
                                   "missing_used": sum(counts.get(c, 0) for c in missing)}
        flagged = [r for r in rows if r["flag"]]
        print(f"{name} {style}: {len(rows)} compared, {len(flagged)} flagged ({sum(r['used'] for r in flagged)} uses), "
              f"{len(missing)} missing from {spec['cand']}")
    with open(os.path.join(out_dir, "report.json"), "w") as fh:
        json.dump(report, fh, ensure_ascii=False, separators=(",", ":"))
    return {"id": name, "title": spec["title"]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="*", help=f"comparisons ({', '.join(COMPARISONS)}; default all)")
    args = ap.parse_args()
    used = usage()
    os.makedirs(OUT, exist_ok=True)
    index_path = os.path.join(OUT, "index.json")
    index = {e["id"]: e for e in (json.load(open(index_path)) if os.path.exists(index_path) else [])}
    for name in args.names or COMPARISONS:
        entry = compare(name, used)
        if entry:
            index[name] = entry
    with open(index_path, "w") as fh:
        json.dump([index[k] for k in COMPARISONS if k in index], fh, ensure_ascii=False, indent=1)
    print(f"-> {os.path.relpath(OUT, ROOT)}/ (the review page's Glyphs tab)")


if __name__ == "__main__":
    main()
