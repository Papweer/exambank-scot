// Part labels (docs/converter/2_index.md, "Part labels"): tokens in a region that start a
// line in the label column, the rules that drop a figure's letters, callouts and stray romans, the ninth letter, a
// scheme's reprinted, ranged and stacked labels, and the tree they make.
//   classifyLabel(text, x, W, scheme, column, alts) -> [letter, roman] | null ("(a)", "(ii)", "(a)(ii)", "(A)", "(I)"; a
//     scheme's bare "a" and "ii" in its label columns; a question's alternatives, bare "A" and "B", as letters); a
//     capital comes back as [null, "A"]
//   labelsIn(page, rect, scheme, alts) -> Label[]; readingOrder; buildTree(found) -> TreePart[]
//   alternativesOf(course, q) -> the letters of "Attempt either A or B", or null; isAlternative(label)

import { isLower, isUpper, strip } from "../core/chars.ts";
import { midY, type Box } from "../core/geom.ts";
import { vocabulary } from "../core/vocabulary.ts";
import type { Course } from "../core/course.ts";
import { inNotes, wordsIn, type IxPage, type IxWord } from "./doc.ts";
import type { Region } from "./questions.ts";

export interface Label { y: number; x: number; letter: string | null; roman: string | null; box: Box | null; text: string | null; numbered?: true }
export interface Found extends Label { seg: number }
export interface TreePart { label: string; parent: string | null; seg: number; y: number; box: Box | null; text: string | null; introOnly?: boolean }

const v = vocabulary().labels, CONTINUED = new RegExp(`^\\(?${vocabulary().continued}\\)?$`);
const LETTER = new RegExp(`^\\((${v.letter})\\)$`), CAP = new RegExp(`^\\((${v.capital})\\)$`), SUBCAP = new RegExp(`^\\((${v.subroman})\\)$`);
const ROMAN = new RegExp(`^\\((${v.roman})\\)$`), BOTH = new RegExp(`^\\((${v.letter})\\)\\((${v.roman})\\)$`);
export const LETTERS = ["a", "b", "c", "d", "e", "f", "g", "h"];   // (the vocabulary's letter and roman, as lists: a
export const ROMANS = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix"];   //  range's members, a label's kind; the tenth letter, bracketed, is no bare "j")
const BARE_LETTER = new RegExp(`^[${LETTERS.join("")}]$`), BARE_ROMAN = new RegExp(`^(${v.roman})$`);
const MARK_ALONE = /^\p{Nd}{1,2}$/u;
const STRAY = new Set(["`", "'", "‘", "’", "´"]);   // stray marks a scheme's question column can hold
const TOTALS = /^\(?\p{Nd}{1,2}(?:,\s*\p{Nd}{1,2})*,?\)?$/u;     // a question's marks as an old scheme prints them
export const LETTER_X = 4.0;        // pt: a label within this of the letters' column stands as a letter does
const noSpace = (t: string) => t.replace(/\s+/g, "");

const EITHER: ReadonlySet<string> = new Set(["A", "B"]);
/** the letters of a question's alternatives, a candidate answering one: those a rubric gave it (`either`: "Questions 9 and
 *  10 each contain a choice", printed above it) or its own text names ("Attempt either A or B"), or null */
export function alternativesOf(course: Course, q: { text?: string; either?: boolean }): ReadonlySet<string> | null {
  if (q.either) return EITHER;
  const m = new RegExp(vocabulary(course).index.alternatives).exec(q.text ?? "");
  return m ? new Set([m[1]!, m[2]!]) : null;
}

/** a part of a question's alternatives: its top-level label a capital ("A", "B.ii"), which no other part has */
export const isAlternative = (label: string): boolean => /^[A-Z]$/.test(label.split(".")[0]!);

