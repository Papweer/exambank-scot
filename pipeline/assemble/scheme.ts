// Scheme frames (docs/converter/5_assembly.md, "Scheme frames"): a question's marking frames with their max marks, and
// the header band.
//   schemeFrames(ctx, ms, style) -> { frames, head }
// A frame's `marks`: its max mark (the first marks slot in the page's Max mark column, else its first), else the
// index's marks for its part (spec.parts), else the paper's (its marks slots summed); a question marked whole falls
// back on its total. Marks in the column by line adding up to the part's marks (the index's) make its max mark. The
// scheme shows a frame's mark in its max mark slot (scheme.js's filled()), so every marks slot printing something else
// (a line's mark in a scheme marking each line, the max mark of marks by line) is its printed text. The header band
// is the index's head region as one more frame: its shading as rect shapes, its rules as lines, its titles as texts,
// from its leftmost rule.
//   headSections(ctx, ms, style) -> the header band's titles, as printed (the layout check reads them too)

import { hex } from "../core/colours.ts";
import { centreAt, r2, type Box } from "../core/geom.ts";
import { layout } from "../core/site.ts";
import { asLine, DrawKind } from "../pdf/paths.ts";
import type { QuestionContext } from "../run/context.ts";
import { claimSide, type Side } from "../structure/region.ts";
import { textContext } from "../structure/style.ts";
import { buildSections, lineRecords, type Section, type Style, type TextCtx } from "../structure/sections.ts";
import { uprightBox } from "../text/chunks.ts";
import { buildFrame, printedLines } from "./frame.ts";
import { objectsOf, type FrameIR, type ObjIR, type SlotIR, type TextIR } from "./ir.ts";
import { schemeGrid } from "../index/schemegrid.ts";
import { trace, TRACING } from "../core/trace.ts";

export const markText = (s: string) => s.trim().replace(/[•●+]+$/, "").trim();

/** a marks slot set as the text it printed (a mark the frame does not show in its slot: as printed), in place */
export function slotAsText(list: ObjIR[], slot: SlotIR, style: Style): void {
  const run = { ...slot.fill, s: slot.fill.s ?? "" }, w = r2(layout.textWidth(run.s, run.b ? "Bold" : "Regular", (run.size as number | undefined) ?? style.size) + 1);
  const b = slot.printed.box, text: TextIR = { t: "text", id: slot.id, printed: slot.printed, x: slot.x, y: slot.y, w, h: slot.h, paras: [{ runs: [run] }], mark: true,
    src: { x: b[0], y: b[1], lines: [{ x0: b[0], x1: b[2], top: b[1], bottom: b[3], base: b[3], right: null }] } };
  list[list.indexOf(slot)] = text;
}

export interface SchemeFrame extends FrameIR { marks: string | null }

/** a mark printed with its marking point's bullet after it, "2•" in old Higher Physics 2007-14 schemes' "Inner Margin",
 *  "2●" in 2015's: no slot (the index reads digits alone), the text its row's mark as printed, each glyph's face, size
 *  and weight kept (2013's bold 2 and regular bullet, 2008's the other way round) */
const BULLETED = /^\p{Nd}{1,2}[•●]$/u;

/** every marks slot of a frame's objects, in reading order, with the list holding it */
export function marksSlots(objs: ObjIR[], out: { slot: SlotIR; list: ObjIR[]; abs: number }[] = [], ox = 0): typeof out {
  for (const o of objs) {
    if (o.t === "slot" && o.k === "marks") out.push({ slot: o, list: objs, abs: ox + o.x });
    if (o.t === "table") {
      let x = ox + o.x;
      const xs = [x]; for (const w of o.cols) xs.push((x += w));
      for (const c of o.cells) marksSlots(c.children, out, xs[c.c]!);
    }
    if (o.t === "group") marksSlots(o.children, out, ox + o.x);
  }
  return out;
}

