// A drawing's path as geometry, for the stages that follow strokes (underlines, figures' parts, formulas' slashes).
//   segments(pg, d): a drawing's path as straight segments; strokeEnds(pg, d): where its strokes end; loose(pg, drawings,
//   end): no other stroke at the end; nearBox(pg, x, y, e, tol): the point is within tol of drawing e's box; onLine(pg, x,
//   y, e, tol): the point lies on drawing e's line; touches(pg, d, e, tol): drawing e's line passes by d's; diagonal(pg,
//   d, tol, rising): every point of a drawing lies along its box's rising (or falling) diagonal

import { segmentDistance } from "../core/geom.ts";
import { Item } from "./paths.ts";
import type { PageModel } from "./page.ts";

export const JOIN = 0.75;           // pt: a line ending this close to another drawing's line joins it
export const BAR = 1.5;             // pt: a rectangle this thin at most is a stroke (a bond drawn as a filled bar, 0.85 pt in
                                    // revised Higher Chemistry 2015 Q8), its corners its ends

/** a drawing's path as straight segments; a curve by its control polygon */
export function segments(pg: PageModel, d: number): number[][] {
  const it = pg.drawings.items, out: number[][] = [];
  for (let j = it.start[d]!; j < it.start[d + 1]!; j++) out.push(...itemSegments(pg, j));
  return out;
}

/** one path item as straight segments */
function itemSegments(pg: PageModel, j: number): number[][] {
  const p = pg.drawings.items.xy.subarray(8 * j, 8 * j + 8), k = pg.drawings.items.kind[j];
  if (k === Item.L) return [[p[0]!, p[1]!, p[2]!, p[3]!]];
  if (k === Item.RE) { const [x0, y0, x1, y1] = [p[0]!, p[1]!, p[2]!, p[3]!]; return [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]; }
  const pts = [[p[0]!, p[1]!], [p[2]!, p[3]!], [p[4]!, p[5]!], [p[6]!, p[7]!], ...(k === Item.QU ? [[p[0]!, p[1]!]] : [])];   // (c: a, p1, p2,
  return pts.slice(1).map((q, i) => [pts[i]![0]!, pts[i]![1]!, q[0]!, q[1]!]);                                        //  b; qu: closed)
}

/** where a drawing's strokes end, each [x, y, dx, dy, d, j, straight, length]: (dx, dy) the way the stroke runs from
 *  there (a unit vector), j its path item, straight 1 for a line's or a bar's end (0 a curve's), length the line's or
 *  the bar's: each open subpath's start and finish (a line's two ends, a curve's along its tangent, never its control
 *  points; no joint between its pieces, and none on a closed one: a terminal's circle), a bar's corners (a rectangle or
 *  quad BAR thick at most, along its length: a bond drawn as a bar; a box's corners are no ends) */
export function strokeEnds(pg: PageModel, d: number): number[][] {
  const it = pg.drawings.items, out: number[][] = [];
  const way = (x: number, y: number, j: number, straight: number, ...to: number[]): number[] | null => {   // (towards the first
    for (let i = 0; i < to.length; i += 2) {                                                                  //  point given that is
      const dx = to[i]! - x, dy = to[i + 1]! - y, n = Math.hypot(dx, dy);                                     //  not it)
      if (n > 1e-6) return [x, y, dx / n, dy / n, d, j, straight, straight ? n : 0];
    }
    return null;
  };
  const corners = (q: number[][], j: number) => {     // (corners in order round the shape)
    const side = (i: number) => Math.hypot(q[(i + 1) % 4]![0]! - q[i]![0]!, q[(i + 1) % 4]![1]! - q[i]![1]!);
    if (Math.min(side(0), side(1)) > BAR) return;
    for (let i = 0; i < 4; i++) {
      const c = q[i]!, a = q[(i + 3) % 4]!, b = q[(i + 1) % 4]!;
      const far = Math.hypot(a[0]! - c[0]!, a[1]! - c[1]!) > Math.hypot(b[0]! - c[0]!, b[1]! - c[1]!) ? a : b;
      const e = way(c[0]!, c[1]!, j, 1, far[0]!, far[1]!);
      if (e) out.push(e);
    }
  };
  let first: number[] | null = null, last: number[] | null = null;   // (the open subpath's start and finish)
  const close = () => {
    if (first && last && Math.hypot(first[0]! - last[0]!, first[1]! - last[1]!) > JOINED) out.push(first, last);
    first = last = null;
  };
  for (let j = it.start[d]!; j < it.start[d + 1]!; j++) {
    const p = it.xy.subarray(8 * j, 8 * j + 8), k = it.kind[j];
    if (k === Item.RE || k === Item.QU) {
      close();
      if (k === Item.RE) corners([[p[0]!, p[1]!], [p[2]!, p[1]!], [p[2]!, p[3]!], [p[0]!, p[3]!]], j);
      else corners([[p[0]!, p[1]!], [p[2]!, p[3]!], [p[6]!, p[7]!], [p[4]!, p[5]!]], j);   // (ul, ur, lr, ll)
      continue;
    }
    const line = k === Item.L, bx = line ? p[2]! : p[6]!, by = line ? p[3]! : p[7]!;
    if (!last || Math.hypot(p[0]! - last[0]!, p[1]! - last[1]!) > JOINED) {
      close();
      first = line ? way(p[0]!, p[1]!, j, 1, p[2]!, p[3]!) : way(p[0]!, p[1]!, j, 0, p[2]!, p[3]!, p[4]!, p[5]!, p[6]!, p[7]!);
    }
    last = (line ? way(bx, by, j, 1, p[0]!, p[1]!) : way(bx, by, j, 0, p[4]!, p[5]!, p[2]!, p[3]!, p[0]!, p[1]!)) ?? last;
  }
  close();
  return out;
}
const JOINED = 0.01;                // pt: a piece starting this close to the last one's end continues its subpath