export function classifyLabel(token: string, x: number, W: number, scheme: boolean, column: [number, number] | null = null,
  alts: ReadonlySet<string> | null = null): [string | null, string | null] | null {
  let t = noSpace(token).replaceAll("\u000b", "(").replaceAll("\u000c", ")");   // (control codes for the brackets)
  if (scheme && /^I(i{1,2}|v)$/.test(t)) t = t.toLowerCase();                       // ("Ii" for ii: old AH 2010's)
  if (scheme) t = t.replace(/^\p{Nd}{1,2}(?=\()/u, "").replace(/(?<=\))\.$/, "");   // ("1(a)", "5(a).": glued to its number, Higher Mathematics 2015 MS)
  let m = BOTH.exec(t);
  if (m) return [m[1]!, m[2]!];
  if ((m = LETTER.exec(t))) return [m[1]!, null];
  if ((m = ROMAN.exec(t))) return [null, m[1]!];
  if ((m = CAP.exec(t) ?? SUBCAP.exec(t))) return [null, m[1]!];
  const under = column !== null && column[0] - 6 <= x && x <= column[1] + 2;
  if (scheme && (x < W * 0.13 || under) && BARE_LETTER.test(t)) return [t, null];
  if (scheme && (x < W * 0.17 || under) && BARE_ROMAN.test(t)) return [null, t];
  // (an alternative: a letter, bare, "A" or "A.", or a scheme's "1A" with its question's number, "1b" and "8.A" too: old
  // Higher Biology, old Human Biology 2007, Higher Environmental Science 2021)
  const bare = t.replace(/\.$/, ""), numbered = scheme ? /^\p{Nd}{1,2}\.?([A-Za-z])$/u.exec(bare) : null;
  const alt = numbered ? numbered[1]!.toUpperCase() : bare;
  if (alts?.has(alt) && (!scheme || x < W * 0.13 || under)) return [alt, null];
  return null;
}

/** the x span of a scheme page's "Question" column header (its first row), extended to its right cell border when drawn */
export function questionColumn(page: IxPage): [number, number] | null {
  const h = page.words.find((w) => w.text === "Question" && w.box[1] < page.h * 0.2 && w.box[0] < page.w * 0.3);
  if (!h) return null;
  const c = page.model.rules().chains;
  let border = Infinity;
  for (let i = 0; i < c.n; i++) {
    if (c.axis[i] !== 1 || c.at[i]! <= h.box[2] - 2 || c.at[i]! >= page.w * 0.35) continue;
    if (c.from[i]! <= h.box[3] + 2 && c.to[i]! >= h.box[1] - 2 && c.at[i]! < border) border = c.at[i]!;
  }
  return [h.box[0], border < Infinity ? border - 2 : h.box[2]];
}


