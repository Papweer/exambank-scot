// A patch that finds nothing fails its question's export, as the paper or the reading has changed; one malformed fails
// the course's.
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

export const asMove = (p: Boxed): Move => ({ side: p.side, page: p.page, box: p.box, dx: p.move?.[0] ?? 0, dy: p.move?.[1] ?? 0, ...(p.remove ? { drop: true as const } : {}), why: p.why });

export const replacedFormulas = (ctx: QuestionContext): Set<string> =>
  new Set(patchesOf(ctx).filter((p): p is Found => found(p) && !!p.runs).map((p) => `${p.side}|${p.piece}|${p.text}`));
