// What furniture's passes share (docs/converter/1_reading.md, "Furniture"): its reasons, thresholds and page records, and
// the footer line. The later stages read their reasons from here, with none of the passes.
//   footerLine(page, vocabulary, turn = true) -> the footer's top less 4 pt (97% of the height without one)

import { isSpace, strip } from "../core/chars.ts";
import { boxOf, roundEven, type Box } from "../core/geom.ts";
import { matchTitles, type Vocabulary } from "../core/vocabulary.ts";
import type { DocModel, PageModel } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import { textOf, wordsOf } from "../text/rows.ts";
import type { Profile } from "./profile.ts";

export const Furn = { NONE: 0, BARCODE: 1, FOOTER: 2, WORKING_NOTE: 3, FIXED: 4, REPEATED: 5, HEADER: 6, CONTINUED: 7,
  TOTAL: 8, HIDDEN: 9, DRAWN_TEXT: 10, CHOICE: 11, ACKNOWLEDGEMENTS: 12, COLUMN_RULE: 13, MARGIN: 14, OBJECT_MARK: 15, REVISION_BAR: 16 } as const;
export type FurnReason = (typeof Furn)[keyof typeof Furn];
export interface FurniturePage {
  glyph: Uint8Array;                // per glyph: its reason (Furn), NONE for content
  drawing: Uint8Array;              // per drawing
  bands: Float64Array;              // the header bands, (y0, y1) pairs
  continued: Float64Array;          // a scheme's "(continued)" lines of cells carried over, (y0, y1) pairs: from the table's top
                                    // border over each to its foot, furniture whole (furndrawings.ts continuedRules)
}
export interface Total { page: number; value: number; box: Box }

export const REPEATS = 3;           // pages: furniture repeats on this many at one place
export const STROKE = 1.2;          // of its mark's size: a shape no wider or taller strikes it; a box round it is larger
export const TABLE_MAX = 0.9;       // of the page: a drawing this wide or tall is no rule of a table in it (a page's border)
export const PITCH = 0.3;           // a rule's pieces drawn line by line are this alike in length (of the longer)
export const RULE_EDGE = 0.25;      // pt: half a rule's thickness (a header's column rules end on the rule under it)
export const SENTENCE = 6;          // words: a row this long printed in a page's body is content, though repeated at
                                    // pages' tops; a shorter one printed in REPEATS pages' bodies too (a scheme's
                                    // "Commonly Observed Responses:" under a continued row, its top 0.3 pt in the band)
export const BANDS = [0.12, 0.90, 0.085, 0.85] as const;   // repeated furniture lives above 12% / below 90% of the
                                                           // height, or in a side margin
export const HEADER_TOP = 0.09;     // the "MARKS" header sits in the top 9% of a page
export const MARGIN_SIDE = 0.7;     // of the width: furniture right of this is the margin column's, beside the content
export const JOIN = 2.0;            // pt: two pieces of a rule this close end to end are one (a crossing rule between)
export const MARGIN_X = 1.0;        // pt: a margin rule this near another page's place is at it (507.15 against 507.65)
export const MARGIN_FOOT = 15.0;    // pt above the bottom band a margin rule reaches (its column's foot, 763 against 758)
export const QUESTION_START = /^\p{Nd}{1,2}\.\s/u, TOTAL = /^\((\p{Nd}{1,2})\)$/u;
const NUMBERED = /^\p{Nd}{1,2}(?:[.,]|[A-Za-z])?$/u;   // a row its question's number heads: its first word "1", "1.", "1A"
const HEAD_NUMBER = /^Q?\p{Nd}{1,2}(?![\p{Nd}\p{L}])/u;   // ... or a heading's number after its "Question" ("1:", "1—Glaciated"
                                                        //  as one word: N5 Geography 2014's dash set tight)

/** a row a question's number heads: its first word "1", "1.", "1A", or a heading's "Question 8" (index G13) */
export function questionRow(pg: PageModel, ws: readonly (readonly number[])[], v: Vocabulary): boolean {
  if (!ws.length) return false;
  const first = textOf(pg, ws[0]!);
  return NUMBERED.test(first) || (ws.length > 1 && strip(first).toLowerCase() === v.index.questionWord.toLowerCase() && HEAD_NUMBER.test(strip(textOf(pg, ws[1]!))));
}

