// A paper's booklet of supplementary sheets read by its layout definition (docs/converter/2_index.md, "The layout reader").
//   readSheets(supp, layout, ix, questions, parts) -> { sheets, problems }: each sheet's pages, words and questions
//   plain(text) -> the text with plain hyphens
//   CREDITS: the heading of the credits that end a page

import { roundEven, union, type Box } from "../core/geom.ts";
import { wordsIn, type IxDoc } from "../index/doc.ts";
import type { Question } from "../index/questions.ts";
import { spread, turn, type Sheet } from "../index/supplements.ts";
import { contentLines, type TextLine } from "./cut.ts";
import { like, type SheetLayout } from "./layout.ts";

export const CREDITS = /^acknowledgements?( of copyright)?$/i;
export const plain = (text: string) => text.replace(/[‐‑]/g, "-");
const has = (text: string, words: string) => plain(text).toLowerCase().includes(words.toLowerCase());

export function readSheets(supp: IxDoc, d: SheetLayout, ix: IxDoc, questions: readonly Question[], parts: number): { sheets: Sheet[]; problems: string[] } {
  const sheets: Sheet[] = [], problems: string[] = [], said = d.said ?? d.title, cover = contentLines(supp, 0);
  const titled = (l: TextLine) => !!d.each && !!l.words[0]?.bold && like(d.each).test(l.words[0].text);
  if (!has(cover.map((l) => l.allText).join(" "), d.title)) problems.push(`the booklet's cover doesn't print "${d.title}"`);
  for (let page = 1; page < supp.pages; page++) {
    const lines = contentLines(supp, page).filter((l) => l.words.length), end = lines.findIndex((l) => CREDITS.test(l.text));
    const of = end < 0 ? lines : lines.slice(0, end), at = { page, turn: turn(supp.doc, supp.doc.page(page), supp.measures.furniture[page]!) };
    if (!of.length) continue;
    if (!d.each && !sheets.length) sheets.push({ n: "1", title: d.title, pages: [], for: [], spread: false, text: "" });
    if (!titled(of[0]!)) {
      if (sheets.length) sheets.at(-1)!.pages.push(at);
      else problems.push(`booklet, page ${page + 1}: "${of[0]!.text.slice(0, 60)}" is under no heading like "${d.each}"`);
    }
    for (const l of of) {
      if (titled(l)) sheets.push({ n: String(sheets.length + 1), title: l.text, pages: [{ ...at, head: l.words.map((w) => w.box).reduce(union).map((v) => roundEven(v, 2)) as unknown as Box }], for: [], spread: false, text: "" });
      const s = sheets.at(-1);
      if (s) s.text += `${s.text && " "}${l.text}`;
    }
  }
  if (d.each) {
    const listed = cover.map((l) => l.allText).filter((t) => like(d.each!).test(t.split(" ")[0]!)), got = sheets.map((s) => s.title);
    if (listed.join("|") !== got.join("|")) problems.push(`the booklet's cover lists "${listed.join('", "')}", its pages "${got.join('", "')}"`);
  }
  for (const s of sheets) {
    const [a, b, more] = s.pages.map((p) => p.page);
    s.spread = b === a! + 1 && more === undefined && spread(supp.doc.page(a!), supp.doc.page(b));
  }

  for (const q of questions) {
    const text = plain([...q.regions, ...(q.sources ?? []).flatMap((s) => s.regions)].flatMap((r) => wordsIn(ix.page(r.page), r.rect)).map((w) => w.text).join(" "));
    const uses = (s: Sheet) => s.for.push({ ...(parts > 1 ? { part: q.part } : {}), q: q.q, parts: [] });
    if (!d.each) {
      if (d.part ? q.part === d.part : has(text, said)) sheets.forEach(uses);
      continue;
    }
    for (const sentence of text.split(/(?<=\p{Ll}[.?])\s/u).filter((t) => has(t, said))) {
      const names = [...sentence.matchAll(/‘([^’]+)’/g)].map((m) => m[1]!), found = names.map((n) => sheets.find((s) => has(s.title, n)) ?? sheets.find((s) => has(s.text, n)));
      if (!names.length || found.includes(undefined)) problems.push(`question ${q.q} names a sheet the booklet doesn't have: "${sentence.slice(0, 120)}"`);
      for (const s of new Set(found)) if (s) uses(s);
    }
  }
  if (!sheets.some((s) => s.for.length)) problems.push(`no question uses the booklet "${d.title}"`);
  return { sheets, problems };
}
