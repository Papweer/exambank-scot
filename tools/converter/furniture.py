"""Page furniture (removed and remembered); the slots, where the builder puts numbers, labels and marks, are slots.py's.

  furniture(src) -> {page: {"glyphs": {n: reason}, "drawings": {i: reason}}}
  totals(src) -> {page: [(value, box)]}: question totals "(9)" printed next to the marks column (old and revised papers)

Furniture: barcodes, the footer (page numbers, "[Turn over", paper codes), header words in header places (a question
paper's "MARKS", "DO NOT WRITE IN THIS MARGIN", a marking table's column titles with their second lines, "Max" over
"mark", and the shading and rules of their header), the sciences' "Space for working and answer" (reason "working
note": answers.notes), text in a face the site has nothing like where course.json's "unknown_faces" is "drawn"
("drawn text": figures.py draws it), fixed phrases ("(continued)" with its repeated number, "[BLANK PAGE]",
"[END OF …]", a section's heading with the bold instructions set under it), a question paper's rule between its two
columns, text and drawings repeated at the same place on
three or more pages, white text on white paper and text an opaque picture is painted over (hidden text left in the
file), and the totals.
"""
import re
from collections import Counter, defaultdict
from common import CONFIG, FOOTER_RE, load_words, footer_y, parse_source
from vocabulary import HEADER_WORDS, MARGIN_WORDS, LETTER, ROMAN, CAPITAL, SUBROMAN
from converter import lines
from converter.page import pages, kept
from converter.profile import profile
from converter.geometry import centre_in
from converter.faces import family, KNOWN

BARCODE = re.compile(r"barcode|bc39|3of9", re.I)
QUESTION_START = re.compile(r"^\d{1,2}\.\s")              # a question's first line, its number first
# fixed phrases, matched against a row's text without spaces (some PDFs set "[Turn over" without a space glyph)
WORKING_NOTE = re.compile(r"^spaceforworkingandanswer")   # (the sciences' note over a part's answer space: furniture
                                                          #  read again by answers.notes, where more of the part follows)
FIXED = [re.compile(p) for p in (r"\(continued\)", r"^\[blankpage\]", r"^\[endof",
                                 r"^endof(solutions|markinginstructions|questionpaper)$",
                                 r"^\[turnover", r"^turnover(fornextquestion)?$", r"^totalmarks?[—–―-]", r"^attemptallquestions", r"^section\d+[—–―-]",
                                 r"^section\d+$", r"^section[a-z]$", r"^answerquestions\d+[–-]\d+",
                                 r"^donotwriteonthispage", r"^\(anadditional", r"^additionalspaceforanswers",
                                 r"^\[additional", r"^totalmarks\d+$", r"^answerallthequestions",
                                 r"lookingformoreresources\?visitscotpapers", r"^candidatesareremindedthattheanswer",
                                 r"^\d+marksareavailableinthissection", r"^allanswersmustbewrittenclearlyandlegibly",
                                 r"^writeyouranswerstoquestions\d+to\d+")]
# (old AH Mathematics' heading over its first questions and its schemes' "END OF SOLUTIONS", unbracketed;
# scotpapers.com's stamp at the foot of every page of its files; old Higher Chemistry's "Candidates are reminded that
# the answer sheet must be placed inside the front cover of this answer book." closing Section A; old AH Chemistry's
# Section B opening "60 marks are available in this section of the paper. All answers must be written clearly and
# legibly in ink.", set in roman; old and Revised Higher Physics 2011-2015's "Write your answers to questions 21 to
# 31 in the answer book." closing the multiple choice under its last question, no heading over it)
# (a heading set apart from "— 25 marks": "SECTION 1"; a question's total under its last part: N5 2014's "Total marks 8")
RUNS_ON = re.compile(r"^candidatesareremindedthattheanswer|^writeyouranswerstoquestions")   # running on to its stop
# (the dashes as the papers set them: "SECTION 1 ― 25 marks" with a horizontal bar, Higher Design and Manufacture 2025)
ACKNOWLEDGED = re.compile(r"^acknowledge?ments?(ofcopyright)?:?$")   # a page's acknowledgements, to its foot (a paper
                                                                      # printing them under its last question: Higher
                                                                      # Design and Manufacture 2022's page 8)
SECTION = re.compile(r"^section(\d+|[a-z])")         # a section's heading: the bold lines set under it are its instructions
HEADING_END = re.compile(r"^[—–―-]\d+marks$")         # (its second line, "— 55 marks" alone: Computing Science's long
                                                     #  section names, the page's margin words set between the two)
