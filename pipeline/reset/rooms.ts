// Rooms (stage2-assembly 5.6, step 3): how far a re-set text's line may run, to whatever is printed beside it.
//   regionObstacles(frame, region, ink) -> Obstacle[]: what a frame prints in one of its regions, page coordinates
//   limit(obstacles, line, self, edge) -> where the line must end: the first obstacle in its band starting beyond its
//     printed end (an obstacle starting up to STOP_TOL inside it still stops it: a brace beside), less CLEAR; else its
//     edge (its cell's inner edge, the column's, the frame's). Never short of its printed end.
// Obstacles are other texts by their printed lines (a long paragraph's short last line leaves room beside it), slots,
// tables by their box and rules as drawn, line shapes, figures by their strokes as segments (a bracket's arm reaching over the
// text it closes stops it at its upright) and their pictures by box. This one rule replaces reset.py's _room,
// _line_rooms, _label_room and the code pre-pass.

import type { Box } from "../core/geom.ts";
import type { FrameIR, ObjIR, PrintedLine, TextIR } from "../assemble/ir.ts";

export const CLEAR = 1.5;           // pt: a line stays this far from what stands beside it
export const STOP_TOL = 4.0;        // pt: an obstacle starting this far inside a line's printed end still stops it
const BAND = 1.0;                   // pt: an obstacle must reach this far into a line's band to stand in it

export interface Obstacle { owner: ObjIR; box: Box; seg?: readonly [number, number, number, number] }
/** an object's ink on its page: a figure's strokes as segments and pictures as boxes, a table's rules as segments */
export type Ink = (object: number) => { segs: number[][]; boxes: Box[] };

/** every object of a frame, nested ones included, with its cell's or figure's holder */
export function* objectsOf(objs: readonly ObjIR[], holder: ObjIR | null = null): Generator<[ObjIR, ObjIR | null]> {
  for (const o of objs) {
    yield [o, holder];
    if (o.t === "table") for (const c of o.cells) yield* objectsOf(c.children, o);
    if (o.t === "group") yield* objectsOf(o.children, o);
  }
}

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
        for (const s of ink(o.id).segs) out.push({ owner: o, box: [Math.min(s[0]!, s[2]!), Math.min(s[1]!, s[3]!), Math.max(s[0]!, s[2]!), Math.max(s[1]!, s[3]!)], seg: s as [number, number, number, number] });
        break;
      }
      case "group": {
        const { segs, boxes } = ink(o.id);
        for (const s of segs) out.push({ owner: o, box: [Math.min(s[0]!, s[2]!), Math.min(s[1]!, s[3]!), Math.max(s[0]!, s[2]!), Math.max(s[1]!, s[3]!)], seg: s as [number, number, number, number] });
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
  let end = edge;
  for (const ob of obstacles) {
    if (ob.owner === self) continue;
    const x = leftIn(ob, line.top, line.bottom);
    if (x !== null && x >= line.x1 - STOP_TOL && x > line.x0 + 1) end = Math.min(end, x - CLEAR);
  }
  return Math.max(line.x1, end);
}
