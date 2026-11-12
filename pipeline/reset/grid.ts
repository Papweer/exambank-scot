// The old papers' grid move (docs/converter/5_assembly.md, "An old paper's grid move"): an old paper (its body the old
// papers' serif) starts the text after each label level a little apart from where the newest paper does; re-set, each
// level's text column moves onto the course's newest paper's grid: a label with its level's text, everything else with
// the column it starts in (before every column the first, but at the number's edge the number's: old Higher Geography's
// body text; what stands inside a figure or table as that does: a framed extract with its frame), the question's number (and a heading's title beside it: "Question 3:  Population Geography",
// old Higher Geography's, no text column of the grid's) and the marks where they are (its number's edge the frame's origin;
// marks at its right edge). The grid is the newest paper's own: each level's median start (the first text after its
// labels, from the question number's edge), its multiple-choice stems a level of their own.
//   levelOf(slot, mcq) -> the level a slot labels: a question's number ("num", a multiple-choice one's "mcq"), a part's
//     "(a)", a subpart's "(i)", a sub-subpart's "(A)"; a mark none
//   starts(frames, mcq) -> each level's text starts in a side's frames: the x of the text next on each label's line,
//     from its question number's edge
//   courseGrid(ctx) -> each level's start in the course's newest paper (kept on disk, stamped by this code, the paper's
//     document stamp (pdf/raw.ts docStamp), its index file, course.json, the vocabulary and sqa-font's metrics)
//   gridMove(frames, grid, mcq) -> {shift, moved}: each level's shift, and each object's (a side's frames moved onto the
//     grid, in place; the re-set takes moved: a text's room to its column's edge is less by its move); figures side by
//     side move alike, the one held at the frame's edge holding the others; a figure or shape set on a text's line after
//     it moves with that text

