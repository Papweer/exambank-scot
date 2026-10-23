# Design: the run model and the tools (stages 1 and 2)

Part of the rewrite's detailed design (`README.md` in this folder). It builds on `architecture.md` (sections 5-7) and
the plan's section 5 (parallelism). The analysis behind it is appendix [h1](../h1-pipeline.md): `convert.py`,
`regress.py`, `explain.py`, `serve.py`, `common.py` and the review list.

## 1. Scope

**Covers** everything that runs the stages and inspects their results:
- the course object, the stores, stamps and canonical JSON;
- the CLI;
- the worker pool, the scheduler and the watchdog;
- the question context;
- the reports database and the review list;
- progress;
- `regress`, `explain`, the census;
- the development server.

**Replaces:**

| Python | Lines |
|---|---|
| `convert.py` | 495 |
| `regress.py` | 256 |
| `explain.py` | 129 |
| `serve.py` | 121 |
| `common.py` (all but the index helpers) | about 190 |
| `converter/store.py` | 112 |
| `converter/review.py` | 325 |
| `mathjax.py`'s process handling and `mathcheck.mjs`'s serve loop | about 60 |
| `shoot.mjs` | 55 |

About 1,740 lines. The estimate is about 2,300 lines of TypeScript. The difference is the scheduler, the watchdog, the
database, the trace hooks and the census, which Python lacks.

**When:**
- **Stage 1:** course, store, stamps, JSON, errors, trace hooks, the pool and scheduler (used by `trace` and `index`),
  `regress import` and `diff`, and an `explain` skeleton (glyphs, rows, claims-free views).
- **Stage 2:** the question context, the reports database, the review list, progress, the full `explain`, the census
  and the development server.

## 2. Facts this design rests on

- **The machine.** 16 cores, 15 GB of memory, of which 6 GB was free while other sessions ran (2026-10-22). Ten
  Python runs at once (about 120 processes) crashed it once; hence the pool sized by memory.
- **Python's last full run** recorded 3,086 s of question time over 4,914 questions:
  - layout 1,230 s, maths 1,092 s, reset 402 s, structure 253 s, coverage 96 s, questions 13 s;
  - document loading is charged to each paper's first question: 130 of 160 "heavy" entries are a `_q1`.
- **The review list** (`review/site/questions.json`) is one entry per question:
  - `{id, type, marks, paper, ms, reset: {side: bool}, compare: {objects, cleared, uncleared, look, bad}, todo: {side:
    {why: [..], by, marks: [{piece, box, title}]}}}`;
  - `review.html` reads it, the exported question (`review/site/q/<id>.json`), the compare report
    (`review/<id>.compare.json`), `/api/original/<course>/<id>/<side>`, and posts verdicts to `/api/review/<course>`.
- **The oracle snapshot.** `py-final` stores per question the stage reports (`coverage`, `figures`, `layout`, `maths`,
  `reset`, `structure`), the exported `question`, and `times`. The compare reports are in `py-final-compare/`.
- **Node 26.10** has `node:sqlite` (SQLite 3.53.4, JSON functions), `worker_threads` with `terminate()` that stops a
  synchronous loop, `node:util` `parseArgs`, `node:test`, and zstd in `node:zlib`.

## 3. Files

```
pipeline/core/
  course.ts     Course: course.json typed; series; sources and papers from the papers folder; ids; merges; paths   ~200
  store.ts      Store: SQLite key -> value with a stamp per record; prune by age                             ~110
  stamp.ts      file and module-graph content stamps, memoised per process                                  ~70
  json.ts       canonical JSON (key order, numbers), writeIfChanged (atomic)                                ~70
  errors.ts     PipelineError and its codes                                                                 ~40
  trace.ts      rule trace hooks and the census counter (no-ops unless on)                                  ~80
pipeline/run/
  cli.ts        commands and options                                                                         ~160
  pool.ts       the worker pool: start, size, replace, post tasks, receive results                          ~180
  worker.ts     a worker's loop: load once, run tasks, post results with transfers                          ~140
  scheduler.ts  task order: expected cost, document affinity                                                ~90
  watchdog.ts   limits per task kind; terminate, record, replace                                            ~60
  context.ts    QuestionContext: lazy memoised timed nodes                                                  ~170
  reports.ts    reports.sqlite: schema, the writer (main thread), queries; the review list                  ~260
  progress.ts   the progress line, progress.txt, the end summary by cause                                   ~90
pipeline/tools/
  regress.ts    snapshots, import of Python's run, diff by value with accepted classes                      ~330
  explain.ts    explain commands, the REPL entry `inspect()`, the census report                             ~320
  serve.ts      the development server (stage 2)                                                            ~170
pipeline/accepted.json   reviewed classes of difference
```

## 4. Data

