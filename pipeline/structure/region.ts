// A question side's claims in their order (stage2-structure 5.2). Per side: the furniture layer copied into the
// ledger, each item's piece (membership), the slots claimed (SLOT, each its object), what is in no piece claimed
// OUTSIDE; then per piece region (claimRegion) its tables (TABLE, a scheme's frame FRAME; a rule two rows' tables
// draw is the first's and also drawn by the second); the later steps follow (decorations, answer space, text,
// figures, objects: tasks 5.4-5.6).
//   claimSide(ctx, side) -> Side: its document, pages, pieces (a scheme's head region last, as "head"), the ledger,
//   each item's piece, its objects
// A region's items, for the steps that read it whole (a table's rules, the words a grid holds), are those whose
// centre lies in it, or within EDGE of it and in no other piece's region (sections.py's piece_items): a rule on the
// border of two rows is both rows'.
// Object ids are dense per question, the export's o<k>: the paper side's from 1, the scheme's after them.

import type { SourceName } from "../core/course.ts";
import type { PieceSpec } from "../index/spec.ts";
import type { QuestionContext } from "../run/context.ts";
import { Claims, ItemKind, PAGE, Why } from "./claims.ts";
import { membership, type PageMembers } from "./regions.ts";
import { slots, type Slot } from "./slots.ts";
import { grids, type Grid } from "./tables.ts";
import { EDGE } from "./regions.ts";
import type { Box } from "../core/geom.ts";
import type { SpecRegion } from "../index/spec.ts";
import type { PageModel } from "../pdf/page.ts";
import { NOBODY } from "./claims.ts";

export interface SlotObj extends Slot { id: number }
export interface TableObj { id: number; kind: "table"; piece: number; page: number; box: Box; items: number[]; grid: Grid }
export type Obj = TableObj;

export interface Side {
  side: "paper" | "ms";
  doc: SourceName;
  pages: number[];
  pieces: PieceSpec[];
  claims: Claims;
  members: Map<number, PageMembers>;
  slots: SlotObj[];
  objects: Obj[];
  next: number;                     // the next object id
}

/** the region's items by centre: in it, or within EDGE and in no other piece's region on its page */
function ours(pieces: readonly PieceSpec[], piece: number, r: SpecRegion): (b: ArrayLike<number>, w: number, h: number) => boolean {
  const others = pieces.flatMap((p, k) => (k === piece ? [] : p.regions.filter((o) => o.page === r.page).map((o) => o.rect)));
  return (b, w, h) => {
    const cx = (Math.max(0, b[0]!) + Math.min(w, b[2]!)) / 2, cy = (Math.max(0, b[1]!) + Math.min(h, b[3]!)) / 2;
    const inside = (q: ArrayLike<number>, pad: number) => q[0]! - pad <= cx && cx <= q[2]! + pad && q[1]! - pad <= cy && cy <= q[3]! + pad;
    return inside(r.rect, 0) || (inside(r.rect, EDGE) && !others.some((o) => inside(o, 0)));
  };
}

/** one piece region's structure steps, in the claim order (stage2-structure 5.2): its objects */
function claimRegion(s: Side, pg: PageModel, piece: number, r: SpecRegion): Obj[] {
  const out: Obj[] = [], c = s.claims, ds = pg.drawings, g = pg.glyphs, of = ours(s.pieces, piece, r);
  const inDrawing = (d: number) => of(ds.box.subarray(4 * d, 4 * d + 4), pg.w, pg.h) && c.why(ItemKind.DRAWING, r.page, d) !== Why.FURNITURE && c.why(ItemKind.DRAWING, r.page, d) !== Why.OUTSIDE;
  const words: Box[] = [];
  for (let k = 0; k < g.n; k++) {                    // (the text printed there; a scheme's slots too: its number, labels
    const w = c.why(ItemKind.GLYPH, r.page, k);       //  and marks stand in its table's cells, a paper's beside its content)
    if ((w === 0 || (w === Why.SLOT && s.side === "ms")) && g.c[k]!.trim() && of(g.box.subarray(4 * k, 4 * k + 4), pg.w, pg.h)) words.push([g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!]);
  }
  // 4. tables: rules not yet claimed, or another table's (a border two rows share)
  const free = (d: number) => { const w = c.why(ItemKind.DRAWING, r.page, d); return w === 0 || w === Why.TABLE || w === Why.FRAME; };
  for (const grid of grids(pg, r.rect, (d) => inDrawing(d) && free(d), inDrawing, words, s.side === "ms")) {
    const id = s.next++, why = grid.frame ? Why.FRAME : Why.TABLE;
    for (const d of grid.drawings) {                  // (a rule another table owns: drawn by both)
      if (c.owner(ItemKind.DRAWING, r.page, d) === NOBODY) c.claim(ItemKind.DRAWING, r.page, d, id, why);
      else c.alsoDrawn.push({ kind: ItemKind.DRAWING, page: r.page, id: d, by: id });
    }
    out.push({ id, kind: "table", piece, page: r.page, box: [grid.xs[0]!, grid.ys[0]!, grid.xs[grid.xs.length - 1]!, grid.ys[grid.ys.length - 1]!], items: grid.drawings, grid });
  }
  return out;
}

export function claimSide(ctx: QuestionContext, side: "paper" | "ms"): Side {
  const spec = ctx.spec(), pieces = side === "paper" ? [...spec.pieces] : [...spec.msPieces];
  if (side === "ms" && spec.head) pieces.push({ key: "head", regions: [spec.head], labels: [] });
  const doc = pieces[0]?.regions[0]?.doc ?? (side === "paper" ? `${spec.paper}_paper` : `${spec.paper}_ms`);
  const pages = [...new Set(pieces.flatMap((p) => p.regions.map((r) => r.page)))].sort((a, b) => a - b);
  const models = pages.map((p) => ctx.page(doc, p)), claims = new Claims(models, ctx.measures(doc).furniture);
  const members = membership(models, pieces);
  let next = side === "paper" ? 1 : ctx.node("side:paper", () => claimSide(ctx, "paper")).next;
  const objs: SlotObj[] = [];
  for (const s of slots(ctx, side, members, pieces)) {
    const id = next++;
    objs.push({ ...s, id });
    claims.claimAll(ItemKind.GLYPH, s.page, s.glyphs, id, Why.SLOT);
  }
  for (const [page, m] of members) {                  // (what no piece holds: another question's, or nobody's)
    for (const [kind, of] of [[ItemKind.GLYPH, m.glyph], [ItemKind.DRAWING, m.drawing], [ItemKind.PICTURE, m.picture]] as const) {
      for (let i = 0; i < of.length; i++) if (of[i]! < 0 && claims.owner(kind, page, i) === -1) claims.claim(kind, page, i, PAGE, Why.OUTSIDE);
    }
  }
  const side_: Side = { side, doc, pages, pieces, claims, members, slots: objs, objects: [], next };
  pieces.forEach((p, k) => { for (const r of p.regions) side_.objects.push(...claimRegion(side_, ctx.ruled(doc, r.page), k, r)); });
  return side_;
}
