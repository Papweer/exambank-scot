import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { asMove, boxed, found, patchesOf, replacedFormulas, withSet, type Patch } from "../../assemble/patches.ts";
import type { QuestionContext } from "../../run/context.ts";

/** a course of one question whose patches.json holds these */
const ctxOf = (patches: Patch[]): QuestionContext => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "patches-"));
  fs.writeFileSync(path.join(dir, "patches.json"), JSON.stringify({ q1: patches }));
  return { course: { dir }, spec: () => ({ id: "q1" }) } as unknown as QuestionContext;
};

test("patches: a found run or a box, each with only what it can take", () => {
  const run: Patch = { side: "ms", piece: "a", text: "\\dfrac{1}{x}", runs: [{ tex: "\\dfrac{1}{y}" }], why: "a misprint" };
  const box: Patch = { side: "paper", page: 2, box: [1, 2, 3, 4], move: [0, -3], why: "out of place" };
  const ps = patchesOf(ctxOf([run, box]));
  assert.deepEqual(ps.map((p) => [found(p), boxed(p)]), [[true, false], [false, true]]);
  assert.deepEqual(asMove(ps[1] as never), { side: "paper", page: 2, box: [1, 2, 3, 4], dx: 0, dy: -3, why: "out of place" });
  assert.deepEqual([...replacedFormulas(ctxOf([run, box]))], ["ms|a|\\dfrac{1}{x}"]);
  const read: Patch[] = [{ side: "paper", page: 3, box: [1, 2, 3, 4], table: false, why: "a pedigree" }, { side: "ms", page: 3, box: [1, 2, 3, 4], add: "upright", why: "a rule dropped" }];
  assert.equal(patchesOf(ctxOf(read)).length, 2);
});

test("patches: one of the wrong form fails, never applies", () => {
  for (const bad of [
    { side: "paper", page: 1, box: [0, 0, 1, 1], runs: [], why: "runs need a found run" },
    { side: "paper", piece: "a", text: "x", move: [1, 0], why: "a move needs a box" },
    { side: "paper", piece: "a", text: "x", page: 1, box: [0, 0, 1, 1], set: { font: "serif" }, why: "two ways of saying what" },
    { side: "paper", page: 1, box: [0, 0, 1, 1], move: [1, 0], remove: true, why: "move or remove" },
    { side: "paper", page: 1, box: [0, 0, 1, 1], why: "nothing to do" },
    { side: "paper", page: 1, box: [0, 0, 1, 1], remove: true },
    { side: "paper", piece: "a", text: "x", table: false, why: "no table needs a box" },
    { side: "paper", page: 1, box: [0, 0, 1, 1], table: true, why: "a table is not made by hand" },
    { side: "ms", piece: "a", text: "x", add: true, why: "add needs a box" },
    { side: "ms", page: 1, box: [0, 0, 1, 1], table: false, add: true, why: "table or add" },
    { side: "ms", page: 1, box: [0, 0, 1, 1], add: "across", why: "add takes true, upright or level" },
  ]) assert.throws(() => patchesOf(ctxOf([bad as Patch])), /patches\.json q1/);
});

test("patches: set takes a run property on, or off with null (the house face)", () => {
  assert.deepEqual(withSet({ s: "x", font: "serif" }, { font: null } as never), { s: "x" });
  assert.deepEqual(withSet({ s: "x" }, { font: "serif" }), { s: "x", font: "serif" });
});
