// A scheme's printed columns left out (docs/converter/2_index.md, "A scheme's columns"): course.json's series
// "scheme_columns": {"leave_out": [titles]} names them by their printed titles (index/schemegrid.ts titledColumn), and
// every scheme region on a page with one ends at its left rule (a last column) or starts at its right (a first), at the
// rule's centre: every later stage reads a scheme that ends there (its rule stays the scheme's border).
//   leftOut(ms, titles) -> { kept(page) -> {x: [x0, x1], y: [top, bottom]} | null, problems }
//   cutRegions(ms, regions, kept) -> problems: each region in its page's table cut to the kept range; a word crossing a
//     cut, named
// The column runs only down its table, between the grid's first and last borders: a region wholly above or under it
// keeps its width (old Higher Physics 2007 MS Q30's last "(½)", printed over the next page's table, across the rule's
// place). A page that prints no titles (a row run on from the page before) takes the column of the nearest page above that
// prints one, where its grid has the same two rules; a middle column (none known) fails, as does a scheme page with
// regions and no column found, or a title found on no page: a setting is never ignored in silence.

import { schemeGrid, titledColumn, type SchemeGrid } from "./schemegrid.ts";
import { TOUCH } from "../structure/tables.ts";
import type { IxDoc } from "./doc.ts";
import type { Region } from "./questions.ts";

export type Kept = (page: number) => { x: [number, number]; y: [number, number] } | null;

export function leftOut(ms: IxDoc, titles: readonly string[]): { kept: Kept; problems: string[] } {
  const problems: string[] = [], ranges = new Map<number, ReturnType<Kept>>();
  if (!titles.length) return { kept: () => null, problems };
  const grids: SchemeGrid[] = [], found = new Set<string>();
  for (let p = 0; p < ms.pages; p++) grids.push(schemeGrid(ms.doc.page(p), ms.page(p).words));
  const has = (g: SchemeGrid, x: number) => g.columns.some((c) => Math.abs(c - x) <= TOUCH);
  const own = new Map<string, ({ x0: number; x1: number } | null)[]>();
  for (const t of titles) own.set(t, grids.map((g, p) => titledColumn(g, ms.page(p).words, t)));
  for (let p = 0; p < ms.pages; p++) {
    const g = grids[p]!;
    let range: [number, number] = [-Infinity, Infinity], any = false;
    for (const t of titles) {
      let col = own.get(t)![p] ?? null;
      for (let q = p - 1; !col && q >= 0; q--) {      // (the nearest page above printing it, its rules this page's too)
        const above = own.get(t)![q];
        if (above) { if (has(g, above.x0) && has(g, above.x1)) col = above; break; }
      }
      if (!col) continue;
      found.add(t); any = true;
      if (Math.abs(col.x1 - g.right!) <= TOUCH) range = [range[0], Math.min(range[1], col.x0)];
      else if (Math.abs(col.x0 - g.left!) <= TOUCH) range = [Math.max(range[0], col.x1), range[1]];
      else problems.push(`${ms.doc.source} page ${p}: "${t}" is a middle column, which cannot be left out by a region's edge`);
    }
    ranges.set(p, any ? { x: range, y: [g.borders[0] ?? -Infinity, g.borders[g.borders.length - 1] ?? Infinity] } : null);
  }
  for (const t of titles) if (!found.has(t)) problems.push(`${ms.doc.source}: scheme_columns leaves out "${t}", printed on no page`);
  return { kept: (p) => ranges.get(p) ?? null, problems };
}

/** the regions cut to their pages' kept ranges, in place; a scheme region on a page whose column was not found, and a
 *  word crossing a cut, named */
export function cutRegions(ms: IxDoc, regions: Iterable<Region>, kept: Kept, titled: boolean): string[] {
  const problems = new Set<string>();
  for (const r of regions) {
    const k = kept(r.page);
    if (!k) { if (titled) problems.add(`${ms.doc.source} page ${r.page}: a scheme region, but no column left out found`); continue; }
    if (r.rect[3] <= k.y[0] + TOUCH || r.rect[1] >= k.y[1] - TOUCH) continue;   // (wholly over or under the table)
    for (const x of k.x) {
      if (!Number.isFinite(x) || x <= r.rect[0] || x >= r.rect[2]) continue;
      for (const w of ms.page(r.page).words) {
        const cy = (w.box[1] + w.box[3]) / 2;
        if (w.box[0] < x && x < w.box[2] && r.rect[1] <= cy && cy <= r.rect[3]) problems.add(`${ms.doc.source} page ${r.page}: "${w.text}" crosses the left-out column's rule at ${x.toFixed(1)}`);
      }
    }
    r.rect = [Math.max(r.rect[0], k.x[0]), r.rect[1], Math.min(r.rect[2], k.x[1]), r.rect[3]];
  }
  return [...problems];
}
