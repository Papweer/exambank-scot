// Frames (docs/converter/5_assembly.md, "Frames"): a piece's structure objects placed in its frame, region by region.
//   buildFrame(ctx, s, piece, style) -> FrameIR
// The origin: on a paper, x = 0 is the question-number edge (the median left of the paper's question numbers on pages
// of its parity, in the region's column: a two-column paper's right column has its own; on a parity none starts on,
// the other's moved as the text column is), on a scheme the region's
// leftmost upright rule; y = 0 is where the first region's first object prints (its top as the layout sets it).
// Regions stack in their printed order: a later one starts a paragraph step below the frame so far (a scheme row run
// on over a page with its table's rule there joins with no gap). The frame is as wide as its column (the paper's text
// edge, the scheme's rightmost rule) and what it holds; as tall as its lowest object. A cell's objects are placed in
// their cell, a figure's labels in their figure. A paper's answer spaces: each run of answer lines or box, and the
// blank under a working note (answerSpaces); a run no space takes, something printed beside it, is drawn as its rules.

import { hex } from "../core/colours.ts";
import { r2, type Box } from "../core/geom.ts";
import { layout } from "../core/site.ts";
import { clusters, median } from "../core/stats.ts";
import { readIndex } from "../index/write.ts";
import { asLine, DrawKind } from "../pdf/paths.ts";
import type { QuestionContext } from "../run/context.ts";
import type { Obj, Side, SlotObj, TextObj } from "../structure/region.ts";
import type { Run } from "../structure/runs.ts";
import { WORKING, WORKING_ALONE, type Section, type Style } from "../structure/sections.ts";
import type { CellIR, FrameIR, ObjIR, RegionIR, SpaceIR, SpaceStyle, TextIR } from "./ir.ts";
import type { AnswerRun } from "../structure/answers.ts";

export const SIZE_TOL = 0.05, X0_MIN = 0.1;
export const PITCH = 27.35, TAIL = 24.85, WORKING_MIN = 20.0;   // (answers.py's and assemble.py's: the papers' measures)

/** the paper's question-number edges per page parity: each column's median left of its questions' numbers (a
 *  two-column paper's numbers COLUMN_GAP pt apart or more are two columns), left to right */
export function numberX(ctx: QuestionContext): Partial<Record<0 | 1, number[]>> {
  return ctx.node("numberX", () => {
    const file = readIndex(ctx.course, ctx.spec().paper)!, xs: [number[], number[]] = [[], []];
    for (const q of file.questions) xs[(q.page % 2) as 0 | 1].push(q.box[0]);
    const out: Partial<Record<0 | 1, number[]>> = {};
    for (const p of [0, 1] as const) if (xs[p].length) out[p] = clusters(xs[p], COLUMN_GAP).map((c) => r2(median(c)));
    return out;
  });
}
export const COLUMN_GAP = 100;      // pt
/** the edge of a region's column: the first at or right of its left, else the last */
const columnEdge = (edges: readonly number[], left: number): number => edges.find((x) => x >= left - 1.5) ?? edges[edges.length - 1]!;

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

function slotRun(ctx: QuestionContext, s: Side, sl: SlotAt, style: Style): { run: Run; base: number; size: number } {
  const g = ctx.page(s.doc, sl.page).glyphs, gs = sl.glyphs.filter((k) => g.c[k]!.trim());
  const base = gs.length ? Math.max(...gs.map((k) => g.y[k]!)) : sl.box[3], size = gs.length ? Math.max(...gs.map((k) => g.size[k]!)) : style.size;
  const run: Run = { s: sl.text, ...(gs.length && gs.every((k) => g.bold[k]) ? { b: 1 as const } : {}), ...(Math.abs(size - style.size) > SIZE_TOL ? { size: r2(size) } : {}) };
  return { run, base, size };
}

