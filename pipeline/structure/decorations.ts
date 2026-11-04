// Decorations (docs/converter/3_structure.md, "Underlines"): the rules that underline text.
// Rings go with their glyphs in the ledger (claims.ts).
//   underlines(pg, glyphs, rules, drawings) -> Map(rule drawing -> the glyphs it underlines): of the rules (those not
//   yet claimed), against the region's glyphs and drawings
// An underline is a horizontal rule, solid, UNDER_MIN long at least, lying UNDER under the baselines of glyphs just
// above it and running no further than what stands over it (they and their scripts, give or take half an em: a wire
// under a figure's label is none), standing alone: another drawing's line passing within JOIN of either end, or an
// arrowhead (a small shape filled with ink) holding it, makes it a wire's, an arrow's shaft, a leader or a graph's
// line (a thin rule within 1.5 pt of its height is no other: an underline drawn in pieces, stepping under a
// subscript).
//   segments(pg, d): a drawing's path as straight segments; strokeEnds(pg, d): where its strokes end; loose(pg, drawings,
//   end): no other stroke at the end; onLine(pg, x, y, e, tol): the point lies on drawing e's line; diagonal(pg, d, tol,
//   rising): every point of a drawing lies along its box's rising (or falling) diagonal

import { isSpace } from "../core/chars.ts";
import { DrawKind } from "../pdf/paths.ts";
import type { PageModel } from "../pdf/page.ts";
import { HEAD } from "../pdf/rulelines.ts";
import { JOIN, nearBox, onLine } from "../pdf/strokes.ts";
import { drawingSubject, trace, TRACING } from "../core/trace.ts";

export const UNDER: readonly [number, number] = [0.3, 0.35];   // pt and em under the baseline
export const UNDER_MIN = 2.0;       // pt long at least (a dot is no underline)

/** the point (x, y) lies on drawing e's line, within JOIN, or in it where it is an arrowhead */
function joins(pg: PageModel, x: number, y: number, e: number): boolean {
  const ds = pg.drawings, b = ds.box;
  if (!nearBox(pg, x, y, e, JOIN)) return false;
  if (ds.kind[e] === DrawKind.SHAPE && ds.fill[e]! >= 0 && ds.fill[e] !== 0xffffff && b[4 * e + 2]! - b[4 * e]! < HEAD && b[4 * e + 3]! - b[4 * e + 1]! < HEAD) return true;
  return onLine(pg, x, y, e, JOIN);                 // (above: its end in an arrowhead, a leader's: Higher GC 2021 Q2's "2·5")
}

export const DEN_GAP = 0.5;         // em: a fraction's denominator's ink starts this close under its rule (the formula reader's)
export const EXACT = 0.03;          // em: an underline spans its words' boxes this exactly (the formula reader's)
export const CENTRED = 0.25;        // em: a denominator's middle this near its rule's

/** a fraction's rule set in text, no underline: a line of its own right under it (its ink within DEN_GAP), centred on it
 *  (CENTRED) and narrower, the rule running past the words over it at both ends where an underline spans them (EXACT): N5
 *  Chemistry 2018 Q6's "(mass of isotope Y × % of Y) + (mass of isotope Z × % of Z)" over 100, left a drawing as printed */
function setFraction(g: PageModel["glyphs"], printed: readonly number[], lower: (v: number) => number, x0: number, x1: number, y: number, em: number, over: readonly number[]): boolean {
  if (!over.length || Math.min(...over.map((k) => g.box[4 * k]!)) - x0 <= EXACT * em || x1 - Math.max(...over.map((k) => g.box[4 * k + 2]!)) <= EXACT * em) return false;
  const cx = (k: number) => (g.box[4 * k]! + g.box[4 * k + 2]!) / 2;
  const first = printed.slice(lower(y), lower(y + 2 * em)).find((k) => g.dir[k] === 0 && x0 <= cx(k) && cx(k) <= x1 && g.ink[4 * k + 1]! >= y - 0.25);
  if (first === undefined || g.ink[4 * first + 1]! - y > DEN_GAP * g.size[first]!) return false;
  const line = printed.slice(lower(g.y[first]! - 0.5), lower(g.y[first]! + 0.5));
  if (line.some((k) => cx(k) < x0 || cx(k) > x1)) return false;   // (words beside it: a line of text, no part)
  const d0 = Math.min(...line.map((k) => g.box[4 * k]!)), d1 = Math.max(...line.map((k) => g.box[4 * k + 2]!));
  return d1 - d0 < x1 - x0 && Math.abs((d0 + d1) / 2 - (x0 + x1) / 2) <= CENTRED * em;
}

