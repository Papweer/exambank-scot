// The reports database (docs/converter/run_and_tools.md, "The reports database"):
// courses/<course>/pipeline/reports.sqlite, written by the main thread as results arrive. A report is a question's
// stage: ok, its failures (each with a cause code) and the numbers its check measured; a question's own time per node
// and each document's loading time feed the scheduler's costs and the slow lists; the review list's entry per question
// (run/review.ts); each question's comparison report, with its key (the export digest and its work file's: the
// selections the comparison replays, compareKey) and the checker it was made with. A run records the converter's stamp
// it started with (converterStamp: run/worker.ts and its imports, the shared data), and a convert the questions it was
// given, each pending until its reports are written: a run stopped leaves the rest pending.
//   new Reports(file); begin(args, total, ids?) -> run (ids: a convert's questions, pending); write(run, qid, reports,
//   times, digest); todo(run, qid, entry); failedTodo(run, qid, message); docs(run, docTimes);
//   compare(run, qid, report, digest, checker); end(run, code, done); todos() -> each question's entry; digests() -> the
//   exports' digests and the comparisons'
//   failed(stage?) -> ids with a failing report (of that stage); ran() -> ids with any report; pending() -> each id a
//   stopped convert never reached, with its run; madeBy() -> each id's export's run and its converter stamp; costs() ->
//   own ms per id;
//   sampled() -> the ids the last `convert --sample` converted, or null
//   reportsOf(qid) -> its reports; retire(ids) -> the questions no longer among ids, their rows deleted; close()
//   compareKey(digest, workFile) -> "<export digest>:<work file's>"; exportOf(key) -> the export digest it was made of

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import type { Report } from "./stages.ts";
import { r2 } from "../core/geom.ts";
import { DATA, fileStamp, moduleStamp, stamp } from "../core/stamp.ts";

/** the converter's code and data as a run starts: what a question's reports were made by */
export const converterStamp = (): string =>
  stamp(moduleStamp(new URL("./worker.ts", import.meta.url).href), fileStamp(DATA.vocabulary), fileStamp(DATA.metrics), fileStamp(DATA.chars)).slice(0, 16);

export const compareKey = (digest: string | null, workFile: string): string =>
  `${digest ?? ""}:${fs.existsSync(workFile) ? crypto.createHash("sha256").update(fs.readFileSync(workFile)).digest("hex").slice(0, 12) : ""}`;
export const exportOf = (key: string | null): string | null => (key === null ? null : key.split(":")[0]!);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS run(id INTEGER PRIMARY KEY, started TEXT, ended TEXT, args TEXT, code TEXT, done INTEGER, total INTEGER, stamp TEXT);
CREATE TABLE IF NOT EXISTS pending(qid TEXT PRIMARY KEY, run INTEGER);
CREATE TABLE IF NOT EXISTS report(qid TEXT, stage TEXT, ok INTEGER, failures TEXT, counts TEXT, digest TEXT, run INTEGER,
                                  PRIMARY KEY(qid, stage));
