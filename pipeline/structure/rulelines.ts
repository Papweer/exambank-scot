// Rule lines (stage1-text 4.3, 5.4): a page's horizontal and vertical rules, built once per page, for every stage
// that reads rules (tables, furniture, the scheme's frame, row rules, formulas' bars) instead of chaining drawings
// itself.
//   buildRules(page) -> RuleLines
// Pieces are what Python's stages read: each H or V drawing's box, an H drawing split where its level strokes leave a
// gap (maths.py's segments: Word draws two fraction bars side by side as one path, and they stay two). Chains are a
// line's pieces end to end: pieces within AT_TOL of a line's first across, along it within JOIN of each other; each
// keeps the gap before each piece, for a consumer with a stricter end rule. Levels are the H drawings at one height
// (within LEVEL_TOL of the first), with their span and the length they draw: spec.py's _row_rules, exactly.
//   near(axis, at, tol): chains within tol across; rowRules(minSpan, minDrawn): levels spanning minSpan pt, minDrawn
//   of it drawn; stepped(ids, barMin): maths.py's stepped over the given H pieces

import { orderBy } from "../core/spatial.ts";
import type { Drawings } from "../pdf/paths.ts";
import { DrawKind, Item } from "../pdf/paths.ts";
import type { PageModel } from "../pdf/page.ts";

export const LEVEL = 0.6;           // pt: a stroke whose ends differ this little in height is level (maths.py)
export const TOUCHING = 0.5;        // pt: an H drawing's level strokes this close end to end are one piece
export const AT_TOL = 1.0;          // pt: a chain's pieces lie this close across to its first
export const JOIN = 2.0;            // pt: a chain's pieces this close end to end (a crossing rule between) are one line
export const LEVEL_TOL = 1.0;       // pt: H drawings this close in height to a level's first are at its height
export const STEP = 1.5;            // pt: rules end to end with their heights this close are one rule drawn in steps
export const RISE = 0.3;            // pt: ... when they stand at two heights this far apart (the papers' steps: 0.9-1 pt)

export interface RulePieces {
  n: number;
  axis: Uint8Array;                 // 0 horizontal (an H drawing's), 1 vertical
  at: Float64Array;                 // its box's centre across
  from: Float64Array; to: Float64Array;   // its box along
  box: Float64Array;                // 4n: the drawing's box, or a segment's (its strokes along, the drawing's across)
  drawing: Int32Array;              // its drawing (whose stroke, width and dash the consumer reads)
}
export interface RuleChains {
  n: number;
  axis: Uint8Array; at: Float64Array;     // at: the middle of its pieces' centres
  from: Float64Array; to: Float64Array;
  drawn: Float64Array;              // the length its pieces draw (their union)
  pieces: Int32Array; start: Int32Array;  // CSR, each chain's pieces along
  gap: Float64Array;                // per entry of pieces: its start past the chain's end before it (0 for the first;
                                    // negative where it overlaps)
}
export interface RuleLevels {
  n: number;
  at: Float64Array;                 // the first drawing's centre (_row_rules' y)
  from: Float64Array; to: Float64Array; drawn: Float64Array;
  drawings: Int32Array; start: Int32Array;   // CSR, each level's drawings along
}
export interface RuleLines {
  pieces: RulePieces; chains: RuleChains; levels: RuleLevels;
  first: Int32Array;                // per drawing + 1: drawing d's pieces are first[d] .. first[d + 1]
  chainOf: Int32Array;              // per piece
  near(axis: 0 | 1, at: number, tol: number): Int32Array;
  rowRules(minSpan: number, minDrawn: number): Int32Array;
  stepped(ids: ArrayLike<number>, barMin: number): number[][];
}

