// The index's view of a document (docs/converter/2_index.md, "The document view"): the page model's words with their
// style and furniture, each page's content area (G10), row rules (G5), the marks columns (G9), a two-column page's
// divider and bands (G11), and line ink tops (G12). Built once per document, pages on first use.
//   ixDoc(doc, measures) -> IxDoc; ix.page(p) -> IxPage
//   measureColumns(doc, furniture) -> IxColumns: the marks columns and usual "MARKS" header, measured with the document's
//     measures (cached), not by each worker that meets the document
//   wordsIn(page, rect, {all?, pad?}): the words in a rect (furniture left out unless all)
//   inkTop(ix, page, top, x0, x1): the top of the ink a line reaches up to, from its own top (G12)
//   rowRuleAbove(page, y, reach, x?): the lowest row rule within reach above y (and 1 pt below), crossing x if given,
//     its bottom edge
//   boxTop(ix, page, y, x, reach): the top edge of a box the point lies in, its top rule within reach above y and its
//     own (no upright of a box above ends on it), or null

import { isSpace, strip } from "../core/chars.ts";
import { boxOf, centreAt, midY as mid, type Box } from "../core/geom.ts";
import type { Course, Series, SourceKind } from "../core/course.ts";
import { roundEven } from "../core/geom.ts";
import { Grid } from "../core/spatial.ts";
import type { DocMeasures } from "../measures/document.ts";
import { Furn, footerLine, MARGIN_SIDE, type FurniturePage } from "../measures/furn.ts";
import { compact, vocabulary } from "../core/vocabulary.ts";
import type { Family } from "../pdf/faces.ts";
import type { DocModel, PageModel } from "../pdf/page.ts";
import { DrawKind, Item } from "../pdf/paths.ts";
import { wordGap } from "../text/rows.ts";

export const TALL = 20;             // pt: a drawing no larger than this either way rises with its line's ink (G12)
export const REACH = 30;            // pt: how far above a line its ink may rise
export const TOUCH = 1.0;           // pt: a loose box (a lone script, a drawn arrowhead) this close above a line is its
export const SCRIPT = 0.8;          // of the page's text size: a glyph smaller is a script
const STACK = 0.5;           // em of a part: a stacked script fraction's numerator and denominator ink lie this
                                    // close over and under its bar (the formula reader's DEN_GAP; MathType's 0.29-0.39)
const BAR_TOUCH = 0.25;             // pt: a fraction's part may run this far into its bar's line (the formula reader's)
export const ROW_RULE = 100;        // pt: a row rule spans this or more, ROW_DRAWN of it drawn (G5)
const ROW_DRAWN = 0.8;

export interface IxWord {
  text: string; box: Box; ids: Int32Array;   // glyph ids, in order
  family: Family; bold: boolean; size: number;
  furn: number;                     // its first glyph's furniture reason (Furn), NONE for content
  row: number;                      // its page line
  level: boolean;                   // set left to right
}
interface RowRule { y0: number; y1: number; x0: number; x1: number }
export interface IxPage {
  index: number; w: number; h: number; model: PageModel;
  words: IxWord[];                  // in line order (top, then left), each line's along
  top: number; bottom: number;      // the content area: under the page's furniture, above its footer (G10)
  rules: RowRule[];                 // row rules, top down (G5)
  marksHeader: IxWord | null;       // a paper's "MARKS" over its margin column
}
export interface IxDoc {
  course: Course; doc: DocModel; measures: DocMeasures; kind: SourceKind; series: Series; pages: number;
  page(p: number): IxPage;
  text(p: number): string;          // a page's words, in row order
  furnitureText(p: number): string; // its furniture's words, upper case, a line of them to a line (end phrases, "[BLANK
                                    // PAGE]": small capitals read as "[EnD oF QUESTion PAPER]" match as printed, and no
                                    // phrase over two lines: AH Physics 2018 Q15's "answer" and "Space for working")
  marksEdges(): Partial<Record<0 | 1, number>>;    // the current layout's marks column's right edge, per parity (G9)
  marksCentres(): Map<number, number>;             // the old layout's, per page
  marksTops(): Map<number, number>;                // the old layout's, per page whose "Marks" heading stands part way down: its
                                                   // top (nothing above it on that page in the column a mark)
  maxColumns(): ([number, number] | null)[];       // a scheme's "Max mark" (or "Inner Margin") column per page
}

