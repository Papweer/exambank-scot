// A question side's claims in their order (stage2-structure 5.2). Per side: the furniture layer copied into the
// ledger, each item's piece (membership), the slots claimed (SLOT, each its object), what is in no piece claimed
// OUTSIDE; then per piece region (claimRegion), in order: its tables (TABLE, a scheme's frame FRAME; a rule two rows'
// tables draw is the first's and also drawn by the second), underlines (UNDERLINE, for the text to come), answer
// space (ANSWER) and working notes (NOTE), its text (TEXT), its figures with their labels (FIGURE, IMAGE), each
// table's cells' objects, and on a scheme its own rules no table draws, as line shapes.
//   claimSide(ctx, side) -> Side: its document, pages, pieces (a scheme's head region last, as "head"), the ledger,
//   each item's piece, its objects
//   styleOf(measures) -> Style; textContext(measures, fonts, dirs, options, mcq): what the text step needs of a document
// A region's items, for the steps that read it whole (a table's rules, the words a grid holds), are those whose
// centre lies in it, or within EDGE of it and in no other piece's region (sections.py's piece_items): a rule on the
// border of two rows is both rows'.
// Object ids are dense per question, the export's o<k>: the paper side's from 1, the scheme's after them.

import { isSpace } from "../core/chars.ts";
import type { SourceName } from "../core/course.ts";
import { boxOf, r2, union, type Box } from "../core/geom.ts";
import { hasChar, metrics } from "../core/site.ts";
import { drawingSubject, glyphSubject, pictureSubject, trace, TRACING } from "../core/trace.ts";
import type { PieceSpec, SpecRegion } from "../index/spec.ts";
import type { DocMeasures } from "../measures/document.ts";
import { Furn } from "../measures/furniture.ts";
import type { PageModel } from "../pdf/page.ts";
import { asLine, DrawKind, Item } from "../pdf/paths.ts";
import type { QuestionContext } from "../run/context.ts";
import { Crossings } from "../text/chunks.ts";
import { runs, type AnswerRun } from "./answers.ts";
import { Claims, ItemKind, NOBODY, PAGE, PENDING, Why } from "./claims.ts";
import { segments, underlines } from "./decorations.ts";
import { figures, PAD, type FigItem, type FigText } from "./figures.ts";
import { EDGE, membership, type PageMembers } from "./regions.ts";
import { docKern, type Run, type RunCtx } from "./runs.ts";
import { buildSections, lineRecords, workingApart, type Section, type Style, type TextCtx } from "./sections.ts";
import { mergePieces, sharedGroups } from "./shared.ts";
import { slots, type Slot } from "./slots.ts";
import { grids, PAST, type Grid } from "./tables.ts";
import { readFormulas, type FormulaRead, type ReadInput } from "../maths/formulas.ts";
import { settle } from "../maths/run.ts";
import { documentStyle } from "../maths/styles.ts";
import type { Style as MathsStyle } from "../maths/mathjax.ts";
import type { Family } from "../pdf/faces.ts";
import { NUMBER, print } from "../maths/latex.ts";
import type { Expect } from "../maths/tree.ts";

export interface SlotObj extends Slot { id: number }
export interface TableObj { id: number; kind: "table"; piece: number; page: number; box: Box; items: number[]; grid: Grid; children: number[][] }   // children: per cell, its objects' ids
export interface SpaceObj { id: number; kind: "space"; piece: number; page: number; box: Box; items: number[]; run: AnswerRun }
export interface NoteObj { id: number; kind: "note"; piece: number; page: number; box: Box; glyphs: number[] }
export interface TextObj { id: number; kind: "text"; piece: number; page: number; box: Box; glyphs: number[]; section: Section; formulas: number[] }   // formulas: the side's
export interface FigureObj { id: number; kind: "figure"; piece: number; page: number; box: Box; cluster: Box; drawings: number[]; pictures: number[]; glyphs: number[]; labels: number[]; far: number[]; long: number[] }
export interface FrameObj { id: number; kind: "frame"; piece: number; page: number; box: Box; items: number[] }   // a scheme's own rules
export interface ShapeObj { id: number; kind: "shape"; piece: number; page: number; box: Box; drawing: number; width: number; colour: number; dash: boolean; cap?: "butt" | "round" }
export type Obj = TableObj | SpaceObj | NoteObj | TextObj | FigureObj | FrameObj | ShapeObj;
/** a formula read in one of the side's regions (maths/formulas.ts), its glyphs and drawings claimed for the text that
 *  will hold it */
export interface SideFormula extends FormulaRead {
  id: number; piece: number; region: number; page: number;
  tex: string; expect: Expect[];    // its LaTeX and what MathJax must set for it (maths/latex.ts)
  run: Run;                         // its run in its text (the export adds its settings)
}

