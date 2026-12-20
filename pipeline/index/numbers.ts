// Question numbers on a page (docs/converter/2_index.md, "Questions"; rules G1, G13).
//   candidates(page, headWord, cover) -> what may be a question's number; twoColumn(ix, page, cands),
//   numberedBand(page, cands): what the numbers say of a page's columns
// A number (G1) starts its line in the number zone (left of 0.16 W, or 0.45-0.58 W in a two-column page's right
// column): one or two digits, "." or "," within 3 pt ("17 ."), or glued to the question's first word ("31.The"); a
// word follows within 45 pt, or nothing within 100 pt, or the number is bold. Or a heading (G13): "Question 3" at the
// line's start (the social subjects'), alone on its line or with a title after a dash or colon ("Question 12 —
// Climate change", "Question 1: Lithosphere"), never "(continued)", a contents line's page ("… page 14") or a cover's
// list (a page printing the paper's "Total marks —").

import { strip } from "../core/chars.ts";
import { boxOf, midY, type Box } from "../core/geom.ts";
import { Furn, MARGIN_SIDE } from "../measures/furn.ts";
import { lookOf, type Family } from "../pdf/faces.ts";
import type { IxDoc, IxPage, IxWord } from "./doc.ts";

export interface Candidate { q: number; x: number; y: number; box: Box; face: string; bold: boolean; label: boolean; prefix?: string; hand?: boolean; heading?: boolean; title?: string; whole?: true; unnumbered?: true }
export interface Anchor extends Candidate { page: number; part: number; col: 0 | 1; two: boolean; zone: number; wide: boolean }

