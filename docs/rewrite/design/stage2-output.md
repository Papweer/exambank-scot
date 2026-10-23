# Stage 2 design: writers, checks and the comparison

Part of the rewrite's detailed design (`README.md` in this folder). It builds on `architecture.md`,
`stage1-pdf.md` (replay), `stage2-structure.md` (claims), `stage2-assembly.md` (frames, the export) and
`run-and-tools.md` (the pool, reports). The analysis behind it is in appendices [f](../f-output-and-checks.md) and
[g](../g-comparison.md).

## 1. Scope

**Covers** what turns frames into files and verdicts:
- **writers by replay:** figure files, originals (AH Mathematics; built here, used from stage 3), and the comparison's
  printed planes;
- **CMYK pictures,** converted once per document;
- **the per-question checks:** coverage, layout, structure, reset. The maths check is stage 3's;
- **ink primitives** (`look/ink.ts`);
- **the comparison:** the browser pool, one capture per question, colour planes, the area rule, and reports with
  failures only.

**Replaces:**

| Python | Lines |
|---|---|
| `drawings.py` | 459 |
| `originals.py` | 574 |
| `checks.py` (but the maths check) | about 480 |
| `export.py`'s file writers | about 90 |
| `compare.py` | 592 |
| `look.py`'s ink helpers and pictures, collisions, slots | about 230 |
| `shoot.mjs` | 55 |
| `pieces.html` (rewritten) | 103 |

**Estimate:** about 1,700 lines of TypeScript, plus about 120 of `pieces.html`. The formula look (`look/formula.ts`) is
stage 3's.

## 2. What the spikes and the reports showed

- **Figure files by replay** (spike, 160 real figures from N5 GC, Higher GC, AH GC and N5 D&M):
  - 151 rasterise identically to today's files at 2 px/pt; the other 9 are explained (drawn-text glyphs, two
    soft-masked CMYK pictures, a resampling phase);
  - line-art figures replay in a median 0.1-0.4 ms, where today's MuPDF calls alone take 120-280 ms;
  - picture figures take a median 130-190 ms, almost all encoding pictures;
  - the heavy page's vending machine (124,405 ops) replays in 1.1 s to a 31 MB SVG, so it stays PNG.
- **Originals by replay:** 38 of 40 AH Mathematics frames are pixel-identical, at about 10 ms a frame. After a number
  rounding pass, brotli size reaches 116 KB against 114 KB today.
