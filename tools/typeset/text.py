"""Flow lines -> blocks: styled runs, paragraphs, maths lines, options (docs/draft_redesign.md, stage D).

Runs. A glyph's style is its font's (bold, italic; a symbol font is never italic), its underline (a rule under it),
its script level (from the line model). A space goes between two glyphs where a space glyph was drawn or the gap is
at least the profile's word gap; never between a glyph and its script.

Paragraphs. Two lines of the column belong to one paragraph when the second follows at the paragraph's leading (a
pitch under the profile's paragraph cut) and the break was forced: the first word of the second line would not have
fitted at the end of the first (the column's right edge is where the column's longest lines end). Otherwise the
author broke the line and a new block starts.

Alignment and indent are measured against the column the line is set in: centred when its two margins are equal to
within a space, indented when it starts right of the column's left edge."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from typeset.profile import BASELINE_TOL
from typeset.piece import PLine
from typeset import maths

OPTION_LETTERS = "ABCDE"
RELATIONS = set("=≈→∝<>≤≥⇒")
FUNCTIONS = {"sin", "cos", "tan", "log", "ln", "exp", "lim"}


# ---------------------------------------------------------------- lines
def same_row(a, b):
    """two lines side by side on one visual row: one baseline, or boxes overlapping by at least half the shorter one
    with no horizontal overlap (a mark set beside an equation that Word placed on its own baseline)"""
    if a.region != b.region or a.page != b.page:
        return False
    if abs(a.oy - b.oy) <= BASELINE_TOL:
        return True
    v = min(a.bottom, b.bottom) - max(a.top, b.top)
    if v < 0.5 * min(a.bottom - a.top, b.bottom - b.top):
        return False
    # side by side: no glyph of one over a glyph of the other (one may sit in a gap of the other: "Pu → U + He")
    ga = [(g.x0, g.x1) for g in a.glyphs if not g.is_space]
    return not any(min(x1, g.x1) - max(x0, g.x0) > 0.5 for g in b.glyphs if not g.is_space for x0, x1 in ga)


def merge_rows(lines):
    """lines of the flow on one visual row -> one line each, in reading order"""
    out = []
    for l in sorted(lines, key=lambda l: (l.region, l.oy, l.x0)):
        prev = next((o for o in reversed(out[-3:]) if same_row(o, l)), None)
        if prev is not None:
            out.remove(prev)
            main = prev if len(prev.items) >= len(l.items) else l          # the row keeps its main line's baseline
            m = PLine(prev.items + l.items, main.oy, max(prev.size, l.size), prev.page, prev.region)
            m.tags = prev.tags | l.tags
            out.append(m)
            out.sort(key=lambda x: (x.region, x.oy, x.x0))
        else:
            out.append(l)
    return out


def space_after(a, b, prof):
    """a word break between consecutive glyphs a and b (x order) of one level"""
    return b.x0 - a.x1 >= prof["word_gap"] * max(a.space, b.space)        # a script's space is small: the larger


def wide_after(a, b, prof):
    """a gap wider than any word space: values set apart along a line"""
    return b.x0 - a.x1 > prof["word_high"] * max(a.space, b.space)


def segments(line):
    """a line's items -> [(level, [glyphs])]: consecutive glyphs of one level together, in x order"""
    out = []
    for g, lvl in sorted(line.items, key=lambda it: (it[0].x0, it[1])):
        if out and out[-1][0] == lvl:
            out[-1][1].append(g)
        else:
            out.append((lvl, [g]))
    return out


def style_of(g, under):
    st = {}
    if g.bold:
        st["b"] = 1
    if g.italic:
        st["i"] = 1
    if id(g) in under:
        st["u"] = 1
    return st


