// The claim steps of one piece region, 4 to 12 of the claim order (docs/converter/3_structure.md, "The claim order"):
// tables, formulas, underlines, answer space and notes, text, figures, what each table's cells hold, a scheme's own rules,
// the rules a patch adds.
//   columnEdge(pg, rect) -> a two-column page's column's edge

import { isAlnum, isSpace } from "../core/chars.ts";
import { boxOf, meets as near, r2, union, type Box } from "../core/geom.ts";
import { hasSerifChar, metrics } from "../core/site.ts";
import { drawingSubject, glyphSubject, pictureSubject, trace, TRACING } from "../core/trace.ts";
import type { SpecRegion } from "../index/spec.ts";
import { readFormulas, type MathsCtx } from "../maths/formulas.ts";
import { print } from "../maths/latex.ts";
import type { Style as MathsStyle } from "../maths/mathjax.ts";
import { settle } from "../maths/run.ts";
import { TIMES } from "../pdf/faces.ts";
import type { FontInfo, PageModel } from "../pdf/page.ts";
import { asLine, DrawKind } from "../pdf/paths.ts";
import { segments, strokeEnds } from "../pdf/strokes.ts";
import { Crossings, END_REACH, Ends, TAB, uprightBox } from "../text/chunks.ts";
import { regionText } from "../text/rows.ts";
import { runs } from "./answers.ts";
import { Claims, ItemKind, NOBODY, PAGE, PENDING, Why } from "./claims.ts";
import { underlines } from "./decorations.ts";
import { figures, GAP, isRect, PAD, type FigItem, type FigText } from "./figures.ts";
import { chooseLetters, optionLetter, TOL } from "./options.ts";
import type { FrameObj, Obj, Side, TableObj, TextObj } from "./region.ts";
import type { Run, RunCtx } from "./runs.ts";
import { buildSections, EDGE_TOL, lineRecords, workingApart, type TextCtx } from "./sections.ts";
import { grids, PAST, type Grid } from "./tables.ts";

/** a piece region being claimed: its side, page and items (ours, on its page), the objects made so far */
export interface Claiming {
  s: Side; pg: PageModel; c: Claims; piece: number; rno: number; r: SpecRegion;
  of: (b: ArrayLike<number>) => boolean;          // (the region's by centre: ours())
  inDrawing: (d: number) => boolean;              // (a drawing of the region's, neither furniture nor outside the pieces)
  glyphs: number[]; drawings: number[];           // (the region's glyphs, and its drawings by inDrawing)
  out: Obj[];
}
export type RegionText = Omit<TextCtx, "cells" | "right" | "drawings" | "run"> & { run: Omit<RunCtx, "rules"> };

const unclaimed = (cl: Claiming, kind: ItemKind, ids: readonly number[]) => ids.filter((i) => cl.c.owner(kind, cl.r.page, i) === NOBODY);
const drawn = (pg: PageModel, d: number): Box => [pg.drawings.box[4 * d]!, pg.drawings.box[4 * d + 1]!, pg.drawings.box[4 * d + 2]!, pg.drawings.box[4 * d + 3]!];

/** 4. tables: rules not yet claimed, or another table's (a border two rows share); on a scheme's side an upright
 *  running through the region from another's, down half its height or more (a column's rule down the page, its
 *  middle another part's; not a graph's axis reaching over the border) too, but no grid wholly in a box a patch says is
 *  no table; a scheme's own rules no table holds, its frame */
