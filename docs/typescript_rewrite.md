# The TypeScript rewrite (plan)

The conversion and comparison system moves from Python to TypeScript, run by Node 26. The two goals are
**simplification** and **speed**. It is not a line-by-line port: each part is redesigned around what the code does
today and where it wastes time, and rules fitted to particular questions are replaced by general ones where a general
rule can be stated. Output may change wherever each change is an improvement.

Status: **a plan, nothing built yet** (2026-10-22). It rests on:

- a profile of the converter and the comparison (section 2);
- spikes with MuPDF's JavaScript binding, MathJax and Chromium on the papers themselves (section 3);
- a line-by-line read of every module, in nine parts, kept as appendices in `docs/rewrite/` with file and line
  references, per-rule tables and the evidence for each claim below:
  [a](rewrite/a-pdf-reading.md) PDF reading,
  [b](rewrite/b-rows-and-formulas.md) rows and formulas,
  [c](rewrite/c-latex-and-mathjax.md) LaTeX and MathJax,
  [d](rewrite/d-structure.md) structure,
  [e](rewrite/e-assembly-and-resetting.md) assembly and re-setting,
  [f](rewrite/f-output-and-checks.md) output files and checks,
  [g](rewrite/g-comparison.md) the comparison,
  [h1](rewrite/h1-pipeline.md) the pipeline,
  [h2](rewrite/h2-index-tools.md) the index tools.

The appendices describe the Python as it stood on 2026-10-22; their line numbers drift as it changes.

## 1. Goals and rules

- **Speed.** A warm run of one question in well under a second, one course in seconds, the comparison an order of
  magnitude cheaper (targets in section 2). Fast enough that a full run of every course replaces the sample sweep.
- **Simplification.** Each fact is decided once (rows, formulas, tables, claims), each concept has one implementation
  (one layout model, one re-breaking, one rule-line index, one spatial index), vocabulary is data, and the special
  cases a better data model makes unnecessary go. About 20,000 lines of Python and Node helpers become about 16,000
  lines of TypeScript (section 6). The rule count falls further than the line count: rows, formulas and LaTeX alone
  hold about 460 float literals today, which the general rules of section 5 should bring to 60-80 named parameters
  (an estimate, to be confirmed by the rule census of section 4.11).
- **Output.** Non-identical output is accepted where each difference is an improvement or neutral, judged by cause
  (section 8). The site's dataset format (`docs/data_format.md`) stays the contract with the website and the editor,
  except for the changes of section 9.
- **The project's rules still hold:**
  - general rules only, never code for one question;
  - deterministic output;
  - formulas as LaTeX drawn by MathJax;
  - the printed layout kept, structure added around it;
  - every per-item adjustment editable in the question editor;
  - course facts from `course.json` or measured per document.

## 2. Where the time goes today

Measured on 2026-10-22, while another run shared the machine. The profiles are on N5 Physics 2023 Paper 2's 14
written questions; the course totals come from the courses' `review/*.times.json` files.

| What | Today | Where the time goes |
|---|---|---|
| Per-question stages, warm caches | 12 s for the 14 questions | Formula column alignment (`look.align`, DTW over numpy anti-diagonals) 27%. About 60% is the interpreter, spread flat over lines, maths, layout, tables and runs. MuPDF's C code is about 12%. |
| Same, caches emptied | 62 s profiled | Page reading: PyMuPDF calls plus Python dicts (592,000 `Rect` objects). About 80% is the interpreter. |
| Comparison, Python side | 26 s for the 14 | Word ink matching 30% (246,000 `np.roll` calls on word-sized masks). Formula alignment 14%. Decoding the screenshot PNGs 19%. MuPDF page rasters 14%. |
| Comparison, Chromium | 20 s for the 14 | 36 screenshots a question, each with a fixed cost of 20-33 ms. |
| All 16 courses | about 3,100-3,700 CPU-s of per-question stages | The comparison, at 2-3.5 s a question for 4,900 questions, takes most of a full run's CPU. |
| Heaviest page (Higher 2023 P2 Q9) | about 9 s of PyMuPDF reading calls | Whole-page text redaction takes 40-75 s (kept in a 2.8 GB store across the courses). |
| MathJax | a Node subprocess fed JSON | 6.7 KB of JSON a result; a 168 MB results store. |

**Repeated work.** Much of the time is work done more than once, which a redesign removes whatever the language:
- rows are built three times per region and three more per page;
- `lines.along`, a pure function of a glyph, is evaluated 637,000 times in the 14 questions' run;
- every formula is read twice (`maths.py`, then again by `tex.py`, each with its own rules) and `tex.latex` runs
  three times per formula;
- table grids are found two or three times per region;
- underlines are found three times;
- the formula look runs in the maths check and again in the comparison;
- the export digest is computed six times per question per comparison run;
- `get_image_info(hashes=True)` decodes every picture for fields nobody reads;
- the originals store (AH Mathematics: 222 s a run) is stamped by 42 files, so nearly any edit empties it.

**Targets** (estimates from the spikes and the profile; to be measured as each phase lands):

| Run | Today | Target |
|---|---|---|
| One question, every stage, warm (the fix-and-check loop) | 1-6 s, a 13 s cycle with probes | about 0.1-0.5 s |
| One course's per-question stages, warm | 41 s (N5 Physics) to 78 s (Higher Physics) | under 10 s |
| Every course's per-question stages, warm | about 20 minutes, one course after another | about 2 minutes |
| Comparison, per question | 3.3-3.6 s CPU (1.2-1.4 s of it Chromium) | 0.4-0.6 s CPU |
| Comparison, every course | about half an hour | about 5-6 minutes |
| After a change to the page reader | every page read again: 72-160 s a course, and the heavy page's redaction | the raw trace survives reader changes; retracing every PDF from scratch costs about 4 CPU-minutes |
| AH Mathematics originals | 222 s a run | about 20 s |

## 3. What the spikes showed

