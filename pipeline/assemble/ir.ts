// The frame IR (stage2-assembly 4.1): a question side's objects placed in their frames, each keeping where it printed.
// An object's printed box (page coordinates) is set once from the structure and never moves; its x and y are in its
// frame (or its cell, for a cell's child), the frame's regions recording how the page maps onto it.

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
export interface SlotIR extends Base { t: "slot"; k: "num" | "label" | "marks"; part?: string | null; steps?: number[]; fill: Run }
export interface CellIR { r: number; c: number; rs?: number; cs?: number; children: ObjIR[] }
export interface TableIR extends Base { t: "table"; cols: number[]; rows: number[]; cells: CellIR[]; rules: { h: number[][]; v: number[][] }; stroke: number }
export interface GroupIR extends Base { t: "group"; role: "figure"; children: ObjIR[]; far?: boolean; long?: boolean; figure: number }
export interface ImgIR extends Base { t: "img"; src: string }
export interface ShapeIR extends Base { t: "shape"; k: "line" | "rect"; stroke?: number; color?: string; fill?: string; dash?: 1; cap?: "butt" | "round" }
export type ObjIR = TextIR | SlotIR | TableIR | GroupIR | ImgIR | ShapeIR;
export interface RegionIR { doc: SourceName; page: number; rect: Box; at: [number, number]; dy: number }
export type SpaceStyle = { k: "lines"; first: number; pitch: number; x0: number; x1: number } | { k: "box"; top: number; pad: number; x0: number; x1: number };
export type SpaceIR = { y: number; h: number; note?: number } & (SpaceStyle | { k: "blank" });
export interface FrameIR {
  side: "paper" | "ms" | "head"; key: string;
  regions: RegionIR[];
  w: number; h: number; x0?: number;
  objects: ObjIR[];
  space?: number;                   // the blank (ruled or boxed) its regions leave under what they print: its part's answer space
  spaceStyle?: SpaceStyle;          // how the paper rules it
  spaces?: SpaceIR[];               // answer space inside it, with more of it after
}
