# Stage 1 design: rows, rule lines, the page index and document measures

Part of the rewrite's detailed design (`README.md` in this folder). It builds on `architecture.md` and `stage1-pdf.md`.
The analysis behind it is in appendices [b](../b-rows-and-formulas.md) (part A) and [d](../d-structure.md) (§2.2, §3),
with [a](../a-pdf-reading.md) for the measures.

## 1. Scope

**Covers** what every later stage reads about a page's text and rules, built once per page or document:
- the spatial index (`core/spatial.ts`);
- rows, words, segments and lines with their scripts (`text/rows.ts`);
- chunks (`text/chunks.ts`);
- rule lines (`structure/rulelines.ts`);
- the document measures: profile, text profile, furniture, totals and footer (`measures/`);
- the vocabulary file and its loader (`core/vocabulary.ts`, `shared/vocabulary.json`).

**Replaces:**

| Python | Lines |
|---|---|
| `lines.py` | 468 |
| `profile.py` | 104 |
| `textprofile.py` | 110 |
| `furniture.py` | 399 |
| `vocabulary.py` | 24 |
| `common.footer_y` | — |
| `page.by_height`, `page.band`, `page.kept` | — |
| `geometry.py` | 60 |
| the rule-piece code repeated in tables, spec, assemble, runs and maths | — |

About 1,170 lines in all. The estimate is about 1,250 lines of TypeScript, the rule-line index and the vocabulary
loader included.

**Does not cover:**
- the claims, tables and sections that use these (`stage2-structure.md`);
- the formula constructs, which extend the script relation (`stage3-formulas.md`). Stage 3 replaces two of this
  part's line normalisations, loose brackets and loose operators, with the maths axis.

## 2. What the papers and the code showed

- **Page sizes.**
  - A median page holds about 700 glyphs and 50 drawings. In Higher Physics, the 95th percentile is 1,592 glyphs and
    368 drawings.
  - The outliers are Higher 2023 P2's pages of 106,419 drawings and 20,972 pictures, and N5 Physics' heaviest of 5,811
    drawings.
- **Rows today.**
  - Python rows a page three times (furniture, profile, text profile), and each region three more times.
  - `lines.along` runs 637,016 times in a 14-question warm run.
  - Scripts are attached by testing every segment against every other, with an O(glyphs) scan per pair: O(S·N) on a
    whole page, which makes the text profile's per-page call expensive.
- **Rule pieces.** Seven definitions of "collinear rule pieces" exist:
  - tables' `_runs`, `_frame` and `_covered` (pieces end to end within `TOUCH` 1.6 pt, parted by a row rule);
  - spec's `_row_rules` (pieces at one height within 1 pt spanning 40% of the page, 80% drawn);
  - furniture's `_rule_pieces` (end to end within 2 pt, keyed by a rounded height);
  - maths' `stepped` (end to end within 0.5 pt at heights within 1.5 pt, two levels at least 0.3 pt apart);
  - maths' `segments` (an H drawing split into touching runs within 0.5 pt);
  - runs' `_joined`;
  - marking's `row_rule` and parts' `rule_ys` (one drawing at least 100 pt).

  They differ in tolerances, not in kind.
- **Old schemes.** Their rules are drawn a line at a time, in 12.7 pt pieces (revised 2012 scheme Q22 (c)(ii)). Graph
  paper is drawn a square at a time: Higher 2023 P2 Q9 has 34,451 rule pieces. One chaining pass turns both into a few
  hundred lines.
- **Python's cached measures** (`courses/<course>/cache/convert/pages/<source>.{profile,text,furniture,totals}.pkl.gz`)
  are plain pickles of `(stamp, data)`. Furniture is keyed by glyph `n` and drawing index. These are the oracle for
  section 8.

## 3. Files

```
pipeline/core/geom.ts          Box, r2, union, intersect, contains, centreIn, overlapShare, transformRect     ~80
pipeline/core/spatial.ts       Grid (uniform cells, big items apart), SortedIndex, UnionFind, grow()         ~170
pipeline/core/vocabulary.ts    shared/vocabulary.json typed, loaded once; label and phrase matchers          ~140
pipeline/core/packed.ts        objects with typed arrays as bytes (the raw trace's cache, the measures')       ~55
pipeline/text/rows.ts          Rows, Words, Segments, Lines (scripts), line normalisations; regionText       ~420
pipeline/text/chunks.ts        chunks(page, ids, ctx), spaceGaps, isProse, Rules                              ~150
pipeline/structure/rulelines.ts RuleLines: pieces, chains, levels, stepped chains; queries                     ~200
pipeline/measures/profile.ts   body face and size, marks and totals columns, code faces                       ~90
pipeline/measures/textprofile.ts space, widest, lf, ps, scripts, right edge, kerning                           ~120
pipeline/measures/furniture.ts furniture reasons per page, header bands, totals, footer line                  ~330
pipeline/measures/document.ts  DocMeasures: the one-pass builder, its cache record                             ~90
pipeline/tools/measuresdiff.ts measures and furniture against Python's caches (until stage 5)               ~150
pipeline/tools/match.ts        Python's glyphs and drawings paired with the page model's (pagediff's, shared)  ~70
pipeline/tools/accepted.ts     accepted classes by stage: counting, reporting, recording (shared)             ~60
pipeline/tools/rowsdiff.ts     rows, words, lines, chunks and row rules of sampled pages against Python's      ~110
tools/rows_json.py             Python's rows, lines, chunks and row rules for chosen pages, as JSON            ~60
tools/pages_json.py --measures Python's kept measures and footer lines before each source's pages              +30
```

