// A frame's printed planes for the comparison (stage2-output 5.5, 4.4): what the exported frame was converted from,
// by replay (render/layers.ts), from the side's ledger.
//   printedPlanes(ctx, side, key, frame, want) -> { text?, lines? }   (frame: the export's, with its `source`)
// A region's items are those of the frame's piece (membership) with their centre in the region: the text plane its
// text and slots (and underlines, which the page draws with their text), the lines plane its drawings and pictures.
// Furniture, working notes and what lies outside the question are left out, but in the scheme's header band, whose
// titles are what it shows.

import type { Box } from "../core/geom.ts";
import type { FrameIR, RegionIR } from "../assemble/ir.ts";
import { framePlanes, SCALE, type Owned } from "../render/layers.ts";
import type { QuestionContext } from "../run/context.ts";
import { ItemKind, Why } from "../structure/claims.ts";
import type { Side } from "../structure/region.ts";
import type { Plane } from "../look/ink.ts";

export interface ExportFrame { w: number; h: number; x0?: number; source: RegionIR[] }
const TEXT: ReadonlySet<number> = new Set([Why.TEXT, Why.SLOT, Why.CELL, Why.OPTION, Why.RING]);
const NOT: ReadonlySet<number> = new Set([Why.FURNITURE, Why.OUTSIDE, Why.NOTE]);
const PAD = 1.5;                    // pt: an item this far outside its region is still the region's (EDGE)

/** a frame's items per region: its text's glyphs and underlines (the text plane), its drawings, pictures and a
 *  figure's drawn glyphs (the lines plane) */
function owned(ctx: QuestionContext, s: Side, piece: number, head: boolean, regions: readonly RegionIR[]): (r: number) => Owned {
  return (r) => {
    const reg = regions[r]!, pg = ctx.page(s.doc, reg.page), m = s.members.get(reg.page), c = s.claims, rect: Box = reg.rect;
    const out = { glyphs: [] as number[], drawings: [] as number[], pictures: [] as number[], underlines: [] as number[], drawnGlyphs: [] as number[] };
    if (!m) return out;
    const inside = (b: ArrayLike<number>, i: number) => { const cx = (b[4 * i]! + b[4 * i + 2]!) / 2, cy = (b[4 * i + 1]! + b[4 * i + 3]!) / 2; return rect[0] - PAD <= cx && cx <= rect[2] + PAD && rect[1] - PAD <= cy && cy <= rect[3] + PAD; };
    for (let k = 0; k < pg.glyphs.n; k++) {
      if (m.glyph[k] !== piece || !inside(pg.glyphs.box, k)) continue;
      const why = c.why(ItemKind.GLYPH, reg.page, k);
      if (head || TEXT.has(why)) out.glyphs.push(k);
      else if (!NOT.has(why)) out.drawnGlyphs.push(k);   // (a figure's drawn text: in its file)
    }
    for (let d = 0; d < pg.drawings.n; d++) {
      if (m.drawing[d] !== piece || !inside(pg.drawings.box, d)) continue;
      const why = c.why(ItemKind.DRAWING, reg.page, d);
      if (why === Why.UNDERLINE) out.underlines.push(d);
      else if (head || !NOT.has(why)) out.drawings.push(d);
    }
    for (let p = 0; p < pg.pictures.n; p++) if (m.picture[p] === piece && inside(pg.pictures.box, p) && (head || !NOT.has(c.why(ItemKind.PICTURE, reg.page, p)))) out.pictures.push(p);
    return out;
  };
}

export function printedPlanes(ctx: QuestionContext, s: Side, key: string, frame: ExportFrame, want: { text?: boolean; lines?: boolean }): { text?: Plane; lines?: Plane } {
  const piece = s.pieces.findIndex((p) => p.key === key), head = key === "head";
  if (piece < 0) return {};
  const regions = frame.source, ir = { side: s.side, key, regions, w: frame.w, h: frame.h, ...(frame.x0 !== undefined ? { x0: frame.x0 } : {}), objects: [] } as FrameIR;
  const of = owned(ctx, s, piece, head, regions), doc = ctx.pdf(s.doc);
  const pages = (p: number) => ({ raw: ctx.doc(s.doc).raw.pages[p]!, pg: ctx.page(s.doc, p) });
  return framePlanes(doc, pages, ir, of, want, SCALE);
}