### 4.1 The course (`core/course.ts`)

```ts
export interface Series { id: string; folder: string; from?: number; to?: number; layout: "current" | "old";
  parts: 1 | 2; mcq: number; label: string; name: string; short: string; tag?: string; part_name?: string;
  halves?: boolean; ruled?: boolean; sections?: unknown }
export interface Course {
  id: string; dir: string; config: CourseConfig;              // course.json, typed (every field in use today)
  series(source: SourceName | PaperKey): Series;              // by folder and year, as common.series()
  sources(): SourceName[];                                    // papers/<folder>/<year>_{paper,ms,supp}.pdf, sorted
  papers(): PaperKey[];                                       // "<folder>_<year>" with a paper and a scheme
  pdf(source: SourceName): string;
  paperOf(id: QuestionId): PaperKey; sourceOf(paper: PaperKey, side: "paper" | "ms"): SourceName;
  ids(): QuestionId[];                                        // every question of the index files, merged ids removed
  kept(id: QuestionId): QuestionId;                           // classification/identical.json: dropped -> kept
  testset(): QuestionId[];
  path: { index: string; pipeline: string; cache: string; export: string; reports: string; snapshots: string };
}
export function loadCourse(id: string): Course;               // memoised; no global state
export function allCourses(): string[];                       // courses/*/course.json, sorted
```

- **Naming** is today's (`common.parse_source`, `question_id`): sources `"<folder>_<year>_<paper|ms|supp>"`, papers
  `"<folder>_<year>"`, ids `"<folder>_<year>_p<part>_q<n>"`.
- **Papers** come from the papers folder, not from a words cache: `list_papers`' hidden dependency goes.
- `is_modern`, `two_parts`, `mcq_count`, `calculator` and `source_label` are methods on `Series`.

### 4.2 The pipeline's own folders (`courses/<course>/pipeline/`, ignored by git)

```
cache/raw/<source>-<key>.bin  raw traces, one a PDF (stage1-pdf.md 4.1)
cache/measures.sqlite         document measures, vote summaries
cache/mathjax.sqlite          typeset formulas (stage 3)
cache/figures.sqlite          figures holding pictures (stage 2)
export/q/<id>.json            the exported question (format 1, the site's contract)
export/q/<id>.work.json       the working keys (printed boxes, sources, re-set report)
export/q/<id>/                figure files
reports.sqlite                reports, times, the review list
snapshots/<name>.sqlite       regress snapshots
progress.txt
```

`.gitignore` gains `courses/*/pipeline/`. Nothing here is read by Python, and nothing of Python's is written.

### 4.3 The store (`core/store.ts`)

```ts
export class Store {
  constructor(file: string, table: string);                   // node:sqlite DatabaseSync, WAL, busy_timeout 10 s
  get(key: string, stamp: string): Buffer | undefined;        // the value only if its stamp matches
  put(key: string, stamp: string, value: Uint8Array): void;   // INSERT OR REPLACE
  touch(keys: string[]): void;                                 // mark used (for pruning)
  prune(olderThanDays = 30): number;                           // rows not used since; never a whole-table wipe
}
// CREATE TABLE <t>(key TEXT PRIMARY KEY, stamp TEXT NOT NULL, value BLOB NOT NULL, used INTEGER NOT NULL)
```

- **A stamp is per record.** Two checkouts or sessions with different code don't empty each other's caches; they
  replace single records. This fixes `store.py:93-96`'s hazard.
- **Values** are bytes. Callers encode: typed arrays raw, small objects as canonical JSON. `v8.serialize` is not used:
  its format follows Node's version, and a cache should survive an upgrade.
- **Writes.** Workers write content-addressed caches (MathJax, figures) directly. Keys are content hashes, so
  concurrent writers write the same bytes. The reports database is written by the main thread only.

### 4.4 Stamps (`core/stamp.ts`)

```ts
export function fileStamp(path: string): string;              // sha256 of the bytes, memoised by (path, mtime, size)
export function moduleStamp(entry: string): string;           // sha256 over the module and its static import graph
export function stamp(...parts: (string | number)[]): string; // sha256 of the joined parts
```

- **`moduleStamp`** follows `import … from "<relative>.ts|.js"` and `export … from` by regex (no TypeScript parser);
  each module is read once per process.
- **Which stamp keys what:**
  - the raw trace: `trace.ts` and its imports (`colour.ts`, `glyphkeys.ts`, `mupdf.ts`), with the PDF's bytes, the
    mupdf version and `TRACE_VERSION`;
  - the measures: `text/`, `measures/` and their imports;
  - MathJax results: `mjtune.js`, `shared/mathjax/*.json` and the MathJax version;
  - figures: `render/` and its imports.

### 4.5 Canonical JSON (`core/json.ts`)

