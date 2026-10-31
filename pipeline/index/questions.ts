// A paper's questions and the page regions each occupies (docs/converter/2_index.md, "Questions"; rules
// G1-G4, G8, G10-G12): numbers found on the page model's words, in one style; regions from each number to
// the next.
//   findQuestions(ix) -> { questions, numbers }
// A number (G1) starts its line in the number zone (left of 0.16 W, or 0.45-0.58 W in a two-column page's right
// column): one or two digits, "." or "," within 3 pt ("17 ."), or glued to the question's first word ("31.The"); a
// word follows within 45 pt, or nothing within 100 pt, or the number is bold. Or a heading (G13): "Question 3" at the
// line's start (the social subjects'), alone on its line or with a title after a dash or colon ("Question 12 —
// Climate change", "Question 1: Lithosphere"), never "(continued)", a contents line's page ("… page 14") or a cover's
// list (a page printing the paper's "Total marks —"). Numbers run expected .. expected + 3,
// set in the style (face, weight, heading or not) the paper's first three consecutive numbers share (G2); a number 12 pt right of
// the last is an indented step. Paper 2 starts at its cover or a restart at 1 (G3). A region runs from its number's
// ink top (G12) to the next question's, or page by page to the content area's foot, from each continuation page's
// content top (G10), or to the next section's heading before that (what a section prints before its first question, its
// rubric or its list of questions, is no question's: Higher Geography 2015-18's Section 3 page); a continuation region with nothing printed but furniture is no region (G4); an item the boundary
// would cut goes to the region holding its centre. Lines setting up several questions go to the first (G8). A
// paper's sections start at their "SECTION n" headings, numbered afresh after a later paper's cover (Higher
// Geography's Paper 2); the choices a section's rubric gives ("Attempt EITHER Question 1 OR Question 2", "Attempt any
// TWO questions") are read for the totals (G14, choices()).