export function footerLine(pg: PageModel, v: Vocabulary, turn = true): number {
  const rows = pg.rows(), ws: { box: Box; text: string }[] = [];
  for (let r = 0; r < rows.n; r++) for (const w of wordsOf(pg, rows.order.subarray(rows.start[r]!, rows.start[r + 1]!))) ws.push({ box: boxOf(pg.glyphs.box, w), text: textOf(pg, w) });
  const notProse = (w: { box: Box; text: string }) => !/^(?:page|Page)$/.test(w.text)
    || !ws.some((o) => o !== w && Math.abs(o.box[1] - w.box[1]) < 3 && o.box[0] > w.box[2] && /^\d+$/.test(o.text)
      && ws.some((a) => Math.abs(a.box[1] - o.box[1]) < 3 && a.box[0] > o.box[2] && /^(?!of\b)[a-z]/.test(a.text)));
  const found = ws.filter((w) => w.box[1] > pg.h * 0.88 && v.re.footer.test(w.text) && notProse(w)   // (a word a sentence runs into is the
    && !ws.some((o) => o !== w && Math.abs(o.box[1] - w.box[1]) < 3 && 0 <= w.box[0] - o.box[2] && w.box[0] - o.box[2] < 12));   // sentence's; "page 06 and above." is prose)
  const top = Math.min(...found.map((w) => w.box[1]), pg.h * 0.97);
  const rest = Math.min(...found.filter((w) => !w.text.startsWith("[Turn")).map((w) => w.box[1]), pg.h * 0.97);
  return (turn || rest - top < 10 ? top : rest) - 4;    // (a "[Turn over" on the footer's line is the footer's)
}

export const inBands = (b: ArrayLike<number>, pg: PageModel) => b[3]! < pg.h * BANDS[0] || b[1]! > pg.h * BANDS[1] || b[2]! < pg.w * BANDS[2] || b[0]! > pg.w * BANDS[3];
export const codePoints = (s: string) => { let n = 0; for (const _ of s) n++; return n; };
/** a row in bold, by its letters and digits where it has any: a comma in it may be set regular (Higher Latin 2023's
 *  "Ovid, Metamorphoses") */
export const allBold = (pg: PageModel, ids: readonly number[]) => {
  const g = pg.glyphs, words = ids.filter((k) => /[\p{L}\p{Nd}]/u.test(g.c[k]!));
  return (words.length ? words : ids).every((k) => isSpace(g.c[k]!) || g.bold[k] === 1);
};
export const stripDots = (s: string, chars: string) => { let a = 0, b = s.length; while (a < b && chars.includes(s[a]!)) a++; while (b > a && chars.includes(s[b - 1]!)) b--; return s.slice(a, b); };

/** a run of a scheme's column titles: its words split wholly into the vocabulary's titles, the last not ending in ":"
 *  ("Notes:" heads a scheme's notes) */
export function titled(pg: PageModel, ws: number[][], paper: boolean, v: Vocabulary): boolean {
  if (paper) return false;
  return matchTitles(v, ws.map((w) => stripDots(textOf(pg, w).toLowerCase(), ".:"))) && !textOf(pg, ws[ws.length - 1]!).trimEnd().endsWith(":");
}

/** a level rule crosses the upright between its ends (3 pt inside them): a table's or a grid's line, never a column rule */
export function crossed(pg: PageModel, d: number): boolean {
  const ds = pg.drawings, r = ds.box.subarray(4 * d, 4 * d + 4), x = (r[0]! + r[2]!) / 2;
  for (let e = 0; e < ds.n; e++) {
    if (ds.kind[e] === DrawKind.H && ds.box[4 * e]! - 1 <= x && x <= ds.box[4 * e + 2]! + 1 && r[1]! + 3 < ds.box[4 * e + 1]! && ds.box[4 * e + 1]! < r[3]! - 3) return true;
  }
  return false;
}

export const drawKey = (pg: PageModel, d: number) => { const b = pg.drawings.box; return `${roundEven(b[4 * d]!)},${roundEven(b[4 * d + 1]!)},${roundEven(b[4 * d + 2]!)},${roundEven(b[4 * d + 3]!)}`; };
const STRIP = 0.5;                  // of the page's width: a header's strip is at least this wide
/** a scheme page's header printed again without its words: shading across the page over everything printed on it, no
 *  glyph in it -> its top and foot. Its sides are its table's, a few points apart from page to page (Higher History
 *  2026 MS's, 35 to 44 pt from the left) */
