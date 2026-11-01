// The row a construct sits in (docs/converter/4_formulas.md, "Constructs (`constructs.ts`)"): a
// construct is axis-centred (a fraction on its bar, a bracket pair on its middle), and the text
// beside it stands on a baseline under that axis.
//   homeOf(con, glyphs, pool, ctx, hasAxis) -> [its baseline, its page line]
// Its row: one beside it whose baseline lies HOME[0] em above its axis to HOME[1] em below, the nearest to AXIS em
// below (a text line's baseline by a fraction's axis), one of brackets alone only where no other is (they join the
// row they stand against: 2015 scheme Q1's "s = ½(u + v)t"), one of scripts only where no row of its size is (old AH
// Mathematics 2015 scheme Q1's "⁵C₂(x²/3)³"). None beside it: its own line, inside it (a tall bracket's, a root's:
// "(m = …)"), nearer a bar than a denominator ever is (OWN_ROW); none there either, AXIS em under its axis. A fraction
// with no row by its axis whose numerator stands on a row's baseline is Word's (its numerator typed in the line and
// underlined) and set in that row.

import { median } from "../core/stats.ts";
import { BRACKET_PIECES, INTEGRAL_PIECES, STEP } from "../pdf/symbols.ts";
import { BASELINE, BIG_OPS, SCRIPT_SIZE } from "../text/rows.ts";
import { sized, type RowCtx } from "./rows.ts";
import type { Bar } from "./rules.ts";
import { glyphsOf, isCon, type Con, type Item, type MG } from "./tree.ts";

export const AXIS = 0.3;            // em: a row's baseline under the axis of what is centred on it (MathType's 0.22-0.31 em)
export const HOME: readonly [number, number] = [-0.1, 0.7];   // em under the axis: where a construct's row's baseline lies
export const OWN_ROW = 0.45;        // em under a construct's bar: its own line's baseline lies within this (a
                                    // denominator's lies 0.6 em and more under)
const BAND = [0.8, 0.3] as const;   // em of a row's size over and under its baseline: its text's band
const PART = 0.5;                   // em: a construct this close over or under a bar is its part, no script (constructs.ts' HUG)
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

const BUILT = BRACKET_PIECES + INTEGRAL_PIECES, PIECES = BUILT + "()[]{}|";

