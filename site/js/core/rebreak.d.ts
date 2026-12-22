// Types for rebreak.js (the converter's re-setting flows lines on its atoms and measures)
import type { Para, Run, Section, Style } from "./layout.js";
export interface Atom { c?: string; st?: Record<string, unknown>; v?: 1; br?: unknown; [k: string]: unknown }
export const TX_STYLE: string[];
export const TX_OVER: number;
export function txAtoms(para: Para): { atoms: Atom[]; soft: Set<number>; starts: Map<Run, number> };
export function txBareBreaks(o: { paras: Para[] }): boolean;
export function txMeasure(atoms: Atom[], st: Style, hang?: number): number;
export function txFurthest(atoms: Atom[], pos: number, limit: number, avail: number, st: Style, hang?: number): number | null;
export function txBrAfter(atoms: Atom[], pos: number): number;
export function txRuns(atoms: Atom[], soft: Set<number>, bare?: boolean): Run[];
export function txLineRanges(atoms: Atom[], soft: Set<number>): { s: number; e: number; br: boolean }[];
export function txRebreak(atoms: Atom[], soft: Set<number>, from: number, W: number, hang: number, st: Style): Set<number>;
export function txReflow(o: Section, base: Style, bare?: boolean): void;
