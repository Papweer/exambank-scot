# Running the converter, and its tools

How the converter is run and inspected: the command line (`pipeline/run/cli.ts`) with every option, the worker pool
and its limits, the question context, the caches and their stamps, the reports database, and the tools that explain,
compare and review what a run made. What the stages do is in their own files ([overview.md](overview.md) lists them);
the checks and the review page in [6_checks.md](6_checks.md).

Contents:

- [The command line](#the-command-line)
  - [trace](#trace), [index](#index), [convert and census](#convert-and-census), [compare](#compare),
    [serve](#serve), [export-site](#export-site)
- [npm scripts](#npm-scripts)
- [Workers, scheduling and limits](#workers-scheduling-and-limits)
- [The question context](#the-question-context)
- [Caches and stamps](#caches-and-stamps)
- [The reports database](#the-reports-database)
- [The tools](#the-tools)
  - [explain](#explain), [regress](#regress), [the census](#the-census), [verdicts](#verdicts),
    [the development server](#the-development-server), [contact sheets](#contact-sheets), [the others](#the-others)
- [Diagnosing a failure](#diagnosing-a-failure)
- [Tests](#tests)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

## The command line

```
node pipeline/run/cli.ts <command> [--course C]… | --all-courses [names…] [options]
```

`npm run pipeline -- <command> …` is the same. `--course` may be given more than once; `--all-courses` takes every
folder of `courses/` with a `course.json`. Heavy commands (`convert`, `compare`) are run one course per call: a
worker keeps every course's documents it has seen, and WebAssembly memory never shrinks.

| Command | Names | Options | What it does |
|---|---|---|---|
| `trace` | sources (`modern_2024_paper`) | `--workers N`, `--force`, `--verbose` | Traces PDFs into the raw cache |
| `index` | papers (`modern_2024`) | `--check`, `--accept-parts`, `--workers N`, `--verbose` | Writes each paper's index file |
| `convert` | question ids | `--sample`, `--testset`, `--failed [stage]`, `--stages a,b`, `--limit S`, `--workers N`, `--verbose` | Runs the per-question stages |
| `census` | question ids | as `convert` | `convert` with every rule's decisions counted |
| `compare` | question ids | `--sample`, `--force`, `--workers N`, `--verbose` | Draws and compares what is stale |
| `serve` | none | `--port N` (8770) | The development server and the review page |
| `export-site` | none (courses only) | `--mixed` | Writes the site's dataset |

| Option | Meaning |
|---|---|
| `--course C` | The course (repeatable) |
| `--all-courses` | Every course |
| `--workers N` | The pool's size, in place of the size worked out from cores and free memory |
| `--verbose` | Each task's result as it arrives, passes too |
| `--force` | `trace`: trace again what is cached. `compare`: compare every exported question, stale or not |
| `--check` | `index`: write nothing; exit 1 on any change |
| `--accept-parts` | `index`: write a paper whose part trees or marked labels changed |
| `--sample` | `convert`: every tenth question and the costliest tenth by the last run's own times. `compare`: the questions the last `convert --sample` converted (the reports that run wrote; its times chose them and it changed them), else convert's choice |
| `--testset` | `convert`: the questions of `courses/<c>/testset.json` |
| `--failed [stage]` | `convert`: the questions with a failing report (of that stage, when the first name is a stage), those never run and those a stopped convert never reached (pending) |
| `--mixed` | `export-site`: export a course whose questions more than one converter made (a few questions converted after a code change) |
| `--stages a,b` | `convert`: run only these stages (`spec`, `claims`, `export`, `coverage`, `layout`, `spacing`, `structure`, `reset`, `maths`) |
| `--limit S` | `convert`: seconds a question may take (60) |
| `--port N` | `serve`: the port (8770) |

Questions are named or chosen (`--failed`, `--sample`, `--testset`), not both. **Exit codes:** 0 when every task
succeeded, a check's findings included; 1 when a task failed (timed out, its worker died) or a stage threw (for
`index`, also a refused paper, or `--check` with a change); 2 for a usage error, a named question not found, or when
an installed font the run compares against is missing or another version. `--failed` still takes every question
with a failing report, findings included.

### trace

Traces every source of the course (or the named ones) into the raw cache, in parallel. It is optional: loading a
document traces it when its cache entry is missing or stale. A new paper, a mupdf upgrade or a change to `pdf/trace.ts`
and its imports makes the trace stale ([Caches and stamps](#caches-and-stamps)).

### index

Builds each paper's index file in the workers and writes it from the main thread, only when its bytes change. For each
paper it prints the problems the index rules met. Where `classification/<paper>_paper.json` exists, the index's facts
(each question's type, marks and parts) are compared with it and differences listed ("facts differing"); where it
does not, the facts are written there (not with `--check`, not when the paper has problems). A paper whose part trees
or marked labels differ from the committed index or the classification is listed with each change and not written
without `--accept-parts`: the labels key the paid classification. The rules are in [2_index.md](2_index.md).

### convert and census

`convert` runs the per-question stages (`run/stages.ts`) for the chosen questions, by default all of the course's (the
index's questions, those merged into another in `classification/identical.json` left out):

| Stage | What it does |
|---|---|
| `spec` | Reads the question's index entry; fails a region on a page its document lacks |
| `claims` | Claims each side's items (counts only: members, furniture, outside, slots, conflicts, lost) |
| `export` | Assembles the question and its work file; computes the export digest; fails a correction that matches nothing |
| `coverage`, `layout`, `spacing`, `structure`, `reset`, `maths` | The checks ([6_checks.md](6_checks.md#the-checks)) |

Before the questions, a course with formulas measures each document's equation style once (a `style` task per
document, into `cache/maths-styles/`), so that the questions find it there.

The main thread writes each question's files into `pipeline/export/` (only when their bytes change; `run/files.ts`),
removes figure files the question no longer has once the run wrote its question file (a run without the export
stage, or whose export threw, keeps them), and writes its reports, own times and review list entry into
`reports.sqlite`. A task that timed out or whose worker died fails every stage it owed, and its last review entry
says so on both sides. A
question's review entry is made from this run's reports and the stored ones of the stages it did not run.

`census` is `convert` with every traced rule's events counted, each question's on its own items only: a census
question gets its own document caches, so it builds its pages itself, and an event counts only where one of its
subjects is an item the question's regions hold or no item at all (a page's rows, built for every glyph on it, are
otherwise credited to whichever question built the page first). It writes `pipeline/census.json` per course (each
rule: the questions it decided something in, its events and subjects, sorted by questions) and prints the rules
deciding something in `FEW` (3) questions or fewer: candidates for a general mechanism, or a hand fix in disguise.

### compare

Draws each stale exported question with the site's rendering core in Chromium and compares it with its print
([6_checks.md](6_checks.md#the-comparison)). A question is stale when its compare key (its export digest and its
work file's hash) or the checker stamp differs from its stored comparison's; `--force` takes every exported question
and draws each again. Named ids must be exported questions (else a usage error); `--sample` is the last `convert --sample`'s
questions (its reports' run), else convert's choice (every tenth and the costliest tenth): the convert rewrites the times
it chose by, so choosing again would take others and leave some it converted uncompared. A capture of the same compare key drawn by the same drawer stamp is compared again without
drawing; a capture's PNGs are written before its meta. A question the core cannot draw, or whose comparison fails, is
told on its review entry ("not drawn: …", "not compared: …") and the run goes on. It prints one summary line:
questions drawn, captures reused, compared, workers, peak memory, and the failures by check. The comparison's
findings are not task failures: the exit code is 1 only when a task failed.

### serve

`node pipeline/run/cli.ts serve [--port 8770]` starts the development server (`pipeline/tools/serve.ts`) on
`127.0.0.1` only: the review page, the files it reads and the verdicts it writes ([The development
server](#the-development-server)). It checks the installed reference fonts first, as the Outlines tab reads outline
characters against them.

### export-site

`node pipeline/run/cli.ts export-site --course C | --all-courses` writes `site/data/<course>/` and
`site/data/courses.json` from the development export, the index and the classification, a course at a time, and
prints a summary line per course. It takes no question names. What it writes is in [5_assembly.md](5_assembly.md).

## npm scripts

| Script | Runs |
|---|---|
| `npm run pipeline -- …` | `node pipeline/run/cli.ts …` |
| `npm run check` | `tsc -p tsconfig.json`: the pipeline type-checked (`pipeline/**/*.ts`) |
| `npm run test:pipeline` | `node pipeline/test/shards.ts`: the unit tests in six processes side by side, about 15 s |
| `npm run test:slow` | `node --test "pipeline/test/**/*.slow.ts"`: the determinism test and the review page in a browser |
| `npm test` | The rendering core's layout cases, the site test and the fonts check ([../site/overview.md](../site/overview.md#tests)) |
| `npm run test:editor` | The question editor's test ([../site/editor.md](../site/editor.md)) |

## Workers, scheduling and limits

**The pool** (`run/pool.ts`). Worker threads, each running `run/worker.ts`'s message loop:

| Constant | Value | Meaning |
|---|---|---|
| `PER_WORKER_MB` | 500 MB | A worker's share of free memory when sizing the pool |
| pool size | max(1, min(cores − 2, free MB / 500)) | The most workers it runs, printed with its reason at the start (as many as there are tasks, if fewer); `--workers` overrides it. Workers start as tasks need them: one question starts one |
| `RECYCLE` | 200 tasks | A worker is replaced after this many tasks |
| retire | 1.5 × `PER_WORKER_MB` | A worker whose V8 heap plus MuPDF's WebAssembly memory passes this after a task is replaced |
| `DOC_BYTES` (`run/context.ts`) | 400 MB | A worker's documents kept (least recently used out), counted as three times their raw traces' arrays |
| `HOLDS` | 30 | The documents of a worker's last tasks, for affinity |

A worker reads MuPDF's memory through the module object mupdf.js takes from `globalThis.$libmupdf_wasm_Module`, which
`worker.ts` sets before anything imports mupdf (handlers import their modules lazily). Each result carries the
worker's memory; the end summary prints the peak ("peak worker"). A worker that dies fails its task with `thrown`
("the worker died: …") and is replaced. Results come back by message; only the main thread writes files and the
database.

`compare` sizes its pool otherwise (`run/cli.ts`): it reserves `PAGE_MB` (550 MB) for each Chromium page and takes
`COMPARE_MB` (600 MB) a worker of what is left, at most `COMPARE_MAX` (6) workers and cores − 2.

**Expected times.** On a 24-core machine with `--workers 6`, a whole course converts in under a minute (Higher
Physics' 724 questions in about 30 s, AH Mathematics' 346 in 35-55 s) and compares in one to two minutes. A question
converts in a fraction of a second, so one near its 60 s limit is a fault to find (a loop over pairs, a rule
re-running per region), not a slow question.

**The scheduler** (`run/scheduler.ts`). Tasks are sorted by expected cost, highest first, ties by key. A freed worker
takes, among the next `LOOKAHEAD` (16), the first whose documents it holds most of, else the next by cost: a paper's
questions mostly stay together and no long task holds up the end. Expected costs:

| Task | Cost |
|---|---|
| question | its own time in the last run (the `time` table, document loading excluded) + 30 ms per document |
| question never run | 50 ms × its regions |
| trace, index | the PDF's size in bytes / 10,000 |
| style | 1 |
| compare | 1,000 |

**The watchdog** (`run/watchdog.ts`). Each task kind has a time limit; a task over it has its worker terminated (which
stops even a tight loop), is recorded as `timeout` ("over 60 s in <node>", the node it was in, from the progress
messages workers post at each context node), and the worker is replaced.

| Kind | Limit |
|---|---|
| question | 60 s (`--limit S`) |
| compare | 60 s |
| trace | 300 s |
| index | 120 s |
| style | 300 s |

A timed-out or failed question has every stage it owed recorded as failed with that error.

**Progress** (`run/progress.ts`). One line on stderr (`convert 812/1406 · 12 workers · 3 failed · 41 s`), redrawn at
most once a second on a terminal and every 10 s otherwise, and written to each course's `pipeline/progress.txt` by
`convert`. Each failure is printed as it arrives (`FAILED <course> <id> <stage> [<code>] <message> (at <node>)`). At
the end: the counts per stage, the failures by code, the ten slowest questions by own time, the ten documents slowest
to load, the peak worker and the process's peak memory; `progress.txt` keeps this summary.

## The question context

`run/context.ts`'s `QuestionContext` is one question's work, as lazy, memoised, timed nodes:

- `ctx.node(name, make)` makes a value once however many stages ask, and records its own time (its children's and its
  documents' loading taken out) in `ctx.times`, which become the `time` table's rows. A node that throws is not made
  again: every later stage asking for it gets the same error, its node in `ctx.failedAt`.
- `ctx.time(name, work)` times work as a node is timed, every call, adding up: each stage (`stage:<name>`), the
  review entry (`review`), and the question writer's figure files (`figures`), re-setting
  (`reset`) and the comparison's selections (`planes`). A question's own times thus split into what each part took,
  and `--sample`'s costliest tenth and the scheduler count all of it.
- `ctx.doc(source)`, `ctx.page(source, i)`, `ctx.ruled(source, i)` (with rule lines), `ctx.measures(source)`,
  `ctx.ix(source)` (the index's view), `ctx.pdf(source)` (the PDF open for replay) come from the worker's documents
  (`workerEnv`), and their time is charged to the document (`ctx.docTimes`, the `doc_time` table).
- `ctx.spec()` is the question's entry in the committed index; `ctx.other(id)` is another question sharing the same
  documents (the old papers' grid is measured on the newest paper's questions).
- `ctx.failedAt` names the node an error came from; `ctx.files` holds what the stages write; `ctx.digest` is the
  export digest once exported.
- `PIPELINE_FREEZE=1` deep-freezes every node's value, to catch a stage changing another's.
- `PIPELINE_OUT=<dir>` puts a run's export, reports, snapshots and the comparison's captures (drawn from the export) in
  `<dir>/<course>` instead of the course's `pipeline/` (the determinism and seeded-fault tests' own copies); its caches
  stay the course's.

`explain` builds the same context in-process, with the same caches, so it agrees with a run, but where formulas are
drawn: it does not start MathJax ([explain](#explain)).

## Caches and stamps

Every cache is keyed by a **stamp** of what made it (`core/stamp.ts`): `fileStamp(path)` (sha256 of the file,
remembered by path, modification time and size), `moduleStamp(entry)` (sha256 over the code of a module and every
module it imports by a relative path, `import()` included: a change to the code of any of them changes it; an `import
type` is not followed, as Node strips it unread, and a module's comments, blank lines and spacing do not count, as
`codeOf` takes them out, keeping strings, template literals and regular expressions whole) and `stamp(...parts)`. A record whose stamp differs is made again and replaces the old one.
`core/store.ts`'s `Store` keeps a SQLite table of records, each with its own stamp, so two checkouts or sessions with
different code replace single records rather than emptying each other's caches.

| Cache (under `courses/<c>/pipeline/cache/`) | What | Stamp | Code |
|---|---|---|---|
| `raw/<source>-<key>.bin` | A PDF's raw trace (packed, zstd); a new key deletes the source's other files | the PDF's bytes, mupdf's version, `TRACE_VERSION`, `pdf/trace.ts` and its imports | `pdf/raw.ts` |
| `measures.sqlite` (table `measures`) | Each document's measures: profile, text profile, furniture, totals, footer | the document stamp, `measures/document.ts` and its imports, `shared/vocabulary.json`, `site/fonts/metrics.json`, `course.json` | `measures/document.ts` |
| `ink.sqlite` (table `ink`) | Each document's lost ink, per page | the document stamp, `checks/ink.ts` and its imports, `measures/document.ts` and its imports (what is hidden is the furniture's), `shared/vocabulary.json`, `site/fonts/metrics.json`, `course.json` | `checks/ink.ts` |
| `votes.bin` | The course's merged votes on unnamed glyphs | `pdf/names.ts` and its imports, `shared/vocabulary.json` (the face table), the voters' raw keys | `pdf/names.ts` |
| `maths-styles/<source>.json` | A document's equation style | `maths/styles.ts` and its imports, `shared/mathjax/{glyphs,advances,style}.json`, the document stamp, `course.json`, `shared/vocabulary.json`, `site/fonts/metrics.json`, MathJax's and its Termes font's `package.json` | `maths/styles.ts` |
| `outlines/<source>.json` | Outline characters and pictures read | the document stamp, `pdf/outlinereads.ts` and its imports, `shared/vocabulary.json` (which pins the installed fonts' hashes), the four sqa-font and sqa-serif cuts read against | `pdf/outlinereads.ts` |
| `grid.json` | The newest paper's label grid, for re-setting old papers | `reset/grid.ts` and its imports, the newest paper's document stamp and index file, `course.json`, `shared/vocabulary.json`, `site/fonts/metrics.json` | `reset/grid.ts` |
| `captures/<id>.json`, `<id>-<k>.png` | The comparison's capture: the meta (written after its PNGs) and a PNG per column | the drawer stamp and the compare key, kept in the meta | `run/cli.ts` `compare` |
| `site-res.json` | The site export's sheet page images, by PDF | the document stamp (a map's PDF, which has no text: its bytes), the rendering (`tools/sheets.ts` and its imports, `RENDER`: resolutions, JPEG share and quality, the cuts) and what the JSON is made from (a sheet's `course.json` entry, a paper's supplements in its index file) | `tools/export-site.ts` |

The voters' traces (`shared/font_sources/`) are cached at the repository's root, in `cache/pipeline/raw/`. Two
things have no disk cache: MathJax's typesets are memoised in the worker by style, settings and LaTeX; figure files
are made by replay on every export.

**What a stamp covers.** A module stamp follows code, not the data files that code reads at run time, so each cache
names the data files it is made from as well: `core/stamp.ts` `DATA` holds the shared ones (`shared/vocabulary.json`,
`site/fonts/metrics.json`, `shared/chars.json`), and the name table's digest stands for the votes,
`shared/glyph_keys.json`, the accepted outline readings and the face table. A cache made from a new data file must stamp
it. Deleting any cache is always safe: the next run makes it again. A damaged SQLite cache fails its questions with an
error naming the file, which is then deleted by hand. A new cache's switch to WAL fails at once on a lock, whatever the
busy wait, so `openWal` tries it again for as long as the wait would have been (several workers open a new course's
caches together).

**The document stamp.** A module stamp follows value imports only, and most stages receive the page model as a type
(`import type { DocModel }`), so a cache's own code never holds the reader. Every cache made from a document model
therefore stamps the document (`pdf/raw.ts` `docStamp(pdf, names)`): the raw key, the name table's digest, `pdf/page.ts`
and its imports (the reader, rows, rule lines, the outline readings) and `shared/chars.json`. A reader edit remakes every
document's measures, ink, styles, outline readings, the grid and the sheet images, as a cold convert.

**The comparison's stamps** (`compare/browser.ts`, `compare/report.ts`), 16 hex digits each:

| Stamp | Covers | A change means |
|---|---|---|
| drawer | `compare/browser.ts` and its imports, `tools/devsite/pieces.html`, the site core's `fontmetrics.js`, `piece.js`, `maths.js`, `scheme.js` and their imports, the site's fonts and metrics (`site/fonts/*.woff2`, `*.json`), Chromium's version | every question is drawn again |
| checker | `compare/report.ts` and its imports (the frame checks, the ink primitives, the planes by replay, the site core they use: 41 files, none of the page model, the formula reader, structure or assembly, so changing those compares only the questions they change; a test holds it so), `pieces.html`, the site's fonts, `shared/fonts/sqa-font-sources.json`, `shared/vocabulary.json` (the face table), `shared/chars.json`, mupdf's version, Chromium's version | every question is compared again (its capture reused when the drawer is the same) |

**Digests.** The **export digest** is the sha256 of the question's JSON and of each of its figure files (16 hex
digits), stored on the `export` report. The **compare key** is `<export digest>:<work file's sha256, 12 hex>`, stored
on the comparison. The **side digest** of the review list is a digest of what one side shows
([6_checks.md](6_checks.md#verdicts-and-digests)).

## The reports database

`courses/<c>/pipeline/reports.sqlite` (`run/reports.ts`), in WAL mode, written by the main thread; workers read it
(the review entry needs earlier runs' reports) and so do the tools and the server.

| Table | Key | Columns |
|---|---|---|
| `run` | `id` | `started`, `ended`, `args`, `code` (the exit code), `done`, `total`, `stamp` (the converter's as it started: `converterStamp`, `run/worker.ts` and its imports and `core/stamp.ts` `DATA`) |
| `pending` | `qid` | `run`: a question a convert was given, until its reports are written; one a stopped convert never reached stays |
| `report` | `qid`, `stage` | `ok`, `failures` (JSON: `[{code, message, side?, piece?, ids?, text?, box?, at?, entry?}]`), `counts` (JSON: what the stage measured), `digest` (the export digest), `run` |
| `time` | `qid`, `node` | `ms` (own time: a node's, a stage's `stage:<name>`, the writer's parts; [the question context](#the-question-context)), `run`; a question's rows are replaced by its latest run |
| `doc_time` | `source`, `node` (`load`) | `ms`: the slowest load of the document in its last run |
| `compare` | `qid` | `body` (the comparison's report, JSON), `digest` (the compare key), `checker`, `run` |
| `todo` | `qid` | `body` (the review list entry, JSON), `run` |

A convert first deletes the temporary files a killed run left in the course's export (`*.tmp`: one in a figure folder
would be published) and the rows and export files of questions no longer in the course (gone from the index, left out, or
merged), which nothing would convert again, naming them. A paper with a classification but no index file stops the
convert: its exports are never retired for a missing file. A convert killed, or a machine gone down, leaves `ended` empty and its
unreached questions pending: `export-site` refuses the course and `convert --failed` resumes it. A report keeps failures only, each with a cause code (the codes are listed per check in
[6_checks.md](6_checks.md#the-checks)); the codes of `core/errors.ts` (`timeout`, `thrown`, `bad-input`,
`replay-drift`, `fonts`) can stand in any stage. Useful queries (`sqlite3 -readonly …`):

```
-- failures by stage and code
SELECT r.stage, json_extract(f.value, '$.code'), count(*) FROM report r, json_each(r.failures) f GROUP BY 1, 2 ORDER BY 3 DESC;
-- one question's reports
SELECT stage, ok, failures, counts FROM report WHERE qid = 'modern_2024_p2_q3';
-- the comparison's findings by check
SELECT ch.key, count(*) FROM compare c, json_each(c.body, '$.frames') fr, json_each(fr.value) ch, json_each(ch.value, '$.bad') GROUP BY 1;
-- sides with something malformed
SELECT t.qid, s.key, json_extract(s.value, '$.malformed') FROM todo t, json_each(t.body, '$.todo') s WHERE json_array_length(s.value, '$.malformed') > 0;
```

To keep a copy (before a change), use `sqlite3 -readonly reports.sqlite ".backup FILE"`: a plain copy can miss what
is still in the WAL file.

## The tools

| Tool | Command | What it does |
|---|---|---|
| explain | `node pipeline/tools/explain.ts --course C …` | What the pipeline read of a question or page and which rules decided it |
| regress | `node pipeline/tools/regress.ts save\|diff\|summary\|content\|list …` | Snapshots of page models and measures, or of a run's results, the differences by value, and what each question says differently |
| census | `node pipeline/run/cli.ts census --course C` | Rules deciding something in few questions |
| verdicts | `node pipeline/tools/verdicts.ts --course C \| --all-courses [--shown 5]` | Each verdict's state against what its side shows now |
| development server | `node pipeline/run/cli.ts serve` | The review page and its APIs |
| comparesheet | `node pipeline/tools/comparesheet.ts --course C …` | Contact sheet of the comparison's words, collisions, lines or pictures |
| formulasheet | `node pipeline/tools/formulasheet.ts changes.json --out sheet.html` | Changed formulas: the print, the page as drawn, both over each other, the LaTeX |
| resetsheet | `node pipeline/tools/resetsheet.ts --course C …` | Contact sheet of re-setting's changes and overlaps |
| shared | `node pipeline/tools/shared.ts --course C \| --all-courses [ids…]` | Every pair of pieces whose printed content crosses their border (merged parts) |
| names | `node pipeline/tools/names.ts --course C [--frozen] [--sheet out.svg] [--write]` | Characters proposed for glyphs nothing names, by shape ([1_reading.md](1_reading.md)) |
| acceptreadings | `node pipeline/tools/acceptreadings.ts COURSE…` | Clusters read surely (formulas printed as pictures, characters drawn as outlines, in a line of text), accepted as read, unreviewed ([1_reading.md](1_reading.md)) |
| fontcheck | `node pipeline/tools/fontcheck.ts [--build]` | The site's files clean of the papers' fonts ([../fonts.md](../fonts.md)); part of `npm test` |
| fit-mathjax | `node tools/fit-mathjax.ts [--course C]… [--write]` | The advance fit into `shared/mathjax/advances.json` ([4_formulas.md](4_formulas.md)) |
| fit-fences | `node tools/fit-fences.ts [--course C]… [--write]` | The tall brackets' spaces fit ([4_formulas.md](4_formulas.md)) |

Modules of `export-site` live beside them: `sitequestion.ts` (a question as the site gets it), `sheets.ts` (sheet page
images), `glyphsheet.ts` (a course's formula glyph sheet); `corepage.ts` gives `resetsheet` a Chromium page with the
site's core loaded.

### explain

```
node pipeline/tools/explain.ts --course C ID [--piece K]            the question's pieces, regions and each piece's lines
node pipeline/tools/explain.ts --course C ID glyphs [--in p3:x0,y0,x1,y1] [--piece K]
                                                                     each glyph: id, character, family, size, sy, box,
                                                                     line baseline, line and level, furniture
node pipeline/tools/explain.ts --course C ID rows [--piece K]       each region's lines with their chunks
node pipeline/tools/explain.ts --course C ID claims [--piece K]     every item of the regions by owner and reason,
                                                                     unclaimed ones listed
node pipeline/tools/explain.ts --course C ID reset                  each re-set text's decision (the reset.* rules)
node pipeline/tools/explain.ts --course C ID formulas [--piece K]   each formula: its place, size, LaTeX and own settings,
                                                                     MathJax's setting against the reading (set as read or
                                                                     otherwise, widths, the glyph furthest off), the maths
                                                                     check's verdicts on it
node pipeline/tools/explain.ts --course C ID why SELECTOR           the rule decisions that touched the selection,
                                                                     with what they measured
node pipeline/tools/explain.ts --course C SOURCE page N [--svg F]   a page's lines; the SVG shows glyphs, drawings,
                                                                     pictures, furniture and the footer line
node pipeline/tools/explain.ts --course C index PAPER               a paper's index as the rules make it now
```

A selector is `g:<page>:<id>` (a glyph), `d:<page>:<id>` (a drawing), `p:<page>:<id>` (a picture) or
`p<page>:x0,y0,x1,y1` (everything in an area). Pages count from 0; glyph ids are indexes into the page model's glyph
arrays, as `glyphs` prints them. `claims`, `reset` and `why` build the run's own question context in-process; `why`
runs every stage with tracing on and keeps the events touching the selection, so it shows only rules that call
`trace`. Text levels in lines are marked `^` (up a level) and `_` (down).

**`explain` does not start MathJax** (but for `formulas`, which starts it as a worker does). On a course with formulas its formula runs stay as read (no own settings), the
layout measures each formula at its printed box instead of its drawn width, and the `maths` stage fails inside it
("MathJax not started"). So where formulas are involved its `reset` and `why` can differ from a run's: on old AH
Mathematics 2013 P1 Q10 the run tracked one text and scaled one table, while `explain … reset` reports no change. Read
the run's own decisions in the work file's `reset` there; the formula reader's rules (`constructs.*`,
`formulas.formula`) need no MathJax and trace as in a run.

### regress

```
node pipeline/tools/regress.ts save NAME (--course C | --all-courses) [--pages] [--measures] [--questions] [--sources A,B]
node pipeline/tools/regress.ts diff NAME [OTHER] (--course C | --all-courses) [--tol 0.01] [--json FILE] [--shown 6]
node pipeline/tools/regress.ts summary NAME [OTHER] (--course C | --all-courses)
node pipeline/tools/regress.ts content BASE [OTHER] (--course C | --all-courses) [--show] [--json FILE]
node pipeline/tools/regress.ts list (--course C | --all-courses)
```

A snapshot is `pipeline/snapshots/<name>.sqlite`: items by kind and key, canonical JSON compressed with zstd. `save`
takes `--pages` (each page's glyphs, drawings and pictures, a row each: `page`, `<source>:<page>`) and/or `--measures`
(each document's measures), or `--questions`: a run's results as they are on disk, per question id its `question`
(the export JSON, its work file and its figure files' digests), `reports` (each stage's ok, failures and counts),
`compare` (the comparison's report, without the checker's stamp, which any change to the comparison's code moves),
`todo` (its review list entry) and `times` (its own time per node). `diff` compares numbers within `--tol` and
everything else exactly, and lists each item new, gone or differing with its first `--shown` differing paths (40 items
a course); a question whose node took twice as long and 5 s more is counted apart as slower (a cache made again shows
so), never a difference. Without `OTHER` it compares with the current results of
what the snapshot holds: the page models and measures made now, or the export and reports database on disk. It exits 1
when anything differs; `--json` writes every difference. `summary` counts each run's comparison failures by check, its
questions failing each stage, and its sides, malformed sides and cleared sides, a line per course with the changes
marked (`words 5 -> 3`).

`content` lists what each question says differently (`tools/content.ts`): its formulas gone and come, its words gone and
come, and its number of text objects, which is what shows a line fallen into pieces with its words and LaTeX unchanged.
A question saying the same with other files (ids, widths, style measures) is counted apart. `BASE` and `OTHER` are each a
snapshot of questions, or a path to a folder of courses' data: `site/data`, a commit's (`git archive REV site/data | tar
-x -C DIR`, and `DIR/site/data`) or a site export's; `OTHER` is by default the export on disk. Compare like with like: the
site's files are not the development export's, and hold less of the paper's passages, so a snapshot goes with the export on
disk, and `site/data` with a fresh site export. `--show` prints every change at full width and `--json` writes the report,
which `formulasheet` reads. Read it against the committed data before a data commit: a round's own baseline hides what that
baseline already held ([overview.md](overview.md#checking-a-change)).

It is the check of every change: `--pages --measures` before a change to reading or measuring, `--questions` before
any other, then the touched questions or a sample converted and compared, and `diff` ([overview.md](overview.md#checking-a-change)).

### The census

`node pipeline/run/cli.ts census --course C [ids… | --sample | --testset] [--stages a,b]` ([convert and
census](#convert-and-census)). Its output is `pipeline/census.json` and a line per course. A rule listed there is
either general and rare (keep it) or one question's fix in disguise (replace it by a general rule).

### verdicts

`node pipeline/tools/verdicts.ts (--course C | --all-courses) [--shown 5] [--gate [--strict]]` counts a course's paper
and scheme verdicts by state: **holds** (its digest is the side's current one and no kind of reason is new to it),
**changed**, **not converted** (no review entry) or **unknown** (no digest), and lists the first changed ones. Labels
verdicts judge the classification and are not counted. `--gate` lists, course by course, the Wrong verdicts and the
malformed sides no holding OK verdict clears; `--strict` exits 1 when there is any (on 2026-11-03, 103 sides). It reads
the laptop's `review.json` and copied-back reports, so it runs there.

### The development server

`pipeline/tools/serve.ts`, started by `cli.ts serve`. It listens on `127.0.0.1` only and is never part of the public
site. It serves, read only and realpath-guarded, `site/`, `tools/devsite/` and `courses/`; a course's development
export at `/export/<course>/q/…` (a question with each slot's printed text joined from its work file as `_fill`,
since the page draws slots as printed); and these APIs:

| Request | Answer |
|---|---|
| `GET /` | Sends the browser to the review page |
| `GET /api/courses` | Every course with a review list and where its paper and scheme sides stand: `[{id, name, sides, ok, wrong, cleared, open, changed, malformed}]` (each side in one state; `malformed` of those still to look at) |
| `GET /api/questions/<course>` | `{items, verdicts}`: the review list (the `todo` rows), each side with its verdict's state (`holds` or `changed`; a changed one's reasons led by "changed since your verdict"), and `review.json`'s verdicts |
| `GET /api/original/<course>/<id>/<paper\|ms>[?mark=<page>:<x0>,<y0>,<x1>,<y1>]` | The side's original as PNG at 2 px/pt: each frame's regions rendered by MuPDF, grown to everything they printed, stacked as the page stacks the converted frames; a place outlined in red, its top in the `X-Mark-Y` header |
| `GET /api/original/<course>/<id>/<paper\|ms>?diff` | The original and the converted side over each other, frame by frame, at the comparison's capture scale (3 px/pt, the `X-Scale` header): each frame's original grown to the rows its capture drew (its column's width across, the marks drawn past its width with them), each pixel by how dark each is: dark in both, red in the original only, blue in the converted only. The capture is the comparison's (`pipeline/cache/captures/<id>`), used only where its compare key is the export's and work file's now on disk; else 404 |
| `POST /api/review/<course>` | A verdict: JSON `{key: "<id>:<paper\|ms\|labels>", status: "ok" \| "wrong" \| "", note}` into `courses/<course>/review.json` |
| `GET /api/outlines/<course>` | The course's characters printed as outlines or pictures, as read, with what was accepted or rejected (an acceptance no longer on the shapes read at its place: none). `202 {done, total}` until the reading is done: ask again |
| `GET /api/outline-image/<course>/<source>/<page>?box=x0,y0,x1,y1` | That part of the page as PNG, 6 px/pt |
| `POST /api/outlines/<course>` | JSON `{source, key, chars \| null, reject?}`: a reading accepted into `courses/<course>/outlines.json`, or rejected with its reason into `review.json` under `outlines` |

A POST must carry `content-type: application/json` (another site's page cannot post JSON unasked) and the course must
exist. `review.json` is written whole (a temporary file renamed), keys sorted: the server is its only writer.

A course's outlines are read on a thread of its own (`pipeline/tools/outlineread.ts`), since the server answers one
request at a time: a first read traces the course's PDFs, minutes; one after a font, the vocabulary or an acceptance
changed reads them again, half a minute; else the disk caches, a second. Each page that opens the tab asks for a new
reading, as what it depends on changes under a running server, and the thread ends with it, taking the course's
documents with it. A request while one is under way joins it.

### Contact sheets

These draw for a person to look at; all need the course converted (and, but for `resetsheet`, compared).

```
node pipeline/tools/comparesheet.ts --course C [ids…] [--all | --word W | --collisions | --lines [--frame K] | --pictures] [--most 80] --out sheet.png
node pipeline/tools/resetsheet.ts --course C [ids…] [--kinds track,scaled,rebroken,shrunk,overflow,squeezed,overlaps] --out sheet.png
node pipeline/tools/formulasheet.ts changes.json --out sheet.html [--course C] [--from N] [--to N] [--words REGEX]
```

`comparesheet` reads the course's last captures and makes the printed planes again in-process. Each row shows the
print, the drawing placed where it fitted, and both together (printed red, drawn green, what neither explains blue):
by default each word the comparison failed (`--all` every word, `--word W` every place of one word); with
`--collisions` each text over a line; with `--lines` each frame's lines that fail (`--frame K` one frame); with
`--pictures` each picture that fails. The rows are listed on stdout. `resetsheet` draws each re-set text that changed
(tracked, scaled, re-broken, shrunk, still over) or overlaps something, in red over its printed crop, from the
course's export; an overlap's place is outlined in blue. `formulasheet` shows each formula `regress content --json` found
come, a row each: the print, the page as drawn (from the capture),
the two aligned over each other (print red, drawn blue, black where they agree) and its LaTeX. It is what shows a change to
what the page draws: a reaction arrow in pieces, or a formula set too wide, with its LaTeX clean. `--words` shows instead
the text objects holding a word come that matches, for marks left as text.

### The others

- **shared** lists every pair of pieces whose printed content crosses their border, from the index and the page
  models alone: the merged parts ([3_structure.md](3_structure.md)).
- **names**, **acceptreadings**: glyph naming and outline readings ([1_reading.md](1_reading.md)).
- **fontcheck**: [../fonts.md](../fonts.md).
- **furnlog** (`node pipeline/tools/furnlog.ts COURSE… > furn.tsv`): every furniture decision of the courses' documents,
  measured fresh: each line of a page holding a word furniture took, its words each marked with its reason ("Turn/FIXED
  over/FIXED"). Two logs, diffed by their first five columns (course, document, page, y, x), show what a furniture
  change takes or releases (audit group F, about 2 s a course).
- **fit-mathjax**, **fit-fences** live in `tools/` (the repository's), not `pipeline/tools/`; they write their
  tables (`shared/mathjax/advances.json`, and `style.json` for the fences) only with `--write`
  ([4_formulas.md](4_formulas.md)).

## Diagnosing a failure

A failure prints as `FAILED <course> <id> <stage> [<code>] <message> (at <node>)` (a whole task's, a timeout or a
lost worker, without the stage) and stays in the stage's report, every stage the task owed failing with it. The
checks' own codes are in [6_checks.md](6_checks.md#the-checks); these are the run's:

| Code | What it means | Next step |
|---|---|---|
| `timeout` | The task ran past its kind's limit ("over 60 s in <node>": the context node it was in, from the progress messages) | Convert the question alone with `--workers 1 --limit 600`; its own time per node is then in the `time` table (`SELECT node, ms FROM time WHERE qid = 'ID' ORDER BY ms DESC`). See [Expected times](#workers-scheduling-and-limits): seconds are already a fault |
| `thrown` | An error in a stage (`at`: the node it came from), or "the worker died: …" when the worker itself was lost (a crash, or its memory exhausted) | Only the message and the node are kept, no stack. `explain.ts --course C ID claims` builds the sides' structure in one process and stops with the stack where structure throws; for a later node, build the run's context in a short script (`new QuestionContext(course, id, workerEnv())`, as `explain.ts` does) and call it |
| `bad-input` | The course's data and the code disagree: a region on a page its document lacks (a PDF replaced), a question or paper missing from the index, an `index_overrides.json` entry without its `why` or of an unknown kind, a malformed id | Index the paper again (`cli.ts index --course C PAPER`), or fix the hand file the message names |
| `replay-drift` | Replaying a page met other operations than its raw trace recorded: the trace is stale | Trace the source again: `cli.ts trace --course C SOURCE --force` |
| `fonts` | An installed reference font is missing or another version; the command stops with exit code 2 before any task | Install the files the message names, the versions whose hashes `shared/vocabulary.json` `references.files` gives |

A question whose stages all pass can still be flagged: its checks' findings and the comparison's are the review
list's ([6_checks.md](6_checks.md#the-review-list)).

## Tests

| Command | What it covers |
|---|---|
| `npm run check` | Types, `strict` with `noUncheckedIndexedAccess` |
| `npm run test:pipeline` | The unit tests, `pipeline/test/<area>/*.test.ts`, one folder per area of the pipeline (`core`, `pdf`, `text`, `measures`, `index`, `structure`, `maths`, `assemble`, `reset`, `render`, `look`, `checks`, `compare`, `run`, `tools`); they run in seconds on synthetic input, small extracts of page models or a PDF in the repository. `pipeline/test/shards.ts` splits the files into six shards (`--test-shard`), each run in one process (`--test-isolation=none`), side by side: a process a file spent most of the suite's CPU loading the same modules and documents again (251 s of CPU against 105 s, 25 s wall against 15). So the tests share a process with others: a test leaves no state behind that another could trip on (no closing of shared connections, no global settings changed). `node --test FILE` runs one file alone |
| `npm run test:slow` | `pipeline/test/slow/determinism.slow.ts`: every eighth N5 Design and Manufacture question converted with one worker and with four, every export file and report byte for byte the same. Each run writes into a temporary folder (`PIPELINE_OUT`), the course's caches shared. `pipeline/test/slow/seeds.slow.ts`, the seeded-fault suite: 178 faults, each one edit to one question's export or a figure file on a side the review list holds clean (a digit, a letter, a word mid-text or last in the house face kept in place, re-set from another face, sqa-scheme and sqa-serif; a digit in a script; a formula's digit, sign, power or letter swapped in its typeset drawing; a part's or the question's marks; a scheme frame's foot cut; a bold word drawn regular; a figure's dark outline lost beside a grey fill), in Higher Chemistry, AH Physics, N5 Mathematics and Higher Computing Science, with 24 clean controls; every one compared again (`--force`) on a private copy (`PIPELINE_OUT`), each seed's side read: flagged as `seeds.json` records, the controls clean (about 20 s on the run machine; `SEEDS_KEEP=1` keeps the copies). The fixture holds today's rates: a rule that lands turns its seeds' `flagged` to true (`SEEDS_RECORD=1` writes them), and when the exports move under a seed, `pick_seeds.py` picks again. `pipeline/test/slow/keys.slow.ts`, run at every index landing: every multiple-choice key read a second way, from the scheme's `pdftotext -layout` words, against the index file's (a question with no scheme pieces is otherwise checked by nothing after the index); a key the text prints as one other letter fails (4,775 agree, 75 not read as one letter, 2 s; needs poppler-utils). `pipeline/test/tools/reviewpage.slow.ts`: the review page in Chromium, its verdicts in a temporary file: it opens, moves, judges and keeps a note |
| `npm test` | After a site export: the core's layout cases, the site walked, and `fontcheck.ts` |

The run-level tests: `run/context.test.ts` (nodes made once, an error once, own times, the failing node named),
`run/files.test.ts` (stale figures removed only after the question file is written), `run/review.test.ts` (a stage
that threw is on both sides, as a reason and malformed; a clean side's reasons; a question as converted and as read
back from its file give one entry, its marks in one order), `run/scheduler.test.ts` (costliest first, a worker taking
the task whose documents it holds), `run/pool.test.ts`
(every task run, a spinning task timed out, a failure and a dying worker recorded, with its own worker
`run/worker.fixture.ts`), `run/reports.test.ts` (reports per question and stage, `--failed`, costs, pending questions and run stamps),
`tools/serve.test.ts` (a verdict recorded with its side's digest, only as JSON, the file written whole),
`tools/regress.test.ts` (differences within the tolerance; new, gone, differing and slower items; a run's results read
from its export and reports, a figure file changed found),
`core/store.test.ts` and `core/stamp.test.ts` (per-record stamps; a module's stamp follows its imports and ignores its
comments and spacing, never its code).

Run `npm run check` and `npm run test:pipeline` on every change; the slow test and whole courses only when a change
can reach everything.

## Pitfalls

- **A partial `--stages` run replaces the question's times** with the nodes that ran, so its cost in the next run's
  order is too low. Harmless, but the slow lists after it mislead.
- **`compare` after `convert` compares only what changed.** A change to a check in `compare/` changes the checker
  stamp and so compares everything; a change to the site core or `pieces.html` draws everything again. To draw and
  compare one question again regardless, name it with `--force`.
- **`compare` and its browsers.** A page's script errors are printed after the drawing ("compare: page errors: …",
  the first five): a fault in the site's core shows there first. Nothing restarts a Chromium that dies: the call
  fails, the questions already compared keep their reports, and the next `compare` takes up only what is still stale.
- **A long-running `serve` keeps what it loaded.** Node loads the code once, and the server keeps each course's
  outline readings for the process: restart it after changing the pipeline's code.
- **One heavy command per course and machine at a time.** Two `convert`s writing one course's `reports.sqlite` (two
  checkouts sharing it by a hard link, say) can corrupt it; copy a tree for a before/after run with real files.
- **`courses/<c>/review.json` is live** while someone reviews: never stash, reset or check it out.
- **`--all-courses` in one call keeps every course's documents** in each worker: fine for `index --check`, not for
  `convert` or `compare`.

## Decisions

- **Stamps per record, never a wiped table:** two sessions on different code must not empty each other's caches.
- **A cache only where it pays,** keyed by content: figure files replay in milliseconds, so they are not cached;
  document measures, votes and equation styles are.
- **Documents bounded by bytes, not by count:** one heavy paper outweighs twenty ordinary ones.
- **Workers recycled** after 200 tasks or past 1.5 times their share of memory, because WebAssembly memory never
  shrinks.
- **One writer** for files and the reports database (the main thread), so results do not depend on the number of
  workers; the determinism test holds it.
- **`explain` uses the run's own context and caches,** so what it says is what a run does (formulas aside, as it runs
  without MathJax).