/** a document's marks columns as its measures keep them (measureColumns) */
export interface IxColumns {
  edges: Partial<Record<0 | 1, number>>;
  centres: [number, number][]; tops: [number, number][];   // (by page)
  max: ([number, number] | null)[];
  usual: number | null;
}

const docs = new WeakMap<DocModel, IxDoc>();

export function ixDoc(doc: DocModel, measures: DocMeasures): IxDoc {
  const have = docs.get(doc);
  if (have) return have;
  const course = doc.course, kind = course.parse(doc.source).kind, series = course.series(doc.source);
  const pages = new Map<number, IxPage>(), texts = new Map<number, string>(), furnTexts = new Map<number, string>();
  const columns = measures.columns, centres = new Map(columns.centres), tops = new Map(columns.tops);
  const ix: IxDoc = {
    course, doc, measures, kind, series, pages: doc.pages,
    page(p) {
      let pg = pages.get(p);
      if (!pg) { pg = buildPage(ix, p, columns.usual); pages.set(p, pg); }
      return pg;
    },
    text(p) {
      let t = texts.get(p);
      if (t === undefined) { t = readWords(doc, measures.furniture, p).map((w) => w.text).join(" "); texts.set(p, t); }
      return t;
    },
    furnitureText(p) {
      let t = furnTexts.get(p);
      if (t === undefined) {
        const words = readWords(doc, measures.furniture, p).filter((w) => w.furn);
        t = words.map((w, i) => (i ? words[i - 1]!.row === w.row ? " " : "\n" : "") + w.text).join("").toUpperCase();
        furnTexts.set(p, t);
      }
      return t;
    },
    marksEdges: () => columns.edges,
    marksCentres: () => centres,
    marksTops: () => tops,
    maxColumns: () => columns.max,
  };
  docs.set(doc, ix);
  return ix;
}

/** the words whose box lies inside rect, pad pt either way (2), in row order: furniture and blank words left out, or
 *  with all kept (the label reader's: a label among the furniture is read there, as the index first read it) */
export function wordsIn(page: IxPage, rect: Box, opts: { all?: boolean; pad?: number } = {}): IxWord[] {
  const pad = opts.pad ?? 2;
  return page.words.filter((w) => (opts.all || (!w.furn && strip(w.text))) && rect[0] - pad <= w.box[0] && w.box[2] <= rect[2] + pad
    && rect[1] - pad <= w.box[1] && w.box[3] <= rect[3] + pad);
}

const pageWords = new WeakMap<PageModel, IxWord[]>();
const HIDDEN = 1.5;                 // pt: a glyph this small is set there unseen; a figure's tiny print runs from 2 pt, an axis's values

/** a page's words: its lines' glyphs (a raised decimal point on its digits' baseline, scripts with their base) split
 *  at spaces, at gaps over WORD_GAP em and at a glyph stacked on the one before, as their lines read them; each with
 *  its style and furniture reason */
function readWords(doc: DocModel, furniture: readonly FurniturePage[], p: number): IxWord[] {
  const pg = doc.page(p), have = pageWords.get(pg);
  if (have) return have;
  const g = pg.glyphs, lines = pg.lines(), furn = furniture[p]!.glyph, out: IxWord[] = [];
  const ch = (k: number) => lines.c.get(k) ?? g.c[k]!;
  for (let l = 0; l < lines.n; l++) {
    let cur: number[] = [], prev = -1;
    const flush = () => {
      if (!cur.length) return;
      const ids = Int32Array.from(cur), first = cur[0]!;
      let text = "";
      for (const k of cur) text += ch(k);
      out.push({ text, box: boxOf(g.box, ids), ids, family: doc.fonts[g.font[first]!]!.family, bold: cur.every((k) => g.bold[k] === 1),
        size: g.size[first]!, furn: furn[first]!, row: l, level: g.dir[first] === 0 });
      cur = [];
    };
    for (let i = lines.start[l]!; i < lines.start[l + 1]!; i++) {
      const k = lines.order[i]!;
      if (g.size[k]! < HIDDEN) continue;             // (no word's: N5 Mathematics 2024 MS's 1 pt "2" before its "11.", read "211.")
      if (isSpace(ch(k))) { flush(); prev = -1; continue; }
      const wide = prev >= 0 ? g.box[4 * prev + 2]! - g.box[4 * prev]! : 0;
      if (cur.length && prev >= 0 && (wordGap(pg, prev, k) || (g.a0[k]! < g.a0[prev]! + wide / 2 && Math.abs(g.y[k]! - g.y[prev]!) > 0.5 * g.size[k]!))) flush();   // (or stacked: a fraction's 8 over 3)
      cur.push(k); prev = k;
    }
    flush();
  }
  pageWords.set(pg, out);
  return out;
}

