// The maths check (docs/converter/4_formulas.md, "Checking formulas"): each formula of a question
// that does not compile, whose glyphs MathJax sets otherwise (maths/places.ts: structure), that is drawn WIDTH wider or
// narrower than printed, with a glyph ACROSS em off along or HEIGHT em up or down from where printed, or SIZE times
// larger or smaller; and whose ink differs from the printed (look/formula.ts). The limits are tight: a difference the
// eye sees, flagged and fixed at its root. Codes: maths-compile, maths-structure, maths-place, maths-look, maths-fine
// (only the look's tight marks: shapes and places a little off), each formula's worst; and besides, maths-malformed:
// what a reader sees broken (the user, 2026-10-25: a fraction or an integral malformed, not spacing or a size),
// MALFORMED.
//   mathsCheck(ctx) -> { failures, counts: formulas, failing, malformed }

import { isAlpha } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import { drawnInk, lookAt, printedInks } from "../look/formula.ts";
import { Furn } from "../measures/furn.ts";
import { examinerMark } from "../maths/items.ts";
import { places } from "../maths/places.ts";
import { numberShare } from "../maths/mathjax.ts";
import { formulaRuns } from "../maths/run.ts";
import { isCon, type MathNode, type Row } from "../maths/tree.ts";
import type { PageModel } from "../pdf/page.ts";
import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";
import { claimedSides, type SideFormula } from "../structure/region.ts";
import { replacedFormulas } from "../assemble/textfixes.ts";

export const WIDTH = 0.05;          // of its printed width (a formula over 2 em wide)
export const ACROSS = 0.25;         // em
export const HEIGHT = 0.1;          // em
export const SIZE = 1.15;
export const MALFORMED = { dy: 0.5 } as const;   // a formula malformed: one that does not compile, is set otherwise than
                                    // read, holds a glyph this far (em) off its printed level (a misreading: a power read as a
                                    // denominator, limits as a subscript), brackets round nothing, or a letter or digit read and
                                    // not set (the printer's loss:  arrow label); spacing, sizes and ink a
                                    // little otherwise are not (no ink measure tells a lost glyph from a limit or an arrow set
                                    // otherwise; the comparison's collisions find a part read apart that the formula runs into)
export const SCRIPT_SIZE = 0.8, SCRIPT_OFF = 0.1;   // a glyph printed at this share of its drawn size or less and this far (em)
                                    // off its line or more, drawn on its line (no script's place): printed as a script, set as
                                    // text (E step 1). Each in the empty gap of the pairs drawn on their lines in
                                    // the ten courses with size flags: off by 0.1 em or more, shares 0.58-0.75 (the misreadings)
                                    // then 0.85 up; at 0.8 or less, offsets 0.089 then 0.126 up
const LETTER_OR_DIGIT = /^[\p{L}\p{N}]$/u;   // a read glyph the printer must set (signs it may fold into a construct: 41 do)
const EMPTY = /\\left\s*(\\?[[\](){}|.]|\\[a-zA-Z]+)\s*\\right(?![a-zA-Z])/;   // (never \rightarrow: "(→ B = 68)")
const OPENS = "([", CLOSES = ")]", BRACES = "{}⎧⎨⎩⎪⎫⎬⎭";
export const OFF = { part: 0.75, along: 1.0, tall: 2.0, levels: 0.3 } as const;   // of a formula malformed, each measured on the bank (2026-10-31): a part
                                    // this far (em) from what holds it (a stack of its own a fraction printed low, Word's, stands 0.67 off); a glyph this far from
                                    // its neighbours along; drawn this many times taller or shorter; a formula set against another this far (em) from its level
const LABEL = 0.85;                 // of the larger's size: a lone glyph this large is no script of what stands against it
const NEIGHBOURS = 2;               // glyphs each side of one, whose median it stands from

/** the rows a construct holds */
function partsOf(n: MathNode): Row[] {
  switch (n.k) {
    case "row": return [n];
    case "frac": case "case": return [n.num, n.den];
    case "sqrt": return [n.body, ...(n.index ? [n.index] : [])];
    case "over": case "vec": return [n.body];
    case "fence": return [n.body, ...(n.rows ?? [])];
    case "matrix": return n.cells.flat();
    case "delim": return [];
    case "bigop": return [...(n.upper ? [n.upper] : []), ...(n.lower ? [n.lower] : [])];
    case "arrow": return [...(n.over ? [n.over] : []), ...(n.under ? [n.under] : [])];
  }
}

