# Stage 2 design: writers, checks and the comparison

Part of the rewrite's detailed design (`README.md` in this folder). It builds on `architecture.md`,
`stage1-pdf.md` (replay), `stage2-structure.md` (claims), `stage2-assembly.md` (frames, the export) and
`run-and-tools.md` (the pool, reports). The analysis behind it is in appendices f and
g.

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
  spacing.ts      a house paper's letter pairs printed apart unlike sqa-font sets them                              ~60
  structure.ts    conflicts, slots and marks per part on both sides, figure labels far or long                      ~100
  reset.ts        the re-set report's verdicts                                                                       ~50
pipeline/look/
  ink.ts          Plane, Mask, crop, sample, dilate, placement search, unexplained ink, labels and blobs           ~200
pipeline/compare/
  browser.ts      Playwright Chromiums at a real scale, pages on pieces.html, windows sized to columns; draw(q)    ~130
                  -> PNG bytes + frame meta
  planes.ts       PNG (Chromium's) -> three Uint8Array planes, one pass                                             ~80
  original.ts     the frame's printed planes for the comparison (layers.ts), lazily, by need                      ~70
  frame.ts        per frame: words, pictures, lines, collisions, slots, overrun lines, formulas-as-typeset          ~260
  words.ts        every word: a house word whole (area, place, weight), any other letter by letter at its size    ~180
  report.ts       the report (failures only, counts), the stamp, the review list's marks                           ~100
tools/devsite/pieces.html   window.pack(q), show(k): frames packed on whole pixels, planes by colour, a column shown  ~120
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
  - **text:** the frame's text glyphs (owners of kind TEXT, CELL, OPTION, RING, plus slots' glyphs), forwarded
    with black colour;
  - **lines:** its paths, pictures and shadings, and the rules of the question's tables, frames and shapes running
    2 pt or more down through the region whatever piece holds them (a scheme's column rules pass through every row,
    their centre in one), with the furniture's pieces of a rule those run on into (a scheme's column rules under its
    header, repeated page after page);
  - **formulas:** formula items (stage 3).
- The header band's frame takes every item in its region, whatever piece holds it (its rules and titles are the
  first row's members).
- The last band is drawn `FOOT` (1 pt) past the frame's foot, the drawn planes cut so too: a rule printed across the
  foot (a scheme row's bottom border) is on both sides.
- Furniture and other questions' items are never forwarded: content under a furniture box is no longer painted white.
- **Answer space is the page's** (2026-10-23): its rules and boxes are not forwarded, as the site draws them with the
  part's space, not in the frame (N5 D&M's sketch boxes beside their lines reach up into the piece, `top` < 0; the
  comparison failed 17 frames on them), but those the frame draws as its shapes, a run no space takes (N5 GC 2017
  Q2's lines beside its drawings), matched by their printed box.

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
   `clipPath`s fell to 1). Groups are forwarded as they open, so the SVG is pruned (`prune`, 2026-10-23) of groups
   holding nothing and clip paths nothing uses: N5 D&M 2022 Q9's answer lines carried its parasol's blend groups,
   73 KB a line, now 0.4 KB; all the nine courses' files 7% smaller.
