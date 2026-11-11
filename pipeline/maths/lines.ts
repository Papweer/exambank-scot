// A region's lines for the formula pass (docs/converter/4_formulas.md, "Lines for the formula pass"): its page lines' glyphs
// nobody else has, each construct on the line of the row it sits in, scripts left on lines of their own back on their
// bases, lines on one baseline a construct joins made one.
//   homeless(cons, rest, ctx): each construct with no row given the row of a construct set against it
//   linesOf(glyphs, cons) -> Item[][]: the lines, each in order along

import { BASELINE } from "../core/geom.ts";
import { isAlnum, isAlpha } from "../core/chars.ts";
import { median } from "../core/stats.ts";
import { APART, BIG_OPS, NEAR, PRESCRIPT, SCRIPT_SIZE, SUB, SUP, TIE } from "../text/rows.ts";
import { HOME, homeOf } from "./axis.ts";
import type { BuildCtx } from "./constructs.ts";
import { along, lvOf, pushTo, sp } from "./items.ts";
import { DISPLAY } from "./rows.ts";
import { conGlyphs, isCon, type Con, type Item, type MG } from "./tree.ts";

const FENCES = ["fence", "delim", "matrix"];   // the constructs of tall brackets
const OP_NEAR = 0.5;                // em of a big operator: the item after it starts this close
const STACKED_SUB = 0.8;            // em: a subscript under a superscript stands this far under its base's baseline at most
const SAME_BASE = 0.1;              // em: lines whose baselines lie this close are one row where a construct joins them

const RUNS_APART = 3;               // em of a script: more between two on a line and they are scripts of different bases
const TALL_TOP = 0.1;               // em: how far over a tall bracket's top a script's baseline can stand (MathType's stands under it;
                                    // Higher 2024 scheme Q1's heading's dash, 0.27 em over, is none)

/** a construct with no row beside it takes the row of a construct set against it (MathType's tall ∫ in pieces before
 *  "1/(12 − V) dV = ∫ k dt": 2019 AH scheme Q13), passes repeated while one does: a chain of them takes the row whatever
 *  order they come in (N5 Mathematics 2018 scheme Q18's "(o/h)(a/h)(o/a)", its third, met before the second had the row,
 *  set 2.4 pt under it on its own) */
export function homeless(cons: readonly Con[], rest: readonly MG[], ctx: BuildCtx): void {
  const onLine = new Map<number, MG[]>();
  for (const g of rest) if (!sp(g)) pushTo(onLine, g.line, g);
  // a row a construct homed on that a wider one took after: 2023 Higher scheme Q1's x^{5/3}, its exponent on the "10"
  // over the next bar; AH Physics 2016 scheme Q13's fraction on the powers of the denominator beside it. One standing
  // on its body's row, which it took itself, that finds no row there stays on it: a vector over letters printed on a line
  // of their own (N5 Mathematics 2025 scheme Q15's GF, a little stretched, 0.6 pt off its text: homed by its middle, half
  // an em high; Higher Mathematics 2021 Q13's QD finds its sentence's row)
  for (let homed = true, pass = 0; homed && pass < cons.length; pass++) {
    homed = false;
    for (const p of cons) {
      if (p.line >= 0 && !rest.some((g) => g.line === p.line) && !cons.some((q) => q !== p && q.line === p.line)) {
        const [y, line] = homeOf(p, [...conGlyphs(p)], rest, ctx, true);
        if (line >= 0 || !p.onBody) [p.y, p.line] = [y, line];
      }
      if (p.line >= 0) continue;
      const off = (t: Item) => Math.max(0, t.box[0] - p.box[2], p.box[0] - t.box[2]);
      // its row by its axis, as axis.ts homes it; to what stands on that line, not past a power of the construct: 2023 AH
      // scheme Q5's (3x)^{8−r}(−2/x²)^r, 3 pt off its power, 14 off its bracket
      const gap = (q: Con) => Math.min(off(q), ...(onLine.get(q.line) ?? []).map(off));
      const em = (q: Con) => Math.max(p.size, q.size);   // (the larger's: a fraction of scripts by its binomial, old AH 2014 scheme Q2)
      const by = cons.filter((q) => q !== p && q.line >= 0 && p.axis + HOME[0] * em(q) <= q.y && q.y <= p.axis + HOME[1] * em(q) && gap(q) <= (ctx.widest + 0.5) * em(q));
      if (!by.length) continue;
      let best = by[0]!;
      for (const q of by) if (gap(q) < gap(best)) best = q;
      p.y = best.y; p.line = best.line;
      homed = true;
    }
  }
}

/** the region's lines for the formula pass: its page lines' glyphs nobody else has, each construct on the line of the
 *  row it sits in (one of its own where none), each drawn character on the line whose glyphs share its baseline */