def line_runs(line, prof, under=frozenset(), over=frozenset(), tab_before=frozenset(), justified=False):
    """a line -> runs [{s, b?, i?, u?, sup?, sub?} | {tex}]"""
    runs = []
    def put(s, st):
        if runs and "s" in runs[-1] and {k: v for k, v in runs[-1].items() if k != "s"} == st:
            runs[-1]["s"] += s
        else:
            runs.append({"s": s, **st})
    segs = segments(line)
    prev_g = None
    i = 0
    while i < len(segs):
        lvl, gs = segs[i]
        top = lvl.split(".")[0] if lvl else ""
        if top in ("presup", "presub"):
            # a stacked prescript (nuclear notation): the indices and the element symbol after them
            sup = "".join(g.c for l2, g2 in segs[i:i + 2] if l2.split(".")[0] == "presup" for g in g2).strip()
            sub = "".join(g.c for l2, g2 in segs[i:i + 2] if l2.split(".")[0] == "presub" for g in g2).strip()
            n = sum(1 for l2, _ in segs[i:i + 2] if l2.split(".")[0] in ("presup", "presub"))
            if prev_g is not None and gs and gs[0].x0 - prev_g.x1 >= prof["word_gap"] * prev_g.space and runs and "s" in runs[-1] and not runs[-1]["s"].endswith(" "):
                runs[-1]["s"] += " "
            tex = "{}^{" + maths.tex_text(sup) + "}_{" + maths.tex_text(sub) + "}"
            i += n
            if i < len(segs) and not segs[i][0]:
                base = segs[i][1]
                m = re.match(r"[A-Z][a-z]?", "".join(g.c for g in base))
                if m:
                    tex += r"\mathrm{" + m.group(0) + "}"
                    rest = base[len(m.group(0)):]
                    segs[i] = ("", rest)
                    if not rest:
                        i += 1
                    prev_g = base[len(m.group(0)) - 1]
            runs.append({"tex": tex})
            continue
        if lvl:
            text = words_text(gs, prof)
            st = style_of(gs[0], under)
            st.pop("u", None)
            key = "sup" if top in ("sup",) else "sub"
            if "." in lvl:                                   # a script's own script: kept as a script of the script
                key = "sup" if lvl.split(".")[-1] == "sup" else "sub"
            if re.fullmatch(r"[−\d.·]+", text):
                st.pop("i", None)
            runs.append({"s": text, **st, key: 1})
            prev_g = gs[-1]
            i += 1
            continue
        for g in gs:
            if g.is_space:
                if runs and "s" in runs[-1] and not runs[-1]["s"].endswith((" ", "\t")):
                    if any(runs[-1].get(k) for k in ("b", "i", "u", "sup", "sub")):
                        runs.append({"s": " "})              # the space between words is plain
                    else:
                        runs[-1]["s"] += " "
                prev_g = None if prev_g is None else prev_g
                continue
            if prev_g is not None and ((wide_after(prev_g, g, prof) and not justified) or id(g) in tab_before) and runs and "s" in runs[-1]:
                runs[-1]["s"] = runs[-1]["s"].rstrip(" ") + "\t"              # values set apart: a tab stop
            elif prev_g is not None and space_after(prev_g, g, prof) and runs and not (("s" in runs[-1]) and runs[-1]["s"].endswith(" ")):
                styled = lambda r: any(r.get(k) for k in ("b", "i", "u", "sup", "sub"))
                if "s" in runs[-1] and not styled(runs[-1]):
                    runs[-1]["s"] += " "                       # a space between words goes to the plain run
                else:
                    runs.append({"s": " "})
            if id(g) in over:
                runs.append({"tex": r"\bar{" + g.c + "}"})
            else:
                put(g.c, style_of(g, under))
            prev_g = g
        i += 1
    return tidy(runs)


MARK_RE = re.compile(r"^\s*\(?\s*(\d|½|1½|2½)(\s+or\s+0)?\s*\)?\s*$")