export function buildRules(pg: PageModel): RuleLines {
  const ds = pg.drawings, pieces = buildPieces(ds), chains = buildChains(pieces), levels = buildLevels(ds);
  const chainOf = new Int32Array(pieces.n);
  for (let c = 0; c < chains.n; c++) for (let j = chains.start[c]!; j < chains.start[c + 1]!; j++) chainOf[chains.pieces[j]!] = c;
  const byAt = [0, 1].map((axis) => {
    const ids = Int32Array.from({ length: chains.n }, (_, i) => i).filter((i) => chains.axis[i] === axis).sort((a, b) => chains.at[a]! - chains.at[b]! || a - b);
    return { ids, at: Float64Array.from(ids, (i) => chains.at[i]!) };
  });
  return {
    pieces, chains, levels, first: pieces.first, chainOf,
    near(axis, at, tol) {
      const s = byAt[axis]!;
      let lo = 0, hi = s.at.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (s.at[m]! < at - tol) lo = m + 1; else hi = m; }
      let end = lo;
      while (end < s.at.length && s.at[end]! <= at + tol) end++;
      return s.ids.slice(lo, end);
    },
    rowRules(minSpan, minDrawn) {
      const out: number[] = [];
      for (let i = 0; i < levels.n; i++) {
        const span = levels.to[i]! - levels.from[i]!;
        if (span >= minSpan && levels.drawn[i]! >= minDrawn * span) out.push(i);
      }
      return Int32Array.from(out);
    },
    stepped: (ids, barMin) => stepped(pieces, ids, barMin),
  };
}

function buildPieces(ds: Drawings): RulePieces & { first: Int32Array } {
  const axis: number[] = [], box: number[] = [], drawing: number[] = [], first = new Int32Array(ds.n + 1);
  const add = (d: number, x0: number, y0: number, x1: number, y1: number) => {
    axis.push(ds.kind[d] === DrawKind.H ? 0 : 1); box.push(x0, y0, x1, y1); drawing.push(d);
  };
  for (let d = 0; d < ds.n; d++) {
    first[d] = drawing.length;
    if (ds.kind[d] !== DrawKind.H && ds.kind[d] !== DrawKind.V) continue;
    const x0 = ds.box[4 * d]!, y0 = ds.box[4 * d + 1]!, x1 = ds.box[4 * d + 2]!, y1 = ds.box[4 * d + 3]!;
    const runs = ds.kind[d] === DrawKind.H ? segments(ds, d) : null;
    if (!runs) { add(d, x0, y0, x1, y1); continue; }
    for (let k = 0; k < runs.length; k += 2) add(d, runs[k]!, y0, runs[k + 1]!, y1);
  }
  first[ds.n] = drawing.length;
  const n = drawing.length, b = Float64Array.from(box), ax = Uint8Array.from(axis);
  const at = new Float64Array(n), from = new Float64Array(n), to = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const h = ax[i] === 0;
    at[i] = h ? (b[4 * i + 1]! + b[4 * i + 3]!) / 2 : (b[4 * i]! + b[4 * i + 2]!) / 2;
    from[i] = b[4 * i + (h ? 0 : 1)]!; to[i] = b[4 * i + (h ? 2 : 3)]!;
  }
  return { n, axis: ax, at, from, to, box: b, drawing: Int32Array.from(drawing), first };
}

/** maths.py's segments: an H drawing's level strokes in runs touching end to end, [x0, x1] pairs; null when there
 *  are fewer than two runs (the drawing is one piece, its whole box) */
function segments(ds: Drawings, d: number): number[] | null {
  const it = ds.items, segs: [number, number][] = [];
  if (it.start[d + 1]! - it.start[d]! < 2) return null;
  for (let j = it.start[d]!; j < it.start[d + 1]!; j++) {
    if (it.kind[j] !== Item.L) continue;
    const ax = it.xy[8 * j]!, ay = it.xy[8 * j + 1]!, bx = it.xy[8 * j + 2]!, by = it.xy[8 * j + 3]!;
    if (Math.abs(ay - by) < LEVEL) segs.push([Math.min(ax, bx), Math.max(ax, bx)]);
  }
  if (segs.length < 2) return null;
  segs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const runs: number[] = [];
  for (const [a, b] of segs) {
    if (runs.length && a <= runs[runs.length - 1]! + TOUCHING) runs[runs.length - 1] = Math.max(runs[runs.length - 1]!, b);
    else runs.push(a, b);
  }
  return runs.length < 4 ? null : runs;
}