```ts
export function canonical(value: unknown, opts?: { indent?: number; order?: (path: string[]) => string[] | undefined }): string;
export function writeIfChanged(path: string, text: string): boolean;   // temp file + rename; false when equal
```

- **Keys** are sorted by code point, unless `order` gives a path's key order (the index file's).
- **Numbers** are printed as JavaScript prints them; no float noise reaches them, because writers round first.
- **`-0`** is written `0`.

Exported questions use `canonical(value)` with no indent, as the site expects. Python's site files used `", "`
separators, so stage 4 rewrites every site file once: accepted.

### 4.6 Errors (`core/errors.ts`)

```ts
export const Code = { TIMEOUT: "timeout", THROWN: "thrown", REPLAY_DRIFT: "replay-drift", NO_INDEX: "no-index",
  PART_TREE: "part-tree", STALE_RAW: "stale-raw", MATHJAX: "mathjax" } as const;
export class PipelineError extends Error { constructor(code: string, message: string, details?: unknown) }
```

A question's error becomes its failure `{code: "thrown", message, at: node}` in every report its stages would have
written. The run carries on and exits 1.

### 4.7 The reports database (`run/reports.ts`)

`courses/<course>/pipeline/reports.sqlite`:

```sql
CREATE TABLE run(id INTEGER PRIMARY KEY, started TEXT, ended TEXT, args TEXT, code TEXT, done INTEGER, total INTEGER);
CREATE TABLE report(qid TEXT, stage TEXT, ok INTEGER, failures TEXT, counts TEXT, digest TEXT, run INTEGER,
                    PRIMARY KEY(qid, stage));                   -- failures, counts: JSON
CREATE TABLE time(qid TEXT, node TEXT, ms REAL, run INTEGER, PRIMARY KEY(qid, node));
CREATE TABLE doc_time(source TEXT, node TEXT, ms REAL, run INTEGER, PRIMARY KEY(source, node));
CREATE TABLE compare(qid TEXT PRIMARY KEY, body TEXT, digest TEXT, checker TEXT, run INTEGER);   -- the comparison's report
CREATE TABLE todo(qid TEXT PRIMARY KEY, body TEXT, run INTEGER);                                   -- the review list entry
CREATE INDEX report_failed ON report(ok, stage);
```

- **Failures only.** `report.failures` is `[{code, side?, piece?, at?, ids?, message}]`, and `counts` holds the
  numbers a check measures (formulas, looked, objects…). Failures carry a cause code, so `convert.cause()`'s regex
  scrub of prose goes.
- **The digest** is the exported question's content hash (export JSON plus figure files' hashes), computed once in the
  worker. A compare report is current when its `digest` and `checker` (the comparison's code stamp) match.
- **The review list** (`todo`) is computed per question in the worker, from that question's reports, in the shape
  `review.html` reads today (section 2). It is written with them. `/api/questions/<course>` serves the rows, so there
  is no `questions.json` and no serial tail.
- **Verdicts and what they judged.** Today a verdict (`review.json`: `{status, note, when}` per `<id>:<side>`, 622 of
  them) does not record what it judged. The rewrite changes most sides a little, so an "ok" given to Python's output
  would silently stand for a side that has since changed. So each side gets a **side digest**:
  - **What it covers:** sha256 of the side's visible content, frame by frame: each object's kind, its text (run
    strings and LaTeX), its box rounded to 1 pt, its figure file's digest and its slot kind. Sub-point noise does not
    change it; a moved line, a changed word, a re-set size or a new figure file does.
  - **New verdicts** are stored with the digest of the side they judged (`{status, note, when, digest}`).
  - **Old verdicts** have no digest. `regress import py-final` computes each side's digest from Python's export with
    the same function and keeps it in the snapshot.
  - **The review list** compares a verdict's digest (its own, or Python's for an old one) with the side's current
    digest. Equal: the verdict holds. Different: the side shows "changed since your verdict" and sorts first, with the
    verdict kept for reference.

  So the user re-checks only sides whose visible content changed, and none is cleared by an outdated "ok".

### 4.8 Accepted differences (`pipeline/accepted.json`)

```json
[{"id": "ink-boxes", "stage": "page", "match": {"path": "glyphs.bb", "where": "placed by ink"},
  "reason": "Glyphs placed by their ink outside the two old cases (stage1-pdf.md 5.5)", "accepted": "2026-11-02", "count": 312}]
```

`regress diff` and the stage diff tools hide differences matched by an accepted class, and print each class's count.
A class whose count grows by more than 10% is shown again.

## 5. The run

### 5.1 The CLI (`run/cli.ts`)

