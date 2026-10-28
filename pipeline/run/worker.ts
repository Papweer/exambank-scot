// A pool worker (docs/converter/run_and_tools.md, "Workers, scheduling and limits"): takes one task at a time from the
// pool, runs its kind's handler, and posts the result back, with where it stands while it runs (so a timeout names the
// node) and its memory after.
//   serveTasks(handlers): the message loop (the pipeline's worker below; test workers bring their own handlers)
//   Task, Result, Failure, Handler: the protocol
// MuPDF's WebAssembly memory is read through the module object mupdf.js takes from globalThis.$libmupdf_wasm_Module,
// set here before anything imports mupdf: handlers import their modules lazily.

import v8 from "node:v8";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { Code, PipelineError } from "../core/errors.ts";

const wasmModule: { HEAPU8?: Uint8Array } = ((globalThis as Record<string, unknown>).$libmupdf_wasm_Module ??= {}) as never;

export interface Task {
  kind: string;                       // "trace", "index", "style", "question", "compare" (and a test's own)
  course: string;
  key: string;                        // a source, paper or question id
  docs: string[];                     // the sources it reads (the scheduler's affinity)
  cost: number;                       // expected ms
  force?: boolean;                    // trace: again, even when cached
  stages?: string[];
  capture?: string;                   // compare: its capture's files (<capture>.json, <capture>-<column>.png)
  census?: boolean;                   // question: the rules' events counted (run/cli.ts census)
  digest?: string | null;             // compare: the export's digest it compares
  checker?: string;                   // compare: the comparison's stamp
}
export interface Failure { code: string; message: string; at?: string }
export interface Result {
  key: string; kind: string; course: string;
  ok: boolean;
  ms: number;
  error?: Failure;
  detail?: unknown;                   // what the handler returned
  memory?: { heapMB: number; wasmMB: number };
}
export type Handler = (task: Task, at: (node: string) => void) => unknown;
export type Message = { progress: { key: string; node: string } } | { result: Result };

export function memory(): { heapMB: number; wasmMB: number } {
  return { heapMB: v8.getHeapStatistics().used_heap_size / 1e6, wasmMB: (wasmModule.HEAPU8?.length ?? 0) / 1e6 };
}

export function serveTasks(handlers: Readonly<Record<string, Handler>>): void {
  const port = parentPort;
  if (!port) throw new Error("serveTasks: not in a worker");
  port.on("message", async (task: Task) => {
    const t0 = performance.now();
    let node = task.kind;
    const at = (n: string) => {
      node = n;
      port.postMessage({ progress: { key: task.key, node: n } } satisfies Message);
    };
    const base = { key: task.key, kind: task.kind, course: task.course };
    let result: Result;
    try {
      const handler = handlers[task.kind];
      if (!handler) throw new PipelineError(Code.BAD_INPUT, `no handler for a ${task.kind} task`);
      const detail = await handler(task, at);
      result = { ...base, ok: true, ms: performance.now() - t0, detail };
    } catch (e) {
      const code = e instanceof PipelineError ? e.code : Code.THROWN;
      result = { ...base, ok: false, ms: performance.now() - t0, error: { code, message: e instanceof Error ? e.message : String(e), at: node } };
    }
    result.memory = memory();
    port.postMessage({ result } satisfies Message);
  });
}

let env: import("./context.ts").WorkerEnv | null = null;   // (the worker's documents and name tables, kept across tasks)

const HANDLERS: Readonly<Record<string, Handler>> = {
  async index(task, at) {
    const { loadCourse } = await import("../core/course.ts");
    const { workerEnv } = await import("./context.ts");
    const { indexPaper, treeChanges } = await import("../index/run.ts");
    const { indexText } = await import("../index/write.ts");
    const course = loadCourse(task.course);
    env ??= workerEnv();
    at("names");
    const names = env.names(course);
    at("index");
    const { file, facts, problems } = indexPaper(course, task.key, names);
    return { text: indexText(file), changes: treeChanges(course, file, facts), facts, problems };
  },
  async question(task, at) {
    const { loadCourse } = await import("../core/course.ts");
    const { QuestionContext, workerEnv } = await import("./context.ts");
    const { runStages, STAGE_ORDER } = await import("./stages.ts");
    env ??= workerEnv();
    const { reviewOf } = await import("./reviewrun.ts");
    const course = loadCourse(task.course), ctx = new QuestionContext(course, task.key, env, at);
    if (course.config.formulas !== false) {           // (MathJax once a worker, before a formula course's first question;
      at("mathjax");                                  //  the site's maths cache asks it for what it has not met, emptied
      await (await import("../maths/mathjax.ts")).startMathJax();   //  a question)
      (await import("../maths/run.ts")).mathsMisses();
      (await import("../../site/js/core/maths.js")).clearMaths();
    }
    const { tracing } = await import("../core/trace.ts");
    const traced = task.census ? tracing(() => runStages(ctx, task.stages ?? STAGE_ORDER), { census: true }) : null;
    const reports = traced ? traced.value : runStages(ctx, task.stages ?? STAGE_ORDER);
    const todo = ctx.time("review", () => reviewOf(ctx, reports));
    return { reports, times: [...ctx.times], docTimes: [...ctx.docTimes], files: ctx.files, digest: ctx.digest, todo,
      ...(traced ? { census: [...traced.census].map(([rule, c]) => [rule, c.events, c.subjects]) } : {}) };
  },
  async style(task, at) {                           // (a document's equation style, before its questions: maths/styles.ts)
    const { loadCourse } = await import("../core/course.ts");
    const { QuestionContext, workerEnv } = await import("./context.ts");
    const { documentStyle } = await import("../maths/styles.ts");
    env ??= workerEnv();
    at("mathjax");
    await (await import("../maths/mathjax.ts")).startMathJax();
    const ctx = new QuestionContext(loadCourse(task.course), task.key, env, at);
    at("style");
    return task.docs.map((d) => documentStyle(ctx, d.slice(d.indexOf("/") + 1) as never));
  },
  async compare(task, at) {
    const fs = await import("node:fs");
    const { loadCourse } = await import("../core/course.ts");
    const { QuestionContext, workerEnv } = await import("./context.ts");
    const { compareQuestion } = await import("../compare/report.ts");
    const { reviewOf } = await import("./reviewrun.ts");
    env ??= workerEnv();
    const ctx = new QuestionContext(loadCourse(task.course), task.key, env, at);
    const meta = JSON.parse(fs.readFileSync(`${task.capture}.json`, "utf8")) as import("../compare/browser.ts").DrawMeta;
    const pngs = meta.columns.map((_, k) => new Uint8Array(fs.readFileSync(`${task.capture}-${k}.png`)));
    at("compare");
    const report = compareQuestion(ctx, meta, pngs, { digest: task.digest ?? null, checker: task.checker ?? "" });
    at("review");
    return { report, todo: reviewOf(ctx, [], report) };
  },
  async trace(task, at) {
    const { loadCourse } = await import("../core/course.ts");
    const { rawDoc } = await import("../pdf/raw.ts");
    at("trace");
    const raw = rawDoc(loadCourse(task.course), task.key, { force: task.force });
    return { pages: raw.pages.length, notes: raw.notes };
  },
};

if (!isMainThread && (workerData as { pipeline?: boolean } | null)?.pipeline) serveTasks(HANDLERS);