/** a paper's "MARKS" over its margin column: top tenth, right three tenths */
function marksHeader(kind: SourceKind, words: IxWord[], pg: PageModel): IxWord | null {
  if (kind !== "paper") return null;
  return words.find((w) => w.text.toUpperCase() === "MARKS" && w.box[1] < pg.h * 0.1 && w.box[0] > pg.w * 0.7) ?? null;
}


function buildPage(ix: IxDoc, p: number, usual: number | null): IxPage {
  const pg = ix.doc.page(p), words = readWords(ix.doc, ix.measures.furniture, p), fu = ix.measures.furniture[p]!, head = marksHeader(ix.kind, words, pg);
  // the content area's top: under the furniture printed above the page's first line of content (a running heading,
  // "(continued)", a scheme's header band), else at its "MARKS" header, else the document's usual one, else 3%
  // (the first content: a word, drawing or picture outside furniture; only furniture in the page's top 30% counts:
  // an answer page's ruled lines under "5. (a) (continued)", AH Graphic Communication 2018)
  let first = pg.h;
  const titled = (w: IxWord) => {                 // (a header band's titles the vocabulary lacks, "Worth ½ | Worth 0"
    let inBand = false;                            //  beside "Mark Scheme": in a band, on a header title's row)
    for (let k = 0; k < fu.bands.length; k += 2) if (fu.bands[k]! <= w.box[1] && w.box[3] <= fu.bands[k + 1]!) inBand = true;
    return inBand && words.some((o) => o.furn === Furn.HEADER && Math.abs((o.box[1] + o.box[3]) / 2 - (w.box[1] + w.box[3]) / 2) < 3);
  };
  // (a drawing starting in a "(continued)" line of cells carried over, a column's rule running on down, starts under it)
  const under = (y: number) => { for (let k = 0; k < fu.continued.length; k += 2) if (fu.continued[k]! - 0.5 <= y && y < fu.continued[k + 1]!) return fu.continued[k + 1]!; return y; };
  for (const w of words) if (!w.furn && strip(w.text) && !titled(w)) first = Math.min(first, w.box[1]);
  for (let d = 0; d < pg.drawings.n; d++) if (!fu.drawing[d]) first = Math.min(first, under(pg.drawings.box[4 * d + 1]!));
  for (let i = 0; i < pg.pictures.n; i++) first = Math.min(first, pg.pictures.box[4 * i + 1]!);
  let top = head ? head.box[1] - 2 : usual !== null ? usual - 2 : pg.h * 0.03;
  const band = pg.h * 0.3;
  for (const w of words) if (w.furn && w.box[3] <= Math.min(first + 0.5, band) && w.box[0] < pg.w * MARGIN_SIDE && w.furn !== Furn.FOOTER) top = Math.max(top, w.box[3]);
  for (let b = 0; b < fu.bands.length; b += 2) if (fu.bands[b + 1]! <= Math.min(first + 2.5, band)) top = Math.max(top, fu.bands[b + 1]!);   // (a header
                                                  // band's foot rule a little under the first content's top, the table's side rules: AH Mathematics 2019's scheme)
  for (let b = 0; b < fu.continued.length; b += 2) if (fu.continued[b + 1]! <= Math.min(first + 2.5, band)) top = Math.max(top, fu.continued[b + 1]!);   // (a
                                                  // "(continued)" line of cells: the content under it, N5 History 2014 MS)
  if (top > first) top = first - 1;
  const rules = pg.rules(), levels = rules.levels, out: RowRule[] = [];
  for (const i of rules.rowRules(ROW_RULE, ROW_DRAWN)) {
    let y0 = Infinity, y1 = -Infinity;
    for (let j = levels.start[i]!; j < levels.start[i + 1]!; j++) { const d = levels.drawings[j]!; y0 = Math.min(y0, pg.drawings.box[4 * d + 1]!); y1 = Math.max(y1, pg.drawings.box[4 * d + 3]!); }
    out.push({ y0, y1, x0: levels.from[i]!, x1: levels.to[i]! });
  }
  // (the content's foot: the footer's line, a "[Turn over" above it left out: a two-column page prints it at the
  // right column's foot while the left column runs on below, old AH Chemistry 2010 Q4's graph; over a page's number
  // printed alone, old Higher Mathematics 2007 MS's)
  const num = ix.measures.numbers[p]!, bottom = Math.min(footerLine(pg, vocabulary(ix.course), false), Number.isNaN(num) ? Infinity : num - 4);
  return { index: p, w: pg.w, h: pg.h, model: pg, words, top, bottom, rules: out.sort((a, b) => a.y1 - b.y1), marksHeader: head };
}

