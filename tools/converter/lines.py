"""Glyphs -> rows -> words (archived typeset/lines.py for the rules milestone 2 adds: scripts, chunks).

A row is the glyphs on one baseline along their own direction (rotated text is grouped along its direction, so a
sideways axis title is a row of its own); a word is a run of a row's glyphs between spaces or wide gaps.
"""
from collections import defaultdict

BASELINE = 0.5        # pt: glyphs whose baselines differ by less than this share a row
WORD_GAP = 0.2        # em: a gap wider than this between glyphs without a space separates words


def _axes(g):
    c, s = g["dir"]
    return c * g["x"] + s * g["y"], -s * g["x"] + c * g["y"]      # (along the baseline, across it)


def rows(glyphs):
    """[[glyph, …]] in reading order: rows grouped by direction and baseline, each sorted along its direction"""
    by_dir = defaultdict(list)
    for g in glyphs:
        by_dir[tuple(g["dir"])].append(g)
    out = []
    for d, gs in by_dir.items():
        gs = sorted(gs, key=lambda g: (_axes(g)[1], _axes(g)[0]))
        cur, base = [], None
        for g in gs:
            b = _axes(g)[1]
            if cur and abs(b - base) > BASELINE:
                out.append(cur); cur = []
            if not cur:
                base = b
            cur.append(g)
        if cur:
            out.append(cur)
    for r in out:
        r.sort(key=lambda g: _axes(g)[0])
    out.sort(key=lambda r: (min(g["bb"][1] for g in r), min(g["bb"][0] for g in r)))
    return out


def words(row):
    """[[glyph, …]] split at spaces and at gaps wider than WORD_GAP em"""
    out, cur, prev = [], [], None
    for g in row:
        if g["c"].isspace():
            if cur:
                out.append(cur); cur = []
            prev = g
            continue
        if cur and prev is not None and not prev["c"].isspace():
            gap = _axes(g)[0] - (_axes(prev)[0] + (prev["bb"][2] - prev["bb"][0]))
            if gap > WORD_GAP * g["sz"]:
                out.append(cur); cur = []
        cur.append(g); prev = g
    if cur:
        out.append(cur)
    return out


def text(glyphs):
    return "".join(g["c"] for g in glyphs)


def box(items):
    """the union box of glyphs (their bb) or drawings / pictures (their r)"""
    bs = [i["bb"] if "bb" in i else i["r"] for i in items]
    return [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]
