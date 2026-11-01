// Page furniture (docs/converter/1_reading.md, "Furniture"): what a page prints
// that is no content, with its reason, and the question totals beside the marks column.
//   footerLine(page, vocabulary, turn = true) -> the footer's top less 4 pt (97% of the height without one)
//   furniture(doc, profile) -> { pages: FurniturePage[], totals: Total[] }
// Furniture: barcodes, the footer (page numbers, "[Turn over", paper codes), a paper's acknowledgements, header words
// in header places (a paper's "MARKS", the margin note, a marking table's column titles with their second lines and
// the shading and rules of their header), the sciences' "Space for working and answer", text in a face the site has
// nothing like where course.json's unknown_faces is "drawn" (a display face; a sans face that is neither the
// document's body nor Trebuchet MS, which sqa-font draws: Computing Science's mock pages in Calibri or Arial, a
// logo in Arial Black, a poster in Helvetica Neue; Trebuchet's Black, a weight sqa-font has not: its mock-ups'
// prices, buttons and logos; text its clip cuts, a list box's last item half shown), on a paper a glyph no name reads
// (drawn as printed), the vocabulary's fixed phrases
// (with the lines they run on to), a section's heading with the bold instructions under it, a paper's rule between
// its two columns, text and drawings repeated at the same place on three or more pages (never a scheme's table under
// its header), hidden text (white on no fill; under a later opaque picture or paint-out), and the totals. The first reason that fits a row wins, in the order above; a later
// pass's reason replaces an earlier one.

import { isSpace, isUpper, strip } from "../core/chars.ts";
import { boxOf, centreIn, type Box } from "../core/geom.ts";
import { roundEven } from "../core/geom.ts";
import { Grid } from "../core/spatial.ts";
import { compact, matchFixed, matchTitles, vocabulary, type Fixed, type Vocabulary } from "../core/vocabulary.ts";
import { isBlack, isFallback, isTrebuchetMS, lookOf } from "../pdf/faces.ts";
import type { DocModel, PageModel } from "../pdf/page.ts";
import { DrawKind, RULE } from "../pdf/paths.ts";
import { covers } from "../pdf/covers.ts";
import { APART, textOf, wordsOf } from "../text/rows.ts";
import type { Profile } from "./profile.ts";

export const Furn = { NONE: 0, BARCODE: 1, FOOTER: 2, WORKING_NOTE: 3, FIXED: 4, REPEATED: 5, HEADER: 6, CONTINUED: 7,
  TOTAL: 8, HIDDEN: 9, DRAWN_TEXT: 10, CHOICE: 11, ACKNOWLEDGEMENTS: 12, COLUMN_RULE: 13, MARGIN: 14, OBJECT_MARK: 15, REVISION_BAR: 16 } as const;
export type FurnReason = (typeof Furn)[keyof typeof Furn];
export interface FurniturePage {
  glyph: Uint8Array;                // per glyph: its reason (Furn), NONE for content
  drawing: Uint8Array;              // per drawing
  bands: Float64Array;              // the header bands, (y0, y1) pairs
}
export interface Total { page: number; value: number; box: Box }

export const REPEATS = 3;           // pages: furniture repeats on this many at one place
const STROKE = 1.2;                 // of its mark's size: a shape no wider or taller strikes it; a box round it is larger
const TABLE_MAX = 0.9;              // of the page: a drawing this wide or tall is no rule of a table in it (a page's border)
export const PITCH = 0.3;           // a rule's pieces drawn line by line are this alike in length (of the longer)
export const RULE_EDGE = 0.25;      // pt: half a rule's thickness (a header's column rules end on the rule under it)
export const SENTENCE = 6;          // words: a row this long printed in a page's body is content, though repeated at
                                    // pages' tops; a shorter one printed in REPEATS pages' bodies too (a scheme's
                                    // "Commonly Observed Responses:" under a continued row, its top 0.3 pt in the band)
export const BANDS = [0.12, 0.90, 0.085, 0.85] as const;   // repeated furniture lives above 12% / below 90% of the
                                                           // height, or in a side margin
export const HEADER_TOP = 0.09;     // the "MARKS" header sits in the top 9% of a page
export const JOIN = 2.0;            // pt: two pieces of a rule this close end to end are one (a crossing rule between)
export const MARGIN_X = 1.0;        // pt: a margin rule this near another page's place is at it (507.15 against 507.65)
export const MARGIN_FOOT = 15.0;    // pt above the bottom band a margin rule reaches (its column's foot, 763 against 758)
const QUESTION_START = /^\p{Nd}{1,2}\.\s/u, TOTAL = /^\((\p{Nd}{1,2})\)$/u;
const NUMBERED = /^\p{Nd}{1,2}(?:[.,]|[A-Za-z])?$/u;   // a row its question's number heads: its first word "1", "1.", "1A"
const HEAD_NUMBER = /^Q?\p{Nd}{1,2}(?![\p{Nd}\p{L}])/u;   // ... or a heading's number after its "Question" ("1:", "1—Glaciated"
                                                        //  as one word: N5 Geography 2014's dash set tight)

/** a row a question's number heads: its first word "1", "1.", "1A", or a heading's "Question 8" (index G13) */
function questionRow(pg: PageModel, ws: readonly (readonly number[])[], v: Vocabulary): boolean {
  if (!ws.length) return false;
  const first = textOf(pg, ws[0]!);
  return NUMBERED.test(first) || (ws.length > 1 && strip(first).toLowerCase() === v.index.questionWord.toLowerCase() && HEAD_NUMBER.test(strip(textOf(pg, ws[1]!))));
}

export function footerLine(pg: PageModel, v: Vocabulary, turn = true): number {
  const rows = pg.rows(), ws: { box: Box; text: string }[] = [];
  for (let r = 0; r < rows.n; r++) for (const w of wordsOf(pg, rows.order.subarray(rows.start[r]!, rows.start[r + 1]!))) ws.push({ box: boxOf(pg.glyphs.box, w), text: textOf(pg, w) });
  const found = ws.filter((w) => w.box[1] > pg.h * 0.88 && v.re.footer.test(w.text)   // (a word a sentence runs into is the
    && !ws.some((o) => o !== w && Math.abs(o.box[1] - w.box[1]) < 3 && 0 <= w.box[0] - o.box[2] && w.box[0] - o.box[2] < 12));   // sentence's)
  const top = Math.min(...found.map((w) => w.box[1]), pg.h * 0.97);
  const rest = Math.min(...found.filter((w) => !w.text.startsWith("[Turn")).map((w) => w.box[1]), pg.h * 0.97);
  return (turn || rest - top < 10 ? top : rest) - 4;    // (a "[Turn over" on the footer's line is the footer's)
}

const inBands = (b: ArrayLike<number>, pg: PageModel) => b[3]! < pg.h * BANDS[0] || b[1]! > pg.h * BANDS[1] || b[2]! < pg.w * BANDS[2] || b[0]! > pg.w * BANDS[3];
const codePoints = (s: string) => { let n = 0; for (const _ of s) n++; return n; };
const allBold = (pg: PageModel, ids: readonly number[]) => ids.every((k) => isSpace(pg.glyphs.c[k]!) || pg.glyphs.bold[k] === 1);
const stripDots = (s: string, chars: string) => { let a = 0, b = s.length; while (a < b && chars.includes(s[a]!)) a++; while (b > a && chars.includes(s[b - 1]!)) b--; return s.slice(a, b); };

/** a row split where its words are far apart, APART em as the lines split it (text set apart on one baseline is not one
 *  phrase), but by the gap between its words: a run of typed spaces parts two phrases here, never a line */
function segments(pg: PageModel, row: ArrayLike<number>): number[][] {
  const out: number[][] = [];
  let cur: number[] = [], prev: number | null = null;
  for (const w of wordsOf(pg, row)) {
    const b = boxOf(pg.glyphs.box, w);
    if (cur.length && prev !== null && b[0] - prev > APART * pg.glyphs.size[w[0]!]!) { out.push(cur); cur = []; }
    cur.push(...w); prev = b[2];
  }
  if (cur.length) out.push(cur);
  return out.filter((s) => strip(textOf(pg, s)));
}

/** a run of a scheme's column titles: its words split wholly into the vocabulary's titles, the last not ending in ":"
 *  ("Notes:" heads a scheme's notes) */