# (marking tables' column titles, vocabulary.HEADER_WORDS: "for" counts only after "awarded", Mathematics' "Marks
# awarded for", never N5 2022 scheme Q9's "Mark for p/T"; the margin words, MARGIN_WORDS, upper case only)
CONNECTIVES = {"and"}                 # header words that make no header alone
LABELISH = re.compile(rf"^(\d{{1,2}}\.?|\((?:{LETTER}|{ROMAN}|{CAPITAL}|{SUBROMAN})\)|{LETTER}|{ROMAN})$")
TOTAL = re.compile(r"^\((\d{1,2})\)$")
REPEATS = 3
RULE_EDGE = 0.25     # pt: half a rule's thickness (a header's column rules end on the rule under it)
SENTENCE = 6         # words: a row this long printed in a page's body is content, though repeated at pages' tops
DRAWN = CONFIG.get("unknown_faces") == "drawn"   # course.json: text a paper prints in a face none of faces.FAMILIES is
                                                 # drawn, not text (Computing Science's mock pages and logos; a science's
                                                 # unknown faces are maths and symbol fonts)
BANDS = (0.12, 0.90, 0.085, 0.85)   # repeated furniture lives above 12% / below 90% of the height, or in a side margin
HEADER_TOP = 0.09                   # the "MARKS" header sits in the top 9% of a page
JOIN = 2.0                          # pt: two pieces of a rule this close end to end are one (a crossing rule between)


def _column_key(d, pg):
    """an upright rule in a page's middle third, a sixth of its height or more, that no level rule crosses between its
    ends (a table's would be), by its place across the page (the rule between two columns: old Higher Chemistry's
    stops where a question set across the page starts), else None"""
    r = d["r"]
    x = (r[0] + r[2]) / 2
    if d["k"] != "v" or r[3] - r[1] < pg["h"] / 6 or not pg["w"] / 3 <= x <= 2 * pg["w"] / 3:
        return None
    if any(e["k"] == "h" and e["r"][0] - 1 <= x <= e["r"][2] + 1 and r[1] + 3 < e["r"][1] < r[3] - 3 for e in pg["drawings"]):
        return None
    return round(x)


def _margin_key(d, pg):
    """a long upright rule in the side margin by its place across the page (old Higher Chemistry's marks column: its
    rules start and end a little higher or lower from page to page), else None"""
    r = d["r"]
    if d["k"] == "v" and r[3] - r[1] >= 0.5 * pg["h"] and (r[2] < pg["w"] * BANDS[2] or r[0] > pg["w"] * BANDS[3]):
        return round(r[0]), round(r[2])
    return None


def _in_bands(b, pg):
    top, bottom, left, right = BANDS
    return b[3] < pg["h"] * top or b[1] > pg["h"] * bottom or b[2] < pg["w"] * left or b[0] > pg["w"] * right


def _row_key(row):
    b = lines.box(row)
    return lines.text(row).strip(), round(b[0]), round(b[1])


SEGMENT_GAP = 3.0   # em: a row splits into separate segments at gaps wider than this


def _segments(row):
    """a row split where its words are far apart (text set apart on one baseline is not one phrase)"""
    out, cur, prev = [], [], None
    for w in lines.words(row):
        b = lines.box(w)
        if cur and prev is not None and b[0] - prev > SEGMENT_GAP * w[0]["sz"]:
            out.append(cur); cur = []
        cur.extend(w); prev = b[2]
    if cur:
        out.append(cur)
    return [s for s in out if lines.text(s).strip()]


def _compact(t):
    return re.sub(r"\s+", "", t).lower()


def _titled(seg, is_paper):
    """a run of a scheme's column titles: header words only ("Notes:" heads a Mathematics scheme's notes). They are
    its header where they stand side by side, at a page's top, as a title's second line under them, or anywhere the
    document sets them so elsewhere; a lone one lower down heads a row (old AH Mathematics 2019 Q17 (c)(iii)'s
    "Notes", printed without its colon)"""
    ws = lines.words(seg)
    said = [lines.text(w).lower().strip(".:") for w in ws]
    said = [x for k, x in enumerate(said) if not (x == "for" and k and said[k - 1] == "awarded")]
    return not is_paper and all(x in HEADER_WORDS for x in said) and any(x not in CONNECTIVES for x in said) \
        and not lines.text(ws[-1]).rstrip().endswith(":")


