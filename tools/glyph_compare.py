"""Glyph comparisons for the review page's Glyphs tab: two fonts' drawings of the same characters, rendered at one
origin and measured, the characters drawn far apart flagged.

  .venv/bin/python tools/glyph_compare.py                   every comparison whose fonts are there
  .venv/bin/python tools/glyph_compare.py traced-trebuchet  those named

A comparison (comparisons()) has a reference and a candidate font per style: each traced family (trace_font.py)
against its source, and the Core fonts' Trebuchet MS and Courier New (1998, the tracing's sources) against the
installed ones. Each character is rendered from both by FreeType (unhinted, `px` pixels per em, at one origin) and
measured:
- "dist": how far the outlines get from each other: the most pixels either drawing's edge has to grow (each step its
  8 neighbours) to cover the other's, in em;
- "ink": the share of the ink only one of them draws (pixels in one and not the other, over pixels in either);
- "adv": both advance widths (em), which must agree for a line to be laid out as before.
A character is flagged when its dist or its ink passes the comparison's limits, or its widths differ by more than
ADV_TOL em; one the candidate lacks is listed as missing. "used" counts its occurrences in the questions
(site/data/<course>/q/), in code or in text as the comparison's characters are.

Written to tools/devsite/glyphs/ (not in git; tools/serve.py serves it): index.json lists the comparisons, and each
has <comparison>/report.json (what it is, its limits, its styles) and <comparison>/<Style>.json (each character's
measures and both outlines as SVG paths, 100 units an em, y down: the tab draws them over each other).
"""
import argparse, glob, json, os, shutil, sys
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import freetype
import numpy as np
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import fonts
import trace_font
from common import ROOT, SITE_DIR

OUT = os.path.join(ROOT, "tools", "devsite", "glyphs")    # (served by tools/serve.py; not in git)
STYLES = trace_font.STYLES
ADV_TOL = 0.001                 # em: advances further apart move every character after them
TRACED = {"px": 2048, "dist": 0.0015, "ink": 0.01}           # (a trace: within a font unit or so)


