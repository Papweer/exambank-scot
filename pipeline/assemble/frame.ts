// Frames (docs/converter/5_assembly.md, "Frames"): a piece's structure objects placed in its frame, region by region.
//   buildFrame(ctx, s, piece, style) -> FrameIR
// The origin: on a paper, x = 0 is the question-number edge, where a one-digit number starts beside the question's own
// (numberEdge): one for all its pieces, so those on two pages keep their print's places, but a block printed across
// the page over a right-column question, which starts at its own left (ACROSS); on a scheme the region's
// leftmost upright rule; y = 0 is where the first region's first object prints (its top as the layout sets it).
// Regions stack in their printed order: a later one starts a paragraph step below the frame so far (a scheme row run
// on over a page with its table's rule there joins with no gap). The frame is as wide as its column (the paper's text
// edge, the scheme's rightmost rule) and what it holds; as tall as its lowest object. A cell's objects are placed in
// their cell, a figure's labels in their figure. A paper's answer spaces: each run of answer lines or box, and the
// blank under a working note (answerSpaces); a run no space takes, something printed beside it, is drawn as its rules.

import { isAlnum, isSpace } from "../core/chars.ts";
import { hex } from "../core/colours.ts";
import { r2, type Box } from "../core/geom.ts";
import { hasSerifChar, layout } from "../core/site.ts";
import { rise } from "../../site/js/core/frame.js";
import { median } from "../core/stats.ts";
import { paperIndex } from "../index/spec.ts";
import { Furn } from "../measures/furn.ts";
import { TIMES } from "../pdf/faces.ts";
import { asLine, DrawKind } from "../pdf/paths.ts";
import type { QuestionContext } from "../run/context.ts";
import type { Obj, Side, SlotObj, TextObj } from "../structure/region.ts";
import type { Run } from "../structure/runs.ts";
import { WORKING, WORKING_ALONE, type Section, type Style } from "../structure/sections.ts";
import { COLUMN } from "../structure/steps.ts";
import type { CellIR, FrameIR, ObjIR, RegionIR, SlotIR, SpaceIR, SpaceStyle, TableIR, TextIR } from "./ir.ts";
import { RUN_ON } from "./exported.ts";
import type { AnswerRun } from "../structure/answers.ts";

export const SIZE_TOL = 0.05, X0_MIN = 0.1;
export const PITCH = 27.35, TAIL = 24.85, WORKING_MIN = 20.0;   // (the papers' measures)
const ACROSS = 120;                 // pt: a region this far left of the number edge starts at its own left (no frame's labels
                                    // reach 100 pt left of it; a right-column question's shared set-up prints 260 pt left)
const BLANK_MIN = 2 * PITCH; // pt: on a ruled paper, a part's blank with no lines or box in it, shorter than two
                                    // answer lines, is the gap before the next part, not answer space (an answer written
                                    // into the part's own table, code or boxes: N5 CS's "complete" parts, 7-45 pt)

/** a part's blank with no lines or box in it, down to its page's foot, on a paper that rules its answers: the page
 *  ending, no answer space. The part is answered in its own table, diagram, short lines, tick boxes or code, or on the
 *  page opposite (Higher CS 2026 Q10 (b)'s 229 pt under its table, Higher GC 2025 Q5 (b)'s 583 under its two lines), or
 *  goes on overleaf (old AH Biology 2009 Q1 (a)'s table, its question on the next page). Answer space all the same under
 *  a working note, its working's room (Higher Applications of Mathematics 2024 Q1 (b)); where index_overrides.json
 *  gives it ("blank": room to draw in, a flowchart drawn on from its start); under words above it on its page that
 *  name it (SPACE_BELOW: AH Biology's essays, "Answer either A or B in the space below and on Page 25", their space
 *  run to the foot); and in a course whose papers leave their writing space unruled (course.json "blank_answers":
 *  Higher Environmental Science's) */
function pageTurn(ctx: QuestionContext, s: Side, page: number, top: number, foot: number, worked: boolean): boolean {
  return s.ruled && !ctx.course.config.blank_answers && !worked && !s.blanks.includes(page) && foot >= ctx.ixPage(s.doc, page).bottom - 1
    && !s.objects.some((o) => o.kind === "text" && o.page === page && o.box[3] <= top + 1 && SPACE_BELOW.test(wordsOf(o)));
}
const SPACE_BELOW = /\bin\s+the\s+space\s+below\b/i;
const wordsOf = (o: TextObj) => o.section.paras.map((p) => p.runs.map((r) => (r.lb || r.br ? " " : r.s ?? "")).join("")).join(" ");