@kept("furniture")
def furniture(src):
    pgs, prof = pages(src), profile(src)
    is_paper = parse_source(src)[2] == "paper"
    words_cache = load_words(src)
    out = {p: {"glyphs": {}, "drawings": {}} for p in range(len(pgs))}
    seen_rows, seen_draw, seen_top, seen_margin, seen_column = Counter(), Counter(), Counter(), Counter(), Counter()
    seen_body = Counter()                                 # (sentences printed in a page's body: content wherever set)
    page_rows, page_segs, known = [], [], set()
    for pno, pg in enumerate(pgs):
        rs = [r for r in lines.rows(pg["glyphs"]) if lines.text(r).strip()]
        page_rows.append(rs)
        segs = []                                         # (each row's segments, whether a run of column titles and
        for r in rs:                                      # whether others stand beside it)
            ss = [(seg, _titled(seg, is_paper)) for seg in _segments(r)]
            beside = sum(1 for _, t in ss if t) >= 2
            segs += [(seg, t, beside) for seg, t in ss]
            known |= {_compact(lines.text(seg)) for seg, t in ss if t and (beside or lines.box(seg)[1] < BANDS[0] * pg["h"])}
        page_segs.append(segs)
        for k in {_row_key(r) for r in rs}:               # whole rows: a segment is repeated furniture only when it is
            seen_rows[k] += 1                             # all of its row (a mark "1" or "Accept:" recurs at one place
                                                          # on many pages and is content)
        for t in {_compact(lines.text(r)) for r in rs if lines.box(r)[1] < BANDS[0] * pg["h"]}:
            seen_top[t] += 1                              # a running heading may sit a line higher or lower
        for t in {_compact(lines.text(r)) for r in rs if not _in_bands(lines.box(r), pg)
                  and len(lines.words(r)) >= SENTENCE}:
            seen_body[t] += 1
        for k in {(round(d["r"][0]), round(d["r"][1]), round(d["r"][2]), round(d["r"][3])) for d in pg["drawings"]}:
            seen_draw[k] += 1
        for k in {_margin_key(d, pg) for d in pg["drawings"] if is_paper} - {None}:
            seen_margin[k] += 1                           # (a question paper's: a scheme's table borders are content)
        for k in {_column_key(d, pg) for d in pg["drawings"] if is_paper} - {None}:
            seen_column[k] += 1
    for pno, pg in enumerate(pgs):
        mark = out[pno]["glyphs"]
        for g in pg["glyphs"]:                            # (Word's object mark printed where an object was: an "OBJ"
            if g["c"] == "\ufffc":                        # box in Higher Chemistry 2024's scheme, Q2(d))
                mark[g["n"]] = "object mark"
        fy = footer_y(words_cache[pno] if pno < len(words_cache) else {"h": pg["h"], "words": []})
        header_rows, later, prev, runs_on, acknowledged = [], [], None, None, False
        for row, titles, beside in page_segs[pno]:
            t, b = lines.text(row).strip(), lines.box(row)
            c, ws = _compact(t), lines.words(row)
            if is_paper and (acknowledged or ACKNOWLEDGED.match(c)) and b[1] < fy:
                acknowledged = True
                for g in row:
                    mark[g["n"]] = "acknowledgements"
                continue
            lone = titles and not beside and b[1] >= BANDS[0] * pg["h"] and c not in known and not (
                prev is not None and prev[0] in ("header", "repeated") and b[1] - prev[2] < 2 * row[0]["sz"])
            reason = None
            if all(BARCODE.search(g["f"]) for g in row if not g["c"].isspace()):
                reason = "barcode"
            elif is_paper and c == "or" and all(g["b"] for g in row if not g["c"].isspace()) and any(
                    0 < lines.box(r)[1] - b[3] < 4 * row[0]["sz"] and QUESTION_START.match(lines.text(r).strip())
                    for r in page_rows[pno]):
                reason = "choice"                         # a bold "OR" between two questions a candidate chooses
                                                          # between (AH Design and Manufacture 2022-2023's Section 1:
                                                          # "attempt EITHER question 1 OR question 2")
            elif b[1] >= fy and FOOTER_RE.match(t):
                reason = "footer"
            elif WORKING_NOTE.search(c):
                reason = "working note"
            elif any(p.search(c) for p in FIXED):
                reason = "fixed phrase"
                runs_on = b[3] if RUNS_ON.search(c) and not t.endswith(".") else None
            elif runs_on is not None and b[1] - runs_on < 2 * row[0]["sz"]:
                reason = "fixed phrase"                   # its next line, to its full stop (old Higher Chemistry's
                runs_on = None if t.endswith(".") else b[3]   # "… INSIDE / the front cover of this answer book.")
            elif is_paper and HEADING_END.match(c):
                reason = "fixed phrase"                   # (a section heading's second line: on a question paper only,
                                                          #  a scheme's "– 0 marks" being content: Higher 2022 P2 Q3)
            elif prev is not None and SECTION.match(prev[1]) and all(g["b"] for g in row if not g["c"].isspace()) \
                    and b[1] - prev[2] < 3 * row[0]["sz"] and not titles:
                reason = "fixed phrase"                   # a section's instructions, bold under its heading ("Write
                c = prev[1]                               # your answers to questions 21 to 30 in the answer book."; a
                                                          # scheme's table titles under "Section 2" are its header's)
            elif c.endswith(("]", ")", ").")) and prev is not None and prev[0] in ("fixed phrase", "footer") \
                    and prev[1][:1] in "[(" and not prev[1].rstrip(".").endswith(("]", ")")) \
                    and b[1] - prev[2] < 2 * row[0]["sz"]:
                reason = "fixed phrase"                   # the second line of a bracketed phrase ("… Page 36)."), its
                                                          # first one the footer's when low on the page ("[END OF …")
            elif seen_rows[_row_key(row)] >= REPEATS and _in_bands(b, pg) and not (len(ws) >= SENTENCE and seen_body[c]):
                reason = "repeated"                       # (never a sentence the document prints lower on a page too: AH
                                                          #  Design and Manufacture's "An answer which falls into these
                                                          #  categories …" heading each band table, a page's first
                                                          #  line on three pages)
            elif b[1] < BANDS[0] * pg["h"] and seen_top[_compact(lines.text(row))] >= REPEATS and len(c) >= 6 \
                    and not (len(ws) >= SENTENCE and seen_body[c]):
                reason = "repeated"                       # a running heading ("2008 Physics − Higher")
            elif titles and not lone and t[:1].isupper():
                reason = "header"                         # a marking table's column titles, repeated per table (a lone
                                                          # "AND" between two answers is no title)
            if reason:
                for g in row:
                    mark[g["n"]] = reason
                if reason in ("header", "repeated"):
                    header_rows.append(row)
                prev = (reason, c, b[3])
                continue
            prev = None
            if titles:
                later.append(row)                         # a title's second line ("mark" under "Max"), if in a header
            sideways = tuple(row[0]["dir"]) != (1.0, 0.0)
            for w in ws:                                  # header and margin words, word by word
                wt, wb = lines.text(w), lines.box(w)
                low = wt.lower().strip(".")
                if (is_paper and low == "marks" and (wb[3] < pg["h"] * HEADER_TOP or wb[0] > pg["w"] * BANDS[3])) or \
                        (wt.isupper() and low in MARGIN_WORDS and (wb[0] > pg["w"] * BANDS[3] or sideways)):
                    for g in w:
                        mark[g["n"]] = "header"
            if not is_paper and any(lines.text(w).lower() == "continued" for w in ws):
                lead = []                                 # "12. (b) continued": the label of a row continued from a page before
                for w in ws:
                    lead.append(w)
                    if lines.text(w).lower() == "continued":
                        break
                    if not LABELISH.match(lines.text(w)):
                        lead = []
                        break
                for w in lead:
                    for g in w:
                        mark[g["n"]] = "continued"
            for w in (ws if is_paper else []):            # totals: "(9)" at the totals column
                m = TOTAL.match(lines.text(w))
                edge = prof["totals"].get(pno % 2)
                if m and edge is not None and abs(lines.box(w)[2] - edge) <= w[0]["sz"]:
                    for g in w:
                        mark[g["n"]] = "total"
        fills = [d["r"] for d in pg["drawings"] if d["fill"]] + [im["r"] for im in pg["pictures"]]
        covers = [(im["r"], im["sq"]) for im in pg["pictures"] if "sq" in im and not im.get("mask")]
        for g in pg["glyphs"]:                        # white text on white paper, and text a picture is painted
            cx, cy = (g["bb"][0] + g["bb"][2]) / 2, (g["bb"][1] + g["bb"][3]) / 2       # over (hidden text left
            if g["col"] == "#ffffff":                                                    # in the file)
                if not any(r[0] <= cx <= r[2] and r[1] <= cy <= r[3] for r in fills):
                    mark[g["n"]] = "hidden"
            elif any(r[0] <= cx <= r[2] and r[1] <= cy <= r[3] and sq > g["sq"] for r, sq in covers):
                mark[g["n"]] = "hidden"
        if is_paper and DRAWN:                            # text in a face the site has nothing like (a logo's script,
            for g in pg["glyphs"]:                        # a mock page's Myriad): drawn as its figure's (figures.py)
                if g["n"] not in mark and not g["c"].isspace() and family(g["f"]) not in KNOWN:
                    mark[g["n"]] = "drawn text"
        heads = {id(r) for r in header_rows}
        bands = _header_bands(header_rows, [d["r"] for d in pg["drawings"] if d["fill"] and d["fill"] != "#ffffff"],
                              [lines.box(r) for r in page_rows[pno] if id(r) not in heads],
                              [d["r"] for d in pg["drawings"]
                               if d["r"][3] - d["r"][1] <= 1.5 and d["r"][2] - d["r"][0] >= 20])
        for row in later:
            b = lines.box(row)
            if any(y0 <= b[1] and b[3] <= y1 for y0, y1 in bands):
                for g in row:
                    mark[g["n"]] = "header"
        for i, d in enumerate(pg["drawings"]):
            if any(y0 <= d["r"][1] and d["r"][3] <= y1 for y0, y1 in bands):
                out[pno]["drawings"][i] = "header"          # the header's shading and rules
                continue
            if seen_draw[(round(d["r"][0]), round(d["r"][1]), round(d["r"][2]), round(d["r"][3]))] >= REPEATS and _in_bands(d["r"], pg):
                out[pno]["drawings"][i] = "repeated"
            elif is_paper and seen_margin[_margin_key(d, pg)] >= REPEATS and _margin_key(d, pg) is not None:
                out[pno]["drawings"][i] = "repeated"      # a margin column's rule, run lower on a page whose marks do
            elif is_paper and d["k"] == "v" and (d["r"][3] - d["r"][1] >= 0.5 * pg["h"] or seen_column[_column_key(d, pg)] >= REPEATS) \
                    and pg["w"] / 3 <= (d["r"][0] + d["r"][2]) / 2 <= 2 * pg["w"] / 3:
                out[pno]["drawings"][i] = "column rule"   # the rule between a page's two columns (old 2013 P1 Q20's
                                                          # region, the page's width, held it), however short where it
                                                          # stands where other pages' do (old Higher Chemistry's bands)
        ends = [d["r"] for i, d in enumerate(pg["drawings"]) if out[pno]["drawings"].get(i) == "column rule"]
        for i, d in enumerate(pg["drawings"]):            # and the rule across the page its band ends on
            r = d["r"]
            if ends and i not in out[pno]["drawings"] and d["k"] == "h" and r[2] - r[0] >= 0.6 * pg["w"] \
                    and any(r[0] < e[0] < r[2] and min(abs(r[1] - e[1]), abs(r[1] - e[3])) < 3 for e in ends):
                out[pno]["drawings"][i] = "column rule"
        margin = [(d["r"][0] + d["r"][2]) / 2 for i, d in enumerate(pg["drawings"])
                  if out[pno]["drawings"].get(i) == "repeated" and _margin_key(d, pg) is not None]
        for i, d in enumerate(pg["drawings"]):            # the margin column's boxes: a short rule from one of its rules
            r = d["r"]                                    # to another (old Higher Chemistry's line under each mark)
            if margin and i not in out[pno]["drawings"] and d["k"] == "h" and r[2] - r[0] < 0.1 * pg["w"] \
                    and any(abs(r[0] - x) < 1.5 for x in margin) and any(abs(r[2] - x) < 1.5 for x in margin):
                out[pno]["drawings"][i] = "margin"
        _rule_pieces(pg, out[pno]["drawings"])
    return out


