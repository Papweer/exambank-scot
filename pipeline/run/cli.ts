// The pipeline's command line (run-and-tools 5.1).
//   node pipeline/run/cli.ts trace [--course C]… | --all-courses [sources…] [--workers N] [--force] [--verbose]
//     trace PDFs into the raw cache: every source of the courses, or the named ones; --force traces cached ones again
//   node pipeline/run/cli.ts index [--course C]… | --all-courses [papers…] [--check] [--accept-parts] [--workers N]
//     each paper's index file (stage1-index 5.11), written only when its bytes change; a paper whose part trees or
//     marked labels differ from the committed index's or the classification's is listed and not written without
//     --accept-parts (the labels key the paid classification); --check writes nothing and fails on any change
// Exit 0 when every task succeeded, 1 when any failed, 2 for a usage error.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { allCourses, loadCourse } from "../core/course.ts";
import { Pool } from "./pool.ts";
import { Progress } from "./progress.ts";
import type { Task } from "./worker.ts";

const USAGE = `usage: node pipeline/run/cli.ts trace [--course C]… | --all-courses [sources…] [--workers N] [--force] [--verbose]
       node pipeline/run/cli.ts index [--course C]… | --all-courses [papers…] [--check] [--accept-parts] [--workers N] [--verbose]`;

const OPTIONS = {
  course: { type: "string", multiple: true },
  "all-courses": { type: "boolean" },
  workers: { type: "string" },
  force: { type: "boolean" },
  verbose: { type: "boolean" },
  check: { type: "boolean" },
  "accept-parts": { type: "boolean" },
} as const;

type Values = ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>["values"];

class UsageError extends Error {}

function courses(values: Values): string[] {
  if (values["all-courses"]) return allCourses();
  if (!values.course?.length) throw new UsageError("name a course (--course C) or --all-courses");
  for (const c of values.course) loadCourse(c);
  return values.course;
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
  const progress = new Progress("trace", tasks.length, pool.size, pool.reason, values.verbose);
  try {
    await pool.run(tasks, (r) => progress.result(r));
  } finally {
    await pool.close();
  }
  return progress.end({ "peak worker": `${Math.round(pool.peakWorkerMB)} MB` });
}

interface Indexed { text: string; changes: { q: string; was: string; now: string; against: string }[]; problems: string[];
  facts: { part: number; q: number; type: string; marks: number; parts: { label: string; marks: number | null }[] }[] }

async function index(values: Values, names: string[]): Promise<number> {
  const { indexPath } = await import("../index/write.ts");
  const { readJson, writeIfChanged, canonical } = await import("../core/json.ts");
  const tasks: Task[] = [], wanted = new Set(names);
  for (const c of courses(values)) {
    const course = loadCourse(c);
    for (const paper of course.papers()) {
      if (wanted.size && !wanted.has(paper)) continue;
      tasks.push({ kind: "index", course: c, key: paper, docs: [`${c}/${paper}_paper`, `${c}/${paper}_ms`], cost: fs.statSync(course.pdf(`${paper}_paper`)).size / 1e4 });
    }
  }
  if (!tasks.length) throw new UsageError("no papers selected");
  const pool = new Pool({ workers: workers(values) });
  const progress = new Progress("index", tasks.length, pool.size, pool.reason, values.verbose);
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
      // the facts against the classification: its marks (its labels are the gate's), or the first write
      const classified = path.join(course.path.classification, `${r.key}_paper.json`);
      if (fs.existsSync(classified)) {
        for (const c of readJson<Indexed["facts"]>(classified)) {
          const f = got.facts.find((x) => x.part === c.part && x.q === c.q);
          if (f && shape(f) !== shape(c) && f.parts.map((p) => p.label).join() === c.parts.map((p) => p.label).join()) { factsDiffer++; report.push(`${r.course} ${r.key} ${c.part}_${c.q}: facts ${shape(f)}, the classification ${shape(c)}`); }
        }
      } else if (!values.check && !got.problems.length) writeIfChanged(classified, canonical(got.facts, { indent: 1 }) + "\n");
      let now = "";
      try { now = fs.readFileSync(file, "utf8"); } catch { /* (none yet) */ }
      if (now === got.text) return;
      changed++;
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

const COMMANDS: Record<string, (values: Values, names: string[]) => Promise<number>> = { trace, index };

async function main(argv: string[]): Promise<number> {
  try {
    const { values, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
    const [command, ...rest] = positionals;
    const run = command ? COMMANDS[command] : undefined;
    if (!run) throw new UsageError(command ? `no command ${command}` : "no command");
    return await run(values, rest);
  } catch (e) {
    if (!(e instanceof UsageError) && (e as { code?: string }).code !== "ERR_PARSE_ARGS_UNKNOWN_OPTION") throw e;
    process.stderr.write(`${(e as Error).message}\n${USAGE}\n`);
    return 2;
  }
}

process.exitCode = await main(process.argv.slice(2));