function titled(pg: PageModel, ws: number[][], paper: boolean, v: Vocabulary): boolean {
  if (paper) return false;
  return matchTitles(v, ws.map((w) => stripDots(textOf(pg, w).toLowerCase(), ".:"))) && !textOf(pg, ws[ws.length - 1]!).trimEnd().endsWith(":");
}

/** an upright rule in a page's middle third, a sixth of its height or more, that no level rule crosses between its
 *  ends (a table's would be), by its place across the page (the rule between two columns), else null */
function columnKey(pg: PageModel, d: number): number | null {
  const ds = pg.drawings, r = ds.box.subarray(4 * d, 4 * d + 4), x = (r[0]! + r[2]!) / 2;
  if (ds.kind[d] !== DrawKind.V || r[3]! - r[1]! < pg.h / 6 || !(pg.w / 3 <= x && x <= 2 * pg.w / 3) || crossed(pg, d)) return null;
  return roundEven(x);
}

/** a level rule crosses the upright between its ends (3 pt inside them): a table's or a grid's line, never a column rule */
function crossed(pg: PageModel, d: number): boolean {
  const ds = pg.drawings, r = ds.box.subarray(4 * d, 4 * d + 4), x = (r[0]! + r[2]!) / 2;
  for (let e = 0; e < ds.n; e++) {
    if (ds.kind[e] === DrawKind.H && ds.box[4 * e]! - 1 <= x && x <= ds.box[4 * e + 2]! + 1 && r[1]! + 3 < ds.box[4 * e + 1]! && ds.box[4 * e + 1]! < r[3]! - 3) return true;
  }
  return false;
}

/** a long upright rule in the side margin by its place across the page (old Higher Chemistry's marks column), else null */
function marginKey(pg: PageModel, d: number): string | null {
  const ds = pg.drawings, r = ds.box.subarray(4 * d, 4 * d + 4);
  if (ds.kind[d] === DrawKind.V && r[3]! - r[1]! >= 0.5 * pg.h && (r[2]! < pg.w * BANDS[2] || r[0]! > pg.w * BANDS[3])) return `${roundEven(r[0]!)},${roundEven(r[2]!)}`;
  return null;
}

/** an upright in the side band at a margin rule's place (within MARGIN_X) of 3 pages or more, run down to the bottom
 *  band: the margin column of a page whose top is printed across the full width (Higher CS 2017 P13, a code listing) */
function marginBelow(pg: PageModel, d: number, seenMargin: Map<string, number>): boolean {
  const ds = pg.drawings, r = ds.box.subarray(4 * d, 4 * d + 4);
  if (ds.kind[d] !== DrawKind.V || r[3]! < BANDS[1] * pg.h - MARGIN_FOOT || !(r[2]! < pg.w * BANDS[2] || r[0]! > pg.w * BANDS[3])) return false;
  for (const [k, n] of seenMargin) {
    const [x0, x1] = k.split(",").map(Number);
    if (n >= REPEATS && Math.abs(x0! - r[0]!) <= MARGIN_X + 0.5 && Math.abs(x1! - r[2]!) <= MARGIN_X + 0.5) return true;   // (a
                                                    // place's key rounds to whole points: old Human Biology 2007 P26's margin, 1 pt right of the rest)
  }
  return false;
}

/** a "(continued)" row's own rules, furniture with its words: those across its table (the next rule under it, its pieces
 *  end to end) starting at most a line above them and ending at or above that rule (drawn in pieces, column by column; that rule kept: the content's own top border), so the
 *  page's content starts there and no empty ruled strip opens the row carried over (AH GC 2025 MS Q1 (a)). A row
 *  is its own only with that rule within a line under its words; else the words are a line of the cell carried over, and
 *  the rules beside them its columns' (old AH Mathematics 2013 MS Q10, its uprights drawn line by line) */
function continuedRules(pg: PageModel, dmark: Uint8Array, row: Box): void {
  const ds = pg.drawings, box = (d: number, j: number) => ds.box[4 * d + j]!, line = row[3] - row[1];
  let next = Infinity;
  for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.H && box(d, 1) >= row[3] - 0.5 && box(d, 0) < row[2] && box(d, 2) > row[0]) next = Math.min(next, box(d, 1));
  if (next - row[3] > line) return;
  let x0 = row[0], x1 = row[2];                     // (the rule under it, its pieces end to end from under the row: its
  for (let grew = true; grew;) {                    //  table, across)
    grew = false;
    for (let d = 0; d < ds.n; d++) {
      if (ds.kind[d] !== DrawKind.H || Math.abs(box(d, 1) - next) > 0.5 || box(d, 0) > x1 + JOIN || box(d, 2) < x0 - JOIN) continue;
      if (box(d, 0) < x0 || box(d, 2) > x1) { x0 = Math.min(x0, box(d, 0)); x1 = Math.max(x1, box(d, 2)); grew = true; }
    }
  }
  for (let d = 0; d < ds.n; d++) {
    if (dmark[d] || box(d, 1) < row[1] - line || box(d, 1) >= row[3] || box(d, 3) > next + 0.5 || box(d, 2) < x0 - JOIN || box(d, 0) > x1 + JOIN) continue;
    if (ds.kind[d] === DrawKind.H && Math.abs(box(d, 1) - next) <= 0.5) continue;
    dmark[d] = Furn.CONTINUED;
  }
}

/** an upright in the side band starting just under the page's margin heading ("DO NOT WRITE IN THIS MARGIN"), within
 *  its width by two of its words' height either side: that column's rule, on a page that draws its margin column off the other
 *  pages' places (old Higher Biology 2012 P23 and old Human Biology 2009 P26, 1.7 pt; old Human Biology 2007 P19's
 *  column 4.6 pt wider: their rules had crossed the parts' borders) */
function underMargin(pg: PageModel, d: number, head: MarginHead | null): boolean {
  const ds = pg.drawings, r = ds.box.subarray(4 * d, 4 * d + 4);
  if (!head || ds.kind[d] !== DrawKind.V || r[0]! <= pg.w * BANDS[3]) return false;
  const { box: b, line } = head;
  return r[1]! >= b[3] - line && r[1]! <= b[3] + 2 * line && r[0]! >= b[0] - 2 * line && r[2]! <= b[2] + 2 * line;
}
interface MarginHead { box: Box; line: number }   // (a page's margin heading: its words' box, a word's height)

/** "MARKS" just left of the top of a side-band upright: the title of a margin column that starts part way down */
function headsMargin(pg: PageModel, wb: Box): boolean {
  const ds = pg.drawings, h = wb[3] - wb[1];
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] !== DrawKind.V || ds.box[4 * d]! <= pg.w * BANDS[3]) continue;
    if (ds.box[4 * d]! - wb[2] >= 0 && ds.box[4 * d]! - wb[2] <= h && Math.abs(ds.box[4 * d + 1]! - wb[1]) <= h) return true;
  }
  return false;
}

const drawKey = (pg: PageModel, d: number) => { const b = pg.drawings.box; return `${roundEven(b[4 * d]!)},${roundEven(b[4 * d + 1]!)},${roundEven(b[4 * d + 2]!)},${roundEven(b[4 * d + 3]!)}`; };
const count = <K>(m: Map<K, number>, keys: Iterable<K>) => { for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1); };
const seenAt = <K>(m: Map<K, number>, k: K | null) => (k === null ? 0 : m.get(k) ?? 0);

interface Row { ids: number[]; box: Box }
/** a font's name without its style and foundry suffixes: "Arial-BoldMT" and "ArialMT" are both "arial" */
const stem = (name: string): string => name.toLowerCase().replace(/[-,].*$/, "").replace(/(?:psmt|mt|std|pro)$/, "");

interface Seg { ids: number[]; t: string; c: string; box: Box; words: number[][]; key: string; titles: boolean; beside: boolean }
interface PageInfo { rows: Row[]; segs: Seg[]; draw: string[]; margin: (string | null)[]; column: (number | null)[] }
type Band = [number, number, number, number, number];   // (a header band: top, bottom, left, right, and its foot: the rule
                                                         //  under its titles, or their shading's or their own foot)