- **The page content needs MuPDF's writer.** The papers hold shadings (AH Physics 1,027 objects), tiling patterns,
  soft masks, five blend modes and 923 CMYK JPEGs. There are no Type 3 fonts, and no annotations (stage 1's census).
- **The comparison today** (4,904 reports):
  - **Words:** 1,877 of 360,388 fail (0.5%), 45% of them 1-2 characters long.
  - **Formulas:** 1,071 browser formula flags, of which 555 pass the maths check's look (mostly the crop taking in
    neighbours' ink).
  - **Figures:** 289 figure-branch failures, of which 93 pass `look.pictures` on the same image.
  - **Reviewed sides:** of 576 sides the user marked OK, 126 are still flagged.
- **Capture cost:** about 20-33 ms fixed per Chromium capture, plus 40-50 ms per Mpx. Three captures per frame against
  one with the layers as colour channels: 7.0-7.3 s against 3.0-3.1 s for six questions (47 frames). The graphics plane
  is identical to today's graphics shot.
- **Bugs to fix:**
  - the comparison's stamp misses `look.py`, `scheme.js`, the fonts, the page code and the mupdf version;
  - `pieces.html` is ready before images and the code fonts load;
  - `.aspace` is in neither layer;
  - `_match` wraps ink round crop edges;
  - the digest is computed six times per question.

## 3. Files

```
pipeline/render/
  svg.ts          figure files: replay a figure's selection into MuPDF's SVG writer; rounding; PNG by payload    ~150
  cmyk.ts         the replay hook turning a CMYK picture into an RGB JPEG, once per document image                ~50
  originals.ts    a frame's original: its ink by replay per region, its slots, its option boxes                     ~160
  layers.ts       a frame's printed planes (text, lines, formulas) at SCALE px/pt by replay                          ~110
pipeline/checks/
  coverage.ts     from the ledger: lost, doubled, unnamed, outside, totals, empty scheme                            ~120
  layout.ts       each line's printed end against the model's, in the printed face, per row direction            ~120
  structure.ts    conflicts, slots and marks per part on both sides, figure labels far or long                      ~100
  reset.ts        the re-set report's verdicts                                                                       ~50
pipeline/look/
  ink.ts          Plane, Mask, crop, dilate, placement search, unexplained ink, blobs (union-find)                 ~190
pipeline/compare/
  browser.ts      Playwright Chromium, a pool of pages on pieces.html; draw(q) -> PNG bytes + frame meta          ~130
  planes.ts       PNG (Chromium's) -> three Uint8Array planes, one pass                                             ~80
  original.ts     the frame's printed planes for the comparison (layers.ts), lazily, by need                      ~70
  frame.ts        per frame: words (area rule), pictures, collisions, slots, overrun lines, formulas-as-typeset   ~220
  report.ts       the report (failures only, counts), the stamp, the review list's marks                           ~100
tools/devsite/pieces.html   window.draw(q): frames packed on whole pixels, planes by colour, ready only when drawn  ~120
```

## 4. Data

### 4.1 Selections (what a writer replays)

```ts
export interface Selection {                    // stage1-pdf.md 5.10's, built from claims
  page: number;
  ops: Uint8Array;                              // per op: 0, 1 whole, 2 partial
  glyphs: Uint8Array;                           // per raw glyph row, for partial text ops
  subpaths: Map<number, Uint8Array>;            // per partial path op
}
export function selectionOf(claims: Claims, page: PageModel, owner: number | ((id: number) => boolean), kinds?: ItemKind[]): Selection;
```

**Building one from claims:**
- Every item owned by the object maps to its op: a glyph to its raw row and op, a drawing to its op and subpaths, a
  picture to its op.
- An op is whole when all of its items are selected.
- Merged twins (fake bold, overprints) are aliases in the page model, so a figure that owns a glyph draws both its
  printed copies.

### 4.2 Figure files

`export/q/<id>/<figure key>.svg` (or `.png`):
- **The file** is the figure's selection replayed into `DocumentWriter(buf, "svg", "text=path")`, with the run matrix
  `translate(−x0, −y0)` and the page `[0, 0, w, h]` of the figure's box plus `PAD`.
- **Size.** A number rounding pass (coordinates to 2 decimals, matrices to 4) is written over the SVG text: about 15
  lines of regex on `d="…"`, `transform="…"`, `x/y/width/height`.
- **PNG fallback:** when the SVG exceeds `SVG_MAX` (2 MB), the same selection is rasterised at 4 px/pt to PNG through
  a draw device. The decision is made once, by payload (section 15's default). Today's 5,000-drawing rule and
  `site/build.py`'s re-raster of SVGs over 150 KB go.
- **The figure store** (`cache/figures.sqlite`) keeps only figures holding pictures (where encoding dominates). The
  key is (PDF sha256, page, selection digest, writer stamp). Line-art figures are made each run: under a millisecond.

### 4.3 Originals (`render/originals.ts`)

A frame's `orig` (`docs/data_format.md`, "Originals"): `{h, x0?, objects}`:
- **an `img` per region,** `q/<id>/orig-<side>-<frame>-<region>.svg`. It is the frame's items by region membership
  (`stage2-structure.md` 5.1), with furniture and the slots' glyphs left out, replayed into the SVG writer in the
  frame's coordinates (the region's `at` and `dy`), rounded as 4.2.
  - Membership, not claims, decides: an original is the ink as printed, whatever reading it got, so originals can be
    built in stage 2 before formulas are read;
- **then each slot,** a copy of the converted slot at its printed place: its printed glyphs are left out of the ink;
- **then options** as empty `option` groups at their printed boxes.

The selection is exactly what the frame was converted from, so originals.py's matching back (origins within 0.05 pt,
boxes within 0.3 pt, `_Page`'s whole-page SVG) goes.

### 4.4 Printed planes (`render/layers.ts`)

```ts
export interface Plane { w: number; h: number; data: Uint8Array }          // grey, 255 white
export function framePlanes(doc: OpenDoc, frame: FrameIR, claims: Claims, want: { text?: boolean; lines?: boolean; formulas?: boolean },
                            scale = SCALE): { text?: Plane; lines?: Plane; formulas?: Plane };
```

- `SCALE` is 3 px/pt, the comparison's.
- **Each region** of the frame is replayed into a draw device on a grey pixmap at its place in the frame:
  - **text:** the frame's text glyphs (owners of kind TEXT, CELL, OPTION, DRAWN_TEXT, plus slots' glyphs), forwarded
    with black colour;
  - **lines:** its paths, pictures and shadings;
  - **formulas:** formula items (stage 3).
- Furniture and other questions' items are never forwarded: content under a furniture box is no longer painted white.

## 5. Algorithms

### 5.1 Figure files (`render/svg.ts`)

```ts
export function figureFile(doc: OpenDoc, sel: Selection, box: Box): { kind: "svg" | "png"; bytes: Uint8Array };
export function figureFiles(doc: OpenDoc, page: number, figs: { sel: Selection; box: Box }[]): { kind; bytes }[];   // one pass, many targets
```

