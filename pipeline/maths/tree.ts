// The formula reader's data (docs/converter/4_formulas.md, "The tree"): the glyphs it reads, the constructs it builds
// bottom-up, and a formula's tree, which latex.ts prints.
//   MG: a glyph as the reader sees it, a page glyph or a character drawn as a shape (drawn.ts)
//   Atom-like items: an MG or a finished construct (Con), each with a box, a baseline and a size, so a construct is read
//   as one character by the levels above it (a fraction in a numerator, a bracketed group taking an exponent)
//   MathNode: the tree (a Row of atoms, each a base with its scripts; constructs as bases)
// Places use MathJax's vocabulary (maths/mathjax.ts): "" on the baseline; "sup", "sub", "num", "den", "rad", "idx",
// "under", "over"; "row<i>/col<j>" in a matrix; joined by "/".

import { isDigit } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { lookOf, type Family, type Role } from "../pdf/faces.ts";
import { BINARY } from "../pdf/symbols.ts";

/** the signs MathJax spaces as operators, with an en dash (Word's maths types a minus as one; printed as "-") */
export const SIGNS_SPACED: ReadonlySet<string> = new Set([...BINARY, "–"]);
/** upright words that are maths (\\sin), set against a formula */
export const FUNCTIONS: ReadonlySet<string> = new Set(["sin", "cos", "tan", "sec", "cot", "csc", "cosec", "sinh", "cosh", "tanh", "arcsin", "arccos", "arctan",
  "log", "ln", "lg", "exp", "lim", "max", "min", "det", "arg"]);

export interface MG {
  kind: "g";
  k: number;              // its page glyph id; −1 − n for the n-th character drawn as a shape
  c: string;              // as the line reads it (a raised full stop "·")
  size: number;           // pt
  x: number; y: number;   // origin; y its baseline as the line reads it
  a0: number; a1: number; // its extent along its own direction
  box: Box;               // its font box (origin to advance, one em tall)
  ink: Box;               // its ink (the font box where it has none)
  b: boolean; it: boolean;   // bold, italic
  family: Family; role: Role;   // role in its document (Times is the old schemes' text)
  font: number;           // DocModel.fonts index (−1 drawn)
  dir: number;            // DocModel.dirs index
  lv: number;             // its page line's script level (0 drawn)
  color?: number;         // its ink where it is no black (0xRRGGBB)
  line: number;           // its page line (−1 drawn)
  obj?: number;           // its equation object (pdf/objects.ts): printed as one thing with the rest of it
  drawn?: number[];       // the drawings it was read from (a bracket, a slash, a modulus's bar drawn as a shape)
  double?: true;          // a bar of two strokes: ‖
  acc?: MG;               // MathType's accent set over it (˙ ¨ ^ ~ →)
  also?: MG;              // an accent's other glyph: ¨ printed as two dots, each its own glyph
  cancel?: number;        // the stroke struck through it
  ring?: number;          // a circled number's ring
  sy?: number;            // its upright scale, where printed stretched (MathType's tall bracket: its glyph stretched)
  spaced?: true;          // a space character printed before it on its line (typed text's space: Word's; MathType prints none)
  setBack?: true;         // a space character set back over the next glyph, no gap to speak of (rows.ts markSpaces)
}

/** a construct, finished: one atom for the levels above it */
export interface Con {
  kind: "c";
  node: MathNode;         // its tree
  items: Item[];          // what it holds directly (glyphs and constructs), for its glyphs and its box
  drawings: number[];     // the drawings it takes itself (bars, signs, separators)
  box: Box;
  ink?: Box;              // its glyphs' ink and its drawings (its box takes in its glyphs' whole boxes)
  y: number;              // the baseline of the row it sits in (its axis's)
  axis: number;           // its centre line: a bar's height, a bracket pair's middle
  size: number;           // its text's size (pt)
  small: boolean;         // set at a script's size (a fraction as an exponent: \tfrac)
  alnum: boolean;         // it holds a letter or digit
  bars: [number, number][];   // its own bars' extents along (a fraction's, a root's vinculum)
  line: number;           // the page line of the row it sits in (−1: a line of its own)
}
export type Item = MG | Con;

export interface Delim { glyphs: MG[]; drawings: number[]; char: string; height: number; box: Box }
/** a line of a formula or of one of its parts: each atom a base (a glyph or a construct) with its scripts */
export interface Row { k: "row"; atoms: Atom[] }
export interface Atom { base: Item | null; sup?: Row; sub?: Row; presup?: Row; presub?: Row }
export type MathNode =
  | Row
  | { k: "frac"; bar: number[]; num: Row; den: Row; small: boolean }        // small: set at a script's size (\tfrac)
  | { k: "case"; num: Row; den: Row; slash: MG; inline?: true }             // ½ set with a slash (inline: full-size parts, a root's: s/√n)
  | { k: "sqrt"; sign: MG | null; bar: number[]; body: Row; index?: Row }
  | { k: "over"; bar: number[]; body: Row }                                 // an overline (a mean's)
  | { k: "fence"; open: Delim | null; close: Delim | null; body: Row; rows?: Row[] }   // rows: a pile of working
  | { k: "matrix"; open: Delim | null; close: Delim | null; cells: Row[][]; seps: number[] }
  | { k: "delim"; d: Delim; open: boolean }                                 // a tall bracket with no partner
  | { k: "bigop"; op: MG; lower?: Row; upper?: Row; height: number; side?: true; pieces?: true }   // height: printed, pt (a stacked ∫'s, pieces);
                                                                                // side: its limits set beside it
  | { k: "arrow"; head: MG; shaft: MG[]; over?: Row; under?: Row; length: number }
  | { k: "vec"; mark: MG[]; body: Row };