/** a paper question's x origin, its number's edge: where a one-digit number starts beside its own, its number's right
 *  edge less the paper's one-digit width (numbers end in line, "10." a digit left of "4.": 222 of the 251 parts that
 *  print both); a paper with no one-digit number, its number's left. One origin for every piece of a question on
 *  whatever page, and the same place in every question whatever its digits, column or page layout. Taken as a median
 *  of the paper's numbers, it moved with their mix: by page parity, Higher Chemistry 2022's 63.67 on odd pages and
 *  60.28 on even (a question's marks 3.4 pt apart across its pages); over a part, a two-column page's numbers far from
 *  it (revised Higher Chemistry 2014 P1's "26." 14.7 pt left) and an old paper's grid move with them (reset/grid.ts) */
function numberEdge(ctx: QuestionContext): number {
  return ctx.node("numberEdge", () => {
    const ones = paperIndex(ctx.course, ctx.spec().paper).questions.filter((q) => q.q < 10), n = ctx.spec().number.box;
    return r2(ones.length ? n[2] - median(ones.map((q) => q.box[2] - q.box[0])) : n[0]);
  });
}

type SlotAt = Omit<SlotObj, "kind"> & { kind: "slot"; slot: SlotObj["kind"] };   // (a slot among the objects)
type Placeable = Obj | SlotAt;
interface Placed { o: Placeable; x: number; y: number; w: number; h: number; ir: ObjIR }

/** a text's height as the layout sets it: its last line's baseline and the deepest it draws below it (the face's
 *  descent, a subscript's, a formula's depth: a frame ending on one holds all of it, the original's crop with it) */
export function textHeight(t: Pick<TextIR, "paras" | "w" | "size" | "lf" | "ps">, style: Style): number {
  return layout.textBox(t, style);
}

/** a section's printed lines, as the IR keeps them */
export function printedLines(sec: Section): NonNullable<TextIR["src"]> {
  return { x: sec.x, y: sec.y, lines: sec.lines.map((l) => ({ x0: l.x0, x1: l.x1, top: l.top, bottom: l.bottom, base: l.base, right: l.right })) };
}

/** a scheme's number's printed look where the site's (bold, at the frame's size, in its text's face) is not it: its run's
 *  face, size and weight, b 0 printed regular (old Higher Mathematics 2007-09's large regular "1.06", old Higher
 *  Geography's serif "Question 2:"); a paper's number is the house's, its text re-set */
function numLook(run: Run): NonNullable<SlotIR["look"]> {
  return { ...(run.font ? { font: run.font } : {}), ...(run.size !== undefined ? { size: run.size } : {}), ...(run.b ? {} : { b: 0 as const }) };
}

function slotRun(ctx: QuestionContext, s: Side, sl: SlotAt, style: Style): { run: Run; base: number; size: number } {
  const g = ctx.page(s.doc, sl.page).glyphs, gs = sl.glyphs.filter((k) => g.c[k]!.trim()), fonts = ctx.doc(s.doc).fonts;
  const base = gs.length ? Math.max(...gs.map((k) => g.y[k]!)) : sl.box[3], size = gs.length ? Math.max(...gs.map((k) => g.size[k]!)) : style.size;
  const letters = gs.filter((k) => isAlnum(g.c[k]!));   // (a label's brackets may stand upright round its italic letter)
  // (a scheme's number printed in Times is set in sqa-serif, as its text is: old Higher Geography's "Question 2:")
  const serif = sl.slot === "num" && s.side === "ms" && gs.length > 0 && gs.every((k) => TIMES.includes(fonts[g.font[k]!]!.family)) && [...sl.text].every((c) => isSpace(c) || hasSerifChar(c));
  const run: Run = { s: sl.text, ...(gs.length && gs.every((k) => g.bold[k]) ? { b: 1 as const } : {}), ...(letters.length && letters.every((k) => g.italic[k] || g.slant[k]) ? { i: 1 as const } : {}),
    ...(Math.abs(size - style.size) > SIZE_TOL ? { size: r2(size) } : {}), ...(serif ? { font: "serif" as const } : {}) };
  return { run, base, size };
}