import { isSpace, strip } from "../core/chars.ts";
import { boxOf, centreAt, midY, type Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import { roundEven } from "../core/geom.ts";
import { vocabulary } from "../core/vocabulary.ts";
import { lookOf, type Family } from "../pdf/faces.ts";
import { Furn } from "../measures/furniture.ts";
import { DrawKind } from "../pdf/paths.ts";
import { MARGIN_SIDE, divider, inkTop, wordsIn, type IxDoc, type IxPage, type IxWord } from "./doc.ts";
import { indexOverrides, questionsAt } from "./overrides.ts";
import { reach } from "./regions.ts";

export interface Region { page: number; rect: [number, number, number, number] }
export interface Question {
  part: number; q: number; page: number; box: Box; regions: Region[]; text: string; section: number | null;
  title?: string;                                  // a heading's title ("Climate change": G13)
  context?: { section?: string; part?: string };   // the titles of the section and part headings it is printed under
                                                    // (History's "The Wars of Independence, 1286–1328": G15)
  sources?: { n: string; regions: Region[]; part?: string }[];   // the sources it names, each its block's regions and the part
                                                    // naming it where a part does (G16)
  principles?: string[];                            // the scheme's marking principles its parts' types take (principles.ts)
  alternatives?: boolean;                           // its lettered parts are alternatives, one answered (G14: LETTERED)
  either?: boolean;                                 // its bare A and B are, a rubric naming it (G14: CHOICE_NAMED)
}
/** a choice a paper gives (G14): a candidate answers k of the groups, each a list of question numbers of the part */
export interface Choice { part: number; k: number; of: number[][] }
/** a question answered by one of its lettered parts (G14: "[Now attempt either question 29(a) OR 29(b)]", N5 History
 *  2022-23's modified papers): its marks one alternative's */
export const LETTERED = /\beither\s+question\s+(\p{Nd}{1,2})\s*\(a\)\s+OR\s+(?:\p{Nd}{1,2})?\s*\(b\)/giu;
/** a rubric over the questions it names, each answered by one of its alternatives: "A … OR B …" (Environmental Science),
 *  or its lettered parts where an OR parts them (N5 2014's "(a) … OR (b) …") */
const CHOICE_NAMED = /\bQuestions\s+(\p{Nd}{1,2})\s+and\s+(\p{Nd}{1,2})\s+each\s+contain\s+a\s+choice\b/giu;
interface Candidate { q: number; x: number; y: number; box: Box; face: string; bold: boolean; label: boolean; hand?: boolean; heading?: boolean; title?: string }
interface Anchor extends Candidate { page: number; part: number; col: 0 | 1; two: boolean; zone: number; wide: boolean }

const NUM = /^(\p{Nd}{1,2})[.,]$/u, JOINED = /^(\p{Nd}{1,2})\.(?=\p{Lu}\p{Ll})/u, DIGITS = /^\p{Nd}{1,2}$/u;
const LABEL_START = /^\((?:[a-z]|i{1,3}|iv|v|vi{0,3})\)/;
const CONTINUED = /^\(?continued\b/i;
const HEAD_NUM = /^Q?(\p{Nd}{1,2}):?$/u, DASH_START = /^[—–―:-]/, PAGE_REF = /\(?\bpages?\s*\p{Nd}+(?:\s*[–−-]\s*\p{Nd}+)?\)?$/iu, COVER_TOTAL = /Total marks\s*[—–―-]\s*\p{Nd}/u;
export const INDENT = 12;           // pt: a number this far right of the last is a numbered step inside a question
const HOME = 2;                     // pt: a heading this near the paper's first stands at the margin
const WORD_APART = 12;              // pt: wider than a word space, narrower than a gutter (two columns' lines stand 20 pt or more apart)
/** a family as a face: the house face and Trebuchet's other cuts are one ("trebuchet") */
const faceOf = (f: Family) => lookOf(f) ?? f;

function candidates(page: IxPage, headWord: string, cover: boolean): Candidate[] {
  const W = page.w, ws = page.words.filter((w) => strip(w.text)), out: Candidate[] = [];
  for (const w of ws) {
    const cy = midY(w.box);
    let line = ws.filter((v) => v !== w && v.box[1] - 2 < cy && cy < v.box[3] + 2), text = strip(w.text), box: Box = w.box;
    if (text.toLowerCase() === headWord.toLowerCase()) {   // (G13: "Question 3", the number its heading's; "QUESTION 10", N5 2014)
      const h = cover || w.furn === Furn.FIXED || w.box[0] >= W * 0.16 ? null : heading(w, line.filter((v) => !v.furn || v.box[0] < W * MARGIN_SIDE));   // (not a list's of
                                                    // parts and pages, nor, of its line, the margin's "THIS MARGIN")
      if (h) out.push({ ...h, face: faceOf(w.family), bold: w.bold, label: false, heading: true });
      continue;
    }
    if (DIGITS.test(text)) {                       // (its stop set apart: "17 .", revised Higher Chemistry 2012)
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
    out.push({ q: Number(m[1]), x, y: box[1], box, face: faceOf(w.family), bold: w.bold, label: !!next && LABEL_START.test(strip(next.text)) });
  }
  const ors = ws.filter((w) => w.text === "OR").map((w) => w.box[1]);   // (a rubric's list of choices is no questions' headings: "Question 3 —
  return out.filter((c) => !(c.heading && c.title && ors.some((y) => Math.abs(y - c.y) < LIST_LINE)));   //  depression", an OR under each but the last,
}                                                   //  Higher Psychology's "Attempt ONE Question"; the questions' own headings follow, their titles on the next line)
const MARKS_OFF = 200;              // pt: a number this far along a heading's line is in the marks column
const LIST_LINE = 34;               // pt: an OR between a list's lines stands this close to each

/** G13: a "Question n" heading's number, box and title, or null (a continuation, a contents line, an acknowledgement's
 *  "Question 9 Tom Young Wildlife/shutterstock.com": text after the number with no dash or colon, and not wholly in
 *  brackets, old Higher Geography 2008-11's "Question 1 (Rural Land Resources)") */
function heading(w: IxWord, line: IxWord[]): Pick<Candidate, "q" | "x" | "y" | "box" | "title"> | null {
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
function twoColumn(ix: IxDoc, page: IxPage, cands: Candidate[]): boolean {
  const n = ix.series.mcq;
  if (ix.series.layout === "current" || !n) return false;
  return cands.some((c) => c.x > page.w * 0.42 && c.q <= n) && !cands.some((c) => c.q > n);
}

/** a two-column page with no rule between its columns tells a band of columns by its numbers: a right-column number
 *  between two left ones, printed above the lower, reads across, so the lower stands under the columns, printed across
 *  the page (revised Higher Biology 2013 P1's Q8 and Q9 side by side over Q10); null where they read down their columns */
function numberedBand(page: IxPage, cands: Candidate[]): [number, number][] | null {
  const mid = page.w * 0.42, left = cands.filter((c) => c.x <= mid).sort((a, b) => a.y - b.y), right = cands.filter((c) => c.x > mid);
  for (let i = 0; i + 1 < left.length; i++) {
    const a = left[i]!, b = left[i + 1]!;
    if (right.some((r) => a.q < r.q && r.q < b.q && r.y < b.y)) return [[Math.min(...cands.filter((c) => c.y < b.y).map((c) => c.y)), b.y - 2]];
  }
  return null;
}

export function findQuestions(ix: IxDoc): { questions: Question[]; choices: Choice[]; lettered: Set<string>; numbers: { face: string; bold: boolean; x: Partial<Record<0 | 1, number>> } | null; twoColumn: number[]; gutters: number[] } {
  const v = vocabulary(ix.course).index, cover = new RegExp(v.cover), grid = new RegExp(v.grid), ends = new RegExp(v.ends, "i"), pageEnds = new RegExp(v.pageEnds, "i");
  const overrides = questionsAt(indexOverrides(ix.course), ix.doc.source.replace(/_paper$/, ""));   // (numbers placed by hand)
  const restarts = ix.series.parts >= 2, mcq = ix.series.mcq;
  const coverAfter = mcq ? mcq : 1, restartAfter = mcq ? mcq / 2 : 1;   // (G3: Paper 2 once Paper 1's questions are seen)
  const pageCands: { cands: Candidate[]; two: boolean; spans: [number, number][] | null }[] = [];
  for (let p = 0; p < ix.pages; p++) {
    const page = ix.page(p), cands = candidates(page, v.questionWord, coverPage(ix, p));
    for (const [q, op, x, y] of overrides) {
      if (op !== p) continue;
      for (let i = cands.length - 1; i >= 0; i--) if (cands[i]!.q === q) cands.splice(i, 1);
      cands.push({ q, x, y, box: [x - 2, y - 2, x + (q > 9 ? 16 : 11), y + 11], face: "", bold: false, label: false, hand: true });
    }
    const two = twoColumn(ix, page, cands);        // (the right column's zone only on a two-column page: a table's
    pageCands.push({ cands: two ? cands : cands.filter((c) => c.x < page.w * 0.16), two, spans: two ? divider(page).spans ?? numberedBand(page, cands) : null });   // "4." elsewhere)
  }
  const studies = caseStudies(ix, sections(ix));   // (a case study's own numbered lists are no questions')
  for (let p = 0; p < ix.pages; p++) pageCands[p]!.cands = pageCands[p]!.cands.filter((c) => !studies.some((b) => within(b, p, c.y)));
  const anchorsWith = (style: { face: string; bold: boolean; heading: boolean } | null): Anchor[] => {
    const anchors: Anchor[] = [];
    let expected = 1, part = 1;
    for (let p = 0; p < ix.pages; p++) {
      const txt = ix.text(p), page = ix.page(p), { cands, two, spans } = pageCands[p]!;
      if (restarts && txt.includes(v.paperTwo) && p > 3 && expected > coverAfter && part === 1 && txt.includes(v.paperTwoWith)) { part = 2; expected = 1; }
      if (!anchors.length && cover.test(txt)) continue;   // (an old cover numbers its instructions too)
      if (grid.test(txt)) continue;                    // (so does an answer grid's page of instructions, wherever it is
                                                    //  bound: AH Biology 2017's booklet after Section 1)
      const placed = cands.map((c) => {
        const col: 0 | 1 = two && c.x > page.w * 0.42 ? 1 : 0;
        let isTwo = two, zone = 0, wide = false;
        if (spans) {
          const inside = spans.find(([t, b]) => t - 10 < c.y && c.y < b);
          if (inside) zone = inside[0];
          else if (col === 1) zone = Math.max(0, ...spans.filter(([t]) => t <= c.y).map(([t]) => t));
          else { isTwo = false; wide = true; zone = c.y; }
        }
        return { ...c, page: p, part, col, two: isTwo, zone, wide };
      }).sort((a, b) => a.zone - b.zone || a.col - b.col || a.y - b.y);
      for (const c of placed) {
        if (restarts && c.q === 1 && expected > (part === 1 ? restartAfter : 2) && part < ix.series.parts && anchors.length && p > anchors[anchors.length - 1]!.page) { part++; expected = 1; }   // (a third section
                                                    // numbered from 1 again: old Higher Biology's Section C)
        const last = anchors[anchors.length - 1];
        if (last && last.part === part && !(c.col || c.two || last.col || last.two || c.hand) && c.x - last.x > INDENT && !(c.heading && Math.abs(c.x - anchors[0]!.x) <= HOME)) continue;   // (one
                                                    // placed by hand stands where it is: old Human Biology 2013's page set 20 pt right; a
                                                    // heading where the first stood is no step of a list: N5 Modern Studies 2026 sets Q7's sources' page 14 pt left,
                                                    // and Q8 after it stands back at the margin; N5 Geography's indented rubric list of its headings stays out)
        if (style && !c.hand && !!c.heading !== style.heading) continue;   // (a paper numbering by headings: no "1." of a list)
        if (style && c.face && c.face !== style.face && !(c.q === expected && c.label)) continue;   // (the face: a paper's
                                                    // weight varies, N5 Physics 2014's "2." printed regular)
        if (style && c.face && c.bold !== style.bold && c.q !== expected) continue;   // (the weight only for the number
                                                    // expected: a list's regular "4." inside AH Biology 2019 Q2 is none)
        if (expected <= c.q && c.q <= expected + 3) { anchors.push({ ...c, part }); expected = c.q + 1; }
      }
    }
    return anchors;
  };
  // (G2: the style the paper's first three consecutive numbers share, then every number in it)
  const loose = anchorsWith(null);
  let style: { face: string; bold: boolean; heading: boolean } | null = null;
  for (let i = 0; i + 2 < loose.length && !style; i++) {
    const [a, b, c] = [loose[i]!, loose[i + 1]!, loose[i + 2]!];
    if (b.q === a.q + 1 && c.q === b.q + 1 && b.part === a.part && c.part === a.part && a.face && a.face === b.face && b.face === c.face
      && !!a.heading === !!b.heading && !!b.heading === !!c.heading) style = { face: a.face, bold: a.bold, heading: !!a.heading };
  }
  if (!style && loose[0]?.face) style = { face: loose[0].face, bold: loose[0].bold, heading: !!loose[0].heading };   // (else the first number's: AH
  const anchors = style ? anchorsWith(style) : loose;                                 // Computing Science 2017's boxed steps)
  // regions
  const zones = new Map<number, Set<number>>();
  for (const a of anchors) (zones.get(a.page) ?? zones.set(a.page, new Set()).get(a.page)!).add(a.zone);
  const starts = sections(ix);
  const questions: Question[] = anchors.map((a, i) => {
    const nxt = anchors[i + 1] ?? null, cut = starts.find((s) => (s.page > a.page || (s.page === a.page && s.y > a.box[3]))
      && (!nxt || s.page < nxt.page || (s.page === nxt.page && s.y < nxt.box[1]))) ?? null;   // (the next section's heading before the next question)
    return { part: a.part, q: a.q, page: a.page, box: a.box, regions: regionsFor(ix, pageCands, zones, a, nxt, ends, pageEnds, cut),
      text: "", section: starts.length ? Math.max(1, ...starts.filter((s) => s.page < a.page || (s.page === a.page && s.y <= a.y)).map((s) => s.n)) : null,
      ...(a.title ? { title: a.title } : {}) };
  });
  const heads = headings(ix), parted = heads.some((h) => h.kind === "part");
  for (const q of questions) {                     // (G15: its section's and part's titles, in a paper organised in parts)
    if (!parted) break;
    const before = heads.filter((h) => h.page < q.page || (h.page === q.page && h.y <= q.box[1]));
    const sec = before.filter((h) => h.kind === "section").at(-1), part = before.filter((h) => h.kind === "part" && (!sec || h.page > sec.page || (h.page === sec.page && h.y > sec.y))).at(-1);
    if (sec || part) q.context = { ...(sec ? { section: sec.title } : {}), ...(part ? { part: part.title } : {}) };
  }
  setUp(ix, questions, anchors);
  leadIns(ix, questions);
  for (const q of questions) { q.regions = widened(ix, q.regions); for (const r of q.regions) reach(ix, r, true); }   // (rule B4)
  for (const q of questions) q.text = q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" | ");
  const material = giveStudies(ix, questions, studies, starts), sourced = readSources(ix, questions, heads);   // (G16: the sources cut out of the questions' regions)
  if (giveStudies(ix, questions, sectionLeads(ix, questions, starts, studies), starts) || sourced || material)
    for (const q of questions) q.text = q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" | ");
  const xs: [number[], number[]] = [[], []];
  for (const a of anchors) xs[(a.page % 2) as 0 | 1].push(a.box[0]);
  const x: Partial<Record<0 | 1, number>> = {};
  for (const p of [0, 1] as const) if (xs[p].length) x[p] = roundEven(median(xs[p]), 2);
  const twoPages = pageCands.flatMap((c, p) => (c.two ? [p] : [])), gutters = twoPages.filter((p) => !pageCands[p]!.spans);
  const lead = style ?? (anchors.length ? anchors[0]! : null);
  const lettered = new Set<string>();
  for (const q of questions) if (orBetweenParts(ix, q)) { lettered.add(`${q.part}_${q.q}`); q.alternatives = true; }
  for (let p = 0; p < ix.pages; p++) for (const m of ix.text(p).matchAll(LETTERED)) {
    const q = questions.find((x) => x.q === Number(m[1]) && x.page >= p - 1);
    if (q) { lettered.add(`${q.part}_${q.q}`); q.alternatives = true; }
  }
  for (let p = 0; p < ix.pages; p++) for (const m of ix.text(p).matchAll(CHOICE_NAMED)) for (const n of [m[1]!, m[2]!]) {
    const q = questions.find((x) => x.q === Number(n) && x.page >= p - 1);
    if (!q) continue;
    if (/\bOR\s+\(b\)/.test(q.text)) { lettered.add(`${q.part}_${q.q}`); q.alternatives = true; } else q.either = true;
  }
  return { questions, choices: choices(ix, questions, starts, heads), lettered, numbers: lead ? { face: lead.face, bold: lead.bold, x } : null, twoColumn: twoPages, gutters };
}


const marksHeaders = new WeakMap<IxDoc, [number, number][][]>();   // (per page: its MARKS headers' left and right edges)
/** (x0, x1) of a question's region on a page */
function columnRange(ix: IxDoc, p: number, col: 0 | 1, two: boolean, mcq: boolean): [number, number] {
  const page = ix.page(p), W = page.w;
  if (two) { const d = divider(page).x; return col === 0 ? [W * 0.04, d - 3] : [d + 3, W * 0.97]; }
  if (ix.series.layout !== "current") return [0, W];
  let headers = marksHeaders.get(ix);
  if (!headers) marksHeaders.set(ix, (headers = Array.from({ length: ix.pages }, (_, q) => {
    const pg = ix.page(q);
    return pg.words.filter((w) => w.text.toUpperCase() === "MARKS" && w.box[1] < pg.h * 0.1).map((w) => [w.box[0], w.box[2]] as [number, number]);
  })));
  const right = (hs: [number, number][]) => hs.filter(([x]) => x > W * 0.7).map(([, x]) => x);   // (in this page's right margin)
  let marks = right(headers[p]!);                  // (a booklet stops at its MARKS column, never clipping body text)
  if (!marks.length && mcq) return [24, W - 24];
  if (!marks.length) { const every = headers.flatMap(right).sort((a, b) => a - b); marks = every.length ? [every[every.length >> 1]!] : []; }
  if (!marks.length) return [0, W];
  const margin = new Set(["MARKS", ...vocabulary(ix.course).margin.flatMap((m) => m.toUpperCase().split(" "))]);
  const body = page.words.filter((w) => strip(w.text) && !margin.has(w.text.toUpperCase()) && w.box[0] < W * 0.92 && page.h * 0.06 < w.box[1] && w.box[1] < page.h * 0.92).map((w) => w.box[2]);
  return [24, Math.max(Math.max(...marks) + 1, ...body.map((x) => x + 2))];
}

/** a question's top: the ink top of its number's line (G12) */
function startY(ix: IxDoc, page: IxPage, a: Candidate, x0: number, x1: number): number {
  let top = a.box[1];
  for (const w of page.words) if (w.box[1] < a.box[3] && w.box[3] > a.box[1] && w.box[0] >= x0 && w.box[0] <= x1 && strip(w.text) && !w.furn) top = Math.min(top, w.box[1]);
  return inkTop(ix, page, top, x0, x1);
}

/** G4: a region holding nothing printed outside furniture (glyph, drawing or picture); rules: whether a rule alone is
 *  content (a paper's ruled answer space is; a scheme table's borders are not) */
export function empty(ix: IxDoc, p: number, r: Box, rules = true): boolean {
  const pg = ix.doc.page(p), fu = ix.measures.furniture[p]!, g = pg.glyphs;
  const inside = (b: ArrayLike<number>, i: number) => centreAt(b, i, r);
  for (let k = 0; k < g.n; k++) if (!fu.glyph[k] && !isSpace(g.c[k]!) && inside(g.box, k)) return false;
  for (let d = 0; d < pg.drawings.n; d++) if (!fu.drawing[d] && (rules || pg.drawings.kind[d] === DrawKind.SHAPE) && inside(pg.drawings.box, d)) return false;
  for (let i = 0; i < pg.pictures.n; i++) if (inside(pg.pictures.box, i)) return false;
  return true;
}

/** a region ends above a "[Turn over" or "[END OF …" printed inside it (part way down a page: the last question on it) */
function cutTurn(page: IxPage, x0: number, x1: number, y0: number, y1: number): number {
  let y = y1;
  for (const w of page.words) if ((w.text.startsWith("[Turn") || w.text.startsWith("[END")) && x0 - 5 <= w.box[0] && w.box[0] <= x1 && y0 < w.box[1] && w.box[1] < y1) y = Math.min(y, w.box[1] - 3);
  return y;
}

/** rule B between two questions: a boundary never cuts an item (a glyph, drawing or picture outside furniture, short
 *  of half the page): it moves to the item's top when its centre is below, else to its bottom, until clear */
function clear(ix: IxDoc, p: number, x0: number, x1: number, y: number): number {
  const pg = ix.doc.page(p), fu = ix.measures.furniture[p]!, g = pg.glyphs, items: [number, number][] = [];
  const add = (b: ArrayLike<number>, i: number) => { if (b[4 * i + 2]! > x0 && b[4 * i]! < x1 && b[4 * i + 3]! - b[4 * i + 1]! < pg.h / 2) items.push([b[4 * i + 1]!, b[4 * i + 3]!]); };
  for (let k = 0; k < g.n; k++) if (!fu.glyph[k] && !isSpace(g.c[k]!)) add(g.box, k);
  for (let d = 0; d < pg.drawings.n; d++) if (!fu.drawing[d]) add(pg.drawings.box, d);
  for (let i = 0; i < pg.pictures.n; i++) add(pg.pictures.box, i);
  for (let round = 0; round < 50; round++) {
    const cut = items.find(([a, b]) => a + 0.5 < y && y < b - 0.5);
    if (!cut) return y;
    y = (cut[0] + cut[1]) / 2 > y ? cut[0] - 0.5 : cut[1] + 0.5;
  }
  return y;
}

function regionsFor(ix: IxDoc, pageCands: { cands: Candidate[]; two: boolean; spans: [number, number][] | null }[], zones: Map<number, Set<number>>,
  a: Anchor, nxt: Anchor | null, ends: RegExp, pageEnds: RegExp, cut: { page: number; y: number } | null): Region[] {
  const v = vocabulary(ix.course).index, mcq = ix.course.isMcq(ix.doc.source.replace(/_paper$/, ""), a.part, a.q);
  const segs: Region[] = [];
  let p = a.page, col: 0 | 1 = a.col, y0: number | null = null, zone = a.zone;
  const add = (r: Region) => {                     // (G4: a continuation holding only furniture is no region)
    const continuation = !(r.page === a.page && col === a.col);
    if (r.rect[3] > r.rect[1] && !(continuation && empty(ix, r.page, r.rect))) segs.push(r);
  };
  const bandAt = (q: number, y: number) => (pageCands[q]!.spans ?? []).find(([t, b]) => t - 10 < y && y < b) ?? null;
  for (;;) {
    const page = ix.page(p);
    const two = p === a.page ? a.two : pageCands[p]!.two || (!!nxt && nxt.page === p && nxt.two);
    const [x0, x1] = columnRange(ix, p, col, two, mcq);
    if (y0 === null) y0 = startY(ix, page, a, x0, x1);
    const later = two && !!nxt && nxt.page === p && nxt.zone > zone;   // (the next starts lower down, in columns or across)
    if (cut?.page === p) {                          // (the next section's heading ends it)
      add({ page: p, rect: [x0, y0, x1, cutTurn(page, x0, x1, y0, Math.min(clear(ix, p, x0, x1, cut.y), page.bottom))] });
      break;
    }
    if (nxt && nxt.page === p && (!two || nxt.col === col) && !later) {
      const y1 = clear(ix, p, x0, x1, startY(ix, page, nxt, x0, x1));
      add({ page: p, rect: [x0, y0, x1, cutTurn(page, x0, x1, y0, Math.min(y1, page.bottom))] });
      break;
    }
    let bottom = page.bottom;
    const here = two ? bandAt(p, y0) : null;
    if (here && [...(zones.get(p) ?? [])].some((z) => z > here[0])) bottom = Math.min(bottom, here[1]);   // (a column ends with its band's rule)
    if (later) bottom = Math.min(bottom, nxt.wide || nxt.col === col ? clear(ix, p, x0, x1, startY(ix, page, nxt, x0, x1)) : nxt.zone - 2);   // (in
                                                    // its column: at its ink top, a fraction's numerator over its number, old AH Chemistry 2012 Q20)
    add({ page: p, rect: [x0, y0, x1, cutTurn(page, x0, x1, y0, bottom)] });
    if (two && col === 0) { col = 1; y0 = Math.max(page.top, here ? here[0] : 0); continue; }
    if (later) break;
    p++; col = 0; zone = 0;
    if (p >= ix.pages) break;
    if ((!nxt || nxt.part !== a.part) && endsPaper(ix, p, ends, pageEnds)) break;
    if (nxt && nxt.part !== a.part && nxt.page === p) break;   // (the next part's first page is its own: its heading and
                                                    // instructions, old Higher Biology's Section C)
    while (p < ix.pages - 1 && ix.furnitureText(p).includes(v.blank.toUpperCase()) && !(nxt && nxt.page === p)) p++;   // (a blank page is neither's)
    y0 = ix.page(p).top;
  }
  if (segs.length > 16) process.emitWarning(`${ix.doc.source} Q${a.q}: ${segs.length} regions`);
  return segs;
}

/** the paper ends before page p: an end phrase on the page before, a page ending it ("[BLANK PAGE]", "ADDITIONAL
 *  SPACE FOR ANSWERS", acknowledgements, a cover's "Total marks —"), its furniture's words matched; or a near-empty page */
function endsPaper(ix: IxDoc, p: number, ends: RegExp, pageEnds: RegExp): boolean {
  return ends.test(ix.furnitureText(p - 1)) || pageEnds.test(ix.furnitureText(p)) || ix.page(p).words.filter((w) => strip(w.text)).length < 8;
}

/** where the paper's sections start: each "SECTION n" heading after the cover, n in order, or 1 again after a later
 *  paper's cover (a page printing its "Total marks —": Higher Geography's Paper 2), numbered on through the papers;
 *  each with the lines under it on its page before the next question or heading, its rubric ("Attempt any TWO
 *  questions") */
/** a contents page listing the paper's sections: three or more of its lines end in a page reference ("pages 04–05": N5
 *  History's parts) and it prints more than one "SECTION n" (a section's own contents page, N5 Geography's Section 3
 *  listing its six issues under its heading, opens the section) */
const contents = (ix: IxDoc, p: number) => { const ls = linesOf(ix.page(p)); return ls.filter((l) => PAGE_REF.test(l.text.trim())).length >= 3 && ls.filter((l) => /^SECTION\s+\p{Nd}/iu.test(l.text.trim())).length > 1; };

interface SectionStart { page: number; y: number; n: number; rubric: string }
function sections(ix: IxDoc): SectionStart[] {
  if (!ix.series.sections) return [];
  const re = new RegExp(vocabulary(ix.course).index.section, "i"), out: SectionStart[] = [];   // (any case: Higher History 2015's
                                                    // small capitals, "SEcTion 1", as its text maps them)
  let printed = 0, afresh = false;
  for (let p = 1; p < ix.pages; p++) {
    if (COVER_TOTAL.test(ix.text(p))) { afresh = out.length > 0; continue; }
    if (contents(ix, p)) continue;
    const lines = linesOf(ix.page(p));
    lines.forEach((line, i) => {
      const m = re.exec(line.text);
      if (!m || !(Number(m[1]) === printed + 1 || (afresh && Number(m[1]) === 1))) return;
      printed = Number(m[1]); afresh = false;
      const under: string[] = [];
      for (const l of lines.slice(i + 1, i + 5)) { if (re.test(l.text) || NUM.test(strip(l.words[0]!.text)) || strip(l.words[0]!.text).toLowerCase() === vocabulary(ix.course).index.questionWord.toLowerCase()) break; under.push(l.text); }
      out.push({ page: p, y: line.y, n: out.length + 1, rubric: under.join(" ") });
    });
  }
  return out;
}

/** G15: the paper's section and part headings, in any case ("SEcTion 1 — ScoTTiSh": Higher History 2015's small capitals
 *  as its text maps them; a question's context recorded only in a paper with part headings:
 *  History's contexts; a science's "SECTION 1 — Answer grid" titles nothing) ("SECTION 1 — SCOTTISH CONTEXTS — 29 marks", "Part A — The Wars of
 *  Independence, 1286–1328", "PART B ― HISTORICAL SOURCES ― 40 marks"), each with its title (its marks left off) and
 *  its rubric (the lines under it before the next question or heading); never a cover's or a contents page's (a line
 *  ending in a page reference); a running head repeating the last is no new one */
interface Heading { kind: "section" | "part"; page: number; y: number; key: string; title: string; rubric: string }
const SECTION_HEAD = /^SECTION\s+(\p{Nd}{1,2})\s*[—–―-]\s*(.+)$/iu, PART_HEAD = /^(?:PART\s+([A-Z])\s*[—–―-]|SPECIAL\s+TOPIC\s+(\p{Nd}{1,2})\s*:)\s*(.+)$/iu, HEAD_MARKS = /\s*[—–―-]\s*\p{Nd}+\s*marks\s*$/u;
const FIELD_HEAD = /^\((\p{Nd}{1,2})\)\s+(["“]?\p{Lu}.*)$/u, PART_N = /^Part\s+(\p{Nd})$/u;
/** a line's heading: "SECTION 1 — …", "PART B — …", "SPECIAL TOPIC 2: …" (old Higher History's, a part), old AH
 *  History's "(1)  Northern Britain from the Romans to AD 1000" (a section, its field) and "Part 2" (a part) */
function headingOf(text: string): { kind: "section" | "part"; key: string; title: string } | null {
  let m = SECTION_HEAD.exec(text) ?? FIELD_HEAD.exec(text);
  if (m) return { kind: "section", key: m[1]!, title: m[2]! };
  if ((m = PART_N.exec(text))) return { kind: "part", key: m[1]!, title: text };
  return (m = PART_HEAD.exec(text)) ? { kind: "part", key: (m[1] ?? m[2]!).toUpperCase(), title: m[3]! } : null;
}
function headings(ix: IxDoc): Heading[] {
  const out: Heading[] = [];
  for (let p = 1; p < ix.pages; p++) {
    if (COVER_TOTAL.test(ix.text(p)) || contents(ix, p)) continue;
    const lines = linesOf(ix.page(p)), W = ix.page(p).w;
    lines.forEach((line, i) => {
      const own = line.words.filter((w) => w.furn !== Furn.MARGIN && w.furn !== Furn.HEADER);   // (not the margin's "DO NOT WRITE IN
      const text = own.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim(), h = headingOf(text);   // THIS MARGIN", "MARKS")
      const x0 = line.words[0]!.box[0], centred = Math.abs((x0 + line.words.at(-1)!.box[2]) / 2 - W / 2) < W * 0.05;   // (left, or
      if (!h || PAGE_REF.test(text) || /continued\)?(?:\s+MARKS)?$/i.test(text) || (x0 > W * 0.45 && !centred)) return;   // centred: old AH's "Part 2";
                                                    // a page's "MARKS" on its running head's line, N5 Classical Studies 2023)
      const { kind, key } = h, title = h.title.replace(HEAD_MARKS, "").replace(/^\p{Nd}+\s*marks?\b\s*/iu, "").trim();
      if (!/\p{L}{2}/u.test(title)) return;         // (a science's "SECTION 1 — 20 marks": no title)
      const last = out.filter((h) => h.kind === kind).at(-1);
      if (last && last.key === key && (kind === "section" || (last.title === title && !out.slice(out.indexOf(last) + 1).some((h) => h.kind === "section")))) return;   // (a
                                                    // running head, its dash set otherwise: AH History's "1249−1334")
      const under: string[] = [];
      for (const l of lines.slice(i + 1, i + 5)) { const t = l.text.trim(); if (headingOf(t) || NUM.test(strip(l.words[0]!.text))) break; under.push(t); }
      out.push({ kind, page: p, y: line.y, key, title, rubric: under.join(" ") });
    });
  }
  return out;
}

/** G16: History's sources. A source's block starts at its label at the line's start ("Source A", "Source B is from …",
 *  "Source A from Michael Brown, …") or at a lead-in naming it ("Sources A and B are about …", "Source C describes …":
 *  the first named's; a question's own lines are indented past its number) and
 *  runs to the next block, a question's number or a part's label, a heading, a fixed rubric ("Attempt ALL of the following questions",
 *  "[Now attempt either …]") or "OR" line, on over a page's foot to the next page's content. Each block is cut out of
 *  every question's regions and goes to the question naming it ("How fully does Source D …", "Sources B and C"), in
 *  its section and part (G15). Returns whether the paper has any. */
const SOURCE_START = /^(?:Sources?|SOURCES?)\s+([A-Z]|\p{Nd}{1,2})\b/u;   // (its label or a lead-in at the line's start: "Source C
                                                    // describes …"; old AH History's "SOURCE A")
const SOURCE_NAMED = /\bSources?\s+((?:[A-Z]|\p{Nd}{1,2})(?:\s*(?:,|and|&)\s*(?:[A-Z]|\p{Nd}{1,2}))*)\b/gu;
const QUESTION_LINE = /^Question\s+\p{Nd}{1,2}\b/iu;   // (a heading's number: no source runs on past it)
const SOURCE_ALONE = /^SOURCE\s+\p{Nd}{1,2}$/u;     // (a numbered source's label, centred over it: N5 Modern Studies')
export const SOURCE_STOP = /^(?:Attempt\s+ALL\b|Attempt\s+the\s+following\b|Study\s+the\s+sources\b|\[Now\s+(?:attempt|go)\b|OR$|Using\s+Sources?\b|You\s+must\s+decide\b)/i;   // (the last two a question's task under its sources: N5 Modern Studies')
const SOURCE_RUNS_ON = /\(continued\)/i;              // (a page's running heading: the source goes on under it)
/** r less the band of b */
function cutRegion(r: Region, b: Region): Region[] {
  if (r.page !== b.page || b.rect[3] <= r.rect[1] || b.rect[1] >= r.rect[3]) return [r];
  const out: Region[] = [];
  if (b.rect[1] > r.rect[1] + 1) out.push({ page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], b.rect[1]] });
  if (b.rect[3] < r.rect[3] - 1) out.push({ page: r.page, rect: [r.rect[0], b.rect[3], r.rect[2], r.rect[3]] });
  return out;
}

function readSources(ix: IxDoc, questions: Question[], heads: Heading[]): boolean {
  type Block = { letter: string; scope: string; regions: Region[] };
  const blocks: Block[] = [], scopeAt = (p: number, y: number, part = (questions.find((q) => q.page > p || (q.page === p && q.box[1] > y)) ?? questions.at(-1))?.part ?? 0) => {
    const before = heads.filter((h) => h.page < p || (h.page === p && h.y <= y));   // (its headings', and its numbering's: the
    return `${before.filter((h) => h.kind === "section").at(-1)?.key ?? ""}/${before.filter((h) => h.kind === "part").at(-1)?.key ?? ""}#${part}`;
  };                                                // part of the next question, or the last one's, old AH History
                                                    // 2014's eleven fields each its Sources A-D, under no heading the
                                                    // index reads; N5 2022's Source D after its last number, in Q95)
  let open: Block | null = null;
  for (let p = 1; p < ix.pages; p++) {
    if (COVER_TOTAL.test(ix.text(p))) { open = null; continue; }
    const page = ix.page(p), W = page.w, lines = linesOf(page).filter((l) => l.words.some((w) => !w.furn) && l.y >= page.top - 1 && l.y < page.bottom);
    let top: number | null = open ? page.top : null;
    const close = (y: number) => { if (open && top !== null && y > top + 1) open.regions.push({ page: p, rect: [24, top, W - 24, y] }); };
    for (const line of lines) {
      const t = line.text.trim(), first = line.words[0]!, left = first.box[0] < W * 0.13;
      const start = left || SOURCE_ALONE.test(t) ? SOURCE_START.exec(t) : null;
      const stop = !start && ((left && (NUM.test(strip(first.text)) || QUESTION_LINE.test(t))) || (headingOf(t) !== null && !SOURCE_RUNS_ON.test(t)) || SOURCE_STOP.test(t)
        || LABEL_START.test(strip(first.text)));   // (a part's label: N5 2022's "(b) How fully does Source E …")
      if (start) {
        const letter = start[1]!;
        if (open && open.letter === letter && open.regions.length === 0 && top !== null) continue;   // (its label under its lead-in)
        close(line.y - 2);
        open = { letter, scope: scopeAt(p, line.y), regions: [] };
        blocks.push(open);
        top = line.y - 2;
        continue;
      }
      if (stop && open) { close(line.y - 2); open = null; top = null; }
    }
    if (open) close(page.bottom);
  }
  if (!blocks.length) return false;
  // (a lead-in's block and its first source's label: one block, the lead-in's)
  for (let i = blocks.length - 1; i > 0; i--) {
    const a = blocks[i - 1]!, b = blocks[i]!;
    if (a.letter === b.letter && a.scope === b.scope) { a.regions.push(...b.regions); blocks.splice(i, 1); }
  }
  for (const q of questions) {
    for (const b of blocks) for (const br of b.regions) q.regions = q.regions.flatMap((r) => cutRegion(r, br));
    q.regions = q.regions.filter((r) => !empty(ix, r.page, r.rect));
  }
  for (const q of questions) {
    const scope = scopeAt(q.page, q.box[1], q.part), named = new Set<string>();
    for (const m of q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" ").matchAll(SOURCE_NAMED))
      for (const l of m[1]!.split(/\s*(?:,|and|&)\s*/)) named.add(l.trim());
    const mine = blocks.filter((b) => b.scope === scope && named.has(b.letter) && b.regions.length);
    if (mine.length) q.sources = mine.map((b) => ({ n: b.letter, regions: b.regions }));
  }
  for (const b of blocks) {                          // (a source no question names is the next one's, printed over it: AH Classical
    if (!b.regions.length || questions.some((q) => q.sources?.some((s) => s.regions === b.regions))) continue;   //  Studies 2016 Q28's "To what extent …")
    const at = b.regions[0]!, next = questions.find((q) => scopeAt(q.page, q.box[1], q.part) === b.scope && (q.page > at.page || (q.page === at.page && q.box[1] >= at.rect[3] - 2)));
    if (next) (next.sources ??= []).push({ n: b.letter, regions: b.regions });
  }
  return true;
}

/** a case study, an article or a scenario several questions share, printed before them: from a rubric ("Read ALL the
 *  following information and attempt ALL the questions that follow") or its section's start, to the line handing over
 *  to its questions ("The following questions are based on the case study", "Questions"), else to the next question.
 *  `to` null: it ends at the next question, found after the numbers. N5 Business Management prints a second one after
 *  its first question: `from` null, it starts under that question's last mark */
interface Study { from: { page: number; y: number } | null; to: { page: number; y: number } | null; closed: boolean }
const STUDY_OPENS = /^Read\s+(?:through\s+)?(?:ALL\s+)?the\s+following\b/i, STUDY_ONE = /\bquestion\s+(?:below|that\s+follows|which\s+follows)\b/i;
const STUDY_CLOSES = /^(?:The\s+following\s+questions?\s+(?:is|are)\s+based\s+on\b|You\s+should\s+note\s+that\s+although\b|Questions$)/i;
const CLOSE_LINES = 60;             // pt: two hand-over lines this near close one study ("QUESTIONS", "You should note …": old Higher Business Management)

function caseStudies(ix: IxDoc, starts: readonly SectionStart[]): Study[] {
  const out: Study[] = [];
  let open: Study["from"] = null, closedAt: { page: number; y: number } | null = null;
  for (let p = 1; p < ix.pages; p++) {
    if (coverPage(ix, p)) continue;
    const page = ix.page(p);
    for (const line of linesOf(page)) {
      if (!line.words.some((w) => !w.furn) || line.y < page.top - 1 || line.y >= page.bottom) continue;
      const t = line.text.trim();
      if (STUDY_OPENS.test(t) && !STUDY_ONE.test(t)) { if (open) out.push({ from: open, to: null, closed: false }); open = { page: p, y: line.y - 2 }; continue; }
      if (!STUDY_CLOSES.test(t) || (closedAt?.page === p && line.y - closedAt.y < CLOSE_LINES)) continue;
      const at: { page: number; y: number } = { page: p, y: line.y - 2 }, before = (s: { page: number; y: number }) => s.page < p || (s.page === p && s.y <= line.y);
      const start = [...starts].reverse().find(before), first = !closedAt || (start && (start.page > closedAt.page || (start.page === closedAt.page && start.y > closedAt.y)));
      out.push({ from: open ?? (first && start ? { page: start.page, y: start.y } : null), to: at, closed: true });
      open = null; closedAt = at;
    }
  }
  if (open) out.push({ from: open, to: null, closed: false });
  return out;
}

/** a cover, its list of options numbering nothing: a page printing the paper's total under no column of marks (a paper
 *  opening on its first question prints both: N5 Sociology's "Total marks — 70", then "Question 1") */
const coverPage = (ix: IxDoc, p: number) => COVER_TOTAL.test(ix.text(p)) && !/\bMARKS\b/.test(ix.text(p));

/** a place in a study its numbers are no questions' */
function within(b: Study, p: number, y: number): boolean {
  if (!b.from || !b.to) return false;
  const after = p > b.from.page || (p === b.from.page && y >= b.from.y), before = p < b.to.page || (p === b.to.page && y < b.to.y);
  return after && before;
}

/** each study's block cut out of the questions round it and given, as a source, to those it serves: the questions
 *  after it, up to the next study or section -> whether there was any */
function giveStudies(ix: IxDoc, questions: Question[], studies: readonly Study[], starts: readonly SectionStart[]): boolean {
  const after = (q: Question, at: { page: number; y: number }) => q.page > at.page || (q.page === at.page && q.box[1] >= at.y);
  let any = false;
  studies.forEach((b, i) => {
    const firstQ = questions.find((q) => after(q, b.to ?? b.from!));
    if (!firstQ) return;
    const to = b.to ?? { page: firstQ.page, y: firstQ.box[1] - 2 }, from = b.from ?? underLastMark(ix, questions, to);
    if (!from) return;
    const regions: Region[] = [];
    for (let p = from.page; p <= to.page; p++) {
      const page = ix.page(p), top = p === from.page ? from.y : page.top, bottom = p === to.page ? to.y : page.bottom;
      if (bottom > top + 1) regions.push({ page: p, rect: [24, top, page.w - 24, bottom] });
    }
    if (!regions.length) return;
    const nextStudy = studies[i + 1], cut = [...(nextStudy?.from ? [nextStudy.from] : []), ...(nextStudy?.to ? [nextStudy.to] : []), ...starts.filter((s) => after({ page: s.page, box: [0, s.y, 0, 0] } as unknown as Question, to)).map((s) => ({ page: s.page, y: s.y }))];
    const served = questions.filter((q) => after(q, to) && !cut.some((c) => after(q, c)));
    for (const q of questions) {
      q.regions = q.regions.flatMap((r) => regions.reduce<Region[]>((rs, br) => rs.flatMap((x) => cutRegion(x, br)), [r])).filter((r) => !empty(ix, r.page, r.rect));
    }
    if (b.closed && served[0] && served[0].regions[0]?.page === to.page && served[0].regions[0].rect[1] > to.y) served[0].regions[0].rect[1] = to.y;   // (the hand-over line: its first question's)
    for (const q of served) (q.sources ??= []).push({ n: "case", regions });
    any = true;
  });
  return any;
}

/** what a section prints between its rubric and its first question, words a line's furniture does not explain (Higher
 *  Philosophy's "Read the following passage.", Higher Physical Education's table): a study its questions share */
function sectionLeads(ix: IxDoc, questions: readonly Question[], starts: readonly SectionStart[], studies: readonly Study[]): Study[] {
  const out: Study[] = [], held = questions.flatMap((q) => (q.sources ?? []).flatMap((x) => x.regions));
  for (const s of starts) {
    const first = questions.find((q) => q.section === s.n), r = first?.regions[0];
    if (!r || r.page !== s.page) continue;
    if (studies.some((b) => b.to?.page === s.page && s.y <= b.to.y && b.to.y <= r.rect[3])) continue;
    const lines = linesOf(ix.page(s.page)).filter((l) => l.y > s.y + 1 && l.y < r.rect[1] - 1 && l.words.some((w) => !w.furn && strip(w.text))
      && !held.some((h) => h.page === s.page && h.rect[1] <= l.y && l.y < h.rect[3]));
    if (lines.length) out.push({ from: { page: s.page, y: lines[0]!.y - 2 }, to: { page: s.page, y: r.rect[1] }, closed: false });
  }
  return out;
}

/** where a study printed after a question starts: under the last mark of the question before it */
function underLastMark(ix: IxDoc, questions: readonly Question[], to: { page: number; y: number }): { page: number; y: number } | null {
  const before = questions.filter((q) => q.page < to.page || (q.page === to.page && q.box[1] < to.y)).at(-1);
  if (!before) return null;
  for (let p = to.page; p >= before.page; p--) {
    const page = ix.page(p), marks = linesOf(page).filter((l) => (p < to.page || l.y < to.y) && l.words.some((w) => !w.furn && w.box[0] > page.w * 0.85 && /^\p{Nd}{1,2}$/u.test(strip(w.text))));
    if (marks.length) return { page: p, y: marks.at(-1)!.y + 14 };
  }
  return { page: to.page, y: ix.page(to.page).top };
}

/** a passage or a picture printed for the one question after it ("Read the following case study and answer the question
 *  below", "Image for Q2" over Art and Design's number): the question's, as printed, and none of the question before's */
export const PICTURE_FOR = /^Images?\s+for\s+(?:Q|Question\s+)\p{Nd}{1,2}$/iu, SELECT_ONE = /^Select\s+ONE\s+of\s+the\s+following\b/;   // (the rubric's capitals: N5 Media's list of texts; a question's own "Select one of the following" stays in it)
const PICTURE_BELOW = /^Refer\s+to\s+this\s+image\b/i;   // (a line under its picture, Higher Photography's: the lead starts at the picture)

/** the top of the picture nearest above y, or y */
function pictureTop(page: IxPage, y: number): number {
  const pics = page.model.pictures, bottoms = Array.from({ length: pics.n }, (_, i) => i).filter((i) => pics.box[4 * i + 3]! <= y);
  const nearest = bottoms.sort((a, b) => pics.box[4 * b + 3]! - pics.box[4 * a + 3]!)[0];
  return nearest === undefined ? y : pics.box[4 * nearest + 1]! - 2;
}

function leadIns(ix: IxDoc, questions: Question[]): void {
  for (let p = 1; p < ix.pages; p++) {
    const page = ix.page(p);
    for (const line of linesOf(page)) {
      const t = line.text.trim(), below = PICTURE_BELOW.test(t);
      if (!(STUDY_OPENS.test(t) && STUDY_ONE.test(t)) && !PICTURE_FOR.test(t) && !SELECT_ONE.test(t) && !below) continue;
      const y = below ? pictureTop(page, line.y) : line.y - 2, i = questions.findIndex((q) => q.page > p || (q.page === p && q.box[1] > y));
      const next = questions[i], last = questions[i - 1];
      if (!next) continue;
      if (last) last.regions = last.regions.flatMap((r) => (r.page > p || (r.page === p && r.rect[1] >= y) ? [] : r.page === p && r.rect[3] > y ? [{ page: p, rect: [r.rect[0], r.rect[1], r.rect[2], y] as Region["rect"] }] : [r]));
      if (next.page === p) next.regions[0]!.rect[1] = Math.min(next.regions[0]!.rect[1], y);
      else next.regions.unshift({ page: p, rect: [next.regions[0]!.rect[0], y, next.regions[0]!.rect[2], page.bottom] });
    }
  }
}

const COUNTS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4 };
const ONE_PART = /\bAttempt\s+(?:ONE\s+part|EITHER\s+Part\s+[A-Z](?:\s+AND\s+Question\s+\p{Nd}+)?\s+OR\s+Part\s+[A-Z])\b/iu;
const ONE_SECTION = /\b(?:Attempt|Choose)\s+ONE\s+Section\b/i;
export const EITHER_SECTION = /\bAttempt\s+EITHER\s+Section\s+(\p{Nd}+)\s+OR\s+Section\s+(\p{Nd}+)/iu;
export const EITHER_LIST = /\bEITHER\s+Question\s+\p{Nd}{1,2}\b(?:(?:(?!\b(?:EITHER|Question)\b).){0,60}\bOR\s+Question\s+\p{Nd}{1,2}\b)+/giu;   // (a title after a number: Higher Psychology's "Question 3 — depression OR Question 4 — memory …")
export const FROM_LIST = /\bAttempt\s+(?:Question\s+\p{Nd}{1,2}\s+and\s+)?(ONE|TWO|THREE|FOUR)\s+(?:other\s+)?(?:questions?\s+)?from\s+(?:Questions?\s+)?(Q?\p{Nd}{1,2}(?:\s*(?:,|or|and)\s*Q?\p{Nd}{1,2})+)/giu;
export const ANY_OF_REST = /\bAttempt\s+Questions?\s+(\p{Nd}{1,2}(?:\s+and\s+\p{Nd}{1,2})*)\s+and\s+any\s+(ONE|TWO|THREE|FOUR)\s+from\s+the\s+following\b/iu;
export const ALL_ON = /^Attempt\s+ALL\s+questions\s+on\s+(?:either\s+)?(.+?)\s+or\s+ALL\s+questions\s+on\s+(.+?)\.?$/i;
/** G14: the choices the paper gives: "EITHER Question a OR Question b" wherever printed (each pair once), and "Attempt
 *  (any) TWO …" in a section's rubric over the section's questions not in a pair; and History's (G15): a part
 *  heading's "Attempt TWO questions" over its questions, "Attempt ONE part" over the parts of its section (or of the
 *  paper, printed under no section), "Attempt ONE Section" (the cover's too) over the paper's sections */
