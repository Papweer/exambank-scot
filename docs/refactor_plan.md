# Converter refactor plan (2026-10-13)

A review of the whole conversion system (`tools/convert.py`, `tools/converter/`, `tools/mathcheck.mjs`, the
rendering core in `site/js/core/`) and the order in which to refactor it. Performance comes first, but never at the
cost of maintainability; old, unused and unnecessary code and files go. The detailed findings came from three
read-only reviews (foundations; lines/maths/sections; assembly/checks/export) and a profile of every stage on the
1/10 sample.

## Where the time goes

Full run (all six stages, 724 questions) after the first speed fixes: **11 min 25 s** (layout 0:57, coverage 0:23,
maths 2:16, reset 1:34, structure 3:05, questions 3:10). The 1/10 sample (73 questions): 2 min 20 s.

Profiled on the sample, every stage repeats the same work in its own process:
- **Loading the page caches**: 7.5–8.8 s of every stage (JSON decode of millions of small dicts; pickle is barely
  faster: *measured* 0.61 s against 1.02 s for six documents). Six stages load every document six times.
- **Building the questions**: `sections()` 16–18 s in each of five stages; `assemble.question` again in reset,
  structure and questions (and `piece_items` twice per build).
- **Figure files**: structure regenerates every figure's SVG only to read its check, then export regenerates them
  all again (≈ 4.5 min each in a full run; 5,920 files, 374 MB).
- **MathJax**: the maths check starts node once per question (8.4 s of 30 on the sample); export typesets
  everything again at other sizes, so nothing is reused.
- **Measures recomputed after any edit**: `page.kept` stamps every measure with the hash of every converter file,
  so an edit to `tex.py` recomputes every document's profile and furniture (≈ 36 s on the test set).

## How each step is verified

- `python tools/convert.py --sample --stage …` (every tenth question), then `python tools/regress.py diff full15
  --sample`: stage reports, exported question files and figure-file digests compared with the latest snapshot (`base`
  at 5b45e21 before any refactor; now `full15`, all 724 questions after dashed lines stopped making tables and the schemes kept their header out; the older ones deleted). A refactor step must come out **identical**. Bugs found on the way are
  fixed (the user, 2026-10-13: output may change where a fix is verified to be an improvement), each in a commit of
  its own: its differences are read one by one and each must be an improvement; the snapshot is then saved again.
- `pytest tools/tests` and `node tests/layout.test.mjs` (seconds).
- Every run has a timeout; each question has `--limit` seconds (60).
- One full background run at the end of each phase, after a clean sample; never stopped once started.

## Phase 1: one run, one build (the big win)

1. **Stage registry and combined runner.** Each stage declares its per-question function, its summary and any
   batch step; `convert.py --stage all` (and lists like `layout,maths`) runs them in one process: per question the
   spec once, sections once (the checks that read sections run before assembly, since `sections.fit` changes them),
   coverage, one assembly, the re-setting check on the assembled question (characters noted before re-setting, no
   deep copy), structure on the same question, export collecting; one MathJax batch at the end. Every document
   loads once per run. `layout.MATHS` (MathJax widths, process-wide) must stay empty until the export batch, as
   today, or re-set widths change: the identical-output check catches it.
2. **MathJax cache on disk**, keyed by (LaTeX, script share) at size 1 and the hash of `mathcheck.mjs` and its JSON
   files; results scaled in Python exactly as `mathcheck.mjs` scales them (`v / 1000 * size`, the same floating
   operations). One node process per run for what is missing. Used by the maths check, the export, the maths
   review list and the model fallback.
3. **Figure-file cache**: a file and its check kept by (page stamp, page, box, kind, the other objects' lines,
   `drawings.py`'s hash, PyMuPDF's version). Export writes a file only when its bytes change and deletes orphaned
   `fig-*` files; structure reads the cached check. (Structure today checks a file made without `_others`, not the
   one exported: its reports may change where that matters.)
