# Stage 2 design: assembly, schemes, re-setting and the shared core

Part of the rewrite's detailed design (`README.md` in this folder). It builds on `architecture.md`,
`stage2-structure.md` and `run-and-tools.md`. The analysis behind it is appendix
[e](../e-assembly-and-resetting.md). The plan's sections 4.6, 11 and 14.1 hold the agreed decisions this part
implements.

## 1. Scope

**Covers** structure objects to the exported question:
- frames (pieces, scheme rows, the header band), with immutable printed boxes;
- the per-page scheme grid and the scheme's own rules;
- slots' looks and the marks precedence;
- answer spaces;
- merged frames (plan 4.7);
- re-setting: the agreed policy of 14.1, compaction and overlaps at every level;
- the export, format 1 with section 11's changes: no `from`, the work sidecar, `same`, figures in cells, shading as
  rects, `ls` (since 2026-10-23 `track`, in thousandths of an em: docs/data_format.md);
- the site core's shared modules (`layout.js` hooks, `rebreak.js`, `compact.js`, `frame.js`, `scheme.js`'s merged
  frames).

**Replaces:**

| Python | Lines |
|---|---|
| `assemble.py` (its structure passes go to `stage2-structure.md`) | 949 |
| `reset.py` | 934 |
| `scheme.py` | 211 |
| `layout.py` (the twin) | 235 |
| `export.py`'s writer (the figure part is `stage2-output.md`'s) | about 120 |

**Estimate:** about 1,450 lines of TypeScript, plus about 400 moved into or added to `site/js/core`.

**Not here:**
- formula runs, which come from stage 3; in stage 2's courses only text-set maths exists;
- figure files and originals (`stage2-output.md`);
- the site's export (stage 4).

## 2. What today's output and the papers showed

- **Re-setting over all 16 courses:** 1,059 of 4,914 questions touched, 5,189 labels shrunk, 1,690 texts "fitted",
  126 paragraphs re-broken, 18 failing.
