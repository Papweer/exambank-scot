// A scheme's marking principles by question type (docs/converter/2_index.md, "Marking principles"): the social subjects' schemes set out, before their questions, what each type of
// question is marked for ("A  Questions that ask candidates to Describe . . . (4–6 marks)", "D  For questions that ask
// candidates to Explain the reasons . . .", "Describe questions", "'How fully . . .' question (12 marks)"), and every
// row of the scheme depends on them. Each type's block runs from its heading to the next type's, or to where the
// questions' instructions begin; a question uses the types its parts' commands open with. A scheme marking by type
// prints its general principles before the types ("General marking principles for Higher History", (a)-(h)): their
// block, from that heading to the first type's (or a heading introducing the types or another section, or its page's
// foot), is one more, "general", which every question takes (the builder prints it once, at the front). A scheme with a
// types heading whose types no ASK or NAMED heading names (Higher Geography 2015-18's "Explain", "Analyse") is read
// again, a bold line of BOLD_WORDS words at most under that heading naming a type.
//   readPrinciples(ms, start, questions, parts, ix, after?) -> { types: Principle[], used: Map<"part_q", string[]> }:
//   from the scheme's first page to its questions' start (scheme.ts: their heading, else the first question's number);
//   where that finds none, `after`: between the left-out questions' schemes and the first kept one's (index/run.ts)
//   readGrid(ms, opens, stops) -> Region[]: an essay's grid (course.json's essays name the words its page opens with)
//   typesUsed(questions, types) -> Map<question, string[]>: the types each question takes (the site export links a
//   paper printing none to its course revision's: tools/export-site.ts)

import { strip } from "../core/chars.ts";
import { empty, rowRuleAbove, wordsIn, type IxDoc, type IxPage, type IxWord } from "./doc.ts";
import type { Question, Region } from "./questions.ts";

export interface Principle { n: string; title: string; regions: Region[] }

