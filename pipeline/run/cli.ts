// The pipeline's command line (docs/converter/run_and_tools.md, "The command line").
//   node pipeline/run/cli.ts trace [--course C]… | --all-courses [sources…] [--workers N] [--force] [--verbose]
//     trace PDFs into the raw cache: every source of the courses, or the named ones; --force traces cached ones again
//   node pipeline/run/cli.ts index [--course C]… | --all-courses [papers…] [--check] [--accept-parts] [--workers N]
//     each paper's index file (docs/converter/2_index.md, "The command"), written only when its bytes change; a paper
//     whose part trees or marked labels differ from the committed index's or the classification's is listed and not
//     written without --accept-parts (the labels key the classification); --check writes nothing and fails on any
//     change; a frozen paper is never indexed (docs/converter/2_index.md, "Frozen papers")
//   node pipeline/run/cli.ts convert [--course C]… | --all-courses [ids…] [--sample | --failed [stage]]
//                                    [--stages a,b] [--limit S] [--workers N] [--verbose]
//     the per-question stages (run/stages.ts), their reports into each course's pipeline/reports.sqlite; --failed: the
//     questions with a failing report (of that stage), those never run and those a stopped convert never reached;
//     --sample: every tenth question and the costliest tenth by the last run's times
//   node pipeline/run/cli.ts census [--course C]… | --all-courses [ids…] [--sample] [--stages a,b]
//     convert with every rule's decisions counted (core/trace.ts): each course's pipeline/census.json, and the rules
//     firing in FEW questions or fewer listed (candidates for a general mechanism or a hand fix)
//   node pipeline/run/cli.ts compare [--course C]… | --all-courses [ids…] [--sample] [--force] [--workers N]
//     the comparison (docs/converter/6_checks.md, "How it runs"): each exported question whose export or the
//     comparison's code changed since it was compared (--force: all, drawn again; --sample: those the last convert
//     --sample converted, else its choice) drawn by the
//     site's core in Chromium (its captures in the course's cache; one of the same export and work file drawn by the
//     same code, page, fonts and Chromium is not drawn again), each compared with its print in the workers as soon as it
//     is drawn; reports and review list entries into the reports database; a question not drawn or not compared is
//     told on its review entry and the run goes on
//   node pipeline/run/cli.ts serve [--port 8770]
//     the development server (tools/serve.ts): the review page and what it reads, verdicts into review.json
//   node pipeline/run/cli.ts export-site [--course C]… | --all-courses [--mixed]
//     the site's dataset (tools/export-site.ts): site/data/<course>/ from the development export, the index and the
//     classification, a course at a time; site/data/courses.json and manifest.json. A course a stopped convert left
//     unfinished is refused, and one whose questions more than one converter made, unless --mixed
// Exit 0 when every task succeeded (a check's findings are no failure), 1 when a task or a stage failed (threw, timed
// out), 2 for a usage error.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { allCourses, loadCourse } from "../core/course.ts";
import { Code, PipelineError } from "../core/errors.ts";
import { Pool } from "./pool.ts";
import { Progress } from "./progress.ts";
import type { Reports } from "./reports.ts";
import type { Task } from "./worker.ts";
import type { Work } from "../assemble/exported.ts";

const USAGE = `usage: node pipeline/run/cli.ts trace [--course C]… | --all-courses [sources…] [--workers N] [--force] [--verbose]
       node pipeline/run/cli.ts index [--course C]… | --all-courses [papers…] [--check] [--accept-parts] [--workers N] [--verbose]
       node pipeline/run/cli.ts convert [--course C]… | --all-courses [ids…] [--sample | --failed [stage]] [--stages a,b] [--limit S] [--workers N] [--verbose]
       node pipeline/run/cli.ts census [--course C]… | --all-courses [ids…] [--sample] [--stages a,b]
       node pipeline/run/cli.ts compare [--course C]… | --all-courses [ids…] [--sample] [--force] [--workers N]
       node pipeline/run/cli.ts serve [--port 8770]
       node pipeline/run/cli.ts export-site [--course C]… | --all-courses [--mixed]`;

