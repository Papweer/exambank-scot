// Tables (docs/converter/3_structure.md, "Tables"): the ruled grids of a region, as tables with their cells
// and the rules they draw.
//   grids(pg, region, take, inRegion, words, scheme) -> Grid[], and on a scheme's side `frame`: the frame's rules (those
//   no grid holds too; uprights running past the region or ending at its edge, a column's row by row) and junctions,
//   the scheme's to draw, never a figure's
// The candidates are the page's rule chains (docs/converter/1_reading.md, "Rule lines") through the region, split where
// a gap passes TOUCH, made of solid rules (level or upright drawings: thinner than paths.ts' RULE), from drawings MIN_RULE long at least, neither white nor
// light grey nor in a colour (a filled box's fill judged where it has no stroke). An upright running a line or more
// past the region's top or bottom is cut there (assembly cut the grid); on a scheme's side the edge joins the uprights
// running past it or ending just inside it, a border drawing nothing (a row whose rules end on the next row's borders
// or the header's, never equal uprights joined at any distance). Chains that meet, across or
// end to end, are one group, found by a sweep; a group of dimension or extension lines (arrowheads at their ends) is no
// table. Then the grid on the chains' pieces: column edges where uprights stand, row edges where rules lie
// (an upright ending, or a sliver lying, in a thick rule's band is on it), an inner edge only where EDGE of it is drawn
// or an inner upright stops short of a line printed across it (so its rule is drawn only where it is), cells joined
// (spans) where DIVIDES of a side is not; each drawn side at the width of the widest pieces covering DIVIDES of it, a
// run of sides broken where that changes; a graph's grid (more than GRAPH edges, few words), bars round a character
// and boxes holding less than two cells of text are no tables. On a scheme's side the table's own frame (its borders
// across BORDER of its width, and the uprights reaching two) is split from what is drawn inside its cells.

import { pale } from "../core/colours.ts";
import { drawingSubject, trace, TRACING } from "../core/trace.ts";
import { r2, type Box } from "../core/geom.ts";
import { UnionFind } from "../core/spatial.ts";
import { clusters, median } from "../core/stats.ts";
import { isSpace } from "../core/chars.ts";
import { DrawKind, Item } from "../pdf/paths.ts";
import { AT_HEAD, BORDER, HEAD, MIN_RULE, TOUCH } from "../pdf/rulelines.ts";
import { UNDER } from "./decorations.ts";
import type { PageModel } from "../pdf/page.ts";
import { schemeRules } from "../index/schemegrid.ts";

export const GRAPH = 14, BEYOND = 3.0, NARROW = 20.0, ONE_LINE = 20.0;
const STUB = 0.25, EDGE = 0.05, DIVIDES = 0.5;
export const FREE = 3.0;            // pt: a level rule's end this far from any upright is free, inside a cell (a fraction's bar)
const COVER_EDGE = 0.1;             // pt: a cover spans a rule across when its sides are this close to the rule's, or past
export const PAST = 11.0;           // pt: an upright running this far past the region (a line) is cut at its edge
export const NEAR = 6.0;            // pt: an upright ending this close inside a scheme region's edge is joined there
const JUNCTION = 1.0;        // pt: a drawing no wider, and too short for a rule, touching two of the frame's rules, is where they meet (Word's joints, up to 1.9 pt at a nested table's rows: Higher Fashion and Textile Technology 2022 MS)
export const ACROSS = 0.5;          // of a glyph's height: two glyphs this close either side of an upright are one line across it
export const WIDE = 0.25;           // pt: rules this close in width are one width (a run of them one rule; within it of the stroke,
                                    // written without a width of their own)

interface Cell { r: number; c: number; rs: number; cs: number }
/** [edge, from, to] a run of drawn cell sides along one edge, [edge, from, to, width] where its width is not the stroke's */
export type Run = [number, number, number] | [number, number, number, number];
export interface Grid {
  xs: number[]; ys: number[];
  cells: Cell[];
  rules: { h: Run[]; v: Run[] };   // the segments drawn
  stroke: number;                   // the rules' median width; a run of another width carries its own
  drawings: number[];               // its rules on its edges, within its extent (a line crossing one, a scheme's leader, is a
                                    // figure's; an upright's piece past its last row, the scheme frame's)
  frame: boolean;                   // a scheme's own frame
  stubs?: { drawing: number; box: Box }[];   // what a cover leaves of its rules and its edges do not draw: the frame's lines
}

interface Rule { axis: 0 | 1; at: number; from: number; to: number; pieces: number[]; virtual: boolean; joins?: number[] }
interface Border { y: number; top: boolean }   // (a scheme region's edge joining its uprights: Rule's virtual)
interface Seg { at: number; from: number; to: number; piece: number; cut?: boolean }

const CLUSTER = 1.0;                // pt: edges this close (each to the last) are one, their median
/** values clustered (each within tol of the last), each cluster's median */
const cluster = (values: readonly number[], tol = CLUSTER): number[] => clusters(values, tol).map(median);

/** the uprights' places: each cluster's median by length (a Word table's rows' cell edges drift by a rule's width, and
 *  the rows printed longest say where the column is: N5 History 2014 MS's text starts flush against its longest rows' rule) */
function placesOf(V: readonly Seg[]): number[] {
  const length = new Map<number, number>();
  for (const v of V) length.set(v.at, (length.get(v.at) ?? 0) + v.to - v.from);
  return clusters([...length.keys()], CLUSTER).map((c) => {
    const half = c.reduce((n, x) => n + length.get(x)!, 0) / 2;
    let sum = 0;
    return c.find((x) => (sum += length.get(x)!) >= half) ?? c[c.length - 1]!;
  });
}

