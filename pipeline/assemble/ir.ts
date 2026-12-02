// The frame IR (docs/converter/5_assembly.md, "Files"): a question side's objects placed in their frames, each keeping
// where it printed. An object's printed box (page coordinates) is set once from the structure and never moves; its x
// and y are in its frame (or its cell, for a cell's child), the frame's regions recording how the page maps onto it.
//   objectsOf(objs) -> every object, nested ones included, with its cell's or figure's holder
//   placed(objs) -> every object with its place in the frame now: [object, x, y]

import type { Box } from "../core/geom.ts";
import type { SourceName } from "../core/course.ts";
import type { Run } from "../structure/runs.ts";
import type { Para } from "../structure/sections.ts";

export interface Printed { region: number; page: number; box: Box }
interface Base { id: number; printed: Printed; x: number; y: number; w: number; h: number }
/** a text's printed line, page coordinates: its ink's extent, band and baseline, the edge it could have run to (its
 *  cell's inner edge, the column's; null where unmeasured) */
export interface PrintedLine { x0: number; x1: number; top: number; bottom: number; base: number; right: number | null }
export interface TextIR extends Base {
  t: "text"; paras: Para[]; rot?: number; size?: number; lf?: number; ps?: number; mark?: true;   // (mark: a scheme's printed mark set as text)
  src?: { x: number; y: number; lines: PrintedLine[] };   // where it printed: its model origin and lines (not exported)
}
export interface SlotIR extends Base { t: "slot"; k: "num" | "label" | "marks" | "key"; part?: string | null; steps?: number[]; fill: Run;
  key?: string;                     // (a table row's option letter: its key slot's own; an option group's slot takes the group's)
  form?: string;                    // (a number's printed form its text cannot say: one joined to its label, "#")
  look?: { font?: string; size?: number; b?: 0 } }   // (a scheme's number's printed look, where the site's is not it)
export interface CellIR { r: number; c: number; rs?: number; cs?: number; children: ObjIR[] }
export interface TableIR extends Base { t: "table"; cols: number[]; rows: number[]; cells: CellIR[]; rules: { h: number[][]; v: number[][] }; stroke: number;
  rowkeys?: string[];               // (the option each row is: a "which row is correct?" table)
  runOn?: true }                    // (its foot rule left out, the next page's table run on from it: frame.ts's runOnTables, for the comparison)
export interface GroupIR extends Base { t: "group"; role: "figure"; children: ObjIR[]; far?: boolean; long?: boolean; figure: number;
  bends?: number[][] }              // (its bonds' ends moved with their re-set atoms: [x0, y0, x1, y1], page coordinates; reset/strokes.ts)
export interface OptionIR extends Base { t: "group"; role: "option"; key: string; children: ObjIR[] }   // (a multiple-choice option: assemble/options.ts)
interface ImgIR extends Base { t: "img"; src: string }
interface ShapeIR extends Base { t: "shape"; k: "line" | "rect"; stroke?: number; color?: string; fill?: string; dash?: 1; cap?: "butt" | "round" }
export type ObjIR = TextIR | SlotIR | TableIR | GroupIR | OptionIR | ImgIR | ShapeIR;
export interface RegionIR { doc: SourceName; page: number; rect: Box; at: [number, number]; dy: number }
export type SpaceStyle = { k: "lines"; first: number; pitch: number; x0: number; x1: number } | { k: "box"; top: number; pad: number; x0: number; x1: number };
export type SpaceIR = { y: number; h: number; note?: number } & (SpaceStyle | { k: "blank" });
export function* objectsOf(objs: readonly ObjIR[], holder: ObjIR | null = null): Generator<[ObjIR, ObjIR | null]> {
  for (const o of objs) {
    yield [o, holder];
    if (o.t === "table") for (const c of o.cells) yield* objectsOf(c.children, o);
    if (o.t === "group") yield* objectsOf(o.children, o);
  }
}

export function* placed(objs: readonly ObjIR[], ox = 0, oy = 0): Generator<[ObjIR, number, number]> {
  for (const o of objs) {
    yield [o, ox + o.x, oy + o.y];
    if (o.t === "table") {
      const xs = [ox + o.x], ys = [oy + o.y];
      for (const w of o.cols) xs.push(xs[xs.length - 1]! + w);
      for (const h of o.rows) ys.push(ys[ys.length - 1]! + h);
      for (const c of o.cells) yield* placed(c.children, xs[c.c]!, ys[c.r]!);
    }
    if (o.t === "group") yield* placed(o.children, ox + o.x, oy + o.y);
  }
}

export interface FrameIR {
  side: "paper" | "ms" | "head"; key: string;
  regions: RegionIR[];
  w: number; h: number; x0?: number;
  column?: true;                    // a paper's printed in one of its pages' columns (re-setting runs its lines on past it: reset.ts)
  objects: ObjIR[];
  space?: number;                   // the blank (ruled or boxed) its regions leave under what they print: its part's answer space
  spaceStyle?: SpaceStyle;          // how the paper rules it
  spaces?: SpaceIR[];               // answer space inside it, with more of it after
}