const OPTIONS = {
  course: { type: "string", multiple: true },
  "all-courses": { type: "boolean" },
  workers: { type: "string" },
  force: { type: "boolean" },
  verbose: { type: "boolean" },
  check: { type: "boolean" },
  "accept-parts": { type: "boolean" },
  sample: { type: "boolean" },
  failed: { type: "boolean" },
  stages: { type: "string" },
  limit: { type: "string" },
  port: { type: "string" },
  census: { type: "boolean" },
  mixed: { type: "boolean" },
} as const;

type Values = ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>["values"];

class UsageError extends Error {}

function courses(values: Values): string[] {
  if (values["all-courses"]) return allCourses();
  if (!values.course?.length) throw new UsageError("name a course (--course C) or --all-courses");
  for (const c of values.course) loadCourse(c);
  return values.course;
}

/** the installed fonts a formula course's run compares against, there before it starts (core/fonts.ts: it stops with
 *  an error naming what is missing) */
async function fontsFor(ids: readonly string[]): Promise<void> {
  if (!ids.some((c) => loadCourse(c).config.formulas !== false)) return;
  (await import("../core/fonts.ts")).checkFonts();
}

/** a question's documents, as a task names them (its paper and its scheme) */
function docsOf(c: string, id: string): string[] {
  const course = loadCourse(c), paper = course.paperOf(id);
  return [`${c}/${course.sourceOf(paper, "paper")}`, `${c}/${course.sourceOf(paper, "ms")}`];
}

function workers(values: Values): number | undefined {
  if (values.workers === undefined) return undefined;
  const n = Number(values.workers);
  if (!Number.isInteger(n) || n < 1) throw new UsageError(`--workers takes a whole number, not ${values.workers}`);
  return n;
}

async function trace(values: Values, names: string[]): Promise<number> {
  const tasks: Task[] = [];
  const wanted = new Set(names);
  for (const c of courses(values)) {
    const course = loadCourse(c);
    for (const s of course.sources()) {
      if (wanted.size && !wanted.has(s)) continue;
      // (cost: the PDF's size stands in for its pages; the order is what matters)
      tasks.push({ kind: "trace", course: c, key: s, docs: [`${c}/${s}`], cost: fs.statSync(course.pdf(s)).size / 1e4,
        force: values.force });
    }
  }
  if (!tasks.length) throw new UsageError("no sources selected");
  const pool = new Pool({ workers: workers(values) });
  const progress = new Progress("trace", tasks.length, Math.min(pool.size, tasks.length), pool.reason, values.verbose);
  try {
    await pool.run(tasks, (r) => progress.result(r));
  } finally {
    await pool.close();
  }
  return progress.end({ "peak worker": `${Math.round(pool.peakWorkerMB)} MB` });
}

interface Indexed { text: string; changes: { q: string; was: string; now: string; against: string }[]; differs: string[]; problems: string[]; misread: boolean;
  facts: { part: number; q: number; type: string; marks: number; parts: { label: string; marks: number | null }[] }[] }

