// The one marks reader (docs/converter/2_index.md, "Marks and facts"; G9), for the index's
// parts, the facts and the converter's slots.
//   marksColumn(ix): the current layout's marks edge per page parity, or the old layout's centre per page
//   inMarksColumn(page, box, column): a word in it
//   paperMarks(ix, regions, column, total?, under?) -> the marks (or, total, the old layout's question totals "(9)") in
//     the regions' marks column, each its word and value; a region repeating an earlier one word for word counted once;
//     a section's total printed right under another (underTotal) is none of them, given to under
//   partTotal(totals, last, own, part, cut): a question's one printed total its part's (the one reading
//     the facts record, the slots and coverage ask)
//   paperNumbers(...) -> their values
//   schemeMarks(ms, regions) -> the "Max mark" column's numbers in a scheme's regions, each its word, never a graph's
//     scale; schemeNumbers' their values, or the caps the column prints under them ("(Max 4)")

import { strip } from "../core/chars.ts";
import { midY as mid, type Box } from "../core/geom.ts";
import type { PageModel } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import { BAR_MAX } from "../maths/rules.ts";
import type { IxDoc, IxPage, IxWord } from "./doc.ts";
import type { Region } from "./questions.ts";

export type MarksColumn = { kind: "edges"; edges: Partial<Record<0 | 1, number>> } | { kind: "centres"; centres: Map<number, number>; tops: Map<number, number> };

const MARKS = /^\p{Nd}{1,2}(?:,\p{Nd}{1,2})*$/u, TOTAL = /^\((\p{Nd}{1,2})\)$/u, DIGITS = /^\p{Nd}{1,2}$/u;
const CAP = /^\(?max(?:imum)?$/i, CAPPED = /^(\p{Nd}{1,2})\)?$/u;   // a cap, "(Max 4)", in two words
const CAP_CLEAR = 12;               // pt: a cap stands alone on its line, no word this near (never guidance's "ie max 4 out of 6")

/** a number set against another group of digits on its line (a thousands group "11 600", a quarter em apart): part of
 *  a larger number, never a mark (MuPDF read such a number as one word where its space is a no-break one) */
function grouped(words: readonly IxWord[], w: IxWord): boolean {
  const h = w.box[3] - w.box[1], gap = 0.3 * h;
  return words.some((o) => o !== w && Math.abs(mid(o.box) - mid(w.box)) < 2 && /\p{Nd}/u.test(o.text)
    && ((0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] <= gap && /^\p{Nd}/u.test(o.text)) || (0 <= w.box[0] - o.box[2] && w.box[0] - o.box[2] <= gap && /\p{Nd}$/u.test(o.text))
      || (0 <= w.box[0] - o.box[2] && w.box[0] - o.box[2] <= 0.6 * h && /\p{Nd},$/u.test(o.text))));   // (a list's, "5, 3": old AH
}                                                   // Biology 2013 MS's family tree in the Max mark column)

/** a dash right beside it on its line: a range's end ("15 - 13": Higher English's grid) or a sign, never a mark */
function dashed(words: readonly IxWord[], w: IxWord): boolean {
  const h = w.box[3] - w.box[1];
  return words.some((o) => o !== w && Math.abs(mid(o.box) - mid(w.box)) < 2 && /^[-–—−]$/u.test(o.text.trim())
    && ((0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] <= 0.6 * h) || (0 <= w.box[0] - o.box[2] && w.box[0] - o.box[2] <= 0.6 * h)));
}

/** a number stacked over or under another word of its line: a fraction's numerator or denominator ("−8/3" set in
 *  the notes running across a scheme's "Max mark" column) */
const stacked = (words: readonly IxWord[], w: IxWord) => words.some((o) => o !== w && o.row === w.row
  && Math.min(o.box[2], w.box[2]) - Math.max(o.box[0], w.box[0]) > 0.5 * Math.min(o.box[2] - o.box[0], w.box[2] - w.box[0]) && (o.box[3] <= mid(w.box) || o.box[1] >= mid(w.box)));

