// Types for layout.js (the TypeScript pipeline's converter and checks place text with the site's own model)
export interface Run { s?: string; tex?: string; b?: unknown; i?: unknown; sup?: unknown; sub?: unknown; size?: number; track?: number; font?: string; sx?: number; sy?: number; tab?: unknown; lb?: unknown; br?: unknown; _ph?: { w: number; h: number; d: number } }
export interface Para { runs: Run[]; hang?: number; align?: string; track?: number; kern?: number }
export interface Section { w: number; paras: Para[]; size?: number; lf?: number; ps?: number }
export interface Style { size: number; lf: number; ps: number; sup: { size: number; up: number }; sub: { size: number; down: number }; track?: number; kern?: number }
export type Measure = (run: Run, style: Style) => number;
export interface PlacedRun { run: Run; x: number; width: number; spacing: number }
export interface Line { x: number; baseline: number; width: number; runs: PlacedRun[]; track?: number; kern?: number }
export interface Word { text: string; x0: number; x1: number; baseline: number; size: number; chars: { c: string; x0: number; x1: number; f: string; size: number; baseline: number; sx: number; sy: number }[]; formula?: boolean }
export function size(run: Run, style: Style): number;
export function scriptShift(run: Run, style: Style): number;
export function tracking(run: Run, style: Style): number;
export function sectionStyle(section: Partial<Pick<Section, "size" | "lf" | "ps">>, style: Style): Style;
export function paraStyle(style: Style, p: { track?: number; kern?: number }): Style;
export function units(s: string): string[];
export function textWidth(s: string, faceName: string, sz: number, kerned?: boolean): number;
export function runWidth(run: Run, style: Style): number;
export function width(runs: Run[], style: Style, measure?: Measure): number;
export function lineSize(runs: Run[], style: Style): number;
export function step(runs: Run[], style: Style): number;
export function first(runs: Run[], style: Style): number;
export function linesOf(para: Para): Run[][];
export function lineWidth(ln: Run[], hang: number, style: Style, measure?: Measure): number;
export function place(section: Section, style: Style, measure?: Measure): Line[];
export function wordsOf(section: Section, style: Style, measure?: Measure): Word[][];
export function textBox(section: Section, style: Style): number;
export function textRise(section: Section, style: Style): number;
