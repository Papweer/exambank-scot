// The maths check (stage3-formulas 5.12; checks.py's maths): each formula of a question that does not compile, whose
// glyphs MathJax sets otherwise (maths/places.ts: structure), that is drawn WIDTH wider or narrower than printed, with
// a glyph ACROSS em off along or HEIGHT em up or down from where printed, or SIZE times larger or smaller; and whose
// ink differs from the printed (look/formula.ts). The limits are tight: a difference the eye sees, flagged and fixed at
// its root. Codes: maths-compile, maths-structure, maths-place, maths-look, maths-fine (only the look's tight marks:
// shapes and places a little off), each formula's worst.
//   mathsCheck(ctx) -> { failures, counts: formulas, failing }

import { drawnInk, lookAt, printedInk } from "../look/formula.ts";
import { places } from "../maths/places.ts";
import { formulaRuns } from "../maths/run.ts";
import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";
import { claimSide } from "../structure/region.ts";

export const WIDTH = 0.05;          // of its printed width (a formula over 2 em wide)
export const ACROSS = 0.25;         // em
export const HEIGHT = 0.1;          // em
export const SIZE = 1.15;

export function mathsCheck(ctx: QuestionContext): { failures: StageFailure[]; counts: Record<string, number> } {
  const failures: StageFailure[] = [], counts: Record<string, number> = { formulas: 0, failing: 0 };
  if (ctx.course.config.formulas === false) return { failures, counts };
  for (const side of ["paper", "ms"] as const) {
    if (side === "ms" && !ctx.spec().msPieces.length && !ctx.spec().head) continue;
    const s = ctx.node(`side:${side}`, () => claimSide(ctx, side));
    for (const r of formulaRuns(ctx, s)) {
      const f = r.f, why: string[] = [], at = `p${f.page} [${f.box.map((v) => v.toFixed(0)).join(",")}]`;
      let code = "";                                  // (its worst reason's: maths-compile, -structure, -place, -look)
      const fail = (c: string, w: string) => { if (!code) code = c; why.push(w); };
      counts.formulas!++;
      if (!r.typeset.ok) fail("maths-compile", `does not compile: ${r.typeset.error}`);
      else {
        const pl = places(f.expect, r.typeset, f.size, r.own.num ?? r.style.number ?? 11 / 12);
        if (!pl.same) fail("maths-structure", `set otherwise: ${pl.differs.map((d) => `${d.place || "base"} "${d.printed}" drawn "${d.drawn}"`).join("; ")}`);
        else {
          const em = f.size, worst = <T>(xs: T[], k: (t: T) => number) => xs.reduce<T | null>((a, b) => (a === null || k(b) > k(a) ? b : a), null);
          if (pl.width[0] > 2 * em && Math.abs(pl.width[1] / pl.width[0] - 1) > WIDTH) fail("maths-place", `drawn ${(pl.width[1] / pl.width[0]).toFixed(2)} times as wide`);
          const dx = worst(pl.pairs, (p) => Math.abs(p.dx));
          if (dx && Math.abs(dx.dx) > ACROSS * em) fail("maths-place", `"${dx.c}" ${(dx.dx / em).toFixed(2)} em along from where printed`);
          const dy = worst(pl.pairs.filter((p) => p.dy !== null), (p) => Math.abs(p.dy!));
          if (dy && Math.abs(dy.dy!) > HEIGHT * em) fail("maths-place", `"${dy.c}" ${(dy.dy! / em).toFixed(2)} em up or down from where printed`);
          const sz = worst(pl.pairs.filter((p) => p.size !== null), (p) => Math.max(p.size!, 1 / p.size!));
          if (sz && Math.max(sz.size!, 1 / sz.size!) > SIZE) fail("maths-place", `"${sz.c}" printed ${sz.size!.toFixed(2)} times its drawn size`);
        }
        const look = lookAt(printedInk(ctx, s.doc, f.page, f.glyphs.filter((g) => g.k >= 0).map((g) => g.k), f.drawings, f.box, f.baseline, f.size), drawnInk(r.typeset, f.size, r.sy), f.size);
        if (!look.ok) fail(look.fine ? "maths-fine" : "maths-look", `looks otherwise: ${look.why}`);
      }
      if (!why.length) continue;
      counts.failing!++;
      failures.push({ code, side, piece: s.pieces[f.piece]?.key, text: f.tex, message: `${at} ${why.join("; ")}` });
    }
  }
  return { failures, counts };
}
