<!-- Appendix to docs/typescript_rewrite.md. -->
> **Analysis for the TypeScript rewrite, 2026-10-22** (drawings.py, originals.py, checks.py, export.py, review.py). The Python code as it stood that day (commit af809e735 and the working tree then), read line by line; line numbers drift as the code changes, and the scratch scripts it names were not kept. The plan that draws on it: `docs/typescript_rewrite.md`.

# Group F report: drawings.py, originals.py, checks.py, export.py, review.py

I read all five modules in full (drawings 459, originals 574, checks 634, export 211, review 324 lines; 2,202 in all), plus README, docs/converter.md and docs/data_format.md, and the caller and callee code needed to judge them. I ran no converter code and changed nothing in the repo.

To answer the feasibility question with evidence rather than opinion, I installed `mupdf@1.28.1` (npm) **into my scratch folder only** and ran spikes on the real PDFs. Old and new outputs were compared by rasterising both with PyMuPDF, from standalone scripts that import only `pymupdf`. Everything is in `scratch/` (`mupdfjs/spike1-6.mjs`, `compare.py`, `compare2.py`, `time_current.py`, `features.py`). PyMuPDF here binds MuPDF 1.28.2, so both sides use the same engine generation.

## Headline findings

1. **A figure's SVG can be written straight from the page's own paint operations, filtered by the claims, with no redaction.** The design records each page once through a JS `mupdf.Device` over `page.toDisplayList()`, keeping the native Path, Text, Image and Shade objects (they stay valid after the run: 0 broken among 107k kept paths). It then replays only the figure's ops into MuPDF's own SVG writer (`new DocumentWriter(buf, "svg", "text=path")`), opening clips, groups and masks only when something inside them is drawn.
   - **Fidelity:** on 160 real figures (N5 GC, Higher GC, AH GC, N5 D&M), 151 rasterise identically to today's files (0 differing pixels at 2 px/pt). The other 9 are all explained:
     - drawn-text glyphs, which the spike left out and the design forwards;
     - two soft-masked CMYK pictures my shortcut re-encoded as PNG;
     - a picture's resampling phase moved by a transform difference of 2e-5.
   - **Speed:** line-art figures replay in a **median of 0.1-0.4 ms** (max about 100 ms). Today's path spends **120-280 ms per figure in MuPDF calls alone**, plus a **40 s** text-free layer on the heavy page. Figures holding pictures take a median of 130-190 ms, almost all of it encoding the pictures, which today's path also pays.
2. **The converter's current drawing records are not enough to write SVG, but the op stream is.** PyMuPDF's `get_drawings` does not report shadings, clip paths (only windows), soft masks, blend modes, group alpha, tiling patterns, caps/joins/dash arrays or image transforms. My object scan of every course's papers and schemes found:
   - shadings almost everywhere (AH Physics 1,027 objects);
   - tiling patterns, ExtGState soft masks and five blend modes (Multiply, Screen, SoftLight, ColorDodge, Lighten);
   - 923 CMYK JPEGs;
   - **no Type 3 fonts anywhere.**

   MuPDF's SVG writer already handles all of these, so the design keeps MuPDF for interpretation, output encoding and rasterising, and drops it for selection. **Redaction is used nowhere, and nothing parses MuPDF's SVG back.**
3. **Originals (AH Mathematics) work the same way.** Glyphs are chosen one by one by rebuilding a `Text` with `showGlyph`; 38 of 40 frames match pixel for pixel even with my rough region-rectangle selection, at **about 10 ms a frame**.
   - originals.py's whole match-it-back machinery goes away: whole-page `get_svg_image`, ElementTree parse, matching elements to records by origin or box within tolerances, and re-serialising.
   - MuPDF's output is 2.2× larger raw, but **a 15-line number-rounding pass reaches compressed-size parity: 116 KB vs 114 KB brotli** for those 40 frames.
   - Today the originals store is stamped by a **42-file import closure** (`store.module_stamp`; it includes checks, compare and review), so nearly any edit empties it. That is why AH Mathematics' "structure" stage costs a median 0.6 s per question (222 s in the last run).
4. **With an explicit claim pass** (every page item owned once, with a reason), these become lookups or disappear:
   - coverage's region re-derivation;
   - assembly's `_drawn` record and the structure check of it;
   - the whole drawing-file check (`lost`, `kept`, `same`, `pictures`, `text`, `glyphs`, `cmyk`);
   - the originals check (except one data issue that moves to the page reader);
   - `_unread` and "maths left as text".

   Coverage would also become *stronger*: today it only checks index regions (checks.py:69-87), never that an exported object holds each item.
