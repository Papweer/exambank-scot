// The frame checks (stage2-output 5.7): an exported frame as the site drew it (the capture's planes) against what it
// was converted from (its printed planes), every box in the frame's coordinates (pt; its planes' pixels at SCALE
// from its left edge, x0).
//   checkFrame(f) -> FrameReport: {words, pictures, collisions, slots, overrun}, each {n, bad}
// - words (the area rule): each word of a text, its printed ink (the text plane in the box of its letters' glyphs)
//   against its drawn ink (the green plane in the model's box), placed by look/ink.ts's place within SHIFT across and
//   down, TOL apart, the print's line art beside it no word's ink; a word fails where what the other side does not
//   explain of each side's ink in its own box holds a blob of AREA em² (circled numbers aside, as in the layout
//   check). Only on a frame printed in the face the site draws (a house paper), and only words printed in it: another
//   face's letters differ by design (Trebuchet MS's curly quotes against sqa-font's left whole quotes unexplained even
//   at the formula look's 0.15 em and 0.025 em²; a web page's Times in sqa-serif, a tick in Zapf Dingbats). A turned
//   text is not checked; a text with no word checked is not counted.
// - pictures: each figure's file drawn (some ink, at least PICTURE of the printed) and drawn as printed (SHAPE of
//   both sides' ink explained, on the graphics and lines planes at LIGHT_INK).
// - collisions: a text or slot drawn over a line or drawing (drawn lines grown by a pixel, below LINE_INK, as
//   connected pieces) that its print does not touch: CROSS em² of its ink over one piece fails unless the print's
//   text is over the same piece within an em (TOL). A text set on a shape's fill as printed passes wherever in the
//   fill it is drawn; a text pushed onto a rule fails however much the print's touches other lines. A text with a
//   circled number is not checked (its ring is drawing in print, text here, as in the words).
// - slots: what a scheme's frame shows in each slot (scheme.js's filled()) against what it printed.
// - overrun: a line drawn past its text's width by DRIFT that meets another object or printed ink.

import { layout, metrics } from "../core/site.ts";
import { filled } from "../../site/js/core/scheme.js";
import { and, andNot, at, blobs, count, crop, dilate, labels, LIGHT_INK, mask, or, place, shift as shiftMask, type Mask, type Plane } from "../look/ink.ts";
import { SCALE } from "../render/layers.ts";
import type { ExportFrame } from "./original.ts";

export const AREA = 0.004;          // em²: unexplained ink a word may leave (to be fitted on the review verdicts: 7.9)
export const SHIFT = [2, 0.67] as const, TOL = 0.67;   // pt: placement across and down; ink this close explains ink
export const SHAPE = 0.8, PICTURE = 0.25, CROSS = 0.02, DRIFT = 2.25, LINE_INK = 110;   // (SHAPE: look.py's; the
                                    // words' 0.93 left 13 of Higher GC's figure files failing at 81-92% of ink explained)
const PAD = 3;                      // px round a word's box
const LINE_PAD = 2;                 // px: the print's line art, grown by this, is no word's ink (either side's)
const CIRCLED = /[\u2460-\u2473]/;
const MIN_INK = 20;                 // px: a picture printing less is not compared (a white shape)

type Box = [number, number, number, number];
type Obj = { id?: string; t: string; x?: number; y?: number; w?: number; h?: number; k?: string; part?: string | null; rot?: number; paras?: { runs: { s?: string }[]; align?: string }[];
  cols?: number[]; rows?: number[]; cells?: { r: number; c: number; children: Obj[] }[]; children?: Obj[]; size?: number; _fill?: { s?: string } | null; [k: string]: unknown };
export interface Bad { id: string; why: string; box: number[]; text?: string; area?: number }
export interface Check { n: number; bad: Bad[] }
export interface FrameReport { words: Check; pictures: Check; collisions: Check; slots: Check; overrun: Check; objects: { n: number; cleared: number } }
export interface WorkObject { region: number; page: number; box: number[]; letters?: number[]; lb?: number[]; lh?: string; fill?: { s?: string } }   // (lb, lh: each
                                    // letter's box about its baseline, page coordinates, and "1" where printed in the house face)

