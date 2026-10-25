# Stage 1 design: reading a PDF

Part of the rewrite's detailed design (`README.md` in this folder lists the parts and the order). It builds on
`architecture.md`; the analysis behind it is appendix [a](../a-pdf-reading.md). Everything measured below was measured
on 2026-10-22 on the course PDFs with mupdf.js 1.28.1 and the Python page caches. The probes live in the session
scratchpad, not the repository.

## 1. Scope

**This part covers** everything from a PDF's bytes to the page model every later stage reads:
- the raw trace and its cache;
- colour conversion;
- glyph keys and ink;
- faces, encodings and glyph names;
- the five readings, and the page model;
- replay (the filter device; stage 2 uses it for figure files, originals and layers);
- the outline-character trial.

**It replaces:**

| Python | Lines |
|---|---|
| `converter/page.py` | 863 |
| `converter/names.py` | 544 |
| `tools/fonts.py` | 110 |
| `converter/symbols.py` | 161 |
| `converter/faces.py` | 171 |
| `converter/store.py`'s stamps (the store itself: `run-and-tools.md`) | about 40 |

That is about 1,890 lines. The TypeScript estimate is about 1,700 lines, plus about 300 for the two one-off tools
(`rekey.ts`, `pagediff.ts`).

**Hands to:**
- `stage1-text.md`: rows, chunks, rule lines, the page index and document measures, all read from `PageModel`;
- `stage1-index.md`;
- every later stage.

**Not here:** rows and words (`stage1-text.md`), and the uses of replay (`stage2-output.md`).

## 2. What the papers showed

### 2.1 The census

Every course PDF was put through one mupdf.js device pass and one structured-text pass: 488 files, 11,650 pages.

