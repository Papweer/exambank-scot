// The per-question stages (run-and-tools 5.5): each a function of the question's context giving its report, so a stage
// list picks what runs and the context makes what they need once. A stage's error becomes its failure, naming the
// node it came from; the others still run.
//   STAGES: name -> stage; STAGE_ORDER: the order they run in; runStages(ctx, names) -> Report[]
// The stages so far: "spec" (the question's index entry read and every region on a page of its document). The
// structure, assembly and checks add theirs (stage2-structure.md, stage2-assembly.md, stage2-output.md).

import { Code, PipelineError } from "../core/errors.ts";
import type { QuestionContext } from "./context.ts";
import type { Failure } from "./worker.ts";

export interface StageFailure extends Failure { side?: string; piece?: string; ids?: string[] }
export interface Report { stage: string; ok: boolean; failures: StageFailure[]; counts: Record<string, number> }
type Stage = (ctx: QuestionContext) => { failures: StageFailure[]; counts: Record<string, number> };

export const STAGES: Readonly<Record<string, Stage>> = {
  spec(ctx) {
    const spec = ctx.spec(), failures: StageFailure[] = [];
    let regions = 0;
    for (const [side, pieces] of [["paper", spec.pieces], ["ms", spec.msPieces]] as const) {
      for (const p of pieces) for (const r of p.regions) {
        regions++;
        const doc = ctx.doc(r.doc);
        if (r.page < 0 || r.page >= doc.pages) failures.push({ code: Code.BAD_INPUT, side, piece: p.key, message: `a region on page ${r.page} of ${r.doc}, which has ${doc.pages}` });
      }
    }
    return { failures, counts: { pieces: spec.pieces.length, msPieces: spec.msPieces.length, regions } };
  },
};
export const STAGE_ORDER: readonly string[] = ["spec"];

export function runStages(ctx: QuestionContext, names: readonly string[]): Report[] {
  return names.map((stage) => {
    const run = STAGES[stage];
    if (!run) throw new PipelineError(Code.BAD_INPUT, `no stage ${stage}`);
    ctx.failedAt = null;
    try {
      const { failures, counts } = run(ctx);
      return { stage, ok: failures.length === 0, failures, counts };
    } catch (e) {
      const code = e instanceof PipelineError ? e.code : Code.THROWN;
      return { stage, ok: false, counts: {}, failures: [{ code, message: e instanceof Error ? e.message : String(e), ...(ctx.failedAt ? { at: ctx.failedAt } : {}) }] };
    }
  });
}
