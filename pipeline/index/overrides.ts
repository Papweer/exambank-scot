// The index's overrides (stage1-index 4.2): courses/<course>/index_overrides.json, what reading the pages cannot
// settle, each with its why.
//   {paper: {"part_q": [override, …]}}, an override one of
//     {kind: "label", side: "paper" | "scheme", page, at: [y, x], label: "a" | "ii" | "a.ii" | "A", as?, why}
//       a label at a place, snapped to the words printed there (4 pt across, 8 to the left, 14 to the right); a label
//       whose letter and roman are both given ("b.i") is two labels at one place; as: "letter" for a ninth part's "i"
//     {kind: "marks", part: "a" | "q", marks: number | null, why}: a part's marks, or null for a part marked with another
//     {kind: "question", page, at: [y, x], why}: a question's number at a place
//   indexOverrides(course) -> IndexOverrides (a missing why is an error); useOverrides(course, ov): replaced, a trial's
//   labelsAt(ov, paper, key, side) -> the label injections for readParts; marksFixes(ov) -> the facts' fixes;
//   questionsAt(ov, paper) -> the question numbers placed by hand

import path from "node:path";
import type { Course } from "../core/course.ts";
import { Code, PipelineError } from "../core/errors.ts";
import { readJsonOr } from "../core/json.ts";
import type { Fixes } from "./facts.ts";

export type Override =
  | { kind: "label"; side: "paper" | "scheme"; page: number; at: [number, number]; label: string; as?: "letter" | "roman"; why: string }
  | { kind: "marks"; part: string; marks: number | null; why: string }
  | { kind: "question"; page: number; at: [number, number]; why: string };
export type IndexOverrides = Record<string, Record<string, Override[]>>;
export type Inject = [number, number, number, string | null, string | null];   // page, y, x, letter, roman

const ROMAN = /^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x)$/;
const memo = new Map<string, IndexOverrides>();

export function indexOverrides(course: Course): IndexOverrides {
  let ov = memo.get(course.id);
  if (ov) return ov;
  ov = readJsonOr<IndexOverrides>(path.join(course.dir, "index_overrides.json"), {});
  for (const [paper, qs] of Object.entries(ov)) {
    for (const [q, list] of Object.entries(qs)) {
      for (const o of list) {
        if (!o.why || !o.why.trim()) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: ${paper} ${q}: an override without its why`);
        if (!["label", "marks", "question"].includes(o.kind)) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: ${paper} ${q}: no kind ${(o as { kind: string }).kind}`);
      }
    }
  }
  memo.set(course.id, ov);
  return ov;
}

/** the course's overrides replaced, for this process (the migration's trial without an entry) */
export function useOverrides(course: Course, ov: IndexOverrides): void {
  memo.set(course.id, ov);
}

/** a label's letter and roman: "a" -> [a, null], "ii" -> [null, ii], "a.ii" -> [a, ii], "A" (an item) -> [null, A] */
function parts(label: string, as?: "letter" | "roman"): [string | null, string | null] {
  if (as) return as === "letter" ? [label, null] : [null, label];
  const [a, b] = label.split(".") as [string, string | undefined];
  if (b !== undefined) return [a, b];
  return /^[a-h]$/.test(a) ? [a, null] : ROMAN.test(a) || /^[A-D]$/.test(a) ? [null, a] : [a, null];
}

export function labelsAt(ov: IndexOverrides, paper: string, key: string, side: "paper" | "scheme"): Inject[] {
  return (ov[paper]?.[key] ?? []).flatMap((o) => (o.kind === "label" && o.side === side ? [[o.page, o.at[0], o.at[1], ...parts(o.label, o.as)] as Inject] : []));
}

export function marksFixes(ov: IndexOverrides): Fixes {
  const out: Fixes = {};
  for (const [paper, qs] of Object.entries(ov)) {
    for (const [q, list] of Object.entries(qs)) {
      for (const o of list) if (o.kind === "marks") ((out[`${paper}_paper`] ??= {})[q] ??= {})[o.part] = o.marks;
    }
  }
  return out;
}

export function questionsAt(ov: IndexOverrides, paper: string): [number, number, number, number][] {
  return Object.entries(ov[paper] ?? {}).flatMap(([key, list]) => list.flatMap((o) => (o.kind === "question" ? [[Number(key.split("_")[1]), o.page, o.at[1], o.at[0]] as [number, number, number, number]] : [])));
}
