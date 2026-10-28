import { test } from "node:test";
import assert from "node:assert/strict";
import { and, andNot, at, blobs, count, crop, dilate, mask, or, place, shift, type Mask, type Plane, rectMask } from "../../look/ink.ts";

/** a plane from rows of "#" (ink) and "." */
const plane = (rows: string[]): Plane => {
  const w = rows[0]!.length, h = rows.length, data = new Uint8Array(w * h);
  rows.forEach((r, y) => { for (let x = 0; x < w; x++) data[y * w + x] = r[x] === "#" ? 0 : 255; });
  return { w, h, data };
};
const rows = (m: Mask) => Array.from({ length: m.h }, (_, y) => Array.from({ length: m.w }, (_, x) => (at(m, x, y) ? "#" : ".")).join(""));
/** random ink, none within margin of the edge */
const random = (w: number, h: number, share: number, seed: number, margin = 0): Mask => {
  let s = seed;
  const next = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32);
  const p: Plane = { w, h, data: new Uint8Array(w * h) };
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = Math.floor(i / w), inside = x >= margin && y >= margin && x < w - margin && y < h - margin;
    p.data[i] = next() < share && inside ? 0 : 255;
  }
  return mask(p);
};
const naive = (m: Mask, f: (x: number, y: number) => boolean) => Array.from({ length: m.h }, (_, y) => Array.from({ length: m.w }, (_, x) => (f(x, y) ? "#" : ".")).join(""));

test("crop: white past the plane's edge, never wrapping into the next row", () => {
  const p = plane(["...#", "#...", "...."]), c = crop(p, [2, 0, 4, 2], 1);
  assert.deepEqual([c.w, c.h], [4, 4]);
  assert.deepEqual(rows(mask(c)), ["....", "..#.", "....", "...."]);
  assert.deepEqual(rows(mask(crop(p, [-2, -1, 1, 2]))), ["...", "...", "..#"]);
});

test("mask: ink darker than the threshold, rows not a whole number of words", () => {
  const p: Plane = { w: 70, h: 2, data: new Uint8Array(140).fill(255) };
  p.data[31] = 100; p.data[32] = 139; p.data[69] = 140; p.data[70] = 0;
  const m = mask(p);
  assert.equal(m.stride, 3);
  assert.deepEqual([at(m, 31, 0), at(m, 32, 0), at(m, 69, 0), at(m, 0, 1)], [true, true, false, true]);
  assert.equal(count(mask(p, 220)), 4);
});

test("shift and dilate: as the naive ones, across word edges, never wrapping", () => {
  for (const [w, h] of [[70, 9], [32, 5], [5, 4], [97, 3]] as const) {
    const m = random(w, h, 0.08, w * 31 + h);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [31, 1], [-33, -2], [64, 0], [-70, 0], [3, 9]] as const) {
      assert.deepEqual(rows(shift(m, dx, dy)), naive(m, (x, y) => at(m, x - dx, y - dy)), `${w}×${h} by ${dx}, ${dy}`);
    }
    for (const [rx, ry] of [[1, 1], [2, 0], [0, 3], [5, 2], [33, 1]] as const) {
      const want = naive(m, (x, y) => { for (let v = -ry; v <= ry; v++) for (let u = -rx; u <= rx; u++) if (at(m, x + u, y + v)) return true; return false; });
      const d = dilate(m, rx, ry);
      assert.deepEqual(rows(d), want, `${w}×${h} by ${rx}, ${ry}`);
      assert.equal(count(d), want.join("").split("#").length - 1);
    }
  }
});

test("place: the offset that explains everything, nearest first; else the best, with what is left", () => {
  const a = random(60, 30, 0.1, 7, 4), b = shift(a, 3, -1);
  const p = place(a, b, { dx: 6, dy: 2, tol: 0 });
  assert.deepEqual([p.dx, p.dy, p.cost], [-3, 1, 0]);
  const near = place(a, shift(a, 1, 0), { dx: 6, dy: 2, tol: 1 });
  assert.deepEqual([near.dx, near.dy, near.cost], [0, 0, 0]);
  const c = plane(["..........", "..##......", "..##......", ".........."]), d = plane(["..........", "......##..", "......##..", "........#."]);
  const q = place(mask(c), mask(d), { dx: 5, dy: 1, tol: 0 });
  assert.deepEqual([q.dx, q.dy, q.cost, q.ink], [-4, 0, 1, 9]);
  assert.deepEqual(rows(q.unexplained), ["..........", "..........", "..........", "....#....."]);
});

