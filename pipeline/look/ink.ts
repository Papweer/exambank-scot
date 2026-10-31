// Ink primitives (docs/converter/6_checks.md, "The planes"): the comparison's operations on grey planes and bit-packed
// ink masks.
//   crop(plane, box, pad) -> Plane: pixels [x0, x1) × [y0, y1) grown by pad, white past the plane's edge (never wraps)
//   sample(plane, x, y, u, v, W, H) -> Plane: W × H pixels along the axes u and v from (x, y), nearest (turned, scaled)
//   mask(plane, ink) -> Mask: a bit per pixel darker than ink, rows of 32-bit words (bit x & 31 of word x >> 5)
//   dilate(mask, rx, ry) -> Mask: grown rx pixels across and ry down, separably, by word shifts
//   erode(mask, r): shrunk r pixels every way; shift(mask, dx, dy), count(mask), overlap(a, b, dx, dy, row): count(and(a, shift(b, dx, dy)))
//   with no mask made; or(a, b), and(a, b), andNot(a, b), at(mask, x, y),
//   set(mask, x, y), unset(mask, x, y); countIn(mask, box): its pixels set in a box (cut to it); rectMask(w, h, x, y, rw, rh): a w × h mask set in a rectangle; rows(mask, h): its first h rows
//   place(a, b, { dx, dy, tol }) -> the offset of b (within ±dx, ±dy, nearest first) leaving the least ink unexplained:
//     a's ink not within tol of b's, and b's (moved) not within tol of a's. It stops at the first offset that explains
//     everything, else keeps the best (the earliest of equals). unexplained is both sides' in a's pixels (onlyA, onlyB
//     each's); ink, their ink together, for shares.
//   labels(mask) -> each pixel's 8-connected piece of ink (two-pass union-find; -1 none)
//   blobs(mask, minArea) -> its pieces of minArea pixels or more, by area and box, in reading order
// Thresholds: INK (140) for text and dark lines, LIGHT_INK (220) for light drawings.

export const INK = 140, LIGHT_INK = 220;

export interface Plane { w: number; h: number; data: Uint8Array }          // grey, 255 white
export interface Mask { w: number; h: number; stride: number; bits: Uint32Array }   // stride: words a row
export type Box = readonly [number, number, number, number];

export function crop(p: Plane, box: Box, pad = 0): Plane {
  const x0 = Math.floor(box[0] - pad), y0 = Math.floor(box[1] - pad);
  const w = Math.max(0, Math.ceil(box[2] + pad) - x0), h = Math.max(0, Math.ceil(box[3] + pad) - y0);
  const out = new Uint8Array(w * h).fill(255), from = Math.max(0, x0), to = Math.min(p.w, x0 + w);
  if (to > from) for (let y = Math.max(0, -y0); y < h && y0 + y < p.h; y++) out.set(p.data.subarray((y0 + y) * p.w + from, (y0 + y) * p.w + to), y * w + from - x0);
  return { w, h, data: out };
}

/** a W × H plane sampled from p along two axes: pixel (i, j) is p's nearest to (x + i·u[0] + j·v[0], y + i·u[1] +
 *  j·v[1]), white past its edges (a turned text in its own frame, a letter at another size) */
export function sample(p: Plane, x: number, y: number, u: readonly [number, number], v: readonly [number, number], W: number, H: number): Plane {
  const out = new Uint8Array(W * H).fill(255);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const sx = Math.floor(x + i * u[0] + j * v[0] + 0.5), sy = Math.floor(y + i * u[1] + j * v[1] + 0.5);
    if (sx >= 0 && sy >= 0 && sx < p.w && sy < p.h) out[j * W + i] = p.data[sy * p.w + sx]!;
  }
  return { w: W, h: H, data: out };
}

const empty = (w: number, h: number): Mask => { const stride = (w + 31) >>> 5; return { w, h, stride, bits: new Uint32Array(stride * h) }; };

