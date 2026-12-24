// A marking scheme's multiple-choice key and each written question's scheme area
// (docs/converter/2_index.md, "The scheme").
//   readScheme(ms, paperQuestions) -> { key: [n, letter][], written: SchemeQuestion[], shared: Shared[] }
// The key: a page's "N." followed on its line by a lone option letter; the page holding most of it, and the pages
// either side of it while it is incomplete and they hold five or more. Written rows begin at the page heading the vocabulary names ("Marking
// Instructions for each Question"), or after the general principles; each question's area runs from its number in the
// scheme's number column (its first number's face and weight) to the next question's: from the row rule within 16 pt
// above its number (G5), else its line's ink top, to the next one's top; a header row of titles just above the next
// number is the next question's head. It stops at the END phrases, a near-empty page, or the Paper 2 cover; a
// closing "Total marks" row ends it above. A scheme of two written papers starts the second's rows at its own
// heading after its cover: a page naming "Paper 2", else the page after the first's END phrase. A question's number
// may be a heading's, "Question 6" (AH History's schemes: index G13).

import { strip } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import { Furn } from "../measures/furn.ts";
import { vocabulary } from "../core/vocabulary.ts";
import { empty, inkTop, inNotes, linesOf, rowRuleAbove, type IxDoc, type IxPage, type IxWord } from "./doc.ts";
import { DrawKind } from "../pdf/paths.ts";
import { alternativesOf } from "./labels.ts";
import { indexOverrides, questionsAt } from "./overrides.ts";
import type { Region } from "./questions.ts";

export interface SchemeQuestion {
  part: number; q: number; page: number; y: number; regions: Region[]; head: Region | null;
  ruled: boolean;                   // its top is the row rule over its number (G5), not its line's ink top
}

/** a part's (or section's) scheme printed once for all its questions, under its own heading */
export interface Shared { part: number; section?: number; title: string; regions: Region[] }