def aligned_stop(lines, i, prof):
    """a word of line i set after a gap exactly where the line before or after it starts ("where:  F is ..." above
    "k is ...", "e is ..."): (its first glyph, that x) -> the gap is a tab stop the lines share; else None"""
    from typeset.layout import FLOW_TOL
    l = lines[i]
    stops = [lines[k].x0 for k in (i - 1, i + 1) if 0 <= k < len(lines) and lines[k].page == l.page
             and abs(lines[k].oy - l.oy) < 3 * l.size and lines[k].x0 > l.x0 + 1]
    if not stops:
        return None
    gs = [g for g, lvl in sorted(l.items, key=lambda it: it[0].x0) if not lvl]
    for a, b in zip(gs, gs[1:]):
        if b.is_space or a.is_space and False:
            continue
        prev = max((g for g in gs if g.x1 <= b.x0 + 0.1 and not g.is_space and g is not b), key=lambda g: g.x1, default=None)
        if prev is None or not wide_after(prev, b, prof):
            continue                           # a tab is wider than any word space (an ordinary space may line up by chance)
        for x in stops:
            if abs(b.x0 - x) <= FLOW_TOL:
                return b, x
    return None


def tab_stops(runs, line, prof):
    """runs holding tabs (pieces set apart along the line: a row of readings, "where:" then a variable) -> (runs,
    stops): where each piece after a tab starts, in pt from the line's first glyph, as measured. A tab before a lone
    mark at the end of the line is a space: the renderer sets marks at the right edge."""
    text = "".join(r.get("s", "") for r in runs)
    if "\t" not in text:
        return runs, None
    last = max((i for i, r in enumerate(runs) if "\t" in r.get("s", "")), default=None)
    tail = "".join(r.get("s", "") for r in runs[last:]).split("\t")[-1]
    if MARK_RE.match(tail) and text.count("\t") == 1:
        # a mark set apart at the end of the line: its own run (the marks are then written bold and bracketed)
        out = []
        for r in runs:
            if "s" in r and "\t" in r["s"]:
                head, mark = r["s"].split("\t", 1)
                out += [{**r, "s": head.rstrip() + " "}, {k: v for k, v in r.items() if k not in ("s", "i", "u")} | {"s": mark.strip()}]
            else:
                out.append(r)
        return [r for r in out if r.get("s", "x") != "" or "tex" in r], None
    # the pieces: where the glyphs after each wide gap start
    gs = [g for g, lvl in sorted(line.items, key=lambda it: it[0].x0) if not lvl and not g.is_space]
    starts = [b.x0 for a, b in zip(gs, gs[1:]) if wide_after(a, b, prof)]
    if len(starts) != text.count("\t"):                    # the tabs and the gaps do not pair up: spaces instead
        return [{**r, "s": re.sub(r"[ ]*\t[ ]*", " ", r["s"])} if "s" in r else r for r in runs], None
    return runs, [round(x - gs[0].x0, 1) for x in starts]


def words_text(gs, prof):
    out, prev = "", None
    for g in gs:
        if g.is_space:
            if out and not out.endswith(" "):
                out += " "
            prev = None
            continue
        if prev is not None and space_after(prev, g, prof) and not out.endswith(" "):
            out += " "
        out += g.c
        prev = g
    return out.strip()


def tidy(runs):
    """join runs of one style; no space at the ends; a space between two runs goes to the plain one"""
    out = []
    for r in runs:
        if "s" in r and not r["s"]:
            continue
        if out and "s" in r and "s" in out[-1] and {k: v for k, v in r.items() if k != "s"} == {k: v for k, v in out[-1].items() if k != "s"}:
            out[-1]["s"] += r["s"]
        else:
            out.append(dict(r))
    for r in out:
        if "s" in r:
            r["s"] = re.sub(r" {2,}", " ", r["s"]).replace(" \t", "\t").replace("\t ", "\t")
    if out and "s" in out[0]:
        out[0]["s"] = out[0]["s"].lstrip()
    if out and "s" in out[-1]:
        out[-1]["s"] = out[-1]["s"].rstrip()
    return [r for r in out if r.get("s", "x") != "" or "tex" in r]


