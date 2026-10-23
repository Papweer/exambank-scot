// Originals (stage2-output 4.3; docs/data_format.md "Originals"): a frame's ink as printed, for a course shown as
// printed ("originals": true, AH Mathematics), drawn by every page but the editor.
//   regionInk(ctx, side, piece, frame, region) -> { box, glyphs, drawings, pictures, paints } | null: what the region
//     printed of the frame's piece (membership, not claims: an original is the ink whatever reading it got), furniture
//     (but in the scheme's header band, whose titles are what it holds) and the slots' glyphs left out (a page fills
//     the slots itself), the white painted over it with it
//   originalFile(ctx, side, ink, page) -> { kind, bytes }: that ink replayed into the SVG writer (render/svg.ts), its box
//     with PAD round it
// The writer (assemble/question.ts) places each region's file in the frame where the page printed it (the region's
// origin and step), then copies of the frame's slots at their printed places, under the converted slots' ids.

import type { Box } from "../core/geom.ts";
import { isSpace } from "../core/chars.ts";
import { Furn } from "../measures/furniture.ts";
import type { QuestionContext } from "../run/context.ts";
import type { Side } from "../structure/region.ts";
import type { RegionIR } from "../assemble/ir.ts";
import { cmykHook } from "./cmyk.ts";
import { figureFile, selectionOf } from "./svg.ts";

const EDGE = 1.5;                   // pt: an item this far outside its region is still the region's (membership's)

export interface RegionInk { box: Box; glyphs: number[]; drawings: number[]; pictures: number[]; paints: number[] }

export function regionInk(ctx: QuestionContext, s: Side, piece: number, region: RegionIR, head = false): RegionInk | null {
  const pg = ctx.page(s.doc, region.page), m = s.members.get(region.page), fu = ctx.measures(s.doc).furniture[region.page];
  if (!m) return null;
  const r = region.rect, slotted = new Set(s.slots.filter((x) => x.page === region.page).flatMap((x) => x.glyphs));
  const box = [Infinity, Infinity, -Infinity, -Infinity], out: RegionInk = { box: box as unknown as Box, glyphs: [], drawings: [], pictures: [], paints: [] };
  const grow = (b: ArrayLike<number>, i: number) => { box[0] = Math.min(box[0]!, b[4 * i]!); box[1] = Math.min(box[1]!, b[4 * i + 1]!); box[2] = Math.max(box[2]!, b[4 * i + 2]!); box[3] = Math.max(box[3]!, b[4 * i + 3]!); };
  const inside = (b: ArrayLike<number>, i: number) => { const cx = (b[4 * i]! + b[4 * i + 2]!) / 2, cy = (b[4 * i + 1]! + b[4 * i + 3]!) / 2; return r[0] - EDGE <= cx && cx <= r[2] + EDGE && r[1] - EDGE <= cy && cy <= r[3] + EDGE; };
  const g = pg.glyphs, ds = pg.drawings, ps = pg.pictures, po = pg.paintOuts;
  const kept = (why: number | undefined) => head || !why;   // (the header band's titles and rules are furniture: what it holds)
  for (let k = 0; k < g.n; k++) if (m.glyph[k] === piece && !isSpace(g.c[k]!) && !slotted.has(k) && kept(fu?.glyph[k] ?? Furn.NONE) && inside(g.box, k)) { out.glyphs.push(k); grow(g.ink, k); }
  for (let d = 0; d < ds.n; d++) if (m.drawing[d] === piece && kept(fu?.drawing[d]) && inside(ds.box, d)) { out.drawings.push(d); grow(ds.box, d); }
  for (let p = 0; p < ps.n; p++) if (m.picture[p] === piece && inside(ps.box, p)) { out.pictures.push(p); grow(ps.box, p); }
  if (!(box[2]! > box[0]!)) return null;
  for (let i = 0; i < po.n; i++) {                    // (white painted over the ink: drawn with it)
    const cx = (po.box[4 * i]! + po.box[4 * i + 2]!) / 2, cy = (po.box[4 * i + 1]! + po.box[4 * i + 3]!) / 2;
    if (box[0]! <= cx && cx <= box[2]! && box[1]! <= cy && cy <= box[3]!) out.paints.push(i);
  }
  return out;
}

const hooks = new WeakMap<object, ReturnType<typeof cmykHook>>();

export function originalFile(ctx: QuestionContext, s: Side, ink: RegionInk, page: number): { kind: "svg" | "png"; bytes: Uint8Array } {
  const doc = ctx.pdf(s.doc), hook = hooks.get(doc) ?? (hooks.set(doc, cmykHook()), hooks.get(doc)!);
  return figureFile(doc, page, selectionOf(ctx.doc(s.doc).raw.pages[page]!, ctx.page(s.doc, page), ink), ink.box, hook);
}
