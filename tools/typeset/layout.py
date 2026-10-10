"""The regions of a piece: tables, figures with their labels, and the text flow (docs/draft_redesign.md, stage C).

  rules on text   a horizontal rule under a run of text is its underline; one with text just above and below it is
                  a fraction bar; one just over a letter is an overline. They belong to the text, not to a figure.
  tables          rules that cross each other into a grid whose cells hold text and nothing drawn
  ink             everything else drawn, in connected components (shapes touching within their stroke)
  flow            the lines of the text column. In a document whose text frames are single text objects (the old
                  papers), the flow is the lines of the objects that hold the piece's first line. Otherwise a flow
                  line starts exactly where the column does (typeset lines share their left edge to a fraction of a
                  point: FLOW_TOL) or lies away from every drawing.
  figures         ink components and the lines that are not flow, grouped: a line overlapping a component's band, or
                  near it (within two line pitches), is its label; components sharing a band or a label are one
                  figure; a flow line between two components keeps them apart.
"""
import collections, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import pymupdf

FLOW_TOL = 0.75          # pt: lines of one text column start at one x to within rounding


class Region:
    """a table or a figure: its box, shapes and the lines that belong to it"""
    def __init__(self, kind, shapes, lines=()):
        self.kind, self.shapes, self.lines = kind, list(shapes), list(lines)
        self.cells = None          # tables: (xs, ys) cut positions
        self.page = shapes[0].page if shapes else (lines[0].page if lines else None)

    @property
    def box(self):
        xs = [(s.x0, s.y0, s.x1, s.y1) for s in self.shapes] + [(l.x0, l.top, l.x1, l.bottom) for l in self.lines]
        return pymupdf.Rect(min(a[0] for a in xs), min(a[1] for a in xs), max(a[2] for a in xs), max(a[3] for a in xs))

    def __repr__(self):
        return f"Region({self.kind} {[round(v) for v in self.box]} {len(self.shapes)} shapes {len(self.lines)} lines)"


def overlap(a0, a1, b0, b1):
    return min(a1, b1) - max(a0, b0)


# ---------------------------------------------------------------- rules on text
def text_rules(piece, skip=frozenset()):
    """horizontal rules that belong to the text: underlines, fraction bars, overlines -> {id(shape): kind}; each
    line records them (line.tags gets 'frac' when a bar crosses it)"""
    out = {}
    vs = collections.defaultdict(list)                  # vertical rules by page and rounded x
    for v in piece.shapes:
        if v.kind == "v":
            vs[(v.page, round(v.x0))].append(v)
    def gridded(h):                    # an end on a vertical rule: part of a ruled grid (a table), not the text's
        t = 1 + h.width
        y = (h.y0 + h.y1) / 2
        for x in (h.x0, h.x1):
            for k in range(round(x - t) - 1, round(x + t) + 2):
                if any(v.y0 - t <= y <= v.y1 + t and (abs(v.x0 - h.x0) <= t or abs(v.x1 - h.x1) <= t) for v in vs.get((h.page, k), ())):
                    return True
        return False
    glyphs = [g for l in piece.lines for g in l.glyphs if not g.is_space]
    def stops(s, near, glyphs):
        """the text on the baseline of `near` nearest the rule is a fraction's numerator or denominator: nothing on
        that baseline continues past either end of the rule within a third of an em (an underline's own row, or the
        next line of text under it, runs on), and it is centred on the rule"""
        y = (s.y0 + s.y1) / 2
        g0 = min(near, key=lambda g: abs(g.oy - y))
        run = [g for g in glyphs if g.page == s.page and abs(g.oy - g0.oy) <= 0.5]
        gap = 0.3 * g0.size
        # (any glyph reaching past an end of the rule and starting or ending within a third of an em of it)
        if any((g.x1 > s.x1 + 0.5 and g.x0 < s.x1 + gap) or (g.x0 < s.x0 - 0.5 and g.x1 > s.x0 - gap) for g in run):
            return False
        # and it is centred on the bar (a heading's underline with a shorter line under it is not)
        part = [g for g in glyphs if g.page == s.page and abs(g.oy - g0.oy) <= 0.5 * g0.size]     # with its scripts
        over = [g for g in part if overlap(g.x0, g.x1, s.x0, s.x1) > 0]
        mid = (min(g.x0 for g in over) + max(g.x1 for g in over)) / 2 if over else None
        return mid is not None and abs(mid - (s.x0 + s.x1) / 2) <= max(g0.space, 1.5)
    for s in piece.shapes:
        if s.kind != "h" or gridded(s) or id(s) in skip:
            continue
        y = (s.y0 + s.y1) / 2
        over = [g for g in glyphs if g.page == s.page and overlap(g.x0, g.x1, s.x0, s.x1) > 0.5 * g.w]
        on = [g for g in over if g.oy - 0.5 <= y <= g.bottom + 0.5]                      # the rule in the glyph's descender
        above = [g for g in over if g not in on and g.bottom <= y + 0.5 and y - g.bottom < g.size]    # resting above it
        below = [g for g in over if g.top >= y - 0.5 and g.top - y < g.size]               # hanging below it
        inside = [g for g in over if g.top - 0.5 <= y < g.oy and g not in below]             # across the glyph's height
        # or just over the letters it covers, no wider than they are (the bar of d̄), nothing resting on it
        tight = [g for g in below if g.top - y <= 0.25 * g.size]
        if not above and not on and tight and s.x1 - s.x0 <= max(g.x1 for g in tight) - min(g.x0 for g in tight) + 0.3 * tight[0].size:
            inside = tight
        if on and below and stops(s, on, glyphs) and stops(s, below, glyphs):
            out[id(s)] = "fraction"        # a small numerator sits on its bar; the text stops at the bar's ends
        elif on:
            out[id(s)] = "underline"
        elif above and below:
            out[id(s)] = "fraction"
        elif inside and not above:
            out[id(s)] = "overline"
    return out