export function linesOf(glyphs: readonly MG[], cons: readonly Con[]): Item[][] {
  const byLine = new Map<number, Item[]>(), alone: Item[][] = [];
  for (const g of glyphs) if (g.line >= 0) pushTo(byLine, g.line, g);
  const place = (t: Item, line: number) => {
    if (line >= 0) { pushTo(byLine, line, t); return; }
    const near = glyphs.filter((g) => g.line >= 0 && Math.abs(g.y - t.y) <= BASELINE && Math.min(Math.abs(g.box[0] - t.box[2]), Math.abs(g.box[2] - t.box[0])) <= 3 * t.size);
    // a drawn character on a glyph's row is at its level: a slash on its "½"'s 2, a subscript's row, stacks with the 1
    if (near.length) {
      let best = near[0]!;
      for (const g of near) if (Math.abs(g.y - t.y) < Math.abs(best.y - t.y)) best = g;
      if (!isCon(t)) t.lv = best.lv;
      byLine.get(best.line)!.push(t);
      return;
    }
    const own = alone.find((l) => Math.abs(l[0]!.y - t.y) <= 0.5);
    if (own) own.push(t); else alone.push([t]);
  };
  for (const c of cons) place(c, c.line);
  // drawn characters; a space the rows dropped as lying on a letter stays out: "0 ·11", its space over the 0
  for (const g of glyphs) if (g.line < 0 && g.k < 0) place(g, -1);
  const lines = operatorsJoined(reattached([...[...byLine.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l), ...alone]));
  return bridged(lines).map((l) => l.map((t, i) => ({ t, i })).sort((a, b) => along(a.t)[0] - along(b.t)[0] || a.i - b.i).map((e) => e.t));
}

/** a big operator alone on a line (set larger and lower than its row: old AH Physics 2012 scheme Q2's "∫ dv/dt dt")
 *  joined to the line it stands against: the one whose items start nearest after it, within OP_NEAR em, on a baseline
 *  its sign's height spans */
function operatorsJoined(lines: Item[][]): Item[][] {
  const out = lines.map((l) => [...l]);
  for (const l of out) {
    // a big operator, with its limits or without: old AH 2014 scheme Q12's ∫, 2009's
    const printed = l.filter((t) => !sp(t)), op = printed[0];
    if (printed.length !== 1 || !op || !(isCon(op) ? op.node.k === "bigop" : BIG_OPS.includes(op.c))) continue;
    const em = isCon(op) && op.node.k === "bigop" ? op.node.op.size : op.size;
    let best: { line: Item[]; gap: number } | null = null;
    for (const m of out) {
      if (m === l || !m.length) continue;
      const level = m.filter((t) => lvOf(t) === 0 && !sp(t));
      if (!level.length) continue;
      const base = median(level.map((t) => t.y));
      if (!(op.box[1] <= base && base <= op.box[3])) continue;
      const after = m.filter((t) => !sp(t) && t.box[0] >= op.box[2] - 0.5);
      if (!after.length) continue;
      const gap = Math.min(...after.map((t) => t.box[0])) - op.box[2];
      if (gap <= OP_NEAR * em && (!best || gap < best.gap)) best = { line: m, gap };
    }
    if (!best) continue;
    best.line.push(...l);
    l.length = 0;
  }
  return out.filter((l) => l.length);
}

/** a line's runs of scripts far from all else on it, each a line of its own: each has its own base (AH 2025 scheme Q1's powers
 *  of brackets a formula's end parts, on the line of its step's bullet) */
function scriptRuns(l: Item[], lines: readonly Item[][]): Item[][] {
  const op = l.find((t): t is MG => !isCon(t) && BIG_OPS.includes(t.c)), others = l.filter((t) => t !== op && !sp(t));
  if (op && others.length && others.every((t) => !isCon(t) && t.box[0] >= op.box[2] - 0.5 && t.size < SCRIPT_SIZE * op.size / DISPLAY)) {
    // a sign on the baseline of the scripts of what stands against it, a line above: AH Engineering 2024 scheme Q4's
    // ΣF_V
    const first = others.reduce((a, b) => (a.box[0] < b.box[0] ? a : b));
    if (lines.some((m) => m !== l && m.some((g) => !isCon(g) && !sp(g) && g.size > first.size && along(g)[0] >= along(op)[1] - 0.5 && along(g)[0] < along(first)[0] && op.box[1] <= g.y && g.y <= op.box[3]))) return [[op], others];
  }
  const runs: Item[][] = [[]];
  let prev: Item | null = null;
  for (const t of [...l].sort((a, b) => along(a)[0] - along(b)[0])) {
    if (!sp(t) && prev && along(t)[0] - along(prev)[1] > RUNS_APART * t.size) runs.push([]);
    runs[runs.length - 1]!.push(t);
    if (!sp(t)) prev = t;
  }
  const scripts = runs.filter((r) => r.some((t) => !sp(t)) && r.every((t) => sp(t) || lvOf(t) !== 0));
  if (!scripts.length || runs.length < 2) return [[...l]];
  const rest = runs.filter((r) => !scripts.includes(r)).flat();
  return rest.length ? [rest, ...scripts] : scripts;
}

