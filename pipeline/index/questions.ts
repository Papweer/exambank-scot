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
// content top (G10); a continuation region with nothing printed but furniture is no region (G4); an item the boundary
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
import { DrawKind } from "../pdf/paths.ts";
import { divider, inkTop, wordsIn, type IxDoc, type IxPage, type IxWord } from "./doc.ts";
import { indexOverrides, questionsAt } from "./overrides.ts";
import { reach } from "./regions.ts";

export interface Region { page: number; rect: [number, number, number, number] }
export interface Question {
  part: number; q: number; page: number; box: Box; regions: Region[]; text: string; section: number | null;
  title?: string;                                  // a heading's title ("Climate change": G13)
}
/** a choice a paper gives (G14): a candidate answers k of the groups, each a list of question numbers of the part */
export interface Choice { part: number; k: number; of: number[][] }
interface Candidate { q: number; x: number; y: number; box: Box; face: string; bold: boolean; label: boolean; hand?: boolean; heading?: boolean; title?: string }
interface Anchor extends Candidate { page: number; part: number; col: 0 | 1; two: boolean; zone: number; wide: boolean }

const NUM = /^(\p{Nd}{1,2})[.,]$/u, JOINED = /^(\p{Nd}{1,2})\.(?=\p{Lu}\p{Ll})/u, DIGITS = /^\p{Nd}{1,2}$/u;
const LABEL_START = /^\((?:[a-z]|i{1,3}|iv|v|vi{0,3})\)/;
const HEAD_NUM = /^Q?(\p{Nd}{1,2}):?$/u, DASH_START = /^[—–―:-]/, PAGE_REF = /\(?\bpages?\s*\p{Nd}+(?:\s*[–-]\s*\p{Nd}+)?\)?$/iu, COVER_TOTAL = /Total marks\s*[—–―-]\s*\p{Nd}/u;
export const INDENT = 12;           // pt: a number this far right of the last is a numbered step inside a question
/** a family as a face: the house face and Trebuchet's other cuts are one ("trebuchet") */
const faceOf = (f: Family) => lookOf(f) ?? f;