def join_runs(a, b):
    """the runs of two lines of one paragraph"""
    if a and b and "s" in a[-1] and not a[-1]["s"].endswith(" "):
        if not (a[-1].get("sup") or a[-1].get("sub") or a[-1].get("u")):
            a = a[:-1] + [{**a[-1], "s": a[-1]["s"] + " "}]
        else:
            a = a + [{"s": " "}]
    return tidy(a + b)


# ---------------------------------------------------------------- line kinds
def prose_words(line, prof):
    """upright words of three or more letters in the body face (never maths), function names excepted"""
    out, cur = [], ""
    for g, lvl in sorted(line.items, key=lambda it: it[0].x0):
        if not lvl and g.c.isalpha() and not g.italic and g.role == "text" and g.fam == prof["body_family"]:
            cur += g.c
        else:
            if len(cur) >= 3 and cur.lower() not in FUNCTIONS:
                out.append(cur)
            cur = ""
    if len(cur) >= 3 and cur.lower() not in FUNCTIONS:
        out.append(cur)
    return out


def is_maths(line, prof):
    """a line of working or a formula set on its own: a relation and no prose word, or a fraction bar or root. (A
    named quantity in words before the relation, "Total time = ...", is left as text: the papers' authors write such
    lines both ways.)"""
    if "frac" in line.tags:
        return True
    text = "".join(g.c for g in line.glyphs)
    return any(c in RELATIONS for c in text) and not prose_words(line, prof)


# ---------------------------------------------------------------- column geometry
def core_x1(line):
    """where a line's text ends, a mark set apart at its end ("   ½", "   (1)") left out: the mark is placed by the
    renderer and says nothing about the line's alignment"""
    return core_end([g for g, lvl in line.items])


def core_end(glyphs):
    gs = sorted((g for g in glyphs if not g.is_space), key=lambda g: g.x0)
    if not gs:
        return 0
    line_x1 = max(g.x1 for g in gs)
    for k in range(len(gs) - 1, 0, -1):
        if gs[k].x0 - gs[k - 1].x1 > 2 * max(gs[k].space, gs[k - 1].space):
            tail = "".join(g.c for g in gs[k:])
            if MARK_RE.match(tail):
                return gs[k - 1].x1
            break
    return line_x1


class Column:
    """the box a run of lines is set in: left / right edges"""
    def __init__(self, left, right, outer=None, wrap=None):
        self.left, self.right = left, right
        self.outer = outer                 # the text frame's own left edge, when the column is indented within it
        # where the column's text wraps, when that is short of `right` (the page's frame is wider than a question's
        # own text box; a cell's widest line may be a bracket piece or a mark rather than words)
        self.wrap = wrap if wrap is not None else right

    def align(self, line, space, display=False):
        if line.x0 - self.left <= space or self.right - self.left < 4 * space:
            return None
        lm, rm = line.x0 - self.left, self.right - core_x1(line)
        # centred to within a space: on the column, or (a display line of maths) on the whole text frame
        if abs(lm - rm) <= max(space, 2.0) or (display and self.outer is not None and abs(line.x0 - self.outer - rm) <= max(space, 2.0)):
            return "center"
        if rm <= space and lm > 2 * space:
            return "right"
        return None

    def fills(self, line, space):
        """a justified line: it runs from the column's left edge to its right edge (its wide gaps are spacing)"""
        return abs(line.x0 - self.left) <= space and self.wrap - line.x1 <= space      # (the column's own edge)

    def indent(self, line, space):
        d = line.x0 - self.left
        return round(d) if d > space else 0


def first_word_width(line, prof):
    gs = [g for g, lvl in sorted(line.items, key=lambda it: it[0].x0) if not lvl]
    if not gs:
        return 0
    w0 = gs[0].x0
    end = gs[0].x1
    for a, b in zip(gs, gs[1:]):
        if b.is_space or space_after(a, b, prof):
            break
        end = b.x1
    return end - w0


