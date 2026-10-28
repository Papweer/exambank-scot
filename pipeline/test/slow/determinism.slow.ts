// (slow, opt-in: npm run test:slow) Every eighth question of a course converted with one worker and with four: every
// export file and every report the same, byte for byte (docs/converter/run_and_tools.md, "Tests"). Each run writes into
// a temporary folder of its own (PIPELINE_OUT), the course's caches shared: the course's export and reports untouched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { loadCourse } from "../../core/course.ts";
import { ROOT } from "../../core/root.ts";

const COURSE = "n5-design-and-manufacture";

function run(workers: number, out: string): { files: Map<string, string>; reports: Map<string, string> } {
  const env = { ...process.env, PIPELINE_OUT: out }, ids = loadCourse(COURSE).ids().filter((_, k) => k % 8 === 0);
  fs.mkdirSync(path.join(out, COURSE), { recursive: true });
  const r = spawnSync(process.execPath, [path.join(ROOT, "pipeline", "run", "cli.ts"), "convert", "--course", COURSE, "--workers", String(workers), ...ids], { encoding: "utf8", timeout: 600_000, env });
  assert.equal(r.status, r.status === 1 ? 1 : 0, r.stderr);   // (a check failing is a report like another)
  const files = new Map<string, string>(), dir = path.join(out, COURSE, "export", "q");
  for (const id of ids) for (const f of [`${id}.json`, `${id}.work.json`, ...(fs.existsSync(path.join(dir, id)) ? fs.readdirSync(path.join(dir, id)).map((x) => `${id}/${x}`) : [])])
    files.set(f, crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex"));
  const db = new DatabaseSync(path.join(out, COURSE, "reports.sqlite"), { readOnly: true }), reports = new Map<string, string>();
  for (const row of db.prepare("SELECT qid, stage, ok, failures, counts, digest FROM report").all() as { qid: string; stage: string; ok: number; failures: string; counts: string; digest: string | null }[])
    if (ids.includes(row.qid as never)) reports.set(`${row.qid}/${row.stage}`, `${row.ok} ${row.failures} ${row.counts} ${row.digest}`);
  db.close();
  return { files, reports };
}

test("determinism: one worker and four make the same export and reports", { timeout: 1_300_000 }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "determinism-"));
  try {
    const a = run(1, path.join(tmp, "one")), b = run(4, path.join(tmp, "four"));
    assert.ok(a.files.size > 0 && a.reports.size > 0);
    const sorted = (m: Map<string, string>) => [...m].sort((x, y) => (x[0] < y[0] ? -1 : 1));   // (rows land in the order results arrive)
    assert.deepEqual(sorted(b.files), sorted(a.files));
    assert.deepEqual(sorted(b.reports), sorted(a.reports));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