async function index(values: Values, names: string[]): Promise<number> {
  const { indexPath } = await import("../index/write.ts");
  const { layoutOf } = await import("../reader/layout.ts");
  const { writeIfChanged, canonical } = await import("../core/json.ts");
  const tasks: Task[] = [], wanted = new Set(names), frozen: string[] = [];
  for (const c of courses(values)) {
    const course = loadCourse(c);
    for (const paper of course.papers()) {
      if (wanted.size && !wanted.has(paper)) continue;
      const series = course.series(paper);
      if (series.frozen) {
        layoutOf(course, series.id, paper);   // (refuses a series that's ready too)
        frozen.push(`${c} ${paper}`);
        continue;
      }
      tasks.push({ kind: "index", course: c, key: paper, docs: [`${c}/${paper}_paper`, `${c}/${paper}_ms`], cost: fs.statSync(course.pdf(`${paper}_paper`)).size / 1e4 });
    }
  }
  if (wanted.size && frozen.length) {
    process.stderr.write(`frozen, so not indexed (docs/converter/2_index.md, "Frozen papers"): ${frozen.join(", ")}\n`);
    return 1;
  }
  if (frozen.length) process.stdout.write(`index: ${frozen.length} frozen papers left out\n`);
  if (!tasks.length) throw new UsageError("no papers selected");
  const pool = new Pool({ workers: workers(values) });
  const progress = new Progress("index", tasks.length, Math.min(pool.size, tasks.length), pool.reason, values.verbose);
  const shape = (f: Indexed["facts"][number]) => `${f.type} ${f.marks} ${f.parts.map((p) => `${p.label}:${p.marks}`).join(" ")}`;
  let written = 0, changed = 0, refused = 0, problems = 0, factsDiffer = 0;
  const report: string[] = [];
  try {
    await pool.run(tasks, (r) => {
      progress.result(r);
      if (!r.ok) return;
      const course = loadCourse(r.course), got = r.detail as Indexed, file = indexPath(course, r.key);
      problems += got.problems.length;
      for (const p of got.problems) report.push(`${r.course} ${r.key}: ${p}`);
      // the facts against the classification: its marks (its labels are the gate's), or the first write, a question's
      // facts written the first time it is indexed (a paper bound in later: Higher History's Paper 1)
      const classified = path.join(course.path.classification, `${r.key}_paper.json`);
      const was = fs.existsSync(classified) ? fs.readFileSync(classified, "utf8") : null, have: Indexed["facts"] = was === null ? [] : JSON.parse(was);
      for (const c of have) {
        const f = got.facts.find((x) => x.part === c.part && x.q === c.q);
        if (f && shape(f) !== shape(c) && f.parts.map((p) => p.label).join() === c.parts.map((p) => p.label).join()) { factsDiffer++; report.push(`${r.course} ${r.key} ${c.part}_${c.q}: facts ${shape(f)}, the classification ${shape(c)}`); }
      }
      const added = got.facts.filter((f) => !have.some((c) => c.part === f.part && c.q === f.q));
      if (added.length && !values.check && !got.problems.length) {
        const all = [...have, ...added].sort((a, b) => a.part - b.part || a.q - b.q);   // (the file's own layout kept: the
        writeIfChanged(classified, was === null ? canonical(all, { indent: 1 }) + "\n"     //  classifier's, tools/common.py save_json)
          : JSON.stringify(all, null, 1) + (was.endsWith("\n") ? "\n" : ""));
      }
      let now = "";
      try { now = fs.readFileSync(file, "utf8"); } catch { /* (none yet) */ }
      if (now !== got.text) {
        changed++;
        report.push(`${r.course} ${r.key}: changed`, ...got.differs.map((d) => `    ${d}`));
      }
      if (got.misread) { refused++; report.push(`${r.course} ${r.key}: not written, the paper isn't as its layout definition says`); return; }
      if (now === got.text) return;
      if (got.changes.length && !values["accept-parts"]) {
        refused++;
        report.push(`${r.course} ${r.key}: not written, ${got.changes.length} part trees or labels changed (--accept-parts after a look):`);
        for (const ch of got.changes) report.push(`    ${ch.q} (${ch.against}) ${ch.was || "none"} -> ${ch.now || "none"}`);
        return;
      }
      if (!values.check && writeIfChanged(file, got.text)) written++;
    });
  } finally {
    await pool.close();
  }
  for (const line of report) process.stdout.write(`${line}\n`);
  const end = progress.end({ changed, written, refused, problems, "facts differing": factsDiffer });
  return end || (values.check && changed) || refused ? 1 : 0;
}

