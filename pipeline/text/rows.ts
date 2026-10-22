// Rows and words (stage1-text 5.1, from lines.py's rows and words): a page's glyphs on one baseline along their own
// direction, built once per page in one sort; a region reads them through a glyph mask.
//   buildRows(page) -> Rows
// Rows are grouped by direction (in the page's order of first appearance, as lines.rows' dict), sorted by (across,
// along), cut where the baseline moves BASELINE from the row's first glyph, each sorted along; a space lying on its
// row's letters is dropped; a row of primes alone a little above another row joins it; rows are ordered by (top, left).
// Words split a row at spaces and at gaps wider than WORD_GAP em.

import { isSpace } from "../core/chars.ts";
import type { PageModel } from "../pdf/page.ts";

export const BASELINE = 0.5;        // pt: glyphs whose baselines differ by less than this share a row
export const WORD_GAP = 0.2;        // em: a gap wider than this between glyphs without a space separates words
export const ON_LETTER = 0.5;       // pt: a space centred this far inside a letter of its row lies on it
export const PRIMES = "′″‴";
export const PRIME_RISE = 0.15;     // em: MathType sets a prime this far above its letter's baseline at most

export interface Rows {
  n: number;
  order: Int32Array;                // glyph ids, row after row
  start: Int32Array;                // n + 1: row r is order[start[r] .. start[r + 1])
  row: Int32Array;                  // per glyph: its row (−1 for a space dropped as lying on letters)
  dir: Uint8Array;                  // per row: direction id
  base: Float64Array;               // per row: the first glyph's across (the row was cut against it)
  top: Float64Array; left: Float64Array;   // per row: min box y0 and x0 (the rows' order)
  word: Int32Array;                 // per glyph: its word (−1 for spaces and dropped glyphs)
  wordStart: Int32Array;            // per word: its first index into order (words are contiguous runs of a row)
}

