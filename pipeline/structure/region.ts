// A question side's claims in their order (docs/converter/3_structure.md, "The claim order"). Per side: the furniture
// layer copied into the ledger, each item's piece (membership), the slots claimed (SLOT, each its object; a heading's
// title in a face drawn as a figure's given to nobody, for the text), what is in no piece claimed OUTSIDE; then per piece region (claimRegion), in order: its tables (TABLE, a scheme's frame FRAME; a
// rule two rows' tables draw is the first's and also drawn by the second), underlines (UNDERLINE, for the text to
// come), answer space (ANSWER) and working notes (NOTE), its text (TEXT), its figures with their labels (FIGURE,
// IMAGE), each table's cells' objects, and on a scheme its own rules no table draws, as line shapes.
//   claimSide(ctx, side) -> Side: its document, pages, pieces (a scheme's head region last, as "head"), the ledger,
//   each item's piece, its objects; claimedSides(ctx, withHead?): the question's sides, claimed once (the context's node)
// A region's items, for the steps that read it whole (a table's rules, the words a grid holds), are those whose
// centre lies in it, or within EDGE of it and in no other piece's region: a rule on the
// border of two rows is both rows'.
// Object ids are dense per question, the paper side's from 1, the scheme's after them (the writer numbers the export's
// o<k> again, in reading order: assemble/question.ts).

import { isSpace } from "../core/chars.ts";
import type { SourceName } from "../core/course.ts";
import { Code, PipelineError } from "../core/errors.ts";
import type { Box } from "../core/geom.ts";
import { glyphSubject, trace, TRACING } from "../core/trace.ts";
import { vocabulary } from "../core/vocabulary.ts";
import { boxed, patchesOf, type Boxed } from "../assemble/patches.ts";
import { sectionRows } from "../index/headings.ts";
import { blanksAt, boxesAt, contentAt, indexOverrides } from "../index/overrides.ts";
import type { PieceSpec, SpecRegion } from "../index/spec.ts";
import { mathsContext, type FormulaRead, type MathsCtx } from "../maths/formulas.ts";
import type { Style as MathsStyle } from "../maths/mathjax.ts";
import { documentStyle } from "../maths/styles.ts";
import type { Expect } from "../maths/tree.ts";
import { Furn, stem } from "../measures/furn.ts";
import { unknownFaces } from "../measures/furnglyphs.ts";
import type { Family } from "../pdf/faces.ts";
import type { PageModel } from "../pdf/page.ts";
import type { QuestionContext } from "../run/context.ts";
import type { AnswerRun } from "./answers.ts";
import { Claims, ItemKind, NOBODY, PAGE, Why } from "./claims.ts";
import { EDGE, membership, type PageMembers } from "./regions.ts";
import type { Run } from "./runs.ts";
import type { Section } from "./sections.ts";
import { mergePieces, sharedGroups } from "./shared.ts";
import { slots, type Slot } from "./slots.ts";
import { addRules, claimAnswers, claimFigures, claimFormulas, claimTables, claimTexts, claimUnderlines, coverStubs, placeInCells, schemeRules, serifLabels, type Claiming, type RegionText } from "./steps.ts";
import { textContext } from "./style.ts";
import type { Grid } from "./tables.ts";

export interface SlotObj extends Slot { id: number }
export interface TableObj { id: number; kind: "table"; piece: number; page: number; box: Box; items: number[]; grid: Grid; children: number[][] }   // children: per cell, its objects' ids
interface SpaceObj { id: number; kind: "space"; piece: number; page: number; box: Box; items: number[]; run: AnswerRun }
interface NoteObj { id: number; kind: "note"; piece: number; page: number; box: Box; glyphs: number[] }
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
  boxes: { page: number; at: [number, number] }[];   // answer boxes given by hand, short of the edge (index_overrides.json's "box")
  blanks: number[];                 // pages whose foot's blank is answer space by hand (index_overrides.json's "blank")
  byHand: { page: number; box: Box; noTable: boolean; add: true | "upright" | "level" | null; hit: boolean }[];   // patches.json's boxes read at this stage:
                                    // rules that make no table ("table": false), rules drawn ("add"); hit: one acted, else stale
  mcq: boolean;                     // a multiple-choice question's paper: no answer space, whatever is ruled on it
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

/** one piece region's structure steps, in the claim order (docs/converter/3_structure.md, "The claim order"): its
 *  objects */