const HEAD_LINES = 4;                // lines at most a part's heading at a page's top prints over its first question
const PART_LINE = /^(?:Part\s+\p{Nd}{1,2}|Section\s+[A-Z]\b)/iu;
const STRIP = 60;                    // pt: at most this over the next question's header on a page of its own: its heading, no run-on
const NUM = /^(\p{Nd}{1,2})(?:[.,]?(?=\(|$)|\.?[A-Z]$)/u;   // ("1A", "8.A": a question's number with its alternative's letter, old Higher Biology)
const PREFIXED_NUM = /^([A-Z])(\p{Nd}{1,2})[.,]?$/u;     // ("A1.", "B2.": old AH Applied Mathematics' sections)
const SECTION_LETTER = /^[A-Z]$/, BARE_NUM = /^(\p{Nd}{1,2})[.,]?$/u;   // ("A  1": old AH Applied Mathematics 2013-15's Question sub-columns)
const EACH = /Instructions? for (?:each question|all questions)|Sample answer and mark allocation/i, PRINCIPLES = /General Marking Principles/;   // ("Marking instructions for all questions": AH English's grid)
const SCRIPT = 0.75;                // of the page's text size: a raised digit, no number of a question
const COLUMN = 4;                   // pt: numbers this far apart along stand in one column
const BLANK = /\bPAGE\s+INTENTIONALLY\s+BLANK\b/i;   // (a page between a question's rows, no end of them: N5 Mathematics 2026 MS's Q13)
const CODED = /^(\p{Nd})\.(\p{Nd}{2})$/u;   // ("1.03": a paper and its question, old Higher Mathematics 2007-09 MS)
const TABLE_HEADER = new Set(["Question", "Sample", "Answers", "Answer", "qu"]);   // ("qu": old Higher Mathematics 2009 MS's box of codes, heading the row its code is on)
const HEAD_NUMBER = /^(\p{Nd}{1,2})[a-z]{0,3}[.:]?$/u;
const sameLine = (a: Box, b: Box) => Math.abs((a[1] + a[3]) / 2 - (b[1] + b[3]) / 2) < 5;
const textWords = (pg: IxPage) => pg.words.filter((w) => strip(w.text));

/** the key on a page: "N." followed on its line by a lone option letter; on a paper of tick boxes, by the answer's words,
 *  the max mark after them left off */
function pageKey(pg: IxPage, n: number, options: string, ticks = false): Map<number, string> {
  const key = new Map<number, string>(), ws = textWords(pg);
  for (const w of ws) {
    const c = CODED.exec(strip(w.text)), m = c ? null : NUM.exec(strip(w.text));
    if (c ? c[1] !== "1" : !m) continue;
    const q = Number(c ? c[2] : m![1]);
    if (q < 1 || q > n || key.has(q)) continue;
    const right = ws.filter((v) => sameLine(v.box, w.box) && 0 < v.box[0] - w.box[2] && v.box[0] - w.box[2] < 160).sort((a, b) => a.box[0] - b.box[0]);
    const t = right.length ? strip(right[0]!.text) : "";
    if (ticks) {
      const all = ws.filter((v) => sameLine(v.box, w.box) && v.box[0] > w.box[2]).sort((a, b) => a.box[0] - b.box[0]).map((v) => strip(v.text));
      if (all.length > 1 && all.at(-1) === "1") key.set(q, all.slice(0, -1).join(" "));
    } else if (t.length === 1 && options.includes(t)) key.set(q, t);
  }
  return key;
}

function mcqKey(ix: IxDoc, n: number): { key: Map<number, string>; on: number[] } {
  const options = ix.course.options, keys = Array.from({ length: ix.pages }, (_, p) => pageKey(ix.page(p), n, options, !!ix.series.ticks));
  if (!keys.length) return { key: new Map(), on: [] };
  let best = 0;
  keys.forEach((k, i) => { if (k.size > keys[best]!.size) best = i; });
  const key = new Map(keys[best]!), on = [best];
  const take = (i: number) => {
    if (key.size >= n || keys[i]!.size < 5) return false;
    for (const [q, letter] of keys[i]!) if (!key.has(q)) key.set(q, letter);
    on.push(i);
    return true;
  };
  for (let i = best + 1; i < keys.length && take(i); i++);
  for (let i = best - 1; i >= 0 && take(i); i--);   // (its first page can hold the fewer: revised Higher Biology 2013 MS's 14 over 16)
  return { key, on: on.sort((a, b) => a - b) };
}

/** the first fifteen words of a page, in reading order */
const opening = (pg: IxPage) => textWords(pg).sort((a, b) => Math.round(a.box[1] / 4) - Math.round(b.box[1] / 4) || a.box[0] - b.box[0]).slice(0, 15).map((w) => w.text).join(" ");

/** a page's section headings ("Section C", "Section C: Animal Behaviour"), each at a line's start, top to bottom */
function sectionHeads(pg: IxPage): IxWord[] {
  const ws = textWords(pg);
  return ws.filter((w) => /^section$/i.test(w.text) && w.box[0] < pg.w * 0.16
    && !ws.some((o) => o !== w && sameLine(o.box, w.box) && o.box[2] <= w.box[0])).sort((a, b) => a.box[1] - b.box[1]);
}

/** the first section heading after a place, or null */
function sectionHead(ix: IxDoc, after: { page: number; y: number }): { page: number; y: number } | null {
  for (let p = after.page; p < ix.pages; p++) {
    const head = sectionHeads(ix.page(p)).find((w) => p > after.page || w.box[1] > after.y);
    if (head) return { page: p, y: head.box[1] };
  }
  return null;
}

/** the first page after a scheme's cover opening a table of questions: "Question" in the number column, the Max mark
 *  column's title on its line */
function tableAfter(ix: IxDoc, cover: number): number | null {
  const maxMark = /^Max$/i;
  for (let p = cover + 1; p < ix.pages; p++) {
    const pg = ix.page(p), ws = textWords(pg);
    if (ws.some((w) => w.text === "Question" && w.box[0] < pg.w * 0.16 && ws.some((o) => maxMark.test(o.text) && Math.abs(o.box[1] - w.box[1]) < 12))) return p;
  }
  return null;
}


/** a part's own heading after a place and before a page, its printed name opening a line ("Section 2 – CRITICAL ESSAY"),
 *  or the title its paper prints over it alone ("Critical Essay", N5 English): its place and the title, sentence case */
function ownHeading(ix: IxDoc, part: number, after: { page: number; y: number }, end: number, printed: string | null): { page: number; y: number; title: string } | null {
  const s = ix.series, word = Array.isArray(s.part_name) ? s.part_name[part - 1] : s.part_name;
  if (!word) return null;
  const name = new RegExp(`^${word}\\s+${s.part_names?.[part - 1] ?? part}\\s*[—–−-]\\s*(.+?)(?:\\s*[—–−-]\\s*\\p{Nd}+\\s+marks)?$`, "iu");
  const alone = (t: string) => printed !== null && t.replace(/\s+/gu, " ").toLowerCase() === printed.replace(/\s+/gu, " ").toLowerCase();
  for (let p = after.page; p < end; p++) for (const l of linesOf(ix.page(p))) {
    const t = l.text.trim(), m = name.exec(t) ?? (alone(t) ? [t, t] : null);
    if (!m || (p === after.page && l.y <= after.y) || l.words[0]!.box[0] > ix.page(p).w * 0.5) continue;
    return { page: p, y: l.y, title: m[1]![0]!.toUpperCase() + m[1]!.slice(1).toLowerCase() };
  }
  return null;
}

/** the first page from a place on that says "Paper 2" */
function headedPaper(ix: IxDoc, from: number): number | null {
  const paperTwo = new RegExp(vocabulary(ix.course).index.paperTwo);
  for (let p = from; p < ix.pages; p++) if (paperTwo.test(ix.text(p))) return p;
  return null;
}

const BAND_COLUMN = 15;             // pt: a number this near a "Mark" column title's left is in its column
const SCHEME_COVER = /^(?:Page \S+\s+)?National Qualifications\s+20\d\d\b[\s\S]{0,200}\bMarking Instructions\b/i;   // (a paper's scheme's cover)
function writtenRows(ix: IxDoc, firstQ: number, lastQ: number, startPage: number, part: number, after: { page: number; y: number } | null = null,
  choice: ReadonlySet<number> = new Set()): SchemeQuestion[] {
  const v = vocabulary(ix.course).index, ends = new RegExp(v.ends), paperTwo = new RegExp(v.paperTwo), wide = (pg: IxPage) => pg.w;   // (each page its own width: old AH Mathematics 2012 MS has a 612 pt cover over 595 pt pages)
  const anchors: { q: number; page: number; y: number; box: Box }[] = [];
  let expected = firstQ, column: number | null = null, weight: boolean | null = null, lettered = false;
  const parityCol: [number | null, number | null] = [null, null];
  if (after) after = sectionHead(ix, after) ?? after;   // (a further section's numbers from its heading on: the points of
                                                    // the essay before it, "2." at x 122 of an 842 pt page, are none, old AH Biology)
  type Found = { page: number; y: number; n: number; x: number; box: Box; parted: boolean; bold: boolean; letter: boolean; heading: boolean; prefix?: string; hand?: boolean; coded?: boolean;
    under: boolean; firstRow: boolean };
  const wantPrefix = ix.series.part_names?.[part - 1], sectionLetter = wantPrefix && SECTION_LETTER.test(wantPrefix) ? wantPrefix : null;
  const all: Found[] = [], glued = new RegExp(`^${v.questionWord}(\\p{Nd}{1,2})\\.?$`, "iu");   // ("Question79", AH History 2016 MS)
  const hand = questionsAt(indexOverrides(ix.course), ix.doc.source.replace(/_ms$/, ""), "scheme", part);   // (misprinted headings)
  for (let p = startPage; p < ix.pages; p++) {
    const pg = ix.page(p), ws = textWords(pg), W = wide(pg);
    const numberAfter = (w: { box: Box }) => ws.find((o) => sameLine(o.box, w.box) && 0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] < 12 && HEAD_NUMBER.test(strip(o.text)));   // ("Question 1: Atmosphere", old Higher Geography; "Questions 4ab", "Question 5a", N5 Applications 2026 MS)
    const head = ws.filter((w) => w.text === "Question" && w.box[0] < W * 0.16 && !numberAfter(w));   // (a title, not a heading's word)
    const bands = ws.filter((w) => /^Marks?$/.test(strip(w.text)) && w.box[0] < W * 0.16);
    const found: Omit<Found, "under" | "firstRow">[] = [], body = median(ws.map((w) => w.size));
    for (const w of ws) {
      const raw = strip(w.text);
      if (w.box[0] > W * (sectionLetter && PREFIXED_NUM.test(raw) ? 0.2 : 0.16)) continue;   // (mirrored odd/even margins: old AH Mechanics 2006-07 MS at 0.183 W)
      if (w.size < SCRIPT * body && !CODED.test(raw)) continue;   // (a bullet's raised number in the number column, "•³", Higher
                                                    // Mathematics 2015 MS; never a code, old Higher 2009 MS's "1.21" at 6 pt in its table)
      const word = raw.toLowerCase(), after = word === v.questionWord.toLowerCase() || word === `${v.questionWord.toLowerCase()}s` ? numberAfter(w) : undefined, g = glued.exec(raw);
      if (after || g) {                            // (G13: a "Question 6" heading, AH History's, the question repeated after it)
        found.push({ page: p, y: w.box[1], n: Number(g ? g[1] : HEAD_NUMBER.exec(strip(after!.text))![1]), x: w.box[0],
          box: after ? [w.box[0], Math.min(w.box[1], after.box[1]), after.box[2], Math.max(w.box[3], after.box[3])] : w.box, parted: false, bold: w.bold, letter: false, heading: true });
        continue;
      }
      if (sectionLetter) {
        const pm = PREFIXED_NUM.exec(raw);
        if (pm && !ws.some((o) => o !== w && sameLine(o.box, w.box) && o.box[2] <= w.box[0]) && !inNotes(pg, w)) {
          const parted = ws.some((o) => sameLine(o.box, w.box) && 0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] < 30 && o.text.startsWith("(a)"));
          found.push({ page: p, y: w.box[1], n: Number(pm[2]), x: w.box[0], box: w.box, parted, bold: w.bold, letter: false, heading: false, prefix: pm[1] });
          continue;
        }
        if (SECTION_LETTER.test(raw) && !ws.some((o) => o !== w && sameLine(o.box, w.box) && o.box[2] <= w.box[0]) && !inNotes(pg, w)) {
          const num = ws.filter((o) => o !== w && sameLine(o.box, w.box) && o.box[0] >= w.box[2] - 0.5 && o.box[0] - w.box[2] < 35).sort((a, b) => a.box[0] - b.box[0])[0];
          const bm = num && num.box[0] < W * 0.16 ? BARE_NUM.exec(strip(num.text)) : null;
          if (bm) {
            const box: Box = [w.box[0], Math.min(w.box[1], num!.box[1]), num!.box[2], Math.max(w.box[3], num!.box[3])];
            const parted = ws.some((o) => sameLine(o.box, box) && 0 <= o.box[0] - box[2] && o.box[0] - box[2] < 30 && /^\(?a\)?$/.test(strip(o.text)));
            found.push({ page: p, y: box[1], n: Number(bm[1]), x: w.box[0], box, parted, bold: w.bold, letter: false, heading: false, prefix: raw });
            continue;
          }
        }
      }
      const c = CODED.exec(raw), m = c ? null : NUM.exec(raw);
      if (c ? Number(c[1]) !== part : !m) continue;
      if (ws.some((o) => o !== w && sameLine(o.box, w.box) && o.box[2] <= w.box[0]) || inNotes(pg, w)) continue;
      if (!c && bands.some((h) => h.box[3] < w.box[1] && Math.abs(h.box[0] - w.box[0]) < BAND_COLUMN) && !head.some((h) => h.box[0] - 2 <= w.box[0] && w.box[0] <= h.box[2])) continue;   // (a
                                                    // grid's band, under its "Mark" column's title: Higher French's 10, 8 … 2, 0)
      const parted = ws.some((o) => sameLine(o.box, w.box) && 0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] < 30 && o.text.startsWith("(a)"));
      found.push({ page: p, y: w.box[1], n: Number(c ? c[2] : m![1]), x: w.box[0], box: w.box, parted, bold: w.bold, letter: !!m && /[A-Z]$/.test(m[0]), heading: false, coded: !!c });
    }
    for (const [q, op, x, y] of hand) {            // (the number printed at the place replaced)
      if (op !== p) continue;
      const i = found.findIndex((f) => Math.abs(f.y - y) <= 4 && Math.abs(f.x - x) <= 8), was = i >= 0 ? found.splice(i, 1)[0]! : null;
      found.push({ ...(was ?? { page: p, y, x, box: [x - 2, y - 2, x + (q > 9 ? 16 : 11), y + 11] as Box, parted: false, bold: false, letter: false, heading: false }), n: q, hand: true });
    }
    found.sort((a, b) => a.y - b.y || a.n - b.n || a.x - b.x);
    for (const f of found) all.push({ ...f, under: head.some((h) => h.box[0] - 2 <= f.x && f.x <= h.box[2]),
      firstRow: head.some((h) => 0 < f.y - h.box[3] && f.y - h.box[3] < 40) && !head.some((h) => ws.some((o) => h.box[3] < o.box[1] && o.box[1] < f.y - 1 && o.box[0] < W * 0.16)) });
  }
  const fits = (f: Found) => {
    if (after && (f.page < after.page || (f.page === after.page && f.y <= after.y))) return false;
    if (f.prefix) return parityCol[(f.page % 2) as 0 | 1] === null || f.x - parityCol[(f.page % 2) as 0 | 1]! <= 15 || f.under;
    if (column === null || f.x - column <= 15 || f.under) return true;
    // A landscape grid-only page can shift its left margin by ~30 pt (Higher Media 2026 MS p7).
    return f.n === expected && f.bold === weight && f.x - column <= 40 && f.page > (anchors.at(-1)?.page ?? -1) && f.y < ix.page(f.page).h * 0.2
      && !all.some((g) => g !== f && g.n === f.n && g.x - column! <= 15 && g.page >= f.page);
  };
  // (one of the other weight is the expected question when none of the questions' weight with its number comes before
  // that weight's next question, one or two past it: Higher History 2015-16 MS set "3.", "6.", "12." regular among bold
  // numbers; AH Mathematics 2016 MS's points "1." to "4.", regular under each bold question, are none)
  const own = (i: number) => {
    const n = all[i]!.n;
    for (const g of all.slice(i + 1)) {
      if (g.bold !== weight || !fits(g)) continue;
      if (g.n === n) return true;
      if (g.n > n && g.n <= Math.min(n + 2, lastQ)) return false;
    }
    return false;
  };
  // (a scheme heading its questions, "Question 1" to "Question 3" or more, numbers none by a number alone: AH History
  // 2016-18 MS's general principles "1." to "6." before them)
  const headed = new Set(all.filter((f) => f.heading && firstQ <= f.n && f.n <= lastQ).map((f) => f.n)).size >= Math.min(3, lastQ - firstQ + 1);
  // (nor a scheme coding them, "1.01" to "1.11": old Higher Mathematics 2007 MS's instructions to markers "1." to "7." before them)
  const coded = new Set(all.filter((f) => f.coded && firstQ <= f.n && f.n <= lastQ).map((f) => f.n)).size >= Math.min(3, lastQ - firstQ + 1);
  // (nor one prefixing them by its section letter, "A1." / "B1." or "A  1": old AH Applied Mathematics)
  const prefixed = !!sectionLetter && new Set(all.filter((f) => f.prefix === sectionLetter && firstQ <= f.n && f.n <= lastQ).map((f) => f.n)).size >= Math.min(3, lastQ - firstQ + 1);
  all.forEach((f, i) => {
    if (!fits(f) || !(expected <= f.n && f.n <= Math.min(expected + 2, lastQ))) return;
    if (f.prefix && (!prefixed || f.prefix !== sectionLetter) && !f.hand) return;
    if (prefixed && !f.prefix && !f.hand && !(f.n === expected && !all.slice(i + 1).some((g) => g.prefix === sectionLetter && g.n === expected && fits(g)))) return;
    if (headed && !f.heading && !f.hand && !(f.parted && all.slice(0, i).some((g) => g.heading && g.n === f.n && g.page === f.page))) return;
    if (f.heading && all.slice(i + 1).some((g) => !g.heading && g.n === f.n && g.page === f.page && fits(g) && (!headed || g.parted))) return;   // (a title over its table, its number
                                                    // in the first row: the row starts there, the header its own, Higher Geography 2021 MS's "Question 4: Energy";
                                                    // headed or not, N5 Psychology 2019's "Question 1 — …" over "1. (a)")
    if (coded && !f.coded && !f.hand) return;
    if (f.n > expected && column !== null && all.slice(i + 1).some((g) => g.n === expected && Math.abs(g.x - column!) <= COLUMN && fits(g))) return;   // (a digit
                                                    // in the working, the number it skips printed later in the column: old Higher 2011 MS's "7" in Q4)
    if (weight !== null && f.bold !== weight && !f.hand && !(f.n === expected && (f.parted || f.firstRow || !own(i)))) return;
    if (lettered && choice.has(f.n) && !f.letter) return;   // (a section heading its choices "1A": the next one's "2A", never a
                                                    // point's "2." in the same column, old Human Biology 2013 MS's Section C)
    anchors.push({ q: f.n, page: f.page, y: f.y, box: f.box });
    lettered ||= f.letter;
    expected = f.n + 1;
    column ??= f.x;
    parityCol[(f.page % 2) as 0 | 1] ??= f.x;
    weight ??= f.bold;
  });
  const out: SchemeQuestion[] = [], heads = new Map<number, Region>();   // (a question's header row, above its number)
  anchors.forEach((a, i) => {
    const nxt = anchors[i + 1] ?? null, segs: Region[] = [];
    // (the row rule crosses the number's column: an answer table's top rule in another column is no row's border,
    // Higher CS 2019 MS Q6's, as the labels' rows take theirs, parts.ts)
    const above = (pg: IxPage, y: number, box: Box) => rowRuleAbove(pg, y, undefined, (box[0] + box[2]) / 2);
    const top = (pg: IxPage, y: number, box: Box) => { const r = above(pg, y, box); return r !== null ? r + 0.1 : inkTop(ix, pg, box[1], 0, wide(pg)); };
    let p = a.page, y0 = top(ix.page(p), a.y, a.box);
    const ruled = above(ix.page(p), a.y, a.box) !== null;
    while (p < ix.pages) {
      const pg = ix.page(p), W = wide(pg);
      if (nxt && nxt.page === p) {
        let end = top(pg, nxt.y, nxt.box);
        const header = textWords(pg).filter((w) => (TABLE_HEADER.has(w.text) || w.furn === Furn.HEADER) && Math.max(nxt.y - 50, a.page === p ? a.y : 0) < w.box[1] && w.box[1] < nxt.y - 2 && w.box[0] < W * 0.5);
        if (header.length) {                       // (a header row just above the next question is the next one's,
          const ht = Math.min(...header.map((w) => w.box[1]));   // from the row rule over it, its top border, else 4 pt over it)
          const rule = pg.rules.filter((r) => ht - 16 <= r.y1 && r.y1 <= ht + 1).sort((x, y) => y.y1 - x.y1)[0], hy = rule ? rule.y0 : ht - 4;
          if (hy < end) { heads.set(i + 1, { page: p, rect: [0, hy, W, end] }); end = hy; }
          // (a run-on continues under its page's header, so a short strip over the next one's, no upright through it, is no part of this one: the
          // title or section heading the next opens with, Higher Geography 2021's "Question 4: Energy", N5 History 2015's "Section 3, Part E …")
          const ds = ix.doc.page(p).drawings, ruled = Array.from({ length: ds.n }, (_, d) => d).some((d) => ds.kind[d] === DrawKind.V && ds.box[4 * d + 1]! < end && ds.box[4 * d + 3]! > y0);
          const print = Math.min(end, ...textWords(pg).filter((w) => w.box[1] >= y0).map((w) => w.box[1]));   // (from its first line: a page's top can stand well over it, old Higher Geography 2015's "Question 6: Biosphere")
          if (p !== a.page && hy === end && end - print < STRIP && !ruled) end = y0;
          // (nor is what a section's heading opens over that header: the next section's, Higher Drama 2024's "Section 3 — Performance analysis")
          const section = sectionHeads(pg).find((w) => w.furn === Furn.FIXED && (p !== a.page || w.box[1] > a.y) && w.box[1] < end);
          if (section) end = Math.max(y0, section.box[1]);
        }
        if (end > y0 + 0.5 && !(segs.length && empty(ix, p, [0, y0, W, end], false))) segs.push({ page: p, rect: [0, y0, W, end] });   // (G4: a
                                                    // continuation holding something is kept however short)
        break;
      }
      if (!(segs.length && (empty(ix, p, [0, y0, W, pg.bottom], false) || BLANK.test(ix.text(p))))) segs.push({ page: p, rect: [0, y0, W, pg.bottom] });
      p++;
      if (p >= ix.pages) break;
      if (!nxt && (ends.test(ix.furnitureText(p - 1)) || ends.test(ix.text(p - 1)) || (textWords(ix.page(p)).length < 10 && !BLANK.test(ix.text(p))) || (paperTwo.test(ix.text(p)) && ix.text(p).includes(v.schemeCover)))) break;
      y0 = ix.page(p).top;
    }
    if (segs.length) {                             // (a "Total marks" row closing the question's table ends it above)
      const last = segs[segs.length - 1]!, pg = ix.page(last.page), [x0, sy0, x1, sy1] = last.rect;
      const tot = textWords(pg).filter((w) => w.text === "Total" && sy0 < w.box[1] && w.box[1] < sy1 && textWords(pg).some((o) => o.text.toLowerCase() === "marks" && Math.abs(o.box[1] - w.box[1]) < 2 && 0 < o.box[0] - w.box[2] && o.box[0] - w.box[2] < 8));
      const rule = tot.length ? rowRuleAbove(pg, tot[tot.length - 1]!.box[1]) : null;
      if (rule !== null && rule - sy0 > 15) last.rect = [x0, sy0, x1, rule + 0.1];
      else if (rule !== null && segs.length > 1) segs.pop();
    }
    out.push({ part, q: a.q, page: a.page, y: a.y, regions: segs, head: heads.get(i) ?? null, ruled });
  });
  return out;
}

