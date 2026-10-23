// The one marks reader (stage1-index 5.7, G9; from facts.py's paper_numbers and scheme_numbers), for the index's parts,
// the facts and the converter's slots.
//   marksColumn(ix): the current layout's marks edge per page parity, or the old layout's centre per page
//   inMarksColumn(page, box, column): a word in it
//   paperMarks(ix, regions, column, total?) -> the marks (or, total, the old layout's question totals "(9)") in the
//     regions' marks column, each its word and value; a region repeating an earlier one word for word counted once
//   paperNumbers(...) -> their values
//   schemeMarks(ms, regions) -> the "Max mark" column's numbers in a scheme's regions, each its word; schemeNumbers'
//     their values

import { strip } from "../core/chars.ts";
import { midY as mid, type Box } from "../core/geom.ts";
import type { IxDoc, IxWord } from "./doc.ts";
import type { Region } from "./questions.ts";

export type MarksColumn = { kind: "edges"; edges: Partial<Record<0 | 1, number>> } | { kind: "centres"; centres: Map<number, number> };

const MARKS = /^\p{Nd}{1,2}(?:,\p{Nd}{1,2})*$/u, TOTAL = /^\((\p{Nd}{1,2})\)$/u, DIGITS = /^\p{Nd}{1,2}$/u;

/** a number set against another group of digits on its line (a thousands group "11 600", a quarter em apart): part of
 *  a larger number, never a mark (MuPDF read such a number as one word where its space is a no-break one) */
function grouped(words: readonly IxWord[], w: IxWord): boolean {
  const gap = 0.3 * (w.box[3] - w.box[1]);
  return words.some((o) => o !== w && Math.abs(mid(o.box) - mid(w.box)) < 2 && /\p{Nd}/u.test(o.text)
    && ((0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] <= gap && /^\p{Nd}/u.test(o.text)) || (0 <= w.box[0] - o.box[2] && w.box[0] - o.box[2] <= gap && /\p{Nd}$/u.test(o.text))));
}

/** a number stacked over or under another word of its line: a fraction's numerator or denominator ("−8/3" set in
 *  the notes running across a scheme's "Max mark" column) */
const stacked = (words: readonly IxWord[], w: IxWord) => words.some((o) => o !== w && o.row === w.row
  && Math.min(o.box[2], w.box[2]) - Math.max(o.box[0], w.box[0]) > 0.5 * Math.min(o.box[2] - o.box[0], w.box[2] - w.box[0]) && (o.box[3] <= mid(w.box) || o.box[1] >= mid(w.box)));

/** a number with a multiplication or division sign set against it on its line ("2 × 6·02 × 10⁻²³", a denominator
 *  running into a scheme's "Max mark" column: old Higher Chemistry 2013 Q3): a term of a product, never a mark (other
 *  signs stand beside marks: a scheme's "– 1" deductions) */
const operand = (words: readonly IxWord[], w: IxWord) => {
  const gap = 0.5 * (w.box[3] - w.box[1]);
  return words.some((o) => o !== w && Math.abs(mid(o.box) - mid(w.box)) < 2 && ((0 <= o.box[0] - w.box[2] && o.box[0] - w.box[2] <= gap && /^[×÷]/u.test(o.text))
    || (0 <= w.box[0] - o.box[2] && w.box[0] - o.box[2] <= gap && /[×÷]$/u.test(o.text))));
};

export function marksColumn(ix: IxDoc): MarksColumn {
  return ix.series.layout === "current" ? { kind: "edges", edges: ix.marksEdges() } : { kind: "centres", centres: ix.marksCentres() };
}

/** a word's box on page p lies in the paper's marks column (a mark there, never the question's words) */
export function inMarksColumn(p: number, b: Box, column: MarksColumn): boolean {
  if (column.kind === "edges") { const edge = column.edges[(p % 2) as 0 | 1]; return edge !== undefined && Math.abs(b[2] - edge) <= 2.5; }
  const centre = column.centres.get(p);
  return centre !== undefined && Math.abs((b[0] + b[2]) / 2 - centre) <= 4.5;
}

export interface MarkWord { word: IxWord; page: number; value: number }

export function paperNumbers(ix: IxDoc, regions: readonly Region[], column: MarksColumn, total = false): number[] {
  return paperMarks(ix, regions, column, total).map((m) => m.value);
}

export function paperMarks(ix: IxDoc, regions: readonly Region[], column: MarksColumn, total = false): MarkWord[] {
  const out: MarkWord[] = [], seen = new Set<string>();
  for (const r of regions) {
    const page = ix.page(r.page), [, y0, , y1] = r.rect;        // (a total at a page's foot: its top in the region)
    const ws = page.words.filter((w) => strip(w.text) && y0 <= (total ? w.box[1] : mid(w.box)) && (total ? w.box[1] : mid(w.box)) <= y1 + (total ? 10 : 0));
    const text = ws.map((w) => w.text).join(" ");
    if (seen.has(text)) continue;
    seen.add(text);
    let inColumn: (b: Box) => boolean;
    if (total) {
      const centre = column.kind === "centres" ? column.centres.get(r.page) : undefined;
      inColumn = (b) => b[0] > page.w * 0.85 || (centre !== undefined && Math.abs((b[0] + b[2]) / 2 - centre) <= 4.5);
    } else inColumn = (b) => inMarksColumn(r.page, b, column);
    for (const w of ws) {
      const t = strip(w.text), m = (total ? TOTAL : MARKS).exec(t);
      if (!m || !inColumn(w.box) || ws.some((o) => o.text === "Total" && Math.abs(mid(o.box) - mid(w.box)) < 4) || grouped(page.words, w)) continue;   // (not "Total marks 7")
      out.push({ word: w, page: r.page, value: total ? Number(m[1]) : t.split(",").reduce((s, n) => s + Number(n), 0) });
    }
  }
  return out;
}

export function schemeNumbers(ms: IxDoc, regions: readonly Region[]): number[] {
  return schemeMarks(ms, regions).map((m) => m.value);
}

export function schemeMarks(ms: IxDoc, regions: readonly Region[]): MarkWord[] {
  const cols = ms.maxColumns(), out: MarkWord[] = [];
  for (const r of regions) {
    const col = cols[r.page], [, y0, , y1] = r.rect;
    if (!col) continue;
    for (const w of ms.page(r.page).words) {
      const t = strip(w.text), cx = (w.box[0] + w.box[2]) / 2;
      if (DIGITS.test(t) && col[0] <= cx && cx <= col[1] && y0 <= mid(w.box) && mid(w.box) <= y1 && !grouped(ms.page(r.page).words, w)
        && !stacked(ms.page(r.page).words, w) && !operand(ms.page(r.page).words, w)) out.push({ word: w, page: r.page, value: Number(t) });
    }
  }
  return out;
}