```
node pipeline/run/cli.ts <command> [--course C | --all-courses] [selection] [options]
  trace         trace PDFs into the raw cache (all of the course's, or named sources)
  index         stage1-index.md
  convert       the per-question stages (build, export, checks); --stages to choose
  compare       the comparison (stage 2): the questions whose export digest or checker stamp changed (--force: all;
                --sample: every tenth exported question)
  census        convert with rule counting on; writes the census report
  explain       tools/explain.ts
  regress       tools/regress.ts
  serve         tools/serve.ts
  export-site   stage 4
selection: ids… | --sample | --testset | --failed [stage] | --all (default)
options:   --workers N   --limit S (per question; default 60)   --stages a,b   --verbose   --json
```

- **`--sample`** is every tenth distinct id plus the costliest tenth by the last run's times. It is for a first quick
  check; a full run is the real check (plan, section 15).
- **`--failed`** is a query: the questions with a failing report (of that stage, if named), and those never run.
- `npm` scripts: `pipeline` → `node pipeline/run/cli.ts`.
- **One course a call** for a heavy run (measured in task 5.8): one call over the nine courses, a `convert` and then a
  `compare` with nine pages and workers sized at 1,200 MB, ran the machine out of memory twice, since a worker keeps
  every course's data it has seen and WebAssembly memory never shrinks. A run over several courses is a chain of
  calls, a course each.

### 5.2 The pool (`run/pool.ts`, `run/worker.ts`)

```ts
export interface Task { kind: "trace" | "index" | "question" | "compare"; course: string; key: string;   // source, paper or id
  stages?: string[]; docs: string[] /* sources it reads */; cost: number /* expected ms */ }
export interface Result { key: string; ok: boolean; reports?: Report[]; times: [string, number][];
  files?: { path: string; bytes: Uint8Array }[]; todo?: unknown; digest?: string; error?: Failure }
export class Pool {
  constructor(opts: { workers?: number; perWorkerMB?: number });
  run(tasks: Task[], onResult: (r: Result) => void): Promise<void>;
  close(): Promise<void>;
}
```

- **Size.** The default is `min(availableParallelism() − 2, floor(freemem() / perWorkerMB))`, at least 1.
  - `perWorkerMB` is 500 MB. Task 4.3 measured tracing every course with `--all-courses`: 476 PDFs in 25 s with 13
    workers, the most a worker held 157 MB (V8 heap and MuPDF's memory), the process's peak 2.4 GB (about 185 MB a
    worker). The rest is for a worker's documents (the LRU below) and MathJax (about 230 MB): measured again in task
    4.7, when workers hold both;
  - `--workers` overrides it;
  - the comparison's pool reserves `PAGE_MB` (550) for each Chromium page as it draws (three browsers of two pages,
    each window sized to its column: 3.2 GB on Higher GC, the heaviest figures) and takes what free memory is left at
    `COMPARE_MB` (600) a worker, at most `COMPARE_MAX` (6; `run/cli.ts`); a compare worker held 400 MB on N5 D&M. A
    run of a few questions opens no more browsers than they fill;
  - the main thread prints the size and the reason ("12 workers: 14 cores, 7.1 GB free").
- **Workers are persistent.** Each loads mupdf at start and MathJax on its first formula (stage 3). Each keeps:
  - an LRU of documents (raw traces, `DocModel`s and open mupdf documents) bounded by bytes, default 400 MB a
    worker: a count would be wrong, since Higher 2023 P alone outweighs twenty ordinary papers;
  - the course data of every course it has seen.
- **Replacement.** WebAssembly memory never shrinks, so a worker is replaced after 200 tasks (`--recycle N`). The old
  worker finishes its task first.
  - MuPDF's WebAssembly memory can be read from inside a worker (task 4.3): `worker.ts` sets
    `globalThis.$libmupdf_wasm_Module` before anything imports mupdf, and mupdf.js puts `HEAPU8` on it. Each result
    carries the worker's V8 heap and that memory, and a worker is replaced after its task when they pass
    1.5 × `perWorkerMB`.
  - Handlers import their modules lazily, so the module object is set first; tests bring their own worker with
    `serveTasks(handlers)`.
- **Results** come back by `postMessage` with the files' `ArrayBuffer`s in the transfer list, so they are not copied.
  The main thread writes files (`export/q/…`) and the database.
- **One course or all.** A task names its course. With `--all-courses` the tasks of every course share one pool, and
  memory is bounded by the pool, not the courses.

### 5.3 The scheduler (`run/scheduler.ts`)

- **Expected cost per task.**
  - **Questions:** the last run's own time (`time` rows, document loading excluded), plus 30 ms for each document the
    worker would load.
  - **Never run:** the question's pages × 50 ms.
  - **Traces:** pages × 25 ms.
  - **Index:** pages × 5 ms.
