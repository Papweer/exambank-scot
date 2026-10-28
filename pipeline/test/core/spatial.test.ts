import { test } from "node:test";
import assert from "node:assert/strict";
import { Grid, SortedIndex, UnionFind, grow, orderBy } from "../../core/spatial.ts";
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

test("orderBy orders as a comparator sort: ties in place, keys a rounding apart exactly, sparse keys too", () => {
  const r = random(11), n = 2000, key = new Float64Array(n);
  for (let i = 0; i < n; i++) { const v = Math.round(r() * 100 * 100) / 100; key[i] = r() < 0.2 ? v * (1 + Number.EPSILON) : v; }   // (an ulp off; 10,000 steps: counted)
  assert.ok(key.some((k, i) => key.some((q, j) => j > i && k !== q && Math.round(k * 100) === Math.round(q * 100))));
  const ids = Array.from({ length: n }, (_, i) => (i * 7919) % n);
  const want = ids.map((id, p) => ({ id, p })).sort((a, b) => key[a.id]! - key[b.id]! || a.p - b.p).map((e) => e.id);
  assert.deepEqual([...orderBy(ids, key, 0.01)], want);
  const sparse = Float64Array.from([5e6, -3, 7, 7, 0.5]);
  assert.deepEqual([...orderBy([0, 1, 2, 3, 4], sparse, 0.01)], [1, 4, 2, 3, 0]);
  assert.deepEqual([...orderBy([], sparse, 0.01)], []);
});

test("statistics as Python's: median, numpy's quantile, the binned mode", () => {
  assert.equal(median([3, 1, 2, 4]), 2.5);
  assert.equal(median([3, 1, 2]), 2);
  assert.throws(() => median([]));
  assert.equal(quantile([1, 2, 3, 4], 0.95), 3.8499999999999996);          // (numpy.quantile's own results)
  assert.equal(quantile([0.1, 0.7, 0.2], 0.98), 0.6799999999999999);
  assert.equal(mode([1.21, 1.2, 1.22, 1.3, 1.31], 0.005), 1.2);   // (bins 242, 240, 244, 260, 262: ties to the smaller)
  assert.equal(mode([], 0.05), null);
});
