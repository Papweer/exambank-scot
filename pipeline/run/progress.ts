// The run's progress (run-and-tools 5.6): one line while it runs (redrawn at most once a second on a terminal, every
// 10 s otherwise), each failure as it arrives, and a summary at the end.
//   new Progress(label, total, workers, reason); progress.result(r); progress.end(extra) -> the exit code

import fs from "node:fs";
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

  constructor(label: string, total: number, workers: number, reason: string, verbose = false) {
    this.label = label;
    this.total = total;
    this.workers = workers;
    this.verbose = verbose;
    process.stderr.write(`${label}: ${total} tasks, ${workers} workers (${reason})\n`);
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
    process.stderr.write(this.tty ? `\r\x1b[K${this.status()}` : `${this.status()}\n`);
  }

  private clear(): void {
    if (this.tty) process.stderr.write("\r\x1b[K");
  }

  end(extra: Record<string, string | number> = {}): number {
    this.clear();
    const lines = [this.status()];
    const byCode = new Map<string, number>();
    for (const r of this.failed) byCode.set(r.error?.code ?? "?", (byCode.get(r.error?.code ?? "?") ?? 0) + 1);
    if (byCode.size) lines.push(`failures: ${[...byCode].map(([c, n]) => `${c} ${n}`).join(", ")}`);
    const slowest = this.slow.sort((a, b) => b.ms - a.ms).slice(0, SLOWEST);
    if (slowest.length) lines.push(`slowest: ${slowest.map((r) => `${r.course}/${r.key} ${(r.ms / 1000).toFixed(1)} s`).join(", ")}`);
    const facts = { ...extra, "peak memory": `${Math.round(peakRssMB())} MB` };
    lines.push(Object.entries(facts).map(([k, v]) => `${k} ${v}`).join(" · "));
    process.stderr.write(lines.join("\n") + "\n");
    return this.failed.length ? 1 : 0;
  }
}