- **Order.** Tasks are sorted by cost descending, ties by key.
- **Picking.** When a worker frees, it takes the first task among the next 16 by cost whose documents it holds most of
  (affinity), else the next by cost. A paper's questions mostly stay together, and no paper holds up the end.
- **Determinism:** nothing in a result depends on which worker ran it. Results are written as they arrive, then the
  database is ordered by its keys; files have one writer per path.

### 5.4 The watchdog (`run/watchdog.ts`)

- **Limits per kind:** question 60 s (`--limit`), compare 60 s, trace 300 s per PDF, index 120 s per paper.
- **Progress messages.** Workers post `{start: key, node}` at each context node, so a timeout names where it stood.
- **On overrun:**
  - `worker.terminate()`, which stops even a tight loop;
  - the task is recorded as `{code: "timeout", message: "over 60 s in <node>"}` in every report it owed;
  - a new worker replaces the old;
  - the run continues and exits 1.

  This replaces three `SIGALRM` mechanisms and fixes `--limit` not reaching workers (plan section 12, bug 3).

### 5.5 The question context (`run/context.ts`)

```ts
export class QuestionContext {
  constructor(course: Course, id: QuestionId, env: WorkerEnv);
  node<T>(name: string, make: () => T): T;     // memoised; times its own work (children's time subtracted)
  // the nodes, each defined by its stage's design:
  doc(source: SourceName): DocModel;           // "doc:<source>", charged to doc_time, not to the question
  spec(): QuestionSpec;                        // index/spec.ts
  claims(): ClaimsByPage;  sections(): SectionsIR;  formulas(): FormulaIR[];
  frames(): FramesIR;  reset(): FramesIR;  files(): FigureFiles;  exported(): Exported;
  checks(): Report[];  compare(): Report;
}
```

- **Immutability.** A node never mutates another's result: assembly and re-setting return new objects. A
  development flag (`PIPELINE_FREEZE=1`) deep-freezes each node's result to catch a mutation.
- **Document loading** is charged to the document (`doc_time`), so heavy-question lists show questions, not first
  questions (plan section 12, bug 4).
- **Stages** are functions of the context: `checks.coverage(ctx)` reads `ctx.claims()`, and so on. A stage list picks
  which run; the context computes what they need, once.

### 5.6 Progress (`run/progress.ts`)

- **While running:** one line, redrawn at most once a second on a TTY, else every 10 s ("convert higher-physics
  812/1406 · 12 workers · 3 failed · 41 s"); the same line in `progress.txt`.
- **Failures** print as they arrive: id, stage, code, message. Passes print only with `--verbose`.
- **At the end:**
  - counts per stage;
  - failures by code;
  - the slowest ten questions by own time;
  - the documents slowest to load;
  - the exit code.

## 6. The tools

### 6.1 regress (`tools/regress.ts`)

```
regress save NAME [selection]                 snapshot the current results of the selection
regress import py-final                       Python's last run as a snapshot (stage 0's oracle)
regress diff NAME [OTHER] [selection] [--tol 0.01] [--json] [--paths]   OTHER defaults to the current results
regress list
```

**A snapshot** is `snapshots/<name>.sqlite` with, per question:
- the report rows (compare included);
- the exported question and its work file;
- the figure files' sha256 and a visual digest: the figure drawn by mupdf at 18 dpi to a 1-bit thumbnail, compared by
  differing pixels (more than 0.5% differ);
- the review list entry;
- own times per node.

**Import of Python's run** (stage 0's oracle) maps:
- `py-final/<id>.json` to a snapshot row: the stage reports with their failures turned into codes by
  `convert.cause()`'s rules, ported once; the question; the figure digests;
- `py-final-compare/<id>.json` to the compare row.

Python's export has working keys inline. The import splits them into the work file, so files compare like for like:
every key starting `_` (`_at`, `_src`, `_ph`, `_reset`, `_space`, `_space_style`, `_fill`, `_check`, `_far`, …) and
`from`, under the object's id, or its path where the question repeats the id (AH Mathematics' originals) or the object
has none (runs, parts). Stage 2's work file settles the final addressing; the import follows it then.

**As built in stage 1** (`tools/regress.ts`): `import [py-final]`, `save NAME --pages --measures [--sources …]` (a
page's glyphs, drawings and pictures a row each; a document's measures), `diff NAME [OTHER]` (OTHER omitted: the
current results of what NAME holds, pages and measures until stage 2), `list`; `--course C` or `--all-courses`. Items
are canonical JSON, zstd, by kind and key. Failures keep their text and gain `code` (`cause()`, which gives Python's
output on all 526 distinct reasons of its runs). Paragraph diffs, figure digests and the review list come with stage
2's reports.

**Diff:**
- **Numbers** are equal within `--tol` (0.01 by default), integers and floats alike. Text, LaTeX and check verdicts
  are always shown.