export function buildRows(pg: PageModel): Rows {
  const g = pg.glyphs, n = g.n, space = g.c.map((c) => isSpace(c));
  const box = (k: number, j: number) => g.box[4 * k + j]!;
  const level = (k: number) => g.dir[k] === 0;
  // (1) by direction, in the order the page first shows each
  const groups = new Map<number, number[]>();
  for (let k = 0; k < n; k++) {
    const list = groups.get(g.dir[k]!);
    if (list) list.push(k); else groups.set(g.dir[k]!, [k]);
  }
  type Row = { glyphs: number[]; dir: number; base: number };
  let rows: Row[] = [];
  for (const [dir, ids] of groups) {
    const placed = ids.map((k, i) => ({ k, i })).sort((a, b) =>
      g.across[a.k]! - g.across[b.k]! || g.a0[a.k]! - g.a0[b.k]! || a.i - b.i);
    let cur: number[] = [], base = 0;
    for (const { k } of placed) {
      if (cur.length && Math.abs(g.across[k]! - base) > BASELINE) { rows.push({ glyphs: cur, dir, base }); cur = []; }
      if (!cur.length) base = g.across[k]!;
      cur.push(k);
    }
    if (cur.length) rows.push({ glyphs: cur, dir, base });
  }
  // (2) each row along, then the spaces on letters out
  const dropped = new Uint8Array(n);
  for (const r of rows) {
    r.glyphs = r.glyphs.map((k, i) => ({ k, i })).sort((a, b) => g.a0[a.k]! - g.a0[b.k]! || a.i - b.i).map((e) => e.k);
    onLetters(r.glyphs, g.a0, g.a1, space, dropped);
    r.glyphs = r.glyphs.filter((k) => !dropped[k]);
  }
  // (3) lone primes join the row a little below them
  const lone = rows.filter((r) => r.glyphs.length && r.glyphs.every((k) => PRIMES.includes(g.c[k]!)) && level(r.glyphs[0]!));
  if (lone.length) {
    const isLone = new Set(lone), flat = rows.filter((r) => !isLone.has(r) && r.glyphs.length && level(r.glyphs[0]!));
    const out = rows.filter((r) => !isLone.has(r));
    for (const r of lone) {
      const p = r.glyphs[0]!;
      const home = flat.find((t) => {
        const dy = g.y[t.glyphs[0]!]! - g.y[p]!;
        return 0 < dy && dy <= PRIME_RISE * g.size[p]! && Math.min(...t.glyphs.map((k) => box(k, 0))) < box(p, 0)
          && box(p, 0) < Math.max(...t.glyphs.map((k) => box(k, 2))) + 1.0;
      });
      if (!home) { out.push(r); continue; }
      home.glyphs = [...home.glyphs, ...r.glyphs].map((k, i) => ({ k, i })).sort((a, b) => box(a.k, 0) - box(b.k, 0) || a.i - b.i).map((e) => e.k);
    }
    rows = out;
  }
  // (4) in reading order
  rows = rows.filter((r) => r.glyphs.length);
  const keyed = rows.map((r, i) => ({ r, i, top: Math.min(...r.glyphs.map((k) => box(k, 1))), left: Math.min(...r.glyphs.map((k) => box(k, 0))) }));
  keyed.sort((a, b) => a.top - b.top || a.left - b.left || a.i - b.i);
  // (5) the arrays, and the words
  const out: Rows = { n: keyed.length, order: new Int32Array(n - dropped.reduce((s, v) => s + v, 0)), start: new Int32Array(keyed.length + 1),
    row: new Int32Array(n).fill(-1), dir: new Uint8Array(keyed.length), base: new Float64Array(keyed.length), top: new Float64Array(keyed.length),
    left: new Float64Array(keyed.length), word: new Int32Array(n).fill(-1), wordStart: new Int32Array(0) };
  const wordStarts: number[] = [];
  let at = 0;
  keyed.forEach(({ r, top, left }, ri) => {
    out.start[ri] = at; out.dir[ri] = r.dir; out.base[ri] = r.base; out.top[ri] = top; out.left[ri] = left;
    let prev = -1, open = false;
    for (const k of r.glyphs) {
      out.order[at] = k;
      out.row[k] = ri;
      if (space[k]) { open = false; prev = k; at++; continue; }
      if (open && prev >= 0 && !space[prev]) {
        const gap = g.a0[k]! - (g.a0[prev]! + (box(prev, 2) - box(prev, 0)));
        if (gap > WORD_GAP * g.size[k]!) open = false;
      }
      if (!open) { wordStarts.push(at); open = true; }
      out.word[k] = wordStarts.length - 1;
      prev = k;
      at++;
    }
  });
  out.start[keyed.length] = at;
  out.wordStart = Int32Array.from(wordStarts);
  return out;
}

/** lines.py's _on_letters: a space whose centre lies ON_LETTER inside a run of the row's letters (touching within 0.3) */
function onLetters(row: number[], a0: Float64Array, a1: Float64Array, space: boolean[], dropped: Uint8Array): void {
  if (!row.some((k) => space[k])) return;
  const ink = row.filter((k) => !space[k]).map((k) => [a0[k]!, a1[k]!] as [number, number]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const runs: [number, number][] = [];
  for (const [a, e] of ink) {
    const last = runs[runs.length - 1];
    if (last && a <= last[1] + 0.3) last[1] = Math.max(last[1], e);
    else runs.push([a, e]);
  }
  for (const k of row) {
    if (!space[k]) continue;
    const c = (a0[k]! + a1[k]!) / 2, at = c - ON_LETTER;
    let lo = 0, hi = runs.length;                 // (bisect_left of the run starts)
    while (lo < hi) { const mid = (lo + hi) >> 1; if (runs[mid]![0] < at) lo = mid + 1; else hi = mid; }
    const run = runs[lo - 1];
    if (run && run[0] + ON_LETTER < c && c < run[1] - ON_LETTER) dropped[k] = 1;
  }
}