export function homeOf(con: Con, glyphs: readonly MG[], pool: readonly Item[], ctx: RowCtx & { widest: number; bars?: readonly Bar[] }, hasAxis: boolean): [number, number] {
  const [x0, , x1] = con.box, sz = con.size, axis = con.axis;
  const rows = rowsOf(pool.filter((t): t is MG => !isCon(t) && t.dir === 0 && !BUILT.includes(t.c) && !BIG_OPS.includes(t.c)));   // (a built bracket's pieces stand on no
                                                      //  baseline: the next pair's ⎜ is no row, 2025 scheme Q2; nor does a big operator, set lower than its row: 2024 AH scheme Q5's
                                                      //  ∑ under (2x²), cutting its formula at the brackets)
  const reachOf = (g: MG) => Math.min(Math.abs(g.box[0] - x1), Math.abs(g.box[2] - x0)) <= (ctx.widest + 0.5) * sz;
  const near = (r: readonly MG[]) => r.some(reachOf);
  const base = (r: readonly MG[]) => median(r.map((g) => g.y));
  const stepNumber = (r: readonly MG[]) => r.every((g) => pool.some((b) => !isCon(b) && STEP.includes(b.c) && Math.abs(g.box[0] - b.box[2]) <= 0.5 * b.size && Math.abs(g.y - b.y) <= b.size));
  const reachRow = (g: MG) => Math.min(Math.abs(g.box[0] - x1), Math.abs(g.box[2] - x0)) <= (ctx.widest + 0.5) * (con.small ? Math.max(sz, g.size) : sz);   // (a small fraction by the row's size, a word space off its "=": old AH 2011 scheme Q5's f‴(0) = ⅜)
  let home = rows.filter((r) => axis + HOME[0] * sz <= base(r) && base(r) <= axis + HOME[1] * sz && r.some(reachRow) && !stepNumber(r));   // (a step's number is no row of
                                                      //  its: 2018 Mechanics scheme Q2's "•⁵" before a tall ∫, the fractions it takes homed apart)
  const lineOf = (r: readonly MG[]) => {             // (a row's line: its glyph's nearest the construct, the row may
    let nearest: MG | null = null;                    //  hold other lines' glyphs on its baseline: a marks column)
    const gap = (g: MG) => Math.max(0, g.box[0] - x1, x0 - g.box[2]);
    for (const g of r) if (g.line >= 0 && !stepNumber([g]) && (!nearest || gap(g) < gap(nearest))) nearest = g;   // (never a step's number on its bullet's line, at the row's height: 2016 AH scheme Q8's •⁴)
    return nearest ? nearest.line : -1;
  };
  const inner = glyphs.filter((g) => g.dir === 0 && !PIECES.includes(g.c) && g.c.trim());
  const reach = hasAxis ? OWN_ROW : HOME[1], bars = con.bars;
  const beside = (g: MG) => bars.every((b) => !(b[0] <= (g.box[0] + g.box[2]) / 2 && (g.box[0] + g.box[2]) / 2 <= b[1]));
  const own = () => rowsOf(inner).filter((r) => axis + HOME[0] * sz <= base(r) && base(r) <= axis + reach * sz && Math.max(...r.map((g) => g.size)) >= SCRIPT_SIZE * sz && r.some(beside));
  const ownBest = (rows: MG[][]) => { let best = rows[0]!; for (const r of rows) if (Math.abs(base(r) - axis - AXIS * sz) < Math.abs(base(best) - axis - AXIS * sz)) best = r; return best; };
  if (home.length) {
    const key = (r: readonly MG[]) => [r.every((g) => "()[]{}".includes(g.c)) ? 1 : 0, Math.max(...r.map((g) => g.size)) < SCRIPT_SIZE * sz ? 1 : 0, Math.abs(base(r) - axis - AXIS * sz)];
    let best = home[0]!;
    for (const r of home) { const a = key(r), b = key(best); if (a[0]! < b[0]! || (a[0] === b[0] && (a[1]! < b[1]! || (a[1] === b[1] && a[2]! < b[2]!)))) best = r; }
    const mine = key(best)[1] ? own() : [];           // (a row of scripts beside it only where its own row is none: never a
    if (mine.length) return [base(ownBest(mine)), -1];   //  mark's "•¹" left of a bracket pair, 2025 AH scheme Q2)
    if (key(best)[1]) {                               // (and no other's scripts: the line they stand on, its construct beside this one or its row they
      const inWindow = (y: number) => axis + HOME[0] * sz <= y && y <= axis + HOME[1] * sz, start = Math.min(...best.map((g) => g.box[0]));   //  start from: AH 2024 scheme Q5's
      const off = (c: Con) => Math.max(0, c.box[0] - x1, x0 - c.box[2]);                                                                       //  (2x²)^{16−r}(−1/x³)^r, 2023 Q10's e^{5x² ln x}(…)
      const beside = pool.filter((t): t is Con => isCon(t) && t !== con && !t.small && t.line >= 0 && inWindow(t.y) && off(t) <= (ctx.widest + 0.5) * sz);
      if (beside.length) { let q = beside[0]!; for (const t of beside) if (off(t) < off(q)) q = t; return [q.y, q.line]; }
      const from = rows.find((r) => r !== best && inWindow(base(r)) && Math.max(...r.map((g) => g.size)) >= SCRIPT_SIZE * sz && r.some((g) => Math.abs(g.box[2] - start) <= sz));
      if (from) return [base(from), lineOf(from)];
    }
    return [base(best), lineOf(best)];
  }
  if (con.node.k === "frac") {                        // (Word's fraction: its numerator typed on the text's line and
    const num = [...glyphsOf(con.node.num)], top = Math.max(0, ...num.map((g) => g.size));   //  underlined, old Higher
    const y = median(num.filter((g) => g.size >= SCRIPT_SIZE * top).map((g) => g.y));          //  2013 scheme Q24's R_f/R_i)
    const on = axis - y <= UNDERLINED * sz ? rows.find((r) => Math.abs(base(r) - y) <= WORD_NUMERATOR * sz && near(r)) : undefined;
    if (on) return [base(on), lineOf(on)];
  }
  // (a construct set small against a row beside it, its script: t₍½₎'s bracketed half, 2018 AH scheme Q15; the row's
  // size its text's, not a big ∫'s: old AH 2011 Q11's √ under a bar; never one on a bar or under one, a fraction's
  // part: old 2010 AH scheme Q4's −√3/2 by a matrix's minus)
  const big = (r: readonly MG[]) => Math.max(...sized(r).map((g) => g.size));
  const cx = (x0 + x1) / 2, part = ctx.bars?.some((b) => b.x0 - 0.5 <= cx && cx <= b.x1 + 0.5
    && ((b.top - con.box[3] >= -0.25 && b.top - con.box[3] <= PART * sz) || (con.box[1] - b.bottom >= -0.25 && con.box[1] - b.bottom <= PART * sz)));
  const band = (r: readonly MG[]) => con.box[3] >= base(r) - BAND[0] * big(r) && con.box[1] <= base(r) + BAND[1] * big(r);   // (against the row:
  const scripted = part ? [] : rows.filter((r) => near(r) && band(r) && SCRIPT_SIZE * big(r) >= sz && Math.abs(axis - base(r)) <= SCRIPT_REACH * big(r));   //  in its
                                                      //  text's band, not the line over it: 2017 AH scheme Q6's ∫ limit)
  if (scripted.length) {
    const gap = (r: readonly MG[]) => Math.min(...r.map((g) => Math.max(0, g.box[0] - x1, x0 - g.box[2])));
    let best = scripted[0]!;
    for (const r of scripted) if (gap(r) < gap(best)) best = r;
    return [base(best), lineOf(best)];
  }
  home = own();
  if (home.length) return [base(ownBest(home)), -1];
  return [axis + AXIS * sz, -1];
}