5. **Duplicated with the comparison (group G):**
   - the maths check's look and `compare.formulas_look` run the same `look.compare_formula` on the same printed ink, with two different rasterisers;
   - figures get three overlapping verdicts: the file check, `compare_piece`'s figure clause and `look.pictures`;
   - the layout check overlaps the word comparison (review.py already arbitrates which one counts);
   - the re-set overlap check partly overlaps `look.collisions`.
6. **Smaller waste found along the way:**
   - `_rgb_pictures` re-decodes and re-encodes **every CMYK picture on the page for every figure on it**: 2.7-8.4 s of 4.9-11.2 s per 40 figures.
   - `export.digest` re-reads and hashes each question's JSON and all its drawing files **six times per question per comparison run**.
   - The maths "check" writes `sy` repairs that assembly reads later, a hidden ordering dependency documented in repair.py.
   - `formula_run` (choice plus spacing fit) is computed twice per formula.
   - `text_overrides.json`, with its `fixed()`/`_grow()` machinery (~45 lines), serves exactly **one** entry (Higher Physics 2019 Q3's scheme).

### Spike numbers (what was measured, where)

| Measurement | Result |
|---|---|
| Heavy page (Higher Physics 2023 paper p38: 171,705 ops) | display list 1.0-1.2 s; recorded with bounds and objects kept 1.0-1.1 s; vending-machine figure (124,405 ops) by replay 1.1 s, 31 MB SVG (so it stays PNG); text-free layer 0.7 s filter + 1.1 s draw (today: 40 s redaction + draw) |
| Ordinary pages, warm | JS filter 1-3 ms (5-10 µs/op; first page about 50 µs/op plus 100-200 ms font/image warm-up); filtered page drawn natively at 3x in 25-36 ms. Today's redaction is about 34 ms per ordinary page, so layers gain mainly by dropping the 40 s outlier and the stores |
| Today's figure path (MuPDF calls only, `time_current.py`) | 121 / 273 / 280 / 232 ms per figure (N5 GC / H GC / AH GC / N5 D&M); `_rgb_pictures` alone 2.7 / 7.7 / 8.4 / 5.2 s per 40 figures |
| Replay (`spike4.mjs`, CMYK converted once per picture) | line art median 0.4 / 0.4 / 0.2 / 0.1 ms; with pictures median 173 / 132 / 189 / 142 ms; files 1.6 / 4.2 / 3.9 / 2.6 MB vs 2.0 / 3.5 / 4.4 / 2.7 MB now (clip groups only around drawn content: one file went from 145 clipPaths to 1) |
| Originals (`spike5.mjs`, 40 AH Maths frames) | 10.3 ms each; raw 2,089 KB vs 940 KB; brotli 186 KB, 116 KB after rounding, vs 114 KB |
| Dataset scale | 13,098 figure files, 480 MB of SVG; about 2,209 embed pictures; 6 are PNG; 1,696 original files, 45 MB |

## 1. drawings.py (459 lines)

### Role
- **Called by:**
  - `figure_file(o)` (drawings.py:98-104): from `export.figures_out` (export.py:102) and `checks.structure` (checks.py:548), so the same file is fetched twice per question;
  - `layer()` (drawings.py:72-92): from `look.Originals.page` (look.py:60-65) and `faces._text_list` (faces.py:135-138);
  - `PAD` (drawings.py:31): from figures.py:15 and assemble.py:180;
  - `RASTER_AT` (drawings.py:32): from assemble.py:446;
  - `_subpaths_of` and `_bounds`: from originals.py:27.
- **Calls:** `page.pages`, `page.drawings` (as `shapes`), `page._parts`, `store.Store` and `code_stamp`, `furniture` (lazily, drawings.py:210), PyMuPDF, numpy.
- **Input:**
  - a figure group with `_src {doc, page}`;
  - `_box`, the page box of its drawings;
  - `_draw`, indices of the page's drawings;
  - `_others`, the boxes of other objects' drawings in its box (assemble.py:444-445: every region drawing not its own and not a table or scheme rule);
  - `_glyphs`, the boxes of "drawn text";
  - the extension of `children[0].src`, which picks svg or png (decided at assembly, assemble.py:446).
- **Output:** `(svg text | png bytes, check)`, where check is `{ok, drawings:[before, after], pictures:[before, after], text, glyphs?:[asked, drawn], cmyk?, lost?, kept?, raster?}` (drawings.py:434-436, 249-250). `layer()` returns a one-page PDF's bytes.
- **Pipeline, `svg()`** (drawings.py:395-437):
  1. the text-free page from the `textless` store (whole-page redaction);
  2. `_rgb_pictures`, re-encoding the page's CMYK images;
  3. redaction of the four rectangles round the box (`REMOVE_IF_COVERED`);
  4. redaction of pictures wholly outside;
  5. a recount of pictures (`get_image_info` ×3) and drawings (`shapes(pg)` = a full `get_drawings(extended=True)`);
  6. a whole-page `rawdict` to count leftover text;
  7. drawn-text glyphs stamped on through SVG→PDF→`show_pdf_page`;
  8. cropbox, `get_svg_image`;
  9. `_unpaint`, a regex tokenizer over every `<path>` that regroups subpaths with `page._parts` and drops parts whose box matches an "other" within 0.1 pt;
  10. a CMYK sniff over the base64 JPEGs.
- **`png()`** (drawings.py:237-250): redacts the others (`_without`), re-extracts drawings, renders at 4 px/pt.

### Speed
- **Per figure on a store miss:** about six whole-page MuPDF passes plus Python SVG re-parsing. Measured: 120-280 ms per figure in MuPDF calls alone (above).
  - The biggest item is redundant: `_rgb_pictures` (drawings.py:377-392) re-encodes every CMYK picture of the page per figure.
  - Next: the whole-page `rawdict` (drawings.py:426-427), which only guards a redaction that already removed all text, and `get_svg_image`.
- **Per page:** the `textless` layer, 40 s for the heavy page. Drawn text adds per-span or per-character redactions ("seconds a page", drawings.py:176-196) and another text-as-path SVG plus regex (drawings.py:213-216).
- **Caches:**
  - `_PAGES` (one page, drawings.py:52-62);
  - the `figures` SQLite store, stamped by drawings.py and page.py source plus PyMuPDF's version (drawings.py:110-112), so *every page.py change flushes every figure*;
  - the `textless` and `textonly` stores (AH Maths alone: 81 MB + 85 MB of PDFs);
  - an `lru_cache(4)` on `_page_glyphs`.
- **Still needed at 10× speed?**
  - Layer stores: no (25-40 ms a page by filtered draw, 2 s worst).
  - Line-art figure store: no (sub-millisecond).
  - Picture figures: worth a small content-addressed store keyed by (PDF content hash, page, selection digest, writer version), **not** by converter code.
- **TS changes:** record ops once per page into struct-of-arrays (`kind: Uint8Array`, `box: Float64Array(4n)`, `parent: Int32Array` for the enclosing clip/group/mask/tile, `close: Int32Array` for matching pops, plus a JS array of native objects and call arguments). A figure is a selection (op indices; per-op glyph-index and subpath subsets). Replay scans the typed array and crosses into WASM only for selected ops. Convert CMYK once per document.

### Question-tuned rules
| file:line | What | Question(s) | Commit | Verdict |
|---|---|---|---|---|
| drawings.py:32-34, assemble.py:446 | `RASTER_AT = 5000` drawings → PNG | Higher Physics 2023 P2 Q9 (74,000 strokes, 30 MB SVG) | d84794673 | **GENERALISE:** write the SVG; if it exceeds a byte limit (e.g. 2 MB), rasterise. The real concern is payload, not drawing count; the decision moves from assembly into the writer |
| drawings.py:35 | `OTHER_PAD = 0.75` round others' lines (PNG redaction) | 2007 scheme verdicts | a9cb05355 | **DROP** (identity selection) |
| drawings.py:36 | `SAME_BOX = 0.1` box match in `_unpaint` | old AH Mathematics' hairline radicals (filled + mitred stroke) | 516c8581d | **DROP** |
| drawings.py:37-38 | `HELD = 1.0` glyph box slack | Higher Computing Science 2019 Q9's 2 pt card | e2882efe8 | **DROP** |
| drawings.py:140, 143-153 | `SAME = 0.05` + `_distinct` (redaction rewrites 242.025→242.02496) | none named | 1d09d23df | **DROP** (no before/after recount) |
| drawings.py:41-49 | `_inside`: grown 0.5 pt, or half its area | check accounting | de6f5c7e2 | **DROP** |
| drawings.py:188-190 | span band "unless it runs through one" | Higher (CS) 2019 Q9 | e2882efe8 | **DROP** |
| drawings.py:206-216 | keep only glyph outlines from the glyph page's SVG | AH Computing Science 2022 Q11 (tablet glare drawn twice) | e2882efe8 | **DROP** (replay forwards only the glyphs) |
| drawings.py:229-234 | U+FFFD glyphs count as drawn | N5 GC 2023 Q1 compass, 2023 Q2 mock page | c8e944e40 | **DROP** (the recording device sees every glyph, icon fonts included) |
| drawings.py:410-412 | a picture reaching past the box stays | AH Maths 2016 scheme Q10's ℕ | 516c8581d | **DROP** (a claimed picture is emitted whole; the viewBox crops) |
| drawings.py:416-419 | an outside picture overlapping an inside one stays | N5 2024 P2 Q14 | 516c8581d | **DROP** |
| drawings.py:377-392, 374 | CMYK → RGB JPEG at q90 | GC/D&M photographs | c8e944e40 | **KEEP** (general browser fact), done once per document |
| assemble.py:444 (`i not in rules`) | table rules left in the figure file | none named | | **DROP** (claimed by the table only) |

### Simplification
- Dead or near-dead: `_without`, `OTHER_PAD`, `_key` (png path only); `png()`'s `"drawings": [n, n]` compares nothing (drawings.py:244, 249); the `text` guard (drawings.py:426-427).
- Gone by design: `_subpaths_of`, `_bounds`, `_unpaint` (drawings.py:253-371) and `_cmyk_jpegs`.
- Box-matching weaknesses that identity selection fixes:
  - furniture drawings inside a figure's box are kept (they are not in the region's `ds`);
  - neighbouring regions' drawings in the box are kept, so they can be drawn by two pieces;
  - known_issues.md:37-41 and :129 record cases where other objects' lines stayed in figure files.