# ---------------------------------------------------------------- tables
RASTER_FROM = 3000         # more items than this are grouped on a raster (a detailed illustration has 100 000 paths)


def touching(items, tol):
    """items (with x0, y0, x1, y1, page) whose boxes, grown by tol(a, b), overlap, grouped -> [[item...]]. Items are
    bucketed on a grid so that only neighbours are compared; very many items are grouped on a raster instead."""
    if len(items) > RASTER_FROM:
        return touching_raster(items, max(tol(a, a) for a in items[:200]))
    n = len(items)
    parent = list(range(n))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    CELL = 8.0
    grid = collections.defaultdict(list)
    for i, it in enumerate(items):
        for gx in range(int((it.x0 - 2) // CELL), int((it.x1 + 2) // CELL) + 1):
            for gy in range(int((it.y0 - 2) // CELL), int((it.y1 + 2) // CELL) + 1):
                grid[(it.page, gx, gy)].append(i)
    for cell in grid.values():
        for x in range(len(cell)):
            i = cell[x]; a = items[i]
            for y in range(x + 1, len(cell)):
                j = cell[y]
                ri, rj = find(i), find(j)
                if ri == rj:                       # already joined: nothing to learn
                    continue
                b = items[j]
                t = tol(a, b)
                if a.x0 - t <= b.x1 and b.x0 - t <= a.x1 and a.y0 - t <= b.y1 and b.y0 - t <= a.y1:
                    parent[ri] = rj
    groups = {}
    for i in range(n):
        groups.setdefault(find(i), []).append(items[i])
    return list(groups.values())


def touching_raster(items, t):
    """touching() for very many items: each box, grown by t, is marked on a raster of one point per cell; the
    connected regions of marked cells are the groups"""
    out = []
    for page in {it.page for it in items}:
        its = [it for it in items if it.page == page]
        X0 = int(min(it.x0 for it in its) - t - 2); Y0 = int(min(it.y0 for it in its) - t - 2)
        W = int(max(it.x1 for it in its) + t + 3) - X0; H = int(max(it.y1 for it in its) + t + 3) - Y0
        grid = bytearray(W * H)
        for it in its:
            for y in range(int(it.y0 - t) - Y0, int(it.y1 + t) - Y0 + 1):
                row = y * W
                grid[row + int(it.x0 - t) - X0: row + int(it.x1 + t) - X0 + 1] = b"\x01" * (int(it.x1 + t) - int(it.x0 - t) + 1)
        label = [0] * (W * H)
        n = 0
        for start in range(W * H):
            if grid[start] and not label[start]:
                n += 1
                stack = [start]; label[start] = n
                while stack:
                    c = stack.pop()
                    x, y = c % W, c // W
                    for d in ((c - 1) if x > 0 else -1, (c + 1) if x < W - 1 else -1, c - W, c + W):
                        if 0 <= d < W * H and grid[d] and not label[d]:
                            label[d] = n; stack.append(d)
        groups = collections.defaultdict(list)
        for it in its:
            groups[label[(int(it.y0 - t) - Y0) * W + int(it.x0 - t) - X0]].append(it)
        out += list(groups.values())
    return out


def rule_grids(rules, tol):
    """rules that meet (an end on another rule, within tol) grouped -> [[rule...]]"""
    return touching(rules, lambda a, b: tol)


def cuts(vals, tol):
    out = []
    for v in sorted(vals):
        if not out or v - out[-1] > tol:
            out.append(v)
    return out


def find_tables(piece, skip):
    """grids of rules whose cells hold text and no other drawing -> [Region('table')]"""
    rules = [s for s in piece.shapes if s.kind in ("h", "v") and id(s) not in skip]
    tol = max([s.width for s in rules] + [1.0])
    tables = []
    others = [s for s in piece.shapes if s.kind not in ("h", "v")]
    for g in rule_grids(rules, tol):
        hs = [s for s in g if s.kind == "h"]; vs = [s for s in g if s.kind == "v"]
        if len(hs) < 2 or len(vs) < 2:
            continue
        box = pymupdf.Rect(min(s.x0 for s in g), min(s.y0 for s in g), max(s.x1 for s in g), max(s.y1 for s in g))
        inside = [l for l in piece.lines if l.page == g[0].page and box.contains(pymupdf.Point((l.x0 + l.x1) / 2, (l.top + l.bottom) / 2))]
        drawn = [s for s in others if s.page == g[0].page and box.contains(pymupdf.Point((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2))]
        if not inside or drawn:
            continue
        xs = cuts([(s.x0 + s.x1) / 2 for s in vs], 2 * tol)
        ys = cuts([(s.y0 + s.y1) / 2 for s in hs], 2 * tol)
        if len(xs) < 2 or len(ys) < 2:
            continue
        t = Region("table", g, inside)
        t.cells = (xs, ys)
        tables.append(t)
    return tables


# ---------------------------------------------------------------- ink
def components(shapes):
    """shapes whose boxes touch (within half their stroke plus half a point) grouped -> [[shape...]]"""
    return touching(shapes, lambda a, b: 0.5 + (a.width + b.width) / 2)


def bbox(items):
    return pymupdf.Rect(min(s.x0 for s in items), min(s.y0 for s in items), max(s.x1 for s in items), max(s.y1 for s in items))


# ---------------------------------------------------------------- flow
def flow_lines(piece, inks, framed):
    """the lines of the text column -> set of ids. A line away from every drawing is text, and so is the piece's
    first line unless a drawing holds it. A line inside a drawing's band or near it is a label, unless it starts
    exactly where the text lines start (FLOW_TOL) and lies outside every drawing's box. (Text objects do not
    decide it: some papers type a figure's labels into the question's own text frame.)"""
    lines = piece.lines
    in_band = lambda l: any(p == l.page and overlap(l.top, l.bottom, b.y0, b.y1) > 0 for p, b in inks)
    inside = lambda l: any(p == l.page and b.contains(pymupdf.Point((l.x0 + l.x1) / 2, (l.top + l.bottom) / 2)) for p, b in inks)
    near = [l for l in lines if in_band(l) or near_ink(l, inks, piece)]
    # clear text: away from every drawing; and the piece's first line, which is its text unless a drawing holds it
    sure = [l for l in lines if l not in near or (l is lines[0] and not inside(l))]
    near = [l for l in near if l not in sure]
    flow = {id(l) for l in sure}
    stops = [l.x0 for l in sure]
    for l in near:
        if inside(l):
            continue
        if any(abs(l.x0 - x) <= FLOW_TOL for x in stops):
            flow.add(id(l))
    return flow


def near_ink(l, inks, piece):
    """within two line pitches of a drawing (above, below or beside)"""
    d = 2 * (piece.prof.get("leading") or 1.2) * piece.body
    for p, b in inks:
        if p != l.page:
            continue
        dx = max(b.x0 - l.x1, l.x0 - b.x1, 0); dy = max(b.y0 - l.bottom, l.top - b.y1, 0)
        if dx <= d and dy <= d:
            return True
    return False


# ---------------------------------------------------------------- figures
def find_figures(piece, ink_shapes, flow, taken):
    """ink components and their labels -> [Region('figure')]"""
    comps = [Region("figure", c) for c in components(ink_shapes)]
    labels = [l for l in piece.lines if id(l) not in flow and id(l) not in taken]
    labels += [r for r in getattr(piece, "rot_lines", [])]
    # a label joins the component it overlaps in band and is nearest to
    def dist(l, r):
        b = r.box
        return max(b.x0 - l.x1, l.x0 - b.x1, 0) + max(b.y0 - l.bottom, l.top - b.y1, 0)
    pending = list(labels)
    for _ in range(len(labels) + 1):          # labels chain: a title beside the tick values beside the axis
        if not pending or not comps:
            break
        rest = []
        for l in pending:
            cands = [r for r in comps if r.page == l.page]
            if not cands:
                continue
            best = min(cands, key=lambda r: dist(l, r))
            if dist(l, best) <= 2 * (piece.prof.get("leading") or 1.2) * piece.body:
                best.lines.append(l)
            else:
                rest.append(l)
        if len(rest) == len(pending):
            break
        pending = rest
    # components sharing a band (side by side) or close above/below with no flow line between are one figure
    flow_lines_ = [l for l in piece.lines if id(l) in flow]
    merged = True
    while merged:
        merged = False
        for i in range(len(comps)):
            for j in range(i + 1, len(comps)):
                a, b = comps[i], comps[j]
                if a.page != b.page:
                    continue
                ba, bb = a.box, b.box
                lo, hi = (ba, bb) if ba.y0 <= bb.y0 else (bb, ba)
                between = any(l.page == a.page and l.top >= lo.y1 - 0.5 and l.bottom <= hi.y0 + 0.5 for l in flow_lines_)
                side = overlap(ba.y0, ba.y1, bb.y0, bb.y1) > 0
                if (side or not between) and not separated(piece, ba, bb):
                    a.shapes += b.shapes; a.lines += b.lines
                    comps.pop(j); merged = True
                    break
            if merged:
                break
    return comps


def separated(piece, a, b):
    """two drawings with a line of the text flow between them in reading order belong to different figures; with
    nothing between them at all and far apart they are different too (two options' diagrams)"""
    return getattr(piece, "option_cuts", None) is not None and any(min(a.y1, b.y1) <= y <= max(a.y0, b.y0) for y in piece.option_cuts)


class Radical:
    """a drawn root sign: the bar (vinculum) over the radicand and the check stroke down from its left end"""
    def __init__(self, bar, x0, bottom, shapes):
        self.x0, self.x1 = x0, bar.x1                   # the whole sign
        self.bx0 = bar.x0                               # where the radicand starts
        self.y = (bar.y0 + bar.y1) / 2
        self.bottom, self.page, self.shapes = bottom, bar.page, shapes

    def __repr__(self):
        return f"Radical({self.x0:.0f}-{self.x1:.0f} y={self.y:.0f}-{self.bottom:.0f})"


def find_radicals(piece):
    """root signs: a horizontal bar with a slanted stroke running down from its left end (MathType draws them as
    paths, some twice: outline and fill) -> [Radical]"""
    hs = [s for s in piece.shapes if s.kind == "h"]
    lines_ = [s for s in piece.shapes if s.kind == "line"]
    by_end = collections.defaultdict(list)               # slanted strokes by where they end on the right
    for l in lines_:
        by_end[(l.page, round(l.x1))].append(l)
    out, used = [], set()
    for h in sorted(hs, key=lambda h: -(h.x1 - h.x0)):
        if id(h) in used:
            continue
        y = (h.y0 + h.y1) / 2
        near = [l for k in range(round(h.x0) - 2, round(h.x0) + 3) for l in by_end.get((h.page, k), ())]
        stroke = [l for l in near if abs(l.x1 - h.x0) <= 1.5 and abs(l.y0 - y) <= 1.5 and l.y1 - y > 2]
        if not stroke:
            continue
        bottom = max(l.y1 for l in stroke)
        # a root has its radicand under the bar: glyphs within it, from just below the bar to the stroke's foot
        under = [g for l in piece.lines if l.page == h.page for g in l.glyphs
                 if not g.is_space and h.x0 - 1 <= g.cx <= h.x1 + 1 and g.top >= y - 1.5 and g.bottom <= bottom + 2]
        if not under:
            continue
        x0 = min([l.x0 for l in lines_ if l.page == h.page and l.x1 <= h.x0 + 1.5 and l.y0 >= y - 1.5 and l.y1 <= bottom + 1.5
                  and l.x0 >= h.x0 - (bottom - y)] + [l.x0 for l in stroke])
        box = (x0 - 1, y - 1.5, h.x1 + 1, bottom + 1.5)
        inside = lambda s: s.page == h.page and box[0] <= s.x0 and s.x1 <= box[2] and box[1] <= s.y0 and s.y1 <= box[3]
        mine = [s for s in piece.shapes if inside(s) and (s.kind == "line" or (s.kind == "h" and abs((s.y0 + s.y1) / 2 - y) <= 1.5)
                                                          or (s.x1 - s.x0 <= 2 and s.y1 - s.y0 <= 2) or (s.kind == "v" and s.y1 - s.y0 <= 2))]
        used |= {id(s) for s in mine}
        out.append(Radical(h, x0, bottom, mine))
    return out


def inline_arrows(piece):
    """arrows drawn in a line of text ("Pu → U + He" with the arrow drawn as a shaft and a head): a short horizontal
    rule with a small head at its right end, text on the same row on both sides within an em -> each becomes an
    arrow glyph on that row (a line of its own, joined to the row later); its shapes leave the drawing"""
    from typeset.glyphs import Glyph
    from typeset.piece import PLine
    taken = set()
    for h in [s for s in piece.shapes if s.kind == "h"]:
        y = (h.y0 + h.y1) / 2
        row = [l for l in piece.lines if l.page == h.page and l.top <= y <= l.bottom]
        if not row:
            continue
        size = max(l.size for l in row)
        if h.x1 - h.x0 > 6 * size:
            continue
        head = [s for s in piece.shapes if s is not h and s.page == h.page and s.kind != "image" and abs(s.x0 - h.x1) <= 3 + (s.x1 - s.x0)
                and s.x1 >= h.x1 - 3 and s.x1 - h.x1 <= size and abs((s.y0 + s.y1) / 2 - y) <= 0.5 * size and s.y1 - s.y0 <= size]
        if not head:
            continue
        end = max(s.x1 for s in head)
        # the shaft is the long part of an arrow; a stroke shorter than what follows it is a piece of a drawn glyph
        if h.x1 - h.x0 < end - h.x1:
            continue
        # a rule with text stacked right above and right below it is a fraction bar
        stacked = lambda l: l.page == h.page and overlap(l.x0, l.x1, h.x0, h.x1) >= 0.5 * (l.x1 - l.x0)
        if any(stacked(l) and l.oy <= y + 0.5 for l in piece.lines) and \
                any(stacked(l) and l.oy - l.size * 0.7 >= y - 0.5 for l in piece.lines):
            continue
        # an arrow labelled above or below ("stage 1") is part of a diagram, not of a line of text
        if any(l.page == h.page and l not in row and overlap(l.x0, l.x1, h.x0, end) > 0 and
               (0 <= h.y0 - l.bottom <= size or 0 <= l.top - h.y1 <= size) for l in piece.lines):
            continue
        left = [l for l in row if l.x1 <= h.x0 and h.x0 - l.x1 <= 2 * size]
        right = [l for l in row if l.x0 >= end - 1 and l.x0 - end <= 2 * size]
        if not left or not right:
            continue
        model = max(left + right, key=lambda l: l.size).base[0]
        g = Glyph()
        for k in Glyph.__slots__:
            setattr(g, k, getattr(model, k))
        g.c, g.x0, g.x1 = "→", h.x0, end
        g.oy = min(left + right, key=lambda l: abs(l.oy - y)).oy
        g.italic = g.bold = False
        g.role, g.fam = "symbol", "symbol"
        piece.lines.append(PLine([(g, "")], g.oy, g.size, g.page, min(left + right, key=lambda l: abs(l.oy - y)).region))
        taken |= {id(h)} | {id(s) for s in head} | {id(s) for s in piece.shapes if s.path in {x.path for x in head} and s.page == h.page}
    if taken:
        piece.shapes = [s for s in piece.shapes if id(s) not in taken]
        piece.lines.sort(key=lambda l: (l.region, l.oy, l.x0))


def find_braces(piece, comps):
    """drawn braces and brackets: a component of strokes (no boxes or fills) taller than it is wide and than a line,
    with two or more lines of text level with it on one side -> [(component, side)]; side is where the text is
    ('left' of the brace, or 'right' of it)"""
    out = []
    for c in comps:
        b = bbox(c)
        if any(s.kind in ("rect", "image") or s.fill is not None and s.stroke is None and s.kind != "curve" for s in c):
            continue
        h, w = b.y1 - b.y0, max(b.x1 - b.x0, 0.1)
        if h < 2 * w or h < 1.5 * piece.body:
            continue
        # two or more lines of text level with it on one side (at least half of each line's height beside it)
        level = [l for l in piece.lines if l.page == c[0].page and overlap(l.top, l.bottom, b.y0, b.y1) >= 0.5 * (l.bottom - l.top)]
        mid = (b.x0 + b.x1) / 2                       # a line may run a little under the brace's curl
        left = [l for l in level if l.x1 <= mid]
        right = [l for l in level if l.x0 >= mid]
        rows = lambda ls: len({round(l.oy) for l in ls})
        if rows(left) >= 2 or rows(right) >= 2:
            out.append((c, "left" if rows(left) >= rows(right) else "right"))
    return out


def drawn_glyphs(piece):
    """characters drawn as filled outlines instead of set in a font (a "ρ" inside a typeset formula): a small filled
    shape on its own, about a character in size, sitting on a row of text with text close on both sides. Its shapes
    leave the drawing (they are not a figure); the character is unknown, so piece.drawn_glyphs records where it was"""
    piece.drawn_glyphs = []
    cand = [s for s in piece.shapes if s.kind not in ("image",) and s.fill is not None]
    if not cand or len(piece.shapes) > 2000:
        return
    taken = set()
    for comp in components(cand):
        if all(s.kind in ("h", "v", "rect") for s in comp):
            continue
        b = bbox(comp)
        page = comp[0].page
        row = [l for l in piece.lines if l.page == page and overlap(l.top, l.bottom, b.y0, b.y1) >= 0.5 * b.height]
        if not row:
            continue
        size = max(l.size for l in row)
        if not (b.width <= 1.2 * size and 0.4 * size <= b.height <= 1.2 * size):
            continue
        # alone: no other drawing touches it
        if any(s.page == page and id(s) not in {id(c) for c in comp} and s.rect.intersects(b + (-1, -1, 1, 1)) for s in piece.shapes):
            continue
        left = any(l.x1 <= b.x0 + 0.5 and b.x0 - l.x1 <= size for l in row)
        right = any(l.x0 >= b.x1 - 0.5 and l.x0 - b.x1 <= size for l in row)
        if left and right:
            taken |= {id(s) for s in comp}
            piece.drawn_glyphs.append((page, [round(v, 1) for v in b]))
    if taken:
        piece.shapes = [s for s in piece.shapes if id(s) not in taken]


def layout(piece):
    """-> (tables, figures, flow lines, text-rule kinds by shape id, braces); piece.radicals gets the root signs"""
    drawn_glyphs(piece)
    inline_arrows(piece)
    piece.radicals = find_radicals(piece)
    in_radicals = {id(s) for r in piece.radicals for s in r.shapes}
    rules_on_text = text_rules(piece, in_radicals)
    tables = find_tables(piece, rules_on_text)
    in_tables = {id(s) for t in tables for s in t.shapes}
    taken = {id(l) for t in tables for l in t.lines}
    ink = [s for s in piece.shapes if id(s) not in rules_on_text and id(s) not in in_tables and id(s) not in in_radicals]
    # braces group lines of a marking scheme's answer; in a question paper a tall stroke beside labels is a drawing
    braces = find_braces(piece, components(ink)) if ink and getattr(piece, "scheme", False) else []
    in_braces = {id(s) for c, _ in braces for s in c}
    ink = [s for s in ink if id(s) not in in_braces]
    inks = [(c[0].page, bbox(c)) for c in components(ink)] if ink else []
    framed = piece.prof.get("framed", False)
    flow = flow_lines(piece, inks, framed) - taken
    figures = find_figures(piece, ink, flow, taken) if ink else []
    claimed = taken | {id(l) for f in figures for l in f.lines}
    flow |= {id(l) for l in piece.lines if id(l) not in claimed}        # a line nothing claims is text: never lost
    return tables, figures, flow, rules_on_text, braces