function choices(ix: IxDoc, questions: Question[], starts: SectionStart[], heads: Heading[]): Choice[] {
  const out: Choice[] = [], seen = new Set<string>(), paired = new Set<string>(), scopes = new Set<string>();   // (scopes: what a
                                                    // rule has read, "n2" a section, "p1" a paper)
  const text = Array.from({ length: ix.pages }, (_, p) => (COVER_TOTAL.test(ix.text(p)) ? "" : ix.text(p)));
  const partAt = (p: number) => (questions.find((q) => q.page >= p) ?? questions[questions.length - 1])?.part ?? 1;
  const listed = (p: number, k: number, ns: number[]) => {   // (a choice naming its questions, a cover's too: each list once)
    const part = partAt(p), key = `${part}|${ns.join("|")}`;
    if (seen.has(key)) return;
    seen.add(key); for (const n of ns) paired.add(`${part}|${n}`);
    out.push({ part, k, of: ns.map((n) => [n]) });
  };
  const numbers = (t: string) => [...t.matchAll(/\p{Nd}{1,2}/gu)].map((m) => Number(m[0]));
  for (let p = 0; p < ix.pages; p++) {
    const t = ix.text(p);
    for (const m of t.matchAll(EITHER_LIST)) listed(p, 1, [...m[0].matchAll(/\bQuestion\s+(\p{Nd}{1,2})/giu)].map((n) => Number(n[1])));
    for (const m of t.matchAll(FROM_LIST)) listed(p, COUNTS[m[1]!.toUpperCase()]!, numbers(m[2]!));
    const rest = ANY_OF_REST.exec(t);               // (N5 Health and Food Technology's: the paper's others, its questions those all answer)
    if (rest) { const must = numbers(rest[1]!), part = partAt(p); listed(p, COUNTS[rest[2]!.toUpperCase()]!, questions.filter((q) => q.part === part && !must.includes(q.q)).map((q) => q.q)); }
  }
  starts.forEach((s) => {                         // ("Attempt Question 5 and ONE other question": the rest of its section
    const plus = /\bAttempt\s+Question\s+(\p{Nd}{1,2})\s+and\s+(ONE|TWO|THREE)\s+others?\b/iu.exec(s.rubric);   //  but the one all answer)
    if (plus) {
      const qs = questions.filter((q) => q.section === s.n && String(q.q) !== plus[1] && !paired.has(`${q.part}|${q.q}`)), k = COUNTS[plus[2]!.toUpperCase()]!;
      if (qs.length > k) { out.push({ part: qs[0]!.part, k, of: qs.map((q) => [q.q]) }); scopes.add(`n${s.n}`); }
      return;
    }
    const m = /\bAttempt\s+(?:any\s+)?(ONE|TWO|THREE|FOUR)\b(?!\s+parts?\b)(?!\s+questions?\s+from\b)/i.exec(s.rubric);   // (not History's
                                                    // "one question from the Part you have chosen": its own rule, below)
    if (!m) return;
    const qs = questions.filter((q) => q.section === s.n && !paired.has(`${q.part}|${q.q}`));
    const k = COUNTS[m[1]!.toUpperCase()]!;
    if (qs.length > k) { out.push({ part: qs[0]!.part, k, of: qs.map((q) => [q.q]) }); scopes.add(`n${s.n}`); }   // (its section
  });                                                                                                          //  read: no other rule's)
  // (G15) each question's heading above it, of a kind, by its place in the heads list
  const at = (q: Question, kind: Heading["kind"]) => heads.filter((h) => h.kind === kind && (h.page < q.page || (h.page === q.page && h.y <= q.box[1]))).at(-1);
  const groupsBy = (qs: Question[], kind: Heading["kind"]) => {
    const g = new Map<Heading | undefined, number[]>();
    for (const q of qs) (g.get(at(q, kind)) ?? g.set(at(q, kind), []).get(at(q, kind))!).push(q.q);
    return [...g].filter(([h]) => h).map(([, ns]) => ns);
  };
  heads.forEach((h, i) => {
    const m = /\bAttempt\s+(?:any\s+)?(ONE|TWO|THREE|FOUR)\s+questions?\b/i.exec(h.rubric);
    if (h.kind !== "part" || !m) return;
    const next = heads.slice(i + 1).find((x) => x.kind === "part" || x.kind === "section");
    const qs = questions.filter((q) => at(q, "part") === h && (!next || q.page < next.page || (q.page === next.page && q.box[1] < next.y)));
    const k = COUNTS[m[1]!.toUpperCase()]!;
    if (qs.length > k) out.push({ part: qs[0]!.part, k, of: qs.map((q) => [q.q]) });
  });
  for (let p = 0; p < ix.pages; p++) {           // "Attempt ONE part" (a cover's too: N5 History prints it only there,
    if (!ONE_PART.test(ix.text(p))) continue;     //  under each section), or "EITHER Part A OR Part B": its section's parts, the
    const cover = p === 0 || COVER_TOTAL.test(ix.text(p)), lines = linesOf(ix.page(p));   // section named on the line above it
    lines.forEach((line, i) => {                  //  or printed before it, else the paper's
      if (!ONE_PART.test(line.text) || !/^Attempt\b/i.test(line.text.trim())) return;
      const named = lines.slice(0, i).reverse().map((l) => /^SECTION\s+(\p{Nd}{1,2})\b/iu.exec(l.text.trim())).find(Boolean)?.[1];
      const sec = named ? null : cover ? undefined : heads.filter((h) => h.kind === "section" && (h.page < p || (h.page === p && h.y <= line.y))).at(-1);
      if (!named && !sec && heads.some((h) => h.kind === "section")) return;   // (a cover's line above its sections' list: the
      const key = named ? `n${named}` : sec ? `n${sec.key}` : "paper";            //  sections' own rubrics say, Higher 2015)
      if (scopes.has(key)) return;
      scopes.add(key);
      const inSection = (q: Question) => (key === "paper" ? true : at(q, "section")?.key === key.slice(1));
      const shared = /\bAND\s+Question\s+(\p{Nd}+)/iu.exec(line.text)?.[1];   // (N5 Modern Studies': either part, and the question all answer)
      const qs = questions.filter((q) => inSection(q) && (cover || q.part === partAt(p)) && String(q.q) !== shared);
      const of = groupsBy(qs, "part");
      if (of.length > 1 && new Set(qs.map((q) => q.part)).size === 1) out.push({ part: qs[0]!.part, k: 1, of });   // (within one
                                                    // of the series' parts: N5 History 2014-17 numbers each context afresh)
    });
  }
  for (let p = 0; p < ix.pages; p++) {           // "Attempt one question from the Part you have chosen": one part of its
    const lines = linesOf(ix.page(p));            //  section, one question of the part (Higher 2015-18's essay sections)
    lines.forEach((line, i) => {
      if (!/^Attempt\s+ONE\s+question\s+from\s+the\s+Part\s+you\s+have\s+chosen/i.test(line.text.trim())) return;
      const named = lines.slice(0, i).reverse().map((l) => /^SECTION\s+(\p{Nd}{1,2})\b/iu.exec(l.text.trim())).find(Boolean)?.[1];
      if (!named || scopes.has(`n${named}`)) return;
      scopes.add(`n${named}`);
      const qs = questions.filter((q) => at(q, "section")?.key === named), of = groupsBy(qs, "part");
      if (of.length > 1) out.push({ part: qs[0]!.part, k: 1, of });
      for (const g of of) if (g.length > 1) out.push({ part: qs[0]!.part, k: 1, of: g.map((n) => [n]) });
    });
  }
  if (!ix.series.sections) for (let p = 0; p < ix.pages; p++) {   // ("Answer any two questions" on a paper of no sections:
    for (const line of linesOf(ix.page(p))) {                        //  old Higher Geography's Paper 2, its cover's) over the
      const m = /^(?:Attempt|Answer)\s+any\s+(ONE|TWO|THREE|FOUR)\s+questions?\.?$/i.exec(line.text.trim());   // questions of the
      if (!m) continue;                                              // paper the page opens
      const part = (questions.find((q) => q.page >= p) ?? questions[questions.length - 1])?.part, key = `p${part}`;
      if (part === undefined || scopes.has(key)) continue;
      scopes.add(key);
      const qs = questions.filter((q) => q.part === part && !paired.has(`${q.part}|${q.q}`)), k = COUNTS[m[1]!.toUpperCase()]!;
      if (qs.length > k) out.push({ part, k, of: qs.map((q) => [q.q]) });
    }
  }
  for (let p = 0; p < ix.pages; p++) {           // "Attempt ALL questions on DESCARTES or ALL questions on HUME": the section's
    const lines = linesOf(ix.page(p));            //  questions under one line and the other's, those two names' (Higher Philosophy)
    for (const line of lines) {
      const m = ALL_ON.exec(line.text.trim());
      if (!m) continue;
      const sec = heads.filter((h) => h.kind === "section" && (h.page < p || (h.page === p && h.y <= line.y))).at(-1), next = heads.find((h) => h.kind === "section" && (h.page > p || (h.page === p && h.y > line.y)));
      let split: { page: number; y: number } | null = null;
      for (let o = p; o < ix.pages && !split; o++) for (const l of linesOf(ix.page(o))) if ((o > p || l.y > line.y) && l.text.trim().toUpperCase() === m[2]!.toUpperCase()) { split = { page: o, y: l.y }; break; }
      if (!sec || !split) continue;
      const after = (q: Question, at: { page: number; y: number }) => q.page > at.page || (q.page === at.page && q.box[1] >= at.y);
      const qs = questions.filter((q) => after(q, sec) && (!next || !after(q, next)));
      const a = qs.filter((q) => !after(q, split!)).map((q) => q.q), b = qs.filter((q) => after(q, split!)).map((q) => q.q);
      if (a.length && b.length && !out.some((c) => c.of[0]![0] === a[0] && c.of[1]?.[0] === b[0])) out.push({ part: qs[0]!.part, k: 1, of: [a, b] });
    }
  }
  for (let p = 0; p < ix.pages; p++) {           // "Attempt EITHER Section 2 OR Section 3" (a cover's too): those two, the others all answer
    const m = EITHER_SECTION.exec(ix.text(p));
    if (!m) continue;
    const of = [m[1]!, m[2]!].map((key) => questions.filter((q) => at(q, "section")?.key === key).map((q) => q.q));
    if (of.every((g) => g.length)) { out.push({ part: questions[0]!.part, k: 1, of }); break; }
  }
  if (ONE_SECTION.test(ix.text(0)) || text.some((t) => ONE_SECTION.test(t))) {   // (AH Classical Studies' cover: "Choose ONE section.")
    const of = groupsBy(questions, "section");
    if (of.length > 1) out.push({ part: questions[0]!.part, k: 1, of });
  }
  return out;
}

