// Types for maths.js
export interface MathsBox { w: number; h: number; d: number; svg?: string; [k: string]: unknown }
export function addMaths(entries: Record<string, MathsBox> | undefined): void;
export function mathsOwn(own?: Record<string, unknown>): string;
export function mathsKey(tex: string, sz: number, own?: Record<string, unknown>): string;
export function mathsBox(run: { tex: string; [k: string]: unknown }, sz: number): MathsBox | null;
export function mathsEntry(key: string): MathsBox | null;
export function mathsStandIn(run: { tex: string; [k: string]: unknown }, sz: number): MathsBox;
export function clearMaths(): void;
export function onMathsMiss(fn: ((run: { tex: string; [k: string]: unknown }, sz: number) => MathsBox | null) | null): void;
export function useGlyphs(key: string, text: string): void;
export function inlineGlyphs(svg: string): string;
export function texSpeech(tex: string): string;
