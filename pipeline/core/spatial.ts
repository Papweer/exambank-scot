// The spatial index (docs/converter/1_reading.md, "The spatial index"): what the stages look up by place, built once
// per page.
//   new Grid(boxes, cell = 16, bigCells = 8): query(box, pad) -> ids whose boxes meet box ± pad, ascending, no repeats;
//     visit(box, pad, fn), unordered, no allocation. Items spanning more than bigCells cells either way are kept in a
//     list checked linearly (a page-sized picture would fill every cell).
//   new SortedIndex(keys): range(lo, hi) -> ids with lo ≤ key ≤ hi, by key then id
//   new UnionFind(n): find, union, groups() (by first member)
//   grow(seeds, neighbours) -> every id reachable from the seeds, ascending
//   orderBy(ids, key, step) -> ids by key, ties in place: a counting sort for keys on a grid
// Boxes are 4n numbers [x0, y0, x1, y1]; boxes meet when they overlap or touch.

import type { Box } from "./geom.ts";

const OFFSET = 1 << 20, SPAN = 1 << 21;
const cellKey = (cx: number, cy: number) => (Math.min(Math.max(cx, -OFFSET), OFFSET - 1) + OFFSET) * SPAN + (Math.min(Math.max(cy, -OFFSET), OFFSET - 1) + OFFSET);

export class Grid {
  readonly boxes: Float64Array;
  private cell: number;
  private cells = new Map<number, number[]>();
  private big: number[] = [];
  private seen: Int32Array;
  private stamp = 0;

  constructor(boxes: Float64Array, cell = 16, bigCells = 8) {
    this.boxes = boxes;
    this.cell = cell;
    const n = boxes.length / 4;
    this.seen = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const x0 = Math.floor(boxes[4 * i]! / cell), y0 = Math.floor(boxes[4 * i + 1]! / cell);
      const x1 = Math.floor(boxes[4 * i + 2]! / cell), y1 = Math.floor(boxes[4 * i + 3]! / cell);
      if (!(x1 - x0 < bigCells && y1 - y0 < bigCells)) { this.big.push(i); continue; }   // (NaN boxes too)
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = cellKey(x, y), list = this.cells.get(k);
        if (list) list.push(i); else this.cells.set(k, [i]);
      }
    }
  }

  private meets(i: number, x0: number, y0: number, x1: number, y1: number): boolean {
    const b = this.boxes;
    return b[4 * i]! <= x1 && x0 <= b[4 * i + 2]! && b[4 * i + 1]! <= y1 && y0 <= b[4 * i + 3]!;
  }

  visit(box: Box, pad: number, fn: (id: number) => void): void {
    const x0 = box[0] - pad, y0 = box[1] - pad, x1 = box[2] + pad, y1 = box[3] + pad, c = this.cell;
    const stamp = ++this.stamp;
    if (stamp === 0x7FFFFFFF) { this.seen.fill(0); this.stamp = 1; }
    const cx0 = Math.floor(x0 / c), cy0 = Math.floor(y0 / c), cx1 = Math.floor(x1 / c), cy1 = Math.floor(y1 / c);
    if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > this.cells.size) {      // (a query wider than the page: every cell)
      for (const list of this.cells.values()) this.each(list, x0, y0, x1, y1, fn);
    } else {
      for (let x = cx0; x <= cx1; x++) for (let y = cy0; y <= cy1; y++) {
        const list = this.cells.get(cellKey(x, y));
        if (list) this.each(list, x0, y0, x1, y1, fn);
      }
    }
    this.each(this.big, x0, y0, x1, y1, fn);
  }

  private each(list: number[], x0: number, y0: number, x1: number, y1: number, fn: (id: number) => void): void {
    for (const i of list) {
      if (this.seen[i] === this.stamp) continue;
      this.seen[i] = this.stamp;
      if (this.meets(i, x0, y0, x1, y1)) fn(i);
    }
  }

  query(box: Box, pad = 0): Int32Array {
    const out: number[] = [];
    this.visit(box, pad, (i) => out.push(i));
    return Int32Array.from(out).sort();
  }
}

