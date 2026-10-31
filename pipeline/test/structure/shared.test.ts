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

test("merged: a figure's axis through the parts' borders, no table's: nothing beside it is cut (old Higher Mathematics 2009 Q21, its axis 5 pt into part b, 2007 Q5)", () => {
  const paper = (id: string) => { const c = new QuestionContext(loadCourse("higher-mathematics"), id as never, env), s = c.spec(); return sharedGroups(c, `${s.paper}_paper`, s.pieces).groups.flat().map((k) => s.pieces[k]!.key); };
  assert.deepEqual(paper("old_higher_2007_p2_q5"), ["stem", "a", "b", "c"]);
  assert.ok(paper("old_higher_2009_p1_q21").includes("b"));
  assert.deepEqual(paper("modern_2021_p1_q12"), []);   // (|BC|'s bars, a line tall, 3 pt past a border)
});
