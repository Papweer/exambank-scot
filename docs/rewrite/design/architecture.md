# The new pipeline: architecture (the contract every stage builds on)

Part of the TypeScript rewrite (`docs/typescript_rewrite.md`). This file fixes what every stage shares:
- the code layout;
- the core data types and the interfaces between stages;
- where files live;
- the conventions.

Each area's design (listed, with the order of work, in `README.md` in this folder) builds on it and must not
contradict it. A change here is a decision: it is made here first, then in the area designs.

## 0. How to use these documents

They are written to be implemented task by task, by sessions working at lower effort.

**The read order:**
1. This file.
2. The stage's design.
3. The analysis appendix the stage names, for the old code's rules.
4. The Python module itself, for exact behaviour.

**Each stage design lists tasks in order.** Each task has:
- the files to write;
- the types and functions;
- the algorithm with its constants (value, unit, and where it was measured);
- the real papers it was checked on;
- its tests;
- its acceptance check (usually a diff against Python's last run, the oracle of stage 0).

**How to work a task:**
1. Implement it.
2. Run `npm run check` and `npm run test:pipeline`.
3. Run its acceptance check.
4. Commit.
5. Go on to the next task.

**When the papers disagree with a rule:** a real paper that contradicts a rule in a design is recorded in the stage
design's "Found while building" list and brought to the user. It is never patched with code for one question.

**The Python converter is never edited** (it is the oracle, tagged `python-final`).

## 1. Conventions

**Language.**
- TypeScript run by Node 26's type stripping. That rules out `enum`, `namespace`, parameter properties and decorators.
- Use `import type` for types, and write `.ts` in import paths.
- Constant sets are `as const` objects with a union type: `export const Why = { FURNITURE: 1, SLOT: 2, … } as const;
  export type Why = typeof Why[keyof typeof Why];`.
- `tsconfig.json` is strict, with `noUncheckedIndexedAccess`.

**Style.** As the project writes code:
- short functions;
- comments that say why, citing a question as an example ("old AH 2011 Q4's matrix row");
- a constant per tuned number, with its unit and where it was measured.

Names: files lowercase (`rulelines.ts`), types PascalCase, functions camelCase, constants `UPPER_CASE`.

**Units and coordinates.**
- **pt:** PDF points, origin at the page's top left, y down. This is MuPDF's device space with the identity matrix.
- **em:** the glyph's or formula's size.
- **px:** only in rasters; the comparison works at `SCALE = 3` px per pt.
- **Boxes** are `[x0, y0, x1, y1]` (`Box`).
- **Rounding.** A glyph's direction is a unit vector. Coordinates written to output are rounded to 0.01 pt with
  `r2(v) = Math.round(v * 100) / 100`. Python's `round` (half to even) lives in `core/py.ts`, used only by
  validation code.

**Determinism.**
- Every output is a pure function of its inputs (PDFs, course data, shared data, code).
- No `Date`, no `Math.random`.
- Iteration order comes from sorted keys or from insertion order of sorted input. Every sort has an explicit
  comparator that breaks ties (by id).
- Parallel results are sorted by id before they are written.
- A test runs a sample twice with different worker counts and compares the outputs byte for byte.

**Performance.**
- Page-scale data (glyphs, drawings, pictures, rows) lives in typed arrays (struct of arrays). Question-scale data is
  plain objects.
- No loop over every pair of a page's items: every neighbour search goes through `PageIndex` or `RuleLines`.
- Nothing is computed twice for a question: the lazy nodes of `QuestionContext` (section 6) are memoised.
- A cache is added only where a measurement shows it pays, and it is keyed by content.

**Errors.**
- `throw new PipelineError(code, message, details)`. Codes are listed in `core/errors.ts`.
- A question's error becomes that question's failure; the run carries on and exits 1.
- A watchdog stops a question that overruns its limit (`QUESTION_LIMIT_MS`, 60 000).

**Fonts** (`docs/typescript_rewrite.md` section 14.5, revised by the user 2026-10-22).
- **The site holds nothing of the original fonts:** no file, no outline, no name outside question content.
  `tools/fontcheck.ts` checks every published file.
- **The repository refers to them minimally:**
  - the face table (`shared/vocabulary.json` `faces`), mapping a PDF font name to a family;
  - the naming tool's list of reference files (`references`);
  - the font pipeline.
- **Families** are the ids of `stage1-pdf.md` 4.3: role names for text faces (`house`, `sans`, `text-serif`,
  `serif`, `code`…), each encoding font's own short name (`symbol`, `wingdings`, `wingdings2`, `wingdings3`,
  `zapf-dingbats`).