/** an object at its printed place (page coordinates), its IR with x and y still the page's */
function place(ctx: QuestionContext, s: Side, o: Placeable, style: Style, byId: Map<number, Placeable>, region: number): Placed | null {
  const printed = { region, page: o.page, box: o.box };
  switch (o.kind) {
    case "text": {
      const h = textHeight(o.section, style);
      return { o, x: o.section.x, y: o.section.y, w: o.section.w, h, ir: { t: "text", id: o.id, printed, x: o.section.x, y: o.section.y, w: o.section.w, h,
        paras: o.section.paras.map((p) => ({ ...p, runs: p.runs.map((r) => ({ ...r })) })), ...(o.section.rot !== undefined ? { rot: o.section.rot } : {}), ...(o.section.ps !== undefined ? { ps: o.section.ps } : {}), ...(o.section.lf !== undefined ? { lf: o.section.lf } : {}), src: printedLines(o.section) } };
    }
    case "slot": {
      const { run, base, size } = slotRun(ctx, s, o, style), y = base - layout.first([run], style), h = base - y + 0.25 * size;
      return { o, x: o.box[0], y, w: 0, h, ir: { t: "slot", id: o.id, printed, x: o.box[0], y, w: 0, h, k: o.slot, fill: run,
        ...(o.slot !== "num" ? { part: o.part } : {}), ...(o.steps ? { steps: o.steps } : {}), ...(o.form ? { form: o.form } : {}),
        ...(o.slot === "num" && s.side === "ms" ? { look: numLook(run) } : {}) } };
    }
    case "table": {
      const xs = o.grid.xs, ys = o.grid.ys, w = xs[xs.length - 1]! - xs[0]!, h = ys[ys.length - 1]! - ys[0]!;
      const cells: CellIR[] = o.grid.cells.map((cl, k) => ({ r: cl.r, c: cl.c, ...(cl.rs > 1 ? { rs: cl.rs } : {}), ...(cl.cs > 1 ? { cs: cl.cs } : {}),
        children: o.children[k]!.map((id) => byId.get(id)).filter((c): c is Placeable => !!c).map((c) => place(ctx, s, c, style, byId, region)).filter((p): p is Placed => !!p)
          .map((p) => ({ ...p.ir, x: r2(p.x - xs[cl.c]!), y: r2(p.y - ys[cl.r]!) }) as ObjIR) }));
      return { o, x: xs[0]!, y: ys[0]!, w, h, ir: { t: "table", id: o.id, printed, x: xs[0]!, y: ys[0]!, w, h, cols: xs.slice(1).map((v, i) => r2(v - xs[i]!)), rows: ys.slice(1).map((v, i) => r2(v - ys[i]!)), cells, rules: o.grid.rules, stroke: o.grid.stroke } };
    }
    case "figure": {
      const [x0, y0, x1, y1] = o.box, labels = o.labels.map((id) => byId.get(id)).filter((c): c is Placeable => !!c).map((c) => place(ctx, s, c, style, byId, region)).filter((p): p is Placed => !!p);
      const img = [o.cluster[0] - 1, o.cluster[1] - 1, o.cluster[2] + 1, o.cluster[3] + 1];
      const children: ObjIR[] = [{ t: "img", id: -1, printed: { ...printed, box: img as unknown as Box }, x: r2(img[0]! - x0), y: r2(img[1]! - y0), w: r2(img[2]! - img[0]!), h: r2(img[3]! - img[1]!), src: "" },
        ...labels.map((p) => ({ ...p.ir, x: r2(p.x - x0), y: r2(p.y - y0) }) as ObjIR)];
      return { o, x: x0, y: y0, w: x1 - x0, h: y1 - y0, ir: { t: "group", role: "figure", id: o.id, printed, x: x0, y: y0, w: x1 - x0, h: y1 - y0, children, figure: o.id,
        ...(o.far.length ? { far: true } : {}), ...(o.long.length ? { long: true } : {}) } };
    }
    case "shape": {
      const pg = ctx.page(s.doc, o.page), h = pg.drawings.kind[o.drawing] === DrawKind.H, [x0, y0, x1, y1] = o.box;
      const x = h ? x0 : (x0 + x1) / 2, y = h ? (y0 + y1) / 2 : y0, w = h ? x1 - x0 : 0, hh = h ? 0 : y1 - y0;
      return { o, x, y, w, h: hh, ir: { t: "shape", k: "line", id: o.id, printed, x, y, w, h: hh, stroke: r2(o.width), ...(o.colour > 0 ? { color: hex(o.colour) } : {}), ...(o.dash ? { dash: 1 } : {}), ...(o.cap ? { cap: o.cap } : {}) } };
    }
    default: return null;                             // (answer spaces and working notes: buildFrame's)
  }
}

