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