- **Paragraph text** is diffed paragraph by paragraph, changes of spaces alone counted apart (as today).
- **Per question:**
  - each check it now passes or fails;
  - each report's first 6 differing paths;
  - figure changes by visual digest;
  - own time over 2× and over 5 s more.
- **Totals:** a tally per check and per accepted class.
- **Exit 1** when anything not accepted differs.

**Sweep goes.** A full run of every course replaces it (plan, section 15).

### 6.2 explain (`tools/explain.ts`)

```
explain ID                                    the question: pieces, regions, sections' text with ⟦LaTeX⟧, slots
explain ID formulas [--match S]               each formula: reading tree, LaTeX, settings, style, verdicts, glyphs
explain ID glyphs [--in p3:x0,y0,x1,y1 | --of f2|o14]   each glyph: character, family, size, sy, box, owner
explain ID claims [--piece K]                 every item of the regions by owner and reason; unclaimed ones listed
explain ID rows [--piece K]                   rows, lines, levels and chunks
explain ID reset                              each text: printed width, re-set width, room, decision
explain ID why <selector>                     the rule decisions that touched the selection, with measurements
explain ID diff NAME                          this question against a snapshot
explain SOURCE page N [--svg out.svg]         a page: items coloured by owner or kind, with ids
explain index PAPER                           a paper's index: questions, parts, rule hits (stage1-index.md)
  --json  --svg FILE  --watch (re-run when pipeline/ or the course's data changes)
```

- **Built on the run's own context.** `explain` builds a `QuestionContext` in-process, with no pool and the same
  caches, so it never disagrees with a run.
- **Course data on demand.** In-process, `explain` needs the course's names table: it builds any document's missing
  vote summary from its raw trace once (about 0.1 s a document), and the store keeps it for the next call.
- **From a REPL:** `const q = await inspect("ah-mathematics", "modern_2024_p2_q14")` gives the context with helpers:
  - `q.formulas()`;
  - `q.page(3).glyphs.in(box)`;
  - `q.owner("g:3:1452")`;
  - `q.why(sel)`.
- **Selectors:**
  - `g:<page>:<id>` for a glyph;
  - `d:<page>:<id>` for a drawing;
  - `f<k>` for a formula;
  - `o<k>` for an object;
  - `p<page>:x0,y0,x1,y1` for an area.

### 6.3 Rule tracing and the census (`core/trace.ts`)

```ts
export function trace(rule: string, subjects: readonly (string | number)[], measured?: Record<string, number>, verdict?: boolean): void;
export function tracing<T>(fn: () => T, opts: { census?: boolean; select?: (s: string) => boolean }): { value: T; events: Event[] };
```

- **Off by default.** `TRACING` is a live binding; call sites read `if (TRACING) trace(…)`, so nothing is built while
  it is off (`trace` tests it too). `tracing(fn)` turns it on for `fn` and restores it, nested runs included.
- **Subjects** are strings a selection can test: a glyph is `glyphSubject(page, k)`, `"<source>/<page>/g<k>"`.
- **`explain why`** turns it on for one question and keeps the events touching the selection.
- **The census** (`cli census`) runs the selection with counting on. Each rule counts the questions and subjects it
  changed. It writes `pipeline/census.json`, and lists rules firing for three questions or fewer: candidates for a
  general mechanism or a hand fix (plan, section 4.12).
- **Naming.** Every rule that decides something calls `trace` with a stable id (`"rows.primes"`, `"tables.narrow"`):
  part of each stage's implementation checklist. Stage 1 names `rows.on-letters`, `rows.primes`, `lines.script`,
  `lines.between-bases`, `lines.raised-point`, `lines.loose-bracket`, `lines.loose-operator`, and the chunk cuts
  `chunks.gap`, `chunks.tab`, `chunks.label`, `chunks.option`, `chunks.option-start`, `chunks.rule`, `chunks.stroke`
  (and `chunks.operator`, an operator binding a gap).

### 6.4 The development server (`tools/serve.ts`, stage 2)

`node pipeline/run/cli.ts serve [--port 8770]`, localhost only. It replaces `tools/serve.py` for the review page.

**Serves:**
- `site/`, `tools/devsite/` and `courses/` (realpath-guarded under the repository);
- `/courses/<c>/review/site/q/<id>.json` from the new `export/q/<id>.json`, so `review.html`'s paths change in one
  place.

**APIs:**
- `GET /api/courses` lists every course with a review list.
- `GET /api/questions/<course>` returns the review list from `todo` rows, the shape of `questions.json` today.
- `GET /api/report/<course>/<id>` returns the compare report.
- `GET /api/original/<course>/<id>/<side>` returns the question's original: its regions replayed whole (`replay`, all
  ops) at scale 2, as PNG. It replaces `review.question_png`'s crop of a page render.