/** the mark a slot's printed text gives: its number, bracketed or not ("(3)"), or its steps summed ("2,2": 4); null for
 *  anything else */
export function markNumber(s: string): number | null {
  const t = markText(s).replace(/^\(|\)$/g, "");
  return /^\d{1,2}(?:,\d{1,2})*$/.test(t) ? t.split(",").reduce((a, n) => a + Number(n), 0) : null;
}

/** the paper's mark for a part: its marks slots' numbers summed ("2,2": 4), or null */
function printed(slots: readonly SlotIR[]): string | null {
  if (!slots.length) return null;
  let total = 0;
  for (const s of slots) {
    const n = markNumber(s.fill.s ?? "");
    if (n === null) return null;
    total += n;
  }
  return String(total);
}

/** the header band's drawings: its rules (and their boxes, which part its titles) and its shading */
function headDrawn(ctx: QuestionContext, s: Side) {
  const head = ctx.spec().head!, pg = ctx.ruled(s.doc, head.page), ds = pg.drawings, rect = head.rect;
  const out: { d: number; b: Box }[] = [];
  for (let d = 0; d < ds.n; d++) {                  // (in it, within a point; one across its side, from inside it, cut there:
    const b: Box = [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];   //  the header's rules and
    if (b[1] < rect[1] - 0.5 || b[3] > rect[3] + 0.5) continue;                                     //  shading over a column
    if (!(b[0] >= rect[0] - 1 && b[2] <= rect[2] + 1) && !(b[0] < rect[2] && b[2] > rect[0])) continue;   //  left out; never a
    out.push({ d, b: [b[0] < rect[0] - 1 ? rect[0] : b[0], b[1], b[2] > rect[2] + 1 ? rect[2] : b[2], b[3]] });   //  piece wholly past it)
  }
  return { pg, ds, rect, out };
}

/** the header band's titles, as printed (its rules part them) */
export function headSections(ctx: QuestionContext, s: Side, style: Style): Section[] {
  return ctx.node("head:sections", () => {
    const head = ctx.spec().head;
    if (!head) return [];
    const { pg, ds, rect, out } = headDrawn(ctx, s), g = pg.glyphs;
    const vrules = out.filter(({ d }) => ds.kind[d] === DrawKind.V).map(({ d, b }) => uprightBox(pg, d, b));
    const drawn = out.filter(({ d }) => ds.kind[d] !== DrawKind.SHAPE || (ds.fill[d]! >= 0 && ds.fill[d] !== 0xffffff)).map(({ b }) => b);
    const mask = new Uint8Array(g.n);
    for (let k = 0; k < g.n; k++) if (centreAt(g.box, k, rect) && g.c[k]!.trim()) mask[k] = 1;
    const dm = ctx.doc(s.doc), base = textContext(ctx.measures(s.doc), dm.fonts, dm.dirs, "", false);   // (titles: no special
    const tctx: TextCtx = { ...base, style, vrules, drawings: drawn, cells: [], right: null,             //  spaces, every
      run: { ...base.run, size: style.size, sup: style.sup.size, sub: style.sub.size, rules: [], spaces: null, wide: null, hasChar: () => true } };   //  character as printed)
    return buildSections(pg, lineRecords(pg, mask, tctx), tctx);
  });
}

