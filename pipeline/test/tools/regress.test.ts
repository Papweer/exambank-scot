import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Snapshot, cause, diffSnapshots, differences, joinWork, splitWork } from "../../tools/regress.ts";

test("a question's working keys come apart by object id (by path where an id repeats) and go back", () => {
  const q = { id: "q1", _reset: { ok: 1 }, pieces: { stem: { _space: 18, objects: [{ id: "o1", _at: [0, 1], from: [2, 3], text: "a" },
    { id: "o2", children: [{ id: "o2", _at: [5] }], runs: [{ t: "x", _ph: { w: 3 } }] }] } } };
  const [plainQ, work] = splitWork(q);
  assert.deepEqual(Object.keys(work).sort(), ["o1", "pieces.stem", "pieces.stem.objects[1].children[0]", "pieces.stem.objects[1].runs[0]", "q1"]);
  assert.deepEqual(work.o1, { _at: [0, 1], from: [2, 3] });
  assert.ok(!JSON.stringify(plainQ).includes("_"));
  assert.deepEqual(joinWork(plainQ, work), q);
});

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

test("cause keeps what failures of one kind share (convert.py's rules, its outputs)", () => {
  assert.equal(cause("o14 sized differently: 12.5 pt against 11 pt in paper p3"), "sized differently");
  assert.equal(cause("table: leaves its cell 'B' by 3.2 pt"), "table: leaves its cell by");
  assert.equal(cause("crop: o3 4 pt over"), "crop: pt over");
});
