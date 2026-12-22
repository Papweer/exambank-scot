// The vocabulary (docs/converter/1_reading.md, "The vocabulary"): shared/vocabulary.json typed and read once, with a
// course's additions (its course.json "vocabulary": lists appended, maps merged), and the matchers the stages share.
//   vocabulary(course?) -> Vocabulary (a course's additions reach what reads vocabulary(course): furniture, the index's
//     phrases, the footer line; the face table, pdf/faces.ts, and the label patterns, index/labels.ts, are the shared
//     file's)
//   compact(text): spaces dropped, lower case; escaped(text): as a regular expression's literal
//   matchFixed(v, compact) -> the fixed phrase a row's compact text matches, or null
//   choiceNamed(v, compact) -> a choice direction's kind and the question numbers it names, where the row starts with one
//   pagesNamed(v, compact) -> the question numbers a direction sends to the answer pages after the questions, where a
//     row holds one
//   matchTitles(v, words) -> the words split wholly into titles, a title's first or last words counting as its line (a
//     long title's middle words too)
//   v.re: the file's regular expressions compiled (\d any digit)

import path from "node:path";
import { isSpace } from "./chars.ts";
import type { Course } from "./course.ts";
import { readJson } from "./json.ts";
import { ROOT } from "./root.ts";

export interface Fixed {
  text: string; where: "start" | "whole" | "anywhere"; until?: string;
  choice?: "lettered" | "named";                  // (a direction giving a choice: the question its first number names answered
                                                  //  by one of its lettered parts, or those its numbers name by one of A and B)
  pages?: true;                                   // (a direction sending the questions its numbers name to the answer pages
}                                                 //  after the paper's questions: "… on the following pages", or in its next
                                                  //  sentence, Higher Environmental Science 2016-18's)
interface VocabularyFile {
  faces: { match: string; family: string }[];
  labels: { letter: string; roman: string; capital: string; subroman: string };
  titles: string[][];
  margin: string[];
  fixed: Fixed[];
  acknowledgements: string; choice: string; continued: string; footer: string; sectionHeading: string; headingEnd: string; contents: string;
  workingNote: string;
  references: { files: Record<string, string> };   // the installed fonts the run compares against (core/fonts.ts)
  index: {                                        // the index's phrases: regular expressions on a
    cover: string; paperTwo: string; paperTwoWith: string; blank: string;   // page's or a line's words
    ends: string; pageEnds: string; section: string; setupHead: string; setupVerbs: string[]; ahead: string;
    answerPage: string;                           // an answer page's heading, its furniture's words ("SPACE FOR ANSWERS")
    answerArea: string;                           // the heading of a page answering the task before it ("ANSWER SPACE")
    howTo: string;                                // a lead saying how its section's questions are answered (studies.ts)
    questionWord: string;                         // a heading's word before its number, "Question 3" (questions.ts, G13)
    alternatives: string;                         // a question answered by one of its alternatives, "Attempt either A or B"
    grid: string;                                 // an answer grid's page of instructions, its sample question
    maxMark: string; innerMargin: string;         // a scheme's Max mark column's title, compact (index/doc.ts, schemegrid.ts);
                                                  // old Higher Physics' "Inner margin", its marks by part (doc.ts)
    schemeCover: string;                          // a word of Paper 2's scheme cover, beside paperTwo (scheme.ts)
    translate: string;                            // a rubric whose passage is one question, translated whole (questions.ts)
    writeTask: string;                            // a piece of writing's length, "120–150 words": the end of a task numbered by none (questions.ts)
    leadIn: string;                               // a line over a question's number sending the reader to its material (questionregions.ts)
  };                                              // (docs/converter/2_index.md, "Questions")
  stamp: { start: string; site: string; end: string };   // the copy's stamp in a page's margin (scotpapers.com's): its
                                                  // first words, the site it names, its last word
  commands: {                                     // the site's command words by subject family (tools/sitequestion.ts)
    after: string[];
    families: Record<string, { verbs: [string, string][]; after?: string[] }>;
  };
}
type Patterns = "acknowledgements" | "footer" | "sectionHeading" | "headingEnd" | "contents" | "workingNote";
export interface Vocabulary extends VocabularyFile {
  fixedPatterns: { entry: Fixed; re: RegExp; whole: RegExp }[];   // (whole: the phrase and nothing more, for one over two rows)
  choicePatterns: { entry: Fixed; re: RegExp }[];  // the choice directions, each # a group
  pagesPatterns: RegExp[];                        // the directions to the answer pages, anywhere in a row, each # a group
  anyFixed: RegExp;                               // any of them (most rows match none)
  titleWords: string[][];                         // titles, lower case
  titleSet: Set<string>;                          // every title's words, lower case (most rows have one in none)
  re: Record<Patterns, RegExp>;
}

