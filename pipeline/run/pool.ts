// The worker pool (docs/converter/run_and_tools.md, "Workers, scheduling and limits"). Persistent workers, as many as
// the cores and the free memory allow, are fed costliest-first with document affinity (scheduler.ts), each task under
// its kind's time limit (watchdog.ts). Workers start as tasks need them, never more than `size` (a question alone starts
// one). A worker over its limit, or one that dies, is terminated and replaced, its task recorded as failed; one that has run `recycle` tasks or grown past 1.5 × perWorkerMB is replaced after its task,
// since WebAssembly memory never shrinks.
//   poolSize(perWorkerMB) -> {workers, reason}: the default size and why
//   new Pool(opts); pool.run(tasks, onResult, onProgress?): resolves when every task has a result; pool.close();
//   pool.most: the most workers it ran at once
//   new Feed(): tasks that arrive while the pool runs (push(task), end()); pool.run(feed, …) resolves once it has ended
//     and every task pushed has a result (the comparison's: each question compared as soon as it is drawn)
//   pool.peakWorkerMB: the most any worker held after a task (V8 heap + MuPDF's memory)

import os from "node:os";
import { Worker } from "node:worker_threads";
import { Code } from "../core/errors.ts";
import { Queue } from "./scheduler.ts";
import { limitOf, watch } from "./watchdog.ts";
import type { Message, Result, Task } from "./worker.ts";

// (measured tracing every course: 157 MB the most a worker held, 2.4 GB the process with 13 workers, about
// 185 MB each; the rest of 500 is for the documents a worker keeps and MathJax, measured again with them)
export const PER_WORKER_MB = 500;
export const RECYCLE = 200;
const HOLDS = 30;                      // documents a worker is taken to hold: those of its last tasks

export interface PoolOptions {
  workers?: number;
  perWorkerMB?: number;
  recycle?: number;
  limits?: Readonly<Record<string, number>>;   // seconds per task kind, over watchdog.ts's
  script?: URL;                                // the worker's entry (tests bring their own)
}

export function poolSize(perWorkerMB = PER_WORKER_MB): { workers: number; reason: string } {
  const cores = os.availableParallelism() - 2, free = os.freemem() / 1e6, byMemory = Math.floor(free / perWorkerMB);
  const workers = Math.max(1, Math.min(cores, byMemory));
  return { workers, reason: `${cores} cores, ${(free / 1000).toFixed(1)} GB free at ${perWorkerMB} MB a worker` };
}

interface Slot {
  worker: Worker;
  task?: Task;
  node: string;
  cancel?: () => void;
  done: number;
  docs: string[];                    // the documents of its last tasks
  retire: boolean;                   // replace after this task
  ending: boolean;                   // terminated by the pool: its exit is expected
  unwire?: () => void;               // removes this run's handlers (never removeAllListeners: Node's own are there too)
}

export class Feed {
  private heard: ((t: Task | null) => void) | null = null;
  private early: Task[] = [];
  ended = false;
  push(task: Task): void { if (this.heard) this.heard(task); else this.early.push(task); }
  end(): void { this.ended = true; this.heard?.(null); }
  /** the pool's listener: the tasks pushed so far, then each as it comes (null: ended) */
  listen(f: (t: Task | null) => void): Task[] { this.heard = f; const out = this.early; this.early = []; return out; }
}

export class Pool {
  readonly size: number;
  readonly reason: string;
  peakWorkerMB = 0;
  most = 0;
  private opts: PoolOptions;
  private slots: Slot[] = [];

  constructor(opts: PoolOptions = {}) {
    this.opts = opts;
    const auto = poolSize(opts.perWorkerMB);
    this.size = opts.workers ?? auto.workers;
    this.reason = opts.workers ? "--workers" : auto.reason;
  }

