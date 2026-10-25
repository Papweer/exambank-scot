# Stage 2 design: claims and structure

Part of the rewrite's detailed design (`README.md` in this folder). It builds on `architecture.md`, the stage 1
designs and `run-and-tools.md`. The analysis behind it is appendix d (all of it), with
b part A for chunks and e for what assembly expects.

## 1. Scope

**Covers** a question's regions, from page items to structure objects with their printed boxes:
- the claims ledger;
- region membership;
- slots;
- tables;
- decorations (underlines, rings);
- answer space and working notes;
- text sections and runs;
- options;
- figures;
- parts merged where printed content crosses their border (plan 4.7);
- the claim order, in one function.

It ends where assembly begins (`stage2-assembly.md`): assembly places these objects in frames and writes them.

**Replaces:**

| Python | Lines |
|---|---|
| `slots.py` | 151 |
| `runs.py` | 319 |
| `tables.py` | 342 |
| `answers.py` | 154 |
| `options.py` | 244 |
| `figures.py` | 194 |
| `sections.py` | 418 |
| `assemble.py`'s claims and table, answer-space and figure passes | about 450 |
| coverage's own region logic in `checks.py` | about 85 |

About 2,350 lines. The estimate is about 2,100 lines of TypeScript.

**Formulas.** Text can only be claimed after formulas. Stage 2 runs the nine courses whose `course.json` says
`"formulas": false` (Computing Science, Graphic Communication, Design and Manufacture), where the formula step claims
nothing. Stage 3 fills that step in (`stage3-formulas.md`) without changing the order.

## 2. What the papers and today's code showed

- **The claim order is real but implicit.**
  - Python finds table grids twice per region with different inputs (`sections.py:129-130` without the scheme flag,
    `assemble.py:196` with it) and a third time for the scheme header.
  - It finds underlines twice per region and once per page.
  - It patches overlaps afterwards (`texts - tables_d - formula_d`, `assemble.py:570`).
  - Furniture reasons are read back as strings in three modules (appendix d §1.1-1.2 gives the full order).
- **Shared content** (measured from the page caches of all 16 courses; plan 4.7). Content crosses a part border in
  five places:
  - **two scheme drawings:** Higher GC 2016 Q1 (f)(i)-(ii)'s knob, and old AH Physics 2007 Q3 (b)(i)-(ii);
  - **one paper drawing:** Higher GC 2026 Q5's flyer;
  - **two scheme cells printing two parts:** N5 Computing Science 2015 Q16 (c)(ii)-(iii), and Higher GC 2025 Q5
    (c)(ii)-(d). Both are drawn today with a rule between the parts that the paper does not print.
- **Figures in table cells.** 55 of 169 scheme figures in Higher Physics have their labels as cell texts, because cells
  take text before figures form (plan section 12, bug 6).