/** every tenth question, and the costliest tenth by the last run's own times */
function sample(ids: readonly string[], costs: ReadonlyMap<string, number>): string[] {
  const pick = new Set(ids.filter((_, i) => i % 10 === 0));
  for (const id of [...ids].filter((x) => costs.has(x)).sort((a, b) => costs.get(b)! - costs.get(a)!).slice(0, Math.ceil(ids.length / 10))) pick.add(id);
  return ids.filter((id) => pick.has(id));
}

/** the questions a convert takes (named, --failed, --sample or every one), as tasks, and each course's
 *  reports open */
async function questionTasks(values: Values, names: readonly string[], stages: string[], failedStage: string | undefined): Promise<{ tasks: Task[]; dbs: Map<string, Reports> }> {
  const { Reports } = await import("./reports.ts");
  const { clearTemporary, removeQuestion } = await import("./files.ts");
  const tasks: Task[] = [], dbs = new Map<string, Reports>(), wanted = new Set(names), found = new Set<string>();
  const indexed = (course: ReturnType<typeof loadCourse>, id: string) => {
    const m = /_p(\d+)_q(\d+)$/.exec(id)!, part = Number(m[1]), q = Number(m[2]);
    return (course.indexQuestions(course.paperOf(id)) as unknown as { part: number; q: number; regions: unknown[]; scheme?: { regions: unknown[] } | null }[]).find((x) => x.part === part && x.q === q);
  };
  for (const c of courses(values)) {
    const course = loadCourse(c), db = new Reports(course.path.reports), all = course.ids(), costs = db.costs();
    const tmp = clearTemporary(course.path.export), gone = db.retire(all);
    if (tmp) process.stderr.write(`convert: ${c}: ${tmp} temporary files a stopped run left in the export removed\n`);
    for (const id of gone) removeQuestion(course.path.export, id);
    if (gone.length) process.stderr.write(`convert: ${c}: ${gone.length} questions no longer in the course (left out, merged or gone from the index), their reports and exports removed: ${gone.join(" ")}\n`);
    let ids = all;
    if (wanted.size) ids = all.filter((id) => wanted.has(id));
    else if (values.failed) { const ran = db.ran(), failed = new Set(db.failed(failedStage)), pending = db.pending(); ids = all.filter((id) => failed.has(id) || !ran.has(id) || pending.has(id)); }
    else if (values.sample) ids = sample(all, costs);
    if (!ids.length) { db.close(); continue; }
    dbs.set(c, db);
    for (const id of ids) {
      found.add(id);
      const docs = docsOf(c, id), own = costs.get(id), e = own === undefined ? indexed(course, id) : null;   // (a new question's cost from
      const cost = own !== undefined ? own + 30 * docs.length : 50 * ((e?.regions.length ?? 1) + (e?.scheme?.regions.length ?? 1));   // the index
                                                    // file, the order alone: never its spec, which on one thread pays for
                                                    // every document's measures before a new course's run starts)
      tasks.push({ kind: "question", course: c, key: id, docs, cost, stages, ...(values.census ? { census: true } : {}) });
    }
  }
  for (const id of wanted) if (!found.has(id)) { for (const db of dbs.values()) db.close(); throw new UsageError(`no question ${id} in ${[...courses(values)].join(", ")}`); }
  return { tasks, dbs };
}

/** each formula document's equation style, once, before its questions: they find it in the course's cache (a style
 *  that fails is measured there) */
async function equationStyles(pool: Pool, tasks: readonly Task[]): Promise<void> {
  const styles = new Map<string, Task>();
  for (const t of tasks) {
    if (loadCourse(t.course).config.formulas !== false)
      for (const d of t.docs) if (!styles.has(d)) styles.set(d, { kind: "style", course: t.course, key: t.key, docs: [d], cost: 1 });
  }
  if (!styles.size) return;
  const t0 = performance.now(), failed: string[] = [];
  await pool.run([...styles.values()], (r) => { if (!r.ok) failed.push(`${r.course}/${r.key} (${r.error?.message})`); });
  process.stderr.write(`convert: ${styles.size} documents' equation styles in ${((performance.now() - t0) / 1000).toFixed(0)} s${failed.length ? `; failed: ${failed.join(", ")}` : ""}\n`);
}