4. **One cache module** for pages, measures and the names table: atomic writes and tolerant reads everywhere; each
   cache stamped by the hash of the code it imports (walked from the imports, so no hand-kept list) and the input
   files it reads (the index file is missing from profile's today); the page cache stamped by its own document's
   glyph names, not the whole names table.

Expected (estimate): the full run from 11½ minutes to about 4.

## Phase 2: hot loops (output identical)

1. **Pure helpers memoised**: `faces.family` (≈ 67 font names; a `re.sub` and up to 18 `re.search` per call, three
   calls per glyph in `formulas`), `layout.text_width`, `furniture.totals`; one width list per line in
   `place_runs` (each run is measured twice today).
2. **One per-page index** (glyphs by number; glyph centres sorted by y; rules by position), built once and used by
   `slots`, `spec._snap_rows` (133 ms a call today: it rescans the page per rule), `piece_items`, `checks._side`,
   `tex.latex` and `assemble._slot_object` (both build a page-wide dict per formula or slot).
3. **Spatial loops**: `figures.clusters` by union-find over grid buckets (3.7 s on 2023 P2 Q9's 74,000 strokes;
   output order kept), `sections._between` by bisection, `maths.constructs` / `drawn_surd` / `drawn_brackets` and
   the outline check prefiltered, `maths._box` built once per merge.
4. **Per-line work once**: `lines.rows` computes each glyph's axes once (four times today), `lines.lines` looks for
   a script's base in a baseline window instead of every pair, the formula growth loop keeps its running maximum
   instead of rescanning, `_space_gaps` once per line, no list copies to test a length, underline rules once per
   region with a y band, `piece_items` and table grids once per question.
5. **reset.py**: each text measured twice (printed and re-set) into a record instead of about ten `place_runs`
   calls; the overlap check as an x-sorted sweep with boxes computed once.

## Phase 3: cut what is unused

- **Code**: `page.in_rect`, `names.unresolved`, `tables.cell_at`, `options.options`' `answer`, `runs._attrs`'
  `base_size`, `checks.structure`'s `q`/`with_files`, `_lines_top_old`'s `old_style`, `_overlaps`' unused defaults,
  `_svg_marks`' `size`/`w_pt`, `ctx["justified"]` and the discarded `found` in sections, unreachable branches in
  maths and sections, the dead marking-scheme loop in `compare.run`, the never-hit `_cache` dicts behind `@kept`,
  the text profile's `decimal`/`justified`/`symbol` (computed for every document, read by nothing), `common.GROUPS`,
  `faces.base_name`, needless lazy imports, the JS `ph`/placeholder branches (exported runs never carry `ph`).
- **Output**: an allow-list of private keys in the export (`_draw` alone is 74,000 numbers in 2023 P2 Q9; the site
  reads none of `_draw`, `_ink`, `_drawn`, `_pics`, `_src`, `_box`, `_options`, `_others`).
- **Files**: `review/cmp/` (109 MB) and the 247 `*.compare.json` reports are stale output of the comparison stage
  (not run since milestone 3); deleted with it or regenerated when it is repaired (decision 2).
- **Kept, with reason**: the classification and site pipeline scripts (`words.py`, `questions.py`, `marking.py`,
  `parts.py`, `dump.py`, `export_site.py`, `crops.py`, `fonts.py`, `sqa_font.py`, `check.py`, `taxonomy.py`): they
  build the indexes the converter reads and the crop-based site still served; the crop parts go when the site
  renders converted questions. `fit_mathjax.py` and `mathjax_glyphs.py` made the tracked MathJax tuning files and
  are how they are remade.

## Phase 4: structure and readability (output identical)

- **Shared helpers** in one module: union box, centre-in-rect (seven copies today), centre-x, gaps, `walk`, object
  box and text, table-cell offsets, `NUMBER`; one by-number map; one catalogue lookup; `parse_id` beside
  `question_id`.
- **One way to choose a formula's LaTeX** (hand fix, model answer, rules; four slightly different ways today, so the
  maths review can show other LaTeX than the export) and one iterator over every formula of a question.
- **reset.py**: an explicit measurement context instead of the module dicts `_OLD`, `_OLDW`, `_STEP` keyed by
  `id()`; one re-set-and-compact loop for pieces and table cells.
- **assemble.py**: `_piece` (ten jobs) split; the globals `_items`, `_fig_count`, `_qid` passed as parameters; no
  calls to other modules' private functions (`options._choose`, `runs._underlined`, `lines._advance`).