const NOTE_HEAD = /^(?:Notes?|Commonly):?$/, NOTE_BAND = 4;   // pt: the rule closing the heading's own shaded band (Higher Mathematics 2015 MS)

/** a word under a scheme's "Notes:" or "Commonly Observed Responses:" heading, no row rule or table head since: a note's
 *  number or a worked response's "(b)", however set (N5 Mathematics 2026 MS sets question 5's notes in the questions'
 *  own weight, in their column), never a question's or a part's */
export function inNotes(page: IxPage, w: { box: Box }): boolean {
  const left = page.w * 0.16, y = w.box[1];
  let top: number | null = null, foot = 0;
  for (const h of page.words) {                    // (a heading stands alone: a "Note – Units …" running on is a point's, old Higher Biology 2008 MS)
    if (h.box[0] >= left || h.box[1] >= y || !NOTE_HEAD.test(strip(h.text)) || (top !== null && h.box[1] <= top)) continue;
    if (!/^Commonly/.test(h.text) && page.words.some((o) => o !== h && strip(o.text) && o.box[0] >= h.box[2] && Math.abs((o.box[1] + o.box[3] - h.box[1] - h.box[3]) / 2) < 4)) continue;
    top = h.box[1]; foot = h.box[3];
  }
  if (top === null) return false;
  const from = top;
  return !page.words.some((h) => h.text === "Question" && h.box[0] < left && from < h.box[1] && h.box[1] < y)
    && !page.rules.some((r) => foot + NOTE_BAND < r.y1 && r.y1 < y && r.x0 - 2 <= w.box[0] && w.box[0] <= r.x1 + 2);
}

/** (x: the rule must cross it, a label's column: an answer column's inner rule is no row's border) */
export function rowRuleAbove(page: IxPage, y: number, reach = 16, x?: number): number | null {
  let best: number | null = null;
  for (const r of page.rules) {
    if (x !== undefined && !(r.x0 - 2 <= x && x <= r.x1 + 2)) continue;
    if (y - reach <= r.y1 && r.y1 <= y + 1 && (best === null || r.y1 > best)) best = r.y1;
  }
  return best;
}

/** the top edge of the ruled box the point (x, y) lies in: the row rule over it within reach (rowRuleAbove), with
 *  uprights from it down past y on both sides of x, and no box above sharing it (no upright ending on it from above:
 *  then it is the row above's foot as well, and stays the row above's, as G5 keeps a scheme's) */
export function boxTop(ix: IxDoc, page: IxPage, y: number, x: number, reach: number): number | null {
  const ds = page.model.drawings, fu = ix.measures.furniture[page.index]!, b = (d: number, j: number) => ds.box[4 * d + j]!;
  let rule: RowRule | null = null;
  for (const r of page.rules) if (r.x0 - 2 <= x && x <= r.x1 + 2 && y - reach <= r.y1 && r.y1 <= y && (rule === null || r.y1 > rule.y1)) rule = r;
  if (rule === null) return null;
  let left = false, right = false;
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] !== DrawKind.V || fu.drawing[d] || b(d, 2) < rule.x0 - 1 || b(d, 0) > rule.x1 + 1) continue;
    if (Math.abs(b(d, 3) - rule.y0) <= 1 && b(d, 1) < rule.y0 - 1) return null;   // (one from above: a shared rule)
    if (Math.abs(b(d, 1) - rule.y1) <= 1 && b(d, 3) > y) { if (b(d, 2) <= x) left = true; if (b(d, 0) >= x) right = true; }
  }
  return left && right ? rule.y0 : null;
}