export class SortedIndex {
  private ids: Int32Array;
  private keys: Float64Array;

  constructor(keys: Float64Array) {
    this.ids = Int32Array.from(keys.keys()).sort((a, b) => keys[a]! - keys[b]! || a - b);
    this.keys = Float64Array.from(this.ids, (i) => keys[i]!);
  }

  /** the first rank whose key is ≥ v (or > v) */
  private bound(v: number, above: boolean): number {
    let lo = 0, hi = this.keys.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1, k = this.keys[mid]!;
      if (k < v || (above && k === v)) lo = mid + 1; else hi = mid;
    }
    return lo;
  }

  range(lo: number, hi: number): Int32Array {
    return this.ids.slice(this.bound(lo, false), this.bound(hi, true));
  }
}

export class UnionFind {
  private parent: Int32Array;

  constructor(n: number) {
    this.parent = Int32Array.from({ length: n }, (_, i) => i);
  }

  find(i: number): number {
    const p = this.parent;
    while (p[i] !== i) { p[i] = p[p[i]!]!; i = p[i]!; }
    return i;
  }

  union(a: number, b: number): void {
    const ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.parent[ra] = rb;
  }

  groups(): Int32Array[] {
    const by = new Map<number, number[]>();
    for (let i = 0; i < this.parent.length; i++) {
      const r = this.find(i), list = by.get(r);
      if (list) list.push(i); else by.set(r, [i]);
    }
    return [...by.values()].map((g) => Int32Array.from(g));
  }
}

/** ids ordered by key[id], ties by their place in ids: exactly a comparator sort's order, in O(n + range) for keys on a
 *  grid of `step` (a page's coordinates are on 0.01 pt): a counting sort on round(key / step), each bucket holding
 *  more than one key sorted by the exact key. Keys spread over more than 8n steps take the comparator sort. */
export function orderBy(ids: ArrayLike<number>, key: Float64Array, step: number): Int32Array {
  const n = ids.length, bucket = new Float64Array(n);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const b = Math.round(key[ids[i]!]! / step); bucket[i] = b; if (b < lo) lo = b; if (b > hi) hi = b; }
  const out = new Int32Array(n);
  if (!n) return out;
  if (!(hi - lo < 8 * n + 1024)) {
    const pos = Array.from({ length: n }, (_, i) => i).sort((a, b) => key[ids[a]!]! - key[ids[b]!]! || a - b);
    for (let i = 0; i < n; i++) out[i] = ids[pos[i]!]!;
    return out;
  }
  const count = new Int32Array(hi - lo + 2), placed = new Float64Array(n);
  for (let i = 0; i < n; i++) count[bucket[i]! - lo + 1]!++;
  for (let b = 1; b < count.length; b++) count[b]! += count[b - 1]!;
  for (let i = 0; i < n; i++) { const at = count[bucket[i]! - lo]!++; out[at] = ids[i]!; placed[at] = bucket[i]!; }
  for (let i = 0; i < n;) {                      // (keys a rounding apart share a bucket: in exact order, stably)
    let j = i + 1, same = true;
    const k = key[out[i]!]!;
    while (j < n && placed[j] === placed[i]) { if (key[out[j]!] !== k) same = false; j++; }
    if (!same) out.set(Array.from(out.subarray(i, j)).map((id, p) => ({ id, p })).sort((a, b) => key[a.id]! - key[b.id]! || a.p - b.p).map((e) => e.id), i);
    i = j;
  }
  return out;
}

export function grow(seeds: Iterable<number>, neighbours: (i: number, add: (j: number) => void) => void): Int32Array {
  const seen = new Set<number>(), todo: number[] = [];
  const add = (j: number) => { if (!seen.has(j)) { seen.add(j); todo.push(j); } };
  for (const s of seeds) add(s);
  while (todo.length) neighbours(todo.pop()!, add);
  return Int32Array.from(seen).sort();
}