type Census = Map<string, Map<string, { questions: string[]; events: number; subjects: number }>>;   // course -> rule -> its tally

/** the census by course: census.json, and the rules firing in FEW questions or fewer listed (hand fixes in disguise) */
async function writeCensus(census: Census): Promise<void> {
  const { writeIfChanged } = await import("../core/json.ts");
  for (const [c, m] of census) {
    const rows = [...m].map(([rule, x]) => ({ rule, questions: x.questions.length, events: x.events, subjects: x.subjects, ...(x.questions.length <= FEW ? { which: x.questions.sort() } : {}) }))
      .sort((a, b) => a.questions - b.questions || (a.rule < b.rule ? -1 : 1));
    writeIfChanged(path.join(loadCourse(c).path.pipeline, "census.json"), JSON.stringify(rows, null, 1) + "\n");
    process.stdout.write(`census ${c}: ${rows.length} rules; firing in ${FEW} questions or fewer: ${rows.filter((r) => r.questions <= FEW).map((r) => `${r.rule} (${r.which!.join(", ")})`).join("; ") || "none"}\n`);
  }
}

async function convert(values: Values, names: string[]): Promise<number> {
  const { STAGES, STAGE_ORDER } = await import("./stages.ts");
  const { writeQuestion } = await import("./files.ts");
  type Done = { reports: import("./stages.ts").Report[]; times: [string, number][]; docTimes: [string, number][]; files: { path: string; text?: string; bytes?: Uint8Array }[];
    digest: string | null; todo: unknown; census?: [string, number, number][] };
  const failedStage = values.failed && names[0] && names[0] in STAGES ? names.shift() : undefined;
  const stages = values.stages ? values.stages.split(",") : [...STAGE_ORDER];
  for (const s of stages) if (!(s in STAGES)) throw new UsageError(`no stage ${s} (the stages: ${Object.keys(STAGES).join(", ")})`);
  if (names.length && (values.failed || values.sample)) throw new UsageError("name questions or choose them (--failed, --sample), not both");
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  if (limit !== undefined && !(limit > 0)) throw new UsageError(`--limit takes seconds, not ${values.limit}`);
  const { tasks, dbs } = await questionTasks(values, names, stages, failedStage);
  if (!tasks.length) { process.stderr.write("convert: nothing to do\n"); return 0; }
  const pool = new Pool({ workers: workers(values), ...(limit ? { limits: { question: limit } } : {}) });
  await equationStyles(pool, tasks);
  const progress = new Progress("convert", tasks.length, Math.min(pool.size, tasks.length), pool.reason, values.verbose,
    [...dbs.keys()].map((c) => path.join(loadCourse(c).path.pipeline, "progress.txt")));
  const runs = new Map<string, { run: number; done: number }>(), args = process.argv.slice(2).join(" "), census: Census = new Map();
  for (const [c, db] of dbs) { const mine = tasks.filter((t) => t.course === c).map((t) => t.key); runs.set(c, { run: db.begin(args, mine.length, mine), done: 0 }); }
  let code = 1;
  try {
    await pool.run(tasks, (r) => {
      progress.result(r);
      const db = dbs.get(r.course)!, at = runs.get(r.course)!;
      at.done++;
      if (!r.ok) {                      // (a timeout, a dead worker: every stage it owed fails with it, and its review entry says so)
        db.write(at.run, r.key, stages.map((stage) => ({ stage, ok: false, counts: {}, failures: [r.error!] })));
        db.failedTodo(at.run, r.key, `conversion failed: ${r.error!.message}`);
        return;
      }
      const d = r.detail as Done;
      writeQuestion(loadCourse(r.course).path.export, r.key, d.files);
      db.write(at.run, r.key, d.reports, d.times, d.digest);
      if (d.census) {                                 // (each rule: the questions it decided something in, its events, subjects)
        const m = census.get(r.course) ?? census.set(r.course, new Map()).get(r.course)!;
        for (const [rule, events, subjects] of d.census) { const c = m.get(rule) ?? { questions: [] as string[], events: 0, subjects: 0 }; c.questions.push(r.key); c.events += events; c.subjects += subjects; m.set(rule, c); }
      }
      if (d.todo) db.todo(at.run, r.key, d.todo);
      db.docs(at.run, d.docTimes);
      progress.reports(r, d.reports);
      progress.own(r, d.times.reduce((n, [, ms]) => n + ms, 0));
      for (const [source, ms] of d.docTimes) progress.loaded(r.course, source, ms);
    });
    code = progress.end({ "peak worker": `${Math.round(pool.peakWorkerMB)} MB` });
  } finally {
    await pool.close();
    for (const [c, db] of dbs) { const at = runs.get(c)!; db.end(at.run, code, at.done); db.close(); }
  }
  await writeCensus(census);
  return code;
}