export interface FrameInput {
  key: string;                      // "paper/<piece>", "ms/<frame>", "ms/head"
  frame: ExportFrame & { objects: Obj[]; marks?: string | null };
  style: Record<string, unknown> & { size: number };
  sameFace: boolean;                // printed in the face the site draws
  scale: number;                    // the site's size over the printed (a re-set document's)
  drawn: { graphics: Plane; text: Plane };
  printed: () => { text: Plane; lines: Plane };
  objects: Record<string, Box>;     // where the page drew each object (the frame's coordinates)
  work: Record<string, WorkObject>;
  slotFill?: Map<string, string>;   // a scheme frame: what each slot shows (filled())
  onWord?: (w: { id: string; text: string; printed: Mask; drawn: Mask; unexplained: Mask; area: number; failed: boolean }) => void;   // (tools: each word's ink)
  onCollision?: (c: { id: string; printed: Mask; printedLines: Mask; drawn: Mask; drawnLines: Mask; unexplained: Mask; failed: boolean }) => void;   // (tools: each text over a line)
}

/** every object with its place in the frame */
function* placed(objs: readonly Obj[], ox = 0, oy = 0): Generator<[Obj, number, number]> {
  for (const o of objs) {
    const x = ox + (o.x ?? 0), y = oy + (o.y ?? 0);
    yield [o, x, y];
    if (o.t === "table") {
      const xs = [x], ys = [y];
      for (const w of o.cols ?? []) xs.push(xs[xs.length - 1]! + w);
      for (const h of o.rows ?? []) ys.push(ys[ys.length - 1]! + h);
      for (const c of o.cells ?? []) yield* placed(c.children, xs[c.c]!, ys[c.r]!);
    } else if (o.children) yield* placed(o.children, x, y);
  }
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const box2 = (b: readonly number[]) => b.map(r2);
const union = (a: Box | null, b: Box): Box => (a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : [...b] as Box);
/** a mask of m's size set in the w × h box at (x, y) */
function within(m: Mask, x: number, y: number, w: number, h: number): Mask {
  const p: Plane = { w: m.w, h: m.h, data: new Uint8Array(m.w * m.h).fill(255) };
  for (let j = Math.max(0, Math.floor(y)); j < Math.min(m.h, Math.ceil(y + h)); j++) p.data.fill(0, j * m.w + Math.max(0, Math.floor(x)), j * m.w + Math.min(m.w, Math.ceil(x + w)));
  return mask(p);
}

/** a W × H crop from a whole-pixel corner (two crops of one size, wherever their boxes fall) */
const cut = (p: Plane, x: number, y: number, W: number, H: number): Plane => { const x0 = Math.floor(x), y0 = Math.floor(y); return crop(p, [x0, y0, x0 + W, y0 + H]); };
const meets = (a: readonly number[], b: readonly number[]) => a[0]! < b[2]! && b[0]! < a[2]! && a[1]! < b[3]! && b[1]! < a[3]!;

/** what a scheme's frames show in their slots, as renderScheme fills them -> slot id -> text */
export function schemeFills(q: { source: { q: number }; ms?: Record<string, { objects: Obj[]; marks?: string | null }>; ms_head?: { objects: Obj[] }; ms_style?: unknown; parts?: { label: string; marks?: number | null }[] }): Map<string, string> {
  const out = new Map<string, string>(), state = { num: `${q.source.q}.` }, order = ["q", ...(q.parts ?? []).map((p) => p.label)];
  const parts = Object.fromEntries((q.parts ?? []).map((p) => [p.label, p.marks]));
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const keys = Object.keys(q.ms ?? {}).filter((k) => q.ms![k]!.objects?.length || q.ms![k]!.marks).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  for (const k of keys) for (const [o] of placed((filled(q.ms![k] as never, q.ms![k]!.marks, null, state, q.ms_style, parts) as { objects: Obj[] }).objects)) if (o.t === "slot" && o.id) out.set(o.id, o._fill?.s ?? "");
  return out;
}

export function checkFrame(f: FrameInput): FrameReport {
  const S = SCALE, x0 = Math.min(0, f.frame.x0 ?? 0), reg = metrics("Regular"), A = reg.ascent / reg.upem, D = -reg.descent / reg.upem;
  const px = (b: readonly number[]): Box => [(b[0]! - x0) * S, b[1]! * S, (b[2]! - x0) * S, b[3]! * S];
  const toFrame = (w: WorkObject, b: readonly number[]): Box => {     // (a printed page box in the frame)
    const r = f.frame.source[w.region] ?? f.frame.source[0]!;
    return [b[0]! - r.at[0], b[1]! - r.at[1] + r.dy, b[2]! - r.at[0], b[3]! - r.at[1] + r.dy];
  };
  let printed: { text: Plane; lines: Plane } | null = null;
  const P = () => (printed ??= f.printed());
  const rep: FrameReport = { words: { n: 0, bad: [] }, pictures: { n: 0, bad: [] }, collisions: { n: 0, bad: [] }, slots: { n: 0, bad: [] }, overrun: { n: 0, bad: [] }, objects: { n: 0, cleared: 0 } };
  const all = [...placed(f.frame.objects)];
  // words
  const em = f.style.size * S, tolPx = Math.round(TOL * S);
  for (const [o, ox, oy] of all) {
    if (!f.sameFace || o.t !== "text" || !o.id || o.rot !== undefined) continue;
    const w = f.work[o.id];
    if (!w?.letters) continue;
    let n = 0, ok = true, checked = false;
    for (const line of layout.wordsOf({ ...o, x: 0, y: 0 } as never, f.style as never)) for (const word of line) {
      const drawn: Box = [ox + word.x0, oy + word.baseline - A * word.size, ox + word.x1, oy + word.baseline + D * word.size];
      let pb: Box | null = null, house = true;
      for (const c of word.chars) {
        if (!c.c.trim()) continue;
        const j = n++;
        if (j < w.letters.length && w.lb) { pb = union(pb, toFrame(w, [w.lb[4 * j]!, w.lb[4 * j + 1]!, w.lb[4 * j + 2]!, w.lb[4 * j + 3]!])); house &&= w.lh?.[j] === "1"; }
      }
      if (!pb || !house || CIRCLED.test(word.text)) continue;   // (a circled number: sqa-font's ring is another size than the print's, by design)
      rep.words.n++;
      checked = true;
      const a = px(pb), b = px(drawn), W = Math.ceil(Math.max(a[2] - a[0], b[2] - b[0])) + 2 * PAD, H = Math.ceil(Math.max(a[3] - a[1], b[3] - b[1])) + 2 * PAD;
      const art = dilate(mask(cut(P().lines, a[0] - PAD, a[1] - PAD, W, H)), LINE_PAD);   // (the print's line art by it: a digit's circle)
      const ma = andNot(mask(cut(P().text, a[0] - PAD, a[1] - PAD, W, H)), art), mb = andNot(mask(cut(f.drawn.text, b[0] - PAD, b[1] - PAD, W, H)), art);
      const fit = place(ma, mb, { dx: Math.round(SHIFT[0] * S), dy: Math.round(SHIFT[1] * S), tol: tolPx });
      const inA = within(ma, PAD, PAD, a[2] - a[0], a[3] - a[1]), inB = within(ma, PAD + fit.dx, PAD + fit.dy, b[2] - b[0], b[3] - b[1]);   // (each side's in its own box:
      const unexplained = or(and(fit.onlyA, inA), and(fit.onlyB, inB));                                                                 //  not a neighbour's)
      const big = blobs(unexplained, Math.max(1, AREA * em * em));
      f.onWord?.({ id: o.id, text: word.text, printed: ma, drawn: shiftMask(mb, fit.dx, fit.dy), unexplained, area: Math.max(0, ...blobs(unexplained).map((x) => x.area)) / (em * em), failed: big.length > 0 });
      if (big.length) {
        ok = false;
        const most = Math.max(...big.map((x) => x.area));
        rep.words.bad.push({ id: o.id, text: word.text, box: box2(drawn), area: r2((most / (em * em)) * 1000) / 1000, why: `"${word.text}" drawn unlike its print (${most} px unexplained)` });
      }
    }
    if (checked) { rep.objects.n++; if (ok) rep.objects.cleared++; }
  }
  // pictures
  for (const [o, ox, oy] of all) {
    if (o.t !== "img" || !o.id || !f.work[o.id]) continue;
    const pb = px(toFrame(f.work[o.id]!, f.work[o.id]!.box)), db = px([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)]);
    const W = Math.ceil(Math.max(pb[2] - pb[0], db[2] - db[0])), H = Math.ceil(Math.max(pb[3] - pb[1], db[3] - db[1]));
    const ma = mask(cut(P().lines, pb[0], pb[1], W, H), LIGHT_INK), mb = mask(cut(f.drawn.graphics, db[0], db[1], W, H), LIGHT_INK);
    const na = count(ma), nb = count(mb), at = box2([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)]);
    if (na < MIN_INK) continue;
    rep.pictures.n++;
    if (nb < PICTURE * na) { rep.pictures.bad.push({ id: o.id, box: at, why: `picture drawn empty or faint (${nb} px of ink, ${na} printed)` }); continue; }
    const fit = place(ma, mb, { dx: 3, dy: 3, tol: 2 }), share = 1 - fit.cost / Math.max(1, fit.ink);
    if (share < SHAPE) rep.pictures.bad.push({ id: o.id, box: at, why: `picture drawn unlike its print (${Math.round(share * 100)}% of its ink explained)` });
  }
  // collisions
  let overD: Mask | null = null;
  const cross = CROSS * em * em, near = Math.round(em);
  for (const [o] of all) {
    if ((o.t !== "text" && o.t !== "slot") || !o.id || !f.objects[o.id] || !f.work[o.id]) continue;
    if (o.paras?.some((p) => p.runs.some((r) => CIRCLED.test(r.s ?? "")))) continue;   // (a circled number: the print's ring is drawing, sqa-font's text)
    rep.collisions.n++;
    overD ??= and(mask(f.drawn.text), dilate(mask(f.drawn.graphics, LINE_INK), 1));
    const db = px(f.objects[o.id]!), pb = px(toFrame(f.work[o.id]!, f.work[o.id]!.box));
    const inBox = (m: Mask, b: Box) => { let s = 0; for (let y = Math.max(0, Math.floor(b[1])); y < Math.min(m.h, Math.ceil(b[3])); y++) for (let x = Math.max(0, Math.floor(b[0])); x < Math.min(m.w, Math.ceil(b[2])); x++) if ((m.bits[y * m.stride + (x >>> 5)]! >>> (x & 31)) & 1) s++; return s; };
    if (inBox(overD, db) < cross) continue;              // (most texts: no ink over a line at all)
    // (one window round both boxes, an em more: the lines are where they printed on both sides)
    const wx = Math.floor(Math.min(db[0], pb[0])) - near, wy = Math.floor(Math.min(db[1], pb[1])) - near;
    const W = Math.ceil(Math.max(db[2], pb[2])) + near - wx, H = Math.ceil(Math.max(db[3], pb[3])) + near - wy;
    const side = (text: Plane, lines: Plane, b: Box) => {
      const t = mask(cut(text, wx, wy, W, H)), l = dilate(mask(cut(lines, wx, wy, W, H), LINE_INK), 1);
      const own = and(t, within(t, b[0] - wx, b[1] - wy, b[2] - b[0], b[3] - b[1]));   // (its own box's: not a neighbour's)
      return { t: own, l, over: and(own, l) };
    };
    const d = side(f.drawn.text, f.drawn.graphics, db), p = side(P().text, P().lines, pb), pNear = dilate(p.over, tolPx);
    const part = labels(d.l), touched = new Map<number, { area: number; box: Box }>();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {   // (each line or drawing the drawn text is over, and how much)
      if (!at(d.over, x, y)) continue;
      const c = part[y * W + x]!, t = touched.get(c);
      if (!t) touched.set(c, { area: 1, box: [x, y, x + 1, y + 1] }); else { t.area++; t.box = [Math.min(t.box[0], x), Math.min(t.box[1], y), Math.max(t.box[2], x + 1), Math.max(t.box[3], y + 1)]; }
    }
    let worst = 0;
    const bad = new Set<number>();
    for (const [c, t] of touched) {
      if (t.area < cross) continue;
      let printed = false;                               // (the print's text over the same line or drawing, within an em)
      for (let y = Math.max(0, t.box[1] - near); y < Math.min(H, t.box[3] + near) && !printed; y++) for (let x = Math.max(0, t.box[0] - near); x < Math.min(W, t.box[2] + near); x++)
        if (part[y * W + x] === c && at(pNear, x, y)) { printed = true; break; }
      if (!printed) { worst = Math.max(worst, t.area); bad.add(c); }
    }
    if (f.onCollision) {
      const unexplained = and(d.over, d.over);           // (a copy: the ink over the pieces that failed)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(unexplained, x, y) && !bad.has(part[y * W + x]!)) unexplained.bits[y * unexplained.stride + (x >>> 5)]! &= ~(1 << (x & 31));
      f.onCollision({ id: o.id, printed: p.t, printedLines: p.l, drawn: d.t, drawnLines: d.l, unexplained, failed: worst > 0 });
    }
    if (worst) rep.collisions.bad.push({ id: o.id, box: box2(f.objects[o.id]!), why: `runs into a line or a drawing (${worst} px of ink over one its print does not touch)` });
  }
  // slots (a scheme's: what it shows against what it printed)
  const plain = (s: string) => s.replace(/\s/g, "").replace(/^\(|\)$/g, "").replace(/[.•●+]+$/, "").replace(/^\(|\)$/g, "");
  if (f.slotFill) for (const [o] of all) {
    if (o.t !== "slot" || !o.id || !f.work[o.id]?.fill) continue;
    const shown = f.slotFill.get(o.id) ?? "", printedText = f.work[o.id]!.fill!.s ?? "";
    if (o.k === "num" && !shown) continue;              // (a number shown once, in the first frame)
    rep.slots.n++;
    if (plain(shown) !== plain(printedText)) rep.slots.bad.push({ id: o.id, box: box2(f.objects[o.id] ?? [o.x ?? 0, o.y ?? 0, o.x ?? 0, o.y ?? 0]), why: `shows "${shown}", printed "${printedText}"` });
  }
  // overrun: a line past its text's width that meets something
  for (const [o, ox, oy] of all) {
    if (o.t !== "text" || !o.id || o.rot !== undefined || (o.paras ?? []).some((p) => p.align)) continue;
    rep.overrun.n++;
    const own = f.objects[o.id];
    for (const line of layout.place(o as never, f.style as never)) {
      const end = line.x + line.width, sz = layout.lineSize(line.runs.map((r) => r.run), f.style as never);
      if (end <= (o.w ?? 0) + DRIFT) continue;
      const over: Box = [ox + (o.w ?? 0), oy + line.baseline - A * sz, ox + end, oy + line.baseline + D * sz];
      const hit = Object.entries(f.objects).some(([id, b]) => id !== o.id && meets(over, b) && !(own && b[0] <= own[0] && b[1] <= own[1] && b[2] >= own[2] && b[3] >= own[3]));   // (not what holds it)
      const ink = count(mask(crop(P().lines, px(over)), LINE_INK)) > 0;
      if (hit || ink) rep.overrun.bad.push({ id: o.id, box: box2(over), why: `a line runs ${r2(end - (o.w ?? 0))} pt past its text's width into ${hit ? "another object" : "printed ink"}` });
    }
  }
  return rep;
}
