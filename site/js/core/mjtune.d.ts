// Types for mjtune.js (the converter's MathJax, pipeline/maths/mathjax.ts, is tuned by it as the editor's is)
export interface Glyphs { number?: number; normal?: Record<string, unknown>; arrows?: Record<string, unknown>;
  delimiters?: Record<string, unknown>; letters?: Record<string, unknown>; largeop?: Record<string, unknown> }
type Side = { letter: number; other: number };
export interface Style { script?: number; number?: number; fence?: number; strut?: [number, number]; stretch?: number;
  stretch_pad?: { open?: [number, number]; close?: [number, number] };
  op_shift?: Record<string, number>;
  bracket?: { open: [Side, Side]; close: [Side, Side] } | null;   // (null: a document setting its brackets on their boxes)
  op_ink?: Record<string, [number, number]>;
  matrix_gap?: number;
  frac?: { over?: number; ord?: number; rel?: number; bin?: number }; ink?: Record<string, [number, number]>; cdot?: Record<string, [number, number]>; point?: [number, number]; close_sup?: number; surd?: { floor: number; over: number; foot: number; left?: number; inside?: number; end?: number; index?: [number, number, number] }; fn?: number; script_gap?: number; matrix_row?: number;
  space?: Record<string, number>; params?: Record<string, number>;
  script_frac?: { sup?: [number, number, number]; close?: [number, number, number]; rule?: number };   // (a fraction in a power, by its base (sup a letter's or digit's, close a closing bracket's): its numerator, bar and denominator raised; its bars' thickness, em)
  [k: string]: unknown }
export interface Own { ss?: number; ss2?: number; fs?: number; rel?: number; bin?: number; num?: number; n1?: number; d1?: number; arrow?: number; vec?: number;
  digits?: "serif" | null; letters?: "sans" | null; word?: number }
export interface Typeset { ok: boolean; error: string | null; w: number; h: number; d: number; svg: string; node: unknown }
export interface Tuned {
  setStyle(style: Style): void;
  settings(own?: Own): void;
  typesetOne(tex: string, own?: Own): Typeset;
  typesetAsync(tex: string, own?: Own): Promise<Typeset>;
}
export const VARIANTS: Readonly<Record<string, string>>;
export function mathjaxConfig(paths: Record<string, string>): Record<string, unknown>;
export function install(MathJax: unknown, glyphs: Glyphs, tuning?: { advances?: Record<string, number>; sub?: Record<string, number>; sup?: Record<string, number>; fence?: Record<string, number> }): Tuned;
export function sized(t: { svg: string; w: number; h: number; d: number }, size: number, sy?: number): { svg: string; w: number; h: number; d: number };
export function strokedRules(svg: string, MathJax: unknown): string;