export function mask(p: Plane, ink = INK): Mask {
  const m = empty(p.w, p.h);
  for (let y = 0; y < p.h; y++) {
    const row = y * p.w, out = y * m.stride;
    for (let x = 0; x < p.w; x++) if (p.data[row + x]! < ink) m.bits[out + (x >>> 5)]! |= 1 << (x & 31);
  }
  return m;
}

export const at = (m: Mask, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < m.w && y < m.h && ((m.bits[y * m.stride + (x >>> 5)]! >>> (x & 31)) & 1) === 1;
export const unset = (m: Mask, x: number, y: number): void => { m.bits[y * m.stride + (x >>> 5)]! &= ~(1 << (x & 31)); };
export const set = (m: Mask, x: number, y: number): void => { m.bits[y * m.stride + (x >>> 5)]! |= 1 << (x & 31); };

export function countIn(m: Mask, b: Box): number {
  let s = 0;
  for (let y = Math.max(0, Math.floor(b[1])); y < Math.min(m.h, Math.ceil(b[3])); y++) for (let x = Math.max(0, Math.floor(b[0])); x < Math.min(m.w, Math.ceil(b[2])); x++) if (at(m, x, y)) s++;
  return s;
}

/** a w × h mask set in the rectangle at (x, y), rw × rh (cut to the mask; partial pixels in). (Filling a plane's rows
 *  instead went wrong for a rectangle left of the mask: row 0's negative end counts from the array's end, and set
 *  nearly all of it, a neighbour's box wiping out a letter's: the comparison's "•WHERE" and "•Crop".) */
export function rectMask(w: number, h: number, x: number, y: number, rw: number, rh: number): Mask {
  const m = empty(w, h), x0 = Math.max(0, Math.floor(x)), x1 = Math.min(w, Math.ceil(x + rw));
  for (let j = Math.max(0, Math.floor(y)); j < Math.min(h, Math.ceil(y + rh)); j++) for (let i = x0; i < x1; i++) m.bits[j * m.stride + (i >>> 5)]! |= 1 << (i & 31);
  return m;
}

/** its first h rows (h at most its height) */
export const rows = (m: Mask, h: number): Mask => (h >= m.h ? m : { w: m.w, h, stride: m.stride, bits: m.bits.slice(0, h * m.stride) });

/** a word's set bits */
const bits = (v: number): number => {
  v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
};

export function count(m: Mask): number {
  let n = 0;
  for (let i = 0; i < m.bits.length; i++) n += bits(m.bits[i]!);
  return n;
}

const blank = (m: Mask): boolean => { for (let i = 0; i < m.bits.length; i++) if (m.bits[i]) return false; return true; };

/** a row moved s pixels (right if s > 0), zeros coming in, written (or or-ed) into out's row */
function shiftRow(src: Uint32Array, from: number, stride: number, s: number, out: Uint32Array, to: number, merge: boolean): void {
  const q = Math.abs(s) >> 5, r = Math.abs(s) & 31, word = (i: number) => (i >= 0 && i < stride ? src[from + i]! : 0);
  for (let i = 0; i < stride; i++) {
    const v = s >= 0 ? (r ? (word(i - q) << r) | (word(i - q - 1) >>> (32 - r)) : word(i - q))
      : (r ? (word(i + q) >>> r) | (word(i + q + 1) << (32 - r)) : word(i + q));
    out[to + i] = merge ? out[to + i]! | v : v;
  }
}

/** the bits past the width cleared (a right shift must not carry them into a row's ink) */
function trim(m: Mask): Mask {
  const r = m.w & 31;
  if (r) for (let y = 0; y < m.h; y++) m.bits[y * m.stride + m.stride - 1]! &= (1 << r) - 1;
  return m;
}

export function dilate(m: Mask, rx: number, ry = rx): Mask {
  if (blank(m)) return empty(m.w, m.h);               // (most letters have no line near them)
  const across = rx > 0 ? empty(m.w, m.h) : m;
  if (rx > 0) {
    for (let y = 0; y < m.h; y++) {
      const row = y * m.stride;
      across.bits.set(m.bits.subarray(row, row + m.stride), row);
      for (let s = 1; s <= rx; s++) { shiftRow(m.bits, row, m.stride, s, across.bits, row, true); shiftRow(m.bits, row, m.stride, -s, across.bits, row, true); }
    }
    trim(across);
  }
  if (ry <= 0) return across === m ? { ...m, bits: m.bits.slice() } : across;
  const out = empty(m.w, m.h);
  for (let y = 0; y < m.h; y++) {
    const row = y * m.stride;
    for (let sy = Math.max(0, y - ry); sy <= Math.min(m.h - 1, y + ry); sy++) {
      const src = sy * m.stride;
      for (let i = 0; i < m.stride; i++) out.bits[row + i]! |= across.bits[src + i]!;
    }
  }
  return out;
}

/** shrunk r pixels every way (what of the ink is r pixels or more inside it: no fringe a pixel or two wide) */
export function erode(m: Mask, r: number): Mask {
  const inv: Mask = { ...m, bits: m.bits.map((v) => ~v >>> 0) };
  trim(inv);
  const grown = dilate(inv, r);
  const out: Mask = { ...m, bits: grown.bits.map((v) => ~v >>> 0) };
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (x < r || y < r || x >= m.w - r || y >= m.h - r) unset(out, x, y);
  return trim(out);
}

export function shift(m: Mask, dx: number, dy: number): Mask {
  const out = empty(m.w, m.h);
  for (let y = Math.max(0, dy); y < Math.min(m.h, m.h + dy); y++) shiftRow(m.bits, (y - dy) * m.stride, m.stride, dx, out.bits, y * m.stride, false);
  return trim(out);
}

/** a's ink b moved by (dx, dy) lies on: count(and(a, shift(b, dx, dy))), row by row in a scratch row (no mask made) */
export function overlap(a: Mask, b: Mask, dx: number, dy: number, row: Uint32Array): number {
  const s = a.stride;
  let n = 0;
  for (let y = Math.max(0, dy); y < Math.min(a.h, a.h + dy); y++) {
    shiftRow(b.bits, (y - dy) * s, s, dx, row, 0, false);
    for (let i = 0; i < s; i++) n += bits(a.bits[y * s + i]! & row[i]!);
  }
  return n;
}

const combine = (a: Mask, b: Mask, f: (x: number, y: number) => number): Mask => {
  if (a.w !== b.w || a.h !== b.h) throw new Error(`masks of different sizes: ${a.w}×${a.h} and ${b.w}×${b.h}`);
  const out = empty(a.w, a.h);
  for (let i = 0; i < out.bits.length; i++) out.bits[i] = f(a.bits[i]!, b.bits[i]!);
  return out;
};
export const or = (a: Mask, b: Mask) => combine(a, b, (x, y) => x | y);
export const and = (a: Mask, b: Mask) => combine(a, b, (x, y) => x & y);
export const andNot = (a: Mask, b: Mask) => combine(a, b, (x, y) => x & ~y);

export interface Placed { dx: number; dy: number; cost: number; ink: number; unexplained: Mask; onlyA: Mask; onlyB: Mask }   // (onlyB: b's, moved)

/** the ink b moved by (dx, dy) leaves unexplained, counted a row at a time in two scratch rows (no mask made): a's
 *  pixels outside db moved, and b's moved outside da */
function unexplainedAt(a: Mask, b: Mask, da: Mask, db: Mask, dx: number, dy: number, row: Uint32Array, moved: Uint32Array): number {
  const s = a.stride, last = a.w & 31 ? (1 << (a.w & 31)) - 1 : -1;
  let n = 0;
  for (let y = 0; y < a.h; y++) {
    const at = y * s, from = y - dy;
    if (from < 0 || from >= a.h) { for (let i = 0; i < s; i++) n += bits(a.bits[at + i]!); continue; }
    shiftRow(db.bits, from * s, s, dx, row, 0, false);
    shiftRow(b.bits, from * s, s, dx, moved, 0, false);
    moved[s - 1]! &= last;                            // (b's bits moved past the width: none of its ink)
    for (let i = 0; i < s; i++) n += bits(a.bits[at + i]! & ~row[i]!) + bits(moved[i]! & ~da.bits[at + i]!);
  }
  return n;
}

const searches = new Map<number, readonly [number, number][]>();
/** the offsets within ±dx, ±dy, nearest first, once for each search */
function offsetsWithin(dx: number, dy: number): readonly [number, number][] {
  const key = dx * 65536 + dy, kept = searches.get(key);
  if (kept) return kept;
  const out: [number, number][] = [];
  for (let y = -dy; y <= dy; y++) for (let x = -dx; x <= dx; x++) out.push([x, y]);
  out.sort((p, q) => p[0] * p[0] + p[1] * p[1] - (q[0] * q[0] + q[1] * q[1]) || p[1] - q[1] || p[0] - q[0]);
  searches.set(key, out);
  return out;
}

export function place(a: Mask, b: Mask, search: { dx: number; dy: number; tol: number }): Placed {
  if (a.w !== b.w || a.h !== b.h) throw new Error(`masks of different sizes: ${a.w}×${a.h} and ${b.w}×${b.h}`);
  const da = dilate(a, search.tol), db = dilate(b, search.tol), ink = count(a) + count(b), offsets = offsetsWithin(search.dx, search.dy);
  const row = new Uint32Array(a.stride), moved = new Uint32Array(a.stride);
  let best: [number, number, number] | null = null;   // (dx, dy, cost: the earliest of the least)
  for (const [dx, dy] of offsets) {
    const cost = unexplainedAt(a, b, da, db, dx, dy, row, moved);
    if (!best || cost < best[2]) best = [dx, dy, cost];
    if (!cost) break;
  }
  const [dx, dy, cost] = best!, ua = andNot(a, shift(db, dx, dy)), ub = andNot(shift(b, dx, dy), da);
  return { dx, dy, cost, ink, unexplained: or(ua, ub), onlyA: ua, onlyB: ub };
}

/** each pixel's 8-connected piece of ink (its root's index, -1 none), by two-pass union-find */
export function labels(m: Mask): Int32Array {
  const label = new Int32Array(m.w * m.h).fill(-1), parent: number[] = [];
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]!]!; i = parent[i]!; } return i; };
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {      // (first pass: labels, joined where they meet)
    if (!at(m, x, y)) continue;
    let mine = -1;
    for (const [nx, ny] of [[x - 1, y], [x - 1, y - 1], [x, y - 1], [x + 1, y - 1]] as const) {
      const l = nx >= 0 && ny >= 0 && nx < m.w ? label[ny * m.w + nx]! : -1;
      if (l < 0) continue;
      const r = find(l);
      if (mine < 0) mine = r; else if (r !== mine) { parent[Math.max(r, mine)] = Math.min(r, mine); mine = Math.min(r, mine); }
    }
    if (mine < 0) { mine = parent.length; parent.push(mine); }
    label[y * m.w + x] = mine;
  }
  for (let i = 0; i < label.length; i++) if (label[i]! >= 0) label[i] = find(label[i]!);   // (second pass: roots)
  return label;
}

export function blobs(m: Mask, minArea = 1): { area: number; box: [number, number, number, number] }[] {
  if (blank(m)) return [];
  const label = labels(m), out = new Map<number, { area: number; box: [number, number, number, number] }>();
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {      // (each root's area and box)
    const r = label[y * m.w + x]!;
    if (r < 0) continue;
    const b = out.get(r);
    if (!b) { out.set(r, { area: 1, box: [x, y, x + 1, y + 1] }); continue; }
    b.area++; b.box[0] = Math.min(b.box[0], x); b.box[1] = Math.min(b.box[1], y); b.box[2] = Math.max(b.box[2], x + 1); b.box[3] = Math.max(b.box[3], y + 1);
  }
  return [...out.values()].filter((b) => b.area >= minArea).sort((p, q) => p.box[1] - q.box[1] || p.box[0] - q.box[0]);
}