/** the share of [lo, hi] the segments at `at` cover */
function covered(segs: readonly Seg[], at: number, lo: number, hi: number): number {
  const cover = segs.filter((s) => Math.abs(s.at - at) <= TOUCH && s.to > lo && s.from < hi).map((s) => [Math.max(s.from, lo), Math.min(s.to, hi)] as const).sort((a, b) => a[0] - b[0]);
  let total = 0, end = lo;
  for (const [a, b] of cover) if (b > end) { total += b - Math.max(a, end); end = b; }
  return total / Math.max(hi - lo, 1e-6);
}

/** groups of rules that meet: an H and a V crossing or touching, or two rules at one place continuing each other */
function components(rules: readonly Rule[], ids: readonly number[]): number[][] {
  const sets = new UnionFind(rules.length);
  const hs = ids.filter((i) => rules[i]!.axis === 0).sort((a, b) => rules[a]!.at - rules[b]!.at);
  const hAt = Float64Array.from(hs, (i) => rules[i]!.at);
  for (const v of ids) {
    const V = rules[v]!;
    if (V.axis !== 1) continue;
    let lo = 0, hi = hs.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (hAt[m]! < V.from - TOUCH) lo = m + 1; else hi = m; }
    for (let k = lo; k < hs.length && hAt[k]! <= V.to + TOUCH; k++) {
      const H = rules[hs[k]!]!;
      if (H.from - TOUCH <= V.at && V.at <= H.to + TOUCH) sets.union(v, hs[k]!);
    }
  }
  for (const axis of [0, 1]) {
    const same = ids.filter((i) => rules[i]!.axis === axis).sort((a, b) => rules[a]!.at - rules[b]!.at);
    for (let a = 0; a < same.length; a++) {
      const A = rules[same[a]!]!;
      for (let b = a + 1; b < same.length && rules[same[b]!]!.at - A.at <= TOUCH; b++) {
        const B = rules[same[b]!]!;
        if (A.from <= B.to + TOUCH && B.from <= A.to + TOUCH) sets.union(same[a]!, same[b]!);
      }
    }
  }
  const inIds = new Set(ids);
  for (const i of ids) for (const j of rules[i]!.joins ?? []) if (inIds.has(j)) sets.union(i, j);
  const groups = new Map<number, number[]>();
  for (const i of ids) { const r = sets.find(i); (groups.get(r) ?? groups.set(r, []).get(r)!).push(i); }
  return [...groups.values()];
}

interface Head { box: Box; corners: [number, number][] }

/** arrowheads: small triangles filled with ink (a dimension line's), never white ones (a UML diagram's arrows) */
function heads(pg: PageModel, inRegion: (d: number) => boolean): Head[] {
  const ds = pg.drawings, it = ds.items, out: Head[] = [];
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] !== DrawKind.SHAPE || ds.fill[d]! < 0 || ds.fill[d] === 0xffffff || !inRegion(d)) continue;
    const b: Box = [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!], n = it.start[d + 1]! - it.start[d]!;
    if (b[2] - b[0] >= HEAD || b[3] - b[1] >= HEAD || n < 2 || n > 3) continue;
    const corners: [number, number][] = [];
    let lines = true;
    for (let j = it.start[d]!; j < it.start[d + 1]!; j++) {
      if (it.kind[j] !== Item.L) { lines = false; break; }
      corners.push([it.xy[8 * j]!, it.xy[8 * j + 1]!], [it.xy[8 * j + 2]!, it.xy[8 * j + 3]!]);
    }
    if (lines) out.push({ box: b, corners });
  }
  return out;
}

/** a rule's piece ending at both ends in an arrowhead pointing away from it: a dimension line (drawn in pieces, the
 *  ends inside the heads: the piece between is the one) */