function buildChains(p: RulePieces): RuleChains {
  const axis: number[] = [], at: number[] = [], from: number[] = [], to: number[] = [], drawn: number[] = [];
  const pieces: number[] = [], start: number[] = [], gap: number[] = [], lineOf = new Int32Array(p.n);
  for (const a of [0, 1]) {
    const ids: number[] = [];
    for (let i = 0; i < p.n; i++) if (p.axis[i] === a) ids.push(i);
    // lines: the pieces within AT_TOL of the first across; then each line's pieces along (ties by id), lines in order
    const byAt = orderBy(ids, p.at, 0.005);
    let lines = 0;
    for (let i = 0; i < byAt.length; lines++) {
      const ref = p.at[byAt[i]!]!;
      for (; i < byAt.length && p.at[byAt[i]!]! - ref <= AT_TOL; i++) lineOf[byAt[i]!] = lines;
    }
    const byFrom = orderBy(ids, p.from, 0.01), count = new Int32Array(lines + 1), order = new Int32Array(ids.length);
    for (const i of byFrom) count[lineOf[i]! + 1]!++;
    for (let l = 1; l <= lines; l++) count[l]! += count[l - 1]!;
    for (const i of byFrom) order[count[lineOf[i]!]!++] = i;
    // chains: a line's pieces within JOIN of the end before them
    let end = 0, d = 0, lo = 0, hi = 0, f = 0;
    const close = () => { axis.push(a); at.push((lo + hi) / 2); from.push(f); to.push(end); drawn.push(d); };
    order.forEach((q, k) => {
      if (k && lineOf[q] === lineOf[order[k - 1]!] && p.from[q]! <= end + JOIN) {
        gap.push(p.from[q]! - end);
        if (p.to[q]! > end) { d += p.to[q]! - Math.max(p.from[q]!, end); end = p.to[q]!; }
        lo = Math.min(lo, p.at[q]!); hi = Math.max(hi, p.at[q]!);
      } else {
        if (k) close();
        start.push(pieces.length); gap.push(0);
        f = p.from[q]!; end = p.to[q]!; d = end - f; lo = hi = p.at[q]!;
      }
      pieces.push(q);
    });
    if (order.length) close();
  }
  start.push(pieces.length);
  return { n: axis.length, axis: Uint8Array.from(axis), at: Float64Array.from(at), from: Float64Array.from(from), to: Float64Array.from(to),
    drawn: Float64Array.from(drawn), pieces: Int32Array.from(pieces), start: Int32Array.from(start), gap: Float64Array.from(gap) };
}

/** spec.py's _row_rules: the H drawings by the sum of their box's edges, a level each run within LEVEL_TOL of its
 *  first's centre; drawn is the union of their spans, taken along (Python's sorted spans) */
