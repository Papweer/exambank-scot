import { test } from "node:test";
import assert from "node:assert/strict";
import { dropped, movedExtent, opsIn, shifts, type Move } from "../../assemble/moves.ts";
import { Op } from "../../pdf/trace.ts";
import type { PageModel } from "../../pdf/page.ts";
import type { RawPage } from "../../pdf/trace.ts";

// a page: a picture (op 2) under its own clip (op 1, window 1), a text op (3) with one glyph inside the box and one out,
// a drawing (op 4) wholly inside
const pg = {
  glyphs: { n: 2, op: Int32Array.from([3, 3]), ink: Float64Array.from([110, 110, 115, 120, 300, 110, 305, 120]) },
  drawings: { n: 1, op: Int32Array.from([4]), op2: Int32Array.from([-1]), box: Float64Array.from([120, 130, 140, 131]) },
  pictures: { n: 1, op: Int32Array.from([2]), full: Float64Array.from([100, 100, 200, 150]) },
} as unknown as PageModel;
const raw = {
  ops: { n: 5, kind: Uint8Array.from([Op.FILL_PATH, Op.CLIP_PATH, Op.FILL_IMAGE, Op.FILL_TEXT, Op.FILL_PATH]), window: Int32Array.from([0, 1, 1, 1, 0]) },
  windows: Float64Array.from([-Infinity, -Infinity, Infinity, Infinity, 100, 100, 200, 150]),
} as unknown as RawPage;
const move: Move = { side: "paper", page: 0, box: [100, 100, 200, 150], dx: 0, dy: -10, why: "" };

test("moves: an op every item of which lies in the box moves, its clip with it; an op reaching out of it does not", () => {
  const ops = shifts(opsIn(pg, raw, [move]));
  assert.deepEqual([...ops.keys()].sort(), [1, 2, 4]);
  assert.deepEqual(ops.get(2), [0, -10]);
  assert.deepEqual(movedExtent(pg, ops), [100, 90, 200, 140]);
  assert.equal(opsIn(pg, raw, []).size, 0);
});

test("moves: a drop's ops are left out, never moved; a move beside it still moves its own", () => {
  const drop: Move = { side: "paper", page: 0, box: [119, 129, 141, 132], dx: 0, dy: 0, drop: true, why: "" };
  const ops = opsIn(pg, raw, [drop, move]);
  assert.deepEqual([...dropped(ops)], [4]);
  assert.deepEqual([...shifts(ops).keys()].sort(), [1, 2]);
});