- The page cache drops white boxes (page.py:599-600) and has no shadings. The redact-crop path keeps both by geometry; the new page records must keep them as claimable items.

### TS notes
- PyMuPDF-only calls here and their replacements:

  | PyMuPDF call (drawings.py lines) | Replaced by |
  |---|---|
  | `get_svg_image` (213, 431) | replay into `DocumentWriter(..., "svg", "text=path")` |
  | `apply_redactions` / `add_redact_annot` (88-89, 129-132, 194-196, 406-422) | nothing (no redaction) |
  | `get_image_info` / `get_images` (381, 404, 413) | the recording device's `fillImage` / `fillImageMask` |
  | `get_text("rawdict")` (180, 245, 426) | nothing (by construction) |
  | `get_drawings` via `shapes` (166, 424) | nothing (by construction) |
  | `show_pdf_page` + SVG→PDF (227-228) | forwarding a rebuilt `Text` |
  | `set_cropbox` (430) | run matrix `translate(-x0, -y0)` + `beginPage([0, 0, w, h])` |
  | `Pixmap(doc, xref)` / `update_stream` / `xref_set_key` (383-392) | `PDFDocument.countObjects/newIndirect/loadImage` + `PDFObject.writeRawStream/put/delete` (once per document, keeps `/SMask` and JPEG) |
  | `get_pixmap` (248) | `DrawDevice` |

