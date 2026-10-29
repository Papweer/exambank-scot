// A scheme's marking principles by question type (docs/converter/2_index.md, "Marking principles"; 
// 3.3 item 3, need 5 of subjects.md): the social subjects' schemes set out, before their questions, what each type of
// question is marked for ("A  Questions that ask candidates to Describe . . . (4–6 marks)", "D  For questions that ask
// candidates to Explain the reasons . . .", "Describe questions", "'How fully . . .' question (12 marks)"), and every
// row of the scheme depends on them. Each type's block runs from its heading to the next type's, or to where the
// questions' instructions begin; a question uses the types its parts' commands open with. A scheme marking by type
// prints its general principles before the types ("General marking principles for Higher History", (a)-(h)): their
// block, from that heading to the first type's (or a heading introducing the types, or its page's foot), is one more,
// "general", which every question takes (the builder prints it once, at the front).
//   readPrinciples(ms, start, questions) -> { types: Principle[], used: Map<"part_q", string[]> }: from the scheme's
//   first page to its questions' start (scheme.ts: their heading, else the first question's number)

import { strip } from "../core/chars.ts";
import { wordsIn, type IxDoc, type IxPage, type IxWord } from "./doc.ts";
import { empty, type Question, type Region } from "./questions.ts";

export interface Principle { n: string; title: string; regions: Region[] }

const ASK = /^(?:([A-H])\s+)?(?:For\s+)?questions\s+that\s+ask(?:\s+candidates\s+to)?\s+(.+)$/i;
const NAMED = /^(?:The\s+)?(?:[‘'"“]([^’'"”]+)[’'"”]|([A-Z][^.\s]*(?:\s+[^.\s]+){0,3}?)(?:\s*(?:\.\s*){3})?)\s+questions?(?:\s*\(\d+\s*marks?\))?$/;   // (four
                                    // words at most, or a name in quotes: "‘How fully . . .’ question", "The “how fully” question")
const STOP = /^(?:Detailed\s+)?marking instructions? for each question$/i;   // (the heading's line: a sentence naming them is none)
const GENERAL = /^General marking (?:advice|principles|instructions)\b/i;   // (AH History 2016-18's "General marking advice"
                                    // after the types; a type's own bold lines, "Eg", "Historical context", end none)
const TYPES = /^Marking (?:principles|instructions) for each (?:question )?type\b/i;   // (the types' own heading: ends the
                                    // general principles)
export const GENERAL_N = "general";
const LEFT = 0.2;                   // of the width: a type's heading starts left of this

/** a type's title from its heading's words: up to its marks or comma, a placeholder's dots dropped ("Explain the
 *  reasons", "How fully does a given source explain", Higher History's "How much do Sources . . . reveal about
 *  differing interpretations of") */