export function claimTables(cl: Claiming): void {
  const { s, pg, c, piece, r, inDrawing, out } = cl, ds = pg.drawings, g = pg.glyphs;
  const words: Box[] = [];                            // (the text printed there; a scheme's slots too: its number, labels
  for (const k of cl.glyphs) {                        //  and marks stand in its table's cells, a paper's beside its content)
    const w = c.why(ItemKind.GLYPH, r.page, k);
    if ((w === 0 || (w === Why.SLOT && s.side === "ms")) && g.c[k]!.trim()) words.push([g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!]);
  }
  const free = (d: number) => { const w = c.why(ItemKind.DRAWING, r.page, d); return w === 0 || w === Why.TABLE || w === Why.FRAME; };
  const through = (d: number) => s.side === "ms" && ds.kind[d] === DrawKind.V && c.why(ItemKind.DRAWING, r.page, d) !== Why.FURNITURE && c.why(ItemKind.DRAWING, r.page, d) !== Why.OUTSIDE
    && r.rect[0] <= ds.box[4 * d]! && ds.box[4 * d + 2]! <= r.rect[2] && Math.min(ds.box[4 * d + 3]!, r.rect[3]) - Math.max(ds.box[4 * d + 1]!, r.rect[1]) >= Math.max(PAST, THROUGH * (r.rect[3] - r.rect[1]));
  const found = grids(pg, r.rect, (d) => (inDrawing(d) || through(d)) && free(d), inDrawing, words, s.side === "ms");
  for (const grid of [...found]) {                    // (a grid wholly in a box ruled by hand as no table: its rules the figure's)
    const no = s.byHand.find((n) => n.noTable && n.page === r.page && n.box[0] <= grid.xs[0]! && n.box[1] <= grid.ys[0]! && grid.xs[grid.xs.length - 1]! <= n.box[2] && grid.ys[grid.ys.length - 1]! <= n.box[3]);
    if (no) { no.hit = true; found.splice(found.indexOf(grid), 1); }
  }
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
}

/** 5. formulas (docs/converter/4_formulas.md; a course of none, "formulas": false, reads none): their glyphs and
 *  drawings claimed for the text that will hold each */
export function claimFormulas(cl: Claiming, textSize: number, maths: MathsCtx & { style: MathsStyle }): void {
  const { s, pg, c, piece, rno, r } = cl, g = pg.glyphs, { style, ...reading } = maths;
  const read = readFormulas({ pg, glyphs: unclaimed(cl, ItemKind.GLYPH, cl.glyphs), drawings: unclaimed(cl, ItemKind.DRAWING, cl.drawings), rules: cl.out.flatMap((o) => (o.kind === "table" ? o.grid.rules.v.map(([e, a, b]) => [o.grid.xs[e]!, o.grid.ys[a]!, o.grid.xs[e]!, o.grid.ys[b]!] as Box) : [])), ...reading });   // (each
                                                      //  upright run of a table's: its edge, from row to row)
  for (const f of read) {
    if (TRACING) trace("formulas.formula", f.glyphs.filter((h) => h.k >= 0).map((h) => glyphSubject(pg, h.k)), { size: f.size });
    const id = s.formulas.length, { tex, expect, fractions } = print(f.tree, f.baseline, { size: f.size });
    const run: Run = { tex, _f: id, _ph: { w: r2(f.a1 - f.a0), h: r2(f.baseline - f.box[1]), d: r2(f.box[3] - f.baseline) },
      ...(Math.abs(f.size - textSize) > SIZE_TOL ? { size: r2(f.size) } : {}) };
    if (s.side === "ms") run.eq = 1;                  // (the scheme's document's style: the question's maths_styles[1])
    settle({ tex, size: f.size, a0: f.a0, a1: f.a1, glyphs: f.glyphs, expect, run, fractions }, pg, style);   // (its own settings, while MathJax runs)
    s.formulas.push({ ...f, id, piece, region: rno, page: r.page, tex, expect, run });
    c.claimAll(ItemKind.GLYPH, r.page, f.glyphs.filter((h) => h.k >= 0).map((h) => h.k), PENDING, Why.FORMULA);
    c.claimAll(ItemKind.DRAWING, r.page, f.drawings, PENDING, Why.FORMULA);
    const inner: number[] = [];                       // (the spaces inside it are its own, its typed spaces: no text's
    for (const k of cl.glyphs) {                      //  besides: Higher Physics 2016 Q12's "× 10⁻¹⁹ J")
      const cx = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, cy = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2;
      if (isSpace(g.c[k]!) && f.a0 < cx && cx < f.a1 && f.box[1] <= cy && cy <= f.box[3] && c.owner(ItemKind.GLYPH, r.page, k) === NOBODY) inner.push(k);
    }
    c.claimAll(ItemKind.GLYPH, r.page, inner, PENDING, Why.FORMULA);
  }
}

/** 6. decorations: underlines among the rules nobody has (rings went with their glyphs); a rule joined to a drawing
 *  nobody has is a figure's line, joined to a table's rule still the words' underline (Higher CS 2015 MS Q14's from its
 *  column's rule) */