/** how a run of answer lines or a box is drawn, from its space's top and height and its frame's x origin */
export function spaceStyle(run: AnswerRun, top: number, h: number, fx: number): SpaceStyle {
  const x0 = r2(run.x0 - fx), x1 = r2(run.x1 - fx);
  if (run.k === "box") return { k: "box", top: r2(run.top - top), pad: r2(Math.max(0, top + h - run.bottom)), x0, x1 };
  const ys = run.ys, pitch = ys.length > 1 ? (ys[ys.length - 1]! - ys[0]!) / (ys.length - 1) : PITCH;
  return { k: "lines", first: r2(ys[0]! - top), pitch: r2(pitch), x0, x1 };
}

interface Found { run: AnswerRun | null; y: number; h: number; note: number | null; end: number; trailing: boolean; atEnd: boolean }

/** a region's answer spaces: each run of lines or box, and the blank under a working
 *  note, with what lies above and below it: the part's own space when nothing follows in the piece (trailing), else a
 *  space inside the piece from a gap under the content above (or its note) to the content below, nothing beside it */
function answerSpaces(placed: readonly { y: number; h: number }[], marks: { run: AnswerRun | null; top: number; bottom: number; note: number | null }[], rect: Box, more: boolean, gap: number): Found[] {
  const out: Found[] = [], ends = (o: { y: number; h: number }) => o.y + o.h;
  for (const r of [...marks].sort((a, b) => a.top - b.top)) {
    const above = Math.max(rect[1], ...placed.filter((o) => ends(o) <= r.top + 1).map(ends));
    const belows = placed.filter((o) => o.y >= r.bottom - 1).map((o) => o.y), below = belows.length ? Math.min(...belows) : null;
    const end = r.run ? r.bottom + Math.min(Math.max(0, rect[3] - r.bottom), TAIL) : rect[3];
    if (below === null && !more) { if (r.run) out.push({ run: r.run, y: 0, h: 0, note: null, end, trailing: true, atEnd: false }); continue; }
    if (r.run && placed.some((o) => o.y < r.bottom && ends(o) > r.top)) continue;   // (inside the piece, something printed across its
                                                      //  own rows, however little: beside it, not above or below; N5 Engineering Science 2018 Q17's
                                                      //  "energy out" line, level with "energy in"'s. A part's last run keeps its space: a unit
                                                      //  after it, "____ kDa", is its own)
    const foot = below ?? end;
    if ((!r.run && foot - above < WORKING_MIN) || placed.some((o) => o.y < foot - 1 && ends(o) > above + 1)) continue;
    const lead = r.note !== null ? 0 : Math.min(gap, (foot - above) / 2);
    out.push({ run: r.run, y: above + lead, h: foot - above - lead, note: r.note, end, trailing: false, atEnd: below === null });
  }
  return out;
}

const OUTSIDE = 3;                  // pt: content this far left of a scheme frame's leftmost rule stands outside it

/** a marking row running on to the next page, its "(continued)" band left out over the region's top: the table over the
 *  join loses its foot rule, and its last row runs down to the table under it, their uprights meeting (N5 History
 *  2014 P2 Q3's scheme: the page's foot rule across the row at the join, its uprights 0.9 pt apart); but over a column
 *  whose content ends on the foot, where the rule closes a nested table too (2014 P6 Q2's) */