export interface Side {
  side: "paper" | "ms";
  doc: SourceName;
  pages: number[];
  pieces: PieceSpec[];
  same: Map<string, string>;        // a merged part's key -> the key of the piece holding it (structure/shared.ts)
  claims: Claims;
  members: Map<number, PageMembers>;
  slots: SlotObj[];
  objects: Obj[];
  regionOf: Map<number, number>;    // object id -> the index of its region in its piece
  underlines: Map<number, Map<number, number[]>>;   // per page: an underline rule -> the glyphs it underlines (claimed
                                                    // PENDING for the text that holds them)
  notes: Map<number, Set<number>>;  // per page: the working notes' glyphs ("Space for working and answer")
  right: Partial<Record<0 | 1, number>>;   // the text column's edge per page parity (the text profile's)
  drawnText: Map<number, Set<number>>;      // per page: glyphs in a face the site has nothing like (furniture's
                                            // drawn text): a paper's figure draws them
  ruled: boolean;                   // the course's papers rule their answer space
  formulas: SideFormula[];          // its formulas, in reading order (stage 3)
  next: number;                     // the next object id
}

/** the region's items by centre: in it, or within EDGE and in no other piece's region on its page */
function ours(pieces: readonly PieceSpec[], piece: number, r: SpecRegion): (b: ArrayLike<number>, w: number, h: number) => boolean {
  const others = pieces.flatMap((p, k) => (k === piece ? [] : p.regions.filter((o) => o.page === r.page).map((o) => o.rect)));
  return (b, w, h) => {
    if (b[0]! >= w || b[1]! >= h || b[2]! <= 0 || b[3]! <= 0) return false;   // (wholly off the page: nobody's)
    const cx = (Math.max(0, b[0]!) + Math.min(w, b[2]!)) / 2, cy = (Math.max(0, b[1]!) + Math.min(h, b[3]!)) / 2;
    const inside = (q: ArrayLike<number>, pad: number) => q[0]! - pad <= cx && cx <= q[2]! + pad && q[1]! - pad <= cy && cy <= q[3]! + pad;
    return inside(r.rect, 0) || (inside(r.rect, EDGE) && !others.some((o) => inside(o, 0)));
  };
}