/** what the reasons ask of the document: its kind, vocabulary and faces */
interface DocCtx {
  doc: DocModel; prof: Profile; v: Vocabulary; paper: boolean;
  columns: boolean;                 // (two columns: old papers' multiple choice only)
  drawn: boolean; body: string | null; margin: Set<string>; labelish: RegExp;
}
/** the counting passes' tallies: how many pages print each row, top row, body row and drawing at its place */
interface Counts {
  seenRows: Map<string, number>; seenDraw: Map<string, number>; seenTop: Map<string, number>; seenBody: Map<string, number>;
  seenMargin: Map<string, number>; seenColumn: Map<number, number>; info: PageInfo[]; known: Set<string>;
}

export function furniture(doc: DocModel, prof: Profile): { pages: FurniturePage[]; totals: Total[]; footer: Float64Array } {
  const v = vocabulary(doc.course), paper = doc.course.parse(doc.source).kind === "paper", { letter, roman, capital, subroman } = v.labels;
  const f: DocCtx = { doc, prof, v, paper, columns: paper && doc.course.series(doc.source).layout !== "current",
    drawn: doc.course.config.unknown_faces === "drawn", body: prof.body.font ? stem(prof.body.font) : null,
    margin: new Set(v.margin.flatMap((m) => m.toLowerCase().split(/\s+/))),
    labelish: new RegExp(`^(\\p{Nd}{1,2}\\.?|\\((?:${letter}|${roman}|${capital}|${subroman})\\)|${letter}|${roman})$`, "u") };
  const n = counted(f), pages: FurniturePage[] = [], found: { page: number; ids: number[]; value: number }[] = [], footer = new Float64Array(doc.pages);
  for (let p = 0; p < doc.pages; p++) {
    const pg = doc.page(p), g = pg.glyphs, ds = pg.drawings, page = n.info[p]!, dmark = new Uint8Array(ds.n);
    const { mark, headerRows, later, continued, marginHead } = glyphReasons(f, n, p, (footer[p] = footerLine(pg, v)), found);
    hidden(doc, pg, mark, dmark);
    struckMarks(pg, mark);
    if (paper && f.drawn) drawnFaces(f, pg, mark);
    if (paper) for (let k = 0; k < g.n; k++) if (!mark[k] && g.c[k] === "\uFFFD") mark[k] = Furn.DRAWN_TEXT;   // (a glyph no name reads:
                                                                     //  drawn as printed, never set "�": old Higher Biology 2013's Wingdings arrows)
    const shades: Box[] = [], pieces: Box[] = [];
    for (let d = 0; d < ds.n; d++) {
      const r: Box = [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
      if (ds.fill[d] !== -1 && ds.fill[d] !== 0xFFFFFF) shades.push(r);
      if (r[3] - r[1] <= THIN) pieces.push(r);
    }
    if (!paper) underHeads(pg, mark, headerRows, shades, page.rows.map((r) => r.box), pieces);
    const bands = headerBands(headerRows.map((r) => boxOf(g.box, r)), shades, page.rows.map((r) => r.box), pieces);
    if (!paper) { headingsOver(pg, mark, bands, page.segs, v); underTitles(mark, bands, page.segs, shades); }
    for (const row of later) {                     // (a title's second line, in a header band)
      const b = boxOf(g.box, row);
      if (bands.some(([y0, y1]) => y0 <= b[1] && b[3] <= y1)) for (const k of row) mark[k] = Furn.HEADER;
    }
    const content = page.rows.filter((r) => r.ids.some((k) => !mark[k] && !isSpace(g.c[k]!))).map((r) => r.box);
    drawingsOf(pg, dmark, bands, paper, f.columns, page, n.seenDraw, n.seenMargin, n.seenColumn, content, footer[p]!, marginHead);
    for (const row of continued) continuedRules(pg, dmark, row);
    if (!paper) revisionBars(pg, dmark);
    pages.push({ glyph: mark, drawing: dmark, bands: Float64Array.from(bands.flatMap(([y0, y1]) => [y0, y1])) });
  }
  const totals = found.filter((t) => t.ids.every((k) => pages[t.page]!.glyph[k] === Furn.TOTAL))   // (still totals)
    .map((t) => ({ page: t.page, value: t.value, box: boxOf(doc.page(t.page).glyphs.box, t.ids) }));
  return { pages, totals, footer };
}

/** the counting passes over every page: each row's and segment's text, box and words once, and the places of rows,
 *  top rows, body rows and drawings (a margin's and a column's rules on a paper) counted page by page */
function counted(f: DocCtx): Counts {
  const { doc, paper, v } = f;
  const n: Counts = { seenRows: new Map(), seenDraw: new Map(), seenTop: new Map(), seenBody: new Map(), seenMargin: new Map(), seenColumn: new Map(), info: [], known: new Set() };
  let minW = Infinity, maxW = 0, minH = Infinity, maxH = 0;   // (a drawing's key is asked for only in the bands; a box
  for (let p = 0; p < doc.pages; p++) {                       // with the same key lies within a point of it, so only
    const pg = doc.page(p);                                   // drawings within a point of any page size's bands count)
    minW = Math.min(minW, pg.w); maxW = Math.max(maxW, pg.w); minH = Math.min(minH, pg.h); maxH = Math.max(maxH, pg.h);
  }
  const anyBands = (b: ArrayLike<number>) => b[3]! < maxH * BANDS[0] + 1 || b[1]! > minH * BANDS[1] - 1 || b[2]! < maxW * BANDS[2] + 1
    || b[0]! > minW * BANDS[3] - 1;
  for (let p = 0; p < doc.pages; p++) {
    const pg = doc.page(p), rows = pg.rows(), rs: Row[] = [], segs: Seg[] = [];
    const rowKeys = new Set<string>(), tops = new Set<string>(), body = new Set<string>();
    for (let r = 0; r < rows.n; r++) {
      const ids = [...rows.order.subarray(rows.start[r]!, rows.start[r + 1]!)], text = textOf(pg, ids);
      if (!strip(text)) continue;
      const box = boxOf(pg.glyphs.box, ids);
      rs.push({ ids, box });
      rowKeys.add(`${strip(text)}\u0000${roundEven(box[0])}\u0000${roundEven(box[1])}`);   // (whole rows: a segment is repeated
      if (box[1] < BANDS[0] * pg.h) tops.add(compact(text));                           // furniture only when it is all of
      if (!inBands(box, pg)) body.add(compact(text));                                   // its row)
      const ss = segments(pg, ids).map((sids) => {   // (each row's segments, whether a run of column titles, and whether
        const t = strip(textOf(pg, sids)), sbox = boxOf(pg.glyphs.box, sids), words = wordsOf(pg, sids);   // others stand beside it)
        return { ids: sids, t, c: compact(t), box: sbox, words, key: `${t}\u0000${roundEven(sbox[0])}\u0000${roundEven(sbox[1])}`,
          titles: titled(pg, words, paper, v), beside: false };
      });
      const beside = ss.filter((x) => x.titles).length >= 2;
      for (const x of ss) {
        x.beside = beside;
        segs.push(x);
        if (x.titles && (beside || x.box[1] < BANDS[0] * pg.h)) n.known.add(x.c);
      }
    }
    count(n.seenRows, rowKeys); count(n.seenTop, tops); count(n.seenBody, body);
    const ds = pg.drawings, draw: string[] = [], mk: (string | null)[] = [], ck: (number | null)[] = [];
    for (let d = 0; d < ds.n; d++) {
      draw.push(anyBands(ds.box.subarray(4 * d, 4 * d + 4)) ? drawKey(pg, d) : "");
      if (paper) { mk.push(marginKey(pg, d)); ck.push(columnKey(pg, d)); }
    }
    count(n.seenDraw, new Set(draw.filter((k) => k)));
    if (paper) {
      count(n.seenMargin, new Set(mk.filter((k) => k !== null)));   // (a question paper's: a scheme's table borders are content)
      count(n.seenColumn, new Set(ck.filter((k) => k !== null)));
    }
    n.info.push({ rows: rs, segs, draw, margin: mk, column: ck });
  }
  return n;
}

const SCRIPT = 0.8, SCRIPT_OVER = 6;   // of the line's size: a script; pt: how far past the line's end one can stand

/** a page's glyph reasons, segment by segment (the first reason that fits, in order), then its header
 *  and margin words, a scheme's continued labels and a paper's totals, word by word: the reasons, the rows a header band
 *  grows from, the title lines it may take, and the "(continued)" rows whose rules go with them; totals onto found */
function glyphReasons(f: DocCtx, n: Counts, p: number, fy: number, found: { page: number; ids: number[]; value: number }[]) {
  const { doc, v, paper, labelish } = f, pg = doc.page(p), g = pg.glyphs, page = n.info[p]!, mark = new Uint8Array(g.n);
  const headerRows: number[][] = [], later: number[][] = [], continued: Box[] = [], heads: Box[] = [];   // (continued: a scheme's
                                    // "(continued)" rows; heads: the words of a paper's margin heading, "DO NOT WRITE IN THIS MARGIN")
  const set = (ids: readonly number[], why: FurnReason) => { for (const k of ids) mark[k] = why; };
  const inBody = (words: number, c: string) => (n.seenBody.get(c) ?? 0) >= (words >= SENTENCE ? 1 : REPEATS);   // (content
                                    // repeated at pages' tops: printed in the body too)
  for (let k = 0; k < g.n; k++) if (g.c[k] === "\ufffc") mark[k] = Furn.OBJECT_MARK;   // (Word's object mark)
  let prev: { why: FurnReason; c: string; bottom: number } | null = null, runsOn: { until: string; bottom: number } | null = null;
  const contents = new Set(paper ? page.rows.filter((r) => v.re.contents.test(compact(textOf(pg, r.ids)))).flatMap((r) => r.ids) : []);   // (a list of parts and pages,
                                    // N5 Modern Studies' "Part A … page 02": its row whole, its words split far apart)
  let acknowledged = false, section: number | null = null;   // (section: the foot of a section's heading or instructions so far)
  let sentence: number | null = null;   // (the foot of the last row of a sentence kept)
  for (const { ids: row, t, c: compacted, box: b, words: ws, key, titles, beside } of page.segs) {
    const sz = g.size[row[0]!]!;
    let c = compacted;
    if (paper && (acknowledged || v.re.acknowledgements.test(c)) && b[1] < fy) { acknowledged = true; set(row, Furn.ACKNOWLEDGEMENTS); continue; }
    const lone = titles && !beside && b[1] >= BANDS[0] * pg.h && !n.known.has(c) && !(ws.length > 1 && c.startsWith("question"))   // (a row of titles
      && !(prev && (prev.why === Furn.HEADER || prev.why === Furn.REPEATED) && b[1] - prev.bottom < 2 * sz);                  //  in one run: N5 History 2014 MS's)
    let why: FurnReason = Furn.NONE, fixed: Fixed | undefined;
    // (a sentence in a scheme's table, or its last line, is that row's, however many questions print it at one place on
    //  their pages: Higher History 2025 MS's "Award up to 6 marks (3 marks per source) …", 53 lines lost; its titles are not)
    const inTable = () => !paper && !titles && (ws.length >= SENTENCE || (sentence !== null && b[1] - sentence < 2 * sz)) && tabled(pg, b);
    if (row.every((k) => isSpace(g.c[k]!) || doc.fonts[g.font[k]!]!.family === "barcode")) why = Furn.BARCODE;
    else if (paper && c === v.choice.toLowerCase() && allBold(pg, row) && page.rows.some((r) => {
      const d = r.box[1] - b[3];
      return 0 < d && d < 4 * sz && QUESTION_START.test(strip(textOf(pg, r.ids)));
    })) why = Furn.CHOICE;                     // (a bold "OR" between two questions a candidate chooses between)
    else if (b[1] >= fy && v.re.footer.test(t)) why = Furn.FOOTER;
    else if (v.re.workingNote.test(c)) why = Furn.WORKING_NOTE;
    else if ((fixed = matchFixed(v, c) ?? undefined) && !(fixed.where === "whole" && fixed.text.endsWith("@") && !/\p{Lu}\W*$/u.test(t))) {   // (a heading's letter a capital: "SECTION A", never a formula's "sections", AH Engineering 2025 scheme Q10's ∑ subscript)
      why = Furn.FIXED;
      runsOn = fixed.until && !t.endsWith(fixed.until) ? { until: fixed.until, bottom: b[3] } : null;
    } else if (runsOn && b[1] - runsOn.bottom < 2 * sz) {
      why = Furn.FIXED;                        // (its next line, to its terminator: "… INSIDE / the front cover …")
      runsOn = t.endsWith(runsOn.until) ? null : { until: runsOn.until, bottom: b[3] };
    } else if (paper && (v.re.headingEnd.test(c) || contents.has(row[0]!))) why = Furn.FIXED;   // (a section heading's second line)
    else if (section !== null && allBold(pg, row) && b[1] - section < 3 * sz && !titles && !questionRow(pg, ws, v)) {
      why = Furn.FIXED;                        // a section's instructions, bold under its heading or its instructions (never
                                               // its first question's row: old Higher Biology schemes' Section C, "1A";
                                               // N5 Geography's "Question 8" heading)
    } else if ((c.endsWith("]") || c.endsWith(")") || c.endsWith(").")) && prev && (prev.why === Furn.FIXED || prev.why === Furn.FOOTER)
        && "[(".includes(prev.c.slice(0, 1)) && !/[\])]$/.test(prev.c.replace(/\.+$/, "")) && b[1] - prev.bottom < 2 * sz) {
      why = Furn.FIXED;                        // the second line of a bracketed phrase ("… Page 36).")
    } else if ((n.seenRows.get(key) ?? 0) >= REPEATS && inBands(b, pg) && !inBody(ws.length, c) && !inTable()) {
      why = Furn.REPEATED;
    } else if (b[1] < BANDS[0] * pg.h && (n.seenTop.get(compacted) ?? 0) >= REPEATS && codePoints(c) >= 6
        && !inBody(ws.length, c) && !inTable()) {
      why = Furn.REPEATED;                     // a running heading ("2008 Physics − Higher")
    } else if (titles && !lone && t && isUpper(String.fromCodePoint(t.codePointAt(0)!)) && tabled(pg, b)) why = Furn.HEADER;   // (a table's titles; free-standing
                                               // they are its frame's, printed over its box: old Higher Mathematics 2010-12 MS)
    if (why === Furn.FIXED && (v.re.sectionHeading.test(c) || (section !== null && b[1] - section < 3 * sz))) section = b[3];   // (a section's
    else if (why === Furn.NONE || why === Furn.FIXED || why === Furn.FOOTER) section = null;                                         //  instructions
    if (why) {                                                                                                                       //  go on: phrases,
      set(row, why);                                                                                                                 //  bold rows; the
                                                                                                                                     //  margin's header
                                                                                                                                     //  between them)
      if (why === Furn.HEADER || why === Furn.REPEATED) headerRows.push(row);
      if (!paper && why === Furn.FIXED && compacted.includes(v.continued)) {   // ("1 (a) (continued)": its rules too, and
        const before = page.segs.filter((o) => o.ids !== row && o.box[2] <= b[0] && o.box[1] < b[3] && o.box[3] > b[1]);   //  its
        const lead = before.every((o) => o.words.every((w) => labelish.test(textOf(pg, w)))) ? before : [];   //  label set in
        for (const o of lead) set(o.ids, Furn.CONTINUED);                                                   //  cells of its own)
        continued.push(boxOf(pg.glyphs.box, [...row, ...lead.flatMap((o) => o.ids)]));
      }
      prev = { why, c, bottom: b[3] };
      continue;
    }
    prev = null;
    sentence = ws.length >= SENTENCE ? b[3] : null;
    if (titles) later.push(row);               // a title's second line ("mark" under "Max"), if in a header
    const sideways = g.dir[row[0]!] !== 0;
    for (const w of ws) {                      // header and margin words, word by word
      const wt = textOf(pg, w), wb = boxOf(pg.glyphs.box, w), low = stripDots(wt.toLowerCase(), ".");
      if ((paper && low === "marks" && (wb[3] < pg.h * HEADER_TOP || wb[0] > pg.w * BANDS[3] || headsMargin(pg, wb)
          || (ws.length === 1 && (wb[0] + wb[2]) / 2 > pg.w * BANDS[3])))   // (alone on its row, over the marks column: old
                                                                        //  Higher Physics Section B's, from x 505)
        || (isUpper(wt) && f.margin.has(low) && (wb[0] > pg.w * BANDS[3] || sideways))) set(w, Furn.HEADER);
    }
    if (!paper && ws.some((w) => textOf(pg, w).toLowerCase() === v.continued)) {
      let lead: number[][] = [];               // "12. (b) continued": the label of a row continued from a page before
      for (const w of ws) {
        lead.push(w);
        if (textOf(pg, w).toLowerCase() === v.continued) break;
        if (!labelish.test(textOf(pg, w))) { lead = []; break; }
      }
      if (lead.length < ws.length) lead = [];  // (it ends its row: "Continued on next page" is words, old Higher Mathematics 2009 MS)
      for (const w of lead) set(w, Furn.CONTINUED);
      if (lead.length) continued.push(boxOf(pg.glyphs.box, lead.flat()));
    }
    const edge = f.prof.totals[(p % 2) as 0 | 1];
    if (paper && edge !== undefined) {
      for (const w of ws) {                    // totals: "(9)" at the totals column
        const m = TOTAL.exec(textOf(pg, w));
        if (m && Math.abs(boxOf(pg.glyphs.box, w)[2] - edge) <= g.size[w[0]!]!) { set(w, Furn.TOTAL); found.push({ page: p, ids: w, value: Number(m[1]) }); }
      }
    }
  }
  // (the margin column's heading, "DO NOT WRITE IN THIS MARGIN", whatever reason its row took, and a "Marks" heading the
  //  column beside it: their words, for its rules, underMargin)
  for (const s of page.segs) {                     // (a script on a fixed line, a row of its own: "g m s⁻²" in AH Mathematics of
    if (mark[s.ids[0]!]) continue;                 //  Mechanics' rubric, its "−2" nobody's. Beside the line: never text alike in a question)
    const size = g.size[s.ids[0]!]!, on = (o: Seg) => mark[o.ids[0]!] === Furn.FIXED && size <= SCRIPT * g.size[o.ids[0]!]!
      && o.box[0] <= s.box[0] && s.box[2] <= o.box[2] + SCRIPT_OVER && s.box[1] < o.box[3] && o.box[1] < s.box[3];
    if (page.segs.some(on)) set(s.ids, Furn.FIXED);
  }
  if (paper) for (const { words: ws } of page.segs) for (const w of ws) {
    const wt = textOf(pg, w), wb = boxOf(pg.glyphs.box, w), low = stripDots(wt.toLowerCase(), ".");
    if (g.dir[w[0]!] === 0 && ((isUpper(wt) && f.margin.has(low) && wb[0] > pg.w * BANDS[3]) || (low === "marks" && headsMargin(pg, wb)))) heads.push(wb);
  }
  const marginHead = heads.length ? { box: heads.reduce((u, b): Box => [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.max(u[2], b[2]), Math.max(u[3], b[3])]),
    line: Math.max(...heads.map((b) => b[3] - b[1])) } : null;   // (its words' box, and a word's height)
  return { mark, headerRows, later, continued, marginHead };
}