export const NUM = /^([A-Z])?(\p{Nd}{1,2})[.,]$/u, JOINED = /^([A-Z])?(\p{Nd}{1,2})\.(?=\p{Lu}\p{Ll})/u, DIGITS = /^\p{Nd}{1,2}$/u;
const PREFIXED_DIGITS = /^[A-Z]?\p{Nd}{1,2}$/u;
export const LABEL_START = /^\((?:[a-z]|i{1,3}|iv|v|vi{0,3})\)/;
const CONTINUED = /^\(?continued\b/i;
export const HEAD_NUM = /^Q?(\p{Nd}{1,2}):?$/u, DASH_START = /^[—–―:-]/, PAGE_REF = /\(?\bpages?\s*\p{Nd}+(?:\s*[–−-]\s*\p{Nd}+)?\)?$/iu, COVER_TOTAL = /Total marks\s*[—–―-]\s*\p{Nd}/u;
export const CHOOSE = /^Choose\s+(ONE|TWO)\s+(?:of|from)\s+the\s+following\b/iu;   // (a part's rubric over its tasks: Higher French's scenarios)
export const ONE_TASK = /^Attempt\s+(ONE|TWO)\s+tasks?\s+only\b/iu;   // (inside the first task it chooses among, under its heading and mark: Higher ESOL's Part 2)
/** a family as a face: the house face and Trebuchet's other cuts are one ("trebuchet") */
const faceOf = (f: Family) => lookOf(f) ?? f;

export function candidates(page: IxPage, headWord: string, cover: boolean): Candidate[] {
  const W = page.w, ws = page.words.filter((w) => strip(w.text)), out: Candidate[] = [];
  for (const w of ws) {
    const cy = midY(w.box);
    let line = ws.filter((v) => v !== w && v.box[1] - 2 < cy && cy < v.box[3] + 2), text = strip(w.text), box: Box = w.box;
    if (text.toLowerCase() === headWord.toLowerCase()) {   // (G13: "Question 3", the number its heading's; "QUESTION 10", N5 2014)
      const h = w.furn === Furn.FIXED || w.box[0] >= W * 0.16 ? null : heading(w, line.filter((v) => !v.furn || v.box[0] < W * MARGIN_SIDE));   // (not a list's of
                                                    // parts and pages, nor, of its line, the margin's "THIS MARGIN")
      if (h && !(cover && h.title !== undefined)) out.push({ ...h, face: faceOf(w.family), bold: w.bold, label: false, heading: true });   // (on a
                                                    // cover, alone on its line: N5 French 2023's "Text 1" under its paper's total, no list's)
      continue;
    }
    if (PREFIXED_DIGITS.test(text)) {              // (its stop set apart: "17 .", revised Higher Chemistry 2012)
      const stop = line.find((v) => v.text === "." && v.row === w.row && 0 <= v.box[0] - w.box[2] && v.box[0] - w.box[2] < 3);   // (on its
                                                    // baseline: a raised decimal point is no stop, "3·2", old AH Chemistry 2007)
      if (stop) { line = line.filter((v) => v !== stop); box = [w.box[0], Math.min(w.box[1], stop.box[1]), stop.box[2], Math.max(w.box[3], stop.box[3])]; text += "."; }
    }
    let m = NUM.exec(text), joined = false;
    if (!m) { m = JOINED.exec(text); joined = m !== null; }
    if (!m) continue;
    const x = box[0];
    if (!(x < W * 0.16 || (W * 0.45 < x && x < W * 0.58))) continue;
    if (joined) box = numberBox(page, w, m[0].length);
    const right = x > W * 0.45, strong = w.bold;
    const lefts = line.filter((v) => v.box[2] <= x + 1 && (!right || x - v.box[2] < (strong ? 5 : 20)));
    const rights = joined ? [w] : line.filter((v) => 0 <= v.box[0] - box[2] && v.box[0] - box[2] < 45);
    const alone = line.every((v) => v.box[0] - box[2] > 100);
    if (lefts.length || !(rights.length || (alone && !right) || strong)) continue;
    const next = line.filter((v) => v.box[0] >= box[2] - 0.5).sort((a, b) => a.box[0] - b.box[0])[0];
    if (next && CONTINUED.test(strip(next.text))) continue;   // (a question running on: "1. (continued)" would read as Paper 2's
                                                    // restart in a paper of few questions, AH Statistics' Paper 1)
    out.push({ q: Number(m[2]), x, y: box[1], box, face: faceOf(w.family), bold: w.bold, label: !!next && LABEL_START.test(strip(next.text)), ...(m[1] ? { prefix: m[1] } : {}) });
  }
  const ors = ws.filter((w) => w.text === "OR").map((w) => w.box[1]);   // (a rubric's list of choices is no questions' headings: "Question 3 —
  const ack = ws.find((w) => ACK_TITLE.test(strip(w.text)))?.box[1] ?? Infinity;   // (nor an acknowledgement's: "Text 1 - ever/shutterstock.com", N5 French 2016)
  return out.filter((c) => c.y < ack && !(c.heading && c.title && ors.some((y) => Math.abs(y - c.y) < LIST_LINE)));   //  depression", an OR under each but the last,
}                                                   //  Higher Psychology's "Attempt ONE Question"; the questions' own headings follow, their titles on the next line)
const MARKS_OFF = 200;              // pt: a number this far along a heading's line is in the marks column
const ACK_TITLE = /^ACKNOWLEDGE?MENTS?:?$/;   // (an acknowledgements page's title, in capitals)
const LIST_LINE = 34;               // pt: an OR between a list's lines stands this close to each

/** G13: a "Question n" heading's number, box and title, or null (a continuation, a contents line, an acknowledgement's
 *  "Question 9 Tom Young Wildlife/shutterstock.com": text after the number with no dash or colon, and not wholly in
 *  brackets, old Higher Geography 2008-11's "Question 1 (Rural Land Resources)") */
export function heading(w: IxWord, line: IxWord[]): Pick<Candidate, "q" | "x" | "y" | "box" | "title"> | null {
  const after = line.filter((v) => v.box[0] >= w.box[2] - 0.5 && v.text.toUpperCase() !== "MARKS").sort((a, b) => a.box[0] - b.box[0]), num = after[0];   // (the
                                                    // column's "MARKS" header on its line: N5 2023 Q9)
  if (after.length === 2 && DIGITS.test(strip(after[1]!.text)) && after[1]!.box[0] - w.box[2] > MARKS_OFF) after.pop();   // (a mark, alone after the
                                                    // number, N5 Modern Studies 2024 Q8; never a contents line's "… page 16")
  const m = num ? HEAD_NUM.exec(strip(num.text)) : null;
  if (!num || !m || num.box[0] - w.box[2] > 12) return null;
  const rest = after.slice(1).map((v) => v.text).join(" ").replace(/\s+/g, " ").trim(), colon = strip(num.text).endsWith(":");
  const bracketed = /^\((.+)\)$/.exec(rest), aside = /^\[.+\]$/.test(rest);   // (Higher Psychology 2019's "Question 6 [if you choose to attempt this question]")
  if (/continued/i.test(rest) || PAGE_REF.test(rest) || (rest && !colon && !DASH_START.test(rest) && !bracketed && !aside)) return null;
  const box: Box = [w.box[0], Math.min(w.box[1], num.box[1]), num.box[2], Math.max(w.box[3], num.box[3])];
  const title = aside ? "" : bracketed ? bracketed[1]!.trim() : rest.replace(DASH_START, "").trim();
  return { q: Number(m[1]), x: w.box[0], y: box[1], box, ...(title ? { title } : {}) };
}

/** a number glued to its first word: the box of its digits and stop only */
function numberBox(page: IxPage, w: IxWord, chars: number): Box {
  const ids: number[] = [];
  let n = 0;
  for (const k of w.ids) { if (n >= chars) break; ids.push(k); n += page.model.glyphs.c[k]!.length; }
  return boxOf(page.model.glyphs.box, ids);
}

/** a page of an older paper set in two columns: a right-column number of a multiple-choice question and none past
 *  them (old Higher Physics' Section B numbering runs on; a paper without multiple choice never) */
export function twoColumn(ix: IxDoc, page: IxPage, cands: Candidate[]): boolean {
  const n = ix.series.mcq;
  if (ix.series.layout === "current" || !n) return false;
  return cands.some((c) => c.x > page.w * 0.42 && c.q <= n) && !cands.some((c) => c.q > n);
}

/** a two-column page with no rule between its columns tells a band of columns by its numbers: a right-column number
 *  between two left ones, printed above the lower, reads across, so the lower stands under the columns, printed across
 *  the page (revised Higher Biology 2013 P1's Q8 and Q9 side by side over Q10); null where they read down their columns */
export function numberedBand(page: IxPage, cands: Candidate[]): [number, number][] | null {
  const mid = page.w * 0.42, left = cands.filter((c) => c.x <= mid).sort((a, b) => a.y - b.y), right = cands.filter((c) => c.x > mid);
  for (let i = 0; i + 1 < left.length; i++) {
    const a = left[i]!, b = left[i + 1]!;
    if (right.some((r) => a.q < r.q && r.q < b.q && r.y < b.y)) return [[Math.min(...cands.filter((c) => c.y < b.y).map((c) => c.y)), b.y - 2]];
  }
  return null;
}
