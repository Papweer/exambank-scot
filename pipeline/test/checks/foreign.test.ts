import { test } from "node:test";
import assert from "node:assert/strict";
import { foreignMaterial } from "../../checks/coverage.ts";

test("coverage: another question's material number in a question's words is listed, its own and a plain Q not", () => {
  const text = (id: string, s: string) => ({ id, t: "text", x: 0, y: 0, paras: [{ runs: [{ s }] }] });
  const q = (n: number, ...objs: object[]) => ({ source: { paper: "p", q: n }, pieces: { stem: { w: 100, h: 100, objects: objs } } }) as never;
  assert.deepEqual(foreignMaterial(q(2, text("o1", "Study Map Q2A and Diagram Q2B."), text("o2", "Q&A: QUEST"))), []);
  const got = foreignMaterial(q(2, text("o1", "Map Q1A"), text("o2", "Q2"), text("o3", "Maps Q1A and Q1B")));
  assert.equal(got.length, 1);                      // (one a question, its numbers named once)
  assert.deepEqual([got[0]!.code, got[0]!.ids, got[0]!.piece], ["foreign", ["o1", "o3"], "stem"]);
  assert.match(got[0]!.message, /\(Q1A, Q1B\)/);
});

test("coverage: a Q set with a script number, in the code face, or numbering a run of three with the question's own is not material", () => {
  const runs = (id: string, ...rs: object[]) => ({ id, t: "text", x: 0, y: 0, paras: [{ runs: rs }] });
  const q = (n: number, ...objs: object[]) => ({ source: { paper: "p", q: n }, pieces: { stem: { w: 100, h: 100, objects: objs } } }) as never;
  assert.deepEqual(foreignMaterial(q(13, runs("o1", { s: "charges Q" }, { s: "1", sub: 1 }, { s: " and Q" }, { s: "2", sub: 1 }))), []);
  assert.deepEqual(foreignMaterial(q(1, runs("o1", { s: "Q3", font: "code" }))), []);
  assert.deepEqual(foreignMaterial(q(2, runs("o1", { s: "from Q1 2018 to Q4 2019" }), runs("o2", { s: "Q2" }), runs("o3", { s: "Q3" }))), []);
  assert.equal(foreignMaterial(q(2, runs("o1", { s: "Map Q3A" }), runs("o2", { s: "Map Q4A" }))).length, 1);   // (no run with its own)
});
