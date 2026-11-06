// The course's text_overrides.json (docs/converter/5_assembly.md, "Corrections and text overrides"): words a printed
// paper lost or misprinted, put right by hand. question.ts's applyOverrides puts them in; the maths check leaves out a
// formula one replaced (checks/maths.ts): what is drawn there is the hand fix's, not the reading's.
//   textFixes(ctx) -> TextFix[]: the question's; replacedFormulas(ctx) -> Set<"piece|tex">

import path from "node:path";
import { readJsonOr } from "../core/json.ts";
import type { QuestionContext } from "../run/context.ts";
import type { Run } from "../structure/runs.ts";

export interface TextFix { piece: string; after?: string; was?: string; nth?: number; runs: Run[]; w?: number }

export function textFixes(ctx: QuestionContext): TextFix[] {
  return readJsonOr<Record<string, TextFix[]>>(path.join(ctx.course.dir, "text_overrides.json"), {})[ctx.spec().id] ?? [];
}

/** the formulas the question's fixes replace, each its piece ("stem", "a.i", "ms.<key>") and its LaTeX as read */
export const replacedFormulas = (ctx: QuestionContext): Set<string> =>
  new Set(textFixes(ctx).flatMap((x) => (x.was !== undefined ? [`${x.piece}|${x.was}`] : [])));
