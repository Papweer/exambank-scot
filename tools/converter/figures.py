"""Drawings and pictures -> figure groups with their labels (docs/converter.md, "Figures").

  figures(objs, drawings, pictures, claimed, size) -> (objs, figs): a region's objects (page coordinates) with each
  figure made a group {"t": "group", "role": "figure", "x", "y", "w", "h", "children": [img, labels…], "_box", "_draw",
  "_pics"}; its `img` is {"t": "img", "src": "fig-<n>", …}, the drawing file made later from the PDF (drawings.py).

Body text first: a section of two lines or more, or a wide one that starts at the edge such a section starts at (or at
the region's left text edge), is body text.
The drawings and pictures no table, formula, underline or furniture claimed cluster by proximity (gaps under GAP pt;
overlapping clusters merge). Each cluster's band runs up and down to the nearest body text; the text in the band that
is not body text belongs to the figure (labels, values, tick numbers, rotated axis titles, legends, white labels on
pictures). A slot is never a label. Flags: a band without text beside a large cluster is fine; labels far from any
drawing are reported (`far`).
"""
from converter.drawings import PAD   # the drawing file's own margin round the drawings' box

GAP = 8.0
LABEL_FAR = 40.0      # pt: a label further than this from its figure's drawings is reported
LONG_LABEL = 5        # words: a label this long is reported too (a sentence the figure took? its labels are names)


def _box(b):
    return [b[0], b[1], b[2], b[3]]


def _union(a, b):
    return [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]


def _near(a, b, gap):
    return a[0] - gap <= b[2] and b[0] - gap <= a[2] and a[1] - gap <= b[3] and b[1] - gap <= a[3]


def _obj_box(o):
    if o["t"] == "text" and o.get("rot"):
        return o.get("_page_box") or [o["x"], o["y"], o["x"] + 1, o["y"] + 1]
    return [o["x"], o["y"], o.get("_x1", o["x"] + o.get("w", 0.0)), o["y"] + o.get("_h", 0.0)]


def _words(o):
    return " ".join("".join(r.get("s", "") for r in p["runs"]) for p in o.get("paras", [])).split()


def _prose(o):
    """a text that reads as a sentence: four words or more ending as a sentence ends, or six or more starting with a
    capital (a stem's line set beside a figure: old 2014 P1 Q26's "The battery has an e.m.f. of 9·0 V…"); a figure's
    labels are names and phrases ("battery of e.m.f. 4·5 V", "When switch S is closed")"""
    ws = _words(o)
    return (len(ws) >= 4 and ws[-1].endswith((".", "?", "!"))) or (len(ws) >= 6 and ws[0][:1].isupper())


def _body(objs):
    """the sections that are body text: two lines or more, or wide and starting at the edge one of those starts at
    or at the region's left text edge (a stem of one-line paragraphs), or reading as prose"""
    text = [o for o in objs if o["t"] == "text" and not o.get("rot")]
    multi = [o for o in text if o.get("_lines", 1) >= 2]
    edges = {round(o["x"]) for o in multi} | ({round(min(o["x"] for o in text))} if text else set())
    return [o for o in text if o.get("_lines", 1) >= 2 or any(abs(o["x"] - e) <= 1.0 for e in edges) and o.get("_wide")
            or _prose(o)]


def _dist(a, b):
    """the gap between two boxes (0 where they overlap)"""
    dx = max(0.0, b[0] - a[2], a[0] - b[2])
    dy = max(0.0, b[1] - a[3], a[1] - b[3])
    return (dx * dx + dy * dy) ** 0.5