def comparisons():
    """{name: {title, ref, cand, files: style -> (reference, candidate, the reference's code reader), chars: style ->
    the characters compared (None: all the reference has), used, px, dist, ink}}"""
    out = {}
    for family, (_, _, codes, _) in trace_font.FAMILIES.items():
        out[f"traced-{family}"] = {"title": f"Traced {family} against its source", "ref": "source", "cand": "traced",
                                   "files": lambda s, f=family, c=codes: (trace_font.source(f, s), trace_font.traced_file(f, s), c),
                                   "chars": lambda s, f=family: set(trace_font.chars(f, s)), "used": "code" if family == "courier" else "text", **TRACED}
    for family in ("trebuchet", "courier"):
        files = trace_font.FAMILIES[family][0]
        out[f"{family}-1998"] = {"title": f"{family}: the Core fonts' (1998) against the installed", "ref": "installed",
                                 "cand": "1998", "files": lambda s, f=family, fs=files: (fonts.installed(fs[s]), trace_font.source(f, s), None),
                                 "chars": None, "used": "code" if family == "courier" else "text", "px": 400, "dist": 0.004, "ink": 0.02}
    return out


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
    """a font's characters as ink (px pixels per em) and as SVG paths"""
    def __init__(self, path, px, codes=None):
        self.face, self.px = freetype.Face(path), px
        self.face.set_pixel_sizes(px, px)
        self.font = TTFont(path)
        self.ids, self.gs, self.order = trace_font.glyph_ids(self.font, codes), self.font.getGlyphSet(), self.font.getGlyphOrder()

    def ink(self, ch):
        """(bool array, its left and top edges in pixels from the origin, advance in em); a glyph FreeType cannot
        rasterise this large (its "raster overflow") rendered smaller and scaled up"""
        k = 1
        while True:
            try:
                self.face.load_glyph(self.ids[ch], freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
                break
            except freetype.FT_Exception:
                if k >= 4:
                    raise
                k *= 2
                self.face.set_pixel_sizes(self.px // k, self.px // k)
        g = self.face.glyph
        a, left, top, adv = trace_font.ink(g), g.bitmap_left * k, g.bitmap_top * k, g.advance.x / 64 / (self.px / k)
        if k > 1:
            self.face.set_pixel_sizes(self.px, self.px)
            a = a.repeat(k, 0).repeat(k, 1)
        return a, left, top, adv

    def path(self, ch):
        """the glyph as an SVG path, 100 units an em, y down"""
        rec = DecomposingRecordingPen(self.gs)
        self.gs[self.order[self.ids[ch]]].draw(rec)
        pen, k = SVGPathPen(None, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip(".")), 100 / self.font["head"].unitsPerEm
        rec.replay(TransformPen(pen, (k, 0, 0, -k, 0, 0)))
        return pen.getCommands()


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
    """(dist, ink) of two drawings (Drawn.ink's, placed by their origins; dist None when one of them is blank and
    the other is not), measured within the box of both"""
    (a, la, ta), (b, lb, tb) = a[:3], b[:3]
    if not a.any() and not b.any():
        return 0.0, 0.0
    if not a.any() or not b.any():
        return None, 1.0
    x0, y0 = min(la, lb), min(-ta, -tb)
    w, h = max(la + a.shape[1], lb + b.shape[1]) - x0, max(-ta + a.shape[0], -tb + b.shape[0]) - y0
    pa, pb = np.zeros((h, w), bool), np.zeros((h, w), bool)
    pa[-ta - y0:-ta - y0 + a.shape[0], la - x0:la - x0 + a.shape[1]] = a
    pb[-tb - y0:-tb - y0 + b.shape[0], lb - x0:lb - x0 + b.shape[1]] = b
    dist = max(reach(edges(pa), edges(pb), round(px / 4)), reach(edges(pb), edges(pa), round(px / 4))) / px
    return round(dist, 5), round(float((pa ^ pb).sum() / (pa | pb).sum()), 4)


def compare(name, spec, used):
    """one comparison written; -> its index entry, or None when its fonts are not all there"""
    files = {s: spec["files"](s) for s in STYLES}
    files = {s: f for s, f in files.items() if f[0] and f[1] and os.path.exists(f[0]) and os.path.exists(f[1])}
    if not files:
        print(f"{name}: skipped (fonts not there)")
        return None
    out_dir = os.path.join(OUT, name)
    shutil.rmtree(out_dir, ignore_errors=True)
    os.makedirs(out_dir)
    report = {"title": spec["title"], "ref": spec["ref"], "cand": spec["cand"], "px": spec["px"],
              "limits": {"dist": spec["dist"], "ink": spec["ink"], "adv": ADV_TOL}, "styles": {}}
    for style, (ref_path, cand_path, codes) in files.items():
        ref, cand = Drawn(ref_path, spec["px"], codes), Drawn(cand_path, spec["px"])
        only = spec["chars"](style) if spec["chars"] else None
        chars = sorted(c for c in ref.ids if not c.isspace() and c.isprintable() and (only is None or c in only))
        rows, missing, counts = [], [], used[spec["used"]][style]
        for c in chars:
            if c not in cand.ids:
                missing.append(c)
                continue
            a, b = ref.ink(c), cand.ink(c)
            dist, ink = measure(a, b, spec["px"])
            adv_a, adv_b = a[3], b[3]
            flag = [k for k, bad in (("dist", dist is None or dist > spec["dist"]), ("ink", ink > spec["ink"]),
                                     ("adv", abs(adv_a - adv_b) > ADV_TOL)) if bad]
            rows.append({"c": c, "dist": dist, "ink": ink, "adv": [round(adv_a, 4), round(adv_b, 4)],
                         "used": counts.get(c, 0), "flag": flag, "rp": ref.path(c), "cp": cand.path(c)})
        rows.sort(key=lambda r: (not r["flag"], -(r["dist"] if r["dist"] is not None else 9)))
        with open(os.path.join(out_dir, f"{style}.json"), "w") as fh:
            json.dump({"chars": rows, "missing": "".join(missing), "missing_used": sum(counts.get(c, 0) for c in missing)},
                      fh, ensure_ascii=False, separators=(",", ":"))
        flagged = [r for r in rows if r["flag"]]
        report["styles"][style] = {"compared": len(rows), "flagged": len(flagged), "missing": len(missing)}
        print(f"{name} {style}: {len(rows)} compared, {len(flagged)} flagged ({sum(r['used'] for r in flagged)} uses), "
              f"{len(missing)} missing from {spec['cand']}")
    with open(os.path.join(out_dir, "report.json"), "w") as fh:
        json.dump(report, fh, ensure_ascii=False, separators=(",", ":"))
    return {"id": name, "title": spec["title"]}


def main():
    specs = comparisons()
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="*", help=f"comparisons ({', '.join(specs)}; default all)")
    args = ap.parse_args()
    used = usage()
    os.makedirs(OUT, exist_ok=True)
    index_path = os.path.join(OUT, "index.json")
    index = {e["id"]: e for e in (json.load(open(index_path)) if os.path.exists(index_path) else []) if e["id"] in specs}
    for name in args.names or specs:
        entry = compare(name, specs[name], used)
        if entry:
            index[name] = entry
    with open(index_path, "w") as fh:
        json.dump([index[k] for k in specs if k in index], fh, ensure_ascii=False, indent=1)
    print(f"-> {os.path.relpath(OUT, ROOT)}/ (the review page's Glyphs tab)")


if __name__ == "__main__":
    main()