/** what a formula's tree says is broken, the print aside: a script with no base of its own, a prescript on no letter (old
 *  Higher 2009 scheme Q7's vector, its "0" taking the fraction over it; a formula cut before its base), and the brackets
 *  left open or closed (unpaired): the formula cut from its other end, left in the text, or a bar read as a bracket */
export function unsound(tree: Row): { noBase: boolean; unpaired: number } {
  let open = 0, noBase = false;
  const walk = (row: Row) => {
    for (const a of row.atoms) {
      const c = a.base && !isCon(a.base) ? a.base.c : null;
      if ((a.presup || a.presub) && !(c !== null && isAlpha(c.normalize("NFKC").slice(0, 1)))) noBase = true;
      if (a.base === null && (a.sup || a.sub)) noBase = true;
      if (c !== null && OPENS.includes(c)) open++;
      else if (c !== null && CLOSES.includes(c)) open--;
      if (a.base && isCon(a.base)) {
        const n = a.base.node;
        if (n.k === "delim" && "()[]".includes(n.d.char)) open += n.open ? 1 : -1;
        if (n.k === "fence" && !!n.open !== !!n.close) open += n.open ? 1 : -1;
        partsOf(n).forEach(walk);
      }
      for (const r of [a.sup, a.sub, a.presup, a.presub]) if (r) walk(r);
    }
  };
  walk(tree);
  return { noBase, unpaired: Math.abs(open) };
}

/** a formula that is one tall bracket, its ink beside others' (a brace down three lines of working): no box of a formula */
const loneBracket = (tree: Row) => tree.atoms.length === 1 && !!tree.atoms[0]!.base && isCon(tree.atoms[0]!.base) && tree.atoms[0]!.base.node.k === "delim";

/** a glyph printed inside a formula's ink that it does not hold (what should be in it: a prime, a "…" between brackets) */
function strays(f: SideFormula, pg: PageModel, unseen: Uint8Array): string[] {
  const own = new Set(f.glyphs.map((g) => g.k)), g = pg.glyphs, em = 0.1 * f.size, out: string[] = [];
  const body = f.glyphs.filter((m) => !BRACES.includes(m.c));   // (a brace down several lines holds them, in its formula or not)
  if (!body.length) return out;
  const before = (k: number) => body.some((m) => m.ink[0] >= g.ink[4 * k + 2]! - em && m.ink[1] < g.ink[4 * k + 3]! && g.ink[4 * k + 1]! < m.ink[3]);   // (past the end of a shorter part, on its line: a mark beside a
                                                      //  denominator, old AH Physics 2007 scheme Q3's (½), is beside it, not inside)
  const x0 = Math.min(...body.map((m) => m.ink[0])), y0 = Math.min(...body.map((m) => m.ink[1])), x1 = Math.max(...body.map((m) => m.ink[2])), y1 = Math.max(...body.map((m) => m.ink[3]));
  for (let k = 0; k < g.n; k++) {
    if (own.has(k) || g.dir[k] || !g.c[k]!.trim() || unseen[k] === Furn.HIDDEN || examinerMark(g.c[k]!, g.color[k])) continue;
    const cx = (g.ink[4 * k]! + g.ink[4 * k + 2]!) / 2, cy = (g.ink[4 * k + 1]! + g.ink[4 * k + 3]!) / 2;
    if (cx > x0 + em && cx < x1 - em && cy > y0 + em && cy < y1 - em && before(k)) out.push(g.c[k]!);
  }
  return out;
}

/** formulas set against one another, on rows of their own: one read apart (2018 Mechanics scheme Q2's ∫ homed on its step's
 *  number, its fractions on theirs) */