- Store keys use size + mtime (drawings.py:81, 116); prefer a content hash.
- Numpy digests (drawings.py:114) become `Float64Array` bytes → `node:crypto`.

### TS shape
- `render/ops.ts`: the recorder, shared with the page reader so items carry op indices.
- `render/replay.ts`: lazy structure; subset `Text` and `Path` rebuilds.
- `render/svg.ts`: `svgOf`, `pngOf` and a ~15-line compaction pass.
- `render/cmyk.ts`.
- `convert/figurefile.ts`: about 60 lines.

Roughly 459 → ~150 lines, plus ~200 of shared render code (also used by originals, layers, faces and the review crops).

## 2. originals.py (574 lines)

### Role
- `frames(q, sp)` (originals.py:556-574) gives each frame (pieces, marking rows, `ms_head`) an `orig`: `{h, x0?, objects: [img per region, slots at their printed place, empty option groups]}`, plus SVG files and a check (`glyphs`, `drawings`, `pictures`, `slots`, `blank`, `unknown`).
- Called by `checks._originals` (checks.py:586) **and** `export.originals_out` (export.py:173), so it runs twice per question.
- Calls: `sections.piece_items`, `page.pages`/`_parts`, `drawings._subpaths_of`/`_bounds`, `layout.first`, `assemble.walk`, the store, PyMuPDF and ElementTree.
- Mechanism:
  1. `_Page` writes the whole page as SVG and parses it (originals.py:98-153);
  2. `_region_svg` matches every leaf back to records: glyph by origin within 0.05 pt, or a fake bold's copy within 0.7 pt; path parts by their points' box or box within 0.3 pt, else the largest inside; images by box (originals.py:243-307);
  3. `_write` re-serialises compactly (originals.py:318-363);
  4. `_printed` re-finds slots' printed glyphs by spelling their text near `_at` (originals.py:475-496).

