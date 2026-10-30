// Label columns (the user, 2026-10-24): an old scheme prints its labels bare ("8 c i") in columns as narrow as they
// are; the site sets them as the papers do now ("8.", "(c)", "(i)"), wider, and they ran over the column rules (AH
// Physics' old schemes, 99 collisions). A label column its labels overrun moves them left in it, as far as CLEAR from
// its rule; what is still over is widened into the answer column's spare room (the first with text right of the last
// holding a label or number; a parent's label repeated as text rides its column): what its content and whatever lies
// over it (the header's titles and shading) leave on its left, then on its right, the content moved along by what the
// left could not give (a paragraph's width is its column's: none). One change for the whole scheme, in page
// coordinates (a header frame's origin may not be its rows'): each table's columns, and every other object's edges at
// or past a moved boundary (the header's rules, shading and titles, a frame's own rules) with it; the answer column's
// content where it printed, or moved along. A frame's tables, and a scheme's, may differ from the answer column's right
// on (old Higher Geography 2013's marks rule moved between pages). A label printed outside the tables, between a
// frame's own uprights (old Higher Mathematics 2013's rows' first strips), moves left between them.
//   widenLabels(frames, style, num) -> each frame's boundaries moved, [x, dx] in its own coordinates: by the frames
//     sharing their tables' columns (the header with the first's), none where nothing overran or there is no room

import type { FrameIR, ObjIR, SlotIR, TableIR } from "../assemble/ir.ts";
import { r2 } from "../core/geom.ts";
import { layout } from "../core/site.ts";
import type { Style } from "../structure/sections.ts";

export const CLEAR = 1.5;           // pt a label keeps from its column's right rule
export const INSET = 2;             // pt the answer column's content keeps from its left rule once widened into
const SAME = 1;                     // pt: boundaries this close are one; an edge this close to one is on it

const off = (f: FrameIR) => f.regions[0]?.at[0] ?? 0;
const bounds = (f: FrameIR, t: TableIR) => t.cols.reduce((b, c) => [...b, b[b.length - 1]! + c], [t.x + off(f)]);
const near = (a: readonly number[], b: readonly number[]) => a.every((v, k) => Math.abs(v - b[k]!) <= SAME);
const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && near(a.slice(0, -2), b);   // (the last two: the answer column's right, past the labels)
const tablesOf = (f: FrameIR) => f.objects.filter((o): o is TableIR => o.t === "table");
const labelled = (o: ObjIR): o is SlotIR => o.t === "slot" && (o.k === "num" || (o.k === "label" && !!o.part));
const labelWidth = (s: SlotIR, style: Style, num: string) => layout.runWidth(s.k === "num" ? { s: num, b: 1 } : { s: `(${String(s.part).split(".").pop()})` }, style);

export function widenLabels(frames: readonly FrameIR[], style: Style, num: string): Map<FrameIR, [number, number][]> {
  const groups: { ref: number[]; frames: FrameIR[] }[] = [], loose: FrameIR[] = [], out = new Map<FrameIR, [number, number][]>();
  for (const f of frames) clearUprights(f, style, num);
  for (const f of frames) {                           // (the frames by their tables' columns: a page's table may not be the
    const ts = tablesOf(f);                           //  next's; a frame with none, the header, with the first's, printed
    if (!ts.length) { loose.push(f); continue; }      //  over it; a frame whose tables differ, left as it is)
    const b = bounds(f, ts[0]!);
    if (ts.some((t) => !same(bounds(f, t), b))) continue;
    const g = groups.find((x) => same(x.ref, b)) ?? groups[groups.push({ ref: b, frames: [] }) - 1]!;
    g.frames.push(f);
  }
  groups[0]?.frames.push(...loose);
  for (const g of groups) for (const [f, moves] of widenGroup(g.ref, g.frames, style, num)) out.set(f, moves);
  return out;
}

/** a label outside the tables, over the upright to its right: left as far as CLEAR from it, and from the upright on its left */
function clearUprights(f: FrameIR, style: Style, num: string): void {
  const uprights = f.objects.filter((o) => o.t === "shape" && o.k === "line" && o.w === 0);
  for (const o of f.objects) {
    if (o.t !== "slot" || !labelled(o)) continue;
    const mid = o.y + style.size / 2, at = (x0: number, x1: number) => uprights.filter((u) => u.y <= mid && mid <= u.y + u.h && x0 < u.x && u.x <= x1).map((u) => u.x);
    const end = o.x + labelWidth(o, style, num), rule = Math.min(Infinity, ...at(o.x, end + CLEAR));
    if (rule === Infinity) continue;
    o.x = r2(Math.min(o.x, Math.max(o.x - (end + CLEAR - rule), Math.max(-Infinity, ...at(-Infinity, o.x)) + CLEAR)));
  }
}