const FEW = 3;                      // questions: a rule firing in this few is listed (the census)
async function censusCommand(values: Values, names: string[]): Promise<number> {
  return convert({ ...values, census: true }, names);
}

/** a question of the export as the comparison's page draws it: its slots with their printed text (the work file's) */
function forDrawing(dir: string, id: string): unknown {
  const q = JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), "utf8")), work = JSON.parse(fs.readFileSync(path.join(dir, `${id}.work.json`), "utf8")) as Work;
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (o.t === "slot" && typeof o.id === "string" && work.objects[o.id]?.fill) o._fill = work.objects[o.id]!.fill;
    Object.values(o).forEach(walk);
  };
  walk(q);
  return q;
}

const COMPARE_MB = 600, PAGE_MB = 550, COMPARE_MAX = 6;   // a compare worker's memory (400 MB measured on N5 D&M, recycled
                                    // past 1.5 times this), a page's as it draws (three browsers of two pages: 3.2 GB on
                                    // Higher GC, its figures the heaviest); the pool is what the free memory holds once the
                                    // pages are reserved, at most COMPARE_MAX (nine courses in one call at 1,200 MB a worker
                                    // and 9 pages ran the machine out of memory)
/** a course's questions to compare: its export folder and captures, the ids, each one's export digest and its key (its
 *  export and its work file: the selections it replays) */
interface Stale { c: string; course: ReturnType<typeof loadCourse>; dir: string; captures: string; ids: string[]; digests: Map<string, string | null>; keys: Map<string, string> }

/** each course's questions stale for the comparison (their export, work file or the checker changed since they were
 *  compared; --force: all; --sample: those the last convert --sample converted), its reports open; the named ones found */
async function staleQuestions(values: Values, names: readonly string[], stampNow: string): Promise<{ todo: Stale[]; dbs: Map<string, Reports>; found: Set<string> }> {
  const { Reports, compareKey } = await import("./reports.ts");
  const todo: Stale[] = [], dbs = new Map<string, Reports>(), found = new Set<string>();
  for (const c of courses(values)) {
    const course = loadCourse(c), db = new Reports(course.path.reports), dir = path.join(course.path.export, "q"), { export: digests, compared } = db.digests();
    const exported = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".work.json")).map((f) => f.slice(0, -5)).sort() : [];
    for (const id of exported) if (names.includes(id)) found.add(id);
    const sampled = values.sample ? db.sampled()?.filter((id) => exported.includes(id)) ?? sample(exported, db.costs()) : null;
    const keys = new Map((names.length ? exported.filter((id) => names.includes(id)) : sampled ?? exported)
      .map((id) => [id, compareKey(digests.get(id) ?? null, path.join(dir, `${id}.work.json`))]));   // (its export and its work file: the
    const ids = [...keys.keys()].filter((id) => values.force || compared.get(id)?.digest !== keys.get(id) || compared.get(id)?.checker !== stampNow);   //  selections it replays)
    if (!ids.length) { db.close(); continue; }
    dbs.set(c, db);
    const captures = course.path.captures;
    fs.mkdirSync(captures, { recursive: true });
    todo.push({ c, course, dir, captures, ids, digests, keys });
  }
  return { todo, dbs, found };
}