export function claimUnderlines(cl: Claiming): void {
  const { s, pg, c, r } = cl, free = unclaimed(cl, ItemKind.DRAWING, cl.drawings);
  const under = underlines(pg, unclaimed(cl, ItemKind.GLYPH, cl.glyphs), free, free);
  if (TRACING) for (const [d, gs] of under) trace("decorations.underline", [drawingSubject(pg, d), ...gs.map((k) => glyphSubject(pg, k))]);
  for (const d of under.keys()) c.claim(ItemKind.DRAWING, r.page, d, PENDING, Why.UNDERLINE);
  if (under.size) {
    const m = s.underlines.get(r.page) ?? s.underlines.set(r.page, new Map()).get(r.page)!;
    for (const [d, gs] of under) m.set(d, gs);
  }
}

/** 7. answer space (ruled courses): runs of answer lines and empty boxes; working notes, wherever printed */
export function claimAnswers(cl: Claiming, fonts: readonly FontInfo[]): void {
  const { s, pg, c, piece, r, out } = cl, g = pg.glyphs, code = (k: number) => fonts[g.font[k]!]?.family === "code";
  const given = s.boxes.filter((b) => b.page === r.page).map((b) => b.at);
  for (const run of runs(pg, s.ruled && !s.mcq, [...r.rect] as [number, number, number, number], unclaimed(cl, ItemKind.GLYPH, cl.glyphs), cl.drawings, new Set(cl.drawings.filter((d) => c.owner(ItemKind.DRAWING, r.page, d) !== NOBODY)), false, true, given, code)) {
    const id = s.next++;
    if (TRACING) trace(`answers.${run.k}`, [...run.d].map((d) => drawingSubject(pg, d)), { top: run.top, bottom: run.bottom });
    c.claimAll(ItemKind.DRAWING, r.page, [...run.d], id, Why.ANSWER);
    out.push({ id, kind: "space", piece, page: r.page, box: [run.x0, run.top, run.x1, run.bottom], items: [...run.d], run });
  }
  const notes = cl.glyphs.filter((k) => s.notes.get(r.page)?.has(k) && c.owner(ItemKind.GLYPH, r.page, k) === NOBODY).sort((a, b) => g.y[a]! - g.y[b]! || g.x[a]! - g.x[b]!);
  for (let i = 0; i < notes.length;) {               // (a note a row: its glyphs on one baseline)
    let j = i + 1;
    while (j < notes.length && Math.abs(g.y[notes[j]!]! - g.y[notes[i]!]!) < 2) j++;
    const row = notes.slice(i, j).filter((k) => g.c[k]!.trim()), id = s.next++;
    i = j;
    if (!row.length) continue;
    c.claimAll(ItemKind.GLYPH, r.page, row, id, Why.NOTE);
    out.push({ id, kind: "note", piece, page: r.page, box: boxOf(g.box, row), glyphs: row });
  }
}

/** the drawings a page's glyphs were read from (a formula's root, a drawn sign): no line a text's chunks are cut by */
const outlinesOf = (pg: PageModel): ReadonlySet<number> => {
  let out = OUTLINES.get(pg);
  if (!out) {
    const g = pg.glyphs;
    OUTLINES.set(pg, (out = new Set()));
    for (let k = 0; k < g.n; k++) if (g.outline[k]! >= 0) out.add(g.outline[k]!);
    for (const ds of g.parts?.values() ?? []) for (const d of ds) out.add(d);
  }
  return out;
};
const OUTLINES = new WeakMap<PageModel, Set<number>>();

/** a two-column page's column's edge: the furthest two of its lines end at, in the column's outer quarter (nearer its
 *  start they are labels' ends: old Higher Biology 2015 Q22's page, a diagram under two lines of text), else its region's.
 *  (The document's one edge is its main text's, where old Higher Chemistry's marks column starts, 487.6: 51 pt short of
 *  its column of choices, 204 pt past the column left of it, its line breaks all read as forced and its short lines'
 *  room cut.) */