CREATE TABLE IF NOT EXISTS time(qid TEXT, node TEXT, ms REAL, run INTEGER, PRIMARY KEY(qid, node));
CREATE TABLE IF NOT EXISTS doc_time(source TEXT, node TEXT, ms REAL, run INTEGER, PRIMARY KEY(source, node));
CREATE TABLE IF NOT EXISTS compare(qid TEXT PRIMARY KEY, body TEXT, digest TEXT, checker TEXT, run INTEGER);
CREATE TABLE IF NOT EXISTS todo(qid TEXT PRIMARY KEY, body TEXT, run INTEGER);
CREATE INDEX IF NOT EXISTS report_failed ON report(ok, stage);`;

export class Reports {
  private readonly db: DatabaseSync;
  private readonly put: { report: StatementSync; time: StatementSync; clear: StatementSync; doc: StatementSync; todo: StatementSync; compare: StatementSync; reached: StatementSync };

  constructor(file: string) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    // (the wait first: WAL itself takes a lock; readers meanwhile: the workers' review entries, tools)
    this.db.exec("PRAGMA busy_timeout = 10000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;" + SCHEMA);
    this.put = {
      report: this.db.prepare("INSERT OR REPLACE INTO report (qid, stage, ok, failures, counts, digest, run) VALUES (?, ?, ?, ?, ?, ?, ?)"),
      clear: this.db.prepare("DELETE FROM time WHERE qid = ?"),
      reached: this.db.prepare("DELETE FROM pending WHERE qid = ?"),
      todo: this.db.prepare("INSERT OR REPLACE INTO todo (qid, body, run) VALUES (?, ?, ?)"),
      compare: this.db.prepare("INSERT OR REPLACE INTO compare (qid, body, digest, checker, run) VALUES (?, ?, ?, ?, ?)"),
      time: this.db.prepare("INSERT OR REPLACE INTO time (qid, node, ms, run) VALUES (?, ?, ?, ?)"),
      doc: this.db.prepare(`INSERT INTO doc_time (source, node, ms, run) VALUES (?, ?, ?, ?) ON CONFLICT(source, node) DO UPDATE SET
                            ms = CASE WHEN run = excluded.run THEN max(ms, excluded.ms) ELSE excluded.ms END, run = excluded.run`),   // (its slowest load this run)
    };
  }

  begin(args: string, total: number, ids: readonly string[] = []): number {
    this.db.exec("BEGIN");
    try {
      const r = this.db.prepare("INSERT INTO run (started, args, total, done, stamp) VALUES (?, ?, ?, 0, ?)").run(new Date().toISOString(), args, total, converterStamp());
      const run = Number(r.lastInsertRowid), put = this.db.prepare("INSERT OR REPLACE INTO pending (qid, run) VALUES (?, ?)");
      for (const qid of ids) put.run(qid, run);
      this.db.exec("COMMIT");
      return run;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  /** a question's reports and its own times per node (the times replace its last run's: a node no longer made goes) */
  write(run: number, qid: string, reports: readonly Report[], times: readonly (readonly [string, number])[] = [], digest: string | null = null): void {
    this.db.exec("BEGIN");
    try {
      for (const r of reports) this.put.report.run(qid, r.stage, r.ok ? 1 : 0, JSON.stringify(r.failures), JSON.stringify(r.counts), digest, run);
      this.put.reached.run(qid);
      if (times.length) {
        this.put.clear.run(qid);
        for (const [node, ms] of times) this.put.time.run(qid, node, r2(ms), run);
      }
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  /** the rows of every question not among ids go (left out, or gone from its index), and those questions are returned:
   *  nothing converts them again, so a row would stand on the review list for good */
  retire(ids: readonly string[]): string[] {
    const keep = new Set(ids), held = this.db.prepare("SELECT qid FROM report UNION SELECT qid FROM time UNION SELECT qid FROM compare UNION SELECT qid FROM todo UNION SELECT qid FROM pending").all();
    const gone = held.map((r) => String(r.qid)).filter((q) => !keep.has(q));
    this.db.exec("BEGIN");
    for (const table of ["report", "time", "compare", "todo", "pending"]) {
      const clear = this.db.prepare(`DELETE FROM ${table} WHERE qid = ?`);
      for (const q of gone) clear.run(q);
    }
    this.db.exec("COMMIT");
    return gone;
  }

  /** a question's review list entry (run/review.ts), written with its reports */
  todo(run: number, qid: string, body: unknown): void {
    this.put.todo.run(qid, JSON.stringify(body), run);
  }

  /** a question whose task failed (a timeout, a dead worker): its last review entry, if any, told so on both sides */
  failedTodo(run: number, qid: string, message: string): void {
    const row = this.db.prepare("SELECT body FROM todo WHERE qid = ?").get(qid) as { body: string } | undefined;
    if (!row) return;                                 // (never exported: nothing to review, the convert's summary names it)
    const entry = JSON.parse(row.body) as { todo: Record<string, { why: string[]; malformed?: string[] }> };
    for (const t of Object.values(entry.todo)) { t.why = [message, ...t.why]; t.malformed = [message, ...(t.malformed ?? [])]; }
    this.todo(run, qid, entry);
  }

  /** a question's comparison report, with the export digest and the checker it was made with */
  compare(run: number, qid: string, body: unknown, digest: string | null, checker: string): void {
    this.put.compare.run(qid, JSON.stringify(body), digest, checker, run);
  }

  /** each question's export digest (its export stage's) and its comparison's digest and checker */
  digests(): { export: Map<string, string | null>; compared: Map<string, { digest: string | null; checker: string }> } {
    return {
      export: new Map(this.db.prepare("SELECT qid, digest FROM report WHERE stage = 'export'").all().map((r) => [String(r.qid), (r.digest as string | null) ?? null])),
      compared: new Map(this.db.prepare("SELECT qid, digest, checker FROM compare").all().map((r) => [String(r.qid), { digest: (r.digest as string | null) ?? null, checker: String(r.checker) }])),
    };
  }

  /** every question's review list entry */
  todos(): Map<string, unknown> {
    return new Map(this.db.prepare("SELECT qid, body FROM todo ORDER BY qid").all().map((r) => [String(r.qid), JSON.parse(String(r.body))]));
  }

  docs(run: number, docTimes: readonly (readonly [string, number])[]): void {
    for (const [source, ms] of docTimes) this.put.doc.run(source, "load", r2(ms), run);
  }

  end(run: number, code: number, done: number): void {
    this.db.prepare("UPDATE run SET ended = ?, code = ?, done = ? WHERE id = ?").run(new Date().toISOString(), String(code), done, run);
  }

  failed(stage?: string): string[] {
    const rows = stage
      ? this.db.prepare("SELECT DISTINCT qid FROM report WHERE ok = 0 AND stage = ? ORDER BY qid").all(stage)
      : this.db.prepare("SELECT DISTINCT qid FROM report WHERE ok = 0 ORDER BY qid").all();
    return rows.map((r) => String(r.qid));
  }

  ran(): Set<string> {
    return new Set(this.db.prepare("SELECT DISTINCT qid FROM report").all().map((r) => String(r.qid)));
  }

  /** the questions a convert was given and never reached (stopped: killed, the machine down), each with that run */
  pending(): Map<string, number> {
    return new Map(this.db.prepare("SELECT qid, run FROM pending ORDER BY qid").all().map((r) => [String(r.qid), Number(r.run)]));
  }

  /** each exported question's run and converter: the stamp its export's run started with (null: a run before stamps) */
  madeBy(): Map<string, { run: number; stamp: string | null }> {
    return new Map(this.db.prepare("SELECT report.qid AS qid, report.run AS run, run.stamp AS stamp FROM report LEFT JOIN run ON run.id = report.run WHERE report.stage = 'export' ORDER BY report.qid").all()
      .map((r) => [String(r.qid), { run: Number(r.run), stamp: (r.stamp as string | null) ?? null }]));
  }

  /** the questions the last `convert --sample` run converted (the reports it wrote), or null where none ran: the
   *  comparison's sample, as the reports' times the sample was chosen by have changed with it */
  sampled(): string[] | null {
    const last = this.db.prepare("SELECT MAX(id) AS id FROM run WHERE args LIKE 'convert %' AND args LIKE '%--sample%'").get() as { id: number | null };
    if (last.id === null) return null;
    return this.db.prepare("SELECT DISTINCT qid FROM report WHERE run = ? ORDER BY qid").all(last.id).map((r) => String(r.qid));
  }

  /** each question's own time in its last run, ms (document loading not counted) */
  costs(): Map<string, number> {
    return new Map(this.db.prepare("SELECT qid, SUM(ms) AS ms FROM time GROUP BY qid").all().map((r) => [String(r.qid), Number(r.ms)]));
  }

  reportsOf(qid: string): Report[] {
    return this.db.prepare("SELECT stage, ok, failures, counts FROM report WHERE qid = ? ORDER BY stage").all(qid).map((r) => ({
      stage: String(r.stage), ok: r.ok === 1, failures: JSON.parse(String(r.failures)), counts: JSON.parse(String(r.counts)) }));
  }

  close(): void {
    this.db.close();
  }
}