/** a line of scripts looking for a base */
interface Loose { printed: readonly Item[]; base: number; foot: number | null; size: number; ink: number; a0: number; a1: number }
interface ScriptHome { line: Item[]; level: number; up: number; gap: number }

const inkOf = (t: Item) => (isCon(t) ? 0 : t.color ?? 0);
const tallBracket = (t: Item) => isCon(t) && FENCES.includes(t.node.k);
const footOf = (t: Con) => t.ink?.[3] ?? t.box[3];

/** a tall bracket's size as a base: its line's glyphs', never more (it is tall to span lines, not set larger: the label
 *  beside a brace, at the text's size, is none of its scripts, AH Biology 2019 Q4 (b)), nor less: (dy/dx)², old AH 2013
 *  scheme Q11, its own glyphs a fraction's, small */
function sizeAsBase(m: readonly Item[], t: Item): number {
  if (!tallBracket(t)) return t.size;
  const sizes = m.filter((h) => !isCon(h) && !sp(h) && lvOf(h) === 0).map((h) => h.size);
  return sizes.length ? median(sizes) : t.size;
}

/** a line's printed items as scripts looking for a base, null if they are none. A line with small constructs is a script too:
 *  an exponent or a limit with a fraction, e^{−⅔x}, […]^{π/4}: 2023 Mechanics scheme Q14; none with words, a small line's
 *  "dy/dt and": 2025 Mechanics scheme Q6; none a big operator takes: Mechanics 2026 scheme Q17's small ∫ −1/(x − 1) dx. A raised
 *  fraction stands on its foot, its row well under its axis: 2023 Higher scheme Q1's x^{5/3}; or what stands beside it on its
 *  axis does (foot): 2023 Mechanics scheme Q14's e^{−⅔x} */
function looseScripts(printed: readonly Item[], lines: readonly (readonly Item[])[]): Loose | null {
  const worded = printed.some(isCon) && printed.filter((t) => !isCon(t) && t.role === "text" && !t.it && isAlpha(t.c)).length >= 2;
  if (!printed.length || printed.some((t) => isCon(t) && !t.small) || worded || (printed.some((t) => lvOf(t) !== 0) && printed.some((t) => lvOf(t) === 0))) return null;
  const base = median(printed.map((t) => (isCon(t) ? footOf(t) : t.y))), feet = printed.filter(isCon).map(footOf);
  const a0 = Math.min(...printed.map((t) => along(t)[0])), a1 = Math.max(...printed.map((t) => along(t)[1]));
  if (printed.some(isCon) && lines.some((m) => m.some((t) => !isCon(t) && BIG_OPS.includes(t.c) && t.box[1] <= base && base <= t.box[3] && 0 <= a0 - t.box[2] && a0 - t.box[2] <= OP_NEAR * t.size))) return null;
  return { printed, base, foot: feet.length ? Math.max(...feet) : null, size: Math.max(...printed.map((t) => t.size)), ink: Math.min(...printed.map(inkOf)), a0, a1 };
}

/** how s stands to t, of line m, as its scripts: its level and rise, null if it does not. Under a raised script of that line, a
 *  prescript stack's lower half is set deeper, ⁰₋₁e. A tall bracket's scripts stand at its top and foot: an evaluation's "0"
 *  under its "]", 2017 AH scheme Q6, never a fraction's, the small line under it, old AH Physics 2013 Q3; an exponent at its
 *  top, its baseline by the bracket's top, N5 Mathematics 2023 Q9's (90/40)³; and follow it: ⅜ before a brace down four lines,
 *  old AH 2011 scheme Q5 */
function scriptOn(s: Loose, m: readonly Item[], t: Item): { level: number; up: number } | null {
  const under = s.printed.length <= PRESCRIPT && m.some((h) => lvOf(h) > 0 && !sp(h) && Math.min(along(h)[1], s.a1) - Math.max(along(h)[0], s.a0) > 0);
  const deep = under ? STACKED_SUB : SUB[1], tall = tallBracket(t);
  const foot = tall ? Math.max(0, t.box[3] - t.y) : 0, high = tall ? t.y - t.box[1] + TALL_TOP * t.size : SUP[1] * t.size;
  let up = t.y - s.base, level = SUP[0] * t.size <= up && up <= high ? 1 : SUB[0] * t.size <= -up && -up <= deep * t.size + foot ? -1 : 0;
  if (!level && s.foot !== null && SUP[0] * t.size <= t.y - s.foot && t.y - s.foot <= high) { up = t.y - s.foot; level = 1; }
  if (!level || s.a0 > along(t)[1] + NEAR * t.size || s.a1 < along(t)[0] - NEAR * t.size || (tall && s.a1 <= along(t)[0])) return null;
  return { level, up };
}

