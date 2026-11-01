import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Reports } from "../../run/reports.ts";
import { contentChange, contentOf } from "../../tools/content.ts";
import { Snapshot, contentReport, diffSnapshots, differences, runResults, summary } from "../../tools/regress.ts";

test("differences: numbers within the tolerance agree; the first paths are shown, all counted", () => {
  assert.deepEqual(differences({ a: 1.004, b: [1, 2] }, { a: 1, b: [1, 2] }, 0.01), { paths: [], count: 0 });
  const d = differences({ a: 1.5, b: [1, 2, 3], c: "x", gone: 1 }, { a: 1, b: [1, 9], c: "y" }, 0.01, 2);
  assert.equal(d.count, 5);
  assert.deepEqual(d.paths, [".a", ".b.length"]);
});

test("a snapshot diff names new, gone and differing items, and questions much slower", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "regress-"));
  const a = new Snapshot(path.join(dir, "a.sqlite"), true), b = new Snapshot(path.join(dir, "b.sqlite"), true);
  a.put("q", "x", { n: 1 }); b.put("q", "x", { n: 2 });
  a.put("q", "same", { v: Float64Array.from([1.5]) }); b.put("q", "same", { v: [1.5] });
  a.put("q", "gone", {}); b.put("q", "new", {});
  a.put("times", "x", { maths: 2, layout: 1 }); b.put("times", "x", { maths: 9, layout: 2 });
  const found = diffSnapshots(a, b, 0.01).map((d) => `${d.kind} ${d.key} ${d.how}`).sort();
  assert.deepEqual(found, ["q gone gone", "q new new", "q x differs", "times x slower: maths"]);
  a.close(); b.close();
  fs.rmSync(dir, { recursive: true });
});

test("a run's results on disk: each question's export, figure files, reports, comparison and review entry; a figure changed differs", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "regress-")), q = path.join(dir, "export", "q");
  const course = { path: { export: path.join(dir, "export"), reports: path.join(dir, "reports.sqlite") } } as Parameters<typeof runResults>[0];
  fs.mkdirSync(path.join(q, "x"), { recursive: true });
  fs.writeFileSync(path.join(q, "x.json"), '{"id":"x"}'); fs.writeFileSync(path.join(q, "x.work.json"), '{"objects":{}}');
  fs.writeFileSync(path.join(q, "x", "fig-0.svg"), "<svg/>");
  const db = new Reports(course.path.reports), run = db.begin("convert", 1);
  db.write(run, "x", [{ stage: "maths", ok: false, failures: [{ code: "maths-look", message: "m" }], counts: {} }], [["stage:maths", 3]]);
  db.compare(run, "x", { digest: "d", checker: "c1", frames: { "paper/stem": { words: { n: 2, bad: [{ id: "o1" }] } } } }, "d:w", "c1");
  db.todo(run, "x", { todo: { paper: { why: ["w"], malformed: ["m"], digest: "s" } } });
  db.close();
  const snap = new Snapshot(path.join(dir, "a.sqlite"), true), now = runResults(course);
  assert.deepEqual(now.keys().map(([k]) => k), ["compare", "question", "reports", "times", "todo"]);
  assert.equal((now.get("compare", "x") as { checker?: string }).checker, undefined);   // (the checker's stamp left out: code moves it)
  for (const [k, key] of now.keys()) snap.put(k, key, now.get(k, key));
  assert.deepEqual(Object.fromEntries(summary(now)), { words: 1, "fail-maths": 1, sides: 1, malformed: 1 });
  assert.deepEqual(diffSnapshots(snap, runResults(course), 0.01), []);
  fs.writeFileSync(path.join(q, "x", "fig-0.svg"), "<svg></svg>");
  assert.deepEqual(diffSnapshots(snap, runResults(course), 0.01).map((d) => [d.kind, d.key, d.paths]), [["question", "x", [".figures.fig-0.svg"]]]);
  snap.close();
  fs.rmSync(dir, { recursive: true });
});

const text = (...runs: unknown[]) => ({ t: "text", paras: [{ runs }] });
const question = (...objects: unknown[]) => ({ pieces: { a: { objects, source: [{ doc: "x" }] } }, maths: { tex: "typeset" } });

test("what a question says: a paragraph's runs read as one, a formula parting them; typesets and sources left out", () => {
  assert.deepEqual(contentOf(question(text({ s: "the wo" }, { s: "rd is" }, { tex: "x^2" }, { s: "here" }))), { tex: ["x^2"], words: ["the", "word", "is", "here"], texts: 1 });
});

test("a change: formulas and words each way, as many times as they differ; a line in pieces shows by its texts alone", () => {
  const a = question(text({ s: "a a b" }, { tex: "x" })), b = question(text({ s: "a c" }, { tex: "y" }));
  assert.deepEqual(contentChange("q", a, b), { id: "q", gone: ["x"], come: ["y"], wordsGone: ["a", "b"], wordsCome: ["c"], texts: [1, 1] });
  assert.equal(contentChange("q", a, a), null);
  assert.deepEqual(contentChange("q", question(text({ s: "a b" })), question(text({ s: "a" }), text({ s: "b" })))?.texts, [1, 2]);
});

test("a content report: changed, same, the same with other files, and questions gone or new", () => {
  const of = (o: Record<string, unknown>) => new Map(Object.entries(o).map(([k, v]) => [k, () => v as Record<string, unknown>]));
  const r = contentReport(of({ same: question(text({ s: "a" })), moved: { ...question(text({ s: "a" })), style: 1 }, other: question(text({ s: "a" })), gone: {} }),
    of({ same: question(text({ s: "a" })), moved: { ...question(text({ s: "a" })), style: 2 }, other: question(text({ s: "b" })), added: {} }));
  assert.deepEqual([r.changes.map((c) => c.id), r.same, r.otherwise, r.gone, r.added], [["other"], 1, 1, ["gone"], ["added"]]);
});
