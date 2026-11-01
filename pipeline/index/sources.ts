// History's sources (docs/converter/2_index.md, "Questions"; rule G16).
//   readSources(ix, questions, heads) -> whether a paper prints sources; each question's `sources`

import { strip } from "../core/chars.ts";
import { empty, linesOf, wordsIn, type IxDoc } from "./doc.ts";
import { headingOf, type Heading } from "./headings.ts";
import { COVER_TOTAL, LABEL_START, NUM } from "./numbers.ts";
import type { Question, Region } from "./questions.ts";

/** G16: History's sources. A source's block starts at its label at the line's start ("Source A", "Source B is from …",
 *  "Source A from Michael Brown, …") or at a lead-in naming it ("Sources A and B are about …", "Source C describes …":
 *  the first named's; a question's own lines are indented past its number) and
 *  runs to the next block, a question's number or a part's label, a heading, a fixed rubric ("Attempt ALL of the following questions",
 *  "[Now attempt either …]") or "OR" line, on over a page's foot to the next page's content. Each block is cut out of
 *  every question's regions and goes to the question naming it ("How fully does Source D …", "Sources B and C"), in
 *  its section and part (G15). Returns whether the paper has any. */
const SOURCE_START = /^(?:Sources?|SOURCES?)\s+([A-Z]|\p{Nd}{1,2})\b/u;   // (its label or a lead-in at the line's start: "Source C
                                                    // describes …"; old AH History's "SOURCE A")
const SOURCE_NAMED = /\bSources?\s+((?:[A-Z]|\p{Nd}{1,2})(?:\s*(?:,|and|&)\s*(?:[A-Z]|\p{Nd}{1,2}))*)\b/gu;
const QUESTION_LINE = /^Question\s+\p{Nd}{1,2}\b/iu;   // (a heading's number: no source runs on past it)
const SOURCE_ALONE = /^SOURCE\s+\p{Nd}{1,2}(?::.*)?$/iu;   // (a numbered source's label, centred over it, a title after a colon
const CENTRED = 0.05;                              //  at times: N5 Modern Studies'; of the width: the label's middle off the page's)
export const SOURCE_STOP = /^(?:Attempt\s+ALL\b|Attempt\s+the\s+following\b|Study\s+the\s+sources\b|\[Now\s+(?:attempt|go)\b|OR$|Using\s+Sources?\b|You\s+must\s+decide\b)/i;   // (the last two a question's task under its sources: N5 Modern Studies')
const SOURCE_RUNS_ON = /\(continued\)/i;   // (a page's running heading: the source goes on under it)
/** r less the band of b */
export function cutRegion(r: Region, b: Region): Region[] {
  if (r.page !== b.page || b.rect[3] <= r.rect[1] || b.rect[1] >= r.rect[3]) return [r];
  const out: Region[] = [];
  if (b.rect[1] > r.rect[1] + 1) out.push({ page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], b.rect[1]] });
  if (b.rect[3] < r.rect[3] - 1) out.push({ page: r.page, rect: [r.rect[0], b.rect[3], r.rect[2], r.rect[3]] });
  return out;
}