export function columnEdge(pg: PageModel, rect: Box): number {
  const edges = COLUMNS.get(pg) ?? COLUMNS.set(pg, new Map()).get(pg)!;
  let edge = edges.get(rect[2]);
  if (edge === undefined) {
    const g = pg.glyphs, mask = new Uint8Array(g.n);
    for (let k = 0; k < g.n; k++) if (rect[0] <= g.x[k]! && g.x[k]! < rect[2] && g.dir[k] === 0) mask[k] = 1;
    const ends = regionText(pg, mask).lines().flatMap((l) => { const ks = Array.from(l).filter((k) => !isSpace(g.c[k]!)); return ks.length ? [Math.max(...ks.map((k) => g.a1[k]!))] : []; });
    const outer = rect[2] - (rect[2] - rect[0]) / 4;
    edge = Math.max(-Infinity, ...ends.filter((e) => e >= outer && ends.filter((x) => Math.abs(x - e) <= EDGE_TOL).length >= 2));
    if (edge === -Infinity) edge = rect[2];
    edges.set(rect[2], edge);
  }
  return edge;
}
export const COLUMN = 0.6;          // of a page's width: a region narrower is one of its columns
const COLUMNS = new WeakMap<PageModel, Map<number, number>>();

/** the region's tables' cells (page coordinates) */
const tableCells = (out: readonly Obj[]): Box[] =>
  out.flatMap((o) => (o.kind === "table" ? o.grid.cells.map((q) => [o.grid.xs[q.c]!, o.grid.ys[q.r]!, o.grid.xs[q.c + q.cs]!, o.grid.ys[q.r + q.rs]!] as Box) : []));

/** 8. text: the lines of the glyphs nobody has, each line's right edge known (its cell's, or the column's); a paper's
 *  working note printed as a text's last paragraph a text of its own */
export function claimTexts(cl: Claiming, text: RegionText): void {
  const { s, pg, c, piece, rno, r, out } = cl, g = pg.glyphs, ds = pg.drawings;
  const mask = new Uint8Array(g.n);
  for (const k of cl.glyphs) if (c.owner(ItemKind.GLYPH, r.page, k) === NOBODY) mask[k] = 1;
  const cells = tableCells(out);
  const here = new Set(cl.drawings), unders = [...(s.underlines.get(r.page)?.keys() ?? [])].filter((d) => here.has(d)), rules = unders.map((d) => drawn(pg, d));
  const outlines = outlinesOf(pg);
  const formulas = s.formulas.filter((f) => f.page === r.page && f.piece === piece && f.region === rno)
    .map((f) => ({ a0: f.a0, a1: f.a1, size: f.size, y: f.baseline, box: f.box, line: f.line, id: f.id, run: f.run }));
  const vrules = cl.drawings.filter((d) => ds.kind[d] === DrawKind.V).map((d) => uprightBox(pg, d, drawn(pg, d)));
  const ctx: TextCtx = { ...text, run: { ...text.run, rules }, formulas, cells, right: r.rect[2] - r.rect[0] < COLUMN * pg.w ? columnEdge(pg, r.rect) : s.right[(r.page % 2) as 0 | 1] ?? null, drawings: cl.drawings.map((d) => drawn(pg, d)),
    vrules, crossings: crossings(pg, cl.drawings, new Set(unders), outlines), uprights: uprights(pg, cl.drawings, vrules),
    ends: new Ends(unclaimed(cl, ItemKind.DRAWING, cl.drawings).filter((d) => !outlines.has(d)).flatMap((d) => strokeEnds(pg, d))) };   // (a figure's, to come)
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
}

/** a text as the figures see it: its box as the layout sets it (its top its first line's, its foot the last's descent),
 *  and its lines' (a turned text's lines are its own way up: its page box alone) */
function figText(t: TextObj, textSize: number): FigText {
  const descent = -metrics("Regular").descent / metrics("Regular").upem, ls = t.section.lines, rot = t.section.rot !== undefined;
  return { id: t.id, lines: rot ? [t.box] : ls.map((l) => [l.x0, l.top, l.x1, l.bottom] as Box),
    box: rot ? t.box : [t.section.x, t.section.y, Math.max(...ls.map((l) => l.x1)), ls[ls.length - 1]!.base + descent * textSize] as Box,
    words: t.section.paras.map((p) => p.runs.map((q) => q.s ?? " ").join("")).join(" ").split(/\s+/).filter(Boolean), rot };
}

/** 9. figures: the drawings, pictures and drawn text nobody has (a slot's, its own), clustered, with their labels (a multiple-choice
 *  piece's option letters no figure's, its options' values only a figure's on their line: the course's letters, keys) */