def _components(boxes):
    """[[index]] of the boxes within GAP of each other, connected, each in index order and ordered by its first: found
    through a grid of GAP-wide cells, where any two boxes in one cell are within GAP (a cell's boxes join at once) and
    two boxes within GAP lie in one cell or in neighbouring ones (so only those pairs are tried): a page of 100,000
    drawings (Higher 2023 P2 Q9's graph grid) in a second, not every pair over and over"""
    parent = list(range(len(boxes)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    cells = {}
    for k, b in enumerate(boxes):
        for cx in range(int(b[0] // GAP), int(b[2] // GAP) + 1):
            for cy in range(int(b[1] // GAP), int(b[3] // GAP) + 1):
                cells.setdefault((cx, cy), []).append(k)
    for ks in cells.values():
        r = find(ks[0])
        for k in ks[1:]:
            q = find(k)
            if q != r:
                parent[q] = r
    for (cx, cy), ks in cells.items():
        for dx, dy in ((1, 0), (0, 1), (1, 1), (1, -1)):
            other = cells.get((cx + dx, cy + dy))
            if other is not None and find(ks[0]) != find(other[0]) and \
                    any(_near(boxes[a], boxes[b], GAP) for a in ks for b in other):
                parent[find(other[0])] = find(ks[0])
    groups = {}
    for k in range(len(boxes)):
        groups.setdefault(find(k), []).append(k)
    return sorted(groups.values(), key=lambda g: g[0])


def clusters(items):
    """[(box, [item index])] of items' boxes within GAP of each other, merged until stable: the connected items, then
    the groups whose boxes come within GAP (a group's box reaches what none of its items does), in the order of their
    first items"""
    groups = [[_box(b), [k]] for k, b in enumerate(items)]
    while True:
        comps = _components([g[0] for g in groups])
        if len(comps) == len(groups):
            return groups
        merged = []
        for comp in comps:
            box, members = groups[comp[0]][0], []
            for c in comp:
                box = _union(box, groups[c][0])
                members += groups[c][1]
            merged.append([box, members])
        groups = merged


def _inked(d):
    """a drawing's box with its stroke, where half of it reaches past the drawing file's margin (PAD): a figure's edge
    cuts no line in two (AH Computing Science 2018 Q1's maze, its 8 pt outer walls)"""
    g = max(0.0, (d.get("w") or 0.0) / 2 - PAD) if d.get("stroke") else 0.0
    r = d["r"]
    return [r[0] - g, r[1] - g, r[2] + g, r[3] + g] if g else r


def figures(objs, drawings, pictures, claimed, start=0, keep=(), glyphs=()):
    """objs: a region's objects (page coordinates, `_lines` and `_wide` on sections); drawings [(index, drawing)];
    pictures [(index, picture)]; claimed: drawing indices tables, formulas, underlines and furniture took; glyphs:
    [box] the region's drawn text (furniture's "drawn text": a logo in a face the site has nothing like), drawn by the
    figure it falls in (`_glyphs`), or a figure of its own"""
    items, refs = [], []
    for i, d in drawings:
        if i not in claimed:
            items.append(_inked(d)); refs.append(("d", i))
    for i, p in pictures:
        items.append(p["r"]); refs.append(("p", i))
    for i, b in enumerate(glyphs):
        items.append(list(b)); refs.append(("g", i))
    if not items:
        return objs, []
    body = _body(objs)
    body_ids = {id(o) for o in body}
    groups = sorted(clusters(items), key=lambda g: (g[0][1], g[0][0]))
    bands = []
    for box, members in groups:
        above = [_obj_box(o)[3] for o in body if _obj_box(o)[3] <= box[1] + 1.0]
        below = [_obj_box(o)[1] for o in body if _obj_box(o)[1] >= box[3] - 1.0]
        bands.append((max(above) if above else -1e9, min(below) if below else 1e9))
    owner = {}
    for o in objs:                                        # each label to the nearest figure whose band holds it
        if id(o) in body_ids or o["t"] != "text" or id(o) in keep:      # (keep: the option letters)
            continue
        b = _obj_box(o)
        cy = (b[1] + b[3]) / 2
        cands = [(_dist(b, groups[n][0]), n) for n, (top, bottom) in enumerate(bands) if top <= cy <= bottom]
        if cands:
            d, n = min(cands)
            if d <= LABEL_FAR * 3:
                owner[id(o)] = n
    figs, taken = [], set()
    for n, (box, members) in enumerate(groups):
        labels = [o for o in objs if owner.get(id(o)) == n]
        gbox = [box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD]       # the drawing file's box
        for o in labels:
            gbox = _union(gbox, _obj_box(o))
            taken.add(id(o))
            if len(_words(o)) >= LONG_LABEL:
                o["_long"] = True
        far = [o for o in labels if not _near(_obj_box(o), box, LABEL_FAR)]
        figs.append({"box": box, "gbox": gbox, "labels": labels, "draw": sorted(i for k, i in (refs[m] for m in members) if k == "d"),
                     "pics": sorted(i for k, i in (refs[m] for m in members) if k == "p"), "far": len(far),
                     "glyphs": [list(glyphs[i]) for k, i in (refs[m] for m in members) if k == "g"]})
    rest = [o for o in objs if id(o) not in taken]
    out = list(rest)
    made = []
    for k, f in enumerate(figs):
        x0, y0 = f["gbox"][0], f["gbox"][1]
        b = [f["box"][0] - PAD, f["box"][1] - PAD, f["box"][2] + PAD, f["box"][3] + PAD]
        img = {"t": "img", "src": f"fig-{start + k}", "x": round(b[0] - x0, 2), "y": round(b[1] - y0, 2),
               "w": round(b[2] - b[0], 2), "h": round(b[3] - b[1], 2), "_h": b[3] - b[1], "_page_box": b}
        children = [img]
        for o in f["labels"]:
            children.append({**o, "x": round(o["x"] - x0, 2), "y": round(o["y"] - y0, 2)})
        group = {"t": "group", "role": "figure", "x": round(x0, 2), "y": round(y0, 2), "w": round(f["gbox"][2] - x0, 2),
                 "h": round(f["gbox"][3] - y0, 2), "_h": f["gbox"][3] - y0, "children": children,
                 "_box": f["box"], "_draw": f["draw"], "_pics": f["pics"], "_far": f["far"],
                 **({"_glyphs": f["glyphs"]} if f["glyphs"] else {})}
        out.append(group)
        made.append(group)
    return out, made
