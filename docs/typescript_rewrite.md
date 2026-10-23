# The TypeScript rewrite (plan)

The conversion and comparison system moves from Python to TypeScript, run by Node 26. The two goals are
**simplification** and **speed**. It is not a line-by-line port: each part is redesigned around what the code does
today and where it wastes time, and rules fitted to particular questions are replaced by general ones where a general
rule can be stated. Output may change wherever each change is an improvement.

Status: **stages 0-2 done; stage 3 (formulas) next** (2026-10-23). The site still serves the Python converter's
export until the cut-over (stage 5). Written 2026-10-22 and revised four times the same day with the user's answers:
- the rewrite comes before any new subject;
- the whole conversion is finished before the site goes public;
- no working conversion has to be kept along the way.

Every question is answered (section 15); section 14 explains the ones that needed measuring.

**The detailed design** for implementation is in [`docs/rewrite/design/`](rewrite/design/README.md): the contract
(`architecture.md`), one file per area with files, types, algorithms, constants, real-paper measurements, tests and
tasks, and one ordered task list across the stages. Where a detail there differs from this plan, the design is the
later word. One such difference: the reports database lives in `courses/<course>/pipeline/`, not `review/`.

It rests on:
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

- **Priority and done.** The rewrite comes before any new subject (Biology waits). It is done when:
  - every course is converted by the new pipeline and its differences from Python's last run are accepted;
  - the known issues of section 7 are handled;
  - the site is exported from the new pipeline;
  - the Python converter is deleted and the docs are rewritten.

  The site goes public only after that.
- **No working conversion on the way.** Python's last run is captured first as the oracle; after that nothing has to
  keep running. Stages are ordered for simplicity (section 9). The site keeps its last data until stage 4 exports
  again.
- **Speed.** A warm run of one question in well under a second, every course in about a minute, the comparison an
  order of magnitude cheaper (targets in section 2).
- **Simplification.** Each fact is decided once (rows, formulas, tables, claims), each concept has one implementation
  (one layout model, one re-breaking, one rule-line index, one spatial index), vocabulary is data, and the special
  cases a better data model makes unnecessary go.
  - About 20,000 lines of Python and Node helpers become about 16,000 lines of TypeScript (section 8).
  - The rule count falls further than the line count: rows, formulas and LaTeX alone hold about 460 float literals
    today, which the general rules of section 6 should bring to 60-80 named parameters (an estimate, to be confirmed
    by the rule census of section 4.12).
- **Output.** Non-identical output is accepted where each difference is an improvement or neutral, judged by cause
  (section 10). The format changes of section 11 are agreed.
- **Fonts.** The site holds nothing of the original fonts; the repository refers to them minimally (section 14.5,
  revised by the user).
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
| The workers | 12 processes, one year's papers each | 50-65% of the workers' time used on the last full runs (section 5). |

**Repeated work.** Much of the time is work done more than once, which a redesign removes whatever the language:
- rows are built three times per region and three more per page;
- `lines.along`, a pure function of a glyph, is evaluated 637,000 times in the 14 questions' run;
- every formula is read twice (`maths.py`, then again by `tex.py`, each with its own rules), and `tex.latex` runs
  three times per formula;
- table grids are found two or three times per region;
- underlines are found three times;
- the formula look runs in the maths check and again in the comparison;
- the export digest is computed six times per question per comparison run;
- `get_image_info(hashes=True)` decodes every picture for fields nobody reads;
- the originals store (AH Mathematics: 222 s a run) is stamped by 42 files, so nearly any edit empties it.

**Targets** (estimates from the spikes and the profile; to be measured as each stage lands):

| Run | Today | Target |
|---|---|---|
| One question, every stage, warm (the fix-and-check loop) | 1-6 s, a 13 s cycle with probes | about 0.1-0.5 s |
| One course's per-question stages, warm | 41 s (N5 Physics) to 78 s (Higher Physics) | a few seconds |
| Every course's per-question stages, warm | about 20 minutes, one course after another | under a minute, one run |
| Comparison, per question | 3.3-3.6 s CPU (1.2-1.4 s of it Chromium) | 0.4-0.6 s CPU |
| Comparison, every course | about half an hour | about 5 minutes |
| After a change to the page reader | every page read again: 72-160 s a course, and the heavy page's redaction | the raw trace survives reader changes; retracing every PDF from scratch costs about 4 CPU-minutes |
| AH Mathematics originals | 222 s a run | about 20 s |

