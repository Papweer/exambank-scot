// The accepted classes of a comparison against Python (until stage 5): what each explains is code (the tool's rules),
// its reason and recorded counts per course data (pipeline/accepted.json, each class with the tool's stage).
//   new Differences(stage, rules, examples): note(kind, example) counts a difference, under the first class that
//     explains it; report(course, record) prints the classes and every difference none explains, and returns how many
//     are wrong (an unexplained kind, or a class grown by more than 10% over its record); record writes the counts.

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../core/root.ts";

export type Example = Record<string, unknown> & { python?: unknown; ours?: unknown };
export interface Rule { id: string; explains: (kind: string, e: Example) => boolean }
interface Accepted { id: string; stage: string; reason: string; accepted: string; counts: Record<string, number> }

const FILE = path.join(ROOT, "pipeline", "accepted.json");

export class Differences {
  readonly counts = new Map<string, number>();
  readonly examples = new Map<string, unknown[]>();
  readonly byClass = new Map<string, number>();
  private stage: string; private rules: Rule[]; private keep: number;

  constructor(stage: string, rules: Rule[], keep = 6) {
    this.stage = stage; this.rules = rules; this.keep = keep;
  }

  note(kind: string, example: Example, n = 1): void {
    const cls = this.rules.find((c) => c.explains(kind, example));
    if (cls) { this.byClass.set(cls.id, (this.byClass.get(cls.id) ?? 0) + n); kind = `${cls.id}: ${kind}`; }
    this.counts.set(kind, (this.counts.get(kind) ?? 0) + n);
    const list = this.examples.get(kind) ?? [];
    if (list.length < this.keep) list.push(example);
    this.examples.set(kind, list);
  }

  report(course: string, record: boolean): number {
    const all = JSON.parse(fs.readFileSync(FILE, "utf8")) as Accepted[];
    let bad = 0;
    for (const a of all) {
      if (a.stage !== this.stage) continue;
      const n = this.byClass.get(a.id) ?? 0, was = a.counts[course] ?? 0;
      if (record) { if (n) a.counts[course] = n; else delete a.counts[course]; }
      const grown = !record && n > was * 1.1 && n > was;
      if (grown) bad++;
      if (n || was) console.log(`  ${a.id}: ${n}${grown ? ` (recorded ${was}: grown)` : ""}`);
    }
    for (const [k, n] of [...this.counts].sort()) {
      if (this.rules.some((c) => k.startsWith(`${c.id}: `))) continue;
      bad++;
      console.log(`  NOT ACCEPTED ${k}: ${n}`);
      for (const e of this.examples.get(k) ?? []) console.log(`    ${JSON.stringify(e)}`);
    }
    if (record) fs.writeFileSync(FILE, JSON.stringify(all, null, 1) + "\n");
    return bad;
  }

  json(extra: Record<string, unknown>): string {
    return JSON.stringify({ ...extra, classes: Object.fromEntries([...this.byClass].sort()), counts: Object.fromEntries([...this.counts].sort()),
      examples: Object.fromEntries(this.examples) }, null, 1);
  }
}