/** a question offering its (a) or (b), an "OR" alone on its line between them and no (c) (N5 Modern Studies 2025-26 prints
 *  no rubric naming them) */
function orBetweenParts(ix: IxDoc, q: Question): boolean {
  if (!q.regions.some((r) => /\bOR\b/.test(ix.text(r.page)))) return false;
  const lines = q.regions.flatMap((r) => linesOf(ix.page(r.page)).filter((l) => r.rect[1] <= l.y && l.y < r.rect[3])).map((l) => l.text.trim());
  const or = lines.indexOf("OR"), starts = (s: string) => lines.filter((l) => l.startsWith(s)).length;
  return or > 0 && lines.slice(0, or).some((l) => l.startsWith("(a)")) && lines.slice(or).some((l) => l.startsWith("(b)")) && starts("(a)") === 1 && starts("(b)") === 1 && !starts("(c)");
}

/** a page's lines of words, top to bottom: words whose middles lie within LINE_MID of the line's first (a dash set
 *  taller than its words, N5 History 2014's "SECTION 1 — …", is on its line), each line at its words' top rounded to the
 *  point */
const LINE_MID = 3;
export function linesOf(page: IxPage): { y: number; text: string; words: IxWord[] }[] {
  const ws = [...page.words].filter((w) => strip(w.text)).sort((a, b) => midY(a.box) - midY(b.box) || a.box[0] - b.box[0]), out: IxWord[][] = [];
  for (const w of ws) {
    const last = out[out.length - 1];
    if (last && Math.abs(midY(w.box) - midY(last[0]!.box)) <= LINE_MID) last.push(w); else out.push([w]);
  }
  return out.map((l) => l.sort((a, b) => a.box[0] - b.box[0])).map((l) => ({ y: roundEven(Math.min(...l.map((w) => w.box[1]))), text: l.map((w) => w.text).join(" "), words: l }))
    .sort((a, b) => a.y - b.y);
}