/** text in a face the site has nothing like (course.json's unknown_faces "drawn"): its figure's (Trebuchet MS:
 *  sqa-font's design; a weight it has not, Trebuchet's Black, drawn), and a mock-up's text its clip cuts */
function drawnFaces(f: DocCtx, pg: PageModel, mark: Uint8Array): void {
  const { doc } = f, g = pg.glyphs;
  const unknown = doc.fonts.map((ft) => !isFallback(ft.name) && (ft.family === "other" || (ft.family === "sans" && !isTrebuchetMS(ft) && stem(ft.name) !== f.body)
    || (lookOf(ft.family) === "sans" && isBlack(ft.name))));
  for (let k = 0; k < g.n; k++) if (!mark[k] && !isSpace(g.c[k]!) && unknown[g.font[k]!]) mark[k] = Furn.DRAWN_TEXT;
  clipped(doc, pg, mark);
}

/** a row of a table: an upright rule runs through its height (anywhere: a landscape scheme's cells are wide), or it is set
 *  on shading (a header band with no uprights of its own: N5 History 2014 MS's) */
function tabled(pg: PageModel, b: Box): boolean {
  const ds = pg.drawings, y = (b[1] + b[3]) / 2, x = (b[0] + b[2]) / 2;
  for (let d = 0; d < ds.n; d++) {
    if (ds.box[4 * d + 1]! > y || y > ds.box[4 * d + 3]!) continue;
    if (ds.kind[d] === DrawKind.V) return true;
    if (ds.kind[d] !== DrawKind.H && ds.fill[d]! > 0 && ds.fill[d] !== 0xffffff && ds.box[4 * d]! <= x && x <= ds.box[4 * d + 2]!) return true;
  }
  return false;
}