These came from scratch installs of `mupdf` 1.28.1 (the official MuPDF binding, WebAssembly; the same MuPDF
generation as PyMuPDF 1.28.2), MathJax 4.1.3 and Playwright's Chromium, on the papers' own PDFs.

| Question | Result |
|---|---|
| Reading a page in one pass | A custom `Device` with `Text.walk` gives every glyph with its *font object*, glyph id, Unicode and matrix, and every path, picture and clip in paint order. **The heavy page** (106,777 paths, 512,000 segments, 20,952 pictures) reads in 2.0 s, against about 9 s for the PyMuPDF calls the converter makes there. The whole 50-page paper takes 2.1-3.8 s, against 11.8 s; N5 2023's 50 pages take 0.9 s, against 2.6 s. |
| Rasterising | WebAssembly is about 1.35× native: 2.0 s against 1.5 s at 3 px/pt on the heavy page, 0.14 s on an ordinary page. |
| Redaction | 100 s in WebAssembly against 75 s native on the heavy page. **Not used at all in the new design.** |
| Filter device (forward only chosen items to MuPDF's rasteriser or its SVG writer) | On the heavy page: text-only raster 1.2 s, text-free raster 2.4 s, a figure's SVG 2.5 s. On an ordinary page, milliseconds. |
| Figure files by replay | 151 of 160 real figures (GC, D&M) rasterise identically to today's files; the other 9 are explained. Line-art figures take a median 0.1-0.4 ms, against 120-280 ms of MuPDF calls per figure today. |
| Originals by replay | 38 of 40 AH Mathematics frames are pixel-identical, at about 10 ms a frame. After rounding numbers, the brotli size matches (116 KB against 114 KB). |
| MathJax in-process | About 2.6-2.8 ms a formula (synchronous `tex2svg` 2.55 ms), against 3 ms plus 6.7 KB of JSON through the pipe today. Start-up 0.2-0.7 s, about 230 MB an instance. 1,500 bank formulas typeset in 2.8 s, all valid. |
| One screenshot instead of three | Layers as colour channels (graphics red, text green, formulas blue, `mix-blend-mode: multiply`), one screenshot per frame: 3.0 s against 7.0-7.3 s for six questions (47 frames). The graphics plane is identical to today's graphics shot; the text plane is within anti-aliasing. Packing a question's frames into one screenshot saves the fixed cost again. |
| Node | Node 26 runs `.ts` directly (type stripping) and has SQLite built in (`node:sqlite`). |

**Gaps in mupdf.js, and how the design meets each:**

| Gap | Answer |
|---|---|
| No glyph outline or glyph-name access | Glyphs are keyed by drawing them alone and hashing the pixels with their ink box. The AGL glyph-name fallback is lost; the migration diff shows whether any name depends on it. |
| No font ascender | Taken from structured-text character quads. |
| Device callbacks see no ActualText, where the papers' tabs live | Tabs come from a structured-text pass over the same display list; font pointers match (35 of 35). |
| No SVG input | MathJax's glyph paths are filled through a `DrawDevice` while walking its in-memory tree, which also puts both sides of the formula look on one rasteriser. |
| Every callback allocates wrapper objects | 1.4 million callbacks are most of the heavy page's 2-3.5 s. Acceptable, given the raw trace is cached. |
| A crash dropping a display list at exit | Objects are destroyed explicitly. |

## 4. The design

### 4.1 One record of each page

- **`traceDoc(pdf)`.** It builds a display list per page and runs one device pass over it, recording:
  - the **op table**: struct-of-arrays of kind, box, enclosing clip/group/mask and matching pop, plus the native
    objects, kept for replay;
  - the **items** each op yields:
    - glyphs as (op, index in its text), with font object, glyph id, Unicode, matrix, nominal 1-em box, ink box,
      colour, alpha, paint order and clip window;
    - path parts as (op, subpath range), with PyMuPDF's re/qu/fill-and-stroke conventions rebuilt (about 40 lines);
    - pictures, image masks, shadings, and white boxes, which are now kept as claimable items.

  A structured-text pass over the same list gives tabs, ascender shares and words.
- **The cache.** The raw trace is cached per PDF as binary typed arrays, keyed by the PDF's content hash, the mupdf
  version and the trace code. It replaces `pages/*.pkl.gz` (260 MB) and the names traces (133 MB), and there is no
  hand-bumped `VERSION`.
- **The readings run on every load, about 1 ms a page:**
  - characters from font and code (encodings, glyph names, Cambria Math italics, ligature splitting, superior signs);
  - **placed by ink** (a glyph whose ink departs from its 1-em box, or whose matrix is flipped);
  - **twins** (bold by overprint, overprints, halos);
  - **pieces** (ligature followers, arrow shafts and heads, two-row ⇌, a lone ⏐, an enlarged en dash as a minus,
    "Il", circled numbers printed or drawn);
  - **visibility** from the paint state: alpha, ignored text, soft-mask contents, the clip in force.

  These five mechanisms replace `_inked` with its font list and 4 px/pt render, `_unflip` with its redaction, the
  duplicate-glyph passes (`_undouble`, `OVERPRINT`, `_halos`), the picture clip heuristics (`SHOWN`, `OWN`, `_Grid`,
  `_clip_states`) and rawdict visibility ([a §4](rewrite/a-pdf-reading.md)).
- **Glyph names.**
  - The key is (font object, gid) drawn at a fixed matrix, hashed with its ink box; the vote key adds the advance.
  - The names table is merged from the PDFs' summaries at run start; there is no `names.json`.
  - Subset attribution is exact, so the SVG position matching in `names.py`/`fonts.py` and its VERSION 13-14 logic
    go, and most of the 21 hand-named "positions" should too. This should fix the known issue "glyphs attributed to
    the wrong subset".
  - `shared/glyph_names.json` is re-keyed once: a small Python dump of the current traces gives (page, x, y, old
    key) per glyph, which the new trace matches by position. The new table goes in a new file until Python is
    retired.
- **Faces** (serif or sans digits and letters, MathType's anonymous fonts) are decided once per font object at trace
  time, not per formula at 50 ms each.
- **The page model** is struct-of-arrays with each glyph's along and across extents precomputed. It has:
  - a direction id, and character-class bits from one generated table, replacing Python's Unicode predicates;
  - **rows and words built once per page** with one sort;
  - **one spatial index** (`PageIndex`), replacing nine ad-hoc ones;
  - **one rule-line index**: collinear pieces chained, stepped bars, pieces end to end, replacing about seven
    definitions ([d §3](rewrite/d-structure.md)).
- **Document measures** (profile, text profile, furniture, totals) come from one pass over the page rows, kept as
  one small stamped record per document.

### 4.2 Claims: every item owned once

Today the order in which items are claimed is real but implicit: it is spread over about a dozen modules,
recomputed in places and patched after the fact (`texts - tables_d - formula_d`). Furniture reasons are read back as
strings in three modules. ([d §1](rewrite/d-structure.md) has the full order.)

- **The ledger.** Per page there is an owner (`Int32Array`) and a reason (`Uint8Array`) for each glyph, path part
  and picture. `claim()` refuses an item already owned and records the conflict. Claiming a glyph also claims its
  ring, and a drawn pseudo-glyph claims the drawing it came from.
- **The order, in one function:**
  1. furniture (document level, read-only);
  2. slots;
  3. region membership (one winner);
  4. table and scheme rules (one pass, with the scheme flag);
  5. formulas;
  6. underlines and rings, among unclaimed rules;
  7. answer lines, boxes and working notes;
  8. text;
  9. figures (drawings, pictures, text drawn into them);
  10. objects: cells, option letters, figure labels, option groups.

  Shared draws, such as a column rule running through two parts' regions, are listed apart from claims.
- **What it removes:** the second and third grid and underline passes, the `exclude`/`taken`/`keep` parameters,
  assembly's `_claims` and `_drawn` record, and most of coverage's own region logic. Coverage becomes a scan of the
  ledger, and stronger: every item must be held by an exported object, not merely lie in a region.

### 4.3 The index as the first stage

Today the index tools read the PDFs through MuPDF's word list and up to four more passes per page, separately from the
converter, and `spec.py` then repairs their boundaries (about 230 lines). So the index reviewed in `git diff` is not
the set of regions that gets converted. Of the 28 `parts_overrides.json` entries, 18 exist because the word list
garbles labels that the converter's named glyphs read correctly ([h2](rewrite/h2-index-tools.md)).

- **One model.** The index is the first stage on the same page model. It stays an explicit command writing committed
  files, because the paid classification is keyed on part labels and the diff is the human checkpoint. Index files
  are rewritten only when their content changes, and stamped by content.
- **Repairs folded in.** `spec.py`'s repairs become the index's own rules:
  - **rule A**: continuation pages are cut under the page's furniture;
  - **rule B**: a region starts at the top of its first line's ink, or at a row rule between, and never cuts an item.
- **Twelve general rules (G1-G12)** replace about 30 question-tuned ones. Examples:
  - numbers on glyph runs;
  - one number style and column per document;
  - an empty region is no region;
  - one row-rule model;
  - measured label columns;
  - labels by sequence with schemes aligned to the paper's part tree;
  - one marks reader shared with the converter's slots and with facts;
  - furniture defines the content area.

  Overrides fall from 30 entries to about 7 (mostly genuine misprints), each with a required `why`.
- **The same document pass** also runs facts, supplementary sheets and credits.

### 4.4 Structure

- **Per region, in the claim order:**
  - tables found once, before formulas;
  - sections built with each line's right edge known (cells first), so `sections.fit` and the second
    `_section_object` call go;
  - runs with packed attributes;
  - options by *cells*: each object goes to the option cell it overlaps most, replacing `REACH`, `JOIN` and
    `_cluster_rows`, while `split_letters` goes because lone letters never join text;
  - figures clustered on the page index.
- **One grammar each** for part labels (six today) and for marks (about nine formats today). The marks are attributed
  to parts by one rule shared with facts.
- **Scheme headers by phrases.** A scheme header is recognised by title *phrases*, not words. This drops
  `CONNECTIVES`, the "awarded for" exception and the capital test. The header band is the table row whose text is
  all titles, plus its shading.

### 4.5 Formulas: one tree, one printer, one settings function

Today `maths.py` finds fractions, limits, labels and scripts only to decide which glyphs form a formula. `tex.py` then
re-derives the structure from the unsnapped page glyphs with a second rule set: about 15 rules exist twice with
different constants, and the integral gap, the tall-bracket threshold and the arrow runs disagree between the two
([b C2](rewrite/b-rows-and-formulas.md), [c §1](rewrite/c-latex-and-mathjax.md)).

- **One tree.** The reader builds a typed tree: row, fraction, root, overline, fence, matrix, big operator with
  limits, arrow with labels, vector, accent, cancel, case fraction. `latex(tree)` prints `{tex, expect}`, with each
  glyph's expected place in MathJax's structure taken from its tree path through one role table, shared with the
  walk of MathJax's output.
- **Eight general ideas.** About 50 question-citing rules come down to these, which replace about 25 special cases
  and 15 duplicate implementations ([b C1](rewrite/b-rows-and-formulas.md)):

  | Idea | What it replaces |
  |---|---|
  | rows once per page | every row rebuild, and the `round(y, 1)` row keys |
  | one script relation | lines' attachment, `_raised`, `with_scripts`, `level_subscripts`, tex's `_levels` |
  | the maths axis | `OWN_ROW`, the construct home windows, `BRACKET_DRIFT`, the big-operator drop |
  | anchor assignment by cost | `LINKED`, `_first_line`, `hangs`, `TEXT_APART`, `scripted` |
  | rule classification | bars, underlines, overlines, arrow shafts (the circled-number exclusion becomes "a rule ending in an arrowhead") |
  | a drawn-character table | brackets, moduli, slashes, cancels, radicals |
  | grow and connected components | ten hand-written loops |
  | size levels from the measured script share | `FULL`, `MAIN` and about ten bare `0.8`s |

- **Settings measured, not searched.** `formulaRun(formula)` is memoised and shared by the maths check and the export:
  - measured from the PDF: size, `ss`, `num`, `arrow`, `digits`, `letters`, and **`sy` from the text matrix itself**;
  - fitted by least squares: only `rel` and `bin`.

  `repair.py`, its store and the look-driven retry go. Of 245 live `sy` values, 179 are on formulas the PDF does not
  scale (the retry squashed glyphs to hide TeX's taller fraction stacking and deeper script drops), while 1,708
  formulas that are printed scaled carry none ([c §4](rewrite/c-latex-and-mathjax.md); decision 3 below).
- **MathJax in-process, one instance per worker.** `mjtune.js` becomes `install(MathJax, glyphs)`, returning
  `{setStyle, settings, typesetOne}`, shared by the converter and the editor (the site's pages draw the cached SVGs).
  With style settable in process, `fit_mathjax` no longer spawns a process per evaluation. The calls are synchronous
  `tex2svg` after the Termes ranges are preloaded, memoised in memory, with a small content-addressed SQLite store.
- **The formula look** fills MathJax's paths through MuPDF (section 3) and aligns columns with a typed-array DTW over
  bit-packed columns: about 0.3 ms a formula for the alignment, against about 20 ms today.
- **Hand and model answers** (`maths_hand.json`, `maths_model.json`, kept as they are) are matched by exact key, else
  one-to-one by overlap. The paid asker sits behind a `maths_failing.json` hand-off; no paid runs are planned.

### 4.6 Assembly, schemes and re-setting on the site's core

- **One layout model.** `layout.py` goes: the converter imports `site/js/core/layout.js`. The core gains a measure
  hook (for the layout check's printed widths), `wordsOf`, `textBox` (one height, where today there are three) and
  unit-size formula entries.
- **Shared with the editor:**
  - `rebreak.js` (moved from `edtext.js`): re-set paragraphs follow the editor's rule and never move words across a
    forced break. Today the 126 re-broken paragraphs lose any they had.
  - `compact.js`: one recursive push-down for frames, cells, option groups and tables. It replaces five copies,
    including `export._grow` and the editor's.
  - `frame.js`.
- **An intermediate representation with immutable printed boxes.**
  - `from` leaves the output (decision 2).
  - Cell membership is decided once, *after* figures are formed, so a figure in a table cell becomes the cell's child
    with its own labels. Today, 55 of 169 scheme figures in Higher Physics have their labels as cell texts.
  - Formulas are resolved once per question.
- **One scheme grid per scheme page.** It gives the frame origin, the table's own rules, crossing rules, edge
  snapping, the outer margin and the header's left rule. It replaces two `MARKS_COL` values (50 and 80), two "own
  rules" rules (0.6 of the page against 0.9 of the table) and two rule-joining tolerances.
- **Re-setting:**
  - one room computation;
  - one fit decision instead of four modes;
  - the Imprint papers' grid measured from the newest paper, not 25/50/79/101 pt;
  - the code-size pre-pass dropped (only two sides scale, by 0.2-0.4%);
  - overlaps checked at every level, cells and groups included.

### 4.7 Writers by replay: figure files, originals, layers

- **A figure file** is the figure's claimed ops replayed into MuPDF's own SVG writer. Clips, groups and masks open
  only around drawn content, and text is drawn as paths. There is no redaction, no copying pages into scratch
  documents, and no parsing MuPDF's SVG back to subtract other objects' lines. MuPDF still does the interpreting,
  image encoding, shadings, masks, patterns and blend modes, all present in the papers
  ([f §1](rewrite/f-output-and-checks.md)).
- **What this fixes:** the known issues "a formula's stroke drawn twice inside a figure" and "figure files keeping
  other objects' lines", because a figure draws only what it owns.
- **The PNG fallback** is decided by payload (an SVG over about 2 MB) rather than by 5,000 drawings. CMYK pictures are
  converted once per document, not once per figure.
- **Originals** (AH Mathematics) are each frame's claimed glyphs, paths and pictures replayed. About 300 lines of
  matching records back to MuPDF's SVG go.
- **The text-only and text-free layers** (the comparison, faces) come from the filter device. The 2.8 GB of redacted
  layer stores go.
- **What stays on disk:** only figures holding pictures (where encoding dominates), keyed by content.

### 4.8 Checks

- **Coverage** reads the claims ledger (section 4.2).
- **Writer checks go** by construction: the figure-file check and the originals check. `_unread` and "maths left as
  text" become lookups in the ledger.
- **The maths check** reads the formula run's verdicts and writes nothing back.
- **The layout check** uses the core's `place()` with the printed-font measure.
- **Dead code goes** (`_overlap`, coverage's unread `slots`), and so does coverage's marks check, which duplicates the
  structure check's.

### 4.9 The comparison

The largest single cost today, and the first to move (phase 3, below). The detail is in [g](rewrite/g-comparison.md).

- **The process.** One Node process owns it, with persistent Playwright pages on `pieces.html` (all fonts preloaded,
  images awaited) and `worker_threads` that decode and compare while the next question is drawn. There are no PNG
  files and no HTTP server.
- **One screenshot per question.** The frames are packed on whole pixels, with the layers as colour channels:
  graphics red, text green, formulas blue. Underlines go to graphics, as the original prints them; white text becomes
  ink, so `LIGHT` goes.
- **The original** is drawn per frame by the filter device from the frame's claimed items: text black, line art apart,
  formulas apart, all only where a check needs them.
- **Kernels in typed arrays:**
  - word placement by a sparse search with early exit (under 1 ms a dense word, against about 3 ms);
  - DTW over bit-packed columns;
  - union-find labelling;
  - collisions as one AND of planes.
- **One ink-difference primitive.** A word fails where its unexplained ink holds a mark of a given area. The tolerance
  is face-aware: strict where the paper printed the face the site draws, loose for another face, fitted on the review
  verdicts. This one rule replaces `CLEAR`, `TINY`, `SYMBOL_DRIFT` and `SYMBOL_CLEAR`, `LINE_PAD`, `MATHS_PAD`,
  `MATHS_OVERHANG` and the formula marks count (decision 6).
- **One formula look**, the converter's. The browser check becomes "the browser drew the SVG as typeset". Of today's
  1,071 comparison formula flags, 555 pass the maths check's look; most are crop artefacts from the browser crop
  taking in neighbours' ink.
- **Slots** are checked without pixels, by `scheme.js`'s `filled()` under Node. The figure branch goes:
  `look.pictures` and the far-label flag already cover it.
- **Reports keep failures only**, and the review list turns them into marks directly.

### 4.10 Run model, reports, caches

- **The main thread** handles the course object (no `COURSE` global), selection, course preparation, the pool, a
  watchdog, progress and the review list.
- **Workers:**
  - persistent `worker_threads`, each with mupdf, MathJax and the course data loaded once and an LRU of a few
    documents;
  - their number bounded by memory (about 230 MB of MathJax each, and WebAssembly heaps do not shrink): about 8 on
    this 15 GB machine, recycled after some papers;
  - a task is a paper (question paper and scheme);
  - a question is a `QuestionContext` of lazy, memoised, individually timed nodes (spec, items, slots, sections,
    formulas, assembled, re-set, figures, export, comparison).

  Assembly and re-setting return new objects, so today's fixed stage order and the "sections before assembly" rule
  go.
- **Limits.** One watchdog for every task kind: an overrun calls `worker.terminate()` (it stops a synchronous loop)
  and is recorded as that question's failure, naming the node. The `SIGALRM` mechanisms go, along with the bug where
  `--limit` reaches only single-paper runs.
- **Reports** are one SQLite file per course (`review/reports.sqlite`: runs, reports with cause codes, times per node,
  digests), written by the main thread, one transaction per paper. It replaces 34,409 small JSON files.
  - `--failed`, failures by cause, staleness and the review list become queries.
  - The review page reads reports through the server.
  - Document loading is timed apart from questions, so the heaviest questions are real ones. Today 130 of 160
    "heavy" entries are a paper's first question.
- **Caches.**
  - **Kept:** the raw trace, one small record of measures per document (it spares a single question's run a pass
    over its whole documents), MathJax results and figures with pictures, all keyed by content.
  - **Dropped:** the distinct-ids store (merges become data), the repair store, the layer stores and the originals
    store.
  - **Stamps per record.** A record is never wiped by a whole-table stamp change, so two sessions with different code
    no longer empty each other's caches.
  - **Separate locations.** The new code keeps its caches apart from Python's.

### 4.11 Diagnosis

Two thirds of AH Mathematics' 1,195 onboarding commands were one-off probes into the converter, so `explain` grows
into the run's own context, usable from the command line and from a REPL. It answers by question, by place or by
object id:
- `formulas` (with the reading tree);
- `glyphs` (each with its owner);
- `claims` (every item of a region by owner, unclaimed ones listed);
- `rows`;
- `reset` (printed against re-set widths);
- `why <selector>` (the rule decisions that touched it, each measurement against its threshold, from trace hooks that
  cost nothing when off);
- `diff <snapshot>`, `--json`, and `--svg` (an overlay coloured by owner).

**A rule census** records which items each rule changed over a full run. A rule firing for three formulas or fewer is
a candidate for a general mechanism or a hand fix.

### 4.12 Vocabulary as data

`shared/vocabulary.json` holds what is now scattered in code:
- part-label families;
- scheme header titles (phrases);
- margin words;
- fixed phrases, with scope and terminator;
- working notes;
- footer and "continued" phrases;
- EITHER/OR phrasings;
- source stamps;
- command words per family;
- the character tables (Greek-as-Latin twins, lookalikes, complete Wingdings tables, checked against sqa-font's
  coverage).

Course additions go in `course.json`. A new subject then adds data, not code.

### 4.13 What stays in Python

- **Classification:** classify, batches, reports, itemstats, check, taxonomy.
- **The font pipeline:** sqa_font, trace_font, glyph_compare, mathjax_glyphs, fonts (fontTools).
- **Tools independent of the converter:** `site/build.py`, `site/hide.py`, `site/publish.py` (the deploy); derotate
  and to_a4 (one-off PDF fixes); answer_space.

**The JSON files both sides read stay stable while both run:**
- `course.json`, the index files, the classification files, every `*_overrides.json`;
- `testset.json`, `maths_hand.json`, `maths_model.json`, `answer_space.json`;
- `shared/mathjax/*`, `site/fonts/metrics.json`;
- the development export.

Classification reads the development export, so the first of today's two `export_site` runs goes (decision 9).

## 5. Rules that generalise

The appendices list every question-tuned rule with its commit and a verdict: KEEP, GENERALISE or DROP. In summary:

| Area | General rules that replace question-tuned ones |
|---|---|
| Page reading [a §5](rewrite/a-pdf-reading.md) | **Placed by ink** for any font (replaces `INK_FONTS=("mathphys",)` with its render, and the flipped-glyph redaction). **Twins** (`DOUBLE`, `OVERPRINT`, `HALO`). **Pieces** (MT Extra ⇌, "¾" against an arrow). **Visibility** from the clip in force (`SHOWN`, `OWN`). Exact subsets (names VERSION 13-14, most "positions"). RSC arrows as hand-named keys. Faces per font object. |
| Index [h2 §5](rewrite/h2-index-tools.md) | G1-G12: number runs ("31.The", "17 ."), one number style per document, Paper 2 from the series' `mcq`, empty regions dropped, one row-rule model, measured label columns, labels by sequence and schemes aligned to the paper (the `[A-E]` key letters and the `[A-D]` sub-items from data), set-up lines naming later questions, one marks reader, furniture as the content area, vector column dividers, a line's ink. Overrides 30 → about 7. |
| Structure [d](rewrite/d-structure.md) | Claims; rule lines; header phrases; one run-on mechanism for fixed phrases; option cells; sections with known edges; a marks attribution shared with facts; the answer-space edge measured; equal-height uprights joined only in schemes. |
| Formulas [b C1](rewrite/b-rows-and-formulas.md), [c §7](rewrite/c-latex-and-mathjax.md) | The eight ideas of 4.5; numerator and denominator by ink, not three font-box allowances; the arrowhead test for the circled-number case; tex's duplicate finders dropped; `sy` from the matrix; `LARGE_OP`, `TFRAC` and the sized-bracket heights derived at start-up from the tuned MathJax; `\prescript` emitted from the tree. |
| Assembly and re-setting [e](rewrite/e-assembly-and-resetting.md) | A frame clips everything to its region; the scheme grid per page; junctions marked at page reading; containment after figures; forced breaks kept (the lone "or"/"and" rule goes); one fit decision (`FIT_BESIDE`); the Imprint grid measured; marks columns measured. |
| Writers [f](rewrite/f-output-and-checks.md) | Replay replaces every box-matching constant: `OTHER_PAD`, `SAME_BOX`, `HELD`, `SAME`, the picture-reach exceptions, originals' `NEAR`/`BOLD`/`SLOT_PAD`. The PNG fallback by payload. |
| Comparison [g §3](rewrite/g-comparison.md) | One ink-difference primitive with face-aware tolerance; one formula look; `SHIFT_X` folded into one placement search stated in pt. |
| Pipeline [h1 §2.7](rewrite/h1-pipeline.md) | Facts' three mark branches as one condition (checked identical on all 16 courses); the stem-mark rule made general (it fixes AH Chemistry 2014 Q8/Q9, section 10); `MAX_PAGES` a warning, not a silent cap; one heavy-figure decision. |

Each generalisation lands as its own change, with its census and its diff read class by class (section 8).

## 6. The new code

The new code lives in `pipeline/` at the repository root. It is TypeScript that Node runs directly, with no build
step, written for type stripping: no enums or namespaces, `import type`, `.ts` in import paths,
`erasableSyntaxOnly`. `tsc --noEmit` checks it (`npm run check`), and units run with `node:test`.

The site's core stays plain JavaScript with `.d.ts` files, so the browser bundle needs no build step. The packages
pinned are `mupdf` 1.28.1 and `typescript` as a development dependency.

```
pipeline/
  core/       course.ts (a Course object, no COURSE global), store.ts (stamped records), spatial.ts, geom.ts,
              json.ts (canonical writer), py.ts (Python-compatible round/median, for validation), vocabulary.ts
  pdf/        trace.ts, raw.ts, read.ts (the five reading mechanisms), names.ts, symbols.ts, faces.ts, replay.ts
  text/       rows.ts, chunks.ts
  measures/   document.ts (profile, text profile, furniture, totals)
  index/      questions.ts, scheme.ts, labels.ts, parts.ts, facts.ts, supplements.ts, credits.ts, write.ts
  structure/  rulelines.ts, claims.ts, regions.ts, slots.ts, tables.ts, answers.ts, sections.ts, runs.ts,
              options.ts, figures.ts, region.ts (the claim order)
  maths/      rules.ts, drawn.ts, constructs.ts, formulas.ts, tree.ts, latex.ts, settings.ts, mathjax.ts, answers.ts
  assemble/   ir.ts, frame.ts, schemegrid.ts, scheme.ts, spaces.ts, question.ts
  reset/      reset.ts, rooms.ts, overlaps.ts
  render/     ops.ts, svg.ts (figure files), originals.ts, layers.ts, cmyk.ts
  checks/     coverage.ts, layout.ts, maths.ts, structure.ts, reset.ts
  look/       formula.ts, ink.ts
  compare/    run.ts, browser.ts, planes.ts, original.ts, frame.ts, report.ts
  run/        cli.ts, pool.ts, worker.ts, context.ts, reports.ts, progress.ts
  tools/      explain.ts, regress.ts, serve.ts, export-site.ts, fit-mathjax.ts
  test/
site/js/core/ layout.js (+ measure hook, wordsOf, textBox), maths.js, mjtune.js (install / typesetOne), rebreak.js,
              compact.js, frame.js, piece.js, scheme.js
shared/vocabulary.json
```

| Area | Python today (lines) | TypeScript (estimate) |
|---|---|---|
| PDF reading, names, measures, core | about 2,600 | about 1,800 |
| Index tools, with spec's repairs | about 2,150 | about 1,650 |
| Structure, with claims | about 3,150 | about 2,450 |
| Rows, formulas, LaTeX, MathJax, settings | about 4,400 | about 3,200 |
| Assembly, schemes, re-setting, the layout twin | about 2,330 | about 1,400, plus about 350 moved into the site's core |
| Figure files, originals, checks, export, review | about 2,200 | about 1,350 |
| Comparison | about 1,450 | about 1,350 |
| Run, regress, explain, the site export, server, catalogue, facts, supplements, credits | about 3,000 | about 2,800 (adds the watchdog, database and traces) |

The areas overlap a little (`common.py`, `spec.py`). In all, about 20,000 lines become about 16,000.

## 7. Migration plan

Python stays the production system until the TypeScript one matches or beats it course by course. The two never share
caches: Python's stores empty themselves when their stamp differs, and would be wiped.

**Phase 0: before starting (Python; small).**
- Settle the decisions of section 12.
- Persist the identical-question merges as reviewed data (`classification/identical.json`). Today 13 of 371 merges
  are decided by a `difflib` ratio and many sit within a few hundredths of a threshold, so a port that differed
  slightly would shift question ids, which are public in share links.
- Freeze rule work in the Python converter (fixes only, each listed for porting).
- One last full run and comparison of every course, one course at a time, then
  `regress.py save py-final --every-course`.
- Dumps of intermediate states for every course's test set: sections' text with formulas, each formula's LaTeX and
  box, objects before and after re-setting. These are made by a small script in an isolated copy of the repository,
  as the profile of section 2 was, so that no cache is emptied.

**Phase 1: foundations and the page record (about 2,400 lines).**
- **Build:**
  - `core/`, `pdf/`, the raw trace cache and the glyph-name re-keying;
  - `regress` able to import Python's snapshot and diff by value;
  - an `explain` skeleton (a region's items with owners).
- **Validate:** the new page model against Python's page caches for every PDF of every course (characters, positions
  to 0.01 pt, boxes, sizes, fonts and flags, drawings' kinds and boxes, pictures). Expected differences: exact
  subsets, visibility, inked and flipped glyphs.
- **Exit:** every difference classified as accepted or fixed.

**Phase 2: rows, measures, furniture and the index (about 3,000).**
- **Build:** rows, chunks, rule lines, document measures, furniture, the index stage with facts, supplementary sheets
  and credits.
- **Validate:** against the committed index files of all 16 courses. Part trees must stay identical except accepted
  fixes, because they key the paid labels: the 18 garbled-label overrides should become unnecessary, and the AH
  Chemistry 2014 labels should appear. Measures and furniture are checked against Python's.

**Phase 3: the comparison (about 1,400). The first payoff.**
- **Build:** `compare/`, `look/`, `pieces.html` reworked, running on Python's development export (its regions,
  printed formula boxes and slots). It replaces `convert.py --stage compare` as soon as it agrees.
- **Before the claims exist** (phase 4), the original side is the text-only or text-free layer from the filter
  device, cut to the export's regions with phase 2's furniture painted out, as today but with no redaction; it moves
  to each frame's claimed items in phase 6. The formula look against the print stays in Python's maths check until
  phase 5; here the comparison checks that the browser drew each formula as typeset (decision 6).
- **Validate:**
  - against Python's comparison reports and the review verdicts, on which the area threshold is fitted (sides marked
    OK must not be flagged; known real differences must be);
  - time per question against the target.

**Phase 4: structure (about 2,500).** Claims, regions, slots, tables, answer space, sections, runs, options and figure
grouping. Text cannot be claimed before formulas, so the nine courses that read none (Computing Science, Graphic
Communication, Design and Manufacture: `"formulas": false`) are validated first, complete: by the phase-0 dumps for
their test sets, then by object-level diffs over every question. The seven formula courses follow in phase 5.

**Phase 5: formulas (about 3,000).** Drawn characters, rule classification, the tree, extent, LaTeX, settings,
in-process MathJax, answers and the formula look, and with them the structure of the seven formula courses.
Validated:
- formula by formula against Python (matched by page and box);
- against the maths check's counts (`formula-quality-status`);
- with contact sheets of every changed formula;
- with the rule census.

**Phase 6: assembly, schemes, re-setting, writers, checks, export (about 3,500).**
- **Build:** every course converted by TypeScript end to end and compared.
- **Validate:** `regress diff py-final` read class by class (section 8).
- **Exit:** every class accepted, and every check's counts at least as good as Python's.

**Phase 7: cut-over (about 800, plus deletions).**
- `export-site.ts` replaces `export_site.py`, and classification reads the development export.
- The development server moves to Node, and the review page reads reports from the database.
- Then delete the Python converter, the index tools, their tests, the layout twin and its fixtures.
- Rewrite `docs/converter.md`, `docs/adding_a_course.md`, the README and `docs/data_format.md` for the changes made.

**Effort.** Very roughly two to three weeks of sessions, most of it in validation (reading diff classes) rather than
writing code. Phases 1-3 are about two fifths of the code and already deliver the comparison's speed-up.

## 8. Validation

- **Oracles:**
  - Python's final run (the export, every stage report, the comparison reports and the index files), imported into
    `regress`;
  - the phase-0 dumps of intermediate states;
  - the committed index files;
  - the review verdicts in each `review.json`, for the comparison's threshold.
- **Diff by value**, not bytes:
  - numbers equal within 0.01 pt by default, with integers and floats treated alike;
  - text, LaTeX and check verdicts always shown;
  - figures compared by a small raster digest when their bytes differ.

  Python and JavaScript differ in JSON number formatting, `round` (half to even), Unicode predicates, `\s` and `\d`,
  and the order of integer-like keys. `core/py.ts` emulates Python's where a diff must be clean during validation;
  the final format then follows JavaScript ([a §7](rewrite/a-pdf-reading.md), [h1 §2.8](rewrite/h1-pipeline.md)).
- **Differences are read by cause.** An accepted-differences file names each class already reviewed (pattern and
  reason), so each diff shows only what is new. A change is accepted where it is an improvement or neutral; visual
  classes go on contact sheets.
- **The user reviews only what stays flagged** on the review page, as now.
- **Part labels.** The classification's part labels must stay identical. Any change to a part tree is shown as
  breaking and needs an explicit yes.

## 9. Output changes proposed

Each needs the user's agreement (section 12). Each is an improvement by the format's own rules, and the site is not
public, so there are no migrations.

1. **`from` leaves every object.** Nothing in the site or the review page reads it; it is about 11% of the question
   JSON.
2. **The development export's working keys** move to a sidecar `q/<id>.work.json`, so the public file is the
   contract as it stands.
3. **Formulas:**
   - `sy` measured from the text matrix (kept where 5% or more);
   - optionally, a per-document vertical style for the Word-equation schemes (numerator and denominator shifts,
     script drops), which the editor applies to new formulas there;
   - serif digits drawn at their printed size (the bug of section 10);
   - case fractions emitted as written, not rewritten into `\prescript`.
4. **Editable settings.** `ss`, `sy`, `digits` and `letters` become editable in the formula popover (a stepper and a
   switch, about 20 lines), as the project's rule on per-item adjustments requires; today they are carried through
   untouched.
5. **Re-setting:** re-set paragraphs keep forced breaks; a figure in a table cell becomes the cell's child; shading
   in scheme pieces becomes rect shapes, as the header's already are.
6. **The comparison:** the verdicts change (one formula look; the area rule; reports keep failures only). The review
   page's flags then mean something narrower and should be far fewer on sides already marked OK.
7. **Index files.** One index file per paper (questions, key, scheme rows and parts) rounded to 0.01 pt, instead of
   three with float noise.
8. **Optional, later:** one shared glyph sheet for formula SVGs (`<use>`), saving about 57 of the 79.5 MB of formula
   SVG in `site/data`.

## 10. Bugs found in the current system

Found while reading. The rewrite fixes each; the first two affect the site now and could be fixed in Python first.

**Checked:**
1. **Serif digits are drawn about 9% too large where a formula's numbers are as big as its letters** (`num` 1).
   `mjtune.js` scales every digit by `num / number`, but only the house font's digits are pre-scaled by `number`
   (`mathjax_glyphs.py`). Termes's serif digits are not. This affects 2,478 distinct formula jobs: AH Mathematics
   1,677, AH Physics 549, Higher Physics 169, AH Chemistry 42. Neither check sees it: the size test allows 1.3× and
   the look 0.15 em.
2. **AH Chemistry old 2014 P2 Q8 and revised 2014 P2 Q9** print "(a )" with a space, which the parts index never
   read. `facts.py`'s stem rule then made each question one part. Both are on the site with only parts (b) to
   (b)(iii), every part's marks null.

**Reported by the analysis, not re-checked:**
3. `--limit` is ignored by runs over several papers: the workers get `QUESTION_LIMIT` (`convert.py:376, 430`).
4. `heavy.json` lists document loading, not heavy questions: 130 of 160 entries are a paper's first question.
5. **Re-setting:**
   - re-broken paragraphs lose their forced breaks (`reset.py:143`; 126 paragraphs);
   - the overlap check never looks inside tables or groups (`reset.py:702`).
6. **Figures in scheme table cells** have their labels taken as cell texts: 55 of 169 scheme figures in Higher
   Physics.
7. `prescripts()` rewrites case fractions `{}^{1}/_{2}` into `\prescript{1}{}{/}_{2}`: 11 formulas.
8. **Stale or unstable comparison results:**
   - the comparison's stamp leaves out `look.py`, `scheme.js`, the font files, the page and drawing code and the
     PyMuPDF version, so stale comparison reports are trusted;
   - `pieces.html` marks itself ready before images and the code fonts load;
   - the ruled answer space (`.aspace`) is hidden in neither layer, so its lines count as text ink.
9. **Index tools:**
   - `marking.py` accepts answer letters A-E whatever `course.json`'s options;
   - `parts.py:675` cuts sub-items only for A-D;
   - `parts.py:36`'s control-code bracket branch is dead;
   - `widened()` pays a rawdict extraction on every modern page and widens nothing.
10. **Waste that is cheap to remove if Python lives on a while:**
    - `get_image_info(xrefs=True, hashes=True)` decodes every picture for unread fields (`page.py:698`);
    - `get_text("dict"/"rawdict")` decodes images too (145 ms against 2 ms a page);
    - reports are written by `json.dump`'s pure-Python encoder (5.5× slower than `json.dumps`);
    - `_rgb_pictures` re-encodes every CMYK picture once per figure;
    - the export digest is computed six times per question per comparison;
    - `cmp/orig/*.png` is written and never read.

## 11. Risks

- **Review time.** Generalised rules change output across about 4,900 questions. Reading diff classes is most of the
  work.
  - Mitigation: changes grouped by cause with the census, contact sheets, and comparison verdicts, so the user sees
    only what stays flagged.
- **Memory.** The machine has 15 GB and has crashed under parallel runs.
  - Mitigation: workers bounded by memory and recycled; one course at a time stays the rule until measured.
- **A moving target.** Python rule work during the migration must be ported twice.
  - Mitigation: freeze it (phase 0), or finish a course's rules in Python before its phase.
- **mupdf.js:**
  - the callback cost on huge pages (cached raw trace);
  - the crash dropping a display list (destroy explicitly);
  - anti-aliasing a little different from native MuPDF (the comparison is re-baselined once);
  - no glyph-name fallback (the migration diff shows any name lost).
- **Classification keys.** Part labels must not change silently (section 8).
- **Merges on knife edges.** Persisted as data before the port (phase 0).

## 12. Decisions for the user

Recommendations in **bold**. The ones marked † change what the site shows or how the user works.

1. † **Timing.** Freeze Python rule work and start now; onboard Biology on the new pipeline after phase 6. The
   alternative, onboarding Biology in Python first, means porting its rules again.
2. † **Output changes 1, 2, 5 and 7 of section 9: yes.** The glyph sheet (8) later.
3. † **Formula sizes.**
   - `sy` from the text matrix: **yes**, at a 5% threshold.
   - A per-document vertical style for the Word-equation schemes: **yes**. Otherwise about 180 formulas that pass
     today only through the squash fail the look again.
4. † **Serif digits.** Fix in Python now (2,478 formula jobs change), or leave for the rewrite. **Now**, since the
   site shows them.
5. **The four formula settings editable in the editor: yes** (the editable-adjustments rule).
6. † **The comparison.** One formula look, the area rule fitted on the review verdicts, failures-only reports and the
   comparison run per question as part of the run: **yes**. A line pushed past its box by a wider formula flagged
   only where the overrun meets something: **yes** (29 such flags on sides marked OK today).
7. **Reports in one SQLite file per course** (the review page reads them through the server): **yes**. The
   alternative is one JSON file per question.
8. **Identical-question merges** persisted as reviewed data: **yes**.
9. **Classification reads the development export**, dropping the first `export_site` run: **yes**.
10. **A full run of every course replaces the sample sweep** once it takes about two minutes: **yes**. Keep `--sample`
    for the first run of a change.
11. **On a timeout or exception,** record it as the question's failure and continue, exiting with an error: **yes**.
    The alternative is stopping the run, as now.
12. **Glyph names re-keyed** to drawn keys in a new file: **yes**. Votes per course, as now: **yes**.
13. **Formulas drawn as outlines** (AH Mathematics 2018-2019, a course shown from its originals): **stop looking for
    them** for the paid fallback, which is not planned. They stay figures.
14. **`text_overrides.json`** (one entry): **carry it over as is.**