/** one piece region's structure steps, in the claim order (stage2-structure 5.2): its objects */
function claimRegion(s: Side, pg: PageModel, piece: number, rno: number, r: SpecRegion, text: Omit<TextCtx, "cells" | "right" | "drawings" | "run"> & { run: Omit<RunCtx, "rules"> }, maths: (MathsCtx & { style: MathsStyle }) | null): Obj[] {
  const out: Obj[] = [], c = s.claims, ds = pg.drawings, g = pg.glyphs, of = ours(s.pieces, piece, r);
  const inDrawing = (d: number) => of(ds.box.subarray(4 * d, 4 * d + 4), pg.w, pg.h) && c.why(ItemKind.DRAWING, r.page, d) !== Why.FURNITURE && c.why(ItemKind.DRAWING, r.page, d) !== Why.OUTSIDE;
  const words: Box[] = [];
  for (let k = 0; k < g.n; k++) {                    // (the text printed there; a scheme's slots too: its number, labels
    const w = c.why(ItemKind.GLYPH, r.page, k);       //  and marks stand in its table's cells, a paper's beside its content)
    if ((w === 0 || (w === Why.SLOT && s.side === "ms")) && g.c[k]!.trim() && of(g.box.subarray(4 * k, 4 * k + 4), pg.w, pg.h)) words.push([g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!]);
  }
  // 4. tables: rules not yet claimed, or another table's (a border two rows share); on a scheme's side an upright
  //    running through the region from another's, down half its height or more (a column's rule down the page, its
  //    middle another part's; not a graph's axis reaching over the border) too
  const free = (d: number) => { const w = c.why(ItemKind.DRAWING, r.page, d); return w === 0 || w === Why.TABLE || w === Why.FRAME; };
  const through = (d: number) => s.side === "ms" && ds.kind[d] === DrawKind.V && c.why(ItemKind.DRAWING, r.page, d) !== Why.FURNITURE && c.why(ItemKind.DRAWING, r.page, d) !== Why.OUTSIDE
    && r.rect[0] <= ds.box[4 * d]! && ds.box[4 * d + 2]! <= r.rect[2] && Math.min(ds.box[4 * d + 3]!, r.rect[3]) - Math.max(ds.box[4 * d + 1]!, r.rect[1]) >= Math.max(PAST, THROUGH * (r.rect[3] - r.rect[1]));
  const found = grids(pg, r.rect, (d) => (inDrawing(d) || through(d)) && free(d), inDrawing, words, s.side === "ms");
  for (const grid of found) {
    const id = s.next++, why = grid.frame ? Why.FRAME : Why.TABLE;
    if (TRACING) trace(grid.frame ? "tables.frame" : "tables.grid", grid.drawings.map((d) => drawingSubject(pg, d)), { rows: grid.ys.length - 1, cols: grid.xs.length - 1 });
    for (const d of grid.drawings) {                  // (a rule another table owns: drawn by both)
      if (c.owner(ItemKind.DRAWING, r.page, d) === NOBODY) c.claim(ItemKind.DRAWING, r.page, d, id, why);
      else c.alsoDrawn.push({ kind: ItemKind.DRAWING, page: r.page, id: d, by: id });
    }
    out.push({ id, kind: "table", piece, page: r.page, box: [grid.xs[0]!, grid.ys[0]!, grid.xs[grid.xs.length - 1]!, grid.ys[grid.ys.length - 1]!], items: grid.drawings, grid, children: grid.cells.map(() => []) });
  }
  const frameRules = (found.frame ?? []).filter((d) => c.owner(ItemKind.DRAWING, r.page, d) === NOBODY || c.why(ItemKind.DRAWING, r.page, d) === Why.FRAME);
  if (frameRules.length) {                            // (a scheme's own rules no table holds, and their junctions; one another
    const id = s.next++;                              //  part's frame holds, drawn by both: each draws its own length)
    c.claimAll(ItemKind.DRAWING, r.page, frameRules.filter((d) => c.owner(ItemKind.DRAWING, r.page, d) === NOBODY), id, Why.FRAME);
    for (const d of frameRules) if (c.owner(ItemKind.DRAWING, r.page, d) !== id) c.alsoDrawn.push({ kind: ItemKind.DRAWING, page: r.page, id: d, by: id });
    out.push({ id, kind: "frame", piece, page: r.page, box: [...r.rect] as unknown as Box, items: frameRules });
  }
  // 5. formulas (stage3-formulas.md; a course of none, "formulas": false, reads none): their glyphs and drawings
  //    claimed for the text that will hold each
  const regionGlyphs: number[] = [], regionDrawings: number[] = [];
  for (let k = 0; k < g.n; k++) if (of(g.box.subarray(4 * k, 4 * k + 4), pg.w, pg.h)) regionGlyphs.push(k);
  for (let d = 0; d < ds.n; d++) if (inDrawing(d)) regionDrawings.push(d);
  const unclaimed = (kind: ItemKind, ids: number[]) => ids.filter((i) => c.owner(kind, r.page, i) === NOBODY);
  if (maths) {
    const { style: _, ...reading } = maths;
    const read = readFormulas({ pg, glyphs: unclaimed(ItemKind.GLYPH, regionGlyphs), drawings: unclaimed(ItemKind.DRAWING, regionDrawings), ...reading });
    for (const f of read.formulas) {
      if (TRACING) trace("formulas.formula", f.glyphs.filter((h) => h.k >= 0).map((h) => glyphSubject(pg, h.k)), { size: f.size });
      const id = s.formulas.length, { tex, expect } = print(f.tree, f.baseline, { size: f.size });
      const run: Run = { tex, _f: id, _ph: { w: r2(f.a1 - f.a0), h: r2(f.baseline - f.box[1]), d: r2(f.box[3] - f.baseline) },
        ...(Math.abs(f.size - text.style.size) > SIZE_TOL ? { size: r2(f.size) } : {}) };
      if (s.side === "ms") run.eq = 1;                // (the scheme's document's style: the question's maths_styles[1])
      settle({ tex, size: f.size, glyphs: f.glyphs, expect, run }, pg, maths.style);   // (its own settings, while MathJax runs)
      s.formulas.push({ ...f, id, piece, region: rno, page: r.page, tex, expect, run });
      c.claimAll(ItemKind.GLYPH, r.page, f.glyphs.filter((h) => h.k >= 0).map((h) => h.k), PENDING, Why.FORMULA);
      c.claimAll(ItemKind.DRAWING, r.page, f.drawings, PENDING, Why.FORMULA);
      const inner: number[] = [];                     // (the spaces inside it are its own, its typed spaces: no text's
      for (const k of regionGlyphs) {                 //  besides: Higher Physics 2016 Q12's "× 10⁻¹⁹ J")
        const cx = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, cy = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2;
        if (isSpace(g.c[k]!) && f.a0 < cx && cx < f.a1 && f.box[1] <= cy && cy <= f.box[3] && c.owner(ItemKind.GLYPH, r.page, k) === NOBODY) inner.push(k);
      }
      c.claimAll(ItemKind.GLYPH, r.page, inner, PENDING, Why.FORMULA);
    }
  }
  // 6. decorations: underlines among the rules nobody has (rings went with their glyphs)
  const content = unclaimed(ItemKind.GLYPH, regionGlyphs);
  const under = underlines(pg, content, unclaimed(ItemKind.DRAWING, regionDrawings), regionDrawings);
  if (TRACING) for (const [d, gs] of under) trace("decorations.underline", [drawingSubject(pg, d), ...gs.map((k) => glyphSubject(pg, k))]);
  for (const d of under.keys()) c.claim(ItemKind.DRAWING, r.page, d, PENDING, Why.UNDERLINE);
  if (under.size) {
    const m = s.underlines.get(r.page) ?? s.underlines.set(r.page, new Map()).get(r.page)!;
    for (const [d, gs] of under) m.set(d, gs);
  }
  // 7. answer space (ruled courses): runs of answer lines and empty boxes; working notes, wherever printed
  for (const run of runs(pg, s.ruled, [...r.rect] as [number, number, number, number], unclaimed(ItemKind.GLYPH, regionGlyphs), regionDrawings, new Set(regionDrawings.filter((d) => c.owner(ItemKind.DRAWING, r.page, d) !== NOBODY)))) {
    const id = s.next++;
    if (TRACING) trace(`answers.${run.k}`, [...run.d].map((d) => drawingSubject(pg, d)), { top: run.top, bottom: run.bottom });
    c.claimAll(ItemKind.DRAWING, r.page, [...run.d], id, Why.ANSWER);
    out.push({ id, kind: "space", piece, page: r.page, box: [run.x0, run.top, run.x1, run.bottom], items: [...run.d], run });
  }
  const notes = regionGlyphs.filter((k) => s.notes.get(r.page)?.has(k) && c.owner(ItemKind.GLYPH, r.page, k) === NOBODY).sort((a, b) => g.y[a]! - g.y[b]! || g.x[a]! - g.x[b]!);
  for (let i = 0; i < notes.length;) {               // (a note a row: its glyphs on one baseline)
    let j = i + 1;
    while (j < notes.length && Math.abs(g.y[notes[j]!]! - g.y[notes[i]!]!) < 2) j++;
    const row = notes.slice(i, j).filter((k) => g.c[k]!.trim()), id = s.next++;
    i = j;
    if (!row.length) continue;
    c.claimAll(ItemKind.GLYPH, r.page, row, id, Why.NOTE);
    out.push({ id, kind: "note", piece, page: r.page, box: boxOf(g.box, row), glyphs: row });
  }
  // 8. text: the lines of the glyphs nobody has, each line's right edge known (its cell's, or the column's); a paper's working
  //    note printed as a text's last paragraph a text of its own
  const mask = new Uint8Array(g.n);
  for (const k of regionGlyphs) if (c.owner(ItemKind.GLYPH, r.page, k) === NOBODY) mask[k] = 1;
  const drawn = (d: number): Box => [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
  const cells = out.flatMap((o) => (o.kind === "table" ? o.grid.cells.map((cl) => [o.grid.xs[cl.c]!, o.grid.ys[cl.r]!, o.grid.xs[cl.c + cl.cs]!, o.grid.ys[cl.r + cl.rs]!] as Box) : []));
  const rules = [...(s.underlines.get(r.page)?.keys() ?? [])].filter((d) => regionDrawings.includes(d)).map(drawn);
  const outlines = new Set<number>();                // (the drawings glyphs were read from: a formula's root, a drawn sign)
  for (let k = 0; k < g.n; k++) if (g.outline[k]! >= 0) outlines.add(g.outline[k]!);
  for (const ds of g.parts?.values() ?? []) for (const d of ds) outlines.add(d);
  const formulas = s.formulas.filter((f) => f.page === r.page && f.piece === piece && f.region === rno)
    .map((f) => ({ a0: f.a0, a1: f.a1, size: f.size, y: f.baseline, box: f.box, line: f.line, id: f.id, run: f.run }));
  const ctx: TextCtx = { ...text, run: { ...text.run, rules }, formulas, cells, right: s.right[(r.page % 2) as 0 | 1] ?? null, drawings: regionDrawings.map(drawn),
    vrules: regionDrawings.filter((d) => ds.kind[d] === DrawKind.V).map(drawn), strokes: strokes(pg, regionDrawings, outlines), crossings: crossings(pg, regionDrawings, rules, outlines) };
  const built = buildSections(pg, lineRecords(pg, mask, ctx), ctx);
  for (const sec of s.side === "paper" ? workingApart(built, ctx.style) : built) {
    const id = s.next++, glyphs = sec.lines.flatMap((l) => l.glyphs);
    c.claimAll(ItemKind.GLYPH, r.page, glyphs, id, Why.TEXT);
    const own = new Set(glyphs);
    for (const [d, gs] of s.underlines.get(r.page) ?? []) if (gs.some((k) => own.has(k))) c.give(ItemKind.DRAWING, r.page, d, PENDING, id);
    const fs = [...new Set(sec.paras.flatMap((p) => p.runs.filter((q) => q._f !== undefined).map((q) => q._f!)))];
    for (const f of fs.map((i) => s.formulas[i]!)) {  // (its formulas' glyphs and drawings, claimed for it at step 5)
      for (const h of f.glyphs) if (h.k >= 0) c.give(ItemKind.GLYPH, r.page, h.k, PENDING, id);
      for (const d of f.drawings) c.give(ItemKind.DRAWING, r.page, d, PENDING, id);
    }
    let box: Box = boxOf(g.box, glyphs.filter((k) => g.c[k]!.trim()));   // (its glyphs' page box: a turned text's too, its formulas')
    for (const f of fs.map((i) => s.formulas[i]!)) box = glyphs.some((k) => g.c[k]!.trim()) ? union(box, f.box) : f.box;
    out.push({ id, kind: "text", piece, page: r.page, box, glyphs, section: sec, formulas: fs });
  }
  // 9. figures: the drawings, pictures and drawn text nobody has, clustered, with their labels
  const items: FigItem[] = [], pics = pg.pictures;
  for (const d of unclaimed(ItemKind.DRAWING, regionDrawings)) {
    const half = ds.stroke[d]! >= 0 ? Math.max(0, ds.width[d]! / 2 - PAD) : 0, b = drawn(d);
    items.push({ kind: "drawing", id: d, box: half ? [b[0] - half, b[1] - half, b[2] + half, b[3] + half] : b });
  }
  const read = new Set(g.pics?.values() ?? []);      // (pictures characters were read from: a formula printed as a bitmap)
  for (let i = 0; i < pics.n; i++) {                 // (a scheme's picture printed across two rows: each row's part of it)
    const b: Box = [pics.box[4 * i]!, pics.box[4 * i + 1]!, pics.box[4 * i + 2]!, pics.box[4 * i + 3]!];
    if (c.why(ItemKind.PICTURE, r.page, i) === Why.FURNITURE || read.has(i)) continue;
    if (s.side === "ms" && b[2] > r.rect[0] && b[0] < r.rect[2] && (b[1] < r.rect[1] || b[3] > r.rect[3])) {
      const top = Math.max(b[1], r.rect[1]), foot = Math.min(b[3], r.rect[3]);
      if (foot - top > ROW_PICTURE) items.push({ kind: "picture", id: i, box: [b[0], top, b[2], foot] });
    } else if (of(b, pg.w, pg.h) && c.why(ItemKind.PICTURE, r.page, i) !== Why.OUTSIDE) items.push({ kind: "picture", id: i, box: b });
  }
  if (s.side === "paper") for (const k of regionGlyphs) if (s.drawnText.get(r.page)?.has(k)) items.push({ kind: "glyph", id: k, box: [g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!] });
  const texts = out.filter((o): o is TextObj => o.kind === "text");
  const descent = -metrics("Regular").descent / metrics("Regular").upem;   // (a text's box as the layout sets it: its top
  const figTexts: FigText[] = texts.map((t) => ({ id: t.id, lines: t.section.lines.length,   //  its first line's, its foot the last's descent)
    box: t.section.rot !== undefined ? t.box : [t.section.x, t.section.y, Math.max(...t.section.lines.map((l) => l.x1)), t.section.lines[t.section.lines.length - 1]!.base + descent * text.style.size] as Box, width: Math.max(...t.section.lines.map((l) => l.x1 - l.x0)), x: t.section.x,
    words: t.section.paras.map((p) => p.runs.map((q) => q.s ?? " ").join("")).join(" ").split(/\s+/).filter(Boolean), rot: t.section.rot !== undefined }));
  const cellOf = (b: Box) => { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; return cells.findIndex((q) => q[0] <= cx && cx <= q[2] && q[1] <= cy && cy <= q[3]); };
  for (const f of figures(items, figTexts, (box, t) => cellOf(box) === cellOf(t.box))) {   // (a figure in a cell: its labels in it)
    const id = s.next++;
    if (TRACING) {
      const subject = (m: FigItem) => (m.kind === "drawing" ? drawingSubject(pg, m.id) : m.kind === "picture" ? pictureSubject(pg, m.id) : glyphSubject(pg, m.id));
      trace("figures.figure", f.members.map(subject), { labels: f.labels.length });
      for (const l of f.labels) { const t = texts.find((x) => x.id === l); if (t) trace("figures.label", [...t.glyphs.slice(0, 1).map((k) => glyphSubject(pg, k)), subject(f.members[0]!)], { far: f.far.includes(l) ? 1 : 0 }); }
    }
    for (const m of f.members) {
      if (m.kind === "glyph") continue;               // (drawn text stays the furniture it is; its figure draws it)
      const kind = m.kind === "drawing" ? ItemKind.DRAWING : ItemKind.PICTURE;
      if (c.owner(kind, r.page, m.id) === NOBODY) c.claim(kind, r.page, m.id, id, m.kind === "drawing" ? Why.FIGURE : Why.IMAGE);
      else c.alsoDrawn.push({ kind, page: r.page, id: m.id, by: id });
    }
    out.push({ id, kind: "figure", piece, page: r.page, box: f.gbox, cluster: f.box, drawings: f.members.filter((m) => m.kind === "drawing").map((m) => m.id),
      pictures: f.members.filter((m) => m.kind === "picture").map((m) => m.id), glyphs: f.members.filter((m) => m.kind === "glyph").map((m) => m.id), labels: f.labels, far: f.far, long: f.long });
  }
  // 10. objects: each table's cells take the objects inside them (figures with their labels, inside to FIG_OUT; texts
  //     but one run on across a side of its cell with no rule by it, CELL_PAST;
  //     slots; tables set in a cell, inside it to FIG_OUT)
  const labelled = new Set(out.flatMap((o) => (o.kind === "figure" ? o.labels : [])));
  const placed = [...out.filter((o) => o.kind !== "frame" && !labelled.has(o.id)), ...s.slots.filter((sl) => sl.page === r.page && of(sl.box, pg.w, pg.h)).map((sl) => ({ ...sl, kind: "slot" as const }))];
  const tables = out.filter((o): o is TableObj => o.kind === "table").sort((a, b) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]));
  const inCell = new Set<number>();
  /** a text printed across its cell's side where no rule stands by its lines (a scheme's code line run on across the
   *  columns of a cell spanning them below their rules): the frame's, not the cell's */
  const across = (t: TableObj, cl: Grid["cells"][number], o: TextObj): boolean => {
    for (const [edge, past] of [[t.grid.xs[cl.c + cl.cs]!, o.box[2] - (t.grid.xs[cl.c + cl.cs]! + CELL_PAST)], [t.grid.xs[cl.c]!, t.grid.xs[cl.c]! - CELL_PAST - o.box[0]]] as const) {
      if (past <= 0) continue;
      const ruled = o.section.lines.some((l) => { for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.V && Math.abs(ds.box[4 * d]! - edge) <= 1.5 && ds.box[4 * d + 1]! < l.bottom - 1 && ds.box[4 * d + 3]! > l.top + 1) return true; return false; });
      if (!ruled) return true;
    }
    return false;
  };
  for (const o of placed) {
    const b = o.kind === "figure" ? o.cluster : o.box, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    for (const t of tables) {                         // (the smallest table holding it: a table in a cell is the cell's)
      if (t === o) continue;
      const k = t.grid.cells.findIndex((cl) => t.grid.xs[cl.c]! - 0.5 <= cx && cx <= t.grid.xs[cl.c + cl.cs]! + 0.5 && t.grid.ys[cl.r]! - 0.5 <= cy && cy <= t.grid.ys[cl.r + cl.rs]! + 0.5);
      if (k < 0 || (o.kind === "table" && (o.box[2] - o.box[0]) * (o.box[3] - o.box[1]) >= (t.box[2] - t.box[0]) * (t.box[3] - t.box[1]))) continue;
      const cl = t.grid.cells[k]!, ob = o.box;        // (a figure or table printed across its cell's rules is the frame's:
                                                      //  its box with its labels, as the structure check measures it)
      const first = o.kind === "text" || o.kind === "slot" ? glyphSubject(pg, o.glyphs[0]!) : o.kind === "figure" ? (o.drawings.length ? drawingSubject(pg, o.drawings[0]!) : pictureSubject(pg, o.pictures[0] ?? 0)) : `${pg.doc}/${pg.index}/o${o.id}`;
      if ((o.kind === "figure" || o.kind === "table") && (ob[0] < t.grid.xs[cl.c]! - FIG_OUT[0] || ob[2] > t.grid.xs[cl.c + cl.cs]! + FIG_OUT[0] || ob[1] < t.grid.ys[cl.r]! - FIG_OUT[1] || ob[3] > t.grid.ys[cl.r + cl.rs]! + FIG_OUT[1])) { if (TRACING) trace(`objects.${o.kind}-past-cell`, [first]); continue; }
      if (o.kind === "text" && across(t, cl, o)) { if (TRACING) trace("objects.text-past-cell", [first]); continue; }
      if (TRACING) trace("objects.cell", [first], { r: cl.r, c: cl.c });
      t.children[k]!.push(o.id);
      inCell.add(o.id);
      break;
    }
  }
  // 11. a scheme's own rules no table draws as line shapes, cut to the region
  if (s.side === "ms") {
    const tabled = new Set(out.flatMap((o) => (o.kind === "table" ? o.items : [])));
    for (const f of out.filter((o): o is FrameObj => o.kind === "frame")) for (const d of f.items) {
      if (tabled.has(d) || (ds.kind[d] !== DrawKind.H && ds.kind[d] !== DrawKind.V)) continue;
      const b = drawn(d), h = ds.kind[d] === DrawKind.H;
      const cut: Box = h ? [Math.max(b[0], r.rect[0]), b[1], Math.min(b[2], r.rect[2]), b[3]] : [b[0], Math.max(b[1], r.rect[1]), b[2], Math.min(b[3], r.rect[3])];
      if ((h ? cut[2] - cut[0] : cut[3] - cut[1]) <= 0) continue;
      out.push({ id: s.next++, kind: "shape", piece, page: r.page, box: cut, drawing: d, ...asLine(ds, d) });
    }
  }
  return out;
}