function candidates(page: IxPage, headWord: string, cover: boolean): Candidate[] {
  const W = page.w, ws = page.words.filter((w) => strip(w.text)), out: Candidate[] = [];
  for (const w of ws) {
    const cy = midY(w.box);
    let line = ws.filter((v) => v !== w && v.box[1] - 2 < cy && cy < v.box[3] + 2), text = strip(w.text), box: Box = w.box;
    if (text.toLowerCase() === headWord.toLowerCase()) {   // (G13: "Question 3", the number its heading's; "QUESTION 10", N5 2014)
      const h = cover || w.box[0] >= W * 0.16 ? null : heading(w, line);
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
    out.push({ q: Number(m[1]), x, y: box[1], box, face: faceOf(w.family), bold: w.bold, label: !!next && LABEL_START.test(strip(next.text)) });
  }
  return out;
}

/** G13: a "Question n" heading's number, box and title, or null (a continuation, a contents line, an acknowledgement's
 *  "Question 9 Tom Young Wildlife/shutterstock.com": text after the number with no dash or colon) */
function heading(w: IxWord, line: IxWord[]): Pick<Candidate, "q" | "x" | "y" | "box" | "title"> | null {
  const after = line.filter((v) => v.box[0] >= w.box[2] - 0.5 && v.text.toUpperCase() !== "MARKS").sort((a, b) => a.box[0] - b.box[0]), num = after[0];   // (the
                                                    // column's "MARKS" header on its line: N5 2023 Q9)
  const m = num ? HEAD_NUM.exec(strip(num.text)) : null;
  if (!num || !m || num.box[0] - w.box[2] > 12) return null;
  const rest = after.slice(1).map((v) => v.text).join(" ").replace(/\s+/g, " ").trim(), colon = strip(num.text).endsWith(":");
  if (/continued/i.test(rest) || PAGE_REF.test(rest) || (rest && !colon && !DASH_START.test(rest))) return null;
  const box: Box = [w.box[0], Math.min(w.box[1], num.box[1]), num.box[2], Math.max(w.box[3], num.box[3])];
  const title = rest.replace(DASH_START, "").trim();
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

export function findQuestions(ix: IxDoc): { questions: Question[]; choices: Choice[]; numbers: { face: string; bold: boolean; x: Partial<Record<0 | 1, number>> } | null; twoColumn: number[]; gutters: number[] } {
  const v = vocabulary(ix.course).index, cover = new RegExp(v.cover), grid = new RegExp(v.grid), ends = new RegExp(v.ends, "i"), pageEnds = new RegExp(v.pageEnds, "i");
  const overrides = questionsAt(indexOverrides(ix.course), ix.doc.source.replace(/_paper$/, ""));   // (numbers placed by hand)
  const restarts = ix.series.parts >= 2, mcq = ix.series.mcq;
  const coverAfter = mcq ? mcq : 1, restartAfter = mcq ? mcq / 2 : 1;   // (G3: Paper 2 once Paper 1's questions are seen)
  const pageCands: { cands: Candidate[]; two: boolean; spans: [number, number][] | null }[] = [];
  for (let p = 0; p < ix.pages; p++) {
    const page = ix.page(p), cands = candidates(page, v.questionWord, COVER_TOTAL.test(ix.text(p)));
    for (const [q, op, x, y] of overrides) {
      if (op !== p) continue;
      for (let i = cands.length - 1; i >= 0; i--) if (cands[i]!.q === q) cands.splice(i, 1);
      cands.push({ q, x, y, box: [x - 2, y - 2, x + (q > 9 ? 16 : 11), y + 11], face: "", bold: false, label: false, hand: true });
    }
    const two = twoColumn(ix, page, cands);        // (the right column's zone only on a two-column page: a table's
    pageCands.push({ cands: two ? cands : cands.filter((c) => c.x < page.w * 0.16), two, spans: two ? divider(page).spans : null });   // "4." elsewhere)
  }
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
        if (last && last.part === part && !(c.col || c.two || last.col || last.two || c.hand) && c.x - last.x > INDENT) continue;   // (one
                                                    // placed by hand stands where it is: old Human Biology 2013's page set 20 pt right)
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
    const nxt = anchors[i + 1] ?? null;
    return { part: a.part, q: a.q, page: a.page, box: a.box, regions: regionsFor(ix, pageCands, zones, a, nxt, ends, pageEnds),
      text: "", section: starts.length ? Math.max(1, ...starts.filter((s) => s.page < a.page || (s.page === a.page && s.y <= a.y)).map((s) => s.n)) : null,
      ...(a.title ? { title: a.title } : {}) };
  });
  setUp(ix, questions, anchors);
  for (const q of questions) { q.regions = widened(ix, q.regions); for (const r of q.regions) reach(ix, r, true); }   // (rule B4)
  for (const q of questions) q.text = q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" | ");
  const xs: [number[], number[]] = [[], []];
  for (const a of anchors) xs[(a.page % 2) as 0 | 1].push(a.box[0]);
  const x: Partial<Record<0 | 1, number>> = {};
  for (const p of [0, 1] as const) if (xs[p].length) x[p] = roundEven(median(xs[p]), 2);
  const twoPages = pageCands.flatMap((c, p) => (c.two ? [p] : [])), gutters = twoPages.filter((p) => !pageCands[p]!.spans);
  const lead = style ?? (anchors.length ? anchors[0]! : null);
  return { questions, choices: choices(ix, questions, starts), numbers: lead ? { face: lead.face, bold: lead.bold, x } : null, twoColumn: twoPages, gutters };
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
  a: Anchor, nxt: Anchor | null, ends: RegExp, pageEnds: RegExp): Region[] {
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
interface SectionStart { page: number; y: number; n: number; rubric: string }
function sections(ix: IxDoc): SectionStart[] {
  if (!ix.series.sections) return [];
  const re = new RegExp(vocabulary(ix.course).index.section), out: SectionStart[] = [];
  let printed = 0, afresh = false;
  for (let p = 1; p < ix.pages; p++) {
    if (COVER_TOTAL.test(ix.text(p))) { afresh = out.length > 0; continue; }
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

const COUNTS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4 };
/** G14: the choices the paper gives: "EITHER Question a OR Question b" wherever printed (each pair once), and "Attempt
 *  (any) TWO …" in a section's rubric over the section's questions not in a pair */
function choices(ix: IxDoc, questions: Question[], starts: SectionStart[]): Choice[] {
  const out: Choice[] = [], seen = new Set<string>(), paired = new Set<string>();
  const text = Array.from({ length: ix.pages }, (_, p) => (COVER_TOTAL.test(ix.text(p)) ? "" : ix.text(p)));
  const partAt = (p: number) => (questions.find((q) => q.page >= p) ?? questions[questions.length - 1])?.part ?? 1;
  text.forEach((t, p) => {
    for (const m of t.matchAll(/\bEITHER\s+Question\s+(\p{Nd}{1,2})\s+OR\s+Question\s+(\p{Nd}{1,2})/giu)) {
      const part = partAt(p), key = `${part}|${m[1]}|${m[2]}`;
      if (seen.has(key)) continue;
      seen.add(key); paired.add(`${part}|${m[1]}`); paired.add(`${part}|${m[2]}`);
      out.push({ part, k: 1, of: [[Number(m[1])], [Number(m[2])]] });
    }
  });
  starts.forEach((s) => {
    const m = /\bAttempt\s+(?:any\s+)?(ONE|TWO|THREE|FOUR)\b(?!\s+parts?\b)/i.exec(s.rubric);
    if (!m) return;
    const qs = questions.filter((q) => q.section === s.n && !paired.has(`${q.part}|${q.q}`));
    const k = COUNTS[m[1]!.toUpperCase()]!;
    if (qs.length > k) out.push({ part: qs[0]!.part, k, of: qs.map((q) => [q.q]) });
  });
  return out;
}

/** a page's lines of words, top to bottom (rounded to the point) */
function linesOf(page: IxPage): { y: number; text: string; words: IxWord[] }[] {
  const rows = new Map<number, IxWord[]>();
  for (const w of [...page.words].filter((w) => strip(w.text)).sort((a, b) => roundEven(a.box[1]) - roundEven(b.box[1]) || a.box[0] - b.box[0])) {
    const y = roundEven(w.box[1]);
    (rows.get(y) ?? rows.set(y, []).get(y)!).push(w);
  }
  return [...rows].sort((a, b) => a[0] - b[0]).map(([y, ws]) => ({ y, text: ws.map((w) => w.text).join(" "), words: ws }));
}

/** G8: lines setting up several questions ("Questions 24 and 25 refer to …") go with the first named, whose region
 *  starts at them; the others take them as their first region; the question before ends above them. And the lines
 *  above a part's first question naming it ("For questions 1 (a) to (f), refer to …") start its region. */
function setUp(ix: IxDoc, questions: Question[], anchors: Anchor[]): void {
  const v = vocabulary(ix.course).index, verbs = new Set(v.setupVerbs);
  const partOf = (p: number, y: number) => (anchors.find((a) => a.page > p || (a.page === p && a.y >= y)) ?? anchors[anchors.length - 1])?.part ?? 1;
  for (let p = 0; p < ix.pages; p++) {
    const ws = [...ix.page(p).words].filter((w) => strip(w.text) && !w.furn).sort((a, b) => roundEven(a.box[1] / 4) - roundEven(b.box[1] / 4) || a.box[0] - b.box[0]);
    for (let k = 0; k < ws.length; k++) {
      const w = ws[k]!;
      if (w.text !== v.setupHead) continue;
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
      for (const q of questions) {                 // (the question before ends above them; a region of it starting at
        if (q === first) continue;                 //  them, a column's top, is none: old AH Chemistry 2010 Q19)
        q.regions = q.regions.map((s): Region => (s.page === p && s.rect[0] - 2 <= x && x <= s.rect[2] && s.rect[1] < y + 2 && y < s.rect[3] ? { page: s.page, rect: [s.rect[0], s.rect[1], s.rect[2], y - 4] } : s))
          .filter((s) => s.rect[3] - s.rect[1] > 6);
      }
      first.regions[0]!.rect[1] = y - 4;
      for (const n of nums.slice(1)) { const q = qs.get(n); if (q) q.regions = [{ page: p, rect: [x0, y - 4, x1, top] }, ...q.regions]; }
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