export function claimFigures(cl: Claiming, textSize: number, keys: string | null): void {
  const { s, pg, c, piece, r, of, out } = cl, ds = pg.drawings, g = pg.glyphs, pics = pg.pictures;
  const items: FigItem[] = [];
  for (const d of unclaimed(cl, ItemKind.DRAWING, cl.drawings)) {
    const half = ds.stroke[d]! >= 0 ? Math.max(0, ds.width[d]! / 2 - PAD) : 0, b = drawn(pg, d);
    items.push({ kind: "drawing", id: d, box: half ? [b[0] - half, b[1] - half, b[2] + half, b[3] + half] : b, segs: segments(pg, d), fill: ds.fill[d]!, stroke: ds.stroke[d]! });
  }
  const read = new Set(g.pics?.values() ?? []);      // (pictures characters were read from: a formula printed as a bitmap)
  for (let i = 0; i < pics.n; i++) {                 // (a scheme's picture printed across two rows: each row's part of it)
    const b: Box = [pics.box[4 * i]!, pics.box[4 * i + 1]!, pics.box[4 * i + 2]!, pics.box[4 * i + 3]!];
    if (read.has(i)) continue;                       // (no picture is furniture: the furniture marks glyphs and drawings)
    if (s.side === "ms" && b[2] > r.rect[0] && b[0] < r.rect[2] && (b[1] < r.rect[1] || b[3] > r.rect[3])) {
      const top = Math.max(b[1], r.rect[1]), foot = Math.min(b[3], r.rect[3]);
      if (foot - top > ROW_PICTURE) items.push({ kind: "picture", id: i, box: [b[0], top, b[2], foot] });
    } else if (of(b) && c.why(ItemKind.PICTURE, r.page, i) !== Why.OUTSIDE) items.push({ kind: "picture", id: i, box: b });
  }
  for (const k of cl.glyphs) if (s.drawnText.get(r.page)?.has(k) && c.owner(ItemKind.GLYPH, r.page, k) === PAGE) items.push({ kind: "glyph", id: k, box: [g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!] });
  const texts = out.filter((o): o is TextObj => o.kind === "text");
  const figTexts = texts.map((t) => figText(t, textSize));
  const cells = tableCells(out);
  const cellOf = (b: Box) => { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; return cells.findIndex((q) => q[0] <= cx && cx <= q[2] && q[1] <= cy && cy <= q[3]); };
  const ends = keys ? new Ends(items.flatMap((m) => (m.kind === "drawing" ? strokeEnds(pg, m.id) : []))) : null;   // (a lone letter strokes end
  const atom = (t: TextObj) => {                                                                                  //  at running two ways: a
    const at = ends ? ends.at(t.box, END_REACH * textSize).map(([i]) => ends.get(i)) : [];                       //  structure's atom, bonded
    return at.some((a, j) => at.some((b, k) => k > j && a[2]! * b[2]! + a[3]! * b[3]! < SAME_WAY));             //  on two sides, no option's
  };                                                                                                              //  letter: AH Chemistry 2024
  const letters = keys ? texts.flatMap((t) => { const key = t.section.paras.length === 1 ? optionLetter(t.section.paras[0]!.runs.map((x) => x.s ?? "").join(""), keys) : null;   // Q25's
    return key && !atom(t) ? [{ key, x: t.section.x, y: t.section.y, id: t.id, t }] : []; }) : [];   //  carbons, C among A to D; a diagram's lettered
                                                     // part has one leader, Higher Biology 2010 Q21's A to D, and a bar's two sides end over its letter
                                                     // running one way, Higher Human Biology 2012 Q29's crops: still options)
  const chosen = Object.values((keys && chooseLetters(letters, keys)) ?? {}), options = new Set(chosen.map((l) => l.id));
  const values = new Map<number, readonly [number, number]>();   // (an option's value, a text on its letter's line right of it:
  for (const t of texts) {                           //  that line's band)
    if (options.has(t.id)) continue;
    const l = chosen.find(({ t: o }) => t.section.x >= o.section.lines[0]!.x1 - 1 && t.section.lines.some((ln) => Math.abs(ln.base - o.section.lines[0]!.base) <= OPTION_LINE));
    if (l) values.set(t.id, [l.t.section.lines[0]!.top, l.t.section.lines[0]!.bottom]);
  }
  const onLine = (box: Box, id: number) => { const v = values.get(id); return !v || (box[1] < v[1] && box[3] > v[0]); };   // (a structural formula's
                                                     // bonds from the atoms on its option's line, never a figure elsewhere: AH Chemistry 2011 Q31's stem)
  const first = chosen.length ? Math.min(...chosen.map(({ t: l }) => l.section.y)) - TOL : Infinity;   // (the options' top)
  const stemFigure = (box: Box, t: FigText) => box[3] >= first || t.box[1] < first || near(t.box, box, GAP);   // (a figure above the options takes
                                                     // a text among them only touching it, never by a chain of labels: old Higher Chemistry 2008 Q7's graph)
  const starts = s.slots.filter((sl) => sl.page === r.page && sl.kind !== "marks").flatMap((sl) => {   // (the column's starts: the text after
    const after = figTexts.filter((t) => Math.abs(t.box[1] - sl.box[1]) <= LINE && t.box[0] >= sl.box[2] - 0.5   //  a number or label on its line, at its
      && t.box[0] <= sl.box[2] + (TAB[1] + 0.3) * textSize);   //  tab as a hanging label's: never a figure's label beside it, old Higher Chemistry
                                                   //  2015 Q23's "H" over its structure, every "C" under it then the body's)
    return after.length ? [Math.min(...after.map((t) => t.box[0]))] : [];
  });
  for (const f of figures(items, figTexts, { size: textSize, starts, alike: (box, t) => !options.has(t.id) && onLine(box, t.id) && stemFigure(box, t) && cellOf(box) === cellOf(t.box) })) {   // (a figure in a cell: its labels in it)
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
}

/** 9b. a figure's labels printed in a serif face (Times, an old paper's Imprint) set in sqa-serif where it has the
 *  character, as a house paper's Times is: a figure is drawn as printed, and its text set in another face runs into its
 *  ink, off its places, out of line with it (revised Higher Chemistry 2015 P1 Q8's atoms off their bonds). Which texts
 *  are a figure's is told by where they stand (figures.ts), never by their words or length; the body stays the house
 *  face (the maintainer, 2026-11-05). A figure whose labels are set so is a drawing with its text in that face: its
 *  other texts printed wholly within it, its labels with it, are set so too, or the one drawing shows two faces (old
 *  Higher Biology 2007 Q30's table read as a figure, "39" by "42"; old Higher Human Biology 2012 Q6's axis, "0" by "4",
 *  its numbers beyond its ink) */
export function serifLabels(cl: Claiming, fonts: readonly FontInfo[]): void {
  const g = cl.pg.glyphs, labels = new Set(cl.out.flatMap((o) => (o.kind === "figure" ? o.labels : [])));
  const serif = (r: Run) => {
    const ks = (r._g ?? []).filter((k) => k >= 0);
    return r.s !== undefined && r.font === undefined && ks.length > 0 && [...r.s].every((c) => isSpace(c) || hasSerifChar(c))
      && ks.every((k) => TIMES.includes(fonts[g.font[k]!]!.family) || !isAlnum(g.c[k]!))   // (its signs from any face: Symbol's "×" in "1 × 10")
      && /[\p{L}\p{N}]/u.test(r.s);   // (signs alone keep the house face's traced ones: Times' × drawn 0.69 of the printed ink, Higher
  };                                  //  Mathematics 2015 MS's marks)
  const set = (t: TextObj) => { let any = false; for (const p of t.section.paras) p.runs = p.runs.map((r) => (serif(r) ? (any = true, { ...r, font: "serif" as const }) : r)); return any; };
  const texts = cl.out.filter((o): o is TextObj => o.kind === "text");
  const serifed = new Set(texts.filter((t) => labels.has(t.id) && set(t)).map((t) => t.id));
  for (const f of cl.out) {
    if (f.kind !== "figure" || !f.labels.some((l) => serifed.has(l))) continue;
    for (const t of texts) if (!labels.has(t.id) && f.box[0] <= t.box[0] && f.box[1] <= t.box[1] && t.box[2] <= f.box[2] && t.box[3] <= f.box[3]) set(t);
  }
}

/** 10. objects: each table's cells take the objects inside them (figures with their labels, inside to FIG_OUT; texts
 *  but one run on across a side of its cell with no rule by it, CELL_PAST; slots; tables set in a cell, inside it to
 *  FIG_OUT) */
export function placeInCells(cl: Claiming): void {
  const { s, pg, r, of, out } = cl, ds = pg.drawings;
  const labelled = new Set(out.flatMap((o) => (o.kind === "figure" ? o.labels : [])));
  const placed = [...out.filter((o) => o.kind !== "frame" && !labelled.has(o.id)), ...s.slots.filter((sl) => sl.page === r.page && of(sl.box)).map((sl) => ({ ...sl, kind: "slot" as const }))];
  const tables = out.filter((o): o is TableObj => o.kind === "table").sort((a, b) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]));
  /** a text printed across its cell's side where no rule stands by its lines (a scheme's code line run on across the
   *  columns of a cell spanning them below their rules): the frame's, not the cell's */
  const across = (t: TableObj, q: Grid["cells"][number], o: TextObj): boolean => {
    for (const [edge, past] of [[t.grid.xs[q.c + q.cs]!, o.box[2] - (t.grid.xs[q.c + q.cs]! + CELL_PAST)], [t.grid.xs[q.c]!, t.grid.xs[q.c]! - CELL_PAST - o.box[0]]] as const) {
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
      const k = t.grid.cells.findIndex((q) => t.grid.xs[q.c]! - 0.5 <= cx && cx <= t.grid.xs[q.c + q.cs]! + 0.5 && t.grid.ys[q.r]! - 0.5 <= cy && cy <= t.grid.ys[q.r + q.rs]! + 0.5);
      if (k < 0 || (o.kind === "table" && (o.box[2] - o.box[0]) * (o.box[3] - o.box[1]) >= (t.box[2] - t.box[0]) * (t.box[3] - t.box[1]))) continue;
      const q = t.grid.cells[k]!, ob = o.box;         // (a figure or table printed across its cell's rules is the frame's:
                                                      //  its box with its labels, as the structure check measures it)
      const first = o.kind === "text" || o.kind === "slot" ? glyphSubject(pg, o.glyphs[0]!) : o.kind === "figure" ? (o.drawings.length ? drawingSubject(pg, o.drawings[0]!) : pictureSubject(pg, o.pictures[0] ?? 0)) : `${pg.doc}/${pg.index}/o${o.id}`;
      if ((o.kind === "figure" || o.kind === "table") && (ob[0] < t.grid.xs[q.c]! - FIG_OUT[0] || ob[2] > t.grid.xs[q.c + q.cs]! + FIG_OUT[0] || ob[1] < t.grid.ys[q.r]! - FIG_OUT[1] || ob[3] > t.grid.ys[q.r + q.rs]! + FIG_OUT[1])) { if (TRACING) trace(`objects.${o.kind}-past-cell`, [first]); continue; }
      if (o.kind === "text" && across(t, q, o)) { if (TRACING) trace("objects.text-past-cell", [first]); continue; }
      if (TRACING) trace("objects.cell", [first], { r: q.r, c: q.c });
      t.children[k]!.push(o.id);
      break;
    }
  }
}

