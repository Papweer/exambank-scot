import { walk } from "../../site/js/core/frame.js";
import type { Style as LayoutStyle } from "../../site/js/core/layout.js";
import type { ExportFrame, ExportObj as Obj, WorkFormula, WorkObject } from "../assemble/exported.ts";
import { r2 } from "../core/geom.ts";
import type { Ink } from "../look/formula.ts";
import { at, crop, mask, set, type Mask, type Plane } from "../look/ink.ts";

export const SHAPE = 0.8, PICTURE = 0.25, CROSS = 0.02, CROSS_FORMULA = 0.005, DRIFT = 2.25, LINE_INK = 110;
export const PIECE = 2;             // pt²
export const LINE_TOL = 1.5, LINE_PIECE = 2;
export const LINES_INK = 180;
// pt eroded from either side: a rule left by RULE_THICK beside one RULE_THIN wipes out is drawn at the wrong weight.
export const RULE_THICK = 0.6, RULE_THIN = 0.3;
export type Box = [number, number, number, number];
interface Bad { id: string; why: string; box: number[]; text?: string; area?: number; malformed?: true }
export interface Check { n: number; bad: Bad[] }
export interface FrameReport { words: Check; pictures: Check; collisions: Check; slots: Check; overrun: Check; lines: Check; formulas: Check; objects: { n: number; cleared: number } }

export interface FrameInput {
  key: string;
  frame: ExportFrame;
  style: LayoutStyle;
  sameFace: boolean;
  rebroken?: ReadonlySet<string>;   // a re-set side's texts re-broken (their lines not the print's: no place judged)
  drawn: { graphics: Plane; text: Plane; formulas?: Plane };
  printed: () => { text: Plane; lines: Plane; head?: Plane };
  formulaInk?: (pf: WorkFormula) => Ink;
  maths?: Record<string, number[][]>;
  objects: Record<string, Box>;
  work: Record<string, WorkObject>;
  slotFill?: Map<string, string>;
  number?: string;
  marks?: ReadonlyMap<string, { first: string; printed: number; own: number | null }>;
  columns?: readonly [number, number][];
  onWord?: (w: { id: string; text: string; printed: Mask; drawn: Mask; unexplained: Mask; area: number; failed: boolean }) => void;
  onCollision?: (c: { id: string; printed: Mask; printedLines: Mask; drawn: Mask; drawnLines: Mask; unexplained: Mask; failed: boolean }) => void;
  onLines?: (c: { key: string; printed: Mask; drawn: Mask; unexplained: Mask; failed: boolean }) => void;
  onPicture?: (c: { id: string; printed: Mask; drawn: Mask; unexplained: Mask; failed: boolean }) => void;
}

export const placed = (objs: readonly Obj[]): [Obj, number, number][] => [...walk(objs)].map(([o, ox, oy]) => [o, ox + (o.x ?? 0), oy + (o.y ?? 0)]);

export const box2 = (b: readonly number[]) => b.map(r2);
/** a W × H crop from a whole-pixel corner (two crops of one size, wherever their boxes fall) */
export const cut = (p: Plane, x: number, y: number, W: number, H: number): Plane => { const x0 = Math.floor(x), y0 = Math.floor(y); return crop(p, [x0, y0, x0 + W, y0 + H]); };
/** ink below LINE_INK, and hairlines up to LINES_INK with paper two pixels off on both sides (across or along), so that
 *  a light shading's edges are not lines */
export function lineMask(p: Plane): Mask {
  const out = mask(p, LINE_INK), light = mask(p, LINES_INK);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const v = p.data[y * p.w + x]!;
    if (v < LINE_INK || v >= LINES_INK) continue;
    if ((!at(light, x, y - 2) && !at(light, x, y + 2)) || (!at(light, x - 2, y) && !at(light, x + 2, y))) set(out, x, y);
  }
  return out;
}
export interface Checking {
  f: FrameInput; S: number; x0: number; A: number; D: number;
  px(b: readonly number[]): Box; toFrame(w: WorkObject, b: readonly number[]): Box;
  P(): { text: Plane; lines: Plane; head?: Plane };
  rep: FrameReport; all: [Obj, number, number][];
}