/** a part of passages translated whole, each a question whose rows are its blocks: the scheme cut at its own section
 *  headings ("Section 2 - Verse"), one a passage; a single passage's from its first row on, as any question's */
function passages(ms: IxDoc, from: number, end: number, part: number, qs: readonly number[]): SchemeQuestion[] {
  const heads: { page: number; y: number }[] = [];
  for (let p = from; p < end; p++) for (const l of linesOf(ms.page(p))) if (/^Section\s+\p{Nd}+\s*[—–-]/iu.test(l.text.trim()) && l.words[0]!.box[0] < ms.page(p).w * 0.16) heads.push({ page: p, y: l.y });
  if (qs.length < 2 || heads.length !== qs.length) return writtenRows(ms, 1, 1, from, part).map((w) => ({ ...w, q: qs[0] ?? w.q }));
  return qs.map((q, i) => {
    const a = heads[i]!, b = heads[i + 1], regions: Region[] = [];
    for (let p = a.page; p <= (b ? b.page : end - 1); p++) {
      const pg = ms.page(p), rect: Region["rect"] = [0, p === a.page ? a.y - 2 : pg.top, pg.w, b && p === b.page ? b.y - 2 : pg.bottom];
      if (rect[3] - rect[1] > 3 && !empty(ms, p, rect, false)) regions.push({ page: p, rect });
    }
    return { part, q, page: a.page, y: a.y, regions, head: null, ruled: false };
  });
}