function widenGroup(ref: readonly number[], frames: readonly FrameIR[], style: Style, num: string): Map<FrameIR, [number, number][]> {
  const out = new Map<FrameIR, [number, number][]>(), tables = frames.flatMap((f) => tablesOf(f).map((t) => ({ f, t })));
  const single = (t: TableIR) => t.cells.filter((c) => (c.cs ?? 1) === 1);
  const last = Math.max(-1, ...tables.flatMap(({ t }) => single(t).filter((cell) => cell.children.some(labelled)).map((cell) => cell.c)));   // (the first
  const texty = (c: number) => tables.some(({ t }) => single(t).some((cell) => cell.c === c && cell.children.some((o) => o.t === "text")));   //  with text
  const answer = last < 0 ? -1 : ref.slice(0, -1).findIndex((_, c) => c > last && texty(c));                                                 //  right of the
  if (answer <= 0) return out;                                                                                                                //  labels)
  const upTo = (b: readonly number[]) => b.slice(0, answer + 1), rights = frames.flatMap((f) => tablesOf(f).map((t) => bounds(f, t)));
  if (rights.some((b) => !near(upTo(b), ref))) return out;   // (a table differing in the label columns themselves)
  const over = Array<number>(answer).fill(0);
  for (const { t } of tables) for (const cell of single(t)) if (cell.c < answer) for (const o of cell.children)
    if (labelled(o)) over[cell.c] = Math.max(over[cell.c]!, o.x + labelWidth(o, style, num) + CLEAR - t.cols[cell.c]!);
  for (let c = 0; c < answer; c++) {                 // (a label column's labels first move left in it, as far as CLEAR from
    if (over[c]! <= 0) continue;                      //  its rule, everything in it with them)
    const kids = tables.flatMap(({ t }) => single(t).filter((cell) => cell.c === c).flatMap((cell) => cell.children));
    const by = Math.min(over[c]!, Math.max(0, Math.min(...kids.map((o) => o.x - CLEAR))));
    if (by <= 0.01) continue;
    for (const o of kids) o.x = r2(o.x - by);
    over[c] = over[c]! - by;
  }
  const want = over.reduce((a, v) => a + Math.max(0, v), 0);
  if (want <= 0.1) return out;
  // the answer column's room: what its content (and what lies over it: the header's titles and shading, a shading
  // reaching its next rule by its left) leaves on its left, then on its right; its content moves right (along) only by
  // what its left cannot give
  const left = ref[answer]!, right = Math.min(...rights.map((b) => b[answer + 1]!));
  let before = right - left - INSET, after = right - left - INSET;
  const take = (x0: number, x1: number) => { before = Math.min(before, x0 - INSET); after = Math.min(after, right - left - x1 - INSET); };
  for (const { t } of tables) for (const cell of single(t)) if (cell.c === answer) for (const o of cell.children) take(o.x, o.x + (o.t === "slot" ? 0 : o.w));
  for (const f of frames) for (const o of f.objects) {
    const x = o.x + off(f), w = o.t === "slot" ? 0 : o.w;
    if (o.t !== "table" && x > left + SAME && x < right) take(x - left, x + w > right - SAME ? x - left : x + w - left);
  }
  const move = Math.min(want, Math.max(0, before) + Math.max(0, after)), along = Math.max(0, move - Math.max(0, before));
  if (move <= 0.1) return out;
  const grow = over.map((v) => (Math.max(0, v) * move) / want), to = ref.map((_, k) => (k <= answer ? grow.slice(0, k).reduce((a, v) => a + v, 0) : 0));
  // a page x after the move: on a boundary, with it; in a label column, with its left; in the answer column, by along;
  // past it, where it is
  const shift = (x: number): number => {
    const k = ref.findIndex((b) => Math.abs(x - b) <= SAME);
    if (k >= 0) return x + to[k]!;
    if (rights.some((b) => b.slice(answer + 1).some((v) => Math.abs(x - v) <= SAME))) return x;
    const c = ref.findIndex((b, i) => i + 1 < ref.length && b < x && x < ref[i + 1]!);
    return c >= 0 && c < answer ? x + to[c]! : c === answer ? x + along : x;
  };
  for (const { t } of tables) {
    t.cols = t.cols.map((w, c) => r2(c < answer ? w + grow[c]! : c === answer ? w - move : w));
    for (const cell of t.cells) if (cell.c === answer) for (const o of cell.children) o.x = r2(o.x - move + along);   // (where it printed, or by along)
  }
  for (const f of frames) {
    const o0 = off(f);
    for (const o of f.objects) {
      if (o.t === "table") continue;
      const x0 = shift(o.x + o0) - o0;
      if (o.t === "shape") o.w = r2(shift(o.x + o0 + o.w) - o0 - x0);
      o.x = r2(x0);
    }
    out.set(f, ref.flatMap((b, k): [number, number][] => (to[k]! > 0.01 ? [[r2(b - o0), r2(to[k]!)]] : [])));
  }
  return out;
}
