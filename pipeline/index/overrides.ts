// The index's overrides (docs/converter/2_index.md, "Overrides"): courses/<course>/index_overrides.json, what reading
// the pages cannot settle, each with its why.
//   {paper: {"part_q": [override, …]}}, an override one of
//     {kind: "label", side: "paper" | "scheme", page, at: [y, x], label: "a" | "ii" | "a.ii" | "A" | null, as?, why}
//       a label at a place, snapped to the words printed there (4 pt across, 8 to the left, 14 to the right); a label
//       whose letter and roman are both given ("b.i") is two labels at one place; as: "letter" for a ninth part's "i";
//       null: no label there, the one read taken away (a scheme's list of its parts' titles over their points)
//     {kind: "marks", part: "a" | "q", marks: number | null, why}: a part's marks, or null for a part marked with another
//     {kind: "question", side?: "paper" | "scheme", page, at: [y, x], why}: a question's number at a place (on the
//       paper, else in the scheme: a misprinted heading's)
//     {kind: "principles", types: ["D"], why}: the marking types a question takes, its words naming none of them apart
//     {kind: "key", answer: "B", why}: a multiple-choice answer the scheme prints as the option's picture, no words to match
//     {kind: "content", side?: "paper" | "scheme", page, at: [y, x], text, why}: a phrase furniture took that is the
//       question's content (a figure's label read as a heading: revised AH Biology 2015 Q7's "Section X"), handed back
//       to the question by the structure stage
//     {kind: "top", side?: "paper" | "scheme", part: "a", page, y, why}: where a part's region, or its scheme row, starts
//       on a page, the piece before it ending there (a part's label printed level with the middle of its diagram: Higher
//       Philosophy 2026 Q3)
//     {kind: "box", page, at: [y, x], why}: the empty box whose top left corner is at a place is answer space, though it
//       stops short of the page's answer edge (N5 Engineering Science 2015 Q11's working boxes), for the structure stage
//     {kind: "mark", page, at: [y, x], why}: the paper's mark printed at a place off its marks column is the mark (Higher
//       Geography 2017 Q12's "10", 12.7 pt right of every other mark's edge), for the structure stage
//     {kind: "blank", page, why}: the question's blank down to that page's foot is answer space, though no lines or box
//       rule it: room the paper leaves to draw in (N5 Engineering Science 2014 Q13's flowchart, drawn on from its
//       "start"), for assembly
//     {kind: "merge", questions: [10, 11], why}: later questions in the same part merged into this one (shared trailing
//       options printed after the last: ESOL's "Questions 9–11: Match each person…"), before regions and scheme settle
//   indexOverrides(course) -> IndexOverrides (a missing why is an error)
//   labelsAt(ov, paper, key, side) -> the label injections for readParts; marksFixes(ov) -> the facts' fixes;
//   questionsAt(ov, paper, side, part?) -> the question numbers placed by hand; typesAt(ov, paper) -> the types given by hand;
//   keysAt(ov, paper) -> the answers given by hand, as the scheme's key has them; contentAt(ov, paper, key, side) -> the
//   phrases given back as content; topsAt(ov, paper, key, side) -> the parts' tops placed by hand; boxesAt(ov, paper, key) ->
//   the answer boxes given by hand; marksAt(ov, paper, key) -> the marks placed by hand; blanksAt(ov, paper, key) -> the
//   pages whose foot's blank is answer space by hand; mergesAt(ov, paper) -> later question numbers merged into each key

import path from "node:path";
import type { Course } from "../core/course.ts";
import { Code, PipelineError } from "../core/errors.ts";
import { readJsonOr } from "../core/json.ts";
import { vocabulary } from "../core/vocabulary.ts";
import type { Fixes } from "./facts.ts";
import { LETTERS, ROMANS } from "./labels.ts";

const CAPITAL = new RegExp(`^${vocabulary().labels.capital}$`);

type Override =
  | { kind: "label"; side: "paper" | "scheme"; page: number; at: [number, number]; label: string | null; as?: "letter" | "roman"; why: string }
  | { kind: "marks"; part: string; marks: number | null; why: string }
  | { kind: "question"; side?: "paper" | "scheme"; page: number; at: [number, number]; why: string }
  | { kind: "principles"; types: string[]; why: string }
  | { kind: "key"; answer: string; why: string }
  | { kind: "content"; side?: "paper" | "scheme"; page: number; at: [number, number]; text: string; why: string }
  | { kind: "top"; side?: "paper" | "scheme"; part: string; page: number; y: number; why: string }
  | { kind: "box"; page: number; at: [number, number]; why: string }
  | { kind: "mark"; page: number; at: [number, number]; why: string }
  | { kind: "blank"; page: number; why: string }
  | { kind: "merge"; questions: number[]; why: string };
type IndexOverrides = Record<string, Record<string, Override[]>>;
export type Inject = [number, number, number, string | null, string | null];   // page, y, x, letter, roman