export function labelsIn(page: IxPage, rect: Box, scheme = false, alts: ReadonlySet<string> | null = null): Label[] {
  const W = page.w, words = closed(wordsIn(page, rect, { all: true })), column = scheme ? questionColumn(page) : null;
  const numbers = scheme ? page.words.filter((w) => /^[A-Z]?\p{Nd}{1,2}\.$/u.test(w.text) && w.box[0] < W * 0.2).map((w) => w.box[0]) : [];
  const schemeRight = scheme && numbers.length && Math.min(...numbers) > W * 0.16 ? 0.26 : 0.23;   // (mirrored odd/even margins: old AH Mechanics 2006-07 MS)
  const out: Label[] = [], upright = words.filter((w) => w.level).length > words.length / 2;   // (a turned word no label where the
  for (const w of words) {                                                                       //  text is upright: a graph's axis
    if (upright && !w.level) continue;                                                           //  title's "(g)", old Higher Biology
    const lab = classifyLabel(w.text, w.box[0], W, scheme, column, alts);                        //  2007 Q6)
    if (lab && scheme && inNotes(page, w) && !page.words.some((o) => o !== w && o.box[0] > W * 0.8 && MARK_ALONE.test(strip(o.text)) && Math.abs(midY(o.box) - midY(w.box)) < 6)) continue;   // (a worked
                                                    // response's "(b)", no mark of its own on its line; a scheme's own part
                                                    // can follow notes with no rule, Higher Applications 2025 Q4 (b))
    if (lab && numbers.length && !w.text.startsWith("(") && !/^\p{Nd}/u.test(w.text) && !alts?.has(lab[0] ?? "") && Math.abs(w.box[0] - Math.min(...numbers)) < 5) continue;   // (where the
                                                    // numbers stand, but an alternative: with its number, "1A", old Human Biology 2013 MS; under
                                                    // it, Higher Environmental Science 2023's "10." over "A", its "9." indented)
    if (!lab || (w.box[0] > W * (scheme ? schemeRight : 0.24) && !(lab[1] && isUpper(lab[1]) && w.box[0] < W * 0.3))) continue;
    if (/^[a-hj-uwyz]$/.test(strip(w.text)) && words.some((o) => 0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] < 4 && Math.abs(midY(o.box) - midY(w.box)) < 6
      && classifyLabel(o.text, o.box[0], W, scheme, column, alts) === null)) continue;   // (a bare letter set close to what follows: a formula's)
    const cy = midY(w.box), line = words.filter((o) => o.box[1] - 2 < cy && cy < o.box[3] + 2);
    const isNum = (t: string) => /^[A-Z]?\p{Nd}{1,2}\.?$/u.test(t);
    const isSectionLetter = (o: IxWord) => scheme && /^[A-Z]$/.test(strip(o.text)) && line.some((x) => /^\p{Nd}{1,2}\.?$/u.test(strip(x.text)) && x.box[0] > o.box[2] && x.box[2] <= w.box[0] + 1);
    if (line.some((o) => o.box[2] <= w.box[0] + 1 && strip(o.text) && classifyLabel(o.text, o.box[0], W, scheme, column, alts) === null
      && !isNum(strip(o.text)) && !isSectionLetter(o) && !STRAY.has(strip(o.text)) && !(scheme && TOTALS.test(strip(o.text))))) continue;   // (other text to its left)
    const after = line.filter((o) => o.box[0] >= w.box[2] - 0.5 && classifyLabel(o.text, o.box[0], W, scheme, column, alts) === null)
      .sort((a, b) => a.box[0] - b.box[0])[0];       // (the first word after its labels: "(a) (i) (continued)", never a
    if (after && CONTINUED.test(strip(after.text))) continue;   // sentence's "continued", N5 Biology 2023 Q9 (a)(ii))
    const before = scheme ? line.filter((o) => o.box[2] <= w.box[0] + 1 && strip(o.text)).sort((a, b) => b.box[2] - a.box[2])[0] : undefined;   // (headed by
    const numbered = !!before && isNum(strip(before.text));   //  its question's number, straight before it: "22 (a)", not "1. (b) (i)"'s (i))
    out.push({ y: w.box[1], x: w.box[0], letter: lab[0], roman: lab[1], box: w.box, text: noSpace(w.text), ...(numbered ? { numbered: true as const } : {}) });
  }
  return out;
}

/** a label printed with a space before its closing bracket, "(a" and ")" (AH Chemistry 2014 Q8, Q9): one word */
function closed(words: IxWord[]): IxWord[] {
  const out: IxWord[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!, o = words[i + 1];
    if (o && /^\([a-z]{1,4}$/.test(w.text) && o.text === ")" && Math.abs(midY(o.box) - midY(w.box)) < 3 && 0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] < 6) {
      out.push({ ...w, text: `${w.text})`, box: [w.box[0], Math.min(w.box[1], o.box[1]), o.box[2], Math.max(w.box[3], o.box[3])], ids: Int32Array.from([...w.ids, ...o.ids]) });
      i++;
    } else out.push(w);
  }
  return out;
}

/** top to bottom, left to right on a line: labels whose tops differ by under 4 pt share a line (the first's) */
export function readingOrder<T extends { y: number; x: number }>(labels: T[]): T[] {
  let line: number | null = null;
  const keyed = [...labels].sort((a, b) => a.y - b.y || a.x - b.x).map((l) => { if (line === null || l.y - line >= 4) line = l.y; return { l, line }; });
  return keyed.sort((a, b) => a.line - b.line || a.l.x - b.l.x).map((e) => e.l);
}