- **Options drawn as structures in a grid** (AH Chemistry's multiple choice) and letters labelling a graph's curves
  (revised Higher Chemistry 2014) are the known issues that options by cells fix.
- **Heavy regions.** Higher 2023 P2 Q9's region holds about 10⁵ drawings, and `sections._between` scanned them all for
  each join. Graph paper is 34,451 rule pieces (rule lines chain them, `stage1-text.md` 5.4).
- **Sizes:** a median page holds about 700 glyphs and 50 drawings. Algorithmic choices matter on a few heavy pages; on
  the rest, the cost was Python's.

## 3. Files

```
pipeline/structure/
  claims.ts       the ledger: owner and reason per item; conflicts; also-drawn list; coverage queries       ~150
  regions.ts      region membership for a question's pieces: one winner per item                             ~110
  shared.ts       parts merged where printed content crosses their border                                    ~120
  slots.ts        number, labels, marks (index/marks.ts and index/labels.ts underneath)                    ~120
  tables.ts       grids from rule chains; the scheme frame's rules; cells; dimension and extension lines   ~330
  decorations.ts  underlines among unclaimed rules; rings                                                    ~90
  answers.ts      ruled answer space (lines, boxes), working notes, the space style                         ~200
  sections.ts     line records -> text sections with each line's right edge known                           ~320
  runs.ts         chunk -> runs with packed attributes; spaces, tracking, code                               ~260
  options.ts      option cells, groups, row keys                                                             ~180
  figures.ts      clusters, labels, figures in cells                                                         ~180
  region.ts       claimRegion(): the claim order for one region; claimQuestion(): pieces, merges, objects  ~200
```

## 4. Data

### 4.1 The ledger (`structure/claims.ts`)

```ts
export const ItemKind = { GLYPH: 0, DRAWING: 1, PICTURE: 2 } as const;
export const Why = {
  FURNITURE: 1, SLOT: 2, OUTSIDE: 3,            // OUTSIDE: belongs to another piece's region
  TABLE: 4, FRAME: 5, FORMULA: 6, UNDERLINE: 7, RING: 8, ANSWER: 9, NOTE: 10,
  TEXT: 11, FIGURE: 12, SHAPE: 14, IMAGE: 15, CELL: 16, OPTION: 17,   // (drawn text stays furniture: its figure draws it)
} as const;
export interface PageClaims {
  page: number;
  glyph: Int32Array; glyphWhy: Uint8Array;      // owner: object id (−1 none); sized to the page's glyphs
  drawing: Int32Array; drawingWhy: Uint8Array;
  picture: Int32Array; pictureWhy: Uint8Array;
}
export class Claims {
  constructor(pages: PageModel[], furniture: FurniturePage[]);   // the furniture layer is copied in first, read-only
  claim(kind: ItemKind, page: number, id: number, owner: number, why: Why): boolean;   // false + a conflict if owned
  owner(kind: ItemKind, page: number, id: number): number;
  why(kind: ItemKind, page: number, id: number): Why | 0;
  alsoDrawn: { kind: ItemKind; page: number; id: number; by: number }[];   // shared draws, not claims
  conflicts: { kind: ItemKind; page: number; id: number; owner: number; refused: number; why: Why }[];
}
```

- **Linked items.** Claiming a glyph claims its `ring` drawing, and a glyph read from an outline (`outline`, stage 1)
  claims its drawing. Each is claimed with the same owner.
- **Sizing.** Arrays are allocated per question per page and reused across questions in the worker: 100k drawings is
  500 KB.
- **Object ids** are dense integers per question, the same ids the export's objects get (`o<k>`).

### 4.2 Structure objects (`structure/region.ts` output)

Objects carry page coordinates and their claimed items. Assembly turns them into frame coordinates
(`stage2-assembly.md`).

```ts
export interface Obj { id: number; kind: ObjKind; page: number; box: Box; items: ItemRef[] }   // box: printed, page coordinates
export type ItemRef = { kind: ItemKind; id: number };
export interface TextObj extends Obj { kind: "text"; section: Section }                        // sections.ts
export interface SlotObj extends Obj { kind: "slot"; slot: "num" | "label" | "marks"; part?: string; text: string; steps?: number[] }
export interface TableObj extends Obj { kind: "table"; xs: number[]; ys: number[]; cells: Cell[]; rules: RuleRef[]; frame: boolean }
export interface Cell { r: number; c: number; rs: number; cs: number; children: number[] }      // object ids, after figures
export interface FigureObj extends Obj { kind: "figure"; labels: number[]; far: boolean; long: boolean; pictures: number[]; drawings: number[]; glyphs: number[] }
export interface OptionGroup extends Obj { kind: "options"; keys: string[]; cells: { key: string; box: Box; children: number[] }[]; rowkeys?: string[] }
export interface SpaceObj extends Obj { kind: "space"; style: SpaceStyle; lines: number[]; box2?: Box }
export interface ShapeObj extends Obj { kind: "shape"; shape: "rule" | "rect"; fill?: number; stroke?: number; width: number }
export interface ImgObj extends Obj { kind: "img"; picture: number }                            // a picture standing alone
```

## 5. Algorithms

### 5.1 Region membership (`structure/regions.ts`)

For one side of a question: its pieces (`QuestionSpec.pieces` or `msPieces`, after merges, 5.11), each with regions
(page, rect).
- **Glyphs** by their box centre; **drawings and pictures** by their box (cut to the page).
- An item whose centre lies in exactly one piece's region belongs to that piece.
- **Edge items.** An item whose centre lies within `EDGE` (1.5 pt) outside regions goes to the nearest region by
  distance. Ties go to the earlier piece in the question's order: one winner, never two. That fixes appendix d's
  finding 6(d).
- **Large items.** A drawing or picture larger than its region (graph paper into the margin, a page-sized picture)
  belongs to the region holding its centre. The index's rule B already widened that region (`stage1-index.md` 5.4).
- **Other questions' items** on the page are `OUTSIDE` for this question: claimed so, never content, and not lost.

### 5.2 The claim order (`structure/region.ts`)

```ts
export function claimQuestion(ctx: QuestionContext, side: "paper" | "ms"): SideObjects;   // pieces, merged parts
export function claimRegion(r: RegionCtx): Obj[];                                         // one piece's region
```

**Per question side:**
1. **Furniture:** the document's furniture layer is copied into `Claims` (read-only reasons).
2. **Slots:** number, labels, marks (5.3), claimed as `SLOT` with their slot object.
3. **Membership:** each item's piece (5.1). Items of other pieces are left to those pieces.

**Per piece region, in this order:**

| # | Step | Claims | Python today |
|---|---|---|---|
| 4 | **Tables**: one pass, with the scheme flag on the scheme side | the grid rules (`TABLE`), the scheme frame's rules and junctions (`FRAME`) | tables pass 1 + pass 2, `_head`'s pass, `_table_rules`, `_junctions` |
| 5 | **Formulas** (stage 3; none in stage 2's courses) | formula glyphs and drawings (`FORMULA`) | `maths.formulas` on `ds - taken` |
| 6 | **Decorations**: underlines among *unclaimed* horizontal rules; rings | `UNDERLINE`, `RING` | `underline_rules` ×3, `_claims` |
| 7 | **Answer space** (ruled courses): lines and boxes; working notes | `ANSWER`, `NOTE` | `answers.runs`, `_working_apart`, `_answer_spaces` |
| 8 | **Text**: line records from *unclaimed* glyphs → sections, with tables' cells known (each line's right edge) | `TEXT` | `sections._line_records`, `_build`, `fit` |
| 9 | **Figures**: unclaimed drawings, pictures, drawn-text glyphs (furniture's, drawn by the figure), clustered; labels | `FIGURE`, `IMAGE` | `figures.figures` |
| 10 | **Objects**: cells take the objects inside them (after figures), then option letters, figure labels, option groups | `CELL`, `OPTION` at object level | `assemble._tables`, `options.options` |
| 11 | **Rule shapes**: unclaimed scheme rules and shading become rect and rule shapes (the header's already are) | `SHAPE` | `assemble` 549-556 |

**Afterwards:**
- **Leftovers.** Items left unclaimed in the region are recorded for coverage (`checks.coverage`): lost.
- **Conflicts** (a step trying to claim an owned item) are recorded for the structure check. By construction each is
  a bug to fix, not a reported question.

Each step reads every item of its region as context, but claims only unclaimed ones. Python's `exclude`, `claimed`,
`taken` and `keep` parameters go.

### 5.3 Slots (`structure/slots.ts`)

```ts
export function slots(spec: QuestionSpec, docs: Docs, marks: MarksReader): SlotObj[];
```

- **The number:** the glyphs printed in the index's number box (padded 0.5 pt), in page order.
- **Labels:**
  - each part's index `lab` box. The index takes boxes from glyphs, so `slots._label_glyphs`' "a glyph off" fallback
    goes;
  - a label printed for two rows ("(b)(i)" over row b.i) splits into its parts' labels, each on its own glyphs
    (`_label_parts`, `parseLabel` from `index/labels.ts`).
- **Marks:** `index/marks.ts`'s reader and attribution (`stage1-index.md` 5.7). The same rule decides the index's
  facts and the converter's slots, so:
  - `slots.py:128-146` and its `CLOSE` override list go;
  - a digit under `SCRIPT_MAX` (0.8) of the body size is a script, never a mark.
- **Scheme slots:**
  - the number from the scheme row's number;
  - marks from the "Max mark" column's numbers in the row (the scheme grid, `stage2-assembly.md` 5.2, reads the column
    once per page).

### 5.4 Tables (`structure/tables.ts`)

```ts
export function grids(r: RegionCtx, opts: { scheme: boolean }): TableObj[];
```

From the region's rule chains (`stage1-text.md` 5.4), not pieces, each split where a gap exceeds `TOUCH` (1.6 pt),
the end rule Python's tables used.

1. **Candidates.** The region's horizontal and vertical chains, solid, with rules that are:
   - no thicker than `THIN` (2.5 pt) and at least `MIN_RULE` (2 pt) long;
   - not white, light (each channel ≥ `LIGHT` 0xA0) or coloured (channels `HUE` 0x50 apart). A thin filled box's fill
     counts too (as `answers._black` tests it).
2. **Not tables.** Dimension lines (`_arrowed`) and extension lines (`_extensions`) drop out first. Arrowheads are
   filled shapes under `HEAD` (8 pt) each way, black, grey or red, with rule ends within `AT_HEAD` (1.5 pt). AH CS 2023
   Q4's UML is still a table: its heads are white.
3. **Components.** Chains that meet (an H and a V crossing or touching within `TOUCH` 1.6 pt, or collinear
   continuations) are found by a sweep over x with an interval index of horizontal chains, not 6 pt buckets.
4. **Vertical chains end to end** at one x are one rule, unless a row rule passes through where they meet, or they meet
   on the grid's top or bottom border (`tables._runs`, now a filter over chains).
5. **Equal-height uprights** (a scheme row whose borders lie outside the region) join only on the scheme side. On the
   paper side they can join a diagram's parallel plates (appendix d's finding 6(b)).
   - Instead of joining at any distance, the region's top and bottom count as virtual borders for rules running past
     them.
6. **A grid** (`_grid`):
   - **Edges.** Column edges are x clusters (1 pt) of the uprights; row edges are y clusters of the horizontals.
   - **Real edges.** An inner edge counts only if at least `EDGE` (5%) of it is drawn.
   - **Division.** A cell side divides only if `DIVIDES` (50%) of it is drawn, so spanning cells (rs, cs) come from
     undrawn sides.
   - **Graphs.** More than `GRAPH` (14) column or row edges with few words make a graph's grid, not a table. Rule
     chains make this test cheap: graph paper is a few hundred chains.
   - **Stubs.** An upright shorter than `STUB` (25%) of the grid's longest is a neighbouring row's stub.
   - **Too small.** One column narrower than `NARROW` (20 pt), and rules no taller than `ONE_LINE` (20 pt) with none
     across them, hold no table. These are general, and stay.
7. **The scheme frame** (`opts.scheme`): the table's own borders (horizontal rules across all but a tenth of its width,
   `BORDER` 0.9) are split from inner grids.
   - It is one definition, shared with the scheme grid of `stage2-assembly.md` 5.2, which takes the frame's rules from
     here.
   - A column's rule down the page through several parts' regions is each one's (2026-10-25): an upright running
     through a region down `THROUGH` (half) of its height or more is among its rules though its middle is another
     region's, and the frame holding it in one draws it in the other too, each its own length (old AH Maths 2012 Q1's
     and Q7's scheme rules beside "(a)" and "(b)", missing; a graph's axis reaching over the border stays its own).
     AH Maths' rules failing 49 → 37.
   - `assemble._table_rules`' second definition (0.6 of the page, three uprights over 40%) goes.
   - A grid owns the rule pieces on its edges only where they reach into its extent (2026-10-24): an upright's piece
     below its last row (an old scheme's ruled band under a row's table, a mark "…" in it) had been the grid's, which
     draws only its rows, so no one drew it (AH Chemistry: line failures 344 → 133); now it is the scheme frame's.
