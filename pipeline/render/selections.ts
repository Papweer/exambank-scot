// What each plane replays of a frame (docs/converter/6_checks.md, "How it runs"), from the side's ledger: made by the
// question writer, kept in the work file (`planes`, by the frame's key), and replayed by the comparison.
//   frameSelections(ctx, side, key, regions) -> per region, what each plane replays
// A region's items are those of the frame's piece (membership) with their centre in the region: the text plane its
// text and slots, the lines plane its drawings (underlines among them, as the page draws them) and pictures; and any
// rule of the question's tables, frames and shapes running RUN pt or more down through the region (a scheme's column
// rules pass through every row, but their centre is in one), and the furniture's pieces of a rule a region's rule runs
// on into (a scheme's column rules under its header, repeated page after page), cut to its band as everything is.
// The rules the frame draws as line shapes are its, whoever read them (a rule a patch adds). Furniture, working notes,
// answer space (the page draws it with the part's space) and what lies outside the question are left out, but in the
// scheme's header band, whose titles are what it shows; so are formulas (their glyphs and drawings: the frame's formula
// check replays each itself; in the lines plane they were "printed, not drawn").

import { centreAt, type Box } from "../core/geom.ts";
import type { Printed, RegionIR } from "../assemble/ir.ts";
import { HEAD, planeSelections, type Owned, type RegionPlanes } from "./layers.ts";
import type { QuestionContext } from "../run/context.ts";
import { ItemKind, Why } from "../structure/claims.ts";
import { DrawKind, printsWith } from "../pdf/paths.ts";
import type { FigureObj, ShapeObj, Side } from "../structure/region.ts";
import { coversOver, paintsIn } from "./svg.ts";
import { EDGE } from "../structure/regions.ts";

const TEXT: ReadonlySet<number> = new Set([Why.TEXT, Why.SLOT, Why.RING]);
const NOT: ReadonlySet<number> = new Set([Why.FURNITURE, Why.OUTSIDE, Why.NOTE]);
const NOT_DRAWN: ReadonlySet<number> = new Set([...NOT, Why.ANSWER]);   // (answer space is the page's, drawn with the part's space:
                                    // N5 D&M's sketch boxes beside their lines reach up into the piece, `top` < 0)
const RUN = 2;                      // pt
const RULES: ReadonlySet<number> = new Set([Why.TABLE, Why.FRAME]);
const JOIN = 0.5;                   // pt: a rule's piece ending this close to another's is one rule with it

/** a frame's items per region: its text's glyphs (the text plane), its drawings (underlines with them), pictures, a
 *  figure's drawn glyphs and the white it paints over its ink (the lines plane) */