/** a number with a fraction's bar just over or under it (half its height off at most), spanning its middle, no longer
 *  than BAR_SPAN of its height and its ends free (a cell's rule is longer, or meets the column's rules): a fraction's
 *  part, never a mark (2018 AH Mathematics scheme Q11's "−½" set in the notes running across the "Max mark" column,
 *  its 1 and 2 an index row apart) */
function barred(pg: PageModel, w: IxWord): boolean {
  const ds = pg.drawings, h = w.box[3] - w.box[1], cx = (w.box[0] + w.box[2]) / 2;
  const meets = (x: number, y: number) => {          // (a vertical rule at an end)
    for (let e = 0; e < ds.n; e++) if (ds.kind[e] === DrawKind.V && Math.abs((ds.box[4 * e]! + ds.box[4 * e + 2]!) / 2 - x) <= FREE && ds.box[4 * e + 1]! - FREE <= y && y <= ds.box[4 * e + 3]! + FREE) return true;
    return false;
  };
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] !== DrawKind.H) continue;
    const x0 = ds.box[4 * d]!, y0 = ds.box[4 * d + 1]!, x1 = ds.box[4 * d + 2]!, y1 = ds.box[4 * d + 3]!, y = (y0 + y1) / 2;
    if (y1 - y0 > BAR_MAX || x0 > cx || x1 < cx || x1 - x0 > BAR_SPAN * h) continue;
    if (!((y <= w.box[1] && w.box[1] - y <= 0.5 * h) || (y >= w.box[3] && y - w.box[3] <= 0.5 * h))) continue;
    if (!meets(x0, y) && !meets(x1, y)) return true;
  }
  return false;
}
const BAR_SPAN = 6;                 // of a number's height: a fraction's bar over it is no longer
const FREE = 1.5;                   // pt: a rule's end this near a vertical rule meets it

/** a number with a multiplication or division sign set against it on its line ("2 × 6·02 × 10⁻²³", a denominator
 *  running into a scheme's "Max mark" column: old Higher Chemistry 2013 Q3): a term of a product, never a mark (other
 *  signs stand beside marks: a scheme's "– 1" deductions) */
const operand = (words: readonly IxWord[], w: IxWord) => {
  const gap = 0.5 * (w.box[3] - w.box[1]);
  return words.some((o) => o !== w && Math.abs(mid(o.box) - mid(w.box)) < 2 && ((0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] <= gap && /^[×÷]/u.test(o.text))
    || (0 <= w.box[0] - o.box[2] && w.box[0] - o.box[2] <= gap && /[×÷]$/u.test(o.text))));
};

/** a number in a ruled table's row: a horizontal rule just over it, across it and reaching TABLE_REACH pt left of it,
 *  and one just under it or the table's column rule beside it, left of it and across its middle (a table running out
 *  into the marks column, old Higher Geography 2008 Paper 2 Q5's employment percentages, its last column where the old
 *  layout's marks stand, its last row ruled under by none) */
function tabled(pg: PageModel, w: IxWord): boolean {
  const ds = pg.drawings, h = w.box[3] - w.box[1], b = (d: number, j: number) => ds.box[4 * d + j]!;
  let over = false, under = false, beside = false;
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] === DrawKind.V && b(d, 0) < w.box[0] && w.box[0] - b(d, 0) < TABLE_REACH && b(d, 1) < mid(w.box) && mid(w.box) < b(d, 3)) beside = true;
    if (ds.kind[d] !== DrawKind.H || b(d, 0) > w.box[0] - TABLE_REACH || b(d, 2) < w.box[2]) continue;
    const y = (b(d, 1) + b(d, 3)) / 2;
    if (y <= w.box[1] && w.box[1] - y <= 2 * h) over = true;
    if (y >= w.box[3] && y - w.box[3] <= 2 * h) under = true;
  }
  return over && (under || beside);
}
const TABLE_REACH = 100;            // pt
const ALIGNED = 1;                  // pt: an old layout's mark set flush right with another of its column

