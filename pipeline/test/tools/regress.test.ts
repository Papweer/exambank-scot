import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Snapshot, diffSnapshots, differences } from "../../tools/regress.ts";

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
