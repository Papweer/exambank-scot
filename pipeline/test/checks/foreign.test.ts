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
