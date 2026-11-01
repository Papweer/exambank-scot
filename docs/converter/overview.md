# The converter

The converter (`pipeline/`, TypeScript run by Node 26) turns a course's past papers and marking instructions, as PDFs,
into the site's questions: text, formulas, drawings and tables placed where the paper prints them, in the format of
[../format.md](../format.md). It then checks every question against its print and lists what still needs a person's
look on the review page. This file covers what it does, its goals and limits, its inputs and outputs, the stages at a
glance, the commands in the order a course uses them, how to check a change, and the review page. The commands and
tools in detail are in [run_and_tools.md](run_and_tools.md); each stage has its own file.

Contents:

- [What it does](#what-it-does)
- [Goals and limits](#goals-and-limits)
- [Inputs](#inputs)
- [Outputs](#outputs)
- [The stages at a glance](#the-stages-at-a-glance)
- [How a run is organised](#how-a-run-is-organised)
- [The commands, in the order a course uses them](#the-commands-in-the-order-a-course-uses-them)
- [Checking a change](#checking-a-change)
- [The review page](#the-review-page)
- [Working on the code](#working-on-the-code)
- [Decisions](#decisions)

## What it does

For each course (`courses/<course>/`), the converter:

1. reads every PDF once into a cache of its glyphs, drawings and pictures, and measures each document (its body face
   and size, leading, spacing, furniture such as headers and footers);
2. writes an **index** file per paper: its questions, their parts, labels, marks and the regions of the pages each
   part covers, in the question paper and in the marking scheme;
3. converts each question: claims every item in its regions for exactly one object, reads its formulas into LaTeX,
   assembles the frames the site draws, re-sets a document printed in another face than the papers' house sans
   (every marking scheme, and the papers printed in another face), and writes the question with its figure files into
   the **development export**;
4. checks each question by rules, then draws it with the site's own rendering core in Chromium and compares the
   drawing with the print;
5. writes each question's reports and its **review list** entry (why each side still needs a look) into the course's
   reports database, which the review page reads;
6. on command, writes the site's dataset (`site/data/<course>/`) from the development export, the index and the
   classification.

A **side** is a question's paper side or its scheme side. A **piece** is a part of the question as printed on the
paper (the stem, then each part that prints text); a **frame** is what the site draws for a piece, a marking row or
the scheme's header row.

## Goals and limits

- **As printed.** A converted question shows the same lines, breaks and positions as its print. Text is set in the
  site's fonts at its printed size; formulas are LaTeX typeset by MathJax, tuned to MathType's look. Structure is added
  around the printed content; the content is never re-flowed into a new design.
- **General rules.** Every rule is about the documents (their faces, layouts, editors), never about one question. A
  measure that varies is explained from the raw data before any value is fitted to it, and a per-document value is
  used only for a real per-document setting with a named cause (`CLAUDE.md`).
- **Checked.** Every question goes through the checks and the comparison. What they cannot clear goes to the review
  page; a side printed in the house face that passes everything is cleared without a look.
- **No model.** The conversion has no model answers. A formula the rules cannot read is flagged for review.
  `courses/<course>/maths_model.json` (paid formula readings kept from an earlier converter) is never read by the run.
- **Limits.** Some things stay with a person: what the checks flag (spacing the site does not follow, formulas drawn
  a little unlike their print, re-set text a little off its marks), misprints in the papers, and the open classes in
  [../known_issues.md](../known_issues.md). AH Mathematics is a course shown as printed: the site draws its printed
  originals everywhere but the editor (`course.json` `"originals": true`), but it is converted, checked and compared
  like any course.

## Inputs

| File | What it is | Read by |
|---|---|---|
| `courses/<c>/course.json` | The course: its series (by folder and years), options such as `formulas`, `options`, `originals`, `unknown_faces`, `code_faces`, `answer_space`, the exam and sheets | everything |
| `courses/<c>/papers/<folder>/<year>_{paper,ms,supp}.pdf` | The question papers, marking instructions and supplementary sheets | reading |
| `courses/<c>/index/<paper>.json` | The index, one file per paper, committed (made by `cli.ts index`) | every per-question stage |
| `courses/<c>/index_overrides.json`, `credit_overrides.json` | Hand fixes of the index (a label at a place, a part's marks, a question's number), each with its reason; a credit the paper numbers wrongly | the index |
| `courses/<c>/outlines.json` | Characters printed as outlines or pictures, as accepted on the review page's Outlines tab | reading |
| `courses/<c>/corrections.json` | One-off hand changes of one paper (`show`, `track`), pinned to their glyphs | assembly, the checks |
| `courses/<c>/text_overrides.json` | Words a printed paper lost or misprinted, put right by hand | assembly |
| `courses/<c>/classification/` | The labels (`<paper>_paper.json`), the identical questions merged (`identical.json`) | the index (facts), the run (`identical.json`), the site export |
| `courses/<c>/taxonomy.md`, `relationships.json`, `answer_space.json` | The course's vocabulary, its relationships as printed, a booklet course's answer spaces | the site export |
| `courses/<c>/testset.json` | A list of questions for `--testset` (Higher Physics has one) | the run |
| `shared/vocabulary.json` | The face table, labels, titles, phrases, footers, and the installed fonts the run checks at start (`references`) | everything |
| `shared/glyph_keys.json`, `shared/chars.json` | Glyphs named by hand, by outline key; the character classes | reading |
| `shared/font_sources/` | Reference PDFs whose glyphs vote on unnamed glyphs' characters | reading |
| `shared/mathjax/` | The MathJax tuning (`style.json`, `glyphs.json`, `advances.json`) | formulas, the site |
| `shared/fonts/sqa-font-sources.json` | Which design each of sqa-font's glyphs is traced from | the comparison |

The run also opens a few installed fonts (Windows' core fonts: Times New Roman in four styles, Trebuchet MS regular
and italic, Symbol and MT Extra, listed in `shared/vocabulary.json` `references.files`, each with its hash) to read
characters printed as outlines. `core/fonts.ts` checks them before `convert`, `census` and `compare` on a course with
formulas, and before `serve`: a missing file or another version stops the command with exit code 2. Nothing of them
reaches the site.

## Outputs

Everything the run makes lives in `courses/<c>/pipeline/`, which git ignores:

| Path | What it is |
|---|---|
| `export/q/<id>.json` | The development export: each question in the site's format |
| `export/q/<id>.work.json` | Its work file: printed boxes, sources, each letter's box and face, the selections the comparison replays, the re-set report, corrections that matched nothing |
| `export/q/<id>/` | Its figure files (SVG or PNG) and, for a course shown as printed, the originals |
| `reports.sqlite` | Each question's stage reports, times, comparison report and review list entry ([run_and_tools.md](run_and_tools.md#the-reports-database)) |
| `cache/` | Raw traces, document measures, votes, equation styles, outline readings, the old papers' grid, captures ([run_and_tools.md](run_and_tools.md#caches-and-stamps)) |
| `snapshots/<name>.sqlite` | `regress` snapshots |
| `progress.txt`, `census.json` | The last `convert`'s progress line and summary; the last census |

Committed outputs: `courses/<c>/index/<paper>.json`, the classification facts the index writes the first time
(`classification/<paper>_paper.json`), and the site's dataset `site/data/<c>/` (`cli.ts export-site`).

The converter is not the only reader of its outputs. The Python classification tools read the index files
(`tools/common.py`'s loaders, `tools/check.py`) and the development export (`tools/classify.py` builds each request's
text from `export/q/<id>.json`; `tools/answer_space.py` reads another course's export), so a change to either format
is followed there too ([2_index.md](2_index.md#pitfalls), [5_assembly.md](5_assembly.md#pitfalls)).

## The stages at a glance

The units of work are the **document** (one PDF, for tracing and measures), the **paper** (a year's question paper and
its scheme, `<folder>_<year>`, for the index) and the **question** (`<folder>_<year>_p<part>_q<n>`, for everything
after).

| # | Stage | Code | What it does | Doc |
|---|---|---|---|---|
| 1 | Reading | `pdf/`, `text/`, `measures/` | Each PDF traced once (mupdf.js) into a raw cache; the page model: glyphs named, the readings (ligatures, circled numbers, minus signs, fake bolds, outline characters), drawings and pictures in paint order; rows, lines with their scripts, chunks; each document's measures and furniture | [1_reading.md](1_reading.md) |
| 2 | The index | `index/` | Per paper: questions, scheme rows, part labels, marks, regions, supplementary sheets, credits; written by `cli.ts index` | [2_index.md](2_index.md) |
| 3 | Structure | `structure/` | Every item of a question's regions claimed once (furniture, slots, tables, underlines, answer space, text, figures, cells), sections with their runs, options, content shared across a part's border | [3_structure.md](3_structure.md) |
| 4 | Formulas | `maths/`, `look/formula.ts` | One formula tree from the glyphs and rules, LaTeX with each glyph's expected place, settings per formula and an equation style per document, typeset in the worker by MathJax | [4_formulas.md](4_formulas.md) |
| 5 | Assembly | `assemble/`, `reset/`, `render/`, `tools/export-site.ts` | Frames, the scheme drawn as printed, a document in another face re-set in the site's fonts, figure files and originals by replaying the PDF, the export and its work file; the site's dataset | [5_assembly.md](5_assembly.md) |
| 6 | Checks | `checks/`, `compare/`, `look/ink.ts`, `run/review.ts` | Coverage, layout, spacing, structure, re-setting, maths; the comparison in Chromium; the review list | [6_checks.md](6_checks.md) |

Per question these run as named **stages** (`run/stages.ts`): `spec`, `claims`, `export`, `coverage`, `layout`,
`spacing`, `structure`, `reset`, `maths`. The comparison is a command of its own (`compare`), run after `convert`.

## How a run is organised

- **One process, a pool of workers.** `node pipeline/run/cli.ts` runs on the main thread; persistent worker threads
  (`run/pool.ts`, `run/worker.ts`) do the work, each keeping the documents it has opened (up to about 400 MB) and
  MathJax once started. Costly tasks go first, and a freed worker prefers a task whose documents it holds.
- **A question's work is lazy.** `run/context.ts`'s `QuestionContext` makes each node (the spec, each side's claims,
  the formulas, the assembled question) once, however many stages ask for it, and times it. A document's loading is
  charged to the document, not to the question that happened to load it.
- **Failures are data.** A stage's error becomes that stage's failure with a code; a task over its time limit is
  stopped and recorded as `timeout`; the run carries on. Every check's finding is a failure with a cause code in
  `reports.sqlite`.
- **The main thread writes.** Files go into the export and rows into `reports.sqlite` from the main thread only, so a
  run's output does not depend on the number of workers.
- **One course per call for heavy runs.** A worker keeps every course's documents it has seen and WebAssembly memory
  never shrinks, so a run over several courses is a chain of calls, a course each. Heavy runs go to a machine with
  memory to spare.

Details: [run_and_tools.md](run_and_tools.md).

## The commands, in the order a course uses them

| Step | Command | What it does | More |
|---|---|---|---|
| 1 | `node pipeline/run/cli.ts trace --course C` | Traces every PDF into the raw cache, in parallel. Optional: any stage traces a PDF it needs on first use | [run_and_tools.md](run_and_tools.md#trace) |
| 2 | `node pipeline/run/cli.ts index --course C` | Writes each paper's index file, and the classification facts the first time. A change to a part tree or a marked label is refused without `--accept-parts` | [2_index.md](2_index.md) |
| 3 | `node pipeline/run/cli.ts convert --course C` | Runs the per-question stages: the export, the checks, the reports and the review list | [run_and_tools.md](run_and_tools.md#convert-and-census) |
| 4 | `node pipeline/run/cli.ts compare --course C` | Draws each question whose export or comparison code changed with the site's core and compares it with its print | [6_checks.md](6_checks.md#the-comparison) |
| 5 | `node pipeline/run/cli.ts serve` | The review page at `http://127.0.0.1:8770/` | [6_checks.md](6_checks.md#the-review-page) |
| 6 | `.venv/bin/python tools/classify.py …` and the other classification tools | The labels | [../courses/classification.md](../courses/classification.md) |
| 7 | `node pipeline/run/cli.ts export-site --course C` | Writes `site/data/<course>/` and `site/data/courses.json` | [5_assembly.md](5_assembly.md) |
| 8 | `.venv/bin/python site/build.py`, then `npm test` | The site built, walked, and checked clean of the papers' fonts | [../site/overview.md](../site/overview.md) |

`--all-courses` in place of `--course C` runs every course (in one process: keep it to light commands such as `index
--check`). A new course follows [../courses/adding_a_course.md](../courses/adding_a_course.md), which adds the checks
and pitfalls of each step.

## Checking a change

A change to the converter is checked on the questions it touches, and a few it should not change, before and after.
A whole course is run once the touched questions are right; every course once a block of work is done.

1. **Before:** snapshot the course's results:
   `node pipeline/tools/regress.ts save NAME --course C --questions` (each question's export, figure files, reports,
   comparison and review entry). For a change to reading or measuring, snapshot the page models and measures too:
   `node pipeline/tools/regress.ts save NAME-pages --course C --pages --measures [--sources A,B]`.
2. **The change**, then `npm run check` (types) and `npm run test:pipeline` (unit tests, seconds).
3. **After:** convert and compare the touched questions:
   `node pipeline/run/cli.ts convert --course C ID…`, then `node pipeline/run/cli.ts compare --course C ID…`.
   `--failed [stage]` converts again what failed last time; `--sample` (every tenth question and the costliest tenth)
   is a first quick look across a course.
4. **Compare** question by question: `node pipeline/tools/regress.ts diff NAME --course C` lists every question whose
   export, reports, comparison or review entry changed, with the paths that differ, and `regress.ts summary NAME
   --course C` the counts that moved (the comparison's failures by check, failing stages, malformed and cleared
   sides); for a reading change, `regress.ts diff NAME-pages --course C` too (numbers within 0.01). A change meant to
   change no output must show no difference.
5. **Look** at what changed: the review page shows each question as printed beside as converted, with every flag
   marked where it was found; `node pipeline/tools/explain.ts --course C ID [glyphs | rows | claims | reset | why
   SELECTOR]` says what the pipeline read and which rules decided it; `pipeline/tools/comparesheet.ts` and
   `resetsheet.ts` draw contact sheets of the comparison's and re-setting's findings
   ([run_and_tools.md](run_and_tools.md#the-tools)).
6. **The full run** of the course (`convert`, then `compare`) once the touched questions are right; after a site
   export, `npm test`.
7. **Before a data commit**, read what every question now says against the committed data, in a fresh site export:
   `node pipeline/tools/regress.ts content site/data NEW --all-courses --show`, every lost word and changed formula, and
   every file that changed with no word or formula change. A change to what the page draws gets
   `pipeline/tools/formulasheet.ts` too ([run_and_tools.md](run_and_tools.md#regress)).

A difference that makes something worse is fixed, never accepted as a class. A change that alters what the site shows
in many questions (text, layout, sizes, formulas) is a review point: the maintainer sees a contact sheet of its cases.

A rule that fires in only a few questions is a hand fix in disguise: `node pipeline/run/cli.ts census --course C`
lists the rules deciding something in three questions or fewer.

## The review page

`node pipeline/run/cli.ts serve` serves the review page (`tools/devsite/review.html`) at `http://127.0.0.1:8770/`,
`?course=<course>` choosing the course. It shows each question as printed (a render of its
regions) beside as converted (drawn by the site's core), side by side: its paper, its scheme and its labels, with every
reason a check or the comparison left marked where it was found. The **Checks** filter's "malformed" lists what a
reader would see broken first. A verdict (OK or Wrong, with a note) is written to `courses/<course>/review.json` with a
digest of what the side showed; when the side's content changes, the verdict no longer holds and the side comes back
first. Everything about the review list, the page and verdicts is in [6_checks.md](6_checks.md#the-review-list).

`courses/<course>/review.json` is written by the server while someone reviews: never stash, reset or check it out, and
commit it on its own, never with code.

## Working on the code

- **Language.** TypeScript run by Node's type stripping (`tsconfig.json`: `erasableSyntaxOnly`, so no `enum`,
  `namespace`, parameter properties or decorators; `import type` for types; `.ts` in import paths; `strict` with
  `noUncheckedIndexedAccess`, `noUnusedLocals` and `noUnusedParameters`). Constant sets are `as const` objects with a
  union type. `npm run check` type-checks, and fails on an unused import, local or parameter (one a callback must take
  is named with a leading `_`).
- **Units.** Coordinates are PDF points (pt), origin at the page's top left, y down; boxes `[x0, y0, x1, y1]`; `em`
  is a glyph's or formula's size; rasters are at `SCALE` 3 px/pt in the comparison. Output coordinates are rounded to
  0.01 pt (`r2`). Pages are numbered from 0.
- **Determinism.** The export and the reports are a function of the inputs and the code: no randomness, sorts with a
  tie-break, results written in key order. `npm run test:slow` converts a sample with one worker and with four and
  compares every file and report byte for byte.
- **Constants.** Each tuned number is a named constant with its unit and a comment saying what it was measured on.
- **Style.** Short functions; files in lower case, types in PascalCase, functions in camelCase, constants in
  `UPPER_CASE`; comments say why, citing a question as the example ("old AH 2011 Q4's matrix row"). Maintainability
  comes before speed: no clever code to save time.
- **Cost.** Every loop is written knowing its size: a page can hold 100,000 drawings. Page-scale data lives in typed
  arrays; neighbours are found through `core/spatial.ts` (`Grid`, `SortedIndex`) and the page's rule lines, never a
  loop over every pair of a page's items; nothing a question needs twice is made twice (the question context). A cache
  is added only where a measurement shows it pays, keyed on everything its result depends on. Time a change on the
  touched questions or `--sample` before and after.
- **Dead code goes.** Unused functions, parameters, scripts and data are removed, not kept in case; git keeps them. A
  bug found while refactoring is fixed in a commit of its own, once the change is checked to be an improvement.
- **Rules are traced.** A rule that decides something calls `trace(rule, subjects, measured?, verdict?)`
  (`core/trace.ts`) under a stable id (`"rows.primes"`, `"shared.merge"`): `explain … why` and the census read
  these. Tracing is off unless a tool turns it on, and costs one test when off.
- **Errors.** `throw new PipelineError(code, message)` (`core/errors.ts`); the stage reports it as its failure.
- **Immutability.** A node never changes another's value. `PIPELINE_FREEZE=1` deep-freezes every node's value to
  catch a stage that does.

## Decisions

- **No model in the conversion** (the maintainer, 2026-10-23): what the rules cannot read is flagged for review, not
  sent to a model; `maths_model.json` stays set aside.
- **No code for one question.** A one-off of one paper with no good general handling goes in the course's
  `corrections.json`, pinned to its glyphs, and only where leaving it makes something visibly wrong; never a pattern
  of the papers or a weakness of the converter ([6_checks.md](6_checks.md#how-a-flag-is-cleared)).
- **Part trees are guarded.** The part labels key the paid classification, so `index` writes no changed part tree
  without `--accept-parts`. A few changed parts are labelled by hand in the classification files; a number that would
  need a batch run waits for the maintainer.
- **Re-setting keeps the print's places.** A document printed in another face is set at its printed size, never
  above 11 pt (`HOUSE_SIZE`); formulas keep their printed size and texts their printed first baselines. A text over
  its room takes a negative tracking of up to 5% (`TRACK_MAX`), then one scale for its figure or table, a re-break,
  or a shrink no smaller than 0.85 (`GROUP_MIN`), else it is flagged ([5_assembly.md](5_assembly.md)).
- **AH Mathematics is shown as printed** on the site but stays in every measurement and comparison: its
  formulas are the hardest test of the converter.
- **One course per call** for convert and compare: a worker keeps every course's documents it has seen, and nine
  courses in one call exhausted a 15 GB machine.
- **No compatibility code.** The site is not public: a format change is made everywhere at once, with no migration.