def _rule_pieces(pg, marks):
    """repeated pieces of a rule that runs on past them are the rule's, not furniture: an old scheme draws its column
    rules a line at a time, the same pieces at the same places page after page, some in the side margin's band (a
    rule's own pieces, end to end, and on along them while they are repeated; never in the top or bottom band, where
    a page's header and footer are: the rules framing a scheme's repeated header)"""
    drawings, top, bottom = pg["drawings"], BANDS[0] * pg["h"], BANDS[1] * pg["h"]
    by_line = defaultdict(list)                          # (kind, its line's position to a point) -> [(start, end, i)]
    for i, d in enumerate(drawings):
        if d["k"] in ("h", "v"):
            r = d["r"]
            at, s0, s1 = ((r[1] + r[3]) / 2, r[0], r[2]) if d["k"] == "h" else ((r[0] + r[2]) / 2, r[1], r[3])
            by_line[(d["k"], round(at))].append((s0, s1, i))
    todo = [i for i, why in marks.items() if why == "repeated" and drawings[i]["k"] in ("h", "v")
            and drawings[i]["r"][3] >= top and drawings[i]["r"][1] <= bottom]
    while todo:
        kept = []
        for i in todo:
            d = drawings[i]
            r = d["r"]
            at, s0, s1 = ((r[1] + r[3]) / 2, r[0], r[2]) if d["k"] == "h" else ((r[0] + r[2]) / 2, r[1], r[3])
            near = [e for k in (round(at) - 1, round(at), round(at) + 1) for e in by_line[(d["k"], k)]]
            if any(j != i and j not in marks and (abs(a - s1) <= JOIN or abs(b - s0) <= JOIN) for a, b, j in near):
                del marks[i]
            else:
                kept.append(i)
        if len(kept) == len(todo):
            break
        todo = kept


