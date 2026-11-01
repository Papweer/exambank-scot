// The review list entry in the worker (docs/converter/6_checks.md, "The review list"): from the question's reports,
// this run's with the earlier runs' for the stages it did not run (its course's reports database, read only), and its
// export (this run's, else the one on disk; none: no entry).
//   reviewOf(ctx, reports, compared?) -> ReviewEntry | null   (compared: the comparison's report just made, else the
//     stored one where it compared this export)

import type { ExportQuestion, Work } from "../assemble/exported.ts";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { QuestionContext } from "./context.ts";
import type { Report } from "./stages.ts";
import { exportOf } from "./reports.ts";
import { reviewEntry, type ReviewEntry } from "./review.ts";

const dbs = new Map<string, DatabaseSync>();

export function reviewOf(ctx: QuestionContext, reports: readonly Report[], compared: unknown = null): ReviewEntry | null {
  const file = ctx.course.path.reports, all = new Map(reports.map((r) => [r.stage, r]));
  let digest = ctx.digest;
  if (fs.existsSync(file)) {
    let db = dbs.get(file);
    if (!db) { dbs.set(file, (db = new DatabaseSync(file, { readOnly: true }))); db.exec("PRAGMA busy_timeout = 10000"); }   // (the run writes it meanwhile)
    for (const r of db.prepare("SELECT stage, ok, failures, counts, digest FROM report WHERE qid = ?").all(ctx.id) as { stage: string; ok: number; failures: string; counts: string; digest: string | null }[]) {
      if (!all.has(r.stage)) all.set(r.stage, { stage: r.stage, ok: r.ok === 1, failures: JSON.parse(r.failures), counts: JSON.parse(r.counts) });
      if (r.stage === "export") digest ??= r.digest;
    }
    if (!compared) {                                  // (the comparison of this export, if one was made)
      const c = db.prepare("SELECT body, digest FROM compare WHERE qid = ?").get(ctx.id) as { body: string; digest: string | null } | undefined;
      if (c && c.digest && exportOf(c.digest) === digest) compared = JSON.parse(c.body);   // (its work file may have changed since)
    }
  }
  let q: ExportQuestion, work: Work;
  const made = ctx.has("question") ? ctx.node("question", () => null as never) as { question: ExportQuestion; work: Work } : null;
  if (made) ({ question: q, work } = made);
  else {
    const dir = path.join(ctx.course.path.export, "q"), qf = path.join(dir, `${ctx.id}.json`), wf = path.join(dir, `${ctx.id}.work.json`);
    if (!fs.existsSync(qf) || !fs.existsSync(wf)) return null;
    q = JSON.parse(fs.readFileSync(qf, "utf8")) as ExportQuestion; work = JSON.parse(fs.readFileSync(wf, "utf8")) as Work;
  }
  return reviewEntry(q, work, all, compared);
}