# words that never end a phrase: a line ending with one goes on in the next
LEADING_WORDS = {"a", "an", "the", "of", "to", "and", "or", "but", "with", "in", "on", "at", "for", "by", "from", "as", "into",
                 "than", "that", "is", "are", "be", "was", "were", "its", "their", "this", "these", "which", "between"}


def forced_break(prev, line, col, prof):
    """the line wrapped: its first word would not have fitted at the end of the previous line. Where a column's
    edge lies is only known to within an em (cells are padded unevenly, ragged text stops short of its box), so
    within an em of it the text decides: a line ending a sentence before one starting a new one (a capital, a
    digit, a bullet) ends its paragraph; otherwise the line wrapped. Short of that, a line ending mid-sentence
    before one in lower case still goes on."""
    sp = prev.glyphs[-1].space if prev.glyphs else 3
    need = core_x1(prev) + sp + first_word_width(line, prof)
    em = prev.size
    if need > col.wrap + em:
        return True
    ends = re.search(r"[.:;?!)]\s*$", prev.text)
    if need < col.wrap - em:
        # it would have fitted, yet a line that cannot end there goes on: it ends with a word that leads into more
        # ("… implication of | k = gradient", "… v and | u must …"), or the next begins "and …" (the edge is not
        # where it was measured, or the next words are set as one). A line ending a phrase before one in lower case
        # is not enough: the schemes list items so ("… on a diagram | or state 16° …").
        last = re.search(r"([A-Za-z]+)\s*$", prev.text)
        alone = len(prev.text.split()) < 2                  # "OR" on a line of its own is an item, not a lead-in
        return not ends and not alone and ((last is not None and last.group(1).lower() in LEADING_WORDS)
                             or re.match(r"\s*and\b", line.text) is not None)
    return not (ends and re.match(r"\s*[A-Z0-9•·(]", line.text))


def tabbed(runs):
    return any("\t" in r.get("s", "") for r in runs)


def hanging(runs, first, nx, space):
    """a bullet or label set off by a tab, its text going on in the next line under the text (not under the
    label): the item's only tab is the one after its label, so the lines are one paragraph"""
    text = "".join(r.get("s", "") for r in runs)
    head = text.split("\t")[0].strip()
    return text.count("\t") == 1 and 0 < len(head) <= 3 and nx.x0 - first.x0 > space


def prose(line):
    """a line of words (two or more words of letters): the lines that show where a column's text wraps"""
    return len(re.findall(r"[A-Za-z]{2,}", line.text)) >= 2


# ---------------------------------------------------------------- blocks
def geom(lines):
    """where a block sits: (page, region, top) of its first line and (page, region, bottom) of its last (private:
    the gaps between blocks are measured from it, then it is dropped)"""
    a, b = lines[0], lines[-1]
    return {"top": (a.page, a.region, min(l.top for l in lines if l.page == a.page and l.region == a.region)),
            "bottom": (b.page, b.region, max(l.bottom for l in lines if l.page == b.page and l.region == b.region))}


def box_geom(page, region, y0, y1):
    return {"top": (page, region, y0), "bottom": (page, region, y1)}


def assign_gaps(blocks, piece):
    """each block's "gap": the white space between it and the block before, less the white a normal line pitch of the
    document leaves (its leading less the height of a line), in points; none where they are on different pages or
    regions, or the extra is under a point. The private geometry is dropped from these and all nested blocks."""
    import statistics
    prof = piece.prof
    heights = [l.bottom - l.top for l in piece.lines if abs(l.size - prof["body_size"]) < 0.2 and not any(lvl for _, lvl in l.items)]
    normal = (prof.get("leading") or 1.2) * prof["body_size"] - (statistics.median(heights) if heights else prof["body_size"] * 1.15)
    prev = None
    for b in blocks:
        g = b.get("_g")
        if g and prev and prev["bottom"][:2] == g["top"][:2]:
            extra = g["top"][2] - prev["bottom"][2] - max(normal, 0)
            if extra >= 1:
                b["gap"] = round(extra)
        if g:
            prev = g
    strip_geom(blocks)
    return blocks


