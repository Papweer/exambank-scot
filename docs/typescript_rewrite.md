# The TypeScript rewrite (plan)

The conversion and comparison system moves from Python to TypeScript, run by Node 26. The two goals are
**simplification** and **speed**. It is not a line-by-line port: each part is redesigned around what the code does
today and where it wastes time, and rules fitted to particular questions are replaced by general ones where a general
rule can be stated. Output may change wherever each change is an improvement.

Status: **a plan, nothing built yet.** Written 2026-10-22, and revised the same day with the user's answers:
- the rewrite comes before any new subject;
- the whole conversion is finished before the site goes public;
- no working conversion has to be kept along the way.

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
  (section 10). The format changes of section 11 are agreed (items 1-6) or proposed (items 7-9).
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
  - **twins** (bold by overprint, overprints, halos, the same character printed again beside itself);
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
    go, and most of the 21 hand-named "positions" should too.
  - `shared/glyph_names.json` is re-keyed once: a small Python dump of the current traces gives (page, x, y, old key)
    per glyph, which the new trace matches by position.
- **Outline characters (a spike, decision 10).** Characters MathType draws as filled outlines instead of text match
  the fonts' drawn keys in principle: the same outline, rasterised at the same scale. Examples are the physics
  papers' ρ, AH Mathematics 2018-2019's formulas drawn wholly as paths, and N5 Chemistry's bracket outlines. If the
  spike holds, these become glyphs and are read as text, which retires the outline-formula finder and its paid
  fallback.
- **Faces** (serif or sans digits and letters, MathType's anonymous fonts) are decided once per font object at trace
  time, not per formula at 50 ms each.
- **The page model** is struct-of-arrays with each glyph's along and across extents precomputed. It has:
  - a direction id, and character-class bits from one generated table, replacing Python's Unicode predicates;
  - **rows and words built once per page** with one sort, in each glyph's own direction, so turned text and turned
    formulas are read in their own frame;
  - **one spatial index** (`PageIndex`), replacing nine ad-hoc ones;
  - **one rule-line index**: collinear pieces chained, stepped bars, pieces end to end, replacing about seven
    definitions ([d §3](rewrite/d-structure.md)).
- **Document measures** (profile, text profile, furniture, totals, and the vertical maths style, as decided) come
  from one pass over the page rows, kept as one small stamped record per document.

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
  - One index file per paper replaces three (decided).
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
- **The same document pass** also runs facts, supplementary sheets (their words kept for search, decision 13) and
  credits.
- **Printed marks checked.** The marks reader checks the printed marks of every part, on the paper and in the scheme,
  against the classification's. This settles the known issue of the 43 split sub-parts whose marks were never checked.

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
- **Code by its language (decision 14).** Code printed in the text's own face (the Computing Science 2014-2017
  schemes, in Trebuchet MS) is found by a reference-language rule: keywords in `course.json`, indentation, line
  numbers.

### 4.5 Formulas: one tree, one printer, one settings function

Today `maths.py` finds fractions, limits, labels and scripts only to decide which glyphs form a formula. `tex.py` then
re-derives the structure from the unsnapped page glyphs with a second rule set: about 15 rules exist twice with
different constants, and the integral gap, the tall-bracket threshold and the arrow runs disagree between the two
([b C2](rewrite/b-rows-and-formulas.md), [c §1](rewrite/c-latex-and-mathjax.md)).

- **One tree.** The reader builds a typed tree: row, fraction, root, overline, fence (with rows: MathType's piles of
  working), matrix, big operator with limits, arrow with labels, vector, accent, cancel, case fraction. Constructs are
  built bottom-up, and each finished one is an atom for the levels above: a root under a bar is the denominator, a
  bracket set against a part is the part's, and limits standing apart are a closing bracket's scripts.
  `latex(tree)` prints `{tex, expect}`, with each glyph's expected place in MathJax's structure taken from its tree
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
- **Settings measured, not searched.** `formulaRun(formula)` is memoised and shared by the maths check and the export:
  - measured from the PDF: size, `ss`, `num`, `arrow`, `digits`, `letters`, **`sy` from the text matrix itself**
    (kept from 5%, decided), and `ss2`, a second-level script share (decision 9);
  - fitted by least squares: only `rel` and `bin`;
  - each document's **vertical style** (decided): numerator and denominator shifts, script drops and the radical's
    gap, measured per document. These settle the Word-equation schemes' stacking and the old AH Mathematics schemes'
    tight radicals. The editor applies the style to new formulas in the same document.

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
- **Hand and model answers** (`maths_hand.json`, `maths_model.json`, kept as they are) are matched by exact key, else
  one-to-one by overlap. No paid asker is written; formulas still failing are listed in a file.