/** a bare "v" or later in a scheme's label column is usually velocity: it counts only after its predecessor */
export function dropStrayRomans(found: Found[]): Found[] {
  const out: Found[] = [];
  let last: string | null = null, cur: string | null = null;
  for (const f of found) {
    if (f.roman && !f.letter && ROMANS.slice(4).includes(f.roman) && f.text && !f.text.startsWith("(") && last !== ROMANS[ROMANS.indexOf(f.roman) - 1]) continue;
    if (f.letter) { if (f.letter !== cur || f.roman) last = f.roman; cur = f.letter; }
    else if (f.roman && isLower(f.roman)) last = f.roman;
    out.push(f);
  }
  return out;
}

/** a scheme reprinting the question before its answers: the bracketed labels before the first answer's, each with an
 *  answer's twin after it, are the question's. An answer's label is bare (old AH Mathematics 2013), else, where none
 *  is, headed by the question's number, its marking block's "22 (a)": the first such repeating a label before it
 *  starts the answers (old Higher Mathematics 2010-12, the question restated over its blocks, its own first label
 *  beside its number too; its restated "(a)" over them had started each row, so (a)'s marking fell in (b)'s row). Where
 *  the blocks print no sub-part's label, a restated sub-part's label needs no twin, its letter's does: a block marks a
 *  part's sub-parts together, "22 (a)" for (a)(i) and (ii), its row the part's */
export function reprinted(found: Found[]): Found[] {
  const bare = (f: Found) => !!f.text && !f.text.startsWith("(");
  if (found.some(bare)) return restated(found, bare, true);
  const segs = [...new Set(found.map((f) => f.seg))];   // (numbered: each page's restatement over its own blocks, 2010 Q22's
  return segs.flatMap((s, k) => restated(found.filter((f) => f.seg === s), (f) => !!f.numbered, false, k > 0));   //  (c) and (d)
}                                                       //  restated atop page 10)

/** found's restatement taken out (the labels before its answers'); on a page after the first, its first label kept, its
 *  block's heading out instead: the restatement opens that part's row, never the row before it */
function restated(found: Found[], answer: (f: Found) => boolean, byBare: boolean, keepFirst = false): Found[] {
  const key = (f: Found) => `${f.letter}|${f.roman}`;
  const first = byBare ? found.findIndex(answer) : found.findIndex((f, k) => answer(f) && found.slice(0, k).some((o) => key(o) === key(f)));
  if (first < 0) return found;
  const early = found.slice(0, first).filter((f) => f.text && f.text.startsWith("("));
  const answers = found.slice(first).filter(answer), twins = new Set(answers.map(key)), letters = new Set(answers.map((f) => f.letter));
  const whole = !byBare && !found.slice(first).some((f) => f.roman);   // (blocks marking each part whole: no sub-part's label among them; a page
  const twinned = (f: Found) => twins.has(key(f)) || (whole && (f.letter ? letters.has(f.letter) : true));   //  carried over prints
  // "1. (a)" and goes on "(iii)", the sub-parts before it its own rows: Higher Graphic Communication 2021 Q3)
  if (!(early.length && early.length === first && early.every(twinned))) return found;
  if (!keepFirst) return found.slice(first);
  const lead = found[0]!, twin = found.findIndex((f, k) => k >= first && answer(f) && key(f) === key(lead));
  return [lead, ...found.slice(first).filter((_, k) => k + first !== twin)];
}

/** a scheme's sub-item label on the line under its part's, in one cell: its row starts where that label's does */
export function stacked(found: Found[]): Found[] {
  const out = [...found];
  for (let k = 1; k < out.length; k++) {
    const f = out[k]!, p = out[k - 1]!;
    const under = p.roman && (isLower(p.roman) || (CAP.test(`(${p.roman})`) && f.roman !== null && SUBCAP.test(`(${f.roman})`)));
    if (f.roman && isUpper(f.roman) && !f.letter && p.seg === f.seg && under && f.box && p.box && Math.abs(f.box[0] - p.box[0]) < 12
      && -2 < f.box[1] - p.box[3] && f.box[1] - p.box[3] < 4) out[k] = { ...f, y: p.y };
  }
  return out;
}