export interface Expect { c: string; place: string; k: number; x: number; dy: number | null; share: number | null }

export const isCon = (t: Item): t is Con => t.kind === "c";
export const boxOfItems = (items: readonly Item[]): Box => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of items) { x0 = Math.min(x0, t.box[0]); y0 = Math.min(y0, t.box[1]); x1 = Math.max(x1, t.box[2]); y1 = Math.max(y1, t.box[3]); }
  return [x0, y0, x1, y1];
};
export const centreX = (t: Item): number => (t.box[0] + t.box[2]) / 2;
export const centreY = (t: Item): number => (t.box[1] + t.box[3]) / 2;

/** the glyphs of a glyph's accent */
export function* accentOf(g: MG): Generator<MG> {
  if (!g.acc) return;
  yield g.acc;
  if (g.acc.also) yield g.acc.also;
}

/** every glyph a tree or construct holds, depth first */
export function* glyphsOf(t: Item | MathNode | null | undefined): Generator<MG> {
  if (!t) return;
  if ("kind" in t) {
    if (t.kind === "g") { yield t; yield* accentOf(t); return; }
    yield* glyphsOf(t.node);
    return;
  }
  switch (t.k) {
    case "row": for (const a of t.atoms) { yield* glyphsOf(a.presup); yield* glyphsOf(a.presub); yield* glyphsOf(a.base); yield* glyphsOf(a.sub); yield* glyphsOf(a.sup); } return;
    case "frac": yield* glyphsOf(t.num); yield* glyphsOf(t.den); return;
    case "case": yield* glyphsOf(t.num); yield t.slash; yield* glyphsOf(t.den); return;
    case "sqrt": if (t.sign) yield t.sign; yield* glyphsOf(t.index); yield* glyphsOf(t.body); return;
    case "over": yield* glyphsOf(t.body); return;
    case "fence": if (t.open) yield* t.open.glyphs; yield* glyphsOf(t.body); for (const r of t.rows ?? []) yield* glyphsOf(r); if (t.close) yield* t.close.glyphs; return;
    case "matrix": if (t.open) yield* t.open.glyphs; for (const row of t.cells) for (const c of row) yield* glyphsOf(c); if (t.close) yield* t.close.glyphs; return;
    case "delim": yield* t.d.glyphs; return;
    case "bigop": yield t.op; yield* glyphsOf(t.upper); yield* glyphsOf(t.lower); return;
    case "arrow": yield* glyphsOf(t.over); yield t.head; yield* t.shaft; yield* glyphsOf(t.under); return;
    case "vec": yield* t.mark; yield* glyphsOf(t.body); return;
  }
}

/** every drawing a tree holds: its constructs' own (bars, signs, separators) and its glyphs' (drawn characters,
 *  cancels, rings) */
export function drawingsOf(t: Item | MathNode | null | undefined, out = new Set<number>()): Set<number> {
  if (!t) return out;
  for (const g of glyphsOf(t)) {
    for (const d of g.drawn ?? []) out.add(d);
    if (g.cancel !== undefined) out.add(g.cancel);
    if (g.ring !== undefined && g.ring >= 0) out.add(g.ring);
  }
  const walk = (n: MathNode | Item | null | undefined): void => {
    if (!n) return;
    if ("kind" in n) { if (n.kind === "c") { for (const d of n.drawings) out.add(d); walk(n.node); } return; }
    switch (n.k) {
      case "row": for (const a of n.atoms) { walk(a.presup); walk(a.presub); walk(a.base); walk(a.sub); walk(a.sup); } return;
      case "frac": n.bar.forEach((d) => out.add(d)); walk(n.num); walk(n.den); return;
      case "case": walk(n.num); walk(n.den); return;
      case "sqrt": n.bar.forEach((d) => out.add(d)); walk(n.body); walk(n.index); return;
      case "over": n.bar.forEach((d) => out.add(d)); walk(n.body); return;
      case "fence": for (const dl of [n.open, n.close]) dl?.drawings.forEach((d) => out.add(d)); walk(n.body); n.rows?.forEach(walk); return;
      case "matrix": for (const dl of [n.open, n.close]) dl?.drawings.forEach((d) => out.add(d)); n.seps.forEach((d) => out.add(d)); n.cells.forEach((r) => r.forEach(walk)); return;
      case "delim": n.d.drawings.forEach((d) => out.add(d)); return;
      case "bigop": walk(n.upper); walk(n.lower); return;
      case "arrow": walk(n.over); walk(n.under); return;
      case "vec": walk(n.body); return;
    }
  };
  walk(t);
  return out;
}

/** the face most of these glyphs print in */
export function faceOf(gs: Iterable<MG>): Family | null {
  const n = new Map<Family, number>();
  for (const g of gs) n.set(g.family, (n.get(g.family) ?? 0) + 1);
  let best: Family | null = null;
  for (const [k, v] of n) if (best === null || v > n.get(best)!) best = k;
  return best;
}

/** "serif" where most of a formula's digits print in a serif face (drawn in Times New Roman's traced digits, glyphs.json's
 *  serif) */
export function digitsFace(gs: Iterable<MG>): "serif" | null {
  const df = faceOf([...gs].filter((g) => isDigit(g.c)));
  return df && lookOf(df) === "serif" ? "serif" : null;
}
