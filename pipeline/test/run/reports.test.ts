import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { converterStamp, Reports } from "../../run/reports.ts";

test("reports: written per question and stage, queried for --failed, costs from own times", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reports-")), db = new Reports(path.join(dir, "reports.sqlite"));
  try {
    const run = db.begin("convert --course x", 3);
    db.write(run, "q1", [{ stage: "spec", ok: true, failures: [], counts: { regions: 3 } }], [["spec", 2], ["frames", 5]]);
    db.write(run, "q2", [{ stage: "spec", ok: false, failures: [{ code: "thrown", message: "boom", at: "spec" }], counts: {} },
      { stage: "frames", ok: true, failures: [], counts: {} }], [["spec", 1]]);
    db.docs(run, [["modern_2024_paper", 400]]);
    db.end(run, 1, 2);
    assert.deepEqual(db.failed(), ["q2"]);
    assert.deepEqual(db.failed("frames"), []);
    assert.deepEqual([...db.ran()].sort(), ["q1", "q2"]);
    assert.deepEqual(db.costs(), new Map([["q1", 7], ["q2", 1]]));
    assert.deepEqual(db.reportsOf("q2")[1], { stage: "spec", ok: false, failures: [{ code: "thrown", message: "boom", at: "spec" }], counts: {} });
    // a question run again: its report replaced, its times those of this run only
    const again = db.begin("convert --failed", 1);
    db.write(again, "q2", [{ stage: "spec", ok: true, failures: [], counts: {} }], [["spec", 3]]);
    assert.deepEqual(db.failed(), []);
    assert.equal(db.costs().get("q2"), 3);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true });
  }
});

test("reports: the comparison's sample is the last sample convert's questions, whatever their times since", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reports-")), db = new Reports(path.join(dir, "reports.sqlite"));
  try {
    assert.equal(db.sampled(), null);
    const s = db.begin("convert --course x --sample --workers 6", 2), ok = [{ stage: "spec", ok: true, failures: [], counts: {} }];
    db.write(s, "q1", ok, [["spec", 9]]); db.write(s, "q3", ok, [["spec", 1]]); db.end(s, 0, 2);
    const ids = db.begin("convert --course x q2", 1);
    db.write(ids, "q2", ok, [["spec", 50]]); db.end(ids, 0, 1);
    assert.deepEqual(db.sampled(), ["q1", "q3"]);
  } finally { db.close(); fs.rmSync(dir, { recursive: true }); }
});

test("reports: a question no longer in its course goes from every table, and is named", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reports-")), db = new Reports(path.join(dir, "reports.sqlite"));
  try {
    const run = db.begin("convert --course x", 2);
    for (const q of ["kept", "left"]) { db.write(run, q, [{ stage: "spec", ok: false, failures: [], counts: {} }], [["spec", 2]]); db.todo(run, q, { todo: {} }); db.compare(run, q, {}, null, "c"); }
    db.end(run, 0, 2);
    assert.deepEqual(db.retire(["kept"]), ["left"]);
    assert.deepEqual([...db.todos().keys()], ["kept"]);
    assert.deepEqual(db.failed(), ["kept"]);
    assert.deepEqual([...db.digests().compared.keys()], ["kept"]);
    assert.deepEqual([...db.costs().keys()], ["kept"]);
    assert.deepEqual(db.retire(["kept"]), []);
  } finally { db.close(); fs.rmSync(dir, { recursive: true }); }
});

test("reports: a stopped convert leaves what it never reached pending, and each export names its run's converter", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reports-")), db = new Reports(path.join(dir, "reports.sqlite"));
  try {
    const ok = [{ stage: "export", ok: true, failures: [], counts: {} }];
    const run = db.begin("convert --course x", 3, ["q1", "q2", "q3"]);
    db.write(run, "q1", ok, [], "d1");                // (then killed: no end)
    assert.deepEqual(db.pending(), new Map([["q2", run], ["q3", run]]));
    assert.deepEqual(db.madeBy(), new Map([["q1", { run, stamp: converterStamp() }]]));
    const again = db.begin("convert --failed", 2, ["q2", "q3"]);
    db.write(again, "q2", ok, [], "d2"); db.write(again, "q3", ok, [], "d3"); db.end(again, 0, 2);
    assert.deepEqual(db.pending(), new Map());
    assert.deepEqual([...db.madeBy().values()].map((m) => m.run), [run, again, again]);
    db.begin("convert --course x", 1, ["q4"]);
    assert.deepEqual(db.retire(["q1", "q2", "q3"]), ["q4"]);
    assert.deepEqual(db.pending(), new Map());
  } finally { db.close(); fs.rmSync(dir, { recursive: true }); }
});