### Speed
- `_region_svg` rebuilds a glyph grid and a 50 pt drawing grid over the **whole page per region** (originals.py:248) and visits **every leaf of the page per region** (originals.py:255).
- `_write` walks the whole tree per region.
- `_page` keeps one page (originals.py:161), so pages alternating between paper and scheme are re-parsed.
- The store is emptied by any of 42 files (originals.py:464).
- At ~10 ms a frame by replay (spike 5), no store is needed: 1,696 frames ≈ 20 s, against 222 s per AH Mathematics run today.

### Question-tuned rules
| file:line | What | Question(s) | Commit | Verdict |
|---|---|---|---|---|
| originals.py:33 | `NEAR = 0.05` origin match | | 097642429 | **DROP** |
| originals.py:34 | `BOLD = 0.7` fake-bold copy (page.py:39 `DOUBLE` is 0.6) | | 097642429 | **DROP**: the page reader keeps merged duplicates (`_undouble`, OVERPRINT) as aliases of the kept glyph, so the selection emits both copies |
| originals.py:35, 214-240 | `SAME_BOX = 0.3`, points' box, "a table's corner drawn twice", hatching | | 097642429 | **DROP** |
| originals.py:36, 493 | `SLOT_PAD = 1.5`, 0.6 em gap ends a slot's word | | 097642429 | **DROP**: slots keep their claimed glyphs (paper slots have them already, slots.py `glyphs`; scheme slots made from cell texts must carry them) |
| originals.py:256-260 | glyphs printing nothing read as characters | old AH Maths 2012 Q13 "½ ddt 2" | 097642429 | **GENERALISE** (medium confidence, group A): the page reader reads a glyph with an empty outline as printing nothing, extending names.py's `blank_code` rule from codes to outlines; then no check is needed |
| originals.py:341-343 | a clip that cuts nothing is left out | | 097642429 | **KEEP** as a writer rule (lazy structure already removes empty ones) |
| originals.py:551-552 | `x0` floored to a whole point | | | **KEEP** (`Math.floor`) |

### Simplification
About 300 lines of matching go away: `_matrix`, `_times`, `_apply`, `_box_of`, `_Page`, `_walk`, `_glyph`, `_grid`, `_glyph_at`, `_Boxes`, `_same`, `_points`, `_drawing_of`, `_def_text`, `_plain`, `_leaf`, `_runs`, `_clip_box`. The fragility shows in c6da95dfb: defs keyed by `id(page)` drew another page's glyphs in 23+ questions. TS: `originals.ts` (~140 lines) builds the selection (frame claims minus slot glyphs), calls `svgOf`, and places slots on their printed baseline.

### TS notes
- `_round` and `f"{v:.3f}"` → `toFixed`, which differs from Python only on exact binary ties (x.125…).
- `_short` (base-26 ids) is trivial.
- No ElementTree needed.

## 3. checks.py (634 lines)

### Role
Reports per question, called by convert.py's stage classes (convert.py:176, 194, 212, 239, 259; `texts` at 138):
- `coverage` (checks.py:156-186);
- `layout` (checks.py:251-293);
- `maths` (checks.py:374-451, which also typesets, looks, and writes `sy` repairs at 424-430);
- `structure` (checks.py:502-577);
- `reset` (checks.py:612-634).

`by_place` and `PIECE_CHARS` are also used by spacing.py:37-42 and maths_model.py:185.