const memo = new Map<string, IndexOverrides>();

export function indexOverrides(course: Course): IndexOverrides {
  let ov = memo.get(course.id);
  if (ov) return ov;
  ov = readJsonOr<IndexOverrides>(path.join(course.dir, "index_overrides.json"), {});
  for (const [paper, qs] of Object.entries(ov)) {
    for (const [q, list] of Object.entries(qs)) {
      for (const o of list) {
        if (!o.why || !o.why.trim()) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: ${paper} ${q}: an override without its why`);
        if (!["label", "marks", "question", "principles", "key", "content", "top", "box", "mark", "blank", "merge"].includes(o.kind)) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: ${paper} ${q}: no kind ${(o as { kind: string }).kind}`);
        if (o.kind === "merge" && (!Array.isArray(o.questions) || !o.questions.length || o.questions.some((n) => !Number.isInteger(n)))) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: ${paper} ${q}: merge needs question numbers`);
      }
    }
  }
  memo.set(course.id, ov);
  return ov;
}

/** a label's letter and roman: "a" -> [a, null], "ii" -> [null, ii], "a.ii" -> [a, ii], "A" (an item) -> [null, A] */
function parts(label: string | null, as?: "letter" | "roman"): [string | null, string | null] {
  if (label === null) return [null, null];
  if (as) return as === "letter" ? [label, null] : [null, label];
  const [a, b] = label.split(".") as [string, string | undefined];
  if (b !== undefined) return [a, b];
  return LETTERS.includes(a) ? [a, null] : ROMANS.includes(a) || CAPITAL.test(a) ? [null, a] : [a, null];
}

export function labelsAt(ov: IndexOverrides, paper: string, key: string, side: "paper" | "scheme"): Inject[] {
  return (ov[paper]?.[key] ?? []).flatMap((o) => (o.kind === "label" && o.side === side ? [[o.page, o.at[0], o.at[1], ...parts(o.label, o.as)] as Inject] : []));
}

export function contentAt(ov: IndexOverrides, paper: string, key: string, side: "paper" | "scheme"): { page: number; at: [number, number]; text: string }[] {
  return (ov[paper]?.[key] ?? []).flatMap((o) => (o.kind === "content" && (o.side ?? "paper") === side ? [{ page: o.page, at: o.at, text: o.text }] : []));
}

export function topsAt(ov: IndexOverrides, paper: string, key: string, side: "paper" | "scheme"): { part: string; page: number; y: number }[] {
  return (ov[paper]?.[key] ?? []).flatMap((o) => (o.kind === "top" && (o.side ?? "paper") === side ? [{ part: o.part, page: o.page, y: o.y }] : []));
}

export function boxesAt(ov: IndexOverrides, paper: string, key: string): { page: number; at: [number, number] }[] {
  return (ov[paper]?.[key] ?? []).flatMap((o) => (o.kind === "box" ? [{ page: o.page, at: o.at }] : []));
}

export function marksAt(ov: IndexOverrides, paper: string, key: string): { page: number; at: [number, number] }[] {
  return (ov[paper]?.[key] ?? []).flatMap((o) => (o.kind === "mark" ? [{ page: o.page, at: o.at }] : []));
}

export function blanksAt(ov: IndexOverrides, paper: string, key: string): number[] {
  return (ov[paper]?.[key] ?? []).flatMap((o) => (o.kind === "blank" ? [o.page] : []));
}

export function mergesAt(ov: IndexOverrides, paper: string): Map<string, number[]> {
  return new Map(Object.entries(ov[paper] ?? {}).flatMap(([key, list]) => list.flatMap((o) => (o.kind === "merge" ? [[key, o.questions] as [string, number[]]] : []))));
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

export function typesAt(ov: IndexOverrides, paper: string): Map<string, string[]> {
  return new Map(Object.entries(ov[paper] ?? {}).flatMap(([key, list]) => list.flatMap((o) => (o.kind === "principles" ? [[key, o.types] as [string, string[]]] : []))));
}

export function keysAt(ov: IndexOverrides, paper: string): [number, string][] {
  return Object.entries(ov[paper] ?? {}).flatMap(([key, list]) => list.flatMap((o) => (o.kind === "key" ? [[Number(key.split("_")[1]), o.answer] as [number, string]] : [])));
}

export function questionsAt(ov: IndexOverrides, paper: string, side: "paper" | "scheme" = "paper", part?: number): [number, number, number, number][] {
  return Object.entries(ov[paper] ?? {}).filter(([key]) => part === undefined || Number(key.split("_")[0]) === part)
    .flatMap(([key, list]) => list.flatMap((o) => (o.kind === "question" && (o.side ?? "paper") === side ? [[Number(key.split("_")[1]), o.page, o.at[1], o.at[0]] as [number, number, number, number]] : [])));
}
