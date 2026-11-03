// Tall brackets among a region's glyphs (docs/converter/4_formulas.md, "Constructs (`constructs.ts`)"): a bracket glyph
// tall or stretched, pieces stacked, and the pairs they make.
//   tallGlyph(g), stretchedGlyph(g, sy); stacks(pieces) -> MG[][]; delim(pieces) -> Delim; pairs(delims) -> [left, right | null][]

import { BRACKET_OF as BRACKET, EXTENDERS, FEET, TOPS } from "../pdf/symbols.ts";
import { BRACKETS } from "./items.ts";
import { boxOfItems, type Delim, type MG } from "./tree.ts";

const TALL_GLYPH = 1.3;             // of its size: a bracket glyph whose ink is this tall is a tall bracket
// (its box: the
export const tallGlyph = (g: MG) => BRACKETS.includes(g.c) && [...g.c].length === 1 && g.box[3] - g.box[1] >= TALL_GLYPH * g.size;
                                    // reading set it to its ink where that runs a third past it, MathType's tall variants)
const STRETCHED = 1.05;             // a bracket glyph in a maths face printed stretched upright this much more than what it stands
                                    // among is a tall bracket: MathType's normal glyph stretched round what it holds (a line printed
                                    // scaled as a whole is not: AH Physics 2026 scheme Q15's Trebuchet "(1,1)"; nor the text's
                                    // brackets stretched round a mark or a unit, N5 Physics 2015 scheme Q9's "(1)")
export const stretchedGlyph = (g: MG, sy: number) => BRACKETS.includes(g.c) && [...g.c].length === 1 && g.role !== "text" && (g.sy ?? 1) >= STRETCHED * sy;

/** bracket pieces stacked into tall brackets, top down: a piece continues the stack whose first piece stands at its x
 *  (1.5 pt) and whose foot it starts at (from 1.5 em above it to 0.5 em below), unless that stack is ended and the
 *  piece starts another (two brackets one under the other: N5 2022's four); a foot continues a top of its bracket at
 *  its x with no foot yet however far below, nothing of the bracket between (Higher Mathematics 2023 scheme Q8's ")",
 *  its top and foot printed 14.1 pt apart with no extender: ) */
export function stacks(pieces: readonly MG[]): MG[][] {
  const out: MG[][] = [];
  const unfooted = (s: readonly MG[], g: MG) => FEET.includes(g.c) && TOPS.includes(s.at(-1)!.c) && BRACKET[s.at(-1)!.c] === BRACKET[g.c]
    && g.box[1] >= Math.max(...s.map((h) => h.box[3])) - 0.5 * g.size;
  for (const g of [...pieces].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0])) {
    const st = out.find((s) => Math.abs(s[0]!.box[0] - g.box[0]) < 1.5 && ((-1.5 * g.size < g.box[1] - Math.max(...s.map((h) => h.box[3])) && g.box[1] - Math.max(...s.map((h) => h.box[3])) < 0.5 * g.size)
      || unfooted(s, g))
      // a new one under a finished one: 2017 AH scheme Q16's two ∫ in a column
      && !((TOPS + "⌠").includes(g.c) && s.some((h) => (FEET + "⌡").includes(h.c))));
    if (st) st.push(g); else out.push([g]);
  }
  return out;
}
const bracketOf = (st: readonly MG[]) => { for (const g of st) { const b = g.c in BRACKET ? BRACKET[g.c] : g.c; if (b) return b; } return null; };
const opens = (st: readonly MG[]) => ["(", "[", "{", null].includes(bracketOf(st));   // (extenders alone: as the left ones were taken)

export function delim(st: MG[]): Delim {
  const box = boxOfItems(st);
  // an extender with no top or foot is a bar: old AH Mathematics 2013 Q10's |z − 1|, Symbol's ⎜
  const bar = st.every((g) => EXTENDERS.includes(g.c));
  return { glyphs: st, drawings: st.flatMap((g) => g.drawn ?? []), char: bar ? "|" : bracketOf(st) ?? st[0]!.c, height: box[3] - box[1], box };
}

/** brackets paired as they nest: each right one with the nearest left one still open whose height it shares (half of
 *  it or more: one opened later may be on another row, 2018 scheme Q11's cells); the rest alone */
export function pairs(delims: readonly Delim[]): [Delim, Delim | null][] {
  const overlapV = (a: Delim, b: Delim) => Math.max(0, Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1])) / Math.max(Math.min(a.box[3] - a.box[1], b.box[3] - b.box[1]), 1e-6);
  const open: Delim[] = [], out: [Delim, Delim | null][] = [], paired = new Set<Delim>(), bar = (d: Delim) => d.char === "|";
  for (const d of [...delims].sort((a, b) => a.box[0] - b.box[0])) {   // (a bar closes the open bar it faces, else opens)
    if (opens(d.glyphs) && !bar(d) || (bar(d) && !open.some((o) => bar(o) && overlapV(o, d) >= 0.5))) { open.push(d); continue; }
    for (let k = open.length - 1; k >= 0; k--) {
      if (overlapV(open[k]!, d) < 0.5 || bar(open[k]!) !== bar(d)) continue;
      out.push([open[k]!, d]); paired.add(open[k]!); paired.add(d);
      open.splice(k, 1);
      break;
    }
  }
  for (const d of delims) if (!paired.has(d)) out.push([d, null]);
  return out;
}