export function emptyHead(pg: PageModel): [number, number] | null {
  const ds = pg.drawings, g = pg.glyphs;
  let ink = Infinity;
  for (let k = 0; k < g.n; k++) if (!isSpace(g.c[k]!)) ink = Math.min(ink, g.box[4 * k + 1]!);
  let y0 = Infinity, y1 = -Infinity;
  for (let d = 0; d < ds.n; d++) {
    const b = ds.box.subarray(4 * d, 4 * d + 4);
    if (ds.kind[d] !== DrawKind.SHAPE || ds.fill[d] === -1 || ds.fill[d] === 0xFFFFFF || b[2]! - b[0]! < STRIP * pg.w || b[1]! > BANDS[0] * pg.h || b[3]! > ink) continue;
    y0 = Math.min(y0, b[1]!); y1 = Math.max(y1, b[3]!);
  }
  return y1 > y0 ? [y0, y1] : null;
}
/** a drawing of that strip: its shading and rules, but not the rule under it (the table's top) */
export const inHead = (b: ArrayLike<number>, head: [number, number]) => b[1]! >= head[0] - JOIN && b[3]! <= head[1] + RULE_EDGE;
export const count = <K>(m: Map<K, number>, keys: Iterable<K>) => { for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1); };
export const seenAt = <K>(m: Map<K, number>, k: K | null) => (k === null ? 0 : m.get(k) ?? 0);

export interface Row { ids: number[]; box: Box }
/** a font's name without its style and foundry suffixes: "Arial-BoldMT" and "ArialMT" are both "arial" */
export const stem = (name: string): string => name.toLowerCase().replace(/[-,].*$/, "").replace(/(?:psmt|mt|std|pro)$/, "");

export interface Seg { ids: number[]; t: string; c: string; box: Box; words: number[][]; key: string; titles: boolean; beside: boolean; labels: boolean }   // (labels: one title over
                                                         //  every column of its row, a grid's band labels, no header)
export interface PageInfo { rows: Row[]; segs: Seg[]; draw: string[]; margin: (string | null)[]; column: (number | null)[]; head: [number, number] | null }   // (head: emptyHead)
export type Band = [number, number, number, number, number, number];   // (a header band: top, bottom, left, right, its foot:
                                                         //  the rule under its titles, or their shading's or their own foot, and
                                                         //  that rule's foot, Infinity with none: what starts under the rule closing
                                                         //  a header is its first row's)

/** what the reasons ask of the document: its kind, vocabulary and faces */
export interface DocCtx {
  doc: DocModel; prof: Profile; v: Vocabulary; paper: boolean;
  columns: boolean;                 // (two columns: old papers' multiple choice only)
  drawn: boolean; body: string | null; margin: Set<string>; labelish: RegExp;
  cellLabel: RegExp;                // a label in a cell of its own: labelish, or a bare capital (Higher Environmental Science's
                                    // choices, "10. | A | Continued.")
}
/** the counting passes' tallies: how many pages print each row, top row, body row and drawing at its place */
export interface Counts {
  seenRows: Map<string, number>; seenDraw: Map<string, number>; seenTop: Map<string, number>; seenBody: Map<string, number>;
  seenMargin: Map<string, number>; seenColumn: Map<number, number>; info: PageInfo[]; known: Set<string>;
  heads: number;                    // the pages of a scheme with an empty header strip
}

const COLUMN = 1.0;                 // pt: a line stands at the column of the line above it, left edges or centres, this near
const ENDED = /[.!?:;]["'’”)\]]*$/u;   // a line that ends its sentence
/** the row continues the line above (the one continuation test): at its column, left-aligned or centred
 *  alike, one line pitch under it (its top less than two sizes under the line's foot), the line above not having ended
 *  its sentence */
export function continues(b: Box, above: { box: Box; t: string }, sz: number): boolean {
  return b[1] > above.box[1] && b[1] - above.box[3] < 2 * sz && !ENDED.test(above.t.trim())
    && (Math.abs(b[0] - above.box[0]) <= COLUMN || Math.abs((b[0] + b[2]) - (above.box[0] + above.box[2])) / 2 <= COLUMN);
}

/** a row of a table: an upright rule runs through its height (anywhere: a landscape scheme's cells are wide), or it is set
 *  on shading (a header band with no uprights of its own: N5 History 2014 MS's) */
export function tabled(pg: PageModel, b: Box): boolean {
  const ds = pg.drawings, y = (b[1] + b[3]) / 2, x = (b[0] + b[2]) / 2;
  for (let d = 0; d < ds.n; d++) {
    if (ds.box[4 * d + 1]! > y || y > ds.box[4 * d + 3]!) continue;
    if (ds.kind[d] === DrawKind.V) return true;
    if (ds.kind[d] !== DrawKind.H && ds.fill[d]! > 0 && ds.fill[d] !== 0xffffff && ds.box[4 * d]! <= x && x <= ds.box[4 * d + 2]!) return true;
  }
  return false;
}