8. **Cells.** Cell objects are created now; their `children` are filled at step 10 (5.10), after figures. Cell lookup
   is a binary search on `xs`/`ys`.

### 5.5 Decorations (`structure/decorations.ts`)

- **Underlines:** horizontal rule chains not yet claimed, solid (not dashed), lying `UNDER` (0.3 pt to 0.35 em) under
  the baseline of glyphs above them. They must be at least `UNDER_MIN` (2 pt) long and run no further than what stands
  over them.
  - A stepped rule (`rules().stepped`: an underline stepping under a subscript) is one underline, so `runs._joined`'s
    stepping case goes.
  - The underlined glyphs get the `u` attribute in their runs. The rule is claimed `UNDERLINE` with the text's object.
- **Rings:** a glyph's `ring` drawing is claimed with the glyph (4.1).

### 5.6 Answer space (`structure/answers.ts`; ruled courses)

As `answers.py`, on unclaimed drawings:
- **Lines:**
  - black rules no thicker than `LINE_W` (1 pt) and at least `MIN_LINE` (100 pt) long;
  - each reaches the writing area's right edge, now measured: within one em of the column edge (the text profile's
    `right`, or the marks column's left). That replaces `EDGE` (0.75 × the page width, about 446 pt);
  - one run's lines are no more than `STEP` (40 pt) apart.
- **Templates:** a glyph's foot within `ON` (9 pt) above a line is written on it; a label on the baseline to the left,
  within `LABEL` (150 pt), labels it ("Mantissa ____": a template, not space).
- **Boxes:**
  - empty boxes at least `MIN_BOX` (150 × 20 pt): a stroked rectangle, or four rules;
  - nothing inside but their own rules;
  - not framed by another drawing or a picture (a mock web page's frame is a figure).
- **The space style:**
  - `PITCH` (27.35 pt) and `TAIL` (24.85 pt) stay as the papers' measures;
  - a course may give its own in `course.json` (`answer_space`);
  - the style is measured from the run's top and its frame's x origin (`answers.style`).
- **Working notes.** "Space for working and answer" (the vocabulary's `workingNotes`) is claimed `NOTE` by the answer
  space step: one owner. It is no longer a furniture reason read back.
- **Use in the index.** The index's boundary pass uses `runs` (`stage1-index.md` 5.6), on the page model with no
  claims.

### 5.7 Text sections (`structure/sections.ts`)

```ts
export function lineRecords(r: RegionCtx, glyphs: Int32Array /*unclaimed*/, cells: CellIndex): LineRec[];
export function buildSections(recs: LineRec[], r: RegionCtx): TextObj[];
```

1. **Line records.** The region's lines (page lines through the glyph mask, `stage1-text.md` 5.5), each cut into
   chunks (`chunks(page, ids, ctx)`). Each chunk becomes runs (5.8) and one record:
   - `{glyphs, runs, base, line, alone, x0, x1, dir, page, top, bottom}`;
   - `alone` is true when the line has one chunk, or its later chunks are marks beside it (`_marks_beside`: "1", "½",
     "(2)", `MARKLIKE`) or stand in other cells.
2. **Hanging labels.** A line of two chunks, a label and its text ("•", "I", "1.", then a tab), is one record with a
   hanging indent (`_hanging`).
3. **The right edge of each line is known before building.**
   - A record inside a table cell (by its box, through the cell index) takes the cell's inner edge.
   - Others take the region's column edge: the text profile's `right` (measured on schemes too: `stage1-text.md`
     5.10). A scheme without a measured edge keeps every break hard, as Python left all scheme text outside cells.
   - So `sections.fit` and assembly's second `_section_object` call go, and scheme prose gets soft breaks where it
     wrapped.
4. **Building** (`_build`, `_step`, `_add`, `_soft`, `_finish`, unchanged in rule):
   - **Order.** Records go by (baseline, x0). A record continues the latest section whose model carries on to it.
   - **Steps.** A "line" step is within `STEP_TOL` (0.4 pt) of the predicted step (`layout.step(runs, style)` from
     `site/js/core/layout.js`). A "para" step is the predicted step plus the section's paragraph step.
   - **Start.** It starts at the section's left, or after a hanging label for a paragraph's next line, within
     `STEP_TOL`.
   - **Nothing between.** Nothing may be printed between the two lines over the earlier one's extent (`_between`,
     through the page index, not a scan).
   - **Multiple choice.** A lone option letter joins no text, and no other letter either. That is stronger than today,
     and `options.split_letters` goes.
   - **Breaks.** A break is soft (`lb`) when the next word would not have fitted before the right edge (`EDGE_TOL`
     0.6 pt, `NEAR_EDGE` 4 em), else hard (`br`).
   - **Justified paragraphs:** every line but the last at the edge within `EDGE_TOL`, with spaces stretched or
     squeezed (`_spacing`: the median gap 0.008 em off the space) → `j`. A last line fitted too → `ja`. A lone
     stretched line → `ja`.
   - **Turned sections** (rows not horizontal) get `rot`, about their box's top-left.
5. **Section shape** (to assembly): `{t: "text", x, y, w, paras: [{runs, hang?, align?}], page, region, ps?, rot?}`,
   with `lines` (its records) kept in a side table for checks.

### 5.8 Runs (`structure/runs.ts`)

`runs(chunk, ctx)` as `runs.py`. A run's attributes pack into one integer (bold, italic, underline, sup, sub, code,
face) plus size, colour, tracking and scale. Runs merge when the packed value, size and colour are equal (not a dict
compare).