**Measured at stage 2's end** (the nine courses without formulas, 2026-10-23, `docs/rewrite/design/stage2-structure.md`
task 5.8): their per-question stages in 9-23 s a course, about 2.5 minutes for the nine, one course a call (one call
for several courses holds every course's documents: it ran the machine out of memory); the comparison in 135-241 s
for the nine (the laptop's performance and normal power profiles); the target is about 5 minutes for all sixteen.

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
| No glyph outline or glyph-name access | MuPDF's SVG writer gives the outlines: every distinct glyph of a document shown once and written with `text=path` (860 glyphs in 140 ms). The outline is hashed with the advance for the key, and gives the exact ink box. The AGL glyph-name fallback is lost; the names it gave are frozen as data. |
| Text bounds are the font's box, not ink | Ink boxes come from the outlines (above). |
| No font ascender | Taken from structured-text character quads. |
| Device callbacks see no ActualText, where the papers' tabs live | Tabs come from a structured-text pass over the same page; the trace keeps its fonts loaded, so font pointers match. |
| A display list drops ops with empty bounds (Word's zero-width spaces, and their clips) | Pages are run directly, as PyMuPDF did: the trace, structured text and replay (task 1.2 found Python's paint numbers that way). |
| No colour conversion call | A 1×1 rectangle through the SVG writer, in the trace, where the live colour space is (91,450 of 91,450 colours as Python's). |
| No SVG input | MathJax's glyph paths are filled through a `DrawDevice` while walking its in-memory tree, which also puts both sides of the formula look on one rasteriser. |
| Every callback allocates wrapper objects | 1.4 million callbacks are most of the heavy page's 2-3.5 s. Acceptable, given the raw trace is cached. |
| A crash dropping a display list at exit | Every wrapper a device callback receives is destroyed inside the callback; a list's paths die with it. |
| `fill_shade` wraps without a reference | The trace unregisters the wrapper instead of destroying it. |
| Structured text clips by default | MuPDF 1.28's `clip` is PyMuPDF's `TEXT_CLIP` (64), on by default, and follows clip paths: kept, as Python's visibility relies on it. |
| Tiles in a replay | A filter device passes tile id 0 and returns 0, so the cell's content always runs and the op numbering stays the trace's (rasters identical on three pages with tiles). |

## 4. The design

### 4.1 One record of each page

- **`traceDoc(pdf)`.** It runs one device pass over each page, recording:
  - the **op table**: struct-of-arrays of kind, box, enclosing clip/group/mask and matching pop, plus the native
    objects, kept for replay;
  - the **items** each op yields:
    - glyphs as (op, index in its text), with font object, glyph id, Unicode, matrix, nominal 1-em box, ink box,
      colour, alpha, paint order and clip window;
    - path parts as (op, subpath range), with PyMuPDF's re/qu/fill-and-stroke conventions rebuilt (about 40 lines);
    - pictures, image masks, shadings, and white boxes, which are now kept as claimable items.

  A structured-text pass over the same page gives tabs, ascender shares and words.
- **The cache.** The raw trace is cached per PDF as binary typed arrays, keyed by the PDF's content hash, the mupdf
  version and the trace code. It replaces `pages/*.pkl.gz` (260 MB) and the names traces (133 MB), and there is no
  hand-bumped `VERSION`.
- **The readings run on every load, about 1 ms a page:**
  - characters from font and code (encodings, glyph names, Cambria Math italics, ligature splitting, superior signs);
  - **placed by ink** (a glyph whose ink departs from its 1-em box, or whose matrix is flipped);
  - **twins** (bold by overprint, overprints, halos, the same character printed again beside itself);
  - **pieces** (ligature followers, arrow shafts and heads, two-row ⇌, a lone ⏐, an enlarged en dash as a minus,
    "Il", circled numbers printed or drawn);
  - **visibility** from the paint state: alpha, ignored text, soft-mask contents, the clip in force.

  These five mechanisms replace `_inked` with its font list and 4 px/pt render, `_unflip` with its redaction, the
  duplicate-glyph passes (`_undouble`, `OVERPRINT`, `_halos`), the picture clip heuristics (`SHOWN`, `OWN`, `_Grid`,
  `_clip_states`) and rawdict visibility ([a §4](rewrite/a-pdf-reading.md)).
- **Glyph names.**
  - The key is the hash of the glyph's outline (from MuPDF's SVG writer) with its advance; it is also the vote key.
  - The names table is merged from the PDFs' summaries at run start; there is no `names.json`.
  - Subset attribution is exact, so the SVG position matching in `names.py`/`fonts.py` and its VERSION 13-14 logic
    go, and most of the 21 hand-named "positions" should too.
  - `shared/glyph_names.json` is re-keyed once: a small Python dump of the current traces gives (page, x, y, old key)
    per glyph, which the new trace matches by position. The new file keeps keys, characters and notes.
- **Outline characters**, drawn as filled shapes instead of text, are tried as glyphs (section 14.3, agreed).
- **Faces** (serif or sans digits and letters, MathType's anonymous fonts) are decided once per font object at trace
  time, not per formula at 50 ms each.
- **The page model** is struct-of-arrays with each glyph's along and across extents precomputed. It has:
  - a direction id, and character-class bits from one generated table, replacing Python's Unicode predicates;
  - **rows and words built once per page** with one sort, in each glyph's own direction, so turned text and turned
    formulas are read in their own frame;
  - **one spatial index** (`PageIndex`), replacing nine ad-hoc ones;
  - **one rule-line index**: collinear pieces chained, stepped bars, pieces end to end, replacing about seven
    definitions ([d §3](rewrite/d-structure.md)).
- **Document measures** (profile, text profile, furniture, totals, the vertical maths style and the equation styles
  of section 14.2) come from one pass over the page rows, kept as one small stamped record per document.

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

Today the index tools read the PDFs through MuPDF's word list and up to four more passes per page, separately from
the converter, and `spec.py` then repairs their boundaries (about 230 lines). So the index reviewed in `git diff` is
not the set of regions that gets converted. Of the 28 `parts_overrides.json` entries, 18 exist because the word list
garbles labels that the converter's named glyphs read correctly ([h2](rewrite/h2-index-tools.md)).

- **One model.** The index is the first stage on the same page model. It stays an explicit command writing committed
  files, because the paid classification is keyed on part labels and the diff is the human checkpoint.
  - One index file per paper replaces three (agreed).
  - Files are rewritten only when their content changes, and stamped by content.
  - Any change to a part tree is shown as breaking and needs the user's yes.
- **Repairs folded in.** `spec.py`'s repairs become the index's own rules:
  - **rule A**: continuation pages are cut under the page's furniture;
  - **rule B**: a region starts at the top of its first line's ink, or at a row rule between, and never cuts an item.
    A drawing printed past the region (graph paper into the marks column, a page-sized picture) widens it.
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
- **The same document pass** also runs facts, supplementary sheets (their words kept for search, agreed) and
  credits.
- **Printed marks checked.** The marks reader checks the printed marks of every part, on the paper and in the scheme,
  against the classification's. This settles the known issue of the 43 split sub-parts whose marks were never checked.
- **AH Chemistry 2014 Q8/Q9.** These two questions gain their missed part (a). The labels of the new parts are written
  by hand (agreed).

### 4.4 Structure

- **Per region, in the claim order:**
  - tables found once, before formulas;
  - sections built with each line's right edge known (cells first), so `sections.fit` and the second
    `_section_object` call go;
  - runs with packed attributes;
  - options by *cells*, in two dimensions: each object goes to the option cell it overlaps most. This replaces
    `REACH`, `JOIN` and `_cluster_rows`, and covers options drawn as structures in a grid (AH Chemistry). Lone letters
    never join text, so `split_letters` goes;
  - figures clustered on the page index; a text joins a figure only through other labels, never a full sentence or
    an option's value (the known issue "texts far from a figure taken as its labels");
  - a line's chunk cut where a drawn stroke as tall as the line crosses it between two glyphs (the known issue of a
    word overlapping a brace).
- **One grammar each** for part labels (six today) and for marks (about nine formats today). The marks are attributed
  to parts by one rule shared with facts.
- **Scheme headers by phrases.** A scheme header is recognised by title *phrases*, not words. This drops
  `CONNECTIVES`, the "awarded for" exception and the capital test. The header band is the table row whose text is
  all titles, plus its shading. The next question's header at a scheme's foot is then left out.
- **Code** is found by its face, as now. The 2014-2017 Computing Science schemes' code, printed in the text's own
  face, stays as printed (section 14.4, agreed).

### 4.5 Formulas: one tree, one printer, one settings function

Today `maths.py` finds fractions, limits, labels and scripts only to decide which glyphs form a formula. `tex.py` then
re-derives the structure from the unsnapped page glyphs with a second rule set: about 15 rules exist twice with
different constants, and the integral gap, the tall-bracket threshold and the arrow runs disagree between the two
([b C2](rewrite/b-rows-and-formulas.md), [c §1](rewrite/c-latex-and-mathjax.md)).

- **One tree.** The reader builds a typed tree: row, fraction, root, overline, fence (with rows: MathType's piles of
  working), matrix, big operator with limits, arrow with labels, vector, accent, cancel, case fraction.
  - Constructs are built bottom-up, and each finished one is an atom for the levels above: a root under a bar is the
    denominator, a bracket set against a part is the part's, and limits standing apart are a closing bracket's
    scripts.
  - `latex(tree)` prints `{tex, expect}`, with each glyph's expected place in MathJax's structure taken from its tree
    path through one role table, shared with the walk of MathJax's output.
- **Eight general ideas.** About 50 question-citing rules come down to these, which replace about 25 special cases
  and 15 duplicate implementations ([b C1](rewrite/b-rows-and-formulas.md)):

  | Idea | What it replaces |
  |---|---|
  | rows once per page | every row rebuild, and the `round(y, 1)` row keys |
  | one script relation | lines' attachment, `_raised`, `with_scripts`, `level_subscripts`, tex's `_levels` |
  | the maths axis | `OWN_ROW`, the construct home windows, `BRACKET_DRIFT`, the big-operator drop |
  | anchor assignment by cost | `LINKED`, `_first_line`, `hangs`, `TEXT_APART`, `scripted` |
  | rule classification | bars, underlines, overlines, arrow shafts (the circled-number exclusion becomes "a rule ending in an arrowhead"), and a ruled table of values told from a fraction by its columns |
  | a drawn-character table | brackets, moduli, slashes (a drawn slash makes a case fraction), cancels, radicals |
  | grow and connected components | ten hand-written loops |
  | size levels from the measured script share | `FULL`, `MAIN` and about ten bare `0.8`s |

- **Extent.** A formula's extent reaches back to the bracket it closes: "(2x + 7)^{1/2}" is one formula.
- **Settings.** `formulaRun(formula)` is memoised and shared by the maths check and the export:
  - `sy` comes from the text matrix itself (kept from 5%, agreed);
  - each document's **vertical style** (agreed): numerator and denominator shifts, script drops and the radical's
    gap, measured per document. These settle the Word-equation schemes' stacking and the old AH Mathematics schemes'
    tight radicals. The editor applies the style to new formulas in the same document;
  - `ss2`, a second-level script share (agreed);
  - every setting editable in the formula popover (agreed);
  - **the rest, agreed (section 14.2):** the drawing is fixed at the root (no italic correction where MathType adds
    none; each letter's advance corrected from the printed positions); each document gets its equation styles (one
    per editor: script sizes, number size, spacing, faces); each formula takes the style that fits it; per-formula
    numbers stay only for the few that still differ.

  `repair.py`, its store and the look-driven retry go. Of 245 live `sy` values, 179 are on formulas the PDF does not
  scale (the retry squashed glyphs to hide TeX's taller fraction stacking and deeper script drops), while 1,708
  formulas that are printed scaled carry none ([c §4](rewrite/c-latex-and-mathjax.md)).
- **The serif-digit bug** (section 12) is fixed by scaling both digit faces alike.
- **MathJax in-process, one instance per worker.** `mjtune.js` becomes `install(MathJax, glyphs)`, returning
  `{setStyle, settings, typesetOne}`, shared by the converter and the editor (the site's pages draw the cached SVGs).
  With style settable in process, `fit_mathjax` no longer spawns a process per evaluation. The calls are synchronous
  `tex2svg` after the Termes ranges are preloaded, memoised in memory, with a small content-addressed SQLite store.
- **The formula look** fills MathJax's paths through MuPDF (section 3) and aligns columns with a typed-array DTW over
  bit-packed columns: about 0.3 ms a formula for the alignment, against about 20 ms today.
- **Hand answers** (`maths_hand.json`, kept as it is) are matched by exact key, else one-to-one by overlap. **No model
  runs** (the user, 2026-10-23): the rules read every formula; `maths_model.json`, the old fallback's paid answers, is
  set aside (kept, never read by the run, validation only). Formulas still failing are listed in a file for the rules'
  work.

### 4.6 Assembly, schemes and re-setting on the site's core

- **One layout model.** `layout.py` goes: the converter imports `site/js/core/layout.js`. The core gains a measure
  hook (for the layout check's printed widths), `wordsOf`, `textBox` (one height, where today there are three) and
  unit-size formula entries.
- **Shared with the editor:**
  - `rebreak.js` (moved from `edtext.js`): re-set paragraphs follow the editor's rule and never move words across a
    forced break (agreed). Today the 126 re-broken paragraphs lose any they had.
  - `compact.js`: one recursive push-down for frames, cells, option groups and tables. It replaces five copies,
    including `export._grow` and the editor's.
  - `frame.js`.
- **An intermediate representation with immutable printed boxes.**
  - `from` leaves the output (agreed).
  - Cell membership is decided once, *after* figures are formed, so a figure in a table cell becomes the cell's child
    with its own labels (agreed). Today, 55 of 169 scheme figures in Higher Physics have their labels as cell texts.
  - Formulas are resolved once per question.
- **One scheme grid per scheme page.** It gives the frame origin, the table's own rules, crossing rules, the rules
  inside a row (a row's Notes and its Commonly Observed Responses), edge snapping, the outer margin and the header's
  left rule. It replaces two `MARKS_COL` values (50 and 80), two "own rules" rules (0.6 of the page against 0.9 of the
  table) and two rule-joining tolerances. Shading in pieces becomes rect shapes, as the header's already are
  (agreed).
- **Re-setting:**
  - one room computation, from the strokes of what stands beside a text, not their boxes;
  - each document at its printed size, never above the house size, and the old Times schemes in sqa-serif; then
    letter spacing, room, and one size per figure or table for what still overflows (section 14.1, agreed);
  - the Imprint papers' grid measured from the newest paper, not 25/50/79/101 pt;
  - the code-size pre-pass dropped (only two sides scale, by 0.2-0.4%);
  - overlaps checked at every level, cells and groups included (agreed).

### 4.7 Content shared between parts

**Today.** A picture printed across two scheme rows is cut at their border, so each row draws its part of it
(`assemble._row_pictures`). Higher Graphic Communication 2016 Q1 (f)(i) and (ii)'s knob is an example: shown alone,
either part gets half the picture. Parent rows are safe already: Browse, Practice and the builder keep a part's
parents whenever the part is shown (`partsShown`, `bdKeeps`).

**What crosses a border.** Measured from the page caches of all 16 courses, by geometry:
- two scheme drawings cross the border between two parts' rows: Higher GC 2016 Q1 (f), and old AH Physics 2007 Q3
  (b)(i)-(ii);
- one drawing on the paper side, Higher GC 2026 Q5's flyer, is split between parts (a known issue);
- two scheme cells print two parts, but the parts are drawn with a rule between them (a known issue: N5 Computing
  Science 2015 Q16 (c)(ii)-(iii), Higher GC 2025 Q5 (c)(ii)-(d)).

**The rule (agreed): only where needed.**
- **When.** Parts are merged only when printed content needs it:
  - a drawing or picture whose ink reaches well into both parts' regions (6 pt or more into each);
  - or one printed table cell running across the border, with no row rule on it.

  Nothing else merges, so the rule fires on those five cases and on any like them in new courses.
- **How.** The merged parts become one frame: the rows, or the question pieces, as printed, with each part's label
  and marks slots in it. It is stored under the first part, and the others point to it (`{"same": "f.i"}`). No
  picture is cut, and no rule is drawn where the paper prints none.
- **Drawing.** Whenever any of its parts is shown, the whole frame is drawn as it is, with no highlight. The user may
  later edit those few questions to remove the other part's marking.
- **Other cases** (a diagram printed in one part's row and used by the next, with nothing across the border) are
  reviewed like any other issue: marked wrong on the review page. A text search ("diagram", "see above") found 62
  candidates, nearly all false ("a recognisable diagram" is the candidate's answer), so there is no text rule.

### 4.8 Writers by replay: figure files, originals, layers

- **A figure file** is the figure's claimed ops replayed into MuPDF's own SVG writer. Clips, groups and masks open
  only around drawn content, and text is drawn as paths. There is no redaction, no copying pages into scratch
  documents, and no parsing MuPDF's SVG back to subtract other objects' lines. MuPDF still does the interpreting,
  image encoding, shadings, masks, patterns and blend modes, all present in the papers
  ([f §1](rewrite/f-output-and-checks.md)).
- **What this fixes:** the known issues "a formula's stroke drawn twice inside a figure", "figure files keeping other
  objects' lines" and "a figure file missing 2 of its 97 drawings", because a figure draws only what it owns. The
  hatching slivers that reached into text (old AH 2013 Q7) are cut to the clip in force.
- **The PNG fallback** is decided by payload (an SVG over about 2 MB) rather than by 5,000 drawings, and once:
  `site/build.py`'s second rule (SVGs over 150 KB re-rasterised on every build) goes.
- **CMYK pictures** are converted once per document, not once per figure.
- **Originals** (AH Mathematics) are each frame's claimed glyphs, paths and pictures replayed. About 300 lines of
  matching records back to MuPDF's SVG go.
- **The text-only and text-free layers** (the comparison, faces) come from the filter device. The 2.8 GB of redacted
  layer stores go.
- **What stays on disk:** only figures holding pictures (where encoding dominates), keyed by content.

### 4.9 Checks

- **Coverage** reads the claims ledger (section 4.2).
- **Writer checks go** by construction: the figure-file check and the originals check. `_unread` and "maths left as
  text" become lookups in the ledger.
- **The maths check** reads the formula run's verdicts and writes nothing back.
- **The layout check** uses the core's `place()` with the printed-font measure, per row in each row's direction (so
  turned dimension labels are no longer measured as one line).
- **Dead code goes** (`_overlap`, coverage's unread `slots`), and so does coverage's marks check, which duplicates the
  structure check's.

### 4.10 The comparison

The largest single cost today. The detail is in [g](rewrite/g-comparison.md).

- **The process.** Persistent Playwright pages on `pieces.html` (all fonts preloaded, images awaited) draw questions
  while worker threads decode and compare the ones drawn before (section 5). There are no PNG files and no HTTP
  server.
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
- **One ink-difference primitive** (agreed). A word fails where its unexplained ink holds a mark of a given area.
  The tolerance is face-aware: strict where the paper printed the face the site draws, loose for another face, fitted
  on the review verdicts. This one rule replaces `CLEAR`, `TINY`, `SYMBOL_DRIFT` and `SYMBOL_CLEAR`, `LINE_PAD`,
  `MATHS_PAD`, `MATHS_OVERHANG` and the formula marks count.
- **One formula look**, the converter's (agreed). The browser check becomes "the browser drew the SVG as typeset".
  Of today's 1,071 comparison formula flags, 555 pass the maths check's look; most are crop artefacts from the browser
  crop taking in neighbours' ink.
- **Lines pushed past their box** by a wider formula are flagged only where the overrun meets something (agreed).
  Formulas are also drawn narrower at the root (section 14.2), so fewer lines are pushed at all.
- **Slots** are checked without pixels, by `scheme.js`'s `filled()` under Node. The figure branch goes:
  `look.pictures` and the far-label flag already cover it.
- **Reports keep failures only** (agreed), and the review list turns them into marks directly.
- **As built** (stage 2, `stage2-output.md` 5.5-5.7): up to three Chromiums of two pages each, at a real scale
  factor with no emulation: each page's window is sized to the column it shows and captured whole by CDP with its
  fast encoding (a clip is emulation, and under load its copy came before the tiles were rastered). The pool is fed
  each question as it is drawn, so drawing and comparing overlap; the printed planes are replayed from selections the
  question writer keeps in the work file, so the comparison reads neither claims nor the page model. Text multiplies
  over the graphics as whole texts (each is its own stacking context on the site), and collisions are judged by the
  line pieces a text touches. Compare workers are sized by memory (600 MB each, at most six).

### 4.11 Reports and caches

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
  - **Stamps per record.** A record is never wiped by a whole-table stamp change, so two runs with different code
    no longer empty each other's caches.
  - **Separate locations.** The new code keeps its caches apart from Python's.

### 4.12 Diagnosis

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

### 4.13 Vocabulary as data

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

### 4.14 What stays in Python

- **Classification:** classify, batches, reports, itemstats, check, taxonomy. These read the new index format through
  small changes to `common.py`, and classification reads the development export, so the first of today's two
  `export_site` runs goes.
- **The font pipeline:** sqa_font, trace_font, glyph_compare, mathjax_glyphs, fonts (fontTools). `trace_font`'s use of
  the converter's symbol tables moves to the shared vocabulary file.
- **Tools independent of the converter:** `site/build.py`, `site/hide.py`, `site/publish.py` (the deploy); derotate
  and to_a4 (one-off PDF fixes); answer_space.

## 5. Parallelism: today and in the new design

### Today

- **Processes, not threads.** Python's interpreter lock makes threads useless for this work, so `convert.py` runs a
  forkserver pool of 12 worker processes (`WORKERS = min(12, cores − 2)`).
- **Tasks.** A task is one year's papers (`by_paper` groups the question ids by `<folder>_<year>`: its question paper
  and scheme, both sections), the largest first.
- **A fresh process per task** (`maxtasksperchild=1`, to give memory back). Each one:
  - re-imports numpy, PyMuPDF and the converter;
  - re-checks the names table;
  - loads its documents' page caches;
  - starts its own MathJax Node process when a formula needs typesetting.
- **Coarse tasks.** A course has 12-24 such tasks for 12 workers, so a run waits on its largest task. The last full
  runs used 65% of the workers' time (N5 Physics: 163 CPU-s in 21 s on 12 workers, its largest task 17 s) and 50% (N5
  Graphic Communication).
- **One course per run, one run at a time.** The course is fixed per process (`COURSE`), so every course is a run
  with its own start-up and serial tail. Ten runs at once (about 120 processes) exhausted the 15 GB and crashed the
  machine, hence "one course at a time".
- **The comparison in two passes.** Chromium (10 pages, a separate Node process) draws every piece to PNG files first;
  a second Python pool then decodes and compares them. Drawing and comparing never overlap.
- **Shared state through the disk.** SQLite stores run in WAL mode with a 120 s busy wait, so workers wait on each
  other's commits. Reports are written per question by the workers, and results pickled back to the parent.
- **Serial parts:**
  - the names table, built before the pool;
  - the parent's tail: the review list re-reads every export and report and re-hashes every figure;
  - the index tools, the site export, and `site/build.py`'s 751 heavy SVG rasters.

  Only `words.py` uses a pool of its own (8).
- **Limits by signal.** A `SIGALRM` per question in each worker; a timeout stops the whole run, and `--limit` never
  reaches the workers (section 12).

### Assessment

- **The work parallelises trivially.** Questions are independent, so parallelism is not the real bottleneck:
  single-thread speed and repeated work are (sections 2 and 4).
- **Python's model is a sensible workaround** for its interpreter lock, but it buys parallelism with start-up costs,
  coarse tasks and talking through files.
- **Threads inside a question are not worth having.** A question's work will take milliseconds.

### The new design

- **One persistent pool of worker threads** (`worker_threads`). Each is a separate JavaScript heap with its own mupdf
  (WebAssembly) and MathJax, loaded once per run, not once per paper.
- **Sized by memory.** Each worker needs about 0.5 GB: MathJax about 230 MB, mupdf's heap, its documents. The
  default is the number of cores less two, capped by free memory divided by the per-worker need, which comes to about
  8-12 here; it is measured in stage 1, and `--workers` overrides it. WebAssembly memory does not shrink, so workers
  are replaced after a number of tasks.
- **Fine tasks, scheduled dynamically.** A task is one question, and tasks are handed out longest first by the last
  run's times.
  - A question goes preferably to a worker that already holds its documents (affinity). A paper's questions then
    mostly stay together, without one paper holding up the end of the run.
  - Loading a document from the raw trace costs milliseconds, so a few duplicate loads are cheaper than idle cores.
  - Sharing page data between workers through `SharedArrayBuffer` is possible, since the page model is typed arrays,
    but it is only worth its complexity if measurements show duplicate loading matters.
- **One course or all courses (agreed).** The course is a value, not a global. A run takes one course
  (`--course`) or every course (`--all-courses`) in the same pool; memory is bounded by the pool, not by the number of
  courses.
- **One writer.** Workers return results, with buffers transferred rather than copied. The main thread writes export
  files and the reports database in batches: no lock waits, no partial files.
- **The comparison pipelined.** A small pool of Chromium pages draws the next questions while workers compare the
  last ones. Screenshots go from the browser into a worker's memory, never to files.
- **A watchdog.** The main thread terminates a task over its limit (`worker.terminate()` stops even a tight loop),
  records it as that question's failure, replaces the worker and carries on.
- **Determinism by construction.**
  - Each question's output depends only on its inputs.
  - Caches are content-addressed.
  - Results are sorted by id before they are written.
  - Nothing depends on which worker ran what. A test runs a sample twice with different worker counts and compares.
- **Index and trace** use the same pool: tracing per PDF, the index per paper.
- **Expected:** over 90% of the workers' time used, with no tail and no start-up. Every course's per-question stages
  run, warm, in under a minute; the comparison, bound by Chromium, takes about 5 minutes for every course.

## 6. Rules that generalise

The appendices list every question-tuned rule with its commit and a verdict: KEEP, GENERALISE or DROP. In summary:

| Area | General rules that replace question-tuned ones |
|---|---|
| Page reading [a §5](rewrite/a-pdf-reading.md) | **Placed by ink** for any font (replaces `INK_FONTS=("mathphys",)` with its render, and the flipped-glyph redaction). **Twins** (`DOUBLE`, `OVERPRINT`, `HALO`). **Pieces** (MT Extra ⇌, "¾" against an arrow). **Visibility** from the clip in force (`SHOWN`, `OWN`). Exact subsets (names VERSION 13-14, most "positions"). RSC arrows as hand-named keys. Faces per font object. |
| Index [h2 §5](rewrite/h2-index-tools.md) | G1-G12: number runs ("31.The", "17 ."), one number style per document, Paper 2 from the series' `mcq`, empty regions dropped, one row-rule model, measured label columns, labels by sequence and schemes aligned to the paper (the `[A-E]` key letters and the `[A-D]` sub-items from data), set-up lines naming later questions, one marks reader, furniture as the content area, vector column dividers, a line's ink. Overrides 30 → about 7. |
| Structure [d](rewrite/d-structure.md) | Claims; rule lines; header phrases; one run-on mechanism for fixed phrases; option cells; sections with known edges; a marks attribution shared with facts; the answer-space edge measured; equal-height uprights joined only in schemes. |
| Formulas [b C1](rewrite/b-rows-and-formulas.md), [c §7](rewrite/c-latex-and-mathjax.md) | The eight ideas of 4.5; numerator and denominator by ink, not three font-box allowances; the arrowhead test for the circled-number case; tex's duplicate finders dropped; `sy` from the matrix; `LARGE_OP`, `TFRAC` and the sized-bracket heights derived at start-up from the tuned MathJax; `\prescript` emitted from the tree. |
| Assembly and re-setting [e](rewrite/e-assembly-and-resetting.md) | A frame clips everything to its region; the scheme grid per page; junctions marked at page reading; containment after figures; forced breaks kept (the lone "or"/"and" rule goes); one fit decision; the Imprint grid measured; marks columns measured; content crossing a part border merges the parts (4.7). |
| Writers [f](rewrite/f-output-and-checks.md) | Replay replaces every box-matching constant: `OTHER_PAD`, `SAME_BOX`, `HELD`, `SAME`, the picture-reach exceptions, originals' `NEAR`/`BOLD`/`SLOT_PAD`. The PNG fallback by payload. |
| Comparison [g §3](rewrite/g-comparison.md) | One ink-difference primitive with face-aware tolerance; one formula look; `SHIFT_X` folded into one placement search stated in pt. |
| Pipeline [h1 §2.7](rewrite/h1-pipeline.md) | Facts' three mark branches as one condition (checked identical on all 16 courses); the stem-mark rule made general (it fixes AH Chemistry 2014 Q8/Q9, section 12); `MAX_PAGES` a warning, not a silent cap; one heavy-figure decision. |

Each generalisation lands as its own change, with its census and its diff read class by class (section 10).

## 7. Known issues and the site list

Every entry of `docs/known_issues.md`, and how the rewrite meets it.

**Fixed by the design:**
- **Subsets.** Glyphs attributed to the wrong subset (9 glyphs): the device gives each glyph its font.
- **Cold against cached runs differing:** readings are never cached, and the raw trace is keyed by content.
- **Figure files:** a formula's stroke drawn twice inside a figure, figure files keeping other objects' lines (9 AH
  Mathematics questions), and a figure file missing 2 of its 97 drawings. A figure replays only what it owns
  (section 4.8).
- **Hatching.** Hatching slivers boxed by their clip and reaching into text (old AH 2013 Q7): items are cut to the clip
  in force.
- **Turned text:** rotated formulas read in the page's frame, turned dimension labels measured as one line, rotated
  text's spacing. Rows and formulas are read in their own direction.
- **Labels in shifted fonts** injected by hand, and scheme letters misread: named glyphs in the index.
- **Shared content** (section 4.7): parts printed in one scheme cell drawn with a rule between them, a drawing split
  between two parts, a picture cut across rows.
- **The 43 split sub-parts** whose marks were never checked: printed marks are checked against the classification's
  (section 4.3).
- **Crops cutting an item:** graph paper past the answer column, page-sized pictures, mock web pages wider than their
  region, outlined formulas cut by a part's region, old AH Mathematics' piles of working past their rows. Rule B: a
  region never cuts an item.
- **Repeated text.** Text the scheme draws twice, read twice (revised AH Chemistry 2013 Q5): twins.

**Fixed by rules the plan states** (each checked as it lands):
- **Formulas.** A fraction whose denominator is a drawn root; a denominator's brackets left out; an evaluation's
  limits standing apart; the old AH Mathematics schemes' stacked working (19 formulas); rows of working inside one
  tall bracket (5, now by hand). All come from the formula tree (section 4.5).
- **Sizes.** Formulas printed at sizes MathJax does not set (89): `ss2` (agreed).
- **Word-equation schemes:** fractions drawing a mark the print lacks, the old AH Mathematics schemes' tight radicals,
  and bold italic c and a drawn 0.7 times as tall. Settled by the per-document vertical style and the equation styles
  (section 14.2).
- **Extent.** An exponent fraction after a bracketed group (AH Mathematics 2022 Q4): extent back to the opening
  bracket.
- **Tables read as fractions.** Revised Higher 2013 Q30's table of values: rule classification by columns.
- **Drawn slashes.** A slanted fraction drawn in strokes (old AH 2009 Q1): the drawn slash as a character.
- **Scheme frames.** The next question's header at a scheme's foot, revised Higher Chemistry 2012 Q2's scheme (a left
  border, a mark), and a scheme row's inner rules. Settled by header phrases, the scheme grid and one marks reader.
- **Figures.** Texts far from a figure taken as its labels, and a word overlapping a brace drawn among its text
  (section 4.4).
- **Tables whose text leaves its cells** (about 25 objects over the courses), and a table with header cells spanning
  two rows: cells by containment after figures, sections with cell edges known, rule lines chained.
- **Lettering.** Two lines of lettering read as one (AH GC 2018 Q2 (d)), and small text read with a gap: rows
  clustered once per page by baseline, word spaces measured by size.
- **Outlines.** "Circle the correct word" brackets drawn as outlines (N5 Chemistry), and outline characters generally:
  section 14.3.
- **Options.** Multiple choice whose options are drawn structures in a grid (AH Chemistry), and letters labelling a
  graph's curves (revised Higher Chemistry 2014): option cells.
- **Overlaps.** Overlaps after re-setting (AH Chemistry 11, Computing Science 2, D&M 1): rooms from strokes, and
  overlaps checked at every level.
- **Narrow lines.** Lines a few points narrower than printed (N5 and AH Chemistry's tab columns): measured tabs and
  option cells. Partly fixed; the rest are reported.
- **The editor and site (agreed):** typing ⇌ and → in the editor, through a character palette; supplementary sheets'
  text searchable, from the page model.

**The user's site list** (`docs/bugs-and-issues.md`) stays out of the rewrite, being website work (agreed). One item
may be fixed as a side effect: the editor's push-down becomes the shared `compact.js`, which grows a scheme row as
question text does.

**Remaining:**
- **Symbol-font labels drawn in Trebuchet.** A question for sqa-font (a stylistic set), not the converter. The
  comparison's face-aware tolerance stops false flags.
- **An exponent after a closing bracket sits lower than printed.** This is MathJax's rule; `close_sup` is tuned.
- **AH Mathematics lines a point or two off their printed width** (formula widths). They look as printed, and section
  14.2 narrows the gap.
- **Text a picture prints in its own face**, drawn in sqa-font a few points off (Computing Science): by design.
- **Ticked drawn options** are answered on paper (agreed: no on-screen ticking).
- **Formula masses under an equation's species** stay a figure (Higher Chemistry 2024 Q9 (a)).
- **A fraction's second term at its subscript's size** (revised Higher 2014 Q25) stays fixed by hand.
- **The 2014-2017 Computing Science schemes' code** stays as printed, in the face it was printed in (agreed).
- **Data booklet editions, missing course reports and missing papers** are sources, not conversion.

## 8. The new code

The new code lives in `pipeline/` at the repository root: TypeScript that Node runs directly, with no build step.
- It is written for type stripping: no enums or namespaces, `import type`, `.ts` in import paths,
  `erasableSyntaxOnly`.
- `tsc --noEmit` checks it (`npm run check`), and units run with `node:test`.
- The site's core stays plain JavaScript with `.d.ts` files, so the browser bundle needs no build step.
- The packages pinned are `mupdf` 1.28.1, and `typescript` as a development dependency.

```
pipeline/
  core/       course.ts (a Course object, no COURSE global), store.ts (stamped records), spatial.ts, geom.ts,
              json.ts (canonical writer), py.ts (Python-compatible round/median, for validation), vocabulary.ts
  pdf/        trace.ts, raw.ts, read.ts (the five reading mechanisms), names.ts, symbols.ts, faces.ts, replay.ts,
              outlines.ts (section 14.3)
  text/       rows.ts, chunks.ts
  measures/   document.ts (profile, text profile, furniture, totals, maths and equation styles)
  index/      questions.ts, scheme.ts, labels.ts, parts.ts, facts.ts, supplements.ts, credits.ts, write.ts
  structure/  rulelines.ts, claims.ts, regions.ts, slots.ts, tables.ts, answers.ts, sections.ts, runs.ts,
              options.ts, figures.ts, shared.ts (parts merged), region.ts (the claim order)
  maths/      rules.ts, drawn.ts, constructs.ts, formulas.ts, tree.ts, latex.ts, settings.ts, mathjax.ts, answers.ts
  assemble/   ir.ts, frame.ts, schemegrid.ts, scheme.ts, spaces.ts, question.ts
  reset/      reset.ts, rooms.ts, fit.ts (section 14.1), overlaps.ts
  render/     ops.ts, svg.ts (figure files), originals.ts, layers.ts, cmyk.ts
  checks/     coverage.ts, layout.ts, maths.ts, structure.ts, reset.ts
  look/       formula.ts, ink.ts
  compare/    browser.ts, planes.ts, original.ts, frame.ts, report.ts
  run/        cli.ts, pool.ts, worker.ts, context.ts, scheduler.ts, watchdog.ts, reports.ts, progress.ts
  tools/      explain.ts, regress.ts, serve.ts, export-site.ts, fit-mathjax.ts
  test/
site/js/core/ layout.js (+ measure hook, wordsOf, textBox), maths.js, mjtune.js (install / typesetOne), rebreak.js,
              compact.js, frame.js, piece.js, scheme.js (merged frames)
shared/vocabulary.json
```

| Area | Python today (lines) | TypeScript (estimate) |
|---|---|---|
| PDF reading, names, measures, core | about 2,600 | about 1,800 |
| Index tools, with spec's repairs | about 2,150 | about 1,650 |
| Structure, with claims and shared parts | about 3,150 | about 2,550 |
| Rows, formulas, LaTeX, MathJax, settings | about 4,400 | about 3,200 |
| Assembly, schemes, re-setting, the layout twin | about 2,330 | about 1,400, plus about 350 moved into the site's core |
| Figure files, originals, checks, export, review | about 2,200 | about 1,350 |
| Comparison | about 1,450 | about 1,350 |
| Run, regress, explain, the site export, server, catalogue, facts, supplements, credits | about 3,000 | about 2,900 (adds the scheduler, watchdog, database and traces) |

The areas overlap a little (`common.py`, `spec.py`). In all, about 20,000 lines become about 16,000, plus the site
and editor changes of stage 4.

## 9. Plan of work

No working conversion is kept along the way, so the stages follow dependencies, each ending in something run end to
end. The Python converter does not change after stage 0. It stays in the tree, unused, as a reference until stage 5;
the Python that stays (classification, fonts) gets small changes for the new index and export formats.

**Stage 0: the oracle and the set-up (small).**
- **Python's last run.** A last full run and comparison of every course, one at a time, in the background. Then
  `regress.py save py-final --every-course` and the tag `python-final`.
- **Dumps of intermediate states for every question** (a small script that imports the converter, run once):
  - sections' text with formulas;
  - each formula's LaTeX, box and glyphs;
  - objects before and after re-setting;
  - each item's region and piece;
  - and, for the glyph-name re-keying, each glyph's place and old outline key.
- **Merges as data.** The identical-question merges become reviewed data (`classification/identical.json`). Today 13
  of 371 merges are decided by a `difflib` ratio, and many sit within a few hundredths of a threshold; a port that
  differed slightly would shift question ids, which are public in share links.
- **Set-up:** `pipeline/`, `tsconfig.json`, the pinned packages, and `npm run check`.

**Done 2026-10-22.** The oracle and where it lives:
- **Python's last run:** every course converted and compared from warm caches in 8 minutes, `HEAD` tagged
  `python-final`.
- **The snapshot** `py-final`: 4,902 questions in `courses/<course>/cache/regress/py-final/` (stage reports, the
  exported question with its working keys, figure digests, times), and the 4,904 comparison reports beside it in
  `py-final-compare/`.
- **No separate dump of intermediate states.** The exported question already keeps what the stages are checked
  against: each object's printed box (`_at`, `from`), each formula's LaTeX with its printed glyphs and box (`_src`,
  `_ph`), the re-setting's report (`_reset`), the slots' printed fill.
- **Python's page caches and document measures** stay in `courses/<course>/cache/convert/` until stage 5. They are
  the oracle for the page model, and nothing of the new code writes there.
- **The glyph-name re-keying:** `courses/<course>/cache/oracle/glyph_keys.json` lists where each of the 125 glyphs
  named by hand is printed (`tools/oracle.py glyphs`); all 125 are found.
- **The merges:** `classification/identical.json` in each course, 371 merges (`tools/oracle.py identical`).
- **The set-up:** `mupdf` 1.28.1, `typescript` 7.0.2 and `@types/node` 26.6.5 pinned. `npm run check` type-checks
  `pipeline/`, and `npm run test:pipeline` runs its tests (the first module, `core/py.ts`, Python's rounding).

**Stage 1: foundations for every course (about 4,500 lines).**
- **Build:**
  - `core/` and `pdf/`, with the raw trace cache and the re-keyed glyph names;
  - rows, chunks, rule lines, the page index, document measures and furniture;
  - the index stage, with facts, supplementary sheets and credits;
  - the vocabulary file;
  - `regress` able to import the oracle and diff by value;
  - an `explain` skeleton;
  - the worker pool and the scheduler (used by tracing and the index), with each worker's memory measured;
  - the outline-character trial (section 14.3).
- **Validate:**
  - the page model against Python's page caches for every PDF (characters, positions to 0.01 pt, boxes, sizes,
    fonts and flags, drawings and pictures);
  - the new index files against the committed ones. Part trees must stay identical except accepted fixes: AH
    Chemistry 2014 Q8/Q9 gain part (a), and the garbled-label overrides should become unnecessary;
  - measures and furniture against Python's;
  - printed marks against the classification's.
- **Exit:** every difference classified, and the new index files committed (one per paper).

**Stage 2: the nine courses without formulas, end to end (about 7,500).** Computing Science, Graphic Communication,
Design and Manufacture (`"formulas": false`). Text can only be claimed after formulas, and these courses have none, so
everything but formula reading can be finished and judged on them first.
- **Build:**
  - claims and structure, with shared parts (4.7);
  - assembly, the scheme grid, and re-setting on the site's core (`layout.js` hooks, `rebreak.js`, `compact.js`,
    `frame.js`), with the fit chosen in section 14.1;
  - figure files by replay, the new export format, the checks;
  - the comparison; the run model with the reports database;
  - the review page and the development server on the new reports.
- **Order.** It is built on N5 Design and Manufacture first (102 questions, a simple course), then the other eight.
- **Validate:**
  - `regress diff py-final`, read class by class;
  - the comparison's verdicts against Python's and against the review verdicts, on which the area threshold is
    fitted;
  - timings against the targets.
- **Exit:** the nine courses converted and compared, every difference class accepted, every check's counts at least
  as good as Python's.

**Stage 3: formulas and the seven formula courses (about 2,600).**
- **Build:**
  - drawn characters, rule classification, the tree, extent, LaTeX;
  - settings: `sy` from the matrix, the document's vertical style, `ss2`, and the width and equation-style work of
    section 14.2;
  - in-process MathJax, the formula look, hand answers (no model answers);
  - originals by replay (AH Mathematics).
- **Order.** N5 Physics first, then Higher and AH Physics, the three Chemistry courses, and AH Mathematics.
- **Validate:**
  - formula by formula against the oracle (matched by page and box);
  - against the maths check's counts (`formula-quality-status`);
  - formula widths against their printed widths (section 14.2's target);
  - with contact sheets of every changed formula;
  - with the rule census;
  - then `regress diff` and the comparison for each course.

**Stage 4: the site (about 1,000, plus site and editor changes).**
- `export-site.ts` replaces `export_site.py`, and classification reads the development export.
- **The site and editor follow the format:**
  - no `from`;
  - merged frames;
  - the document's maths style;
  - `ss`, `sy`, `digits`, `letters` and `ss2` editable, and each document's equation styles as a choice in the
    formula popover;
  - the shared glyph sheet (agreed).
- The site-side known issues agreed: the ⇌/→ palette in the editor, supplementary sheets' text in search.
- The site clean of the original fonts: generic CSS families, comment-free bundle, figure text as paths, and the
  published files searched for font names (section 14.5).
- `npm test` and `npm run test:editor` brought up to the new format; every course exported again.

**Stage 5: cut-over.**
- **Delete** the Python converter, the index tools, their tests, the layout twin and its fixtures.
- **Rewrite the docs:** `docs/converter.md` (the pipeline as built), `docs/adding_a_course.md`, the README,
  `docs/data_format.md`, `docs/schemes.md`, `docs/fonts.md` and `docs/known_issues.md` (what remains), naming fonts
  only where needed (section 14.5).
- **Finish:** one full run of every course; the user's review of what stays flagged on the review page; then the site
  is ready for its other launch steps (`docs/site.md`).

**Effort.** Very roughly two to three weeks of sessions, most of it in validation (reading diff classes) rather than
writing code. Stage 2 is the largest, because so much must work before the first course comes out end to end; starting
on one simple course keeps that first loop short.

## 10. Validation

- **Oracles:**
  - Python's final run (the export, every stage report, the comparison reports and the index files), imported into
    `regress`;
  - the stage-0 dumps of intermediate states;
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
- **Determinism.** A sample is run twice, with different worker counts, and must come out the same.

## 11. Output and format changes

All agreed (the user, 2026-10-22):
1. **`from` leaves every object.** Nothing in the site or the review page reads it; it is about 11% of the question
   JSON.
2. **The development export's working keys** move to a sidecar `q/<id>.work.json`, so the public file is the
   contract as it stands.
3. **Formulas:**
   - `sy` measured from the text matrix (kept where 5% or more);
   - a per-document vertical style for the Word-equation schemes, which the editor applies to new formulas there;
   - `ss`, `sy`, `digits` and `letters` editable in the formula popover, and `ss2` new;
   - serif digits drawn at their printed size (the bug of section 12);
   - case fractions emitted as written, not rewritten into `\prescript`.
4. **Re-setting:** re-set paragraphs keep forced breaks; a figure in a table cell becomes the cell's child; shading
   in scheme pieces becomes rect shapes, as the header's already are.
5. **The comparison:** the verdicts change (one formula look; the area rule; reports keep failures only). The review
   page's flags then mean something narrower and should be far fewer on sides already marked OK.
6. **Index files.** One index file per paper (questions, key, scheme rows and parts) rounded to 0.01 pt, instead of
   three with float noise.
7. **Merged frames.** Parts whose printed content crosses their border become one frame, stored under the first part
   with `{"same": …}` for the others; slots carry their part; no highlight.
8. **A shared glyph sheet for formula SVGs** (`<use>`), saving about 57 of the 79.5 MB of formula SVG in `site/data`.

9. **Equation styles.** Each document's equation styles are stored with its style (`style.eq`, `ms_style.eq`: script
   sizes, number size, spacing, faces, vertical metrics). Each formula names the one it takes (`eq`), with numbers of
   its own only where it still differs. The editor shows the style as a choice.

10. **Re-set text** (section 14.1):
    - each document at its printed size, never above 11 pt, so AH Chemistry's old and Revised papers stay at 10 pt
      and are never scaled up;
    - the old Times schemes in sqa-serif, which gains the symbols they print;
    - letter spacing (`ls`) for overflows up to 5%;
    - one size per figure or table for what remains.

## 12. Bugs found in the current system

Found while reading. The rewrite fixes each; none is fixed in Python first, since the site is not public before the
rewrite is done.

**Checked:**
1. **Serif digits are drawn about 9% too large where a formula's numbers are as big as its letters** (`num` 1).
   - `mjtune.js` scales every digit by `num / number`, but only the house font's digits are pre-scaled by `number`
     (`mathjax_glyphs.py`). Termes's serif digits are not.
   - This affects 2,478 distinct formula jobs: AH Mathematics 1,677, AH Physics 549, Higher Physics 169, AH Chemistry
     42.
   - Neither check sees it: the size test allows 1.3× and the look 0.15 em.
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
10. **Waste:**
    - `get_image_info(xrefs=True, hashes=True)` decodes every picture for unread fields (`page.py:698`);
    - `get_text("dict"/"rawdict")` decodes images too (145 ms against 2 ms a page);
    - reports are written by `json.dump`'s pure-Python encoder (5.5× slower than `json.dumps`);
    - `_rgb_pictures` re-encodes every CMYK picture once per figure;
    - the export digest is computed six times per question per comparison;
    - `cmp/orig/*.png` is written and never read.

## 13. Risks

- **Review time.** Generalised rules change output across about 4,900 questions. Reading diff classes is most of the
  work.
  - Mitigation: changes grouped by cause with the census, contact sheets, and comparison verdicts, so the user sees
    only what stays flagged.
- **A long first loop.** Stage 2 needs most of the system before the first course comes out.
  - Mitigation: one simple course first; `explain` and the oracle diff from stage 1.
- **Memory.** The machine has 15 GB and has crashed under parallel runs.
  - Mitigation: the pool sized by memory and its workers replaced; per-worker memory measured in stage 1, before one
    run takes every course.
- **mupdf.js:**
  - the callback cost on huge pages (cached raw trace);
  - the crash dropping a display list (destroy explicitly);
  - anti-aliasing a little different from native MuPDF (the comparison is fitted on the new renders);
  - no glyph-name fallback (the oracle diff shows any name lost).
- **Classification keys.** Part labels must not change silently (section 10).
- **Merges on knife edges.** Persisted as data before the port (stage 0).
- **Fonts.** Something of an original font reaching the site (a name in a figure file, a CSS family, a comment in the
  bundle). `fontcheck.ts` searches every published file (section 14.5).

## 14. The questions in detail

### 14.1 Re-setting: the problem and the options

**What re-setting is.** Every text the site draws is in sqa-font at the house size, 11 pt. Documents printed in
another face are set again; modern papers, printed in Trebuchet 2010, never are. The re-set documents are:
- the old and Revised papers, printed in Imprint: at 10 pt (AH Chemistry), 11 pt (Higher Chemistry) or 12 pt (AH
  Physics, AH Mathematics, Higher Physics). Today all are set at 11 pt;
- the 2015 papers, printed in Trebuchet MS;
- the Word schemes, printed in Times New Roman, Trebuchet MS or Arial at about 11-12 pt. sqa-font's letters are
  wider than Times's, so their lines grow.

**Why texts stop fitting.** Each text keeps its printed place, and must still end before whatever stands beside it:
a figure's drawing, a brace, a cell's rule, the column's edge. Where the re-set text no longer fits that room,
today's rules (`reset.py`) are:
- a paragraph up to 10% too wide (20% where something stands beside it) is set smaller and keeps its line breaks
  ("fitted");
- a paragraph wider than that is re-broken (126 paragraphs);
- a label (a text of three words or fewer, and every figure label) is set to its room, as small as 0.6 of its size
  ("shrunk").

**What it does today** (6,522 texts set smaller, each measured against its printed size):

| Texts | How many | Set smaller |
|---|---|---|
| Figure labels, old and Revised AH Chemistry papers | 2,769 | They keep their printed size while the text round them grows from 10 to 11 pt, so they look a median 9% small; one in ten is squeezed at least 15% under its printed size. |
| Figure labels, old Higher Chemistry papers | 648 | median 4% under their printed size |
| Scheme table cells, old schemes (Times) | 914 | median 5% |
| Scheme table cells, other schemes | 718 | median 3-5% |
| Scheme figure labels, old schemes | 457 | median 11% under their printed size |
| Other paragraphs | about 500 | median 4%; a few at 0.6-0.8 |

**What looks wrong:** sizes mixed inside one table or one figure; labels visibly smaller than the text round them;
and a few texts much smaller. Examples to look at on the review page:
- revised Higher Chemistry 2014 P1 Q17's figure labels, at 0.6;
- old Higher Chemistry 2010 P2 Q16's scheme (b)(i) cell, at 0.62;
- old AH Chemistry 2012 P1 Q20's stem line "For any liquid, ΔSvapourisation", at 0.77.

**Re-setting less in the first place (the user's question).** Every text of the re-set documents was measured line by
line: its width in the new face against its printed width and its room (the text's own width).
- **sqa-font at a paper's printed size takes almost the same width as its Imprint text.** The median line comes to
  0.975 of its printed width for AH Chemistry's papers, 1.005 for AH Physics' and 1.006 for Higher Physics'. So it
  is enlarging AH Chemistry's 10 pt papers to 11 pt that makes their text overflow, while the 12 pt papers fit better
  at 11 pt than at their own size.
- **sqa-serif keeps the old Times schemes at their printed widths** (median 1.000). It covers 99.85% of the text they
  print; it lacks about a dozen symbols (⇒, printed 162 times, ∴, ∘, harpoons), a small addition.

| Documents | Texts | Today (all at 11 pt): too wide, over 5%, over 10% | sqa-font at the printed size | Old Times schemes in sqa-serif |
|---|---|---|---|---|
| AH Chemistry's old and Revised papers (10 pt) | 6,559 | 1,595, 1,144, 305 | **319, 67, 16** | |
| Higher Chemistry's old and Revised papers (11 pt) | 9,993 | 851, 139, 27 | the same | |
| AH Physics', AH Mathematics' and Higher Physics' (12 pt) | 9,110 | 113, 29, 19 | 3,756, 910, 80 (worse) | |
| Old schemes in Times | 21,068 | 2,330, 982, 203 | | **178, 49, 32** |
| Trebuchet MS papers and schemes (2015, Word) | 84,100 | 882, 286, 82 | the same | |
| Arial schemes | 2,925 | 310, 12, 0 | the same | |

The counts are an approximation (rooms are the texts' own widths, formulas keep their printed widths, word spaces
are the font's). The same method gives about 6,100 too-wide texts for today, against the 6,522 the re-setting
actually treats.

**Agreed (the user, 2026-10-22):**
1. **Each re-set document at its printed size, never above the house size.** AH Chemistry's old and Revised papers
   stay at 10 pt; the 12 pt papers come down to 11 pt as now; Higher Chemistry's stay at 11 pt.
2. **The old Times schemes in sqa-serif** at their printed size, sqa-serif gaining the symbols it lacks.
3. **Tighter letter spacing** for what still overflows by up to 5%. Letter spacing (`ls`) is already in the format,
   the layout model, the renderer and the editor, and is invisible at that amount.
4. **The rest**, about 580 texts over all courses (about 180 by more than 10%): more room first (rooms from what is
   actually drawn beside a text, a label running on into empty space, a scheme column widening into a neighbour's
   spare width), else one size for the whole figure or table, else flagged for review.

Against today, texts needing more than 5% fall from about 2,590 to 580, and those needing more than 10% from 636 to
about 180.

**What changes on the site:**
- AH Chemistry's old and Revised questions are drawn at their printed 10 pt, a tenth smaller than modern questions
  beside them in a built paper. They keep that size and are not scaled up (the user).
- The old Times schemes look serif, as printed, unlike the modern schemes.

### 14.2 Formula settings and widths

**What the per-formula settings are.** Of 18,977 formulas, about a quarter carry each of `ss` (script share), `rel`
(space round relations), `num` (numbers' size) and `digits` (serif digits); `bin` 16%, `sy` 1.3%, `letters` 1.8%,
`arrow` 0.2%. Schemes carry far more than papers: `rel` is on 31% of scheme formulas against 10% of paper formulas,
and `num` on 30% against 7%.

**Different programs.**
- 200 of the 256 question papers were made in InDesign, with MathType equations.
- 200 of the 226 schemes were made in Word.
- 28 schemes contain formulas in Cambria Math, the font of Word's own equation editor. In 21 of them those sit beside
  formulas in Symbol and Times (MathType or the older Equation Editor), so one scheme often mixes two or three
  equation editors.

**Real or patch?** Both.
- **Real.** The script share takes a few distinct values (0.58, 0.63, 0.69-0.73), which are the editors' presets.
  Numbers as big as letters (`num` 1) are Word's equations. Typed spaces round "=" are real too: the old AH
  Mathematics schemes put about 0.5 em there. The global script share fitted earlier, 0.66, falls between the
  presets, so nearly every formula has to override it.
- **Patch.** `rel` and `bin` spread continuously (0.03, 0.07, 0.09, 0.11…): the fit takes up other differences
  between MathJax's drawing and the print. 179 of the 245 `sy` values are on formulas the PDF does not scale.

**Widths: MathJax draws formulas wider.**
- 24% of formulas are more than 5% wider than printed, 12% more than 10% wider, and 9% are more than 5% narrower.
- A lone italic letter matches, except where TeX adds its italic correction, which MathType does not: f is 0.15 em
  too wide, V and T 0.08, I 0.05.
- Longer formulas are a median 0.03 em wider, and a quarter are more than 0.11 em wider.

**Agreed (the user, 2026-10-22):**
1. **Fix the drawing at the root.** No italic correction where MathType adds none. Correct each letter's advance from
   the printed glyph positions, which the maths check already pairs with MathJax's. The target is 90% of formulas
   within 5% of their printed width. Fewer lines are then pushed past their box.
2. **Equation styles per document.** Each document's editors are measured as a few styles: script sizes, number size,
   spacing, faces and the vertical metrics already agreed. Each formula takes the style that fits it: one setting,
   shown as a choice in the editor.
3. **Per-formula numbers** only where a formula still differs from its style beyond tolerance, expected to be a few
   percent.

Per-formula settings then become few and meaningful, and a formula typed in the editor takes its document's style.

### 14.3 Outline characters

**What they are.** Some PDFs draw a character as a filled shape instead of text, as MathType's exports sometimes do:
- the physics papers' ρ in L = ½ρv²AC_L;
- AH Mathematics 2018-2019's formulas, drawn wholly as paths;
- N5 Chemistry's brackets round "circle the correct word" choices.

**Today:**
- 34 formulas in 21 questions fail the maths check as "outline character".
- AH Mathematics 2018-2019's outlined formulas went to the paid model (inline ones) or stay pictures (display ones, a
  known issue).

**How matching would work:**
1. Find filled shapes of a character's size beside text, as today's finder does.
2. Draw each at a fixed size (64 px an em), set on its line's baseline.
3. Compare it with reference glyphs drawn the same way:
   - first the same document's own fonts (the same character printed as text elsewhere);
   - then free lookalike fonts: TeX Gyre Termes for Times, URW's Standard Symbols for Symbol.

   The comparison is tolerant, as `names.py`'s shape match is: an overlap of 0.85 or more, with a clear margin over
   the second best.
4. A match becomes a glyph (character, face, size, baseline), claimed as text. The formula is then read and checked as
   any other.

**Risks:**
- **Lookalike characters** (l, I and 1; O, 0 and o; x and ×) are settled by size, baseline and context.
- **A shape holding two characters** is split by its subpaths.
- **A diagram's shape taken for a character:** only shapes beside text are tried, and the maths check judges the
  result.
- **MT Extra's pieces** have no free lookalike, so they are matched against the document's own glyphs only.

**Fonts:** nothing is stored but the character found. Installed copies of the originals may be tried by the run
itself (the user, 2026-10-23: 14.5), Times New Roman and Symbol first; the stage 1 trial, which the earlier rule
limited to the project's traced fonts, is retried against them in stage 3.

**Effort:** about 200 lines and a day's trial in stage 1, judged on the 34 known failures and AH Mathematics
2018-2019. **Agreed:** try it (the user, 2026-10-22).

### 14.4 Code in the 2014-2017 Computing Science schemes

**How code is found today: by its face alone.**
- Text in a monospaced face (Courier, Consolas: `faces.CODE`) is code, drawn in sqa-code.
- The 2014-2017 papers print their code in Times (`course.json` `code_faces`): Times at the size most of a document's
  Times is printed (at least 200 letters, `profile.OLD_CODE_MIN`) is code, drawn in sqa-serif.
- The 2014-2017 schemes, made in Word, print text and code alike in Trebuchet MS. So their code is read as text and
  drawn in sqa-font, which is the face it was printed in.

**What there is.** 121 lines in those schemes contain such keywords, prose among them. The code ones look like:
- "SET lower TO 0";
- "•FOR counter FROM 0 TO 3 DO";
- "2.DECLARE details AS ARRAY OF pupil * 10 INITIALLY [ ]".

**A rule could take:** upper-case reference-language keywords (SET, TO, DECLARE, FOR, FROM, DO, IF, THEN, END IF,
WHILE, REPEAT, UNTIL, RETURN, SEND), SQL's (SELECT, FROM, WHERE), and HTML and CSS shapes, after a bullet or a line
number.

**Issues:**
- **Prose shares the words:** "If candidate makes only 1 error…", or "For counter…" in a sentence. Keywords would
  have to be upper case and the line mostly code.
- **Names in a sentence** can't be told from words.
- **Other languages** candidates may answer in (Python; Visual Basic's "For counter = 1 To 4", "Dim", "Next") need
  lists of their own.
- **Drawing them in sqa-code** (monospaced, about 20-30% wider) would make many lines too wide for their cells. That
  is section 14.1's problem, for code that already looks right as printed.

**Agreed:** leave them as printed, in sqa-font (the user, 2026-10-22). If it is ever wanted for search or the
editor, they could be marked as code without changing their face.

### 14.5 Fonts: the site clean, the repository minimal

**Revised (the user, 2026-10-22, after the detailed design):** "The important rule is that the website does not have
anything of the original fonts. The repo can have references to them, but keep it minimal. The site's fonts are
generated from the originals anyway, so you can use them as long as you stay within copyright." This replaces the
earlier decision to rename everything.

**Where the original fonts are named or held today:**
- **The published site** (`site/build`):
  - the fonts are clean: sqa-font, sqa-code and sqa-serif name themselves only so, with no vendor, designer or
    copyright strings and neutral glyph names (`uni0041`, `space`); `metrics.json` names no font;
  - two comment fragments in `app.js` name originals, from `mjtune.js`'s comment;
  - the CSS's system-font fallbacks name system fonts: "Segoe UI" in the interface, "Times New Roman" on two editor
    buttons, "Arial, Helvetica" on the booklet cover's number;
  - three figure files keep live text under the paper's subset font name (N5 Chemistry 2016 P2 Q3, and one in N5
    Graphic Communication);
  - font names inside questions' own content (CSS questions naming fonts) are the papers' and stay.
- **The repository** names them in the font pipeline, the converter's face recognition, `glyph_names.json` and the
  docs.
- **Git history** holds font files once extracted from the papers (deleted since).
- **The papers' PDFs** are the SQA's, published under their licence. They stay in the repository. Nothing extracts
  their fonts; tracing reads the shapes as printed.

**Rules for the rewrite:**
1. **The site holds nothing of the original fonts:** no file, no outline, no name except in question content. The
   shipped bundle has no comments, the CSS uses generic families, and figure files draw text as paths.
   `fontcheck.ts` searches every published file.
2. **The repository refers to them minimally:**
   - the face table that recognises the papers' fonts (`shared/vocabulary.json` `faces`);
   - the naming tool's list of reference files (`references`);
   - the font pipeline.

   No renaming work: the traced sources and the font tools keep their names. Encoding families take the font's own
   short name (`wingdings`, `symbol`).
3. **Installed copies of the originals** may be used within copyright, by tools (the naming tool, the font pipeline)
   and, revised by the user 2026-10-23, by the run itself: it compares characters drawn as outlines and MathType's
   unnamed faces against installed Times New Roman, Symbol, Trebuchet MS and MT Extra. The fonts the run needs are
   listed in `shared/vocabulary.json` (`references`, each file with its hash); the run looks for them at start-up and
   stops with a clear error when one is missing or is another version, so its output never silently depends on the
   machine. The user installs them on each machine that runs it. Nothing of them reaches the site: what the run finds
   is characters and faces, never outlines or bitmaps.

**Before publishing the repository on GitHub** (the user's step, when it comes):
- **A fresh history.** Old commits carry the extracted font files.
- **The papers stay.** The SQA's PDFs are fine to publish with the code (the user); no file extracted from them may.

## 15. Decisions

### Settled by the user (2026-10-22)

- **Priority and the way there.** The rewrite comes first: no new subject until it is done, and the site goes public
  only after the whole conversion is finished. No working conversion is kept along the way.
- **Formulas:**
  - `sy` from the text matrix (kept from 5%), and a per-document vertical style for the Word-equation schemes;
  - widths fixed at the root, equation styles per document, per-formula numbers only for the few that still differ
    (14.2);
  - `ss`, `sy`, `digits` and `letters` editable, and `ss2` added;
  - outline characters tried as glyphs, in stage 1 (14.3);
  - the shared glyph sheet for formula SVGs;
  - the serif-digit bug fixed in the rewrite, not in Python first.
- **Output changes:** the format changes of section 11, items 1-9.
- **Shared content:**
  - merged only when printed content crosses a part border or one cell holds two parts;
  - drawn combined, with no highlight;
  - other cases reviewed like any issue.
- **AH Chemistry 2014 Q8/Q9's new part (a)** is labelled by hand.
- **Checks and comparison:**
  - lines pushed past their box flagged only where the overrun meets something;
  - overlaps checked at every level, cells and groups included.
- **Code in the 2014-2017 Computing Science schemes** stays as printed (14.4).
- **Fonts (revised by the user after the detailed design):** the site holds nothing of the original fonts; the
  repository refers to them minimally, with no renaming work; installed copies may be used within copyright, by tools
  and (2026-10-23) by the run, which checks at start-up that each one it needs is installed; the papers' PDFs stay in
  the repository, and nothing extracts their fonts (14.5).
- **Re-setting (14.1):** each document at its printed size, never above 11 pt (AH Chemistry's old and Revised papers
  at 10 pt, never scaled up); the old Times schemes in sqa-serif; letter spacing up to 5%; then room, one size per
  figure or table, or a flag.
- **Site work:**
  - the site-only items of `bugs-and-issues.md` stay out of the rewrite;
  - an ⇌/→ palette in the editor, and supplementary sheets searchable;
  - no on-screen ticking.
- **Runs:** one course or every course, both as options, the pool sized by memory.

### Open: for the user

None.

### Defaults (technical; the user may overrule any)

- Reports in one SQLite file per course (inspected through `explain`, the review page or `sqlite3`), not one JSON
  file per question.
- A full run of every course replaces the sample sweep; `--sample` stays for a first quick check.
- A question that times out or throws is recorded as failing, and the run carries on, exiting with an error.
- Identical-question merges kept as reviewed data, so question ids stay stable.
- Classification reads the development export.
- `text_overrides.json` (one entry) carried over as it is.
- The Python converter deleted at the end (stage 5), kept until then as a reference.
- Code in `pipeline/`, run by Node's type stripping; the site's core stays JavaScript with `.d.ts` files.
- Glyph names re-keyed to outline keys (from MuPDF's SVG writer), with votes per course.
- Complete standard Wingdings tables, checked against sqa-font's coverage.
- The index an explicit command writing committed files.
- Vocabulary in one JSON file, with course additions in `course.json`.
- The PNG fallback for figure files decided by payload (about 2 MB).
- MathJax and mupdf one per worker; `SharedArrayBuffer` sharing only if measurements call for it.
- No model in the formula conversion (the user, 2026-10-23): `maths_model.json` set aside; failing formulas listed in
  a file.
- The development server in Node.
- `derotate`, `to_a4` and `answer_space` stay one-off Python scripts.
- Diffs tolerate 0.01 pt; Python's rounding emulated only while validating.
- A fresh Python run as the oracle before anything else.
