import { test } from "node:test";
import assert from "node:assert/strict";
import { Grid, SortedIndex, UnionFind, grow } from "../../core/spatial.ts";
import { mode, quantile, median } from "../../core/stats.ts";

/** a fixed pseudo-random sequence (tests repeat) */
function random(seed: number): () => number {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}

test("grid queries find what a scan finds, page-sized boxes included", () => {
  const r = random(7), n = 3000, boxes = new Float64Array(4 * n);
  for (let i = 0; i < n; i++) {
    const big = i % 97 === 0, x = r() * 600, y = r() * 840, w = big ? 400 + r() * 300 : r() * 30, h = big ? 500 : r() * 20;
    boxes.set([x, y, x + w, y + h], 4 * i);
  }
  const grid = new Grid(boxes);
  for (let q = 0; q < 200; q++) {
    const x = r() * 600, y = r() * 840, box = [x, y, x + r() * 80, y + r() * 60] as const, pad = r() * 3;
    const want: number[] = [];
    for (let i = 0; i < n; i++) {
      if (boxes[4 * i]! <= box[2] + pad && box[0] - pad <= boxes[4 * i + 2]! && boxes[4 * i + 1]! <= box[3] + pad && box[1] - pad <= boxes[4 * i + 3]!) want.push(i);
    }
    assert.deepEqual([...grid.query(box, pad)], want);
  }
  assert.equal(grid.query([-1e9, -1e9, 1e9, 1e9]).length, n);
});

test("a sorted index gives ranges by key then id; union-find groups; grow reaches", () => {
  const idx = new SortedIndex(Float64Array.of(5, 1, 3, 3, 9));
  assert.deepEqual([...idx.range(2, 5)], [2, 3, 0]);
  assert.deepEqual([...idx.range(10, 20)], []);
  const uf = new UnionFind(5);
  uf.union(0, 3); uf.union(4, 3);
  assert.deepEqual(uf.groups().map((g) => [...g]), [[0, 3, 4], [1], [2]]);
  const next: Record<number, number[]> = { 0: [1], 1: [2], 2: [], 5: [6] };
  assert.deepEqual([...grow([0], (i, add) => (next[i] ?? []).forEach(add))], [0, 1, 2]);
});

test("statistics as Python's: median, numpy's quantile, the binned mode", () => {
  assert.equal(median([3, 1, 2, 4]), 2.5);
  assert.equal(quantile([1, 2, 3, 4], 0.95), 3.8499999999999996);          // (numpy.quantile's own results)
  assert.equal(quantile([0.1, 0.7, 0.2], 0.98), 0.6799999999999999);
  assert.equal(mode([1.21, 1.2, 1.22, 1.3, 1.31], 0.005), 1.2);   // (bins 242, 240, 244, 260, 262: ties to the smaller)
  assert.equal(mode([], 0.05), null);
});