/** 11. what a white cover leaves of a table's rules that its rows and columns do not draw (too short to make a row: old AH
 *  Chemistry 2014 MS Q10's 16 pt above its reactions), as line shapes */
export function coverStubs(cl: Claiming): void {
  const { s, pg, piece, r, out } = cl;
  for (const t of out.filter((o): o is TableObj => o.kind === "table")) for (const { drawing, box } of t.grid.stubs ?? []) {
    out.push({ id: s.next++, kind: "shape", piece, page: r.page, box, drawing, ...asLine(pg.drawings, drawing) });
  }
}

/** 12. a scheme's own rules no table draws as line shapes, cut to the region */
export function schemeRules(cl: Claiming): void {
  const { s, pg, piece, r, out } = cl, ds = pg.drawings;
  const tabled = new Set(out.flatMap((o) => (o.kind === "table" ? o.items : [])));
  for (const f of out.filter((o): o is FrameObj => o.kind === "frame")) for (const d of f.items) {
    if (tabled.has(d) || (ds.kind[d] !== DrawKind.H && ds.kind[d] !== DrawKind.V)) continue;
    const b = drawn(pg, d), h = ds.kind[d] === DrawKind.H;
    const cut: Box = h ? [Math.max(b[0], r.rect[0]), b[1], Math.min(b[2], r.rect[2]), b[3]] : [b[0], Math.max(b[1], r.rect[1]), b[2], Math.min(b[3], r.rect[3])];
    if ((h ? cut[2] - cut[0] : cut[3] - cut[1]) <= 0) continue;
    out.push({ id: s.next++, kind: "shape", piece, page: r.page, box: cut, drawing: d, ...asLine(ds, d) });
  }
}

