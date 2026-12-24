// The credits a paper and its booklet print for others' work (docs/converter/2_index.md, "The layout reader").
//   readCredits(ix, paper, papers, questions, moves) -> { credits: {"<paper>_p<part>_q<q>": Credit[]}, problems }
//   creditSheets(supp, layout, sheets) -> problems (each credit put on its sheet)

import type { Credit, CreditOverrides } from "../index/credits.ts";
import { pictured } from "../index/credits.ts";
import type { IxDoc } from "../index/doc.ts";
import type { Question } from "../index/questions.ts";
import type { Sheet } from "../index/supplements.ts";
import { contentLines, type TextLine } from "./cut.ts";
import type { SheetLayout } from "./layout.ts";
import type { ReadPaper } from "./paper.ts";
import { CREDITS, plain } from "./sheets.ts";

interface Entry { page: number; kind: string; n: string; labels: string[]; credits: Credit[] }

const FOOT = /^(\*X\d+\*|page \d+)$/;       // (the page's foot, under its credits)
const ENTRY = /^(Question|Source|Document) ?(\d+|[A-Z])((?: ?\([a-z]{1,4}\))*)(?=\s|$)/;
const WHAT = /^(\([^()]+\)) \p{Pd} /u;      // (what a credit is for: N5 Environmental Science 2021 Q5's "(Pine Marten) — …")
const EFFORT = /^(SQA|Qualifications Scotland) has made every effort/;
const PICTURE = /shutterstock|image|photo|pixabay/i;
const BROKEN = /(^|\s)https?:\S*\/$/;     // (a web address that goes on over the line: Higher Environmental Science 2025's)
const SPACE = 3;                    // pt: between two words

/** the entries under the credits' heading, and their credits: a line whose first word would have fitted on the line above
 *  starts another */
function entries(ix: IxDoc, problems: string[]): Entry[] {
  const out: Entry[] = [];
  for (let page = 0; page < ix.pages; page++) {
    const lines = contentLines(ix, page), top = lines.findIndex((l) => CREDITS.test(l.allText));
    if (top < 0) continue;
    const foot = lines.findIndex((l, i) => i > top && FOOT.test(l.allText)), right = ix.page(page).w - lines[top]!.all[0]!.box[0], before = out.length;
    let entry: Entry | null = null, above: TextLine | null = null;   // (above null: nothing to carry on)
    for (const l of lines.slice(top + 1, foot < 0 ? undefined : foot)) {
      const said = plain(l.allText), named = ENTRY.exec(said);
      if (named) out.push(entry = { page, kind: named[1]!, n: named[2]!, labels: named[3]!.match(/[a-z]+/g) ?? [], credits: [] });
      else if (EFFORT.test(said)) entry = null;
      else if (!entry && out.length > before) continue;   // (the rest of that note)
      if (!entry) { if (out.length === before) problems.push(`page ${page + 1}: "${said.slice(0, 60)}" credits nothing`); continue; }
      const text = named ? said.slice(named[0].length).replace(/^\s*(\p{Pd}\s+)?/u, "") : said, what = WHAT.exec(text), first = l.all[0]!.box;
      const wrapped = !named && !what && above && above.all.at(-1)!.box[2] + SPACE + first[2] - first[0] > right;
      if (wrapped) entry.credits.at(-1)!.text += (BROKEN.test(entry.credits.at(-1)!.text) ? "" : " ") + text;
      else entry.credits.push({ text: what ? text.slice(what[0].length) : text, ...(what ? { what: what[1]! } : {}) });
      above = l;
    }
    if (out.length === before) problems.push(`page ${page + 1}: no credits under their heading`);
  }
  return out;
}

export function readCredits(ix: IxDoc, paper: string, papers: readonly ReadPaper[], questions: readonly Question[], moves: CreditOverrides[string] = {}): { credits: Record<string, Credit[]>; problems: string[] } {
  const credits: Record<string, Credit[]> = {}, problems: string[] = [], used = new Set<string>();
  for (const e of entries(ix, problems)) {
    const key = [`Q${e.n}`, ...e.labels.map((l) => `(${l})`)].join(" "), move = moves[key], to = /^Q(\d+)((?: \([a-z]+\))*)$/.exec(move?.to ?? key);
    if (move) used.add(key);
    const part = papers.findLast((p) => p.first <= e.page), n = Number(to?.[1]), label = (to?.[2]?.match(/[a-z]+/g) ?? []).join(".");
    const q = questions.find((x) => x.part === part?.part && x.q === n), at = `credits, page ${e.page + 1}, "${key}"`;
    if (e.kind !== "Question" || !q) { problems.push(`${at}: no such question`); continue; }
    if (label && !part!.questions.find((x) => x.q === n)!.parts.some((p) => p.label === label)) problems.push(`${at}: no such part`);
    if (!move && e.credits.some((c) => PICTURE.test(c.text)) && !pictured(ix.doc, q)) problems.push(`${at}: the question prints no picture`);
    (credits[`${paper}_p${q.part}_q${n}`] ??= []).push(...e.credits.map(({ text, what }) => ({ text, ...(label ? { parts: [label] } : {}), ...(what ? { what } : {}) })));
  }
  for (const key of Object.keys(moves)) if (!used.has(key)) problems.push(`credit_overrides.json, "${key}": moves no credit`);
  return { credits, problems };
}

export function creditSheets(supp: IxDoc, d: SheetLayout, sheets: readonly Sheet[]): string[] {
  const problems: string[] = [];
  for (const e of entries(supp, problems)) {
    const sheet = d.each ? sheets.find((s) => s.n === e.n) : sheets[0], numbered = d.each && e.kind === "Question";   // (Higher Applications
                                    // of Mathematics 2025's "Question 2" is document 2, the Lifetime ISA)
    if (!sheet) { problems.push(`booklet credits, page ${e.page + 1}: no sheet for "${e.kind} ${e.n}"`); continue; }
    const what = numbered ? null : [`${e.kind} ${e.n}`, ...e.labels.map((l) => `(${l})`)].join(" ");
    (sheet.credits ??= []).push(...e.credits.map((c) => ({ text: c.text, ...(what ? { what } : {}) })));
  }
  return problems;
}
