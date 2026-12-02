// shared/vocabulary.json read once, with a course's additions (lists appended, maps merged). They reach what reads
// vocabulary(course); the face table (pdf/faces.ts) and the label patterns (index/labels.ts) are the shared file's.

import path from "node:path";
import { isSpace } from "./chars.ts";
import type { Course } from "./course.ts";
import { readJson } from "./json.ts";
import { ROOT } from "./root.ts";

export interface Fixed {
  text: string; where: "start" | "whole" | "anywhere"; until?: string;
  // A direction giving a choice: the question its first number names is answered by one of its lettered parts, or the
  // questions its numbers name by one of A and B.
  choice?: "lettered" | "named";
  // A direction sending the questions its numbers name to the answer pages after the paper's questions.
  pages?: true;
}
interface VocabularyFile {
  faces: { match: string; family: string }[];
  labels: { letter: string; roman: string; capital: string; subroman: string };
  titles: string[][];
  margin: string[];
  fixed: Fixed[];
  acknowledgements: string; choice: string; continued: string; footer: string; sectionHeading: string; headingEnd: string; contents: string;
  workingNote: string;
  references: { files: Record<string, string> };
  index: {
    cover: string; paperTwo: string; paperTwoWith: string; blank: string;
    ends: string; pageEnds: string; section: string; setupHead: string; setupVerbs: string[]; ahead: string;
    answerPage: string;
    questionWord: string;
    alternatives: string;
    grid: string;
    // innerMargin is the column old Higher Physics titles "Inner margin", holding its marks by part.
    maxMark: string; innerMargin: string;
    schemeCover: string;
  };
  // The stamp scotpapers.com prints in a page's margin: its first words, the site it names, its last word.
  stamp: { start: string; site: string; end: string };
  commands: {
    after: string[];
    families: Record<string, { verbs: [string, string][]; after?: string[] }>;
  };
}
type Patterns = "acknowledgements" | "footer" | "sectionHeading" | "headingEnd" | "contents" | "workingNote";
export interface Vocabulary extends VocabularyFile {
  // whole matches the phrase and nothing more, for a phrase printed over two rows.
  fixedPatterns: { entry: Fixed; re: RegExp; whole: RegExp }[];
  choicePatterns: { entry: Fixed; re: RegExp }[];
  pagesPatterns: RegExp[];
  anyFixed: RegExp;
  titleWords: string[][];
  // Lets most rows be rejected with one lookup, since they contain none of the title words.
  titleSet: Set<string>;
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

export const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/**
 * A phrase's compact text as a pattern: # is a number, @ a letter, and any dash matches any dash or a minus (Higher
 * Mathematics 2015 prints "Total marks − 60").
 */
function phrase(entry: Fixed, numbers = false): RegExp {
  const body = [...compact(entry.text)].map((c) => c === "#" ? (numbers ? "(\\d+)" : "\\d+") : c === "@" ? "[a-z]" : "—–―-".includes(c) ? "[—–―−-]"
    : escaped(c)).join("");
  return new RegExp(entry.where === "start" ? `^${body}` : entry.where === "whole" ? `^${body}$` : body);
}

/** The file's patterns write \d for a digit; JavaScript's \d is ASCII only, so it is widened to any decimal digit. */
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
    // A direction to the answer pages can follow another on its row (Higher Environmental Science 2019), so these match
    // anywhere in it.
    pagesPatterns: file.fixed.filter((entry) => entry.pages).map((entry) => phrase({ ...entry, where: "anywhere" }, true)),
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

/**
 * Gives the kind and the numbers the #s matched, in order ("[Now attempt either question 29(a) OR 29(b)]": lettered, 29
 * and 29), or null when the row holds no choice direction.
 */
export function choiceNamed(v: Vocabulary, c: string): { kind: "lettered" | "named"; numbers: number[] } | null {
  for (const p of v.choicePatterns) {
    const m = p.re.exec(c);
    if (m) return { kind: p.entry.choice!, numbers: m.slice(1).map(Number) };
  }
  return null;
}

/**
 * Gives the question numbers a direction sends to the answer pages ("Write your answers to questions 9 and 10 on the
 * following pages": 9 and 10), or null.
 */
export function pagesNamed(v: Vocabulary, c: string): number[] | null {
  for (const re of v.pagesPatterns) {
    const m = re.exec(c);
    if (m) return m.slice(1).map(Number);
  }
  return null;
}

/**
 * Matches a phrase two rows print together, only when both rows' text is the whole of it (old Higher Geography's "DO
 * NOT ANSWER THIS QUESTION IF YOU HAVE / ALREADY ANSWERED QUESTION 5").
 */
export function matchFixedWhole(v: Vocabulary, c: string): Fixed | null {
  return v.fixedPatterns.find((p) => p.whole.test(c))?.entry ?? null;
}

/**
 * Reads a line setting up several questions ("Questions 24 and 25 refer to …", "In your answers to Questions 8, 9 and
 * 10 you should …"): the head word, two or more numbers joined by "and", "to" and commas, then a set-up verb. words
 * holds the head and those after it on its line, then the next line's first, since the verb may wrap. Gives the
 * numbers, else null. Shared by the index's setUp and furniture's section chain.
 */
export function setUpNumbers(v: Vocabulary, words: readonly string[]): number[] | null {
  const ix = v.index;
  if (words[0]?.toLowerCase() !== ix.setupHead.toLowerCase()) return null;
  const nums: number[] = [];
  let range = false, j = 1;
  for (; j < words.length && /^(?:and|to|,|\p{Nd}{1,2},?)$/u.test(words[j]!); j++) {
    const t = words[j]!.replace(/,$/, "");
    if (t === "to") range = true;
    else if (/^\p{Nd}+$/u.test(t)) { const n = Number(t); if (range && nums.length) for (let q = nums[nums.length - 1]! + 1; q <= n; q++) nums.push(q); else nums.push(n); range = false; }
  }
  return nums.length >= 2 && j < words.length && ix.setupVerbs.includes(words[j]!) ? nums : null;
}

// A title of LONG_TITLE words or more may print MIDDLE_WORDS or more of its middle words on a line of their own.
const LONG_TITLE = 6, MIDDLE_WORDS = 3;

export function matchTitles(v: Vocabulary, words: readonly string[]): boolean {
  const low = words.map((w) => w.toLowerCase());
  if (!low.length || !low.every((w) => v.titleSet.has(w))) return false;
  const can = new Uint8Array(low.length + 1);
  can[0] = 1;
  for (let i = 0; i < low.length; i++) {
    if (!can[i]) continue;
    for (const t of v.titleWords) {
      for (let a = 0; a < t.length; a++) for (let b = a + 1; b <= t.length; b++) {
        // A title may appear whole, as its first words or its last words; a long one's middle words too, set over three
        // lines ("General Marking / Instructions for this type / of question", N5 Geography 2016's scheme).
        if (a > 0 && b < t.length && !(t.length >= LONG_TITLE && b - a >= MIDDLE_WORDS)) continue;
        const n = b - a;
        if (i + n <= low.length && t.slice(a, b).every((w, k) => w === low[i + k])) can[i + n] = 1;
      }
    }
  }
  return can[low.length] === 1;
}
