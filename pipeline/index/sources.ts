// History's sources (docs/converter/2_index.md, "Questions"; rule G16).
//   readSources(ix, questions, heads) -> whether a paper prints sources; each question's `sources`

import { strip } from "../core/chars.ts";
import { empty, linesOf, wordsIn, type IxDoc } from "./doc.ts";
import { coverPage, headingOf, type Heading } from "./headings.ts";
import { LABEL_START, NUM } from "./numbers.ts";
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
const SOURCE_NAMED = /\bSources?\s+((?:[A-Z]|\p{Nd}{1,2})(?:\s*(?:,|and|&|—|–|−|-|\bto\b)\s*(?:[A-Z]|\p{Nd}{1,2}))*)\b/gu;
const QUESTION_LINE = /^Question\s+\p{Nd}{1,2}\b/iu;   // (a heading's number: no source runs on past it)
const SOURCE_ALONE = /^SOURCE\s+(?:\p{Nd}{1,2}|[A-Z])(?::.*)?$/iu;   // (a source's label, centred over it, a title after a colon
const CENTRED = 0.05;                              //  at times: N5 Modern Studies'; of the width: the label's middle off the page's)
export const SOURCE_STOP = /^(?:(?:Attempt|Answer)\s+ALL\b|(?:Attempt|Answer)\s+the\s+following\b|Study\s+the\s+sources\b|\[Now\s+(?:attempt|go)\b|\[END\s+OF\b|OR$|(?:Use|Using)\s+(?:only\s+the\s+information\s+in\s+)?Sources?\b|You\s+must\s+decide\b)/i;   // (the last two a question's task under its sources: N5 Modern Studies' and Higher Politics')
const PAPER_END_PAGE = /^\s*(?:\[?BLANK PAGE\]?|DO NOT WRITE ON THIS PAGE|Acknowledgement of copyright)\s*$/i;
const SOURCE_RUNS_ON = /\(continued\)/i;   // (a page's running heading: the source goes on under it)
/** r less the band of b */
export function cutRegion(r: Region, b: Region): Region[] {
  if (r.page !== b.page || b.rect[3] <= r.rect[1] || b.rect[1] >= r.rect[3]) return [r];
  const out: Region[] = [];
  if (b.rect[1] > r.rect[1] + 1) out.push({ page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], b.rect[1]] });
  if (b.rect[3] < r.rect[3] - 1) out.push({ page: r.page, rect: [r.rect[0], b.rect[3], r.rect[2], r.rect[3]] });
  return out;
}

function expandSources(raw: string, out: Set<string>): void {
  for (const part of raw.split(/\s*(?:,|and|&)\s*/)) {
    const r = /^([A-Z]|\p{Nd}{1,2})\s*(?:—|–|−|-|\bto\b)\s*([A-Z]|\p{Nd}{1,2})$/u.exec(part.trim());
    if (!r) { const s = part.trim(); if (s) out.add(s); continue; }
    const [, a, b] = r;
    if (/^[A-Z]$/.test(a!) && /^[A-Z]$/.test(b!) && a!.charCodeAt(0) <= b!.charCodeAt(0)) {
      for (let c = a!.charCodeAt(0); c <= b!.charCodeAt(0); c++) out.add(String.fromCharCode(c));
    } else if (/^\d+$/.test(a!) && /^\d+$/.test(b!) && Number(a) <= Number(b)) {
      for (let n = Number(a); n <= Number(b); n++) out.add(String(n));
    } else { out.add(a!); out.add(b!); }
  }
}