`page.ts`'s `rows()`, `space()` and `rules()` call into these lazily (`stage1-pdf.md` 4.2).

## 4. Data

### 4.1 The spatial index (`core/spatial.ts`)

```ts
export class Grid {                       // one per item kind per page; built once, read-only after
  constructor(boxes: Float64Array /*4n*/, cell = 16 /*pt*/, bigCells = 8);
  // items spanning more than bigCells cells in either direction go to a "big" list checked linearly
  query(box: Box, pad = 0, out?: Int32Array): Int32Array;     // ids whose boxes meet box±pad, ascending, no repeats
  visit(box: Box, pad: number, fn: (id: number) => void): void; // same, unordered, no allocation
}
export class SortedIndex {                // ids by one coordinate (e.g. a box's centre y), for bands
  constructor(keys: Float64Array);
  range(lo: number, hi: number): Int32Array;                   // ids with lo <= key <= hi, by key then id
}
export class UnionFind { constructor(n: number); find(i: number): number; union(a: number, b: number): void; groups(): Int32Array[] }
export function grow(seeds: Iterable<number>, neighbours: (i: number, add: (j: number) => void) => void): Int32Array;
export interface PageIndex {
  glyphs: Grid; drawings: Grid; pictures: Grid;
  glyphsByY: SortedIndex; drawingsByY: SortedIndex;            // page.band()'s replacement: centre y
}
```

- **Cells** are 16 pt, about one and a half body sizes. On the heavy page, 106k small drawings go in about 3,000
  cells; page-sized pictures go in the big list.
- **`query` returns ids sorted.** Callers that iterate rely on page order, as Python iterated lists.
- It replaces the nine ad-hoc indexes appendix b B4 lists, `page.by_height`/`band`, and `_Grid`.

### 4.2 Rows, words, segments and lines (`text/rows.ts`)

All arrays are page-level, built once per page in one sort. A region reads them through a glyph mask (section 5.5).

```ts
export interface Rows {
  n: number;
  order: Int32Array;            // glyph ids, row after row, each row along its direction
  start: Int32Array;            // n+1: row r is order[start[r] .. start[r+1])
  row: Int32Array;              // per glyph: its row (−1 for a glyph dropped as a space lying on letters)
  dir: Uint8Array;              // per row: direction id
  base: Float64Array;           // per row: the first glyph's across value (Python cuts rows against it)
  top: Float64Array; left: Float64Array;     // per row: min box y0 and x0 (Python's sort key)
  word: Int32Array;             // per glyph: word id within the page (−1 for spaces)
  wordStart: Int32Array;        // per word: its first index into order; words are contiguous runs of a row
}
export interface Lines {        // rows split into segments, scripts attached (Python's lines())
  n: number;
  order: Int32Array; start: Int32Array;      // glyph ids per line, sorted along
  line: Int32Array;             // per glyph: its line
  lv: Int8Array;                // per glyph: script level (0 base, +1 superscript, −1 subscript; summed along chains)
  y: Float64Array;              // per glyph: its y as the line reads it (snapped by the normalisations of 5.3)
  c: Map<number, string>;       // per glyph: a character the normalisations changed ("." → "·")
  baseline: Float64Array;       // per line: median across of its level-0 glyphs (Python's line_baseline)
}
```

- **Rows are per direction** (direction ids group glyphs whose `dir`, rounded to 0.01 per component as page.py rounds
  it, are equal). A turned axis title is a row of its own.
- **Rows in reading order:** by `(top, left)`, as `lines.rows` sorts them.

### 4.3 Rule lines (`structure/rulelines.ts`)

```ts
export interface RulePieces {   // what Python's stages read as rules: each H or V drawing's box (an H drawing split
  n: number;                    // into segments where its level strokes leave a gap)
  axis: Uint8Array;             // 0 horizontal (an H drawing's), 1 vertical
  at: Float64Array;             // its box's centre across (y for horizontal)
  from: Float64Array; to: Float64Array;      // its box along (x for horizontal)
  box: Float64Array;            // 4n
  drawing: Int32Array;          // its drawing: stroke, width and dash are read there
}
export interface RuleChains {   // a line's pieces end to end: one drawn line
  n: number; axis: Uint8Array; at: Float64Array; from: Float64Array; to: Float64Array;
  drawn: Float64Array;          // length actually drawn (the union of its pieces)
  pieces: Int32Array; start: Int32Array;     // CSR, along
  gap: Float64Array;            // per entry of pieces: its start past the chain's end before it
}
export interface RuleLevels {   // H drawings at one height, any gaps: what a row rule is made of
  n: number; at: Float64Array; from: Float64Array; to: Float64Array; drawn: Float64Array;
  drawings: Int32Array; start: Int32Array;   // CSR, along
}
export interface RuleLines {
  pieces: RulePieces; chains: RuleChains; levels: RuleLevels;
  first: Int32Array;            // per drawing + 1: drawing d's pieces are first[d] .. first[d + 1]
  chainOf: Int32Array;          // per piece
  near(axis: 0 | 1, at: number, tol: number): Int32Array;      // chain ids within tol across, by `at`
  rowRules(minSpan: number, minDrawn: number): Int32Array;     // levels spanning minSpan (pt) with minDrawn share
  stepped(ids: ArrayLike<number>, barMin: number): number[][]; // maths' rules drawn in steps, over a consumer's pieces
}
```

The constants are in 5.4. Consumers apply their own thresholds to these views. None of them chains pieces itself.

### 4.4 Document measures (`measures/document.ts`)