1. **One pass, many targets.** `figureFiles` replays a page once with one filter device dispatching each op to every
   target whose selection holds it. A page with several figures costs one pass, not one per figure.
2. **Structure.** Clips, groups, masks and tiles are forwarded to a target only when something inside them is drawn
   for that target: they are opened lazily and closed on their pop. So a file holds no empty clip groups (spike: 145
   `clipPath`s fell to 1).
3. **Drawn text** (fonts in family `other` on courses with drawn faces) is forwarded as glyphs. The writer draws them
   as paths (`text=path`).
4. **CMYK pictures** (`render/cmyk.ts`), through replay's image hook (`stage1-pdf.md` 5.10):
   - an image whose colour space is CMYK is converted once per document: `toPixmap()`, `convertToColorSpace(RGB)`, then
     `new Image(Buffer(asJPEG(90)), its mask)`;
   - the hook forwards the RGB image in its place, and the SVG writer embeds it as JPEG;
   - the memo holds the original `Image` with its replacement, so no pointer is reused while the document is open.

   No PDF object is edited. Checked on AH Physics 2019 P: 472 distinct CMYK pictures in 216 ms, all embedded as JPEG.
   Python re-encoded every CMYK picture of a page once per figure: 2.7-8.4 s per 40 figures.

### 5.2 Coverage (`checks/coverage.ts`)

A scan of the ledger over the question's regions:
- **lost:** items in a region owned by nobody and not furniture. Now object-level: an item is covered only when an
  exported object holds it.
- **doubled:** the ledger's conflicts. By construction these are bugs, so each is a failure with code `doubled`.
- **unnamed:** glyphs claimed as text whose character is U+FFFD.
- **outside:** a glyph or drawing of another question printed inside this question's regions (`_outside`, once per
  page).
- **totals** (paper): the question's printed totals within 20 pt of its regions, not inside another question's
  (`checks.py:165-170`).
- **empty scheme:** a scheme side showing no text (Higher CS 2023 Q1).

Coverage's `missing_marks` goes: it duplicates the structure check's marks.

### 5.3 The other checks

- **Layout** (`checks/layout.ts`). For each text line, the printed end against the model's end in the printed face,
  within `LINE_TOL` (0.5 pt):
  - **the measure:** `layout.place(section, style, measure)` with the document's own advances and kerning (glyph
    advances from the page model, kerning from the text profile);
  - **per row direction,** so a turned dimension label is measured as its own line;
  - **circled numbers** are not width-checked;
  - **where it counts:** only where the comparison did not compare words (house-font paper sides are judged by words;
    `review.todo` already arbitrates).
- **Structure** (`checks/structure.ts`):
  - **slots and marks** per part on both sides against the classification. Parts marked with another print no mark;
    no Max mark column means no per-part marks (old AH Mathematics);
  - **figures** with labels far (`far`) or long (`long`);
  - **conflicts** (if any survived as bugs).

  The figure-file check and the originals check go: a writer draws exactly what it is given.
- **Reset** (`checks/reset.ts`), from the re-set report (`stage2-assembly.md` 5.6):
  - fails on `overflow` or `overlaps`;
  - lists `rebroken`, `scaled` and `ls` for the review list (counts, not failures).

### 5.4 Ink primitives (`look/ink.ts`)

```ts
export function crop(p: Plane, box: Box, pad: number): Plane;                     // zero padding outside; never wraps
export function mask(p: Plane, ink: number): Mask;                                // bit-packed rows (Uint32Array)
export function dilate(m: Mask, rx: number, ry: number): Mask;                     // separable, by bit shifts
export function place(a: Mask, b: Mask, search: { dx: number; dy: number; tol: number }): { dx: number; dy: number; unexplained: Mask };
export function blobs(m: Mask, minArea: number): { area: number; box: Box }[];    // two-pass union-find
```

- **`place`** searches offsets nearest first, within ±`dx`, ±`dy` px. The cost of an offset is a's ink not within
  `tol` of b's dilated ink, plus the reverse. It stops at the first offset that explains everything (99.5% of words),
  else keeps the best.
- **Thresholds:** `INK` 140 for text and dark lines, 220 for light drawings. These two replace seven named thresholds
  and literals.
- **Sizes:** masks are bit-packed. A dense word of 1,400 ink pixels places in under 1 ms (spike: 0.6-0.9 ms unpacked).

### 5.5 The comparison process

**Where it runs.** `cli compare` (or `convert --stages …,compare`) runs it in the run's pool:
1. **The browsers.** The main thread launches `BROWSERS` Chromiums (Playwright, default 3) with `--disable-gpu-vsync
   --disable-frame-rate-limit`, each keeping `PAGES` pages (default 3) open on `pieces.html`, served from memory with
   `page.route`: no HTTP server. One browser captures one page at a time, so several browsers draw more at once.