function owned(ctx: QuestionContext, s: Side, piece: number, head: boolean, regions: readonly RegionIR[], shapes: readonly Printed[]): (r: number) => Owned {
  const drawnAs = new Set(shapes.map((p) => `${p.page}:${p.box.map((v) => Math.round(v * 100)).join(",")}`));   // (answer rules the frame
                                    // draws as its shapes, no space taking them: AH GC 2026 Q3's answer cells, N5 GC 2017 Q2's lines)
  return (r) => {
    const reg = regions[r]!, pg = ctx.page(s.doc, reg.page), m = s.members.get(reg.page), c = s.claims, rect: Box = reg.rect;
    const out: Owned & { drawnGlyphs: number[]; paints: number[]; textDrawings: number[]; textPictures: number[] } = { glyphs: [], drawings: [], pictures: [], drawnGlyphs: [], paints: [], textDrawings: [], textPictures: [] };
    if (!m) return out;
    const figs = s.objects.filter((o): o is FigureObj => o.kind === "figure" && o.piece === piece && o.page === reg.page);
    const shaped = new Set(s.objects.filter((o): o is ShapeObj => o.kind === "shape" && o.piece === piece && o.page === reg.page).map((o) => o.drawing));   // (the
                                    // rules the frame draws as its shapes, whoever read them: a rule a patch adds, the page header's)
    const inside = (b: ArrayLike<number>, i: number) => centreAt(b, i, rect, EDGE);
    // (drawn text is furniture its figure draws; the white it paints over its ink is its too)
    const drawn = new Set(figs.flatMap((f) => f.glyphs)), paints = new Set(figs.flatMap((f) => paintsIn(pg, f)));
    out.paints.push(...[...paints].filter((i) => inside(pg.paintOuts.box, i)));
    const ours = (owner: number) => head || owner === piece;   // (the header band's items, whatever piece holds them: its
                                                               //  rules and titles are the first row's members)
    const withText = new Set<number>();
    for (let k = 0; k < pg.glyphs.n; k++) {
      if (drawn.has(k) && inside(pg.glyphs.box, k)) { out.drawnGlyphs.push(k); continue; }
      if (!ours(m.glyph[k]!) || !inside(pg.glyphs.box, k)) continue;
      const why = c.why(ItemKind.GLYPH, reg.page, k);
      if (why === Why.FORMULA) continue;              // (a formula's: the formula check's, by its own replay)
      if (head || TEXT.has(why)) {
        out.glyphs.push(k);                           // (with what it prints with: the outline or picture it was read from)
        for (const d of printsWith(pg.glyphs, k)) withText.add(d);
        const p = pg.glyphs.pics?.get(k);
        if (p !== undefined && !out.textPictures.includes(p)) out.textPictures.push(p);
      } else if (!NOT.has(why)) out.drawnGlyphs.push(k);   // (a figure's drawn text: in its file)
    }
    out.textDrawings.push(...withText);
    const db = pg.drawings.box, through = (d: number) => db[4 * d]! < rect[2] && db[4 * d + 2]! > rect[0] && Math.min(db[4 * d + 3]!, rect[3]) - Math.max(db[4 * d + 1]!, rect[1]) >= RUN;
    for (let d = 0; d < pg.drawings.n; d++) {
      const why = c.why(ItemKind.DRAWING, reg.page, d);
      if (why === Why.FORMULA) continue;              // (a fraction's bar, a root's sign, a character drawn as a shape: the formula's)
      if (withText.has(d)) continue;
      if (shaped.has(d) && (inside(db, d) || through(d))) { out.drawings.push(d); continue; }
      if (why === Why.RING) { if (ours(m.drawing[d]!) && inside(db, d)) out.textDrawings.push(d); continue; }   // (a circled number's ring: with its digit)
      const shape = () => drawnAs.has(`${reg.page}:${Array.from(db.subarray(4 * d, 4 * d + 4), (v) => Math.round(v * 100)).join(",")}`);
      if (ours(m.drawing[d]!) && inside(db, d)) { if (head || !NOT_DRAWN.has(why) || (why === Why.ANSWER && shape())) out.drawings.push(d); }   // (underlines
                                    // too: the page draws them as graphics)
      else if (RULES.has(why) && c.owner(ItemKind.DRAWING, reg.page, d) >= 0 && through(d)) out.drawings.push(d);
    }
    const kind = pg.drawings.kind, taken = new Set(out.drawings), line = (d: number) => (kind[d] === DrawKind.H ? [(db[4 * d + 1]! + db[4 * d + 3]!) / 2, db[4 * d]!, db[4 * d + 2]!] : [(db[4 * d]! + db[4 * d + 2]!) / 2, db[4 * d + 1]!, db[4 * d + 3]!]);
    for (let grew = true; grew;) {                   // (furniture pieces of a rule the region's rules run on into)
      grew = false;
      for (let d = 0; d < pg.drawings.n; d++) {
        if (taken.has(d) || kind[d] === DrawKind.SHAPE || c.why(ItemKind.DRAWING, reg.page, d) !== Why.FURNITURE || !inside(db, d)) continue;
        const [at, s0, s1] = line(d);
        if ([...taken].some((j) => kind[j] === kind[d] && Math.abs(line(j)[0]! - at!) <= JOIN && (Math.abs(line(j)[1]! - s1!) <= JOIN || Math.abs(line(j)[2]! - s0!) <= JOIN))) { taken.add(d); out.drawings.push(d); grew = true; }
      }
    }
    for (const i of coversOver(pg, out.drawings)) if (!out.paints.includes(i) && inside(pg.paintOuts.box, i)) out.paints.push(i);   // (what hides a rule in print
                                                    // hides it in the print's plane: table rules cut at a cover, tables.ts)
    for (let p = 0; p < pg.pictures.n; p++) if (!out.textPictures.includes(p) && ours(m.picture[p]!) && inside(pg.pictures.box, p) && (head || !NOT.has(c.why(ItemKind.PICTURE, reg.page, p)))) out.pictures.push(p);
    if (r === 0 && !head) out.above = Array.from({ length: pg.drawings.n }, (_, d) => d).filter((d) => {   // (a rule printed just above
      if (kind[d] !== DrawKind.H) return false;                                                            //  the first region, whoever's:
      const cy = (db[4 * d + 1]! + db[4 * d + 3]!) / 2;                                                   //  an old scheme's header rule
      return rect[1] - HEAD <= cy && cy <= rect[1] && db[4 * d]! < rect[2] && db[4 * d + 2]! > rect[0];  //  its first row's top rule is)
    });
    return out;
  };
}

export function frameSelections(ctx: QuestionContext, s: Side, key: string, regions: readonly RegionIR[], shapes: readonly Printed[] = []): RegionPlanes[] {
  const piece = s.pieces.findIndex((p) => p.key === key);
  if (piece < 0) return [];
  const of = owned(ctx, s, piece, key === "head", regions, shapes);
  return regions.map((r, k) => planeSelections(ctx.doc(s.doc).raw.pages[r.page]!, ctx.page(s.doc, r.page), of(k)));
}