/** a tick or a cross with a stroke through it (a mark withdrawn, old Higher Mathematics 2011 MS) is drawn as printed, in
 *  its stroke's figure: set as text it would move off the stroke and read as awarded */
function struckMarks(pg: PageModel, mark: Uint8Array): void {
  const g = pg.glyphs, ds = pg.drawings;
  for (let k = 0; k < g.n; k++) {
    if (mark[k] || (g.c[k] !== "✓" && g.c[k] !== "✗")) continue;
    const sz = g.size[k]!, [x0, y0, x1, y1] = [g.ink[4 * k]!, g.ink[4 * k + 1]!, g.ink[4 * k + 2]!, g.ink[4 * k + 3]!];
    for (let d = 0; d < ds.n; d++) {
      const b = ds.box.subarray(4 * d, 4 * d + 4), cx = (b[0]! + b[2]!) / 2, cy = (b[1]! + b[3]!) / 2;
      if (ds.kind[d] !== DrawKind.SHAPE || b[2]! - b[0]! > STROKE * sz || b[3]! - b[1]! > STROKE * sz) continue;
      if (x0 - 1 <= cx && cx <= x1 + 1 && y0 - 1 <= cy && cy <= y1 + 1) { mark[k] = Furn.DRAWN_TEXT; break; }
    }
  }
}

/** a mock-up's text its clip cuts (a list box's last item, half shown: AH CS 2017 Q4) is drawn as printed, its
 *  figure's: a glyph whose ink runs CUT pt past its clip window, with the rest of its line's glyphs in that window */
function clipped(doc: DocModel, pg: PageModel, mark: Uint8Array): void {
  const g = pg.glyphs, raw = doc.raw.pages[pg.index]!, ws = raw.windows, ln = pg.lines();
  const cut = (k: number) => {
    if (g.op[k]! < 0) return false;
    const w = raw.ops.window[g.op[k]!]!;
    if (w <= 0) return false;
    const b = g.ink.subarray(4 * k, 4 * k + 4);
    return b[0]! < ws[4 * w]! - CUT || b[1]! < ws[4 * w + 1]! - CUT || b[2]! > ws[4 * w + 2]! + CUT || b[3]! > ws[4 * w + 3]! + CUT;
  };
  for (let l = 0; l < ln.n; l++) {
    const ids = Array.from(ln.order.subarray(ln.start[l]!, ln.start[l + 1]!));
    if (!ids.some((k) => !mark[k] && !isSpace(g.c[k]!) && cut(k))) continue;
    const window = raw.ops.window[g.op[ids.find(cut)!]!];
    for (const k of ids) if (!mark[k] && !isSpace(g.c[k]!) && g.op[k]! >= 0 && raw.ops.window[g.op[k]!] === window) mark[k] = Furn.DRAWN_TEXT;
  }
}
const CUT = 0.5;

/** white text on no fill, and text and drawings a later cover hides whole, their ink (pdf/covers.ts: hidden
 *  text left in the file, revised Higher Chemistry 2015 P Q17's "+ 1/2" under the "+ ½" set over it; Higher CS 2018
 *  Q14's label under a grey pill; N5 CS 2018 Q18's underlines under a window's picture; revised AH Chemistry 2013 MS
 *  Q5's outlined letters); a glyph printed twice shows if its last copy is painted after the cover */
