// The scheme grid (docs/converter/5_assembly.md, "Scheme frames"), once per scheme page: its marking table's column
// rules and borders from the page's rule chains, the frame's edges, and the "Max mark" column.
//   schemeGrid(pg, words) -> SchemeGrid
// Borders are horizontal chains drawing BORDER of the uprights' span; columns the uprights (20 pt or longer) reaching
// two borders or more. The Max mark column is the columns' cell holding the "Max mark" title (one per page: it
// replaces the marks-column widths of 50 and 80 pt); none where the page prints no such title.

import { pale } from "../core/colours.ts";
import { DrawKind } from "../pdf/paths.ts";
import type { PageModel } from "../pdf/page.ts";
import { BORDER, MIN_RULE, THIN, TOUCH } from "../structure/tables.ts";

export const COLUMN_MIN = 20.0;      // pt: an upright this long or longer can be a column rule

export interface SchemeGrid {
  page: number;
  columns: number[];                 // x of the column rules, left to right
  borders: number[];                 // y of the borders, top down
  left: number | null; right: number | null;
  marks: { x0: number; x1: number } | null;
}

const grids = new WeakMap<PageModel, SchemeGrid>();

export function schemeGrid(pg: PageModel, words: readonly { text: string; box: readonly number[] }[]): SchemeGrid {
  const have = grids.get(pg);
  if (have) return have;
  const rl = pg.rules(), C = rl.chains, P = rl.pieces, ds = pg.drawings;
  const solid = (c: number) => {                     // (a chain of solid, thin, dark rules)
    for (let i = C.start[c]!; i < C.start[c + 1]!; i++) {
      const d = P.drawing[C.pieces[i]!]!, colour = ds.stroke[d]! >= 0 ? ds.stroke[d]! : ds.fill[d]!;
      const th = ds.kind[d] === DrawKind.H ? ds.box[4 * d + 3]! - ds.box[4 * d + 1]! : ds.box[4 * d + 2]! - ds.box[4 * d]!;
      if (ds.dash[d] || th > THIN || (colour > 0 && pale(colour))) return false;   // (a light or coloured rule none of the grid's, as with tables)
    }
    return true;
  };
  const vs: number[] = [], hs: number[] = [];
  for (let c = 0; c < C.n; c++) {
    if (!solid(c) || C.to[c]! - C.from[c]! < MIN_RULE) continue;
    if (C.axis[c] === 1 && C.to[c]! - C.from[c]! >= COLUMN_MIN) vs.push(c); else if (C.axis[c] === 0) hs.push(c);
  }
  const out: SchemeGrid = { page: pg.index, columns: [], borders: [], left: null, right: null, marks: null };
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
  const isMark = (t: string) => /^marks?$/i.test(t.trim());   // (the title on one line, or "Max" over "Mark")
  const max = words.find((w, i) => /^max\.?$|^maximum$/i.test(w.text.trim()) && (isMark(words[i + 1]?.text ?? "")
    || words.some((m) => isMark(m.text) && m.box[1]! > w.box[1]! && m.box[1]! - w.box[3]! < 6 && m.box[0]! < w.box[2]! && w.box[0]! < m.box[2]!)));
  if (max && out.columns.length >= 2) {
    const cx = (max.box[0]! + max.box[2]!) / 2, c = out.columns.findIndex((x) => x > cx);
    if (c > 0) out.marks = { x0: out.columns[c - 1]!, x1: out.columns[c]! };
  }
  grids.set(pg, out);
  return out;
}