function arrowed(r: { axis: 0 | 1; at: number; from: number; to: number }, hs: readonly Head[]): boolean {
  const along = r.axis;
  const tip = (corners: [number, number][]) => {
    const at = new Map<number, number>();
    for (const c of new Set(corners.map(([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`))) {
      const v = Number(c.split(",")[along]);
      const key = [...at.keys()].find((k) => Math.abs(k - v) <= 0.5) ?? v;
      at.set(key, (at.get(key) ?? 0) + 1);
    }
    const alone = [...at].filter(([, n]) => n === 1).map(([v]) => v);
    return at.size === 2 && alone.length === 1 ? alone[0]! : null;
  };
  const away = (end: number, out: number) => {
    const [x, y] = r.axis === 0 ? [end, r.at] : [r.at, end];
    return hs.some((h) => { const t = tip(h.corners); return h.box[0] - AT_HEAD <= x && x <= h.box[2] + AT_HEAD && h.box[1] - AT_HEAD <= y && y <= h.box[3] + AT_HEAD && t !== null && (t - end) * out > AT_HEAD; });
  };
  return away(r.from, -1) && away(r.to, 1);
}

/** uprights alone with arrowheads between them: a dimension's extension lines */
function extensions(comp: readonly Rule[], hs: readonly Head[]): boolean {
  if (comp.some((r) => r.axis === 0)) return false;
  const x0 = Math.min(...comp.map((r) => r.at)), x1 = Math.max(...comp.map((r) => r.at)), y0 = Math.min(...comp.map((r) => r.from)), y1 = Math.max(...comp.map((r) => r.to));
  return hs.some((h) => x0 - AT_HEAD <= h.box[0] && h.box[2] <= x1 + AT_HEAD && y0 <= (h.box[1] + h.box[3]) / 2 && (h.box[1] + h.box[3]) / 2 <= y1);
}

/** a scheme table's own rules: its borders (across BORDER of its width, or where uprights across it end: a border
 *  outside the region) and the uprights at an x reaching two borders or more, each reaching one itself (a modulus bar
 *  in line with a column's rule reaches none) -> piece ids; those at such an x reaching none into
 *  `unreached` */
function frameOf(H: readonly Seg[], V: readonly Seg[], unreached: number[] = []): Set<number> {
  const out = new Set<number>();
  if (!H.length || !V.length) return out;
  const x0 = Math.min(...V.map((v) => v.at)), x1 = Math.max(...V.map((v) => v.at));
  if (x1 - x0 < MIN_RULE) return out;
  const across = cluster(H.map((h) => h.at), TOUCH).filter((y) => covered(H, y, x0, x1) >= BORDER);
  const ends = V.flatMap((v) => [[v.from, v.at], [v.to, v.at]] as const);
  const joints = cluster(ends.map(([y]) => y), TOUCH).filter((y) => {
    const xs = ends.filter(([e]) => Math.abs(e - y) <= TOUCH).map(([, x]) => x);
    return xs.length >= 3 && Math.max(...xs) - Math.min(...xs) >= BORDER * (x1 - x0);
  });
  const borders = cluster([...across, ...joints], TOUCH), near = (y: number, ys: number[]) => ys.some((b) => Math.abs(y - b) <= TOUCH);
  for (const h of H) if (near(h.at, across)) out.add(h.piece);
  const col = columnsOf(V), sorted = [...V].sort((a, b) => col.get(a)! - col.get(b)! || a.from - b.from), chains: Seg[][] = [];
  let chain: Seg[] = [];
  for (const v of [...sorted, null]) {
    if (chain.length && (v === null || col.get(v) !== col.get(chain[0]!) || v.from > Math.max(...chain.map((c) => c.to)) + TOUCH)) { chains.push(chain); chain = []; }
    if (v) chain.push(v);
  }
  const byX = new Map<number, { c: Seg[]; reached: Set<number> }[]>();
  for (const c of chains) {
    const lo = Math.min(...c.map((p) => p.from)) - TOUCH, hi = Math.max(...c.map((p) => p.to)) + TOUCH, key = col.get(c[0]!)!;
    (byX.get(key) ?? byX.set(key, []).get(key)!).push({ c, reached: new Set(borders.flatMap((b, k) => (lo <= b && b <= hi ? [k] : []))) });
  }
  for (const parts of byX.values()) {
    const all = new Set(parts.flatMap((p) => [...p.reached]));
    if (all.size >= 2) for (const p of parts) for (const s of p.c) if (p.reached.size) out.add(s.piece); else unreached.push(s.piece);
  }
  return out;
}

/** each upright's column: their x clustered, each within TOUCH of the last, as grid() clusters edges (binned by
 *  round(x / TOUCH), pieces at 10.39 and 10.41 fell in two bins: a column drawn row by row with that drift split) */
function columnsOf(V: readonly Seg[]): Map<Seg, number> {
  const out = new Map<Seg, number>();
  let k = -1, last = -Infinity;
  for (const v of [...V].sort((a, b) => a.at - b.at)) { if (v.at - last > TOUCH) k++; last = v.at; out.set(v, k); }
  return out;
}

/** uprights end to end at one x as one rule, unless a row rule passes through where they meet or they meet on the
 *  grid's top or bottom border */
function uprights(V: readonly Seg[], H: readonly Seg[]): Seg[][] {
  const ends = H.length ? [Math.min(...H.map((h) => h.at)), Math.max(...H.map((h) => h.at))] : [];
  const parted = (x: number, y: number) => {
    const border = ends.some((e) => Math.abs(y - e) <= TOUCH);
    return H.some((h) => Math.abs(h.at - y) <= TOUCH && ((h.from < x - TOUCH && h.to > x + TOUCH) || (border && h.from - TOUCH <= x && x <= h.to + TOUCH)));
  };
  const out: Seg[][] = [], col = columnsOf(V);
  let end = 0;
  for (const v of [...V].sort((a, b) => col.get(a)! - col.get(b)! || a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && col.get(v) === col.get(last[0]!) && v.from <= end + TOUCH && !parted(v.at, v.from)) { last.push(v); end = Math.max(end, v.to); }
    else { out.push([v]); end = v.to; }
  }
  return out;
}

/** one group of meeting rules made a table, or null: its edges, its cells, its rules as drawn (borders: a scheme region's
 *  edges joining its uprights, drawing nothing) */
function grid(H0: readonly Seg[], V0: readonly Seg[], words: readonly Box[], width: (piece: number) => number, drawing: (piece: number) => number, borders: readonly Border[] = [], columns: readonly number[] = []): Omit<Grid, "frame"> | null {
  const H = [...H0], edges = edgesOf(H, V0, words, width, borders, columns);
  if (!edges) return null;
  const { xs, ys, V } = edges, x0 = xs[0]!, x1 = xs[xs.length - 1]!, y0 = ys[0]!, y1 = ys[ys.length - 1]!;
  if (H.some((h) => h.from < x0 - BEYOND || h.to > x1 + BEYOND) || V.some((v) => v.from < y0 - BEYOND || v.to > y1 + BEYOND)) return null;   // (a diagram's lines run on past it)
  const holds = (b: Box, bx0: number, by0: number, bx1: number, by1: number) => { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; return bx0 <= cx && cx <= bx1 && by0 <= cy && cy <= by1; };
  const inside = words.filter((b) => holds(b, x0, y0, x1, y1)).length;
  if ((xs.length > GRAPH || ys.length > GRAPH) && inside < ((xs.length - 1) * (ys.length - 1)) / 4) return null;   // (a graph's grid)
  const nr = ys.length - 1, nc = xs.length - 1;
  if (nc === 1 && x1 - x0 < NARROW) return null;    // (bars round a character)
  if (!H.length && y1 - y0 < ONE_LINE) return null;  // (a line's bars, nothing across them)
  if (H0.length === 1 && !V0.some((v) => v.from - 1 <= H0[0]!.at && H0[0]!.at <= v.to + 1)) return null;   // (one rule no upright meets: a fraction's bar over
                                                     //  its denominator's moduli, old Higher Mathematics 2011 MS's OB.OM/|OB||OM|)
  const cells = cellsOf(H, V, xs, ys);
  const filled = cells.filter((cl) => words.some((b) => holds(b, xs[cl.c]!, ys[cl.r]!, xs[cl.c + cl.cs]!, ys[cl.r + cl.rs]!))).length;
  if (filled < 2) return null;                       // (boxes in a diagram)
  const stroke = r2(median([...H0, ...V0].map((s) => width(s.piece))));
  const own = new Set<number>();                    // (its rules: on its edges and within its extent; an upright's piece below
  const within = (s: Seg, lo: number, hi: number) => Math.min(s.to, hi) > Math.max(s.from, lo);   //  its last row is the scheme frame's)
  for (const s of H0) if (ys.some((e) => Math.abs(s.at - e) <= TOUCH) && within(s, xs[0]!, xs[nc]!)) own.add(drawing(s.piece));
  for (const s of V0) if (xs.some((e) => Math.abs(s.at - e) <= TOUCH) && within(s, ys[0]!, ys[nr]!)) own.add(drawing(s.piece));
  return { xs: xs.map(r2), ys: ys.map(r2), cells, rules: rulesOf(H, V, xs, ys, width, stroke), stroke, drawings: [...own].sort((a, b) => a - b) };
}

/** a group's edges: its uprights' places (stubs left out: a neighbouring row's rules' ends, never a row's whole side)
 *  that run down more than EDGE of it, its levels' (within the uprights' span) that run across more than EDGE, or where an inner upright stops
 *  short of a line printed across its column; null under two either way */
function edgesOf(H: readonly Seg[], V0: readonly Seg[], words: readonly Box[], width: (piece: number) => number, borders: readonly Border[], columns: readonly number[]): { xs: number[]; ys: number[]; V: Seg[] } | null {
  let V = [...V0];
  if (V.length) {                                    // (stubs: a neighbouring row's rules' ends; never a row's whole side,
    const longest = Math.max(...V.map((v) => v.to - v.from));   //  a level rule at each end: old Higher Biology 2007 MS Q5's
    const ruled = (x: number, y: number) => H.some((h) => Math.abs(h.at - y) <= TOUCH && h.from - TOUCH <= x && x <= h.to + TOUCH);
    // (or the scheme region's edge it reaches, the row's border printed over it in the piece before: N5 Graphic
    //  Communication 2024 MS Q2 (h)'s first row, 42 pt beside its last's 174; old Higher Mathematics 2014's label rows)
    const edged = (y: number, top: boolean) => borders.some((b) => b.top === top && (top ? y < b.y + NEAR : y > b.y - NEAR));
    V = uprights(V, H).filter((r) => {             //  12.6 pt headings over 76 pt cells)
      const from = r[0]!.from, to = Math.max(...r.map((v) => v.to)), x = r[0]!.at;
      const top = ruled(x, from) || edged(from, true), foot = ruled(x, to) || edged(to, false);
      // (or on one of its scheme page's columns from a border: the column's rule however short, printed beside a row's
      //  first lines over a figure across the row, AH Physics 2020 scheme Q15 (b)'s over its graph; never what a cover
      //  leaves of a rule running on under it, drawn as the table's stubs: old AH Chemistry 2014 scheme Q10 (c)'s)
      const column = !r.some((v) => v.cut) && columns.some((c) => Math.abs(c - x) <= TOUCH);
      return to - from >= STUB * longest || (to - from > 2 * TOUCH && ((top && foot) || ((top || foot) && column)));
    }).flat();
  }
  let xs = placesOf(V);
  if (xs.length < 2) return null;
  const vTop = Math.min(...V.map((v) => v.from)), vBottom = Math.max(...V.map((v) => v.to));
  // an upright ending, or a sliver of rule lying, within a thick rule's band, further from its middle than the edges'
  // clustering joins, is on it: Word draws a 2 pt border as filled boxes and makes that row's border band as tall,
  // every column's uprights ending at its near or far edge, a point off its middle (Higher CS 2026 Q7's scheme); a thin
  // rule's ends cluster as they are
  const end = (y: number) => H.find((h) => Math.abs(h.at - y) > CLUSTER && Math.abs(h.at - y) <= width(h.piece) / 2 + WIDE)?.at ?? y;
  let ys = cluster([...H.map((h) => end(h.at)), ...V.map((v) => end(v.from)), ...V.map((v) => end(v.to))]);
  const inV = ys.filter((y) => vTop - TOUCH <= y && y <= vBottom + TOUCH);
  if (inV.length) ys = inV;
  if (ys.length < 2) return null;
  xs = xs.filter((x, k) => k === 0 || k === xs.length - 1 || covered(V, x, ys[0]!, ys[ys.length - 1]!) > EDGE);
  const across = (b: Box, x: number) => {          // (a glyph of a line running on across x: one over it, or two either side
    if (b[0] < x - 0.3 && b[2] > x + 0.3) return true;       //  of it a word space apart at most, on its line)
    const h = b[3] - b[1], same = words.filter((o) => Math.abs((o[1] + o[3]) / 2 - (b[1] + b[3]) / 2) <= h / 2);
    const left = Math.max(-Infinity, ...same.filter((o) => o[2] <= x).map((o) => o[2])), right = Math.min(Infinity, ...same.filter((o) => o[0] >= x).map((o) => o[0]));
    return b[2] <= x && b[2] === left && right - left <= ACROSS * h;
  };
  const stops: number[] = [];                      // (an inner upright stopping where a line printed across its column runs on
  for (const v of V) {                              //  past its end: its rule drawn in the rows it is, not through that line:
    if (v.at <= xs[0]! + TOUCH || v.at >= xs[xs.length - 1]! - TOUCH) continue;   //  AH CS schemes' code)
    const crosses = (b: Box, below: boolean) => (below ? b[1] >= v.to - TOUCH && b[1] <= vBottom : b[3] <= v.from + TOUCH && b[3] >= vTop) && across(b, v.at);
    const runsOn = (y: number) => V.some((w) => w !== v && Math.abs(w.at - v.at) <= TOUCH && w.from <= y + TOUCH && w.to >= y - TOUCH && (w.to > y + TOUCH || w.from < y - TOUCH));
    if (v.to < vBottom - TOUCH && !runsOn(v.to) && (words.some((b) => crosses(b, true)) || vBottom - v.to >= ONE_LINE)) stops.push(v.to);   // (a line or more short:
    if (v.from > vTop + TOUCH && !runsOn(v.from) && (words.some((b) => crosses(b, false)) || v.from - vTop >= ONE_LINE)) stops.push(v.from);  //  a figure's under it)
  }
  ys = ys.filter((y, k) => k === 0 || k === ys.length - 1 || covered(H, y, xs[0]!, xs[xs.length - 1]!) > EDGE || stops.some((e) => Math.abs(e - y) <= TOUCH));
  return { xs, ys, V };
}

/** the cells: from each free top-left place, as many columns as no upright parts (DIVIDES of a side) and rows as no
 *  level parts and are ruled as this one at its sides (not where uprights stop) */
function cellsOf(H: readonly Seg[], V: readonly Seg[], xs: readonly number[], ys: readonly number[]): Cell[] {
  const nr = ys.length - 1, nc = xs.length - 1;
  const right = Array.from({ length: nr }, (_, r) => Array.from({ length: nc - 1 }, (_, c) => covered(V, xs[c + 1]!, ys[r]!, ys[r + 1]!) >= DIVIDES));
  const below = Array.from({ length: nr - 1 }, (_, r) => Array.from({ length: nc }, (_, c) => covered(H, ys[r + 1]!, xs[c]!, xs[c + 1]!) >= DIVIDES));
  const owner = new Map<string, Cell>();
  for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
    if (owner.has(`${r},${c}`)) continue;
    let cs = 1, rs = 1;
    while (c + cs < nc && !right[r]![c + cs - 1]) cs++;
    const same = (rr: number) => (c === 0 || right[rr]![c - 1]!) && (c + cs === nc || right[rr]![c + cs - 1]!)   // (the row below ruled as this one
      && Array.from({ length: cs - 1 }, (_, k) => right[rr]![c + k]!).every((x) => !x);                        //  at its sides: not where uprights stop)
    while (r + rs < nr && Array.from({ length: cs }, (_, k) => c + k).every((cc) => !below[r + rs - 1]![cc]) && same(r + rs)) rs++;
    const cell = { r, c, rs, cs };
    for (let rr = r; rr < r + rs; rr++) for (let cc = c; cc < c + cs; cc++) if (!owner.has(`${rr},${cc}`)) owner.set(`${rr},${cc}`, cell);
  }
  return [...new Set(owner.values())].sort((a, b) => a.r - b.r || a.c - b.c || a.rs - b.rs || a.cs - b.cs);
}

/** each edge's drawn sides as runs, a run broken where the width changes; a run's width written only where it is not
 *  the table's stroke */
function rulesOf(H: readonly Seg[], V: readonly Seg[], xs: readonly number[], ys: readonly number[], width: (piece: number) => number, stroke: number): Grid["rules"] {
  const nr = ys.length - 1, nc = xs.length - 1, rules: Grid["rules"] = { h: [], v: [] };
  // a cell's side as drawn: null, or its width, the widest the pieces covering DIVIDES of it give (a 2 pt border printed
  // over the thin grid round the cells to fill: Higher CS 2026 Q7's "highlighted boxes"); a piece draws the edge
  // nearest it only (two columns' rules 1.3 pt apart, each in its own rows: Mechanics 2018 scheme Q12 (a)'s and its
  // alternative's, drawn both through both)
  const nearest = (places: readonly number[], at: number) => places.reduce((b, p) => (Math.abs(p - at) < Math.abs(b - at) ? p : b));
  const side = (segs: readonly Seg[], places: readonly number[], at: number, lo: number, hi: number): number | null => {
    const near = segs.filter((s) => Math.abs(s.at - at) <= TOUCH && s.to > lo && s.from < hi && nearest(places, s.at) === at);
    for (const w of [...new Set(near.map((s) => width(s.piece)))].sort((a, b) => b - a)) {
      if (covered(near.filter((s) => width(s.piece) >= w - WIDE), at, lo, hi) >= DIVIDES) return w;
    }
    return null;
  };
  const drawnRuns = (n: number, drawn: (k: number) => number | null, push: (rule: [number, number] | [number, number, number]) => void) => {
    let run: number | null = null, ws: number[] = [];
    const flush = (to: number) => { const w = r2(median(ws)); push(Math.abs(w - stroke) > WIDE ? [run!, to, w] : [run!, to]); run = null; ws = []; };
    for (let k = 0; k < n; k++) {
      const w = drawn(k);
      if (run !== null && (w === null || Math.abs(w - ws[0]!) > WIDE)) flush(k);
      if (w !== null) { run ??= k; ws.push(w); }
    }
    if (run !== null) flush(n);
  };
  ys.forEach((y, e) => drawnRuns(nc, (c) => side(H, ys, y, xs[c]!, xs[c + 1]!), (r) => rules.h.push([e, ...r])));
  xs.forEach((x, e) => drawnRuns(nr, (r) => side(V, xs, x, ys[r]!, ys[r + 1]!), (r) => rules.v.push([e, ...r])));
  return rules;
}

/** whether a grid's rules draw a piece of rule: on its edge, DIVIDES of its length */
function drawnBy(g: Omit<Grid, "frame">, s: Seg, axis: 0 | 1): boolean {
  const places = axis === 1 ? g.xs : g.ys, along = axis === 1 ? g.ys : g.xs, runs = axis === 1 ? g.rules.v : g.rules.h;
  return runs.some(([e, a, b]) => Math.abs(places[e]! - s.at) <= CLUSTER && Math.min(along[b]!, s.to) - Math.max(along[a]!, s.from) >= DIVIDES * (s.to - s.from));
}

/** a level rule at an underline's depth (decorations.ts' UNDER) under one line of words, its ends within half an em of
 *  theirs, not standing on uprights at both ends: the words' underline, never a table's side (Higher CS 2015 MS Q14's
 *  "Reference Language", underlined from its column's rule, was its cell's foot drawn across the column) */
function underline(pg: PageModel, r: Rule, rules: readonly Rule[]): boolean {
  if (r.axis !== 0 || r.virtual) return false;
  const g = pg.glyphs, over: number[] = [];
  for (let k = 0; k < g.n; k++) {
    if (g.dir[k] !== 0 || isSpace(g.c[k]!)) continue;
    const cx = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, depth = r.at - g.y[k]!;
    if (r.from - 0.5 <= cx && cx <= r.to + 0.5 && UNDER[0] <= depth && depth <= UNDER[1] * g.size[k]!) over.push(k);
  }
  if (!over.length) return false;
  const em = Math.max(...over.map((k) => g.size[k]!)), x0 = Math.min(...over.map((k) => g.box[4 * k]!)), x1 = Math.max(...over.map((k) => g.box[4 * k + 2]!));
  if (Math.abs(r.from - x0) > 0.5 * em || Math.abs(r.to - x1) > 0.5 * em) return false;
  const upright = (x: number) => rules.some((u) => u.axis === 1 && Math.abs(u.at - x) <= 1.5 && u.from <= r.at + 1.5 && u.to >= r.at - 1.5);
  return !(upright(r.from) && upright(r.to));
}

/** a level rule from an upright to a free end inside a cell, FREE or more from any upright, a glyph beside that end
 *  standing across its level: a fraction's bar against its cell's side, on the axis of the "=" before it (old AH Physics
 *  2011 MS Q8's sin θ), never a cell's side; a row's rule lies between lines */
function hangs(pg: PageModel, r: Rule, rules: readonly Rule[]): boolean {
  if (r.axis !== 0 || r.virtual) return false;
  const at = (x: number, d: number) => rules.some((u) => u.axis === 1 && !u.virtual && Math.abs(u.at - x) <= d && u.from <= r.at + TOUCH && u.to >= r.at - TOUCH);
  const free = at(r.from, TOUCH) && !at(r.to, FREE) ? r.to : at(r.to, TOUCH) && !at(r.from, FREE) ? r.from : null;
  if (free === null) return false;
  const g = pg.glyphs, out = free === r.to ? 1 : -1;
  for (let k = 0; k < g.n; k++) {
    if (isSpace(g.c[k]!) || !(g.box[4 * k + 1]! < r.at && r.at < g.box[4 * k + 3]!)) continue;
    const gap = out > 0 ? g.box[4 * k]! - free : free - g.box[4 * k + 2]!;
    if (gap >= -TOUCH && gap <= g.size[k]!) return true;
  }
  return false;
}

/**
 * the tables of a region: its rules are the drawings `take` accepts (in the region, not furniture, not claimed but by
 * a table), `words` its text's boxes (a graph's grid tells itself by them); `scheme` for a scheme's side
 */
export function grids(pg: PageModel, rect: Box, take: (d: number) => boolean, inRegion: (d: number) => boolean, words: readonly Box[], scheme: boolean): Grid[] & { frame?: number[] } {
  const out = gridsWith(pg, rect, take, inRegion, words, scheme, true);   // (a bar left out never makes a table: a diagram's line
  if (!out.hung) return out;                                              //  gone, what is left passing for one, old Human Biology 2008 Q4)
  const before = gridsWith(pg, rect, take, inRegion, words, scheme, false);
  return out.length > before.length ? before : out;
}

function gridsWith(pg: PageModel, rect: Box, take: (d: number) => boolean, inRegion: (d: number) => boolean, words: readonly Box[], scheme: boolean, bars: boolean): Grid[] & { frame?: number[]; hung?: boolean } {
  const rl = pg.rules(), ds = pg.drawings, P = rl.pieces, C = rl.chains, columns = scheme ? schemeRules(pg).columns : [];   // (a scheme page's column rules)
  const ok = new Uint8Array(ds.n);
  for (let d = 0; d < ds.n; d++) {
    const k = ds.kind[d];
    if ((k !== DrawKind.H && k !== DrawKind.V) || ds.dash[d] || !take(d)) continue;
    const colour = ds.stroke[d]! >= 0 ? ds.stroke[d]! : ds.fill[d]!;
    if (colour >= 0 && pale(colour)) continue;
    const w = ds.box[4 * d + 2]! - ds.box[4 * d]!, h = ds.box[4 * d + 3]! - ds.box[4 * d + 1]!;
    if (Math.max(w, h) < MIN_RULE) continue;      // (thin already: a drawing is level or upright only thinner than paths.ts' RULE)
    ok[d] = 1;
  }
  const rules: Rule[] = [];
  for (let c = 0; c < C.n; c++) {
    let cur: number[] = [], to = -Infinity;
    const flush = () => {
      if (!cur.length) return;
      const axis = P.axis[cur[0]!] as 0 | 1;
      rules.push({ axis, at: median(cur.map((j) => P.at[j]!)), from: Math.min(...cur.map((j) => P.from[j]!)), to: Math.max(...cur.map((j) => P.to[j]!)), pieces: cur, virtual: false });
      cur = []; to = -Infinity;
    };
    for (let i = C.start[c]!; i < C.start[c + 1]!; i++) {
      const j = C.pieces[i]!;
      if (!ok[P.drawing[j]!]) { flush(); continue; }
      if (cur.length && P.from[j]! - to > TOUCH) flush();
      cur.push(j); to = Math.max(to, P.to[j]!);
    }
    flush();
  }
  for (let i = rules.length - 1; i >= 0; i--) if (underline(pg, rules[i]!, rules)) rules.splice(i, 1);
  let hung = false;
  if (bars) for (let i = rules.length - 1; i >= 0; i--) if (hangs(pg, rules[i]!, rules)) {
    if (TRACING) trace("tables.hangs", rules[i]!.pieces.map((j) => drawingSubject(pg, P.drawing[j]!)));
    rules.splice(i, 1);
    hung = true;
  }
  // uprights running past the region's top or bottom: cut at its edge when a line or more past it; on a scheme's
  // side the edge joins them, and those ending within NEAR inside it, as a border (virtual: it draws nothing), so a
  // row's columns are one table though its borders are the next row's or the header's
  const clip = new Map<number, [number, number]>(), edgeRules = new Set<number>();
  for (const [edge, y] of [[0, rect[1]], [1, rect[3]]] as const) {
    const reach: number[] = [];
    rules.forEach((r, i) => {
      if (r.axis !== 1 || r.virtual) return;
      if (edge === 0 ? r.from < y + (scheme ? NEAR : -0.5) && r.to > y + TOUCH : r.to > y - (scheme ? NEAR : -0.5) && r.from < y - TOUCH) reach.push(i);
    });
    for (const i of reach) {
      const r = rules[i]!;
      if (!(edge === 0 ? r.from < y - PAST : r.to > y + PAST)) continue;
      if (edge === 0) r.from = y; else r.to = y;
      for (const j of r.pieces) { const [a, b] = clip.get(j) ?? [P.from[j]!, P.to[j]!]; clip.set(j, edge === 0 ? [Math.max(a, y), b] : [a, Math.min(b, y)]); }
    }
    if (scheme && reach.length > 1) rules.push({ axis: 0, at: y, from: Math.min(...reach.map((i) => rules[i]!.at)), to: Math.max(...reach.map((i) => rules[i]!.at)), pieces: [], virtual: true, joins: reach });
    if (scheme) for (const i of reach) for (const j of rules[i]!.pieces) edgeRules.add(j);   // (a scheme's column rules, row to row)
  }
  if (scheme) for (const [edge, x] of [[0, rect[0]], [1, rect[2]]] as const) for (const r of rules) {   // (on a scheme's side,
    if (r.axis !== 0 || r.virtual || !(edge === 0 ? r.from < x - TOUCH : r.to > x + TOUCH)) continue;   //  level rules running
    if (edge === 0) r.from = x; else r.to = x;                                                         //  past its left or
    for (const j of r.pieces) { const [a, b] = clip.get(j) ?? [P.from[j]!, P.to[j]!]; clip.set(j, edge === 0 ? [Math.max(a, x), b] : [a, Math.min(b, x)]); }   //  right
  }                                                                                                     //  edge cut there: a column left out, index/columns.ts)
  const seg = (j: number): Seg => { const [from, to] = clip.get(j) ?? [P.from[j]!, P.to[j]!]; return { at: P.at[j]!, from, to, piece: j }; };
  const segsOf = (ids: readonly number[], axis: 0 | 1) => ids.flatMap((i) => (rules[i]!.axis === axis ? rules[i]!.pieces.map(seg) : [])).filter((s) => s.to > s.from || axis === 0);
  // (a table's rules cut where a white cover painted after them hides them, its ink spanned across: drawn where they show, old
  //  AH Chemistry 2014 MS Q10's uprights behind its reactions, where 0.3 pt of a rule past the cover's edge still prints,
  //  old Higher Biology 2008 Q20's; only what is a table without the cut: a circuit's wires, cut at its components' white
  //  boxes, stay a figure's, N5 Engineering Science 2017 Q8)
  const width = (j: number) => Math.max(P.axis[j] === 0 ? P.box[4 * j + 3]! - P.box[4 * j + 1]! : P.box[4 * j + 2]! - P.box[4 * j]!, ds.width[P.drawing[j]!] ?? 0);
  const po = pg.paintOuts;
  const shown = (s: Seg, a: 0 | 1): Seg[] => {
    const j = s.piece, b0 = P.box[4 * j + (a === 0 ? 1 : 0)]!, b1 = P.box[4 * j + (a === 0 ? 3 : 2)]!, half = width(j) / 2, lo = (b0 + b1) / 2 - half, hi = (b0 + b1) / 2 + half;   // (its ink, stroke and all)
    let parts: [number, number][] = [[s.from, s.to]];
    for (let i = 0; i < po.n; i++) {
      if (!po.cover[i] || po.seq[i]! < ds.seq[P.drawing[j]!]! || po.box[4 * i + (a === 0 ? 1 : 0)]! > lo + COVER_EDGE || po.box[4 * i + (a === 0 ? 3 : 2)]! < hi - COVER_EDGE) continue;
      const c0 = po.box[4 * i + (a === 0 ? 0 : 1)]!, c1 = po.box[4 * i + (a === 0 ? 2 : 3)]!;
      parts = parts.flatMap(([f, t]): [number, number][] => (c1 <= f || c0 >= t ? [[f, t]] : ([[f, c0], [c1, t]] as [number, number][]).filter(([x, y]) => y - x > TOUCH)));
    }
    return parts.map(([f, t]) => (f === s.from && t === s.to ? s : { ...s, from: f, to: t, cut: true }));
  };
  let comps = components(rules, rules.map((_, i) => i));
  const hs = heads(pg, inRegion);
  if (hs.length) comps = comps.filter((c) => !c.some((i) => rules[i]!.pieces.some((j) => arrowed({ axis: rules[i]!.axis, at: P.at[j]!, from: P.from[j]!, to: P.to[j]! }, hs)))
    && !extensions(c.map((i) => rules[i]!).filter((r) => !r.virtual), hs));
  const drawing = (j: number) => P.drawing[j]!;
  const bordersOf = (c: readonly number[]): Border[] => c.filter((i) => rules[i]!.virtual).map((i) => ({ y: rules[i]!.at, top: rules[i]!.at === rect[1] }));
  let frame = new Set<number>();
  const out: Grid[] & { frame?: number[]; hung?: boolean } = [];
  out.hung = hung;
  if (scheme) {
    const all = rules.map((_, i) => i);
    const unreached: number[] = [];
    frame = frameOf(segsOf(all, 0), segsOf(all, 1), unreached);
    if (TRACING) for (const j of unreached) trace("tables.unreached", [drawingSubject(pg, P.drawing[j]!)]);
    const isFrame = (i: number) => rules[i]!.pieces.some((j) => frame.has(j));
    const cols = rules.filter((r, i) => r.axis === 1 && isFrame(i)).map((r) => r.at);
    const inner = (i: number) => rules[i]!.axis === 1 && !isFrame(i) && cols.every((x) => Math.abs(rules[i]!.at - x) > TOUCH);
    comps = comps.flatMap((c) => {                    // (a group holding the frame and what is drawn inside its cells: split)
      if (!c.some(isFrame) || !c.some(inner)) return [c];
      const split = [true, false].flatMap((keep) => components(rules, c.filter((i) => rules[i]!.virtual || isFrame(i) === keep)));
      return split.some((cc) => cc.every((i) => rules[i]!.virtual || isFrame(i)) && grid(segsOf(cc, 0), segsOf(cc, 1), words, width, drawing, bordersOf(cc), columns)) ? split : [c];
    });
  }
  for (const c of comps) {
    const whole = grid(segsOf(c, 0), segsOf(c, 1), words, width, drawing, bordersOf(c), columns);
    if (!whole) continue;
    const H = segsOf(c, 0), V = segsOf(c, 1), H1 = H.flatMap((h) => shown(h, 0)), V1 = V.flatMap((v) => shown(v, 1));
    const cut = H1.length !== H.length || V1.length !== V.length || H1.some((h, k) => h.from !== H[k]!.from || h.to !== H[k]!.to) || V1.some((v, k) => v.from !== V[k]!.from || v.to !== V[k]!.to);
    if (cut && TRACING) trace("tables.covered", c.flatMap((i) => rules[i]!.pieces.slice(0, 1).map((j) => drawingSubject(pg, P.drawing[j]!))));
    const g = cut ? { ...(grid(H1, V1, words, width, drawing, bordersOf(c), columns) ?? whole), drawings: whole.drawings } : whole;
    const stubs = [...H1.filter((h) => h.cut && !drawnBy(g, h, 0)).map((h) => ({ drawing: drawing(h.piece), box: [h.from, h.at, h.to, h.at] as Box })),
      ...V1.filter((v) => v.cut && !drawnBy(g, v, 1)).map((v) => ({ drawing: drawing(v.piece), box: [v.at, v.from, v.at, v.to] as Box }))];
    out.push({ ...g, ...(stubs.length ? { stubs } : {}), frame: scheme && c.every((i) => rules[i]!.virtual || rules[i]!.pieces.some((j) => frame.has(j))) });
  }
  if (scheme) {                                       // (the frame's rules, those no grid takes too, and its junctions:
    const own = new Set([...frame, ...edgeRules].map((j) => P.drawing[j]!));   //  the scheme's, never a figure's)
    const rulesAt: number[][] = [];                   // (any of the region's rules, as the junctions take them)
    for (let d = 0; d < ds.n; d++) if ((ds.kind[d] === DrawKind.H || ds.kind[d] === DrawKind.V) && inRegion(d) && Math.max(ds.box[4 * d + 2]! - ds.box[4 * d]!, ds.box[4 * d + 3]! - ds.box[4 * d + 1]!) > 2 * JUNCTION) rulesAt.push([ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!]);
    const touch = (a: number[], b: number[]) => a[0]! <= b[2]! + 0.1 && b[0]! <= a[2]! + 0.1 && a[1]! <= b[3]! + 0.1 && b[1]! <= a[3]! + 0.1;
    const dots = Array.from({ length: ds.n }, (_, d) => d).filter((d) => {
      const w = ds.box[4 * d + 2]! - ds.box[4 * d]!, h = ds.box[4 * d + 3]! - ds.box[4 * d + 1]!;
      return !own.has(d) && take(d) && Math.min(w, h) <= JUNCTION && Math.max(w, h) < MIN_RULE;
    });
    for (let grown = true; grown;) {                  // (a joint drawn as dots side by side, one doubled: each beside a
      grown = false;                                  //  taken one counts it a rule, Higher Sociology 2023 MS Q6's)
      for (const d of dots) {
        const b = [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
        if (own.has(d) || rulesAt.filter((r) => touch(b, r)).length < 2) continue;
        own.add(d); rulesAt.push(b); grown = true;
      }
    }
    out.frame = [...own].sort((a, b) => a - b);
  }
  return out;
}
