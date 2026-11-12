// The course's patches (courses/<course>/patches.json; docs/converter/5_assembly.md, "Patches"): what a question shows,
// put right by hand where no rule can say: words a paper lost or misprinted, a misprinted label, a text's face, what
// re-setting left out of place, print a hand-set text takes over. Only a one-off goes here, never a pattern or a
// converter weakness (the user, 2026-10-23), and only where the page looks wrong. One file of every kind of hand fix
// (the user, 2026-11-12: in place of corrections.json, text_overrides.json and moves.json). Each entry names what it
// changes, then how, then why:
//   {question id: [{side: "paper" | "ms", piece, text, nth? | page, box, runs?, w?, set?, show?, move? | remove?, table?, add?, why}]}
// What it changes:
//   piece, text: the run of a text in the piece's frame spelling text (a formula run's LaTeX, or a paragraph's runs
//     together), once in it; nth: the nth of several alike, in the frame's order, from 1. A piece is a paper piece's key
//     ("stem", "a.i") or a scheme row's.
//   page, box: what prints wholly inside the box on that page of the side's document (pages from 0, page coordinates):
//     its objects, and a figure's ink.
// How (a found run: runs, w, set; a box: set, show, move, remove, table, add):
//   runs: the run (or paragraph) found replaced by these, a formula's keeping its printed box; a text left with none
//     goes. w: the text's width. The frame grows under the text (compact.js).
//   set: run properties every run of the text found, or of each text in the box, takes ({"font": "serif"}; null takes
//     one off, {"font": null} the house face).
//   show: what a slot in the box shows, or a text's letters, letter for letter (a misprinted label).
//   move: [dx, dy] pt, what is in the box moved where re-setting set it; remove: what is in the box left out before.
//   table: false, the rules in the box make no table (stage 3, structure/steps.ts' claimTables): a drawing ruled like
//     one, a pedigree's boxes, left to the figure.
//   add: true, the printed rules (level and upright lines) crossing the box drawn in it, cut to it, as line shapes of
//     the piece whose region holds the box's centre (structure/steps.ts' addRules): a rule a reading drops; "upright" or
//     "level", those only (a column's rule from a row's top rule, which the box would cut a piece of).
// A patch that finds nothing fails its question's export (stale: the paper or the reading changed); one malformed
// fails the course's.
//   patchesOf(ctx) -> Patch[]; found(p) / boxed(p); withSet(run, set) -> Run; asMove(p) -> Move; replacedFormulas(ctx) ->
//   Set<"side|piece|tex">

import path from "node:path";
import { readJsonOr } from "../core/json.ts";
import type { QuestionContext } from "../run/context.ts";
import type { Run } from "../structure/runs.ts";
import type { Move } from "./moves.ts";

export interface Patch {
  side: "paper" | "ms";
  piece?: string; text?: string; nth?: number;
  page?: number; box?: [number, number, number, number];
  runs?: Run[]; w?: number; set?: Partial<Run>; show?: string; move?: [number, number]; remove?: true; table?: false; add?: true | "upright" | "level";
  why: string;
}
export type Found = Patch & { piece: string; text: string };
export type Boxed = Patch & { page: number; box: [number, number, number, number] };

export const found = (p: Patch): p is Found => p.piece !== undefined;
export const boxed = (p: Patch): p is Boxed => p.box !== undefined;

/** the question's patches, each checked for its form: one way to say what it changes, and only what that can take */
export function patchesOf(ctx: QuestionContext): Patch[] {
  const id = ctx.spec().id, all = readJsonOr<Record<string, Patch[]>>(path.join(ctx.course.dir, "patches.json"), {})[id] ?? [];
  for (const p of all) {
    const bad = (why: string) => { throw new Error(`patches.json ${id}: ${why}: ${JSON.stringify(p)}`); };
    if (p.side !== "paper" && p.side !== "ms") bad("side is paper or ms");
    if (found(p) === boxed(p) || (found(p) && p.text === undefined) || (boxed(p) && p.page === undefined)) bad("piece and text, or page and box");
    if (found(p) && (p.show !== undefined || p.move || p.remove || p.table !== undefined || p.add !== undefined)) bad("show, move, remove, table and add take a box");
    if (p.table !== undefined && p.table !== false) bad("table is false");
    if (p.add !== undefined && p.add !== true && p.add !== "upright" && p.add !== "level") bad("add is true, upright or level");
    if (boxed(p) && (p.runs || p.w !== undefined)) bad("runs and w take a piece and text");
    if (p.move && p.remove) bad("move or remove");
    if (p.table !== undefined && p.add) bad("table or add");
    if (!p.runs && p.w === undefined && !p.set && p.show === undefined && !p.move && !p.remove && p.table === undefined && !p.add) bad("nothing to do");
    if (!p.why) bad("no why");
  }
  return all;
}

/** a run with a patch's run properties set: one set to null taken off (`"font": null`, the house face) */
export const withSet = (r: Run, set: Partial<Run>): Run =>
  Object.fromEntries(Object.entries({ ...r, ...set }).filter(([, v]) => v !== null)) as Run;

/** a box's move or removal as the ink is moved by (moves.ts) */
export const asMove = (p: Boxed): Move => ({ side: p.side, page: p.page, box: p.box, dx: p.move?.[0] ?? 0, dy: p.move?.[1] ?? 0, ...(p.remove ? { drop: true as const } : {}), why: p.why });

/** the formulas the question's patches replace, each its side, piece and LaTeX as read */
export const replacedFormulas = (ctx: QuestionContext): Set<string> =>
  new Set(patchesOf(ctx).filter((p): p is Found => found(p) && !!p.runs).map((p) => `${p.side}|${p.piece}|${p.text}`));