### 4.6 Assembly, schemes and re-setting on the site's core

- **One layout model.** `layout.py` goes: the converter imports `site/js/core/layout.js`. The core gains a measure
  hook (for the layout check's printed widths), `wordsOf`, `textBox` (one height, where today there are three) and
  unit-size formula entries.
- **Shared with the editor:**
  - `rebreak.js` (moved from `edtext.js`): re-set paragraphs follow the editor's rule and never move words across a
    forced break (decided). Today the 126 re-broken paragraphs lose any they had.
  - `compact.js`: one recursive push-down for frames, cells, option groups and tables. It replaces five copies,
    including `export._grow` and the editor's, and lets a scheme row grow in the editor as question text does (the
    user's site list).
  - `frame.js`.
- **An intermediate representation with immutable printed boxes.**
  - `from` leaves the output (decided).
  - Cell membership is decided once, *after* figures are formed, so a figure in a table cell becomes the cell's child
    with its own labels (decided). Today, 55 of 169 scheme figures in Higher Physics have their labels as cell texts.
  - Formulas are resolved once per question.
- **One scheme grid per scheme page.** It gives the frame origin, the table's own rules, crossing rules, the rules
  inside a row (a row's Notes and its Commonly Observed Responses), edge snapping, the outer margin and the header's
  left rule. It replaces two `MARKS_COL` values (50 and 80), two "own rules" rules (0.6 of the page against 0.9 of the
  table) and two rule-joining tolerances. Shading in pieces becomes rect shapes, as the header's already are
  (decided).
- **Re-setting:**
  - one room computation, from the strokes of what stands beside a text, not their boxes;
  - one fit decision instead of four modes (decision 6);
  - the Imprint papers' grid measured from the newest paper, not 25/50/79/101 pt;
  - the code-size pre-pass dropped (only two sides scale, by 0.2-0.4%);
  - overlaps checked at every level, cells and groups included (decision 7).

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

The rest the user knows of are diagrams printed in one part's row and used by the next, with nothing across the
border. A text search ("diagram", "see above") found 62 candidates, nearly all false: "a recognisable diagram" is the
candidate's answer. So no text rule.

**The rule.**
- **Merging.** Printed content (a picture, a drawing, a table cell) spanning the border between two parts' regions
  joins those parts into one frame: the rows, or the question pieces, as printed, with each part's label and marks
  slots in it. It is stored under the first part; the others point to it (`{"same": "f.i"}`). No picture is cut, and
  no rule is drawn where the paper prints none.
- **Drawing.** Whenever any of its parts is shown, the whole frame is drawn, and the labels of the parts shown are
  highlighted (decisions 1-2).
- **By hand.** Cases the converter cannot see are marked by hand (decision 3): a "draw with the row above" control on
  the review page, saved in the course's data (`together.json`), and the same toggle in the editor, as the rule on
  editable adjustments requires.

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
- **One ink-difference primitive** (decided). A word fails where its unexplained ink holds a mark of a given area.
  The tolerance is face-aware: strict where the paper printed the face the site draws, loose for another face, fitted
  on the review verdicts. This one rule replaces `CLEAR`, `TINY`, `SYMBOL_DRIFT` and `SYMBOL_CLEAR`, `LINE_PAD`,
  `MATHS_PAD`, `MATHS_OVERHANG` and the formula marks count.
- **One formula look**, the converter's (decided). The browser check becomes "the browser drew the SVG as typeset".
  Of today's 1,071 comparison formula flags, 555 pass the maths check's look; most are crop artefacts from the browser
  crop taking in neighbours' ink.
- **Lines pushed past their box** by a wider formula are flagged only where the overrun meets something (decision 5).
- **Slots** are checked without pixels, by `scheme.js`'s `filled()` under Node. The figure branch goes:
  `look.pictures` and the far-label flag already cover it.
- **Reports keep failures only** (decided), and the review list turns them into marks directly.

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
  8-12 here; it is measured in stage 1. WebAssembly memory does not shrink, so workers are replaced after a number of
  tasks.
- **Fine tasks, scheduled dynamically.** A task is one question, and tasks are handed out longest first by the last
  run's times.
  - A question goes preferably to a worker that already holds its documents (affinity). A paper's questions then
    mostly stay together, without one paper holding up the end of the run.
  - Loading a document from the raw trace costs milliseconds, so a few duplicate loads are cheaper than idle cores.
  - Sharing page data between workers through `SharedArrayBuffer` is possible, since the page model is typed arrays,
    but it is only worth its complexity if measurements show duplicate loading matters.
- **One run across courses (decision 15).** The course is a value, not a global, so one pool takes every course's
  questions at once. Memory is bounded by the pool, not by the number of courses, so "one course at a time" is no
  longer needed.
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
| Assembly and re-setting [e](rewrite/e-assembly-and-resetting.md) | A frame clips everything to its region; the scheme grid per page; junctions marked at page reading; containment after figures; forced breaks kept (the lone "or"/"and" rule goes); one fit decision (`FIT_BESIDE`); the Imprint grid measured; marks columns measured; content crossing a part border merges the parts (4.7). |
| Writers [f](rewrite/f-output-and-checks.md) | Replay replaces every box-matching constant: `OTHER_PAD`, `SAME_BOX`, `HELD`, `SAME`, the picture-reach exceptions, originals' `NEAR`/`BOLD`/`SLOT_PAD`. The PNG fallback by payload. |
| Comparison [g §3](rewrite/g-comparison.md) | One ink-difference primitive with face-aware tolerance; one formula look; `SHIFT_X` folded into one placement search stated in pt. |
| Pipeline [h1 §2.7](rewrite/h1-pipeline.md) | Facts' three mark branches as one condition (checked identical on all 16 courses); the stem-mark rule made general (it fixes AH Chemistry 2014 Q8/Q9, section 12); `MAX_PAGES` a warning, not a silent cap; one heavy-figure decision. |

Each generalisation lands as its own change, with its census and its diff read class by class (section 10).

## 7. Known issues and the site list

Every entry of `docs/known_issues.md` and of the user's `docs/bugs-and-issues.md`, and how the rewrite meets it.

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
- **Sizes.** Formulas printed at sizes MathJax does not set (89): `ss2` (decision 9).
- **Word-equation schemes:** fractions drawing a mark the print lacks, the old AH Mathematics schemes' tight radicals,
  and bold italic c and a drawn 0.7 times as tall. Settled by the per-document vertical style and measured settings.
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
  matched to the fonts (decision 10).
- **Options.** Multiple choice whose options are drawn structures in a grid (AH Chemistry), and letters labelling a
  graph's curves (revised Higher Chemistry 2014): option cells.
- **Overlaps.** Overlaps after re-setting (AH Chemistry 11, Computing Science 2, D&M 1): rooms from strokes, and
  overlaps checked at every level.
- **Narrow lines.** Lines a few points narrower than printed (N5 and AH Chemistry's tab columns): measured tabs and
  option cells. Partly fixed; the rest are reported.
- **Code.** The 2014-2017 Computing Science schemes' code: the reference-language rule (decision 14).
- **The editor and site (decision 13):** typing ⇌ and → in the editor, through a character palette; supplementary
  sheets' text searchable, from the page model.

**The user's site list** (stage 4, decision 12):
- A long given runs off the page: givens are wrapped to the piece's width by the layout core.
- New lines typed in a scheme in the editor run past the page: `compact.js` grows the row and pushes what is under
  it, as question text does.
- The LaTeX editor updates only on Done: it typesets live with the shared `typesetOne` and saves as you type.
- "Open in new page" opens a new tab, and the stars left from testing are removed: small site fixes.

**Remaining:**
- **Symbol-font labels drawn in Trebuchet.** A question for sqa-font (a stylistic set), not the converter. The
  comparison's face-aware tolerance stops false flags.
- **An exponent after a closing bracket sits lower than printed.** This is MathJax's rule; `close_sup` is tuned.
- **AH Mathematics lines a point or two off their printed width** (formula widths). They look as printed.
- **Text a picture prints in its own face**, drawn in sqa-font a few points off (Computing Science): by design.
- **Ticked drawn options** are answered on paper.
- **Formula masses under an equation's species** stay a figure (Higher Chemistry 2024 Q9 (a)).
- **A fraction's second term at its subscript's size** (revised Higher 2014 Q25) stays fixed by hand.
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
  pdf/        trace.ts, raw.ts, read.ts (the five reading mechanisms), names.ts, symbols.ts, faces.ts, replay.ts
  text/       rows.ts, chunks.ts
  measures/   document.ts (profile, text profile, furniture, totals, maths style)
  index/      questions.ts, scheme.ts, labels.ts, parts.ts, facts.ts, supplements.ts, credits.ts, write.ts
  structure/  rulelines.ts, claims.ts, regions.ts, slots.ts, tables.ts, answers.ts, sections.ts, runs.ts,
              options.ts, figures.ts, shared.ts (parts merged), region.ts (the claim order)
  maths/      rules.ts, drawn.ts, constructs.ts, formulas.ts, tree.ts, latex.ts, settings.ts, mathjax.ts, answers.ts
  assemble/   ir.ts, frame.ts, schemegrid.ts, scheme.ts, spaces.ts, question.ts
  reset/      reset.ts, rooms.ts, overlaps.ts
  render/     ops.ts, svg.ts (figure files), originals.ts, layers.ts, cmyk.ts
  checks/     coverage.ts, layout.ts, maths.ts, structure.ts, reset.ts
  look/       formula.ts, ink.ts
  compare/    browser.ts, planes.ts, original.ts, frame.ts, report.ts
  run/        cli.ts, pool.ts, worker.ts, context.ts, scheduler.ts, watchdog.ts, reports.ts, progress.ts
  tools/      explain.ts, regress.ts, serve.ts, export-site.ts, fit-mathjax.ts
  test/
site/js/core/ layout.js (+ measure hook, wordsOf, textBox), maths.js, mjtune.js (install / typesetOne), rebreak.js,
              compact.js, frame.js, piece.js, scheme.js (merged frames, highlighted labels)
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

**Stage 1: foundations for every course (about 4,500 lines).**
- **Build:**
  - `core/` and `pdf/`, with the raw trace cache and the re-keyed glyph names;
  - rows, chunks, rule lines, the page index, document measures and furniture;
  - the index stage, with facts, supplementary sheets and credits;
  - the vocabulary file;
  - `regress` able to import the oracle and diff by value;
  - an `explain` skeleton;
  - the worker pool and the scheduler (used by tracing and the index);
  - the outline-character spike (decision 10).
- **Validate:**
  - the page model against Python's page caches for every PDF (characters, positions to 0.01 pt, boxes, sizes,
    fonts and flags, drawings and pictures);
  - the new index files against the committed ones. Part trees must stay identical except accepted fixes: AH
    Chemistry 2014 Q8/Q9 gain part (a) (decision 4), and the garbled-label overrides should become unnecessary;
  - measures and furniture against Python's;
  - printed marks against the classification's.
- **Exit:** every difference classified, and the new index files committed (one per paper).

**Stage 2: the nine courses without formulas, end to end (about 7,500).** Computing Science, Graphic Communication,
Design and Manufacture (`"formulas": false`). Text can only be claimed after formulas, and these courses have none, so
everything but formula reading can be finished and judged on them first.
- **Build:**
  - claims and structure, with shared parts (4.7);
  - assembly, the scheme grid, and re-setting on the site's core (`layout.js` hooks, `rebreak.js`, `compact.js`,
    `frame.js`);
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
  - drawn characters, rule classification, the tree, extent, LaTeX, settings (`sy` from the matrix, the document's
    vertical style, `ss2`);
  - in-process MathJax, the formula look, hand and model answers;
  - originals by replay (AH Mathematics).
- **Order.** N5 Physics first, then Higher and AH Physics, the three Chemistry courses, and AH Mathematics.
- **Validate:**
  - formula by formula against the oracle (matched by page and box);
  - against the maths check's counts (`formula-quality-status`);
  - with contact sheets of every changed formula;
  - with the rule census;
  - then `regress diff` and the comparison for each course.

**Stage 4: the site (about 1,000, plus site and editor changes).**
- `export-site.ts` replaces `export_site.py`, and classification reads the development export.
- **The site and editor follow the format:**
  - no `from`;
  - merged frames with highlighted labels;
  - the document's maths style;
  - `ss`, `sy`, `digits`, `letters` and `ss2` editable (decision 8);
  - the shared glyph sheet, if chosen (decision 11).
- The user's site list (decision 12) and the site-side known issues (decision 13).
- `npm test` and `npm run test:editor` brought up to the new format; every course exported again.

**Stage 5: cut-over.**
- **Delete** the Python converter, the index tools, their tests, the layout twin and its fixtures.
- **Rewrite the docs:** `docs/converter.md` (the pipeline as built), `docs/adding_a_course.md`, the README,
  `docs/data_format.md`, `docs/schemes.md` and `docs/known_issues.md` (what remains).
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

**Agreed (the user, 2026-10-22):**
1. **`from` leaves every object.** Nothing in the site or the review page reads it; it is about 11% of the question
   JSON.
2. **The development export's working keys** move to a sidecar `q/<id>.work.json`, so the public file is the
   contract as it stands.
3. **Formulas:**
   - `sy` measured from the text matrix (kept where 5% or more);
   - a per-document vertical style for the Word-equation schemes, which the editor applies to new formulas there;
   - serif digits drawn at their printed size (the bug of section 12);
   - case fractions emitted as written, not rewritten into `\prescript`.
4. **Re-setting:** re-set paragraphs keep forced breaks; a figure in a table cell becomes the cell's child; shading
   in scheme pieces becomes rect shapes, as the header's already are.
5. **The comparison:** the verdicts change (one formula look; the area rule; reports keep failures only). The review
   page's flags then mean something narrower and should be far fewer on sides already marked OK.
6. **Index files.** One index file per paper (questions, key, scheme rows and parts) rounded to 0.01 pt, instead of
   three with float noise.

**Proposed** (section 14):

7. **Merged frames.** Parts whose printed content crosses their border become one frame, stored under the first part
   with `{"same": …}` for the others; slots carry their part (decisions 1-3).
8. **More editable settings.** `ss`, `sy`, `digits` and `letters` become editable in the formula popover, with `ss2`
   new (decisions 8-9).
9. **A shared glyph sheet for formula SVGs** (`<use>`), saving about 57 of the 79.5 MB of formula SVG in `site/data`
   (decision 11).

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

## 14. Decisions

### Settled by the user's answers (2026-10-22)

- The rewrite comes first: no new subject until it is done, and the site goes public only after the whole conversion
  is finished.
- No working conversion is kept along the way.
- Formula sizes: `sy` from the text matrix (kept from 5%), and a per-document vertical style for the Word-equation
  schemes.
- The output changes of section 11, items 1-6.
- The serif-digit bug is fixed in the rewrite, not in Python first.

### For the user

Recommendations in **bold**.

1. **Shared content** (4.7): parts whose printed content crosses their border are merged into one frame, drawn
   whenever any of them is shown, the shown parts' labels highlighted, on both the scheme and the paper side.
   **Yes.**
2. **The highlight:** **the label in the theme's accent colour on a light tint of it**, the other labels as printed.
3. **Shared content the converter cannot see** (a diagram in one row used by the next): marked by hand from the review
   page and in the editor. **Yes.** A list of the questions the user knows of gives the test cases.
4. **AH Chemistry 2014 Q8/Q9's new part (a)** needs its labels: **by hand, following `docs/classification.md`**
   (free), or a paid batch of two questions (it would repeat paid questions).
5. **Lines pushed past their box** by a wider formula: flag **only where the overrun meets something**, or every one
   (29 such flags on sides marked OK today).
6. **Re-setting beside something:** text with something beside its lines **keeps its breaks and is set smaller to
   fit**, down to 0.6 of its size (the floor labels already have), instead of re-breaking once it is 20% too wide
   (10% for other text, unchanged). A look decision.
7. **Overlaps inside table cells and groups** checked too: **yes**. More scheme flags, but real ones.
8. **`ss`, `sy`, `digits` and `letters` editable** in the formula popover: **yes** (the editable-adjustments rule).
9. **A second-level script size per formula** (`ss2`, editable) for the 89 formulas printed at sizes MathJax does not
   set: **yes**.
10. **Outline characters matched to the fonts** (a spike in stage 1). If it works, formulas drawn as outlines become
    text: **yes**.
11. **The shared glyph sheet** for formula SVGs (−57 MB) in this rewrite: **yes**, while the format is changing anyway.
12. **The user's site list** (`docs/bugs-and-issues.md`) in stage 4: **yes**. Two of its five items come out of the
    shared core.
13. **Site-side known issues:** a ⇌/→ palette in the editor, and supplementary sheets' text searchable: **yes**.
    Ticking drawn options on screen: **no**.
14. **The Computing Science 2014-2017 schemes' code** found by a reference-language rule: **try it** (medium
    confidence).
15. **One run across all courses**, its pool sized by memory, replacing "one course at a time": **yes**, once stage 1
    has measured the memory.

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
- Glyph names re-keyed to drawn keys, with votes per course.
- Complete standard Wingdings tables, checked against sqa-font's coverage.
- The index an explicit command writing committed files.
- Vocabulary in one JSON file, with course additions in `course.json`.
- The PNG fallback for figure files decided by payload (about 2 MB).
- MathJax and mupdf one per worker; `SharedArrayBuffer` sharing only if measurements call for it.
- No paid asker for the maths fallback; failing formulas listed in a file.
- The development server in Node.
- `derotate`, `to_a4` and `answer_space` stay one-off Python scripts.
- Diffs tolerate 0.01 pt; Python's rounding emulated only while validating.
- A fresh Python run as the oracle before anything else.