function runOnTables(ctx: QuestionContext, s: Side, regions: readonly { page: number; rect: Box }[], objects: ObjIR[], starts: readonly number[]): void {
  const foot = (t: TableIR) => t.y + t.rows.reduce((a, b) => a + b, 0);
  for (let rno = 1; rno < regions.length; rno++) {
    const r = regions[rno]!, band = ctx.measures(s.doc).furniture[r.page]!.continued;
    let carried = false;
    for (let k = 0; k < band.length; k += 2) if (Math.abs(band[k + 1]! - r.rect[1]) <= RUN_ON) carried = true;
    if (!carried) continue;
    const above = objects.slice(starts[rno - 1], starts[rno]).filter((o): o is TableIR => o.t === "table");
    const below = objects.slice(starts[rno], starts[rno + 1] ?? objects.length).filter((o): o is TableIR => o.t === "table");
    if (!above.length || !below.length) continue;
    const upper = above.reduce((a, b) => (foot(b) > foot(a) ? b : a)), lower = below.reduce((a, b) => (b.y < a.y ? b : a)), gap = lower.y - foot(upper);
    if (gap < -RUN_ON || gap > RUN_ON) continue;
    const end = foot(upper), last = upper.rows.length - 1, closed = new Set<number>();   // (columns whose content ends on the
    for (const c of upper.cells) {                                                     //  foot: a nested table's own foot rule,
      const top = upper.y + upper.rows.slice(0, c.r).reduce((a, b) => a + b, 0);       //  printed as one with the page's: kept,
      if (c.r + (c.rs ?? 1) - 1 === last && c.children.some((k) => Math.abs(top + k.y + k.h - end) <= RUN_ON))   //  2014 P6 Q2)
        for (let j = c.c; j < c.c + (c.cs ?? 1); j++) closed.add(j);
    }
    const kept = upper.rules.h.flatMap((h): number[][] => {
      if (h[0] !== upper.rows.length) return [h];
      const out: number[][] = [];
      for (let j = h[1]!; j < h[2]!; j++) if (closed.has(j)) { const prev = out.at(-1); if (prev && prev[2] === j) prev[2] = j + 1; else out.push([h[0], j, j + 1, ...h.slice(3)]); }
      return out;
    });
    upper.rules = { ...upper.rules, h: kept };
    upper.runOn = true;
    upper.rows = [...upper.rows.slice(0, -1), r2(upper.rows.at(-1)! + Math.max(0, gap))];
  }
}

