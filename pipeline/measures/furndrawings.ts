// Furniture: the drawings' reasons, and the passes giving a table's repeated rule pieces back to its content
// (docs/converter/1_reading.md, "Furniture").

import { isSpace } from "../core/chars.ts";
import { roundEven, type Box } from "../core/geom.ts";
import type { PageModel } from "../pdf/page.ts";
import { DrawKind, RULE } from "../pdf/paths.ts";
import { BANDS, crossed, Furn, inBands, inHead, JOIN, MARGIN_FOOT, MARGIN_X, PITCH, REPEATS, RULE_EDGE, seenAt, TABLE_MAX, type Band, type PageInfo } from "./furn.ts";
import { LONG } from "./furnheaders.ts";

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
 *  is its own only with that rule within a line under its words; else the words are a line of the cells carried over
 *  (cellLine), and the band it takes is returned: the page's content starts under it */
export function continuedRules(pg: PageModel, mark: Uint8Array, dmark: Uint8Array, row: Box): [number, number] | null {
  const ds = pg.drawings, box = (d: number, j: number) => ds.box[4 * d + j]!, line = row[3] - row[1];
  let next = Infinity;
  for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.H && box(d, 1) >= row[3] - 0.5 && box(d, 0) < row[2] && box(d, 2) > row[0]) next = Math.min(next, box(d, 1));
  if (next - row[3] > line) return cellLine(pg, mark, dmark, row, line);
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
  return null;
}

/** a "(continued)" line of the cells carried over, no rule of its own under it (N5 History 2014 MS's "3. (Continued)",
 *  the first line of cells whose column rules run on down the page): the table's top border over it (the nearest level
 *  rule within a line above its words, its pieces end to end across them) and the rule pieces between that border and
 *  its foot go with it, and the band from the border to its foot is furniture, the page's content under it. Only where
 *  nothing else prints in that band across the table (no glyph outside furniture, no picture): a line of the cells it
 *  shares is content, left as it is (the rules beside it its columns': old AH Mathematics 2013 MS Q10's, drawn line by
 *  line). Null when it is left */
function cellLine(pg: PageModel, mark: Uint8Array, dmark: Uint8Array, row: Box, line: number): [number, number] | null {
  const ds = pg.drawings, g = pg.glyphs, box = (d: number, j: number) => ds.box[4 * d + j]!;
  let top = -Infinity;
  for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.H && box(d, 1) >= row[1] - line && box(d, 3) <= row[1] + 0.5 && box(d, 0) < row[2] && box(d, 2) > row[0]) top = Math.max(top, box(d, 1));
  let x0 = row[0], x1 = row[2];
  if (top > -Infinity) for (let grew = true; grew;) {   // (the border's pieces end to end from over the row: its table, across)
    grew = false;
    for (let d = 0; d < ds.n; d++) {
      if (ds.kind[d] !== DrawKind.H || Math.abs(box(d, 1) - top) > 0.5 || box(d, 0) > x1 + JOIN || box(d, 2) < x0 - JOIN) continue;
      if (box(d, 0) < x0 || box(d, 2) > x1) { x0 = Math.min(x0, box(d, 0)); x1 = Math.max(x1, box(d, 2)); grew = true; }
    }
  }
  const y0 = top > -Infinity ? top : row[1], y1 = row[3], inside = (b: ArrayLike<number>, i: number) => {
    const cx = (b[4 * i]! + b[4 * i + 2]!) / 2, cy = (b[4 * i + 1]! + b[4 * i + 3]!) / 2;
    return x0 <= cx && cx <= x1 && y0 <= cy && cy <= y1;
  };
  for (let k = 0; k < g.n; k++) if (!mark[k] && !isSpace(g.c[k]!) && inside(g.box, k)) return null;
  for (let i = 0; i < pg.pictures.n; i++) if (inside(pg.pictures.box, i)) return null;
  for (let d = 0; d < ds.n; d++) {
    if (dmark[d] || box(d, 2) < x0 - JOIN || box(d, 0) > x1 + JOIN) continue;
    if ((ds.kind[d] === DrawKind.H && Math.abs(box(d, 1) - y0) <= 0.5) || (box(d, 1) >= y0 - 0.5 && box(d, 3) <= y1 + 0.5 && (ds.kind[d] === DrawKind.V || ds.kind[d] === DrawKind.H)))
      dmark[d] = Furn.CONTINUED;
  }
  return [y0, y1];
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