```ts
export interface DocMeasures {
  source: SourceName; paper: boolean;
  profile: {
    body: { font: string; family: Family; size: number };      // the most common (font, size) of letters
    marks: Record<0 | 1, number | undefined>;                  // per page parity: the marks column's right edge
    totals: Record<0 | 1, number | undefined>;
    code: Family[]; codeSize: Partial<Record<Family, number>>;
  };
  text: {
    space: number; widest: number; lf: number; ps: number;
    sup: { size: number | null; up: number | null }; sub: { size: number | null; down: number | null };
    right: Record<0 | 1, number | undefined>;
    kern: Record<string, Record<string, number>>;               // font name -> pair -> em
  };
  furniture: FurniturePage[];                                    // per page
  totals: { page: number; value: number; box: Box }[];          // question totals "(9)" (papers)
  footer: Float64Array;                                          // per page: the footer's top (y), as common.footer_y
  maths?: unknown;                                               // stage 3 adds the vertical style and equation styles
}
export interface FurniturePage {
  glyph: Uint8Array;            // per glyph: reason (Furn.NONE … ), as Python's string reasons
  drawing: Uint8Array;          // per drawing: reason
  bands: Float64Array;          // header bands (y0, y1) pairs
}
export const Furn = { NONE: 0, BARCODE: 1, FOOTER: 2, WORKING_NOTE: 3, FIXED: 4, REPEATED: 5, HEADER: 6,
  CONTINUED: 7, TOTAL: 8, HIDDEN: 9, DRAWN_TEXT: 10, CHOICE: 11, ACKNOWLEDGEMENTS: 12, COLUMN_RULE: 13, MARGIN: 14,
  OBJECT_MARK: 15 } as const;
```

- **`number_x`** (Python's profile, from the index) moves to the index itself (`stage1-index.md`: the number column
  is measured there).
- **The cache** is one record per document in `courses/<course>/pipeline/cache/measures.sqlite` (`docMeasures(doc,
  names)`; `measureDoc(doc)` measures without it). Its stamp holds:
  - the raw trace's key;
  - the names' digest (`NameTable.digest`: the course's votes and the hand keys, what every name came from);
  - the stamp of `measures/document.ts` with its imports (the measures, rows, the vocabulary, the page model);
  - the vocabulary file's hash;
  - the course's `course.json` hash.

  Python kept four pickles per document. The record is packed (`core/packed.ts`, shared with the raw trace): a JSON
  header and the typed arrays' bytes, zstd.

### 4.5 The vocabulary file (`shared/vocabulary.json`)

One JSON file of the papers' structural words, read once per process by `core/vocabulary.ts`. Each section names its
owner design; the full schema lives here.

```json
{
  "about": "What the papers print that the pipeline reads as structure, not content (docs/rewrite/design).",
  "faces": [ {"match": "…", "family": "house"} ],
  "references": {"serif": ["times.ttf", "timesbd.ttf", "timesi.ttf", "timesbi.ttf"], "symbol": ["symbol.ttf"]},
  "labels": {
    "letter": "[a-h]", "roman": "(?:viii|vii|vi|iv|v|i{1,3})", "capital": "[A-F]", "subroman": "(?:IV|I{1,3})",
    "bullets": "[•–\\-*·▪]"
  },
  "titles": [ ["Question"], ["Expected", "response"], ["Max", "mark"], ["Additional", "guidance"], ["Notes"],
              ["Generic", "scheme"], ["Illustrative", "scheme"], ["Marks", "awarded", "for"], ["Acceptable", "answer"],
              ["Unacceptable", "answer"], ["Answer"], ["Answers"], ["Inner", "margin"], ["Outer", "margin"],
              ["Commentary"], ["Sample", "answer"], ["Allocation"], ["Mark"], ["Marks"], ["Answer/s"], ["Answer(s)"] ],
  "margin": ["DO NOT WRITE IN THIS MARGIN"],
  "fixed": [
    {"text": "(continued)", "where": "anywhere"},
    {"text": "[BLANK PAGE]", "where": "start"},
    {"text": "[END OF", "where": "start"},
    {"text": "END OF SOLUTIONS", "where": "whole"},
    {"text": "Candidates are reminded that the answer", "where": "start", "until": "."},
    {"text": "Write your answers to questions # to #", "where": "start", "until": "."}
  ],
  "workingNotes": [ {"text": "Space for working and answer", "shown": false} ],
  "acknowledgements": ["Acknowledgements", "Acknowledgement", "Acknowledgements of copyright"],
  "choice": "OR",
  "continued": "continued",
  "footer": "^(page|Page|\\[Turn|\\[X\\d|\\[END|\\[BLANK|\\*X\\d)",
  "sectionHeading": "^section(\\d+|[a-z])", "headingEnd": "^[—–―-]\\d+marks$",
  "stamps": ["Looking for more resources? Visit scotpapers"],
  "commands": { "sciences": ["Calculate", "Determine", "State", "Explain", "Describe", "Show"] },
  "characters": {
    "twins": {"Η": "H", "Ο": "O", "Μ": "M"},
    "lookalikes": {"Ʌ": "Λ", "Ʃ": "Σ", "➔": "→"},
    "symbol": {}, "wingdings": {}, "wingdings2": {}, "wingdings3": {}, "zapf-dingbats": {}, "maths-extra": {}, "chem": {}
  }
}
```

- **The `fixed` list** carries every one of `furniture.FIXED`'s 24 patterns, written as plain phrases:
  - `#` stands for a number;
  - `where` is `start`, `whole` or `anywhere`;
  - the optional `until` is the terminator a phrase runs on to (5.6).

  Matching is on the row's compact text (spaces dropped, lower case), as Python matches.