/** start: where the questions' instructions begin, their heading's page ("Marking instructions for each question"),
 *  else the first question's number (the principles before it: principles.ts) */
/** the pages from one up to another, the first from a height on, what each prints */
function pagesOf(ms: IxDoc, from: number, end: number, y?: number): Region[] {
  const out: Region[] = [];
  for (let p = from; p < end; p++) {
    const pg = ms.page(p), r: Region = { page: p, rect: [0, p === from && y !== undefined ? y : pg.top, pg.w, pg.bottom] };
    if (!empty(ms, p, r.rect, false)) out.push(r);
  }
  return out;
}

/** the section title its paper prints over every question of a part, if one */
function printedTitle(questions: readonly { part: number; context?: { section?: string } }[], part: number): string | null {
  const ts = new Set(questions.filter((q) => q.part === part).map((q) => q.context?.section ?? null));
  const [t] = ts;
  return ts.size === 1 && t ? t : null;
}

export function readScheme(ms: IxDoc, questions: { part: number; q: number; section?: number | null; text?: string; either?: boolean; whole?: true; context?: { section?: string } }[]): { key: [number, string][]; written: SchemeQuestion[]; shared: Shared[]; start: { page: number; y: number } } {
  const n = ms.series.mcq, two = ms.series.parts >= 2, last = new Map<number, number>();
  for (const q of questions) last.set(q.part, Math.max(last.get(q.part) ?? 0, q.q));
  const choice = (part: number) => new Set(questions.filter((q) => q.part === part && alternativesOf(ms.course, q)).map((q) => q.q));
  const { key, on } = n ? mcqKey(ms, n) : { key: new Map<number, string>(), on: [] };
  let written: SchemeQuestion[], first = { page: 0, y: Infinity };
  const shared: Shared[] = [];
  if (n) {
    const start = two ? on[on.length - 1]! + 1 : on[0]!;
    const mixed = two && ms.series.written_after_mcq;   // (Paper 1 runs on written: Paper 2's rows after its last, as a further section's)
    written = mixed ? writtenRows(ms, n + 1, last.get(1) ?? 0, start, 1) : writtenRows(ms, two ? 1 : n + 1, last.get(two ? 2 : 1) ?? 0, start, two ? 2 : 1);
    for (let part = mixed ? 2 : 3; part <= ms.series.parts; part++) {   // (each further section numbered from 1 again after the one
      const b = written[written.length - 1];         //  before's last: old Higher Biology's Section C, old AH Biology's
      if (!b) break;                                 //  three units; that last question ends where it starts)
      const from = mixed ? headedPaper(ms, b.page) : null;   // (from Paper 2's heading: the last question's notes before it are none)
      const c = writtenRows(ms, 1, last.get(part) ?? 0, from ?? b.page, part, from === null ? { page: b.page, y: b.y } : null, choice(part)), cut = c[0]?.regions[0];
      if (!cut) break;
      b.regions = b.regions.filter((r) => r.page < cut.page || (r.page === cut.page && r.rect[1] < cut.rect[1]))
        .map((r) => (r.page === cut.page ? { ...r, rect: [r.rect[0], r.rect[1], r.rect[2], Math.min(r.rect[3], cut.rect[1])] as Region["rect"] } : r))
        .filter((r, i) => i === 0 || r.rect[3] - r.rect[1] > 3);   // (no sliver over the next section's heading)
      written = written.concat(c);
    }
  } else {
    const begins: number[] = [], principles: number[] = [];
    for (let p = 0; p < ms.pages; p++) { const t = opening(ms.page(p)); if (EACH.test(t)) begins.push(p); if (PRINCIPLES.test(t)) principles.push(p); }
    const v = vocabulary(ms.course).index, paperTwo = new RegExp(v.paperTwo, "i"), ends = new RegExp(v.ends);
    const order = ms.series.scheme_parts ?? Array.from({ length: ms.series.parts }, (_, i) => i + 1);   // (the scheme's
                                                    // order of the parts, its first part 1: old AH History 2014's each field's
                                                    // Part 1 then its Part 2, its paper's every Part 1 first)
    const printed = (part: number) => ms.series.paper_numbers?.[part - 1] ?? (ms.series.parts === 2 ? part : 1);
    const papers = [...new Set(order.map(printed))];   // (the printed papers whose schemes the file binds, in its order)
    const startIn = (a: number, b: number) => {     // (where a paper's rows begin: its first question table, else its
      const t = tableAfter(ms, a - 1);              //  instructions' heading, else after its general principles)
      if (t !== null && t < b) return t;
      const e = begins.find((p) => a <= p && p < b);
      if (e !== undefined) return e;
      const own = principles.filter((p) => a <= p && p < b);
      return own.length ? own[own.length - 1]! + 1 : a;
    };
    const covers = [0];                             // (each paper's first page: the next's scheme cover, a page naming
    for (let k = 1; k < papers.length; k++) {       //  it and "Marking", else the page after the one before's END
      const from = covers[k - 1]!;                  //  phrase, "Global Issues and Geographical Skills", Higher Geography)
      let cover = -1;
      for (let p = from + 1; p < ms.pages && cover < 0; p++) if (SCHEME_COVER.test(ms.text(p))) cover = p;   // (its own cover:
                                                    // old Higher French's Writing, after Directed Writing's grid)
      for (let p = from + 1; p < ms.pages && cover < 0; p++) if (paperTwo.test(ms.text(p)) && ms.text(p).includes(v.schemeCover)) cover = p;
      for (let p = startIn(from, ms.pages) + 1; p < ms.pages && cover < 0; p++) if (ends.test(ms.text(p - 1))) cover = p;
      if (cover < 0) break;
      covers.push(cover);
    }
    const PART_HEAD = /Section\s+(\p{Nd}+),\s*(?:Context|Part)\s+([A-Z])\b|SPECIAL TOPIC\s+(\p{Nd}{1,2})\b/u;   // (a part named
    const headOf = (p: number) => { const m = PART_HEAD.exec(ms.text(p)); return m ? m[3] ?? `${m[1]}${m[2]}` : null; };   // by its
                                                    // page's running head or heading: "Section 1, Context B", N5 History 2014-17;
                                                    // "SPECIAL TOPIC 2", old Higher History)
    const headY = (p: number): number | null => {   // (the top of the line naming the part)
      const ws = textWords(ms.page(p));
      for (const w of ws) {
        const line = ws.filter((o) => sameLine(o.box, w.box)).sort((a, b) => a.box[0] - b.box[0]);
        if (PART_HEAD.test(line.map((o) => o.text).join(" "))) return Math.min(...line.map((o) => o.box[1]));
      }
      return null;
    };
    const headed = ms.series.parts >= 3 && Array.from({ length: ms.pages }, (_, p) => p).some((p) => headOf(p) !== null);
    written = [];
    for (const [i, part] of order.entries()) {
      const k = papers.indexOf(printed(part)), b = written[written.length - 1];
      if (k >= covers.length) break;
      let c: SchemeQuestion[], stop: { page: number; y: number } | null = null;
      if (i === 0 || printed(order[i - 1]!) !== printed(part)) {   // (a paper's first part: from its rows' start, the
        const from = startIn(covers[k]!, covers[k + 1] ?? ms.pages), title = printedTitle(questions, part) ?? ms.series.part_names?.[part - 1] ?? null;   // part before
        const mine = questions.filter((q) => q.part === part);
        c = mine.length && mine.every((q) => q.whole) ? passages(ms, from, covers[k + 1] ?? ms.pages, part, mine.map((q) => q.q))
          : writtenRows(ms, 1, last.get(part) ?? 0, from, part);   //  ending at its cover;
        if (b) stop = { page: covers[k]!, y: 0 };    //  no rows: its pages one scheme for all its questions, AH English's grid)
        if (!c.length && last.has(part)) {
          const end = covers[k + 1] ?? ms.pages, secs = [...new Set(mine.map((q) => q.section).filter((s): s is number => s !== null && s !== undefined))].sort((a, b) => a - b);
          const scanFrom = from === covers[k] && (from === 0 || SCHEME_COVER.test(ms.text(from)) || ms.text(from).includes(v.schemeCover)) ? from + 1 : from;
          const secHeads: { section: number; page: number; y: number; title: string }[] = [];
          if (secs.length > 1) for (let p = scanFrom; p < end; p++) for (const l of linesOf(ms.page(p))) {
            const m = /^Section\s+(\p{Nd}{1,2})\s*[—–―-]\s*(.+)$/iu.exec(l.text.trim());
            if (m && secs.includes(Number(m[1])) && l.words[0]!.box[0] < ms.page(p).w * 0.16)
              secHeads.push({ section: Number(m[1]), page: p, y: l.y, title: m[2]!.trim() });
          }
          if (new Set(secHeads.map((h) => h.section)).size >= 2) {
            const bySec = new Map<number, { title: string; regions: Region[] }>();
            secHeads.forEach((h, j) => {
              const next = secHeads[j + 1], stopAt = next ? next.page : end, regions: Region[] = [];
              for (let p = h.page; p <= (next && next.y <= ms.page(next.page).top + 2 ? next.page - 1 : stopAt - (next ? 0 : 1)); p++) {
                const pg = ms.page(p), top = p === h.page ? Math.max(pg.top, h.y - 2) : pg.top, bot = next && p === next.page ? next.y - 2 : pg.bottom;
                if (bot - top > 3 && !empty(ms, p, [0, top, pg.w, bot], false)) regions.push({ page: p, rect: [0, top, pg.w, bot] });
              }
              if (!regions.length) return;
              const entry = bySec.get(h.section) ?? { title: h.title, regions: [] };
              entry.regions.push(...regions);
              bySec.set(h.section, entry);
            });
            for (const [section, entry] of bySec) shared.push({ part, section, title: entry.title, regions: entry.regions });
          } else shared.push({ part, title: title ? title[0]! + title.slice(1).toLowerCase() : "Marking instructions", regions: pagesOf(ms, scanFrom, end) });
        }
      } else if (!b) break;
      else if (headed) {                            // (each further part numbered from 1 again from the page its own
        const was = headOf(b.page);                 //  running head or heading names)
        let from = -1;
        for (let p = b.page + 1; p < ms.pages && from < 0; p++) { const h = headOf(p); if (h && h !== was) from = p; }
        if (from < 0) break;
        c = writtenRows(ms, 1, last.get(part) ?? 0, from, part);
        const cut = c[0]?.regions[0];
        if (!cut) break;
        const at = headY(from);
        stop = at !== null && (from < cut.page || at < cut.rect[1]) ? { page: from, y: at - 2 } : { page: cut.page, y: cut.rect[1] };
      } else {                                      // (a scheme naming no part: each numbered from 1 again after the one
        c = writtenRows(ms, 1, last.get(part) ?? 0, b.page, part, { page: b.page, y: b.y });   // before's last, old AH History 2014)
        const cut = c[0]?.regions[0];
        if (cut) {
          const lines = linesOf(ms.page(cut.page)).filter((l) => l.y < cut.rect[1]);   // (a page opening with the part's heading,
          const opens = lines.length <= HEAD_LINES && lines.some((l) => PART_LINE.test(l.text.trim()));   //  "Part 2" under its field's
          stop = { page: cut.page, y: opens ? ms.page(cut.page).top : cut.rect[1] };   //  title: none of the part before's)
        } else {                                    // (no rows: the block under its own heading to its paper's end, the
          const end = covers[k + 1] ?? ms.pages, own = ownHeading(ms, part, { page: b.page, y: b.y }, end, printedTitle(questions, part));   //  scheme of each of its
          if (!own) break;                          //  questions, Higher English's essays' grid)
          stop = { page: own.page, y: own.y - 2 };
          shared.push({ part, title: own.title, regions: pagesOf(ms, own.page, end, stop.y) });
        }
      }
      if (b && stop) b.regions = b.regions.filter((r) => r.page < stop.page || (r.page === stop.page && r.rect[1] < stop.y))   // (the part
        .map((r) => (r.page === stop.page ? { ...r, rect: [r.rect[0], r.rect[1], r.rect[2], Math.min(r.rect[3], stop.y)] as Region["rect"] } : r))
        .filter((r, j) => j === 0 || r.rect[3] - r.rect[1] > 3);   // before ends over this one's heading, old Higher History's
      written = written.concat(c);                  // "SPECIAL TOPIC 2" printed under Special Topic 1's last question)
    }
    const heading = begins.find((p) => p < (covers[1] ?? ms.pages));
    first = heading !== undefined ? { page: heading, y: Infinity } : written.length ? { page: written[0]!.page, y: written[0]!.y }
      : { page: startIn(0, covers[1] ?? ms.pages), y: Infinity };
  }
  return { key: [...key].sort((a, b) => a[0] - b[0]), written, shared, start: first };
}

