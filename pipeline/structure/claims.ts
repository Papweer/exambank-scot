// The claims ledger (docs/converter/3_structure.md, "The ledger"): who owns each item of a question side's pages and
// why. Each structure step claims only what nobody owns, so there is one owner per item by construction; a step that
// tries for an owned item is refused and the conflict recorded (each a bug to fix). The furniture layer is copied in
// first.
//   new Claims(pages, furniture); claim(kind, page, id, owner, why) -> claimed?; owner(); why(); give(kind, page, id,
//   from, to, why?): an item claimed for an object to come handed to it (or the page's, as a total read as marks);
//   claimAll(kind, page, ids, owner, why): each of ids not yet owned
// Owners are the question's object ids (dense, the export's o<k>), or PAGE for furniture and what lies outside the
// question's pieces. A working note ("Space for working and answer") is left to the answer space step (NOTE), not
// copied in as furniture. A glyph claimed claims its ring drawing and the drawing or picture it was read from (an
// outline character, a bitmap's) with it. Items drawn by two objects (a column rule through two rows) are recorded in alsoDrawn, not
// claimed twice.

import { Furn, type FurniturePage } from "../measures/furniture.ts";
import type { PageModel } from "../pdf/page.ts";

export const ItemKind = { GLYPH: 0, DRAWING: 1, PICTURE: 2 } as const;
export type ItemKind = (typeof ItemKind)[keyof typeof ItemKind];
export const Why = {
  FURNITURE: 1, SLOT: 2, OUTSIDE: 3,             // OUTSIDE: no piece of this question's (another question's, or none)
  TABLE: 4, FRAME: 5, FORMULA: 6, UNDERLINE: 7, RING: 8, ANSWER: 9, NOTE: 10,
  TEXT: 11, FIGURE: 12, SHAPE: 14, IMAGE: 15, CELL: 16, OPTION: 17,   // (FORMULA, CELL, OPTION: stage 3's)
} as const;
export type Why = (typeof Why)[keyof typeof Why];
export const NOBODY = -1, PAGE = -2, PENDING = -3;   // PENDING: claimed for an object a later step makes

export interface PageClaims {
  page: number;
  owner: [Int32Array, Int32Array, Int32Array];   // by ItemKind: glyphs, drawings, pictures
  why: [Uint8Array, Uint8Array, Uint8Array];
}
export interface Conflict { kind: ItemKind; page: number; id: number; owner: number; refused: number; why: Why }

export class Claims {
  readonly pages = new Map<number, PageClaims>();
  readonly alsoDrawn: { kind: ItemKind; page: number; id: number; by: number }[] = [];
  readonly conflicts: Conflict[] = [];
  private readonly models = new Map<number, PageModel>();

  constructor(pages: readonly PageModel[], furniture: readonly (FurniturePage | undefined)[]) {
    for (const pg of pages) {
      if (this.pages.has(pg.index)) continue;
      const sizes = [pg.glyphs.n, pg.drawings.n, pg.pictures.n] as const;
      const pc: PageClaims = { page: pg.index, owner: sizes.map((n) => new Int32Array(n).fill(NOBODY)) as PageClaims["owner"],
        why: sizes.map((n) => new Uint8Array(n)) as PageClaims["why"] };
      const fu = furniture[pg.index];
      if (fu) {
        for (let k = 0; k < sizes[0]; k++) if (fu.glyph[k] && fu.glyph[k] !== Furn.WORKING_NOTE) { pc.owner[0][k] = PAGE; pc.why[0][k] = Why.FURNITURE; }
        for (let d = 0; d < sizes[1]; d++) if (fu.drawing[d]) { pc.owner[1][d] = PAGE; pc.why[1][d] = Why.FURNITURE; }
      }
      this.pages.set(pg.index, pc);
      this.models.set(pg.index, pg);
    }
  }

  private at(page: number): PageClaims {
    const pc = this.pages.get(page);
    if (!pc) throw new Error(`claims: page ${page} is not one of this side's`);
    return pc;
  }

  claim(kind: ItemKind, page: number, id: number, owner: number, why: Why): boolean {
    const pc = this.at(page), was = pc.owner[kind][id]!;
    if (was !== NOBODY) {
      if (was !== owner) this.conflicts.push({ kind, page, id, owner: was, refused: owner, why });
      return false;
    }
    pc.owner[kind][id] = owner;
    pc.why[kind][id] = why;
    if (kind === ItemKind.GLYPH) {                      // (its ring, and the outline it was read from, go with it)
      const g = this.models.get(page)!.glyphs;
      for (const [d, w] of [[g.ring[id]!, Why.RING], [g.outline[id]!, why], ...(g.parts?.get(id) ?? []).map((p) => [p, why] as const)] as const)
        if (d >= 0 && pc.owner[1][d] === NOBODY) { pc.owner[1][d] = owner; pc.why[1][d] = w; }   // (all an outline character's drawings)
      const pic = g.pics?.get(id);
      if (pic !== undefined && pc.owner[2][pic] === NOBODY) { pc.owner[2][pic] = owner; pc.why[2][pic] = why; }
    }
    return true;
  }

  claimAll(kind: ItemKind, page: number, ids: ArrayLike<number>, owner: number, why: Why): number {
    let n = 0;
    for (let i = 0; i < ids.length; i++) if (this.claim(kind, page, ids[i]!, owner, why)) n++;
    return n;
  }

  /** an item claimed for an object to come (an underline before its text) given to it; with why, for that reason (a
   *  question's total the page's furniture holds, read as its marks: the marks slot's) */
  give(kind: ItemKind, page: number, id: number, from: number, to: number, why?: Why): void {
    const pc = this.at(page);
    if (pc.owner[kind][id] !== from) return;
    pc.owner[kind][id] = to;
    if (why !== undefined) pc.why[kind][id] = why;
    if (kind === ItemKind.GLYPH) {                      // (its ring and the drawings it was read from go with it, as claimed)
      const g = this.models.get(page)!.glyphs;
      for (const d of [g.ring[id]!, g.outline[id]!, ...(g.parts?.get(id) ?? [])]) if (d >= 0 && pc.owner[1][d] === from) pc.owner[1][d] = to;
      const pic = g.pics?.get(id);
      if (pic !== undefined && pc.owner[2][pic] === from) pc.owner[2][pic] = to;
    }
  }

  owner(kind: ItemKind, page: number, id: number): number {
    return this.at(page).owner[kind][id]!;
  }

  why(kind: ItemKind, page: number, id: number): Why | 0 {
    return this.at(page).why[kind][id]! as Why | 0;
  }
}