- `POST /api/review/<course>` writes verdicts to `courses/<course>/review.json`:
  - under a lock;
  - only with a JSON content type;
  - with the side's current digest added to the verdict (4.7);
  - written whole (temp file and rename).

  `review.json` is live: the server is its only writer (memory: never stash or reset it).

**`review.html`'s changes** (task 4.9): the question list from `/api/questions`, compare reports from `/api/report`,
and the "changed since your verdict" state (a reason like the others, sorted first). The page keeps its marks,
filters and verdicts.

## 7. Tests (`pipeline/test/run/`, `pipeline/test/core/`)

| Test | What it asserts |
|---|---|
| `course.test.ts` | Sources, papers and ids of N5 Physics against today's lists; series lookup by year and folder; `kept()` from `identical.json`. |
| `store.test.ts` | Per-record stamps: a stale record is missed, not wiped; prune by age; two writers on one key. |
| `stamp.test.ts` | A module's stamp changes when an imported module changes, not when an unrelated one does. |
| `json.test.ts` | Canonical output for numbers (−0, 1e-7, 0.1 + 0.2 rounded first), key orders, and `writeIfChanged`. |
| `pool.test.ts` | A pool of 2 runs 20 synthetic tasks; a task in a tight loop is terminated at its limit, reported, its worker replaced, the rest done. |
| `determinism.test.ts` | (slow, opt-in) The test set converted with 1 and with 4 workers: export and reports byte-identical. |
| `reports.test.ts` | Writing a paper's results in one transaction; `--failed` and failures-by-code queries; the review list's shape. |

## 8. Validation

- **Paths:** `regress import py-final` round-trips. Every Python snapshot imports, and a diff of the import against
  itself is empty.
- **Stage 1 exit:**
  - the pool runs `trace` and `index` for every course, one course and `--all-courses`;
  - peak memory is recorded (`/proc/self/status` VmHWM of the process) and stays under 8 GB with the default size.
- **Stage 2 exit:**
  - the determinism test passes;
  - a timeout in a deliberately slow question is recorded and the run completes;
  - the review page works on the new reports for one course, end to end (verdicts written).

## 9. Tasks

