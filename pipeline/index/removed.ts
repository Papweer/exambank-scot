// What a published paper has lost for copyright: a notice printed in its place (docs/converter/2_index.md, "Removed
// for copyright").
//   removals(lines, questions) -> { left, parts, problems, notices }: left, the questions printed without their
//     picture, in the index and its totals but left out (Course.leftOut); parts, those a whole question has gone from,
//     so their printed totals are no check and a gap in their numbers no fault; notices, a whole question's notice's
//     place. A passage's or case study's notice takes nothing: its questions stand alone (old Higher Business
//     Management 2013's Section One)
//   startUnder(notices, regions, wordsAbove, empty) -> the regions with each a question's notice opens starting under
//     it, an empty one gone: the notice belongs to no region (N5 Business Management 2016's, printed alone on Q1's
//     page, opened Q2's case study)

import type { Box } from "../core/geom.ts";
import type { Question } from "./questions.ts";

const NOTICE = /\bremoved\s+(?:due\s+to|for)\s+copyright\b|\bSECTION\s+\p{Nd}\s+has\s+been\s+removed\b/iu;   // (the second: N5 Environmental
export const STUDY_REMOVED = /\b(?:passage|case\s+study)\b[^.]*\bremoved\s+(?:due\s+to|for)\s+copyright\b/i;   // (never a question's notice printed in a study's pages: N5 Business Management 2016's)
const IMAGE = /\b(?:image|picture|photograph|poster)s?\b/i, QUESTIONS = /\b(?:questions?|section)\b/i;    //  Science 2021's, its case study issued apart)
const NAMED = /\bImage\s+for\s+Q(?:uestion\s*)?(\p{Nd}{1,2})\b/iu;   // ("Image for Q9", over the picture, Art and Design's)

/** a line of a page: its text and its words' places */
export interface NoticeLine { text: string; words: { text: string; box: Box }[] }
interface Removals { left: Set<string>; parts: Set<number>; problems: string[]; notices: { page: number; box: Box }[] }
type Asked = Pick<Question, "part" | "q" | "page" | "box" | "regions" | "sources">;

/** the question a picture's notice takes: the one the line over it names, else the one printing it */
function taken(lines: NoticeLine[], at: number, page: number, questions: readonly Asked[]): Asked | undefined {
  for (let i = at; i >= 0; i--) {
    const m = NAMED.exec(lines[i]!.text);
    if (m) return questions.find((q) => q.q === Number(m[1]) && q.page >= page - 1) ?? questions.find((q) => q.q === Number(m[1]));
  }
  const b = lines[at]!.words.find((w) => /removed/i.test(w.text))!.box, x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2;
  const all = (q: Asked) => [...q.regions, ...(q.sources ?? []).flatMap((s) => s.regions)];
  const hit = questions.find((q) => all(q).some((r) => r.page === page && r.rect[0] <= x && x <= r.rect[2] && r.rect[1] <= y && y <= r.rect[3]));
  if (hit) return hit;
  return questions.find((q) => q.page < page && all(q).some((r) => r.page === page && r.rect[0] <= x && x <= r.rect[2] && r.rect[1] - 24 <= y && y <= r.rect[3]));
}

export function removals(pages: readonly NoticeLine[][], questions: readonly Asked[], paper = ""): Removals {
  const out: Removals = { left: new Set(), parts: new Set(), problems: [], notices: [] };
  pages.forEach((lines, p) => lines.forEach((line, i) => {
    if (!NOTICE.test(line.text)) return;
    if (IMAGE.test(line.text)) {
      const q = taken(lines, i, p, questions);
      if (q) out.left.add(`${q.part}_${q.q}`); else out.problems.push(`${paper} page ${p}: a picture's copyright notice takes no question`);
    } else if (QUESTIONS.test(line.text)) {
      const y = line.words[0]!.box[1], next = questions.find((q) => q.page > p || (q.page === p && q.box[1] > y));   // (those gone stood before the next)
      const part = next?.part ?? questions[questions.length - 1]?.part;
      if (part !== undefined) out.parts.add(part);
      const ws = line.words.map((w) => w.box);
      out.notices.push({ page: p, box: [Math.min(...ws.map((b) => b[0])), Math.min(...ws.map((b) => b[1])), Math.max(...ws.map((b) => b[2])), Math.max(...ws.map((b) => b[3]))] });
    }
  }));
  return out;
}

/** regions a question's notice opens (no word of theirs above it) start under it; one left with nothing is gone */
export function startUnder<R extends { page: number; rect: Box }>(notices: readonly { page: number; box: Box }[], regions: readonly R[],
  wordsAbove: (r: R, y: number) => boolean, empty: (r: R) => boolean): R[] {
  return regions.map((r) => {
    const n = notices.find((x) => x.page === r.page && r.rect[1] <= x.box[1] + 1 && x.box[3] <= r.rect[3] + 1 && !wordsAbove(r, x.box[1]));
    return n ? { ...r, rect: [r.rect[0], n.box[3] + 1, r.rect[2], r.rect[3]] as Box } : r;
  }).filter((r) => r.rect[3] - r.rect[1] > 3 && !empty(r));
}