function hidden(doc: DocModel, pg: PageModel, mark: Uint8Array, dmark: Uint8Array): void {
  const g = pg.glyphs, ds = pg.drawings, pics = pg.pictures, cv = covers(doc, pg.index), fills: number[] = [];
  for (let d = 0; d < ds.n; d++) if (ds.fill[d] !== -1) fills.push(...ds.box.subarray(4 * d, 4 * d + 4));
  for (let i = 0; i < pics.n; i++) fills.push(...pics.box.subarray(4 * i, 4 * i + 4));
  const fillGrid = new Grid(Float64Array.from(fills));
  for (let k = 0; k < g.n; k++) {                   // (never one a cover only crosses: old AH Mathematics 2015 MS Q15's
    const cx = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, cy = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2, at: Box = [cx, cy, cx, cy];   //  struck digits)
    const ink = g.ink.subarray(4 * k, 4 * k + 4);   // (patches meeting over it too: old Higher 2008 P1 Q3's vectors, corrected in white and reprinted)
    if (cv.holds(ink, g.last[k]!) || cv.together(ink, g.last[k]!) || (g.color[k] === 0xFFFFFF && !fillGrid.query(at).length)) mark[k] = Furn.HIDDEN;   // (white too:
  }                                                                                                                      //  N5 GC 2025 Q4's labels
  for (let d = 0; d < ds.n; d++) {                                                                                       //  set under the sketch)
    const half = ds.stroke[d]! >= 0 ? ds.width[d]! / 2 : 0, b = ds.box.subarray(4 * d, 4 * d + 4);   // (whole under one cover, its
    if (!dmark[d] && cv.holds([b[0]! - half, b[1]! - half, b[2]! + half, b[3]! + half], ds.seq[d]!)) dmark[d] = Furn.HIDDEN;   //  stroke too: ends
  }                                                                                                                           //  under two show between)
}

/** a scheme's rows repeated at a page's top that stand under its marking table's header, within its width, are the
 *  table's (never furniture, as its drawings there are not: drawingsOf's `tables`): a table nested in a cell reprints
 *  its own titles on every page the cell runs on (N5 History's "Possible factors | Key points of knowledge …", 70
 *  questions: its title row and shading had gone with the page's header). The header's bands are its titles' alone here */
function underHeads(pg: PageModel, mark: Uint8Array, headerRows: number[][], shades: Box[], texts: Box[], pieces: Box[]): void {
  const g = pg.glyphs, titled = headerRows.filter((r) => mark[r[0]!] === Furn.HEADER);
  const heads = headerBands(titled.map((r) => boxOf(g.box, r)), shades, texts, pieces).filter((b) => b[0] < pg.h * BANDS[0]);
  if (!heads.length) return;
  for (let i = headerRows.length - 1; i >= 0; i--) {
    const row = headerRows[i]!, b = boxOf(g.box, row);
    if (mark[row[0]!] !== Furn.REPEATED || !heads.some(([, , x0, x1, foot]) => b[1] >= foot - RULE_EDGE && x0 <= b[0] && b[2] <= x1)) continue;
    for (const k of row) mark[k] = Furn.NONE;
    headerRows.splice(i, 1);
  }
}

const THIN = 1.5, LONG = 20;       // pt: a rule's piece at most this thick; a header's rule at least this long

/** the bands of the page's header rows (rows within `join` pt one header), grown to
 *  the shading its titles are set on, to the rules just over and under it running across half its titles' width under
 *  or over them, and to empty shading adjoining it (no text on it); each band [top, bottom, left, right], across what
 *  it is made of: its titles, the shading grown to, the rules over and under them where they run under the titles */
function headerBands(rows: Box[], shades: Box[], texts: Box[], pieces: Box[], join = 20.0, below = 8.0, above = 4.0, frame = 1.0): Band[] {
  const rules = pieces.filter((r) => r[2] - r[0] >= LONG);   // (a header's rules: its pieces as long as a title or more)
  const bands: { y0: number; y1: number; boxes: Box[] }[] = [];
  for (const b of rows.map((b, i) => ({ b, i })).sort((p, q) => p.b[1] - q.b[1] || p.i - q.i).map((e) => e.b)) {
    const last = bands[bands.length - 1];
    if (last && b[1] - last.y1 <= join) { last.y1 = Math.max(last.y1, b[3]); last.boxes.push(b); }
    else bands.push({ y0: b[1], y1: b[3], boxes: [b] });
  }
  const byTop = shades.map((s, i) => ({ s, i })).sort((p, q) => p.s[1] - q.s[1] || p.i - q.i).map((e) => e.s);
  return bands.map(({ y0, y1, boxes }) => {
    const left = Math.min(...boxes.map((b) => b[0])), right = Math.max(...boxes.map((b) => b[2])), span = right - left;
    let lo = y0 - above, hi = y1 + below, x0 = left, x1 = right, foot = y1;   // (foot: the titles' or their shading's)
    const grow = (b: Box) => { x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[2]); };
    for (const s of shades) {
      if (s[1] >= y0 - join && s[3] <= y1 + join && boxes.some((b) => centreIn(b, s))) { lo = Math.min(lo, s[1] - frame); hi = Math.max(hi, s[3] + frame); foot = Math.max(foot, s[3]); grow(s); }
    }
    const across = (y: number) => {                 // (rules at y under the titles, half their width: never a box's or a table's
      let s = 0;                                    //  top printed beside them, Higher CS 2015 Q3's code box under "MARKS")
      for (const r of rules) if (Math.abs(r[1] - y) < 0.5) s += Math.max(0, Math.min(r[2], right) - Math.max(r[0], left));
      return s >= span / 2;
    };
    let top: number | null = null, under: Box | null = null;
    for (const r of rules) {
      if (y0 - join <= r[3] && r[3] <= y0 && across(r[1])) top = top === null ? r[1] : Math.max(top, r[1]);
      if (y1 <= r[1] && r[1] <= foot + join && across(r[1]) && (under === null || r[1] < under[1])) under = r;   // (under the
                                                    //  shading the titles are set on: AH Chemistry 2018 MS's, 20 pt deep)
    }
    for (const y of [top, under?.[1]]) {             // (each rule's run: its pieces end to end at its height, one under
      if (y === undefined || y === null) continue;   //  the titles, the joints Word draws at a cell's corners too: old
      const segs = pieces.filter((r) => Math.abs(r[1] - y) < 0.5).sort((p, q) => p[0] - q[0]);   //  Higher Chemistry 2007 MS's frame drawn in two)
      for (let i = 0; i < segs.length;) {
        let j = i + 1, end = segs[i]![2];
        while (j < segs.length && segs[j]![0] <= end + frame) end = Math.max(end, segs[j++]![2]);
        if (segs.slice(i, j).some((r) => r[0] < right && r[2] > left)) grow([segs[i]![0], y, end, y]);
        i = j;
      }
    }
    if (top !== null) lo = Math.min(lo, top - frame);
    if (under !== null) { hi = Math.max(hi, under[1] + RULE_EDGE); foot = under[1]; }   // (to its top edge: the rule under a header is its
    const reach = hi + join;                                       // first row's top border too)
    for (const s of byTop) {
      if (lo - join <= s[1] && s[1] <= hi && hi < s[3] && s[3] <= reach && Math.min(s[2] - s[0], s[3] - s[1]) > 2 * frame
        && s[0] < right && s[2] > left && !texts.some((t) => centreIn(t, s))) { lo = Math.min(lo, s[1] - frame); hi = s[3] + frame; grow(s); }
    }
    return [lo, hi, x0 - frame, x1 + frame, foot] as Band;   // (a frame's border beside its shading too)
  });
}

const BAR = 1.5, SHORT = 2;           // pt; times a line's height

/** the drawings' reasons: in a header band, repeated in the bands, a paper's margin and column rules (with the rule
 *  across the page a column's band ends on), the margin column's boxes; then repeated pieces of a rule running on past
 *  them given back to it (rulePieces). A band's drawing printed within a line of content (its centre in the line's box, no wider
 *  than its text) is the content's: the band reaches 8 pt under the header's titles, over the first line under them
 *  (N5 Physics 2015 scheme Q9's v̄, its bar 2 pt into the band): a bar BAR pt thick at most, SHORT of the line's
 *  height long (a table's column rules down the band are its own); and a band's drawing reaches across the header,
 *  its titles, shading and rules: a table's top rule printed beside the margin's titles, in the band's 8 pt under
 *  them, is the table's (Higher CS 2019 Q6's Dishes). A scheme's header heads its table: what lies under the header's
 *  foot, within its width and above the footer, is the table's, never repeated furniture (pages starting with rows
 *  alike repeat their rules in the top band: AH Biology 2020 MS's one-line first rows, ending at 99 pt) */
/** the heading over a scheme's table: a row standing free right above its header band, no question's, is that table's (its
 *  section's or context's name). Repeated or not, printed in a page's body or at its top: as a running head it would fall
 *  into the question run on from the page before (N5 History 2014 MS's "Section 1, Context A, …"), at a section's start
 *  into the question ending above it */