import fs from "node:fs";
import path from "node:path";
import { writeAtomic } from "../core/json.ts";
import { median } from "../core/stats.ts";
import { DATA, fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { indexPath } from "../index/write.ts";
import { docStamp } from "../pdf/raw.ts";
import { r2 } from "../core/geom.ts";
import type { QuestionContext } from "../run/context.ts";
import { claimSide } from "../structure/region.ts";
import { styleOf } from "../structure/style.ts";
import { buildFrame } from "../assemble/frame.ts";
import type { FrameIR, ObjIR, SlotIR } from "../assemble/ir.ts";

export type Level = "num" | "mcq" | "part" | "sub" | "subsub";
export type Grid = Partial<Record<Level, number>>;
export const LINE = 3;              // pt: a thing whose top is this close to a label's is on its line
export const EDGE = 1;              // pt: a thing starting this far before a column's start is in it

export function levelOf(s: SlotIR, mcq: boolean): Level | null {
  if (s.k === "num") return mcq ? "mcq" : "num";
  if (s.k !== "label" || !s.part) return null;
  return (["part", "sub", "subsub"] as const)[s.part.split(".").length - 1] ?? null;
}

const slotsOf = (f: FrameIR) => f.objects.filter((o): o is SlotIR => o.t === "slot");
/** a heading's number ("Question 3:", words with it) */
const heading = (s: SlotIR) => s.k === "num" && /\p{L}/u.test(s.fill.s ?? "");
/** what stands on the slot's line right of it: its top near the slot's, or its box across the slot's line (a text a
 *  tall formula lifts: old AH Mathematics 2012 and 2013 P1 Q8's "∫ x² cos 3x dx", its top 4.3 pt over the number's, had
 *  left the line's tail, 207.9 pt in, its number's column) */
const beside = (f: FrameIR, s: SlotIR) => f.objects.filter((o) => (o.t === "text" || o.t === "slot") && o.x > s.x
  && (Math.abs(o.y - s.y) < LINE || (o.t === "text" && o.y < s.y && o.y + o.h > s.y + s.h)));

export function starts(frames: readonly FrameIR[], mcq: boolean): Partial<Record<Level, number[]>> {
  const out: Partial<Record<Level, number[]>> = {};
  for (const f of frames) for (const s of slotsOf(f)) {
    const lv = levelOf(s, mcq);
    if (!lv || heading(s)) continue;
    const next = beside(f, s).reduce<ObjIR | null>((a, o) => (!a || o.x < a.x ? o : a), null);
    if (next?.t === "text" && next.x - s.x <= DISPLAYED) (out[lv] ??= []).push(next.x);   // (from the number's edge, the frame's
  }                                                   //  origin; not "(a)" then "(i)"; nor a displayed line set far in, old
  return out;                                         //  Higher Chemistry 2008 P1 Q19's equation: its stem moved 40 pt left)
}
const DISPLAYED = 40;               // pt past its label: a text beside it set this far in is a displayed line, no column's start

const grids = new Map<string, Grid>();

export function courseGrid(ctx: QuestionContext): Grid {
  const course = ctx.course, hit = grids.get(course.id);
  if (hit) return hit;
  const newest = course.newest(), ids = newest ? course.ids().filter((id) => course.paperOf(id) === newest) : [];
  let grid: Grid = {};
  if (newest && ids.length) {
    const file = path.join(course.path.cache, "grid.json"), src = course.pdf(course.sourceOf(newest, "paper"));
    const now = stamp(moduleStamp(import.meta.url), docStamp(src, ctx.names()), fileStamp(indexPath(course, newest)), fileStamp(path.join(course.dir, "course.json")),
      fileStamp(DATA.vocabulary), fileStamp(DATA.metrics));   // (the newest paper's frames: its index, the course, the layout's metrics)
    try {
      const kept = JSON.parse(fs.readFileSync(file, "utf8")) as { stamp: string; grid: Grid };
      if (kept.stamp === now) grid = kept.grid;
      else throw new Error("stale");
    } catch {
      const all: Partial<Record<Level, number[]>> = {};
      for (const id of ids) {
        const q = ctx.other(id), side = claimSide(q, "paper"), style = styleOf(q.measures(side.doc));
        const found = starts(side.pieces.map((_, k) => buildFrame(q, side, k, style)), q.spec().type === "mcq");
        for (const [lv, xs] of Object.entries(found) as [Level, number[]][]) (all[lv] ??= []).push(...xs);
      }
      grid = Object.fromEntries(Object.entries(all).map(([lv, xs]) => [lv, r2(median(xs))]));
      writeAtomic(file, JSON.stringify({ stamp: now, grid }));
    }
  }
  grids.set(course.id, grid);
  return grid;
}

export function gridMove(frames: readonly FrameIR[], grid: Grid, mcq: boolean): { shift: Grid; moved: Map<ObjIR, number> } {
  const own = starts(frames, mcq), moved = new Map<ObjIR, number>();
  const cols = (Object.entries(own) as [Level, number[]][]).filter(([lv]) => grid[lv] !== undefined)
    .map(([lv, xs]) => ({ lv, x: median(xs) })).sort((a, b) => a.x - b.x);
  if (!cols.length) return { shift: {}, moved };
  const shift = Object.fromEntries(cols.map((c) => [c.lv, r2(grid[c.lv]! - c.x)])) as Grid;
  const columnOf = (x: number) => {                   // (the last column starting at or before it; before every column,
    let d = Math.abs(x) <= EDGE ? 0 : shift[cols[0]!.lv]!;   //  the first, but at the number's edge the number's, which stays:
                                                       //  old Higher Geography's body text, set there under its heading)
    for (const c of cols) if (x >= c.x - EDGE) d = shift[c.lv]!;
    return d;
  };
  for (const f of frames) {
    const titles = new Set(slotsOf(f).filter(heading).flatMap((s) => beside(f, s))), ds = new Map<ObjIR, number>();
    for (const o of f.objects) {
      if ((o.t === "slot" && o.k !== "label") || titles.has(o)) continue;   // (the number at its edge, a heading's title beside
                                                                            //  it, marks at the frame's right edge)
      const lv = o.t === "slot" ? levelOf(o, mcq) : null;
      if (lv && shift[lv] === undefined && o.t === "slot") continue;
      let d = lv ? shift[lv]! : columnOf(o.x);
      if (o.t !== "text" && d > 0) d = Math.max(0, Math.min(d, f.w - (o.x + o.w)));   // (a figure or table to the edge at most:
      ds.set(o, d);                                                                    //  past it, it is cut; a text re-breaks)
    }
    for (const o of ds.keys()) {                      // (a figure or shape set on a text's printed line after it moves with that
      if (o.t === "text" || o.t === "slot") continue; //  text: old Higher Biology 2012 Q15's "Explanation", its answer line a bar,
      const t = lineBefore(f, o);                     //  had moved with the column the bar starts in, 13 pt into the word)
      if (t && ds.has(t)) ds.set(o, ds.get(t)!);
    }
    const holders = [...ds.keys()].filter((o) => o.t === "group" || o.t === "table" || o.t === "img").sort((a, b) => a.w * a.h - b.w * b.h);
    keepRows(holders, ds, columnOf);
    const by = new Map([...ds.keys()].map((o) => [o, o.t === "slot" ? undefined : holders.find((h) => h !== o && inside(o, h))]));
    for (const [o, d] of ds) {                        // (as printed, before any moves: what stands inside a figure or table
      const h = by.get(o), dd = h ? ds.get(h)! : d;  // moves as it does, old Higher Geography's framed newspaper extracts,
      o.x = r2(o.x + dd);                             // the frame held at the edge, the extract had run through its side; a
                                                      // label with its level, though a figure's box takes it in: 2011 P2 Q5
                                                      // (a)'s, its figure's box "Study Table Q5A." and the extract's frame)
      if (dd) moved.set(o, dd);
    }
  }
  return { shift, moved };
}
/** the text whose printed line the object stands on, ending before it (the nearest end), page coordinates */
function lineBefore(f: FrameIR, o: ObjIR): ObjIR | null {
  const b = o.printed.box, cy = (b[1] + b[3]) / 2;
  let best: ObjIR | null = null, end = -Infinity;
  for (const t of f.objects) {
    if (t.t !== "text" || !t.src || t.printed.page !== o.printed.page) continue;
    for (const l of t.src.lines) if (l.top <= cy && cy <= l.bottom && l.x1 <= b[0] + EDGE && l.x1 > end) { end = l.x1; best = t; }
  }
  return best;
}
/** what is drawn side by side stays as printed: a figure held at the edge holds the ones level with it by as much (the
 *  two halves of old Higher Human Biology 2010 Q30's population pyramid, its age labels in the gap between them, the
 *  right half at the edge: the gap had closed by the column's whole move, the bars over the labels) */
function keepRows(holders: readonly ObjIR[], ds: Map<ObjIR, number>, full: (x: number) => number) {
  const short = new Map(holders.map((h) => [h, full(h.x) - ds.get(h)!]));
  for (const [h, by] of short) {
    if (by > 0) for (const o of holders) if (o !== h && o.y < h.y + h.h && h.y < o.y + o.h) ds.set(o, Math.min(ds.get(o)!, Math.max(0, full(o.x) - by)));
  }
}
const inside = (o: ObjIR, h: ObjIR) => o.x >= h.x - HELD && o.x + o.w <= h.x + h.w + HELD && o.y >= h.y - HELD && o.y + o.h <= h.y + h.h + HELD;
const HELD = 1;                   // pt: an object this far past a figure's or table's box is still inside it