async function compare(values: Values, names: string[]): Promise<number> {
  const { Pieces, BROWSERS, PAGES, drawer } = await import("../compare/browser.ts");
  const { checker } = await import("../compare/report.ts");
  const { Feed } = await import("./pool.ts");
  const { writeIfChanged } = await import("../core/json.ts");
  const pieces = await Pieces.open(), stampNow = checker(pieces.version()), drawStamp = drawer(pieces.version()), t0 = performance.now();
  const { todo, dbs, found } = await staleQuestions(values, names, stampNow);
  const unknown = names.filter((id) => !found.has(id));
  if (unknown.length) { await pieces.close(); for (const db of dbs.values()) db.close(); throw new UsageError(`no exported question ${unknown.join(", ")}`); }
  if (!todo.length) { await pieces.close(); process.stderr.write("compare: nothing stale\n"); return 0; }
  const total = todo.reduce((n, t) => n + t.ids.length, 0), runs = new Map<string, number>(), failed: string[] = [], bad = new Map<string, number>();
  for (const t of todo) runs.set(t.c, dbs.get(t.c)!.begin(process.argv.slice(2).join(" "), t.ids.length));
  const keyOf = new Map(todo.flatMap((t) => t.ids.map((id) => [`${t.c}/${id}`, t.keys.get(id)!] as const)));
  const queue: { t: (typeof todo)[number]; id: string }[] = [], again: typeof queue = [];
  for (const t of todo) for (const id of t.ids) {      // (a capture of the same export and work file by the same drawing: compared
    const at = path.join(t.captures, id), meta = fs.existsSync(`${at}.json`) ? JSON.parse(fs.readFileSync(`${at}.json`, "utf8")) as { drawer?: string; key?: string } : null;
    (!values.force && meta?.drawer === drawStamp && meta.key === t.keys.get(id) ? again : queue).push({ t, id });   //  again, not drawn)
  }
  if (queue.length) await pieces.grow(Math.min(BROWSERS, Math.ceil(queue.length / PAGES)));   // (a few questions: no more browsers than they fill)
  const free = os.freemem() / 1e6 - pieces.pages * PAGE_MB, fit = Math.max(1, Math.min(COMPARE_MAX, os.availableParallelism() - 2, Math.floor(free / COMPARE_MB)));
  const pool = new Pool({ workers: workers(values) ?? fit, perWorkerMB: COMPARE_MB }), feed = new Feed();
  let drawn = 0, tDrawn = 0;
  const comparing = pool.run(feed, (r) => {           // (each question compared as soon as it is drawn)
    const db = dbs.get(r.course)!;
    if (values.verbose) process.stdout.write(`  ${r.course}/${r.key} ${r.ok ? "ok" : "failed"} ${(r.ms / 1000).toFixed(1)} s\n`);
    if (!r.ok) { failed.push(`${r.course}/${r.key}: ${r.error?.message}`); db.failedTodo(runs.get(r.course)!, r.key, `not compared: ${r.error?.message}`); return; }
    const d = r.detail as { report: { frames: Record<string, Record<string, { bad: unknown[] }>> }; todo: unknown };
    db.compare(runs.get(r.course)!, r.key, d.report, keyOf.get(`${r.course}/${r.key}`) ?? null, stampNow);
    if (d.todo) db.todo(runs.get(r.course)!, r.key, d.todo);
    for (const checks of Object.values(d.report.frames)) for (const [k, v] of Object.entries(checks)) if (v.bad.length) bad.set(k, (bad.get(k) ?? 0) + v.bad.length);
  });
  try {
    const feedOne = (t: (typeof todo)[number], id: string, at: string) => {
      feed.push({ kind: "compare", course: t.c, key: id, docs: docsOf(t.c, id), cost: 1000, capture: at, digest: t.digests.get(id) ?? null, checker: stampNow });
    };
    for (const { t, id } of again) feedOne(t, id, path.join(t.captures, id));
    await Promise.all(Array.from({ length: pieces.pages }, async () => {   // (every page drawing while there is a question)
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { t, id } = next, at = path.join(t.captures, id);
        let drawing: Awaited<ReturnType<typeof pieces.draw>>;
        try {
          drawing = await pieces.draw(t.c, forDrawing(t.dir, id));
        } catch (e) {                                 // (one question the core cannot draw: told on its review entry, the run goes on)
          const message = e instanceof Error ? e.message : String(e);
          failed.push(`${t.c}/${id}: not drawn: ${message}`);
          dbs.get(t.c)!.failedTodo(runs.get(t.c)!, id, `not drawn: ${message}`);
          continue;
        }
        drawing.pngs.forEach((b, k) => writeIfChanged(`${at}-${k}.png`, b));   // (the meta last: a capture without its PNGs is never reused)
        writeIfChanged(`${at}.json`, JSON.stringify({ ...drawing.meta, drawer: drawStamp, digest: t.digests.get(id) ?? null, key: t.keys.get(id) }));
        feedOne(t, id, at);
        drawn++;
      }
    }));
    tDrawn = performance.now() - t0;
  } finally {
    feed.end();
    await pieces.close();
  }
  if (pieces.errors.length) process.stderr.write(`compare: page errors: ${pieces.errors.slice(0, 5).join("; ")}\n`);
  try {
    await comparing;
  } finally {
    await pool.close();
    for (const t of todo) { const db = dbs.get(t.c)!; db.end(runs.get(t.c)!, failed.length ? 1 : 0, t.ids.length); db.close(); }
  }
  process.stdout.write(`compare: ${drawn} of ${total} questions drawn in ${(tDrawn / 1000).toFixed(0)} s (${pieces.pages} pages${again.length ? `; ${again.length} captures reused` : ""}), ${total - failed.length} compared in ${((performance.now() - t0) / 1000).toFixed(0)} s (${pool.most} workers, peak ${Math.round(pool.peakWorkerMB)} MB); failures: ${[...bad].map(([k, n]) => `${k} ${n}`).join(", ") || "none"}\n`);
  for (const f of failed.slice(0, 20)) process.stdout.write(`FAILED ${f}\n`);
  return failed.length ? 1 : 0;
}