def strip_geom(blocks):
    for b in blocks or []:
        if not isinstance(b, dict):
            continue
        b.pop("_g", None)
        for _, bl in b.get("items", []) if b.get("t") in ("opts", "list") else []:
            strip_geom(bl)
        if b.get("t") == "brace":
            strip_geom(b.get("lines")); strip_geom(b.get("label"))
        if b.get("t") == "table":
            for row in b.get("rows", []):
                for c in row:
                    strip_geom(c)


def paragraph_blocks(lines, col, prof, under=frozenset(), over=frozenset(), bars=(), radicals=()):
    """lines of one column (reading order) -> p / math blocks"""
    body = prof["body_size"]
    cut = (prof.get("para_cut") or 1.6) * body
    blocks, i = [], 0
    # a line ending with a relation ("Mean AB =") goes on into the maths line after it: one formula
    ends_rel = lambda l: (l.text.rstrip()[-1:] in RELATIONS) if l.text.strip() else False
    mathy = [is_maths(l, prof) for l in lines]
    for k in range(len(lines) - 2, -1, -1):
        if not mathy[k] and ends_rel(lines[k]) and mathy[k + 1] and lines[k + 1].oy - lines[k].oy <= cut:
            mathy[k] = True
    while i < len(lines):
        l = lines[i]
        space = l.glyphs[0].space if l.glyphs else 0.25 * body
        if mathy[i]:
            group = [l]
            # one working: maths lines with less than a blank line of white between them
            while i + 1 < len(lines) and mathy[i + 1] and lines[i + 1].top - group[-1].bottom < body:
                i += 1; group.append(lines[i])
            maths.OVER = set(over or ())
            tex = maths.lines_tex(group, prof, bars, radicals)
            b = {"t": "math", "tex": tex, "_g": geom(group)}
            al = col.align(group[0], space, display=True)
            if al:
                b["align"] = al
            else:                                       # set in from the margin ("= 0·40 m³" under the "=" above)
                ind = col.indent(min(group, key=lambda g: g.x0), space)      # its leftmost line (not a numerator)
                if ind:
                    b["indent"] = ind
            blocks.append(b)
            i += 1
            continue
        stop = aligned_stop(lines, i, prof)
        runs = line_runs(l, prof, under, over, {id(stop[0])} if stop else frozenset(), justified=col.fills(l, space))
        j = i + 1
        while j < len(lines):
            nx, pv = lines[j], lines[j - 1]
            if nx.oy - pv.oy > cut or nx.page != pv.page or mathy[j]:
                break
            if not forced_break(pv, nx, col, prof) or (tabbed(runs) and not hanging(runs, l, nx, space)):
                break
            if core_x1(pv) < pv.x1:
                break                                  # a marking point ends with its mark
            # a centred line beside a left one ends the paragraph; a wrapped centred heading goes on, and a line that
            # fills the column ("Wavelength" across its cell) goes with either
            full = lambda x: x.x0 - col.left <= space and col.right - core_x1(x) <= space
            if col.align(pv, space) != col.align(nx, space) and not full(pv) and not full(nx):
                break
            runs = join_runs(runs, line_runs(nx, prof, under, over, justified=col.fills(nx, space)))
            j += 1
        runs, stops = tab_stops(runs, l, prof)
        if stop and stops:                              # the gap's stop is where the next line starts, exactly
            at = stop[0].x0 - l.x0
            k = min(range(len(stops)), key=lambda k: abs(stops[k] - at))
            stops[k] = round(stop[1] - l.x0, 1)
        if runs:
            b = {"t": "p", "runs": runs, "_g": geom(lines[i:j])}
            if stops:
                b["stops"] = stops
            al = None if stops else col.align(l, space)        # tab stops are measured from the left
            if al:
                b["align"] = al
            else:
                ind = col.indent(l, space)
                if ind:
                    b["indent"] = ind
            blocks.append(b)
        i = j
    return blocks