/** the nearest base for scripts of line l: the least rise, then the least gap */
function scriptHome(l: readonly Item[], s: Loose, lines: Item[][]): ScriptHome | null {
  let best: ScriptHome | null = null;
  for (const m of lines) {
    if (m === l) continue;
    for (const t of m) {
      if (sp(t) || lvOf(t) !== 0 || inkOf(t) !== s.ink || s.size > SCRIPT_SIZE * sizeAsBase(m, t) || (!isCon(t) && !isAlnum(t.c))) continue;
      const on = scriptOn(s, m, t);
      if (!on) continue;
      const gap = Math.max(0, s.a0 - along(t)[1], along(t)[0] - s.a1), { level, up } = on;
      if (!best || Math.abs(up) < Math.abs(best.up) - TIE * t.size || (Math.abs(Math.abs(up) - Math.abs(best.up)) <= TIE * t.size && gap < best.gap)) best = { line: m, level, up, gap };
    }
  }
  return best;
}

/** scripts left on a line of their own, attached again by the script relation (text/rows.ts) to the nearest base:
 *  a smaller glyph's baseline in a base's SUP or SUB window, starting NEAR after it or ending NEAR before it. Their
 *  base a construct took (the page attached "⁻¹¹" to a fraction's numerator over it, not to the "10" it follows), or
 *  the page joined them to text on their baseline in the next column (2026 scheme Q9's "E₂ − E₁", its ₂ and ₁ on the
 *  "(ii)" label's row): a line of glyphs at level 0 is taken only while it is all at a script's size */
function reattached(lines: Item[][]): Item[][] {
  const out = lines.flatMap((l) => scriptRuns(l, lines));
  for (const l of out) {
    const s = looseScripts(l.filter((t) => !sp(t)), out), home = s && scriptHome(l, s, out);
    if (!home) continue;
    for (const t of l) if (!isCon(t)) t.lv = home.level;
    home.line.push(...l);
    l.length = 0;
  }
  return out.filter((l) => l.length);
}

/** lines on one baseline (within SAME_BASE em: MathType sets its object a little off the text's, old Higher 2012
 *  scheme Q27's "(V₂ − V₁)" 0.05 em under the "Vo = (" it continues) joined where a construct leaves no gap of APART em
 *  between them: the page cut a row where a construct's parts left it empty ("V₂ = [fraction] × V_s": its numerator
 *  and denominator on rows of their own) */
function bridged(lines: Item[][]): Item[][] {
  type L = { items: Item[]; base: number; x0: number; x1: number; size: number; con: boolean };
  const info = (items: Item[]): L => {
    const base = items.filter((t) => lvOf(t) === 0), ys = (base.length ? base : items).map((t) => t.y);
    return { items, base: median(ys), x0: Math.min(...items.map((t) => t.box[0])), x1: Math.max(...items.map((t) => t.box[2])), size: median(items.map((t) => t.size)), con: items.some(isCon) };
  };
  const brackets = (items: readonly Item[]) => items.some((t) => !sp(t)) && items.every((t) => sp(t) || (!isCon(t) && "()[]|".includes(t.c)));
  let ls = lines.filter((l) => l.length).map(info);
  for (let merged = true; merged;) {
    merged = false;
    ls.sort((a, b) => a.base - b.base || a.x0 - b.x0);
    for (let i = 0; i < ls.length && !merged; i++) for (let j = i + 1; j < ls.length && ls[j]!.base - ls[i]!.base <= Math.max(BASELINE, SAME_BASE * ls[i]!.size * 2); j++) {
      const a = ls[i]!, b = ls[j]!, gap = Math.max(b.x0 - a.x1, a.x0 - b.x1);
      // or where they run through each other: old AH 2013 scheme Q10's |(x − 1) + iy|², its brackets a point's fraction
      // off its letters
      if ((!a.con && !b.con && !(gap < 0 && (brackets(a.items) || brackets(b.items)))) || b.base - a.base > Math.max(BASELINE, SAME_BASE * Math.max(a.size, b.size)) || gap > APART * Math.max(a.size, b.size)) continue;
      ls = [...ls.filter((l) => l !== a && l !== b), info([...a.items, ...b.items])];
      merged = true;
      break;
    }
  }
  return ls.map((l) => l.items);
}
