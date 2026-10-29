// Rooms (docs/converter/5_assembly.md, "Rooms"): how far a re-set text's line may run, to whatever is printed beside
// it.
//   regionObstacles(frame, region, ink) -> Obstacle[]: what a frame prints in one of its regions, page coordinates
//   limit(obstacles, line, self, edge) -> where the line must end: the first obstacle in its band starting beyond its
//     printed end (an obstacle starting up to STOP_TOL inside it still stops it: a brace beside), less CLEAR; else its
//     edge (its cell's inner edge, the column's, the frame's). Never short of its printed end.
//   nextBeside(obstacles, line, self) -> that first obstacle and where it starts (re-setting's riders: reset.ts)
//   drawnAt(obstacles, box) -> a drawing meets the box (a rider a bond or leader meets stands where it puts it)
// Obstacles are other texts by their printed lines (a long paragraph's short last line leaves room beside it), slots,
// tables by their box and rules as drawn, line shapes, figures by their strokes as segments (a bracket's arm reaching over the
// text it closes stops it at its upright) and their pictures by box. One rule for every kind of
// text: labels, lines and code alike.

import type { Box } from "../core/geom.ts";
import { objectsOf, type FrameIR, type ObjIR, type PrintedLine, type TextIR } from "../assemble/ir.ts";

export const CLEAR = 1.5;           // pt: a line stays this far from what stands beside it
export const STOP_TOL = 4.0;        // pt: an obstacle starting this far inside a line's printed end still stops it
const BAND = 1.0;                   // pt: an obstacle must reach this far into a line's band to stand in it

export interface Obstacle { owner: ObjIR; box: Box; seg?: readonly [number, number, number, number] }
/** a segment's box */
export const segBox = (s: ArrayLike<number>): Box => [Math.min(s[0]!, s[2]!), Math.min(s[1]!, s[3]!), Math.max(s[0]!, s[2]!), Math.max(s[1]!, s[3]!)];
/** an object's ink on its page: a figure's strokes as segments and pictures as boxes, a table's rules as segments; a
 *  figure's stroke ends (structure/decorations.ts' strokeEnds) and which of them are free (loose: strokes.ts) */
export type Ink = (object: number) => { segs: number[][]; boxes: Box[]; ends?: number[][]; loose?: (e: readonly number[]) => boolean };

export function regionObstacles(frame: FrameIR, region: number, ink: Ink): Obstacle[] {
  const out: Obstacle[] = [];
  for (const [o] of objectsOf(frame.objects)) {
    if (o.printed.region !== region) continue;
    const b = o.printed.box;
    switch (o.t) {
      case "text":
        if (o.src) for (const l of o.src.lines) out.push({ owner: o, box: [l.x0, l.top, l.x1, l.bottom] });
        else out.push({ owner: o, box: b });
        break;
      case "slot": case "shape": out.push({ owner: o, box: b }); break;
      case "table": {                                 // (its rules as drawn: the grid's run whole rows, a rule printed
        out.push({ owner: o, box: b });               //  down part of one, above a cell spanning the columns, does not)
        for (const s of ink(o.id).segs) out.push({ owner: o, box: segBox(s), seg: s as [number, number, number, number] });
        break;
      }
      case "group": {
        const { segs, boxes } = ink(o.id);
        for (const s of segs) out.push({ owner: o, box: segBox(s), seg: s as [number, number, number, number] });
        for (const p of boxes) out.push({ owner: o, box: p });
        break;
      }
    }
  }
  return out;
}

/** where an obstacle starts in a band of heights: a box's left, a segment's leftmost point inside the band; null when
 *  it does not reach into it */
function leftIn(ob: Obstacle, top: number, bottom: number): number | null {
  if (!ob.seg) return ob.box[1] < bottom - BAND && top < ob.box[3] - BAND ? ob.box[0] : null;
  const [x0, y0, x1, y1] = ob.seg, lo = Math.max(Math.min(y0, y1), top + BAND), hi = Math.min(Math.max(y0, y1), bottom - BAND);
  if (lo > hi) return null;
  if (Math.abs(y1 - y0) < 1e-6) return Math.min(x0, x1);
  const at = (y: number) => x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  return Math.min(at(lo), at(hi));
}

export function limit(obstacles: readonly Obstacle[], line: PrintedLine, self: TextIR, edge: number): number {
  const next = nextBeside(obstacles, line, self);
  return Math.max(line.x1, next ? Math.min(edge, next.x - CLEAR) : edge);
}

/** a drawing (a figure's stroke or picture, a shape, a table's rule) meets the box, within TOUCH: what it meets stands
 *  where the drawing puts it (a structure's atom on its bond, a label on its leader). A stroke by its own line, not its
 *  box: a diagonal bond's box covers labels it never reaches */
export function drawnAt(obstacles: readonly Obstacle[], box: Box): boolean {
  const near: Box = [box[0] - TOUCH, box[1] - TOUCH, box[2] + TOUCH, box[3] + TOUCH];
  const meets = (b: Box) => b[0] <= near[2] && b[2] >= near[0] && b[1] <= near[3] && b[3] >= near[1];
  return obstacles.some((ob) => (ob.seg ? crosses(ob.seg, near) : ob.owner.t === "shape" && meets(ob.box)));
}
const TOUCH = 1.0;                  // pt

/** a segment passes through a box (Liang-Barsky: its part inside the box is not empty) */
function crosses([x0, y0, x1, y1]: readonly [number, number, number, number], b: Box): boolean {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q] of [[-dx, x0 - b[0]], [dx, b[2] - x0], [-dy, y0 - b[1]], [dy, b[3] - y0]] as const) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  return true;
}

/** what is printed first in a line's band beyond its printed end (from STOP_TOL inside it), but its own text, and where */
export function nextBeside(obstacles: readonly Obstacle[], line: PrintedLine, self: ObjIR): { ob: Obstacle; x: number } | null {
  let best: { ob: Obstacle; x: number } | null = null;
  for (const ob of obstacles) {
    if (ob.owner === self) continue;
    const x = leftIn(ob, line.top, line.bottom);
    if (x !== null && x >= line.x1 - STOP_TOL && x > line.x0 + 1 && (!best || x < best.x)) best = { ob, x };
  }
  return best;
}
