// Moves (docs/converter/5_assembly.md, "Moves"): what a question prints inside a box drawn moved, or left out, by hand,
// where re-setting left it out of place and no rule can say where it goes (old Higher Business Management 2012 P1 Q8's
// logo, low in its gap once the case study's lines around it were re-set tighter), or where a hand-set text takes over
// what it printed (revised Higher Biology 2013 P1 Q30's dash drawn between two circled numbers, the text's own dash
// once text_overrides.json sets "①–⑩"). The course's moves.json:
//   {question id: [{side: "paper" | "ms", page, box: [x0, y0, x1, y1], dx, dy | drop: true, why}]}, page coordinates
//   of the side's document (pages from 0), dx and dy in pt.
// An object printed wholly inside a move's box moves where it stands, in its frame, cell or figure (a drop: is left out); a figure's ink inside it moves
// within (is left out of) the figure's file (each op every item of which lies inside: its drawings, pictures and
// glyphs, and a clip whose window does, an image's clip with it); the comparison replays its print with the same ops
// moved (left out), so a move opens no review side.
//   movesOf(ctx) -> Move[]; opsIn(pg, raw, moves) -> Map<op, Move>; shifts(ops), dropped(ops); inside(box, move)

import path from "node:path";
import { readJsonOr } from "../core/json.ts";
import type { Box } from "../core/geom.ts";
import type { PageModel } from "../pdf/page.ts";
import { Op, type RawPage } from "../pdf/trace.ts";
import type { QuestionContext } from "../run/context.ts";

export interface Move { side: "paper" | "ms"; page: number; box: [number, number, number, number]; dx: number; dy: number; drop?: true; why: string }

const TOL = 0.5;                    // pt: an item this little past a move's box is inside it

/** the question's moves (the course's moves.json; a drop moves by nothing) */
export function movesOf(ctx: QuestionContext): Move[] {
  return (readJsonOr<Record<string, Move[]>>(path.join(ctx.course.dir, "moves.json"), {})[ctx.spec().id] ?? []).map((m) => ({ ...m, dx: m.dx ?? 0, dy: m.dy ?? 0 }));
}

/** box b lies inside the move's box */
export const inside = (b: ArrayLike<number>, m: Move): boolean =>
  b[0]! >= m.box[0] - TOL && b[1]! >= m.box[1] - TOL && b[2]! <= m.box[2] + TOL && b[3]! <= m.box[3] + TOL;

const CLIPS = new Set<number>([Op.CLIP_PATH, Op.CLIP_STROKE_PATH, Op.CLIP_TEXT, Op.CLIP_STROKE_TEXT, Op.CLIP_IMAGE_MASK]);

/** the ops a page's moves take, each with its move: an op every item of which (its drawings, pictures and glyphs) lies
 *  inside a move's box, and a clip whose window does */
export function opsIn(pg: PageModel, raw: RawPage, moves: readonly Move[]): Map<number, Move> {
  const out = new Map<number, Move>();
  if (!moves.length) return out;
  const extent = new Map<number, number[]>();
  const add = (op: number, b: ArrayLike<number>) => {
    if (op < 0) return;
    const e = extent.get(op);
    if (!e) extent.set(op, [b[0]!, b[1]!, b[2]!, b[3]!]);
    else { e[0] = Math.min(e[0]!, b[0]!); e[1] = Math.min(e[1]!, b[1]!); e[2] = Math.max(e[2]!, b[2]!); e[3] = Math.max(e[3]!, b[3]!); }
  };
  const g = pg.glyphs, d = pg.drawings, pi = pg.pictures;
  for (let k = 0; k < g.n; k++) add(g.op[k]!, g.ink.subarray(4 * k, 4 * k + 4));
  for (let k = 0; k < d.n; k++) { const b = d.box.subarray(4 * k, 4 * k + 4); add(d.op[k]!, b); add(d.op2[k]!, b); }
  for (let k = 0; k < pi.n; k++) add(pi.op[k]!, pi.full.subarray(4 * k, 4 * k + 4));
  for (const [op, e] of extent) { const m = moves.find((v) => inside(e, v)); if (m) out.set(op, m); }
  for (let op = 0; op < raw.ops.n; op++) {
    if (!CLIPS.has(raw.ops.kind[op]!)) continue;
    const w = 4 * raw.ops.window[op]!, m = moves.find((v) => inside(raw.windows.subarray(w, w + 4), v));
    if (m) out.set(op, m);
  }
  return out;
}

/** the ops moved, each with its [dx, dy] */
export const shifts = (ops: ReadonlyMap<number, Move>): Map<number, [number, number]> =>
  new Map([...ops].filter(([, m]) => !m.drop).map(([op, m]) => [op, [m.dx, m.dy]]));

/** the ops left out */
export const dropped = (ops: ReadonlyMap<number, Move>): Set<number> => new Set([...ops].filter(([, m]) => m.drop).map(([op]) => op));

/** the page box every moved op's items take once moved, or null where none moves */
export function movedExtent(pg: PageModel, ops: ReadonlyMap<number, readonly [number, number]>): Box | null {
  let box: Box | null = null;
  const take = (op: number, b: ArrayLike<number>) => {
    const v = ops.get(op);
    if (!v) return;
    const s: Box = [b[0]! + v[0], b[1]! + v[1], b[2]! + v[0], b[3]! + v[1]];
    box = box ? [Math.min(box[0], s[0]), Math.min(box[1], s[1]), Math.max(box[2], s[2]), Math.max(box[3], s[3])] : s;
  };
  const g = pg.glyphs, d = pg.drawings, pi = pg.pictures;
  for (let k = 0; k < g.n; k++) take(g.op[k]!, g.ink.subarray(4 * k, 4 * k + 4));
  for (let k = 0; k < d.n; k++) take(d.op[k]!, d.box.subarray(4 * k, 4 * k + 4));
  for (let k = 0; k < pi.n; k++) take(pi.op[k]!, pi.full.subarray(4 * k, 4 * k + 4));
  return box;
}