const FILE = path.join(ROOT, "shared", "vocabulary.json");
let shared: VocabularyFile | null = null;
const built = new Map<string, Vocabulary>();

export function compact(text: string): string {
  let out = "";
  for (const c of text) if (!isSpace(c)) out += c;
  return out.toLowerCase();
}

/** text as a regular expression's literal */
export const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** a phrase's compact text as a pattern: # a number, @ a letter, a dash any dash (a minus too: Higher Mathematics 2015's
 *  "Total marks − 60") */
function phrase(entry: Fixed, numbers = false): RegExp {
  const body = [...compact(entry.text)].map((c) => c === "#" ? (numbers ? "(\\d+)" : "\\d+") : c === "@" ? "[a-z]" : "—–―-".includes(c) ? "[—–―−-]"
    : escaped(c)).join("");
  return new RegExp(entry.where === "start" ? `^${body}` : entry.where === "whole" ? `^${body}$` : body);
}

/** a pattern of the file's in JavaScript's: \d is any decimal digit there */
const digitPattern = (src: string) => new RegExp(src.replace(/\\d/g, "\\p{Nd}"), "u");

function merge<T>(base: T, add: unknown): T {
  if (Array.isArray(base) && Array.isArray(add)) return [...base, ...add] as T;
  if (base && typeof base === "object" && add && typeof add === "object") {
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    for (const [k, v] of Object.entries(add)) out[k] = k in out ? merge(out[k], v) : v;
    return out as T;
  }
  return (add ?? base) as T;
}

export function vocabulary(course?: Course): Vocabulary {
  const key = course?.id ?? "";
  let v = built.get(key);
  if (v) return v;
  shared ??= readJson<VocabularyFile>(FILE);
  const file = merge(shared, course?.config.vocabulary);
  v = {
    ...file,
    fixedPatterns: file.fixed.map((entry) => ({ entry, re: phrase(entry), whole: phrase({ ...entry, where: "whole" }) })),
    anyFixed: new RegExp(file.fixed.map((entry) => `(?:${phrase(entry).source})`).join("|")),
    choicePatterns: file.fixed.filter((entry) => entry.choice).map((entry) => ({ entry, re: phrase(entry, true) })),
    pagesPatterns: file.fixed.filter((entry) => entry.pages).map((entry) => phrase({ ...entry, where: "anywhere" }, true)),   // (after
                                                    // another direction on its row: Higher Environmental Science 2019's)
    titleWords: file.titles.map((t) => t.map((w) => w.toLowerCase())),
    titleSet: new Set(file.titles.flat().map((w) => w.toLowerCase())),
    re: Object.fromEntries((["acknowledgements", "footer", "sectionHeading", "headingEnd", "contents", "workingNote"] as const)
      .map((k) => [k, digitPattern(file[k])])) as Record<Patterns, RegExp>,
  };
  built.set(key, v);
  return v;
}

export function matchFixed(v: Vocabulary, c: string): Fixed | null {
  return v.anyFixed.test(c) ? v.fixedPatterns.find((p) => p.re.test(c))?.entry ?? null : null;
}

/** a choice direction a row's compact text matches: its kind and the numbers its #s matched, in order ("[Now attempt
 *  either question 29(a) OR 29(b)]": lettered, 29 and 29), else null */