function claimRegion(s: Side, pg: PageModel, piece: number, rno: number, r: SpecRegion, text: RegionText, maths: (MathsCtx & { style: MathsStyle }) | null): Obj[] {
  const c = s.claims, ds = pg.drawings, g = pg.glyphs, inRegion = ours(s.pieces, piece, r), of = (b: ArrayLike<number>) => inRegion(b, pg.w, pg.h);
  const inDrawing = (d: number) => of(ds.box.subarray(4 * d, 4 * d + 4)) && c.why(ItemKind.DRAWING, r.page, d) !== Why.FURNITURE && c.why(ItemKind.DRAWING, r.page, d) !== Why.OUTSIDE;
  const cl: Claiming = { s, pg, c, piece, rno, r, of, inDrawing, glyphs: [], drawings: [], out: [] };
  for (let k = 0; k < g.n; k++) if (of(g.box.subarray(4 * k, 4 * k + 4))) cl.glyphs.push(k);
  for (let d = 0; d < ds.n; d++) if (inDrawing(d)) cl.drawings.push(d);
  claimTables(cl);
  if (maths) claimFormulas(cl, text.style.size, maths);
  claimUnderlines(cl);
  claimAnswers(cl, text.run.fonts);
  claimTexts(cl, text);
  claimFigures(cl, text.style.size, text.mcq ? text.options : null);
  serifLabels(cl, text.run.fonts);
  placeInCells(cl);
  coverStubs(cl);
  if (s.side === "ms") schemeRules(cl);
  addRules(cl);
  return cl.out;
}

/** the question's sides, claimed: its paper, and its scheme where it prints one (pieces, or a head; withHead false:
 *  pieces only) */
export function* claimedSides(ctx: QuestionContext, withHead = true): Generator<Side> {
  const spec = ctx.spec();
  yield ctx.node("side:paper", () => claimSide(ctx, "paper"));
  if (spec.msPieces.length || (withHead && spec.head)) yield ctx.node("side:ms", () => claimSide(ctx, "ms"));
}

/** a heading's title printed in a face drawn as a figure's: the drawn text on its number's line after it (old Higher
 *  Geography's Helvetica "Question 3:  Population Geography"), read as text beside the number as the newer papers'
 *  headings are, not drawn as a picture of the line */
function headingTitle(pg: PageModel, furn: ArrayLike<number> | undefined, sl: Slot): number[] {
  const g = pg.glyphs, base = Math.max(...sl.glyphs.map((k) => g.y[k]!)), out: number[] = [];
  if (!furn) return out;
  for (let k = 0; k < g.n; k++)
    if (furn[k] === Furn.DRAWN_TEXT && !sl.glyphs.includes(k) && Math.abs(g.y[k]! - base) <= TITLE_LINE && g.box[4 * k]! >= sl.box[2]) out.push(k);
  return out;
}
const TITLE_LINE = 0.5;             // pt: a title's glyphs' baselines this close to its number's are on its line

