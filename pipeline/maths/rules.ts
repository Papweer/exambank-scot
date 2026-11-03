// A region's horizontal rules as the formula reader takes them (docs/converter/4_formulas.md, "Bars (`rules.ts`)"):
// each candidate bar once, with what the decision list reads of it. constructs.ts decides what each
// is (a fraction's bar, a vinculum, an overline, an underline or a figure's line).
//   bars(pg, drawings, sh, pics) -> Bar[]: the region's solid level rules no thicker than BAR_MAX, a rule drawn in steps
//   one bar (rule lines' stepped), BAR_LENGTH long; the vinculum of each root drawn with its sign; the level lines a root
//   sign's strokes hold besides (one path holds the tick and the fraction bar under the vinculum); the bars read from
//   the pictures its glyphs were read from (a formula printed as a bitmap: pg.rulesRead)
//   runsOn(bar, sh): another rule at its height runs on from an end (graph paper drawn a square at a time)
//   raisedUnderline(bar, bars, reach): Word's underline of a raised run, from a longer bar's end
//   headed(bar, sh, taken): an arrowhead at an end (a reaction's arrow drawn as a rule and a head: AH Chemistry 2016 Q8),
//   never a drawing a construct took (a root's sign under the bar's end: 2017 AH Q6's ∫ limit 1/√10)
//   pieced(bar, ...): a piece of an underline broken at its spaces
//   joined(bar, sh, taken): a vertical rule meets an end or crosses it (a short division's bracket, a table's rules: 2019 AH
//   scheme Q12), a shape hangs from an end (a long division's bracket), or a line drawn from along it (a diagram's)

import { DrawKind } from "../pdf/paths.ts";
import type { PageModel } from "../pdf/page.ts";
import { AT_HEAD, HEAD } from "../pdf/rulelines.ts";
import { BAR_LENGTH, radicals, type Radical, type Shapes } from "./drawn.ts";

export const BAR_MAX = 1.5;         // pt: a fraction bar or vinculum is no thicker
const HEAD_ASPECT = 0.6;            // an arrowhead is at least this wide for its height

export interface Bar {
  drawings: number[];               // its drawings (a stepped bar's pieces'; a drawn root's sign and vinculum)
  x0: number; x1: number; y: number; top: number; bottom: number;
  sign?: Radical;                   // the root sign drawn with it
}

const JOIN = 0.5;                   // pt: a vertical rule this near a bar's end meets it

export function bars(pg: PageModel, drawings: readonly number[], sh: Shapes, pics: ReadonlySet<number> = new Set()): Bar[] {
  const ds = pg.drawings, rl = pg.rules(), p = rl.pieces, out: Bar[] = [];
  // a root's vinculum drawn again as a rule is its
  const ids: number[] = [], roots = radicals(sh), signs = new Set(roots.flatMap((r) => r.drawings));
  for (const d of drawings) {
    if (ds.kind[d] !== DrawKind.H || ds.dash[d] || signs.has(d)) continue;   // (a dashed rule is a diagram's: N5 2025 P2 Q14's)
    for (let i = rl.first[d]!; i < rl.first[d + 1]!; i++) if (p.box[4 * i + 3]! - p.box[4 * i + 1]! <= BAR_MAX) ids.push(i);
  }
  for (const chain of rl.stepped(ids, BAR_LENGTH[0])) {
    const x0 = Math.min(...chain.map((i) => p.box[4 * i]!)), x1 = Math.max(...chain.map((i) => p.box[4 * i + 2]!));
    if (x1 - x0 < BAR_LENGTH[0] || x1 - x0 > BAR_LENGTH[1]) continue;
    const top = Math.min(...chain.map((i) => p.box[4 * i + 1]!)), bottom = Math.max(...chain.map((i) => p.box[4 * i + 3]!));
    const first = chain[0]!, y = (p.box[4 * first + 1]! + p.box[4 * first + 3]!) / 2;
    out.push({ drawings: [...new Set(chain.map((i) => p.drawing[i]!))], x0, x1, y, top, bottom });
  }
  for (const r of roots) {
    const [bx0, y, bx1] = r.bar, w = 0.5;
    out.push({ drawings: r.drawings, x0: bx0, x1: bx1, y, top: y - w / 2, bottom: y + w / 2, sign: r });
    for (const b of r.bars) {
      const yb = (b[1] + b[3]) / 2;
      if (b[2] - b[0] >= BAR_LENGTH[0]) out.push({ drawings: [], x0: b[0], x1: b[2], y: yb, top: b[1], bottom: b[3] });
    }
  }
  for (const r of pg.rulesRead) if (pics.has(r.pic)) out.push({ drawings: [], x0: r.box[0], x1: r.box[2], y: (r.box[1] + r.box[3]) / 2, top: r.box[1], bottom: r.box[3] });
  return out;
}

/** another rule at the bar's height runs on from either end, within a point (graph paper's lines, drawn a square at a
 *  time over a label) */
