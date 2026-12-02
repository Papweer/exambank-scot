import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";
import { assembleQuestion } from "../assemble/question.ts";

export function resetCheck(ctx: QuestionContext): { failures: StageFailure[]; counts: Record<string, number> } {
  const { work } = ctx.node("question", () => assembleQuestion(ctx)), failures: StageFailure[] = [];
  const counts = { rebroken: 0, scaled: 0, track: 0, shrunk: 0 };
  for (const [side, r] of Object.entries(work.reset ?? {})) {
    for (const id of r.overflow) failures.push({ code: "overflow", side, ids: [id], message: `${id} runs past its room` });
    for (const id of r.squeezed) failures.push({ code: "squeezed", side, ids: [id], message: `${id}'s justified lines are set over each other` });
    for (const o of r.overlaps) failures.push({ code: "overlap", side, piece: o.piece, ids: o.ids, box: o.at, message: `${o.what[0]} and ${o.what[1]} overlap after re-setting (${o.deeper} pt into each other)` });
    counts.rebroken += r.rebroken.length; counts.scaled += r.scaled.length; counts.track += r.track.length; counts.shrunk += r.shrunk.length;
  }
  return { failures, counts };
}
