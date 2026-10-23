// A question side's claims in their order (stage2-structure 5.2). Per side: the furniture layer copied into the
// ledger, each item's piece (membership), the slots claimed (SLOT, each its object), what is in no piece claimed
// OUTSIDE; per piece region the structure steps follow (tables, decorations, answer space, text, figures, objects:
// tasks 5.3-5.6).
//   claimSide(ctx, side) -> Side: its document, pages, pieces (a scheme's head region last, as "head"), the ledger,
//   each item's piece, its slot objects
// Object ids are dense per question, the export's o<k>: the paper side's from 1, the scheme's after them.

import type { SourceName } from "../core/course.ts";
import type { PieceSpec } from "../index/spec.ts";
import type { QuestionContext } from "../run/context.ts";
import { Claims, ItemKind, PAGE, Why } from "./claims.ts";
import { membership, type PageMembers } from "./regions.ts";
import { slots, type Slot } from "./slots.ts";

export interface SlotObj extends Slot { id: number }

export interface Side {
  side: "paper" | "ms";
  doc: SourceName;
  pages: number[];
  pieces: PieceSpec[];
  claims: Claims;
  members: Map<number, PageMembers>;
  slots: SlotObj[];
  next: number;                     // the next object id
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
  return { side, doc, pages, pieces, claims, members, slots: objs, next };
}