test("place: a dense word of 1,400 ink pixels in about a millisecond", () => {
  const a = random(70, 40, 0.55, 3, 2), b = shift(a, 2, 1);
  assert.ok(count(a) > 1300);
  const t0 = performance.now(), n = 50;
  for (let i = 0; i < n; i++) place(a, b, { dx: 6, dy: 2, tol: 2 });
  const ms = (performance.now() - t0) / n;
  assert.ok(ms < 3, `${ms.toFixed(2)} ms a placement`);
});

test("blobs: 8-connected pieces, joined where their labels meet, small ones dropped", () => {
  const m = mask(plane([
    "#.#...##",
    "#.#....#",
    "###...#.",
    ".....#..",
    "##......",
  ]));
  assert.deepEqual(blobs(m), [
    { area: 7, box: [0, 0, 3, 3] },
    { area: 5, box: [5, 0, 8, 4] },
    { area: 2, box: [0, 4, 2, 5] },
  ]);
  assert.deepEqual(blobs(m, 3).map((b) => b.area), [7, 5]);
});

test("ink: a rectangle mask is the rectangle cut to the mask, nothing for one beside it (left of row 0 too)", () => {
  assert.equal(count(rectMask(20, 10, 2.5, 1, 3, 2)), 4 * 2);    // (partial pixels in: x 2-5, y 1-2)
  assert.equal(count(rectMask(20, 10, -8, 0.5, 3, 4)), 0);       // (left of the mask: once a fill's negative end filled it all)
  assert.equal(count(rectMask(20, 10, -2, -2, 4, 4)), 2 * 2);    // (its corner in it)
});

test("place: as placing every offset's masks would, on masks of odd widths, ink at the edges and offsets past them", () => {
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
  const made = (w: number, h: number, share: number): Mask => mask({ w, h, data: Uint8Array.from({ length: w * h }, () => (rnd() < share ? 0 : 255)) });
  const slow = (a: Mask, b: Mask, o: { dx: number; dy: number; tol: number }) => {   // (the masks made for each offset)
    const da = dilate(a, o.tol), db = dilate(b, o.tol), offs: [number, number][] = [];
    for (let dy = -o.dy; dy <= o.dy; dy++) for (let dx = -o.dx; dx <= o.dx; dx++) offs.push([dx, dy]);
    offs.sort((p, q) => p[0] * p[0] + p[1] * p[1] - (q[0] * q[0] + q[1] * q[1]) || p[1] - q[1] || p[0] - q[0]);
    let best: { dx: number; dy: number; cost: number; un: Mask } | null = null;
    for (const [dx, dy] of offs) {
      const ua = andNot(a, shift(db, dx, dy)), ub = andNot(shift(b, dx, dy), da), cost = count(ua) + count(ub);
      if (!best || cost < best.cost) best = { dx, dy, cost, un: or(ua, ub) };
      if (!cost) break;
    }
    return best!;
  };
  for (const [w, h] of [[31, 9], [32, 12], [45, 20], [70, 7]] as const) for (const tol of [0, 1, 2]) {
    const a = made(w, h, 0.2), b = or(and(shift(a, 2, -1), made(w, h, 0.9)), made(w, h, 0.05));
    const fast = place(a, b, { dx: 4, dy: 2, tol }), ref = slow(a, b, { dx: 4, dy: 2, tol });
    assert.deepEqual([fast.dx, fast.dy, fast.cost, [...fast.unexplained.bits]], [ref.dx, ref.dy, ref.cost, [...ref.un.bits]], `${w}×${h} tol ${tol}`);
  }
});