/** a number of a graph's scale: one of four or more numbers set one under another (their left or right edges or
 *  middles within AXIS_ALIGN pt), evenly spaced (within AXIS_ALIGN pt, or, five or more, within AXIS_EVEN of a step:
 *  a drawn graph's labels) and stepping by one amount, not 0 ("250, 200, … 0" up a climate graph's right axis in the
 *  old layout's marks column, old Higher Geography 2008 Paper 2 Q2, on a page with no "Marks" heading; never a mark ending
 *  its line of words, four questions' or parts' one under another, AH Mathematics 2025 Q1-4's 4, 3, 2, 1, old Higher
 *  Business Management 2011 Q1's 3, 4, 5, 6), or set along one line (the "0 1 … 9" under a graph, its last in the marks
 *  column: AH Statistics 2025 Q1) */
function scaled(words: readonly IxWord[], w: IxWord): boolean {
  const num = (o: IxWord) => /^\p{Nd}+$/u.test(strip(o.text));
  const stepping = (col: IxWord[], place: (o: IxWord) => number) => {
    const i = col.indexOf(w), gap = (k: number) => place(col[k + 1]!) - place(col[k]!), value = (k: number) => Number(strip(col[k]!.text));
    for (const [even, least] of [[(k: number) => Math.abs(gap(k) - gap(k - 1)) <= AXIS_ALIGN, 4], [(k: number) => Math.abs(gap(k) - gap(k - 1)) <= AXIS_EVEN * gap(k - 1), 5]] as const) {
      const same = (k: number) => k >= 1 && k + 1 < col.length && even(k) && value(k + 1) - value(k) === value(k) - value(k - 1) && value(k) !== value(k - 1);
      for (let k = Math.max(1, i - 1); k <= i + 1; k++) {   // (an even run through it: k the middle of three, the run
        if (!same(k)) continue;                     //  k-1 … k+1 grown both ways)
        let a = k, z = k;
        while (same(a - 1)) a--;
        while (same(z + 1)) z++;
        if (z - a + 3 >= least) return true;
      }
    }
    return false;
  };
  const worded = words.filter((o) => o.box[2] < w.box[0] && Math.abs(mid(o.box) - mid(w.box)) <= AXIS_ALIGN && /\p{L}{2}/u.test(o.text)).length >= LINE_WORDS;
  for (const at of [(o: IxWord) => o.box[0], (o: IxWord) => o.box[2], (o: IxWord) => (o.box[0] + o.box[2]) / 2]) {
    const col = words.filter((o) => num(o) && Math.abs(at(o) - at(w)) <= AXIS_ALIGN).sort((a, b) => a.box[1] - b.box[1]);
    if (col.length >= 4 && !worded && stepping(col, (o) => o.box[1])) return true;
  }
  const row = words.filter((o) => num(o) && Math.abs(mid(o.box) - mid(w.box)) <= AXIS_ALIGN).sort((a, b) => a.box[0] - b.box[0]);
  return row.length >= 4 && stepping(row, (o) => (o.box[0] + o.box[2]) / 2);
}
const AXIS_ALIGN = 1.5;             // pt
const LINE_WORDS = 3;               // words before a number on its line: a line of a question's, no axis's
const AXIS_EVEN = 0.25;             // of a step: a drawn graph's labels as evenly spaced as this (old Higher Geography 2008
                                    // Paper 2 Q2's 14, 14, 13, 16, 15 pt)

export function marksColumn(ix: IxDoc): MarksColumn {
  return ix.series.layout === "current" ? { kind: "edges", edges: ix.marksEdges() } : { kind: "centres", centres: ix.marksCentres(), tops: ix.marksTops() };
}

/** a word's box on page p lies in the paper's marks column (a mark there, never the question's words) */
export function inMarksColumn(p: number, b: Box, column: MarksColumn): boolean {
  if (column.kind === "edges") { const edge = column.edges[(p % 2) as 0 | 1]; return edge !== undefined && Math.abs(b[2] - edge) <= 2.5; }
  const centre = column.centres.get(p);
  return centre !== undefined && Math.abs((b[0] + b[2]) / 2 - centre) <= 4.5 && b[1] >= (column.tops.get(p) ?? -Infinity);   // (a column
}                                                   // starting under a "Marks" heading part way down: nothing over it a mark, a graph's
                                                    // axis numbers over it, old Higher Biology 2007 Q6)

export interface MarkWord { word: IxWord; page: number; value: number }

export function paperNumbers(ix: IxDoc, regions: readonly Region[], column: MarksColumn, total = false): number[] {
  return paperMarks(ix, regions, column, total).map((m) => m.value);
}