/** 12. rules a patch adds (patches.ts' add): each level or upright rule (or those of one way) printed across a box whose centre is in the region,
 *  drawn in it cut to the box, as the scheme's own rules are; owned by whatever read it (a rule a reading drops: one
 *  drawing down two scheme rows, drawn in the first only) */
export function addRules(cl: Claiming): void {
  const { s, pg, piece, r, out } = cl, ds = pg.drawings;
  for (const a of s.byHand) {
    const cx = (a.box[0] + a.box[2]) / 2, cy = (a.box[1] + a.box[3]) / 2;
    if (!a.add || a.page !== r.page || cx < r.rect[0] || cx > r.rect[2] || cy < r.rect[1] || cy > r.rect[3]) continue;
    for (let d = 0; d < ds.n; d++) {
      if ((ds.kind[d] !== DrawKind.H || a.add === "upright") && (ds.kind[d] !== DrawKind.V || a.add === "level")) continue;
      const b = drawn(pg, d), h = ds.kind[d] === DrawKind.H;
      const cut: Box = h ? [Math.max(b[0], a.box[0]), b[1], Math.min(b[2], a.box[2]), b[3]] : [b[0], Math.max(b[1], a.box[1]), b[2], Math.min(b[3], a.box[3])];
      if ((h ? cut[2] - cut[0] : cut[3] - cut[1]) <= 0 || (h ? b[1] < a.box[1] || b[3] > a.box[3] : b[0] < a.box[0] || b[2] > a.box[2])) continue;
      out.push({ id: s.next++, kind: "shape", piece, page: r.page, box: cut, drawing: d, ...asLine(ds, d) });
      a.hit = true;
    }
  }
}

