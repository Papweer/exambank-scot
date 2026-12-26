# The converter

The converter (`pipeline/`, TypeScript run by Node 26) turns a course's past papers and marking instructions, as PDFs,
into the site's questions: text, formulas, drawings and tables placed where the paper prints them, in the format of
[../format.md](../format.md). It then checks every question against its print and lists what still needs a person's
look on the review page. The commands and tools in detail are in [run_and_tools.md](run_and_tools.md); each stage has
its own file. It needs the papers, which the public repository leaves out, so a public clone can type-check it but not
run it.

Contents:

- [What it does](#what-it-does)
- [Inputs](#inputs)
- [Outputs](#outputs)
- [The stages at a glance](#the-stages-at-a-glance)
- [How a run is organised](#how-a-run-is-organised)
- [The commands, in the order a course uses them](#the-commands-in-the-order-a-course-uses-them)
- [The review page](#the-review-page)
- [Code conventions](#code-conventions)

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

## Inputs

| File | What it is | Read by |
|---|---|---|
| `courses/<c>/course.json` | The course: its series (by folder and years), options such as `formulas`, `options`, `unknown_faces`, `code_faces`, `answer_space`, `blank_answers`, the exam and sheets | everything |
| `courses/<c>/papers/<folder>/<year>_{paper,ms,supp}.pdf` | The question papers, marking instructions and supplementary sheets | reading |
| `courses/<c>/index/<paper>.json` | The index, one file per paper, committed (made by `cli.ts index`) | every per-question stage |
| `courses/<c>/index_overrides.json`, `credit_overrides.json` | Hand fixes of the index (a label at a place, a part's marks, a question's number), each with its reason; a credit the paper numbers wrongly | the index |
| `courses/<c>/layout.json`, `pipeline/layouts/` | How each series is laid out ([2_index.md](2_index.md#layout-definitions)) | the layout reader |
| `courses/<c>/outlines.json` | Characters printed as outlines or pictures, as accepted on the review page's Outlines tab | reading |
| `courses/<c>/patches.json` | Hand fixes of what a question shows: words, labels, faces, places, print left out, a drawing that is no table, a rule dropped ([5_assembly.md](5_assembly.md#patches)) | structure, assembly |
| `courses/<c>/classification/` | The labels (`<paper>_paper.json`), the identical questions merged (`identical.json`) | the index (facts), the run (`identical.json`), the site export |
| `courses/<c>/taxonomy.md`, `relationships.json`, `answer_space.json` | The course's vocabulary, its relationships as printed, a booklet course's answer spaces | the site export |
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
| `export/q/<id>/` | Its figure files (SVG or PNG) |
| `reports.sqlite` | Each question's stage reports, times, comparison report and review list entry ([run_and_tools.md](run_and_tools.md#the-reports-database)) |
| `cache/` | Raw traces, document measures, votes, equation styles, outline readings, the old papers' grid, captures ([run_and_tools.md](run_and_tools.md#caches-and-stamps)) |
| `snapshots/<name>.sqlite` | `regress` snapshots |
| `progress.txt`, `census.json` | The last `convert`'s progress line and summary; the last census |

Committed outputs: `courses/<c>/index/<paper>.json`, the classification facts the index writes the first time
(`classification/<paper>_paper.json`), and the site's dataset `site/data/<c>/` (`cli.ts export-site`).

The converter is not the only reader of its outputs. The Python classification tools read the index files
(`tools/common.py`'s loaders, `tools/check.py`) and the development export (`tools/classify.py` builds each question's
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
| 5 | Assembly | `assemble/`, `reset/`, `render/`, `tools/export-site.ts` | Frames, the scheme drawn as printed, a document in another face re-set in the site's fonts, figure files by replaying the PDF, the export and its work file; the site's dataset | [5_assembly.md](5_assembly.md) |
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
  never shrinks, so a run over several courses is a chain of calls, a course each.

Details: [run_and_tools.md](run_and_tools.md).

## The commands, in the order a course uses them

| Step | Command | What it does | More |
|---|---|---|---|
| 1 | `node pipeline/run/cli.ts trace --course C` | Traces every PDF into the raw cache, in parallel. Optional: any stage traces a PDF it needs on first use | [run_and_tools.md](run_and_tools.md#trace) |
| 2 | `node pipeline/run/cli.ts index --course C` | Writes the index file of each paper that has none, or of the papers you name, lists what changed in it, and writes the classification facts the first time. A change to a part tree or a marked label is refused without `--accept-parts` | [2_index.md](2_index.md) |
| 3 | `node pipeline/run/cli.ts convert --course C` | Runs the per-question stages: the export, the checks, the reports and the review list | [run_and_tools.md](run_and_tools.md#convert-and-census) |
| 4 | `node pipeline/run/cli.ts compare --course C` | Draws each question whose export or comparison code changed with the site's core and compares it with its print | [6_checks.md](6_checks.md#the-comparison) |
| 5 | `node pipeline/run/cli.ts serve` | The review page at `http://127.0.0.1:8770/` | [6_checks.md](6_checks.md#the-review-page) |
| 6 | `.venv/bin/python tools/decision.py …` and the other classification tools | The labels | [../courses/classification.md](../courses/classification.md) |
| 7 | `node pipeline/run/cli.ts export-site --course C` | Writes `site/data/<course>/` and `site/data/courses.json` | [5_assembly.md](5_assembly.md) |
| 8 | `.venv/bin/python site/build.py`, then `npm test` and `node pipeline/tools/fontcheck.ts` | The site built, tested, and checked clean of the papers' fonts | [../site/overview.md](../site/overview.md) |

`--all-courses` in place of `--course C` runs every course in one process, which suits light commands such as `index
--check`. A new course: [../courses/adding_a_course.md](../courses/adding_a_course.md).

## The review page

`node pipeline/run/cli.ts serve` serves the review page (`tools/devsite/review.html`) at `http://127.0.0.1:8770/`,
`?course=<course>` choosing the course. It shows each question as printed (a render of its
regions) beside as converted (drawn by the site's core), side by side: its paper, its scheme and its labels, with every
reason a check or the comparison left marked where it was found. The **Checks** filter's "malformed" lists what a
reader would see broken first. A verdict (OK or Wrong, with a note) is written to `courses/<course>/review.json` with a
digest of what the side showed; when the side's content changes, the verdict no longer holds and the side comes back
first. Everything about the review list, the page and verdicts is in [6_checks.md](6_checks.md#the-review-list).

`courses/<course>/review.json` is written by the server while someone reviews.

## Code conventions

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
- **Rules are traced.** A rule that decides something calls `trace(rule, subjects, measured?, verdict?)`
  (`core/trace.ts`) under a stable id (`"rows.primes"`, `"shared.merge"`): `explain … why` and the census read
  these. Tracing is off unless a tool turns it on, and costs one test when off.
- **Errors.** `throw new PipelineError(code, message)` (`core/errors.ts`); the stage reports it as its failure.
- **Immutability.** A node never changes another's value. `PIPELINE_FREEZE=1` deep-freezes every node's value to
  catch a stage that does.
