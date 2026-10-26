// The run's progress (docs/converter/run_and_tools.md, "Workers, scheduling and limits"): one line while it runs
// (redrawn at most once a second on a terminal, every 10 s otherwise; the same line in each progress.txt named), each
// failure as it arrives, and a summary at the end: counts per stage, failures by code, the slowest tasks (by their own
// time when the stages report it), the documents slowest to load.
//   new Progress(label, total, workers, reason, verbose?, files?); progress.result(r); progress.reports(r, reports);
//   progress.own(r, ms); progress.loaded(course, source, ms); progress.end(extra) -> the exit code

import fs from "node:fs";
import { Code } from "../core/errors.ts";
import type { Report } from "./stages.ts";
import type { Result } from "./worker.ts";

const SLOWEST = 10;

/** the process's peak resident memory, MB (VmHWM), or 0 where /proc is missing */
export function peakRssMB(): number {
  try {
    const m = /VmHWM:\s+(\d+) kB/.exec(fs.readFileSync("/proc/self/status", "utf8"));
    return m ? Number(m[1]) / 1024 : 0;
  } catch {
    return 0;
  }
}

export class Progress {
  private label: string;
  private total: number;
  private workers: number;
  private done = 0;
  private failed: Result[] = [];
  private slow: Result[] = [];
  private started = performance.now();
  private shown = 0;
  private tty = process.stderr.isTTY;
  private verbose: boolean;
  private files: readonly string[];
  private stages = new Map<string, { ok: number; failed: number }>();
  private stageFailures = new Map<string, number>();
  private owns: { key: string; ms: number }[] = [];
  private docs: { key: string; ms: number }[] = [];

  constructor(label: string, total: number, workers: number, reason: string, verbose = false, files: readonly string[] = []) {
    this.label = label;
    this.total = total;
    this.workers = workers;
    this.verbose = verbose;
    this.files = files;
    process.stderr.write(`${label}: ${total} tasks, ${workers} workers (${reason})\n`);
  }

  /** a task's stage reports: each failure printed as it arrives, the counts kept */
  reports(r: Result, reports: readonly Report[]): void {
    for (const rep of reports) {
      const c = this.stages.get(rep.stage) ?? this.stages.set(rep.stage, { ok: 0, failed: 0 }).get(rep.stage)!;
      if (rep.ok) { c.ok++; continue; }
      c.failed++;
      this.clear();
      for (const f of rep.failures) {
        this.stageFailures.set(f.code, (this.stageFailures.get(f.code) ?? 0) + 1);
        process.stderr.write(`FAILED ${r.course} ${r.key} ${rep.stage} [${f.code}] ${f.message}${f.at ? ` (at ${f.at})` : ""}\n`);
      }
    }
  }

  /** a task's own time (its documents' loading taken out): the slowest list uses these when there are any */
  own(r: Result, ms: number): void {
    keep(this.owns, { key: `${r.course}/${r.key}`, ms });
  }

  loaded(course: string, source: string, ms: number): void {
    keep(this.docs, { key: `${course}/${source}`, ms });
  }

  result(r: Result): void {
    this.done++;
    if (!r.ok) {
      this.failed.push(r);
      this.clear();
      process.stderr.write(`FAILED ${r.course} ${r.key} [${r.error?.code}] ${r.error?.message}${r.error?.at ? ` (at ${r.error.at})` : ""}\n`);
    } else if (this.verbose) {
      this.clear();
      process.stderr.write(`ok ${r.course} ${r.key} ${Math.round(r.ms)} ms\n`);
    }
    this.slow.push(r);
    if (this.slow.length > 4 * SLOWEST) this.slow = this.slow.sort((a, b) => b.ms - a.ms).slice(0, SLOWEST);
    const now = performance.now();
    if (now - this.shown >= (this.tty ? 1000 : 10_000)) {
      this.shown = now;
      this.line();
    }
  }

  private status(): string {
    return `${this.label} ${this.done}/${this.total} · ${this.workers} workers · ${this.failed.length} failed · ${((performance.now() - this.started) / 1000).toFixed(0)} s`;
  }

  private line(): void {
    const status = this.status();
    process.stderr.write(this.tty ? `\r\x1b[K${status}` : `${status}\n`);
    for (const f of this.files) {
      try { fs.writeFileSync(f, status + "\n"); } catch { /* (its folder not made yet) */ }
    }
  }

  private clear(): void {
    if (this.tty) process.stderr.write("\r\x1b[K");
  }

  end(extra: Record<string, string | number> = {}): number {
    this.clear();
    const lines = [this.status()];
    const byCode = new Map<string, number>();
    for (const r of this.failed) byCode.set(r.error?.code ?? "?", (byCode.get(r.error?.code ?? "?") ?? 0) + 1);
    for (const [c, n] of this.stageFailures) byCode.set(c, (byCode.get(c) ?? 0) + n);
    if (this.stages.size) lines.push(`stages: ${[...this.stages].map(([s, c]) => `${s} ${c.ok} ok${c.failed ? `, ${c.failed} failed` : ""}`).join(" · ")}`);
    if (byCode.size) lines.push(`failures: ${[...byCode].map(([c, n]) => `${c} ${n}`).join(", ")}`);
    const secs = (ms: number) => `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1)} s`;
    const slowest = this.owns.length ? top(this.owns) : top(this.slow.map((r) => ({ key: `${r.course}/${r.key}`, ms: r.ms })));
    if (slowest.length) lines.push(`slowest${this.owns.length ? " (own time)" : ""}: ${slowest.map((x) => `${x.key} ${secs(x.ms)}`).join(", ")}`);
    if (this.docs.length) lines.push(`slowest to load: ${top(this.docs).map((x) => `${x.key} ${secs(x.ms)}`).join(", ")}`);
    const facts = { ...extra, "peak memory": `${Math.round(peakRssMB())} MB` };
    lines.push(Object.entries(facts).map(([k, v]) => `${k} ${v}`).join(" · "));
    process.stderr.write(lines.join("\n") + "\n");
    for (const f of this.files) {
      try { fs.writeFileSync(f, lines.join("\n") + "\n"); } catch { /* (as above) */ }
    }
    const errors: ReadonlySet<string> = new Set(Object.values(Code));   // (a stage that threw or timed out; a check's findings are no failure)
    return this.failed.length || [...this.stageFailures.keys()].some((c) => errors.has(c)) ? 1 : 0;
  }
}

const top = (xs: { key: string; ms: number }[]) => xs.sort((a, b) => b.ms - a.ms).slice(0, SLOWEST);
function keep(xs: { key: string; ms: number }[], x: { key: string; ms: number }): void {
  xs.push(x);
  if (xs.length > 4 * SLOWEST) xs.splice(0, xs.length, ...top(xs));
}