**Kept, with Python's constants:**
- **Spaces:**
  - `MISSING_SPACE` (0.5 of a word space): a wider gap without a space glyph is a space;
  - special spaces by width (`SPACE_KIND` 0.02 em: sixth, eighth, thin; en and em only beside an equation's sign,
    `WIDE_AFTER` "→⇌+", `WIDE_GAP` 0.45 em, the fewest spaces up to five);
  - MathType's padding beside formulas (`PADDING` 0.08-0.6 em past the line's word space: a justified line's stretched
    one, measured from the line's other spaces, so its stretch is no padding; the space glyph's where they are
    narrower);
  - no space round a decimal point between digits (`POINTS`);
  - an operator's two gaps judged together (`TOGETHER` 0.3).
- **Tracking:** letters printed `TRACK_MIN` (0.002 em) closer or further apart over `TRACK_PAIRS` (3) pairs give
  tracking (2019 P2 Q4; `track` since 2026-10-23).
- **Code:** a glyph in one of the document's code faces, at its code size (`CODE_SIZE_TOL` 0.6 pt); a word space after
  code is the text's (AH CS 2025 Q3).
- **Scripts:** a space after a script takes its base's size (2017 P2 Q13).
- **Twins and lookalikes** (a Greek capital in a Latin word; Ʌ→Λ, Ʃ→Σ, ➔→→ where sqa-font lacks them): from the
  vocabulary's `characters` tables.
- **A Word equation's words** in a text (Cambria Math sets them as mathematical alphanumerics: "𝑘𝐽", "𝑙𝑜𝑠𝑡", old AH
  Maths 2013 scheme Q11's bold "𝐚𝐧𝐝" between two fractions): each its letter or digit, bold or italic as its alphabet
  is, in sqa-serif (the serif they print like). Left as they were, the house face had none of them: the browser drew
  another font at another width than the layout measured, and the formula after them ran into them (2026-10-25: 36
  runs in 8 questions, AH Maths, AH Physics, Higher Physics and Chemistry).

**Efficiency:** the previous and next printed glyph of each position is precomputed per chunk, so `_space_char`'s copy
per space goes.

### 5.9 Options (`structure/options.ts`): by cells

On the assembled objects of a multiple-choice piece:
1. **Letters.** The option letters are the objects that are one letter of `course.options` alone (a text, or a
   letter-only line).
2. **Choosing.** One letter of each key, set in line: all in one column (a list), else in two columns (a grid), else
   three (`_choose`, its cap of 8 candidates).
3. **Rows** are clustered by gaps (letters whose baselines are within 5 pt are one row). This replaces
   `round(y / ROW)` bins, which split a row at a bin edge (appendix d's finding 6(e)).
4. **Cells.** Each letter's cell runs:
   - from its top-left to the next letter on its row (or the piece's right edge);
   - down to the next row of letters' top (or the piece's bottom).
5. **Membership.** Each object goes to the option cell it overlaps most. Drawings touching within `JOIN` (4 pt), whose
   union lies 90% or more in one cell, go there together (a structural formula drawn in pieces). This replaces
   `REACH`, `JOIN` and `_cluster_rows` with its exception (plan 4.4), and covers AH Chemistry's structures in a grid.
6. **Row keys.** A table whose first column, or the letters beside its rows, holds A-D one per row gives `rowkeys`
   ("which row is correct?").
7. **Key slots.** An option's printed letter is its key slot (`_key_slot`).
8. **Labels.** Letters that label a graph's curves (revised Higher Chemistry 2014) are no options: they lie inside a
   figure's cluster box, and options never take letters a figure holds. `letter_ids` protects option letters from
   figures by the same test, reversed.

### 5.10 Figures (`structure/figures.ts`)

1. **Members:** unclaimed drawings, all unclaimed pictures, and drawn-text glyphs (fonts in family `other` on courses
   with `unknown_faces: "drawn"`).
2. **Clusters.**
   - Boxes within `GAP` (8 pt) are joined by union-find over the page grid. A drawing's box includes half its stroke
     where it reaches past the file's margin (`_inked`).
   - Group boxes are then merged until stable. They are few, so a plain loop does.
3. **Labels.** A text object is a figure's label when it lies in the figure's band (vertically within it, horizontally
   within `LABEL_FAR × 3` (120 pt, named `LABEL_REACH`) of its drawings) and either:
   - touches the figure's box;
   - or is linked to it through other labels (each within `GAP` of the last).

   **Never** a sentence (`_prose`: 4+ words ending as a sentence, or 6+ starting with a capital), body text (`_body`),
   or an option's value. This settles the known issue "texts far from a figure taken as its labels".
4. **Reports:** `far` for a label beyond `LABEL_FAR` (40 pt) from the figure's drawings, `long` for a label of
   `LONG_LABEL` (5) words or more. Both go to the review list.
5. **Cut by a stroke.** A line's chunk is cut where a drawn stroke as tall as the line crosses it between two glyphs
   (known issue: a word overlapping a brace). `chunks`' `strokes` takes the figure's tall strokes in the line's band.
6. **Figures in cells.** A figure whose box lies in a table cell becomes the cell's child, with its labels (step 10
   runs after figures). This fixes bug 6 of the plan: 55 of 169 Higher Physics scheme figures.

### 5.11 Merged parts (`structure/shared.ts`)

```ts
export function sharedGroups(spec: QuestionSpec, docs: Docs, side: "paper" | "ms"): string[][];   // groups of part keys
```

