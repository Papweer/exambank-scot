# Structure

Structure turns one question's printed regions into structure objects. Every glyph, drawing and picture in the
question's regions is claimed by one object, for one reason, in a fixed order: furniture, slots, tables, formulas,
underlines, answer space, text, figures. Each object keeps its printed box. Structure runs once per question side and
ends where assembly places the objects in frames ([5_assembly.md](5_assembly.md)). The code is in
`pipeline/structure/`.

Contents:

- [Inputs and outputs](#inputs-and-outputs)
- [Files](#files)
- [The claim order](#the-claim-order)
- [The ledger](#the-ledger)
- [Membership](#membership)
- [Merged parts](#merged-parts)
- [Slots](#slots)
- [Tables](#tables)
- [Formulas](#formulas)
- [Underlines](#underlines)
- [Answer space and working notes](#answer-space-and-working-notes)
- [Text: lines and sections](#text-lines-and-sections)
- [Runs](#runs)
- [Figures](#figures)
- [Objects in cells, and a scheme's own rules](#objects-in-cells-and-a-schemes-own-rules)
- [Option letters](#option-letters)
- [Seeing what it decided](#seeing-what-it-decided)
- [Tests](#tests)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

## Inputs and outputs

A question has two **sides**: its paper and its marking scheme. Each side is a list of **pieces**, and each piece is
a list of **regions** (a page and a rectangle on it). On the paper, the pieces are the stem (where it prints
something) and each part with regions, keyed by label (`stem`, `a`, `a.i`); a question without parts is one piece,
`stem`. On the scheme, there is a piece per marking row, keyed by its part, or `q` for a question marked whole. The
scheme's header row (its column titles) is one more region, `head`. The **items** are what the page model holds:
glyphs, drawings and pictures.

| Reads | From |
|---|---|
| The question's spec: pieces, scheme pieces, the header region, the number's box, each label's box and part, the parts' marks | `index/spec.ts` `questionSpec`, over the committed index file ([2_index.md](2_index.md)) |
| Page models: glyphs, drawings, pictures, paint-outs, lines and their script levels, chunks | `pdf/page.ts`, `text/` ([1_reading.md](1_reading.md)) |
| Rule lines: each page's horizontal and vertical rule pieces, their chains end to end, their levels | `pdf/rulelines.ts` `buildRules`, made once per page on first use (`pg.rules()`; `ctx.ruled(doc, page)`) ([1_reading.md](1_reading.md)) |
| Document measures: the furniture layer, the text profile (body size, leading, scripts, word space, the text column's right edge per page parity, kerning counts), the profile (body face family, code faces) | `measures/` ([1_reading.md](1_reading.md)) |
| `course.json`: `answer_space` (`"ruled"`), `options` (the multiple-choice letters), `formulas` (`false`: no formula step), `unknown_faces` (`"drawn"`), `code_faces` | `core/course.ts` |
| The site's layout model (line steps, first baselines, text widths) and sqa-font's metrics | `core/site.ts`, over `site/js/core/layout.js` ([../site/rendering.md](../site/rendering.md)) |

The output is a `Side` for each side (`structure/region.ts`):

| Field | What it holds |
|---|---|
| `side`, `doc`, `pages` | `paper` or `ms`, its document, the pages its regions are on |
| `pieces` | The pieces after merging ([Merged parts](#merged-parts)); on a scheme, the header region last, as a piece keyed `head` |
| `same` | Each merged part's key → the key of the piece that holds it |
| `claims` | The ledger ([The ledger](#the-ledger)) |
| `members` | Each item's piece, page by page ([Membership](#membership)) |
| `slots` | The number, label and marks slots, each with its object id |
| `objects` | Tables, frames (a scheme's own rules), answer spaces, working notes, texts, figures and line shapes, in page coordinates |
| `regionOf` | Object id → the index of its region in its piece |
| `underlines`, `notes`, `drawnText` | Per page: each underline rule → the glyphs it underlines; the working notes' glyphs; the glyphs of drawn text |
| `right` | The text column's right edge per page parity (the text profile's) |
| `formulas` | The side's formulas, in reading order ([4_formulas.md](4_formulas.md)) |
| `next` | The next object id |

`claimedSides(ctx)` yields the paper side, then the scheme side where the question has scheme pieces or a header.
Each side is a node of the question's context (`side:paper`, `side:ms`), made once and shared by the `claims` stage,
assembly and the checks ([run_and_tools.md](run_and_tools.md#the-question-context)).

## Files

| File | What it does |
|---|---|
| `region.ts` | `claimSide` (one side's claims, in order), `claimRegion`; the steps in `steps.ts`; `style.ts`: `styleOf` (a document's text style), `textContext` (what the text steps need of a document) |
| `claims.ts` | The ledger: `Claims`, `ItemKind`, `Why`, the owners `NOBODY`, `PAGE`, `PENDING` |
| `regions.ts` | `membership`: each item's piece, one winner per item |
| `shared.ts` | `sharedGroups` (parts whose printed content crosses their border) and `mergePieces` |
| `slots.ts` | `slots`: the number, labels and marks where printed |
| `tables.ts` | `grids`: ruled tables with their cells, spans and rules; a scheme's frame |
| `decorations.ts` | `underlines` |
| `answers.ts` | `runs`: ruled answer lines and empty answer boxes; `clearRun` (the index's boundary pass uses it) |
| `sections.ts` | `lineRecords`, `buildSections`, `workingApart`: text objects with their paragraphs and breaks |
| `runs.ts` | `runs`: a chunk's glyphs as styled runs; `track`, `kerning`, `paraKern`, `docKern`, `asPrinted` |
| `figures.ts` | `figures`, `clusters`, `prose`: figures and their labels |
| `options.ts` | `optionLetter`, `chooseLetters`: which lone letters are a multiple-choice question's options |

## The claim order

`claimSide(ctx, side)` does, for one side:

1. **Furniture.** `new Claims(pages, furniture)` copies the document's furniture layer in: owner `PAGE`, reason
   `FURNITURE`, every glyph and drawing the furniture marks, except working notes (the answer space step claims them).
2. **Merged parts.** `sharedGroups` finds parts whose printed content crosses their border, and `mergePieces` makes
   each group one piece.
3. **Membership.** Each item gets its piece.
4. **Slots.** The number, labels and marks are claimed `SLOT`, each its own object. Where a marks slot's glyphs are
   furniture totals (a question without parts prints only its total, and an alternative marked whole its own, as the
   facts read them: old Higher Biology's Section C essays), they are given to the slot, and so are a slot's glyphs in
   a face drawn as a figure's (`DRAWN_TEXT`: old Higher Geography's Helvetica "Question 2" and marks). A heading's
   title in such a face, the drawn text on its number's line after it (old Higher Geography's "Question 3:  Population
   Geography"), is given to nobody and read as text beside its number (`headingTitle`), as the newer papers' headings
   are: a heading is no figure (it had been drawn as one, the number in it as well as in its slot: the maintainer's
   review, 2026-10-29). A paper's number slot's text is its words a space apart (a heading's "Question 1": the PDF
   prints the gap, no space character). A marks slot takes the part
   it is printed in (or the marked part above or under it); in a question whose printed parts are marked together
   (none marked: the facts' "q", Higher Geography's "(a) …, and (b) …"), the question's, part "q".
5. **Outside.** Every item no piece holds is claimed `PAGE` / `OUTSIDE`: another question's, or nobody's.

Then `claimRegion` runs for each piece's regions, in order:

| Step | Function | What it claims | Reason |
|---|---|---|---|
| 1 | `claimTables` | Table rules; on a scheme, its own frame's rules and junctions | `TABLE`, `FRAME` |
| 2 | `claimFormulas` | Each formula's glyphs, drawings and the spaces inside it, for the text that will hold it | `FORMULA` (owner `PENDING`) |
| 3 | `claimUnderlines` | Underline rules, for the text that will hold their glyphs | `UNDERLINE` (owner `PENDING`) |
| 4 | `claimAnswers` | Answer lines and boxes (ruled courses); working notes | `ANSWER`, `NOTE` |
| 5 | `claimTexts` | The glyphs nobody owns, as text sections; each takes its underlines and formulas | `TEXT` |
| 6 | `claimFigures` | The drawings and pictures nobody owns, clustered, with their labels | `FIGURE`, `IMAGE` |
| | `serifLabels` | Nothing: a diagram's text printed in a serif face (Times, an old paper's Imprint) set in sqa-serif: a figure's labels but a long one (five words or more) or a piece of prose on its line beside it, and a text no figure took within 12 pt of one whose lines are three words or fewer (a graph's stacked axis title, its column of values); a run of signs alone (no letter or digit) keeps the house face's traced signs (Higher Mathematics 2015 MS's ×). The prose stays the house face (the maintainer, 2026-11-05) | |
| 7 | `placeInCells` | Nothing: each table cell takes the objects inside it | |
| 8 | `schemeRules` | Nothing: on a scheme, the frame's rules no table draws become line shapes | |

Each step reads all of its region's items for context (the words in a table, the texts round a figure), but claims
only items nobody owns. A region's items are those whose centre lies in it, or within `EDGE` (1.5 pt) of it and in
no other piece's region (`ours` in `region.ts`), so a rule on the border of two rows is read by both rows. An item is
owned by the first step, in the first region, that claims it; membership decides which items are the question's at
all (the rest are claimed `OUTSIDE` first) and which piece a slot stands in.

Object ids are dense integers per question: the paper's from 1, the scheme's after them. They are the ledger's owners
and the keys the writer looks objects up by. They are not the export's ids, which the writer gives in reading order
([5_assembly.md](5_assembly.md#ids-and-the-question-file)).

## The ledger

`claims.ts` keeps, for each page of a side, an owner and a reason per glyph, drawing and picture (`ItemKind` `GLYPH`
0, `DRAWING` 1, `PICTURE` 2).

| Owner | Meaning |
|---|---|
| an object id (≥ 0) | The object that holds the item |
| `NOBODY` (−1) | Not claimed yet; at the end, lost (the coverage check's `lost`) |
| `PAGE` (−2) | Furniture, or outside the question's pieces |
| `PENDING` (−3) | Claimed for an object a later step makes (a formula's glyphs, an underline), handed to it by `give` |

| Reason (`Why`) | Claimed by |
|---|---|
| `FURNITURE` 1 | The furniture layer: headers, footers, repeated rules, a scheme's column titles, drawn text ([1_reading.md](1_reading.md)) |
| `SLOT` 2 | The number, a label, a mark |
| `OUTSIDE` 3 | In no piece of this question |
| `TABLE` 4, `FRAME` 5 | A table's rules; a scheme table's own frame and junctions |
| `FORMULA` 6 | A formula's glyphs and drawings |
| `UNDERLINE` 7 | An underline rule |
| `RING` 8 | A circled number's ring, claimed with its glyph |
| `ANSWER` 9, `NOTE` 10 | Answer lines and boxes; "Space for working and answer" |
| `TEXT` 11 | Text |
| `FIGURE` 12, `IMAGE` 15 | A figure's drawings; its pictures |

- **One owner.** `claim(kind, page, id, owner, why)` refuses an item that is already owned and records the conflict
  (`conflicts`), unless the owner is the same. Each conflict is a bug in the order of the steps or in what a step
  accepts. The coverage check counts them as `doubled` ([6_checks.md](6_checks.md)).
- **Linked items.** Claiming a glyph claims, with the same owner, its ring drawing (reason `RING`), the drawings an
  outline character was read from, and the picture a bitmap character was read from. `give(kind, page, id, from, to,
  why?)` hands a claimed item on, with its linked items. `claimAll` claims a list.
- **Drawn by two.** An item a second object draws too (a border two rows' tables share, a scheme column rule two rows'
  frames each draw for their own length, a figure member another figure owns) is recorded in `alsoDrawn`, not claimed
  twice.
- **Pictures** have no furniture layer: the constructor copies glyph and drawing furniture only.

## Membership

`membership(pages, pieces)` (`regions.ts`) gives every item on a side's pages one piece, or none.

- A glyph, drawing or picture goes by the centre of its box, cut to the page. An item wholly off the page belongs to
  no piece (a hairline under a page's foot).
- A centre inside one piece's region is that piece's. A centre inside two (regions printed into each other) is the
  earlier piece's, in the question's order.
- A centre outside every region but within `EDGE` (1.5 pt) of one goes to the nearest region, ties to the earlier
  piece, unless it lies in another question's region (the spec's `others`: the index's regions abut, so an item just
  past a question's foot is the next question's, AH Mathematics 2026 P1 Q3's radical bar over its number). Further
  out it is no piece's, and step 5 of `claimSide` claims it `OUTSIDE`.
- A drawing or picture larger than its region (graph paper into the margin, a page-sized picture) goes by its centre
  like any other.

## Merged parts

Two consecutive pieces of one side become one when printed content crosses their border, so nothing printed is cut
between two parts (`shared.ts`). The header row never merges.

- **A border** is where one piece's region ends within `MEET` (2 pt) of the next piece's region's top on the same page,
  the two overlapping across by more than `SHARE` (6 pt).
- **Crossed by a drawing or picture:** a drawing of kind shape (not a horizontal or vertical rule: a column rule runs
  through both rows of a table and is drawn by both), not furniture, or a picture (by the box its clip shows),
  reaching `SHARE` (6 pt) above and below the border, within the border's span. On a paper a figure's upright counts
  too (`figureUpright`): at least `FIGURE_TALL` (4 em) long, its ends not both on level rules (a table's or a box's
  sides, which stop at their rules), crossing by `CROSSED` (1 pt) either way: a graph's axis drawn past the border
  into the next part's region, the old Higher Mathematics figures split across (a) and (b), their labels left behind
  in the next part (old 2009 Q21's "R(8, −2)", under an axis 2 pt past the border).
- **Crossed by a table cell:** two upright rule chains through the border by `SHARE` either way (a scheme draws its
  column rules row by row, so a chain, not a drawing), at least `COLUMN_MIN` (8 pt) apart; row rules within `ON`
  (3 pt) of the border covering less than half the gap between them; and text in that column on both sides that is
  more than a label, a number or a mark (`LABEL`). Rows ending in a double rule 4 pt apart (Higher CS 2015) are
  ruled: `ON` takes the nearer rule as the border's.
- **Groups.** Pieces linked this way chain into one group. `mergePieces` makes the group one piece under its first
  piece's key, its regions the pieces' in order (regions that meet on a page joined into one), its labels all of
  theirs. `same` maps every other key to the first.
- **Slots keep their parts.** Slots are read with membership over the pieces as printed, so each label and mark
  keeps the part it was printed for.

Merges are rare: almost all are rows of the old and Revised chemistry and physics schemes, where one cell answers
(i) and (ii) together. Assembly writes the other parts as `{"same": first}`
([5_assembly.md](5_assembly.md#merged-frames)).

## Slots

Slots are where the site puts a question's chrome: its number, its part labels and its marks. A built paper
renumbers and relabels them, and practice reads the marks from them. `slots(ctx, side, members, pieces)` finds the
printed ones, and `claimSide` claims them before anything else, so the pieces' text never holds them.

**On the paper:**

- **The number:** the glyphs whose centres lie in the index's number box grown by `PAD` (0.5 pt), left to right.
- **Labels:** the glyphs in each label's index box. A label printed for several levels ("(b)(i)" over row b.i) is
  split into each level's label on its own glyphs (`labelParts`); a stop after a label is the text's, drawn as printed
  ("10(a).", "21(b)(i)."). A single
  level's label printed on a deeper part's
  row is that level's: "(iii)" on (iii)(A)'s row is (iii)'s (N5 CS 2016 Q19).
- **Marks** (none for multiple choice): `index/marks.ts` `paperMarks`, read piece by piece with the index's marks
  column, so the facts and the slots use one rule; a question without parts also reads its totals. A digit printed at
  less than `SCRIPT_MAX` (0.8) of the body size is a script, never a mark ("A₂"). Each mark then goes to the part it
  marks:
  - in a piece whose part is marked: that part;
  - in a part under a marked part (a part marked whole): that marked ancestor;
  - otherwise (a mark on a parent's line): the first marked part under it with no mark of its own;
  - in the stem: the next part starting within a body size under it, where that part (or its first marked part)
    has none of its own; else the question's (`part: null`).
  - A mark printed by steps ("2,2"), or one of several for one part, keeps its numbers as `steps`.

**On the scheme:**

- **The number:** on each row region's first line of content (words whose middles lie within `LINE`, half the body
  size, of the top word's), or else its first line at its left (of the topmost word starting within `LINE` of the page's
  "Question" header's start or before it, or with no header of the region's leftmost word): what stands
  higher out to the right is no line of the row's, a formula's limits or vector arrows, a mark set high, a header's second line, a direction over the
  table: AH Mathematics 2018 Q12, Higher Art and Design 2019 Q1), the leftmost word, when it is the question's number
  ("3", "3.", "3,", "3:"), or "Question" and the number after it, or the two joined (AH History's "Question 6"
  headings, old Higher Geography's "Question 6:", "Question79" in 2016: one slot, its form "Question #" in the export,
  so a built paper's marking instructions show its own number). A scheme's number may sit lower than its row's first
  line (N5 CS 2017's bold "1."). Each page's reprint of the number is a slot too. A number printed joined to the label
  after it, in the label's word ("10(a).", "21(b)(i).", old Biology's "1A"), is the number's slot and the label's: the
  number's form "#", shown as printed with no stop before the label. Further down a top-level row, a line opening with
  the question's number and then the row's own label, at its left, apart or joined ("5(b)", old 2012 P2 Q5), is a
  heading of it: number and label slots (a marking block's "22 (c)" under the restatement that opens its row, old Higher
  Mathematics 2010-12: shown "(c)", as the row's other blocks are; the site shows the number in the first piece only).
  Not slots: a numbered list's "4. (a)" (N5 Mathematics' commonly observed responses), a reference to a part ("consistent
  with 3(a)(i)"), a candidate's own "22a" in a worked response. A heading on a row's first line coding paper and
  question, the question's two digits (old Higher Mathematics 2007-09's "1.06", at the line's left, 2009's at its
  right; the paper's number its own), is the number slot, its form "1.##", the site padding the number to two digits.
- **Labels:** as on the paper. On a row's first line, the words right after the number that repeat the row's
  ancestors' letters, in order (old schemes' "6 c iii"), are those ancestors' labels too, drawn in the house form as a
  modern scheme's repeated "(b)" is (they were bare letters beside "(iii)": 269 in 131 old questions).
- **Marks:** `index/marks.ts` `schemeMarks` per row, from the scheme's Max mark column (read once per document,
  `maxColumns`). A whole-question row that restates its parts with their marks (old AH Mathematics 2013's "(a)
  |z + i| = 1   2") gives each mark the label at the start of its line.

## Tables

`grids(pg, rect, take, inRegion, words, scheme)` (`tables.ts`) finds a region's ruled tables, with their cells, spans
and the rules they draw. `claimTables` (`steps.ts`) calls it and claims the result. One horizontal rule no upright
reaches is no table: a fraction's bar over its denominator's moduli, the uprights stopping short of it.

**Candidate rules** are horizontal and vertical drawings that:

- `take` accepts: in the region (or, on a scheme, an upright running through it: below), neither furniture nor
  outside, and nobody's but a table's or a frame's;
- are solid (not dashed), not pale (`core/colours.ts` `pale`: white or light grey, every channel `LIGHT` 0xA0 or
  more, or a colour, channels more than `HUE` 0x50 apart; a filled box judged by its fill where it has no stroke);
- are at least `MIN_RULE` (2 pt) long (thin already: a drawing is level or upright only when thinner than `RULE`, 2.5
  pt, by its geometry; a thick stroke's width is not tested, so Higher CS 2024 Q10's thick rules are a table's).

They are taken along the page's rule chains, a chain split where its pieces leave a gap of more than `TOUCH` (1.6 pt).

**Rules past the region.** An upright running more than `PAST` (11 pt, a line) past the region's top or bottom is cut
at that edge. On a scheme, the edge also joins every upright that reaches it or ends within `NEAR` (6 pt) inside it,
as a border that draws nothing: a row whose borders are the next row's (or the header's) is still one table, and those
uprights are the scheme frame's. On a scheme, a level rule running past the region's left or right edge (more than
`TOUCH`) is cut at it: the borders of a column left out, its region ending at the column's rule
([2_index.md](2_index.md#a-schemes-columns)); else they would run on past the last upright and the table be taken for
a diagram's lines (`BEYOND`).

**Groups.** Rules that meet (a horizontal and an upright crossing or touching within `TOUCH`, two collinear rules
continuing each other) are one group, found by a sweep over the horizontals sorted by height.

**Not tables.** An arrowhead is a filled shape (not white) under `HEAD` (8 pt) each way, made of two or three lines. A
rule piece with a head pointing away at each end (within `AT_HEAD`, 1.5 pt) is a dimension line, and uprights alone
with heads between them are its extension lines: a group holding either is dropped. White heads do not count, so a
UML diagram's boxes are still a table (AH CS 2023 Q4).

**The grid** (`grid`), for each group:

- An upright ending, or a sliver of rule lying, within a thick horizontal rule's band (half its width and `WIDE`),
  further from its middle than the edges' clustering (1 pt) joins, is on that middle: Word draws a 2 pt border as filled boxes and makes that
  row's border band as tall, so every column's uprights end at its near or far edge (Higher CS 2026 Q7's scheme). A
  thin rule's ends cluster with it as they are.
- Uprights end to end at one x are one rule, unless a row rule passes through where they meet or they meet on the
  grid's top or bottom border. An upright shorter than `STUB` (25%) of the longest is a neighbouring row's stub and is
  left out, unless a level rule meets it at each end (more than `2 × TOUCH` apart): a row's whole side, however short
  (old Higher Biology 2007 MS Q5's 12.6 pt "Box 1 | Box 2" headings over 76 pt cells).
- A level rule at an underline's depth (`UNDER`) under one line of words, its ends within half an em of theirs and
  not both on uprights, is the words' underline and no rule of the grid (Higher CS 2015 MS Q14's "Reference Language",
  underlined from its column's rule, was its cell's foot drawn across the column); a row rule under a line filling its
  cell ends on the column's rules.
- A level rule from an upright to a free end inside a cell, `FREE` (3 pt) or more from any upright, a glyph beside that
  end standing across its level (within an em), is no cell side (`hangs`): a fraction's bar against its cell's side, on
  the axis of the "=" or "×" before it (old AH Physics 2011 MS Q8's sin θ, 2013 Q5's, 2022 Q14 (d)(ii)'s 0.90×10³/d),
  stays a drawing; a row's rule lies between lines. (A free end alone took 1,037 questions' tables, most of them maths
  schemes' rules ending inside a cell.)
- On what is a table without it (never a circuit's wires, cut at its components' white boxes), a rule's piece a white
  cover painted after it spans across, its stroke and all (`paintOuts`, `cover`; 0.3 pt of a rule past the cover's edge
  still prints: old Higher Biology 2008 Q20's header cell), is cut where the cover hides it,
  so its rule is drawn only where it shows, the uprights then stopping short as below (old AH Chemistry 2014 MS Q10's
  column rules behind its reactions, painted out in print). What is left that the grid's edges do not draw, too short
  to make a row (that scheme's 16 pt above its cover), is drawn as line shapes of the frame (`Grid.stubs`, `coverStubs`):
  as a row it was too short for the diagram's labels, and split the diagrams from their cell.
- Column edges are the uprights' x, clustered within 1 pt, each the cluster's median by length (`placesOf`: Word's
  rows drift by a rule's width, and the rows printed longest say where the column is); row edges are the horizontals' y and the uprights' ends,
  clustered, within the uprights' extent.
- An inner edge counts where more than `EDGE` (5%) of it is drawn. An inner row edge also counts where an inner
  upright stops short: where a line printed across its column runs on past its end (a glyph over it, or two either
  side of it within `ACROSS`, half a glyph's height), or where it stops `ONE_LINE` (20 pt) or more short (a figure
  under it). Its rule is then drawn in its own rows only (AH CS schemes' code).
- No table: rules running `BEYOND` (3 pt) past the grid (a diagram's lines); more than `GRAPH` (14) edges either way
  with fewer words inside than a quarter of its cells (a graph's grid); one column narrower than `NARROW` (20 pt), bars
  round a character; no horizontal and less than `ONE_LINE` tall, a line's bars; fewer than two cells holding text,
  boxes in a diagram.
- Cells: a cell's side divides only where `DIVIDES` (50%) of it is drawn, so spanning cells (`rs`, `cs`) come from
  undrawn sides. A row joins the cell above only where it is ruled the same at the cell's sides.
- `rules`: per edge, the runs of cells whose side is drawn, `{h: [[edge, c0, c1]], v: [[edge, r0, r1]]}`; `stroke`,
  the median width of its rules. A side's width is the widest the pieces covering `DIVIDES` of it give (a 2 pt border
  printed over the thin grid round the cells to fill), a run is broken where that changes by more than `WIDE`
  (0.25 pt), and a run more than `WIDE` from `stroke` carries its own width, `[edge, c0, c1, width]`; `drawings`, its
  rule pieces on its edges and within its extent (an upright's piece below its last row is the scheme frame's, not the
  grid's).

**A scheme's frame** (`frameOf`, scheme side only): its borders are the horizontals across `BORDER` (90%) of the
uprights' span, and the joints where three or more uprights end across 90% of it; its uprights are those at an x
reaching two borders or more, each piece of the column reaching one itself: a modulus bar, a graph's grid line, a bond or
a nature table's upright in line with a column's rule reaches none, and stays its formula's or figure's (;
traced as `tables.unreached`). A group holding both the frame and rules drawn inside one of its cells is split in two,
where the frame alone still makes a grid. A grid made only of the frame's rules is marked `frame`. `grids(…).frame`
lists the frame's rules, the uprights reaching the region's edges, and the junctions (drawings at most `JUNCTION`,
1 pt, wide and too short for a rule, touching two of the region's rules): the scheme's to draw, never a figure's.

**Claiming** (`claimTables`):

- The words `grids` reads are the region's unclaimed glyphs and, on a scheme, its slots too: a scheme's number,
  labels and marks stand in its table's cells.
- On a scheme, an upright running down `THROUGH` (half) of the region's height or more (and at least `PAST`), its
  centre in another region, is taken too: a column's rule drawn down the page through several rows is each row's
  (old AH Mathematics 2012's scheme rules). A graph's axis reaching just over the border is not.
- Each grid is a `table` object, its rules claimed `TABLE` (`FRAME` for a grid marked `frame`). A rule another table
  already owns (a border two rows share) is recorded in `alsoDrawn`, so both draw it.
- The frame's rules nobody owns make a `frame` object (`FRAME`). Those another row's frame already holds are
  `alsoDrawn`: each row draws its own length of them.

## Formulas

`claimFormulas` runs `maths/formulas.ts` `readFormulas` over the region's unclaimed glyphs and drawings. A course
whose `course.json` says `"formulas": false` skips the step. For each formula it prints the LaTeX and the places
MathJax must set its glyphs at (`maths/latex.ts` `print`), makes its run `{tex, _f, _ph}` (`size` where the formula's
differs from the text's by more than `SIZE_TOL`, 0.05 pt; `eq: 1` on a scheme) and settles its own settings
(`maths/run.ts` `settle`). Its glyphs, its drawings and the space glyphs inside its extent (its typed spaces, no
text's) are claimed `PENDING` / `FORMULA`. The text that takes the formula's run in the text step is given them.
Formulas are [4_formulas.md](4_formulas.md)'s.

## Underlines

`underlines(pg, glyphs, rules, drawings)` (`decorations.ts`). A horizontal, solid drawing nobody owns, at least
`UNDER_MIN` (2 pt) long, underlines the horizontal glyphs whose centres lie over it (within 0.5 pt) with their
baseline 0.3 pt to 0.35 em above it (`UNDER`), when:

- no glyph over it stands on it, its baseline less than 0.3 pt above the rule: that is a drawing's line under its
  words, drawn as printed (Higher Philosophy 2021 Q4's "1 + 2", its "+" set larger and 1.1 pt lower than the digits,
  0.1 pt over the line: the digits alone underlined left the line broken under it);
- it is in the ink of the text it runs under, or black: an examiner's red rule under black working keeps its own colour
  as a shape;
- it runs no more than half an em past the glyphs standing over it (within an em above it): a wire under a label is
  no underline;
- its whole rule runs no further past them either (`pg.rules()`'s chain: a table's rule drawn cell by cell, a line
  reaching into its first cell, is no underline);
- nothing beside either end stands across it under the text it spans: that is a fraction's rule, the "=" of a fraction
  set in text (Higher Biology 2020 Q20's Rf). Depth tells them apart less well than it seems: words really underlined
  lie as deep as 0.28 em (Higher Computing Science 2018's keys);
- no line of its own stands right under it as a denominator does (`setFraction`: its ink within `DEN_GAP`, 0.5 em,
  centred on the rule within `CENTRED`, 0.25 em, narrower, nothing else on its line) while the rule runs past the words
  over it at both ends by more than `EXACT` (0.03 em: an underline spans its words' boxes): that is a fraction's rule set
  in text, left a drawing with its words as printed (N5 Chemistry 2018 Q6's relative atomic mass over 100, underlined
  word by word before; a census of all 69 courses found it there and in revised Higher Physics 2014 Q30, whose
  circuits' rules changed nothing drawn);
- no other drawing nobody owns has its line within `JOIN` (0.75 pt) of either end, and neither end lies in an
  arrowhead (a filled shape under `HEAD`): those are wires, arrows' shafts, graph lines and leaders (Higher GC 2021
  Q2's "2·5"). A table's or frame's rule, owned by then, does not count: words underlined from their column's rule.
  A thin horizontal within 1.5 pt of its height does not count, so an underline drawn in pieces (stepping under a
  subscript) stays one.

The rule is claimed `PENDING` / `UNDERLINE` and given to the text that holds its glyphs. The glyphs' runs get `u`
(`runs.ts` tests each glyph against the region's underline rules by the same band, and a space between underlined
letters too). An underline no text takes stays `PENDING`, and the coverage check reports it lost.

## Answer space and working notes

**Answer runs** (`answers.ts` `runs`) are found only in a course whose papers rule their answer space
(`"answer_space": "ruled"`: Computing Science, Graphic Communication, N5 Design and Manufacture and Biology), never on a
multiple-choice question's paper, whose lines are its diagrams' (a lamp's wire, a graph's grid line: `Side.mcq`), among
drawings nobody owns:

- **Answer lines:** horizontal, solid (a dashed rule is a figure's: a dashed box's edge, a graph's grid, N5 Engineering
  Science 2015 Q10's braking system; none of the ruled courses' 40 dashed rules reaching `EDGE` is an answer line), black (every channel at most `DARK` 0x40), no thicker than `LINE_W` (1 pt), at least
  `MIN_LINE` (100 pt) long, reaching `EDGE` (0.75 of the page's width), or, for the structure only, short of it but
  starting where a line of the text above it starts (within 3 pt of a glyph with nothing on its row within `TAB`, 6 pt,
  before it: a label's tab, never a word space; the text within two `STEP`s above) with nothing after it on its row
  (N5 Biology's one-word lines; never a template's "____;", Higher CS 2019 Q16, nor half of a dimension arrow under a
  word of the sentence above, N5 CS 2022 Q18 (d)'s "2500px"; the index keeps to lines
  reaching `EDGE`: what follows a short one can be its part's, N5 Graphic Communication 2025 Q3 (a)(i)'s picture
  "shown below"). Not a line inside an answer box, framed by a
  drawing or a picture, written on (a glyph's foot within `ON`, 9 pt, above it), labelled (a glyph on its baseline
  within `LABEL`, 150 pt, to its left: a template, "Mantissa ____"), or with an upright at either end or along it (a
  table's rule; a drawing's, N5 Biology 2015 Q3's DNA strand: an answer line stands alone), or with code set straight
  after it on its row (in the code face, within `AFTER`, 12 pt, of its end: a program's printed blank, "____ ;" in Higher
  CS 2022 Q16 (a)'s CSS; a unit after an answer line, "____ kDa", is in the body's face and its line stays answer space). Lines with the same ends (within 3 pt) no more than `STEP` (40 pt) apart are one run.
- **Answer boxes:** a stroked rectangle (one path) or four rules, at least `MIN_BOX` (150 × 20 pt), reaching `EDGE`,
  holding nothing but their own rules, not framed by another drawing or a picture (a mock web page's frame belongs to
  its figure). Blank lines short of `EDGE` that end at most `BESIDE` (60 pt) left of a kept box and fill its height
  (the first within `STEP` of its top, the last within `STEP` of its bottom, none further apart, each within half a
  `STEP` of its span) are the box's answer area: its run holds them and reaches them (N5 D&M 2023-2026 Q1's lines
  beside a sketch box, 14-33 pt from it, were figures, one per line).

Each run is a `space` object (`ANSWER`). Assembly decides whether it is the part's own answer space, a space inside
the piece, or rules drawn as printed ([5_assembly.md](5_assembly.md#answer-space)).

**Working notes.** The glyphs the furniture marks as a working note (the vocabulary's `workingNote`: "Space for
working and answer") are claimed `NOTE`, a `note` object per baseline, in every course. A paper's "Space for
working" printed as the last paragraph of a text is set apart by the text step instead
([Working notes in a text](#working-notes-in-a-text)).

## Text: lines and sections

`claimTexts` builds the region's text from the glyphs nobody owns: `lineRecords`, then `buildSections`, then (on a
paper) `workingApart`. Each section is a `text` object (`TEXT`). The text is given the underline rules and the
formulas its runs hold, and its box is its glyphs' box with its formulas'.

What the text step knows of its region (`TextCtx`): the document's run context (`textContext`: body size, word
space, the scripts' shares, the special spaces sqa-font has, whether the document is the house face, its kerning,
its code faces and sizes), the region's formulas, its table cells (the tables step ran first), the column's right
edge for the page's parity, its drawings and vertical rules, and the drawn lines that cut a line where they cross it
(every drawing's segments but glyph outlines and underlines: a structural formula's bonds among them).

### Line records

`lineRecords(pg, mask, ctx)`:

- The region's page lines through the mask of unclaimed glyphs (`text/rows.ts`). With formulas, each formula sits on
  its page line (one with none is a line of its own), and lines on one baseline (within `BASELINE`, 0.5 pt) join
  where a formula leaves no gap of `APART` (3 em) between them.
- Each line is cut into chunks (`text/chunks.ts` `chunks`: at a tab's jump, a vertical rule, a stroke or a line
  crossing it, a raised glyph; in a multiple-choice piece also at the lines' starts; [1_reading.md](1_reading.md)).
  Each chunk's runs ([Runs](#runs)) make a **record**: its glyphs, runs, baseline (a chunk with nothing on its line's
  baseline takes its own: `lifted`, judged by its full-size glyphs, those `SCRIPT_SIZE` (0.88) of its median size or
  more: a step's number raised over its bullet is no level of it, Higher Mathematics 2019 scheme Q7's "at •⁵." under
  a numerator's line, ; a sign printed larger is no measure, N5 Chemistry 2014 Q13's 14.65 pt "-" in
  "mol l⁻¹"; a chunk of formulas alone on a line with none of its other glyphs on its baseline, that baseline a part of
  the formula's own, takes the formula's: Higher Mathematics 2019 scheme Q6's dy/dx, its line dx's, the marks beside it
  all raised), `x0`, `x1`, top, bottom, direction.
- **Alone:** a record is alone when its line has one chunk, or it is the line's first and the others lie beyond a
  vertical rule or are marks right of it (`MARKLIKE`: "1", "½", "(2)", "2•"). Only alone records join others.
- **Its right edge** is known before building. In a table cell (by its centre), the cell's right less the line's
  inset from the cell's left (at least 1 pt). Elsewhere, the text column's edge (the text profile's `right`, measured
  on schemes too), or none where unmeasured, which keeps every break hard. A region narrower than `COLUMN` (0.6) of
  its page is a two-column page's column: its edge is the furthest two of the column's lines end at, in its outer
  quarter, else the region's (`columnEdge`; the document's one edge is its main text's, which a section of choices in two columns runs
  past on the right and stops well short of on the left).
- **Hanging labels:** a line of exactly two records, a label (`LABEL` in `text/chunks.ts`: a bullet or dash, a
  capital roman numeral, "(a)" or "a)", "(iv)", "1." or "2)") then its text, both horizontal, at most `TAB[1]` + 0.3
  (4.3 em) apart with no vertical rule between, is one record: the label, a `tab` run, the text. Its `hang` is the
  text's start, where its next lines hang.

### Sections

`buildSections(pg, recs, ctx)` takes records by (baseline, x0). A horizontal, alone record tries the latest sections
first, and continues the first whose model carries on to it:

- the section's last line is alone, in the same direction and in the same table cell (by its middle; none for both
  outside tables): a code line under a note, in the cell below it spanning three columns, is a text of its own (AH CS
  2026 MS Q8);
- the step from the section's model baseline is the layout's predicted line step (`layout.step(runs, style)`)
  within `STEP_TOL` (0.4 pt): a line; or that plus the paragraph step: a new paragraph. A section's paragraph step is
  set once: 0 for list items a line apart (written `ps: 0`), else the style's. The model baseline is the section's
  last line's predicted from the first line of its paragraph, so a paragraph step printed a little off the measured
  one is no error its lines inherit (N5 History 2025's scheme spaces paragraphs 6.0 or 6.25 pt over its lines' step:
  carried down, a paragraph's last line fell off its text). A text set at a leading of its own, one of the document's
  other steps (`steps`, [1_reading.md](1_reading.md)): its second line joins it at that step, as one at `lf` would, and its lines are
  judged by that step from there; the text carries it as its
  own `lf`, its first line placed by it (half its leading over the line: placed by the document's, Higher Computing
  Science 2019's prose stood 0.7 pt high), and in a body printed rounded keeps it in points as the document's step
  (`target`, [5_assembly.md](5_assembly.md)). N5 RMPS 2018's scheme sets texts at 12.26 pt in a document stepping
  12.78, which the document's step measured exactly broke at every line; ;
- it starts at the section's left within `STEP_TOL` (a continuation line of a hanging paragraph, at its hang);
- nothing is printed between the two lines over their extent (another record, or a drawing whose middle lies
  between);
- in a multiple-choice piece: neither line is a lone option letter, and the new line is not set beside one (its
  baseline within `BESIDE`, 1.5 pt, of a letter's, right of it): an option's value starts its own section.

A line break is **soft** (`lb`) where the next line's first word (a number and its unit as one), after a word space
of the print's own (`space`: its face's, not sqa-font's), would not have fitted before the section's edge, the edge being its first line's and the last line ending between `NEAR_EDGE` (4 em) short
of it and `EDGE_TOL` (0.6 pt) past it. Every other break is **hard** (`br`). The section's `x` is its first line's
start, `y` its first baseline less the layout's first-line offset, and `w` the edge less `x` where its lines end near
the edge, else its longest line.

### Justified paragraphs

A paragraph is justified (`align: "j"`) when its lines but the last end level (within `EDGE_TOL`, or `KERNED_END`
(0.12 em) with all of them stretched: a pair kerned against a line's last space holds it short, Imprint's "f "), its last line is no
longer than them, some line's spaces are stretched or squeezed (`spacing`: the median word gap more than 0.008 em off
the body's word space), and the level lines stand at an edge: at the column's or cell's edge (within 4 em), two or
more of them, or level with another line of the text, or all stretched with three spaces or more (set in a box or
beside a figure: AH CS 2016 Q2, Higher CS 2017 Q12). Where its last line also ends level, its spaces stretched, it is
`ja` (every line fitted). A lone line of three spaces or more, all stretched or squeezed, is `ja` too (`wordGaps`: its
printed spaces, or where it prints none the gaps its runs hold a space for: a graph's axis printed as one row, each
number over its tick), when it is its text's only
paragraph or ends at the text's width. A justified paragraph's breaks are all soft, and the text's `w` is its lines'
end. Paragraphs justified to edges more than an em apart, or one running that far past the edge, are texts of their
own, each its width (`measuresApart`): beside a figure, then under it, one width would stretch the first over the
figure (N5 Biology 2015 Q13).

Then, for every paragraph, its tracking and kerning ([Runs](#runs)): `track(lines, align)` first without the pairs
whose kerning is still unknown; the kerning read (`kerning` and `paraKern` in a house document, the document's
`docKern` in a re-set one), `kern: 0` where unkerned; `track` again with those pairs as kerned or as plain. A
paragraph that is not justified then has its odd spaces set as printed (`asPrinted`).

### Turned and mirrored text

A section whose first line is not horizontal gets `rot` (degrees, from the document's direction table), about its
box's top-left corner. A one-line text set leftwards (its direction's cosine below −0.99) with its ink above its
baseline and no formula is mirrored, not turned: it is set upright where it printed, its characters in the page's
order and its brackets mirrored (N5 Chemistry 2023 Q4's "+" and "H").

### Working notes in a text

`workingApart` (paper only): a text of two paragraphs or more whose last is "Space for working" alone
(`WORKING_ALONE`), or whose last paragraph's last line is (set at the text's own step under a full line), is split in
two, the note a text of its own, so assembly finds the space under it (Higher CS 2019 Q4, 2022 Q2).

## Runs

`runs(pg, lines, chunk, ctx, ph)` (`runs.ts`) turns a chunk's glyphs into styled runs (the run fields are
[../format.md](../format.md)'s). Each run also keeps private fields for the checks and the layout's own-font widths:
`_g` (its glyph ids, −1 for a space put back or a variation selector), `_t`, `_ts`, `_tk` (its pairs' spacing,
below) and `_ms`. Neighbouring glyphs with the same attributes are one run. A formula in the chunk is its run.

### Attributes

| Attribute | Rule |
|---|---|
| `b`, `i` | The font's flags |
| `sup`, `sub` | The line's levels. A chunk all raised or all lowered, with nothing on its line's baseline, is set where it printed, no script (a figure's "(b)"); text within 0.5 pt of a formula's baseline stands on it; text at the size and baseline of its chunk's level 0 is level 0, whatever its page line took it for (Higher Mathematics 2019 scheme Q13's "… to find f(x) award 0/5.", read past its f(x) on the larger formula's line) |
| `size` | Where the glyph's size differs from what the style gives (the body's, or a script's share of it) by more than 0.05 pt (0.3 for a script) |
| `sx`, `sy` | A glyph printed scaled (its vertical scale more than `SY_TOL`, 0.02, from 1), InDesign's horizontal and vertical scale: its size is the size of the text round it, the other axis its scale; `sx` where its height is nearer that size, else `sy`; to 0.1% (N5 CS 2014 Q11's wide hyphens) |
| small caps | House-face capitals printed at 0.65 to 0.92 of sqa-font's width (`SMALL_CAPS`) are set at their share of the size, the chunk's median to the nearest 0.05; capitals as tall as them take it too (N5 D&M 2019 Q1's "Ø30") |
| `color` | Where the glyph is not black |
| `u` | Under one of the region's underline rules ([Underlines](#underlines)) |
| `font: "code"` | A glyph in one of the document's code faces at its code size (within `CODE_SIZE_TOL`, 0.6 pt): sqa-code; `"serif"` where that face is a Times (Computing Science 2014-2017's code, `code_faces`) |
| `font: "serif"` | Times on a house paper (mock web pages, flowcharts), an old scheme's Times body, and a diagram's text printed in a serif face (`serifLabels`: an old paper's labels in Imprint, revised Higher Chemistry 2015 P1 Q8's atoms) where sqa-serif has the character: sqa-serif. A character sqa-serif lacks, and a special space, drops the font |

A word space after code is the text's. A space after a script takes its base's style.

### Spaces

- **Special spaces.** A space glyph stands for the special space its gap matches within `SPACE_KIND` (0.02 em): the
  sixth, eighth and hair spaces sqa-font has, and the en and em spaces only beside an equation's sign (`WIDE_AFTER`
  "→⇌+", with a gap of `WIDE_GAP`, 0.45 em, or more). Where no one space matches, the fewest (up to five) that add up
  to the gap (`spacesFor`), its word space the width of the face the run is drawn in (`wordOf`: sqa-scheme's 0.30
  em, sqa-serif's 0.25, sqa-font's 0.28; summed at sqa-font Regular's whatever the run before); every
  face draws the special spaces at their fractions (the font build keeps them so in sqa-scheme, whose sixth space had
  taken a word space's width, , and a test holds every face to it). A gap is measured in the em it is drawn at, not its glyph's (N5 GC 2021 Q1's "Ø 20", its
  space printed at 5 pt). A space beside a sign printed at another size is the text's after it (AH CS 2026 Q1's 12 pt
  arrows, their 11 pt spaces).
- **Spaces left out.** Where no space glyph was printed but the gap is wider than `MISSING_SPACE` (half a word
  space), a space is put back. An operator's two gaps are judged together (within `TOGETHER`, 0.3); narrower, alike and
  `WIDER` (0.06 em) or more past the line's letters' own spacing (the median gap of its letter and digit pairs, which Word
  sets a little off sqa-scheme's advances), the sign is set apart, a Word equation's, and its gaps are put back as
  printed in fixed spaces, either side (N5 Mathematics 2016 scheme Q1's "35×0⋅08 = 2⋅8 → 35−3×2⋅8 = 26⋅6": 0.07 to
  0.17 em round its signs, its digit pairs 0.02 em tight; a tracked line's signs stand as its letters do, and a word's
  hyphen gets none: ). A decimal point between digits never gets a space (`POINTS`); one set apart so (Word
  sets it as Symbol's ⋅, a sign) keeps its room as tracking on the digit before it and on itself, as printed (`_own`,
  which `track()` leaves), so the number stays whole in the text and the line as long as print. So does a glyph of a face
  the site has nothing like (`unknownFaces`) kept as text in a house paper of a course that draws such faces (`foreign`,
  [1_reading.md](1_reading.md)'s `DRAWN_TEXT`): its printed advance as its own tracking, so what follows it stands where
  it printed (N5 Engineering Science 2025 Q14's Arial t in "−t°", 0.09 em narrower than sqa-font's). A space put back is set as printed where it is narrower than
  `NARROW` (0.75 of a word space) or wider, as the line's others are not (Higher CS 2018 Q13's menu bar).
- **MathType's padding** (house papers): beside a formula, a gap `PADDING` (0.08 to 0.6 em) past the line's word space
  is a word space and fixed spaces for the padding. The word space is the line's own, so a justified line's stretch
  is no padding.
- **A justified line's stretch.** In a line with `LINE_GAPS` (3) or more other gaps alike within `ALIKE` (0.02 em),
  their median `WIDER` (0.06) to `STRETCH` (0.4) em past a word space, each space is judged against that median: wider
  by `WIDER`, a word space and fixed spaces for the rest; narrower by `WIDER`, fixed spaces only (no-break spaces the
  justification left alone, Higher Physics 2019 Q8's "4·1 × 10²⁶"); alike, word spaces however wide. In a line not
  stretched, a space `WIDER` past a word space is set as printed.
- **As printed** (`asPrinted`, a paragraph that is not justified, after its tracking): a single space `WIDER` off a
  word space, beyond its tracking, is set as printed (N5 CS 2023's breadcrumbs).
- **Stray spaces.** A space set at less than `STRAY` (half) of its letters' size, or with less than `NO_ROOM`
  (0.03 em) between its letters, is none ("d ays").

### Characters

Characters stay as printed, but:

- a Greek capital typed for a Latin letter in a Latin word becomes the Latin letter (`TWINS`, `pdf/symbols.ts`);
- a character sqa-font lacks takes its lookalike: Ʌ → Λ, Ʃ → Σ, ➔ → →, ⚫ → ●, ◼ → ■ (Chromium drew an emoji);
- a Word equation's letter in a text (Cambria Math's mathematical alphanumerics, "𝑘𝐽") becomes its letter, bold or
  italic as its alphabet is, in sqa-serif;
- a sign printed at its second width is the sign and `VARIANT` (U+FE00): ×, − and ° in the house face (Trebuchet
  2010's design), a full stop printed raised as a decimal point ("·"), and in a `serif` run =, +, × and ± in the
  heavier Times design of the 2012-2015 schemes (told by where the ink starts above the baseline, `HEAVY`) and / by
  its ink's width (`HEAVY_WIDE`). sqa-font and sqa-serif draw each variant from a glyph of its own
  ([../fonts.md](../fonts.md)).

### Tracking

Tracking is how much further apart (or closer) a paragraph's letters were printed than the site's face sets them:
`track`, in thousandths of an em, as InDesign sets it.

- `pairGaps` measures each pair of letters in a run (same font, size and direction): the gap beyond its first
  letter's advance and the kerning, in em (`_t`). A Trebuchet MS run's pairs at spaces are kept apart (`_ts`). In an
  InDesign house paragraph, a pair sqa-font kerns by 0.02 em (twice `KERN_TOL`) or more is kept apart both ways, as
  kerned and as not (`_tk`), until the paragraph's kerning is known.
- `track(lines, align, kerned?)` sets, per face drawn (sqa-font, sqa-code, sqa-serif, and Trebuchet MS on sqa-font's
  widths), the median of the pairs over `TRACK_PAIRS` (3) or more, where it is `TRACK_MIN` (0.002 em) or more (half
  that over `TRACK_MANY`, 40 pairs). A line of `LINE_PAIRS` (12) pairs or more whose own median differs by more than
  `LINE_OWN` (0.003 em) keeps its own. A run in sqa-scheme takes none: it is on Trebuchet MS's own widths, and what is left
  is Word's own placing of each glyph, no step ([fonts.md](../fonts.md#building)).
- `runs()` tracks each chunk; `buildSections` then tracks each paragraph as a whole. The writer keeps the paragraph's
  value on the paragraph and a run's only where it differs ([5_assembly.md](5_assembly.md#ids-and-the-question-file)).

### Kerning

`kern: 0` marks a paragraph printed without kerning.

- **A house document** (InDesign), per paragraph: `kerning` counts the pairs sqa-font kerns by 0.02 em or more that
  were printed at their plain advances (within `KERN_TOL`, 0.01 em, beyond the tracking) and those printed at
  sqa-font's kerning. `paraKern`: where the plain ones come to `UNKERNED` (0.06 em) or more and none was kerned, the
  paragraph is unkerned; where some were kerned too, mixed (kept kerned, `_mixed` for the spacing check); else kerned
  (a pair or two tells nothing).
- **A re-set document** is decided once (`docKern`, from the text profile's counts of the pairs sqa-font kerns by
  0.03 em or more). Fewer than `DOC_PAIRS` (10), or `DOC_PLAIN` (30%) or less of them kerned, is unkerned (Word's
  schemes); `DOC_KERNED` (60%) or more is kerned (InDesign's); between, mixed and kept kerned. Every paragraph of an
  unkerned document is `kern: 0`. A house-face document is decided so too where it is unkerned with `DOC_PAIRS` or
  more (`houseKern`, `style.ts`: a scheme set in Word in Trebuchet 2010, N5 Geography 2025's); else per paragraph.

## Figures

`claimFigures` (`steps.ts`) gathers the region's figure members, and `figures(items, texts, alike)` (`figures.ts`)
clusters them and finds their labels.

**Members:**

- drawings nobody owns, each box grown by its half stroke beyond `PAD` (1 pt), where a stroke reaches past the figure
  file's margin;
- pictures, but those read as characters (a formula printed as a bitmap). On a scheme, a picture printed across the
  row's top or bottom gives the row its part inside the row, where that is more than `ROW_PICTURE` (3 pt) tall: each
  row draws its own part;
- on a paper, the drawn-text glyphs (the furniture's `DRAWN_TEXT`: on a course with `"unknown_faces": "drawn"`, text
  in a face the site has nothing like, Trebuchet's Black, text its clip cuts by half or more) still the page's: not a
  slot's (a heading's number) or a heading's title. They stay furniture in the ledger, and the figure's file draws them.

**Clusters.** Members within `GAP` (8 pt) of each other are one cluster (union-find over a grid of `GAP` cells, so a
page of 100,000 drawings takes a moment). Clusters whose boxes then come within `GAP` merge, until none do.

**Labels.**

- Body text never labels a figure: a text of two lines or more; a line `WIDE` (120 pt) or wider starting at such a
  text's left or the region's leftmost text (within 1 pt); prose (`prose`: four words or more ending as a sentence,
  or six or more starting with a capital). A turned text is never body text.
- Each figure's band runs from the nearest body text above it to the nearest below.
- A text that is not body text, its middle in a figure's band, goes to the nearest such figure within `LABEL_REACH`
  (120 pt) of it. It is that figure's label when it lies within `TOUCH` (`LABEL_FAR`, 40 pt) of the figure's box, or
  of a label that does, chained.
- `alike` (`steps.ts`) narrows this: a figure and its labels lie in the same table cell, or neither in one; an
  option's letter is never a label; an option's value (a text right of its letter on the letter's line, within
  `OPTION_LINE`, 1.5 pt) labels only a figure reaching that line (a structural formula's bonds); a figure above the
  options takes a text among them only where it lies within `GAP` of the figure (old Higher Chemistry 2008 Q7's
  graph).
- For review: `far`, a label not within `LABEL_FAR` of the figure's own box (taken by a chain); `long`, a label of
  `LONG_LABEL` (5) words or more.

A figure object's `cluster` is its members' box, and its `box` that box grown by `PAD` with its labels'. Its drawings
are claimed `FIGURE` and its pictures `IMAGE`; a member another figure already owns is `alsoDrawn`.

## Objects in cells, and a scheme's own rules

**Objects in cells** (`placeInCells`). Every object of the region but frames and figure labels, and the region's
slots, goes into the smallest table cell that holds its centre (within 0.5 pt; a figure by its cluster's centre). A
table goes only into a larger table, so a table printed in a cell is that cell's. Two exceptions stay the frame's:

- a figure or table reaching past its cell's sides by more than `FIG_OUT` (2 pt across, 3 pt down): a figure printed
  across a scheme row's rules;
- a text reaching more than `CELL_PAST` (2 pt) past a side of its cell where no rule stands by its lines: a code line
  run on across columns that a cell spans below their rules.

**A scheme's own rules** (`schemeRules`). On a scheme, each `frame` object's horizontal and vertical rules that no
table draws become `shape` objects, cut to the region, with their width, colour, dash and ends (`pdf/paths.ts`
`asLine`: a line 1 pt or thicker keeps its printed ends, `cap`).

## Option letters

`options.ts` decides which lone letters are a multiple-choice question's options. The groups themselves are made in
assembly, on the frame ([5_assembly.md](5_assembly.md#multiple-choice-options)).

- `optionLetter(text, keys)`: a text that is one of the course's letters (`course.json` `options`, "ABCD" or "ABCDE")
  alone; Symbol's Α, Β and Ε read as A, B and E (old AH Chemistry 2010 Q22).
- `chooseLetters(cands, keys)`: one letter of each key, read in order along rows (letters whose tops are within `ROW`,
  5 pt) or down columns: all in one column (lefts within 2 pt) if they can be, else two columns, else any (a grid with
  E centred under it). Where a letter is printed twice, the choice spanning the least height. More than eight
  candidates are a diagram's lettering, not options. A lone letter drawn strokes end at (within `END_REACH`)
  running two ways (their directions' cosine under `SAME_WAY`, 0.9) is a structure's atom, bonded on two sides, and no
  candidate (`claimFigures`): AH Chemistry 2024 Q25's options are structures, their carbons lone C's among A to D. A
  diagram's lettered part has one leader (Higher Biology 2010 Q21), and a bar's two sides end over its letter running
  one way (Higher Human Biology 2012 Q29's crops): they stay candidates.

In structure, the letters keep figures from taking them as labels and keep the text step from joining them to
anything.

## Seeing what it decided

| Command | What it shows |
|---|---|
| `node pipeline/tools/explain.ts --course C ID claims [--piece K]` | Every item of the question's regions by owner and reason, and the items left unclaimed |
| `node pipeline/tools/explain.ts --course C ID rows [--piece K]` | Each piece's rows, lines with their levels, and chunks |
| `node pipeline/tools/explain.ts --course C ID why SELECTOR` | The rule decisions that touched a glyph (`g:<page>:<id>`), a drawing (`d:<page>:<id>`) or an area (`p<page>:x0,y0,x1,y1`), with what they measured |
| `node pipeline/run/cli.ts census --course C` | How often each rule fired, and in how many questions: a rule firing in few questions is a hand fix in disguise |

The `claims` stage writes each side's counts to the reports database: `members`, `furniture`, `outside`, `slots`,
`conflicts` and `lost` ([run_and_tools.md](run_and_tools.md#the-reports-database)). The rules structure traces, by
id:

| Trace id | Rule |
|---|---|
| `slots.num`, `slots.label`, `slots.marks` | A slot found |
| `shared.merge` | Two parts merged, with what crosses their border |
| `tables.grid`, `tables.frame` | A table; a scheme's frame |
| `formulas.formula` | A formula read |
| `decorations.underline` | An underline and the glyphs it underlines |
| `answers.lines`, `answers.box` | An answer run |
| `sections.soft`, `sections.hard`, `sections.justified` | A line break's kind; a justified paragraph |
| `figures.figure`, `figures.label` | A figure; a label of it (with `far`) |
| `objects.cell`, `objects.figure-past-cell`, `objects.table-past-cell`, `objects.text-past-cell` | An object put in a cell, or left the frame's |

## Tests

`npm run test:pipeline` runs them all; `node --test pipeline/test/structure/tables.test.ts` runs one file.

| Test (`pipeline/test/structure/`) | What it holds to |
|---|---|
| `claims.test.ts` | Furniture copied in; a second owner refused and recorded; a glyph's ring and outline claimed with it; `give` hands linked items on |
| `regions.test.ts` | By centre; on a shared edge the earlier piece; just outside, the nearest; further, none; a page-sized picture to the region of its centre |
| `shared.test.ts` | Parts merge where a picture or one cell crosses their border, and nowhere else; a merged piece's regions |
| `tables.test.ts` | Spanning cells from undrawn sides; graph paper is no table; a dimension line is no table; a scheme row's uprights joined by its borders; the frame split from a grid drawn in a cell |
| `decorations.test.ts` | A rule under a word underlines it; one running past it, or joining a line, does not |
| `sections.test.ts` | Hanging labels, soft breaks at a cell's edge, `j` and `ja`, `ps: 0` lists, working notes apart, turned lines, kerning per document, a formula's own spaces |
| `runs.test.ts` | Scaled glyphs, turned lines' tracking, spaces as printed, the variants, kerning per paragraph and per document, sqa-serif runs, a Word equation's letters |
| `figures.test.ts` | Clustering at 8 pt; labels touching or chained, never a sentence or a far text; a figure in a cell takes its cell's labels |

## Pitfalls

- **Ledger ids are not export ids.** An object's structure id is its owner in the ledger and its key in `regionOf`.
  The question file's `o<k>` are given again in reading order by the writer.
- **A conflict is a bug.** Never unclaim an item to let a later step have it: change the order or what the earlier
  step accepts.
- **`PENDING` must be given.** A formula's or an underline's items are claimed before their text exists. If no text
  takes the run or the glyphs, they stay `PENDING` and coverage reports them lost.
- **Two readings of a region.** `ours` reads an item on the border of two rows in both, but the ledger gives it one
  owner: the first region's step to claim it. A border rule is claimed by the first row's table and drawn by the
  second through `alsoDrawn`.
- **Rules never merge parts.** A column rule through two rows is drawn by both. Only a shape, a picture or an
  unruled cell crossing the border merges them.
- **Pale rules make no table.** A grey or coloured grid is left to the figures step, its lines drawn as printed.
- **Answer runs need `"answer_space": "ruled"`**, and reach a fixed share of the page's width (`EDGE`, 0.75), not
  the measured column edge. A new ruled course with narrower lines finds none.
- **Drawn text is a paper's.** On a scheme, drawn text stays furniture and no figure draws it.
- **A scheme without a measured column edge** keeps every break hard, so its paragraphs do not re-flow in the editor.
- **A section's edge is its first line's**, as an inset from its cell. A line hanging under a label shares it.
- **Options are not grouped here.** Structure only keeps their letters apart; a multiple-choice piece is told by the
  spec's `type` (`mcq`), on the paper side only.

## Decisions

- **One owner per item, one claim order.** Each step claims only what nobody owns, in one function (`claimRegion`).
  Steps take no lists of items to leave out.
- **Parts merge only where printed content crosses their border** (the maintainer, 2026-10-22). A figure in one part's
  row used by the next part, with nothing across the border, is not merged.
- **The answer lines' right edge is `EDGE`**, a share of the page's width. The measured column edge was tried: answer
  lines end from 46 pt short of it to 43 pt past it, so an em's tolerance lost answer spaces.
- **A label touches its figure within `LABEL_FAR` (40 pt).** Within `GAP` (8 pt) lost real labels printed 8.0 to
  8.4 pt from their drawings (N5 D&M 2017 Q1's "Peg").
- **Options by their letters' places, after assembly.** Giving each object to the option cell it overlaps most was
  turned down: a letter set at a graph's middle splits it between two cells.
- **Tracking and `kern: 0` are hidden data** (the maintainer, 2026-10-23): InDesign's, per paragraph, kept through
  edits, with no editor control. Fitting each Trebuchet MS line end to end was built and dropped: it made a hidden value
  of every line.
- **Signs printed at two widths are two characters** (the maintainer, 2026-10-23), the sign and U+FE00. Keeping any
  sign's printed advance with a letter spacing of its own was turned down: it made hidden values of the papers' design
  differences.
- **Text in a face the site has nothing like is drawn into its figure** (the maintainer's rule), as is Trebuchet's
  Black. Fitting such text as text left texts no letter spacing fits. Calibri, which Computing Science's mock pages
  print in, is a 2007 design (protected in the UK until 2032), so it cannot be traced for the site's fonts
  ([../fonts.md](../fonts.md)).
- **Chemical equations set as text stay text runs** (the maintainer, 2026-10-20): their arrows in sqa-font, never
  mhchem.
