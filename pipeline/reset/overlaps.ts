// Overlaps (stage2-assembly 5.8): what re-setting made run into something it stood apart from in print, at every level
// of a frame (its own objects, its cells', its figures').
//   printedLetters(t, glyph) -> a text's letters as printed: each non-space character's glyph (null when its runs and
//     glyphs do not pair: its words are then taken as printed where they are drawn, less its move)
//   overlaps(frame, before, letters, glyph, ink, style) -> Finding[]
// The items, each as printed and as now, in frame coordinates: a text's words (now from layout.wordsOf; as printed
// from the glyphs of the same letters, paired by order: re-breaking moves no letter), slots, table rules, line shapes
// and rects, a figure's strokes (segments) and pictures. A thing that is not a text is rigid: as now is as printed
// moved by its object's move. Swept by x: a finding is two items of different objects whose reach into each other now
// is more than WORD_HIT deeper than in print (a box's, the lesser way; a stroke's, how far it passes into a box). One
// finding per pair of objects, its place the union of where they meet. Two rigid things (strokes, rules) never meet
// anew without a text moving, and are not paired.

import type { Box } from "../core/geom.ts";
import { layout } from "../core/site.ts";
import type { FrameIR, ObjIR, TextIR } from "../assemble/ir.ts";
import type { Style } from "../structure/sections.ts";
import type { Ink } from "./rooms.ts";

export const WORD_HIT = 1.0;        // pt: deeper than as printed by this much is an overlap (glyph boxes touch where ink does not)
const UP = 0.7, DOWN = 0.2;         // em: a word's box about its baseline

export interface Finding { piece: string; a: ObjIR; b: ObjIR; what: [string, string]; at: Box }   // (piece: its frame's key)
/** a glyph as printed: its character(s) and its box (its advance, UP above and DOWN below its baseline) */
export type GlyphAt = (page: number, k: number) => { c: string; box: Box };
type Seg = readonly [number, number, number, number];
interface Item { o: ObjIR; then: Box | null; now: Box; seg?: [Seg, Seg]; word?: string; text: boolean }

export function printedLetters(t: TextIR, glyph: GlyphAt): number[] | null {
  const out: number[] = [];
  for (const p of t.paras) for (const r of p.runs) {
    if (r.s === undefined) continue;
    const chars = [...r.s], gs = r._g;
    if (!gs) return null;
    let i = 0;
    for (const k of gs) {
      const c = k < 0 ? " " : glyph(t.printed.page, k).c, n = Math.max(1, [...c].length);
      for (let j = 0; j < n; j++, i++) if (chars[i] !== undefined && chars[i]!.trim()) out.push(k);
    }
    if (i !== chars.length) return null;
  }
  return out;
}

const depth = (a: Box, b: Box) => Math.max(0, Math.min(Math.min(a[2], b[2]) - Math.max(a[0], b[0]), Math.min(a[3], b[3]) - Math.max(a[1], b[1])));
/** how far a segment passes into a box: the furthest any point of it lies inside, from the box's nearest side */
function through(s: Seg, b: Box): number {
  let best = 0;
  for (let k = 0; k <= 24; k++) {
    const x = s[0] + ((s[2] - s[0]) * k) / 24, y = s[1] + ((s[3] - s[1]) * k) / 24;
    best = Math.max(best, Math.min(x - b[0], b[2] - x, y - b[1], b[3] - y));
  }
  return best;
}
const segBox = (s: Seg): Box => [Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])];
const moved = (b: Box, dx: number, dy: number): Box => [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy];

export function name(o: ObjIR, word?: string): string {
  if (word) return `"${word}"`;
  if (o.t === "text") {
    const ws = o.paras.map((p) => p.runs.map((r) => r.s ?? " ").join("")).join(" ").split(/\s+/).filter(Boolean);
    return ws.length ? `"${ws.slice(0, 4).join(" ")}${ws.length > 4 ? "…" : ""}"` : "a text";
  }
  if (o.t === "slot") return { marks: "a mark", num: "the question number", label: "a part label" }[o.k];
  return o.t === "group" ? "a figure" : `a ${o.t}`;
}

/** every object with its place in the frame now: [object, x, y] */
export function* placed(objs: readonly ObjIR[], ox = 0, oy = 0): Generator<[ObjIR, number, number]> {
  for (const o of objs) {
    yield [o, ox + o.x, oy + o.y];
    if (o.t === "table") {
      const xs = [ox + o.x], ys = [oy + o.y];
      for (const w of o.cols) xs.push(xs[xs.length - 1]! + w);
      for (const h of o.rows) ys.push(ys[ys.length - 1]! + h);
      for (const c of o.cells) yield* placed(c.children, xs[c.c]!, ys[c.r]!);
    }
    if (o.t === "group") yield* placed(o.children, ox + o.x, oy + o.y);
  }
}

/** a table's rules at a place, its rows as given */
function rules(o: Extract<ObjIR, { t: "table" }>, x: number, y: number, rows: readonly number[]): Seg[] {
  const xs = [x], ys = [y], out: Seg[] = [];
  for (const w of o.cols) xs.push(xs[xs.length - 1]! + w);
  for (const h of rows) ys.push(ys[ys.length - 1]! + h);
  for (const v of o.rules.v) out.push([xs[v[0]!]!, ys[v[1]!]!, xs[v[0]!]!, ys[v[2]!]!]);
  for (const h of o.rules.h) out.push([xs[h[1]!]!, ys[h[0]!]!, xs[h[2]!]!, ys[h[0]!]!]);
  return out;
}