- **Installed copies** of the originals may be used within copyright, by tools (the naming tool, the font pipeline)
  and by the run (the user, 2026-10-23): outline characters and MathType's unnamed faces are compared against them.
  The run's fonts are listed in `shared/vocabulary.json` (`references`, each file with its hash) and checked at
  start-up (`core/fonts.ts`): a missing one, or another version, stops the run with a clear error, so its output never
  silently depends on the machine.

## 2. The code

Each file's contents are in the area design named beside its folder.

```
pipeline/
  core/        shared by every stage, no PDF or page knowledge                         (stage1-text, run-and-tools)
    geom.ts      Box, r2, box operations, Matrix helpers
    stats.ts     median, quantile, mode with Python's tie rules
    py.ts        Python's round/median, for validation only (written: stage 0)
    json.ts      the canonical JSON writer, writeIfChanged
    errors.ts    PipelineError and its codes
    course.ts    Course: course.json typed, series, sources, papers, question ids, merges, paths
    store.ts     Store: SQLite records with a stamp per record
    stamp.ts     content stamps of files and of a module's import graph
    chars.ts     the character-class table (generated once, frozen as shared/chars.json) and its bit tests
    vocabulary.ts  shared/vocabulary.json typed and loaded once; label and phrase matchers
    trace.ts     rule trace hooks for explain and the census (no-ops unless on)
    colours.ts   colour classes the stages judge by (dark ink, pale or coloured: no table's rule), hex
    svgpath.ts   SVG path data walked as absolute commands (the outline readers, the formula look)
    spatial.ts   Grid, SortedIndex, UnionFind, grow()
    packed.ts    objects of typed arrays as bytes (the raw cache, the measures' records)
    png.ts       PNG files from pixels (the development server's originals, the tools' pictures)
    root.ts      the repository's root
    site.ts      site/js/core's layout model with sqa-font's metrics, as the site draws text
  pdf/         stage 1: from a PDF to a page model                                      (stage1-pdf)
    mupdf.ts, trace.ts, raw.ts, colour.ts, glyphkeys.ts, faces.ts, symbols.ts, names.ts, paths.ts, read.ts,
    page.ts, replay.ts, outlines.ts, outlinereads.ts   (outlines.ts: outline characters; their shapes, the naming tool's shape match too)
  text/        stage 1: rows, words, lines with scripts, chunks                         (stage1-text)
    rows.ts, chunks.ts
  measures/    stage 1: per document                                                    (stage1-text; maths styles: stage3)
    profile.ts, textprofile.ts, furniture.ts, document.ts
  index/       stage 1: the index command and its files                                 (stage1-index)
    doc.ts, questions.ts, scheme.ts, labels.ts, parts.ts, marks.ts, facts.ts, supplements.ts, credits.ts,
    overrides.ts, regions.ts (rules A and B), write.ts, spec.ts, run.ts
  structure/   rule lines (stage 1), the rest stage 2                                   (stage1-text, stage2-structure)
    rulelines.ts, claims.ts, regions.ts, shared.ts, slots.ts, tables.ts, decorations.ts, answers.ts, sections.ts,
    runs.ts, options.ts, figures.ts, region.ts
  assemble/    stage 2                                                                  (stage2-assembly)
    ir.ts, frame.ts (spaces with it), schemegrid.ts, scheme.ts, question.ts
  reset/       stage 2                                                                  (stage2-assembly)
    reset.ts, rooms.ts, fit.ts, overlaps.ts
  render/      stage 2                                                                  (stage2-output)
    svg.ts, cmyk.ts, originals.ts, layers.ts
  checks/      stage 2 (maths: stage 3)                                                 (stage2-output, stage3)
    coverage.ts, layout.ts, structure.ts, reset.ts, maths.ts
  look/        ink (stage 2), formula (stage 3)                                         (stage2-output, stage3)
    ink.ts, formula.ts
  compare/     stage 2                                                                  (stage2-output)
    browser.ts, planes.ts, original.ts, frame.ts, words.ts, report.ts
  maths/       stage 3                                                                  (stage3-formulas)
    tree.ts, rules.ts, drawn.ts, axis.ts, constructs.ts, formulas.ts, latex.ts, settings.ts, styles.ts, mathjax.ts,
    answers.ts
  run/         pool, scheduler, watchdog, CLI (stage 1); context, reports, progress (stage 2)   (run-and-tools)
    cli.ts, pool.ts, worker.ts, scheduler.ts, watchdog.ts, context.ts, stages.ts, reports.ts, progress.ts,
    review.ts, reviewrun.ts (the review list)
  tools/       regress.ts, explain.ts, names.ts (stage 1); serve.ts, fit-area.ts, verdicts.ts, shared.ts,
               corepage.ts with resetsheet.ts, comparesheet.ts (stage 2); fit-mathjax.ts (stage 3);
               export-site.ts, glyphsheet.ts, fontcheck.ts (stage 4); objectsdiff.ts (an oracle tool, deleted at
               stage 5). Stage 1's oracle diffs (pagediff, measuresdiff, rowsdiff, indexdiff, with match.ts,
               accepted.ts and accepted.json), its one-off rekey.ts, figdiff.ts and drawcheck.ts went once stage 1
               was accepted and the comparison drew and checked every question (2026-10-23; git history)
  test/        node:test units, one folder per area; fixtures/ (synthetic, or small extracts of page models)
site/js/core/  shared with the site and editor (plain JavaScript with .d.ts beside each module):
               layout.js, fontmetrics.js, maths.js, mjtune.js, rebreak.js, compact.js, frame.js, piece.js, scheme.js
shared/vocabulary.json   faces, labels, titles, margin words, fixed phrases, working notes, footers, stamps,
                         commands, character tables (stage1-text 4.5)
shared/glyph_keys.json   glyphs named by hand or by the naming tool, by outline key (stage1-pdf 4.3)
shared/chars.json        character classes (stage1-pdf 4.3)
```

