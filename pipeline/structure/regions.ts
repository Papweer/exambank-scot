// Region membership (docs/converter/3_structure.md, "Membership"): which of a question side's pieces each item on its
// pages belongs to, one winner per item. A glyph goes by its box's centre, a drawing or picture by its box's (cut to
// the page; one larger than its region goes where its centre is). A centre in one piece's region is that piece's; in
// two (regions printed into each other), the earlier piece's; outside every region but within EDGE of one, the nearest
// region's (ties to the earlier piece), unless it lies in another question's region (the index's regions abut: an item
// just past a question's foot is the next question's, AH Mathematics 2026 P1 Q3's radical bar over its number). Items
// of no piece are left out (the side's claims mark them OUTSIDE).
//   membership(pages, pieces, others) -> Map(page -> {glyph, drawing, picture}: piece index per item, −1 none)

import type { Box } from "../core/geom.ts";
import type { PageModel } from "../pdf/page.ts";

export const EDGE = 1.5;            // pt outside a region an item's centre may lie and still be the nearest region's

export interface PageMembers { glyph: Int16Array; drawing: Int16Array; picture: Int16Array }
export interface PieceRegions { regions: readonly { page: number; rect: Box | readonly number[] }[] }

/** each item's piece by its box's centre (4n boxes; cut to the page's w × h); none for one wholly off the page (old AH
 *  Mathematics 2013 scheme Q16's hairline under its foot, drawn nowhere) */
function members(box: Float64Array, n: number, rects: readonly { piece: number; r: readonly number[] }[], w: number, h: number, others: readonly (readonly number[])[]): Int16Array {
  const out = new Int16Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (box[4 * i]! >= w || box[4 * i + 1]! >= h || box[4 * i + 2]! <= 0 || box[4 * i + 3]! <= 0) continue;
    const cx = (Math.max(0, box[4 * i]!) + Math.min(w, box[4 * i + 2]!)) / 2, cy = (Math.max(0, box[4 * i + 1]!) + Math.min(h, box[4 * i + 3]!)) / 2;
    let best = -1, near = Infinity;
    for (const { piece, r } of rects) {               // (in the question's order: the first at a distance wins ties)
      const dx = Math.max(0, r[0]! - cx, cx - r[2]!), dy = Math.max(0, r[1]! - cy, cy - r[3]!), d = Math.hypot(dx, dy);
      if (d < near) { near = d; best = piece; if (d === 0) break; }
    }
    if (near === 0 || (near <= EDGE && !others.some((r) => r[0]! <= cx && cx <= r[2]! && r[1]! <= cy && cy <= r[3]!))) out[i] = best;
  }
  return out;
}

export function membership(pages: readonly PageModel[], pieces: readonly PieceRegions[], others: PieceRegions["regions"] = []): Map<number, PageMembers> {
  const out = new Map<number, PageMembers>();
  for (const pg of pages) {
    if (out.has(pg.index)) continue;
    const rects = pieces.flatMap((p, piece) => p.regions.filter((r) => r.page === pg.index).map((r) => ({ piece, r: r.rect })));
    const theirs = others.filter((r) => r.page === pg.index).map((r) => r.rect);
    out.set(pg.index, {
      glyph: members(pg.glyphs.box, pg.glyphs.n, rects, pg.w, pg.h, theirs),
      drawing: members(pg.drawings.box, pg.drawings.n, rects, pg.w, pg.h, theirs),
      picture: members(pg.pictures.box, pg.pictures.n, rects, pg.w, pg.h, theirs),
    });
  }
  return out;
}
