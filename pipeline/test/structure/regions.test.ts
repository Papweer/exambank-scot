import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { ItemKind, Why } from "../../structure/claims.ts";
import { claimSide } from "../../structure/region.ts";
import { membership } from "../../structure/regions.ts";

const boxes = (...bs: number[][]) => ({ n: bs.length, box: Float64Array.from(bs.flat()) });
const page = (glyphs: number[][], pictures: number[][] = []) =>
  ({ index: 2, w: 600, h: 800, glyphs: boxes(...glyphs), drawings: boxes(), pictures: boxes(...pictures) }) as never;
const pieces = [{ regions: [{ page: 2, rect: [0, 100, 600, 200] }] }, { regions: [{ page: 2, rect: [0, 200, 600, 300] }] }];

test("membership: by centre; on a shared edge the earlier piece; just outside, the nearest; further, none", () => {
  const m = membership([page([[10, 140, 20, 150], [10, 250, 20, 260], [10, 195, 20, 205], [10, 299, 20, 302.5], [10, 302, 20, 306], [10, 96, 20, 101]])], pieces).get(2)!;
  assert.deepEqual([...m.glyph], [0, 1, 0, 1, -1, 0]);
});

test("membership: a page-sized picture goes to the region holding its centre", () => {
  const m = membership([page([], [[-20, -20, 620, 520]])], pieces).get(2)!;
  assert.deepEqual([...m.picture], [1]);
});

test("membership: just past a region's foot, inside the next question's region, is never the nearest region's (AH Mathematics 2026 P1 Q2)", () => {
  const next = [{ page: 2, rect: [0, 300, 600, 400] }];
  const m = membership([page([[10, 295, 20, 299], [10, 299, 20, 302.5]])], pieces, next).get(2)!;
  assert.deepEqual([...m.glyph], [1, -1]);     // (a centre in the region kept; one 0.75 pt past it, in the next question's, not taken)
});

test("a section's heading in the index's region is its content (N5 Graphic Communication 2019 Q6's table rows \"Section 1\" to \"Section 4\")", () => {
  const ctx = new QuestionContext(loadCourse("n5-graphic-communication"), "modern_2019_p1_q6", workerEnv()), s = claimSide(ctx, "paper"), g = ctx.page(s.doc, 23).glyphs;
  const labels = Array.from({ length: g.n }, (_, k) => k).filter((k) => g.box[4 * k]! > 148 && g.box[4 * k + 2]! < 194 && g.box[4 * k + 1]! > 500 && g.box[4 * k + 3]! < 585 && g.c[k]!.trim());
  assert.equal(labels.map((k) => g.c[k]).join(""), "Section1Section2Section3Section4");
  assert.ok(labels.every((k) => s.claims.why(ItemKind.GLYPH, 23, k) !== Why.FURNITURE));
});