const BAR = 1.5, SHORT = 2;         // pt; times a line's height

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
/** a scheme's revision bars, Word's mark beside a changed row (AH Biology 2016's): uprights in the margin, left of every word
 *  and every other rule of a page with a table's level rules. A scheme's left edge is its table's, not theirs */
export function revisionBars(pg: PageModel, dmark: Uint8Array): void {
  const g = pg.glyphs, ds = pg.drawings;
  let left = Infinity, level = false;
  for (let k = 0; k < g.n; k++) if (!isSpace(g.c[k]!)) left = Math.min(left, g.box[4 * k]!);
  for (let d = 0; d < ds.n; d++) if (ds.kind[d] !== DrawKind.V) { left = Math.min(left, ds.box[4 * d]!); level ||= ds.kind[d] === DrawKind.H; }
  if (level) for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.V && ds.box[4 * d + 2]! < left - BAR_CLEAR) dmark[d] = Furn.REVISION_BAR;
}
const BAR_CLEAR = 3;                // pt: a revision bar stands this far left of all else

/** a side of a box: a rule in a band with a rule across it from the page's body ending on each of its ends. However many
 *  pages print it at one place it is the box's (AH History 2026's sources, drawn as four lines, boxed at one place on every
 *  sheet; Higher Graphic Communication 2021 Q2's answer boxes, their feet just inside the bottom band): a margin's rule
 *  ends on no such rules */
export function boxSide(pg: PageModel, d: number): boolean {
  const ds = pg.drawings, pc = pg.rules().pieces, b = ds.box.subarray(4 * d, 4 * d + 4), upright = ds.kind[d] === DrawKind.V;
  if (!upright && ds.kind[d] !== DrawKind.H) return false;
  const across = upright ? 0 : 1, mid = upright ? (b[0]! + b[2]!) / 2 : (b[1]! + b[3]!) / 2;
  const ruled = (end: number) => {
    for (let p = 0; p < pc.n; p++) {
      if (pc.axis[p] !== across || Math.abs(pc.at[p]! - end) > CORNER || (Math.abs(pc.from[p]! - mid) > CORNER && Math.abs(pc.to[p]! - mid) > CORNER)) continue;
      if (!inBands(pc.box.subarray(4 * p, 4 * p + 4), pg)) return true;
    }
    return false;
  };
  return upright ? ruled(b[1]!) && ruled(b[3]!) : ruled(b[0]!) && ruled(b[2]!);
}
const CORNER = 1;                   // pt: a box's rules meet this close

export function drawingsOf(pg: PageModel, dmark: Uint8Array, bands: readonly Band[], paper: boolean, columns: boolean, page: PageInfo, seenDraw: Map<string, number>, head: [number, number] | null,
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
    if (bands.some(([y0, y1, x0, x1, , closed]) => y0 <= box(d, 1) && box(d, 1) <= closed && box(d, 3) <= y1 && box(d, 0) <= x1 && x0 <= box(d, 2)) && !inContent(d)) { dmark[d] = Furn.HEADER; continue; }   // (never one
                                                    //  starting under the rule closing the header: the first row's, old Higher
                                                    //  Mathematics 2013 MS Q23's √3 bar, N5 Chemistry 2014 MS Q11's arrow)
    const x = (box(d, 0) + box(d, 2)) / 2, mk = paper ? page.margin[d]! : null;
    const at = ds.box.subarray(4 * d, 4 * d + 4), repeated = (head !== null && inHead(at, head)) || ((seenDraw.get(page.draw[d]!) ?? 0) >= REPEATS && inBands(at, pg));
    if (repeated && !tables(d) && !inTable(d) && !boxSide(pg, d)) dmark[d] = Furn.REPEATED;
    else if (seenAt(seenMargin, mk) >= REPEATS) dmark[d] = Furn.REPEATED;   // (a margin column's rule, run lower on a page)
    else if (paper && marginBelow(pg, d, seenMargin) && !boxSide(pg, d)) { dmark[d] = Furn.REPEATED; below.add(d); }   // (one that starts part way down a page)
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