export function readSources(ix: IxDoc, questions: Question[], heads: Heading[]): boolean {
  type Block = { letter: string; scope: string; owner: Question | null; regions: Region[] };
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
  const ownerOf = (p: number, y: number) => {
    const part = partAt(p, y);
    return questions.filter((q) => q.part === part && (q.page < p || (q.page === p && q.box[1] <= y))).at(-1) ?? null;
  };
  let open: Block | null = null;
  for (let p = 1; p < ix.pages; p++) {
    if (coverPage(ix, p) && !questions.some((q) => q.page === p)) { open = null; continue; }
    const page = ix.page(p), W = page.w, lines = linesOf(page).filter((l) => l.words.some((w) => !w.furn) && l.y >= page.top - 1 && l.y < page.bottom);
    if (!lines.length || lines.every((l) => PAPER_END_PAGE.test(l.words.filter((w) => !w.furn).map((w) => w.text).join(" "))) || lines.some((l) => /^Acknowledgement\s+of\s+copyright\b/i.test(l.text.trim()))) { open = null; continue; }
    let top: number | null = open ? page.top : null;
    const close = (y: number) => { if (open && top !== null && y > top + 1) open.regions.push({ page: p, rect: [24, top, W - 24, y] }); };
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li]!, prev = lines[li - 1];
      const kept = line.words.filter((w) => !w.furn), t = kept.map((w) => w.text).join(" ").trim(), first = kept[0]!, left = first.box[0] < W * 0.16;   // (its words, "MARKS" beside N5 Modern Studies 2022's label not; 0.16 matches questions.ts's margin)
      const alone = SOURCE_ALONE.test(t), centred = Math.abs((first.box[0] + kept.at(-1)!.box[2]) / 2 - W / 2) < W * CENTRED;
      const wrapped = !!prev && line.y - prev.y < 18 && !/[.?!:]$/.test(prev.words.filter((w) => !w.furn).map((w) => w.text).join(" ").trim());
      const start = !wrapped && (left || (centred && (alone || (first.bold && !!kept[1]?.bold)))) ? SOURCE_START.exec(t) : null;
      const isQ = NUM.test(strip(first.text)) && questions.some((q) => q.page === p && Math.abs(q.box[1] - line.y) < 15);
      const stop = !start && ((left && (isQ || QUESTION_LINE.test(t)) && !SOURCE_RUNS_ON.test(t)) || (headingOf(t) !== null && !SOURCE_RUNS_ON.test(t)) || SOURCE_STOP.test(t)
        || LABEL_START.test(strip(first.text)));   // (a part's label: N5 2022's "(b) How fully does Source E …")
      if (start) {
        const letter = start[1]!;
        if (open && open.letter === letter && open.regions.length === 0 && top !== null) continue;   // (its label under its lead-in)
        close(line.y - 2);
        open = { letter, scope: scopeAt(p, line.y), owner: ownerOf(p, line.y), regions: [] };
        blocks.push(open);
        top = line.y - 2;
        continue;
      }
      if (stop && open) { close(line.y - 2); open = null; top = null; }
    }
    if (open) close(page.bottom);
  }
  if (!blocks.length) return false;
  for (const b of blocks) if (b.regions.length) b.owner = ownerOf(b.regions[0]!.page, b.regions[0]!.rect[1]);
  // (a lead-in's block and its first source's label: one block, the lead-in's)
  for (let i = blocks.length - 1; i > 0; i--) {
    const a = blocks[i - 1]!, b = blocks[i]!;
    if (a.letter === b.letter && a.scope === b.scope && a.owner === b.owner) { a.regions.push(...b.regions); blocks.splice(i, 1); }
  }
  const seen = new Map<string, Set<string>>(), repeated = new Set<string>();
  for (const b of blocks) {
    if (!b.regions.length) continue;
    const ls = seen.get(b.scope) ?? seen.set(b.scope, new Set()).get(b.scope)!;
    if (ls.has(b.letter)) repeated.add(b.scope);
    ls.add(b.letter);
  }
  for (const q of questions) {
    for (const b of blocks) for (const br of b.regions) q.regions = q.regions.flatMap((r) => cutRegion(r, br));
    q.regions = q.regions.filter((r) => !empty(ix, r.page, r.rect));
  }
  for (const q of questions) {
    const scope = scopeAt(q.page, q.box[1], q.part), named = new Set<string>();
    for (const m of q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" ").matchAll(SOURCE_NAMED))
      expandSources(m[1]!, named);
    const mine = blocks.filter((b) => b.scope === scope && named.has(b.letter) && b.regions.length && (!repeated.has(scope) || b.owner === q));
    if (mine.length) q.sources = mine.map((b) => ({ n: b.letter, regions: b.regions }));
  }
  for (const b of blocks) {                          // (a source no question names is the next one's, printed over it: AH Classical
    if (!b.regions.length || questions.some((q) => q.sources?.some((s) => s.regions === b.regions))) continue;   //  Studies 2016 Q28's "To what extent …")
    const at = b.regions[0]!, next = questions.find((q) => scopeAt(q.page, q.box[1], q.part) === b.scope && (q.page > at.page || (q.page === at.page && q.box[1] >= at.rect[3] - 2)));
    if (next) (next.sources ??= []).push({ n: b.letter, regions: b.regions });
  }
  return true;
}
