// The scheme grid (docs/converter/2_index.md, "A scheme's columns"; 5_assembly.md, "Scheme frames"), once per scheme
// page: its marking table's column rules and borders from the page's rule chains, the frame's edges, and its columns by
// their printed titles.
//   schemeGrid(pg, words) -> SchemeGrid
//   schemeRules(pg) -> its column rules and borders alone (what the page's rules say, no words: the tables read them)
//   titledColumn(grid, words, title) -> {x0, x1} | null: the cell between two column rules holding a title's words
// Borders are horizontal chains drawing BORDER of the uprights' span; columns the uprights (20 pt or longer) reaching
// two borders or more. The Max mark column is the cell titled "Max mark" ("Max" over "Mark", "Maximum mark"; one per
// page: it replaces the marks-column widths of 50 and 80 pt); none where the page prints no such title.

import { pale } from "../core/colours.ts";
import type { PageModel } from "../pdf/page.ts";
import { compact, vocabulary } from "../core/vocabulary.ts";
import { BORDER, MIN_RULE, TOUCH } from "../pdf/rulelines.ts";

export const COLUMN_MIN = 20.0;      // pt: an upright this long or longer can be a column rule
const TITLE_LINES = 6.0;     // pt: a title's second line starts this near under its first ("Max" over "Mark")
const MAX_MARK = new RegExp(vocabulary().index.maxMark);   // (the Max mark column's titles, compact)

export interface SchemeGrid {
  page: number;
  columns: number[];                 // x of the column rules, left to right
  borders: number[];                 // y of the borders, top down
  left: number | null; right: number | null;
  marks: { x0: number; x1: number } | null;
}

type Rules = Omit<SchemeGrid, "marks">;
const grids = new WeakMap<PageModel, SchemeGrid>(), ruled = new WeakMap<PageModel, Rules>();

export function schemeGrid(pg: PageModel, words: readonly { text: string; box: readonly number[] }[]): SchemeGrid {
  const have = grids.get(pg);
  if (have) return have;
  const out: SchemeGrid = { ...schemeRules(pg), marks: null };
  out.marks = titledColumn(out, words, MAX_MARK);
  grids.set(pg, out);
  return out;
}

export function schemeRules(pg: PageModel): Rules {
  const have = ruled.get(pg);
  if (have) return have;
  const rl = pg.rules(), C = rl.chains, P = rl.pieces, ds = pg.drawings;
  const solid = (c: number) => {                     // (a chain of solid, thin, dark rules)
    for (let i = C.start[c]!; i < C.start[c + 1]!; i++) {
      const d = P.drawing[C.pieces[i]!]!, colour = ds.stroke[d]! >= 0 ? ds.stroke[d]! : ds.fill[d]!;   // (thin already: a rule)
      if (ds.dash[d] || (colour > 0 && pale(colour))) return false;   // (a light or coloured rule none of the grid's, as with tables)
    }
    return true;
  };
  const vs: number[] = [], hs: number[] = [];
  for (let c = 0; c < C.n; c++) {
    if (!solid(c) || C.to[c]! - C.from[c]! < MIN_RULE) continue;
    if (C.axis[c] === 1 && C.to[c]! - C.from[c]! >= COLUMN_MIN) vs.push(c); else if (C.axis[c] === 0) hs.push(c);
  }
  const out: Rules = { page: pg.index, columns: [], borders: [], left: null, right: null };
  if (vs.length >= 2) {
    const x0 = Math.min(...vs.map((c) => C.at[c]!)), x1 = Math.max(...vs.map((c) => C.at[c]!));
    const borders = hs.filter((c) => C.from[c]! <= x0 + TOUCH && C.to[c]! >= x1 - TOUCH ? true : C.drawn[c]! >= BORDER * (x1 - x0)).map((c) => C.at[c]!).sort((a, b) => a - b);
    const merged: number[] = [];
    for (const y of borders) if (!merged.length || y - merged[merged.length - 1]! > TOUCH) merged.push(y);
    out.borders = merged;
    const cols = vs.filter((c) => merged.filter((b) => C.from[c]! - TOUCH <= b && b <= C.to[c]! + TOUCH).length >= 2).map((c) => C.at[c]!).sort((a, b) => a - b);
    for (const x of cols) if (!out.columns.length || x - out.columns[out.columns.length - 1]! > TOUCH) out.columns.push(x);
    if (out.columns.length) { out.left = out.columns[0]!; out.right = out.columns[out.columns.length - 1]!; }
  }
  ruled.set(pg, out);
  return out;
}

type Word = { text: string; box: readonly number[] };

/** the cell between two of the grid's column rules holding a title's words, compact (case, spaces and line breaks
 *  ignored: "Outer" over "Margin" is "outermargin"): a word and the next ones, each beside the one before on its line
 *  (within an em) or under it (within TITLE_LINES, overlapping it across), three at most; the topmost such title (a
 *  column's title heads it; the same words in a note further down do not), null where the page prints none */
export function titledColumn(grid: SchemeGrid, words: readonly Word[], title: string | RegExp): { x0: number; x1: number } | null {
  const cs = grid.columns, is = (t: string) => (typeof title === "string" ? t === compact(title) : title.test(t));
  const h = (w: Word) => w.box[3]! - w.box[1]!, mid = (w: Word) => (w.box[0]! + w.box[2]! ) / 2;
  const next = (cell: readonly Word[], a: Word) => cell.find((w) => w !== a && Math.abs(w.box[1]! - a.box[1]!) < h(a) / 2 && w.box[0]! >= a.box[2]! - 0.5 && w.box[0]! - a.box[2]! <= h(a))
    ?? cell.find((w) => w.box[1]! > a.box[1]! + h(a) / 2 && w.box[1]! - a.box[3]! < TITLE_LINES && w.box[0]! < a.box[2]! && a.box[0]! < w.box[2]!);
  let best: { x0: number; x1: number; top: number } | null = null;
  for (let c = 1; c < cs.length; c++) {
    const x0 = cs[c - 1]!, x1 = cs[c]!, cell = words.filter((w) => x0 < mid(w) && mid(w) < x1).sort((a, b) => a.box[1]! - b.box[1]! || a.box[0]! - b.box[0]!);
    for (const first of cell) {
      if (best && first.box[1]! >= best.top) break;
      let text = compact(first.text), last: Word | undefined = first;
      for (let n = 1; n <= 3 && last && !is(text); n++) { last = n < 3 ? next(cell, last) : undefined; if (last) text += compact(last.text); }
      if (is(text)) { best = { x0, x1, top: first.box[1]! }; break; }
    }
  }
  return best && { x0: best.x0, x1: best.x1 };
}