const ASK = /^(?:(?:([A-H])|[ivx]+\.)\s+)?(?:For\s+)?questions\s+that\s+ask(?:\s+candidates\s+to)?\s+(.+)$/i;   // (N5 Classical Studies numbers them "i.")
const TYPE_TABLE = /^Question\s+type\b/i;             // (AH Classical Studies: a table a type, "Question type —" over its name (2016-19, none), its
const COMMAND = /^Questions\s+that\s+(?:begin|ask\s+candidates\s+to)\s+[‘'“"]([^’'”".…]+)/i;   //  command under them, its grid beside: the command says which questions)
const ESSAYS = /^(?:Section\s+\p{Nd}|Part\s+[A-Z])\s*[—–-]\s*(?:\p{Nd}+\s+marks?\s+)?essay\b/iu;   // (the types' tables end there: AH Classical Studies' Part B)
const NAMED = /^(?:The\s+)?(?:[‘'"“]([^’'"”]+)[’'"”]|([A-Z][^.\s]*(?:\s+[^.\s]+){0,3}?)(?:\s*(?:\.\s*){3})?)\s+(?:questions?|items?)(?:\s*\(\d+\s*marks?\))?$/;   // (four
                                    // words at most, or a name in quotes: "‘How fully . . .’ question", "The “how fully” question";
                                    // an old scheme's "Source Evaluation items")
const MARKED = /\s*\d+\s*marks?$/i;   // (a line ending with its marks: a type's command under its heading)
const STOP = /^(?:Part\s+\p{L}+:\s+)?(?:Detailed\s+|Specific\s+)?[Mm]arking\s+[Ii]nstructions?\s+for\s+each\s+[Qq]uestion$/u;   // (the heading's line, its first word a capital: a sentence naming them is none)
const GENERAL = /^(?:Part\s+\p{L}+:\s+)?General\s+marking\s+(?:advice|principles|instructions)\b/iu;   // (AH History 2016-18's
                                    // "General marking advice" after the types; old Higher History's "Part One: General
                                    // Marking Principles for …" then "GENERAL MARKING ADVICE: …" before them, one block; a
                                    // type's own bold lines, "Eg", "Historical context", end none; a heading, its first
                                    // letter a capital: never a sentence's "general marking principles and …" wrapped)
const heading = (t: string) => GENERAL.test(t) && /^\p{Lu}/u.test(t);
const ASK_LINES = 3;                // lines under a type's heading its command may print on, its marks at its end
const TYPES = /^Marking (?:principles|instructions) for each (?:question )?type\b/i;   // (the types' own heading: ends the
                                    // general principles; under it, a scheme naming none of its types as ASK or NAMED does
                                    // names them in bold lines of a few words: Higher Geography 2015-18's "Explain")
const OTHER = /^Marking principles:/i;   // (another section's heading, AH History's "Marking principles: 25 mark essay
                                    // questions" on the general principles' page from 2021: ends them)
const BOLD_WORDS = 4;               // words at most in a type's bold heading line
export const GENERAL_N = "general";
const LEFT = 0.2;                   // of the width: a type's heading starts left of this

/** a type's title from its heading's words: up to its marks or comma, a placeholder's dots dropped ("Explain the
 *  reasons", "How fully does a given source explain", Higher History's "How much do Sources . . . reveal about
 *  differing interpretations of") */
const titleOf = (t: string) => t.replace(/\s*(?:\.\s*){2,}/g, " ").replace(/\s*\(\d.*$/, "").replace(/,.*$/, "").replace(/[‘’'"]/g, "").trim();

/** the words a part's command opens with that name a type: its title's first two words, "explain" alone where the
 *  title is one word; each alternative it lists its own ("To what extent or How important or How successful": N5
 *  History from 2019) */
const keysOf = (title: string) => title.split(/\s+or\s+(?=\p{Lu})/u).flatMap((t) => {
  const [a = "", b = ""] = t.toLowerCase().replace(/^(?:candidates\s+to\s+)/, "").split(/\s+/);
  return b.split("/").map((w) => `${a} ${w}`.trim());   // ("How fully/far does Source D …": "how fully", "how far")
});

function lines(page: IxPage): { y: number; text: string; words: IxWord[] }[] {
  const ws = page.words.filter((w) => strip(w.text)).sort((a, b) => (a.box[1] + a.box[3]) / 2 - (b.box[1] + b.box[3]) / 2 || a.box[0] - b.box[0]), out: IxWord[][] = [];
  for (const w of ws) {
    const last = out[out.length - 1];
    if (last && Math.abs((w.box[1] + w.box[3]) / 2 - (last[0]!.box[1] + last[0]!.box[3]) / 2) <= 3) last.push(w); else out.push([w]);
  }
  return out.map((l) => l.sort((a, b) => a.box[0] - b.box[0])).map((l) => ({ y: Math.min(...l.map((w) => w.box[1])), text: l.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim(), words: l }));
}

/** of the types given, the one whose command opens a sentence of the text earliest (or follows a lead-in's comma: "For
 *  a named area you have studied, explain"), or stands capitalised after no letter where nothing ends the sentence
 *  before it (a heading's "Question 6 Explain", a mark read before its line's "8 Explain", "Look at Diagram Q3 Explain"),
 *  its n; null where none does */
function openingType(text: string, types: readonly { n: string; title: string }[]): string | null {
  const t = text.replace(/\s+/g, " "), lower = t.toLowerCase();
  let best: [number, string, number] | null = null;   // (at one place, the longer name: N5 Classical Studies' "Describe a theme …" over "Describe")
  for (const { n, title } of types) for (const k of keysOf(title)) {
    const e = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const m of [new RegExp(`(?:^|[.?!):;,]\\s+|\\p{Nd}\\.\\s+|\\([a-z]+\\)\\s+)${e}\\b`, "u").exec(lower),
      new RegExp(`(?<!\\p{L})${e.charAt(0).toUpperCase()}${e.slice(1)}\\b`, "u").exec(t)])
      if (m && (!best || m.index < best[0] || (m.index === best[0] && k.length > best[2]))) best = [m.index, n, k.length];
  }
  return best?.[1] ?? null;
}

/** the types each question takes, by its key: those its parts' commands open with (openingType), else its whole text's
 *  (a stem's command over its parts: "and other information from the sources, discuss: (a) …; and (b) …"); then a type
 *  no question opens with (its heading names it otherwise: AH History's "Interpretation of two-sources questions",
 *  2016's "The “two-source” question", for "How much do Sources … reveal about differing interpretations") goes to the
 *  questions of none whose text holds its title's longest word's stem ("interpret", "source") */
export function typesUsed(questions: readonly { k: string; parts: readonly string[]; text: string }[], types: readonly { n: string; title: string }[]): Map<string, string[]> {
  const used = new Map<string, string[]>();
  for (const q of questions) {
    const found = new Set(q.parts.map((t) => openingType(t, types)).filter((n) => n !== null));
    if (!found.size) { const n = openingType(q.text, types); if (n) found.add(n); }
    if (found.size) used.set(q.k, [...found].sort());
  }
  const taken = new Set([...used.values()].flat());
  for (const t of types) {
    if (taken.has(t.n)) continue;
    const word = t.title.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 6).sort((a, b) => b.length - a.length)[0];
    if (!word) continue;
    const stem = new RegExp(`\\b${word.slice(0, Math.max(6, word.length - 5))}`);
    for (const q of questions) if (!used.has(q.k) && stem.test(q.text.toLowerCase())) used.set(q.k, [...(used.get(q.k) ?? []), t.n]);
  }
  return used;
}

/** a type's table: its name, the lines under "Question type —" in its first column (two where it wraps), and the command
 *  the column's words open with */
function tableType(head: { words: IxWord[] }, under: readonly { words: IxWord[] }[], page: IxPage): { title: string; command: string | undefined } | null {
  const right = [head, ...under.slice(0, 2)].flatMap((l) => l.words).find((w) => /^(?:Max|Overall)$/.test(w.text))?.box[0] ?? page.w * 0.33;   // (its marks column's)
  const own = (l: { words: IxWord[] }) => { const ws = l.words.filter((w) => w.box[2] < right), end = ws.findIndex((w) => /^\p{Nd}+$/u.test(w.text)); return end < 0 ? ws : ws.slice(0, end); };   // (to its row's marks)
  const column = under.map((l) => own(l).map((w) => w.text).join(" ")).filter((t) => t && !/^marks?$/i.test(t));   // ("Overall mark"'s second line)
  if (!column.length) return null;
  const named = !/^Questions\b/.test(column[0]!), said = COMMAND.exec(column.slice(named ? 1 : 0, 6).join(" ").replace(/\s+/g, " "))?.[1]?.replace(/\s+\p{Lu}.*$/u, "").trim();   // (a grid's word on its line)
  const command = said && `${said[0]!.toUpperCase()}${said.slice(1)}`;
  if (!named) return command ? { title: command, command: undefined } : null;
  return { title: [column[0]!, ...(/^Questions\b/.test(column[1] ?? "Questions") ? [] : [column[1]!])].join(" ").trim(), command };
}

/** an essay's grid: the first page whose first line opens with one of the words given, and the pages after it turned the
 *  same way, to the questions (their heading, or a page of theirs: stops) */
export function readGrid(ms: Pick<IxDoc, "pages" | "page">, opens: readonly string[], stops: ReadonlySet<number>): Region[] {
  const out: Region[] = [];
  for (let p = 0; p < ms.pages; p++) {
    const page = ms.page(p), ls = lines(page), first = ls[0];
    if (!first) continue;
    if (!out.length && !opens.some((o) => first.text.startsWith(o))) continue;
    if (out.length && (page.w > page.h !== ms.page(p - 1).w > ms.page(p - 1).h || stops.has(p) || ls.some((l) => STOP.test(l.text)))) break;
    const rule = rowRuleAbove(page, first.y, 30, first.words[0]!.box[0]);   // (its table's top)
    out.push({ page: p, rect: [0, Math.min(page.top, rule !== null ? rule - 1 : first.y - 2), page.w, page.bottom] });
  }
  return out;
}

export function readPrinciples(ms: IxDoc, start: { page: number; y: number }, questions: readonly Question[], parts: ReadonlyMap<string, { label: string; regions: Region[] }[]>, ix: IxDoc,
  after?: { from: { page: number; y: number }; to: { page: number; y: number } }): { types: Principle[]; used: Map<string, string[]> } {
  let types: Principle[] = [], typesAt: { p: number; y: number } | null = null;
  let open: Principle | null = null, general: Principle | null = null, top = 0, ask: Principle | null = null, below = 0;
  const asks = new Map<string, string>();            // (a type's command as its heading's next line prints it, "How useful
                                                     //  is Source A as evidence of… 5 marks": old Higher History's "Source
                                                     //  Evaluation items")
  const close = (p: number, y: number) => {          // (a block's region holding only furniture, the strip between a page's
    if (open && y > top + 1 && !empty(ms, p, [0, top, ms.page(p).w, y], false)) open.regions.push({ page: p, rect: [0, top, ms.page(p).w, y] });
  };                                                 //  top and the next type's heading, is none)
  /** a bold line of a few words under the types' heading, no stop at its end: a type named that way (the bold pass) */
  const boldHead = (p: number, l: { y: number; text: string; words: IxWord[] }) => typesAt !== null && (p > typesAt.p || l.y > typesAt.y)
    && l.words.length <= BOLD_WORDS && l.words.every((w) => w.bold) && !/[.:;,]$/.test(l.text) ? l.text : null;
  const windows = [{ from: { page: 0, y: -Infinity }, to: start }, ...(after ? [after] : [])];   // (the principles before the
  for (const { from, to } of windows) for (const bold of [false, true]) {   // questions; where none, before the first one kept,
    if (types.length || (bold && !typesAt)) break;                         // after the schemes left out: old Higher History's
    types = []; open = general = ask = null; top = 0; asks.clear();        // Paper 2, after Paper 1's essays)
    outer: for (let p = from.page; p <= to.page && p < ms.pages; p++) {
      const page = ms.page(p);
      top = open ? page.top : 0;
      const ls = lines(page);
      for (const [li, l] of ls.entries()) {
        const stop = STOP.test(l.text) && l.words[0]!.box[0] < page.w * 0.5;   // (a page's heading, over its content: N5 Health and Food Technology's, its table under it)
        if (!stop && ((l.y < page.top - 1 && !TYPE_TABLE.test(l.text)) || l.y >= page.bottom) || (p === from.page && l.y < from.y)) continue;   // (a type's table atop a page,
                                                       // its title row repeated there, is no page furniture: AH Classical Studies 2016)
        if (stop || (p === to.page && l.y >= to.y - 1) || (types.length && ESSAYS.test(l.text))) { close(p, l.y - 2); open = null; break outer; }
        if (ask && MARKED.test(l.text)) { asks.set(ask.n, l.text.replace(MARKED, "")); ask = null; }
        else if (ask && ++below >= ASK_LINES) ask = null;
        if (l.words[0]!.box[0] >= page.w * LEFT) continue;
        const a = bold || l.text.endsWith(":") ? null : ASK.exec(l.text), b = bold ? boldHead(p, l) : null;   // (a line ending ":" is a sentence wrapped there: the
                                                       // sciences' general principle (p), "… questions that ask candidates to:")
        const table = bold || a || !TYPE_TABLE.test(l.text) ? null : tableType(l, ls.slice(li + 1), page);
        const n = bold || a || table || l.words.length > 9 ? null : NAMED.exec(l.text);
        if (!a && !n && !b && !table) {
          if (TYPES.test(l.text)) typesAt ??= { p, y: l.y };
          if (heading(l.text) && !types.length && !general) { open = general = { n: GENERAL_N, title: l.text, regions: [] }; top = l.y - 2; }
          else if (open && ((heading(l.text) && open !== general) || (open === general && (TYPES.test(l.text) || OTHER.test(l.text))))) { close(p, l.y - 2); open = null; }   // (a
          continue;                                    //  general section after the types ends the type before it)
        }
        const title = b ?? table?.title ?? titleOf(a ? a[2]! : n![1] ?? n![2]!);
        if (!title || /^(?:\p{Nd}|(?:other|these|all|the)\b)/iu.test(title)) continue;   // (a number: a table's grid on its line, its command's)
        const edge = table ? (() => { const r = rowRuleAbove(page, l.y, 30, l.words[0]!.box[0]); return r !== null ? r - 1 : l.y - 2; })() : l.y - 2;
        close(p, edge);
        open = { n: a?.[1] ?? String.fromCharCode(65 + types.length), title, regions: [] };
        types.push(open);
        if (table?.command) asks.set(open.n, table.command);
        ask = table ? null : open; below = 0;
        top = edge;
      }
      close(p, page.bottom);
      if (open === general) open = null;               // (the general principles end with their page: AH History's essays'
    }                                                  //  mark-range grids follow on the pages after)
  }
  const used = new Map<string, string[]>();
  if (!types.length) return { types, used };
  if (general?.regions.length) {                     // (every question takes the general principles)
    types.unshift(general);
    for (const q of questions) used.set(`${q.part}_${q.q}`, [GENERAL_N]);
  }
  const text = (rs: readonly Region[]) => rs.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" ");
  const linked = typesUsed(questions.map((q) => ({ k: `${q.part}_${q.q}`, parts: (parts.get(`${q.part}_${q.q}`) ?? []).map((x) => text(x.regions)), text: text(q.regions) })),
    types.filter((t) => t !== general).map((t) => ({ n: t.n, title: [t.title, asks.get(t.n)].filter(Boolean).join(" or ") })));
  for (const [k, ns] of linked) used.set(k, [...(used.get(k) ?? []), ...ns]);
  return { types, used };
}