| # | Task | Files | Stage | Depends | Check |
|---|---|---|---|---|---|
| 4.1 | Course, JSON, errors, stamps | `core/course.ts`, `json.ts`, `errors.ts`, `stamp.ts` | 1 | — | tests. |
| 4.2 | The store | `core/store.ts` | 1 | 4.1 | test. |
| 4.3 | Pool, worker, scheduler, watchdog; the CLI with `trace` (`index` comes with task 3.8) | `run/pool.ts`, `worker.ts`, `scheduler.ts`, `watchdog.ts`, `cli.ts`, `progress.ts` (its line and summary; the rest in 4.7) | 1 | 1.4, 4.2 | `pool.test.ts`; every course traced with `--all-courses`; `perWorkerMB` measured and set. Done: 476 PDFs in 25 s, 2.4 GB peak. |
| 4.4 | Trace hooks | `core/trace.ts` | 1 | — | A rule traced in a test; off-cost under 1% on the rows test. Done (`trace.test.ts`: a prime joining its row, a label's cut, selection, census): rows, lines and chunks of the sampled pages with the calls in, off, against the same code without them: +0.65% and −3.8% in two runs, the noise. |
| 4.5 | regress import and diff (page, measures and index snapshots too) | `tools/regress.ts` | 1 | 4.2 | Python's snapshot imports for every course; a self-diff is empty. Done (`regress.test.ts`): all 16 courses' py-final import (4,902 questions, about 3 s a course), each self-diff is empty, and every question put back together from its question and work file is Python's file, canonically. A page and measures snapshot diffs empty against the current results. Index snapshots join with task 3.8. |
| 4.6 | explain skeleton: glyphs, rows, page `--svg`, index | `tools/explain.ts` | 1 | 2.5, 3.8 | Prints for a question of each course. Done: `explain --course C ID [glyphs\|rows]`, `SOURCE page N [--svg]`, `index PAPER`, on a written question of every course; the question from its spec (the committed index), its pieces' lines with script levels, chunks per line. |
| 4.7 | Question context, reports database, progress | `run/context.ts`, `reports.ts`, `progress.ts` | 2 | 4.3 | `reports.test.ts`; N5 D&M converted end to end with reports written. Done: `QuestionContext` (memoised nodes, own times, documents charged to `doc_time`, the failing node named; a worker's documents in a 400 MB LRU), `run/stages.ts` (the stage registry; `spec` the only stage so far, the structure's and assembly's add theirs), `reports.sqlite` with the whole schema, `convert` with `--sample`, `--testset`, `--failed [stage]`, `--stages`, `--limit`; progress with stage failures as they arrive, own-time and load-time slow lists, `progress.txt`. N5 D&M: 102 questions through `spec` in 1 s, reports and times written. |
| 4.8 | The review list in workers; side digests | `run/reports.ts` (`todo`), `tools/regress.ts` (Python's side digests) | 2 | 4.7, the checks | Shapes equal to Python's `questions.json` entries on N5 D&M (reasons may differ by design); every old verdict found "holds" or "changed", with the counts per course. Done (`run/review.ts`, `reviewrun.ts`, the `todo` table, Python's side digests in each py-final snapshot, `tools/verdicts.ts`): N5 D&M's 102 entries have Python's shape and its reasons on 201 of 204 sides (the other 3: the layout lines Python's comparison cleared; there is no comparison yet). Verdicts: N5 D&M 24, of which 2 hold and 22 changed; Higher GC 36, 8 hold and 28 changed; the other courses' are not converted yet. The changes are the structure's known classes (scheme line shapes, tables, texts split or joined, justified paragraphs kept justified where Python's re-setting made them ragged). The export's digest is written with its reports. |
| 4.9 | The development server and the review page's paths | `tools/serve.ts`, `tools/devsite/review.html` | 2 | 4.8 | The review page shows N5 D&M, opens originals, records a verdict with its digest, shows changed sides first. Done (`tools/serve.ts`, `node pipeline/run/cli.ts serve`, `serve.test.ts`; `review.html`): the page shows N5 D&M from the new export, opens its originals (each frame's regions rendered by MuPDF and stacked as Python's were), records a verdict with the side's digest, and lists questions with a side changed since its verdict first (an amber ring; "changed since your verdict" leads its reasons). For a course the new pipeline has not converted the server serves Python's files, and under `tools/serve.py` the page reads them as before. |
| 4.10 | explain full, census, determinism test | `tools/explain.ts`, `core/trace.ts`, `test/run/determinism.test.ts` | 2 | 4.7 | `explain why` on a traced rule; census over N5 D&M; determinism passes. Done (`explain ID claims | reset | why SELECTOR`, `cli census`, `test/slow/determinism.slow.ts` run by `npm run test:slow`; stage 2's rules traced: slots, tables, underlines, answer space, sections' breaks and justification, figures and labels, cells, merged parts, the fit's steps, the scheme's marks rules): `explain why g:8:182` on Higher GC 2015 Q4 names the cell the glyph went into and the letter spacing its text took (2.36 pt over its room); the census over N5 D&M counts 18 rules, one firing in three questions or fewer (a text's letter spacing, 2014 Q1); every eighth N5 D&M question converted with 1 and with 4 workers gives the same export files and reports. `explain ID formulas` comes with stage 3; `explain ID diff` is `objectsdiff`'s. |

## 10. Risks

- **Worker memory** is the unknown. Measured first (task 4.3), before any run takes every course. The pool's size
  falls with free memory.
- **SQLite contention.** One writer for reports; caches write content-addressed rows with a 10 s busy wait. If
  contention shows in timings, caches move behind the main thread as well.
- **The review page during the rewrite** works only for courses converted by the new pipeline. Python's review files
  stay for the others until stage 5.

## 11. Changes to the architecture

- `architecture.md` section 5's table is this part's 4.2, with `cache/measures.sqlite` holding vote summaries too.
- The plan's 4.11 named `review/reports.sqlite`. The location is `courses/<course>/pipeline/reports.sqlite`, apart
  from Python's folders until stage 5.

## Found while building

- **4.8, the review list.**
  - **A side's digest** takes a figure by its box, not its file's bytes: the two writers' files differ for the same
    drawing, and how a figure looks is the comparison's. A text's width counts only where a paragraph is justified
    (else it shows nothing), and each paragraph's alignment does; letter spacing does not (invisible by design).
  - **Whether a verdict holds** is worked out when asked (`tools/verdicts.ts`, the server's question list), not kept
    in the review list: `review.json` changes while the user reviews.
  - **A figure's far or long labels** go in the work file (the export leaves them out); the review list reads them
    there.
- **4.9, the server and the page.**
  - **Both pipelines' files.** The server serves a course's new export where it has one and Python's files
    otherwise (its question list, questions, compare reports), and the page falls back to Python's paths, so it
    works under either server until the cut-over.
  - **Slots drawn as printed:** the page draws a slot with its printed text (`_fill`), which the new export keeps in
    its work file; the server joins it in when it serves a question to the page.
  - **A page bug fixed:** OK and Wrong toggled against the verdict the side had when drawn, so a second press after a
    verdict sent the first's opposite; they read the verdict as it stands.