async function serve(values: Values): Promise<number> {
  await (await import("../tools/serve.ts")).serve(Number(values.port ?? 8770));
  return 0;
}

async function exportSite(values: Values, names: string[]): Promise<number> {
  if (names.length) throw new UsageError("export-site takes courses only (--course C | --all-courses)");
  const { exportSite: one } = await import("../tools/export-site.ts");
  for (const c of courses(values)) process.stdout.write(`${await one(c, { mixed: !!values.mixed })}\n`);
  return 0;
}

const COMMANDS: Record<string, (values: Values, names: string[]) => Promise<number>> = { trace, index, convert, census: censusCommand, compare, serve,
  "export-site": exportSite };

async function main(argv: string[]): Promise<number> {
  try {
    const { values, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
    const [command, ...rest] = positionals;
    const run = command ? COMMANDS[command] : undefined;
    if (!run) throw new UsageError(command ? `no command ${command}` : "no command");
    if (command === "serve") await fontsFor(allCourses());
    else if (command === "convert" || command === "census" || command === "compare") await fontsFor(courses(values));
    return await run(values, rest);
  } catch (e) {
    if (e instanceof PipelineError && e.code === Code.FONTS) { process.stderr.write(`${e.message}\n`); return 2; }
    if (!(e instanceof UsageError) && (e as { code?: string }).code !== "ERR_PARSE_ARGS_UNKNOWN_OPTION") throw e;
    process.stderr.write(`${(e as Error).message}\n${USAGE}\n`);
    return 2;
  }
}

process.exitCode = await main(process.argv.slice(2));