function buildLevels(ds: Drawings): RuleLevels {
  const hs: number[] = [], sum = new Float64Array(ds.n), x0s = new Float64Array(ds.n), x1s = new Float64Array(ds.n);
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] !== DrawKind.H) continue;
    hs.push(d); sum[d] = ds.box[4 * d + 1]! + ds.box[4 * d + 3]!; x0s[d] = ds.box[4 * d]!; x1s[d] = ds.box[4 * d + 2]!;
  }
  const byHeight = orderBy(hs, sum, 0.01), levelOf = new Int32Array(ds.n), at: number[] = [];
  for (let i = 0; i < byHeight.length;) {
    const y = sum[byHeight[i]!]! / 2;
    for (; i < byHeight.length && sum[byHeight[i]!]! / 2 - y <= LEVEL_TOL; i++) levelOf[byHeight[i]!] = at.length;
    at.push(y);
  }
  const n = at.length, along = orderBy(orderBy(hs, x1s, 0.01), x0s, 0.01), start = new Int32Array(n + 1), members = new Int32Array(hs.length);
  for (const d of along) start[levelOf[d]! + 1]!++;
  for (let l = 1; l <= n; l++) start[l]! += start[l - 1]!;
  const fill = start.slice(0, n);
  for (const d of along) members[fill[levelOf[d]!]!++] = d;
  const from = new Float64Array(n), to = new Float64Array(n), drawn = new Float64Array(n);
  for (let l = 0; l < n; l++) {
    let x1 = -Infinity, length = 0, end = x0s[members[start[l]!]!]!;
    for (let j = start[l]!; j < start[l + 1]!; j++) {
      const a = x0s[members[j]!]!, b = x1s[members[j]!]!;
      x1 = Math.max(x1, b);
      if (b > end) { length += b - Math.max(a, end); end = b; }
    }
    from[l] = x0s[members[start[l]!]!]!; to[l] = x1; drawn[l] = length;
  }
  return { n, at: Float64Array.from(at), from, to, drawn, drawings: members, start };
}

/** maths.py's stepped over the given H pieces (in the order given, as Python's list): pieces end to end within
 *  TOUCHING at heights within STEP chain (the first begun wins); a chain whose heights stand at exactly two levels
 *  RISE apart or more, one piece barMin long or more, is one rule; every other piece is alone. Graph paper's lines
 *  drawn a square at a time stay pieces at one height, a curve's short strokes climb through many. */
function stepped(p: RulePieces, ids: ArrayLike<number>, barMin: number): number[][] {
  const list = Array.from(ids).map((id, k) => ({ id, k })).sort((a, b) => p.box[4 * a.id]! - p.box[4 * b.id]! || a.k - b.k).map((e) => e.id);
  type Link = { n: number; id: number; m: number; x1: number };
  const chains: Link[][] = [], ends = new Map<string, Link[][]>();
  list.forEach((id, n) => {
    const x0 = p.box[4 * id]!, x1 = p.box[4 * id + 2]!, m = (p.box[4 * id + 1]! + p.box[4 * id + 3]!) / 2;
    const kx = Math.floor(2 * x0), ky = Math.floor(m / STEP);
    let ch: Link[] | null = null;
    for (let a = kx - 1; a <= kx + 1; a++) for (let b = ky - 1; b <= ky + 1; b++) {
      for (const c of ends.get(`${a},${b}`) ?? []) {
        const last = c[c.length - 1]!;
        if (Math.abs(x0 - last.x1) <= TOUCHING && Math.abs(m - last.m) < STEP && x1 > last.x1 && (ch === null || c[0]!.n < ch[0]!.n)) ch = c;
      }
    }
    if (ch === null) { ch = []; chains.push(ch); }
    else {
      const last = ch[ch.length - 1]!, key = `${Math.floor(2 * last.x1)},${Math.floor(last.m / STEP)}`;
      ends.set(key, ends.get(key)!.filter((c) => c !== ch));
    }
    ch.push({ n, id, m, x1 });
    const key = `${Math.floor(2 * x1)},${ky}`;
    (ends.get(key) ?? ends.set(key, []).get(key)!).push(ch);
  });
  const out: number[][] = [];
  for (const ch of chains) {
    const heights = ch.map((l) => l.m).sort((a, b) => a - b);
    let levels = 1;
    for (let k = 1; k < heights.length; k++) if (heights[k]! - heights[k - 1]! >= RISE) levels++;
    const longest = Math.max(...ch.map((l) => p.box[4 * l.id + 2]! - p.box[4 * l.id]!));
    if (levels !== 2 || longest < barMin) for (const l of ch) out.push([l.id]);
    else out.push(ch.map((l) => l.id));
  }
  return out;
}
