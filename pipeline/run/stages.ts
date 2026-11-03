// The per-question stages (docs/converter/run_and_tools.md, "The question context"): each a function of the question's
// context giving its report, so a stage list picks what runs and the context makes what they need once. A stage's error
// becomes its failure, naming the node it came from; the others still run.
//   STAGES: name -> stage; STAGE_ORDER: the order they run in; runStages(ctx, names) -> Report[]
// The stages: "spec" (the question's index entry read and every region on a page of its document); "claims" (each
// side's structure: counts of its members, furniture, what lies outside, slots, conflicts and items of a piece no
// step claimed, lost: the coverage check's; docs/converter/6_checks.md, "coverage"); "export" (the question and its
// work file, assemble/question.ts, written under the course's pipeline/export/; a correction matching nothing fails
// it); the checks "coverage", "layout", "spacing", "structure" and "reset" (pipeline/checks/;
// docs/converter/6_checks.md, "The checks"), and "maths" (each formula against its print:
// docs/converter/4_formulas.md, "Checking formulas").

import crypto from "node:crypto";
import { Code, PipelineError } from "../core/errors.ts";
import { isSpace } from "../core/chars.ts";
import { ItemKind, Why } from "../structure/claims.ts";
import { claimedSides } from "../structure/region.ts";
import { assembleQuestion } from "../assemble/question.ts";
import { canonical } from "../core/json.ts";
import type { QuestionContext } from "./context.ts";
import { coverage, foreignMaterial, overprinted } from "../checks/coverage.ts";
import { layoutCheck } from "../checks/layout.ts";
import { structureCheck } from "../checks/structure.ts";
import { resetCheck } from "../checks/reset.ts";
import { spacingCheck } from "../checks/spacing.ts";
import { mathsCheck } from "../checks/maths.ts";
import type { Frames } from "../assemble/exported.ts";
import type { Failure } from "./worker.ts";

export interface StageFailure extends Failure { side?: string; piece?: string; ids?: string[]; text?: string; box?: number[]; entry?: unknown;
  printed?: { page: number; box: number[] }; place?: string; measure?: string }   // (text: a line's; box: in the frame; entry: what a
                                    // correction of it would pin, the spacing check's; printed: where on its printed page, its frame's
                                    // place unknown to the check; place, measure: a formula's page and box, and what was found of it)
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
  claims(ctx) {
    const counts: Record<string, number> = {};
    for (const s of claimedSides(ctx)) {
      const side = s.side, d = ctx.doc(s.doc);
      let members = 0, furniture = 0, outside = 0, lost = 0;
      for (const [page, m] of s.members) {
        const g = d.page(page).glyphs;
        for (const [kind, of] of [[ItemKind.GLYPH, m.glyph], [ItemKind.DRAWING, m.drawing], [ItemKind.PICTURE, m.picture]] as const) {
          for (let i = 0; i < of.length; i++) {
            if (kind === ItemKind.GLYPH && isSpace(g.c[i]!)) continue;
            const why = s.claims.why(kind, page, i);
            if (why === Why.FURNITURE) furniture++;
            else if (why === Why.OUTSIDE) outside++;
            else if (of[i]! >= 0) { members++; if (s.claims.owner(kind, page, i) === -1) lost++; }
          }
        }
      }
      Object.assign(counts, { [`${side}.members`]: members, [`${side}.furniture`]: furniture, [`${side}.outside`]: outside,
        [`${side}.slots`]: s.slots.length, [`${side}.conflicts`]: s.claims.conflicts.length, [`${side}.lost`]: lost });
    }
    return { failures: [], counts };
  },
  export(ctx) {
    const { question, work } = ctx.node("question", () => assembleQuestion(ctx));
    const text = canonical(question) + "\n", hash = crypto.createHash("sha256").update(text);
    for (const f of ctx.files) if (f.bytes) hash.update(crypto.createHash("sha256").update(f.bytes).digest());   // (its figure files)
    ctx.digest = hash.digest("hex").slice(0, 16);
    ctx.files.push({ path: `q/${ctx.id}.json`, text }, { path: `q/${ctx.id}.work.json`, text: canonical(work, { indent: 1 }) + "\n" });
    const count = (f: Frames = {}) => Object.values(f).reduce((n, x) => n + (x.objects?.length ?? 0), 0);
    const failures = [...(work.corrections?.stale ?? []).map((t) => ({ code: "correction", side: t.side, message: `a correction matches nothing (stale): ${t.what}` })),   // (corrections.json)
      ...(work.figures ?? []).map((f) => ({ code: "figure", side: f.side, message: `${f.file} ${f.faults.join("; ")}` }))];   // (a figure a browser draws wrong)
    return { failures, counts: { bytes: text.length, pieces: Object.keys(question.pieces).length, objects: count(question.pieces) + count(question.ms) } };
  },
  coverage(ctx) {                                   // (and, on the export, another question's material in its words, letters printed
    const r = coverage(ctx), { question, work } = ctx.node("question", () => assembleQuestion(ctx));   //  one over another: review
    return { ...r, failures: [...r.failures, ...foreignMaterial(question), ...overprinted(question, work)] };   // reasons a verdict
  },                                                //  clears, never the export's own, which export-site's gate refuses)
  layout: layoutCheck, spacing: spacingCheck, structure: structureCheck, reset: resetCheck, maths: mathsCheck,
};
export const STAGE_ORDER: readonly string[] = ["spec", "claims", "export", "coverage", "layout", "spacing", "structure", "reset", "maths"];

export function runStages(ctx: QuestionContext, names: readonly string[]): Report[] {
  return names.map((stage) => {
    const run = STAGES[stage];
    if (!run) throw new PipelineError(Code.BAD_INPUT, `no stage ${stage}`);
    ctx.failedAt = null;
    try {
      const { failures, counts } = ctx.time(`stage:${stage}`, () => run(ctx));   // (its own time: its children's apart)
      return { stage, ok: failures.length === 0, failures, counts };
    } catch (e) {
      const code = e instanceof PipelineError ? e.code : Code.THROWN;
      return { stage, ok: false, counts: {}, failures: [{ code, message: e instanceof Error ? e.message : String(e), ...(ctx.failedAt ? { at: ctx.failedAt } : {}) }] };
    }
  });
}