export function buildFrame(ctx: QuestionContext, s: Side, piece: number, style: Style): FrameIR {
  const slots: SlotAt[] = s.slots.map((sl) => ({ ...sl, kind: "slot", slot: sl.kind }));
  const p = s.pieces[piece]!, byId = new Map<number, Placeable>([...s.objects.map((o) => [o.id, o] as const), ...slots.map((sl) => [sl.id, sl] as const)]);
  const inside = new Set(s.objects.flatMap((o) => (o.kind === "table" ? o.children.flat() : o.kind === "figure" ? o.labels : [])));
  const edge = s.side === "paper" ? numberEdge(ctx) : 0;
  const regions: RegionIR[] = [], objects: ObjIR[] = [], spaces: SpaceIR[] = [];
  let w: number | null = null, bottom = 0, ruledFoot = -1, space = 0, ruled: SpaceStyle | null = null;
  const texty = p.regions.map((_, rno) => s.objects.some((o) => o.piece === piece && s.regionOf.get(o.id) === rno && o.kind === "text"));
  const uprights = s.side === "paper" ? [] : p.regions.map((r) => {   // (each region's; one with none, on the page its row runs on to, has
    const ds = ctx.page(s.doc, r.page).drawings, vs: Box[] = [], fu = ctx.measures(s.doc).furniture[r.page]!;   //  its row's: AH History's schemes rule
    for (let d = 0; d < ds.n; d++) {                                  //  a row's first page only)
      const b = ds.box.subarray(4 * d, 4 * d + 4);
      if (ds.kind[d] === DrawKind.V && fu.drawing[d] !== Furn.REVISION_BAR && r.rect[0] - 1 <= b[0]! && b[0]! <= r.rect[2] + 1 && b[1]! < r.rect[3] && b[3]! > r.rect[1]) vs.push([b[0]!, b[1]!, b[2]!, b[3]!]);
    }
    return vs;
  });
  const starts: number[] = [];                      // (each region's first object)
  p.regions.forEach((r, rno) => {
    starts.push(objects.length);
    const ds = ctx.page(s.doc, r.page).drawings, rect = r.rect;
    const mine: Placeable[] = s.objects.filter((o) => o.piece === piece && s.regionOf.get(o.id) === rno && !inside.has(o.id));
    for (const sl of slots) {                         // (a slot to the piece and region holding it, unless a cell has it)
      if (inside.has(sl.id) || sl.page !== r.page) continue;
      const k = s.members.get(sl.page)?.glyph[sl.glyphs[0]!] ?? -1, cx = (sl.box[0] + sl.box[2]) / 2, cy = (sl.box[1] + sl.box[3]) / 2;
      if (k === piece && rect[0] - 1.5 <= cx && cx <= rect[2] + 1.5 && rect[1] - 1.5 <= cy && cy <= rect[3] + 1.5) mine.push(sl);
    }
    const placed = mine.map((o) => place(ctx, s, o, style, byId, rno)).filter((x): x is Placed => !!x);
    let fx: number, right: number;
    if (s.side === "paper") {
      const left = placed.length ? Math.min(...placed.map((q) => q.x)) : edge;
      fx = edge - left > ACROSS ? left : edge;        // (a block printed across the page, a right-column question's set-up)
      right = Math.min(s.right[(r.page % 2) as 0 | 1] ?? rect[2], rect[2]);   // (a column's: a two-column paper's left question ends at its gutter)
    } else {
      const vs = uprights[rno]!.length ? uprights[rno]! : uprights.slice(0, rno).reverse().find((u) => u.length) ?? uprights.slice(rno + 1).find((u) => u.length) ?? [];
      const rule = vs.length ? Math.min(...vs.map((v) => v[0])) : rect[0];
      fx = placed.some((q) => q.x < rule - OUTSIDE) ? rect[0] : rule;   // (no edge with content printed left of it: a box of codes in the row, old Higher
      right = vs.length ? Math.max(...vs.map((v) => v[2])) : rect[2];   //  Mathematics 2007 MS, whose next row, with no rule, starts at the page's edge)
    }
    // (its top the highest it draws: a formula on a text's first line rising past the line's top, a figure's label's
    //  in its group, the core's rise: old AH Mathematics 2011 Q4 (b)'s matrix into (a)'s, N5 Mathematics 2021 Q15's
    //  16^(3/2) atop its page, old N5 Mathematics 2019 P1 Q10's vectors in its figure)
    const top = (q: Placed) => q.y - rise(q.ir as never, style);
    const fy = placed.length ? Math.min(...placed.map(top)) : rect[1];
    const widest = placed.length ? Math.max(...placed.map((q) => q.x + q.w)) : right;
    w = Math.max(w ?? 0, Math.max(right, widest) - fx);   // (every region's: a shared stem's first region may hold only narrow
                                                         //  content, N5 Chemistry 2020 Q10's)
    let dy = rno === 0 ? 0 : r2(bottom + style.ps + style.lf * style.size - style.size);
    if (rno && s.side === "ms" && Math.abs(ruledFoot - bottom) < 1 && placed.some((q) => (q.ir.t === "table" || q.ir.t === "shape") && Math.abs(q.y - fy) < 1)) dy = r2(bottom);
    regions.push({ doc: s.doc, page: r.page, rect: [r2(rect[0]), r2(rect[1]), r2(rect[2]), r2(rect[3])], dy, at: [r2(fx), r2(fy)] });
    if (s.side === "paper") {                         // (the answer space it leaves, and its spaces inside the piece)
      // (a mark printed beside a part's answer lines, the old layout's on its last line: the part's mark at the foot of
      //  the text above them, as the current layout prints it, so the lines are its answer space, old Higher Biology
      //  2014 Q10 (b))
      const runs = s.objects.filter((o): o is Extract<Obj, { kind: "space" }> => o.kind === "space" && o.piece === piece && s.regionOf.get(o.id) === rno).map((o) => o.run);
      const isMark = (o: Placed) => o.o.kind === "slot" && o.o.slot === "marks", oldLayout = ctx.course.series(s.doc).layout !== "current";
      for (const q of placed) {
        if (!isMark(q)) continue;
        const cy = q.y + q.h / 2, run = runs.find((u) => u.top - q.h <= cy && cy <= u.bottom + q.h && q.x >= u.x1 - 2);
        const rest = placed.filter((o) => o !== q && !isMark(o));
        if (run) {
          const above = rest.filter((o) => o.y + o.h <= run.top + 1).map((o) => o.y + o.h);
          if (above.length) q.y = Math.max(...above) - q.h;
        } else if (oldLayout && rest.length && rest.every((o) => o.y + o.h <= q.y + 1)) {
          const foot = Math.max(...rest.map((o) => o.y + o.h));   // (a blank printed for the answer, no lines, its mark at its foot: the old layout's, Higher
          if (q.y - foot >= WORKING_MIN) q.y = foot - q.h;        //  Chemistry's: at the foot of the text above it too, so the blank is the part's space)
        }
      }
      const lowest = placed.length ? Math.max(...placed.map((q) => q.y + q.h)) : rect[1], text = (o: TextObj) => o.section.paras.map((pp) => pp.runs.map((x) => x.s ?? "").join("")).join(" ").trim();
      const marks: { run: AnswerRun | null; top: number; bottom: number; note: number | null }[] = [];
      for (const o of s.objects) if (o.piece === piece && s.regionOf.get(o.id) === rno) {
        if (o.kind === "space") marks.push({ run: o.run, top: o.run.top, bottom: o.run.bottom, note: null });
        if (o.kind === "note") marks.push({ run: null, top: o.box[3], bottom: o.box[3], note: null });
      }
      for (const q of placed) if (q.o.kind === "text" && WORKING.test(text(q.o))) marks.push({ run: null, top: q.y + q.h, bottom: q.y + q.h, note: WORKING_ALONE.test(text(q.o)) ? q.y : null });
      const found = answerSpaces(placed, marks, rect, texty.slice(rno + 1).some(Boolean), style.size), used = new Set(found.map((f) => f.run));
      for (const o of s.objects) if (o.kind === "space" && o.piece === piece && s.regionOf.get(o.id) === rno && !used.has(o.run)) {
        for (const d of o.items) {                    // (a run no space takes, something printed beside it: its rules drawn as
          if (ds.kind[d] === DrawKind.SHAPE) continue;   //  printed, AH GC 2026 Q3's answer cells beside their drawings)
          const b: Box = [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
          const q = place(ctx, s, { id: o.id, kind: "shape", piece, page: r.page, box: b, drawing: d, ...asLine(ds, d) }, style, byId, rno);
          if (q) placed.push(q);
        }
      }
      const endMid = found.find((f) => f.atEnd), trail = found.find((f) => f.trailing);
      const turn = !trail && pageTurn(ctx, s, r.page, lowest, rect[3], marks.some((m) => !m.run && m.bottom >= lowest - 1));
      if (!endMid && !(ruled && !placed.length) && !turn) space += Math.max(0, (trail ? trail.end : rect[3]) - lowest);
      for (const f of found) {
        if (f.trailing) { ruled ??= spaceStyle(f.run!, lowest, f.end - lowest, fx); continue; }
        spaces.push({ y: r2(f.y - fy + dy), h: r2(f.h), ...(f.note !== null ? { note: r2(f.note - fy + dy) } : {}), ...(f.run ? spaceStyle(f.run, f.y, f.h, fx) : { k: "blank" as const }) });
      }
      if (endMid) bottom = Math.max(bottom, endMid.y - fy + dy + endMid.h);
    }
    for (const q of [...placed].sort((a, b) => a.y - b.y || a.x - b.x)) {
      const ir = { ...q.ir, x: r2(q.x - fx), y: r2(q.y - fy + dy) } as ObjIR;
      bottom = Math.max(bottom, ir.y + q.h);
      if (ir.t === "table" || ir.t === "shape") ruledFoot = Math.max(ruledFoot, ir.y + q.h);
      objects.push(ir);
    }
  });
  if (s.side === "ms") runOnTables(ctx, s, p.regions, objects, starts);
  const left = Math.min(0, ...objects.map((o) => o.x));
  if (s.side === "paper" && s.ruled && !ruled && space < BLANK_MIN) space = 0;   // (a blank too small to write in, unruled)
  if (s.side === "paper" && ctx.spec().answerPages) { space = 0; ruled = null; }   // (answered on the answer pages after the
                                                    //  paper's questions, G17: no space on its own, Environmental Science's)
  const column = s.side === "paper" && p.regions.every((r) => r.rect[2] - r.rect[0] < COLUMN * ctx.page(s.doc, r.page).w);
  return { side: s.side, key: p.key, regions, w: r2(w ?? 0), h: r2(bottom), ...(left < -X0_MIN ? { x0: r2(left) } : {}), ...(column ? { column: true as const } : {}), objects,
    ...(s.side === "paper" ? { space: r2(space) } : {}), ...(ruled ? { spaceStyle: ruled } : {}), ...(spaces.length ? { spaces } : {}) };
}