- **Modules**: the text profile out of `profile.py` (no import cycle with furniture), slots out of `furniture.py`,
  the cache code out of `page.py`.
- **Long functions in phases**: `maths.formulas`, `maths.constructs`, `tex._line`, `tex._block`,
  `sections._build`; no writing into input dicts (`tex._line`'s `_lv`).
- **Names and numbers**: thresholds named and explained where they are used; one name per idea (`_label`/`_text`
  mean different things in reset and scheme; `k` is a scale, a region index and a key); docstrings and
  `converter_plan.md` brought up to date (the plan still promises `.svgz` files and PDF snippets).

## Phase 5: behaviour changes (each its own commit; differences read)

- **Bugs**: `maths_model.run` leaves `ok` unbound on a "NOT A FORMULA" answer and counts not-formulas as failures;
  the comparison stage trips the 60 s limit (it exports without ticking); `maths_list` ticks before each question,
  so a timeout names the wrong one; `make_layout_fixtures.py` crashes since marking pieces became rows (the shared
  Python/JS fixtures cannot be regenerated); pseudo-glyph numbers can collide in maths; furniture compares repeated
  rows with spaces against segments without; the footer fallback (0.97 h against `footer_y`'s 0.97 h − 4); a
  radical's vinculum removed by identity misses split segments; script chains resolve two levels only.
- **One rule where there are several**: script levels (lines, tex, maths: different thresholds), bracket stacking
  (maths and tex), a √ glyph against a bar (maths 0.3 em, tex 0.4 em), the overline test (maths and tex), the four
  operator sets, "a vertical rule crosses this line" (three tests), "a prose line" (two),
  the underline test (two); a figure's band in a scheme row taking texts far from its drawings (2014 P1 Q30 (a)(iii),
  flagged `_far`); the re-setting context filled for every container (table cells lack the printed width
  today, option texts everything) and `fitted` texts reported.

## Decisions for the user

1. **Typeset formulas before re-setting**, so re-set lines use MathJax's widths, as the site does (today they use
   the printed widths). Changes re-set output. Recommended. *Decided* (the user, 2026-10-13): done.
2. **The comparison stage** (`compare.py`, `shoot.mjs`, `devsite/pieces.html`): it clears items without review on
   the documents in their own font, as the plan intends, but has not been run since milestone 3 and has broken with
   the rows and the time limit. Repair it (recommended: it is how review time stays small) or delete it. *Decided*
   (the user, 2026-10-13): repaired (see the Done table).
3. **`courses/higher-physics/built_papers/`** (39 MB in git, "kept for reference"): keep or delete. *Decided*
   (the user, 2026-10-13): deleted.

## Done

