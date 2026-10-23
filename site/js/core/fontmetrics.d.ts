// Types for fontmetrics.js (the TypeScript pipeline imports the site's core)
export interface FaceMetrics { upem: number; ascent: number; descent: number; adv: Record<string, number>; kern: Record<string, number> }
export interface FaceTables { adv: Map<number, number>; kern: Map<number, number>; variant: Map<number, number>; missing: number; upem: number }
export function isSelector(cp: number): boolean;
export function loadMetrics(url: string): Promise<Record<string, FaceMetrics>>;
export function setMetrics(m: Record<string, FaceMetrics>): void;
export function getMetrics(): Record<string, FaceMetrics>;
export function faceTables(faceName: string): FaceTables;
export function face(run: { b?: unknown; i?: unknown; font?: string }): string;
export function family(run: { font?: string }): string;
