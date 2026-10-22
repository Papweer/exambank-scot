// The pipeline's command line (run-and-tools 5.1).
//   node pipeline/run/cli.ts trace [--course C]… | --all-courses [sources…] [--workers N] [--force] [--verbose]
//     trace PDFs into the raw cache: every source of the courses, or the named ones; --force traces cached ones again
// Exit 0 when every task succeeded, 1 when any failed, 2 for a usage error.

import fs from "node:fs";
import { parseArgs } from "node:util";
import { allCourses, loadCourse } from "../core/course.ts";
import { Pool } from "./pool.ts";
import { Progress } from "./progress.ts";
import type { Task } from "./worker.ts";

const USAGE = `usage: node pipeline/run/cli.ts trace [--course C]… | --all-courses [sources…] [--workers N] [--force] [--verbose]`;

const OPTIONS = {
  course: { type: "string", multiple: true },
  "all-courses": { type: "boolean" },
  workers: { type: "string" },
  force: { type: "boolean" },
  verbose: { type: "boolean" },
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

const COMMANDS: Record<string, (values: Values, names: string[]) => Promise<number>> = { trace };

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