Run before claiming (step 3), per side, over consecutive pieces whose regions meet on a page. The index left these
crossings in place on purpose: its rule B moves a boundary off an item only when the item reaches less than `SHARE`
into one side, or when the boundary is between questions (`stage1-index.md` 5.4).
1. **A drawing or picture across the border.** Neither furniture nor another question's, its ink reaches at least
   `SHARE` (6 pt) into both pieces' regions.
   - Ink is the drawing's box, or the picture's box cut by its clip.
   - Rule lines that are table rules don't count: a column rule running through both rows is a shared draw, not
     content.
2. **A table cell across the border.** In a table spanning both regions (from rule chains), the border's y lies inside
   a cell: no horizontal rule level at that y covers the cell's x-span.
3. **Grouping.** Pieces linked by either test are one group (transitively). A group becomes one piece:
   - its regions are the union, with the printed order kept;
   - its labels are all the pieces' labels;
   - its key is the first piece's.

   The others record `same: <first key>` for the export.

The rule fires on the five cases of section 2 and on any like them in a new course. Nothing else merges: a diagram in
one part's row used by the next, with nothing across the border, is reviewed like any issue (plan, section 15).

## 6. Interfaces

- **Reads:**
  - `QuestionSpec` (`index/spec.ts`), `PageModel`s, `DocMeasures` (furniture, text profile, profile);
  - rule lines, rows and lines, chunks;
  - `index/marks.ts`, `index/labels.ts`;
  - `site/js/core/layout.js` (`step`, `first`, text widths), the course and the vocabulary.
- **Provides:** `SideObjects` per side, `{pieces: {key, objects, regions, labels, same?}[], claims, leftovers,
  conflicts}`, to assembly (`stage2-assembly.md`) and to the checks (`stage2-output.md`).

## 7. Tests (`pipeline/test/structure/`)

| Test | What it asserts |
|---|---|
| `claims.test.ts` | Claim refuses a second owner and records the conflict; a glyph's ring claimed with it; `unclaimed` by mask. |
| `regions.test.ts` | An edge item to the nearest region, one winner; a page-sized picture to the region of its centre. |
| `tables.test.ts` | Synthetic grids: spanning cells from undrawn sides; graph paper rejected; a dimension line not a table; equal-height uprights joined in a scheme only; the frame's rules split. Python's `test_text` grid cases ported. |
| `sections.test.ts` | Line and paragraph steps; a hanging label; a justified paragraph (`j`, `ja`); soft breaks at a known cell edge; an option letter joining nothing. |
| `runs.test.ts` | Packed attributes; special spaces by width; the decimal point rule; tracking over three pairs; code spaces. |
| `options.test.ts` | Options by cells on a synthetic 2 × 2 grid with drawings in pieces; letters inside a figure left alone. |
| `figures.test.ts` | Clustering at 8 pt; a sentence never a label; a figure in a cell becomes the cell's child. |
| `shared.test.ts` | A drawing 6 pt into both regions merges them; one 4 pt into the lower does not; a cell with no rule at the border merges; a column rule through both does not. |

## 8. Validation

- **Objects against Python's.** On every question of the nine courses, the exported objects' printed boxes (`_at` in
  the work file) are matched with Python's (`_at` in `py-final`), by kind and box within 1 pt. The match is reported by
  class:
  - figure labels moved to or from cells;
  - options by cells;
  - sections joined or split differently (cell edges known);
  - figures' labels (sentences no longer taken);
  - one-winner edge items;
  - merged parts (the five cases).
- **Coverage** (`checks.coverage` on the ledger): no lost item where Python had none. Lost items in Python's run are
  listed against the new run's.
- **The five shared cases** are merged, and no other question merges (a list printed by the run).
- **Contact sheets** of every changed class, from the comparison's renders (`stage2-output.md`).

## 9. Tasks

