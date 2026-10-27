import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewEntry } from "../../run/review.ts";
import type { Report } from "../../run/stages.ts";

const q = { id: "modern_2024_p1_q1", source: { paper: "modern_2024_paper", ms: "modern_2024_ms" }, pieces: { stem: { objects: [] } }, ms: { q: { objects: [] } }, style: {}, ms_style: {} };
const ok = (stage: string): Report => ({ stage, ok: true, failures: [], counts: {} });
const checks = () => new Map(["coverage", "layout", "spacing", "structure", "reset", "maths"].map((s) => [s, ok(s)] as const));

test("review: a stage that threw (no side) is on both sides, as a reason and as malformed", () => {
  const reports = checks();
  reports.set("export", { stage: "export", ok: false, counts: {}, failures: [{ code: "thrown", message: "boom", at: "question" }] });
  const e = reviewEntry(q as never, {}, reports);
  for (const side of ["paper", "ms"]) {
    assert.ok(e.todo[side]!.why.includes("conversion failed in export at question: boom"), JSON.stringify(e.todo[side]));
    assert.deepEqual(e.todo[side]!.malformed, ["conversion failed in export at question: boom"]);
  }
});

test("review: a clean side has no reason but that it was not compared", () => {
  const e = reviewEntry(q as never, {}, checks());
  assert.deepEqual([e.todo.paper!.why, e.todo.paper!.malformed], [["not compared"], undefined]);
});

test("review: a maths reason names its formulas, LaTeX and measure, and marks each where the page sets it", () => {
  const withFormula = { ...q, ms_style: { size: 11, lf: 1.2, ps: 5.65, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 } },
    ms: { b: { objects: [{ t: "text", id: "o5", x: 10, y: 20, w: 200, h: 14, paras: [{ runs: [{ s: "v = " }, { tex: "({-}9\\cdot8)t" }] }] }] } } };
  const reports = checks();
  reports.set("maths", { stage: "maths", ok: false, counts: {}, failures: [{ code: "maths-place", side: "ms", piece: "b", text: "({-}9\\cdot8)t",
    message: "p2 [184,217,218,229] drawn 1.11 times as wide; \"t\" -0.29 em along from where printed" }] });
  const ms = reviewEntry(withFormula as never, {}, reports).todo.ms!;
  assert.ok(ms.why.includes("maths: 1 formula set off their print: ({-}9\\cdot8)t (drawn 1.11 times as wide; \"t\" -0.29 em along from where printed)"), JSON.stringify(ms.why));
  assert.equal(ms.marks?.length, 1);
  assert.equal(ms.marks![0]!.piece, "b");
  assert.ok(ms.marks![0]!.box[0]! > 10, `the formula's own box, after "v = ": ${ms.marks![0]!.box}`);
});
