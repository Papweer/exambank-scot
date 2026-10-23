// Types for frame.js (the converter walks and measures its objects with the site's own helpers)
import type { Style } from "./layout.js";
export interface Obj { t: string; x?: number; y?: number; w?: number; h?: number; children?: Obj[]; cells?: { r: number; c: number; children: Obj[] }[]; cols?: number[]; rows?: number[]; [k: string]: unknown }
export interface Frame { h?: number; objects?: Obj[]; spaces?: { y: number; h: number; note?: number }[]; [k: string]: unknown }
export function walk(objects: Obj[] | undefined, ox?: number, oy?: number): Generator<[Obj, number, number]>;
export function objectBox(o: Obj): [number, number, number, number];
export function frameHeight(frame: Frame, style: Style): number;
export function closeSpaces<F extends Frame>(piece: F): F;