### Speed
- `coverage`'s glyph loop is O(glyphs × regions) in Python (checks.py:69-85); the drawings use numpy (checks.py:92-141).
- `_outside` rebuilds stray rows **per question** for pages shared by several questions (checks.py:144-153).
- `_word_widths` copies a dict per glyph and per pseudo-run (checks.py:227-229, 245); this is where the `run_width` (34k calls) and `lines.along` (637k) hot spots come from.
- `_unread` scans **every drawing of the page per formula** (checks.py:469-471): O(D·F), with D up to 107k.
- `structure` fetches every figure file from SQLite only to read its check (checks.py:548).
- `_originals` rebuilds originals (checks.py:586).
- `marked_parts` and `question_marks` each call `catalogue.load()` (checks.py:45, 54: all classification files read twice).
- **TS changes:**
  - claims as `owner: Int32Array` plus `reason: Uint8Array` per item kind per page, so coverage is one typed-array scan over the question's band;
  - `_outside` once per page;
  - glyphs struct-of-arrays with precomputed along-extents and per-font advance tables (`Float32Array`), kerning in a `Map` keyed `(a << 16) | b`;
  - `_unread` through claims plus one per-page grid;
  - the look and the `sy` fit move into the formula pipeline (computed once, before assembly), so the check only reads verdicts.

### Which checks become free or simpler with a claim pass
- **coverage lost/doubled/split:** a scan of owners, instead of re-deriving `piece_items`' centre/EDGE rule in two implementations (checks.py:65-68 and 109-122 vs sections.py:72-81). It also becomes object-level (every item held by an exported object), which today it is not.
- **assembly's `_drawn` record** (assemble.py:514-519) and **structure's "drawings assigned to nothing/twice"** (checks.py:534-542): merged into coverage.
- **figure-file check** (checks.py:543-551): gone by construction.
- **originals check** (checks.py:575-600): gone, except `blank`, which moves to the page reader.
- **`_unread`** (checks.py:457-471): owner lookup; no per-page `underline_rules` recompute (checks.py:466-467).
- **"maths left as text"** (checks.py:437-449): a reason lookup.
- **coverage's `missing_marks`** (checks.py:174-178) duplicates structure's marks check (checks.py:556-570, both sides): **drop it from coverage**.

### Which duplicate the comparison (group G)
- **The maths look** (checks.py:418-432 via `_look`, :360-371) and **`compare.formulas_look`** (compare.py:557-582) both call `look.compare_formula` against `look.printed_formula`; the only difference is MuPDF vs Chromium rasterising the same MathJax SVG. **Recommendation: keep one, the converter-side look**, because the maths fallback and the `sy` repair need it before export. In TS it needs an SVG rasteriser, since mupdf.js has no SVG input.
- **Figures:** structure's file check, `compare_piece`'s clause (compare.py:405-412: `_check.ok` + `_far` + ink ≥ 0.93) and `look.pictures` (look.py:309-333). After replay keep `look.pictures` plus `_far`.
- **Layout check vs word comparison:** review.py:150, 160 already ignores layout lines where the comparison ran.
- **Re-set overlaps vs `look.collisions`:** only text-on-drawing overlaps are covered by both.

### Question-tuned rules (all general rules with named examples)
| file:line | What | Example | Commit | Verdict |
|---|---|---|---|---|
| checks.py:165-170 | totals within 20 pt, not inside another question's region | old AH Chemistry 2007 P2 Q1's (4) | cbf18a905 | **KEEP**; compute once per document |
| checks.py:49-55, 176, 555 | parts marked with another print no mark | old AH 2007 (A)/(B) | 68dfa33ff | **KEEP** |
| checks.py:179-181 | a scheme showing no text | Higher CS 2023 Q1 | a555801d9 | **KEEP** |
| checks.py:284-287 | circled numbers: width not checked | sqa-font's ① | 8738bcdc1 | **KEEP** |
| checks.py:342-346 | `SIZE_TOL 1.3`, `SIZED_APART`, `SCRIPT_SIGNS` | x^{5x2}, old exponents | db2f7388f | **KEEP** |
| checks.py:347-350 | `PLACE_TOL 0.5 em` | Higher 2017 scheme Q5 "(3·14 × 10¹¹)²" | dcae81133 | **KEEP, re-measure**: `close_sup` (0.56 em, later) may allow tightening; known_issues.md says 0.45 em, so code and doc disagree |
| checks.py:351-354 | `TALL`, `WIDE`, `SY` | Higher 2026 scheme Q10, old Higher 2010 Q14 "v" | dd297fec8 | **KEEP**; **move the repair out of the check** (repair.py documents the stage-order coupling) |
| checks.py:437-449 | maths left as text | old AH 2010 scheme Q14 (0 hits now) | 025bbd94b | **KEEP** (cheap with claims) |
| checks.py:457-471 | a line in a formula's box no formula reads | old AH 2011 scheme Q2 ½ | 516c8581d | **KEEP** |
| checks.py:559-560 | no Max-mark column → no per-part marks | old AH Maths 2007-2012 | 7fd62fd93 | **KEEP** |
| checks.py:330-338 | brace pieces; ←→ long arrows | MathJax/Termes facts | 516c8581d, db2f7388f | **KEEP** |
| checks.py:189-195, 271-276, 530 | layout tolerances, unkerned labels, cell slack | | 5ac35bb52, 68d330282 | **KEEP** |