function headFrame(ctx: QuestionContext, s: Side, style: Style): FrameIR | null {
  const head = ctx.spec().head;
  if (!head) return null;
  const { ds, rect, out } = headDrawn(ctx, s), vx = [] as number[], objs: ObjIR[] = [];
  const printedAt = { region: 0, page: head.page };
  for (const { d, b } of out) {
    if (ds.kind[d] === DrawKind.V) vx.push(b[0]);
    if (ds.kind[d] === DrawKind.SHAPE && ds.fill[d]! >= 0 && ds.fill[d] !== 0xffffff) {
      objs.push({ t: "shape", k: "rect", id: -1, printed: { ...printedAt, box: b }, x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1], fill: hex(ds.fill[d]!) });
    } else if (ds.kind[d] === DrawKind.H || ds.kind[d] === DrawKind.V) {
      const h = ds.kind[d] === DrawKind.H, { width, colour, cap } = asLine(ds, d);   // (its colour as printed: N5 CS 2021's grey
      objs.push({ t: "shape", k: "line", id: -1, printed: { ...printedAt, box: b }, x: h ? b[0] : (b[0] + b[2]) / 2, y: h ? (b[1] + b[3]) / 2 : b[1],   //  title bands)
        w: h ? b[2] - b[0] : 0, h: h ? 0 : b[3] - b[1], stroke: r2(width), ...(colour > 0 ? { color: hex(colour) } : {}), ...(cap ? { cap } : {}) });
    }
  }
  for (const sec of headSections(ctx, s, style)) {
    const places = layout.place(sec, style), last = places.length ? places[places.length - 1]!.baseline : 0;
    objs.push({ t: "text", id: -1, printed: { ...printedAt, box: [sec.x, sec.y, sec.x + sec.w, sec.y + last] }, x: sec.x, y: sec.y, w: sec.w, h: last, paras: sec.paras.map((p) => ({ ...p, runs: p.runs.map((r) => ({ ...r })) })), src: printedLines(sec) });
  }
  const fx = vx.length ? Math.min(...vx) : rect[0], fy = rect[1];
  for (const o of objs) { o.x = r2(o.x - fx); o.y = r2(o.y - fy); }
  return { side: "head", key: "head", regions: [{ doc: s.doc, page: head.page, rect: [r2(rect[0]), r2(rect[1]), r2(rect[2]), r2(rect[3])], at: [r2(fx), r2(fy)], dy: 0 }],
    w: r2(rect[2] - fx), h: r2(rect[3] - fy), objects: objs };
}

