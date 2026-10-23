// The review list entry in the worker (run-and-tools 4.7): from the question's reports, this run's with the earlier
// runs' for the stages it did not run (its course's reports database, read only), and its export (this run's, else
// the one on disk; none: no entry).
//   reviewOf(ctx, reports) -> ReviewEntry | null

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { QuestionContext } from "./context.ts";
import type { Report } from "./stages.ts";
import { reviewEntry, type ReviewEntry } from "./review.ts";

const dbs = new Map<string, DatabaseSync>();

export function reviewOf(ctx: QuestionContext, reports: readonly Report[]): ReviewEntry | null {
  const file = ctx.course.path.reports, all = new Map(reports.map((r) => [r.stage, r]));
  if (fs.existsSync(file)) {
    let db = dbs.get(file);
    if (!db) dbs.set(file, (db = new DatabaseSync(file, { readOnly: true })));
    for (const r of db.prepare("SELECT stage, ok, failures, counts FROM report WHERE qid = ?").all(ctx.id) as { stage: string; ok: number; failures: string; counts: string }[])
      if (!all.has(r.stage)) all.set(r.stage, { stage: r.stage, ok: r.ok === 1, failures: JSON.parse(r.failures), counts: JSON.parse(r.counts) });
  }
  let q: unknown, work: unknown;
  const made = ctx.has("question") ? ctx.node("question", () => null as never) as { question: unknown; work: unknown } : null;
  if (made) ({ question: q, work } = made);
  else {
    const dir = path.join(ctx.course.path.export, "q"), qf = path.join(dir, `${ctx.id}.json`), wf = path.join(dir, `${ctx.id}.work.json`);
    if (!fs.existsSync(qf) || !fs.existsSync(wf)) return null;
    q = JSON.parse(fs.readFileSync(qf, "utf8")); work = JSON.parse(fs.readFileSync(wf, "utf8"));
  }
  return reviewEntry(q as never, work as never, all);
}
