import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { mergePieces, sharedGroups } from "../../structure/shared.ts";

const env = workerEnv();
const groups = (course: string, id: string) => {
  const ctx = new QuestionContext(loadCourse(course), id as never, env), ps = ctx.spec().msPieces;
  return sharedGroups(ctx, ps[0]!.regions[0]!.doc, ps).groups.map((g) => g.map((k) => ps[k]!.key));
};

test("shared: parts merge where a picture or one cell crosses their border, and nowhere else", () => {
  assert.deepEqual(groups("higher-graphic-communication", "modern_2016_p1_q1"), [["f.i", "f.ii"]]);          // (a picture across the rows)
  assert.deepEqual(groups("n5-graphic-communication", "modern_2024_p1_q2"), [["h.i", "h.ii", "h.iii", "h.iv"]]);   // (one cell for four parts)
  assert.deepEqual(groups("n5-computing-science", "modern_2015_p1_q16"), []);                                 // (a light rule between)
  assert.deepEqual(groups("higher-graphic-communication", "modern_2025_p1_q5"), []);
});

test("shared: a merged piece takes its parts' regions, meeting ones as one, under its first key", () => {
  const ctx = new QuestionContext(loadCourse("n5-graphic-communication"), "modern_2024_p1_q2" as never, env), ps = ctx.spec().msPieces;
  const { pieces, same } = mergePieces(ps, sharedGroups(ctx, ps[0]!.regions[0]!.doc, ps).groups);
  assert.equal(pieces.length, ps.length - 3);
  const h = pieces.find((p) => p.key === "h.i")!;
  assert.equal(h.regions.length, 1);
  assert.deepEqual([...same], [["h.ii", "h.i"], ["h.iii", "h.i"], ["h.iv", "h.i"]]);
});
