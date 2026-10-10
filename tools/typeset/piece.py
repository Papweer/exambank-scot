"""One piece of a question (or one marking row): its lines and drawings taken from the page models, with what is not
content removed by exact evidence (docs/draft_redesign.md, stage C):

  furniture    chunks the profile found repeated at the same place on many pages (headers, "DO NOT WRITE IN THIS
               MARGIN", barcodes, page numbers, "[Turn over")
  marks        numbers standing alone whose right edge is the profile's marks column
  labels       the question number and the part labels, at the positions the question index recorded
  captions     the fixed phrases of the answer booklets (FIXED_PHRASES)

A piece line (PLine) is a page line copied out of the cache with only the glyphs that remain, its scripts kept with
their nesting."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import pymupdf
from typeset.lines import page_lines, all_chunks
from typeset.profile import profile, furniture_key
from typeset.glyphs import page_size

# printed in the answer booklets wherever there is room to write: never content
FIXED_PHRASES = re.compile(r"^(Space for working and answer|SPACE FOR WORKING AND ANSWER|\(continued\)|\[Turn over.*|\[END OF .*|"
                           r"DO NOT WRITE IN THIS MARGIN|MARKS|Marks|Total marks.*|Question \d+ ?(\([a-z]+\) ?)*continued)$")


class PLine:
    """a line of a piece: `items` are its glyphs in x order with their script path ('' for the base, 'sup',
    'sub', 'presup', 'presub', or nested 'sup.sub')"""
    __slots__ = ("items", "oy", "size", "x0", "x1", "top", "bottom", "page", "region", "tags")

    def __init__(self, items, oy, size, page, region):
        self.items = sorted(items, key=lambda it: it[0].x0)
        self.oy, self.size, self.page, self.region = oy, size, page, region
        gs = [g for g, _ in self.items]
        self.x0, self.x1 = min(g.x0 for g in gs), max(g.x1 for g in gs)
        self.top, self.bottom = min(g.top for g in gs), max(g.bottom for g in gs)
        self.tags = set()

    @property
    def glyphs(self):
        return [g for g, _ in self.items]

    @property
    def base(self):
        return [g for g, lvl in self.items if not lvl]

    @property
    def text(self):
        return "".join(g.c for g in self.base).strip()

    def key(self):
        return (self.region, self.oy, self.x0)

    def __repr__(self):
        return f"PLine({self.text!r} b={self.oy:.1f} {self.x0:.0f}-{self.x1:.0f} {sorted(self.tags)})"


def flatten(chunk, path=""):
    """a chunk and its scripts -> [(glyph, script path)]"""
    out = [(g, path) for g in chunk.glyphs]
    for kind, s in chunk.scripts:
        out += flatten(s, f"{path}.{kind}" if path else kind)
    return out


class Piece:
    def __init__(self, src, regions, spec=None):
        self.src, self.regions, self.spec = src, regions, spec
        self.prof = profile(src)
        self.body = self.prof["body_size"]
        self.lines, self.shapes, self.rot = [], [], []
        self.removed = []                     # (line text, why) for the debug view
        for ri, reg in enumerate(regions):
            rect = pymupdf.Rect(reg["rect"])
            lines, rot, shapes = page_lines(src, reg["page"])
            for l in lines:
                cx, cy = (l.base.x0 + l.base.x1) / 2, l.base.oy - 0.3 * l.base.size
                if rect.contains(pymupdf.Point(cx, cy)):
                    items = [(g, lvl) for g, lvl in flatten(l.base)]
                    self.lines.append(PLine(items, l.oy, l.size, l.page, ri))
            self.rot += [g for g in rot if rect.contains(pymupdf.Point(g.cx, (g.top + g.bottom) / 2))]
            for s in shapes:
                if s.kind == "image":
                    r = pymupdf.Rect(s.x0, s.y0, s.x1, s.y1)
                    if (r & rect).get_area() >= 0.5 * max(r.get_area(), 1e-6):
                        self.shapes.append(s)
                elif rect.x0 - 1 <= (s.x0 + s.x1) / 2 <= rect.x1 + 1 and rect.y0 - 1 <= (s.y0 + s.y1) / 2 <= rect.y1 + 1:
                    self.shapes.append(s)
        self.lines.sort(key=PLine.key)
        self.W = page_size(src, regions[0]["page"])[0] if regions else 595

    # ------------------------------------------------------------ removal
    def drop(self, line, why):
        self.removed.append((line.text, why))
        self.lines.remove(line)

    def drop_glyphs(self, line, keep):
        """keep only the glyphs `keep` allows; a line left without base glyphs goes"""
        items = [(g, lvl) for g, lvl in line.items if keep(g)]
        base = [g for g, lvl in items if not lvl and not g.is_space]
        i = self.lines.index(line)
        if not base:
            self.lines.pop(i); return
        while items and items[0][0].is_space:
            items = items[1:]
        self.lines[i] = PLine(items, line.oy, line.size, line.page, line.region)

    def strip_furniture(self):
        furn = self.prof["furniture"]
        for l in list(self.lines):
            key = furniture_key("".join(g.c for g in l.base if not g.is_space))
            # only text with words in it: a repeated number or label ("1.", "(a)") is left to the marks and labels
            if len(re.findall(r"[A-Za-z]", key)) >= 2 and any(f["text"] == key and abs(f["x"] - l.x0) <= 4 and abs(f["y"] - l.oy) <= 4 for f in furn):
                self.drop(l, "furniture")
            elif FIXED_PHRASES.match(l.text):
                self.drop(l, "caption")

    def strip_marks(self):
        """a number standing alone on the marks column's edge, or right of where the text column ends (the old
        papers' bracketed question totals; a bare number there may be a figure's value)"""
        edge = self.prof.get("marks_edge")
        number = lambda l: re.fullmatch(r"\(?\d{1,2}\)?", l.text) is not None
        wordy = [l for l in self.lines if not number(l) and len(l.text.split()) >= 2]
        right = max((l.x1 for l in wordy), default=None)
        for l in list(self.lines):
            total = re.fullmatch(r"\(\d{1,2}\)", l.text) is not None and right is not None and l.x0 > right
            if number(l) and ((edge is not None and abs(l.x1 - edge) <= 1.5) or total):
                self.drop(l, "mark")

    def strip_labels(self, boxes):
        """glyphs inside the recorded boxes of the question number and the part labels, at the start of their line,
        with a full stop set after the number"""
        for page, rect in boxes:
            r = pymupdf.Rect(rect)
            for l in list(self.lines):
                if l.page != page or not (l.top - 2 <= (r.y0 + r.y1) / 2 <= l.bottom + 2):
                    continue
                inside = lambda g: g.x0 >= r.x0 - 1.5 and g.x1 <= r.x1 + 1.5
                if not any(inside(g) for g in l.base):
                    continue
                cut = max(g.x1 for g in l.base if inside(g))
                after = [g for g in l.base if g.x0 >= cut - 0.5 and not g.is_space]
                if after and after[0].c in ".," and after[0].x0 - cut < 0.5 * after[0].space:
                    cut = after[0].x1                       # 'N' then its full stop set as its own glyph
                self.drop_glyphs(l, lambda g, cut=cut, l=l: not (g.page == l.page and g.x1 <= cut + 0.5 and g.x0 >= r.x0 - 1.5))

    def label_boxes(self, names=None):
        """the question number and every part label of the question, as (page, rect)"""
        spec = self.spec or {}
        out = []
        nb = spec.get("number_box")
        if nb:
            out.append((nb[4], nb[:4]))
        for lab in (spec.get("labels") or {}).values():
            if lab:
                out.append((lab["page"], lab["rect"]))
        return out

    def clean(self, marks=True):
        """marks=False for a marking row: its marks column is content (the max mark)"""
        self.strip_furniture()
        if marks:
            self.strip_marks()
        self.strip_labels(self.label_boxes())
        return self