function apart(fs: readonly SideFormula[]): Map<SideFormula, SideFormula> {
  const body = (f: SideFormula) => f.glyphs.filter((m) => !BRACES.includes(m.c));   // (a brace down several lines stands beside them all: the lines are each a formula, AH Statistics 2023 scheme Q2's)
  const out = new Map<SideFormula, SideFormula>(), ink = (f: SideFormula): Box => { const g = body(f); return [Math.min(...g.map((m) => m.ink[0])), Math.min(...g.map((m) => m.ink[1])), Math.max(...g.map((m) => m.ink[2])), Math.max(...g.map((m) => m.ink[3]))]; };
  const on = fs.filter((f) => body(f).length && !loneBracket(f.tree)).map((f) => ({ f, b: ink(f) })).sort((a, b) => a.f.page - b.f.page || a.b[0] - b.b[0]);
  for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length && on[j]!.f.page === on[i]!.f.page; j++) {
    const a = on[i]!, c = on[j]!, gap = c.b[0] - a.b[2], over = Math.min(a.b[3], c.b[3]) - Math.max(a.b[1], c.b[1]), low = Math.min(a.b[3] - a.b[1], c.b[3] - c.b[1]);
    if (gap > 0.4 * Math.max(a.f.size, c.f.size)) break;
    const label = (f: SideFormula) => f.glyphs.length === 1 && f.size >= LABEL * Math.max(a.f.size, c.f.size);   // (a letter at full size beside a construct: a graph's axis by a label, Higher 2015 Q12's x)
    if (over >= 0.5 * low && Math.abs(a.f.baseline - c.f.baseline) >= OFF.levels * Math.max(a.f.size, c.f.size) && !label(a.f) && !label(c.f)) out.set(c.f, a.f);
  }
  return out;
}