export function paperMarks(ix: IxDoc, regions: readonly Region[], column: MarksColumn, total = false, under?: MarkWord[], given: readonly { page: number; at: [number, number] }[] = []): MarkWord[] {
  const out: MarkWord[] = [], seen = new Set<string>();
  for (const r of regions) {
    const page = ix.page(r.page), [, y0, , y1] = r.rect, foot = total && y1 >= page.bottom - 1;   // (a total at a page's
    const ws = page.words.filter((w) => strip(w.text) && y0 <= mid(w.box) && (foot ? w.box[1] <= y1 + 10 : mid(w.box) <= y1));   // foot:
                                                    // its top in the region, or under a region ending there; never the next
                                                    // question's on its first line, old AH Biology 2010 Q3's "(5)")
    const text = ws.map((w) => w.text).join(" ");
    if (seen.has(text)) continue;
    seen.add(text);
    let inColumn: (b: Box) => boolean;
    if (total) {
      const centre = column.kind === "centres" ? column.centres.get(r.page) : undefined;
      inColumn = (b) => b[0] > page.w * 0.85 || (centre !== undefined && Math.abs((b[0] + b[2]) / 2 - centre) <= 4.5);
    } else inColumn = (b) => inMarksColumn(r.page, b, column)   // (or where a mark is placed by hand: index_overrides.json's "mark")
      || given.some((g) => g.page === r.page && Math.abs(mid(b) - g.at[0]) <= 3 && b[0] - 3 <= g.at[1] && g.at[1] <= b[2] + 3);
    for (const w of ws) {
      const t = strip(w.text), m = (total ? TOTAL : MARKS).exec(t);
      const lined = !total && column.kind === "centres" && page.words.some((o) => o !== w && MARKS.test(strip(o.text)) && inMarksColumn(r.page, o.box, column) && Math.abs(o.box[2] - w.box[2]) <= ALIGNED);   // (right-aligned
                                                    // with a mark of the column: a single digit under two, old Higher Geography 2008 Paper 2 Q6's "8")
      if (!m || !(inColumn(w.box) || lined) || ws.some((o, i) => o.text === "Total" && /^marks?$/i.test(ws[i + 1]?.text ?? "") && Math.abs(mid(o.box) - mid(w.box)) < 4) || tabled(page.model, w) || scaled(page.words, w)) continue;   // (not "Total marks 7")
      // (a spaced step list in the marks column: "2, 3" in old AH Applied Mathematics 2005 B3, its "2," alone to the left)
      const h = w.box[3] - w.box[1];
      const lead = !total ? ws.find((o) => o !== w && Math.abs(mid(o.box) - mid(w.box)) < 2 && 0 <= w.box[0] - o.box[2] && w.box[0] - o.box[2] <= h
        && /^\p{Nd}{1,2},$/u.test(strip(o.text)) && !page.words.some((x) => x !== o && Math.abs(mid(x.box) - mid(o.box)) < 2 && o.box[0] - x.box[2] >= 0 && o.box[0] - x.box[2] < 20)) : undefined;
      if (!lead && grouped(page.words, w)) continue;
      const word: IxWord = lead ? { ...w, text: `${strip(lead.text)}${t}`, box: [Math.min(lead.box[0], w.box[0]), Math.min(lead.box[1], w.box[1]), Math.max(lead.box[2], w.box[2]), Math.max(lead.box[3], w.box[3])], ids: Int32Array.from([...lead.ids, ...w.ids]) } : w;
      const value = total ? Number(m[1]) : word.text.split(",").reduce((s, n) => s + Number(n), 0);
      if (total && underTotal(page, word)) { under?.push({ word, page: r.page, value }); continue; }   // (a section's total, printed
      out.push({ word, page: r.page, value });   //  right under its last question's)
    }
  }
  return out;
}

/** a total alone on its line, printed on the next line under another with nothing between: its section's ("(4)" over
 *  "(20)", old AH Biology 2007-11's Section C units; never a question's on its first line under the last one's, 2008 Q3) */
