// (slow, opt-in: npm run test:slow) The seeded-fault suite (, Batch 1): each
// seed is one fault in one question's export, on a side the review list holds clean, written as fixed edits to its JSON
// (seeds.json: a digit, a letter, a word mid-text or last in each frame class, a digit in a script, a formula's glyph
// swapped, a part's or the question's marks, a scheme frame's foot cut, a bold word drawn regular, a figure's dark outline
// lost beside a grey fill). Every seeded question and a few clean controls
// are compared again (--force) on a private copy (PIPELINE_OUT: the export, the reports and the captures), and each
// seeded side's review entry is read. A seed's `flagged` is what the checks did when it was recorded, so the file holds
// today's rates; a rule that lands turns its seeds' to true. SEEDS_RECORD=1 writes the outcomes into seeds.json instead
// of asserting them; SEEDS_KEEP=1 keeps each course's private copy (its path printed) to look at with comparesheet.ts.
// Runs on the run machine: it draws about 200 questions in Chromium.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { loadCourse } from "../../core/course.ts";
import { ROOT } from "../../core/root.ts";

type Key = string | number;
type Edit = { at: Key[]; op: "text"; find: string; nth: number; replace: string } | { at: Key[]; op: "set"; from: unknown; to: unknown } | { at: Key[]; op: "drop"; ids: string[] }
  | { file: string; op: "text"; find: string; nth: number; replace: string };   // (file: a figure file of the question's folder)
interface Seed { course: string; id: string; side: "paper" | "ms"; cls: string; kind: string; what: string; edits: Edit[]; flagged: boolean | null }
interface Fixture { seeds: Seed[]; controls: Record<string, string[]> }

const FILE = path.join(import.meta.dirname, "seeds.json");

/** the nth occurrence of find in s replaced, refusing a text that no longer holds it (the export moved on: pick again) */
function replaced(s: string, find: string, nth: number, by: string, where: string): string {
  let i = -1;
  for (let n = 0; n <= nth; n++) { i = s.indexOf(find, i + 1); assert.ok(i >= 0, `${where} no longer holds what the seed changes`); }
  return s.slice(0, i) + by + s.slice(i + find.length);
}

/** an edit applied to a question's JSON, refusing one whose text or value is not as recorded (the export moved on: pick again) */
function apply(q: unknown, e: Exclude<Edit, { file: string }>, where: string): void {
  let at = q as Record<Key, unknown>;
  for (const k of e.at.slice(0, -1)) at = at[k] as Record<Key, unknown>;
  const last = e.at[e.at.length - 1]!, now = at?.[last];
  if (e.op === "set") { assert.deepEqual(now, e.from, `${where}: ${e.at.join(".")} is not as recorded`); at[last] = e.to; return; }
  if (e.op === "drop") {
    const objs = now as { id: string }[], gone = new Set(e.ids);
    assert.equal(objs.filter((o) => gone.has(o.id)).length, gone.size, `${where}: ${e.at.join(".")} lacks an object to drop`);
    at[last] = objs.filter((o) => !gone.has(o.id));
    return;
  }
  at[last] = replaced(now as string, e.find, e.nth, e.replace, `${where}: ${e.at.join(".")}`);
}

/** a course's seeds and controls compared on a private copy -> each question's review entry by side */
function compared(course: string, seeds: readonly Seed[], controls: readonly string[]): Map<string, Record<string, { why: string[] }>> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "seeds-")), c = loadCourse(course), dir = path.join(tmp, course), q = path.join(dir, "export", "q");
  try {
    fs.mkdirSync(q, { recursive: true });
    const live = new DatabaseSync(c.path.reports, { readOnly: true });
    live.exec(`VACUUM INTO '${path.join(dir, "reports.sqlite")}'`);
    live.close();
    const ids = [...new Set([...seeds.map((s) => s.id), ...controls])].sort(), from = path.join(c.path.export, "q");
    for (const id of ids) for (const f of [`${id}.json`, `${id}.work.json`, id]) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(q, f), { recursive: true });
    for (const s of seeds) {
      const file = path.join(q, `${s.id}.json`), json = JSON.parse(fs.readFileSync(file, "utf8"));
      for (const e of s.edits) {
        if ("file" in e) { const f = path.join(q, s.id, e.file); fs.writeFileSync(f, replaced(fs.readFileSync(f, "utf8"), e.find, e.nth, e.replace, `${course} ${s.id} ${e.file}`)); }
        else apply(json, e, `${course} ${s.id}`);
      }
      fs.writeFileSync(file, JSON.stringify(json));
    }
    const r = spawnSync(process.execPath, [path.join(ROOT, "pipeline", "run", "cli.ts"), "compare", "--course", course, "--force", "--workers", "6", ...ids],
      { encoding: "utf8", timeout: 600_000, env: { ...process.env, PIPELINE_OUT: tmp } });
    assert.ok(r.status === 0 || r.status === 1, `${course}: compare exited ${r.status}: ${r.stderr.slice(-2000)}`);
    const db = new DatabaseSync(path.join(dir, "reports.sqlite"), { readOnly: true });
    const out = new Map(db.prepare("SELECT qid, body FROM todo").all().map((row) => [String(row.qid), (JSON.parse(String(row.body)) as { todo: Record<string, { why: string[] }> }).todo]));
    db.close();
    return out;
  } finally {
    if (process.env.SEEDS_KEEP === "1") process.stdout.write(`${course}: kept in ${tmp}\n`);
    else fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test("seeded faults: each seed flagged as recorded, each clean control left clean", { timeout: 1_800_000 }, () => {
  const fx = JSON.parse(fs.readFileSync(FILE, "utf8")) as Fixture, record = process.env.SEEDS_RECORD === "1";
  const rates = new Map<string, [number, number]>(), wrong: string[] = [];
  for (const course of Object.keys(fx.controls)) {
    const mine = fx.seeds.filter((s) => s.course === course), got = compared(course, mine, fx.controls[course]!);
    for (const id of fx.controls[course]!) for (const [side, t] of Object.entries(got.get(id) ?? {})) if (t.why.length) wrong.push(`${course} ${id} ${side} (a control): ${t.why[0]}`);
    for (const s of mine) {
      const flagged = (got.get(s.id)?.[s.side]?.why.length ?? 0) > 0, k = `${s.cls} ${s.kind}`, r = rates.get(k) ?? [0, 0];
      rates.set(k, [r[0] + (flagged ? 1 : 0), r[1] + 1]);
      if (record) s.flagged = flagged;
      else if (flagged !== s.flagged) wrong.push(`${course} ${s.id} ${s.side} ${k} (${s.what}): ${flagged ? "now flagged" : "no longer flagged"}`);
    }
  }
  process.stdout.write([...rates].sort().map(([k, [f, n]]) => `${k}: ${f}/${n}`).join("\n") + "\n");
  if (record) fs.writeFileSync(FILE, JSON.stringify(fx, null, 1) + "\n");
  assert.deepEqual(wrong, []);
});