## 3. Data flow

```
course.json, papers/*.pdf
  -> pdf/trace          RawDoc per PDF (cached by the PDF's hash, mupdf's version and the trace code)
  -> pdf/read           DocModel: fonts with roles, PageModel per page (readings run on every load, ~1 ms a page)
  -> measures           DocMeasures per document (cached as one small record)
  -> index              index/<paper>.json per paper (committed; part trees keyed to the classification)
  -> per question (QuestionContext, in a worker):
       spec -> regions -> claims (furniture, slots, tables, formulas, decorations, answer space, text, figures)
       -> sections and objects -> formulas (tree, LaTeX, settings, MathJax) -> frames (IR) -> re-set
       -> figure files and originals (replay) -> export (q/<id>.json, q/<id>.work.json, files)
       -> checks -> comparison (browser render, planes, ink)
  -> reports.sqlite (main thread), the review list
  -> export-site (stage 4) -> site/data
```

**The units of work:**
- the **document** (a PDF), for tracing and measures;
- the **paper** (a year's question paper and scheme: `PaperKey`, "modern_2024"), for the index;
- the **question**, for everything after.

## 4. Core types

The shapes every stage relies on. Field lists may grow in a stage design; a change of meaning is made here.

```ts
// core/geom.ts
export type Box = readonly [number, number, number, number];
export type Matrix = readonly [number, number, number, number, number, number];   // a, b, c, d, e, f (MuPDF's)

// core/course.ts
export type SourceName = string;   // "<folder>_<year>_<paper|ms>", e.g. "modern_2024_paper"
export type PaperKey = string;     // "<folder>_<year>", e.g. "modern_2024": a year's question paper and its scheme
export type QuestionId = string;   // "<folder>_<year>_p<part>_q<n>", e.g. "modern_2024_p2_q3"
export interface Course {
  id: string;                      // "higher-physics"
  dir: string;                     // courses/<id>
  config: CourseConfig;            // course.json, typed
  sources(): SourceName[];         // every paper and scheme
  pdf(source: SourceName): string; // its path
  papers(): PaperKey[];
}

// pdf/page.ts: the page model every later stage reads (struct of arrays; ids are row indexes)
export interface PageModel {
  doc: SourceName; index: number; w: number; h: number;
  glyphs: Glyphs; drawings: Drawings; pictures: Pictures;
  paintOuts: { n: number; box: Float64Array; seq: Int32Array; op: Int32Array;     // white fills without a stroke
               cover: Uint8Array };   // an opaque rectangle: its box is what it hides (furniture's hidden text)
  rows(): Rows;                   // text/rows.ts, built once, lazily
  lines(): Lines;                 // text/rows.ts: segments with scripts attached, once, lazily
  space(): PageIndex;             // core/spatial.ts over glyphs, drawings and pictures, built once, lazily
  rules(): RuleLines;             // structure/rulelines.ts, built once, lazily
}
export interface Glyphs {         // one row per glyph as read (after the readings); coordinates rounded to 0.01 pt
  n: number;
  c: string[];                    // the character(s): encodings mapped, named, normalised; "\t" a tab
  font: Uint16Array;              // DocModel.fonts index
  size: Float32Array;             // pt: the glyph matrix's horizontal scale (PyMuPDF's size)
  sy: Float32Array;               // the matrix's vertical scale over its horizontal one (1 unless squashed)
  bold: Uint8Array; italic: Uint8Array;
  color: Uint32Array;             // 0xRRGGBB, near-black (each channel <= 0x40) as 0
  dir: Uint8Array;                // DocModel.dirs index (0: left to right)
  x: Float64Array; y: Float64Array;          // origin, pt
  box: Float64Array;              // 4n: the nominal box (origin to advance along dir, one em tall: PyMuPDF's)
  ink: Float64Array;              // 4n: the ink box
  a0: Float64Array; a1: Float64Array; across: Float64Array;   // extents and baseline in the glyph's own direction
  seq: Int32Array;                // paint order (PyMuPDF's numbering), shared with drawings and pictures
  last: Int32Array;               // the paint number of its last copy (a glyph printed twice, merged): what covers it
  raw: Int32Array;                // the RawDoc glyph row it came from (-1: made by a reading)
  op: Int32Array;                 // the raw op it was painted by (replay)
  ring: Int32Array;               // a circled number's ring drawing, -1
  outline: Int32Array;            // the drawing an outline character was read from, -1
  px: Float64Array; py: Float64Array;        // where it printed when it is read elsewhere (NaN otherwise)
  cls: Uint32Array;               // character-class bits (core/chars.ts) of its first character
}
export interface Drawings {       // one row per drawing (a path's subpaths more than SPLIT apart are drawings of their own)
  n: number;
  kind: Uint8Array;               // DrawKind.H, V (a rule or thin box), SHAPE
  box: Float64Array;              // 4n, within its clip
  fill: Int32Array; stroke: Int32Array;      // 0xRRGGBB, -1 none
  width: Float32Array;            // stroke width, pt
  dash: Uint8Array;
  seq: Int32Array;                // paint order (the fill's for a merged fill and stroke)
  op: Int32Array; op2: Int32Array;           // the raw op; a merged stroke's op, -1 (replay)
  items: PathItems;               // CSR: per drawing its items (l, re, c, qu) as PyMuPDF lists them, each with the raw
                                  // command that completed it (replay rebuilds any part from them)
}
export interface Pictures {       // images, image masks, shadings and tiling patterns that print
  n: number;
  kind: Uint8Array;               // IMAGE, IMAGE_MASK, SHADE, TILE
  box: Float64Array;              // 4n, what its clip shows
  full: Float64Array;             // 4n, the whole image (a shading without bounds: what shows)
  seq: Int32Array; op: Int32Array; mask: Uint8Array; px: Int32Array;      // px: 2n, pixel size
}

// structure/claims.ts
export interface Claims {         // one per page a question touches
  glyph: Int32Array; glyphWhy: Uint8Array;      // owner id (-1 none), reason
  drawing: Int32Array; drawingWhy: Uint8Array;
  picture: Int32Array; pictureWhy: Uint8Array;
  claim(kind: ItemKind, id: number, owner: number, why: Why): boolean;   // false (and a conflict recorded) if owned
}

// index (committed: index/<paper>.json, one per paper: stage1-index 4.1); QuestionSpec built by index/spec.ts
export interface Region { doc: SourceName; page: number; rect: Box }
export interface PieceSpec { key: string; regions: Region[]; labels: { part: string; page: number; box: Box; text: string }[] }
export interface QuestionSpec {
  id: QuestionId; paper: PaperKey; type: "mcq" | "written"; answer?: string;
  number: { page: number; box: Box };
  parts: { label: string; parent?: string; marks: number | null }[];
  pieces: PieceSpec[];            // paper side: "stem", then each part that prints text
  msPieces: PieceSpec[];          // scheme side: one per marked part ("q" for a question without parts)
  head?: Region;                  // the scheme's header band over the first marking piece
}

// assemble/ir.ts: frames before serialising (stage2-assembly 4.1; the export writes format 1, docs/data_format.md)
export interface Printed { region: number; page: number; box: Box }    // where it printed, in the page (never changes)
export type ObjIR = TextIR | SlotIR | TableIR | GroupIR | ShapeIR | ImgIR;   // a figure is a group with role "figure"
export interface FrameIR {
  side: "paper" | "ms" | "head"; key: string; same?: string;     // same: merged into another part's frame (4.7)
  regions: { doc: SourceName; page: number; rect: Box; at: [number, number]; dy: number }[];
  w: number; h: number; x0?: number; objects: ObjIR[]; spaces?: SpaceIR[]; marks?: string;
  space?: number; spaceStyle?: SpaceStyle;
}

// maths (stage 3): a formula and its reading (stage3-formulas 4.1)
export interface FormulaIR {
  id: number; side: "paper" | "ms"; doc: SourceName; page: number;
  glyphs: Int32Array; drawings: Int32Array; box: Box; baseline: number; size: number;
  tree: MathNode; tex: string; expect: Expect[]; how: "rules" | "hand";       // no model answers (stage3 5.13)
  own: FormulaSettings; style: number | null;                    // the document's equation style it takes
}

// run/context.ts: a question's work, lazy and memoised; each node timed (run-and-tools 5.5)
export interface QuestionContext {
  course: Course; id: QuestionId;
  doc(source: SourceName): DocModel;                             // timed apart, as document loading
  spec(): QuestionSpec; claims(): ClaimsByPage; sections(): SectionsIR; formulas(): FormulaIR[];
  frames(): FramesIR; reset(): FramesIR; files(): FigureFiles; exported(): Exported;
  checks(): Report[]; compare(): Report;
}

// run/reports.ts
export interface Failure { code: string; side?: "paper" | "ms"; piece?: string; at?: Box; ids?: string[]; message: string }
export interface Report { stage: string; ok: boolean; failures: Failure[]; counts: Record<string, number> }
```

## 5. Files and caches

| What | Where | Kept |
|---|---|---|
| The index (one per paper) | `courses/<c>/index/<paper>.json` | git |
| Identical merges | `courses/<c>/classification/identical.json` | git (stage 0) |
| Vocabulary, faces | `shared/vocabulary.json` | git |
| Glyph names by hand | `shared/glyph_keys.json` (outline keys; replaces `glyph_names.json` at stage 5) | git |
| Raw traces | `courses/<c>/pipeline/cache/raw/<hash>.bin` | no |
| Document measures | `courses/<c>/pipeline/cache/measures.sqlite` | no |
| MathJax results, picture figures | `courses/<c>/pipeline/cache/{mathjax,figures}.sqlite` | no |
| The development export | `courses/<c>/pipeline/export/q/<id>.json`, `q/<id>.work.json`, `q/<id>/` (files) | no |
| Reports | `courses/<c>/pipeline/reports.sqlite` | no |
| Snapshots for `regress` | `courses/<c>/pipeline/snapshots/<name>.sqlite` | no |
| Python's oracle | `courses/<c>/cache/regress/py-final*/`, `cache/convert/`, `cache/oracle/`, `review/` | no; untouched until stage 5 |

`courses/*/pipeline/` is ignored by git. Nothing of the new code writes into Python's folders.

## 6. The run model

Section 5 of `docs/typescript_rewrite.md` gives the reasons. The shape:

- **The CLI.** `node pipeline/run/cli.ts <command> [--course <c> | --all-courses] [ids… | --sample | --failed |
  --testset] [--workers N] [--limit S] [--stages a,b]`.
- **The commands** are `trace`, `index`, `convert` (the per-question stages), `compare`, `census`, `explain`,
  `regress`, `serve` and `export-site` (`run-and-tools.md` 5.1).
- **The main thread** owns:
  - the scheduler (tasks longest first, document affinity);
  - the watchdog (`worker.terminate()` on overrun, the worker replaced);
  - the reports database (one writer, a transaction per paper);
  - progress (a line, and `courses/<c>/pipeline/progress.txt`);
  - the comparison's Chromiums (up to three browsers of two pages, `compare/browser.ts`), each question handed to the
    pool as it is drawn, so drawing and comparing overlap.
- **Workers** (`worker_threads`) each load mupdf once, and MathJax on their first formula.
  - They keep an LRU of documents (raw traces, page models and open mupdf documents), bounded by bytes.
  - They run `QuestionContext` nodes, and return results by message, transferring buffers rather than copying them.
  - There are min(cores − 2, free memory / the measured need of a worker) of them, or `--workers N`. A worker is
    replaced after 200 tasks.

## 7. Validation

- **Oracle diff.** `pipeline/tools/regress.ts import py-final` reads Python's snapshot and comparison reports into a
  snapshot of the new format. `regress diff` compares by value:
  - numbers within 0.01 pt; integers and floats alike;
  - text, LaTeX and check verdicts always shown;
  - figures compared by a raster digest.
- **Accepted differences.** Stage 1's diffs against Python's caches (page model, rows, measures, index) recorded each
  reviewed class of difference in `pipeline/accepted.json` (`{id, stage, match: {path, pattern}, reason, accepted:
  date}`), a diff showing only what no class covered; they went with stage 1 accepted (2026-10-23, git history).
  `regress diff` shows every difference.
- **Part trees** must not change without the user's yes (they key the paid classification).
- **Accepting a class of difference** takes evidence, recorded with the class (in its stage's design doc):
  - its count;
  - a contact sheet of 10 random cases, or all of them if fewer, printed against the new output;
  - the verdict (improvement, neutral or regression) and its reason.

  A regression is fixed, never accepted. A class that changes what the site shows (text, layout, sizes, formulas) in
  more than 20 questions is listed in the stage's summary for the user, with its sheet. Verdicts on single cases are
  the review page's job, not a class's.
- **Units** live in `pipeline/test/<area>/*.test.ts`. They run in seconds (`npm run test:pipeline`), on synthetic
  input or on a real PDF in the repository. They never read Python's caches, so they keep working after stage 5.
- **Oracle checks** live in `regress` and the stage acceptance scripts, never in units.

## 8. What each stage hands to the next

| Stage | Produces | Read by |
|---|---|---|
| 1 | RawDoc, DocModel, PageModel (glyphs, drawings, pictures, rows, PageIndex, RuleLines), DocMeasures (without maths styles), the index files, the pool, `regress`, `explain` | 2, 3 |
| 2 | Claims, structure objects, frames IR, re-setting, replay writers, the export (format 1 with section 11's changes), checks, the comparison, reports, the review page | 3, 4 |
| 3 | FormulaIR, LaTeX, settings, equation styles, MathJax in-process, the formula look, outline characters in the reading | 4 |
| 4 | `export-site`, the site's and editor's changes, the glyph sheet | 5 |
| 5 | Deletions, docs | — |
