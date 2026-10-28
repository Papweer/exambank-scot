import { test } from "node:test";
import assert from "node:assert/strict";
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
