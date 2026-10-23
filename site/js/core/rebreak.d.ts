// Types for rebreak.js (the converter's re-setting re-breaks lines with the editor's own rule)
import type { Para, Run, Section, Style } from "./layout.js";
export interface Atom { c?: string; st?: Record<string, unknown>; v?: 1; br?: unknown; [k: string]: unknown }
export const TX_STYLE: string[];
export const TX_OVER: number;
export function txAtoms(para: Para): { atoms: Atom[]; soft: Set<number>; starts: Map<Run, number> };
export function txBareBreaks(o: { paras: Para[] }): boolean;
export function txRuns(atoms: Atom[], soft: Set<number>, bare?: boolean): Run[];
export function txLineRanges(atoms: Atom[], soft: Set<number>): { s: number; e: number; br: boolean }[];
export function txRebreak(atoms: Atom[], soft: Set<number>, from: number, W: number, hang: number, st: Style): Set<number>;
export function txReflow(o: Section, base: Style): void;
export function txParaStyle(para: Para, st: Style): Style;