export function choiceNamed(v: Vocabulary, c: string): { kind: "lettered" | "named"; numbers: number[] } | null {
  for (const p of v.choicePatterns) {
    const m = p.re.exec(c);
    if (m) return { kind: p.entry.choice!, numbers: m.slice(1).map(Number) };
  }
  return null;
}

/** the questions a direction a row's compact text holds sends to the answer pages after the paper's questions
 *  ("Write your answers to questions 9 and 10 on the following pages": 9 and 10), else null */
export function pagesNamed(v: Vocabulary, c: string): number[] | null {
  for (const re of v.pagesPatterns) {
    const m = re.exec(c);
    if (m) return m.slice(1).map(Number);
  }
  return null;
}

/** the phrase two rows print together, the text of both its whole and nothing more (old Higher Geography's "DO NOT ANSWER
 *  THIS QUESTION IF YOU HAVE / ALREADY ANSWERED QUESTION 5") */
export function matchFixedWhole(v: Vocabulary, c: string): Fixed | null {
  return v.fixedPatterns.find((p) => p.whole.test(c))?.entry ?? null;
}

/** G8's grammar, a line setting up several questions ("Questions 24 and 25 refer to …", "In your answers to Questions 8, 9
 *  and 10 you should …", ESOL's "Questions 5–7: Choose …"): from its head word, two numbers or more ("and", "to", a dash
 *  and commas between), then a set-up verb, a colon or the first of them numbered under it (N5 ESOL 2023's "Questions
 *  19–20" alone on its line over "19.") -> the numbers, else null. words: the head's and those after it on
 *  its line, then the next line's first (the verb may wrap); shared by the index's setUp and furniture's section chain,
 *  which keeps such a line */
export function setUpNumbers(v: Vocabulary, words: readonly string[]): number[] | null {
  const ix = v.index;
  if (words[0]?.toLowerCase() !== ix.setupHead.toLowerCase()) return null;
  const ts = words.slice(1).flatMap((w) => w.split(/([–−-])/u).filter(Boolean)), nums: number[] = [];
  let range = false, colon = false, j = 0;
  for (; j < ts.length && !colon && /^(?:and|to|[–−-]|,|\p{Nd}{1,2}[,:]?)$/u.test(ts[j]!); j++) {
    const t = ts[j]!.replace(/[,:]$/, "");
    colon = ts[j]!.endsWith(":");
    if (t === "to" || /^[–−-]$/u.test(t)) range = true;
    else if (/^\p{Nd}+$/u.test(t)) { const n = Number(t); if (range && nums.length) for (let q = nums[nums.length - 1]! + 1; q <= n; q++) nums.push(q); else nums.push(n); range = false; }
  }
  const next = ts[j] ?? "";
  return nums.length >= 2 && (colon || ix.setupVerbs.includes(next) || next === `${nums[0]}.`) ? nums : null;
}

const LONG_TITLE = 6, MIDDLE_WORDS = 3;   // words: a title this long may print its middle words on a line of their own, this many

export function matchTitles(v: Vocabulary, words: readonly string[]): boolean {
  const low = words.map((w) => w.toLowerCase());
  if (!low.length || !low.every((w) => v.titleSet.has(w))) return false;
  const can = new Uint8Array(low.length + 1);           // can[i]: the first i words split into titles
  can[0] = 1;
  for (let i = 0; i < low.length; i++) {
    if (!can[i]) continue;
    for (const t of v.titleWords) {
      for (let a = 0; a < t.length; a++) for (let b = a + 1; b <= t.length; b++) {
        if (a > 0 && b < t.length && !(t.length >= LONG_TITLE && b - a >= MIDDLE_WORDS)) continue;   // (a title whole, its first
                                                    // words, or its last words; a long one's middle words too, set over three
                                                    // lines: "General Marking / Instructions for this type / of question", N5
                                                    // Geography 2016's scheme)
        const n = b - a;
        if (i + n <= low.length && t.slice(a, b).every((w, k) => w === low[i + k])) can[i + n] = 1;
      }
    }
  }
  return can[low.length] === 1;
}