/** an object at its printed place (page coordinates), its IR with x and y still the page's */
function place(ctx: QuestionContext, s: Side, o: Placeable, style: Style, byId: Map<number, Placeable>, region: number): Placed | null {
  const printed = { region, page: o.page, box: o.box };
  switch (o.kind) {
    case "text": {
      const h = textHeight(o.section, style);
      return { o, x: o.section.x, y: o.section.y, w: o.section.w, h, ir: { t: "text", id: o.id, printed, x: o.section.x, y: o.section.y, w: o.section.w, h,
        paras: o.section.paras.map((p) => ({ ...p, runs: p.runs.map((r) => ({ ...r })) })), ...(o.section.rot !== undefined ? { rot: o.section.rot } : {}), ...(o.section.ps !== undefined ? { ps: o.section.ps } : {}), src: printedLines(o.section) } };
    }
    case "slot": {
      const { run, base, size } = slotRun(ctx, s, o, style), y = base - layout.first([run], style), h = base - y + 0.25 * size;
      return { o, x: o.box[0], y, w: 0, h, ir: { t: "slot", id: o.id, printed, x: o.box[0], y, w: 0, h, k: o.slot, fill: run,
        ...(o.slot !== "num" ? { part: o.part } : {}), ...(o.steps ? { steps: o.steps } : {}) } };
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

/** a region's answer spaces (assemble.py's _answer_spaces): each run of lines or box, and the blank under a working
 *  note, with what lies above and below it: the part's own space when nothing follows in the piece (trailing), else a
 *  space inside the piece from a gap under the content above (or its note) to the content below, nothing beside it */
function answerSpaces(placed: readonly { y: number; h: number }[], marks: { run: AnswerRun | null; top: number; bottom: number; note: number | null }[], rect: Box, more: boolean, gap: number): Found[] {
  const out: Found[] = [], ends = (o: { y: number; h: number }) => o.y + o.h;
  for (const r of [...marks].sort((a, b) => a.top - b.top)) {
    const above = Math.max(rect[1], ...placed.filter((o) => ends(o) <= r.top + 1).map(ends));
    const belows = placed.filter((o) => o.y >= r.bottom - 1).map((o) => o.y), below = belows.length ? Math.min(...belows) : null;
    const end = r.run ? r.bottom + Math.min(Math.max(0, rect[3] - r.bottom), TAIL) : rect[3];
    if (below === null && !more) { if (r.run) out.push({ run: r.run, y: 0, h: 0, note: null, end, trailing: true, atEnd: false }); continue; }
    const foot = below ?? end;
    if ((!r.run && foot - above < WORKING_MIN) || placed.some((o) => o.y < foot - 1 && ends(o) > above + 1)) continue;
    const lead = r.note !== null ? 0 : Math.min(gap, (foot - above) / 2);
    out.push({ run: r.run, y: above + lead, h: foot - above - lead, note: r.note, end, trailing: false, atEnd: below === null });
  }
  return out;
}

export function buildFrame(ctx: QuestionContext, s: Side, piece: number, style: Style): FrameIR {
  const slots: SlotAt[] = s.slots.map((sl) => ({ ...sl, kind: "slot", slot: sl.kind }));
  const p = s.pieces[piece]!, byId = new Map<number, Placeable>([...s.objects.map((o) => [o.id, o] as const), ...slots.map((sl) => [sl.id, sl] as const)]);
  const inside = new Set(s.objects.flatMap((o) => (o.kind === "table" ? o.children.flat() : o.kind === "figure" ? o.labels : [])));
  const numbers = s.side === "paper" ? numberX(ctx) : {};
  const regions: RegionIR[] = [], objects: ObjIR[] = [], spaces: SpaceIR[] = [];
  let w: number | null = null, bottom = 0, ruledFoot = -1, space = 0, ruled: SpaceStyle | null = null;
  const texty = p.regions.map((_, rno) => s.objects.some((o) => o.piece === piece && s.regionOf.get(o.id) === rno && o.kind === "text"));
  p.regions.forEach((r, rno) => {
    const pg = ctx.page(s.doc, r.page), ds = pg.drawings, rect = r.rect;
    const mine: Placeable[] = s.objects.filter((o) => o.piece === piece && s.regionOf.get(o.id) === rno && !inside.has(o.id));
    for (const sl of slots) {                         // (a slot to the piece and region holding it, unless a cell has it)
      if (inside.has(sl.id) || sl.page !== r.page) continue;
      const k = s.members.get(sl.page)?.glyph[sl.glyphs[0]!] ?? -1, cx = (sl.box[0] + sl.box[2]) / 2, cy = (sl.box[1] + sl.box[3]) / 2;
      if (k === piece && rect[0] - 1.5 <= cx && cx <= rect[2] + 1.5 && rect[1] - 1.5 <= cy && cy <= rect[3] + 1.5) mine.push(sl);
    }
    const placed = mine.map((o) => place(ctx, s, o, style, byId, rno)).filter((x): x is Placed => !!x);
    let fx: number, right: number;
    if (s.side === "paper") {                         // (a parity no question starts on: the other's edge, moved as its
      const par = (r.page % 2) as 0 | 1, other = (1 - par) as 0 | 1;   //  text column is, N5 GC 2023 Q1 (d) going on over the page)
      const shift = s.right[par] !== undefined && s.right[other] !== undefined ? s.right[par]! - s.right[other]! : 0;
      fx = numbers[par] ? columnEdge(numbers[par]!, rect[0]) : numbers[other] ? r2(columnEdge(numbers[other]!, rect[0] - shift) + shift) : rect[0];
      right = Math.min(s.right[par] ?? rect[2], rect[2]);   // (a column's: a two-column paper's left question ends at its gutter)
    } else {
      const vs: Box[] = [];
      for (let d = 0; d < ds.n; d++) {
        const b = ds.box.subarray(4 * d, 4 * d + 4);
        if (ds.kind[d] === DrawKind.V && rect[0] - 1 <= b[0]! && b[0]! <= rect[2] + 1 && b[1]! < rect[3] && b[3]! > rect[1]) vs.push([b[0]!, b[1]!, b[2]!, b[3]!]);
      }
      fx = vs.length ? Math.min(...vs.map((v) => v[0])) : rect[0];
      right = vs.length ? Math.max(...vs.map((v) => v[2])) : rect[2];
    }
    const fy = placed.length ? Math.min(...placed.map((q) => q.y)) : rect[1];
    const widest = placed.length ? Math.max(...placed.map((q) => q.x + q.w)) : right;
    w = Math.max(w ?? 0, Math.max(right, widest) - fx);   // (every region's: a shared stem's first region may hold only narrow
                                                         //  content, N5 Chemistry 2020 Q10's)
    let dy = rno === 0 ? 0 : r2(bottom + style.ps + style.lf * style.size - style.size);
    if (rno && s.side === "ms" && Math.abs(ruledFoot - bottom) < 1 && placed.some((q) => (q.ir.t === "table" || q.ir.t === "shape") && Math.abs(q.y - fy) < 1)) dy = r2(bottom);
    regions.push({ doc: s.doc, page: r.page, rect: [r2(rect[0]), r2(rect[1]), r2(rect[2]), r2(rect[3])], dy, at: [r2(fx), r2(fy)] });
    if (s.side === "paper") {                         // (the answer space it leaves, and its spaces inside the piece)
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
      if (!endMid && !(ruled && !placed.length)) space += Math.max(0, (trail ? trail.end : rect[3]) - lowest);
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
  const left = Math.min(0, ...objects.map((o) => o.x));
  return { side: s.side, key: p.key, regions, w: r2(w ?? 0), h: r2(bottom), ...(left < -X0_MIN ? { x0: r2(left) } : {}), objects,
    ...(s.side === "paper" ? { space: r2(space) } : {}), ...(ruled ? { spaceStyle: ruled } : {}), ...(spaces.length ? { spaces } : {}) };
}

