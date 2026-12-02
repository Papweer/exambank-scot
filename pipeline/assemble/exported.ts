// Types of the export's question file and work file (docs/format.md). Types only, so that importing them does not reach
// any cache's stamp.

import type { Finding } from "../reset/overlaps.ts";
import type { ResetReport } from "../reset/reset.ts";
import type { RegionPlanes } from "../render/layers.ts";
import type { MathsBox } from "../../site/js/core/maths.js";
import type { Obj } from "../../site/js/core/frame.js";
import type { Style } from "../../site/js/core/layout.js";
import type { ObjIR, RegionIR } from "./ir.ts";
import type { OptionsReport } from "./options.ts";

export interface ExportRun { s?: string; tex?: string; [k: string]: unknown }
export interface ExportObj extends Obj {
  id?: string; k?: string; part?: string | null; role?: string; paras?: { runs: ExportRun[]; align?: string }[]; size?: number; rot?: number;
  cells?: { r: number; c: number; rs?: number; cs?: number; children: ExportObj[] }[]; children?: ExportObj[]; far?: boolean; long?: boolean;
  rules?: { h?: number[][]; v?: number[][] }; stroke?: number; fill?: string; color?: string; dash?: number; cap?: string; _fill?: { s?: string } | null;
}
export type Source = RegionIR;
export interface ExportFrame { w: number; h: number; x0?: number; source: Source[]; objects: ExportObj[]; spaces?: { k: string; y: number; h: number; x0: number; x1: number }[]; marks?: string | null; same?: undefined }
/** a part merged into another piece: the piece holding it, and nothing of its own */
export interface MergedFrame { same: string; objects?: undefined; source?: undefined; marks?: undefined; spaces?: undefined }
export type Frames = Record<string, ExportFrame | MergedFrame>;
export interface ExportQuestion {
  id: string; type?: string; marks?: number; answer?: string; space?: number; source: { paper: string; ms?: string; q: number };
  parts?: { label: string; marks?: number | null; space?: number }[];
  pieces: Frames; ms?: Frames; ms_head?: ExportFrame;
  maths?: Record<string, MathsBox>; style: Style; ms_style?: Style;
}

export interface WorkFormula { page: number; box: [number, number, number, number]; base: number; size: number; glyphs: number[]; drawings: number[] }
export interface WorkObject {
  at: number[]; region: number; page: number; box: number[]; origin?: number[]; letters?: number[]; lb?: number[]; lh?: string; lw?: string;
  fill?: { s?: string }; mark?: true; far?: true; long?: true; raised?: number[]; raster?: true; formulas?: WorkFormula[];
  edited?: true;                    // a text a patch changed, so its letters no longer match the print one for one
  runOn?: true;                     // a table whose foot rule is left out because the next page's table runs on from it
// page, box, origin: as printed. lb: each letter's box about its baseline (about its printed corner, along its line,
// for a turned text). lh: its face (faceCode's). lw: "1" if the letter printed bold (its face's weight or Word's fake
// bold), else "0". raised: letters printed as a raised full stop and drawn as the middle dot they stand for (a decimal
// point), flagged for review.
}
/**
 * pt: a region's top this near its "(continued)" band's foot, or its table this near the table over it, runs the table
 * on (frame.ts's runOnTables). The comparison leaves out the print's rule that far over a run-on table's foot.
 */
export const RUN_ON = 2;
type Named<T> = { [K in keyof T]: T[K] extends ObjIR[] ? string[] : T[K] extends { group: ObjIR; scale: number }[] ? { group: string; scale: number }[]
  : T[K] extends Finding[] ? { piece: string; ids: string[]; what: string[]; at: number[]; deeper: number }[] : T[K] };
export interface Work {
  objects: Record<string, WorkObject>;
  reset?: Partial<Record<"paper" | "ms", Named<ResetReport>>>;
  // the comparison's printed planes: what each region replays, by frame key
  planes: Record<string, RegionPlanes[]>;
  face: Partial<Record<"paper" | "ms", { house: boolean; size: number }>>;
  corrections?: { stale: { side: "paper" | "ms"; what: string }[] };   // patches that find nothing
  // figure files a browser would draw wrongly (svgFaults)
  figures?: { side: "paper" | "ms"; file: string; faults: string[] }[];
  // by frame key: the scheme's column boundaries moved, [x, dx] (labelcols.ts)
  columns?: Record<string, [number, number][]>;
  options?: OptionsReport;
}