### Simplification
- **Dead:** `_overlap` (checks.py:32-35, never called), coverage's `report["slots"]` (checks.py:173, read by nothing), `split` (printed only, convert.py:225).
- `by_place` and `PIECE_CHARS` belong to a shared `maths/places.ts`.
- `formula_run` is computed in the maths check (checks.py:390) **and** in assembly (assemble.py:74), including `spacing.fit`: compute it once.
- Split into `checks/coverage.ts` (claims), `layout.ts`, `maths.ts` (report only), `structure.ts`, `reset.ts`.

### TS notes
- `statistics.median` averages the middle two values.
- `Counter` subtraction is a multiset difference.
- `unicodedata.name(...).startswith("MATHEMATICAL BOLD")` (checks.py:316) → code-point ranges (U+1D400-1D433, U+1D6A8-1D6E1, U+1D7CE-1D7D7).
- `str.isspace` and Python `\s` differ from JS `\s`: Python includes \x1c-\x1f and \x85; JS includes ﻿. Write one `isSpace` with Python's set; it matters because thin/hair/sixth spaces are characters here.
- `max(key=abs)` keeps the first maximum: use a strict `>`.
- Tuple sort keys need explicit comparators.
- `"①" <= c <= "⑳"` (checks.py:284) → compare code points.

## 4. export.py (211 lines)

### Role
- `collect` (export.py:190-197) writes figure files (`figures_out`, :91-112) and originals (`originals_out`, :166-187) and lists formulas.
- `write` (export.py:200-211) runs one MathJax batch and writes `review/site/q/<id>.json`: public keys plus `READ`'s private ones (export.py:21: `_fill`, `_ph`, `_src`, `_at`, `_check`, `_far`, `_long`, `_reset`, `_space`, `_space_style`), with text overrides applied (`fixed`/`_grow`, :120-163).
- `digest` (export.py:66-88) is read by compare.py:465 and :501, and by review.py:92.

### Speed
- `digest` re-reads the JSON and every drawing file per call. A comparison run calls it 6 times per question: stale, question, then `compared` ×1 in `question_list`, ×2 in `todo` (review.py:149, inside the side loop), and ×1 at convert.py:442. AH Mathematics' dev export is 110 MB.
- **TS:** hash while writing, store the digest in the list or manifest, and compare file hashes instead of re-reading files (export.py:105, 181).

### What is needed
- The format-1 question JSON, drawing files, originals and the `maths` cache: yes.
- The private keys: better as a sidecar `q/<id>.work.json` (printed boxes, slot fills, formula sources, figure flags, the re-set report, answer space). The public file is then the contract as is, and `_public`/`READ` and export_site's `public()` (export_site.py:40-46) disappear.
- `layout.MATHS`, a global mutated by export and review (export.py:62, review.py:234), becomes an explicit cache object.
- `text_overrides.json`: see open questions.

## 5. review.py (324 lines)

### Role
- `question_png` serves the dev server (serve.py:81-90): region crops stacked like the review page, with a red outline drawn **into the PDF page** (review.py:59-64).
- `question_list` (review.py:293-316) builds questions.json from the export and the reports. review.html uses only `id`, `type`, `marks`, `paper`, `reset`, `todo` and `compare.uncleared`; the `ms` field (review.py:305) is unused.
- `todo` (review.py:131-204) decides why each side still needs a look. `_Places` (review.py:221-290) re-places lines with the layout model to find marks by **text prefix** ("the first not yet marked").
- `compared` and `look_said` summarise comparison reports; `save_report` writes `indent=1` JSON per stage (review.py:319-324).

