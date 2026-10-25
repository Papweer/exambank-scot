# Marking schemes as printed (design, 2026-10-19)

The user, 2026-10-19, after AH Mathematics' schemes came out a mess (Commonly Observed Responses cut off or
missing, missing table lines, overlapping question numbers, broken columns): "Each marking scheme should match the
original format for that subject, so if the format of the marking schemes needs to be changed from subject to
subject it should be", and "have a look at the various marking scheme layouts from different subjects so that you can
design a new system that could support all of them".

## What the subjects print

Surveyed from the 2025 marking instructions of 33 courses (sciences, mathematics, computing, the technologies,
business, the social subjects, the arts, PE, Care) and the older schemes the site has (old and revised Higher and AH
Physics, old AH Mathematics):

- **One Word table, in many shapes** (every current course but Accounting): a grey header row repeated on every page
  ("Question" over three narrow label columns: bold "1.", "(a)", "(i)", "(A)" stacked under "(ii)"), then the
  subject's own columns: Expected response | Max mark | Additional guidance (sciences, technologies, PE, Dance,
  Photography); Generic scheme | Illustrative scheme | Max mark (mathematics, statistics, applications); General
  marking instructions for this type of question | Max mark | Specific (or Detailed) marking instructions (the social
  subjects, Care, Media); Specific marking instructions | Max marks (Art and Design); Question | Answer | Mark
  (multiple choice). Portrait (510 pt) or landscape (757 pt); widths differ by subject and drift by a few points from
  page to page and question to question.
- **What a row holds**: one lowest part, its max mark bold at the top; inside the cells: bullets (•¹ with mark
  numbers), "OR" lines, right-aligned "(1)" or "(1 mark)" tags, level descriptors, example answers per mark,
  "Any 3 from" lists, raster images and graphs (some wider than their cell, the column rules stopping above them),
  drawn maths, code, nested ruled tables (History's source tables with shaded headers, Computing's trace tables and
  query grids, Business and Economics' "whereas" tables with rotated text, Art's three kinds, truth tables, results
  tables), guidance set level with the line it qualifies (position carries meaning).
- **Rows across the table**: Mathematics' "Notes:" and "Commonly Observed Responses:" (Higher's with grey title
  strips and a two-column grid of candidates), Art's banners ("All candidates will answer this question") and
  total rows, bands across the content columns (Computing's example code, diagrams), "(continued)" strips.
- **Continuations**: the header repeats; the next page's first row repeats the number, or not, or prints
  "(continued)"; long rows split with empty cells beside the continued one.
- **Older formats**: pre-2013 physics (a title box, "Sample Answer and Mark Allocation | Notes | Inner Margin |
  Outer Margin", labels inside the answer cell, marks ½ at the right of each line, a double rule under the header);
  2013-15 (Times, "Expected Answer/s | Max Mark | Additional Guidance", the question's text in the answer cell, merged
  number and total columns); old AH Mathematics 2007-12 (no table: number at the left margin, working line by line,
  marks at the right margin, a rule between questions; 2010-12 a "Marks awarded for" column); old AH Mathematics
  2013 (the question printed again over its answers, its labels bracketed, "(a) Find A².", the answers' rows labelled
  bare in the label column, "a": the bare ones mark the rows, `pipeline/index/labels.ts` `reprinted`, the reprint
  the lead row).
- **Accounting**: printed spreadsheet ranges, no table header, hairline grids, red marks and ticks, double rules
  under totals, a scale of its own on each page.

No column model fits all of this; the current one (a body right of synthesised label columns, columns given roles,
only vertical rules kept, label-like text in the label columns dropped) breaks AH Mathematics' notes, numbers and
lines and cannot take most of the rest.

## The design: a scheme is drawn as printed

1. **A marking piece is a frame of the full printed width**, like a question's piece: everything printed in the
   part's region at its printed place (texts with their formulas, images and figures, nested tables), **its lines**
   (every rule: table borders, the lines between a row and its notes, short rules between alternatives, double
   rules; width, colour and dash) and **its fills** (header shading, shaded cells), the label columns included.
2. **Labels and marks are slots where printed**: the question number and part labels become label slots at their
   printed places (filled when drawn, so a built paper renumbers them); the max mark a marks slot, as now. Note
   numbers, bullets' mark numbers and the rest of the text stay text.
3. **The header as printed**: each question carries its scheme's header row as printed on its first page (titles,
   shading, rules), drawn once over its rows; a scheme without one (old AH Mathematics) has none. Headers
   repeated on later pages and the page's furniture are left out.
4. **Rows stack**: a question's pieces in part order, each piece's regions (a page break) stacked as a paper
   piece's are; a "(continued)" strip that only repeats labels is page furniture.
5. **The renderer draws what is stored**: frames, lines and fills, slots filled; it builds no columns, titles or
   rules of its own. Every subject's look is data, so a new subject needs no renderer code.
6. **Re-setting** (sqa-font) works as on question pieces: texts keep their places and breaks, held inside the lines
   around them.
7. **Marks for practice** come from the marks slots, as now.

Kept from today: the house font and the modern scheme's 0.5 pt rules where the paper's are hairlines; formulas as
LaTeX; figures as files.

## Decided by the user

- Older papers' schemes are drawn as printed too (their own column titles, title boxes and margins; old AH
  Mathematics with no table), except that the old schemes' outer-margin question totals stay out, with their column
  (the user, 2026-10-14, kept 2026-10-19): the table ends at that column's left rule.