const inkGrids = new WeakMap<IxPage, { grid: Grid; boxes: Float64Array; loose: Uint8Array; n: number }>();

/** the page's ink a line's top can rise into: glyph boxes outside furniture (never the margin note, a header row of
 *  titles: revised AH Chemistry 2015's scheme), and drawings outside it no larger than TALL either way (a fraction bar,
 *  a root's tick, an outline character), and larger drawn shapes, never rules, which count only across the line (a
 *  drawing beside a number rising over its line), as one grid */
function inkOf(ix: IxDoc, page: IxPage): { grid: Grid; boxes: Float64Array; loose: Uint8Array; n: number } {
  let have = inkGrids.get(page);
  if (have) return have;
  const pg = page.model, g = pg.glyphs, ds = pg.drawings, boxes: number[] = [], loose: number[] = [], fu = ix.measures.furniture[page.index]!;
  // (a glyph by its em box and its ink, a tall bracket's reaching past the em; loose: what may touch the line it stands
  // on without overlapping it, a script alone on its line, a stacked exponent's numerator, a drawn arrowhead)
  const ls = pg.lines(), sizes = Array.from({ length: g.n }, (_, k) => g.size[k]!).filter((_, k) => !isSpace(g.c[k]!)).sort((a, b) => a - b);
  const body = sizes.length ? sizes[sizes.length >> 1]! : 0, small = (k: number) => g.size[k]! < SCRIPT * body;
  const lineSmall = new Map<number, boolean>();
  for (let k = 0; k < g.n; k++) if (!isSpace(g.c[k]!)) { const l = ls.line[k]!; lineSmall.set(l, (lineSmall.get(l) ?? true) && small(k)); }
  const boxOfGlyph = (k: number): Box => [Math.min(g.box[4 * k]!, g.ink[4 * k]!), Math.min(g.box[4 * k + 1]!, g.ink[4 * k + 1]!), Math.max(g.box[4 * k + 2]!, g.ink[4 * k + 2]!), Math.max(g.box[4 * k + 3]!, g.ink[4 * k + 3]!)];
  const scripts: number[] = [];
  for (let k = 0; k < g.n; k++) {
    if (isSpace(g.c[k]!) || fu.glyph[k]) continue;
    boxes.push(...boxOfGlyph(k));
    loose.push(small(k) && lineSmall.get(ls.line[k]!) === true ? 1 : 0);
    if (small(k) && g.dir[k] === 0) scripts.push(k);
  }
  // a stacked script fraction is one box: its bar (a level drawing no wider than TALL) with the small glyphs centred over
  // and under it within STACK of their size, so a line its denominator stands on reaches its numerator (N5 Mathematics
  // 2021 Q15's 16^(3/2) atop its page: the bar 1.2 pt over the line's top, the 3 1.3 pt over the bar, both left above
  // the question; Higher Mathematics 2024 Q5's π/7)
  const centred = (k: number, x0: number, x1: number) => { const c = (g.ink[4 * k]! + g.ink[4 * k + 2]!) / 2; return x0 - 0.5 <= c && c <= x1 + 0.5; };
  for (let d = 0; d < ds.n; d++) {
    if (fu.drawing[d] || ds.kind[d] !== DrawKind.H) continue;
    const x0 = ds.box[4 * d]!, y0 = ds.box[4 * d + 1]!, x1 = ds.box[4 * d + 2]!, y1 = ds.box[4 * d + 3]!;
    if (x1 - x0 > TALL) continue;
    const num = scripts.filter((k) => centred(k, x0, x1) && g.ink[4 * k + 3]! <= y0 + BAR_TOUCH && y0 - g.ink[4 * k + 3]! <= STACK * g.size[k]!);
    const den = scripts.filter((k) => centred(k, x0, x1) && g.ink[4 * k + 1]! >= y1 - BAR_TOUCH && g.ink[4 * k + 1]! - y1 <= STACK * g.size[k]!);
    if (!num.length || !den.length) continue;
    const parts = [...num, ...den].map(boxOfGlyph);
    boxes.push(Math.min(x0, ...parts.map((b) => b[0])), Math.min(y0, ...parts.map((b) => b[1])), Math.max(x1, ...parts.map((b) => b[2])), Math.max(y1, ...parts.map((b) => b[3])));
    loose.push(0);
  }
  for (let d = 0; d < ds.n; d++) {
    if (fu.drawing[d]) continue;
    const w = ds.box[4 * d + 2]! - ds.box[4 * d]!, h = ds.box[4 * d + 3]! - ds.box[4 * d + 1]!;
    if (w <= TALL && h <= TALL) { boxes.push(...ds.box.subarray(4 * d, 4 * d + 4)); loose.push(ds.kind[d] === DrawKind.SHAPE ? 1 : 0); }
    else if (ds.kind[d] === DrawKind.SHAPE) { boxes.push(...ds.box.subarray(4 * d, 4 * d + 4)); loose.push(0); }   // (a larger shape only
                                    // across the line, within REACH: a drawing beside a question's number rising over it, old AH
                                    // Biology 2009 Q21's Hydra, its label "mouth" over the number's line)
  }
  const b = Float64Array.from(boxes);
  have = { grid: new Grid(b), boxes: b, loose: Uint8Array.from(loose), n: b.length / 4 };
  inkGrids.set(page, have);
  return have;
}

