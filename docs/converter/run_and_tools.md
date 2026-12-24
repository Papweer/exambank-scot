# Running the converter, and its tools

The command line (`pipeline/run/cli.ts`), the worker pool and its limits, the question context, caches and stamps, the
reports database, and the tools that explain and compare what a run made. The stages are in their own files
([overview.md](overview.md)); the checks and review page in [6_checks.md](6_checks.md).

Contents:

- [The command line](#the-command-line)
- [npm scripts](#npm-scripts)
- [Workers, scheduling and limits](#workers-scheduling-and-limits)
- [The question context](#the-question-context)
- [Caches and stamps](#caches-and-stamps)
- [The reports database](#the-reports-database)
- [The tools](#the-tools)
- [Diagnosing a failure](#diagnosing-a-failure)
- [Tests](#tests)
- [Pitfalls](#pitfalls)

## The command line

```
node pipeline/run/cli.ts <command> [--course C]… | --all-courses [names…] [options]
```

`npm run pipeline -- <command> …` is the same.

| Command | Names | Options | What it does |
|---|---|---|---|
| `trace` | sources | `--workers N`, `--force`, `--verbose` | Traces PDFs into the raw cache |
| `index` | papers | `--check`, `--accept-parts`, `--workers N`, `--verbose` | Writes each paper's index file |
| `convert` | question ids | `--sample`, `--failed [stage]`, `--stages a,b`, `--limit S`, `--workers N`, `--verbose` | Runs the per-question stages |
| `census` | question ids | as `convert` | `convert` with every rule's decisions counted |
| `compare` | question ids | `--sample`, `--force`, `--workers N`, `--verbose` | Draws and compares what is stale |
| `serve` | none | `--port N` (8770) | The development server |
| `export-site` | none | `--mixed` | Writes the site's dataset |

| Option | Meaning |
|---|---|
| `--workers N` | The pool's size, instead of cores and free memory |
| `--verbose` | Each task's result as it arrives |
| `--force` | `trace`: trace again. `compare`: every exported question, stale or not |
| `--check` | `index`: write nothing; exit 1 on any change |
| `--accept-parts` | `index`: write a paper whose part trees or marked labels changed |
| `--sample` | `convert`: every tenth question and the costliest tenth. `compare`: the last `convert --sample`'s |
| `--failed [stage]` | `convert`: questions with a failing report, never run, or pending |
| `--mixed` | `export-site`: export a course made by more than one converter |
| `--stages a,b` | `convert`: only these stages |
| `--limit S` | `convert`: seconds a question may take (60) |

Questions are named or chosen, not both. **Exit codes:** 0 when every task succeeded, findings included; 1 when a task
failed or a stage threw (for `index`, also a refused paper or `--check` with a change); 2 for a usage error, a named
question not found, or a reference font missing.

### trace

Optional: loading a document traces it when its cache entry is missing or stale.

### index

See [2_index.md](2_index.md#the-command).

### convert and census

`convert` runs the stages for the chosen questions, by default all except those merged in
`classification/identical.json`:

| Stage | What it does |
|---|---|
| `spec` | Reads the index entry |
| `claims` | Claims each side's items |
| `export` | Assembles the question and work file; computes its digest |
| `coverage`, `layout`, `spacing`, `structure`, `reset`, `maths` | The checks ([6_checks.md](6_checks.md#the-checks)) |

First, a course with formulas measures each document's equation style once (a `style` task).

The main thread writes each question's files (only when bytes change), removes stale figure files, and writes its
reports, times and review entry to `reports.sqlite`. A task that timed out or lost its worker fails every stage it owed.

`census` is `convert` with every traced rule's events counted on the question's own items. It writes
`pipeline/census.json` and prints rules deciding something in `FEW` questions or fewer: general and rare (keep) or a
hand fix in disguise (replace).

### compare

Draws each stale question in Chromium and compares it with its print ([6_checks.md](6_checks.md#the-comparison)). A
question is stale when its compare key or the checker stamp differs. A capture of the same key by the same drawer stamp
is reused. A question the core cannot draw is told on its review entry and the run goes on. Findings are not task
failures.

### serve

Starts the development server on `127.0.0.1`, after checking the reference fonts.

### export-site

Writes `site/data/<course>/` and `site/data/courses.json` ([5_assembly.md](5_assembly.md#the-site-export)).

## npm scripts

| Script | Runs |
|---|---|
| `npm run check` | `tsc`: the pipeline type-checked |
| `npm run test:pipeline` | The unit tests in six processes, about 15 s |
| `npm run test:slow` | The determinism, seeded-fault, key and review page tests |
| `npm test` | The rendering core against printed papers, and the website's tests ([../site/testing.md](../site/testing.md)) |

## Workers, scheduling and limits

**The pool** (`run/pool.ts`). Worker threads running `run/worker.ts`:

| Constant | Value | Meaning |
|---|---|---|
| `PER_WORKER_MB` | 500 MB | A worker's share of free memory |
| pool size | max(1, min(cores − 2, free MB / 500)) | `--workers` overrides it |
| `RECYCLE` | 200 tasks | A worker is replaced after this many |
| retire | 1.5 × `PER_WORKER_MB` | A worker past this heap plus WebAssembly is replaced |
| `DOC_BYTES` | 400 MB | A worker's documents kept, least recently used out |
| `HOLDS` | 30 | Documents of a worker's last tasks, for affinity |

A worker that dies fails its task with `thrown` and is replaced. Only the main thread writes files and the database.

`compare` reserves `PAGE_MB` for each Chromium page and takes `COMPARE_MB` a worker of what is left, at most
`COMPARE_MAX`.

**The scheduler** (`run/scheduler.ts`). Tasks by expected cost, highest first. A freed worker takes, among the next
`LOOKAHEAD`, the first whose documents it holds most of.

| Task | Cost |
|---|---|
| question | its own last time + 30 ms per document |
| question never run | 50 ms × its regions |
| trace, index | the PDF's bytes / 10,000 |
| style | 1 |
| compare | 1,000 |

**The watchdog** (`run/watchdog.ts`). A task over its limit has its worker terminated and is recorded as `timeout`:

| Kind | Limit |
|---|---|
| question, compare | 60 s |
| trace, style | 300 s |
| index | 120 s |

**Progress** (`run/progress.ts`). One line on stderr, also in `pipeline/progress.txt`. Failures print as they arrive.
The end shows counts per stage, failures by code, the slowest questions and documents, and peak memory.

## The question context

`QuestionContext` (`run/context.ts`) is one question's work, as lazy, memoised, timed nodes:

- `ctx.node(name, make)` makes a value once and records its own time. A node that throws gives every later asker the
  same error (`ctx.failedAt`).
- `ctx.time(name, work)` times work per call, adding up: `stage:<name>`, `review`, `figures`, `reset`, `planes`.
- `ctx.doc(source)`, `page`, `ruled`, `measures`, `ix`, `pdf` come from the worker's documents, time charged to the
  document.
- `ctx.spec()`, `ctx.other(id)`, `ctx.files`, `ctx.digest`.
- `PIPELINE_FREEZE=1` deep-freezes every node's value.
- `PIPELINE_OUT=<dir>` puts a run's export, reports, snapshots and captures in `<dir>/<course>`; caches stay the
  course's.

## Caches and stamps

Every cache is keyed by a **stamp** of what made it (`core/stamp.ts`): `fileStamp(path)`, `moduleStamp(entry)` (a
module's code and everything it imports by relative path, without `import type`, comments, blank lines or spacing:
`codeOf`) and `stamp(...parts)`. `core/store.ts`'s `Store` keeps a SQLite table with a stamp per record, so two
checkouts replace single records rather than emptying each other's caches.

| Cache (under `courses/<c>/pipeline/cache/`) | What | Stamp |
|---|---|---|
| `raw/<source>-<key>.bin` | A PDF's raw trace | the PDF, mupdf's version, `TRACE_VERSION`, `pdf/trace.ts` |
| `measures.sqlite` | Each document's measures | document stamp, `measures/document.ts`, vocabulary, metrics, `course.json` |
| `ink.sqlite` | Each document's lost ink | document stamp, `checks/ink.ts`, `measures/document.ts`, vocabulary, metrics, `course.json` |
| `votes.bin` | Merged votes | `pdf/names.ts`, vocabulary, voters' raw keys |
| `maths-styles/<source>.json` | A document's equation style | `maths/styles.ts`, `shared/mathjax/*`, document stamp, `course.json`, vocabulary, metrics, MathJax's version |
| `outlines/<source>.json` | Outline characters read | document stamp, `pdf/outlinereads.ts`, vocabulary, the sqa fonts read against |
| `grid.json` | The newest paper's label grid | `reset/grid.ts`, its document stamp and index, `course.json`, vocabulary, metrics |
| `captures/<id>.json`, `<id>-<k>.png` | The comparison's capture | drawer stamp and compare key, in the meta |
| `site-res.json` | The export's sheet images | document stamp, `tools/sheets.ts`, `RENDER`, the sheet's data |

Voters' traces are in `cache/pipeline/raw/` at the repository's root. MathJax's typesets are memoised per worker; figure
files replay on every export.

**What a stamp covers.** A module stamp follows code, not data, so each cache names its data files too: `DATA` holds the
shared ones, and the name table's digest stands for votes, glyph keys, accepted readings and the face table. Deleting a
cache is always safe. A damaged SQLite cache fails its questions with an error naming the file, to delete by hand.

**The document stamp.** Most stages take the page model as a type, so a cache's code never holds the reader. Every cache
made from a document stamps the document (`docStamp`): the raw key, the names' digest, `pdf/page.ts` and imports,
`shared/chars.json`. A reader edit remakes them all.

**The comparison's stamps:**

| Stamp | Covers | A change means |
|---|---|---|
| drawer | `compare/browser.ts`, `pieces.html`, the core's `fontmetrics.js`, `piece.js`, `maths.js`, `scheme.js`, the site's fonts and metrics, Chromium's version | every question drawn again |
| checker | `compare/report.ts` and imports, `pieces.html`, fonts, `sqa-font-sources.json`, vocabulary, `chars.json`, mupdf's and Chromium's versions; none of the page model, reader, structure or assembly (a test holds it so) | every question compared again |

**Digests.** The **export digest** covers the question's JSON and figure files. The **compare key** is `<export
digest>:<work file's hash>`. The **side digest** is [6_checks.md](6_checks.md#verdicts-and-digests)'s.

## The reports database

`courses/<c>/pipeline/reports.sqlite` (`run/reports.ts`), WAL, written by the main thread.

| Table | Key | Columns |
|---|---|---|
| `run` | `id` | `started`, `ended`, `args`, `code`, `done`, `total`, `stamp` (`converterStamp`) |
| `pending` | `qid` | `run`: given to a convert, reports not yet written |
| `report` | `qid`, `stage` | `ok`, `failures` (`[{code, message, side?, piece?, ids?, text?, box?, at?, entry?}]`), `counts`, `digest`, `run` |
| `time` | `qid`, `node` | `ms`, `run` |
| `doc_time` | `source`, `node` | `ms` |
| `compare` | `qid` | `body`, `digest`, `checker`, `run` |
| `todo` | `qid` | `body`, `run` |

A convert first deletes temporary files a killed run left and the rows and files of questions no longer in the course. A
paper with a classification but no index file stops it. A killed convert leaves its questions pending: `export-site`
refuses the course and `convert --failed` resumes it.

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

To keep a copy, use `sqlite3 -readonly reports.sqlite ".backup FILE"`: a plain copy can miss the WAL.

## The tools

| Tool | Command | What it does |
|---|---|---|
| explain | `node pipeline/tools/explain.ts --course C …` | What the pipeline read and which rules decided |
| regions | `node pipeline/tools/regions.ts COURSE…` | The index against the printed pages ([below](#regions)) |
| readlayout | `node pipeline/tools/readlayout.ts COURSE…` | Papers read by their layout definitions ([below](#readlayout)) |
| regress | `node pipeline/tools/regress.ts save\|diff\|summary\|content\|list …` | Snapshots and differences |
| census | `node pipeline/run/cli.ts census --course C` | Rules deciding something in few questions |
| verdicts | `node pipeline/tools/verdicts.ts --course C \| --all-courses` | Each verdict's state |
| development server | `node pipeline/run/cli.ts serve` | The review page and APIs |
| comparesheet, formulasheet, resetsheet | [Contact sheets](#contact-sheets) | |
| shared | `node pipeline/tools/shared.ts --course C [ids…]` | Pairs of pieces crossing their border |
| names | `node pipeline/tools/names.ts --course C` | Characters proposed by shape ([1_reading.md](1_reading.md#the-naming-tool)) |
| acceptreadings | `node pipeline/tools/acceptreadings.ts COURSE…` | Clusters read surely, accepted unreviewed |
| fontcheck | `node pipeline/tools/fontcheck.ts [--build \| DIR]` | The site's files clean of the papers' fonts; `site/publish.py` runs it on the build it uploads |
| scheme-lines | `.venv/bin/python pipeline/tools/scheme-lines.py [course …]` | Every line a scheme prints against the site's text, after an export: sees a line simply absent (about two minutes) |
| furnlog | `node pipeline/tools/furnlog.ts COURSE… > furn.tsv` | Every furniture decision; two logs diffed by their first five columns show what a change takes or releases |
| fit-mathjax, fit-fences | `node tools/fit-mathjax.ts`, `fit-fences.ts` | [4_formulas.md](4_formulas.md#fitting-the-tuning) |

### explain

```
node pipeline/tools/explain.ts --course C ID [--piece K]            pieces, regions and each piece's lines
node pipeline/tools/explain.ts --course C ID glyphs [--in p3:x0,y0,x1,y1] [--piece K]
node pipeline/tools/explain.ts --course C ID rows [--piece K]       each region's lines with chunks
node pipeline/tools/explain.ts --course C ID claims [--piece K]     every item by owner and reason
node pipeline/tools/explain.ts --course C ID reset                  each re-set text's decision
node pipeline/tools/explain.ts --course C ID formulas [--piece K]   each formula: place, size, LaTeX, settings, the check's verdicts
node pipeline/tools/explain.ts --course C ID why SELECTOR           rule decisions that touched the selection
node pipeline/tools/explain.ts --course C SOURCE page N [--svg F]   a page's lines, drawn by kind
node pipeline/tools/explain.ts --course C index PAPER               a paper's index as the rules make it now
```

A selector is `g:<page>:<id>`, `d:<page>:<id>`, `p:<page>:<id>` or `p<page>:x0,y0,x1,y1`. Pages count from 0. `why` runs
every stage with tracing on, so it shows only rules that call `trace`.

**`explain` does not start MathJax** (except `formulas`). Formula runs stay as read, the layout measures each at its
printed box, and `maths` fails. So where formulas are involved `reset` and `why` can differ from a run: read the work
file's `reset` there.

### regress

```
node pipeline/tools/regress.ts save NAME (--course C | --all-courses) [--pages] [--measures] [--questions] [--sources A,B]
node pipeline/tools/regress.ts diff NAME [OTHER] (--course C | --all-courses) [--tol 0.01] [--json FILE] [--shown 6]
node pipeline/tools/regress.ts summary NAME [OTHER] (--course C | --all-courses)
node pipeline/tools/regress.ts content BASE [OTHER] (--course C | --all-courses) [--show] [--json FILE]
node pipeline/tools/regress.ts list (--course C | --all-courses)
```

A snapshot is `pipeline/snapshots/<name>.sqlite`. `save` takes `--pages` and `--measures`, or `--questions`: each
question's `question`, `reports`, `compare`, `todo` and `times`. `diff` compares numbers within `--tol`, everything else
exactly; a node far slower is counted apart. Without `OTHER` it compares with now. It exits 1 on any difference.
`summary` counts failures, stages and sides per course.

`content` lists what each question says differently: formulas and words gone and come, and its number of text objects.
`BASE` and `OTHER` are a snapshot or a folder of courses' data (`site/data`, a commit's via `git archive`). Compare like
with like: a snapshot with the export on disk, `site/data` with a fresh site export. `--show` prints at full width;
`--json` writes what `formulasheet` reads.

### The census

`node pipeline/run/cli.ts census --course C [ids… | --sample] [--stages a,b]`. See [convert and
census](#convert-and-census).

### regions

```
node pipeline/tools/regions.ts COURSE… [--paper P]
node pipeline/tools/regions.ts COURSE --paper P --draw DIR [--side paper|ms] [--page N]
```

The first form compares each paper's committed index with its marking scheme as printed
([2_index.md](2_index.md#checking-the-regions)) and prints, for each paper with any:

- each scheme line in no region, on a page that holds some
- each run of pages that hold nothing, with its number of lines and its first text
- each header row that some questions lack, or hold only on a later page

The second form writes whole pages to `DIR` as PNG at 2 px/pt, with every region drawn over them. The review page's
**Pages** tab shows the same pages.

### readlayout

```
node pipeline/tools/readlayout.ts COURSE… [--paper P] [--out DIR]
node pipeline/tools/readlayout.ts COURSE… --show SERIES
```

The first form reads each paper whose series has a [layout definition](2_index.md#layout-definitions) and prints its
number of questions and its problems. With `--out`, each paper is written to `DIR/<course>/` in the index file's format,
even one with problems, whose file may be wrong; `courses/*/index` doesn't change. The exit code is 1 when any paper has
a problem, or when a course has no paper `P` with a definition. The second form prints a series' definition with its
shared layout filled in. For a series with no definition, it names the ones that have one and exits 1.

### verdicts

`node pipeline/tools/verdicts.ts (--course C | --all-courses) [--shown 5] [--gate [--strict]]` counts paper and scheme
verdicts: **holds**, **changed**, **not converted**, **unknown**. `--gate` lists Wrong verdicts and malformed sides no
holding OK clears, of the questions the site shows (with a topic, not hidden); `--strict` exits 1 on any. It reads
`review.json` and reports, so it runs where those are.

### The development server

`pipeline/tools/serve.ts`, on `127.0.0.1` only, never part of the public site. It serves, read only and
realpath-guarded, `site/`, `tools/devsite/` and `courses/`; the export at `/export/<course>/q/…` (slots joined with
`_fill`); and:

| Request | Answer |
|---|---|
| `GET /` | The review page |
| `GET /api/courses` | Every course with a review list and its tallies |
| `GET /api/questions/<course>` | `{items, verdicts}` |
| `GET /api/original/<course>/<id>/<paper\|ms>[?mark=…]` | The original as PNG at 2 px/pt; a place outlined, its top in `X-Mark-Y` |
| `GET /api/original/<course>/<id>/<paper\|ms>?diff` | Original and converted overlaid at 3 px/pt (`X-Scale`), from a capture matching the export; else 404 |
| `POST /api/review/<course>` | A verdict |
| `GET /api/outlines/<course>` | Outline characters as read. `202 {done, total}` until ready |
| `GET /api/outline-image/<course>/<source>/<page>?box=…` | Part of a page at 6 px/pt |
| `GET /api/pages/<course>` | The papers with an index file |
| `GET /api/pages/<course>/<paper>/<paper\|ms>` | Each page's size in pt; reads the index file again |
| `GET /api/pages/<course>/<paper>/<paper\|ms>/<page>` | The page as PNG at 2 px/pt, its regions drawn over it |
| `POST /api/outlines/<course>` | `{source, key, chars \| null, reject?}` |

A POST must carry `content-type: application/json`. `review.json` is written whole, keys sorted; the server is its only
writer.

Outlines are read on their own thread (`outlineread.ts`), since the server answers one request at a time. Each opening
of the tab asks for a new reading; a request while one runs joins it.

### Contact sheets

For a person to look at; all need the course converted (and, except `resetsheet`, compared).

```
node pipeline/tools/comparesheet.ts --course C [ids…] [--all | --word W | --collisions | --lines [--frame K] | --pictures] [--most 80] --out sheet.png
node pipeline/tools/resetsheet.ts --course C [ids…] [--kinds track,scaled,rebroken,shrunk,overflow,squeezed,overlaps] --out sheet.png
node pipeline/tools/formulasheet.ts changes.json --out sheet.html [--course C] [--from N] [--to N] [--words REGEX]
```

`comparesheet`: print, drawing, and both together (printed red, drawn green, unexplained blue), by default each failed
word. `resetsheet`: each changed text in red over its print, overlaps in blue. `formulasheet`: each formula `regress
content --json` found come: print, page, both aligned, LaTeX. `--words` shows text objects holding a matching new word.

## Diagnosing a failure

A failure prints as `FAILED <course> <id> <stage> [<code>] <message> (at <node>)`. The checks' codes are in
[6_checks.md](6_checks.md#the-checks); these are the run's:

| Code | What it means | Next step |
|---|---|---|
| `timeout` | Past its limit, in the node named | Convert it alone with `--workers 1 --limit 600`; read the `time` table |
| `thrown` | An error in a stage, or "the worker died" | Only the message and node are kept. `explain.ts --course C ID claims` shows the stack for structure; for later nodes, build `new QuestionContext(course, id, workerEnv())` in a short script |
| `bad-input` | Data and code disagree: a region off its document, a question missing from the index, a bad override | Index again, or fix the file named |
| `replay-drift` | Replay met other operations than the trace | `cli.ts trace --course C SOURCE --force` |
| `fonts` | A reference font missing or another version; exit 2 | Install the files `references.files` names |

## Tests

| Command | What it covers |
|---|---|
| `npm run check` | Types |
| `npm run test:pipeline` | `pipeline/test/<area>/*.test.ts`, on synthetic input and small extracts. Six shards, each one process (`--test-isolation=none`), so a test leaves no state behind. `node --test FILE` runs one |
| `npm run test:slow` | `determinism.slow.ts`: a sample with one worker and with four, byte for byte. `seeds.slow.ts`: seeded faults on clean sides, each flagged as `seeds.json` records, controls clean (`SEEDS_RECORD=1`, `SEEDS_KEEP=1`; `pick_seeds.py` re-picks). `keys.slow.ts`: every key read a second way by `pdftotext`, at every index landing. `reviewpage.slow.ts`: the review page in Chromium |
| `npm test` | After a site export: the core and the website's tests |

## Pitfalls

- **A partial `--stages` run replaces the question's times**, so its next cost is too low.
- **`compare` compares only what changed.** A change to a check moves the checker stamp; to the core or `pieces.html`,
  the drawer stamp.
- **`compare` and its browsers.** Page script errors print after the drawing. Nothing restarts a dead Chromium: the call
  fails and the next `compare` takes up what is stale.
- **A long-running `serve` keeps what it loaded**: restart it after changing the pipeline's code.
- **One heavy command per course and machine at a time.** Two `convert`s on one `reports.sqlite` can corrupt it.
- **`--all-courses` in one call keeps every course's documents**: fine for `index --check`, not `convert` or `compare`.
