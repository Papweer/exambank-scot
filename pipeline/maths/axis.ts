// The row a construct sits in (stage3-formulas 5.4, maths.py's _construct_glyphs): a construct is axis-centred (a
// fraction on its bar, a bracket pair on its middle), and the text beside it stands on a baseline under that axis.
//   homeOf(con, glyphs, pool, ctx, hasAxis) -> [its baseline, its page line]
// Its row: one beside it whose baseline lies HOME[0] em above its axis to HOME[1] em below, the nearest to AXIS em
// below (a text line's baseline by a fraction's axis), one of brackets alone only where no other is (they join the
// row they stand against: 2015 scheme Q1's "s = ½(u + v)t"), one of scripts only where no row of its size is (old AH
// Mathematics 2015 scheme Q1's "⁵C₂(x²/3)³"). None beside it: its own line, inside it (a tall bracket's, a root's:
// "(m = …)"), nearer a bar than a denominator ever is (OWN_ROW); none there either, AXIS em under its axis. A fraction
// with no row by its axis whose numerator stands on a row's baseline is Word's (its numerator typed in the line and
// underlined) and set in that row.

import { median } from "../core/stats.ts";
import { SCRIPT_SIZE } from "../text/rows.ts";
import type { RowCtx } from "./rows.ts";
import { glyphsOf, isCon, type Con, type Item, type MG } from "./tree.ts";

export const AXIS = 0.3;            // em: a row's baseline under the axis of what is centred on it (MathType's 0.22-0.31 em)
export const HOME: readonly [number, number] = [-0.1, 0.7];   // em under the axis: where a construct's row's baseline lies
export const OWN_ROW = 0.45;        // em under a construct's bar: its own line's baseline lies within this (a
                                    // denominator's lies 0.6 em and more under)
const BASELINE = 0.5;               // pt: glyphs on one baseline (rows.ts)
const SCRIPT_REACH = 1.0;           // em of a row's size: a construct small against it whose axis lies this near its baseline
const WORD_NUMERATOR = 0.1;         // em: a fraction whose numerator stands this near a row's baseline is set in that row,
const UNDERLINED = 0.25;            // where its bar lies this close under the numerator (an underline's place; MathType's
                                    // numerators stand 0.4 em over their bars)

/** glyphs by baseline: rows, each cut where the baseline moves BASELINE from its first glyph's */
export function rowsOf(glyphs: readonly MG[]): MG[][] {
  const out: MG[][] = [];
  for (const g of [...glyphs].sort((a, b) => a.y - b.y || a.box[0] - b.box[0])) {
    const last = out[out.length - 1];
    if (last && Math.abs(g.y - last[0]!.y) <= BASELINE) last.push(g); else out.push([g]);
  }
  return out;
}

const BUILT = "⎛⎜⎝⎞⎟⎠⎡⎢⎣⎤⎥⎦⎧⎨⎩⎫⎬⎭⎪⌠⎮⌡", PIECES = BUILT + "()[]{}|";

export function homeOf(con: Con, glyphs: readonly MG[], pool: readonly Item[], ctx: RowCtx & { widest: number }, hasAxis: boolean): [number, number] {
  const [x0, , x1] = con.box, sz = con.size, axis = con.axis;
  const rows = rowsOf(pool.filter((t): t is MG => !isCon(t) && t.dir === 0 && !BUILT.includes(t.c)));   // (a built bracket's pieces
                                                      //  stand on no baseline: the next pair's ⎜ is no row, 2025 scheme Q2)
  const near = (r: readonly MG[]) => Math.min(...r.map((g) => Math.min(Math.abs(g.box[0] - x1), Math.abs(g.box[2] - x0)))) <= (ctx.widest + 0.5) * sz;
  const base = (r: readonly MG[]) => median(r.map((g) => g.y));
  let home = rows.filter((r) => axis + HOME[0] * sz <= base(r) && base(r) <= axis + HOME[1] * sz && near(r));
  const lineOf = (r: readonly MG[]) => {             // (a row's line: its glyph's nearest the construct, the row may
    let nearest: MG | null = null;                    //  hold other lines' glyphs on its baseline: a marks column)
    const gap = (g: MG) => Math.max(0, g.box[0] - x1, x0 - g.box[2]);
    for (const g of r) if (g.line >= 0 && (!nearest || gap(g) < gap(nearest))) nearest = g;
    return nearest ? nearest.line : -1;
  };
  if (home.length) {
    const key = (r: readonly MG[]) => [r.every((g) => "()[]{}".includes(g.c)) ? 1 : 0, Math.max(...r.map((g) => g.size)) < SCRIPT_SIZE * sz ? 1 : 0, Math.abs(base(r) - axis - AXIS * sz)];
    let best = home[0]!;
    for (const r of home) { const a = key(r), b = key(best); if (a[0]! < b[0]! || (a[0] === b[0] && (a[1]! < b[1]! || (a[1] === b[1] && a[2]! < b[2]!)))) best = r; }
    return [base(best), lineOf(best)];
  }
  if (con.node.k === "frac") {                        // (Word's fraction: its numerator typed on the text's line and
    const num = [...glyphsOf(con.node.num)], top = Math.max(0, ...num.map((g) => g.size));   //  underlined, old Higher
    const y = median(num.filter((g) => g.size >= SCRIPT_SIZE * top).map((g) => g.y));          //  2013 scheme Q24's R_f/R_i)
    const on = axis - y <= UNDERLINED * sz ? rows.find((r) => Math.abs(base(r) - y) <= WORD_NUMERATOR * sz && near(r)) : undefined;
    if (on) return [base(on), lineOf(on)];
  }
  const big = (r: readonly MG[]) => Math.max(...r.map((g) => g.size));   // (a construct set small against a row beside it,
  const scripted = rows.filter((r) => near(r) && SCRIPT_SIZE * big(r) >= sz && Math.abs(axis - base(r)) <= SCRIPT_REACH * big(r));   //  its
  if (scripted.length) {                              //  script: t₍½₎'s bracketed half, 2018 AH scheme Q15)
    const gap = (r: readonly MG[]) => Math.min(...r.map((g) => Math.max(0, g.box[0] - x1, x0 - g.box[2])));
    let best = scripted[0]!;
    for (const r of scripted) if (gap(r) < gap(best)) best = r;
    return [base(best), lineOf(best)];
  }
  const inner = glyphs.filter((g) => g.dir === 0 && !PIECES.includes(g.c) && g.c.trim());
  const reach = hasAxis ? OWN_ROW : HOME[1], bars = con.bars;
  const beside = (g: MG) => bars.every((b) => !(b[0] <= (g.box[0] + g.box[2]) / 2 && (g.box[0] + g.box[2]) / 2 <= b[1]));
  home = rowsOf(inner).filter((r) => axis + HOME[0] * sz <= base(r) && base(r) <= axis + reach * sz && Math.max(...r.map((g) => g.size)) >= SCRIPT_SIZE * sz && r.some(beside));
  if (home.length) {
    let best = home[0]!;
    for (const r of home) if (Math.abs(base(r) - axis - AXIS * sz) < Math.abs(base(best) - axis - AXIS * sz)) best = r;
    return [base(best), -1];
  }
  return [axis + AXIS * sz, -1];
}
