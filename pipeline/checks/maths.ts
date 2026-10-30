// The maths check (docs/converter/4_formulas.md, "Checking formulas"): each formula of a question
// that does not compile, whose glyphs MathJax sets otherwise (maths/places.ts: structure), that is drawn WIDTH wider or
// narrower than printed, with a glyph ACROSS em off along or HEIGHT em up or down from where printed, or SIZE times
// larger or smaller; and whose ink differs from the printed (look/formula.ts). The limits are tight: a difference the
// eye sees, flagged and fixed at its root. Codes: maths-compile, maths-structure, maths-place, maths-look, maths-fine
// (only the look's tight marks: shapes and places a little off), each formula's worst; and besides, maths-malformed:
// what a reader sees broken (the user, 2026-10-25: a fraction or an integral malformed, not spacing or a size),
// MALFORMED.
//   mathsCheck(ctx) -> { failures, counts: formulas, failing, malformed }

import { drawnInk, lookAt, printedInks } from "../look/formula.ts";
import { places } from "../maths/places.ts";
import { numberShare } from "../maths/mathjax.ts";
import { formulaRuns } from "../maths/run.ts";
import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";
import { claimedSides } from "../structure/region.ts";

export const WIDTH = 0.05;          // of its printed width (a formula over 2 em wide)
export const ACROSS = 0.25;         // em
export const HEIGHT = 0.1;          // em
export const SIZE = 1.15;
export const MALFORMED = { dy: 0.5 } as const;   // a formula malformed: one that does not compile, is set otherwise than
                                    // read, holds a glyph this far (em) off its printed level (a misreading: a power read as a
                                    // denominator, limits as a subscript) or brackets round nothing; spacing, sizes and ink a
                                    // little otherwise are not (no ink measure tells a lost glyph from a limit or an arrow set
                                    // otherwise; the comparison's collisions find a part read apart that the formula runs into)
const EMPTY = /\\left\s*(\\?[[\](){}|.]|\\[a-zA-Z]+)\s*\\right(?![a-zA-Z])/;   // (never \rightarrow: "(→ B = 68)")

export function mathsCheck(ctx: QuestionContext): { failures: StageFailure[]; counts: Record<string, number> } {
  const failures: StageFailure[] = [], counts: Record<string, number> = { formulas: 0, failing: 0 };
  if (ctx.course.config.formulas === false) return { failures, counts };
  for (const s of claimedSides(ctx)) {
    const side = s.side;
    const runs = formulaRuns(ctx, s), typeset = runs.filter((r) => r.typeset.ok);   // (their printed inks made together:
    const inks = printedInks(ctx, s.doc, typeset.map(({ f }) => ({ ...f, glyphs: f.glyphs.filter((g) => g.k >= 0).map((g) => g.k) })));   //  a page run once)
    const printed = new Map(typeset.map((r, i) => [r, inks[i]!]));
    for (const r of runs) {
      const f = r.f, why: string[] = [], at = `p${f.page} [${f.box.map((v) => v.toFixed(0)).join(",")}]`;
      let code = "";                                  // (its worst reason's: maths-compile, -structure, -place, -look)
      const fail = (c: string, w: string) => { if (!code) code = c; why.push(w); };
      const bad: string[] = [];                       // (a malformation: what a reader sees broken, not a place a little off)
      counts.formulas!++;
      if (EMPTY.test(f.tex)) bad.push("brackets round nothing");   // (what they held read as text beside them)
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
          const sz = worst(pl.pairs.filter((p) => p.size !== null), (p) => Math.max(p.size!, 1 / p.size!));
          if (sz && Math.max(sz.size!, 1 / sz.size!) > SIZE) fail("maths-place", `"${sz.c}" printed ${sz.size!.toFixed(2)} times its drawn size`);
        }
        const look = lookAt(printed.get(r)!, drawnInk(r.typeset, f.size, r.sy), f.size);
        if (!look.ok) fail(look.fine ? "maths-fine" : "maths-look", `looks otherwise: ${look.why}`);
      }
      if (bad.length) {
        counts.malformed = (counts.malformed ?? 0) + 1;
        failures.push({ code: "maths-malformed", side, piece: s.pieces[f.piece]?.key, text: f.tex, message: `${at} malformed: ${bad.join("; ")}` });
      }
      if (!why.length) continue;
      counts.failing!++;
      failures.push({ code, side, piece: s.pieces[f.piece]?.key, text: f.tex, message: `${at} ${why.join("; ")}` });
    }
  }
  return { failures, counts };
}