export const SIZE_TOL = 0.05;       // pt: a formula's size this close to the text's is the text's (assemble.py's)
export const CELL_PAST = 2;         // pt a text may reach past its cell's side and still be the cell's
export const THROUGH = 0.5;         // a scheme's upright down this share of a region it does not centre in is its column rule too
export const FIG_OUT = [2, 3] as const;   // pt a figure's or table's box may reach past its cell's sides (across, down) and still be its
export const ROW_PICTURE = 3.0;     // pt: a picture across a scheme row's edge reaching less into it is the next row's

/** the region's drawn lines that cut a line of text where they cross it (chunks): every drawing's segments but a glyph's
 *  outline (a formula's root, a drawn sign) and an underline */
function crossings(pg: PageModel, drawings: readonly number[], rules: readonly Box[], outlines: ReadonlySet<number>): Crossings {
  const ds = pg.drawings, under = new Set(rules.map((r) => r.join(",")));
  return new Crossings(drawings.filter((d) => !outlines.has(d) && !under.has([ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!].join(","))).flatMap((d) => segments(pg, d)));
}

/** the slanted strokes that cut a line of text (chunks): a structural formula's bonds, as their boxes; not a root
 *  sign drawn in text (its stroke rises to its bar, the short stroke falling to its foot) (sections.py's _strokes) */