function underTotal(page: IxPage, w: IxWord): boolean {
  const h = w.box[3] - w.box[1];
  if (page.words.some((o) => o !== w && strip(o.text) && Math.abs(mid(o.box) - mid(w.box)) < h / 2)) return false;
  const over = page.words.filter((o) => TOTAL.test(strip(o.text)) && o.box[3] <= w.box[1] + 1 && w.box[1] - o.box[3] < 1.5 * h
    && Math.abs((o.box[0] + o.box[2]) / 2 - (w.box[0] + w.box[2]) / 2) < 8);
  return over.some((o) => !page.words.some((x) => x !== o && x !== w && strip(x.text) && x.box[2] > Math.min(o.box[0], w.box[0]) - 20
    && o.box[3] - 0.5 < mid(x.box) && mid(x.box) < w.box[1] + 0.5));   // (in the column: "[End of Biotechnology questions" beside)
}

/** the one total a part's last question prints is its part's, not its question's, when it is the part's marks, or more
 *  than the question's own where a question has gone from the part for copyright (old Higher History's "(30)" and old
 *  AH History's "(40)" closing each part, its questions printing none; old Higher Business Management 2013's "(50)",
 *  its Q1 gone): the facts record it (part_totals, with underTotal's), the slots never take it, coverage expects it */
export function partTotal(totals: readonly number[], last: boolean, own: number, part: number, cut: boolean): boolean {
  return last && totals.length === 1 && totals[0] !== own && (totals[0] === part || (cut && totals[0]! > own));
}

export function schemeNumbers(ms: IxDoc, regions: readonly Region[]): number[] {
  const caps = schemeCaps(ms, regions);
  return caps.length ? caps : schemeMarks(ms, regions).map((m) => m.value);
}

/** the caps a "Max mark" column prints under its points' marks, "(Max 4)" under a 1 for each point (Higher Biology
 *  2016), each alone on its line: what the part is worth */
function schemeCaps(ms: IxDoc, regions: readonly Region[]): number[] {
  const cols = ms.maxColumns(), out: number[] = [];
  for (const r of regions) {
    const col = cols[r.page], [, y0, , y1] = r.rect, words = ms.page(r.page).words;
    if (!col) continue;
    for (const w of words) {
      if (!CAP.test(strip(w.text)) || !(y0 <= mid(w.box) && mid(w.box) <= y1)) continue;
      const n = words.find((o) => 0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] < 8 && Math.abs(mid(o.box) - mid(w.box)) < 2 && CAPPED.test(strip(o.text)));
      const alone = n && !words.some((o) => o !== w && o !== n && Math.abs(mid(o.box) - mid(w.box)) < 2 && o.box[0] < n.box[2] + CAP_CLEAR && o.box[2] > w.box[0] - CAP_CLEAR);
      if (n && alone && col[0] <= (w.box[0] + n.box[2]) / 2 && (w.box[0] + n.box[2]) / 2 <= col[1]) out.push(Number(CAPPED.exec(strip(n.text))![1]));
    }
  }
  return out;
}

export function schemeMarks(ms: IxDoc, regions: readonly Region[]): MarkWord[] {
  const cols = ms.maxColumns(), out: MarkWord[] = [];
  for (const r of regions) {
    const col = cols[r.page], [, y0, , y1] = r.rect;
    if (!col) continue;
    for (const w of ms.page(r.page).words) {
      const t = strip(w.text), cx = (w.box[0] + w.box[2]) / 2;
      if (DIGITS.test(t) && col[0] <= cx && cx <= col[1] && y0 <= mid(w.box) && mid(w.box) <= y1 && !grouped(ms.page(r.page).words, w) && !dashed(ms.page(r.page).words, w)
        && !stacked(ms.page(r.page).words, w) && !operand(ms.page(r.page).words, w) && !barred(ms.page(r.page).model, w)
        && !scaled(ms.page(r.page).words, w)) out.push({ word: w, page: r.page, value: Number(t) });   // (a graph's axis under the
                                                    // column: revised AH Physics 2013 Q13's and Q15's 30, old AH Biology 2013 Q4's 3)
    }
  }
  const bold = out.filter((m) => m.word.bold);     // (a column of bold marks: a regular digit in it is a worked response's,
  return bold.length ? bold : out;                 //  "✓1", running across it: N5 Mathematics 2024 MS)
}
