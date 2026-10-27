import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { pageInk } from "../../checks/ink.ts";
import { Furn } from "../../measures/furniture.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";

const env = workerEnv();
const inkOf = (cid: string, qid: string, src: string, p: number, leave: number[] = []) => {
  const ctx = new QuestionContext(loadCourse(cid), qid as never, env), fu = ctx.measures(src as never).furniture[p]!;
  return { ctx, blobs: pageInk(ctx, src as never, p, { glyph: (k) => fu.glyph[k] === Furn.HIDDEN, drawing: (d) => fu.drawing[d] === Furn.HIDDEN || leave.includes(d) }) };
};

test("lost ink: none where the page model holds the print (a glyph printed twice, a masked shading, a character from pieces)", () => {
  assert.deepEqual(inkOf("higher-physics", "old_higher_2010_p1_q9", "old_higher_2010_paper", 5).blobs, []);   // ("6 Ω" over a white box)
  assert.deepEqual(inkOf("n5-graphic-communication", "modern_2023_p1_q2", "modern_2023_paper", 11).blobs, []);   // (gradients under masks)
  assert.deepEqual(inkOf("ah-chemistry", "old_ah_2009_p1_q14", "old_ah_2009_paper", 4).blobs, []);   // (⇌ from MT Extra's pieces)
});

test("lost ink: a drawing the page model left out is a blob at its place", () => {
  const { ctx } = inkOf("higher-physics", "old_higher_2010_p1_q9", "old_higher_2010_paper", 5), ds = ctx.page("old_higher_2010_paper" as never, 5).drawings;
  let d = 0;                                          // (the page's longest stroked line)
  for (let e = 0; e < ds.n; e++) if (ds.stroke[e]! >= 0 && ds.box[4 * e + 2]! - ds.box[4 * e]! > ds.box[4 * d + 2]! - ds.box[4 * d]!) d = e;
  const { blobs } = inkOf("higher-physics", "old_higher_2010_p1_q9", "old_higher_2010_paper", 5, [d]), b = ds.box.subarray(4 * d, 4 * d + 4);
  assert.ok(blobs.length > 0);                       // (its ink, in pieces where other ink crosses it, all within its box)
  assert.ok(blobs.every((x) => x.box[0] >= b[0]! - 1 && x.box[2] <= b[2]! + 1 && x.box[1] >= b[1]! - 1 && x.box[3] <= b[3]! + 1), JSON.stringify({ blobs, box: [...b] }));
});
