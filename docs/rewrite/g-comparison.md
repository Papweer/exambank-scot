<!-- Appendix to docs/typescript_rewrite.md. -->
> **Analysis for the TypeScript rewrite, 2026-10-22** (compare.py, look.py, shoot.mjs, pieces.html, serve.py, the review page's comparison parts). The Python code as it stood that day (commit af809e735 and the working tree then), read line by line; line numbers drift as the code changes, and the scratch scripts it names were not kept. The plan that draws on it: `docs/typescript_rewrite.md`.

# Group G, the comparison: report

I read every line of compare.py, look.py, shoot.mjs, pieces.html, serve.py, piece.js, maths.js, scheme.js and review.html. I also read what calls or reads them: review.py's `compared`/`look_said`/`todo`/`question_list`, `convert.run_compare`, `checks._look` and `maths`, `maths_model.verify`, `export.digest`, `drawings.layer`, `repair.py` and `sections.piece_items`.

I never ran the converter. I did two read-only things:
- **Statistics** from the 4,904 existing `*.compare.json` reports, the `maths.json` reports and every `review.json`.
- **A small experiment and micro-benchmarks** in Node/Chromium. Everything is in `scratch/`: `bench.mjs`, and in `exp/` the files `run.mjs`, `run3.mjs`, `timing*.mjs`, `server.mjs`, `pieces2.html` and `pieces3.html`. These are copies; the repository was not touched. The machine was shared (load about 5), so treat the timings as indicative.

---

## 0. Evidence

### What the current reports say (all 16 courses, 4,904 reports)

| Check | Items checked | Failing | Notes |
|---|---|---|---|
| Words (house-font paper frames only, 10,815 frames) | 360,388 words | 1,877 (0.5 %) | 45 % of failures are 1–2 characters long (charges "2+", "4−", scripts, signs); 105 score 0.0 |
| Formula marks count (compare.py) | 3,122 | 48 | 35 of these pass the formula look. One is Higher 2022 P2 Q1's "h" [5, 3], on a side the user marked OK. The look fails 63 formulas that the marks count passes. |
| Figure branch of compare_piece | 6,761 | 289 | 159 labels far only, 126 ink < 0.93 only, 4 both. 93 figures fail this whole-image ink test but pass `look.pictures` on the same image. |
| look formulas (browser drawing) | 18,933 | 1,071 | 555 of these pass the maths check's look. Most are "drawn 1.3–1.9× as tall", from neighbours' ink inside the crop. 165 fail the maths check but pass here. |
| look pictures | 13,071 | 90 | |
| look collisions | 269,725 | 245 | |
| look slots | 23,976 | 14 | |

- **Flags on sides the user reviewed.** Of 576 sides marked OK, 126 are still flagged by the comparison or look. The verdicts may predate the current export. On 381 OK paper sides there are 212 failing words, 129 of them two characters or fewer.
- **Flagged sides today:** 706 paper, 460 scheme. Without the comparison's own formula look, the marks count and the figure branch it would be 446 paper, 124 scheme. The maths check still reports its own formula failures separately.

### What the measurements say

**Capture cost (Chromium, `Page.captureScreenshot`).**
- Each capture has a fixed cost of about 33 ms; a 10×10 clip costs that much.
- With `--disable-gpu-vsync --disable-frame-rate-limit` the fixed cost drops to about 20 ms. That is two 60 Hz frames down to roughly one.
- Pixels cost about 40–50 ms per Mpx: a blank 2.25 Mpx clip takes 69 ms, a text clip 121 ms.
- JPEG is no faster, so the cost is raster and readback, not encoding.

**Three captures per frame against one.**
- Six questions (47 frames, 27.8 Mpx) took 7.0–7.3 s with three captures per frame, about 1.2 s a question. That matches the brief's ~20 s for 14 questions.
- One capture per frame, with the layers split into colour channels, took 3.0–3.1 s.
- One capture per question of the union of its frames saves nothing as long as the frames are spread out on the page. They need to be packed tightly first.

**Splitting the layers into colour channels works.** Graphics go to the red channel, text to green, formulas to blue, all with `mix-blend-mode: multiply`. Graphics are mapped to red by a `feColorMatrix` filter.
- The graphics plane is identical to today's graphics-layer shot: 0 differing pixels at threshold 220 over 1.84 M ink pixels. The only exception is the underline, which I moved to graphics on purpose because the original prints it as line art.
- The text plane depends on how text is coloured:
  - **Magenta text:** up to 8 grey levels of difference at glyph edges, about 1 % of ink pixels flipping at threshold 140. This is Skia's colour-dependent text gamma.
  - **Black text with a per-element colour-matrix filter:** at most 4 px per frame differ.
  - **Intended differences:** in both variants the white text ("neutron", Higher 2017 P2 Q9) now appears as ink.

**PNG decoding in Node.** Chromium's PNGs are RGB, every row uses the Up filter, and zlib runs at level 1. For a 2.76 Mpx frame, `zlib.inflateSync` takes 28 ms and a naive JS unfilter plus channel split takes 48 ms.

**Algorithm cost in plain JS.**
- **Word match:** best of 65 shifts using sparse ink lists against dilated masks, about 0.6–0.9 ms for a dense word with 1,400 ink pixels.
- **DTW:**

  | Columns | Rows | Time (full grid) |
  |---|---|---|
  | 300 × 300 | — | 4.4 ms |
  | 1,200 × 1,200 | 60 | 66 ms |
  | 1,200 × 1,200 | 150 | 107 ms |

  Typeset formulas are 102 px wide at the median, 308 px at p90 and 551 px at p99, about 35 k DTW cells on average, so the whole corpus is about 0.3 ms a formula.
- **Two-pass union-find labelling:** a whole 2.76 Mpx frame in 61 ms.

---

## 1. The modules

### tools/converter/compare.py (592 lines)

**Role**
- `checker()` (L76-80) stamps the code a report was made with. `stale()` (L459-467) finds questions whose export digest or stamp changed.
- `render()` → `_shoot()` (L88-101, L474-479) starts serve.py in a thread on a free port and pipes a job to `node tools/shoot.mjs`, which writes PNG and JSON per frame into `review/cmp/render/`.
- `question()` (L494-529) is called per paper in a forkserver pool with `maxtasksperchild=1` and a SIGALRM limit (`compare_paper`, L532-554; `convert.run_compare`, convert.py L416-448). For each frame it:
  - loads the meta JSON and decodes three PNGs (L511);
  - builds the original's "lines" and "text" images (L513), plus "whole" for house-font paper frames (L515);
  - runs `compare_piece` on house-font paper frames (L514-521);
  - runs `formulas_look` and `look.pictures`/`collisions`/`slots` on every frame (L523-528).
- Output: `{pieces: {"paper/<piece>": [{id, cleared, words: [{text, score, placed?, ok, box, shift, past?}], formulas: [{tex, marks, ok, box, box_o}], drift} | figure item]}, look: {"<side>/<piece>": {formulas|pictures|collisions|slots: {items, n}}}, export, checker}`.
- `original()` (L115-145) crops the whole-page renders kept by `look.Originals` and paints white over furniture glyph boxes and everything outside the region.
- `compare_piece()` (L372-445) works in steps:
  1. Thresholds ink at INK.
  2. Removes the original's line art, dilated by LINE_PAD, from both sides.
  3. Cuts formula boxes (MATHS_PAD) out of both sides.
  4. Labels word ownership with `_owners`, using MATHS_OVERHANG.
  5. Matches each word with `_match` (CLEAR, or TINY/CLEAR_TINY).
  6. Falls back to `_placed` for symbol-only words.
  7. Checks figures with `_match` on whole images (L404-412).
  8. Counts a formula's marks with `components` (L435-441).

**Speed**
- **`_match` (L165-185)** is 30 % of the comparison. It tries 25 shifts, then 40 more if the word fails. Each shift does 4 `np.roll` allocations, 2 ANDs and 2 sums on masks of about 6 k pixels, so numpy call overhead dominates. It also always searches every shift, although 99.5 % of words would pass at the first.
- **Flood fills in pure Python, one pixel at a time:** `components` (L237-265) is called twice per formula.
- **Thresholds applied to the whole frame per item:** `img_o < MARK_INK` and `img_r < MARK_INK` are computed over the whole frame for every formula (L439), and `img_o < FIG_INK` for every figure (L408).
- **`words_of` (L308-310)** measures each character as `text_width(s[:k+1]) - text_width(s[:k])`. That is O(n²) per run, and `layout._units` (layout.py L94-95) caches every prefix with an unbounded `lru_cache`.
- **`place_runs` runs four times per text object** (twice in `words_of`, twice in `formulas_of`).
- **Debug output nobody reads:** `cmp/orig/<qid>--paper--<name>.png` is written with zlib level 6 for every house-font paper frame (L515-517). Nothing reads it; I grepped tools, site, docs and tests.
- **`export.digest` runs six times per question per run:** `stale` (L465), `question` (L501), `question_list` → `compared` (review.py L307), `todo` → `compared` once per side (review.py L149, twice), and the summary (convert.py L442). Each run reads the q JSON and every figure file of the question.
- **Pages rendered twice:** re-set documents render original pages a second time at SCALE×k, as a separate `Originals` key, just for formulas (L522, L576).
- **Pool overhead:** with forkserver and `maxtasksperchild=1`, every paper re-imports numpy, pymupdf and the converter and reloads its page cache.

**Notes specific to this module**
- `_dilate` (L148-162) and `_match` wrap ink around the crop edges, as `np.roll` does. `_crop` pads by only 3 px while SHIFT_X is 6. This is a latent mis-match source; `_placed` (L194-195) pads correctly.
- `_owners` uses `style["size"]` rather than the text object's own size (L351).
- `comparable()` (L453-456) is the identity function.
- The `lines_o=None` default path of `compare_piece` (L379) is never taken.
- The `_shoot` subprocess timeout is 3,600 s (L95).

### tools/converter/look.py (407 lines)

**Role.** It is used in three places: the maths check (`checks._look`, checks.py L360-371, with the sy-repair retry at L418-432), the maths fallback (`maths_model.verify`, L183-206) and the comparison.
- `Originals` (L48-69) renders whole, text-only and textless pages at a zoom. The text-only and textless versions come from `drawings.layer` (drawings.py L72-92): a MuPDF whole-page redaction, cached on disk in SQLite. The cache keeps 6 pages.
- `printed_formula` (L96-109) gives the printed ink as text-layer ink within the formula's glyph boxes, plus line-layer ink within its drawing rectangles.
- `svg_ink` (L149-166) edits the SVG with regexes, flattens nested viewports (`_flat`, L127-146) and rasterises with MuPDF.
- `drawn_formula` (L112-117) crops the browser's text-layer shot.
- `compare_formula` → `measure` (L248-279):
  1. `_register` puts both inks on common baseline rows.
  2. `align` (L201-224) is DTW over columns: a cost matrix by BLAS, then numpy anti-diagonals.
  3. Unexplained ink is computed near (TOL_Y × TOL_X) and far (FAR × FAR) of the matched columns.
  4. `_blobs` (L227-245, pure-Python flood fill) and a height ratio follow.
  5. `judge` (L282-293) applies BLOB and SIZE.
- `pictures` (L314-337) checks that something is drawn (PICTURE) and that the shape matches, using `compare._match` at SHAPE.
- `collisions` (L352-375) compares text∧dilated-line ink as drawn against as printed, at CROSS em².
- `slots` (L382-398) compares strings and touches no pixels.

**Speed**
- `align` is 27 % of the per-question stages and 14 % of the comparison. Its anti-diagonal loop makes n+m−1 iterations of about 8 numpy calls each, roughly 1,100 iterations at p99 width.
- `Originals.page` always renders the "whole" layer (L62), although only house-font paper frames use it.
- `printed_formula` rebuilds `{n: glyph}` for the whole page on every formula (L105).
- There are three separate `Originals` caches, one each in checks.py (L357), maths_model.py (L180) and compare.py (L59). A process doing the maths check and the fallback renders the same pages twice.

### tools/shoot.mjs (55 lines)

- **What it does.** It takes a job on stdin and drives Chromium with 10 pages (SHOOTERS, convert.py L36), loading 8 questions per page (`BATCH`, L14). For each of 3 layer classes it captures every frame with CDP, using `captureBeyondViewport`, PNG and `optimizeForSpeed` (L34-45). It writes the PNGs and each frame's meta JSON (L46-49).
- **Speed.** About 36 captures per question. The fixed per-capture cost alone is 36 × 20–33 ms, roughly 0.7–1.2 s a question, before any pixels. There is one page load per batch.

### tools/devsite/pieces.html (103 lines)

- **What it does.** It draws each paper piece with `renderPiece` and each scheme with `renderScheme`, after all pieces so their fractional heights don't shift the pieces (L68-77). It records `pieceMeta` (clip snapped to device pixels, origin, object boxes, formula boxes, slot texts; L79-100). The layer CSS is at L33-34.
- **Readiness risks (nondeterminism).**
  - `data-ready` follows `document.fonts.ready` only (L78). It never awaits `<img>` decoding.
  - sqa-code and sqa-serif load only when used (only sqa-font's four faces are preloaded, L48). Their loads may start after `fonts.ready` has already resolved.
- **Layer bug.** `.aspace`, the ruled answer space (piece.js L250-263), is hidden in neither layer. Its lines therefore count as text ink in the text shot as well as graphics. That can produce a false collision for a label on a ruled line.

### tools/serve.py (121 lines)

- Static files under site/, tools/devsite/ and courses/, guarded by realpath.
- `POST /api/review/<course>`: verdicts written to review.json with sorted keys, indent 1 and `ensure_ascii=False`.
- `GET /api/original/...`: `review.question_png`, which renders with PyMuPDF and outlines a box by modifying the page in memory.
- `GET /api/courses`.
- It is also started in a thread by `compare._shoot` to serve pieces.html to Chromium. There is no speed issue.

### site/js/core/piece.js (284), maths.js (26), scheme.js (65)

- **Role.** This is the rendering core the comparison verifies; it is not its own logic.
  - `renderPiece` places runs absolutely using layout.js `place()`. It measures the browser's snapped baseline once per face, size and line height (`baselineOffset`, L21-41) and sets `geometricPrecision` (L60).
  - `maths.js` keys the cache by `toFixed(2)` (L14-22).
  - `scheme.js`'s `filled()` (L24-42) is pure data: it computes the number, label and marks text each slot shows.
- **Speed.** Nothing to change.
- **For TS.** These become the single implementation shared with the converter, so layout.py and its fixture cross-test go away. Export `filled` so the slots check can run without a browser.
- **A latent mismatch today.** Python's `f"{v:.2f}"` in layout.py's `maths_key` (L34) rounds exact binary ties half-to-even; `toFixed` rounds them up. For example 10.125 becomes "10.12" in Python and "10.13" in JS, and the formula would be drawn as "missing". One implementation removes the risk.

### tools/devsite/review.html (the parts that read the comparison)

- `cleared` (L190): a side is cleared when `todo[s].by === "comparison"` and has no reasons. `checksNote` is at L259-260, the counts line at L249.
- `markMisses` (L395-412) fetches the full compare.json (every word) only to mark failing words, "past" words and figures (`.uncleared` outline). It also marks formulas with failing marks counts.
- Look items arrive separately as `todo` marks (review.py L185-193).
- **Simplification.** If reports kept only failures, and the review list turned them into `todo` marks like the look items, then `markMisses`, its fetch and the `.uncleared` styling could all go.

---

## 2. Speed: the TypeScript design and what it should achieve

**One Node process owns the whole comparison.**
- It keeps a pool of N Playwright pages open on pieces.html (no reload per batch; all 12 font faces preloaded; images awaited) and a pool of `worker_threads`, each with its own `mupdf` WASM instance and per-document display-list LRU.
- The main thread draws a question and passes the PNG `ArrayBuffer` (transferred, not copied) to a worker. The worker decodes, renders the original and runs the checks. Rendering and comparing overlap.
- No PNG files, no render index and no stdin/stdout job protocol.
- A timeout terminates and replaces the worker. A stuck question still fails the run, as now.

**One capture per question, three planes.**
- pieces.html packs the question's frames in one column, each at whole CSS pixels. Scheme frames are placed one by one through `filled()` and `renderPiece`, so none sits at a fractional y.
- Graphics (`.img`, `.rules`, `div.shape`, `.aspace`) get `filter: url(#lumR)` plus multiply: red = luminance, green = blue = 255.
- Runs and slots go to green: magenta text, or black text with a `#lumG` filter if exact anti-aliasing matters. Formulas (`.maths`) go to blue in the same way.
- Underlines get `text-decoration-color: #0ff`, which puts them in red, as the original prints them (line art).
- Light, coloured and white text all become plain ink. That retires `LIGHT`/`_light`. The original's text plane is drawn black to match.
- Add `--disable-gpu-vsync --disable-frame-rate-limit` to the launch flags.
- Result: per question one fixed capture cost (about 20 ms) plus about 45 ms per Mpx once, instead of three times. Questions average about 4–8 Mpx (N5 Physics written about 8, AH Chemistry about 5.6).

**PNG decoding.** Inflate with `zlib.inflateSync`, then unfilter and split into planes in one pass. Chromium only uses filter 2, but keep a fallback for all five filters. Threshold straight to masks where only masks are needed. With Up-filter adds done four bytes at a time this should be about 2× faster than my naive 76 ms per 2.76 Mpx.

**The original, drawn exactly and only where needed.**
- Per page, build a `DisplayList` once. Per frame region, run it through a custom JS `Device`: the `mupdf` npm package accepts `new Device(callbacks)` in WASM. The device forwards to a `DrawDevice` on a DeviceGray `Pixmap` whose bounding box is the region at 3 px/pt.
- The text plane is only the frame's glyphs, drawn black. The lines plane is only its paths and images. Formulas' own items go to their own plane.
- The frame's material is what `sections.piece_items` gives (region membership minus furniture), with the slots' glyphs put back. This is the same item set that originals.py and coverage use. To make it possible, the page reader must number glyphs, paths and images in device-call order so the filter can replay them.
- This removes: the white painting in `compare.original` (L133-140), which also erased content under furniture boxes; the redacted "textless" and "textonly" PDFs for this use (40 s on 2023 P2 Q9's page, cached in SQLite); the three whole-page renders; and the glyph-box masks of `printed_formula`.
- Render lazily:

  | Plane | When it is needed |
  |---|---|
  | Text | Only frames that compare words (house-font paper sides) |
  | Lines | Only inside each image's printed box (pictures) |
  | Both, in one object's printed box | Only when that object's drawn overlap is already at least CROSS (collisions; this is rare) |

- A simpler fallback, if per-item filtering proves awkward: per page, filter by kind only (all text black, or all line art), then crop and paint out furniture per frame as now. Still no redaction.

**Checks in typed arrays.**
- **Words:** sparse search over padded masks: try the nearest offsets first and stop at the first that explains everything; no wrap-around.
- **Formula look (DTW):** columns bit-packed into `Uint32Array`s, popcount cost, `Float32Array` D and `Uint8Array` steps. Tie order (diagonal, then up, then left) as numpy's `argmin`.
- **Connected components:** two-pass union-find, run only on sparse "unexplained" masks.
- **Collisions:** one AND of planes per frame and box sums.

**Expected time.** These are estimates from the measurements above, not measured end to end.

| Step (per question) | Python today | TypeScript (estimate) |
|---|---|---|
| Chromium | ~1.2–1.4 s (36 captures) | ~0.2–0.3 s (1 capture) |
| PNG decode | ~0.35 s (36 PyMuPDF decodes) | ~0.05–0.1 s |
| Original renders | ~0.26 s (3 whole-page layers) | ~0.05–0.15 s (lazy, region-limited, WASM) |
| `_match` | ~0.56 s | ~10–20 ms |
| `align` | ~0.26 s | ~1–5 ms |
| Flood fills, words, JSON, orig PNGs | ~0.4 s | ~20 ms |
| **Total CPU** | **~3.3–3.6 s** | **~0.4–0.6 s** |

- With 8 pages and 8 workers on 16 cores, wall time is about 60–80 ms a question. Higher Physics (724 questions) would take about a minute. All 16 courses (about 4,900 questions) about 5–6 minutes, against roughly half an hour today with 10 workers.
- The maths check's formula look drops from about 50 ms to 2–4 ms a formula. The MuPDF raster of the SVG plus the formula's own items is about 1–3 ms; DTW averages about 0.3 ms.

**Caches**

| Cache | Still needed at TS speed? |
|---|---|
| `drawings.layer` SQLite store, for this use | Not needed |
| `Originals` LRU ×3 | Becomes one per-worker display-list LRU |
| Render directory index (`_index`) | Not needed |
| Report staleness (digest + stamp) | Keep (it is cheap), but compute the digest once per question |
| `repair.py`'s store of `sy` | Optional. At about 5 ms a retry, the export could re-derive `sy` in the same process (repair.py is outside my set). |

---

## 3. Question-tuned rules

| file:line | What it does | Named question(s) | Commit | Verdict |
|---|---|---|---|---|
| compare.py:38-39 `SHIFT_X = 6` px (second pass, L182-184) | A word failing within 2 px may be realigned up to 6 px across | Higher 2016 P2 Q5's sentence set tighter; "a missing space (3 pt) still fails" | 01edc8c85 | **GENERALISE**: one place search for every word, stated in pt (±2 pt across, ±0.67 pt down), not a second pass |
| compare.py:40-41 `TOL = 2` px | Ink matches within 2 px | MathType's "+" a little larger; a superscript minus a pixel higher (user review) | 01edc8c85 (was 1) | **KEEP**, expressed as 0.67 pt |
| compare.py:43-44 `TINY = 30` / `CLEAR_TINY = 0.75` (L425) | Words with under 30 px of ink need 75 % | A full stop with an italic f's hook beside it | 01edc8c85 | **GENERALISE** into the area rule below. Also fixes the share fragility on charges and scripts ("2+" 0.85, "4−" 0.88 in AH Chemistry 2016 Q3 on OK-reviewed sides). |
| compare.py:45-50, 427-429, `_placed` 188-198, test_text.py:191-198 `SYMBOL_DRIFT = 0.25` em / `SYMBOL_CLEAR = 0.85` | A symbols-only word that fails by shape is judged by place | Symbol "= + −" 0.2 em lower than sqa-font's (2026 P2 Q6/Q12 terminals); 2023 P2 Q14 and 2024 P1 Q22 still fail | 6d0beb027 | **GENERALISE**: face-aware tolerance (rule below). It also covers today's other-face false failures: AH CS 2019 Q4's "12"…"50" and 2016 Q2's mock page, both on OK sides. **DROP** instead if known_issues' fix lands (Symbol glyphs in sqa-font through a stylistic set). |
| compare.py:51, 324-329, 421 `LIGHT = 215`, `_light` (luma > 160) | White text compared on light pixels of the composite | Higher 2017 P2 Q9 "neutron" | 01edc8c85 | **DROP**: both text planes drawn black |
| compare.py:52, 418, 433, 442-443 `DRIFT = 2.25` pt ("accepted 1.75 + 0.5") | A line pushed past its box by a wider formula | 2016 P2 Q2 "kg" | dddb6f79b / 01edc8c85 | **KEEP**, but as a check on the layout model alone (no pixels); whether to flag at all is a decision (open question 3) |
| compare.py:53-55 `MARK_INK`, `MARKS_TOL`; 237-276 `components`, `_marks`; 261 rule test `tall <= 4 and wide >= 6*tall` | Formula's connected marks counted | (none; 35 of 48 failures pass the look) | dddb6f79b | **DROP**: subsumed by the formula look |
| compare.py:66-70, 346-362, 393-397 `LINE_PAD`, `MATHS_PAD`, `MATHS_OVERHANG` | Line art and formulas cut out of words' ink | Labels beside lines; MathJax's italic overhang | d84794673 / 01edc8c85 | **DROP**: separate planes, formulas in their own plane on both sides |
| compare.py:404-412 figure branch, `FIG_INK = 220`, `CLEAR` | A figure needs its file check, labels near, and whole-image ink at 0.93 | none | 516c8581d | **DROP**: the structure check (file check), review.todo (labels far) and `look.pictures` (ink) already cover it; 93 figures fail it and pass `pictures` |
| look.py:40-41 `LINE_INK = 110` | Shading is not a line for collisions | Higher 2022 P2 Q1's pitch | 516c8581d | **KEEP** (a general statement with one example) |
| look.py:378-379 `_plain` (strips `()`, `.•●+`) | Normalises printed marks | Old schemes' margin "2•" | c5d80722d (scheme.py) | **GENERALISE**: one normaliser shared with scheme.py's `_marks`/`_printed` (L111-129) |
| look.py:30 `TOL_X = 1` px; L120 `SVG_PAD = 300`; L38 `PAD = 0.3` em; compare.py:577 pad 0.25 em | Scale-bound pixels; the same padding stated three ways | none | 516c8581d | **UNIFY**: em-based TOL_X (0.03 em); one PAD |
| look.py:327 `a.sum() < 20`, `level=220` literal (L324-325) | A picture with nothing printed is skipped | none | 516c8581d | **KEEP**, with named constants (DRAWING_INK, shared with FIG_INK) |

**The general rule replacing CLEAR, TINY, SYMBOL_*, LIGHT, LINE_PAD, MATHS_PAD/OVERHANG and the marks count.** This is one ink comparison per object, with the word as the unit of placement.
1. **Planes.** Each word's ink is taken from the printed text plane (the frame's own glyphs, drawn black, formulas apart) and the drawn text plane.
2. **Placement.** It is placed by the offset the two layouts give: the printed layout uses `_ph` widths, the drawn one typeset widths. That offset is refined by the best offset within ±2 pt across and ±0.67 pt down; for another face, also ±0.25 em down.
3. **Unexplained ink.** Ink of either side not within TOL of the other's is unexplained.
4. **Verdict.** A text object differs where its words' unexplained ink, gathered, holds a connected mark of AREA em² or more.
5. **Tolerance classes.**
   - **Same face:** printed in the face the site draws, meaning Trebuchet 2010 for sqa-font, the Courier faces for sqa-code, Times for sqa-serif. TOL 0.67 pt; AREA a fraction of a full stop, roughly 0.004 em², to be fitted.
   - **Another face:** decided from the page's glyph fonts, or a working key the export adds. The formula look's FAR (0.15 em) and BLOB (0.025 em²).

**Caveats.**
- AREA must be fitted on the reviewed sides: about 450 OK sides must not be flagged, and the known real differences must still be. I cannot validate a number without running.
- The loose class will not catch a missing full stop in another-face text.

---

## 4. Simplification

**Overlaps with the maths check's look.** The comparison's formula look (compare.py L557-582) repeats the maths check's look (checks.py L360-371) against the print. It differs in two ways only:
- **Rasteriser:** Chromium instead of MuPDF.
- **A worse crop:** the text-layer shot ±0.25 em, which takes in neighbours' ink. That is the cause of most of the 555 formulas failing only there ("drawn 1.3–1.9× as tall").

Proposal: one formula look against the print, in the maths check. The comparison then only checks that the browser drew the cached SVG where the model put it:
- its DOM box against `place()`;
- its blue-plane ink against MuPDF's raster of the same SVG at the drawn size, with the strict tolerance.

That is a cheap, exact test of the renderer. The formula marks count (compare.py L435-441, L237-276) duplicates the look and goes.

**Duplicate checks.**
- Figure ink: compare.py L404-412 against `look.pictures`.
- Figure file check and far labels: the structure check and review.py L194-199.
- Slots (look.py L382-398) need no pixels. Run scheme.js's `filled()` in Node, or move the check into the converter's structure check. Then scheme frames need a capture only for pictures and collisions.

**Dead or near-dead code.**
- `compare.comparable` (identity, L453-456).
- The `cmp/orig` PNGs (L502, L515-517).
- `_index`/`_rendered`/`RENDER_DIR` and the PNG files.
- `_load_png`/`_gray`'s alpha branch (Chromium writes RGB).
- The `lines_o=None` default (L379).
- `_moved` (L585-592), which exists only for the x0 shift.

**Duplicated logic across modules.**

| Concept | Where it is duplicated | TS proposal |
|---|---|---|
| Dilation | `compare._dilate` (wrapping) and `look._dilate` | one function in ink.ts |
| Connected components | `compare.components` and `look._blobs` | one union-find labelling |
| Crop and clip | `_crop`, `_span`, `look._clip`, `_ink_in`, `_mask`, `_same_shape` | one Bitmap/Mask type |
| Grey thresholds | INK 140, look.INK 170, FIG_INK and literal 220, LINE_INK 110, MARK_INK 200, LIGHT 215, luma 160 | three (text, dark line, light drawing) |
| SCALE | compare.py and look.py (and shoot.mjs's DPR) | one constant |
| Word and line boxes | `compare.words_of`/`formulas_of`, `review._Places` (review.py L221-290), pieces.html meta | one layout-derived source (layout.js) plus the DOM meta |
| `Originals` caches | checks, maths_model, compare | one |
| Text-only page | `drawings.layer` "textonly" for faces.py's `_text_list` (faces.py L132-139) | the same filtering device |
| Ink comparisons | `faces._overlap`; glyph_compare.py's dist/ink | could reuse ink.ts |

Two cross-module notes for other groups:
- **Figures group:** figure SVGs could also come from a filtering device into an SVG `DocumentWriter`. That would drop the 40 s redaction and the remove-afterwards step. Theirs to weigh.
- **Originals:** originals.py's frame material equals the proposed original-side item set.

**Concepts to unify.**
- **One ink-difference primitive:** `unexplained(printed, drawn, placement, tolerance class) → blobs (area em², box)`. Placement is a searched rigid offset for words and pictures, and elastic (DTW) for formulas.
- **One `FrameContext`** {q, side, name, frame, style, meta/origin, x0, doc scale, planes} in place of threading `style`, `SCALE`, `meta`, `k` and `size` through every helper, and in place of `_pt`/`_el`/`_moved`.
- **A layout option** "formulas at printed widths", in place of `printed()` building fake `ph` runs (compare.py L215-218).

**Bugs and risks found** (fix in the rewrite, or now if wanted).
- `CHECKER` (compare.py L71-73) leaves out look.py, scheme.js, the font files (only metrics.json is stamped), drawings.py/page.py (the original layers) and the pymupdf version. docs/converter.md L742-744 says editing look.py needs a re-run, but the code doesn't stamp it, so stale reports are trusted.
- pieces.html doesn't await images or sqa-code/sqa-serif before `data-ready` (L78).
- `.aspace` is in neither layer's hidden list (pieces.html L33-34).
- `_match`/`_dilate` wrap ink around crop edges.
- `export.digest` runs six times per question per run.

---

## 5. TypeScript notes

**Rounding and integer conversion**
- Python `round()` (half to even) appears at compare.py L141 `int(round(top*SCALE))`, L351, L428, and look.py L190 and L256. JS `Math.round` rounds half up, so a region could move by one pixel at exact .5. Use one helper.
- `int()` truncates toward zero in `_crop`, `_span` and `_marks`. For negative coordinates that differs from `Math.floor`; floor is the correct one.

**numpy semantics**
- `np.roll` wraps; pad instead (an improvement).
- `np.logical_or.at` (look.py L262-263) becomes a loop over path pairs OR-ing bit columns.
- The `D` array in `align` is float32: store into `Float32Array` (`Math.fround(a+b)` is IEEE float32 addition). Keep `argmin`'s order on ties (diagonal, up, left) to reproduce paths during a side-by-side check.

**Strings**
- `str.isspace()` (compare.py L311) is Unicode-aware but excludes U+200B; JS `\s` also matches U+FEFF. Use `\p{White_Space}` or an explicit set.
- `isalnum()` (L427) corresponds to `/[\p{L}\p{N}]/u`; circled numbers and superscripts are No in both.
- Iterate code points with `Array.from`, not UTF-16 units, as layout.js already does.

**Formatting and hashing**
- Maths keys: `toFixed(2)` everywhere (see maths.js above).
- Reports and digests: canonical JSON with sorted keys. Old digests become invalid, which is fine since there is no compatibility before launch.
- review.json (strings only): `JSON.stringify(sortKeys(x), null, 1)` is byte-identical to Python's `indent=1, sort_keys, ensure_ascii=False`. Write to a temp file and rename; Node needs no lock.

**Regexes.** `re.S` becomes the `s` flag; the nested-SVG regex with its tempered token (look.py L124) works as is. Better still, flatten the SVG in the same process that runs MathJax.

**Process model**
- `signal.alarm` becomes `worker.terminate()`.
- forkserver with `maxtasksperchild=1` becomes persistent workers with LRU caches. WASM memory never shrinks, so recycle a worker every N papers if needed.
- mupdf.js is per worker (no shared state).

**Library mapping (pymupdf → npm `mupdf`)**

| Python | TypeScript |
|---|---|
| `get_pixmap(matrix, csGRAY, alpha=False)` | `page.toPixmap(Matrix.scale(z, z), ColorSpace.DeviceGray, false)`, or for a region `new Pixmap(DeviceGray, bbox, false)` + `clear(255)` + `DrawDevice` + `page.run`/`DisplayList.run` |
| `open(stream, filetype="svg")` | `Document.openDocument(bytes, "image/svg+xml")` |
| `Pixmap(path)` (PNG decode) | own decoder on `zlib.inflateSync` |
| `Pixmap(csGRAY, pix)` | own luma (0.30, 0.59, 0.11) |
| `Pixmap.save`, `tobytes("png")` | `Pixmap.asPNG()`, or `zlib.deflateSync` |
| review's `new_shape`/`draw_rect`/`commit` | draw the outline into the pixel buffer; don't touch the page |
| `apply_redactions` with `PDF_REDACT_*` (drawings.py L65-92) | a custom JS `Device` with callbacks (`fillPath`, `strokePath`, `fillText`, `clipPath`, `popClip`, `fillImage`, `beginGroup`…) forwarding the wanted calls to a `DrawDevice`, rebuilding `Text` objects glyph by glyph (`Text.walk` / `showGlyph`) to keep only the frame's glyphs |

**Other libraries and versions**
- No PyMuPDF-only helper is used directly in my modules; the comparison depends on page.py's `glyphs[n].bb` and `drawings[i].r` through `piece_items`, furniture and `_src`.
- Expect a slight anti-aliasing shift between PyMuPDF's bundled MuPDF and npm `mupdf` 1.26/1.27: re-baseline.
- numpy becomes typed arrays, with no dependency. Playwright stays. `http.server` becomes `node:http`. `hashlib` becomes `node:crypto`.

---

## 6. Proposed TypeScript shape

```
tools/compare/run.ts       stage: stale questions (digest once, stamp of the module graph + core + fonts + mupdf/Chromium
                           versions), browser pool, worker pool, timeouts, summary; optional --keep-renders debug dump  ~150
tools/compare/browser.ts   N persistent pages on pieces.html; drawQuestion(q) -> {png, frames: FrameMeta[]}; flags      ~110
tools/compare/planes.ts    Chromium PNG -> {r, g, b} Uint8Array planes; Plane, Mask; threshold                          ~70
tools/compare/original.ts  page DisplayList LRU; frame material -> text/lines/formula planes at 3 px/pt (filtering device,
                           text black); region renders for the review page's /api/original (RGB, 2 px/pt)               ~170
tools/compare/ink.ts       crop with zero padding, separable dilation, sparse placement search (nearest first, early exit),
                           unexplained ink, union-find blobs                                                               ~170
tools/look/formula.ts      the formula look: register, banded or full DTW over bit-packed columns, measure, judge; used by
                           the maths check, the maths fallback and the comparison's browser-agreement check                ~180
tools/compare/frame.ts     per frame: words (face-aware, area rule), past (model only), pictures, collisions, formulas as
                           typeset; report items with frame boxes                                                          ~200
tools/compare/report.ts    report shape (counts + failures only); review-list summary and todo marks                       ~90
tools/serve.ts             static files, verdicts (atomic, sorted), /api/original, /api/courses                           ~110
tools/devsite/pieces.html  window.draw(q): frames packed on whole pixels, planes by colour, fonts and images awaited        ~120
```

**Size.** About 1,350 lines, against about 1,450 today. The Python today is compare.py 592, look.py 407, shoot.mjs 55, pieces.html 103, serve.py 121, review.py's comparison parts plus `question_png` about 140, and `run_compare` about 35. Explicit loops replace numpy one-liners, while about 300 lines of special cases go. Named thresholds fall from about 32 (plus 8 literals) to about 15.

**Main types**
- `Plane {w, h, data: Uint8Array}` and `Mask`.
- `FrameMeta {key, clip, origin, objects, formulas}` and `FrameContext`.
- `InkDiff {blobs: {area, box}[], share}`.
- `Report {export, checker, frames: {[side/piece]: {words, pictures, collisions, formulas: {n, bad: Item[]}}}, objects: {n, cleared}}`.

The review list reads failures straight into `todo` marks.

---

## 7. Open questions for the user

1. **One formula look against the print (the maths check's), plus a strict "the browser draws the SVG as typeset" check in the comparison, instead of two looks against the print?** This removes the 555 comparison-only formula flags, mostly crop artefacts. The review page's "look: N formulas drawn unlike the original" would mean a browser fault from then on.
2. **Change the word verdict to the area of unexplained ink, with face-aware tolerance, re-fitted on the review.json verdicts?** The comparison's verdicts change (I expect far fewer flags on OK sides). The fit must keep flagging the known real differences, such as the battery signs 0.4–0.6 em off.
3. **Lines a wider formula pushes past their box (DRIFT 2.25 pt):** keep flagging every one (29 on OK sides now), or only where the overrun meets something?
4. **Comparison timing:** fold it into `--stage all`, so each question is compared as soon as it is exported (about +1 min a course), or keep `--stage compare` as a separate step?

Sources:
- [MuPDF JavaScript cookbook, Advanced (custom Device callbacks, DrawDevice onto a Pixmap)](https://mupdf.readthedocs.io/en/1.26.5/cookbook/javascript/advanced.html)
- [MuPDF release history ("new Device(callbacks)" in wasm)](https://mupdf.com/releases/history)
- [mupdf.js repository](https://github.com/ArtifexSoftware/mupdf.js/)