const titleOf = (t: string) => t.replace(/\s*(?:\.\s*){2,}/g, " ").replace(/\s*\(\d.*$/, "").replace(/,.*$/, "").replace(/[‘’'"]/g, "").trim();

/** the words a part's command opens with that name a type: its title's first two words, "explain" alone where the
 *  title is one word */
const keyOf = (title: string) => title.toLowerCase().replace(/^(?:candidates\s+to\s+)/, "").split(/\s+/).slice(0, 2).join(" ");

function lines(page: IxPage): { y: number; text: string; words: IxWord[] }[] {
  const ws = page.words.filter((w) => strip(w.text)).sort((a, b) => (a.box[1] + a.box[3]) / 2 - (b.box[1] + b.box[3]) / 2 || a.box[0] - b.box[0]), out: IxWord[][] = [];
  for (const w of ws) {
    const last = out[out.length - 1];
    if (last && Math.abs((w.box[1] + w.box[3]) / 2 - (last[0]!.box[1] + last[0]!.box[3]) / 2) <= 3) last.push(w); else out.push([w]);
  }
  return out.map((l) => l.sort((a, b) => a.box[0] - b.box[0])).map((l) => ({ y: Math.min(...l.map((w) => w.box[1])), text: l.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim(), words: l }));
}

export function readPrinciples(ms: IxDoc, start: { page: number; y: number }, questions: readonly Question[], parts: ReadonlyMap<string, { label: string; regions: Region[] }[]>, ix: IxDoc):
  { types: Principle[]; used: Map<string, string[]> } {
  const types: Principle[] = [];
  let open: Principle | null = null, general: Principle | null = null, top = 0;
  const close = (p: number, y: number) => {          // (a block's region holding only furniture, the strip between a page's
    if (open && y > top + 1 && !empty(ms, p, [0, top, ms.page(p).w, y], false)) open.regions.push({ page: p, rect: [0, top, ms.page(p).w, y] });
  };                                                 //  top and the next type's heading, is none)
  outer: for (let p = 0; p <= start.page && p < ms.pages; p++) {
    const page = ms.page(p);
    top = open ? page.top : 0;
    for (const l of lines(page)) {
      if (l.y < page.top - 1 || l.y >= page.bottom) continue;
      if ((STOP.test(l.text) && l.words[0]!.box[0] < page.w * 0.5) || (p === start.page && l.y >= start.y - 1)) { close(p, l.y - 2); open = null; break outer; }
      if (l.words[0]!.box[0] >= page.w * LEFT) continue;
      const a = ASK.exec(l.text), n = a ? null : l.words.length <= 9 ? NAMED.exec(l.text) : null;
      if (!a && !n) {
        if (GENERAL.test(l.text) && !types.length && !general) { open = general = { n: GENERAL_N, title: l.text, regions: [] }; top = l.y - 2; }
        else if (open && (GENERAL.test(l.text) || (open === general && TYPES.test(l.text)))) { close(p, l.y - 2); open = null; }   // (a general
        continue;                                    //  section after the types ends the type before it)
      }
      const title = titleOf(a ? a[2]! : n![1] ?? n![2]!);
      if (!title || /^(?:other|these|all|the)\b/i.test(title)) continue;
      close(p, l.y - 2);
      open = { n: a?.[1] ?? String.fromCharCode(65 + types.length), title, regions: [] };
      types.push(open);
      top = l.y - 2;
    }
    close(p, page.bottom);
    if (open === general) open = null;               // (the general principles end with their page: AH History's essays'
  }                                                  //  mark-range grids follow on the pages after)
  const used = new Map<string, string[]>();
  if (!types.length) return { types, used };
  if (general?.regions.length) {                     // (every question takes the general principles)
    types.unshift(general);
    for (const q of questions) used.set(`${q.part}_${q.q}`, [GENERAL_N]);
  }
  const keys = types.filter((t) => t !== general).map((t) => [t.n, keyOf(t.title)] as const);
  for (const q of questions) {
    const own = parts.get(`${q.part}_${q.q}`), texts = own?.length ? own.map((x) => x.regions) : [q.regions];
    const found = new Set<string>();
    for (const rs of texts) {
      const text = rs.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" ").toLowerCase().replace(/\s+/g, " ");
      let best: [number, string] | null = null;
      for (const [n, k] of keys) {                // (the type whose command opens a sentence earliest)
        const m = new RegExp(`(?:^|[.?!):;,]\\s+|\\p{Nd}\\.\\s+|\\([a-z]+\\)\\s+)${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "u").exec(text);   // (a
                                                    // sentence's start, or after a lead-in: "For a named area you have studied, explain")
        if (m && (!best || m.index < best[0])) best = [m.index, n];
      }
      if (best) found.add(best[1]);
    }
    if (found.size) used.set(`${q.part}_${q.q}`, [...(used.get(`${q.part}_${q.q}`) ?? []), ...[...found].sort()]);
  }
  // a type no question opens with (its heading names it otherwise: AH History's "Interpretation of two-sources
  // questions", 2016's "The “two-source” question", for "How much do Sources … reveal about differing interpretations")
  // goes to the questions of none whose text holds its title's longest word's stem ("interpret", "source")
  const taken = new Set([...used.values()].flat()), own = (k: string) => (used.get(k) ?? []).some((n) => n !== GENERAL_N);
  for (const t of types) {
    if (t === general || taken.has(t.n)) continue;
    const word = t.title.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 6).sort((a, b) => b.length - a.length)[0];
    if (!word) continue;
    const stem = new RegExp(`\\b${word.slice(0, Math.max(6, word.length - 5))}`);
    for (const q of questions) {
      const k = `${q.part}_${q.q}`;
      if (own(k)) continue;
      if (stem.test(q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" ").toLowerCase())) used.set(k, [...(used.get(k) ?? []), t.n]);
    }
  }
  return { types, used };
}