- **What looks wrong:** sizes mixed inside a table or figure, labels visibly smaller than the text round them, a few
  texts much smaller (plan 14.1's table: 6,522 texts set smaller).
- **What the papers' printed sizes allow:**
  - sqa-font at a paper's printed size takes a median 0.975 of its printed width in the old papers' serif (AH Chemistry), 1.005 (AH Physics),
    1.006 (Higher Physics);
  - sqa-serif keeps the old serif schemes at their printed widths (median 1.000);
  - with each document at its printed size up to 11 pt and the old serif schemes in sqa-serif, texts needing more than
    5% fall from about 2,590 to 580, and more than 10% from 636 to about 180.
- **Duplicates and blind spots:**
  - re-breaking is implemented twice, and the converter's loses forced breaks on 126 paragraphs;
  - push-down exists in five places;
  - the overlap check never looks inside tables or groups, where 74-90% of scheme texts sit;
  - text height has three definitions.
- **`from`** is about 11% of the question JSON, read by nothing.
- **Two values for one thing:**
  - the marks column: `MARKS_COL` 50 against 80;
  - a scheme table's own rules: 0.6 of the page against 0.9 of the table;
  - rule joining: 2.0 against 1.6 pt.

## 3. Files

```
pipeline/assemble/
  ir.ts          the frame IR: printed boxes (immutable), transforms, objects                              ~120
  frame.ts       regions -> a frame: origin, stacking, clipping, containment, rules and fills, shared draws  ~280
  schemegrid.ts  per scheme page: columns, borders, the frame origin, own rules, inner rules, edges          ~160
  scheme.ts      scheme slots and looks, max mark against line marks, marks precedence, header band, margin cut ~170
  spaces.ts      parts' answer space, spaces inside a piece, marks at the foot, working notes apart          ~120
                 (built in frame.ts)
  question.ts    the question: metadata, parts, styles, ids, merged frames; the export and work files      ~220
pipeline/reset/
  reset.ts       which documents, the target face and size, the fit pass, the report                        ~220
  rooms.ts       one obstacle index per frame; room(line band, printed end)                                ~90
  fit.ts         the agreed order: tracking, room, one size per figure or table, re-break, flag              ~130
  overlaps.ts    ink overlaps at every level (words, slots, strokes, boxes), by sweep                       ~120
site/js/core/
  layout.js      + place(section, style, measure?), wordsOf(section, style), textBox(section, style)        +60
  maths.js       + unit-size entries; mathsBox scales them                                                   +20
  rebreak.js     moved from edtext.js: one re-breaking for the editor and the re-setting                    ~130
  compact.js     one recursive push-down for frames, cells, option groups, tables                            ~120
  frame.js       walk, objectBox, frameHeight, closeSpaces (moved from piece.js)                             ~90
  scheme.js      + merged frames ("same")                                                                     +20
  *.d.ts         types for each core module (no build step)                                                  ~120
```

## 4. Data

### 4.1 The frame IR (`assemble/ir.ts`)

```ts
export interface Printed { region: number; page: number; box: Box }    // page coordinates; set once, never changed
export interface Transform { dx: number; dy: number; scale?: number }   // printed -> frame, recorded, never applied to Printed
export interface ObjIRBase { id: number; printed: Printed; x: number; y: number; rot?: number; items: ItemRef[] }
export interface TextIR extends ObjIRBase { t: "text"; w: number; paras: Para[]; size?: number; lf?: number; ps?: number;
  lines: PrintedLine[] }                                   // printed lines: x0, x1, base, top, bottom, glyph ids
export interface SlotIR extends ObjIRBase { t: "slot"; k: "num" | "label" | "marks" | "key"; part?: string; steps?: number[]; fill: Run }
export interface TableIR extends ObjIRBase { t: "table"; cols: number[]; rows: number[]; cells: CellIR[]; rules?: Rules; stroke?: number; rowkeys?: string[] }
export interface CellIR { r: number; c: number; rs?: number; cs?: number; children: ObjIR[] }
export interface GroupIR extends ObjIRBase { t: "group"; w: number; h: number; role?: "figure" | "option"; key?: string; children: ObjIR[];
  far?: boolean; long?: boolean }
export interface ShapeIR extends ObjIRBase { t: "shape"; k: "line" | "rect"; w: number; h: number; stroke?: number; color?: string; fill?: string; dash?: 1 }
export interface ImgIR extends ObjIRBase { t: "img"; w: number; h: number; src: string }
export type ObjIR = TextIR | SlotIR | TableIR | GroupIR | ShapeIR | ImgIR;
export interface FrameIR {
  side: "paper" | "ms" | "head"; key: string; same?: string;
  regions: { doc: SourceName; page: number; rect: Box; at: [number, number]; dy: number }[];
  w: number; h: number; x0?: number; objects: ObjIR[]; spaces?: SpaceIR[]; marks?: string;
  space?: number; spaceStyle?: SpaceStyle;
}
```

- **Printed boxes never move.** `printed` is set once from the structure object. Transforms are recorded beside it:
  the frame origin, a region's `dy`, the old papers' grid move, an edge snap.
- **The work file.** `_at` (where an object printed, in its frame) is computed at export from `printed` and the
  frame's `regions`. The snapping no longer shifts it: today a snapped table's `_at` is up to 10 pt off its print.
- **Ids.** Children of every container are sorted by (y, x) before ids are assigned. Ids then follow reading order
  inside cells too (appendix e §1.4).

### 4.2 The export (`assemble/question.ts`)

`export/q/<id>.json` is format 1 (`docs/data_format.md`), with section 11's changes:
- **no `from`** on any object;
- **`same`** on a merged part's frame: `"ms": {"f.ii": {"same": "f.i"}}`; the frame holds both parts' slots;
- **shading** in scheme pieces as `rect` shapes, as the header's already are;
- **figures in cells:** a figure in a table cell is the cell's child group, with its labels;
- **tracking:** text runs may carry `track` (thousandths of an em, negative to tighten; re-setting's first resort;
  `ls` in em until 2026-10-23);
- **forced breaks:** re-set paragraphs keep their `br` breaks;
- **sizes:** `size` on a re-set document's text when it differs from `style.size`. The document's own style is its
  printed size up to 11 pt (5.6);
- **parts' space:** `parts[].space` and `space_style` are written by the converter, not lifted from private keys by
  the site export.

`export/q/<id>.work.json` holds what checks and tools read and the site does not:

```json
{"objects": {"o14": {"at": [3, 120.5, 310.2, 402.0, 322.1], "region": 0}},
 "formulas": {"o20.3": {"src": "rules", "ph": {"…": "the printed formula: glyph ids, box, size"}}},
 "reset": {"paper": {"rebroken": ["o14"], "shrunk": [], "track": ["o9"], "scaled": [{"group": "o30", "scale": 0.94}], "overflow": [], "overlaps": []}},
 "spaces": {"a": {"space": 180.0, "style": {"k": "lines", "first": 27.35, "pitch": 27.35, "x0": 0, "x1": 482}}},
 "planes": {"paper/a": ["…each region's selections, for the comparison's printed planes"]},
 "face": {"paper": {"house": true, "size": 11}}}
```

**The digest** is the sha256 of the export JSON's bytes and the figure files' hashes. It is computed once, in the
worker, and stored in the reports database (`run-and-tools.md` 4.7).

## 5. Algorithms

### 5.1 Frames (`assemble/frame.ts`)

`buildFrame(side, piece, objects, ctx): FrameIR`:
1. **The origin.**
   - **Paper side:** x = 0 is the question-number edge, the index's measured number column per page parity
     (`numbers.x`). The top is the first region's top.
   - **Scheme side:** x = 0 is the frame's leftmost rule, from the page's scheme grid (5.2), the same in all of a
     question's scheme frames.
   - **`x0`** is set where something prints left of the origin.
2. **Regions stack** in their printed order. A region after the first starts at `dy` = the frame height so far.
   - A scheme row run on over a page joins without a gap (A10).
   - A page-broken paper piece leaves its printed gap.
3. **Clipping.** Everything drawn is clipped to its region: tables whose rules run past it (A1), rule shapes, pictures
   across rows (A11). One step; a picture printed across two rows of one frame is whole (merged frames, 4.7).
4. **Containment, after figures.** Each object (text, slot, figure with its labels, table) goes to the innermost table
   cell containing its printed box within 2 pt (3 pt above); anything else stays in the frame.
   - This one rule replaces `_tables`' assignment by middle, `_nest`, `scheme._loose` and the structure check's own
     test (all with the same −2/−3/+2 tolerances).
5. **Rules and fills.**
   - Scheme rules no table draws become `line` shapes.
   - Scheme shading becomes `rect` shapes (section 11, item 4).
   - Paper-side rules and fills belong to figures, as today.
6. **Shared draws.** A column rule running into this region from another part's is drawn by each (A8), from
   `Claims.alsoDrawn`. Column rules starting under everything the region prints are the next question's, so they are
   left out (A9).
7. **The frame's `w`** is the width of the column it was set in: the paper's text profile `right` less the origin, or
   the scheme grid's frame width. **`h`** is the frame's least height, `textBox` of its lowest object (one height,
   from the core).

### 5.2 The scheme grid (`assemble/schemegrid.ts`), once per scheme page

```ts
export interface SchemeGrid {
  page: number;
  columns: number[];            // x of the table's column rules (chains reaching at least two borders)
  borders: number[];            // y of its border rules (horizontal chains covering ≥ 90% of the column span)
  left: number; right: number;  // the frame's origin and outer edge
  marks: { x0: number; x1: number } | null;   // the Max mark column: measured, one per page (S3)
  outer: { x0: number; x1: number } | null;   // the old schemes' outer margin (question totals), cut (S4)
  inner: Int32Array;            // rule chains inside rows (a row's Notes, its Commonly Observed Responses)
}
export function schemeGrid(doc: DocModel, page: number): SchemeGrid;   // memoised per document page
```

**Building it,** from the page's rule chains (`stage1-text.md` 5.4):
- **Columns:** vertical chains reaching at least two borders.
- **Borders:** horizontal chains covering at least `BORDER` (0.9) of the column span. This is tables' `_frame` rule
  (`stage2-structure.md` 5.4), applied per page; short pieces chain into page-height rules, so no region-level
  heuristic is needed.
- **A region's own rules** are the page grid clipped to it, plus horizontal rules ending on grid columns. This
  replaces `assemble._table_rules` (`BORDER` 0.6 of the page, three uprights over 40%) and `_chains` (`RULE_JOIN`
  2.0).
- **The marks column** is measured once per page from the "Max mark" title's column or the numbers' right edges (as
  profile measures margins, anywhere on the page). It replaces both `MARKS_COL` values (50, 80).
- **The outer margin** (old schemes' question totals) is decided once per document from its pages' grids: the last
  column, holding only totals. It is cut from every frame and the header (the user's decision, 2026-10-14), no longer
  "as soon as one piece's table shows it".
- **Junctions** (squares ≤ 1 pt where rules meet) belong to the rules: they are pieces of rule chains (A7).
- **Edge snapping** (A15): tables and rules within one em of the grid's measured edges snap to them. `EDGE_SNAP` 10 pt,
  fitted to one case, goes.

### 5.3 Scheme frames (`assemble/scheme.ts`)

- **The number slot.** The region's text spelling the question number (stop optional), whose left edge is within
  0.5 pt of the region's leftmost text (A2). Slots read it (`stage2-structure.md` 5.3).
- **Max mark against line marks**, decided once, before slots are made (S6, A3, A4):
  - a number in the page's marks column is a marks slot, and the first in a row is its max mark;
  - a text of one number per line in the marks column is a marks slot per line (old AH Mathematics 2008 Q15 (c));
  - a scheme marking each line of working shows those marks as their printed text objects (weight as printed, width
    measured): no slot-to-text round trip and no forced bold.
- **Looks.** `ms_style.label` (`b` where labels print bold; `bare` where unbracketed) and `ms_style.num` (`bare`, `b`)
  are measured from the scheme's printed labels and numbers.
- **Marks precedence** for each frame's `marks`:
  - its own marks slot, else the classification's, else the paper's;
  - a partless question's printed "(3)" is its mark (S8);
  - "(3A)" under a mark is a note (S5).
- **The header band** (`ms_head`) is assembled as one more region by the same frame code: its titles, shading (as
  rects) and rules, aligned to the first piece's origin. `_head`'s second pipeline (private section builders,
  `_rule_shapes`) goes.
  - The band's region comes from the index's `scheme.head` (`stage1-index.md` 5.3).
  - Its rule: the table row whose text is all titles, plus its shading and its framing rules, within `HEAD_GAP` (3 pt,
    stated as 0.3 em) and `HEAD_JOIN` (4 pt, 0.4 em).
- **Merged frames.** A group from `shared.ts` becomes one frame, stored under its first part. The others are
  `{"same": first}`, with the frame holding every grouped part's slots, each with its `part`. No rule is drawn where
  the paper prints none, and no highlight.

### 5.4 Spaces (`assemble/spaces.ts`)

- **A part's answer space** (`parts[].space`): the blank, ruled or boxed space from the end of its last object to the
  next part's start on its paper, as `answers.style` measures it (`space_style`).
  - Courses answered in booklets (AH Mathematics) take the booklet's (`answer_space.json`, unchanged).
  - These are written on the part directly.
- **Spaces inside a piece** (`spaces`): answer space with more of the part after it, each `{y, h, k, note?}`, from the
  structure's `SpaceObj`s and their working notes.
- **Working notes set apart.** "Space for working" as a text's last paragraph is set apart into the space's `note`
  (A13, `WORKING_MIN` 20 pt). It moves into the section builder (`stage2-structure.md` 5.7).
- **Marks at the foot.** A marks slot at least 1.5 line steps under the content moves beside the last line (A12,
  `MARK_FOOT` 20 pt restated).

### 5.5 The question (`assemble/question.ts`)

`assembleQuestion(ctx): {question, work, report}`:
1. **Metadata:**
   - `format`, `course`, `id`, `origin`;
   - `source` (`paper`, `ms`, `section`, `q`, `label`: the series' label template);
   - `type`, `answer`;
   - `marks`: the facts' total, from the classification;
   - `parts`: labels and parents from the index, marks from the classification, space from 5.4;
   - `credits` from the index.
2. **Styles:**
   - `style` is the paper's measured typography (text profile: size, lf, ps, sup, sub), then re-set if needed (5.6);
   - `ms_style` is the scheme's, with its looks (5.3).
3. **Frames:**
   - `pieces`: the stem and each part that prints text, in part order;
   - `ms`: one per marked part (`q` for a whole question);
   - `ms_head`.
4. **Re-setting** (5.6), compaction (5.7), overlaps (5.8).
5. **Ids** in reading order (4.1). Formula entries (`maths`) come from stage 3; empty in stage 2's courses.
6. **Serialise:** the export (canonical JSON, no indent) and the work file. Figure files come from
   `stage2-output.md`'s writers, keyed by figure object.

### 5.6 Re-setting (`reset/`): the agreed policy

**Which documents** (`needed`): a document whose body family is not `house` is re-set: the old and Revised papers, the
2015 papers, and Word schemes. Modern papers are compared with their original, never re-set.

**The target** (plan 14.1, agreed):

| Document | Face | Size |
|---|---|---|
| a paper or scheme in a sans or the old papers' serif | sqa-font | its printed body size, never above `HOUSE_SIZE` (11 pt): every size × `min(1, 11 / body)` |
| an old scheme whose body is `serif` | sqa-serif (gaining the dozen symbols it lacks: ⇒ ∴ ∘ harpoons, a font task) | its printed size (up to 11 pt) |
| code | sqa-code (or sqa-serif for the 2014-17 Computing Science papers' serif code) | as printed |

- **Consequences:** AH Chemistry's old and Revised papers stay at 10 pt and are never scaled up (the user); the 12 pt
  papers come down to 11 pt; Higher Chemistry's 11 pt papers stay.
- **Leading and scripts** of the old papers come from the newest paper of the course (`lf`, `ps`, scripts), as
  `reset.target` does today; sizes are the document's.
- **The old papers' grid move** (R9; built 2026-10-24, `reset/grid.ts`): label levels' text starts move onto the
  newest paper's grid. The grid is measured per course, as the median x (from the page's number column) of the first
  text after each label level in the newest paper, replacing 25/50/79/101 pt; a multiple-choice stem is a level of its
  own (Higher Physics 2026: stems 24.8 pt, a structured question's text 25.9, parts 48.6, subparts 77.8; the old
  papers' 19.8-21.9, 47.8-51.0, 76.2-79.4). A label moves with its level's text, everything else with the column it
  starts in; the number and the marks stay, and a question printed in a second column measures from its own number.
  The newest paper is the newest in the current layout (`Course.newest`: `papers().at(-1)` was the alphabetical last,
  `revised_higher_2015`, itself an old paper, whose spacing the old papers took).

**Per frame:**
1. **Note the printed measures** of every text: printed lines (x0, x1, baseline, top, bottom, glyphs), anchors (slots
   and texts riding a line), printed bottoms.
2. **Set** every text in its target face and size (`layout.place` with the target style). Formulas keep their printed
   widths in stage 2 (none in its courses), and stage 3's widths after.
3. **Rooms** (`rooms.ts`). One obstacle index per frame: printed boxes of non-text objects, figure strokes as segments
   (not boxes), rules, container edges.
   - **`room(line)`** is the distance from the line's start to the first obstacle along its band, beyond its printed
     end, less `CLEAR` (1.5 pt).
   - **A text's room** is per line, never less than its printed width.
   - This one computation replaces `_room`, `_line_rooms`, `_label_room` and the code pre-pass, and `_room`'s side
     effect on `w` (R4) becomes an assembly rule: a section's `w` never crosses a vertical rule or object beside it.
4. **Fit** (`fit.ts`), in the agreed order, per text (or, for 4.4, per figure or table):
   1. **Fits:** nothing to do.
   2. **Tracking.** Over by at most `TRACK_MAX` (5%): one negative `track` for the whole text, the least that fits
      every line. A code text uses only this and room, never a size change or re-breaking.
   3. **More room:**
      - a label or line running on into empty space takes the room up to its next obstacle, past its printed box;
      - a scheme cell's text may widen its column into a neighbouring column's spare width (the narrowest gap its
        texts leave), moving the column rule (the table's `cols` change; the rule stays drawn where the cells meet).
   4. **One size for the whole figure or table.** Its texts that still overflow give one common scale,
      `min(room / width)` over them, applied to all its texts, so sizes never mix inside a figure or table. A text
      step 2 tracked drops that tracking where the size alone fits it (never the tracking it printed with).
      - The scale stops at `GROUP_MIN` (0.85). Text set smaller than that looks wrong (the user, plan 14.1: today's
        0.6-0.8 cases), so a figure or table that would need less keeps 0.85 and its overflowing texts are flagged
        (7).
   5. **Body paragraphs.** A paragraph outside figures and tables with soft breaks is re-broken at its width by
      `rebreak.js`. Words never move across a forced break, and forced breaks stay forced (the editor's rule, section
      11). It is listed for review ("re-broken"). The lone "or"/"and" rule (R1) goes.
   6. **Short labels** outside figures and tables (three words or fewer): set to their room, at least `GROUP_MIN`
      (0.85), else flagged. Shrunk text keeps its printed pitch (R6). Python's `SHRINK_MIN` (0.6) goes.
   7. **Anything still over** is listed as `overflow` for review.
5. **Old schemes' "(1)"** goes by where its line ended (R10).
6. **Report:** `{rebroken, ls, scaled, shrunk, overflow, overlaps}` per side, in the work file. The reset check reads
   it (`stage2-output.md` 5.3).

**Expected**, from plan 14.1's measurement:
- about 2,000 texts need tracking (invisible at 5%);
- about 580 need more (180 by more than 10%), most taking room or a figure's or table's one size;
- the rest are flagged.

### 5.7 Compaction (`site/js/core/compact.js`)

```js
export function compact(container, measure)   // container: frame | cell | option group | table; returns the new size
```

**Containers:**
- a **frame** grows;
- a **cell** grows its row;
- an **option group** grows;
- a **figure** is rigid;
- a **table** row takes the largest growth of the cells ending in it.

**The algorithm:**
- Objects whose text grew taller push down what lies below them (under their printed extent), by the growth.
- Anchored objects (slots and texts riding a line) move with their line, and are processed after their anchor, so an
  anchor printed 2 pt above its line keeps it (appendix e §2.4).
- It is one recursive function, shared with the editor's push-down (`edPlace`) and replacing `reset._compact`,
  `_group`'s push, `_table`'s rows, the piece `h` update and `export._grow`.
- `text_overrides.json` is applied before compaction.

### 5.8 Overlaps (`reset/overlaps.ts`): every level

Ink items at every level (words through `wordsOf`, slots, figure strokes, boxes) are swept by x per frame, cell and
group:
- **A finding** is two items whose ink now overlaps by more than `WORD_HIT` where the print had them apart.
- **Words carry their source glyph ranges** from the IR, so printed words and model words are paired by glyphs, not by
  count. That fixes the silent fallback to boxes.

Cells and groups are included (the user's decision), so tables' 74-90% of scheme texts are checked.

### 5.9 The shared core (`site/js/core`)

- **`layout.js`:**
  - `place(section, style, measure?)` threads an optional run-width function through `width`/`lineWidth`. The layout
    check passes the printed-font measure, which stays in the converter.
  - `wordsOf(section, style)` gives word and character boxes for the comparison and overlaps.
  - `textBox(section, style)` gives one height, formula depth included.
  - For speed, metrics compile per face into numeric tables (code point → advance; `(a << 16) | b` → kern) when loaded.
  - In Node: `setMetrics` from `site/fonts/metrics.json` (`loadMetrics` uses `fetch`, which cannot read `file:` URLs).
- **`maths.js`:** a unit-size entry per (tex, own settings); `mathsBox` scales it when the exact key is missing. This
  replaces the converter's `TYPESET` and the silent fallback to `_ph.w`.
- **`rebreak.js`:** `edtext.js`'s `txRebreak` and its helpers (`edtext.js:20-129`) moved unchanged in rule:
  - re-break from an edited line at the section's width until breaks meet the stored ones again;
  - never across a forced break.

  The editor imports it from the core.
- **`compact.js`:** 5.7.
- **`frame.js`:** `walk`, `objectBox`, `frameHeight` and `closeSpaces` moved from `piece.js`. `piece.js` imports them.
- **`scheme.js`:** a frame with `same` draws the frame it names. Its slots (`filled`) work per part as today.

## 6. Interfaces

- **Reads:**
  - `SideObjects` (`stage2-structure.md`), `QuestionSpec`;
  - `DocMeasures` and the index (number columns);
  - the classification (marks, parts) and `identical.json`;
  - `answer_space.json` and `text_overrides.json`;
  - figure files (`stage2-output.md`).
- **Provides:** the export and work files, the re-set report and the frame IR, for checks and the comparison
  (`stage2-output.md`).

## 7. Tests

| Test | What it asserts |
|---|---|
| `test/assemble/frame.test.ts` | Containment: a figure in a cell becomes its child with its labels; a text 2.5 pt outside a cell stays in the frame. Clipping of a table running past its region. Ids in reading order inside cells. |
| `test/assemble/schemegrid.test.ts` | On an old scheme page drawn in 12.7 pt pieces: columns and borders; the outer margin found; junctions part of rules. |
| `test/reset/fit.test.ts` | Each step of 5.6's order on synthetic frames: 3% over → `track`; 8% over in a figure → one scale for all its labels; a paragraph re-broken keeping its `br`; code never re-broken. |
| `test/reset/overlaps.test.ts` | An overlap inside a cell found; words paired by glyph ranges. |
| `tests/core.test.mjs` | `rebreak.js` and `compact.js` (core, run by `npm test`): the editor's cases moved from `editor.test.mjs`; layout fixtures (the 531 cases of `layout_fixtures.json` kept as a golden file). |

## 8. Validation

- **Objects** against Python's export by class (`stage2-structure.md` section 8); here, frames' `w`, `h`, origins and
  regions within 0.5 pt.
- **Re-setting** on the nine stage 2 courses:
  - the counts of each decision (`track`, room, one size, re-broken, shrunk, overflow) against plan 14.1's expectations;
  - a contact sheet of every text whose size changed, or which re-broke or overflowed, drawn over the printed text;
  - the user reviews what stays flagged on the review page.
- **Format:** the site draws every exported question (`npm test` on a sample), and the editor opens them
  (`npm run test:editor`).

## 9. Tasks

| # | Task | Files | Depends | Check |
|---|---|---|---|---|
| 6.1 | Core hooks: `place(…, measure)`, `wordsOf`, `textBox`, compiled metrics; `setMetrics` in Node | `site/js/core/layout.js` (+`.d.ts`) | — | Layout fixtures unchanged (`tests/layout.test.mjs` until stage 5); `npm test`. Done: `place`, `width`, `lineWidth` and `wordsOf` take a `measure` (default `runWidth`); `setMetrics` compiles each face's advances and kerning into maps (`faceTables`); `.d.ts` files for `fontmetrics.js`, `layout.js`, `maths.js`; 531/531 fixtures, `npm test` passes. |
| 6.2 | `rebreak.js` and `frame.js` moved; the editor imports them | `site/js/core/rebreak.js`, `frame.js`, `site/js/edtext.js`, `piece.js` | 6.1 | `npm test`, `npm run test:editor` unchanged. Done: `edtext.js`'s paragraph atoms and re-breaking moved unchanged to `core/rebreak.js` (the editor reads them from `CORE.rebreak`); `frameHeight` and `closeSpaces` moved to `core/frame.js` with `walk` and `objectBox` (not in `piece.js`: ported from Python's `assemble.walk` and `geometry.object_box`, without `from`); the bundler reads generator exports; both suites pass. |
| 6.3 | `compact.js` | `site/js/core/compact.js` | 6.2 | `tests/core.test.mjs`; the editor's push-down uses it, editor tests pass. Done: `compact(container, measure)` (heights now, boxes before, anchors with `lineTop`); the editor's `edPlace` adds through it, a thing added given its place's foot as its box before, slots but numbers and labels riding their text (`edAnchors`); `tests/core.test.mjs` (compaction and re-breaking, 15 cases) runs first in `npm test`; both suites pass. The editor's typing cases stay in `editor.test.mjs` (they drive the page). |
| 6.4 | The IR and frames | `assemble/ir.ts`, `frame.ts` | 5.6 | `frame.test.ts`; N5 D&M frames' origins, regions and `w` equal Python's. Done (`assemble/ir.ts`, `frame.ts`; `objectsdiff --kinds frames`): N5 D&M 704 of 965 of Python's frames the same (each region's origin and `dy`, `w`, `h`), Higher GC 686 of 910; every other one differs because its regions do: Python's empty continuation regions on the next page, which the index drops (202 and 180 paper frames, 10 and 9 scheme), and scheme rows the index starts at their own rule where Python's began 3 pt higher with the rule stubs above (46 and 10; 2 and 25 paper). Frames whose regions agree agree in origin, `w` and `h`. The origin is Python's (the first object's top), not the region's top the design named: equal to Python's is the check, and assembly's y = 0 is where the content starts. |
| 6.5 | The scheme grid and scheme frames | `assemble/schemegrid.ts`, `scheme.ts` | 6.4 | `schemegrid.test.ts`; N5 D&M and Higher GC scheme frames and headers against Python's, by class. Done (`assemble/schemegrid.ts`, `scheme.ts`; `objectsdiff --kinds schemes`): frames' `marks` N5 D&M 403 of 403 the same, Higher GC 396 of 398 (the two: marks by line adding up to the classification's 3 and 6, where Python took the row's first, 1 and 3); headers 102 of 102 and 56 of 56 (origin, size, titles, shading and rules). The Max mark column is the page's "Max mark" title's (on one line or "Max" over "Mark"), else the header page's; a part marked by its parts one by one has no frame mark (Python's none). The header band is the index's head region, its titles parted by its rules. Edge snapping is left for the export (6.6), where its effect on the drawn scheme can be judged. |
| 6.6 | Spaces and the question writer | `assemble/spaces.ts`, `question.ts` | 6.5 | N5 D&M exported; every question drawn by the site; `parts[].space` equal to Python's `_space`. Done (`assemble/question.ts`, spaces in `frame.ts`, the `export` stage, `tools/drawcheck.ts`): N5 D&M's 102 questions exported to `pipeline/export/q/` and all 102 drawn by the site's core in Chromium (`renderPiece`, `renderScheme`) without an error; answer space: 214 of 561 paper pieces' `space`, `space_style` and `spaces` equal to Python's, the other 347 from regions the index set apart (319 within 5 pt; 28 more, where the index puts a boundary at the next part's ink), no other difference. Python's `_marks_up` (marks at the foot, the old sciences) and `_working_apart` (Higher CS's "Space for working" as a text's last paragraph) are not ported yet: they come with the courses that print them (5.8, stage 3). |
| 6.7 | Re-setting: target, rooms, fit, report | `reset/reset.ts`, `rooms.ts`, `fit.ts` | 6.6, 6.3 | `fit.test.ts`; the decision counts on the nine courses; contact sheets. Done (`reset/`, the question writer, `tools/resetsheet.ts`, `fit.test.ts`): in N5 D&M 1 of 5,406 re-set texts takes letter spacing and nothing else changes; in Higher GC 8 of 2,634 (Python shrank 10 labels and fitted 1 text, and shrank 17); no text needs room past its rooms, one size, re-breaking or shrinking. The contact sheets (each changed text drawn by the site over its print) show the spacing invisible. The other seven courses' counts come with their exports (5.8). The work file holds each side's report, and each object's printed page, box and (a text) model origin; its `at` is where it printed, before re-setting moved it. |
| 6.8 | Overlaps at every level | `reset/overlaps.ts` | 6.7 | `overlaps.test.ts`; findings listed per course. Done (`reset/overlaps.ts`, `overlaps.test.ts`; `resetsheet.ts --kinds overlaps` draws them): N5 D&M 0, Higher GC 0, as Python's. Each frame's items swept once in frame coordinates, its cells' and figures' with its own: words (paired with their printed glyphs by the order of their letters, which re-breaking keeps; a ligature's letters share its glyph), slots, table rules, line shapes and rects, figure strokes and pictures. A word's box is its own size's (`wordsOf` now gives each word its size): at the text's size, Higher GC 2015 Q1's 7.7 pt labels read as 3 overlaps with the picture they are printed on. |
| 6.9 | Merged frames in the core and the export | `assemble/scheme.ts`, `site/js/core/scheme.js` | 5.7, 6.6 | The five cases drawn whole on the site; their other parts point to them. Done (`question.ts`, `scheme.ts`, `scheme.js`'s `schemeRows`): a merged piece is one frame under its first key, the others `{"same": first}`; a merged scheme frame has no mark of its own, so each marks slot shows its own part's (`filled()`); the scheme draws a `same` part by the frame holding it; the comparison's page, the drawing check and the server's originals draw the holding frame once. Both courses draw whole; the site shows merged parts on the paper side with stage 4. |

## 10. Risks

- **The core is shared with the site.** Changes go in with `npm test` and `npm run test:editor` passing. The site's
  look must not change for questions the new pipeline has not re-exported yet.
- **Wider scheme columns** (5.6, 4.3) move a rule's x. They are listed per table in the report, so a bad case is seen.
- **10 pt AH Chemistry** questions are drawn a tenth smaller than modern ones in a built paper (the user's decision).
  Nothing to do; noted for the site's review.

## 11. Changes to the architecture

`reset/` gains `fit.ts` (already listed) and `rooms.ts`. `site/js/core` gains `rebreak.js`, `compact.js`, `frame.js`
and `.d.ts` files.

## Found while building

- **6.3, compaction.** Python's three push-downs differed, and `compact.js` takes one rule each:
  - a table's row grows to what its cells need, keeping the row's own space under them (the least of its cells'),
    not by the largest growth: a cell grown inside the room a taller cell left grows nothing (Python grew it);
  - a frame or an option group keeps the space under its lowest content, growing or shrinking with it (Python's
    piece `h`); a thing the editor adds at a piece's foot now grows the piece by itself and its gap (it filled the
    room under the content before);
  - a drawn shape keeps what lies inside it inside: a column's rule runs on to its moved foot rule (`export._grow`'s
    rule across the growth, generalised), and an answer space moves with what is above it, its note too (neither
    Python's re-setting nor the editor moved them);
  - what is pushed is what lies under a thing across from it, through what is under that (Python's `_compact`); the
    editor moved every row after the place, its marks slots at the piece's edge included, so those now ride their
    text as anchors.
- **6.7, re-setting.**
  - **Only sans bodies in stage 2.** Every stage 2 document re-set is in Trebuchet MS (the Word schemes, the
    2014-2015 papers, at 11 or 11.04 pt): no Imprint or Times body. The old schemes' Times body in sqa-serif (built in
    stage 3, 8.11) and the old papers' grid move (R9, built in stage 3) were left for stage 3, with the courses that print them; the target already takes the newest
    paper's spacing for an Imprint body. A scheme column widening into its neighbour's spare width is not built: no
    stage 2 text needs room past its own.
  - **Other texts are obstacles,** by their printed lines (5.6 listed non-text objects only): a line must not run into
    the text beside it, and by lines a long paragraph's short last line leaves room beside it.
  - **A section's lines share its first's edge.** A record's own `right` takes its line's start as its inset, so a
    hanging line's edge came in by the hang; with it, 5 of N5 D&M's 6 letter-spaced texts had room after all.
  - **Justified paragraphs stay justified** (Python made them ragged): their lines are measured at their natural width,
    and a justified text keeps its `w`.
  - **A text's `w`** afterwards holds its lines and does not cross its narrowest room (R4), on re-set texts only: the
    modern papers keep Python's widths for the comparison.
  - **Code keeps its printed size** while the body scales (sqa-code as printed), and only takes tracking. So do an
    old scheme's Times runs (sqa-serif as printed) and every formula (2026-10-25, the user: at MathType's size, as on
    the modern papers, drawn/printed width 0.997; set at the body's 11/12 they were 0.90-0.92, smaller than the Times
    text beside them and, alone on a line, a point or two above it: old AH Maths schemes' texts off their printed line
    165 → 19, its formulas alone on a line 113 → 9).
  - **Each text stays on its printed first baseline** (2026-10-25): its sizes change its first line's height (a text
    scaled, a formula kept), and its top moves by that, not its line (`BASE_MOVE`, 0.05 pt, less is rounding: an
    11.04 pt body set at 11). Kept by its top, an old paper's sentence sat 1.6-2 pt above the formula-led text after
    it on its line, an old 2014 scheme's lines 2-3 pt above their print (a smaller bold vector first): AH Maths' texts
    and formulas off their printed line 46 and 30 → 14 and 15; Higher Physics' words failing 319 → 276, formulas
    260 → 230, rules 31 → 21, malformed sides 8 → 5; AH Physics' words 329 → 267, formulas 497 → 455.
- **6.8, overlaps.** One sweep per frame in frame coordinates covers its cells and figures too (and what lies across
  their edges). A text whose runs do not pair with its glyphs takes its printed words where they are drawn less its own
  move, so only a move can make it overlap (Python fell back to boxes, which hold every line's reach). Two rigid things
  are never paired: they cannot meet anew unless a text moved one, and then the text meets them first.

- **5.8, the other seven courses.**
  - **A cell's text fits to what is drawn beside it** (its rules as drawn, the next cell's text), not its first line's
    inset; tables' rules as drawn are rooms' obstacles and overlaps' items.
  - **A group's text no scale down to `GROUP_MIN` fits** is flagged and sizes nothing (N5 CS 2014 Q17's keyboard
    labels: "w" would have set the whole board at 0.85 and still not fitted).