export function claimSide(ctx: QuestionContext, side: "paper" | "ms"): Side {
  const spec = ctx.spec(), printed = side === "paper" ? [...spec.pieces] : [...spec.msPieces];
  if (side === "ms" && spec.head) printed.push({ key: "head", regions: [spec.head], labels: [] });
  const doc = printed[0]?.regions[0]?.doc ?? (side === "paper" ? `${spec.paper}_paper` : `${spec.paper}_ms`);
  const pages = [...new Set(printed.flatMap((p) => p.regions.map((r) => r.page)))].sort((a, b) => a - b);
  const m = ctx.measures(doc), dm = ctx.doc(doc), models = pages.map((p) => ctx.page(doc, p)), claims = new Claims(models, m.furniture);
  const { pieces, same } = mergePieces(printed, printed.length ? sharedGroups(ctx, doc, printed).groups : []);   // (parts whose content crosses their border: one piece)
  const others = side === "paper" ? spec.others.paper : spec.others.ms, members = membership(models, pieces, others);
  let next = side === "paper" ? 1 : ctx.node("side:paper", () => claimSide(ctx, "paper")).next;
  const objs: SlotObj[] = [], titled = new Map<number, Set<number>>();
  for (const sl of slots(ctx, side, same.size ? membership(models, printed, others) : members, printed)) {   // (slots by the parts as printed: each its own part)
    const id = next++;
    objs.push({ ...sl, id });
    for (const k of sl.glyphs) {                      // (a question without parts prints only its total: its marks, the
      const f = m.furniture[sl.page]?.glyph[k];        //  slot's; a slot's text in a face drawn as a figure's, its own:
      if ((sl.kind === "marks" && f === Furn.TOTAL) || f === Furn.DRAWN_TEXT) claims.give(ItemKind.GLYPH, sl.page, k, PAGE, id, Why.SLOT);
    }                                                 //  old Higher Geography's Helvetica "Question 2" and marks)
    claims.claimAll(ItemKind.GLYPH, sl.page, sl.glyphs, id, Why.SLOT);
    if (TRACING) trace(`slots.${sl.kind}`, sl.glyphs.map((k) => glyphSubject(ctx.page(doc, sl.page), k)));
    if (sl.kind === "num" && /\p{L}/u.test(sl.text)) for (const k of headingTitle(ctx.page(doc, sl.page), m.furniture[sl.page]?.glyph, sl)) {
      claims.give(ItemKind.GLYPH, sl.page, k, PAGE, NOBODY);   // (a heading's title in a face drawn as a figure's is text beside
      (titled.get(sl.page) ?? titled.set(sl.page, new Set()).get(sl.page)!).add(k);   //  its number: a heading is no figure)
    }
  }
  for (const pg of models) for (const ids of sectionRows(pg, m.furniture[pg.index]?.glyph, vocabulary(ctx.course))) {   // (a section's
    for (const k of ids) claims.give(ItemKind.GLYPH, pg.index, k, PAGE, NOBODY);   // heading the index left in a region is its
  }                                                 //  content: N5 Graphic Communication 2019 Q6's table row "Section 2")
  const [, part, qn] = /_p(\d+)_q(\d+)$/.exec(spec.id)!;   // (a phrase furniture took, the question's content by hand: index_overrides.json's
  for (const keep of contentAt(indexOverrides(ctx.course), spec.paper, `${part}_${qn}`, side === "paper" ? "paper" : "scheme")) {   //  "content")
    const g = ctx.page(doc, keep.page).glyphs, fu = m.furniture[keep.page]?.glyph, want = keep.text.replace(/\s/g, ""), got: number[] = [];
    const at = Array.from({ length: g.n }, (_, k) => k).filter((k) => fu?.[k] && !isSpace(g.c[k]!) && Math.abs(g.box[4 * k + 1]! - keep.at[0]) < 4 && g.box[4 * k]! >= keep.at[1] - 8)
      .sort((a, b) => g.box[4 * a]! - g.box[4 * b]!);
    for (const k of at) { if (got.map((h) => g.c[h]).join("") === want) break; got.push(k); }
    if (got.map((h) => g.c[h]).join("") !== want) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: ${spec.id}: no furniture "${keep.text}" at page ${keep.page} ${keep.at.join(", ")}`);
    for (const k of got) claims.give(ItemKind.GLYPH, keep.page, k, PAGE, NOBODY);
  }
  for (const [page, m] of members) {                  // (what no piece holds: another question's, or nobody's)
    for (const [kind, of] of [[ItemKind.GLYPH, m.glyph], [ItemKind.DRAWING, m.drawing], [ItemKind.PICTURE, m.picture]] as const) {
      for (let i = 0; i < of.length; i++) if (of[i]! < 0 && claims.owner(kind, page, i) === -1) claims.claim(kind, page, i, PAGE, Why.OUTSIDE);
    }
  }
  const fu = m.furniture, notes = new Map<number, Set<number>>(), drawnText = new Map<number, Set<number>>();
  for (const p of pages) {
    notes.set(p, new Set(Array.from(fu[p]?.glyph ?? [], (w, k) => (w === Furn.WORKING_NOTE ? k : -1)).filter((k) => k >= 0)));
    drawnText.set(p, new Set(Array.from(fu[p]?.glyph ?? [], (w, k) => (w === Furn.DRAWN_TEXT && !titled.get(p)?.has(k) ? k : -1)).filter((k) => k >= 0)));
  }
  const s: Side = { side, doc, pages, pieces, same, claims, members, slots: objs, objects: [], regionOf: new Map(), underlines: new Map(), notes, drawnText, right: m.text.right,
    ruled: ctx.course.config.answer_space === "ruled", boxes: side === "paper" ? boxesAt(indexOverrides(ctx.course), spec.paper, `${part}_${qn}`) : [],
    blanks: side === "paper" ? blanksAt(indexOverrides(ctx.course), spec.paper, `${part}_${qn}`) : [],
    byHand: patchesOf(ctx).filter((p): p is Boxed => boxed(p) && p.side === side && (p.table === false || !!p.add)).map((p) => ({ page: p.page, box: p.box, noTable: p.table === false, add: p.add ?? null, hit: false })),
    mcq: side === "paper" && spec.type === "mcq", formulas: [], next };
  const text = textContext(m, dm.fonts, dm.dirs, ctx.course.options, s.mcq,
    ctx.course.config.unknown_faces === "drawn" ? unknownFaces(dm.fonts, m.profile.body.font ? stem(m.profile.body.font) : null) : undefined);
  const maths = ctx.course.config.formulas === false ? null : { ...mathsContext(m, dm.fonts, (ctx.course.config.code_faces ?? []) as Family[], dm.dirs), style: documentStyle(ctx, doc) };
  pieces.forEach((p, k) => p.regions.forEach((r, rno) => {
    for (const o of claimRegion(s, ctx.ruled(doc, r.page), k, rno, r, text, maths)) { s.objects.push(o); s.regionOf.set(o.id, rno); }
  }));
  return s;
}