| # | Task | Files | Depends | Check |
|---|---|---|---|---|
| 5.1 | The ledger and membership | `structure/claims.ts`, `regions.ts` | 3.8, 4.7 | tests; N5 D&M: every item of every question claimed by membership or furniture. Done: the ledger (`claims.ts`), membership (`regions.ts`), `claimSide` (`region.ts`: furniture in, members, the rest `OUTSIDE`; a scheme's head region a piece of its own, last) and the `claims` stage. N5 D&M, 102 questions: every item in a question's regions one piece's; 127 items in two questions' regions, all thin rules (row borders two scheme rows share, each row's frame drawing them); 788 in no question, none content (the schemes' opening heading, repeated column headers and "Total marks" rows, a version note, two margin bars). Page reading and document measures are charged to the document (`ctx.page`, `ctx.measures`). |
| 5.2 | Slots | `structure/slots.ts` | 5.1, 3.6 | Slots equal Python's (number, labels, marks) on N5 D&M and Higher GC. Done (`tools/objectsdiff.ts`): N5 D&M 1,936 of 1,936 of Python's slots the same, Higher GC 1,787 of 1,788; the classes: a scheme's Max-mark numbers Python left as text in a wide column now slots (24 in N5 D&M 2018, 116 in Higher GC 2015-2017), and Higher GC 2025 Q4 (e)'s mark "4", which Python took for the question's number. The marks reader returns its words (`paperMarks`, `schemeMarks`), read piece by piece as the facts are; a scheme's number is the number on each row region's first content line, leftmost (each page's reprint a slot too); `specOf` gives a label of a part with no piece ("(a)" of "(a)(i)") to the piece it is printed in. No claim conflicts on either course. |
| 5.3 | Tables and the scheme frame | `structure/tables.ts` | 5.1 | `tables.test.ts`; tables equal Python's (cells, spans) on N5 D&M and Higher GC schemes, classes only. Done: N5 D&M 395 of 405 of Python's tables the same, Higher GC 377 of 394 (edges within 1 pt, cells and drawn rules equal); the classes: a scheme table's right edge at its printed rule where Python's scheme grid snapped it to another row's (7 and 15: assembly's work, `stage2-assembly.md` 5.2), a table ending at its region's foot where Python ran it on into the "Total marks" row (2), a border two questions' rows share drawn by both (1 and 1), scheme rows Python left untabled made tables (7: their labels and marks, slots now, count as text in a scheme's cells), and one row whose region the index starts 2.2 pt under its border rule (the rule its upper row's). Uprights running past a region are cut only a line or more past it (`PAST`); on a scheme's side the region's edge joins those running past it or ending within `NEAR` (6 pt) inside it, a border drawing nothing (Python's equal-height join); arrowheads are tested per piece (a dimension line drawn in pieces, its ends inside its heads). Lazy page work (rule lines, the index's words) is charged to the document (`ctx.docWork`). |
| 5.4 | Decorations, answer space, working notes | `structure/decorations.ts`, `answers.ts` | 5.3 | Answer spaces equal Python's (`_space`, `_space_style`) on N5 D&M. Done: underlines (`decorations.ts`, runs.py's rule, claimed for the text to come), answer runs (`answers.ts`) claimed `ANSWER`, working notes claimed `NOTE` (no longer furniture in the ledger). N5 D&M: all 397 of Python's ruled spaces found (kind, x, pitch: its trailing `_space_style` and its `spaces`); 19 more runs Python's assembly found and did not make spaces, which assembly decides (6.6). `_space` itself is assembly's (6.6). The measured right edge is not used: see Found while building. |
| 5.5 | Runs and sections | `structure/runs.ts`, `sections.ts` | 5.3, 6.1 (layout.js hooks) | Section text equal to Python's on N5 D&M, paragraph by paragraph (accepted: scheme soft breaks). Done (`structure/runs.ts`, `sections.ts`, `core/site.ts` the layout model in the pipeline): N5 D&M 5,964 of 6,573 of Python's texts the same (text, breaks, styles), Higher GC 4,107 of 4,383; the classes: a scheme cell's first line, beside its mark in the column to its left, now continues its text (Python's line held the mark as a second chunk, so not alone: 264 and 59, with Python's rest of each a text of its own, 246 and 64), a column's lines continuing past lines printed in another column on their row (the page's lines split at the column gap: 36), Python's texts now slots (its Max-mark numbers: 24 and 115), paper sentences Python's regions cut across two parts now one text (7), sizes Python's re-setting changed (the re-set documents: 21 and 20), 2017's repeated column titles (content in both, in different rows), "NECk" now "NECK" (stage 1's case by outline). A section's lines share one right edge, its first line's, as Python's fit did. |
| 5.6 | Figures, options, objects step | `structure/figures.ts`, `options.ts`, `region.ts` | 5.5 | Objects against Python's on N5 D&M by class; option groups equal. Done (`figures.ts`; the figures, objects and shapes steps in `region.ts`; options deferred, see Found while building): figures N5 D&M 444 of 445 of Python's the same (box within 1.5 pt, labels), Higher GC 425 of 450; the classes: a scheme figure's labels taken before cells (a figure in a cell takes them from its cell only), Python's labels that are mark numbers (slots now) or sentences ("Figure E.", "are shown below."), drawing notes over 40 pt from their figure ("NOT TO SCALE"), a column rule Python drew as a figure now the frame's line shape, 3 pt corner squares at a scheme table's foot. Tables unchanged (395 and 377). The frame's rules and junctions are claimed with the tables (never a figure's; the second frame definition, `_table_rules`, gone); uprights running past a scheme row or ending at its edge are the frame's. No item of any piece is left unclaimed on either course, and no conflicts. |
| 5.7 | Merged parts | `structure/shared.ts` | 5.6 | The five cases merged, no others, over the nine courses. Done (`structure/shared.ts`, in `claimSide`; `tools/shared.ts`, `shared.test.ts`): over the nine courses the rule merges 11 borders in 7 questions, each printed content crossing a border of the new index: Higher GC 2016 Q1 (f) (the knob's picture), Higher GC 2019 Q4 (d)(i)-(iii), N5 CS 2016 Q19 (b)(iii) A-B, N5 CS 2026 Q10 (a)(i)-(ii), N5 GC 2024 Q2 (h)(i)-(iv) and AH GC 2016 Q2 (b)(i)-(ii) (one cell holding several parts, its text across the border), and Higher CS 2021 Q8 (a)/(b) on the paper (the index's border through (a)'s table). Of the plan's five (measured on Python's index), Higher GC 2026 Q5's flyer and 2025 Q5 (c)(ii)-(d) cross nothing on the new index's borders, and N5 CS 2015 Q16 (c)(ii)-(iii) prints a light rule between them; old AH Physics 2007 Q3 comes with stage 3. Slots keep the parts they printed for. |
| 5.8 | The other eight courses | — | 5.7, stage 2's assembly and checks | Objects and coverage by class over all nine courses. Done (fixes in Found while building, here, in `stage2-assembly.md` and `stage2-output.md`): over the nine courses, against Python's last run, 15,799 of 15,837 slots the same, 3,610 of 3,769 tables, 2,499 of 2,504 ruled answer spaces, 51,124 of 55,125 texts, 3,145 of 3,349 figures, 3,379 of 3,403 scheme frames' marks, every header; no coverage failure anywhere (Python none). The classes beyond 5.2-5.7's: Times runs on house papers now `font: "serif"` (N5 CS's mock pages and flowcharts, 95 texts' styles), dimension numbers no longer underlined by their leaders (N5 GC, 18), other faces' texts on house papers fitted (sizes, 28 in N5 GC), Python's data columns that were marks (N5 CS 2018 Q20's `routeID`, 8) and its answers' table cells that were the question's number (Higher CS, 5), Python's whole data tables as figures with the data their labels (N5 CS 2015 Q20, 2018 Q20), the grade-band header row a table's first row where Python made it a figure (Higher D&M 2023-2025 Q7), CS 2026 Q10's merged parts. Checks against Python's (the last run, 2026-10-23): coverage none anywhere, as Python's; layout at least as good in every course but Higher GC (68 lines in 19 questions against 63: 2023's scheme header and 2026 Q3's "Ø 7.5", the header's own sections only TS measures), and better in five (N5 GC 19 against 31, N5 CS 52 against 54, Higher CS 35 against 55, AH CS 73 against 78, AH GC 4 against 6); structure 3 questions against Python's 14 (a text leaving its cell: N5 CS 2014 Q11, AH CS 2026 Q4 and Q8); re-setting 2 against 3 (N5 CS 2014 Q17's "w" and 2022 Q13's "∞"), now that text in a face none of the site's fonts draws is drawn as printed (Found while building: Calibri and display faces on house papers, which made the 21 re-setting flags before). The comparison: 19,578 of 19,633 objects cleared, 26 of 879 questions with a failure, every class known (stage2-output's Found while building; the collisions it finds are the converter's faults, left open there). Timings: the per-question stages 141 s for the nine on the laptop, a course a call (9-22 s each), 65 s on the second machine (4-12 s, forced; the plan's target, under a minute for every course in one run, nearly met there); the comparison 241 s for the nine on the laptop's normal power profile and 135 s on its performance profile before the capture without emulation, 68 s on the second machine three courses at a time (the plan's 5 minutes for all sixteen; 16 before, see stage2-output). |

## 10. Risks

- **Known edges change breaks.** Sections built with known right edges give scheme prose soft breaks. That changes the
  site's text (for the better: an edit re-flows). Accepted as one class after a sample review.
- **Options by cells** may reassign objects in grids Python got right. The comparison of option groups by class shows
  each case.
- **Merged parts** are rare by design; the run prints every merge, so a false one is seen at once.

## 11. Changes to the architecture

`structure/decorations.ts` is added. `structure/region.ts` holds `claimQuestion` as well as `claimRegion`.

## Found while building

- **5.4, the answer lines' right edge.** The design replaced `EDGE` (0.75 of the page's width) with the measured
  column edge (within an em of the text profile's `right`). Measured on N5 D&M, Higher GC and N5 CS, answer lines end
  from 46 pt short of that edge to 43 pt past it (2014's text column ends at 448 pt, its lines at 476; 2022's short
  lines end 46 pt inside), so an em would lose spaces Python found, and `EDGE` finds all 397 of N5 D&M's. `EDGE` stays.
- **5.6, options.** None of stage 2's nine courses prints multiple choice (every series' `mcq` is 0), so options by
  cells (5.9) have nothing to be checked on until stage 3's sciences. `options.ts` is written with 8.11-8.12, against
  their option groups; the objects step has its place for it (step 10). It was not: built at stage 4 (stage4-5-site
  section 12), ported from `options.py` rather than by cells, after assembly.
- **5.6, a label's touch.** "Touches the figure's box" taken as within `GAP` (8 pt) lost real labels 8.0-8.4 pt from
  their drawings ("Peg", "Insert": N5 D&M 2017 Q1). Measured against Python's labels on N5 D&M and Higher GC at 8, 16,
  24, 40 and 120 pt, `LABEL_FAR` (40 pt) matches best and still refuses texts far from every drawing; a label chains
  through others within 40 pt too.
- **5.7, merged parts.**
  - **Uprights by their chains:** a scheme draws its column rules row by row, so a rule crossing a border is two
    drawings end to end.
  - **A row rule within 3 pt is on the border** (Higher CS 2015's rows end in double rules 4 pt apart), and a
    column's text must be more than labels, numbers and marks on both sides (labels stand one over another in a
    label column with no rule between them).
  - **More cases than the plan's five:** the plan measured Python's index. On the new one the same rule finds seven
    questions, all genuine (5.7's row); none changes a part tree.

- **5.8, the other seven courses.**
  - **A working note as a text's last paragraph** ("… for the exponent." / "Space for working": Higher CS 2019 Q4,
    2022 Q2) is a text of its own on a paper (`workingApart`, Python's `_working_apart`), so the space under it is
    found.
  - **Justified needs the edge only for a lone line.** One fitted line with wide spaces short of its edge is no
    justified paragraph (N5 CS 2023 Q11, re-broken too narrow) unless another line of its text ends level with it (AH
    CS 2016 Q2's test case in a box); two or more level lines are, wherever they end (Higher CS 2017 Q12, set beside a
    figure). A paragraph's last line is fitted too (`ja`) where it ends level with the others, its spaces stretched.
  - **A turned text's width runs along its lines** (N5 CS 2022 Q13's slanted labels: the justified pass measured from
    the page corner, a negative width, Python's too), and the structure check measures it by its turned box (AH CS
    2022 Q8's "Inner query").
  - **A table set in a cell lies inside it** to `FIG_OUT`, as a figure does (Higher CS 2021 Q13: a 409 pt answer table
    whose middle fell in the 40 pt marks cell).
  - **A text run on across a cell's unruled side stays the frame's** (`CELL_PAST`: CS schemes' code lines under
    columns spanning them).
  - **A scheme's number may sit lower than its row's first line:** words within half the body size of it are on it
    (N5 CS 2017's bold "1." 3.0 pt under its row's first line).
  - **Stretched glyphs** (N5 CS 2014 Q11's 16.5 pt hyphens, 11 pt tall): six such runs over the nine courses. Since
    2026-10-23 a run's size is the text's around it and its other axis its scale, InDesign's (`sx` 1.5 there; `sy`
    where the width is the text's): Python kept the width's size and `sy`.
  - **Times on a house paper is set in sqa-serif** (`font: "serif"`, code or not: N5 CS 2018's flowcharts and mock
    web pages, which Python set in the house face, 4-9 pt wider than printed and running into their boxes).
  - **Text in a face the site has nothing like is drawn into its figure** (the user's rule): besides the display
    faces, a sans face that is neither its document's body nor Trebuchet MS (which sqa-font draws): Computing
    Science's mock pages in Calibri and Arial, AH GC 2018's logo in Arial Black, N5 GC 2017's poster in Helvetica Neue.
    Calibri (2007) cannot be traced (protected in the UK until 2032). Fitting such text instead (tried first) left 21
    texts that no letter spacing or room fits.
  - **Code and Times runs carry their printed tracking** (`track`, `ls` until 2026-10-23) as house runs do: sqa-code and sqa-serif draw on
    their faces' own widths (Higher CS 2021's code was set 0.036 em tight and ran 12.8 pt past its box). The layout
    check measures code by sqa-code's widths with that tracking (monospaced: its spacing is the tracking), Times by
    sqa-serif's widths and kerning (the kerning InDesign gives the papers' Times; Word's old schemes set it unkerned,
    and are re-set).
  - **One level's label on a deeper part's row is that level's** (N5 CS 2016 Q19's "(iii)", printed on (iii)(A)'s row,
    which the index gives to (iii)(A): its slot showed "(A)").
  - **A scheme header's lines keep their colour** (N5 CS 2021's grey title bands, drawn as 12.8 pt lines, were black
    over the titles).
  - **Hidden text:** text painted before an opaque picture over it is hidden, white text too (N5 GC 2025 Q4's labels
    set under the sketch that prints them, drawn white over the handwriting).
  - **A line ending in an arrowhead is no underline** (a leader: Higher GC 2021 Q2's "2·5", whose leader was cut to an
    underline of the number).
  - **Characters sqa-font lacks** take their lookalike ("⚫" "●", "◼" "■"; Chromium drew an emoji).