  run(tasks: readonly Task[] | Feed, onResult: (r: Result) => void, onProgress?: (key: string, node: string) => void): Promise<void> {
    const fed = tasks instanceof Feed ? tasks : null, queue = new Queue(fed ? [] : tasks as readonly Task[]);
    const perWorker = this.opts.perWorkerMB ?? PER_WORKER_MB, recycle = this.opts.recycle ?? RECYCLE, idle: Slot[] = [];
    let running = 0;
    return new Promise((resolve) => {
      const done = () => { if (running === 0 && queue.size === 0 && (!fed || fed.ended)) resolve(); };
      const finish = (slot: Slot, r: Result) => {
        slot.cancel?.();
        slot.task = undefined;
        running--;
        onResult(r);
      };
      const feed = (slot: Slot) => {
        if (slot.retire && queue.size) slot = this.replace(slot, wire);
        const task = queue.next((d) => slot.docs.includes(d));
        if (!task) {
          if (fed && !fed.ended) idle.push(slot);       // (waiting for the next task pushed)
          done();
          return;
        }
        slot.task = task;
        slot.node = task.kind;
        running++;
        const limit = limitOf(task.kind, this.opts.limits);
        slot.cancel = watch(limit, () => {
          if (slot.task !== task) return;
          finish(slot, { key: task.key, kind: task.kind, course: task.course, ok: false, ms: limit * 1000,
            error: { code: Code.TIMEOUT, message: `over ${limit} s in ${slot.node}`, at: slot.node } });
          feed(this.replace(slot, wire));
        });
        slot.worker.postMessage(task);
      };
      const wire = (slot: Slot) => {
        const onMessage = (m: Message) => {
          if ("progress" in m) {
            slot.node = m.progress.node;
            onProgress?.(m.progress.key, m.progress.node);
            return;
          }
          const task = slot.task;
          if (!task || m.result.key !== task.key) return;      // (a result after its timeout)
          const mem = m.result.memory ? m.result.memory.heapMB + m.result.memory.wasmMB : 0;
          this.peakWorkerMB = Math.max(this.peakWorkerMB, mem);
          slot.done++;
          slot.docs = [...task.docs, ...slot.docs].slice(0, HOLDS);
          if (slot.done >= recycle || mem > 1.5 * perWorker) slot.retire = true;
          finish(slot, m.result);
          feed(slot);
        };
        const onError = (e: Error) => died(slot, e.message);
        const onExit = (code: number) => { if (!slot.ending) died(slot, `exited with code ${code}`); };
        slot.worker.on("message", onMessage).on("error", onError).on("exit", onExit);
        slot.unwire = () => { slot.worker.off("message", onMessage).off("error", onError).off("exit", onExit); };
      };
      const died = (slot: Slot, why: string) => {
        if (slot.ending) return;
        const task = slot.task;
        if (task) finish(slot, { key: task.key, kind: task.kind, course: task.course, ok: false, ms: 0,
          error: { code: Code.THROWN, message: `the worker died: ${why}`, at: slot.node } });
        feed(this.replace(slot, wire));
      };
      const grow = () => {                                   // (a worker more for each task no worker is free for)
        while (queue.size && this.slots.length < this.size) { const slot = this.start(wire); this.slots.push(slot); this.most = Math.max(this.most, this.slots.length); feed(slot); }
      };
      for (const slot of this.slots) {                       // (workers kept from an earlier run: this run's handlers)
        slot.unwire?.();
        wire(slot);
      }
      if (fed) {
        for (const t of fed.listen((t) => {
          if (t) queue.add(t);
          while (idle.length && queue.size) { const slot = idle.shift()!; if (this.slots.includes(slot)) feed(slot); }
          grow();
          done();
        })) queue.add(t);
        for (const slot of [...this.slots]) feed(slot);
        grow();
        return;
      }
      if (queue.size === 0) return resolve();
      for (const slot of [...this.slots]) feed(slot);
      grow();
    });
  }

  async close(): Promise<void> {
    const slots = this.slots;
    this.slots = [];
    await Promise.all(slots.map((s) => { s.ending = true; return s.worker.terminate(); }));
  }

  private start(wire: (slot: Slot) => void): Slot {
    const script = this.opts.script ?? new URL("./worker.ts", import.meta.url);
    const slot: Slot = { worker: new Worker(script, { workerData: { pipeline: !this.opts.script } }), node: "",
      done: 0, docs: [], retire: false, ending: false };
    wire(slot);
    return slot;
  }

  /** a new worker in the slot's place (the old one terminated) */
  private replace(slot: Slot, wire: (slot: Slot) => void): Slot {
    slot.ending = true;
    void slot.worker.terminate();
    const fresh = this.start(wire);
    this.slots[this.slots.indexOf(slot)] = fresh;
    return fresh;
  }
}