export function readSources(ix: IxDoc, questions: Question[], heads: Heading[]): boolean {
  type Block = { letter: string; scope: string; regions: Region[] };
  const partAt = (p: number, y: number) => {        // (its numbering's: the part of the next question, old AH History 2014's eleven
    const i = questions.findIndex((q) => q.page > p || (q.page === p && q.box[1] > y)), next = questions[i];   // fields each its Sources A-D, under
    if (!next) return questions.at(-1)?.part ?? 0;  //  no heading the index reads; or the last one's, N5 2022's Source D after its last
    const between = heads.some((h) => (h.page > p || (h.page === p && h.y > y)) && (h.page < next.page || (h.page === next.page && h.y <= next.box[1])));
    return between && i > 0 ? questions[i - 1]!.part : next.part;   // number, in Q95; the one before where a heading comes first:
  };                                                //  N5 Modern Studies 2014's Q3, its sources under its number, then the next part)
  const blocks: Block[] = [], scopeAt = (p: number, y: number, part = partAt(p, y)) => {
    const before = heads.filter((h) => h.page < p || (h.page === p && h.y <= y));   // (its headings', and its numbering's)
    return `${before.filter((h) => h.kind === "section").at(-1)?.key ?? ""}/${before.filter((h) => h.kind === "part").at(-1)?.key ?? ""}#${part}`;
  };
  let open: Block | null = null;
  for (let p = 1; p < ix.pages; p++) {
    if (COVER_TOTAL.test(ix.text(p))) { open = null; continue; }
    const page = ix.page(p), W = page.w, lines = linesOf(page).filter((l) => l.words.some((w) => !w.furn) && l.y >= page.top - 1 && l.y < page.bottom);
    let top: number | null = open ? page.top : null;
    const close = (y: number) => { if (open && top !== null && y > top + 1) open.regions.push({ page: p, rect: [24, top, W - 24, y] }); };
    for (const line of lines) {
      const kept = line.words.filter((w) => !w.furn), t = kept.map((w) => w.text).join(" ").trim(), first = kept[0]!, left = first.box[0] < W * 0.13;   // (its words, "MARKS" beside N5 Modern Studies 2022's label not)
      const centred = Math.abs((first.box[0] + kept.at(-1)!.box[2]) / 2 - W / 2) < W * CENTRED;
      const start = left || (centred && SOURCE_ALONE.test(t)) ? SOURCE_START.exec(t) : null;
      const stop = !start && ((left && (NUM.test(strip(first.text)) || QUESTION_LINE.test(t))) || (headingOf(t) !== null && !SOURCE_RUNS_ON.test(t)) || SOURCE_STOP.test(t)
        || LABEL_START.test(strip(first.text)));   // (a part's label: N5 2022's "(b) How fully does Source E …")
      if (start) {
        const letter = start[1]!;
        if (open && open.letter === letter && open.regions.length === 0 && top !== null) continue;   // (its label under its lead-in)
        close(line.y - 2);
        open = { letter, scope: scopeAt(p, line.y), regions: [] };
        blocks.push(open);
        top = line.y - 2;
        continue;
      }
      if (stop && open) { close(line.y - 2); open = null; top = null; }
    }
    if (open) close(page.bottom);
  }
  if (!blocks.length) return false;
  // (a lead-in's block and its first source's label: one block, the lead-in's)
  for (let i = blocks.length - 1; i > 0; i--) {
    const a = blocks[i - 1]!, b = blocks[i]!;
    if (a.letter === b.letter && a.scope === b.scope) { a.regions.push(...b.regions); blocks.splice(i, 1); }
  }
  for (const q of questions) {
    for (const b of blocks) for (const br of b.regions) q.regions = q.regions.flatMap((r) => cutRegion(r, br));
    q.regions = q.regions.filter((r) => !empty(ix, r.page, r.rect));
  }
  for (const q of questions) {
    const scope = scopeAt(q.page, q.box[1], q.part), named = new Set<string>();
    for (const m of q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" ").matchAll(SOURCE_NAMED))
      for (const l of m[1]!.split(/\s*(?:,|and|&)\s*/)) named.add(l.trim());
    const mine = blocks.filter((b) => b.scope === scope && named.has(b.letter) && b.regions.length);
    if (mine.length) q.sources = mine.map((b) => ({ n: b.letter, regions: b.regions }));
  }
  for (const b of blocks) {                          // (a source no question names is the next one's, printed over it: AH Classical
    if (!b.regions.length || questions.some((q) => q.sources?.some((s) => s.regions === b.regions))) continue;   //  Studies 2016 Q28's "To what extent …")
    const at = b.regions[0]!, next = questions.find((q) => scopeAt(q.page, q.box[1], q.part) === b.scope && (q.page > at.page || (q.page === at.page && q.box[1] >= at.rect[3] - 2)));
    if (next) (next.sources ??= []).push({ n: b.letter, regions: b.regions });
  }
  return true;
}