| Step | Commit | Sample, all stages | Output |
|---|---|---|---|
| baseline (separate stage processes) | 5b45e21 | 2 min 20 s | `base` |
| 1.1 combined runner (`--stage all`) | 065de35 | 60 s | identical |
| 1.2 MathJax kept at size 1, one node process per run | 89ed141 | 27 s (55 s with the cache empty) | identical |
| 1.3 figure files kept; written only when changed; orphans removed; structure checks the exported file | dda5cae | 21 s warm | changed, verified: 128 orphaned files gone; the figure check made exact ("lost"/"kept"); table rule junctions claimed with the rules (2012 P1 Q21's three fake figures gone, 16 questions' rows and figures without junction bits, text identical); new snapshot `s13` |
| 1.4 measures stamped by the code they import (`store.module_stamp`) and their input files; page caches by their own glyph names, written atomically; the names table read once, before the first question | 687553e | 21 s warm, and 21 s after an edit to `tex.py` (the measures are no longer remade) | identical |
| Phase 1 full run (all six stages, 724 questions) | — | 4 min 3 s, from cold (11 min 25 s before) | structure 716 → 705: the exact figure check found 11 figure files with faults |
| fix: a table's rules are not a figure's "others" (the scheme draws them in place) | 8cdb6c6 | — | 4 of the 11 pass; changed pixels all on table rules; the 7 left (formula curves PyMuPDF cannot remove) in known_issues.md, detected by the structure check |
| 2.1 text widths kept per string (font units, exact); underline rules found once per region, each against the glyphs in its reach; each glyph's axes worked out once in `rows` | f5179e7 | 19.4 s warm | identical |
| 2.2 a page's items indexed by height for the regions; piece items made once per question; font families memoised; the catalogue's distinct questions kept on disk | 8aca1ff | 19.0 s warm | identical |
| 2.3 pages cached one file each (pickle) and read when first asked for; the question totals kept like the other measures | a46aa64 | 7.7 s warm | identical |
| 2.4 the height index shared (page.by_height) by regions and slot labels; no list copies to test a length. 3.1 dead code out (pyflakes, vulture and the review): unused imports, locals, functions (`page.in_rect`, `tables.cell_at`, `common.GROUPS`), parameters, unreachable tests, the unread `justified` flag and the text profile's unread fields, caches `@kept` made redundant | 5ac76f6 | 7.6 s warm | identical |
| 3.2 the export writes only the private keys something reads (`_fill`, `_ph`, `_check`, `_far`, `_reset`); the browser's `ph` and placeholder code (exported runs never carry `ph`) and its CSS removed | 6d2a92d | 7.9 s | changed, verified: identical once the dropped keys are left out of the old files; new snapshot `s32` |
| 3.3 the layout fixture generator mended (rows; every question re-set before any is typeset); taxonomy's unused helpers removed | 2df770a | — | — |
| 4.1 `geometry.py`: the box tests written out in seven places (centre in a rectangle, a glyph's centre, an object's box) in one module | 1eddbdb | 7.4 s | identical |
| 4.2 one choice of a formula's LaTeX (`maths_model.choose`) and one walk over a question's formulas (`sections.each_formula`) for the export, the maths check, the review list and the model's list; the check's failures carry their formula's key | 13d0f87 | 8.0 s | identical; the maths review list now shows the LaTeX the export uses (1 formula of the sample: 2013 P1 Q24's model answer, before shown as the rules' garbled one) |
| 4.3 reset.py: a `Setting` (styles, scale, report and what each text printed) passed explicitly instead of three module dicts keyed by `id()`; one re-set-and-compact loop (`_frame`) for pieces and table cells | 928bb21 | 7.7 s | identical (the first try measured a frame's bottom after compaction, not before: caught by the diff) |
| 4.4 assemble.py: `_piece` split (`_claims`, `_figure_files`, `_drawn_record`), its globals (`_items`, `_fig_count`, `_qid`) passed explicitly; no other module's private names used (`lines.axes`, `advance`, `space_gaps`, `runs.underlined`, `maths.lies_under`, `with_scripts`, `options.letter_ids`, `fonts.TEXT`, `TSPAN`) | ebf0d90 | — | identical |
| 4.5 the text profile in `textprofile.py` (no import cycle between profile and furniture), the slots in `slots.py` (furniture.py keeps the per-document furniture and totals) | 1f861c0 | 7.6 s | identical |
| 4.6 the long functions in named steps: `maths.formulas` (construct placeholders, glyph kinds, a formula's span, outlines), `tex._line` (levels kept locally, not written into the formula's glyphs; atoms; emission), `tex._block` (root, overline, fraction sharing one tail), `maths.constructs` (bars, drawn roots, tall brackets), `sections._build` (a line's step, adding it; each line's step predicted once, not per section tried) and the line records' marks-beside test (made for a line's first chunk only) | db52b21, 3d7e164, afb6295, 8a74014, (this) | 8.0 s | identical |
| 4.7 names and numbers: one name per idea (a scale `scale`, a formula's key `key` beside the piece's `piece`, a region's index `rno`; reset's `_short`/`_set_text`, scheme's `plain`); thresholds named or explained where used (maths `LEVEL`, `BAR_LENGTH`; tex `FULL`, `QUAD`, `SPACE`, `BAR_MAX` shared with maths; tables `EDGE`, `DIVIDES`; assemble `SIZE_TOL`); assemble's copies of scheme's `NUMBER` and text join gone; module docstrings up to date; `names.unresolved` (unused) removed | f9937bc, 407301e, fafcef0 | 8 s warm (40 s after a change to code the measures import) | identical |
| 4.8 `converter_plan.md` (modules, drawing files, reports, a "Running" section) and the README (install line, converter usage) brought up to date | (this) | — | — |
| Phase 4 full run (all six stages, 724 questions) | f5b8db3 | 2 min 58 s (the figure files remade: `drawings.py` had changed) | as before: layout 683, maths 4,241/4,241, coverage 724, re-setting 724, structure 709. Against `full0` (saved before the Phase 1 run: its 651 non-sample questions were the pre-refactor output) every question's text is identical; the rest is the two verified fixes: 4,211 orphaned figure files gone, four questions' fake junction figures gone (ids and frames shift with them), the exact figure check (6 known curve faults), and 30 changed figure files, each remade byte for byte by the old rule (25 with table rules redacted, 5 with junction specks too). New snapshot `full4`. Seen on the way: 2014 P1 Q30 (a)(iii)'s arrow now takes "A" and "(1)" as far labels (before, two fake figures took them; flagged `_far`) |
| 5a `maths_model.run`: a NOT A FORMULA answer no longer leaves `ok` unbound and counts as settled (unit tests with the model stubbed); the maths review list ticks after each question | 5e3568c | — | no question output |
| 5b latent bugs: script levels summed along the whole chain; a drawn radical's split vinculum removed; pseudo-glyph numbers unique per drawing; the footer fallback by `footer_y`'s rule | 534cff0 | full run 1 min 15 s | identical on all 724 (none fires in this course) |
| 5d one overline test, one √-glyph test (0.4 em), one bracket stacking (a right brace's extenders stay with it) for maths and tex | b00b80e | — | 2025 P2 Q7's tall brace its own object at the printed brace (was a small `\}` glued to line 2); snapshot `full5` |
| 5e one operator set (`symbols.BINARY`), one vertical-rule test (0.3 pt), one underline rule (`runs.underline_rules`: scripts count as what stands over a rule; a rule joined to other lines is a wire or an arrow, not an underline); every text noted before re-setting; fitted texts counted | c5aad14 | full run 1 min 14 s | 2017 P2 Q6's "E₀ - E₃" one formula; 2012 P1 Q31's "12 V" and 2008 P1 Q21's "30 m s⁻¹" labels no longer underlined; 2013 P1 Q30's underlines claimed; snapshot `full6`. Tried and dropped: a 0.5 pt rule test (split 2016 P2 Q4's "of travel"), underline pieces at one height only (lost revised 2013 P1 Q30's stepped underline), repeated furniture counted by segment (made 2026 P2 Q6's "Accept:" and marks slots furniture) |

Left, with reasons: script levels stay two rules (lines.py's are relative to a text line, tex.py's to each part of a
formula: a numerator has its own baseline); the two prose tests stay apart (one decides cuts, the other feeds the
measured widest space every cut reads: merging moves it for every document with no fault to fix); the comparison
stage's time limit waits on decision 2; texts far from a figure taken as its labels (27 figures, flagged `_far`) are
in `known_issues.md`, since distance alone cannot tell them from genuine labels set apart.
| Decision 1: formulas typeset before re-setting (the re-set style measures them at MathJax's width for their size; the printed measures keep the printed widths); a label shrunk to its room has its box widened to it | (this) | full run 1 min 15 s | 131 questions' re-set output changes: texts with formulas running past their boxes once drawn as the site draws them 149 → 0; 248 labels set smaller (191), 36 paragraphs re-broken (39), the invariants hold on all 724; snapshot `full7` |
| Decision 2: the comparison repaired: it compares the development export as it stands (no export of its own), only questions whose paper side changed (`export.paper_digest`) or whose checker changed (`compare.checker`), within the time limit (one Chromium batch, then a tick per question); word matching 3x faster with identical results (one dilation per word, shifted, not 25); fixed spaces end words; formulas masked out of the words' ink (as the plan said; 0.2 em wider masks tried and dropped: 18 fewer cleared); its verdicts in the review list and page (a ring for a side cleared whole, not "to look at"; uncleared objects outlined, by `data-id`) | (this) | first comparison 7 min; afterwards only what changed (2 s with nothing) | 6,033 of 6,215 objects cleared (97.1%); 264 of 375 2016+ paper sides cleared whole; it found sqa-font's sixth-space kerning and the angle arcs read as brackets (fixed in c30c1fb) |