- **Titles are phrases.** A header row is a row whose words split wholly into titles, or into titles' first or
  second lines (`stage2-structure.md` reads them for the scheme frame; furniture reads them here).
- **Sections other parts fill:**
  - `faces` and `characters.symbol`… (`stage1-pdf.md`);
  - `commands` (the index's facts);
  - `characters.twins` and `lookalikes` (`stage2-structure.md`'s runs).
- **Course additions** go in `course.json` under `"vocabulary"`, merged over the shared file (lists appended, maps
  merged).

## 5. Algorithms

### 5.1 Rows (once per page)

`buildRows(page)`, as `lines.rows` but on all of a page's glyphs at once:
1. **Group** glyph ids by direction id.
2. **Sort** each group by `(across, along, id)`, where `across` and `along` are the page model's `across` and `a0`.
3. **Sweep.** A new row starts when `|across − base| > BASELINE` (0.5 pt), `base` being the row's first glyph's
   `across`.
4. **Spaces on letters** (`_on_letters`): a space whose centre lies `ON_LETTER` (0.5 pt) inside a run of the row's
   letters is dropped from the row (`row = −1`). Runs are the row's non-space glyphs merged where they touch within
   0.3 pt.
5. **Primes** (`_primes`): a row of primes alone (′″‴, horizontal) whose baseline is within `PRIME_RISE` (0.15 em)
   above another horizontal row's, and which starts inside that row's extent (+1 pt), joins it, re-sorted along.
6. **Order** rows by `(top, left)`.
7. **Words:**
   - a word ends at a space, or at a gap wider than `WORD_GAP` (0.2 em) of the next glyph's size;
   - the gap is the next glyph's `a0` minus the previous glyph's `a0` plus its box width (`lines.words` measures it
     so).

**Regions see these through a mask.** A region's rows are the page's rows filtered to its glyphs. Python rows each
region's glyphs alone, so in one case the two differ: where a region boundary removes a row's first glyph, which set
the base against which the row was cut. That case is counted in validation (an accepted class if it occurs: "rows
once per page").

### 5.2 Segments and scripts (once per page)

`buildLines(page)` replaces `lines.lines`:
1. **Segments.** Each row is split at gaps wider than `APART` (3 em) between one glyph's end and the next's start,
   then split again where a base stands between script glyphs (`_between_bases`).
2. **Line normalisations** (5.3).
3. **The script relation.** For each segment `i`, the candidate bases `j` are found through a `SortedIndex` of segment
   baselines per direction, among those within `SUP[1]` (0.8) or `SUB[1]` (0.55) of the largest size. No pair loop.
   Candidate `j` must:
   - share its direction and have a letter or digit (`base_ok`);
   - be larger: `size_i ≤ SCRIPT_SIZE` (0.88) × `size_j`;
   - have the rise `up = base_j − base_i` in `SUP` × `size_j` (+1) or `−up` in `SUB` (−1);
   - overlap along within `NEAR` (0.6 em) of `j`'s extent;
   - have a non-space glyph of `j` touching it (after it, before it or over it within `NEAR`), and `i` must be smaller
     than `SCRIPT_SIZE` × that nearest glyph's size.

   **Choosing a base.** The nearest in height wins. Two within `TIE` (0.1 em) of each other: the one whose nearest
   glyph is nearer along. A segment of `WORDS` (3) or more words keeps level 0 but still joins the base's line.
4. **Chains:** `home[i] = j`. Levels are summed along each chain; each chain's root is a line.
5. **Line order and baselines.**
   - Glyphs are sorted along within a line.
   - Lines are ordered by the top of their level-0 glyphs (all glyphs if none), then left.
   - `baseline` is the median across of level-0 glyphs.

`size` of a segment is the median size of its non-space glyphs (its first glyph's if none).

**Cost.** Segments are sorted by baseline per direction, and each looks up candidates in a window of at most
`(SUP[1] + SUB[1]) × max size`. So the relation is O(S log S + candidates), where Python's was O(S²·N).

### 5.3 Line normalisations (once per page; they set `Lines.y` and `Lines.c`)

Python runs these inside `lines()` on copies. They run once per page, writing only the `Lines` overrides, so the page
model stays as read (for the page diff) and every consumer of lines sees the same result.

| Pass | Rule (constants as Python's) | Stage 3 |
|---|---|---|
| **Raised points** | A segment of only "." standing `RAISED` (0.15-0.4 em) above another segment's baseline, with digits against it either side (within 0.2 em), moves to that segment as "·" on its baseline (old 2007 scheme Q23). | stays |
| **Loose brackets** | A segment of only brackets, each level with another segment's baseline within `BRACKET_DRIFT` (0.25 em) and within 0.6 em of one of its glyphs, joins it on its baseline. | replaced by the maths axis |
| **Loose operators** | A big operator (∫∑∏∮) on a baseline of its own, at least `BIG` (1.2) times its row's size, dropped `DROP` (−0.1-0.45 em) under the nearest row's baseline beside a glyph of it (within `NEAR`), joins that row. | replaced by the maths axis |

Snapped `y` values are rounded to 0.01 (`r2`) as Python rounds them.

### 5.4 Rule lines (once per page)

1. **Pieces.** Every Python stage reads an H or V drawing's box as the rule (tables, furniture, the scheme's frame,
   row rules, underlines), so a piece is that box. An H drawing whose level strokes (`LEVEL` 0.6 pt) fall into two or
   more runs touching within `TOUCHING` (0.5 pt) is one piece per run, its box the run along and the drawing across
   (maths' `segments`: Word draws two fraction bars side by side as one path, and they stay two). `at` is the box's
   centre across.
2. **Chains.**
   - A line is the pieces on one axis within `AT_TOL` (1.0 pt) across of the first, in order of `at`. Its pieces are
     taken along (ties by id), and a piece starting within `JOIN` (2.0 pt) of the chain's end so far (or overlapping
     it) joins the chain.
   - **Each chain keeps its gaps** (`gap`, the start of each piece past the end before it). A consumer with a stricter
     end rule splits a chain where a gap exceeds its own tolerance: tables at `TOUCH` (1.6 pt), as Python's tables
     join; furniture and the scheme grid at 2.0 pt. Tables also keep their own "parted by a row rule" test as a filter
     over chains (`stage2-structure.md`).
3. **Stepped rules** are a query, `stepped(ids, barMin)`: maths' `stepped` over the H pieces a consumer passes (its
   filter decides which pieces chain, as Python's did). Pieces end to end within 0.5 pt at heights within `STEP`
   (1.5 pt), the first chain begun winning, whose heights stand at exactly two levels at least `RISE` (0.3 pt) apart
   and with one piece `barMin` long or more, are one rule. Pieces at one height, and a curve's short strokes climbing
   through many heights, stay alone.
4. **Levels.** spec's `_row_rules`, exactly: H drawings by the sum of their box's edges, a level each run within
   `LEVEL_TOL` (1.0 pt) of its first's centre, with its span and its drawn length (the union of the drawings' spans).
   `rowRules(0.4 × page width, 0.8)` reproduces spec's `_row_rules`.
5. **Lookups:** `near()` by binary search on `at`; a piece's chain through `chainOf`.
6. **Sorting.** The page's coordinates are on 0.01 pt, so the sorts are `orderBy` (`core/spatial.ts`): a counting
   sort on the key's step, each bucket holding keys a rounding apart sorted by the exact key. It orders exactly as a
   comparator sort does, ties by place, in O(n + range).

Graph paper on Higher 2023 P2 Q9 (103,851 drawings, 72,829 pieces) comes down to 824 chains, so the tables' graph
test runs on lines, not squares.

### 5.5 Region views

```ts
export interface RegionText {
  glyphs: Uint8Array;           // mask over the page's glyphs
  rows(): Int32Array[];         // the page rows' glyphs in the region, in row order, empty rows dropped
  lines(): Int32Array[];        // the page lines' glyphs in the region, in line order
}
```

`regionText(page, mask)` (`text/rows.ts`) is built lazily; the text profile reads the page's lines less their
furniture through it, where Python cut lines from the glyphs left.

- A line whose glyphs straddle two regions appears in both, each with its own glyphs.
- Where a region drops a line's base but keeps its scripts, the scripts' `lv` stays as the page decided. This matches
  Python only where the base was in the region too; the case is counted in validation.

### 5.6 Chunks (`text/chunks.ts`)

`chunks(page, ids, ctx)` ports `lines.chunks` (ids: one line's glyphs in its order). Its parameters become one
`ChunkCtx`:

```ts
export interface ChunkCtx {
  widest: number;               // the document's widest word space (em)
  space: number | null;         // the body's word space (em)
  vrules: Box[];                // vertical rules crossing the region (from RuleLines chains)
  strokes: Box[];               // slanted strokes (structural formulas' bonds)
  starts: number[] | null;      // where an MCQ piece's lines start
  options: string;              // the course's option letters ("ABCD"; lines.py's OPTION, one of them)
  fonts: { family: Family }[];  // DocModel.fonts: a code face's space is no word space
}
```

**The rules, unchanged** (appendix b A3, L10-L15):
- **Gaps.** A gap wider than `widest` em cuts, measured from one printed glyph's end to the next's start.
- **Justified lines.** Three or more alike spaces, within `UNIFORM` (0.06 em) of each other and at most `UNIFORM_MAX`
  (1.0 em), widen `widest` to the largest + `MISSING` (0.2 em). So does a prose line (12+ printed glyphs, 60%
  letters) whose spaces are 60% alike and at most `PROSE_MAX` (2.5 em).
- **Tabs.** A printed tab always cuts (`_tabbed`).
- **Operators.** A binary operator binds a gap up to 1 em after it.
- **Labels.** After a label (`LABEL`: bullets, I-IV, (a), (iv), 1.), a jump `TAB` (0.15-4 em) past a word space cuts.
  So does an option letter followed by a jump past the line's median gap + `OPTION_JUMP` (0.2 em), or, in an MCQ piece,
  a jump with no space glyph or one landing where a line starts.
- **Rules and strokes.** A vertical rule standing between two glyphs cuts (its middle between them within 0.3 pt,
  crossing the line's lower half em). So does a slanted stroke in a gap of 0.33 em or more.
- **Code spaces.** A space in the code face never counts as a word space (`space_gaps`).

**Efficiency:**
- the median of gaps is computed once per line;
- vertical rules and strokes come from the region's rule lines, pre-filtered by the line's band;
- `Rules.between` is a binary search over rules sorted by their middles.

The prose test ("12 printed glyphs, 60% letters") is `isProse`. The text profile's is another (three spaces, letters
60% of the line's base glyphs) and stays its own.

### 5.7 Profile (`measures/profile.ts`)

As `profile.py`, over the document's rows:
- **The body:** the most common `(font, size)` of letters, counted in a `Map` in page order. The first inserted wins
  ties, as `Counter.most_common` does.
- **Marks and totals columns,** per page parity:
  - a row's last word starting past 0.75 of the width, at least `ALONE` (1.5 em) clear of the word before;
  - on papers, a 1-2 digit word is a mark and "(n)" a total;
  - on schemes, `MS_NUMBER` ("2", "(6)", "2•", "3+") clusters 2 pt wide with five or more members. The first cluster
    is the marks column and the last the totals column.
  - The edge is `_cluster_edge`, the median of the biggest 2 pt cluster, found by one sliding window. Edges need 3 or
    more candidates (2 for totals).
- **Code faces:** the families in the code role. A course's older code face (`code_faces`) counts where it prints at
  least `OLD_CODE_MIN` (200) letters at one size, more than the code role does; `codeSize` is that size.

### 5.8 Furniture (`measures/furniture.ts`)

The order and reasons are `furniture.py`'s. The page's rows and words are the page model's (5.1), and the footer line
is computed from rows (5.9). Per document:

1. **Counting passes, over all pages.** Each row (non-blank) is split into segments at gaps over `SEGMENT_GAP` (3 em),
   then counted:
   - `seenRows` by (text, round x0, round y0);
   - `seenTop`: compact texts in the top band (12% of the height);
   - `seenBody`: sentences of 6+ words outside the bands;
   - `seenDraw`: drawing boxes rounded;
   - `seenMargin` and `seenColumn`: margin and column rule keys, papers only.

   Keys round with `pyRound`, as Python's `round` (half to even): exact .5 coordinates are common on a 0.01 grid.
2. **Titles.** A segment is a title run when its words split wholly into the vocabulary's titles (`matchTitles`: a
   title whole, or its first or last words, so a title's second line under it counts: "mark" under "Max").
   - This replaces `HEADER_WORDS`, `CONNECTIVES`, the "awarded for" exception and the capital test.
   - It is checked against Python's header reasons on every scheme. A difference is a candidate for the titles list,
     not for code.
3. **Per page, in order, the first match wins:**
   1. **Acknowledgements** from their heading to the footer (papers).
   2. **Barcode:** every glyph in the barcode family.
   3. **Choice:** a bold "OR" just above a question's first line (papers).
   4. **Footer:** at or below the footer line, matching the vocabulary's `footer`.
   5. **Working note.**
   6. **Fixed phrase.** A vocabulary `fixed` entry matches. With `until`, the phrase runs on over following rows (each
      within 2 em below the last) until a row ending in the terminator (`RUNS_ON`, as data). A fixed phrase or footer
      opening "(" or "[" without closing it takes the next row within 2 em that closes it (Python's rule, kept).
   7. **Section heading's end** (papers), and the bold rows under a section heading.
   8. **Repeated:** a row seen on `REPEATS` (3) or more pages at its place, in a band, unless a sentence the body also
      prints. Also a running heading in the top band seen 3+ times (6+ characters).
   9. **Header:** a title run that is not a lone title lower down.
4. **Word by word** on the rest:
   - "MARKS" at the top (9%) or the right band (papers);
   - margin words in capitals in the right band or turned;
   - "continued" with its label run (schemes);
   - totals "(n)" within one em of the totals column (papers).
5. **Hidden.**
   - A white glyph on no fill.
   - A glyph under a later opaque picture, by `seq`. The picture's `seq` must be greater, and it must be unmasked.
   - New: a glyph under a later paint-out (white fill). Paint-outs were dropped silently before, so this extends
     "hidden" to what a white box covers. It is checked against Python's: only text that printed under a white box
     changes.
6. **Drawn text:** on papers of courses whose `unknown_faces` is `"drawn"`, a glyph in family `other`.
7. **Header bands** (`_header_bands`): bands of header rows within `join` (20 pt), grown to their shading, empty
   shading and the rules framing them (drawings at most 1.5 pt tall and 20 pt long, at one height spanning half the
   titles' width), ported exactly. `stage2-structure.md` redefines the scheme header band as "the table row whose
   text is all titles".
8. **Drawings:**
   - in a band → header;
   - repeated (3+ pages, in bands) → repeated;
   - margin rules (papers) → repeated;
   - column rules: an upright in the middle third, half the page tall, or seen 3+ times, with no level rule crossing
     it, plus the rule across the page its band ends on;
   - margin boxes.
9. **Rule pieces** (`_rule_pieces`), ported exactly: a repeated piece with an unmarked piece on its line (to a point)
   within `JOIN` (2 pt) of either end is the rule's, repeated until nothing changes.

Totals are the words marked "total" whose glyphs are still totals after the later passes.

**Built:** `measures/profile.ts`, `measures/furniture.ts` (with `footerLine`), the vocabulary's regular expressions
compiled once (`v.re`, Python's `\d` as any digit) and its `workingNote`. Barcodes are the barcode family's glyphs;
drawn text is the family `other`.

### 5.9 The footer line

`footerLine(page)` is `common.footer_y` over the page's words instead of MuPDF's words:
- words below 88% of the height whose text matches `footer`, unless a word on their line ends within 12 pt before
  them (a sentence running into "Page thirty-five");
- the top of those, else 97% of the height;
- minus 4 pt;
- `turn = false` leaves "[Turn" out unless it is within 10 pt of the rest.

### 5.10 Text profile (`measures/textprofile.ts`)

As `textprofile.py`, over each page's lines minus furniture glyphs (horizontal lines with a non-space glyph):
- **space:** the median width of body-font spaces between two printed level-0 glyphs, in em (0.28 if none);
- **widest:**
  - per prose line (3+ gaps, 60% letters) the median gap; then their 95th percentile + 0.05;
  - at least `space + 0.1`, at most `WIDEST_MAX` (1.0); `space + 0.3` if no prose;
  - the percentile is linear interpolation (numpy's default), implemented once in `core/stats.ts`;
- **lf:** the mode (bin 0.005, ties to the smaller) of line steps / size within 1.0-1.4, for consecutive lines starting
  at one x (rounded); 1.2 if none;
- **ps:** the mode (bin 0.05) of paragraph extra steps over 1.0 pt; 0 if none;
- **sup, sub:** the medians of script share and offset on body-size lines (within 25%), shares 0.45-0.85;
- **right:** per parity, the 98th percentile of body lines' ends clear of the marks column by two body sizes, with 10
  or more lines. Python measured it on papers only. It is measured on schemes too, where text outside tables then gets
  a known right edge for its soft breaks (`stage2-structure.md` 5.7); a scheme with fewer than 10 such lines has none;
- **kern:** per font, letter pairs inside a word (gap −0.2 to 0.06 em, same font, size and baseline) whose median is
  at least `KERN_MIN` (0.005 em) and with which 80% agree.

`core/stats.ts` (median, quantile, mode with Python's tie rules) is shared by every measure.

## 6. Interfaces

- **Reads:** `PageModel` (glyphs with `a0`, `a1`, `across`, `dir`, `cls`; drawings; pictures; paint-outs), `Course`
  (`options`, `unknown_faces`, `code_faces`), the vocabulary.
- **Provides:**
  - `page.rows()`, `page.lines()` (both lazy, once per page);
  - `page.space()` (`PageIndex`) and `page.rules()` (`RuleLines`);
  - `regionText(page, mask)`, `chunks(page, ids, ctx)`;
  - `doc.measures()` (cached);
  - `vocabulary()`, `parseLabel()`, `matchTitles()` and `matchFixed()`, used by the index and the structure.

## 7. Tests (`pipeline/test/text/`, `pipeline/test/measures/`)

| Test | What it asserts |
|---|---|
| `spatial.test.ts` | Grid queries against brute force on random boxes (including page-sized ones); `SortedIndex.range`; `UnionFind`; `grow`. |
| `rows.test.ts` | Synthetic rows: the 0.5 pt cut against the first glyph; a space on letters dropped; a raised prime joining its row (AH Mathematics 2025 P1 Q2's f′(x), 0.7 pt up); a turned row apart; words split at 0.2 em. |
| `lines.test.ts` | Python's 33 synthetic cases in `tools/tests/test_text.py` and `test_foundations.py`, ported. |
| `chunks.test.ts` | Each rule of 5.6 on a synthetic line, including N5 CS 2025 Q12's tab and "… + energy". |
| `rulelines.test.ts` | 12.7 pt pieces end to end become one chain; a stepped underline (two heights 1 pt apart) is one stepped chain; graph-paper squares become one chain per line; `rowRules` on an old scheme's columns with gaps at joints. |
| `furniture.test.ts` | On N5 Physics 2023 MS's header rows (a real page from the repository's PDF): its titles are header; "(continued)" is furniture; the footer line is set. |
| `vocabulary.test.ts` | Course additions merge; `parseLabel` reads "(b)", "(iv)", "(B)", "(II)", "3." with levels. |

## 8. Validation against Python

**`pipeline/tools/measuresdiff.ts <course>`:**
- **Inputs.** It compares every document's profile, text profile, furniture and totals with Python's caches (through
  `tools/pages_json.py`, which streams the pickles as JSON).
- **Matching.** Glyphs are matched by (character, x, y) as in the page diff; drawings by (seq, box).
- **Furniture** differences are listed by reason, both directions.
- **Numbers** must agree within 0.01 (measures) and exactly for counts.

**Rows, lines and chunks.** `tools/rows_json.py <course> <source> <pages…>` imports only `converter.lines` (which
opens no store) and prints Python's rows, lines and chunks for those pages from the page caches. The TypeScript is
compared on 40 sampled pages: two per course, plus old AH Mathematics schemes, Higher 2023 P2 Q9's graph page and a
relationships sheet with turned text.

**Expected classes:**
1. **Rows once per page** (5.1, 5.5): rows cut differently where a region dropped a row's first glyph. Expected rare;
   each is reviewed.
2. **Hidden under paint-outs** (5.8 step 5): glyphs Python kept that an opaque white rectangle covers, painted after
   them and shown by its clip (`hidden-under-paint-outs`). Checked on renders: a stacked copy under the one that shows
   (AH Physics 2020 MS's "(1)"), a relationships sheet's title painted out, a cover's "Page 01".
3. **Header by phrases** (5.8 step 2): any difference is reviewed; titles are added to the vocabulary rather than
   code. Added: "Sample answer(s) and mark allocation" (old and revised Higher and AH Physics schemes).
4. **Footer from the page's words** (5.9): the words' boxes are one em tall where MuPDF's reach the font's ascender,
   so the line is lower: 1.4 pt in Trebuchet at 11 pt, 8.9 pt under a barcode font. A row between the two lines
   changes its reason to or from footer (a "[Turn over" Python called a fixed phrase). Measured:
   `footer-from-words`.
5. **Hidden by picture boxes:** a glyph under an opaque picture whose box or number differs from Python's (the page
   diff's picture clips), either way (`hidden-by-picture-boxes`).
6. **Right edges on schemes** (5.10): new (`right-on-schemes`).
7. **Barcodes by family:** a glyph in the barcode family is barcode, where furniture.py matched only some names
   (`barcode-by-family`: old Higher Physics' covers' "TTF30O00").
8. **Renamed glyphs:** a glyph the page model names otherwise takes another reason (`renamed-glyphs`).

**Exit:** every document's measures equal Python's or in an accepted class; the 40 pages' rows, lines and chunks
equal.

## 9. Tasks

| # | Task | Files | Depends | Check |
|---|---|---|---|---|
| 2.1 | Geometry, statistics, spatial index | `core/geom.ts`, `core/stats.ts`, `core/spatial.ts` | — | `spatial.test.ts`; stats match Python's median, quantile and mode on 1,000 random lists. Done: 5,000 values, no difference (numpy's interpolation from a half on included). The trace keeps its own three box helpers, so geometry the readings grow never retraces. |
| 2.2 | The vocabulary file and loader | `core/vocabulary.ts`, `shared/vocabulary.json` (all sections but `faces` and character tables) | — | `vocabulary.test.ts`; every Python pattern of `furniture.FIXED` matched by its phrase on the rows that matched it (from 2.6's diff). |
| 2.3 | Rows and words | `text/rows.ts` | 1.7, 2.1 | `rows.test.ts`; rows of the 40 pages equal Python's. Done (`pipeline/tools/rowsdiff.ts`, glyphs by origin): 1,782 of 1,784 rows and their words the same; the others are the page model's accepted classes (AH Physics old 2011 MS's kept "⇒", old AH Mathematics 2013 MS's "0" for a space), and one page's rows ordered otherwise by brackets now as tall as their ink. |
| 2.4 | Segments, scripts, lines, normalisations | `text/rows.ts` | 2.3 | `lines.test.ts`; lines and levels of the 40 pages equal Python's. Done: 2,022 of 2,024 lines the same, levels and snapped baselines included; the other is the page model's kept "⇒" (and one page's order, from brackets as tall as their ink). Candidates come from a sorted index of baselines and are taken in segment order, so Python's ties fall as they fell. |
| 2.5 | Chunks | `text/chunks.ts` | 2.4 | `chunks.test.ts`; chunks of the 40 pages equal Python's (with Python's measures as input). Done: every line both have cut twice (plain, and with the page's line starts as a multiple-choice piece), with Python's text profile, the page's vertical rules and its small shapes as strokes: 4,042 of 4,044 the same; the other is the page model's "0" for a space (old AH Mathematics 2013 MS, names improved), cut both ways. |
| 2.6 | Rule lines | `structure/rulelines.ts` | 1.7, 2.1 | `rulelines.test.ts`; `rowRules` equals spec's `_row_rules` on every page of three old schemes; Higher 2023 P2 Q9's page chained in under 50 ms. Done: row rules the same on all 62 pages of old Higher Physics 2009, old Higher Chemistry 2010 and old AH Physics 2010's schemes (their rows, lines and chunks too) and on the 40 sample pages; Q9's page in 22-31 ms once warm (115 ms the first call in a fresh process). |
| 2.7 | Profile, footer, furniture, totals | `measures/profile.ts`, `furniture.ts` | 2.2-2.6 | `furniture.test.ts`; `measuresdiff` on N5 Physics and Higher Chemistry (old and revised), classes only. Done (`pipeline/tools/measuresdiff.ts`, glyphs and drawings paired as the page diff pairs them, `tools/match.ts`; classes in `accepted.json`, stage "measures"): profiles, totals and every glyph's and drawing's reason the same on all 72 documents (2,343 pages) but for three classes: `footer-from-words` (the line on every page, and 47 "[Turn over" glyphs footer for fixed phrase), `hidden-under-paint-outs` (8 glyphs under opaque white rectangles, checked on renders: revised 2015 P Q17's "+ 1/2" under the "+ ½" set over it, an ammeter's first "A", a bond's hidden "H") and `hidden-by-picture-boxes` (1 space). The fixed phrases (2.2) agree everywhere. |
| 2.8 | Text profile, the document record and its cache | `measures/textprofile.ts`, `document.ts` | 2.7 | `measuresdiff` on every course, classes recorded; a document's measures under 50 ms. Done: all 16 courses (452 documents, 11,181 pages) agree with Python's caches but for seven classes, recorded: `footer-from-words` (the line on every page), `hidden-under-paint-outs` (343 glyphs), `hidden-by-picture-boxes` (170, nearly all Higher D&M 2026 P's text Python hid under whole picture boxes), `right-on-schemes` (450), `barcode-by-family` (10), `renamed-glyphs` (1), `text-follows-furniture` (1). The text profile's space, widest, steps, scripts and kerning agree everywhere once the titles gained "Sample answer(s) and mark allocation". Covers were checked on renders; two rules came of it (a cover must be an opaque rectangle its clip shows; the band pre-count keeps every box within a point of a band). A document's measures take 35-70 ms warm (median about 50; 120-150 ms cold), with its pages loaded. |

## 10. Risks

- **Region views of page rows** (5.5) are the one structural change from Python here. If validation finds more than
  a handful of differing rows, regions can re-row their glyphs as Python does, with the page's sort reused. That is
  cheap, and keeps the rest of the design.
- **Header by phrases** may need several rounds of titles. It is data, and each round is a vocabulary change.
- **Cost.** The text profile is the heaviest measure. It runs once per document, cached, at an estimated 20-50 ms a
  document.

## 11. Changes to the architecture

- `measures/` gains `profile.ts`, `textprofile.ts` and `furniture.ts` beside `document.ts`, and `core/` gains
  `stats.ts`.
- `number_x` moves from the measures to the index.