export const SIZE_TOL = 0.05;       // pt: a formula's size this close to the text's is the text's
const CELL_PAST = 2;         // pt a text may reach past its cell's side and still be the cell's
export const THROUGH = 0.5;         // a scheme's upright down this share of a region it does not centre in is its column rule too
const FIG_OUT = [2, 3] as const;   // pt a figure's or table's box may reach past its cell's sides (across, down) and still be its
const ROW_PICTURE = 3.0;     // pt: a picture across a scheme row's edge reaching less into it is the next row's
const SAME_WAY = 0.9;        // cos: two strokes ending at a letter whose ways are this alike run one way (a bar's sides)
const LINE = 3.0;            // pt: a text whose top is this near a slot's is on its line (reset/grid.ts)
const OPTION_LINE = 1.5;     // pt: a text with a line this near an option letter's baseline, right of it, is that option's value
                                    // (a figure's label only where the figure reaches that line)

/** the region's uprights that end a line's room (sections' edges), as Rules wants them: its upright rules, and the sides
 *  of the boxes drawn round text (a rectangle's: old Higher Mathematics schemes' notes); never a diagram's stroke (a
 *  structure's bond would widen the atom beside it to itself) */
function uprights(pg: PageModel, drawings: readonly number[], vrules: readonly Box[]): Box[] {
  const out = [...vrules];
  for (const d of drawings) {
    if (pg.drawings.kind[d] !== DrawKind.SHAPE) continue;
    const segs = segments(pg, d);
    if (!isRect(segs)) continue;
    const b = drawn(pg, d);
    out.push(uprightBox(pg, d, [b[0], b[1], b[0], b[3]]), uprightBox(pg, d, [b[2], b[1], b[2], b[3]]));
  }
  return out;
}

/** the region's drawn lines that cut a line of text where they cross it (chunks): every drawing's segments but a glyph's
 *  outline (a formula's root, a drawn sign) and an underline */
function crossings(pg: PageModel, drawings: readonly number[], unders: ReadonlySet<number>, outlines: ReadonlySet<number>): Crossings {
  return new Crossings(drawings.filter((d) => !outlines.has(d) && !unders.has(d)).flatMap((d) => segments(pg, d)));
}