### Simplification
- Compute `todo` from in-memory reports when a question finishes, and once more after the comparison.
- Have checks name lines by (object id, line index): give sections stable keys that become object ids, so `_Places.line`'s prefix matching goes.
- Let review.html draw the mark outline instead of modifying the page.
- One "frame as printed" function should serve `question_png`, `compare.original` (compare.py:115-145) and originals.
  - With replay, `compare.original` can leave out furniture by identity instead of painting boxes white, which today wipes overlapping text (its own comment, compare.py:133-134).
  - The review crop should stay the raw page, so lost content remains visible to the reviewer.
- Consider one report file per question instead of 6-8 per question (~56k files).
- No question-tuned rules: `GAP` and `EDGE` (review.py:81-82) must match review.html.

### TS notes
- Numpy compositing (review.py:52-77) → `Uint8Array` with `Math.min`; PNG via a mupdf.js `Pixmap` and `asPNG()`.
- The global `COURSE_DIR` binding (review.py:13) should become explicit course arguments.

## 6. Overall design and shape

1. **Record once.** The page reader's single JS-device pass over the display list yields the op table (struct-of-arrays plus native objects) **and** the items: glyphs as (op, index in Text), drawing parts as (op, subpath range), pictures, shadings, tiles, white boxes. Every item carries its op reference; merged duplicates keep aliases.
2. **Claim pass.** Owner and reason arrays filled by each stage in order: furniture, slots, text, underlines/rings, formulas, tables/scheme rules, answer space, figures. A claim of an owned item records a conflict.
3. **Writers by replay.** `svgOf` (MuPDF SVG writer + rounding), `pngOf` / `layer` / `frameImage` (`DrawDevice`), CMYK patched once per document.
   - **Still needs MuPDF:** interpretation, glyph outlines, image encoding, shading rasters, masks, patterns, blend modes, rasterising, colour conversion.
   - **No longer needs MuPDF:** redaction, page copies, SVG re-parsing, `get_drawings` / `rawdict` re-extraction.
4. **Checks read claims and reports.** Writer checks disappear.
5. **Export** writes public JSON + sidecar + files with hashes; the review list comes from memory.

Modules: `render/{ops, replay, svg, cmyk, layers, frame}.ts` (~350 lines, recorder shared with the page reader), `convert/{figurefile, originals}.ts` (~200), `checks/*.ts` (~450 incl. `maths/places.ts`), `export.ts` (~120), `review.ts` (~230). About **1,350 lines vs 2,202**, with the `textless`, `textonly` and `originals` stores gone and the figures store reduced to picture figures keyed by content.

**Estimated effect:**
- GC/D&M cold figure-file time per course from ~1.5-2 min to ~20-35 s (picture encoding dominates);
- heavy-page outliers from 40 s+ to ~2 s;
- AH Maths originals from ~222 s to ~20 s per run.

**Cross-group requirements:**
- The page reader (group A) must keep white boxes and shadings as items, and keep op indices and duplicate aliases.
- Assembly must carry claimed glyph ids on scheme slots.
- Underline claims must exist before the maths check.

**mupdf.js caveats seen in the spikes:**
- No SVG input (look.py's MathJax rasterising needs resvg-js or sharp/librsvg; sharp 0.35.5 is only a transitive dependency).
- One crash in `wasm_drop_display_list` at exit: destroy objects explicitly.
- First-page warm-up of 100-200 ms.
- `Shade.getBounds()` has no ctm.
- No font-outline or compressed-image accessors (the SVG writer covers both).

**Limits of my evidence:**
- Spike selection was by box or region, not claims.
- `spike4` skipped tiling patterns (`spike2` forwarded them); the port must treat beginTile…endTile as one unit.
- 160 figures and 40 frames sampled; timings on a shared machine.

## 7. Open questions for the user
1. **PNG fallback:** switch from "more than 5,000 drawings" to "SVG larger than N MB", and is 2 MB the right N? Only 6 figures are PNG today.
2. **`text_overrides.json`** (one entry, ~45 lines of machinery): carry it into TS as is, or replace it with maintainer edits made in the site's editor and saved as overlays re-applied after conversion (refused visibly when the converted text no longer matches)?
3. **Dev server:** tools/serve.py imports `converter.review.question_png`. Should it move to Node with the converter, or should Python and PyMuPDF stay just for it?