export function mathsCheck(ctx: QuestionContext): { failures: StageFailure[]; counts: Record<string, number> } {
  const failures: StageFailure[] = [], counts: Record<string, number> = { formulas: 0, failing: 0 };
  if (ctx.course.config.formulas === false) return { failures, counts };
  const replaced = replacedFormulas(ctx);           // (one a hand fix replaced: drawn as the fix sets it)
  for (const s of claimedSides(ctx)) {
    const side = s.side;
    const runs = formulaRuns(ctx, s).filter((r) => !replaced.has(`${side === "ms" ? "ms." : ""}${s.pieces[r.f.piece]?.key}|${r.f.tex}`)), typeset = runs.filter((r) => r.typeset.ok);   // (their printed inks made together:
    const inks = printedInks(ctx, s.doc, typeset.map(({ f }) => ({ ...f, glyphs: f.glyphs.filter((g) => g.k >= 0).map((g) => g.k) })));   //  a page run once)
    const printed = new Map(typeset.map((r, i) => [r, inks[i]!]));
    const against = apart(runs.map((r) => r.f));
    for (const r of runs) {
      const f = r.f, why: string[] = [], at = `p${f.page} [${f.box.map((v) => v.toFixed(0)).join(",")}]`;
      let code = "";                                  // (its worst reason's: maths-compile, -structure, -place, -look)
      const fail = (c: string, w: string) => { if (!code) code = c; why.push(w); };
      const report = (c: string, measure: string, say = "") => failures.push({ code: c, side, piece: s.pieces[f.piece]?.key, text: f.tex, place: at, measure, message: `${at} ${say}${measure}` });
      const bad: string[] = [];                       // (a malformation: what a reader sees broken, not a place a little off)
      counts.formulas!++;
      if (EMPTY.test(f.tex)) bad.push("brackets round nothing");   // (what they held read as text beside them)
      const { noBase, unpaired } = unsound(f.tree);
      if (noBase) bad.push("a script with no base");
      if (unpaired > 1) bad.push(`${unpaired} brackets unpaired`);
      else if (unpaired) report("maths-split", "a bracket with no partner: the rest of it read as text");
      const stray = strays(f, ctx.page(s.doc, f.page), ctx.measures(s.doc).furniture[f.page]!.glyph);
      if (stray.length) bad.push(`"${stray.join("")}" printed inside it`);
      if (against.has(f)) bad.push(`read apart from "${against.get(f)!.tex.slice(0, 40)}"`);
      const set = new Set(f.expect.map((e) => e.k)), unset = f.glyphs.filter((g) => LETTER_OR_DIGIT.test(g.c) && !set.has(g.k));
      if (unset.length) bad.push(`"${unset.map((g) => g.c).join("")}" printed but not set`);   // (the printer dropped what the reader
                                                    //  held: both sides' places come from it, so nothing else sees it)
      if (!r.typeset.ok) { fail("maths-compile", `does not compile: ${r.typeset.error}`); bad.push("does not compile"); }
      else {
        const pl = places(f.expect, r.typeset, f.size, r.own.num ?? numberShare(r.style));
        if (!pl.same) { fail("maths-structure", `set otherwise: ${pl.differs.map((d) => `${d.place || "base"} "${d.printed}" drawn "${d.drawn}"`).join("; ")}`); bad.push("set otherwise than read"); }
        else {
          const em = f.size, worst = <T>(xs: T[], k: (t: T) => number) => xs.reduce<T | null>((a, b) => (a === null || k(b) > k(a) ? b : a), null);
          if (pl.width[0] > 2 * em && Math.abs(pl.width[1] / pl.width[0] - 1) > WIDTH) fail("maths-place", `drawn ${(pl.width[1] / pl.width[0]).toFixed(2)} times as wide`);
          const dx = worst(pl.pairs, (p) => Math.abs(p.dx));
          if (dx && Math.abs(dx.dx) > ACROSS * em) fail("maths-place", `"${dx.c}" ${(dx.dx / em).toFixed(2)} em along from where printed`);
          const dy = worst(pl.pairs.filter((p) => p.dy !== null), (p) => Math.abs(p.dy!));
          if (dy && Math.abs(dy.dy!) > HEIGHT * em) fail("maths-place", `"${dy.c}" ${(dy.dy! / em).toFixed(2)} em up or down from where printed`);
          if (dy && Math.abs(dy.dy!) >= MALFORMED.dy * em) bad.push(`"${dy.c}" ${(Math.abs(dy.dy!) / em).toFixed(2)} em off its level`);
          const shifts = new Map(pl.shifts.map((p) => [p.place, p.dy])), holder = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf("/")));   // (against what holds it: its
          const part = worst(pl.shifts.filter((p) => p.place && !p.place.endsWith("rad") && shifts.has(holder(p.place))).map((p) => ({ place: p.place, dy: p.dy - shifts.get(holder(p.place))! })), (p) => Math.abs(p.dy));   //  formula's baseline may be its line's)
          if (part && Math.abs(part.dy) >= OFF.part * em) bad.push(`part ${part.place} ${(Math.abs(part.dy) / em).toFixed(2)} em off`);
          const by = pl.pairs.filter((p) => p.c !== "→").sort((a, b) => a.px - b.px), jump = worst(by.map((p, k) => ({ p, d: p.dx - median(by.slice(Math.max(0, k - NEIGHBOURS), k + NEIGHBOURS + 1).map((q) => q.dx)) })), (j) => Math.abs(j.d));
          if (jump && Math.abs(jump.d) >= OFF.along * em) bad.push(`"${jump.p.c}" ${(Math.abs(jump.d) / em).toFixed(2)} em from its neighbours`);
          const script = pl.pairs.find((p) => p.size !== null && p.dy !== null && p.size <= SCRIPT_SIZE && Math.abs(p.dy) >= SCRIPT_OFF * em && !/(^|\/)(sup|sub)$/.test(p.place));
          if (script) bad.push(`"${script.c}" printed as a script (${script.size!.toFixed(2)} of its drawn size, ${(script.dy! / em).toFixed(2)} em off its line), set on its line`);
          const sz = worst(pl.pairs.filter((p) => p.size !== null), (p) => Math.max(p.size!, 1 / p.size!));
          if (sz && Math.max(sz.size!, 1 / sz.size!) > SIZE) fail("maths-place", `"${sz.c}" printed ${sz.size!.toFixed(2)} times its drawn size`);
        }
        const look = lookAt(printed.get(r)!, drawnInk(r.typeset, f.size, r.sy), f.size);
        if (!look.ok) fail(look.fine ? "maths-fine" : "maths-look", `looks otherwise: ${look.why}`);
        if (look.tall && Math.max(look.tall, 1 / look.tall) >= OFF.tall) bad.push(`drawn ${look.tall.toFixed(2)} times as tall`);
      }
      if (bad.length) {
        counts.malformed = (counts.malformed ?? 0) + 1;
        report("maths-malformed", bad.join("; "), "malformed: ");
      }
      if (!why.length) continue;
      counts.failing!++;
      report(code, why.join("; "));
    }
  }
  return { failures, counts };
}