/** G8: lines setting up several questions ("Questions 24 and 25 refer to …") go with the first named, whose region
 *  starts at them; the others take them as their first region; the question before ends above them. And the lines
 *  above a part's first question naming it ("For questions 1 (a) to (f), refer to …") start its region. */
/** a line printed over the gutter at x, not two columns' lines: a word across it, or two a word space apart either side */
function overGutter(words: IxWord[], x: number): boolean {
  const ws = [...words].sort((a, b) => a.box[0] - b.box[0]);
  return ws.some((w, i) => w.box[0] < x && (w.box[2] > x || (ws[i + 1]?.box[0] ?? 0) > x && ws[i + 1]!.box[0] - w.box[2] < WORD_APART));
}

function setUp(ix: IxDoc, questions: Question[], anchors: Anchor[]): void {
  const v = vocabulary(ix.course).index, verbs = new Set(v.setupVerbs);
  const partOf = (p: number, y: number) => (anchors.find((a) => a.page > p || (a.page === p && a.y >= y)) ?? anchors[anchors.length - 1])?.part ?? 1;
  for (let p = 0; p < ix.pages; p++) {
    const ws = [...ix.page(p).words].filter((w) => strip(w.text) && !w.furn).sort((a, b) => roundEven(a.box[1] / 4) - roundEven(b.box[1] / 4) || a.box[0] - b.box[0]);
    for (let k = 0; k < ws.length; k++) {
      const w = ws[k]!;
      if (w.text.toLowerCase() !== v.setupHead.toLowerCase()) continue;   // (N5 Modern Studies 2018's "In your answers to questions 1, 2 and 3 you should …")
      const nums: number[] = [];
      let range = false, j = k + 1;
      while (j < ws.length && Math.abs(ws[j]!.box[1] - w.box[1]) < 3 && /^(?:and|to|,|\p{Nd}{1,2},?)$/u.test(ws[j]!.text)) {
        const t = ws[j]!.text.replace(/,$/, "");
        if (t === "to") range = true;
        else if (/^\p{Nd}+$/u.test(t)) { const n = Number(t); if (range && nums.length) for (let q = nums[nums.length - 1]! + 1; q <= n; q++) nums.push(q); else nums.push(n); range = false; }
        j++;
      }
      if (nums.length < 2 || j >= ws.length || !verbs.has(ws[j]!.text)) continue;
      const x = w.box[0], y = w.box[1], part = partOf(p, y);
      const qs = new Map(questions.filter((q) => q.part === part && nums.includes(q.q)).map((q) => [q.q, q]));
      const first = qs.get(nums[0]!);
      if (!first || first.regions[0]!.page !== p || first.regions[0]!.rect[1] < y) continue;
      const [x0, top, x1] = first.regions[0]!.rect;
      if (!(x0 - 2 <= x && x <= x1)) continue;
      const at = anchors.find((a) => a.part === part && a.q === first.q), across = !!at?.two
        && linesOf(ix.page(p)).some((l) => y - 2 <= l.y && l.y < top && overGutter(l.words, divider(ix.page(p)).x));   // (revised Higher Biology 2013 Q8 and Q9's two graphs)
      const foot = across && at.zone < top ? at.zone - 2 : top;   // (above the band's top: the rule its divider hangs from is the page's,
                                                    // not the block's, revised Higher Biology 2012 Q6 and Q7's)
      for (const q of questions) {                 // (the question before ends above them; a region of it starting at
        if (q === first) continue;                 //  them, a column's top, is none: old AH Chemistry 2010 Q19)
        q.regions = q.regions.map((s): Region => (s.page === p && (across || (s.rect[0] - 2 <= x && x <= s.rect[2])) && s.rect[1] < y + 2 && y < s.rect[3] ? { page: s.page, rect: [s.rect[0], s.rect[1], s.rect[2], y - 4] } : s))
          .filter((s) => s.rect[3] - s.rect[1] > 6);
      }
      const block = (): Region => ({ page: p, rect: across ? [0, y - 4, ix.page(p).w, foot] : [x0, y - 4, x1, top] });
      if (across) first.regions.unshift(block()); else first.regions[0]!.rect[1] = y - 4;
      for (const n of nums.slice(1)) { const q = qs.get(n); if (q) q.regions = [block(), ...q.regions]; }
    }
  }
  const ahead = new RegExp(v.ahead);
  for (const q of questions) {
    if (q.q !== 1 || !q.regions.length) continue;
    const s = q.regions[0]!, [x0, y0, x1] = s.rect;
    for (const line of linesOf(ix.page(s.page))) {
      const ws = line.words.filter((w) => x0 - 40 <= w.box[0] && w.box[0] < x1 && w.box[3] <= y0);
      if (ws.length && ahead.test(ws.map((w) => w.text).join(" "))) { s.rect = [Math.min(x0, Math.min(...ws.map((w) => w.box[0])) - 2), line.y - 3, x1, s.rect[3]]; break; }
    }
  }
}

/** a two-column page's regions reaching out to what prints past their outer edge within their height (a diagram's
 *  labels in the margin) */
function widened(ix: IxDoc, regions: Region[]): Region[] {
  for (const s of regions) {
    const page = ix.page(s.page), W = page.w, [x0, y0, x1, y1] = s.rect, g = page.model.glyphs;
    const left = Math.abs(x0 - W * 0.04) < 0.5, right = Math.abs(x1 - W * 0.97) < 0.5;
    if (!left && !right) continue;
    for (let k = 0; k < g.n; k++) {
      if (isSpace(g.c[k]!)) continue;
      const b = g.box.subarray(4 * k, 4 * k + 4), cy = (b[1]! + b[3]!) / 2;
      if (cy < y0 || cy > y1) continue;
      if (left && b[0]! < x0 && b[2]! > x0 - 30) s.rect[0] = Math.min(s.rect[0], b[0]! - 1);
      if (right && b[2]! > x1 && b[0]! < x1 + 30) s.rect[2] = Math.max(s.rect[2], b[2]! + 1);
    }
  }
  return regions;
}