export function overlaps(frame: FrameIR, before: Map<ObjIR, { x: number; y: number; rows?: number[] }>, letters: Map<TextIR, number[] | null>,
  glyph: GlyphAt, ink: Ink, style: Style): Finding[] {
  const toFrame = (region: number, b: ArrayLike<number>): Box => {
    const r = frame.regions[region]!;
    return [b[0]! - r.at[0], b[1]! - r.at[1] + r.dy, b[2]! - r.at[0], b[3]! - r.at[1] + r.dy];
  };
  const items: Item[] = [];
  for (const [o, x, y] of placed(frame.objects)) {
    const was = before.get(o), dx = was ? x - was.x : 0, dy = was ? y - was.y : 0;
    switch (o.t) {
      case "text": {
        if (o.rot !== undefined) break;
        const ls = letters.get(o) ?? null;
        let n = 0;
        for (const line of layout.wordsOf(o as never, style as never)) for (const w of line) {
          const now: Box = [x + w.x0, y + w.baseline - UP * w.size, x + w.x1, y + w.baseline + DOWN * w.size];
          let then: Box | null = null;
          for (const ch of w.chars) {
            if (!ch.c.trim()) continue;
            const k = ls?.[n++];
            if (k === undefined) continue;
            const b = toFrame(o.printed.region, glyph(o.printed.page, k).box);
            then = then ? [Math.min(then[0], b[0]), Math.min(then[1], b[1]), Math.max(then[2], b[2]), Math.max(then[3], b[3])] : b;
          }
          items.push({ o, then: ls ? then : moved(now, -dx, -dy), now, word: w.text, text: true });   // (unpaired: as if it printed as drawn)
        }
        break;
      }
      case "slot": {
        const then = toFrame(o.printed.region, o.printed.box);
        items.push({ o, then, now: moved(then, dx, dy), text: false });
        break;
      }
      case "group": {
        const { segs, boxes } = ink(o.figure);
        for (const s of segs) {
          const a = toFrame(o.printed.region, [s[0]!, s[1]!, s[2]!, s[3]!]), b = moved(a, dx, dy);
          items.push({ o, then: segBox(a), now: segBox(b), seg: [a, b], text: false });
        }
        for (const p of boxes) { const then = toFrame(o.printed.region, p); items.push({ o, then, now: moved(then, dx, dy), text: false }); }
        break;
      }
      case "table": {
        const a = rules(o, was?.x ?? x, was?.y ?? y, was?.rows ?? o.rows), b = rules(o, x, y, o.rows);
        a.forEach((s, i) => items.push({ o, then: segBox(s), now: segBox(b[i]!), seg: [s, b[i]!], text: false }));
        break;
      }
      case "shape": {
        const b: Box = [x, y, x + o.w, y + o.h], then = moved(b, -dx, -dy);
        if (o.k === "line") items.push({ o, then, now: b, seg: [[then[0], then[1], then[2], then[3]], [b[0], b[1], b[2], b[3]]], text: false });
        else items.push({ o, then, now: b, text: false });
        break;
      }
    }
  }
  const order = new Map<ObjIR, number>(), hits = new Map<number, Finding>();
  for (const it of items) if (!order.has(it.o)) order.set(it.o, order.size);
  const key = (a: ObjIR, b: ObjIR) => { const p = order.get(a)!, q = order.get(b)!; return Math.min(p, q) * order.size + Math.max(p, q); };
  const reach = (a: Item, b: Item, which: 0 | 1): number => {
    const ab = which ? a.now : a.then, bb = which ? b.now : b.then;
    if (!ab || !bb) return 0;
    if (a.seg) return through(a.seg[which], bb);
    if (b.seg) return through(b.seg[which], ab);
    return depth(ab, bb);
  };
  items.sort((p, q) => p.now[0] - q.now[0]);
  for (let i = 0; i < items.length; i++) {
    const a = items[i]!;
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j]!;
      if (b.now[0] >= a.now[2]) break;
      if (a.o === b.o || (!a.text && !b.text)) continue;
      if (reach(a, b, 1) <= reach(a, b, 0) + WORD_HIT) continue;
      const at: Box = a.word && b.word ? [Math.min(a.now[0], b.now[0]), Math.min(a.now[1], b.now[1]), Math.max(a.now[2], b.now[2]), Math.max(a.now[3], b.now[3])]
        : a.word ? a.now : b.word ? b.now : [Math.max(a.now[0], b.now[0]), Math.max(a.now[1], b.now[1]), Math.min(a.now[2], b.now[2]), Math.min(a.now[3], b.now[3])];
      const k = key(a.o, b.o), had = hits.get(k);
      if (had) had.at = [Math.min(had.at[0], at[0]), Math.min(had.at[1], at[1]), Math.max(had.at[2], at[2]), Math.max(had.at[3], at[3])];
      else hits.set(k, { piece: frame.key, a: a.o, b: b.o, what: [name(a.o, a.word), name(b.o, b.word)], at });
    }
  }
  return [...hits.values()];
}