- Old schemes' labels are shown in the house form ("8.", "(c)", "(i)"), their narrow label columns widened into the
  answer column's spare room (the user, 2026-10-24; `pipeline/reset/labelcols.ts`).
- Content shared between parts (a figure or text printed across their border, two parts in one printed cell) merges
  those parts into one frame, drawn combined with no highlight; nothing else merges (the user, 2026-10-22).

## As built (2026-10-19; the TypeScript pipeline since)

The design above, in the converter (`pipeline/assemble/schemegrid.ts`, `scheme.ts`; `docs/rewrite/design/stage2-assembly.md`)
and the site (`site/js/core/scheme.js`):

- **Data** (docs/data_format.md, "Marking schemes"): `ms` maps each part to a frame `{w, h, objects, source,
  marks}`, as a question's piece; `ms_head` is the header row's frame. Rules no table draws are `shape` lines
  (`x, y, w, h, stroke, color?, dash?`), shading is `shape` rects (`fill`). A table printed inside a cell is that
  cell's child. The renderer stacks the header and the pieces, draws them as pieces are drawn and fills the slots:
  the question number in the first number slot only, labels from the parts (relabelled in a built paper), a lone max
  mark from `marks`. Nothing about columns or titles is in the renderer.
- **Across pages and rows**: a row run on over a page break is one row, its next region joined at the last one's
  rule; a picture in a cell merged across rows is cut at their border, each row drawing its part (one within a row's
  height is the row's by its centre, however small: old AH Chemistry 2010 Q8's ⇌ drawn in strips 0.3 pt tall);
  tables and rules within 10 pt of the first row table's edges are set on them (Word's indents, odd and even pages'
  tables), a table moving whole and growing, never narrowing (the user's review, 2026-10-22).
- **Rules**: every rule a region prints is drawn, by its table (exact segments) or as a line; a rule on the line
  between two parts' regions is the upper part's bottom border and, stacked, the lower part's top; a column rule
  running on from one part's region into the next is drawn by each for its own length. Column rules drawn line by
  line still make a table (measured together, `structure/tables.ts`).
- **Frames line up**: x = 0 is the leftmost rule in every frame of a question, the header's too; a frame reaches
  left of it (`x0`) for working printed there (old AH Mathematics 2010-12, left of "Marks awarded for").
- **Labels as printed**: "(b)(i)" printed over a row is a slot for (b) and one for (i) side by side; labels keep the
  scheme's weight (bold in the old physics schemes).
- **Marks**: the max mark is the marks slot's; a piece marking its lines (old AH Mathematics) shows each mark as
  printed text and takes its max mark from the paper ("2,2" summed) or the question's total.
- **Merged parts**: parts whose printed content crosses their border (one cell spanning their rows: the old
  chemistry and physics schemes' answers to (i) and (ii) together) are one frame under the first part's key, the
  others `{"same": first}`; the frame has no mark of its own, each marks slot showing its own part's. The site draws
  it wherever any of its parts is shown (a part kept alone in Practice or a built paper keeps the whole frame), and
  the editor edits it under its first part. 184 merged parts in 135 questions, almost all scheme rows of the old
  chemistry and physics papers (`docs/data_format.md`, `pieces` and `ms`).
- **Old outer margins**: cut from every piece and the header at the margin's left rule (the user's decision above).
- **Re-setting**: a frame's texts stay within the rules beside them, set up to a fifth smaller rather than crossing
  one; a nested table's rows grow with its text and its cell's row with it.
- **Editing**: a scheme piece is edited as a frame (the editor's objects, tables and slots); a new row copies the
  previous part's table grid with one empty row.

Checked against the originals on the review page (tools/devsite/review.html, "ms" side) for samples of every
course and format: modern grids with nested tables and graphs, revised and old physics with their margins, old AH
Mathematics without a table.