**Totals:**
- 8.84 million glyphs;
- 854,275 fill-text calls;
- 847,857 fill-path and 623,703 stroke-path calls;
- 396,148 clip paths;
- 31,970 images, 23,690 of them with a soft mask (MuPDF draws these as a clip-image-mask, the image, a pop);
- 4,877 groups, 4,285 shadings, 392 stroke-text calls (AH Mathematics' schemes, mostly);
- 68 tiles in 28 PDFs, 67 luminosity masks in 6 PDFs;
- 19 stencil image masks, 4 clip-stroke paths, 3 clip-text calls;
- no ignore-text calls and no annotations; one scheme (AH GC 2024 MS) carries empty text form fields on 15 pages, which print nothing.

**Speed.** The whole census (display lists, device pass without walking paths, structured text) took 72 s on one
core. (The trace runs pages directly instead, 2.3; task 1.3 measures it.)
- The slowest PDF is Higher Physics 2023 P at 1.1 s; its heaviest page took 0.93 s.
- Walking paths adds about 1.4 million callbacks on that page. The earlier spike measured a full pass of it at 2.0 s.
- So a full trace of every PDF is about 3 CPU-minutes.

| Glyph matrices | Glyphs | Where |
|---|---|---|
| upright | 8,701,526 | everywhere |
| upright, vertical scale 5% or more off the horizontal | 93,822 | AH and Higher Physics schemes (MathType's scaled formulas), barcodes |
| turned 90° | 8,988 | the relationships sheets (2,856 each) |
| turned 270° | 12,304 | Graphic Communication supplements |
| other rotations | 16,423 | AH Mathematics 2022, 2025, 2026 schemes (about 4,000 each) |
| skewed | 3,967 | Graphic Communication papers |
| mirrored left-right | 316 | AH GC 2025 supplement (280) |
| turned 180° | 65 | GC supplements |
| upside down (flipped vertically) | 10 | Higher Physics 2023, 2024, old and revised 2015 (the battery signs) |

**Colour spaces:**
- paths: DeviceCMYK 718k, DeviceGray 567k, Separation (Black) 111k, ICC Gray 45k, ICC RGB 25k, DeviceRGB 6k, and a
  handful of other separations and DeviceN;
- text: DeviceGray 504k, DeviceCMYK 311k, ICC Gray and RGB 38k, DeviceRGB 1k;
- images: mostly Separation (Black) (26,412: the 20,952 dots of Higher 2023 P are among them), DeviceCMYK 1,901,
  DeviceRGB 1,044, ICC RGB 667, many Indexed.

**Other things that occur:**
- **Groups:** blend modes Normal 4,405, SoftLight 206, Multiply 172, Screen 80, ColorDodge 13, Lighten 1. 3,355 are
  isolated, 28 knockout, and 1,088 have an alpha under 1.
- **Alpha under 1:** 30 text calls and 334 path calls.
- **Depth:** the deepest clip nesting is 21.
- **Structured text:** 36,088 tabs (ActualText).
- **Glyphs the text layer can't name:** 143 ligature followers (glyph id −1), 8,184 coded U+FFFD or 0, and 37,778 in
  the private-use area (the symbol face's encoding, mostly).

### 2.2 Fonts

195 distinct font names (subset tags stripped) occur. Grouped by the role the converter gives them:

| Role | Documents | Glyphs | Names |
|---|---|---|---|
| house sans (the papers since 2016) | 195 | 2,569,637 | 8 |
| other sans faces (2015 papers, Word schemes, figures) | 483 | 4,126,241 | 53 |
| the old papers' serif (and their headings' serif) | 65 | 1,015,126 | 7 |
| serif (old schemes' body; MathType's letters; Computing Science 2014-17 code) | 249 | 871,393 | 22 |
| monospaced code | 54 | 92,370 | 7 |
| the symbol face (its own encoding) | 365 | 76,637 | 2 |
| barcodes | 257 | 55,227 | 4 |
| others (display faces in figures, two old AH Mathematics maths fonts, unnamed TrueType) | 78 | 23,360 | 73 |
| MathType's anonymous fonts (`CIDFont+F1`…) | 22 | 3,841 | 5 |
| Word's equation font | 41 | 2,140 | 2 |
| the chemistry society's arrow font | 34 | 730 | 1 |
| dingbats | 83 | 399 | 7 |
| MathType's extra symbols | 44 | 289 | 3 |
| a Greek font | 9 | 31 | 1 |

**Facts the design relies on:**
- **Subset tags.** Names keep their subset tag (six capitals and "+"). Some newer Computing Science papers use other
  random prefixes; some old fonts have none.
- **Font flags.** MuPDF's serif flag is unreliable (true for sans faces). Bold, italic and monospaced flags are
  usable but incomplete, so name words still count (as today: "bold", "black"; "italic", "oblique").
- **Font objects.** One name has many objects (AH Mathematics 2017 P: 246 objects under 39 names). The device gives
  each glyph its object, so subset attribution is exact.

### 2.3 Measurements that settle the method

**Ascender share.** PyMuPDF's 1-em box needs the font's ascender share asc/(asc − dsc); mupdf.js has no ascender call.
The share taken from structured-text character quads, `(origin.y − quad.ul.y) / (quad.ll.y − quad.ul.y)`, was checked
against Python's boxes:
- **agreed for all 692 (document, font) pairs** in 78 sampled documents (two years of every course, and the old
  series);
- one font had no characters in structured text.

**Colours.** Converting each colour by drawing a 1×1 rectangle with a draw device differs from Python by one in a
channel for 0.4-1.5% of items (`#cccdcf` against `#cbcdcf`), because the draw device truncates. Converting through
MuPDF's **SVG writer** (one rectangle; it rounds `255v + 0.5`) gave **13,314 of 13,314 identical** on N5 Physics 2023 P,
Higher Physics 2024 MS and N5 GC 2024 P. Python's run had ICC colour management on (PyMuPDF never turns it off), as
mupdf.js does by default.
- Conversion needs the live colour space (a separation's tint transform, an ICC profile), so it happens in the trace.
- Task 1.2 checked `colour.ts` on the same three documents, every glyph and drawing of Python's page caches by paint
  number: **91,450 of 91,450 identical** (direct page runs). Grey goes through ICC profiles too: 0.5 is #7f807f.

**Ink.** mupdf.js's text bounds are the font's box, not the glyph's ink: every space came out "taller than its box".
Two ways to get a glyph's real shape were measured:
- **Rendering** each distinct glyph once (64 px an em, a 5 × 6 em canvas): 0.154 ms each; 27,884 renders for 1.12
  million glyphs in 64 PDFs, none touching the canvas edge. Precise to 1/64 em, and tied to the rasteriser.
- **Outlines through MuPDF's SVG writer:** every distinct glyph of a document shown once on one page and written with
  `text=path` gives each glyph's outline as path data (`<path id="font_1_6" d="…">`, in em). AH Mathematics 2017 P:
  860 glyphs in 140 ms, giving 249 distinct outlines (the 246 font objects' subsets merge, as Python's outline keys
  did). Exact, and independent of the rasteriser.

The design takes the outlines (section 4.4): exact ink boxes, and keys that a renderer change cannot move.

**Placed by ink, generalised.** On those 64 PDFs (old AH Mathematics, AH Mathematics 2017-2024, Higher Physics 2023-24
and old and revised 2015, AH Physics 2024-25 schemes, old and revised AH Chemistry, Higher Chemistry 2015, N5 Physics
2023), ink at least 4/3 of the 1-em box occurs:

| Case | Glyphs | What |
|---|---|---|
| unscaled matrix | 32 | Word's equation font's tall "(" and ")" (size variants under the plain codes) |
| vertically stretched matrix | 3,392 | barcodes (2,600; furniture); MathType's stretched brackets in the symbol face, in the old AH Mathematics maths font (210: today's `INK_FONTS` case), in the old papers' serif and the house sans (about 70) |
| flipped | 10 | the Higher Physics battery signs: "–", "+" and one glyph of the symbol face |

So "placed by ink for any font" changes about 300 non-barcode glyphs outside today's two special cases. Stage 3
judges the effect on formulas (they become as tall as printed).

**mupdf.js pitfalls found by the probes:**
- **Display-list paths die with the list.** A callback's `Path` wrapper whose finaliser runs after the list is
  destroyed frees freed memory ("memory access out of bounds" in `fz_drop_path`). Every wrapper a callback receives is
  destroyed inside the callback.
- **Shadings.** `fill_shade` wraps the shading without taking a reference, so its finaliser drops one it never held.
  The trace unregisters that wrapper instead of destroying it.
- **Stroke text** callbacks carry `(text, stroke, ctm, colorspace, color, alpha)`, not fill-text's arguments.
- **Structured text clips by default.** MuPDF 1.28's `clip` option (PyMuPDF's flag 64, `TEXT_CLIP`; `mediabox-clip`
  is its deprecated name, and draws a warning) is on unless `clip=no`. It drops characters outside the clip path as
  well as the page: revised Higher 2014 P page 12 (index 11) loses 73 characters to it, N5 Physics 2020 P one to three
  a page.
- **Display lists drop ops.** Running a page's display list skips ops whose bounds are empty, and clips left with
  nothing inside: Word's zero-width spaces and the clips around them, 21 of 106 ops on Higher Physics 2024 MS page 1.
  PyMuPDF ran pages directly (`fz_run_page`), so Python kept those spaces and counted them. The trace, structured text
  and replay all run the page directly (`page.run`, `page.toStructuredText`); task 1.2's colour check found Python's
  numbering exactly that way, and not from the list.
- **Two numberings in Python.** Glyph `sq` comes from `get_texttrace`, which counts every paint call. Drawing `sq`
  comes from `get_drawings`, which returns before counting a path with no lines or curves. The model keeps the first,
  one numbering for glyphs, drawings and pictures, and `pagediff` maps drawing numbers by the empty paths before them.
  The converter compared the two for paint order; where they disagreed, the rewrite's order is the right one.
- **The text walk's font.** `Text.walk` hands `showGlyph` a cached, kept `Font` wrapper, a new one each time the font
  changes, and leaves the old one to its finaliser. Finalisers run only when the event loop turns, so a synchronous
  run kept every font of every document: 5 MB a document, 1.2 GB over the courses (task 1.3). The trace releases each
  wrapper when the font changes and after the walk (the walk makes a new one for a pointer whose wrapper was released),
  and keeps its own (`new Font(font.pointer)`) to hold a font. With that, 20 traces end with a 28 MB WASM heap.
- **Display lists also drop mirrored text.** A mirrored matrix gives text an inverted, empty bound: the census's lists
  lost 729 printed glyphs of AH GC 2025's supplement that a direct run keeps.
- **Replay through tiles.** A filter device must pass a tile id of 0 to the device it feeds and return 0 itself, so
  the cell's content is always sent and the op numbering stays the trace's. Checked: every op of N5 GC 2014 P
  page 8 (8 tiles) and AH CS 2026 P pages 9 and 11, replayed into a draw device, gives the page's raster exactly
  (0 differing values in 6 million).

## 3. Files

```
pipeline/pdf/
  mupdf.ts      release(), forget(), MuPDF's warnings kept from the console; the version  ~40
  trace.ts      traceDoc(bytes) -> RawDoc: the device pass, structured text, glyph kinds  ~330
  raw.ts        RawDoc <-> bytes (zstd); the cache (one file per PDF hash)               ~140
  colour.ts     colour conversion through the SVG writer, once per distinct colour        ~50
  glyphkeys.ts  outline, ink box and outline key of each distinct (font, gid): one SVG writer pass a document ~90
  faces.ts      the face table: family and role of a font name; a font object's face by look   ~120
  symbols.ts    encodings (the symbol face, the maths-extra face, the dingbat faces, the chemistry font), blank and unnamed codes          ~150
  names.ts      the names table: votes per course, glyph keys named by hand, by place     ~170
  paths.ts      PyMuPDF's path conventions, parts, kinds, visibility of drawings          ~230
  read.ts       RawDoc + names -> DocModel and PageModel: the five readings                ~420
  page.ts       PageModel, DocModel and their builders; loadDoc()                          ~120
  replay.ts     the filter device: replay chosen ops (and glyphs, subpaths) to any device  ~120
  outlines.ts   outline characters matched to glyphs; glyph shapes as small bitmaps (the naming tool's shape match too) ~540
pipeline/core/chars.ts          character classes from a frozen table                      ~60
shared/chars.json               the table, generated once from Python's Unicode predicates
tools/gen_chars.py              its one-off generator (gone 2026-10-23, stage 1 accepted; git history)
pipeline/tools/rekey.ts         one-off: shared/glyph_names.json -> shared/glyph_keys.json (gone 2026-10-23, stage 1 accepted; git history)
pipeline/tools/names.ts         naming tool: unresolved glyphs matched against installed copies of the papers' fonts,
                                proposals written to shared/glyph_keys.json (reviewed in git)  ~180
pipeline/tools/pagediff.ts      the page model against Python's page caches (gone 2026-10-23, stage 1 accepted; git history)
```

**Imports, in layers (no cycles):**
1. `core/*`;
2. `mupdf.ts`, `colour.ts`, `glyphkeys.ts`;
3. `trace.ts`, `raw.ts`;
4. `faces.ts`, `symbols.ts`, `names.ts`;
5. `paths.ts`, `read.ts`, `outlines.ts`;
6. `page.ts`;
7. `replay.ts` (needs only `mupdf.ts` and the raw op table).

## 4. Data

### 4.1 The raw trace (cached)

The trace keeps what the PDF says, in device space for an identity page matrix (PDF points, y down), and nothing
derived that a code change could invalidate. Every array is a typed array; one `RawDoc` per PDF.

```ts
// pdf/trace.ts (as built in task 1.3)
export const TRACE_VERSION = 1;          // bumped only when the raw format or the trace's own logic changes

export interface RawDoc {
  version: number; mupdf: string; hash: string;      // hash: the PDF's sha256 (hex)
  fonts: RawFonts; kinds: RawKinds; pages: RawPage[];
  notes: string[];                                   // MuPDF's warnings, and the trace's own
}
export interface RawFonts {                          // one row per font object met
  n: number;
  name: string[];                                    // as the PDF names it, subset tag and all
  flags: Uint8Array;                                 // FontFlag: 1 bold, 2 italic, 4 monospaced (MuPDF's flags)
  asc: Float32Array;                                 // ascender share asc/(asc−dsc) from structured text; NaN: none seen
}
export interface RawKinds {                          // one row per distinct (font object, glyph id)
  n: number;
  font: Int32Array; gid: Int32Array;
  adv: Float32Array;                                 // advance, em
  ink: Float32Array;                                 // 4n: ink box, em, y up, from the outline; NaN×4: no ink
  key: BigUint64Array;                               // the outline key (4.4)
  outline: string[];                                 // the outline's path data, em, y up
}
export interface RawPage {
  box: Float64Array;                                 // page.getBounds()
  ops: RawOps; glyphs: RawGlyphs; paths: RawPaths; pictures: RawPictures;
  windows: Float64Array;                             // 4 per clip window, device space; window 0 is NO_CLIP
}
export interface RawOps {                            // one row per device callback, in order (the replay's numbering)
  n: number;
  kind: Uint8Array;                                  // Op: every callback, layers included
  seq: Int32Array;                                   // the paint number of a paint op (fill/stroke path, fill/stroke/
                                                     // ignore text, shade, image, image mask), −1 for others
  window: Int32Array;                                // the clip window in force; for a clip, the one it pushes
  alpha: Float32Array;                               // the call's alpha (what page.py tested)
  galpha: Float32Array;                              // the product of every enclosing group's alpha
  within: Uint8Array;                                // Within bits: 1 in a soft mask's definition, 2 in a tile's cell
  colour: Int32Array;                                // fill, stroke or text colour 0xRRGGBB (colour.ts), −1 none
  ctm: Float32Array;                                 // 6n
  first: Int32Array; count: Int32Array;              // its glyph rows, path commands or picture row
  pt: Int32Array;                                    // a path op's first coordinate in paths.pts, −1
  extra: Float32Array;                               // 4n: paths [line width, dashed, even-odd, 0]; groups [isolated,
                                                     // knockout, blend mode, alpha]; masks [luminosity]; tiles [xstep, ystep]
}
export interface RawGlyphs {                         // one row per showGlyph, in walk order
  n: number;
  op: Int32Array; kind: Int32Array;                  // kind: RawKinds row, −1 for glyph id −1 (a ligature's follower)
  font: Int32Array;                                  // RawFonts row (a follower has no kind, but has a font)
  ucs: Int32Array;
  trm: Float32Array;                                 // 6n: the text matrix as MuPDF gives it (e, f: the pen position);
                                                     // the device matrix trm × ctm is the reading's
  flags: Uint8Array;                                 // GlyphFlag: 1 visible to structured text, 2 a tab there
}
export interface RawPaths {                          // path ops' commands as MuPDF walks them, in the path's own space
  cmd: Uint8Array;                                   // Cmd: 0 move, 1 line, 2 curve, 3 close (points: 2, 2, 6, 0)
  pts: Float32Array;                                 // (transform by the op's ctm)
}
export interface RawPictures {
  n: number;
  op: Int32Array; kind: Uint8Array;                  // Picture: IMAGE, IMAGE_MASK (stencil), SHADE, TILE
  box: Float64Array;                                 // 4n: the unit square × ctm (images), the bound × ctm (shadings),
                                                     // the area × ctm (tiles: the area is in pattern space)
  px: Int32Array;                                    // 2n: pixel size (0 for shadings and tiles)
  masked: Uint8Array;                                // an image with a soft mask
}
```

- **Glyph matrices are kept whole and exact.** Each glyph's text matrix and its op's ctm are stored as the floats
  MuPDF holds, and the reading derives size, direction, sy, flip and the box from their product.
  - The product is computed in doubles. It differs from PyMuPDF's C float arithmetic by about 1e-5 pt, inside the
    diff's 0.01 pt.
  - If the page diff shows values flipping at a rounding boundary, the reading can repeat C's float steps with
    `Math.fround` instead; the raw data allows it.
- **Colours are converted in the trace**, once per distinct (colour space, components) in a document (`colour.ts`).
  Conversion needs the live colour space (a separation's tint transform, an ICC profile), gone once the document
  closes; `colour.ts` is part of the raw cache's stamp through `trace.ts`'s imports. Near-black settles to 0 in the
  reading.

**Encoding** (`raw.ts`):
- a JSON header: the RawDoc with its strings and numbers (font names, outlines, notes), each typed array replaced by
  its dtype, length and offset from the data's start;
- then the arrays' bytes, aligned to 8, all compressed with zstd level 3 (`node:zlib`).

**Cache file:** `courses/<course>/pipeline/cache/raw/<source>-<key>.bin`, the key 16 hex digits of a stamp of the PDF's
bytes, the mupdf version, `TRACE_VERSION` and `trace.ts` with its imports (`colour.ts`, `glyphkeys.ts`, `mupdf.ts`,
`core/geom.ts`). Writing a new key deletes the source's other files, so the cache holds one trace a PDF; an unreadable
file is traced again, with a warning. PDFs outside a course (`shared/font_sources/`, the voters of 5.6) are cached in
`cache/pipeline/raw/` at the repository root (ignored by git).
- **Size** (task 1.4): N5 Physics' 24 PDFs (30.9 MB) give 64.0 MB of arrays and a 12.0 MB cache. Every course has
  768 MB of arrays (task 1.3's sweep), so about 145 MB of cache; Python's page caches and name traces take 393 MB.
- **Loading** a document is one read and one decompression, with arrays viewed in place: N5 Physics' 24 in 0.2 s, about
  8 ms each, against 9.9 s to trace them.

### 4.2 The document and page model (built on load, never cached)

`architecture.md` section 4 gives `PageModel`'s fields. This part adds the document level:

```ts
// pdf/page.ts
export interface FontInfo {
  name: string;                           // subset tag stripped
  family: Family; role: Role; encoding: Encoding;     // from the face table (faces.ts)
  bold: boolean; italic: boolean; mono: boolean;
  asc: number;                            // 0.8 when structured text measured none; under 0.001: 0.9 (PyMuPDF's)
}                                         // (faces by look, 5.9, come with their first user: stage 3's task 8.7)
export interface DocModel {
  course: Course; source: SourceName; hash: string; pages: number;
  fonts: FontInfo[]; dirs: number[];      // 2 per distinct direction, rounded to 0.01 as page.py's dir; 0 is (1, 0)
  page(i: number): PageModel;             // read on first use, kept while the document is
  raw: RawDoc;                            // for replay and explain
}
export function loadDoc(course: Course, source: SourceName, names: NameTable): DocModel;
```

**Fields added to `PageModel` by this part** (`architecture.md`'s list stays authoritative):
- `glyphs.outline: Int32Array`: the drawing a glyph was read from (outline characters), −1;
- `glyphs.op: Int32Array`: the raw op, for replay;
- `paintOuts`: white fills without a stroke, kept apart from the drawings (`{n, box, seq, op, cover}`; `cover`: an
  opaque rectangle, whose box is what it hides);
- `pictures.kind`: IMAGE, IMAGE_MASK or SHADE.

`seq` is Python's `sq` exactly (PyMuPDF's paint numbering), so the oracle compares it directly.

### 4.3 Data files

**The face table** (`shared/vocabulary.json`, `faces`) is the one place that names the papers' fonts:

```json
"faces": [
  {"match": "<regular expression on the name without its subset tag, case-insensitive>", "family": "house"},
  ...
]
```

- **First match wins**; a name matching none is family `other`.
- **The rows** (task 1.5) follow today's `faces.FAMILIES` in order, the house face before the other sans faces. Two
  differ on purpose: "symbol" anywhere in a name is the symbol family (names.py's encoding test; "Gen_Symbol", 6
  glyphs, now has the symbol role too), and "MT Extra" with a space is the maths-extra face (likewise).
- **Family properties live in code** (`faces.ts`), because they are behaviour, not vocabulary:

| Family | Role | Encoding | Formula face | Meaning |
|---|---|---|---|---|
| `house` | text | — | sans | the house sans: documents in it are compared with the original, never re-set |
| `sans` | text | — | sans | other sans faces, re-set in sqa-font |
| `text-serif` | text | — | serif | the old papers' serif and their headings' face, re-set in sqa-font at the printed size |
| `serif` | maths (text where it is the document's body or a course's code face) | — | serif | old schemes' body (re-set in sqa-serif); MathType's letters elsewhere |
| `word-maths` | maths only | — | serif | Word's equation font: its Latin letters are mathematical italic |
| `mathtype` | maths only | — | by look | MathType's anonymous fonts |
| `maths-extra` | maths only | maths-extra | none | MathType's extra symbols |
| `greek` | maths only | — | none | a Greek font |
| `symbol` | symbol | symbol | none | the symbol face's encoding |
| `code` | text | — | none | monospaced: code, set in sqa-code |
| `wingdings`, `wingdings2`, `wingdings3`, `zapf-dingbats` | dingbat | each its own | none | the four dingbat faces the papers use, each its own encoding |
| `chem` | text | chem | none | the chemistry society's arrows |
| `barcode` | furniture | — | none | never content |
| `other` | text | — | by look | display faces, unnamed TrueType, the old AH Mathematics maths fonts |

- **What the stages ask of a font** is `faces.ts`' too, read off the table and nowhere else (2026-10-25; it had been
  re-derived in about ten places): `lookOf(family)`, "sans" (house, sans) or "serif" (text-serif, serif, word-maths)
  as text; `TIMES`, the families set in sqa-serif as text (not Word's equation font); `isHouse` (the family),
  `isTrebuchetMS` (the sans family named Trebuchet: sqa-font's design on other widths), `isTimesNewRoman`,
  `isCourierNew` and `isBlack` (a Black or Heavy cut) by name.

`course.json`'s `code_faces` (Computing Science; today a font family's name) becomes `["serif"]`, a family id.

**Hand-named glyphs** (`shared/glyph_keys.json`, made once by `rekey.ts`; replaces `shared/glyph_names.json` at stage 5):

```json
{"about": "...",
 "keys": {"<16 hex digits: outline key>": {"c": "→", "note": "N5 Chemistry 2020 MS p12: the arrow of 4Al³⁺ + 6O²⁻ → 4Al + 3O₂, coded 0xB4 in a dingbat face; its text layer gives U+FFFD"}},
 "frozen": {"<16 hex digits>": {"c": "6", "note": "names.py's name (a glyph name, an installed font or its old keys' votes): <place> and 5 more"}},
 "positions": {"<course>/<source>:<page>:<x>:<y>": {"c": " ", "note": "..."}}}
```

- Notes say where the glyph prints and why it needs a hand name, as `glyph_names.json`'s `seen` does today.
- **`keys`** are named by hand and win over the text layer too (5.4 step 4), as names.py's `by_hand` did. This holds
  the 123 re-keyed hand names, and 4 of MathType's maths-extra outlines that its anonymous fonts code as Symbol's
  (ℝ read "ϒ", → read "ρ"), frozen from Python's installed-font reference keys.
- **`frozen`**: names Python found through what the run no longer reads (glyph names, installed fonts, shapes, votes of
  its mis-attributed subsets), for glyphs the text layer cannot name. They come after the votes, as those mechanisms
  did in names.py (152 keys).
- **`positions`**: the 21 hand-named places, and 23 more where one key needs two names or a key's votes name a glyph
  otherwise than Python did.
- **Proposals.** For a new course's unresolved glyphs, the naming tool (`tools/names.ts`, 5.6) matches them against
  installed copies of the papers' fonts and writes proposals here, reviewed in git like any data.
- **Names come only from this file.** The run names glyphs from it alone; the installed fonts it opens since the
  user's revision of 2026-10-23 (outline characters, faces by look) are checked at start-up (`core/fonts.ts`), so its
  output never silently depends on what a machine has installed. Nothing of them reaches the site.

**Character classes** (`shared/chars.json`) are ranges of code points per predicate, generated once by
`tools/gen_chars.py` from CPython 3.14's `unicodedata` and `str` predicates. The ranges cover `isalpha`, `isdigit`
(true for "²" and "①"), `isdecimal`, `isnumeric`, `isspace`, `isupper`, `islower`, the general category's first
letter, Cf, and Default_Ignorable_Code_Point.
- `core/chars.ts` loads it into a `Uint32Array` of bits for the BMP plus a sorted range list above it.
- It exports `cls(cp)`, `isAlpha(ch)`, `isDigit(ch)`… with Python's meaning, and `CLS` bit names.

### 4.4 The outline, the outline key and the ink box

For each document, once:
1. **Show every glyph once.** Every distinct (font object, gid) is shown once in one `Text`, each at its own place on
   one page (`showGlyph(font, [1000, 0, 0, −1000, x, y], gid, 0)`, 40 a row, 3 em apart).
2. **Write it** through `DocumentWriter(buf, "svg", "text=path")`. MuPDF writes each glyph's outline once as
   `<path id="font_<f>_<g>" d="…">`, in em with y up, and places it with a `<use>`; the uses come in show order, so
   use k is distinct glyph k.
3. **Outline:** the path data, kept as text (`RawKinds.outline`).
4. **Ink box:** the tight box of the outline (curve extremes solved, not control points). `null` (NaN) for an empty
   outline (a space).
5. **Key:** the first 8 bytes of sha1 over the path data and `round(advance × 1000)`.

Two subsets of one font give one key, since they hold the same outline. A font file of another version usually does
not. Keys depend on MuPDF's outline export, not its rasteriser. mupdf stays pinned, and an upgrade needs a re-keying
of its own: old keys mapped to new ones by the glyphs' places (as stage 1's one-off `rekey.ts`, in git history, mapped
Python's names).

A bitmap of a glyph, for shape matching (5.9, 5.11, the naming tool), is drawn from its outline on demand.

Task 1.2 ran this over every course PDF: 222,945 distinct glyphs in 476 documents, every use aligned with its glyph,
only the path commands M, L, H, V, C and Z, and at most 160 ms a document (AH Mathematics 2021 P, 2,017 glyphs).

## 5. Algorithms

### 5.1 `traceDoc(bytes)`

```
doc = Document.openDocument(bytes, "application/pdf")
for each page p:
  page = doc.loadPage(p)
  page.run(the trace device (5.2), identity)     // (directly, annotations included, as PyMuPDF's fz_run_page: a
                                                 //  display list would drop ops with empty bounds, 2.3)
  st = page.toStructuredText("preserve-ligatures,preserve-whitespace,clip,use-cid-for-unknown-unicode")
      // (clip is PyMuPDF's TEXT_CLIP, 64, on by default: it drops characters outside the clip path and the page)
  walk st: for each char, record its origin on a 0.1 pt grid in `seen`; a "\t" also in `tabs`; for each font
    object not yet measured, its ascender share from the first upright char with a quad of positive height
  mark glyphs: flags |= 1 if an origin within one grid step either way is in seen (3 × 3 cells, as page.py does);
    flags |= 2 if its own cell is in tabs (no slack, as page.py); origins as PyMuPDF's fz_transform_point in C floats,
    cells by Python's round (ties to even)
  destroy st, page (after every callback wrapper is gone)
for the document's distinct (font, gid): outline, ink box and key (4.4, one SVG writer pass)
destroy doc
```

- **Structured text** runs the page again. Its fonts are the trace's objects: the trace holds a wrapper on each, so
  the document keeps them loaded. A font pointer the trace did not see is matched by name (checked in task 1.3).
- **Fonts** are identified by `font.pointer` while the document is open. The trace keeps one `Font` wrapper per pointer
  (so the pointer can't be reused) until the glyph kinds are done, then destroys them.

### 5.2 The trace device

One `mupdf.Device` with every callback. In each:
1. Take the next op number, and `seq` if it is a paint op.
2. Record the op row.
3. Read what it needs from the arguments.
4. Destroy every argument wrapper (`release(path, stroke, colorspace, text, image)`). A shading is `forget()`-ed:
   unregistered from its finaliser and its pointer zeroed.

**The state the device keeps:**
- **The clip stack.** Each entry is a window index. `clipPath` and `clipStrokePath` push the window
  `current ∩ path.getBounds(stroke, ctm)`; `clipText` and `clipStrokeText` push `current ∩ text.getBounds(stroke,
  ctm)`; `clipImageMask` pushes `current ∩ (unit square × ctm)`. `beginMask` pushes the current window again: a soft
  mask is a clip, defined between `beginMask` and `endMask` and ended by the `popClip` after its content. `popClip`
  pops. Groups are not clips.
- **The alpha stack:** `beginGroup` pushes `current × alpha`, `endGroup` pops.
- **The mask depth:** `beginMask` increments it and `endMask` decrements it. An op inside a mask's definition gets
  `within |= MASK`.
- **Tiles.** `beginTile` returns 0 (MuPDF then runs the cell's content once, in pattern space). The device records the
  tile op with the area it fills as one picture row of kind TILE, and marks every op until `endTile` with
  `within |= TILE`. So pattern cells are never items, and the patterned area is one picture-like item. Replay forwards
  the whole `beginTile` … `endTile` run.
  - `area` is in pattern space: `area × ctm` covers the hatching as rendered (task 1.3, N5 GC 2014 P page 9: its 8
    tiles are the axle circles, each window the circle's clip inside `area × ctm`).
- **Errors.** A callback must not throw into MuPDF (a JS exception unwinding through its C frames skips its cleanup),
  so each callback catches, keeps the first error and the trace throws it after the page's run.

**Per callback:**
- **`fillText`, `strokeText`, `ignoreText`, `clipText`, `clipStrokeText`:** `text.walk({showGlyph(font, trm, gid,
  ucs)})`.
  - Each call appends a glyph row: the font row (by pointer, added on first sight with name, flags and a kept wrapper),
    the kind row (by (font row, gid); none for gid −1), `ucs`, and `trm` (the op row holds the ctm).
  - `ignoreText` and clip-text glyphs are recorded with their op kind, so readings can ignore them.
  - Text colour: `colour.ts`'s 0xRRGGBB.
- **`fillPath`, `strokePath`, `clipPath`, `clipStrokePath`:** `path.walk` appends commands and points to `RawPaths`,
  in the path's own space.
  - Stroke ops record the stroke state's line width (the reading scales it by √|det ctm|, as PyMuPDF did) and a dash
    flag (`getDashes()` non-empty).
  - PyMuPDF's "fs" merge (a stroke whose items equal the drawing before it, a fill) is a reading, in `paths.ts` (5.7),
    not the trace: it is PyMuPDF's rule, not what the PDF says.
- **`fillImage`, `fillImageMask`:** a picture row with box `[0, 0, 1, 1] × ctm`, the pixel size and `masked`.
- **`fillShade`:** a picture row of kind SHADE, box `shade.getBounds() × ctm`.
- **`beginLayer`, `endLayer`:** ops with nothing else.

### 5.3 Visibility

Python's rules, made exact by the paint state:

- **Glyphs.** Printed when all of these hold:
  - it is not ignore-text or clip-text;
  - alpha > 0, and not inside a mask's definition;
  - either it is a space (`ucs` 32) not renamed by the names table, or structured text reported a character at its
    origin. This is Python's `_visible`, and structured text applies the clip path and the page box.
- **Drawings.** As `page._shown`, against the op's window, with the 0.5 pt slack and the "a window of no width shows
  a stroke lying along it" rule (AH 2013 P1 Q13's grid lines). Windows come from exact path bounds, where PyMuPDF used
  a box that misses later subpaths' starts.
- **Pictures** (images, image masks, shadings, tiles): printed when the window meets the box. The box kept is
  `box ∩ window`, and the whole box is kept as `full`.
  - This replaces `SHOWN`, `OWN`, `_Grid`, `_clip_states` and `_clipped`: the window in force at the paint call is
    known, so nothing is guessed.
  - The three cases those rules were tuned on are checked in task 1.9: AH 2023 P1 Q2's microwave, Higher GC 2024 Q2's
    tonearm, and AH Mathematics 2019's schemes.
- **Mask definitions** never print (Python reported them as drawings: an accepted difference).
- **White fills.** An opaque white fill without a stroke (exactly 0xFFFFFF: colours match Python's exactly, 2.3) goes
  to `paintOuts`, not the drawings (as page.py drops it), so furniture can see what it paints over.

### 5.4 Characters (reading A)

For each glyph that prints, in walk order:
1. `font = fonts[row]`; `ch = ucs` as a string (`String.fromCodePoint`).
2. **Blank codes.** If the code is blank (`symbols.blankCode`: 32, Cf, Default_Ignorable) and the kind has ink, it is
   unnamed: the names table decides. A blank code without ink keeps its code: a space stays a space, and a zero-width
   space stays one (as page.py keeps it).
3. **Encodings.** `c = symbols.fontChar(ch, font.encoding)`: the symbol face's private-use, ASCII and Latin-1 readings, the
   maths-extra table, the dingbat tables (an unknown code is unnamed), the chemistry font's three arrows.
4. **Named by hand.** If the kind has ink and its key is named by hand (`names.byHand(key)`), `c` = that name, whatever
   the text layer said (`names.build`'s `by_hand`: MathType codes its extra symbols as the symbol face's, so the text layer
   calls ℝ "ϒ").
5. **Unnamed.** Otherwise, if `c` is null or unnamed (`symbols.isUnnamed`), `c = names.lookup(key, place) ??
   "�"` (5.6's order: by place, by hand, by vote). `named` records that the name came from the table, for step 8.
6. **Tabs.** `flags & 2` (or ucs 9) makes `c = "\t"`, whatever was named.
7. **Word's equation font.** In `word-maths`, a single ASCII letter becomes mathematical italic (`ℎ` for h).
8. **Superior signs.** A superior sign named by the table, not the text layer ("⁻", "⁺"), becomes the sign as a script:
   - size × 0.67, baseline raised 0.4 × size;
   - box `[x0, y − 0.75·sz, x0 + w·0.67, y + 0.2·sz]`;
   - `py` = where it printed.
9. **Ligatures named as Adobe names them.** A name of several letters joined by "_" ("t_i") is split into letters
   sharing the box in proportion to sqa-font's advances (`site/fonts/metrics.json` Regular `adv`, 500 units when
   missing). `metrics.json` is read once per process and stamped.
10. **Weight and slant.** Bold is flag 1 or the name has "bold" or "black"; italic is flag 2 or the name has "italic"
    or "oblique".
11. **Colour:** `0xRRGGBB` from `colour.ts`, 0 when every channel is ≤ 0x40 (`NEAR_BLACK`).

**The geometry**, exactly as PyMuPDF's `jm_trace_text_span`:
- `size = |m·(1, 0)| = hypot(m[0], m[1])`, and `dir = (m[0], m[1]) / size`.
- `asc`, `dsc` come from the font's share `s` (`asc = s`, `dsc = s − 1`; a share under 0.001 gives 0.9 and −0.1).
  Then `ascsize = asc·size` and `dscsize = dsc·size`, since asc − dsc = 1.
- The origin is `(m[4], m[5])`, and `adv = kind.adv × size` (0 for a follower).
- `x0 = ox`, `x1 = ox + adv`.
- **Flipped** when `(m[3] > 0 and |dir.x| = 1)` or `(m[1] ≠ 0 and m[1] = −m[2])`. Then `y0 = oy + dscsize`,
  `y1 = oy + ascsize`; otherwise `y0 = oy − ascsize`, `y1 = oy − dscsize`.
- `box = transformRect([x0, y0, x1, y1], rotateAbout(origin, [dir.x, dir.y, −dir.y, dir.x]))`, with `rot.d = 1` when
  `dir.x = −1`.
- `sy = hypot(m[2], m[3]) / size`.
- `ink = transformRect(kind.ink (em, y up), m)`, or the box when the kind has no ink.
- `a0`, `a1` and `across` are lines.py's `along` and `axes` on the final values: `a0 = c·x + s·y` (`c, s` the
  rounded `dir`), `a1 = a0 +` the advance from the box (for a level glyph `x + box width`; turned, lines.py's
  `advance`), `across = −s·x + c·y`.
- **In C floats** (task 1.7), as `jm_trace_text_span` computes: the matrix product (`fz_concat`), the direction
  (`fz_normalize_vector`, `sqrtf`), the rotation about the origin, the box made of floats (`fz_make_rect`) and turned
  by `fz_transform_rect`'s algorithm. With that, N5 Chemistry's 705 pages give Python's glyphs exactly.
- **The ascender share** comes from structured text's quads: upright, `(origin.y − top) / height`; turned, the
  origin's place along the quad's upward side (a font printing only turned text has no upright character). A font
  object structured text never shows (one printing only spaces) has one of its glyphs set alone on a scratch display
  list, and its quad read the same way.

**Coordinates are rounded to 0.01 pt in the model** (task 1.7: a change from "the model keeps doubles"), as page.py's
cache held them: origins, boxes, sizes, directions, drawing boxes and items. page.py's readings, and every stage ported
from it, compare positions so (a shared baseline is an equal y), so the model holds the same values and the validation
stays exact; 0.01 pt is far below what any rule measures.

### 5.5 The readings B-E

The order is page.py's exactly (task 1.7), each a port of its function on glyph records as page.py held them, then
written to the page's `Glyphs`:

`printed circled → ligature followers → lone extenders → minus → harpoons → case → placed by ink (a, flipped) →
shafts → twins → halos → placed by ink (b, tall) → drawn circled`

A reading edits records, drops them, or appends one (`raw = −1`: the harpoons' ⇌). The ligature followers keep
page.py's test by box shape (a zero-width "f", "i" or "l" at the start of an "f" of one op and baseline).

| Reading | Rule (constants as page.py's) | Python |
|---|---|---|
| **Printed circled numbers** | A glyph ① to ⑳ printed as a character is set as sqa-font's. Beside text (on its baseline within 0.3 em, gap −0.1 to 0.5 em) it takes that text's size and baseline and keeps its printed box across. Alone, its size is `width / CIRCLED_ADVANCE` (1.24), centred where its circle printed (`CIRCLED_CENTRE` 0.35). `px`/`py` keep where it printed. | `_printed_circled` |
| **Ligature followers** | A glyph with gid −1 (a ligature's later letter, zero width at the ligature's start) moves to the ligature's end: `x = box.x0 = box.x1` = the first glyph's `box.x1`; `px` = its printed x. Same op and baseline required. | `_ligatures`, by gid instead of by box shape |
| **Lone extenders** | A "⏐" with no other vertical piece (⏐↑↓⇑⇓) within 1.5 pt across and 1.2 em along becomes "\|". If text at ≥ 0.8 of its size lies on its baseline (0.3 em) within 0.5 em beside it, it moves onto that baseline (`py` = printed). | `_lone_extenders` |
| **Minus** | An en dash in a horizontal row, between two glyphs on its baseline of one size, at least 1.3 times their size, becomes "−" at their size (an en dash at their size between digits), its box their height. | `_minus` |
| **Harpoons** | "⇀" over "↽" (0 < Δy < 0.6 em, overlapping along) with the "⎯" pieces on their rows is one "⇌" across them. It takes the nearest text's font, size and baseline on its line (within 0.5 em); `px`/`py` keep the upper harpoon. | `_harpoons` |
| **Case** | A name of two letters drawn alike ("Il") takes the small one beside a small letter (same baseline within 0.5 pt, within 0.5 em), else the capital. | `_settle_case` |
| **Placed by ink** | (a) A flipped glyph (5.4) is placed upright where its ink prints: `y = ink.top + ink.bottom − oy`, box `[x0, y − (y1 − oy), x1, y + (oy − y0)]`. (b) A glyph whose ink is at least 4/3 of its box's height (and not a barcode) takes its box's height from its ink: `box.y0 = ink.y0`, `box.y1 = ink.y1`. Both use the ink box from the kind (4.4), so no page render and no redaction. | `_unflip`, `_inked` (`INK_FONTS` gone) |
| **Shafts** | A "¾" against an arrow (→←↔⟶⟵) or a "⎯" of the same font on its baseline (0.5 pt), within 0.3 em, becomes "⎯", repeated to a fixed point. | `_shafts` |
| **Twins** | The same character printed again within `DOUBLE` (0.6 pt) of its origin, at a size within `OVERPRINT` (0.15) of its own, is one glyph. At the same size (within 0.01 pt) the first becomes bold. Spaces are never twins. The kept glyph's `last` is the last copy's paint number (what is painted over it is judged against the copy that shows). | `_undouble` |
| **Halos** | A white glyph (exactly 0xFFFFFF) within `HALO` (0.5 em in x, 0.3 em in y) of the same letter (case-blind) at the same size (0.5 pt) in another colour is dropped. | `_halos` |
| **Drawn circled numbers** | One or two digits (upright, black) centred in a ring drawing are one ① to ⑳, placed as sqa-font's. The ring is a closed shape 0.75-1.34 times as wide as tall, `CIRCLED_SIZE` 0.9-1.75 em of the digits; `_ring`'s test is 4+ curves, stroked with no fill or a white fill, or filled with 8+ curves. Nothing else may print inside it. `ring` = the drawing. | `_circled` (needs the drawings: runs after 5.7) |

### 5.6 Glyph names (`names.ts`)

```ts
export interface NameTable {
  byHand(key: bigint): string | null;                  // glyph_keys.json "keys" (step 4 of 5.4)
  lookup(key: bigint, place: PlaceKey): string | null; // an unnamed glyph: by place, by hand, by vote (5.4 step 5)
  stats: { votes: number; keys: number; unresolved: Unresolved[] };
}
export function buildNames(course: Course, summaries: VoteSummary[]): NameTable;
export function voteSummary(raw: RawDoc, fonts: FontInfo[]): VoteSummary;   // memoised per raw hash + code stamp
```

**The vote key** is the outline key, which already includes the advance.

**A document's summary** counts, for every glyph the PDF names (5.4 steps 1-3 give a real name, and the kind has ink),
votes `{key: {char: n}}`, and lists the unnamed glyphs. Ignore and clip text, a call alpha of 0 and a space of glyph id
0 take no part, as in names.py. The course's table merges:
- its papers' and schemes' summaries (no supplementary sheet, as names.py);
- `shared/font_sources/*.pdf`'s summaries (voters only).

**A glyph the PDF names** (`rename`): by place, else by hand when it has ink, else the text layer's name.

**Lookup order** for one it does not name (`lookup`):
1. **By place:** `glyph_keys.json` `positions`, keyed `<course>/<source>:<page>:<x 2dp>:<y 2dp>` (origins as
   PyMuPDF's float arithmetic gives them, rounded as Python rounds).
2. **No ink: a space.** A glyph that prints nothing is a space. names.py did this through a hand-named key, the key of
   the empty outline, which every glyph whose outline it could not read shared.
3. **By hand:** `glyph_keys.json` `keys`.
4. **By vote:** the key's top character, if it has at least `AGREE` (0.8) of the key's votes.
5. **Frozen:** `glyph_keys.json` `frozen`.
6. Otherwise `null`: unresolved, listed for `explain` and for naming by hand.

**The re-keying** (task 1.5) compared this with every name Python gave (`cache/convert/names.json`) over all 16
courses, 7.3 million glyphs:
- all 125 hand-named keys found again where they print (two named a space: the no-ink rule now);
- of Python's 9,894 named glyphs, 9,833 named the same, 61 better (the covers' "ﬁ" of "Qualifications", which Python
  could not read and printed as a space), none otherwise;
- Python's 385 unresolved glyphs: 384 still unresolved (AH Physics 297, N5 GC 86, N5 Physics 1), 1 named;
- 14 glyphs Python left as their text layer read them differ, all better: 12 Cambria Math digits of old AH Mathematics
  2013's scheme coded as spaces (Python saw no ink), and 2 spaces of old AH Mathematics 2012 P that Python named "d"
  from the ink of the fraction drawn over them.

**Out of the run:**
- **the glyph-name list:** mupdf.js exposes no glyph names;
- **installed copies of the original fonts** (reference keys and reference shapes): they move to the naming tool,
  which writes data;
- **the SVG subset attribution;**
- **`names.json`.**

The re-keying (task 1.5) freezes every name those mechanisms gave today, so nothing is lost.

**The naming tool** (`node pipeline/run/cli.ts names --course C`, `tools/names.ts`) is for a new course's unresolved
glyphs:
1. It looks for installed copies of the papers' fonts in the system font folders `tools/fonts.py` searches. The file
   list lives beside the face table in `shared/vocabulary.json` (`references`: family → file names).
2. **Exact match:** each candidate character's glyph (`Font.encodeCharacter`, through the encoding tables for symbol and
   dingbat fonts) is outlined as in 4.4 and keyed; an unresolved key equal to one takes its character. These are
   `names.reference_keys`.
3. **Shape match:** otherwise its outline drawn to a 24 × 24 bitmap is compared with the references'. The match needs
   `SHAPE_MIN` (0.85) overlap, a `SHAPE_LEAD` (0.05) lead, aspect ratios within 1.25 and `PLACE` (0.08 em). Lookalikes
   drawn alike (I, l) are written as a pair for the case reading. This is `names._shape_match`.
4. **Proposals** go into `glyph_keys.json` with a note "proposed by the naming tool from <family>", for review in git.

(The run itself may open installed copies too since the user's revision of 2026-10-23, for outline characters and
faces by look, each checked at start-up; naming stays the tool's.)

**Costs:** a summary is a pass over a document's glyph rows (milliseconds). The table is built once per run per course
before the first question. With `--all-courses` there is one table per course.

### 5.7 Drawings (`paths.ts`)

For each fill or stroke path op (a merged fill+stroke is one), from its raw commands:

1. **PyMuPDF's items.** Walk the commands with the op's ctm, as `jm_lineart_path` and its `Walker` do (PyMuPDF 1.28.2,
   `__init__.py` 23300-23420; read it when implementing):
   - **move:** `last = first = p`; `havemove`; `linecount = 0`;
   - **line:** item `l(last, p)`; `linecount++`. At `linecount == 4` on a stroke, if the 4 lines close on their start,
     they become one `qu` (`jm_checkquad`; corners ul, ur, ll, lr as it orders them);
   - **curve:** item `c(last, p1, p2, p3)`; `linecount = 0`;
   - **close:** if `linecount == 3`, the 3 lines plus the closing one become `re` when axis-aligned (`jm_checkrect`'s
     test and orientation). Otherwise a closing `l(last, first)` if `last ≠ first`. Then `havemove = 0`.

   A path with no items (moves only) is no drawing, and `get_drawings` gave it no paint number: `pagediff` maps
   drawing numbers by those before them. A rectangle is handed on normalised (x0 ≤ x1, y0 ≤ y1), as `get_drawings`'
   `Rect(...).normalize()` did; page.py's kinds were judged on it.
   **The "fs" merge** (moved here from the trace in task 1.3): a stroke whose items equal those of the drawing
   `get_drawings` appended just before it, a fill, joins that fill, which gains the stroke's colour and width
   (`jm_append_merge`: "just before" is the last entry appended, a drawing, clip or group in extended mode; text
   appends nothing, so text between them does not break a merge).
2. **Parts** (`page._parts`):
   - subpaths start where an item does not begin within 0.01 pt of the last end, and at every `re` or `qu`;
   - subpaths whose boxes come within `SPLIT` (10 pt) are grouped by union-find over a uniform grid of 10 pt cells
     (neighbours only, not all pairs);
   - a path of more than `SPLIT_MAX` (400) subpaths stays one part.

   A part's box is the box of all its points, curve control points and `re`/`qu` corners included. This reproduces
   page.py's `(rect ∩ ctrl) ∪ ends`; the proof is in the comments of `_parts`.
3. **Shown:** `_shown(box, items, window)` (5.3). The kept box is `box ∩ window` when they meet.
4. **Paint-outs:** a fill of exactly white without a stroke goes to `paintOuts`; it is a `cover` when it is a
   rectangle (`re` items) painted at full alpha in groups at full alpha.
5. **Kind.** `H` or `V` when every item is a line straight within `STRAIGHT` (0.6 pt) or a box thinner than `RULE`
   (2.5 pt), by the box's longer side; otherwise `SHAPE`. The items are judged rounded to 0.01 pt, as page.py did.
6. **Masks and tiles.** A path op inside a soft mask's definition or a tile's cell is never a drawing; it still counts
   as the "drawing before" for the merge, as in `get_drawings`.
7. **Colour:**
   - `fill` and `stroke` are 0xRRGGBB, with near-black as 0 (Python's "#000000"), or −1 for none;
   - `width` is the stroke width, 0 for fills;
   - `dash` is 1 when the dash array is non-empty.
8. **Sequence and replay:** `seq` is the op's paint number (the fill's for a merged op); `op` (and `op2`, a merged
   stroke's) and each item's `cmd`, the raw command that completed it, say what to replay: a part's subpaths need not
   be adjacent in the path, so a range would not do.

Items are kept in `PathItems` (CSR: `start[n+1]`, `kind[]`, `cmd[]`, `xy[]`: 8 coordinates an item, as Float32Array,
which holds PyMuPDF's C floats exactly).

**Checked** (task 1.6) against Python's page caches, matched by paint number and box: N5 Physics' 137,003 drawings
and N5 GC's 57,181, every one the same in kind, box, colours, width, dashes and items. Higher Physics 2023 P page 38
(171,705 ops, 25,000 drawings) builds in 0.35-0.45 s; an ordinary page in a few milliseconds.

### 5.8 Pictures

One row per image, image mask, shading or tile that prints:
- `box` is `full ∩ window`, and `full` is the whole box (a shading that extends without end: `box`);
- `px` is the pixel size;
- `mask` is 1 for a soft-masked image;
- `kind` is IMAGE, IMAGE_MASK or SHADE.

Python's `get_image_info` listed shadings as images with whole-point boxes; their boxes are now exact. Tiles are new
claimable items (an accepted difference). Task 1.6 paired pictures with Python's by overlap: N5 Physics 988 images the
same, 677 shadings whole-point, 258 within 0.5 pt, 459 cut otherwise, 24 new, 27 Python's alone; N5 GC 306, 81, 0, 10,
18 and 14. The cuts are 5.3's case: Python's guesses against the exact clip (its scheme covers' logo was cut to 28 pt by
the next text's clip; it is 103 pt), judged on contact sheets in task 1.9.

### 5.9 Faces by look (`faces.ts`)

- **Which fonts.** For each font object of family `mathtype` or `other` that prints at least one letter or digit, its
  face is decided once per document.
- **References.** The reference characters are drawn from installed Times New Roman (serif) and Trebuchet MS (sans),
  each regular and italic, the faces the papers print (the user's revision of 2026-10-23: the run may open installed
  copies, each checked at start-up by `core/fonts.ts`). The design first used sqa-font and sqa-serif, the site's
  traced fonts, to keep the run independent of a machine's fonts; the start-up check keeps that guarantee now.
- **Comparison.** For each of up to 12 distinct letters and digits the font prints (by name), a bitmap drawn from its
  outline at 64 px an em is compared with each reference's bitmap of the same character:
  - each is cropped to its ink;
  - they are centred on each other at the same em size;
  - the score is shared ink over all ink (`faces._overlap`), the better of upright and italic.
- **Decision.** The face is the higher mean if the two means are `CLEAR` (0.04) apart, else `null`.
- **The formula face** (`formulaFace(glyphIds)`, used by stage 3) is the majority over its glyphs:
  - known families vote by their table face;
  - `mathtype` and `other` vote by their measured face;
  - families with no letters don't vote;
  - a strict majority wins, else `null`.

  This is today's `formula_face`, but with no page render and no per-formula look: about 50 ms a formula today
  against nothing per formula now.

### 5.10 Replay (`replay.ts`)

```ts
export interface Selection {
  ops: Uint8Array;                         // per op: 0 skip, 1 whole, 2 partial
  glyphs?: Uint8Array;                     // per raw glyph row of the page (a partial text op's)
  cmds?: Uint8Array;                       // per raw path command of the page (a partial path op's: a drawing's items
}                                          // name the commands that made them)
export interface ReplayHooks { image?: (img: mupdf.Image) => mupdf.Image; textColour?: [mupdf.ColorSpace, number[]] }
export function replay(doc: OpenDoc, page: number, sel: Selection, target: mupdf.Device, ctm?: Matrix, hooks?: ReplayHooks): void;
export function replayMany(doc: OpenDoc, page: number, jobs: { sel: Selection; target: mupdf.Device; ctm?: Matrix; hooks?: ReplayHooks }[]): void;
```

- **The filter device.** It counts callbacks exactly as the trace device did. For each op:
  - **clips, groups, masks and tiles** are always forwarded, so the target's state stays balanced (the spike showed
    MuPDF's SVG writer opens a clip or group only around content drawn inside it);
  - **tiles** go to the target with a tile id of 0, and the filter returns 0 itself, so the cell's content is always
    sent and the numbering stays the trace's (checked on three pages with tiles: rasters identical);
  - **paint ops** are forwarded when `ops[i] = 1`;
  - **a partial text op** is rebuilt as a new `Text` with only the chosen glyphs (`showGlyph(font, trm, gid, ucs)` in
    walk order) and forwarded with the op's colour and alpha;
  - **a partial path op** is rebuilt as a new `Path` with only the chosen commands; a chosen command after one left
    out starts with a move to where that one ended.
- **Hooks.** `replay` takes optional hooks, so a writer can change what it forwards without a second device:
  - `image(img) => img2` replaces an image as it is forwarded. Figure files use it to turn CMYK pictures into RGB JPEGs,
    once per document image (`stage2-output.md` 5.1);
  - `colour` forwards text black for the comparison's planes.
- **Several targets in one pass.** `replayMany(doc, page, [{sel, target, hooks}])` dispatches each op to every target
  whose selection holds it. A page with five figures is run once.
- **The guard.** Before forwarding, the op's kind is checked against the raw op table. A mismatch throws
  `PipelineError("REPLAY_DRIFT")`, which means the raw trace is stale.
- **Open documents.** `OpenDoc` is an open document and its loaded pages, opened lazily by the worker and kept in its
  LRU with the `DocModel`. Replay runs a page directly (`page.run`), so its numbering is the trace's by construction.
  If replay's speed matters (measured in task 1.10), a page's display list can be cached instead, with an op map from
  aligning its run against the raw ops (a list drops only ops with empty bounds and the clips left empty by them).

### 5.11 Outline characters (the trial, `outlines.ts`)

Agreed in section 14.3 of the plan; judged on the 34 "outline character" formulas of Python's last run:

| Course | Formulas | Where |
|---|---|---|
| AH Mathematics | 21 | 2019 P1: Q1, Q2, Q8, Q9, Q10, Q11, Q13, Q17 |
| AH Chemistry | 6 | 2016 P2 Q7, 2019 P2 Q1, revised 2014 P2 Q3 and Q11 |
| N5 Chemistry | 4 | 2019 P1 Q10 |
| AH Physics | 1 | old 2009 Q1 (scheme) |
| Higher Physics | 1 | revised 2013 P1 Q24 (scheme) |
| N5 Physics | 1 | 2023 P2 Q6 (scheme) |

AH Mathematics 2018-2019's display formulas, today pictures, are judged too.

1. **Candidates.** Shapes that could be characters (`maths.glyphlike`: a filled shape, no stroke, at most 1.4 em
   either way, at least 3 items, not all `re`), clustered as `maths._outlined` does: within 0.5 em of each other, beside
   a word of text within 1.5 em on its line, of one colour, with at least 10 items a shape on average and a curve among
   them.
2. **The em.** The line's text size. With no text beside it, the size that makes the cluster's tallest shape a
   cap-height of 0.7 em.
3. **Shapes.** Each candidate is split into connected subpaths (a shape holding two characters splits). Each
   character-sized group is drawn at 64 px an em through a draw device (`replay` with that one path), cropped to its
   ink and reduced to a 24 × 24 bitmap with its aspect ratio (`names._shape`).
4. **References,** in order:
   - the same document's printed glyphs (bitmaps from their outlines, with their names);
   - then the project's own fonts, sqa-serif, sqa-font and sqa-code, regular and italic (they carry the papers'
     symbols);
   - then MathJax's Termes font, for maths italics.

   Each reference is drawn the same way.

   **Installed copies of the originals** (Times New Roman, Symbol, MT Extra) are references too: the user allowed the
   run to open them on 2026-10-23, each one checked at start-up (`core/fonts.ts`). The trial below ran before that,
   against the document's glyphs and the project's fonts only; stage 3 retries it against the installed fonts
   (`stage3-formulas.md` 12).
5. **Match.**
   - the best overlap must be at least `SHAPE_MIN` (0.85) and lead the next character by `SHAPE_LEAD` (0.05);
   - aspect ratios must be within 1.25 of each other;
   - bottom and height must be within `PLACE` (0.08 em) of the reference's, once the baseline is known;
   - lookalikes (l, I, 1; O, 0, o; x, ×) are settled by size, baseline and neighbours (digits beside digits).
6. **Output.** A match becomes a glyph row: the character, a family from its reference (serif, sans or symbol), size
   the em, baseline the line's, `outline` the drawing. The drawing gets `outlineOf[]` so claims take both together.
   Shapes left unmatched stay drawings.

**Exit of the trial:** a contact sheet of every matched character, drawn over the printed one, and the count of the 34
formulas whose characters all match. The trial is kept if it reads them without a wrong character on the sheet;
otherwise it is dropped and the 34 stay as they are, reported. Only the characters found are stored, with the keys
that find them again.

### 5.12 Characters printed as bitmaps (`outlines.ts` `readPicture`)

AH Mathematics' schemes print many formulas as pictures: Word kept MathType's preview bitmap instead of the equation
(207 small pictures in 66 questions; 2023's schemes most, 97, down to whole answers such as "y = 2e⁵ˣ − 3e²ˣ" and the
mark bullets "●²"; 2019's "…", ℕ and ℤ). Kept as pictures they never flow with the re-set text around them: most of the
course's formula–figure overlaps after re-setting were these. They are read as the outline characters are, and go
through the same review (the Outlines tab), each picture a cluster of its own.

1. **Candidates.** Pictures no taller than 3 em and no wider than 16 em of the page's text size, none within 0.5 pt of
   another (a tile of a larger picture: a photograph cut in strips, a dashed line drawn a dash a picture, which N5
   Chemistry's and AH Physics' papers have by the hundred) (`smallPictures`).
2. **Ink.** The picture's op replayed alone (its clips and masks with it: the 2023 bitmaps are a 2 × 2 colour image
   through a soft mask) at 128 px an em, darker than mid grey; its 8-connected blobs, specks of under 6 px left out. A
   blob taller than 1.5 em, or wider than that and no bar, makes it no characters; so does ink under half an em wide
   and a third tall (a speck).
3. **Characters.** Blobs one over another joined as readCluster joins contours (an i's dot, a colon); bars (thin, 2.5
   times as long as thick) only with each other (=, ≡). A bar with ink over and under it, or longer than a minus (0.65
   em), is a rule (`RULE` "─"): no character but its formula's fraction bar (step 8); one with a dot centred over and
   under it is ÷; else it joins the one shape right over or under it about as wide (≤, ≥, ±). Three round solid dots
   in a row, alike and evenly apart, are one character, "…" (judged by their own size: a picture of the three alone
   says no em).
4. **Size and baseline.** A bitmap is often scaled past the text beside it (2023's by 1.2–1.5), so the line's em and
   baseline are only the first guess: each shape that matches a reference at 0.9 or better, the reference 0.3 em tall or
   more, proposes the em and baseline that would place it; the proposal under which the shapes' placed matches sum
   highest wins, if it beats the line's by 0.2 a shape (`fitScale`; within 0.6–2.5 times the page's text size).
5. **Match** as 5.11, with one addition for both: shapes alike within a cell (8 and B, × and x at 24 px) are told
   apart by their cell-for-cell overlap when one leads by 0.05. An unread shape's hint is now its nearest character
   (it was the runner-up). Sizes: a shape within a quarter of the cluster's em is at it (and on its baseline within
   0.15 em); a sign or a stop takes the size and baseline of the nearest letter or digit at its height.
6. **Listed** for review when it is characters: not bars alone, not a lone shape with no text on its line (a diagram's
   circle), and half its shapes read or more (less is no text, or too little read to help).
7. **Accepted unreviewed** (the user, 2026-10-24): `tools/acceptpictures.ts COURSE` accepts the pictures read whole as
   read, marked `auto`, where nothing is accepted or rejected yet, but a lone circle (O, o, 0, °: most often a
   diagram's ball); the Outlines tab shows them dashed and alone when asked for, each confirmed by accepting it again.
   Run for AH Mathematics only (191 of its 262): elsewhere the pictures read whole are mostly no text (AH Physics'
   rows of "• •" are a spring's coils, its "O"s balls in diagrams) or misread (Ω as "O -", N5 Physics 2014's
   low-resolution "5·0" as "5-0"), left for review.
8. **Output.** Accepted, the characters are glyphs on the picture (`Glyphs.pics`): a glyph's claim takes its picture,
   the figures step leaves it, and the look check draws the picture cut to the formula's own glyphs and bars. Accepted
   rules are the page's `rulesRead`, each a bar for the formula whose glyphs came from its picture (`maths/rules.ts`).

**Measured** (AH Mathematics, 2026-10-24, a test copy of the accepted readings on the run machine with every picture
read whole accepted as read): 207 of the 326 picture clusters read whole; in the 66 questions with pictures, the
questions failing the re-set check went from 28 to 9 (its findings from 47 to 12) while the maths check's findings went
from 170 to 193 with some 200 formulas more to check (left: ℕ, ℤ and "…" placed by Word apart from MathJax's
spacing). Nothing changes until the user accepts a reading.

## 6. Interfaces

- **Reads:**
  - `Course` (paths, `code_faces`);
  - `shared/vocabulary.json` (`faces`);
  - `shared/glyph_keys.json`, `shared/chars.json`, `site/fonts/metrics.json`;
  - sqa-font and sqa-serif (faces by look, outlines).
- **Provides:**
  - `loadDoc` and `DocModel`;
  - `PageModel` (glyphs, drawings, pictures, paint-outs), whose `rows()`, `space()` and `rules()` come from
    `stage1-text.md`;
  - `replay` and `formulaFace`;
  - `NameTable` stats for `explain glyphs`.
- **The worker LRU** (`run-and-tools.md`) holds `DocModel`s and `OpenDoc`s, about 30 documents a worker.

## 7. Tests (`pipeline/test/pdf/`, seconds, no Python caches)

| Test | What it asserts |
|---|---|
| `trace.test.ts` | On N5 Physics 2023 P page 3: glyph and op counts are stable; seq numbers rise and skip only on clips; every wrapper is released (a run under `--expose-gc` with a forced GC after the document is destroyed does not crash). |
| `raw.test.ts` | Encode, decode and re-encode give identical bytes; a decoded document equals the original field by field. |
| `colour.test.ts` | DeviceRGB passes through; DeviceGray 0.5 is #7f807f and CMYK (0, 0, 0, 1) #231f20, as PyMuPDF's conversion gives; near-black settles to 0; the memo converts each colour once. |
| `glyphkeys.test.ts` | Subsets of the house sans in one document give one outline key for "a"; a space has no ink; "g"'s ink reaches below the baseline; the tight box of a curve is its extremes, not its control points. |
| `geometry.test.ts` | PyMuPDF's box for an upright, a turned (90°), a mirrored and a flipped glyph, against values captured from PyMuPDF 1.28.2 by hand. |
| `paths.test.ts` | Synthetic command lists: a closed axis-aligned 4-line path is one `re`, a stroked closed quadrilateral one `qu`, a fill then stroke one merged drawing, two subpaths 12 pt apart two parts, 401 subpaths one part; `_shown`'s along-a-line case. |
| `readings.test.ts` | Synthetic glyph rows for each reading of 5.5, one case each, including the battery sign (flipped) and the twins at two sizes (Higher GC 2024 Q2's ⑥ read "66"). |
| `symbols.test.ts` | The symbol face's private-use and Latin readings ("q" → θ; "ê" → ⎢), the maths-extra table, an unknown dingbat code unnamed, blank codes. |
| `names.test.ts` | Lookup order: place over hand over vote; the 0.8 agreement; a hand-named key overriding a text-layer name only with ink. |
| `chars.test.ts` | Python's answers for "²", "①", U+FEFF, U+001C, "ﬁ", "𝑚" against the table. |
| `replay.test.ts` | Replaying every op of a page into a raster equals the page's own raster; replaying no op gives a blank page; a partial text op draws only its chosen glyphs. |

## 8. Validation against Python's last run

`pipeline/tools/pagediff.ts <course> [sources…]` (gone 2026-10-23, stage 1 accepted; git history) compared every page of every source with
`courses/<course>/cache/convert/pages/<source>/<page>.pkl.gz`. Those are plain pickles; a 30-line Python helper,
`tools/pages_json.py`, streamed them as JSON lines, so the TypeScript never parsed pickles.

**Matching:**
- **Glyphs:** by (character, x, y) within 0.02 pt; leftovers by (x, y) alone.
- **Drawings:** by (seq, box) within 0.02 pt.
- **Pictures:** by box.

**Reported per field:**
- glyphs: `c`, `f` (by family), `sz`, `b`, `i`, `col`, `dir`, `bb`, `sq`, `px`/`py`, `ring`;
- drawings: `k`, `r`, `fill`, `stroke`, `w`, `items` (point by point), `dash`;
- pictures: `r`, `mask`;
- the page's `w` and `h`.

**The classes found** (task 1.8, every course; each class's counts per course in `pipeline/accepted.json`, where
`pagediff` checks them: a difference no class explains, or a class grown by 10%, fails):
1. **Boxes from ink** (`ink-boxes`, 1,816; `flipped-by-ink`, 10): glyphs whose ink runs a third past their one-em box
   take the ink's height, mostly MathType's vertically stretched brackets in the Symbol face (AH Mathematics 1,078,
   AH Physics 432, Higher Physics 236). The design's estimate of 300 counted unstretched matrices only. The battery
   signs, set upright from exact ink, lie within 0.5 pt of Python's 8 px/pt renders.
2. **Mask definitions** (`mask-definitions`, 2,571): drawings inside a soft mask's definition, which Python listed
   (Higher Physics 2023 P page 39, Higher GC 2024 P).
3. **Shadings and tiles** (`shading-boxes`, 3,526; `tiles`, 68): shadings with exact boxes where Python's
   `get_image_info` had whole points; tiles as new pictures; pattern cells no longer drawings.
4. **Picture boxes** (`picture-clips`, 4,537) cut exactly by the clip in force, where `SHOWN`/`OWN` guessed; off-page
   and empty pictures left out. Judged on the three cases of 5.3 in task 1.9.
5. **Drawing windows** (`drawing-windows`, 2): boxes cut by windows from exact clip bounds.
6. **Names** (`names-improved`, 76): the covers' "ﬁ", old AH Mathematics 2013's scheme digits, two spaces of old 2012
   P, one glyph without ink now a space.
7. **Text-layer drops** (`text-layer-drops`, 1): a zero-width glyph ending its structured-text line, which PyMuPDF's
   `rawdict` drops as an empty last span (so page.py never saw it printed), kept: AH Physics old 2011 MS's "⇒" in
   "±1 digit ⇒ ± 0·0001N".

Fixed on the way (task 1.8): the fill-and-stroke merge compares rectangles as PyMuPDF's C layer makes them, before
`normalize()` (a stroke drawn from the other corner does not merge: AH Physics old 2011 P page 11).

**Exit:** every PDF compared. Every difference is in an accepted class or fixed. Glyph characters agree for all glyphs
but the accepted ones.

## 9. Tasks

Each is one commit and is done when its tests pass and its check holds.

| # | Task | Files | Depends | Check |
|---|---|---|---|---|
| 1.1 | Character classes: generator, table, module | `tools/gen_chars.py`, `shared/chars.json`, `core/chars.ts` | — | `chars.test.ts`; every code point of the papers' text classifies as Python does (a script over the census's characters). |
| 1.2 | mupdf helpers, colour conversion, outline keys and ink boxes | `pdf/mupdf.ts`, `colour.ts`, `glyphkeys.ts` | 1.1 | tests; colours identical to Python on the three documents of 2.3; AH Mathematics 2017 P's 860 glyphs outlined in under 0.5 s. Done: 91,450 of 91,450 colours; 208 ms. |
| 1.3 | The trace device and `traceDoc` | `pdf/trace.ts` | 1.2 | `trace.test.ts`; the census numbers of 2.1 reproduced for 10 PDFs; Higher Physics 2023 P traced in under 5 s. Done: 4 of 10 the same, the rest only gaining ops a display list culls; 2.1 s; every course's 476 PDFs in 110 s on one core, none failing. |
| 1.4 | Raw encoding and the cache | `pdf/raw.ts` | 1.3 | `raw.test.ts`; every PDF of N5 Physics traced and cached; sizes recorded. Done: 12.0 MB for 24 PDFs, read back in 0.2 s. |
| 1.5 | Faces, symbols, names; the face table; re-keying | `pdf/faces.ts`, `symbols.ts`, `names.ts`, `shared/vocabulary.json` (`faces`), `tools/rekey.ts`, `shared/glyph_keys.json` | 1.4 | tests; the 125 hand-named keys found again (via `cache/oracle/glyph_keys.json`); frozen names written; unresolved count per course ≤ Python's. Done (5.6's figures); faces by look (5.9) come with their first user, stage 3's task 8.7. |
| 1.6 | Paths, drawings, pictures, paint-outs | `pdf/paths.ts` | 1.4 | `paths.test.ts`; drawings of N5 Physics and N5 GC match Python's (classes 2-5 only). Done: all 194,184 the same in every field; pictures in classes 3-4 (5.8). |
| 1.7 | Characters and the readings; `DocModel`, `PageModel`, `loadDoc` | `pdf/read.ts`, `page.ts` | 1.5, 1.6 | `readings.test.ts`; `pagediff` clean (accepted classes) on N5 Physics, N5 Chemistry, AH Chemistry. Done (with 1.8's tools): N5 Physics' 846 pages differ in 36 glyph boxes, AH Chemistry's 1,094 in 24, all tall brackets (class 1); N5 Chemistry's 705 in none; drawings in none; pictures in classes 3-4. |
| 1.8 | `pagediff` over every course | `tools/pagediff.ts`, `tools/pages_json.py` (written in 1.7) | 1.7 | every course compared; classes recorded in `accepted.json`. Done: 11,365 pages, every difference in one of 8 classes (section 8). |
| 1.9 | Picture clips checked on the three cases of 5.3 | — | 1.8 | contact sheets of AH 2023 P1 Q2, Higher GC 2024 Q2 and AH Mathematics 2019 MS pictures, judged by eye. Done: the microwave and the tonearm's photographs cut as Python cut them; AH Mathematics 2019 MS's blackboard-bold letters (MathType's masked images) cut to the letter, where Python's boxes ran on over the following words. |
| 1.10 | Replay | `pdf/replay.ts` | 1.4 | `replay.test.ts`; Higher 2023 P2 Q9's page replayed whole equals its raster. Done: every page of Higher Physics 2023 P, the tiled pages and AH GC 2025's mirrored supplement replay to MuPDF's own raster exactly; the heaviest page in 1.7 s, ordinary ones in 15-40 ms. |
| 1.11 | The outline trial | `pdf/outlines.ts` | 1.7, 1.10 | the contact sheet and count of 5.11; keep or drop, recorded. Done, dropped: on AH Mathematics 2019 P1, 26 clusters found, none read whole, 6 of 81 characters matched (all right: 2, 0, a comma, π). The references the font rule allows (the document's own glyphs, the project's traced fonts) do not match MathType's Times outlines closely enough: the letters score 0.72-0.84 against SHAPE_MIN 0.85, and a lower bar would admit wrong characters. The 34 formulas stay as they are (stage 3's model and originals); the trial's code is in git history (commit after this task's). |
| 1.12 | The naming tool | `tools/names.ts`, `shared/vocabulary.json` (`references`) | 1.5 | Run on a course with its frozen names removed: it proposes the same characters for at least 95% of them; every proposal on a contact sheet. Done, short of the check, which assumed installed copies of the papers' fonts: the font rule (no installed copies of the original fonts) leaves the corpus's own named outlines (9,322 with the project's fonts) as references. On AH Mathematics' 63 frozen glyphs it proposes 16, all the right shape on the sheet: 9 the frozen character, 5 its plain form (3 for the bold maths 𝟑, an en dash for a minus), 2 a bar the frozen names call ÷ (the glyph prints a bar). The other 47 have no reference shape: symbol and maths subsets no paper names. For the user: the 95% needs the installed originals, or the frozen names stay data as they are. |

## 10. Risks

- **Op numbering drift.** If mupdf ever ran a page differently from the trace (another version), replay would draw
  the wrong ops. The raw key includes the mupdf version, and replay checks op kinds (5.10).
- **A mupdf upgrade** can change outline keys (MuPDF's outline export) and colours. mupdf stays pinned. An upgrade is a
  task of its own: the keys re-mapped by the glyphs' places, and the page models compared with the previous
  version's (the stage 1 tools for it are in git history).
- **Structured-text origins.** Visibility and tabs depend on structured text reporting the same origins as the
  device. Both are direct runs of the same page; the 0.1 pt grid with one cell of slack is Python's own.
- **Votes per course.** A glyph named by votes in one course is not named in another. The frozen names and the shared
  voters cover today's cases.
- **Memory.** Tracing Higher Physics 2023 P peaks at about 230 MB resident (task 1.3); its trace's arrays are 21 MB
  before compression, the largest of any PDF (the next is 6 MB). A worker's documents are measured with the pool
  (task 4.3).

## 11. Changes to the architecture

The fields of section 4.2 (`outline`, `op`, `paintOuts`, `pictures.kind`), now in `architecture.md`'s `PageModel`.