export function schemeFrames(ctx: QuestionContext, s: Side, style: Style): { frames: SchemeFrame[]; head: FrameIR | null } {
  const spec = ctx.spec(), paper = ctx.node("side:paper", () => claimSide(ctx, "paper"));
  const paperMarks = new Map<string | null, SlotIR[]>();
  for (const sl of paper.slots) if (sl.kind === "marks") {
    const l = paperMarks.get(sl.part) ?? paperMarks.set(sl.part, []).get(sl.part)!;
    l.push({ t: "slot", k: "marks", id: sl.id, printed: { region: 0, page: sl.page, box: sl.box }, x: 0, y: 0, w: 0, h: 0, fill: { s: sl.text }, part: sl.part });
  }
  if (paperMarks.has(null) && !paperMarks.has("q")) paperMarks.set("q", paperMarks.get(null)!);
  const grid = (page: number) => schemeGrid(ctx.ruled(s.doc, page), ctx.ixPage(s.doc, page).words);
  const marksColumn = (page: number | undefined) =>   // (the page's Max mark column, else the header page's: a page
    page === undefined ? null : grid(page).marks ?? (spec.head ? grid(spec.head.page).marks : null);   //  run on prints no titles)
  const frames: SchemeFrame[] = [], maxColumns = ctx.docWork(s.doc, () => ctx.ix(s.doc).maxColumns());
  const subjects = (ids: number[]) => ids.flatMap((id) => { const sl = s.slots.find((x) => x.id === id); return sl ? [`${s.doc}/${sl.page}/g${sl.glyphs[0]}`] : []; });
  s.pieces.forEach((p, k) => {
    if (p.key === "head") return;
    const f = buildFrame(ctx, s, k, style), slots = marksSlots(f.objects);
    const column = marksColumn(f.regions[0]?.page);
    const fx = f.regions[0]?.at[0] ?? 0, inColumn = (abs: number) => !!column && column.x0 - 1 <= abs + fx && abs + fx <= column.x1 + 1;
    const max = slots.find((x) => inColumn(x.abs)) ?? slots[0];
    for (const [o] of objectsOf(f.objects)) {         // (in the column the index reads the scheme's marks in, "Inner Margin" too)
      const col = maxColumns[o.printed.page], cx = (o.printed.box[0] + o.printed.box[2]) / 2;
      if (o.t === "text" && col && col[0] <= cx && cx <= col[1] && BULLETED.test(o.paras.flatMap((q) => q.runs).map((r) => r.s ?? "").join("").trim())) o.mark = true;
    }
    const asText = (x: (typeof slots)[number]) => slotAsText(x.list, x.slot, style);
    const part = spec.parts.find((q) => q.label === p.key), given = part?.marks != null ? String(part.marks) : (p.key === "q" && spec.marks ? String(spec.marks) : null);
    const inCol = slots.filter((x) => inColumn(x.abs)), sum = printed(inCol.map((x) => x.slot));
    if (TRACING && inCol.length > 1 && sum === given) trace("scheme.marks-by-line", subjects(inCol.map((x) => x.slot.id)), { sum: Number(sum) });
    const own = inCol.length > 1 && sum === given ? sum                     // (marks by line adding up to the part's)
      : !given && slots.length > 1 ? null                                    // (a part marked by its parts, one by one)
      : max ? markText(max.slot.fill.s ?? "") || null : null;
    const fromPaper = printed(paperMarks.get(p.key) ?? []), total = p.key === "q" && spec.marks ? String(spec.marks) : null;
    const merged = [...s.same.values()].includes(p.key);   // (parts merged: each slot shows its own part's marks)
    const marks = merged ? null : own ?? given ?? (slots.length > 1 ? total ?? fromPaper : fromPaper ?? total) ?? null;
    if (marks === null) {                             // (marked by its parts one by one: its marks, in order, its leaf
      const leaves = spec.parts.filter((q) => q.label.startsWith(`${p.key}.`) && !spec.parts.some((r) => r.parent === q.label));   //  parts' marks:
      if (slots.length === leaves.length && slots.every((x, i) => markText(x.slot.fill.s ?? "") === String(leaves[i]!.marks)))   //  each its leaf's)
        slots.forEach((x, i) => { x.slot.part = leaves[i]!.label; });
      if (TRACING) trace(slots.every((x, i) => x.slot.part === leaves[i]?.label) && slots.length ? "scheme.leaf-marks" : "scheme.marks-by-part", subjects(slots.map((x) => x.slot.id)));
    }
    for (const x of slots) {                          // (what the scheme shows in a marks slot, filled(): the frame's
      const shown = marks ?? (x.slot.part ? spec.parts.find((q) => q.label === x.slot.part)?.marks : null);   //  mark, else its part's
      if ((marks !== null && x !== max) || markText(x.slot.fill.s ?? "") !== (shown != null ? String(shown) : "")) asText(x);   // a slot printing
    }                                                 //  something else, a line's mark, stays text)
    frames.push({ ...f, marks });
  });
  sharedOrigin(frames);
  return { frames, head: headFrame(ctx, s, style) };
}

/** the rows printed on one page on one origin, its leftmost: a row with a rule of its own starts at that rule, its
 *  neighbour with none at the page's edge, and they stay as printed against each other (old Higher Mathematics 2010 MS
 *  Q23, a.i 43 pt off a); a principle stands apart */
function sharedOrigin(frames: SchemeFrame[]): void {
  const rows = frames.filter((f) => !f.key.startsWith("principle:")), least = new Map<number, number>();
  for (const f of rows) for (const r of f.regions) least.set(r.page, Math.min(least.get(r.page) ?? Infinity, r.at[0]));
  for (const f of rows) f.regions.forEach((r, i) => {
    const by = r.at[0] - least.get(r.page)!;
    if (by <= 0) return;
    r.at = [r2(r.at[0] - by), r.at[1]];
    for (const o of f.objects) if (o.printed.region === i) o.x = r2(o.x + by);
    f.w = r2(f.w + by);
  });
}