function strokes(pg: PageModel, drawings: readonly number[], outlines: ReadonlySet<number>): Box[] {
  const ds = pg.drawings, it = ds.items;
  const diagonal = (d: number, rising: boolean) => {
    let [x0, y0, x1, y1] = [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
    if (!rising) [y0, y1] = [y1, y0];
    const pts: [number, number][] = [];
    for (let j = it.start[d]!; j < it.start[d + 1]!; j++) {
      const xy = it.xy.subarray(8 * j, 8 * j + 8);
      if (it.kind[j] === Item.L) pts.push([xy[0]!, xy[1]!], [xy[2]!, xy[3]!]);
      else if (it.kind[j] === Item.RE) return false;
      else if (it.kind[j] === Item.C) pts.push([xy[0]!, xy[1]!], [xy[2]!, xy[3]!], [xy[4]!, xy[5]!], [xy[6]!, xy[7]!]);
    }
    if (!pts.length) return false;
    const len = Math.hypot(x1 - x0, y1 - y0);
    return pts.every(([px, py]) => Math.abs((y1 - y0) * (px - x0) + (x1 - x0) * (py - y1)) / len <= 1.5);
  };
  const cands: [number, boolean][] = [];
  for (const d of drawings) {
    const w = ds.box[4 * d + 2]! - ds.box[4 * d]!, h = ds.box[4 * d + 3]! - ds.box[4 * d + 1]!;
    if (outlines.has(d) || ds.kind[d] !== DrawKind.SHAPE || h < 3 || h > 40 || w < 1 || w > 40) continue;
    const up = diagonal(d, true);
    if (up || diagonal(d, false)) cands.push([d, up]);
  }
  if (!cands.length) return [];
  const box = (d: number): Box => [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
  const starts: [number, number][] = [];
  for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.H) starts.push([ds.box[4 * d]!, ds.box[4 * d + 1]!]);
  const meets = (x: number, y: number) => starts.some(([a, b]) => Math.abs(a - x) <= 2 && Math.abs(b - y) <= 2);
  const roots = cands.filter(([d, up]) => up && meets(box(d)[2], box(d)[1])).map(([d]) => box(d));
  const foot = (r: Box) => roots.some((q) => Math.abs(r[2] - q[0]) <= 1.5 && Math.abs(r[3] - q[3]) <= 1.5 && r[3] - r[1] <= 0.6 * (q[3] - q[1]));
  return cands.filter(([d, up]) => !(up && roots.some((q) => q[0] === box(d)[0] && q[1] === box(d)[1])) && !(!up && foot(box(d)))).map(([d]) => box(d));
}

const SPECIAL = { "\u2006": 1 / 6, "\u2009": 1 / 8, "\u200a": 1 / 24 }, WIDE = { "\u2002": 1 / 2, "\u2003": 1 };

/** a document's text style, as the layout model reads it (its measured size, leading, paragraph step, scripts) */
export function styleOf(m: DocMeasures): Style {
  const tp = m.text;
  return { size: m.profile.body.size ?? 11, lf: tp.lf, ps: tp.ps, sup: { size: tp.sup.size ?? 0.67, up: tp.sup.up ?? 0.4 }, sub: { size: tp.sub.size ?? 0.67, down: tp.sub.down ?? 0.25 }, space: tp.space };
}

/** what the text step needs of its document: the style, its spaces, its code faces, its kerning (a re-set document's,
 *  decided once; an InDesign house paper's per paragraph) */
export function textContext(m: DocMeasures, fonts: TextCtx["fonts"], dirs: readonly number[], options: string, mcq: boolean) {
  const tp = m.text, size = m.profile.body.size ?? 11, reg = metrics("Regular");
  const have = (want: Record<string, number>) => { const out: Record<string, number> = {}; for (const [c, nominal] of Object.entries(want)) if (c in reg.adv && Math.abs(reg.adv[c]! / reg.upem - nominal) < 0.01) out[c] = reg.adv[c]! / reg.upem; return Object.keys(out).length ? out : null; };
  const style = styleOf(m);
  return { run: { size, space: tp.space, sup: style.sup.size, sub: style.sub.size, spaces: have(SPECIAL), wide: have(WIDE), house: m.profile.body.family === "house", serifBody: m.profile.body.family === "serif",
    docKern: m.profile.body.family === "house" ? null : docKern(tp.kerning),
    code: m.profile.code, codeSize: m.profile.codeSize, fonts, hasChar }, widest: tp.widest, space: tp.space, vrules: [], strokes: [], options, mcq, fonts, style, dirs };
}

type MathsCtx = Omit<ReadInput, "pg" | "glyphs" | "drawings">;

/** what the formula reader needs of its document: its body face, size, widest word space and script share */
export function mathsContext(m: DocMeasures, fonts: ReadInput["fonts"], codeFaces: readonly Family[]): MathsCtx {
  return { fonts, body: m.profile.body.family, codeFaces, size: m.profile.body.size ?? 11, widest: m.text.widest, ss: m.text.sup.size ?? 0.67, number: NUMBER, hasChar };
}

export function claimSide(ctx: QuestionContext, side: "paper" | "ms"): Side {
  const spec = ctx.spec(), printed = side === "paper" ? [...spec.pieces] : [...spec.msPieces];
  if (side === "ms" && spec.head) printed.push({ key: "head", regions: [spec.head], labels: [] });
  const doc = printed[0]?.regions[0]?.doc ?? (side === "paper" ? `${spec.paper}_paper` : `${spec.paper}_ms`);
  const pages = [...new Set(printed.flatMap((p) => p.regions.map((r) => r.page)))].sort((a, b) => a - b);
  const m = ctx.measures(doc), dm = ctx.doc(doc), models = pages.map((p) => ctx.page(doc, p)), claims = new Claims(models, m.furniture);
  const { pieces, same } = mergePieces(printed, printed.length ? sharedGroups(ctx, doc, printed).groups : []);   // (parts whose content crosses their border: one piece)
  const members = membership(models, pieces);
  let next = side === "paper" ? 1 : ctx.node("side:paper", () => claimSide(ctx, "paper")).next;
  const objs: SlotObj[] = [];
  for (const sl of slots(ctx, side, same.size ? membership(models, printed) : members, printed)) {   // (slots by the parts as printed: each its own part)
    const id = next++;
    objs.push({ ...sl, id });
    if (sl.kind === "marks") for (const k of sl.glyphs) if (m.furniture[sl.page]?.glyph[k] === Furn.TOTAL) claims.give(ItemKind.GLYPH, sl.page, k, PAGE, id, Why.SLOT);   // (a
                                                      //  question without parts prints only its total: its marks, the slot's)
    claims.claimAll(ItemKind.GLYPH, sl.page, sl.glyphs, id, Why.SLOT);
    if (TRACING) trace(`slots.${sl.kind}`, sl.glyphs.map((k) => glyphSubject(ctx.page(doc, sl.page), k)));
  }
  for (const [page, m] of members) {                  // (what no piece holds: another question's, or nobody's)
    for (const [kind, of] of [[ItemKind.GLYPH, m.glyph], [ItemKind.DRAWING, m.drawing], [ItemKind.PICTURE, m.picture]] as const) {
      for (let i = 0; i < of.length; i++) if (of[i]! < 0 && claims.owner(kind, page, i) === -1) claims.claim(kind, page, i, PAGE, Why.OUTSIDE);
    }
  }
  const fu = m.furniture, notes = new Map<number, Set<number>>(), drawnText = new Map<number, Set<number>>();
  for (const p of pages) {
    notes.set(p, new Set(Array.from(fu[p]?.glyph ?? [], (w, k) => (w === Furn.WORKING_NOTE ? k : -1)).filter((k) => k >= 0)));
    drawnText.set(p, new Set(Array.from(fu[p]?.glyph ?? [], (w, k) => (w === Furn.DRAWN_TEXT ? k : -1)).filter((k) => k >= 0)));
  }
  const s: Side = { side, doc, pages, pieces, same, claims, members, slots: objs, objects: [], regionOf: new Map(), underlines: new Map(), notes, drawnText, right: m.text.right,
    ruled: ctx.course.config.answer_space === "ruled", formulas: [], next };
  const text = textContext(m, dm.fonts, dm.dirs, ctx.course.config.options ?? "ABCD", side === "paper" && spec.type === "mcq");
  const maths = ctx.course.config.formulas === false ? null : { ...mathsContext(m, dm.fonts, (ctx.course.config.code_faces ?? []) as Family[]), style: documentStyle(ctx, doc) };
  pieces.forEach((p, k) => p.regions.forEach((r, rno) => {
    for (const o of claimRegion(s, ctx.ruled(doc, r.page), k, rno, r, text, maths)) { s.objects.push(o); s.regionOf.set(o.id, rno); }
  }));
  return s;
}