/** G12: from a line's top, the ink it reaches up to within REACH: boxes over [x0, x1] overlapping the top by more
 *  than half a point, one from another (a line above only touches it); a loose box (a script alone on its line, a
 *  drawn shape) touching it within TOUCH */
export function inkTop(ix: IxDoc, page: IxPage, top: number, x0: number, x1: number, minTop = -Infinity): number {
  const { grid, boxes, loose } = inkOf(ix, page), floor = Math.max(top - REACH, minTop);
  for (;;) {
    let up = top;
    grid.visit([x0, floor, x1, top + TOUCH], 0, (i) => {
      const y0 = boxes[4 * i + 1]!, y1 = boxes[4 * i + 3]!;
      if (boxes[4 * i + 2]! > x0 && boxes[4 * i]! < x1 && y0 < top && (y1 > top + 0.5 || (loose[i] === 1 && y1 > top - TOUCH)) && y0 >= floor && y0 < up) up = y0;
    });
    if (up >= top) return top;
    top = up;
  }
}

// ── marks columns (G9)

const DIGITS = /^\p{Nd}{1,2}$/u, MARK = /^\(?\p{Nd}{1,2}(?:,\p{Nd}{1,2})*\)?$/u;

/** a number standing apart on its row: no word ends within one and a half of its heights before it */
export function alone(w: IxWord, words: readonly IxWord[]): boolean {
  const h = w.box[3] - w.box[1];
  return !words.some((o) => o !== w && Math.abs(mid(o.box) - mid(w.box)) < h / 2 && w.box[0] - 1.5 * h < o.box[2] && o.box[2] <= w.box[0] + 0.5);
}

/** the most common value of bins one either side of each (counted over x - 1, x, x + 1; ties: first seen); with pages
 *  (each value's page), the bin on most pages first */
function band(xs: number[], pages?: number[]): number {
  const counts = new Map<number, number>(), on = new Map<number, Set<number>>();
  xs.forEach((x, i) => {
    for (const e of [x - 1, x, x + 1]) {
      counts.set(e, (counts.get(e) ?? 0) + 1);
      if (pages) (on.get(e) ?? on.set(e, new Set()).get(e)!).add(pages[i]!);
    }
  });
  let best = 0, most = -1, spread = -1;
  for (const [e, n] of counts) {
    const k = on.get(e)?.size ?? 0;
    if (k > spread || (k === spread && n > most)) { best = e; most = n; spread = k; }
  }
  return best;
}

/** a document's marks columns and usual "MARKS" header (G9), measured once with its measures (measures/document.ts),
 *  from its words and furniture: every worker that meets the document reads them there */
export function measureColumns(doc: DocModel, furniture: readonly FurniturePage[]): IxColumns {
  const words = (p: number) => readWords(doc, furniture, p), kind = doc.course.parse(doc.source).kind, tops = new Map<number, number>();
  const heads = Array.from({ length: doc.pages }, (_, p) => marksHeader(kind, words(p), doc.page(p))?.box[1]).filter((y) => y !== undefined).sort((a, b) => a - b);
  const centres = measureCentres(doc, words, tops);
  return { edges: measureEdges(doc, words), centres: [...centres], tops: [...tops], max: measureMaxColumns(doc, words),
    usual: heads.length ? heads[heads.length >> 1]! : null };   // (the document's usual "MARKS" header top: for a page without one)
}