function headingsOver(pg: PageModel, mark: Uint8Array, bands: readonly Band[], segs: readonly Seg[], v: Vocabulary): void {
  const g = pg.glyphs;
  for (const band of bands) for (const s of segs) {
    const gap = band[0] - s.box[3], sz = g.size[s.ids[0]!]!;
    if (gap < -0.5 || gap > HEADING_GAP * sz || s.ids.some((k) => mark[k]) || tabled(pg, s.box) || questionRow(pg, s.words, v)) continue;
    for (const k of s.ids) mark[k] = Furn.HEADER;
  }
}
const HEADING_GAP = 2;              // of its size: a heading stands this close over its table's titles

/** what else a scheme's header holds: a row in the shading its titles are set on, down to the band's foot, though no title
 *  (N5 Mathematics 2014 MS's "Give one mark for each •" under "Expected Answer(s)": left in the question run on to
 *  the page) */
function underTitles(mark: Uint8Array, bands: readonly Band[], segs: readonly Seg[], shades: readonly Box[]): void {
  for (const { ids, box: b } of segs) {
    if (ids.some((k) => mark[k])) continue;
    const held = bands.some(([top, , x0, x1, foot]) => top <= b[1] && b[3] <= foot && x0 <= b[0] && b[2] <= x1
      && shades.some((s) => s[0] <= b[0] && b[2] <= s[2] && s[1] <= b[1] && b[3] <= s[3] && s[3] <= foot));
    if (held) for (const k of ids) mark[k] = Furn.HEADER;
  }
}

/** a scheme's revision bars, Word's mark beside a changed row (AH Biology 2016's): uprights in the margin, left of every word
 *  and every other rule of a page with a table's level rules. A scheme's left edge is its table's, not theirs */
function revisionBars(pg: PageModel, dmark: Uint8Array): void {
  const g = pg.glyphs, ds = pg.drawings;
  let left = Infinity, level = false;
  for (let k = 0; k < g.n; k++) if (!isSpace(g.c[k]!)) left = Math.min(left, g.box[4 * k]!);
  for (let d = 0; d < ds.n; d++) if (ds.kind[d] !== DrawKind.V) { left = Math.min(left, ds.box[4 * d]!); level ||= ds.kind[d] === DrawKind.H; }
  if (level) for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.V && ds.box[4 * d + 2]! < left - BAR_CLEAR) dmark[d] = Furn.REVISION_BAR;
}
const BAR_CLEAR = 3;                // pt: a revision bar stands this far left of all else

/** a side of a box: an upright in a side band with a level rule from the page's body ending on each of its ends. However many
 *  pages print it at one place it is the box's (AH History 2026's sources, drawn as four lines, boxed at one place on every
 *  sheet): a margin's rule ends on no such rules */
function boxSide(pg: PageModel, d: number): boolean {
  const ds = pg.drawings, pc = pg.rules().pieces, x = (ds.box[4 * d]! + ds.box[4 * d + 2]!) / 2;
  if (ds.kind[d] !== DrawKind.V) return false;
  const ruled = (y: number) => {
    for (let p = 0; p < pc.n; p++) {
      if (pc.axis[p] !== 0 || Math.abs(pc.at[p]! - y) > CORNER || (Math.abs(pc.from[p]! - x) > CORNER && Math.abs(pc.to[p]! - x) > CORNER)) continue;
      if (!inBands(pc.box.subarray(4 * p, 4 * p + 4), pg)) return true;
    }
    return false;
  };
  return ruled(ds.box[4 * d + 1]!) && ruled(ds.box[4 * d + 3]!);
}
const CORNER = 1;                   // pt: a box's rules meet this close

function drawingsOf(pg: PageModel, dmark: Uint8Array, bands: readonly Band[], paper: boolean, columns: boolean, page: PageInfo, seenDraw: Map<string, number>,
  seenMargin: Map<string, number>, seenColumn: Map<number, number>, content: readonly Box[], footer: number, marginHead: MarginHead | null = null): void {
  const ds = pg.drawings, box = (d: number, j: number) => ds.box[4 * d + j]!, below = new Set<number>();
  const heads = paper ? [] : bands.filter((b) => b[0] < pg.h * BANDS[0]);
  const tables = (d: number) => heads.some(([, , x0, x1, foot]) => box(d, 1) >= foot - RULE_EDGE && x0 <= box(d, 0) && box(d, 2) <= x1 && box(d, 3) <= footer);
  const inContent = (d: number) => {
    const cx = (box(d, 0) + box(d, 2)) / 2, cy = (box(d, 1) + box(d, 3)) / 2, w = box(d, 2) - box(d, 0), h = box(d, 3) - box(d, 1);
    return h <= BAR && content.some((r) => w <= SHORT * (r[3] - r[1]) && r[0] - 1 <= box(d, 0) && box(d, 2) <= r[2] + 1 && r[0] <= cx && cx <= r[2] && r[1] <= cy && cy <= r[3]);
  };
  // (a table its kept rows run through: uprights crossing them, its rules no furniture though on every page, old Higher
  // Mathematics 2007 MS's box of codes)
  const uprights: number[] = [];
  if (!paper) for (let d = 0; d < ds.n; d++) {
    const x = (box(d, 0) + box(d, 2)) / 2;
    if (ds.kind[d] === DrawKind.V && content.some((r) => r[0] < x && x < r[2] && box(d, 1) <= (r[1] + r[3]) / 2 && (r[1] + r[3]) / 2 <= box(d, 3))) uprights.push(d);
  }
  const table: [number, number, number, number] | null = uprights.length >= 2 ? [Math.min(...uprights.map((d) => box(d, 0))), Math.min(...uprights.map((d) => box(d, 1))), Math.max(...uprights.map((d) => box(d, 2))), Math.max(...uprights.map((d) => box(d, 3)))] : null;
  if (table) for (let d = 0; d < ds.n; d++) {       // (with what meets those uprights' span: its frame and rules, running past the first and last that cross a row)
    if (box(d, 2) - box(d, 0) > TABLE_MAX * pg.w || box(d, 3) - box(d, 1) > TABLE_MAX * pg.h || box(d, 0) > table[2] || box(d, 2) < table[0] || box(d, 1) > table[3] || box(d, 3) < table[1]) continue;
    table[0] = Math.min(table[0], box(d, 0)); table[1] = Math.min(table[1], box(d, 1)); table[2] = Math.max(table[2], box(d, 2)); table[3] = Math.max(table[3], box(d, 3));
  }
  const inTable = (d: number) => !!table && box(d, 0) >= table[0] - 1 && box(d, 2) <= table[2] + 1 && box(d, 1) >= table[1] - 1 && box(d, 3) <= table[3] + 1;
  for (let d = 0; d < ds.n; d++) {
    if (bands.some(([y0, y1, x0, x1]) => y0 <= box(d, 1) && box(d, 3) <= y1 && box(d, 0) <= x1 && x0 <= box(d, 2)) && !inContent(d)) { dmark[d] = Furn.HEADER; continue; }
    const x = (box(d, 0) + box(d, 2)) / 2, mk = paper ? page.margin[d]! : null;
    if ((seenDraw.get(page.draw[d]!) ?? 0) >= REPEATS && inBands(ds.box.subarray(4 * d, 4 * d + 4), pg) && !tables(d) && !inTable(d) && !boxSide(pg, d)) dmark[d] = Furn.REPEATED;
    else if (seenAt(seenMargin, mk) >= REPEATS) dmark[d] = Furn.REPEATED;   // (a margin column's rule, run lower on a page)
    else if (paper && marginBelow(pg, d, seenMargin)) { dmark[d] = Furn.REPEATED; below.add(d); }   // (one that starts part way down a page)
    else if (paper && underMargin(pg, d, marginHead)) { dmark[d] = Furn.REPEATED; below.add(d); }   // (one under the page's margin
                                                  //  heading, where other pages' are not: drawn a point or more off them)
    else if (columns && ds.kind[d] === DrawKind.V && box(d, 2) - box(d, 0) <= RULE && pg.w / 3 <= x && x <= 2 * pg.w / 3
      && (box(d, 3) - box(d, 1) >= 0.5 * pg.h || seenAt(seenColumn, page.column[d]!) >= REPEATS) && !crossed(pg, d)) {
      dmark[d] = Furn.COLUMN_RULE;               // the rule between a page's two columns, however short where it stands
    }                                            // where other pages' do: a thin upright nothing crosses, on an old paper
                                                 // (the current layout prints no two columns: a frame, a board's lines, a
                                                 // graph's grid there, AH CS 2026 Q4, AH Physics 2016 Q16)
  }
  const ends: number[] = [];
  for (let d = 0; d < ds.n; d++) if (dmark[d] === Furn.COLUMN_RULE) ends.push(d);
  if (ends.length) {
    for (let d = 0; d < ds.n; d++) {              // the rule across the page a column's band ends on
      if (dmark[d] || ds.kind[d] !== DrawKind.H || box(d, 2) - box(d, 0) < 0.6 * pg.w) continue;
      if (ends.some((e) => box(d, 0) < box(e, 0) && box(e, 0) < box(d, 2) && Math.min(Math.abs(box(d, 1) - box(e, 1)), Math.abs(box(d, 1) - box(e, 3))) < 3)) dmark[d] = Furn.COLUMN_RULE;
    }
  }
  const margins: number[] = [];
  for (let d = 0; d < ds.n; d++) if (dmark[d] === Furn.REPEATED && paper && (page.margin[d] !== null || below.has(d))) margins.push((box(d, 0) + box(d, 2)) / 2);
  if (margins.length) {
    for (let d = 0; d < ds.n; d++) {              // a short rule from one of the margin column's rules to another
      if (dmark[d] || ds.kind[d] !== DrawKind.H || box(d, 2) - box(d, 0) >= 0.1 * pg.w) continue;
      if (margins.some((x) => Math.abs(box(d, 0) - x) < 1.5) && margins.some((x) => Math.abs(box(d, 2) - x) < 1.5)) dmark[d] = Furn.MARGIN;
    }
  }
  rulePieces(pg, dmark);
  if (!paper && !heads.length) tableSides(pg, dmark, content);
}

