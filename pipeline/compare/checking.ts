// What the frame checks share (docs/converter/6_checks.md, "The comparison"): a frame's input and report, the state each
// check reads (Checking), its thresholds and its small helpers.

import { walk } from "../../site/js/core/frame.js";
import type { Style as LayoutStyle } from "../../site/js/core/layout.js";
import type { ExportFrame, ExportObj as Obj, WorkFormula, WorkObject } from "../assemble/exported.ts";
import { r2 } from "../core/geom.ts";
import type { Ink } from "../look/formula.ts";
import { at, crop, mask, set, type Mask, type Plane } from "../look/ink.ts";

export const SHAPE = 0.8, PICTURE = 0.25, CROSS = 0.02, CROSS_FORMULA = 0.005, DRIFT = 2.25, LINE_INK = 110;   // (SHAPE: the formula look's; the
                                    // words' 0.93 left 13 of Higher GC's figure files failing at 81-92% of ink explained)
export const PIECE = 2;             // pt²: a piece of a picture unexplained (an arrowhead) fails it
export const LINE_TOL = 1.5, LINE_PIECE = 2;   // pt: a line this close explains a line (a CSS underline sits a point off
                                    // the printed one); pt²: a line printed and not drawn, or drawn and not printed
export const LINES_INK = 180;       // a rule or shape this dark is a line (a light fill is not)
export const RULE_THICK = 0.6, RULE_THIN = 0.3;   // pt eroded from either side: a rule left by RULE_THICK (some 1.5 pt or
                                    // more) beside one RULE_THIN wipes out (some 0.7 pt or less) is drawn at the wrong weight
                                    // (a ruled table's thick borders all drawn thin: )
export type Box = [number, number, number, number];
export interface Bad { id: string; why: string; box: number[]; text?: string; area?: number; malformed?: true }   // (malformed:
                                    // content lost or misplaced, the review list's worst: not drawn, drawn empty, cut, run into a line)
export interface Check { n: number; bad: Bad[] }
export interface FrameReport { words: Check; pictures: Check; collisions: Check; slots: Check; overrun: Check; lines: Check; formulas: Check; objects: { n: number; cleared: number } }

export interface FrameInput {
  key: string;                      // "paper/<piece>", "ms/<frame>", "ms/head"
  frame: ExportFrame;
  style: LayoutStyle;
  sameFace: boolean;                // printed in the face the site draws
  rebroken?: ReadonlySet<string>;   // a re-set side's texts re-broken (their lines not the print's: no place judged)
  drawn: { graphics: Plane; text: Plane; formulas?: Plane };
  printed: () => { text: Plane; lines: Plane; head?: Plane };   // (head: the lines printed just above its top, on its top rows)
  formulaInk?: (pf: WorkFormula) => Ink;   // a formula's printed ink (look/formula.ts, by replay)
  maths?: Record<string, number[][]>;      // where the page drew each text's formulas (the capture's meta)
  objects: Record<string, Box>;     // where the page drew each object (the frame's coordinates)
  work: Record<string, WorkObject>;
  slotFill?: Map<string, string>;   // a scheme frame: what each slot shows (filled())
  number?: string;                  // the question's printed number (a scheme's label printed with it: "1B", "10(a).")
  marks?: ReadonlyMap<string, { first: string; printed: number; own: number | null }>;   // a paper frame: each part's marks
                                    // slots' printed values added up, the slot first holding them, the mark the site gives it
  columns?: readonly [number, number][];   // a scheme frame's column boundaries the site moved, [x, dx] (labelcols.ts)
  onWord?: (w: { id: string; text: string; printed: Mask; drawn: Mask; unexplained: Mask; area: number; failed: boolean }) => void;   // (tools: each word's ink)
  onCollision?: (c: { id: string; printed: Mask; printedLines: Mask; drawn: Mask; drawnLines: Mask; unexplained: Mask; failed: boolean }) => void;   // (tools: each text over a line)
  onLines?: (c: { key: string; printed: Mask; drawn: Mask; unexplained: Mask; failed: boolean }) => void;   // (tools: a frame's lines)
  onPicture?: (c: { id: string; printed: Mask; drawn: Mask; unexplained: Mask; failed: boolean }) => void;  // (tools: each picture)
}

/** every object with its place in the frame (the site core's walk: a cell's in its cell, a group's in the group) */
export const placed = (objs: readonly Obj[]): [Obj, number, number][] => [...walk(objs)].map(([o, ox, oy]) => [o, ox + (o.x ?? 0), oy + (o.y ?? 0)]);

export const box2 = (b: readonly number[]) => b.map(r2);
/** a W × H crop from a whole-pixel corner (two crops of one size, wherever their boxes fall) */
export const cut = (p: Plane, x: number, y: number, W: number, H: number): Plane => { const x0 = Math.floor(x), y0 = Math.floor(y); return crop(p, [x0, y0, x0 + W, y0 + H]); };
/** a plane's lines for the collisions: its ink below LINE_INK, and a hairline's lighter (below LINES_INK with paper
 *  two pixels off on both sides, across or along: a quarter-point fraction bar drawn grey at 3 px a point) but no
 *  shading (as light, but paper on one side of it at most: a speckled fill's edges, AH Physics 2015 Q11's map) */
export function lineMask(p: Plane): Mask {
  const out = mask(p, LINE_INK), light = mask(p, LINES_INK);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const v = p.data[y * p.w + x]!;
    if (v < LINE_INK || v >= LINES_INK) continue;
    if ((!at(light, x, y - 2) && !at(light, x, y + 2)) || (!at(light, x - 2, y) && !at(light, x + 2, y))) set(out, x, y);
  }
  return out;
}
/** what each of a frame's checks reads: its scale and left edge (x0), the face's ascent and descent, its boxes in px,
 *  a printed page box in the frame, its printed planes (made when first wanted), its objects placed, and the report */
export interface Checking {
  f: FrameInput; S: number; x0: number; A: number; D: number;
  px(b: readonly number[]): Box; toFrame(w: WorkObject, b: readonly number[]): Box;
  P(): { text: Plane; lines: Plane; head?: Plane };
  rep: FrameReport; all: [Obj, number, number][];
}