2. **Drawing.** For each question whose export digest or checker stamp changed (stale), the main thread draws it on a
   free page:
   - `await page.evaluate(q => draw(q), question)` resolves when every font face is loaded, every image decoded and the
     layout settled;
   - then CDP's `Page.captureScreenshot` of each column (`optimizeForSpeed`: the same pixels as Playwright's
     screenshot in half the time, a larger PNG).
3. **Comparing.** The question goes to a worker as a `compare` task as soon as it is drawn (the pool's `Feed`). The
   worker:
   - decodes the planes (5.6);
   - renders the needed printed planes (4.4), lazily, from what the question writer kept in the work file (each
     region's selections for the two planes, each letter's box and face, each side's body): no structure and no page
     model in the comparison;
   - runs the frame checks (5.7);
   - returns the report.
4. **Overlap.** Drawing and comparing overlap: the main thread keeps every page busy while workers compare. The
   watchdog limits compare tasks to 60 s.

**Staleness** is the digest (`stage2-assembly.md` 4.2) with the checker stamp: `compare/`, `look/`, `pieces.html`,
`site/js/core/*`, the font files, the mupdf version and Chromium's version.

### 5.6 `pieces.html` and the planes

**`window.draw(q)`:**
- **Packing.** Paper pieces, then scheme frames, then the header, each frame placed at whole CSS pixels, with an 8 px
  gap. Scheme frames are placed with `filled()` and `renderScheme`, so none sits at a fractional y.
  - Frames fill columns down to `MAX_PX` (16,000 device pixels, under Chromium's 16,384 capture limit), then start the
    next column.
  - A question wider than the limit too (several columns of tall pieces) takes more than one capture. A frame taller
    than the limit (a piece over many pages) is captured in slices.
- **Meta.** It returns each frame's meta: clip, origin, object boxes, formula boxes, slot texts.
- **Planes as colour channels**, with `mix-blend-mode: multiply`:
  - **graphics:** `.img`, `.rules`, `div.shape`, `.aspace` and underlines, via `filter: url(#lumR)`: red = luminance,
    green = blue = 255;
  - **text:** runs and slots via `#lumG`, black text kept black for exact anti-aliasing;
  - **formulas:** `.maths` via `#lumB`.
- **Fixes:**
  - white, light and coloured text become plain ink in their plane (`LIGHT` goes);
  - underlines go to graphics, as the original prints them;
  - `.aspace` goes to graphics, which fixes the false collisions.
- **Readiness.** All 12 faces are preloaded (sqa-font, sqa-code, sqa-serif × 4); `draw` awaits `document.fonts.ready`
  and every `<img>`'s `decode()`.

**Decoding** (`compare/planes.ts`). Chromium writes RGB PNGs with the Up filter at zlib level 1:
1. `zlib.inflateSync`;
2. one pass unfilters the rows (all five filters supported; Up done four bytes at a time) and splits R, G and B into
   three planes.

About 30-40 ms per 2.76 Mpx.

### 5.7 Frame checks (`compare/frame.ts`)

**Words: the area rule** (plan 4.10, agreed). It runs on frames whose printed face is the face the site draws (the
house sans papers; sqa-code's and sqa-serif's faces where printed in theirs):
1. **Words** come from `layout.wordsOf` (the model's word boxes, with their source glyph ranges from the work file).
2. **Ink.** Each word's printed ink is the text plane (4.4) in its printed box; its drawn ink is the green plane in its
   drawn box.
3. **Placement.** The offset is the two boxes' difference, refined by `place` within ±2 pt across and ±0.67 pt down
   (±0.25 em down too for another face), with `TOL` 0.67 pt.
4. **Verdict.** A text object fails where its words' unexplained ink, gathered, holds a blob of at least `AREA` em².
   - **Same face:** `AREA` is fitted (5.8), expected near 0.004 em², a fraction of a full stop.
   - **Another face:** the formula look's `FAR` (0.15 em) and `BLOB` (0.025 em²).
5. **One rule.** This replaces `CLEAR`, `TINY`, `CLEAR_TINY`, `SYMBOL_DRIFT`, `SYMBOL_CLEAR`, `LINE_PAD`, `MATHS_PAD`,
   `MATHS_OVERHANG`, `SHIFT_X` and the formula marks count. Formulas are in their own plane on both sides.

**The other frame checks:**
- **Pictures** (`look.pictures`): every picture and figure drawn (something inked in its box) and its shape matching
  (`place` on the lines plane against the red plane, `CLEAR` 0.93 of ink explained).
- **Collisions:** text ink against dilated line ink as drawn, compared with the same as printed. A new contact of at
  least `CROSS` em² fails (one AND of planes per frame, box sums).
- **Slots:** `filled()` from `scheme.js` under Node, against the printed slot texts. No pixels, and no capture needed
  for it.
- **Lines pushed past their box** (agreed: only where the overrun meets something):
  - from the layout model alone: a line whose drawn end passes its section's `w` by more than `DRIFT` (2.25 pt);
  - it fails only if the overrun's box meets another object's box or printed ink (the lines plane).
- **Formulas as typeset** (stage 3): the blue plane in each formula's box against the formula look's raster of the
  same SVG at the drawn size (`look/formula.ts`), with the strict tolerance. This checks the browser, not the reading.

**Reports keep failures only:**

```json
{"digest": "…", "checker": "…", "frames": {"paper/a": {"words": {"n": 212, "bad": [{"id": "o4", "text": "4−", "box": [], "area": 0.011}]},
  "pictures": {"n": 2, "bad": []}, "collisions": {"n": 40, "bad": []}, "slots": {"n": 3, "bad": []}, "overrun": {"n": 18, "bad": []}}},
 "objects": {"n": 31, "cleared": 31}}
```

The review list turns `bad` items into `todo` marks directly (box in the frame). `markMisses`' fetch of whole reports
and the `.uncleared` styling go from `review.html`.

### 5.8 Fitting the area rule on the review verdicts

`pipeline/tools/fit-area.ts` (stage 2, task 7.9):
1. **The ground truth:**
   - the sides the user marked OK in every `courses/*/review.json` (about 450 paper sides with comparisons), counted
     only where the verdict still holds: the side digest of the new output equals Python's (`run-and-tools.md` 4.7).
     A changed side's old "ok" says nothing about the new one;
   - and the known real differences: the battery signs 0.4-0.6 em off (Higher 2023 P2 Q14, 2024 P1 Q22), the sides
     marked wrong with a comparison cause.
2. **The sweep.** Run the word check with `AREA` from 0.001 to 0.02 em² on those sides, from cached planes. The cost
   is milliseconds per side.
3. **The pick:** the largest `AREA` that still flags every known real difference. Then report how many OK sides it
   flags (target: none, or each explained).
4. **Recorded** in `compare/frame.ts` as a constant, with the fit's date and counts in its comment.

## 6. Interfaces

- **Reads:**
  - claims and frames (`stage2-structure.md`, `stage2-assembly.md`);
  - open documents and replay (`stage1-pdf.md`);
  - `layout.js`, `scheme.js`'s `filled()`;
  - the review verdicts (fit only).
- **Provides:**
  - figure files and originals to the export;
  - the checks' reports and the compare report to the reports database;
  - `look/ink.ts` to stage 3's formula look.

## 7. Tests

| Test | What it asserts |
|---|---|
| `test/render/svg.test.ts` | A synthetic selection of two paths from N5 GC 2024 P (a repository PDF) gives an SVG with exactly those paths; empty clips left out; the PNG fallback above the limit; one pass for two figures equals two passes. |
| `test/render/originals.test.ts` | An original's ink excludes its slot glyphs; its slots sit at their printed places. |
| `test/look/ink.test.ts` | Placement finds a known 2 px shift; no wrap at crop edges; blobs by union-find against a flood fill on random masks; dilation by bits against a naive one. |
| `test/compare/planes.test.ts` | A PNG with each of the five filters decodes to the right planes. |
| `test/compare/frame.test.ts` | The area rule: a missing full stop fails, a one-pixel anti-aliasing difference passes; a collision; slots by `filled()`. |
| `test/checks/coverage.test.ts` | Lost and doubled from a synthetic ledger. |

## 8. Validation

- **Figure files:** each new file is rasterised and compared with Python's by visual digest. Python's files are still
  on disk, in `courses/<course>/review/site/q/<id>/` (its last export; nothing writes there until stage 5), and their
  digests are in `py-final`. The expected classes:
  - other objects' lines no longer in a figure;
  - formula strokes drawn once;
  - figures holding exactly their claims.

  Contact sheets of every class.
- **Checks:** the counts per check over the nine courses against Python's (`regress diff py-final`). Each difference
  class is read.
- **The comparison:**
  - verdicts against Python's per side;
  - flags on sides marked OK against today's 126;
  - every failure Python had on a side marked wrong found again, or explained;
  - timings: about 0.4-0.6 s CPU a question.

## 9. Tasks

| # | Task | Files | Depends | Check |
|---|---|---|---|---|
| 7.1 | Selections from claims; figure files; CMYK | `render/svg.ts`, `cmyk.ts` | 1.10, 5.6 | `svg.test.ts`; N5 D&M's and Higher GC's figures against Python's by visual digest, classes recorded. Done (`render/svg.ts`, `cmyk.ts`, `tools/figdiff.ts`: both files drawn in Chromium at 2 px/pt, pixels compared): N5 D&M 441 of 450 of Python's figure files look the same (under 0.2% of pixels differing), Higher GC 428 of 452; the rest are figures whose box moved under a point (an offset of a pixel or two), boxes that differ with their labels or members (5.6's classes) and 5.6's added or dropped figures. A figure's file takes the paint-outs inside its box (white painted over its ink: a logo's lettering, which the page model keeps apart from drawings). A masked CMYK picture is embedded as a JPEG: mupdf.js makes a masked image only from a pixmap, which the SVG writer embeds as PNG, so the written PNG (found by its bytes) is swapped for a JPEG of it; Higher GC's export is 54 MB against Python's 50. The SVG writer's numbers are rounded token by token (a number rounded whole keeps a space from the next: a regex pass that dropped it broke glyphs and paths) and matrix entries keep 4 significant digits. The figure store is not needed yet: a course's figures replay in seconds. |
| 7.2 | Originals | `render/originals.ts` | 7.1, 5.1 | `originals.test.ts`; AH Mathematics 2024 P1's originals against Python's (38/40 identical expected), size after rounding. Done (`render/originals.ts`, the writer's `orig` for a course shown as printed, `figdiff --originals`, `originals.test.ts`): AH Mathematics 2024 P1's 51 originals all have Python's ink (0.00-0.01% of it more than a pixel from Python's, at 2 px/pt), 42 also in Python's places; 9 sit 1-2.3 pt off where our frame's origin is (AH Mathematics' formulas are unread until stage 3, which moves its frames). Slots are copied at their printed places in the frame (a cell's too), the header band's titles kept (furniture is what it holds). |
| 7.3 | Planes by replay | `render/layers.ts` | 1.10 | Text plane of an N5 D&M frame against Python's text-only crop: equal ink within anti-aliasing. Done (`render/layers.ts`, `layers.test.ts`): N5 D&M 2024 Q2's stem and scheme row against Python's `compare.original(…, "text")` (run from the frozen converter): every ink pixel of each within a pixel of the other's (stem: 0 of 20,434 and 0 of 21,751 outside; scheme row: 11 of 167,882 and 22 of 167,513). Python floored its crop's corner to a pixel, so its ink sits up to half a pixel off; the planes place the frame's origin exactly, as the site draws it. |
| 7.4 | Coverage, layout, structure, reset checks | `checks/*.ts` | 6.7, 5.6 | `coverage.test.ts`; counts against Python's on N5 D&M. Done (`checks/coverage.ts`, `layout.ts`, `structure.ts`, `reset.ts`, stages of their names, `coverage.test.ts`): N5 D&M as Python's: coverage, structure and reset pass on all 102, layout fails the same 3 questions on the same 5 lines (widths off by the same amounts), 2 lines set unkerned and 3 condensed as Python's; the paper's glyphs, drawings, pictures and slot glyphs counted as Python's (48,322, 3,327, 277, 2,204). Higher GC: coverage and structure pass on all 56 (Python's one failure is its crop check, gone), layout fails Python's 19 questions; of its 63 lines we flag 68: 5 more are the header's "mark" titles, which Python did not check, one more ("Ø 7.5") and one fewer ("NECk"). Layout counts 12,098 lines against 12,120 and 6,528 against 6,770: Python's marks set as text are slots here. |
| 7.5 | Ink primitives | `look/ink.ts` | — | `ink.test.ts`. Done (`look/ink.ts`, `ink.test.ts`): shifts and dilations against naive ones on masks of 5 to 97 px wide (word edges, no wrapping), placement, blobs. A dense word (1,329 ink pixels, 70×40 px) places in 0.06 ms when an offset explains it and 0.8 ms for the whole ±6 × ±2 px search at `tol` 2 (b's dilation is made once and shifted per offset). `place` also returns the two sides' ink (`ink`), for shares such as the pictures' `CLEAR`, and its `unexplained` holds both sides' ink in a's pixels. `layers.ts`'s planes are `ink.ts`'s `Plane`. |
| 7.6 | `pieces.html` with planes and packing | `tools/devsite/pieces.html` | 6.9 | The graphics plane of 6 questions equals today's graphics shots; readiness waits for code fonts. Done (`tools/devsite/pieces.html`): `window.draw(q)` packs the paper's pieces, the scheme's frames (slots by `filled()`) and its header at whole CSS pixels in columns under 16,000 device pixels, resolves once every face is loaded and every picture decoded, and returns each frame's clip, origin, object boxes and slot texts; graphics in red through `#lumR`, text drawn magenta (its ink in green, anti-aliased as drawn, whatever its colour), formulas in blue through `#lumB`. Python's comparison page is replaced (Python's comparison is not run again). Underlines are CSS, so they go with the text: the printed text plane takes them too. |
| 7.7 | Browser pool, decoding, the compare task in the pool | `compare/browser.ts`, `planes.ts`, `original.ts` | 7.6, 4.7 | N5 D&M compared end to end; timings recorded. Done (`compare/browser.ts`, `planes.ts`, `original.ts`, the `compare` task and `cli compare`, `planes.test.ts`): N5 D&M's 102 questions drawn in 57 s on 6 pages and compared in 89 s; Higher GC's 56 in 47 s and 77 s. Two phases, not overlapped: the pool takes its tasks up front, so the questions are drawn first (captures in the course's cache), then compared. Compare workers take 1,200 MB each in the pool's sizing (13 at the default 500 swapped the machine to a stall). Decoding is about 125 ms per 4.7 Mpx, twice the design's rate, the Paeth rows most of it. |
| 7.8 | Frame checks and reports | `compare/frame.ts`, `report.ts` | 7.5, 7.7 | `frame.test.ts`; reports for the nine courses; the review list's marks. Done (`compare/frame.ts`, `report.ts`, `frame.test.ts`, `tools/comparesheet.ts`; the review list reads the reports): N5 D&M 877 of 879 texts cleared (Python 1,299 of 1,302 objects, figures with them), its only failures 2026 Q1's "20" and "10", where Python's was; Higher GC 1,374 of 1,411 texts cleared (Python 1,871 of 1,913), the small-caps dimension labels of 2016 Q1 found by both, 2 pictures and 2 collisions (one an emoji drawn for a black circle sqa-font lacks). The nine courses' reports come with 5.8. |
| 7.9 | The area fit | `tools/fit-area.ts` | 7.8 | The fit's counts recorded; flags on OK sides reported. Done (`tools/fit-area.ts`): over N5 D&M and Higher GC, 140 house paper sides compared (their largest blob: median 0, 90% 0.0055, 99% 0.051 em²); 10 judged paper sides whose verdict still holds, 9 OK and 1 wrong for a cause words cannot show (answer space), so nothing to fit the lower bound on: `AREA` stays 0.004. At it 2 OK sides are flagged, both "A–A" (sqa-font's en dash shorter than Trebuchet's, 0.0055 em²); at 0.006 none. The fit is run again when 5.8 and stage 3 bring the courses with most verdicts (about 450 OK paper sides). |

## 10. Risks

- **Anti-aliasing.** mupdf.js against native MuPDF, and Chromium against both. The rule's tolerance is fitted on the
  new renders, never carried over from Python.
- **`AREA` may not separate** every real difference from noise. Then the same-face rule keeps a second, share-based
  test for tiny words, decided by the fit's data, not by guessing.
- **Chromium in the pool.** One browser for the run; a crash restarts it, and the pages' questions are redrawn.

## 11. Changes to the architecture

`compare/original.ts` uses `render/layers.ts`, and `render/` loses `ops.ts` (the raw trace is the op table). The
comparison's settings (`PAGES`, `SCALE`, `AREA`) live in `compare/frame.ts` and `compare/browser.ts`.

## Found while building

- **7.4, the checks.**
  - **The layout check's measure** pairs a run's own characters with its glyphs (as Python's did): runs set a narrow
    printed word gap as sqa-font's sixth or eighth space, which the glyphs' characters do not show (a line measured
    by them came out 1.2-1.4 pt wide on Higher GC's supplementary-sheet notes).
  - **The scheme header's titles** are checked too (the header frame's sections, shared with it), which Python's
    check did not see.
  - **A figure joins a table cell** only when its box lies inside the cell within `FIG_OUT` (2 pt across, 3 down):
    by its middle alone, Higher GC 2024 Q2's figures printed across a scheme row went into its Max mark cell (the
    structure check found them leaving it). Python made figures after tables, so its figures were never in cells. A
    figure left at frame level counts towards the frame's height: Higher GC 2016 Q1's row f.i is 2 pt taller than
    Python's, its figure printed past the row's rule.
  - **An empty scheme** is one showing nothing but its slots: a scheme whose answers are pictures (Higher GC 2022 Q3,
    2017 Q5) shows something.
  - **Not ported:** Python's crop check (`_out`: a crop cutting an object; figures are files now) and the drawings
    check (each drawing assigned once: the ledger's conflicts).
- **7.6-7.8, the comparison.**
  - **Words only where the face is the site's.** On the re-set schemes (Trebuchet MS) the area rule at the formula
    look's tolerances still failed 38 N5 D&M words, nearly all curly quotes, whose shapes differ by design. The word
    check runs on house frames alone, as Python's did.
  - **A word's ink:** the print's line art (grown by 2 px) is neither side's word ink (a digit's printed ring, as
    Python's comparison did), each side's unexplained ink counts only inside its own word box (a neighbour's
    descender at the crop's edge is not this word's), and circled numbers are not checked (sqa-font's ring is
    another size, as the layout check says).
  - **Pictures at 0.8 of ink explained** (look.py's `SHAPE`), not the words' 0.93: Higher GC's figure files passed
    at 81-92%.
  - **A figure's image has its own printed box** (its cluster's), not its group's, which holds its labels.
  - **Slots as the scheme shows them** found a 6.5 rule's effect: marks printed line by line made the frame's max
    mark their sum, and the scheme showed it in the first line's slot where the print says "1". Every marks slot
    showing something other than what it printed is now its printed text (`mark` in the work file, so the structure
    check counts the frame as marked), and `filled()` shows a part's own marks in a frame with none of its own.
- **7.9, the area fit.**
  - **Underlines are graphics on both sides,** as 5.6 says (my 7.6 had put them with the text): the page draws text
    decorations cyan, so they land in the red plane, and the printed underlines go to the lines plane. A CSS
    underline sits about a point off the printed one, which had failed N5 D&M 2026 Q1's underlined "20" and "10"
    (Python's comparison failed the "20" for the same reason) and Higher GC 2018 Q1's "10". N5 D&M now clears all
    879 texts, Higher GC 1,379 of 1,411.
  - **Wrong verdicts for another cause** (a note about answer space, labels, marks, regions) are not counted as
    differences the words should show.
- **7.2, originals.** Pixel for pixel against Python's, text-dense originals differ by 0.3-1.3% in anti-aliasing at
  every glyph edge; they are compared by ink more than a pixel from the other's, as the planes were (7.3).

- **5.8, the comparison over the nine courses.**
  - **Words only in the house face.** On a house paper the area rule checks a word only where every letter was
    printed in the house face: Computing Science's mock web pages and flowcharts in Times (drawn in sqa-serif), a tick
    in Zapf Dingbats ("(✓)": sqa-font's ✓ is another design) differ by design, as another face's paper does. A text
    with no word checked is not counted among the cleared.
  - **A figure's drawn text and its white are its printed ink.** Drawn text stays furniture in the ledger, so the
    printed planes left it out (N5 CS 2025 Q19's quotes in boxes, 42-54% of the drawn ink explained); a browser
    window's white page over its gradient is a paint-out the figure file draws (`paintsIn`, one rule for both) and
    the planes did not (2021 Q20-Q21, "drawn faint").
  - **One colour path.** The printed lines plane is replayed in colour (CMYK through MuPDF's ICC profiles, as the
    figure files convert it; their CMYK hook re-encodes each picture as JPEG, 3.6 s a Higher GC question, so the
    planes draw pictures directly) and turned grey by the page's luminance (`LUMA`, pieces.html's #lumR); MuPDF's grey device weighed
    colours otherwise, so a blue fill was a line on one side only (N5 GC 2014 Q6's "END" boxes, AH GC 2023 Q5's grey
    ground counted as ink at `LIGHT_INK`).
  - **Known differences by design**, flagged: sqa-font's en and em dashes (shorter than Trebuchet's), its ® (larger
    than Trebuchet's raised one), its middle dot where a paper raised a full stop for the decimal point ("2·5": 0.07 em
    wider), circled numbers' rings against a line, a logo's lettering read as one line (AH GC 2018 Q2).
  - **Speed: 16 minutes to 4.** The nine courses' comparison took 16 minutes (two phases, one Chromium of six pages
    whose captures ran one at a time, every worker re-running the structure). Now: CDP's capture with fast encoding
    (half Playwright's 390 ms a column), two browsers of two pages, each question compared as soon as it is drawn (the
    pool's `Feed`), both planes from one pass over a page, and the printed planes from selections the question writer
    keeps in the work file, so no structure or page model in the comparison (Higher GC 6.8 s a question to 1.0; the
    figure files' CMYK hook, re-encoding every picture as JPEG, was 3.6 s of it). 241 s for the nine, a course a call.
  - **Memory.** Other programs here hold 6-8 GB of the 15.7. Nine pages (400-700 MB each while drawing tall columns)
    and workers sized at 1,200 MB but recycled only past 1,800, in one call over nine courses, ran the machine out of
    memory: the pool now reserves `PAGE_MB` a page and takes what is left at `COMPARE_MB` (600) a worker, at most
    `COMPARE_MAX` (6), and a course is one call. The lowest free memory in the full run: 4.4 GB.