/** a scheme row labelled for several parts, "(i)" over "to" over "(iv)": one label, the range's parent's */
export function ranged(found: Found[], wordsOf: (seg: number) => IxWord[]): Found[] {
  const out: Found[] = [], skip = new Set<number>();
  found.forEach((f, k) => {
    if (skip.has(k)) return;
    const nxt = found[k + 1];
    if (nxt && f.roman && nxt.roman && !nxt.letter && f.box && nxt.box && f.seg === nxt.seg
      && wordsOf(f.seg).some((w) => w.text === "to" && Math.abs(w.box[0] - f.box![0]) < 12 && f.box![3] - 2 < w.box[1] && w.box[1] < nxt.box![1])) {
      if (f.letter) out.push({ ...f, roman: null });
      skip.add(k + 1);
      return;
    }
    out.push(f);
  });
  return out;
}

/** the ninth part "(i)" after "(h)": a roman "(i)" where the letters stand (or followed by "(i)") is the letter i */
export function ninthLetter(found: Found[]): Found[] {
  const xs = found.filter((f) => f.letter && !f.roman).map((f) => f.x);
  if (!xs.length) return found;
  const column = Math.min(...xs), out: Found[] = [];
  let last: string | null = null;
  found.forEach((f, k) => {
    const nxt = found[k + 1];
    if (f.letter) last = f.letter;
    else if (f.roman === "i" && last === "h" && (Math.abs(f.x - column) <= LETTER_X || (nxt && nxt.roman === "i" && !nxt.letter))) { f = { ...f, letter: "i", roman: null }; last = "i"; }
    out.push(f);
  });
  return out;
}

/** a letter more than 12 pt right of the question's leftmost letter on its page labels a figure */
export function figureLettersDropped(found: Found[], segs: Region[]): Found[] {
  const left = new Map<number, number>();
  for (const f of found) if (f.letter && !f.roman) { const p = segs[f.seg]!.page; left.set(p, Math.min(left.get(p) ?? f.x, f.x)); }
  return found.filter((f) => !(f.letter && !f.roman && f.x - left.get(segs[f.seg]!.page)! > 12));
}

/** romans before the first letter, where letters follow, are a figure's callouts */
export function calloutsDropped(found: Found[]): Found[] {
  const first = found.findIndex((f) => f.letter);
  return first <= 0 ? found : found.filter((f, k) => k >= first || f.letter || !f.roman);
}

export function buildTree(found: Found[]): TreePart[] {
  const parts: TreePart[] = [];
  let current: string | null = null, leaf: string | null = null, item: string | null = null;
  for (const f of found) {
    const at = { seg: f.seg, y: f.y, box: f.box, text: f.text };
    if (f.roman && isUpper(f.roman)) {
      const sub = SUBCAP.test(`(${f.roman})`), parent = sub ? item : leaf;
      if (parent === null) continue;
      parts.push({ label: `${parent}.${f.roman}`, parent, ...at });
      if (!sub) item = `${leaf}.${f.roman}`;
      continue;
    }
    item = null;
    if (f.letter && f.roman) {
      parts.push({ label: f.letter, parent: null, ...at, introOnly: true }, { label: `${f.letter}.${f.roman}`, parent: f.letter, ...at });
      current = f.letter; leaf = `${f.letter}.${f.roman}`;
    } else if (f.letter) {
      parts.push({ label: f.letter, parent: null, ...at });
      current = f.letter; leaf = f.letter;
    } else {
      leaf = current ? `${current}.${f.roman}` : f.roman;
      parts.push({ label: leaf!, parent: current, ...at });
    }
  }
  const seen = new Set<string>();                  // (a label repeated on a continuation page keeps its first)
  return parts.filter((p) => !seen.has(p.label) && (seen.add(p.label), true));
}
