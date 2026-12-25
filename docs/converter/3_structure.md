# Structure

Structure turns one question's printed regions into structure objects. Every glyph, drawing and picture in the regions
is claimed by one object, for one reason, in a fixed order: furniture, slots, tables, formulas, underlines, answer
space, text, figures. Each object keeps its printed box. Assembly then places the objects in frames
([5_assembly.md](5_assembly.md)). The code is in `pipeline/structure/`.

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
- [Pitfalls](#pitfalls)

## Inputs and outputs

A question has two **sides**: its paper and its scheme. Each side is a list of **pieces**, each a list of **regions** (a
page and a rectangle). On the paper, the pieces are the stem and each part with regions, keyed by label (`stem`, `a`,
`a.i`); a question without parts is one piece, `stem`. On the scheme there is a piece per marking row, keyed by its
part, or `q` for a question marked whole, and the header row is one more region, `head`. The **items** are glyphs,
drawings and pictures.

| Reads | From |
|---|---|
| The question's spec | `index/spec.ts` ([2_index.md](2_index.md)) |
| Page models, lines, chunks, rule lines, document measures | [1_reading.md](1_reading.md) |
| `course.json`: `answer_space`, `options`, `formulas`, `unknown_faces`, `code_faces` | `core/course.ts` |
| The site's layout model and sqa-font's metrics | `core/site.ts` ([../site/rendering.md](../site/rendering.md)) |

The output is a `Side` for each side (`structure/region.ts`):

| Field | What it holds |
|---|---|
| `side`, `doc`, `pages` | `paper` or `ms`, its document, its pages |
| `pieces` | The pieces after merging; on a scheme, the header last, keyed `head` |
| `same` | Each merged part's key → the piece holding it |
| `claims`, `members` | The ledger; each item's piece |
| `slots` | The number, label and marks slots |
| `objects` | Tables, frames, answer spaces, working notes, texts, figures and line shapes, in page coordinates |
| `regionOf` | Object id → the index of its region in its piece |
| `underlines`, `notes`, `drawnText` | Per page: each underline's glyphs; the working notes' glyphs; drawn text's glyphs |
| `right`, `formulas`, `next` | The column's right edge per parity; the formulas in reading order; the next object id |

`claimedSides(ctx)` yields the paper side, then the scheme side. Each is a node of the question's context, made once
([run_and_tools.md](run_and_tools.md#the-question-context)).

## Files

| File | What it does |
|---|---|
| `region.ts`, `steps.ts`, `style.ts` | `claimSide`, `claimRegion`; the steps; a document's text style and context |
| `claims.ts` | The ledger |
| `regions.ts` | `membership` |
| `shared.ts` | `sharedGroups`, `mergePieces` |
| `slots.ts` | The number, labels and marks where printed |
| `tables.ts` | `grids`: ruled tables; a scheme's frame |
| `decorations.ts` | `underlines` |
| `answers.ts` | Ruled answer lines and boxes; `clearRun` (used by the index too) |
| `sections.ts` | `lineRecords`, `buildSections`, `workingApart` |
| `runs.ts` | A chunk's glyphs as styled runs; `track`, `kerning`, `paraKern`, `docKern`, `asPrinted` |
| `figures.ts` | Figures and their labels |
| `options.ts` | Which lone letters are a question's options |

## The claim order

`claimSide(ctx, side)`:

1. **Furniture.** `new Claims(pages, furniture)` copies the furniture layer in as `PAGE` / `FURNITURE`, except working
   notes.
2. **Merged parts.** `sharedGroups` and `mergePieces`.
3. **Membership.** Each item gets its piece.
4. **Slots.** The number, labels and marks are claimed `SLOT`. Furniture totals a marks slot takes are given to it, and
   so are a slot's `DRAWN_TEXT` glyphs. A heading's title in a drawn face is read as text beside its number
   (`headingTitle`): a heading is no figure. A marks slot takes the part it is printed in; where the printed parts are
   marked together, `q`.
5. **Section headings.** Rows that furniture took as a section's heading (`sectionRows`, `index/headings.ts`) are handed
   back: one inside a piece is its content. The index leaves the others out of its regions.
6. **Outside.** Every item no piece holds is claimed `PAGE` / `OUTSIDE`.

Then `claimRegion` for each piece's regions, in order:

| Step | Function | What it claims | Reason |
|---|---|---|---|
| 1 | `claimTables` | Table rules, but no grid wholly in a patch's no-table box; on a scheme, its frame's rules and junctions | `TABLE`, `FRAME` |
| 2 | `claimFormulas` | Each formula's glyphs, drawings and inner spaces | `FORMULA` (`PENDING`) |
| 3 | `claimUnderlines` | Underline rules | `UNDERLINE` (`PENDING`) |
| 4 | `claimAnswers` | Answer lines and boxes (ruled courses); working notes | `ANSWER`, `NOTE` |
| 5 | `claimTexts` | The glyphs nobody owns; each section takes its underlines and formulas | `TEXT` |
| 6 | `claimFigures` | The drawings and pictures nobody owns, with their labels | `FIGURE`, `IMAGE` |
| | `serifLabels` | Nothing: a figure's labels printed in a serif face are set in sqa-serif, and then its other serif texts printed wholly within it; a run of signs alone keeps the house face's signs, and a run's signs may come from another face (Symbol's × in "1 × 10") | |
| 7 | `placeInCells` | Nothing: each cell takes the objects inside it | |
| 8 | `schemeRules` | Nothing: on a scheme, frame rules no table draws become line shapes | |
| 9 | `addRules` | Nothing: the rules a patch adds, cut to its box, become line shapes of the region holding its centre | |

Two patches act here, not in assembly ([5_assembly.md](5_assembly.md#patches)): `"table": false` and `"add"`.

A figure's labels keep their printed Times because the house face, wider or narrower, runs them into the drawing's ink,
off their places or out of line. Which texts are a figure's labels is told by where they stand (below), never by their
words or length.

Each step reads all its region's items for context but claims only items nobody owns. A region's items are those whose
centre lies in it, or within `EDGE` of it and in no other piece's region (`ours`), so a rule on the border of two rows
is read by both.

Object ids are dense integers per question, the ledger's owners. They are not the export's ids, which the writer gives
in reading order ([5_assembly.md](5_assembly.md#ids-and-the-question-file)).

## The ledger

`claims.ts` keeps an owner and a reason per glyph, drawing and picture.

| Owner | Meaning |
|---|---|
| an object id (≥ 0) | The object that holds the item |
| `NOBODY` (−1) | Not claimed; at the end, lost (coverage's `lost`) |
| `PAGE` (−2) | Furniture, or outside the question |
| `PENDING` (−3) | Claimed for an object a later step makes, handed over by `give` |

Reasons (`Why`): `FURNITURE`, `SLOT`, `OUTSIDE`, `TABLE`, `FRAME`, `FORMULA`, `UNDERLINE`, `RING`, `ANSWER`, `NOTE`,
`TEXT`, `FIGURE`, `IMAGE`.

- **One owner.** `claim()` refuses an owned item and records the conflict, a bug in the steps' order or what one
  accepts; coverage counts them as `doubled`.
- **Linked items.** Claiming a glyph claims its ring, outline drawings and picture. `give()` hands them on too.
- **Drawn by two.** An item a second object draws too (a border two rows' tables share) is recorded in `alsoDrawn`.
- **Pictures** have no furniture layer.

## Membership

`membership(pages, pieces)` gives every item one piece or none, by the centre of its box cut to the page:

- A centre inside one region is that piece's; inside two, the earlier piece's.
- Outside every region but within `EDGE` of one, the nearest, unless it lies in another question's region (`others`).
- Further out, no piece's. A drawing larger than its region goes by its centre too.

## Merged parts

Two consecutive pieces become one when printed content crosses their border, so nothing printed is cut (`shared.ts`).
The header row never merges.

- **A border** is where one region ends within `MEET` of the next's top, overlapping across by `SHARE`.
- **Crossed by a drawing or picture:** a shape (not a rule, since a column rule belongs to both rows) or picture, not
  furniture, reaching `SHARE` above and below. On a paper a figure's upright counts too (`figureUpright`): `FIGURE_TALL`
  long, its ends not both on level rules.
- **Crossed by a table cell:** two upright rule chains through the border, `COLUMN_MIN` apart; row rules near the border
  covering less than half the gap; and text in that column on both sides that is more than a label or mark.
- **Groups.** Linked pieces chain. `mergePieces` makes one piece under the first key; `same` maps the others to it.
- **Slots keep their parts**, read over the pieces as printed.

Assembly writes the other parts as `{"same": first}` ([5_assembly.md](5_assembly.md#merged-frames)).

## Slots

Slots are a question's chrome: its number, labels and marks. A built paper renumbers and relabels them, and practice
reads the marks. They are claimed first, so text never holds them.

**On the paper:**

- **The number:** the glyphs in the index's number box.
- **Labels:** the glyphs in each label's box. A label for several levels ("(b)(i)") is split per level (`labelParts`); a
  stop after a label is the text's. A label on a deeper part's row is its own level's.
- **Marks:** `paperMarks`, piece by piece. A digit under `SCRIPT_MAX` of the body size is a script. Each mark goes to:
  its piece's marked part; else the marked ancestor; else the first unmarked marked part under it; in the stem, the next
  part starting just under it, else the question's. A mark by steps keeps `steps`.

**On the scheme:**

- **The number:** on each row region's first line, the leftmost word when it is the question's number, or "Question" and
  the number, or the two joined: one slot, form "Question #". Each page's reprint is a slot too. A number joined to a
  label ("10(a).") is both slots, form "#". Further down a top-level row, a line opening with the number and the row's
  own label is a heading of it. Not slots: a numbered list's "4. (a)", a reference to a part, a candidate's own "22a". A
  code ("1.06") is the slot, form "1.##". A word another part's region holds is never on the row's line,
  and the marking principles hold no number.
- **Labels:** as on the paper. On a row's first line, words after the number repeating ancestors' letters ("6 c iii")
  are those labels too.
- **Marks:** `schemeMarks` per row, from the Max mark column. A whole-question row restating its parts gives each mark
  the label at its line's start.

## Tables

`grids(pg, rect, take, inRegion, words, scheme)` finds a region's ruled tables. One horizontal rule no upright reaches
is no table.

**Candidate rules** are level and upright drawings `take` accepts, solid, not pale (`core/colours.ts` `pale`), and at
least `MIN_RULE` long, taken along the page's chains, split at gaps of `TOUCH`.

**Rules past the region.** An upright running `PAST` beyond the region's top or bottom is cut there. On a scheme the
edge also joins uprights reaching it, as a border that draws nothing, and a level rule past the left or right edge is
cut ([2_index.md](2_index.md#a-schemes-columns)).

**Groups.** Rules that meet are one group, by a sweep over the horizontals.

**Not tables.** A rule with a head pointing away at each end is a dimension line, and uprights with heads between are
its extensions; a group holding either is dropped. White heads do not count, so a UML diagram's boxes stay a table.

**The grid** (`grid`), for each group:

- An upright ending within a thick rule's band is on that rule's middle (Word draws a 2 pt border as filled boxes).
- Uprights end to end are one rule, unless a row rule passes through where they meet. An upright under `STUB` of the
  longest is a neighbour's stub, unless a level rule meets each end (on a scheme, the region's edge joining it counts),
  or one end and it stands on one of its scheme page's column rules (`schemeRules`: a column's rule printed beside a
  row's first lines only, over a figure across the row). Never what a cover leaves of a rule running on under it: that
  is the table's stubs (below).
- A level rule at an underline's depth under one line of words, its ends near theirs and not both on uprights, is an
  underline.
- A level rule from an upright to a free end inside a cell, with a glyph beside that end (`hangs`), is no cell side: a
  fraction's bar.
- On what is a table without it, a rule's piece a white cover spans is cut where hidden. What is too short to make a row
  is drawn as frame line shapes (`Grid.stubs`, `coverStubs`).
- Column edges are the uprights' x, clustered, each the median by length (`placesOf`); row edges the horizontals' y and
  uprights' ends.
- An inner edge counts where `EDGE` of it is drawn, or where an inner upright stops short of a line printed across
  (`ACROSS`) or by `ONE_LINE`.
- No table: rules running `BEYOND` past the grid; over `GRAPH` edges with few words (a graph's grid); one column under
  `NARROW`; no horizontal and under `ONE_LINE` tall; fewer than two cells with text.
- Cells: a side divides only where `DIVIDES` of it is drawn, so spans come from undrawn sides.
- `rules`: per edge, the runs of drawn cell sides, each rule piece drawing only the edge nearest it (two columns'
  rules a point apart, each in its own rows), `{h: [[edge, c0, c1]], v: [[edge, r0, r1]]}`; `stroke`, the median
  width, with a run more than `WIDE` off carrying its own width; `drawings`, its rule pieces.

**A scheme's frame** (`frameOf`): borders across `BORDER` of the uprights' span and joints where three or more uprights
end; uprights reaching two borders or more, each piece reaching one itself (`tables.unreached`: a modulus bar in line
with a column stays its formula's). A group holding the frame and rules in a cell is split. A grid of only frame rules
is marked `frame`. `grids(…).frame` lists the frame's rules, uprights and junctions: the scheme's to draw. A junction
is a drawing `JUNCTION` thin at most and too short for a rule touching two rules, a junction already taken counting as
one (a joint drawn as dots side by side).

**Claiming** (`claimTables`):

- The words read are the region's unclaimed glyphs and, on a scheme, its slots.
- On a scheme, an upright running `THROUGH` the region's height, centred in another region, is taken too.
- Each grid is a `table`, its rules claimed `TABLE` or `FRAME`. A rule another table owns goes in `alsoDrawn`.
- The frame's unowned rules make a `frame` object.

## Formulas

`claimFormulas` runs `readFormulas` over the region's unclaimed glyphs and drawings (not where `"formulas": false`). For
each it prints the LaTeX and places (`maths/latex.ts` `print`), makes its run `{tex, _f, _ph}` (`size` where it differs
by `SIZE_TOL`; `eq: 1` on a scheme) and settles its settings (`maths/run.ts`). Its items are claimed `PENDING` /
`FORMULA`, given to the text that takes the run. See [4_formulas.md](4_formulas.md).

## Underlines

`underlines(pg, glyphs, rules, drawings)`. A level, solid drawing nobody owns, at least `UNDER_MIN` long, underlines the
level glyphs centred over it with their baseline `UNDER` above it, when:

- no glyph over it stands on it;
- it is in the text's ink, or black (an examiner's red rule stays a shape);
- it, and its whole chain, runs no more than half an em past the glyphs over it;
- nothing beside either end stands across it (a fraction's rule, the "=" of a fraction in text);
- no line stands right under it as a denominator does while it runs past the words at both ends (`setFraction`);
- no other unowned drawing's line is within `JOIN` of either end, and neither end lies in an arrowhead (wires, arrows,
  leaders). A table's rule, owned by then, does not count. A thin horizontal near its height does not count, so an
  underline in pieces stays one.

The rule is `PENDING` / `UNDERLINE`, given to the text holding its glyphs, whose runs get `u` (`runs.ts`). One no text
takes is reported lost.

## Answer space and working notes

**Answer runs** (`answers.ts` `runs`) are found in a question only where `"answer_space": "ruled"`, never on a
multiple-choice paper; assembly also reads them on a question's answer pages, in any course:

- **Answer lines:** level, solid, black, thin (`LINE_W`), `MIN_LINE` long, reaching `EDGE` of the page's width, or, for
  structure only, short of it but starting where a line of the text above starts, with nothing after it. Not a line
  inside a box, framed, written on (`ON`), labelled (`LABEL`: a template), with an upright at an end or along it, or
  with code straight after it (`AFTER`). A unit after a line in the body's face keeps it answer space. Lines with the
  same ends within `STEP` are one run.
- **Answer boxes:** a stroked rectangle or four rules, at least `MIN_BOX`, reaching `EDGE`, empty, not framed. A
  picture that reaches below the box's middle makes it a figure's frame; one in the upper half leaves it a box to write
  in. Blank lines ending `BESIDE` to its left and filling its height join its run.
- **Character-box grids:** rows of at least `MIN_GRID_COLS` empty, evenly spaced, roughly square stroked cells
  (`GRID_CELL`, `GRID_ASPECT`) with solid top and bottom edges, not framed. Consecutive rows with matching geometry and
  a gap within `GRID_GAP` are one `grid` run.

Each run is a `space` object. Assembly decides whether it is the part's own space, a space inside the piece, or rules
drawn as printed ([5_assembly.md](5_assembly.md#answer-space)).

**Working notes.** Furniture's `workingNote` glyphs are claimed `NOTE`, a `note` object per baseline. A note printed as
the last paragraph of a text is set apart by the text step ([below](#working-notes-in-a-text)).

## Text: lines and sections

`claimTexts` builds text from unowned glyphs: `lineRecords`, `buildSections`, then on a paper `workingApart`. Each
section is a `text` object, given the underlines and formulas its runs hold.

`TextCtx`: the document's run context (`textContext`), formulas, table cells, the column's right edge, drawings and
vertical rules, the upright strokes that end a line's room, and the drawn lines that cut a line.

### Line records

`lineRecords(pg, mask, ctx)`:

- The page's lines through the mask. Each formula sits on its line; lines on one baseline join where a formula leaves no
  gap of `APART`.
- Each line is cut into chunks ([1_reading.md](1_reading.md#chunks)). Each chunk's runs make a **record**: glyphs, runs,
  baseline (a chunk with nothing on its line's baseline takes its own, `lifted`), `x0`, `x1`, top, bottom, direction,
  and `own`: its own baseline where that lies `BASELINE` or more off it (`ownBase`: its formulas' and full-size level glyphs'
  median, on the baseline most of them share, of equals one its text stands on, then the lowest; else its lowest level's; a turned chunk none). Lines are joined by `baseline`, then set on `own`: a
  run of words raised off its line, a text sharing a page line with a fraction's denominator.
- **Alone:** its line has one chunk, or it is first and the others lie beyond a rule or are marks (`MARKLIKE`). Only
  alone records join others.
- **Its right edge:** in a cell (the smallest holding the line: a table in a cell is the cell's), the cell's right less
  the line's inset. Elsewhere the first upright stroke beside the line, `RULE_CLEAR` short of it: an upright rule, or
  a side of a rectangle drawn round text (`uprights`; never a diagram's stroke, which would widen an atom to its bond). Failing that the column edge (`right`),
  only for a line that ends within it; else none, keeping every break hard. A region under `COLUMN` of its page is a
  column of two: `columnEdge`.
- **Hanging labels:** exactly two records, a `LABEL` then its text, within `TAB[1]` + 0.3 em and on one baseline
  (`BASELINE`: a step's number printed raised apart from its bullet keeps its own), are one record: label, `tab` run,
  text. `hang` is the text's start.

### Sections

`buildSections(pg, recs, ctx)` takes records by (baseline, x0). A level, alone record continues the first of the latest
sections whose model carries on to it:

- the last line is alone, same direction and same cell;
- the step from the model baseline is `layout.step(runs, style)` within `STEP_TOL`: a line; or that plus the paragraph
  step: a new paragraph. The paragraph step is set once (0 for lists a line apart, `ps: 0`). The model baseline is
  predicted from the paragraph's first line, so an error is not inherited. A text set at one of the document's other
  `steps` carries it as its own `lf`, kept in points (`target`, [5_assembly.md](5_assembly.md)). So does a text whose
  first line breaks soft to its second at any step under `WRAPPED` em, with words either side of the break and a third
  line following at that step: the break shows they are one paragraph, the run that the step is a line's. Its `lf` is
  the run's mean step, so the first step's rounding does not drift down the lines (old Higher Mathematics schemes' notes, 1.5 em apart,
  a step the text profile never counts as a line's; not a paragraph's gap after a line ending near the edge). A text's
  lines of one size printed at exactly one step (`EVEN_STEPS` steps within `EVEN`), at least `OWN_MIN` off the
  document's (past half its grid's rounding), keep it as their `lf`: while joining, ahead of a line at the document's
  (a play extract's tighter lines), else once the text is whole. Its paragraphs' gaps as exact, less their lines' step,
  set its own `ps`;
- it starts at the section's left within `STEP_TOL`, or at its hang;
- nothing is printed between the two lines;
- in a multiple-choice piece, neither is a lone option letter, and the new line is not beside one.

A break is **soft** (`lb`) where the next line's first word, after the print's word space, would not have fitted before
the section's edge, and the last line ends near that edge. Every other break is **hard** (`br`). The section's `x` is
its first line's start, `y` its first baseline less the first-line offset, `w` the edge less `x`, else its longest line.

### Justified paragraphs

A paragraph is justified (`align: "j"`) when its lines but the last end level, its last is no longer, some line's spaces
are stretched or squeezed (`spacing`: past twice a tracking of `SPACING_TOL` or more set on the line's letters, which
each gap holds after a word and after its space), and the level lines stand at an edge: within 4 em of the column or
cell edge, level with another line, or all stretched. Where its last line is level and stretched too, `ja`. A lone line
of three spaces or more, all stretched, is `ja` too (`wordGaps`) when it is its text's only paragraph or ends at its
width. A line a forced break ends short of the others closes a block of lines as the last does, judged as it is and kept
forced (the site fits no such line); its other breaks are made soft. Paragraphs justified to edges an em apart are
separate texts (`measuresApart`).

Then each paragraph's tracking and kerning: `track(lines, align)` without pairs of unknown kerning; the kerning read
(`kerning`, `paraKern`, or `docKern`); `track` again. An unjustified paragraph then has its odd spaces set as printed
(`asPrinted`).

### Turned and mirrored text

A section whose first line is not level gets `rot`, about its box's top-left. A one-line text set leftwards with its ink
above its baseline and no formula is mirrored: set upright, characters in page order, brackets mirrored.

### Working notes in a text

`workingApart` (paper only): a text whose last paragraph or line is "Space for working" alone (`WORKING_ALONE`) is
split, so assembly finds the space under it.

## Runs

`runs(pg, lines, chunk, ctx, ph)` turns a chunk's glyphs into styled runs ([../format.md](../format.md)). Private fields
for the checks: `_g`, `_t`, `_ts`, `_tk`, `_ms`. Neighbouring glyphs alike are one run; a formula is its own run.

### Attributes

| Attribute | Rule |
|---|---|
| `b`, `i` | The font's flags |
| `sup`, `sub` | The line's levels. A chunk all raised with nothing on its baseline is set where printed; text near a formula's baseline stands on it |
| `size` | Where it differs from the style's by 0.05 pt (0.3 for a script) |
| `sx`, `sy` | A glyph printed scaled: the other axis its scale |
| small caps | House-face capitals at `SMALL_CAPS` of sqa-font's width are set at their share of the size |
| `color` | Where not black |
| `u` | Under an underline rule |
| `font: "code"` | A code face at its size: sqa-code; `"serif"` where that face is a Times |
| `font: "serif"` | Times on a house paper, an old scheme's Times body, a diagram's serif text, where sqa-serif has the character |

A word space after code is the text's. A space after a script takes its base's style.

### Spaces

- **Special spaces.** A space stands for the special space its gap matches: sixth, eighth, hair, and en and em beside an
  equation's sign. Else the fewest that add up (`spacesFor`), its word space that of the face drawn (`wordOf`). A gap is
  measured in the em it is drawn at.
- **Spaces left out.** No space printed but a gap past `MISSING_SPACE`: one is put back. An operator's two gaps are
  judged together: narrower, alike and past the line's own letter spacing, the sign is set apart in fixed spaces. A
  decimal point between digits never gets a space; one set apart keeps its room as tracking (`_own`). A kept glyph of an
  unknown face (`foreign`) keeps its printed advance so. A space put back is as printed where narrower than `NARROW` or
  wider.
- **MathType's padding** (house papers): beside a formula, a gap `PADDING` past the line's word space is a word space
  and fixed spaces.
- **A justified line's stretch.** With `LINE_GAPS` other gaps alike, each is judged against their median: wider, a word
  space and fixed spaces; narrower, fixed spaces only; alike, word spaces. In a line not stretched, a space `WIDER` past
  a word space is as printed.
- **As printed** (`asPrinted`): a single space `WIDER` off a word space, beyond tracking, in an unjustified paragraph.
- **Stray spaces.** Under `STRAY` of its letters' size, or with under `NO_ROOM` between them, it is none.
- **Spaces together** in less room than `NARROW` of a word space: the first stands for the gap, the rest are none.

### Characters

Characters stay as printed, but:

- a Greek capital typed in a Latin word becomes the Latin letter (`TWINS`);
- a character sqa-font lacks takes its lookalike: Ʌ → Λ, Ʃ → Σ, ➔ → →, ⚫ → ●, ◼ → ■;
- a Word equation's letter in a text ("𝑘𝐽") becomes its letter, bold or italic, in sqa-serif;
- a sign at its second width is the sign and `VARIANT` (U+FE00): ×, − and ° in the house face, a raised "·", and in a
  `serif` run =, +, ×, ± (`HEAVY`) and / (`HEAVY_WIDE`) ([../fonts.md](../fonts.md)).

### Tracking

`track`, in thousandths of an em, is how much further apart letters printed than the site's face sets them.

- `pairGaps` measures each pair beyond its advance and kerning (`_t`); Trebuchet MS's pairs at spaces apart (`_ts`); an
  InDesign house paragraph's strongly kerned pairs both ways (`_tk`) until its kerning is known.
- `track(lines, align, kerned?)` sets, per face drawn, the pairs' median over `TRACK_PAIRS`, where at least `TRACK_MIN`.
  A long line differing by `LINE_OWN` keeps its own. A run in sqa-scheme takes none: it is on Trebuchet MS's own widths
  ([fonts.md](../fonts.md#building)).
- `runs()` tracks each chunk, then `buildSections` each paragraph. The writer keeps the paragraph's value and a run's
  only where it differs.

### Kerning

`kern: 0` marks a paragraph printed without kerning.

- **A house document**, per paragraph: `kerning` counts pairs printed plain and kerned. `paraKern`: plain `UNKERNED` or
  more and none kerned is unkerned; both is mixed, kept kerned (`_mixed`); else kerned.
- **A re-set document** is decided once (`docKern`): under `DOC_PAIRS` or at most `DOC_PLAIN` kerned is unkerned;
  `DOC_KERNED` or more kerned; between, mixed, kept kerned. A house-face document is decided so where unkerned
  (`houseKern`); else per paragraph.

## Figures

`claimFigures` gathers members and `figures(items, texts, placing)` clusters them.

**Members:** drawings nobody owns, boxes grown by half their stroke; pictures, except those read as characters (on a
scheme, a picture across a row's edge gives the row its part inside); on a paper, drawn-text glyphs still the page's,
which stay furniture in the ledger and are drawn by the figure's file.

**Clusters.** Members within `GAP` are one cluster (union-find over a grid). Clusters whose boxes come within `GAP`
merge.

**Labels.** A text is a figure's when its ink reaches it.

- What reaches nothing:
  - the figure's outline: a box round all the rest, drawn as one or as four rules along its sides, or a fill behind it
    all (a band), peeled while one is left round what is inside it; and the rules across all of it one way only, its
    columns or rows (a table's grid, both ways, reaches);
  - a box round any text: a frame round a passage, a band behind a heading, a boxed word (a box round nothing, a key's
    symbol, is its own content);
  - a picture, beside it (it reaches what lies on it).
- A line alone (a rule, an answer line, a bond), however short, reaches the texts past both its ends, a bond's atoms,
  never one beside it. Any other figure no bigger than `DOT` em both ways reaches nothing.
- Otherwise a text is reached when the ink shuts it in (a crossing over, under, left and right of it), is within
  `REACH` em of its strokes, or it lies on a filled shape or picture; when it touches a reached text (over or under
  within `STACK` em and overlapping, or beside on its line within `JOIN` em, no ink between); and, for a drawing (a
  curve, a slant, a picture), when its block's nearest thing is the figure's ink (a turned block's, its ink or a label),
  within `FAR` em (an axis's title past its values). A turned text is measured by its page box.
- The body is no figure's unless shut in or pointed at (a stroke's free end within `REACH` em, the text past it; an end
  another stroke meets at an angle, a table's rule's, is not free): a block (texts touching, no ink between) starting
  within `START` of a column's start (the text after a slot on its line, at its tab: within `TAB[1]` + 0.3 em, never a
  figure's label printed level with the number).
- A text two figures reach is the nearer's.
- `alike` narrows this: same cell or none; an option's letter is never a label; an option's value labels only a figure
  reaching its line.
- For review: `far` (beyond `LABEL_FAR` of the figure's box) and `long` (`LONG_LABEL` words).

A figure's `cluster` is its members' box, its `box` that grown by `PAD` with its labels'.

## Objects in cells, and a scheme's own rules

**Objects in cells** (`placeInCells`). Every object but frames and labels, and the slots, goes into the smallest cell
holding its centre; a table only into a larger table. Two stay the frame's: a figure or table past its cell by
`FIG_OUT`, and a text past a side by `CELL_PAST` where no rule stands by its lines.

**A scheme's own rules** (`schemeRules`). Each `frame` object's rules no table draws become `shape` objects (`asLine`).

## Option letters

`options.ts` decides which lone letters are options; the groups are made in assembly
([5_assembly.md](5_assembly.md#multiple-choice-options)).

- `optionLetter(text, keys)`: one of the course's letters alone; Symbol's Α, Β and Ε read as A, B, E.
- `chooseLetters(cands, keys)`: one of each key, in order along rows or down columns: one column, else two, else any.
  Printed twice, the choice spanning least height. Over eight candidates is a diagram's lettering. A lone letter strokes
  end at running two ways is a structure's atom, no candidate.

The letters keep figures from taking them as labels and the text step from joining them.

## Seeing what it decided

| Command | What it shows |
|---|---|
| `node pipeline/tools/explain.ts --course C ID claims [--piece K]` | Items by owner and reason, and unclaimed |
| `node pipeline/tools/explain.ts --course C ID rows [--piece K]` | Each piece's rows, lines and chunks |
| `node pipeline/tools/explain.ts --course C ID why SELECTOR` | The rule decisions that touched a glyph, drawing or area |
| `node pipeline/run/cli.ts census --course C` | How often each rule fired: few questions is a hand fix in disguise |

The `claims` stage writes each side's `members`, `furniture`, `outside`, `slots`, `conflicts` and `lost`. Traces:
`slots.*`, `shared.merge`, `tables.grid`, `tables.frame`, `formulas.formula`, `decorations.underline`, `answers.*`,
`sections.*`, `figures.*`, `objects.*`. Tests: `pipeline/test/structure/`.

## Pitfalls

- **A conflict is a bug.** Never unclaim an item for a later step: change the order or what the earlier step accepts.
- **`PENDING` must be given**, or coverage reports it lost.
- **Two readings of a region.** `ours` reads a border item in both rows, but the ledger gives it one owner; the second
  draws it through `alsoDrawn`.
- **Rules never merge parts.** Only a shape, picture or unruled cell does.
- **Pale rules make no table.** A grey grid is left to figures.
- **Answer runs need `"answer_space": "ruled"`** and reach a fixed share of the page (`EDGE`), not the measured column.
  A ruled course with narrower lines finds none.
- **Drawn text is a paper's.** On a scheme it stays furniture and no figure draws it.
- **A scheme without a measured column edge** keeps every break hard, so its paragraphs do not re-flow in the editor.
- **Options are not grouped here.** A multiple-choice piece is told by `mcq`, on the paper only.