def _header_bands(rows, shades=(), texts=(), rules=(), join=20.0, below=8.0, above=4.0, frame=1.0):
    """the vertical bands of the page's header rows, clustered (rows within `join` pt are one header), each grown to
    the shading its titles are set on (a marking table's grey cells, ending within `join` of them), then to empty
    shading adjoining it and ending within `join` of it (no text of `texts` on it: the cell under old AH Chemistry's
    titles, shaded apart; N5 Graphic Communication 2018's header cells round two lines of titles), and to the
    horizontal rules just over and under it (`rules` at one height spanning half its titles' width or more, within
    `join`: old AH Chemistry 2012's header cells and old AH Physics', unshaded, twice the titles' height), so that the
    rules framing it lie within it"""
    bands = []
    for b in sorted((lines.box(r) for r in rows), key=lambda b: b[1]):     # (top down)
        if bands and b[1] - bands[-1][1] <= join:
            bands[-1][1] = max(bands[-1][1], b[3])
            bands[-1][2].append(b)
        else:
            bands.append([b[1], b[3], [b]])
    out = []
    for y0, y1, boxes in bands:
        lo, hi = y0 - above, y1 + below
        for s in shades:
            if s[1] >= y0 - join and s[3] <= y1 + join and any(centre_in(b, s) for b in boxes):
                lo, hi = min(lo, s[1] - frame), max(hi, s[3] + frame)
        left, right = min(b[0] for b in boxes), max(b[2] for b in boxes)
        span = right - left
        across = lambda y: sum(r[2] - r[0] for r in rules if abs(r[1] - y) < 0.5) >= span / 2   # (the table's rule,
        top = max((r[1] for r in rules if y0 - join <= r[3] <= y0 and across(r[1])), default=None)   # never a
        under = min((r for r in rules if y1 <= r[1] <= y1 + join and across(r[1])),     # fraction's bar; the nearest
                    key=lambda r: r[1], default=None)                                    # to the titles: its own)
        if top is not None:
            lo = min(lo, top - frame)
        if under is not None:                         # (to its top edge: the rule under a header is its first
            hi = max(hi, under[1] + RULE_EDGE)        #  row's top border too, revised Higher Chemistry 2012's)
        reach = hi + join
        for s in sorted(shades, key=lambda s: s[1]):
            if lo - join <= s[1] <= hi < s[3] <= reach and min(s[2] - s[0], s[3] - s[1]) > 2 * frame \
                    and s[0] < right and s[2] > left and not any(centre_in(t, s) for t in texts):
                                                  # (a cell's shading under the titles, not a rule drawn filled)
                lo, hi = min(lo, s[1] - frame), s[3] + frame
        out.append((lo, hi))
    return out


@kept("totals")
def totals(src):
    """{page: [(value, box)]} of the question totals (kept: it reads every page)"""
    out = defaultdict(list)
    for pno, pg in enumerate(pages(src)):
        f = furniture(src)[pno]["glyphs"]
        by_n = {g["n"]: g for g in pg["glyphs"]}
        tot = [by_n[n] for n, r in f.items() if r == "total"]
        for row in lines.rows(tot):
            for w in lines.words(row):
                m = TOTAL.match(lines.text(w))
                if m:
                    out[pno].append((int(m.group(1)), lines.box(w)))
    return out