/** on a scheme page no header heads, the repeated pieces touching a drawing kept as content (within RULE_EDGE) are its
 *  table's, given back until nothing changes: a table whose own first row prints at the top of every page, its titles
 *  content, its outer sides and corners at one place page after page while its column rules move (AH History's "Point
 *  identified in the Source", 68 schemes' header rows without their sides), or whose top or bottom rule repeats (N5
 *  Chemistry 2014 MS). Never an empty row's: what repeats round a level rule (LONG at least) with no content between it
 *  and the next level rule under it, across the page, that rule running its width, down to that rule (the table's
 *  top, given back), is a header's
 *  row printed again without its titles (Higher History 2015 MS's grey strip atop each page, its rules repeated or not:
 *  its foot split where the page's columns fall, its top higher on page 9), the page's. Under a header the table is the
 *  header's (tables() in drawingsOf); there a header's connector over a long rule stays its own (rulePieces) */
function tableSides(pg: PageModel, dmark: Uint8Array, content: readonly Box[]): void {
  const ds = pg.drawings, b = (d: number, j: number) => ds.box[4 * d + j]!;
  const touch = (d: number, e: number) => b(d, 0) <= b(e, 2) + RULE_EDGE && b(e, 0) <= b(d, 2) + RULE_EDGE
    && b(d, 1) <= b(e, 3) + RULE_EDGE && b(e, 1) <= b(d, 3) + RULE_EDGE;
  const level: number[] = [];
  for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.H && b(d, 2) - b(d, 0) >= LONG) level.push(d);
  const empty: Box[] = [];                        // (an empty row's box: its rules and what stands round them)
  for (const u of level) {
    let y1 = Infinity;                            // (the next level rule under it, across it: repeated or not, its pieces
    for (const v of level) {                      //  split where the page's columns fall)
      if (b(v, 1) <= b(u, 3) - RULE_EDGE || Math.min(b(u, 2), b(v, 2)) - Math.max(b(u, 0), b(v, 0)) < LONG) continue;
      y1 = Math.min(y1, b(v, 1));
    }
    const x0 = b(u, 0), x1 = b(u, 2), y0 = b(u, 3);
    if (y1 === Infinity || content.some((r) => r[1] < y1 && y0 < r[3])) continue;   // (nothing beside it either: not a
                                                                                     //  column's cell empty on a page)
    const foot: number[] = [];                    // (the rule under it across its width, its pieces at most JOIN apart:
    for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.H && Math.abs(b(d, 1) - y1) <= RULE_EDGE) foot.push(d);   //  a
    foot.sort((p, q) => b(p, 0) - b(q, 0));       //  row, not a cell's padding over a table inset in it: Higher History
    let reach = x0;                               //  2024 MS's sources table)
    for (const d of foot) if (b(d, 0) <= reach + JOIN) reach = Math.max(reach, b(d, 2));
    if (reach < x1 - JOIN) continue;
    empty.push([x0 - JOIN, b(u, 1) - JOIN, x1 + JOIN, y1 + RULE_EDGE]);   // (down to its foot: the rule under it the
  }                                                                        //  table's top, Higher History 2017 MS's)
  const held = (d: number) => empty.some((r) => r[0] <= b(d, 0) && b(d, 2) <= r[2] && r[1] <= b(d, 1) && b(d, 3) <= r[3]);
  let todo: number[] = [];
  for (let d = 0; d < ds.n; d++) if (dmark[d] === Furn.REPEATED && !held(d)) todo.push(d);
  while (todo.length) {
    const kept: number[] = [];
    for (const d of todo) {
      let on = false;
      for (let e = 0; e < ds.n && !on; e++) on = e !== d && dmark[e] === Furn.NONE && touch(d, e);
      if (on) dmark[d] = Furn.NONE;
      else kept.push(d);
    }
    if (kept.length === todo.length) break;
    todo = kept;
  }
}

/** repeated pieces of a rule that runs on past them are the rule's, given back to the content: a piece another of its
 *  line (the same kind, within RULE_EDGE·2 across) continues end to end (within JOIN), not furniture. In the body a
 *  piece repeats only because a table does, at one place page after page (an old scheme draws its column rules a line
 *  at a time, its row rules a cell at a time); in the top or bottom band, where a header's own short rules meet the
 *  content's, only a piece alike long (PITCH) to the one continuing it: a rule drawn line by line (its pieces beside a
 *  scheme's first row, under the header: old AH Physics 2010 MS), never a header's connector over a long rule (AH
 *  Chemistry's) */
function rulePieces(pg: PageModel, dmark: Uint8Array): void {
  const ds = pg.drawings, top = BANDS[0] * pg.h, bottom = BANDS[1] * pg.h, line = (d: number) => {
    const b = ds.box.subarray(4 * d, 4 * d + 4), h = ds.kind[d] === DrawKind.H;
    return h ? { at: (b[1]! + b[3]!) / 2, s0: b[0]!, s1: b[2]! } : { at: (b[0]! + b[2]!) / 2, s0: b[1]!, s1: b[3]! };
  };
  const byLine = new Map<string, number[]>();
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] === DrawKind.SHAPE) continue;
    const key = `${ds.kind[d]},${roundEven(line(d).at)}`;
    (byLine.get(key) ?? byLine.set(key, []).get(key)!).push(d);
  }
  const banded = (d: number) => ds.box[4 * d + 3]! < top || ds.box[4 * d + 1]! > bottom;
  const runsOn = (d: number, j: number) => {
    const a = line(d), o = line(j), len = (l: typeof a) => l.s1 - l.s0;
    return j !== d && !dmark[j] && Math.abs(o.at - a.at) <= RULE_EDGE * 2 && (Math.abs(o.s0 - a.s1) <= JOIN || Math.abs(o.s1 - a.s0) <= JOIN)
      && (!banded(d) || Math.abs(len(o) - len(a)) <= PITCH * Math.max(len(o), len(a)));
  };
  let todo: number[] = [];
  for (let d = 0; d < ds.n; d++) if (dmark[d] === Furn.REPEATED && ds.kind[d] !== DrawKind.SHAPE) todo.push(d);
  while (todo.length) {
    const kept: number[] = [];
    for (const d of todo) {
      const r = roundEven(line(d).at);
      if ([r - 1, r, r + 1].some((k) => (byLine.get(`${ds.kind[d]},${k}`) ?? []).some((j) => runsOn(d, j)))) dmark[d] = Furn.NONE;
      else kept.push(d);
    }
    if (kept.length === todo.length) break;
    todo = kept;
  }
}
