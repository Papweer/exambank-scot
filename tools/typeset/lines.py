"""Glyphs -> chunks -> lines, once per page (docs/draft_redesign.md, stage B).

A *chunk* is a run of glyphs on one baseline with no gap wider than the document's widest word space (so the
question text and the marks column, or two labels of a figure, are separate chunks). Words inside a chunk are cut
at space glyphs and at gaps of at least the document's word gap. A smaller chunk on another baseline that touches a
glyph of a larger chunk, its box overlapping that glyph's box, is a *script* of it: a superscript above, a subscript
below, on the side it touches (a prescript when it touches the next glyph, as in ⁴₂He). A chunk is never a script
when a drawn bar lies between it and its base (it is then a numerator or a denominator). A *line* is a base chunk
with its scripts, nested for a script's own scripts.

Every comparison is against the profile (word gap, widest word space) or the glyphs' own font metrics; the one
fixed tolerance is BASELINE_TOL, the float noise of a typeset baseline."""
import bisect, os, sys
from functools import lru_cache
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from typeset.glyphs import read_page
from typeset.profile import profile, BASELINE_TOL, baseline_rows


class Chunk:
    __slots__ = ("glyphs", "oy", "size", "x0", "x1", "top", "bottom", "page", "scripts", "parent", "kind", "id")

    def __init__(self, glyphs):
        self.glyphs = glyphs
        ink = [g for g in glyphs if not g.is_space] or glyphs
        self.oy = sum(g.oy for g in ink) / len(ink)
        self.size = max(g.size for g in ink)
        self.x0, self.x1 = glyphs[0].x0, max(g.x1 for g in glyphs)
        self.top, self.bottom = min(g.top for g in glyphs), max(g.bottom for g in glyphs)
        self.page = glyphs[0].page
        self.scripts = []          # [(kind, chunk)]: kind is sup | sub | presup | presub
        self.parent = None
        self.kind = None
        self.id = None

    @property
    def text(self):
        return "".join(g.c for g in self.glyphs)

    def __repr__(self):
        return f"Chunk({self.text!r} {self.x0:.1f}-{self.x1:.1f} b={self.oy:.1f} {self.size:.1f})"


class Line:
    """a base chunk with its scripts; top / bottom take in the scripts"""
    __slots__ = ("base", "x0", "x1", "top", "bottom", "oy", "size", "page", "id")

    def __init__(self, base):
        self.base = base
        cs = list(all_chunks(base))
        self.x0, self.x1 = min(c.x0 for c in cs), max(c.x1 for c in cs)
        self.top, self.bottom = min(c.top for c in cs), max(c.bottom for c in cs)
        self.oy, self.size, self.page = base.oy, base.size, base.page

    @property
    def chunks(self):
        return list(all_chunks(self.base))

    @property
    def glyphs(self):
        return [g for c in self.chunks for g in c.glyphs]

    @property
    def text(self):
        return self.base.text

    def __repr__(self):
        return f"Line({self.base.text!r} b={self.oy:.1f} {self.x0:.0f}-{self.x1:.0f})"


def all_chunks(c):
    yield c
    for _, s in c.scripts:
        yield from all_chunks(s)


def chunk_rows(glyphs, prof, shapes=()):
    """baseline rows cut into chunks at gaps wider than the widest word space and not filled by glyphs of another
    baseline (a script sits in the gap it makes); a chunk keeps the space glyphs inside it and drops those at its
    ends"""
    widest = prof["word_high"]
    ink = sorted((g for g in glyphs if not g.rot and not g.is_space), key=lambda g: g.x0)
    def filled(a, b):
        return any(a.x1 - 0.5 < g.x0 and g.x1 < b.x0 + 0.5 and abs(g.oy - a.oy) > BASELINE_TOL and g.size < min(a.size, b.size) - 0.05
                   and overlaps(g.top, g.bottom, min(a.top, b.top), max(a.bottom, b.bottom)) for g in ink if g.x0 < b.x0 + 0.5)
    rules = sorted((s for s in shapes if s.kind == "v"), key=lambda r: r.x0)
    rule_x = [r.x0 for r in rules]
    def ruled(a, b):                              # a vertical rule between them: never one piece of text
        i, j = bisect.bisect_right(rule_x, a.cx), bisect.bisect_left(rule_x, b.cx)
        return any(r.y0 < a.oy and r.y1 > a.oy - a.size * 0.5 for r in rules[i:j])
    order = sorted(glyphs, key=lambda g: g.n)
    pos = {id(g): i for i, g in enumerate(order)}
    def adjacent(a, b):                           # next to each other in one text object, spaces apart (justified words)
        i, j = sorted((pos[id(a)], pos[id(b)]))
        return a.seq == b.seq and j - i <= 3 and all(order[k].is_space for k in range(i + 1, j))
    out = []
    for row in baseline_rows(glyphs, spaces=True):
        cur, last = [], None                      # last: the previous non-space glyph
        for g in row:
            if g.is_space:
                if cur:
                    cur.append(g)
                continue
            if last is not None and ((g.x0 - last.x1 > widest * last.space and not filled(last, g) and not adjacent(last, g)) or ruled(last, g)):
                out.append(trimmed(cur)); cur = []
            cur.append(g); last = g
        if cur:
            out.append(trimmed(cur))
    return [c for c in out if c is not None]