3. **Blend modes** (a group's multiply, screen, soft-light round something the figure paints): the file is a PNG
   drawn on white, as printed on the page. MuPDF's SVG writes each blend group inside a clipped group, which a browser
   isolates, so a screen there blended with nothing (N5 D&M 2022 Q9's parasol, light grey in print, came out dark).
   28 files of the nine courses.
4. **Drawn text** (fonts in family `other` on courses with drawn faces) is forwarded as glyphs. The writer draws them
   as paths (`text=path`).
5. **CMYK pictures** (`render/cmyk.ts`; since stage 4, `render/pictures.ts`, which also draws a picture down to the
   site's density: `stage4-5-site.md` 9.5), through replay's image hook (`stage1-pdf.md` 5.10):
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
- **The layout check's measure** (2026-10-23): a space at the run's size, as the site draws it (a space glyph's
  own size is no measure of it); on a document to be re-set, a word whose letters (three pairs or more) are
  `CONDENSED` (0.007 em) tighter than its line's is set aside as condensed (Word's character spacing: Higher GC
  2023's scheme words squeezed into their cells by 0.1-0.25 pt a letter); a run's tracking (`track`, a track
  correction's on the glyphs it pins) and horizontal scale (`sx`); a sign's variant measured with its selector; a
  line's end at its last letter, without the tracking the model counts after it (CSS sets it, nothing is drawn with
  it); a paragraph of `kern` 0 measured unkerned, as the site sets it. Since 2026-10-23 a Trebuchet MS line is
  measured by its paragraph's tracking: those that differ by their letters' widths are flagged here.
- **Spacing** (`checks/spacing.ts`, added 2026-10-23). Each pair of house-face letters of a run drawn in sqa-font,
  level or turned (along its line), printed `PAIR_TOL` (0.03 em) or more off the gap sqa-font's advance, its kerning
  (none in a paragraph of `kern` 0), the run's tracking and its horizontal scale give it, or `PAIR_PT` (0.3 pt) at
  a large size (Higher GC 2024 Q3's 11 pt labels' "TO", 0.025 em tight, left their lines half a point short). It is a
  flag, and the site sets the pair as sqa-font does (the user, 2026-10-23: spacing the site does not follow that runs
  into nothing is left, and flagged here and by the comparison). Where it is a pattern the converter missed, the
  converter is fixed (the 27 pairs of its first run: the font's own pairs printed once, which sqa-font now has; a
  halo read as a fake bold). It flags too (`kerning`) a paragraph printed partly kerned and partly not, and a re-set
  document so (`runs.ts` `paraKern`, `docKern`: kept kerned). What it leaves: a figure's labels set by a program on
  Trebuchet MS's kerning table (Higher GC 2024 Q3: "TO" −0.055 em, "WA" −0.088), one drawing's figures (N5 GC 2016
  Q4: every "1" 0.1 em and "2" 0.05 em narrower, the only such in 19,000 printed "1"s), a few single pairs ("1-D",
  "e<", "5°"). Its failure carries the entry a correction would take.
- **Corrections** (`core/corrections.ts`, `courses/<course>/corrections.json`). A one-off of one paper the site
  corrects, written by hand after a check found it, pinned to its glyphs (question, document, page, printed text, the
  first glyph's origin within `PIN` 1 pt) so it reaches nothing else; one that matches nothing fails its question's
  export (stale). Only a one-off with no good general handling: a misprint (`show`: N5 GC 2024 Q4's scheme labels
  (c)(iv) "(vi)") or spacing that, set the site's way, runs into something (`track`: N5 GC 2016 Q4's "122" into
  its dimension line, the word given a tracking of its own, −75, its pairs' mean; `fit`, the word set at its printed
  width with its letters then judged by shape, went 2026-10-23).
- **Structure** (`checks/structure.ts`):
  - **slots and marks** per part on both sides against the classification. Parts marked with another print no mark;
    no Max mark column means no per-part marks (old AH Mathematics);
  - **figures** with labels far (`far`) or long (`long`);
  - **conflicts** (if any survived as bugs).

  The figure-file check and the originals check go: a writer draws exactly what it is given.
- **Reset** (`checks/reset.ts`), from the re-set report (`stage2-assembly.md` 5.6):
  - fails on `overflow` or `overlaps`;
  - lists `rebroken`, `scaled` and `track` for the review list (counts, not failures).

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
1. **The browsers.** The main thread launches up to `BROWSERS` Chromiums (Playwright, 3: as many as the stale
   questions fill, `PAGES` to a browser) with `--disable-gpu-vsync --disable-frame-rate-limit`, a real scale factor
   (`--force-device-scale-factor` 3) and `--disable-checker-imaging`, each keeping `PAGES` pages (2) open on
   `pieces.html`, served from memory with `page.route`: no HTTP server. One browser captures one page at a time, so
   several browsers draw more at once.
2. **Drawing.** For each question whose export digest or checker stamp changed (stale), the main thread draws it on a
   free page, with no emulation at all (Playwright's context has no viewport, so no emulated scale either):
   - `pack(q)` packs the frames into columns (the last question's frames gone, the new ones not shown);
   - for each column, the page's window is sized to it (`Browser.setWindowBounds`), `show(k)` shows it at the
     window's corner (the first adds the frames, waits for every face and picture, and returns the meta), and CDP's
     `Page.captureScreenshot` takes the whole window (no clip; `optimizeForSpeed`). Its size is checked against the
     column's.
   - **Why so.** A clip, `captureBeyondViewport` and an emulated scale factor are all emulation, which Chromium
     applies and undoes around each copy. Under load the copy came before the tiles the emulation exposed were
     rastered (AH GC 2026 Q3: blank tiles in every draw of 16 on a loaded machine), and the next question read a
     `devicePixelRatio` of 1 and packed one 16,572 px column. A window resize and a scroll go through a commit,
     whose visible tiles are rastered before it is drawn: 0 of 40 draws differ under the same load, and a draw
     takes 0.7 s there against 10. No frame is waited for after `show`: the capture's own redraw commits it.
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
`site/js/core/*`, the font files and where sqa-font's glyphs come from (`sqa-font-sources.json`), the mupdf version
and Chromium's version. **A capture is reused** when it was made of the same export by the same drawing (the drawer
stamp, kept in its meta: `compare/browser.ts`, `pieces.html`, the site core it imports, the fonts, Chromium): a change
to the checks alone compares again without drawing.

### 5.6 `pieces.html` and the planes

**`window.pack(q, opts)` and `window.show(k)`:**
- **Packing.** Paper pieces, then scheme frames, then the header, each frame placed at whole CSS pixels, with an 8 px
  gap. Scheme frames are placed with `filled()` and `renderScheme`, so none sits at a fractional y.
  - Frames fill columns down to `MAX_PX` (8,000 device pixels at `opts.scale`, the caller's: the page's own
    `devicePixelRatio` is not read), then start the next column. A column is a window: 8,000 px is the tallest.
  - A frame taller than the limit (a piece over many pages) goes in a column of its own.
- **Meta.** `show` returns each frame's meta: clip, origin, object boxes, formula boxes, slot texts.
- **Planes as colour channels:**
  - **graphics** (red = luminance, green = blue = 255): pictures (`.img`) through `filter: url(#lumR)` and
    `mix-blend-mode: multiply`; rules, shapes and answer lines recoloured to their luminance once shown (their colours
    are flat, so the same pixels) and painted as the site paints them; underlines drawn cyan;
  - **text:** runs and slots drawn magenta, so green alone carries their ink; each `.text` and `.slot` lifted to
    `z-index` 2 and multiplied as a whole;
  - **formulas:** `.maths` via `#lumB`.
  - **Why so.** The site gives texts, slots and rules `z-index` 1, which makes each a stacking context, so a multiply
    on the runs blended them only with each other: no text had ever multiplied over a line, a line under text was
    lost from the red plane, and the collision check saw only where they touched. A filter or blend on every rule
    split the page into dozens of composited layers (47 on N5 D&M 2014 Q5, 5 now), which the software compositor
    redrew whole on every frame: N5 D&M drew in 34 s, 15.5 s without.
- **Fixes:**
  - white, light and coloured text become plain ink in their plane (`LIGHT` goes);
  - underlines go to graphics, as the original prints them;
  - `.aspace` goes to graphics, which fixes the false collisions.
- **Readiness.** All 12 faces are preloaded (sqa-font, sqa-code, sqa-serif × 4); the first `show` awaits
  `document.fonts.ready` and every `<img>`'s `decode()`, and Chromium decodes no picture after the tiles it is in are
  rastered (`--disable-checker-imaging`).

**Decoding** (`compare/planes.ts`). Chromium writes RGB PNGs with the Up filter at zlib level 1:
1. `zlib.inflateSync`;
2. one pass unfilters the rows (all five filters supported; Up done four bytes at a time) and splits R, G and B into
   three planes.

About 30-40 ms per 2.76 Mpx.

### 5.7 Frame checks (`compare/frame.ts`, `compare/words.ts`)

**Words** (plan 4.10; widened 2026-10-23 to every text, so that a clean comparison means the page is right). Every
word of every text on every frame, its printed letters known from the work file (each letter's box about its
baseline and its face, `lh`: the house face, its Black, Trebuchet MS, Times, Courier, Symbol, a dingbat face):
1. **A house word** (a frame printed in the house face, every letter printed in it and drawn from Trebuchet's traced
   design) is compared whole: its drawn ink placed on its printed within ±2 pt across and ±0.67 pt down, `TOL`
   0.67 pt, each side's ink counted in its own box and where both crops look. It fails
   - **unlike its print** where what neither side explains holds a blob of `AREA` (0.004) of the word's own em²
     (its letters' size, `MIN_EM` 9 pt at least: a 40 pt digit's edges are not an 11 pt word's);
   - **off its place** where it is drawn `POS` (0.75 pt) or more from its print: its placement's offset with the two
     boxes' own (the placement takes the offset overlapping most within `TOL` of the first that explains all);
   - **heavier or lighter** where its ink (summed darkness, so a stroke's weight wherever its edge falls between
     pixels) is `WEIGHT` (1.3) times the print's or less than its share.
2. **Any other word,** letter by letter: each letter placed by the ink in its own box (an overhang and a kerned
   neighbour's ink are judged, not used to place it), the part its neighbours' boxes overlap left out, at its printed
   size where the frame is re-set (`r`: the drawn letter sampled at the printed scale):
   - **in its own design** (`sameDesign`: Trebuchet 2010 or MS drawn from Trebuchet MS's traced glyph, Symbol's from
     Symbol's, Times in sqa-serif, Courier in sqa-code; `sqa-font-sources.json` says which glyph is whose): `AREA_LETTER`
     (0.006 em²), its place (on a frame printed in the house face: nothing is re-set there; a Trebuchet MS letter
     along its line within `POS_MS`, 2 pt: drawn on Trebuchet 2010's widths, up to 0.1 em a letter apart, on its
     paragraph's tracking, a word mid-line sits 1.0-1.7 pt off in N5 CS 2016) and its weight;
   - **in another design** (Trebuchet's Black, a face the site has not, a raised full stop drawn as a middle dot: the
     work file's `raised`): by its place, at the formula look's `FAR` (0.15 em) and `AREA_OTHER` (0.025 em²).
3. **A re-set word's place** (2026-10-25): re-setting moves whole blocks by design (an old paper's lines on the newest
   paper's leading, its label column on the newest grid, what lies under a text that grew, a scheme's label column
   widened), so a re-set text is judged by its places against each other, not against the page. Each letter's
   offset (any design's: down by its baseline, its box's top moving with its size; along at its size from its line's
   first letter, the formulas' widths before it taken out as in place) gives its line's move: down its letters'
   median, along its first word's. A word (its letters in their own design) fails `POS_DOWN` (1 pt) off its line's
   move down, `POS_DOWN_OTHER` (1.5 pt) on a line mostly in another design than printed (an old paper's Times re-set
   in the house sans: its letters fit 1.0-1.3 pt apart), and along `POS_ALONG` (2 pt) off the word before it: a jump,
   not the drift of widths drawn a little apart (Times in sqa-serif drifts up to 1 pt by a line's tenth word; a
   scheme's "•N" bullets 1 pt each). Along is judged only on a line with `SAME_SHARE` (0.8) of its letters in their
   own design, not tracked, without Trebuchet MS's letters (Trebuchet 2010's widths: a Word scheme's line drifts 2 pt
   by its tenth word). Then each text's line, and each formula alone on its line, against the other objects printed
   on its line (baselines `ROW`, 1 pt, apart): down its move off theirs (those in their printed design, else all;
   one in its printed design against its likes only: a "(½)" stays, the formula beside it moved); along, where the
   frame keeps its printed sizes (an old scheme's Times, `KEEPS`: its letters' median scale within 0.02 of 1), its
   start off theirs in its own container (a table's cell). Texts re-broken are not judged. It finds what the user saw
   in old AH Maths: lines of working drawn 1.6-1.8 pt off the "=" and marks beside them (2012 Q8, Q3, 2010 Q12), a
   text starting mid-line 5 pt left of its print (2007 Q12's "+ a), RHS = …"), "at the point (−2, 3)" 7 pt left
   after narrower formulas (2013 Q11), a raised reference "1, 2, 3" drawn on the line (N5 D&M 2022 Q6); with the
   formulas below, AH Mathematics 96 sides, AH Physics 72, Higher Physics 60, Higher and AH Chemistry 10 and 17, the
   others 0-1 (absolutely, against the page, 7,383 words failed, nearly all a Word scheme's drift).
4. **A turned text** is compared in its own frame: both sides' planes sampled along its line from its corner (the
   printed letters' boxes kept so in the work file, about its printed corner).
5. **Each side's line art** (its own lines, grown by 2 px) is no word's ink, and once placed neither is the other's
   (a bullet at an arrow's end, a label on a bar, a digit's printed ring).
6. **Circled numbers** are not checked: sqa-font's rings are another size by design.

**The other frame checks:**
- **Pictures:** every picture and figure drawn (something inked in its box) and its shape matching (`place` on the
  lines plane against the red plane): `SHAPE` 0.8 of its ink explained, and no piece of `PIECE` (2 pt²) unexplained
  (an arrowhead, a leader: a share alone let a fifth of a figure go). In a figure holding a picture, the pieces are
  judged after a pixel's erosion of both sides, at half `PIECE`: a resampled picture's soft edges cross the threshold
  a pixel or two apart; and a pixel counts only where its print and the drawn pixel nearest in tone within one of it
  differ by more than `TONE` (40 grey levels): a re-encoded photo's mid-tones cross the threshold apart (N5 D&M 2018
  Q11's yellow spinner).
- **Lines:** the frame's rules, shapes and underlines (the red plane, `LINES_INK` 180: a light fill is none) against
  the print's lines, outside pictures (their own check), answer space (the site rules it its own way) and, on a
  re-set frame, its texts' boxes (their underlines go where they are re-set): a line
  printed and not drawn, or drawn and not printed, `LINE_TOL` (1.5 pt: a CSS underline sits a point off) apart, of
  `LINE_PIECE` (2 pt²) or more.
- **Collisions:** a text or slot drawn over a line or drawing its print does not touch. The drawn lines (grown by a
  pixel, below `LINE_INK`) are split into connected pieces in a window an em round the text's two boxes; `CROSS` em²
  of its ink over one piece fails unless the print's text is over the same piece within an em. A text set on a
  shape's fill as printed passes wherever in the fill it is drawn; a text pushed onto a rule fails however much the
  print's touches other lines. A text with a circled number is not checked (its ring is drawing in print). Counts
  against the print's overlap, the first rule, failed every text on a fill once text multiplied over lines (N5 CS 21,
  AH CS 17: mock pages' buttons and bars drawn a point or two off). A text's formulas are its ink too (2026-10-25):
  the formula plane within their drawn boxes, the print's by each formula's replay where it printed, and
  `CROSS_FORMULA` (0.005 em², one stroke across a hairline) of theirs over a piece fails where it runs through the
  line: in a row or column across the piece, formula ink on the line and two pixels past both its edges (a power or
  an index touching a bar from one side is spacing, not a malformation: the user, 2026-10-25). Lines count lighter
  where they are hairlines (below `LINES_INK` with paper two pixels off on both sides: a quarter-point fraction bar is
  grey at 3 px a point), not in shading (a speckled fill's edges have paper on one side). It finds a formula part read
  apart from its formula, a fraction's bar or a modulus bar left as a line of its own, with the formula set through
  it: AH Maths 1 → 37 texts, nearly all malformed formulas (2016 Q16's scheme and 2017 Q6, the two the user found
  wrong in review); AH Physics 8 → 14 (a fraction lost, a radical set through its bar, a formula pushed into a cell's
  rule); the old AH and Higher Chemistry papers, re-set, 0 → 17 and 9 (bonds through their atoms' letters, a ½'s bar
  through the F₂ beside it, a circle no longer round its letter, hand-lettered notes across their ruled lines), all
  there before, unseen: their lines print grey. The review list's malformations (run-and-tools) take them.
- **Slots:** `filled()` from `scheme.js` under Node, against the printed slot texts. No pixels, and no capture needed
  for it.
- **Lines pushed past their box** (agreed: only where the overrun meets something):
  - from the layout model alone: a line whose drawn end passes its section's `w` by more than `DRIFT` (2.25 pt);
  - it fails only if the overrun's box meets another object's box or printed ink (the lines plane).
- **Text over text** is no check of its own: in place every word drawn off its print fails, and re-set text's
  overlaps are the re-set check's.
- **Formulas** (stage 3, built 2026-10-24): each formula as the page drew it (the blue plane in its box, the capture's
  meta giving each text's formula boxes in order and their heights over the baseline; one drawn at another size than
  printed, a fitted group's, sampled at its printed size) against its printed ink (the work file's `formulas` per text: page, box, baseline, size, glyphs,
  drawings, replayed) by the formula look, so the browser's drawing and its look against the print are judged
  together; and on a frame not re-set its place: its start and baseline 1 pt from where printed at most; on a frame
  printed in another face than the site draws (a Word scheme's Trebuchet MS or Times, drawn at the site's widths: a
  line of it drifts as its words do) its baseline so, and along its line its gap from the text before it, within the
  words' `POS_MS` (Higher Physics: 821 → 401 failures, most of them schemes' formulas a line's drift along). On a
  re-set frame (2026-10-25) a formula is placed against its line's move (the line whose printed baseline is nearest,
  half an em at most: its baseline 1 pt off it, `POS_DOWN_OTHER` on a line in another design; along, where its line's
  is judged, as above), and one alone on its line against the others printed on its line (a re-set word's place); the
  gap from the text before it is not measured across designs (an old paper's: 2.3-3.3 pt wider drawn throughout, the
  house sans against Times).
  The drawn side is cut to the formula: another formula the page drew within its `FORMULA_PAD` (the next line's in
  a scheme's cell) is whited out, its box and half the pad round it but where this one's own box is, as the print
  is the formula's own glyphs alone (2026-10-25: a scheme's "uᵥ = 9·1 sin 24°" was "drawn 1.45 times as tall" with
  the top of the line under it; formula findings AH Mathematics 1,507 → 1,319, Higher Physics 294 → 234, AH Physics
  536 → 482, N5 Physics 88 → 77). A formula reaching past the frame's capture (a tall fraction on its first line,
  rising above the frame) is judged where the capture shows it: its printed ink cut to the same rows about its
  baseline (AH Mathematics 1,319 → 1,228: 2017 Q3's "f(x) = e^{x²−1}/(x²−1)" was "drawn 0.74 times as tall"). The
  look's height test needs the two heights apart by more than its rows' tolerance (`TOL_Y`) too: a label 3 px
  printed and 4 drawn is no size. In another face, a formula starting a line of its text (the first run of its
  paragraph or after a line break: a scheme's "n = k ”, “Let…") is judged by its own place, its text placed where
  printed: the ink before it is another text's, at the site's widths (AH Mathematics 1,228 → 1,149; a distance from
  the text's edge, tried first, took a label's "(b)" for one and showed the "(" another width).
  A formula's own glyphs and drawings are in neither printed plane (they had been the lines plane's "a line printed
  here is not drawn", 3,767 in Higher Physics); on a re-set frame a table or shape the export placed `MOVED` (1 pt)
  or more from its print, moved with the text re-set above it, has its printed lines compared where it stands: moved
  first, then cut where texts stand, as the drawn lines are (2026-10-24: cut first, a moved table's rules lost
  their pieces under a text to it and kept them where the text was; Higher Physics 407 → 130 line failures). A rule
  printed in the `HEAD` (1 pt) above a frame's top explains a rule drawn on it: an old scheme row starts at its table's
  box, the foot of the rule over it, which its plane cut away while the row draws it (AH Chemistry 679 → 344).

**Reports keep failures only:**

```json
{"digest": "…", "checker": "…", "frames": {"paper/a": {"words": {"n": 212, "bad": [{"id": "o4", "text": "4−", "box": [], "area": 0.011}]},
  "pictures": {"n": 2, "bad": []}, "collisions": {"n": 40, "bad": []}, "slots": {"n": 3, "bad": []}, "overrun": {"n": 18, "bad": []}, "lines": {"n": 1, "bad": []}}},
 "objects": {"n": 31, "cleared": 31}}
```

The review list turns `bad` items into `todo` marks directly (box in the frame). `markMisses`' fetch of whole reports
and the `.uncleared` styling go from `review.html`.

### 5.8 Fitting the area rule on the review verdicts

`pipeline/tools/fit-area.ts` (stage 2, task 7.9; gone 2026-10-25, its fit done: git history):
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
    wider). A circled number's ring against a line is not checked at all (its ring is drawing in print, text here),
    and a logo's lettering in a display face (AH GC 2018 Q2, once read as one line) is drawn as printed.
  - **Speed: 16 minutes to 4.** The nine courses' comparison took 16 minutes (two phases, one Chromium of six pages
    whose captures ran one at a time, every worker re-running the structure). Then: CDP's capture with fast encoding
    (half Playwright's 390 ms a column), browsers of two pages, each question compared as soon as it is drawn (the
    pool's `Feed`), both planes from one pass over a page, and the printed planes from selections the question writer
    keeps in the work file, so no structure or page model in the comparison (Higher GC 6.8 s a question to 1.0; the
    figure files' CMYK hook, re-encoding every picture as JPEG, was 3.6 s of it). 241 s for the nine, a course a call,
    on the laptop's normal power profile (135 s on its performance profile, with columns of 8,000 px). The capture
    without emulation and the rules without filters (5.5, 5.6) made drawing faster again: N5 CS draws in 22 s on three
    browsers (31 s before), N5 D&M in 23 (28). On the second machine (24 cores, 32 GB, from 2026-10-23) the nine
    compare in 68 s, three courses at a time.
  - **Memory.** Other programs here hold 6-8 GB of the 15.7. Nine pages (400-700 MB each while drawing tall columns)
    and workers sized at 1,200 MB but recycled only past 1,800, in one call over nine courses, ran the machine out of
    memory: the pool now reserves `PAGE_MB` a page and takes what is left at `COMPARE_MB` (600) a worker, at most
    `COMPARE_MAX` (6), and a course is one call. The lowest free memory in the full run: 4.4 GB. A page sized to its
    column holds less: three browsers of two pages peak at 3.2 GB on Higher GC (its figures the heaviest), so
    `PAGE_MB` is 550.
  - **The capture race** (5.5): AH GC 2026 Q3 failed 66 words and 6 pictures in one full run and passed alone. Its
    captures under load had tiles missing, and some of its draws packed one column of 16,572 px. Both came from the
    emulation around each copy; neither shows without it.
  - **Text had never multiplied over lines** (5.6): no pixel of any capture was inked in both the red and the green
    plane, so a rule under a bullet was missing from the picture it belongs to (Higher GC 2018 Q2's and Higher CS 2019
    Q11's "drawn unlike its print", which now pass). With it fixed, collisions are judged by the line pieces a text
    touches (5.7). Over the nine courses they find 18 texts, every one a fault of the converter's, left open: a scheme row's column uprights drawn the row's
    full height through a code line printed across them, where print stops them above it (N5 CS 2022 Q14, AH CS 2026
    Q3: a row with one line of rules can draw no stub); numbers printed one to a cell set as one line with spaces,
    their gaps narrower (AH CS 2019 Q4's seats, 12 texts; Higher CS 2016 Q14's calendar); a placeholder's "74 x 71"
    and "Logo" set on one line across its diagonals (AH CS 2024 Q8); a voting mock's "C" set above its box, over the
    border (N5 CS 2023 Q11); a dimension "122" a pixel onto its leader (N5 GC 2016 Q4).
- **The comparison widened to everything** (2026-10-23, the user: "make sure the comparison catches all issues"): it
  had compared 34% of the texts (19,633 of 57,836: no scheme's, no turned label's, no Times or code), and no table
  rule or shape. With every word (5.7), the lines check and pictures by their pieces, the first run over the nine
  courses failed 2,935 words, 3,890 lines and 105 pictures. Most were the check's own:
  - the scheme header's rules and titles are the first row's members, so the header frame's print had none of them;
    a scheme's column rules pass through every row with their centre in one; the furniture's repeated pieces of a
    rule under the header; a row's bottom border printed across the frame's foot (4.4);
  - a letter cut to its own box cut its overhang ("r", "T") differently on the two sides, and a kerned neighbour's ink
    ("Te": Word's Trebuchet MS kerns it less) fell in its box: letters are now placed by their own ink and judged with
    all of it, the neighbours' overlap aside, at the glyph's own advance from its origin (the model gives a pair's
    kerning to the second letter);
  - weight counted in pixels moved a stroke by a pixel's width; summed darkness does not;
  - a crop's foot cut a "J"'s descender a pixel apart on the two sides ("JustDine"), and the print's lines masked
    from both sides at the print's place left slivers of a bullet at an arrow's end (AH CS 2024 Q7);
  - a neighbour's box left of a letter's crop wiped out the letter's own box: the rectangle mask filled a plane's
    rows, and row 0's negative end counted from the array's end (found in the stage 2 review, 2026-10-23: 6 Word
    scheme words after a bullet, "•WHERE", "•Crop", failed for it; `look/ink.ts` `rectMask` builds it directly).
  The rest are the converter's (`stage2-structure.md`, Found while building, 2026-10-23).
- **Formulas' widths counted once** (2026-10-24, the Converter Issue Map's first step). The comparison laid out a
  text's formulas at their printed placeholders' widths (`_ph.w`): the question's maths cache was never loaded, so its
  model of the drawn page put every word after a formula where the print has it while the capture drew it where the
  site does. Each word after a formula drawn a point wider or narrower failed (about 2,900 words in the seven formula
  courses: "drawn 1.67 pt right of its print" after AH Physics 2022 Q15's ε_r, drawn 1.59 pt wider), and a re-set
  scheme's letters were cropped where they are not drawn. `compareQuestion` now loads the question's maths cache
  (`addMaths`, as the site does), and in place each word is judged against where it stands with every formula at its
  printed width (the site's layout with the placeholders' widths: justified lines too, the difference spread over
  their spaces); the words a line's formulas carry are their finding, one a line ("formula drawn 1.59 pt wider than
  printed, carrying 9 words of the line along"). Words: AH Mathematics 1,841 → 310, AH Physics 613 → 255, Higher
  Physics 505 → 263, AH Chemistry 403 → 319, Higher Chemistry 281 → 198, N5 Chemistry 140 → 80, N5 Physics 137 → 48;
  formulas 299 more (one a line: AH Mathematics 166, median 1.15 pt, most drawn wider).
  The layout check measured a line's formulas by their typeset width and its text by the printed fonts', so a
  formula's width error was its line's too: it now measures a formula at its printed width (its own width the
  comparison's, with the words it carries). Failing lines: AH Mathematics 358 → 98, AH Physics 211 → 30, Higher
  Physics 196 → 41, N5 Physics 67 → 17, AH Chemistry 179 → 130, Higher Chemistry 186 → 162, N5 Chemistry 120 → 88.