/** a stroke end (strokeEnds') no other path item of the drawings passes within JOIN of: a bond's free end, not an
 *  arrow's shaft at its head */
export function loose(pg: PageModel, drawings: readonly number[], e: ArrayLike<number>): boolean {
  const it = pg.drawings.items, x = e[0]!, y = e[1]!;
  for (const d of drawings) for (let j = it.start[d]!; j < it.start[d + 1]!; j++) {
    if (d === e[4] && j === e[5]) continue;
    for (const s of itemSegments(pg, j)) if (segmentDistance(x, y, s) <= JOIN) return false;
  }
  return true;
}

/** drawing e's box grown by tol holds the point */
export const nearBox = (pg: PageModel, x: number, y: number, e: number, tol: number) => {
  const b = pg.drawings.box;
  return !(x < b[4 * e]! - tol || x > b[4 * e + 2]! + tol || y < b[4 * e + 1]! - tol || y > b[4 * e + 3]! + tol);
};

/** the point lies within tol of drawing e's line (geometry.joins) */
export function onLine(pg: PageModel, x: number, y: number, e: number, tol: number): boolean {
  return nearBox(pg, x, y, e, tol) && segments(pg, e).some((s) => segmentDistance(x, y, s) <= tol);
}

/** drawing e's line passes within tol of drawing d's: paths, not boxes (a box drawn round a formula holds its modulus
 *  bars and meets neither) */
export function touches(pg: PageModel, d: number, e: number, tol: number): boolean {
  const es = segments(pg, e);
  return segments(pg, d).some((a) => es.some((b) => apart(a, b) <= tol));
}

/** the least distance between two segments: 0 where they cross */
function apart(a: readonly number[], b: readonly number[]): number {
  const side = (s: readonly number[], x: number, y: number) => Math.sign((s[2]! - s[0]!) * (y - s[1]!) - (s[3]! - s[1]!) * (x - s[0]!));
  if (side(a, b[0]!, b[1]!) * side(a, b[2]!, b[3]!) < 0 && side(b, a[0]!, a[1]!) * side(b, a[2]!, a[3]!) < 0) return 0;
  return Math.min(segmentDistance(a[0]!, a[1]!, b), segmentDistance(a[2]!, a[3]!, b), segmentDistance(b[0]!, b[1]!, a), segmentDistance(b[2]!, b[3]!, a));
}

/** every point of a drawing lies within tol of its box's rising diagonal (a slash: a stroke, or a thin filled band), or
 *  its falling one (a bond leaning the other way); a rectangle never */
export function diagonal(pg: PageModel, d: number, tol: number, rising: boolean): boolean {
  const ds = pg.drawings, it = ds.items;
  let [x0, y0, x1, y1] = [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
  if (!rising) [y0, y1] = [y1, y0];
  const pts: [number, number][] = [];
  for (let j = it.start[d]!; j < it.start[d + 1]!; j++) {
    const xy = it.xy.subarray(8 * j, 8 * j + 8);
    if (it.kind[j] === Item.L) pts.push([xy[0]!, xy[1]!], [xy[2]!, xy[3]!]);
    else if (it.kind[j] === Item.RE) return false;
    else if (it.kind[j] === Item.C) pts.push([xy[0]!, xy[1]!], [xy[2]!, xy[3]!], [xy[4]!, xy[5]!], [xy[6]!, xy[7]!]);
  }
  if (!pts.length) return false;
  const len = Math.hypot(x1 - x0, y1 - y0);
  return pts.every(([px, py]) => Math.abs((y1 - y0) * (px - x0) + (x1 - x0) * (py - y1)) / len <= tol);
}