- **2026-10-23, the converter's faults the word-by-word comparison found** (stage2-output 5.7: every word compared;
  the spacing check, 5.3, added for what remained):
  - **Tracking is a paragraph's** (InDesign sets it per paragraph, by hand, to keep a paragraph's breaks: mostly the
    2017-19 papers): the median of its pairs, a line of `LINE_PAIRS` keeping its own where it differs; a justified
    paragraph's spaces are its lines' own, but its last line's. Measured along a turned line too (Higher GC 2024 Q3's
    labels at 36° had none). Since 2026-10-23 it is `track`, InDesign's thousandths of an em, the paragraph's in the
    export and a run's only where it differs (the user's decision: one hidden value, kept through edits).
  - **Trebuchet MS** (drawn on Trebuchet 2010's widths): its paragraph's tracking by the mean of its pairs, spaces
    too, measured as the characters its runs hold (a printed space read as a sixth space counted once: "Ø 7.5"). A
    line is never its own: its lines differ by their letters' widths, not their tracking, so the layout check flags
    those it leaves a point long or short (Higher GC 2026 Q3's "REMOVED FROM", its narrow MS "M"). (Fitting each
    line end to end, built and dropped 2026-10-23, made a hidden value of every line.)
  - **Kerning off** is a paragraph's `kern: 0` (the user, 2026-10-23: hidden data, as tracking). In an InDesign house
    paper (InDesign's "0": drawings' titles and labels, N5 GC 2016 Q4's "Woodland Drive", Higher GC 2022 Q3's
    "ELEVATION") it is read from the whole paragraph (`runs.ts` `kerning`, `paraKern`): unkerned where its pairs
    sqa-font kerns by twice `KERN_TOL` (0.01 em) or more, printed within `KERN_TOL` of their advances beyond the
    tracking, come to `UNKERNED` (0.06 em: the old run rule's two of 0.03 or one of 0.06) and none was printed at its
    kerning; a paragraph with both is mixed, kept kerned and flagged by the spacing check; one with less printed plain
    stays kerned (a pair or two tells nothing). Its tracking is measured twice: first without those pairs (for the
    kerning to be read beyond it), then with them as kerned or not (`_tk`: all its pairs, as before, so a paragraph near
    `TRACK_MANY` keeps its tracking: Higher CS 2019 Q16's −2 on 45 pairs, lost on 39). A re-set document (Trebuchet MS:
    Word's schemes, InDesign's 2014-15 papers) is decided once (`docKern`, from `measures/textprofile.ts`'s counts of
    the pairs sqa-font kerns by `STRONG`, 0.03 em, or more, those Trebuchet MS kerns too): fewer than `DOC_PAIRS` (10)
    is Word's (91 of the 100 re-set documents are Word's, and every InDesign one prints 44 or more: the short GC schemes
    print 4 to 8); kerned `DOC_PLAIN` (30%) of the time or less is unkerned (Word's, 22% at most: AH CS 2024's scheme,
    its full stops after w and y set tight), `DOC_KERNED` (60%) or more kerned (InDesign's, 67% at least), between mixed
    (kept kerned, flagged); every paragraph of an unkerned document is `kern` 0, and its Trebuchet MS tracking is
    measured unkerned.
  - **Small caps** (InDesign's, 0.65-0.92 of the size: "Ø30" in N5 D&M 2019 Q1) are set at their share of the size;
    a glyph's scale is read both ways (N5 CS's SecureBell box squashed when clamped at 1).
  - **A halo is read before a fake bold:** a white copy a hair off its black letter is its halo (AH CS 2023 Q4's
    "Size": the "ize" was read as a white bold, drawn on sqa-font Bold's widths).
  - **Spaces as printed.** A space's gap is measured in the em it is drawn at, not its glyph's (N5 GC 2021 Q1's
    "Ø 20", its space printed at 5 pt, drawn 1.4 pt wide) or a script's ("1st iteration"); a space beside a sign
    printed at another size is set as the text after it (AH CS 2026 Q1's 12 pt Times arrows, their 11 pt spaces). A
    gap put back where no space was printed is set as printed when wider than a word space and the line's others
    are not (Higher CS 2018 Q13's menu bar, 0.6 em apart). In a line a justification stretched (three other gaps or
    more alike within `ALIKE`, 0.02 em, their median past a word space by `WIDER` up to `STRETCH`, 0.4 em: wider are
    columns or ticks), a space is judged against that median instead (`LINE_GAPS`): wider by `WIDER`, a word space
    and fixed spaces for the rest, so the stretch stays the word space's; narrower, fixed spaces only (Higher Physics
    2019 Q8's "4·1 × 10²⁶", its no-break spaces at 0.255 em in a line stretched to 0.485); alike, word spaces however
    wide (AH Physics 2016 Q3's "The comet can be…" had every space set as two fixed sixths, one space after a
    superscript measured narrow). Word findings: AH Physics 197 -> 148, AH Chemistry 304 -> 255, Higher Chemistry 198
    -> 155, AH Mathematics 256 -> 249, Higher Physics 133 -> 126, N5 Chemistry 73 -> 68, N5 Physics 48 -> 43; no other
    finding more, the technology courses as they were (all sixteen courses, 2026-10-25). In a paragraph
    that is not justified any single space
    `WIDER` (0.06 em) off a word space, beyond its tracking, is (`asPrinted`: N5 CS 2023-2025's breadcrumbs, their
    ">" 0.21-0.64 em apart). A stray space narrower than any ("d ays", "A  4") is dropped; an underline runs on over
    a space put back between underlined letters.
  - **Signs printed at two widths are two characters** (the user, 2026-10-23): × and − in Trebuchet 2010 (305 and
    171 of them, 0.025 em narrower than Symbol's, sqa-font's plain ones), and a raised full stop (the middle dot it
    stands for, on a full stop's advance: "2·5" 0.7 pt long before), are the character and `VARIANT` (U+FE00), which
    sqa-font draws from a glyph of its own (docs/fonts.md). (A rule keeping any sign's printed advance by a letter
    spacing of its own, `_adv`, built and dropped the same day, made hidden values of the papers' design differences.)
    Other signs drawn in another design (Wingdings' □, Zapf's ➔, ≥ ≤ and the prime in Trebuchet 2010) keep sqa-font's
    advance, and the layout check flags their lines.
  - **A line is cut** where a drawn line crosses it between two letters (`Crossings`: from `CROSS_TOP`, 0.65 em up,
    to the baseline, with `CROSS_GAP` 0.1 em of room: a box's side, not a glyph's edge), and at a glyph `RAISED` 0.3
    em off the last one's baseline (N5 CS 2014 Q17's reset).
  - **An inner upright stopping short makes a row edge** where a line printed across its column runs on past its end
    (`across`: a glyph over it, or two either side of it a word space apart, `ACROSS` half a glyph's height) or where
    it stops a line or more short (`ONE_LINE`, 20 pt: a figure under it); its rule is drawn in its own rows only (AH CS
    schemes' code), and a cell keeps to its row.
  - **A thick line ends as printed** (`cap`, `CAP_MIN` 1 pt and more: the trace keeps a stroke's cap, a fill's band is
    butt): N5 CS 2021's grey header bands, filled rectangles drawn as 12.8 pt lines, ran 6.4 pt past their cells
    under the site's square caps and hid the header's column rules (the lines check's 43 N5 CS scheme failures).
    A thinner line keeps the site's square ends, which join a rule's corners.
  - **Black and clipped text is drawn into its figure** (`DRAWN_TEXT`): Trebuchet's Black is a weight sqa-font has
    not; a text a clip cuts by `CUT` (half) or more is part of its picture.
  - **Corrections** (`core/corrections.ts`, stage2-output 5.3) for one-offs only: N5 GC 2024 Q4's misprinted "(vi)" and
    2016 Q4's "122", whose printed spacing, set as sqa-font sets it, runs into its dimension line (its own tracking,
    −75). The spacing check's first run found 27 pairs printed apart unlike sqa-font: none needed a correction but
    "122" (the font's own pairs printed once, a label unkerned, a halo, a figure's labels on another kerning table).