export function runsOn(bar: Bar, sh: Shapes): boolean {
  return sh.near([bar.x0 - 1, bar.y - 0.5, bar.x1 + 1, bar.y + 0.5], 0).some((e) => {
    if (bar.drawings.includes(e) || sh.kind(e) !== DrawKind.H) return false;
    const b = sh.box(e);
    return Math.abs((b[1] + b[3]) / 2 - bar.y) < 0.5 && (Math.abs(b[2] - bar.x0) < 1.0 || Math.abs(b[0] - bar.x1) < 1.0);
  });
}

/** Word's underline of a raised run: a rule shorter and thinner than a bar it starts where that ends (within JOIN), over
 *  it by no more than reach, where its numerator stands (old Higher Chemistry 2009 scheme Q14's 1×10⁻¹⁴ over 1×10⁻¹: the
 *  −14's underline 5.4 pt over the fraction's bar, 0.36 pt thick to its 0.54) */
export function raisedUnderline(bar: Bar, bars: readonly Bar[], reach: number): boolean {
  return bars.some((e) => e !== bar && Math.abs(bar.x0 - e.x1) <= JOIN && 0 < e.y - bar.y && e.y - bar.y <= reach
    && bar.bottom - bar.top < e.bottom - e.top && bar.x1 - bar.x0 < e.x1 - e.x0);
}

/** a vertical rule reaching the bar's line at an end (within JOIN) or across it (a short division's "7⌊276" with its rule
 *  under the 276, a table's rules: 2019 AH Mathematics scheme Q12's working), a shape holding an end (a long division's
 *  bracket under its bar's start: old 2015 AH scheme Q17), or a line drawn from anywhere along it (a ribosome's outline
 *  on an mRNA strand, the letters either side no fraction: Higher Biology 2024 P2 Q1); never a construct's (taken); a
 *  fraction's bar stands free, a modulus bar beside it a point or more off */
export function joined(bar: Bar, sh: Shapes, taken: ReadonlySet<number> = new Set()): boolean {
  const fill = sh.pg.drawings.fill;
  return sh.near([bar.x0 - JOIN, bar.top - JOIN, bar.x1 + JOIN, bar.bottom + JOIN], 0).some((e) => {
    if (bar.drawings.includes(e) || taken.has(e)) return false;
    const b = sh.box(e), x = (b[0] + b[2]) / 2;
    if (sh.kind(e) === DrawKind.V) return bar.x0 - JOIN <= x && x <= bar.x1 + JOIN && b[1] - JOIN <= bar.y && bar.y <= b[3] + JOIN;
    if (sh.kind(e) !== DrawKind.SHAPE || b[3] - b[1] < 4 * JOIN || Math.abs(b[1] - bar.y) > 2 * JOIN) return false;
    // its top at the bar: wider than it is tall, unfilled, a diagram's along it; else at an end: a letter's outline or
    // a denominator's drawn bracket under it, old AH 2012 Q16; a root's sign or a bracket round a fraction holds its
    // bar's end lower down
    return fill[e]! < 0 && b[2] - b[0] >= b[3] - b[1] ? b[0] - JOIN <= bar.x1 && bar.x0 <= b[2] + JOIN
      : [bar.x0, bar.x1].some((x) => b[0] - JOIN <= x && x <= b[2] + JOIN);
  });
}

/** an arrowhead holding one of its ends (within AT_HEAD): a small shape filled with ink, at least twice the bar's
 *  thickness tall and under HEAD, no narrower than HEAD_ASPECT of its height (a bracket drawn beside a fraction is
 *  narrow); the bar an arrow's shaft (AH Chemistry 2016 Q8's reaction arrow, its head a filled 10 × 5 pt curve, with
 *  the step's ① over it and AlCl₃ under it: no fraction) */
export function headed(bar: Bar, sh: Shapes, taken: ReadonlySet<number> = new Set()): boolean {
  const pg = sh.pg, ds = pg.drawings, thick = Math.max(bar.bottom - bar.top, 0.1);
  for (const x of [bar.x0, bar.x1]) {
    for (const e of sh.near([x - AT_HEAD, bar.y - AT_HEAD, x + AT_HEAD, bar.y + AT_HEAD], 0)) {
      if (bar.drawings.includes(e) || taken.has(e) || ds.kind[e] !== DrawKind.SHAPE || ds.fill[e]! < 0 || ds.fill[e] === 0xffffff) continue;
      const b = sh.box(e);
      if (b[3] - b[1] >= HEAD || b[2] - b[0] >= 2 * HEAD || b[3] - b[1] < 2 * thick || b[2] - b[0] < HEAD_ASPECT * (b[3] - b[1])) continue;
      if (x < b[0] - AT_HEAD || x > b[2] + AT_HEAD) continue;
      if (b[1] - AT_HEAD <= bar.y && bar.y <= b[3] + AT_HEAD) return true;
    }
  }
  return false;
}