export function underlines(pg: PageModel, glyphs: readonly number[], rules: readonly number[], drawings: readonly number[]): Map<number, number[]> {
  const g = pg.glyphs, ds = pg.drawings, out = new Map<number, number[]>(), rls = pg.rules();
  const printed = glyphs.filter((k) => !isSpace(g.c[k]!)).sort((a, b) => g.y[a]! - g.y[b]! || a - b);
  const ys = Float64Array.from(printed, (k) => g.y[k]!), big = printed.reduce((m, k) => Math.max(m, g.size[k]!), 0);
  const lower = (v: number) => { let lo = 0, hi = ys.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ys[m]! < v) lo = m + 1; else hi = m; } return lo; };
  const cx = (k: number) => (g.box[4 * k]! + g.box[4 * k + 2]!) / 2;
  for (const d of rules) {
    const x0 = ds.box[4 * d]!, y0 = ds.box[4 * d + 1]!, x1 = ds.box[4 * d + 2]!, y1 = ds.box[4 * d + 3]!;
    if (ds.kind[d] !== DrawKind.H || ds.dash[d] || x1 - x0 < UNDER_MIN) continue;
    const y = (y0 + y1) / 2, near = printed.slice(lower(y - big - 1e-6), lower(y));
    const under = near.filter((k) => g.dir[k] === 0 && x0 - 0.5 <= cx(k) && cx(k) <= x1 + 0.5 && g.y[k]! + UNDER[0] <= y && y <= g.y[k]! + UNDER[1] * g.size[k]!);
    if (!under.length) continue;
    if (near.some((k) => x0 <= cx(k) && cx(k) <= x1 && y - g.y[k]! < UNDER[0])) continue;   // (a glyph over it standing on it, its foot
                                                      //  level with it: a drawing's line under its words, drawn as printed; Higher Philosophy 2021 Q4's
                                                      //  "1 + 2", its "+" set larger and 1.1 pt lower, 0.1 pt over the line)
    const ink = ds.stroke[d]! >= 0 ? ds.stroke[d]! : ds.fill[d]!;
    if (ink > 0x404040 && under.every((k) => g.color[k] !== ink)) continue;   // (an examiner's red rule under black working: its own colour
    const em = Math.max(...under.map((k) => g.size[k]!));                            //  as printed, no underline of the text, old Higher 2011 MS Q7)
    const over = near.filter((k) => x0 - 0.5 <= cx(k) && cx(k) <= x1 + 0.5 && y - em <= g.y[k]! && g.y[k]! < y);
    if (x0 < Math.min(...over.map((k) => g.box[4 * k]!)) - 0.5 * em || x1 > Math.max(...over.map((k) => g.box[4 * k + 2]!)) + 0.5 * em) continue;
    const chain = rls.chainOf[rls.first[d]!]!, lo = rls.chains.from[chain]!, hi = rls.chains.to[chain]!;   // (all of it, not this piece: a table's rule drawn cell by
    const under2 = near.filter((k) => lo - 0.5 <= cx(k) && cx(k) <= hi + 0.5 && y - em <= g.y[k]! && g.y[k]! < y);                 //  cell, a line reaching into its first: Higher Applications 2022 scheme Q4)
    if (lo < Math.min(...under2.map((k) => g.box[4 * k]!)) - 0.5 * em || hi > Math.max(...under2.map((k) => g.box[4 * k + 2]!)) + 0.5 * em) continue;
    const low = printed.slice(lower(y), lower(y + em));   // (a fraction's rule, not an underline: its line's "=" stands level with it, under what
    if (low.some((k) => g.box[4 * k + 1]! < y && ((g.box[4 * k + 2]! <= x0 + 0.5 && x0 - g.box[4 * k + 2]! <= em) || (g.box[4 * k]! >= x1 - 0.5 && g.box[4 * k]! - x1 <= em)))) continue;   //  it spans: Higher Biology 2020 Q20's Rf; words beside an underline stand on its word's line)
    if (setFraction(g, printed, lower, x0, x1, y, em, over)) { if (TRACING) trace("decorations.fraction", [drawingSubject(pg, d)], { x0, x1, y }); continue; }
    const joined = drawings.some((e) => {
      if (e === d) return false;
      if (ds.kind[e] === DrawKind.H && ds.box[4 * e + 3]! - ds.box[4 * e + 1]! <= 1.5 && Math.abs((ds.box[4 * e + 1]! + ds.box[4 * e + 3]!) / 2 - y) <= 1.5) return false;
      return joins(pg, x0, y, e) || joins(pg, x1, y, e);
    });
    if (!joined) out.set(d, under);
  }
  return out;
}