ROMANS = ["I", "II", "III", "IV", "V", "VI"]


def statement_split(lines, prof):
    """numbered statements: consecutive lines starting with I, II, III... (a numeral standing alone as the first
    word, the numerals sharing their right or left edge) -> (first index, end index, [(numeral, [lines of its
    statement])]) or None. A line after a statement that starts where the statements' text starts continues it."""
    from typeset.layout import FLOW_TOL
    def head(l):
        gs = [g for g, lvl in sorted(l.items, key=lambda it: it[0].x0) if not lvl and not g.is_space]
        if not gs:
            return None
        w = [gs[0]]
        for a, b in zip(gs, gs[1:]):
            if space_after(a, b, prof) or b.x0 - a.x1 > 0.5 * a.space:
                break
            w.append(b)
        word = "".join(g.c for g in w)
        rest = gs[len(w):]
        return (word, w, rest) if word in ROMANS and rest else None
    i = 0
    while i < len(lines):
        h = head(lines[i])
        if h is None or h[0] != "I":
            i += 1; continue
        items, j = [], i
        while j < len(lines):
            hj = head(lines[j])
            if hj is None or hj[0] != ROMANS[len(items)]:
                break
            text_x = hj[2][0].x0
            item = [(hj, lines[j])]
            k = j + 1
            while k < len(lines) and head(lines[k]) is None and abs(lines[k].x0 - text_x) <= FLOW_TOL and \
                    lines[k].oy - lines[k - 1].oy <= (prof.get("para_cut") or 1.6) * prof["body_size"]:
                item.append((None, lines[k])); k += 1
            items.append(item)
            j = k
        if len(items) >= 2:
            ends = [it[0][0][1][-1].x1 for it in items]; starts = [it[0][0][1][0].x0 for it in items]
            if max(ends) - min(ends) <= FLOW_TOL or max(starts) - min(starts) <= FLOW_TOL:
                out = []
                for item in items:
                    (word, w, rest), first = item[0]
                    keep = {id(g) for g in w}
                    from typeset.piece import PLine
                    body = [(g, lvl) for g, lvl in first.items if id(g) not in keep and not (g.is_space and g.x1 <= rest[0].x0)]
                    out.append((word, [PLine(body, first.oy, first.size, first.page, first.region)] + [l for _, l in item[1:]]))
                return i, j, out
        i = j if j > i else i + 1
    return None


def option_split(lines, prof):
    """multiple-choice options set as text: the letters A, B, C... each standing alone (nothing after it, or a gap
    wider than any word space before the option's text), in order, the letters of a column sharing an x position
    (two columns when options are set in pairs) -> [(line index, letter glyph, letter)] or None. The last such
    sequence of the piece is the options (an article "A" starting a sentence is followed by a word space)."""
    starts = []
    for li, l in enumerate(lines):
        base = [g for g, lvl in sorted(l.items, key=lambda it: it[0].x0) if not lvl and not g.is_space]
        for k, g in enumerate(base):
            if g.c not in OPTION_LETTERS:
                continue
            alone_before = k == 0 or wide_after(base[k - 1], g, prof)
            alone_after = k + 1 == len(base) or wide_after(g, base[k + 1], prof)
            if alone_before and alone_after:
                starts.append((li, g, g.c))
    best = None
    for s0 in range(len(starts)):
        if starts[s0][2] != "A":
            continue
        run = [starts[s0]]
        for t in starts[s0 + 1:]:
            if t[2] == OPTION_LETTERS[len(run)]:
                run.append(t)
            if len(run) == 5:
                break
        xs = cuts_x([g.x0 for _, g, _ in run])
        if len(run) >= 3 and len(xs) <= 2:
            best = run                                    # the last sequence wins
    return best


def cuts_x(xs, tol=1.5):
    out = []
    for x in sorted(xs):
        if not out or x - out[-1] > tol:
            out.append(x)
    return out