def trimmed(glyphs):
    while glyphs and glyphs[-1].is_space:
        glyphs = glyphs[:-1]
    return Chunk(glyphs) if glyphs else None


def overlaps(a0, a1, b0, b1):
    return min(a1, b1) - max(a0, b0) > 0


def bar_between(s, b, glyph, bars):
    """a drawn horizontal bar under one chunk and over the other within their x-range: a fraction, not a script"""
    lo, hi = sorted((s.oy, b.oy))
    return any(bar.x0 <= s.x1 and bar.x1 >= s.x0 and lo < (bar.y0 + bar.y1) / 2 < hi for bar in bars)


NO_BASE = set("+−-=×÷<>≤≥≈→←↑↓±∝⇒,;:")


def attach_scripts(chunks, bars, prof):
    """scripts found and linked to their bases (smallest chunks first, so a script's own script attaches to it). A
    script touching glyphs on both sides belongs to the one before it, unless a word space parts it from that one
    (then it is a prescript of the one after: ⁴₂He)."""
    order = sorted(chunks, key=lambda c: c.size)
    for s in order:
        if not s.text.strip(" ()[]{}"):
            continue                       # a bracket alone is never a script (MathType sizes them to their contents)
        best = None
        for b in chunks:
            if b is s or b.page != s.page or s.size >= b.size - 0.05 or abs(s.oy - b.oy) <= BASELINE_TOL or abs(s.oy - b.oy) >= b.size:
                continue
            if b.parent is s:
                continue
            ink = [g for g in b.glyphs if not g.is_space]
            for i, g in enumerate(ink):
                if g.c in NO_BASE:
                    continue                       # a sign is never the base of a script ("− DC supply" is a label)
                if not overlaps(s.top, s.bottom, g.top, g.bottom):
                    continue
                after = s.x0 - g.x1          # s follows g
                before = g.x0 - s.x1         # s precedes g
                nxt = ink[i + 1] if i + 1 < len(ink) else None
                prv = ink[i - 1] if i > 0 else None
                for side, gap in (("post", after), ("pre", before)):
                    if not (-0.5 < gap < g.space):
                        continue
                    if side == "post" and nxt is not None and nxt.x0 < s.x0:
                        continue             # g is not the glyph right before s
                    if side == "pre" and prv is not None and prv.x1 > s.x1:
                        continue
                    if bar_between(s, b, g, bars):
                        continue
                    # the base the script overlaps most (a script of the line below can touch a glyph above)
                    ov = (min(s.bottom, g.bottom) - max(s.top, g.top)) / max(s.bottom - s.top, 0.1)
                    rank = (side == "pre", -round(ov, 2), gap) if gap < prof["word_gap"] * g.space else (True, -round(ov, 2), gap)
                    if best is None or rank < best[0]:
                        best = (rank, b, side, g)
        if best is None:
            continue
        _, b, side, g = best
        up = s.oy < b.oy
        s.kind = ("sup" if up else "sub") if side == "post" else ("presup" if up else "presub")
        s.parent = b
        b.scripts.append((s.kind, s))
    for c in chunks:
        c.scripts.sort(key=lambda ks: ks[1].x0)


def raised_points(chunks):
    """the old papers print the decimal point as a full stop raised off the baseline into the gap it leaves between
    two digits: a chunk that is only such a point, inside a gap of another chunk of its size, joins that chunk as ·"""
    out = []
    for c in chunks:
        if c.text.strip() in (".", "·") and len(c.glyphs) == 1:
            g = c.glyphs[0]
            host = next((h for h in chunks if h is not c and h.page == c.page and abs(h.oy - c.oy) < 0.5 * h.size and abs(h.size - c.size) < 0.05
                         and any(a.x1 - 0.5 <= g.x0 and g.x1 <= b.x0 + 0.5 and a.c.isdigit() and b.c.isdigit()
                                 for a, b in zip(h.glyphs, h.glyphs[1:]))), None)
            if host is not None:
                g.c = "·"
                host.glyphs = sorted(host.glyphs + [g], key=lambda x: x.x0)
                continue
        out.append(c)
    return out


@lru_cache(maxsize=64)
def page_lines(src, page_no):
    """-> (lines sorted by baseline, rotated glyphs, shapes) of one page"""
    prof = profile(src)
    glyphs, shapes = read_page(src, page_no)
    chunks = raised_points(chunk_rows(glyphs, prof, shapes))
    bars = [s for s in shapes if s.kind == "h"]
    attach_scripts(chunks, bars, prof)
    for i, c in enumerate(chunks):
        c.id = i
    lines = [Line(c) for c in chunks if c.parent is None]
    lines.sort(key=lambda l: (l.oy, l.x0))
    for i, l in enumerate(lines):
        l.id = i
    return lines, [g for g in glyphs if g.rot], shapes


def words(glyphs, prof):
    """glyphs of one baseline (x order) cut into words at space glyphs and at gaps of at least the word gap"""
    out, last = [[]], None
    for g in glyphs:
        if g.is_space:
            if out[-1]:
                out.append([])
            continue
        if last is not None and out[-1] and g.x0 - last.x1 >= prof["word_gap"] * last.space:
            out.append([])
        out[-1].append(g); last = g
    return [w for w in out if w]