/** the current layout's marks column's right edge per page parity: the band of right edges on most pages, then of
 *  most numbers (a column runs through the paper: a graph's axis numbers right of three quarters of one page, N5
 *  Geography 2024 Q8's fourteen, never outnumber it) */
function measureEdges(doc: DocModel, words: (p: number) => IxWord[]): Partial<Record<0 | 1, number>> {
  const ends: [number[], number[]] = [[], []], on: [number[], number[]] = [[], []];
  for (let p = 0; p < doc.pages; p++) {
    const ws = words(p), pg = doc.page(p);
    for (const w of ws) if (DIGITS.test(strip(w.text)) && w.box[0] > pg.w * 0.75 && alone(w, ws)) { ends[(p % 2) as 0 | 1].push(roundEven(w.box[2])); on[(p % 2) as 0 | 1].push(p); }
  }
  const out: Partial<Record<0 | 1, number>> = {};
  for (const p of [0, 1] as const) if (ends[p].length) out[p] = band(ends[p], on[p]);
  return out;
}

const HEADED = 6;                   // pt: a mark this near its "Marks" heading's middle stands in its column
function measureCentres(doc: DocModel, words: (p: number) => IxWord[], tops: Map<number, number>): Map<number, number> {
  const out = new Map<number, number>();
  for (let p = 0; p < doc.pages; p++) {
    const ws = words(p), pg = doc.page(p);
    const head = ws.find((w) => w.text === "Marks" && w.box[0] > pg.w * 0.75);   // (anywhere: a column starting part way
    if (head && head.box[1] > pg.h * 0.15) tops.set(p, head.box[1]);
    const under = (w: IxWord) => !!head && w.box[1] > head.box[3] && Math.abs(w.box[0] + w.box[2] - head.box[0] - head.box[2]) / 2 <= HEADED;   //  down,
    const xs = ws.filter((w) => DIGITS.test(strip(w.text)) && (w.box[0] > pg.w * 0.85 || under(w)) && alone(w, ws)).map((w) => roundEven((w.box[0] + w.box[2]) / 2));
    if (xs.length) out.set(p, band(xs));                                    // under the page's figures: old Higher Biology 2012 Q10's
    else if (head) out.set(p, roundEven((head.box[0] + head.box[2]) / 2));   // (else the column its "Marks" heading tops)
  }
  return out;
}

function measureMaxColumns(doc: DocModel, words: (p: number) => IxWord[]): ([number, number] | null)[] {
  const out: ([number, number] | null)[] = [], v = vocabulary(doc.course), titled = [new RegExp(v.index.maxMark), new RegExp(v.index.innerMargin)];
  const unders = new Map(v.titles.filter((t) => t.length === 2 && titled.some((re) => re.test(compact(t.join(""))))).map((t) => [t[0]!, t[1]!.toLowerCase()]));
  let last: [number, number] | null = null;
  for (let p = 0; p < doc.pages; p++) {
    const ws = words(p);
    let headed = false;
    // "Max" over "mark", or "Max Mark" on one line; old Higher Physics' "Inner Margin" (its marks by part, "Outer
    // Margin" the question's total): the two-word titles the vocabulary's column patterns take
    for (const w of ws) {
      const under = unders.get(w.text);
      if (!under) continue;
      const mark = ws.find((o) => o.text.toLowerCase() === under && ((0 < o.box[1] - w.box[1] && o.box[1] - w.box[1] < 20
        && Math.abs(o.box[0] + o.box[2] - w.box[0] - w.box[2]) < 30) || (Math.abs(o.box[1] - w.box[1]) < 3 && 0 < o.box[0] - w.box[2] && o.box[0] - w.box[2] < 12)));
      if (mark) { last = [Math.min(w.box[0], mark.box[0]) - 6, Math.max(w.box[2], mark.box[2]) + 6]; headed = true; break; }
    }
    // (a page without the heading has the last one's column where a mark stands alone in it: old Higher Biology's
    //  extended-response pages print theirs at the page's edge, and Section B's column runs through their text, "…and
    //  3 on citric acid cycle")
    const col = last;
    out.push(headed || (col && ws.some((w) => MARK.test(strip(w.text)) && col[0] <= (w.box[0] + w.box[2]) / 2 && (w.box[0] + w.box[2]) / 2 <= col[1] && alone(w, ws))) ? col : null);
  }
  return out;
}

// ── two-column pages (G11)

interface Divider { x: number; spans: [number, number][] | null }

/** the rule between a two-column page's columns: the vertical strokes in the page's middle fifth at one x (within a
 *  point), joined where under 6 pt apart, a sixth of the page long in all and crossed by no word, the longest; else the
 *  widest gutter no word crosses nearest the middle, without bands */
export function divider(page: IxPage): Divider {
  const pg = page.model, ds = pg.drawings, it = ds.items, W = page.w, x0 = W * 0.4, x1 = W * 0.6, lines: [number, number, number][] = [];
  for (let j = 0; j < it.kind.length; j++) {
    const xy = it.xy.subarray(8 * j, 8 * j + 4);
    if (it.kind[j] === Item.L && Math.abs(xy[0]! - xy[2]!) < 0.6 && Math.abs(xy[1]! - xy[3]!) > 20) lines.push([(xy[0]! + xy[2]!) / 2, Math.min(xy[1]!, xy[3]!), Math.max(xy[1]!, xy[3]!)]);
    else if (it.kind[j] === Item.RE && Math.abs(xy[2]! - xy[0]!) < 1.5 && Math.abs(xy[3]! - xy[1]!) > 20) lines.push([(xy[0]! + xy[2]!) / 2, Math.min(xy[1]!, xy[3]!), Math.max(xy[1]!, xy[3]!)]);
  }
  const inside = lines.filter((l) => x0 < l[0] && l[0] < x1), words = page.words.filter((w) => strip(w.text));
  let found: { x: number; spans: [number, number][]; length: number } | null = null;
  for (const x of [...new Set(inside.map((l) => roundEven(l[0])))].sort((a, b) => a - b)) {
    const spans: [number, number][] = [];
    for (const [, y0, y1] of inside.filter((l) => Math.abs(l[0] - x) <= 1).sort((a, b) => a[1] - b[1])) {
      const last = spans[spans.length - 1];
      if (last && y0 - last[1] < 6) last[1] = Math.max(last[1], y1); else spans.push([y0, y1]);
    }
    const length = spans.reduce((s, [t, b]) => s + b - t, 0);
    const crossed = words.some((w) => w.box[0] < x - 1 && w.box[2] > x + 1 && spans.some(([t, b]) => t < w.box[1] && w.box[1] < b));
    if (length >= page.h / 6 && !crossed && (!found || length > found.length)) found = { x, spans, length };
  }
  if (found) return { x: found.x, spans: found.spans };
  let best: { x: number; width: number } | null = null;   // (the widest gutter nearest the middle)
  const edges = words.filter((w) => w.box[2] > x0 && w.box[0] < x1 && w.box[1] > page.h * 0.16 && w.box[1] < page.h * 0.9).map((w) => [w.box[0], w.box[2]] as const).sort((a, b) => a[0] - b[0]);
  let at = x0;
  for (const [a, b] of [...edges, [x1, x1] as const]) {
    if (a - at >= 10) { const width = a - at; if (!best || width > best.width + 0.01 || (Math.abs(width - best.width) <= 0.01 && Math.abs((a + at) / 2 - W / 2) < Math.abs(best.x - W / 2))) best = { x: (a + at) / 2, width }; }
    at = Math.max(at, b);
  }
  return { x: best ? best.x : W / 2, spans: null };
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

/** a page's lines of words, top to bottom: words whose middles lie within LINE_MID of the line's first (a dash set
 *  taller than its words, N5 History 2014's "SECTION 1 — …", is on its line), each line at its words' top rounded to the
 *  point */
const LINE_MID = 3;
export function linesOf(page: IxPage): { y: number; text: string; words: IxWord[] }[] {
  const ws = [...page.words].filter((w) => strip(w.text)).sort((a, b) => mid(a.box) - mid(b.box) || a.box[0] - b.box[0]), out: IxWord[][] = [];
  for (const w of ws) {
    const last = out[out.length - 1];
    if (last && Math.abs(mid(w.box) - mid(last[0]!.box)) <= LINE_MID) last.push(w); else out.push([w]);
  }
  return out.map((l) => l.sort((a, b) => a.box[0] - b.box[0])).map((l) => ({ y: roundEven(Math.min(...l.map((w) => w.box[1]))), text: l.map((w) => w.text).join(" "), words: l }))
    .sort((a, b) => a.y - b.y);
}
