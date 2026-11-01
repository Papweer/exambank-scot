// Outline characters, the trial (docs/converter/1_reading.md, "Outline characters and characters printed as bitmaps"):
// formulas whose characters are drawn as filled paths, not text (AH Mathematics 2018-2019's MathType set as outlines),
// or printed as bitmaps (its schemes' MathType saved as pictures, 2016-2026), read back as characters by their shapes.
//   outlineClusters(pg) -> the page's clusters of character-like shapes beside its text, each with its em and baseline
//   readCluster(cluster, refs) -> each character found in it: the drawings it is, its box, the character matched or null
//   smallPictures(pg) -> the pictures that may be characters, and the page's text size
//   readPicture(pg, pic, bitmap, refs) -> a picture's ink as a cluster of its own and its characters (a bar RULE, a mark
//     by what it stands on), null when its ink is no characters
//   docReferences(doc) -> the document's own printed glyphs as reference shapes; fontReferences(file, family) -> a font's
//   shapeOf(d) -> an outline's shape; overlap(a, b), iou(a, b): two shapes alike, with a cell's allowance or cell for cell
// Shapes are compared as 24 × 24 bitmaps of their ink (drawn at 64 px an em, cropped, reduced): the
// best overlap (shared ink over all ink) at least SHAPE_MIN and SHAPE_LEAD ahead of the next character, aspect ratios
// within 1.25, bottom and height within PLACE em of the reference's. References are the document's printed glyphs, the
// project's own fonts and the installed copies of the papers' (core/fonts.ts: Times New Roman, Symbol, MT Extra; the
// user, 2026-10-23), opened by the run, nothing of them kept.

import fs from "node:fs";
import * as mupdf from "mupdf";
import { isSpace } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { walkPath } from "../core/svgpath.ts";
import { glyphKinds } from "./glyphkeys.ts";
import type { DocModel, PageModel } from "./page.ts";
import { DrawKind, Item } from "./paths.ts";
import { fontChar, type Encoding } from "./symbols.ts";

export const SHAPE = 24, PX = 64;                      // bitmap side; px an em to draw at
export const SHAPE_MIN = 0.85, SHAPE_LEAD = 0.05, SAME_SHAPE = 0.95, PLACE = 0.08, ASPECT = 1.25;
export const SCRIPT = [0.5, 0.8] as const;            // a shape this share of a reference's height may be it set as a script
export const JOIN = 0.2, DOT = 0.2;                               // em: parts of one character are this near each other upright
export const DETAIL = 10;                              // path items a shape, on average: a font's outlines are detailed

type Contour = [number, number][];
export interface Shape { bits: Uint8Array; aspect: number; bottom: number; height: number }   // bottom, height: em, from the baseline up
export interface Reference { c: string; family: string; shape: Shape; d: string }   // d: its outline, em, y up
export interface Cluster { page: number; drawings: number[]; box: Box; em: number; baseline: number; picture?: number }   // (picture: the
                                                        // one a bitmap's characters are read from; drawings then none)
export interface Found { drawings: number[]; box: Box; c: string | null; score: number; rival: string | null; ref: Reference | null }

// ── drawing a shape

/** contours of an SVG path's data (core/svgpath.ts), curves flattened */
function svgContours(d: string): Contour[] {
  const out: Contour[] = [];
  let cur: Contour = [], x = 0, y = 0, sx = 0, sy = 0;
  const flush = () => { if (cur.length > 2) out.push(cur); cur = []; };
  walkPath(d, {
    moveTo(px, py) { flush(); cur.push([px, py]); x = sx = px; y = sy = py; },
    lineTo(px, py) { cur.push([px, py]); x = px; y = py; },
    curveTo(x1, y1, x2, y2, px, py) { bezier(cur, x, y, x1, y1, x2, y2, px, py); x = px; y = py; },
    closePath() { x = sx; y = sy; flush(); },
  });
  flush();
  return out;
}

function bezier(c: Contour, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): void {
  for (let i = 1; i <= 8; i++) {
    const t = i / 8, u = 1 - t;
    c.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]);
  }
}

/** a drawing's contours (page space, y down): its lines and curves, rectangles and quads */
export function drawingContours(pg: PageModel, d: number): Contour[] {
  const it = pg.drawings.items, out: Contour[] = [];
  let cur: Contour = [];
  const flush = () => { if (cur.length > 2) out.push(cur); cur = []; };
  for (let i = it.start[d]!; i < it.start[d + 1]!; i++) {
    const xy = it.xy.subarray(8 * i, 8 * i + 8), k = it.kind[i];
    if (k === Item.RE || k === Item.QU) {
      flush();
      out.push(k === Item.RE ? [[xy[0]!, xy[1]!], [xy[2]!, xy[1]!], [xy[2]!, xy[3]!], [xy[0]!, xy[3]!]] : [[xy[0]!, xy[1]!], [xy[2]!, xy[3]!], [xy[6]!, xy[7]!], [xy[4]!, xy[5]!]]);
      continue;
    }
    const last = cur[cur.length - 1];
    if (!last || Math.abs(last[0] - xy[0]!) > 0.01 || Math.abs(last[1] - xy[1]!) > 0.01) { flush(); cur.push([xy[0]!, xy[1]!]); }
    if (k === Item.L) cur.push([xy[2]!, xy[3]!]);
    else bezier(cur, xy[0]!, xy[1]!, xy[2]!, xy[3]!, xy[4]!, xy[5]!, xy[6]!, xy[7]!);
  }
  flush();
  return out;
}

/** contours filled (nonzero) at scale px a unit, cropped to their ink and reduced to SHAPE × SHAPE */
export function raster(contours: Contour[], scale: number, yUp: boolean): { bits: Uint8Array; aspect: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of contours) for (const [x, y] of c) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (!(x1 > x0 && y1 > y0)) return null;
  const W = Math.max(1, Math.ceil((x1 - x0) * scale)), H = Math.max(1, Math.ceil((y1 - y0) * scale)), img = new Uint8Array(W * H);
  const edges: [number, number, number, number, number][] = [];   // y top, y bottom, x at top, dx/dy, winding
  for (const c of contours) {
    for (let i = 0; i < c.length; i++) {
      const [ax, ay] = c[i]!, [bx, by] = c[(i + 1) % c.length]!;
      const py0 = (yUp ? y1 - ay : ay - y0) * scale, py1 = (yUp ? y1 - by : by - y0) * scale;   // (y up: from its exact top)
      const px0 = (ax - x0) * scale, px1 = (bx - x0) * scale;
      if (py0 === py1) continue;
      const w = py1 > py0 ? 1 : -1, top = Math.min(py0, py1), bot = Math.max(py0, py1), xt = py0 < py1 ? px0 : px1;
      edges.push([top, bot, xt, (px1 - px0) / (py1 - py0), w]);
    }
  }
  for (let row = 0; row < H; row++) {
    const y = row + 0.5, xs: [number, number][] = [];
    for (const [top, bot, xt, slope, w] of edges) if (top <= y && y < bot) xs.push([xt + (y - top) * slope, w]);
    xs.sort((a, b) => a[0] - b[0]);
    let wind = 0;
    for (let i = 0; i < xs.length - 1; i++) {
      wind += xs[i]![1];
      if (wind !== 0) for (let x = Math.max(0, Math.ceil(xs[i]![0] - 0.5)); x < Math.min(W, Math.ceil(xs[i + 1]![0] - 0.5)); x++) img[row * W + x] = 1;
    }
  }
  return { bits: reduce(img, W, H), aspect: (x1 - x0) / (y1 - y0) };
}

/** an image of ink (W × H, 1 inked) reduced to SHAPE × SHAPE: each cell inked where half its area or more is (a pixel's
 *  sample shifted a row or column at 24 px) */
function reduce(img: Uint8Array, W: number, H: number): Uint8Array {
  const bits = new Uint8Array(SHAPE * SHAPE);
  for (let r = 0; r < SHAPE; r++) for (let c = 0; c < SHAPE; c++) {
    const ya = Math.floor((r * H) / SHAPE), yb = Math.max(ya + 1, Math.floor(((r + 1) * H) / SHAPE));
    const xa = Math.floor((c * W) / SHAPE), xb = Math.max(xa + 1, Math.floor(((c + 1) * W) / SHAPE));
    let ink = 0;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) ink += img[y * W + x]!;
    bits[r * SHAPE + c] = ink * 2 >= (yb - ya) * (xb - xa) ? 1 : 0;
  }
  return bits;
}

/** the share of both shapes' ink the other explains within a cell (a pixel's offset or a heavier stroke is no
 *  difference; a missing or added stroke is) */
export function overlap(a: Shape, b: Shape): number {
  if (Math.max(a.aspect, b.aspect) / Math.max(Math.min(a.aspect, b.aspect), 1e-6) > ASPECT) return 0;
  const nearA = spread(a.bits), nearB = spread(b.bits);
  let inkA = 0, inkB = 0, okA = 0, okB = 0;
  for (let i = 0; i < a.bits.length; i++) {
    if (a.bits[i]) { inkA++; okA += nearB[i]!; }
    if (b.bits[i]) { inkB++; okB += nearA[i]!; }
  }
  return inkA + inkB ? (okA + okB) / (inkA + inkB) : 0;
}

const spreads = new WeakMap<Uint8Array, Uint8Array>();
/** a shape's bits spread a cell every way (1 where it has ink within a cell), once a shape */
function spread(m: Uint8Array): Uint8Array {
  let out = spreads.get(m);
  if (out) return out;
  out = new Uint8Array(m.length);
  for (let r = 0; r < SHAPE; r++) for (let c = 0; c < SHAPE; c++) {
    if (!m[r * SHAPE + c]) continue;
    for (let rr = Math.max(0, r - 1); rr <= Math.min(SHAPE - 1, r + 1); rr++) for (let cc = Math.max(0, c - 1); cc <= Math.min(SHAPE - 1, c + 1); cc++) out[rr * SHAPE + cc] = 1;
  }
  spreads.set(m, out);
  return out;
}

// ── references

const CANDIDATE = /^[A-Za-z0-9\u0391-\u03A9\u03B1-\u03C9ϕϑϵℕℤℚℝℂ+\-−×÷=<>()[\]{}|√∫∑∏±·.,:;'′″∞∂∇≤≥≠≈→←⇒∈∪∩°%/!…⋯•]$/u;   // (the papers'
                                                    // characters: Latin, Greek and maths signs, no letter they never print)

/** an outline's shape (its path data in em, y up): its ink's bitmap, aspect ratio, bottom and height in em */
export function shapeOf(d: string): Shape | null {
  const contours = svgContours(d);
  let y0 = Infinity, y1 = -Infinity;
  for (const k of contours) for (const [, y] of k) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const r = raster(contours, PX, true);
  return r ? { ...r, bottom: y0, height: y1 - y0 } : null;
}

/** a reference from an outline in em, y up */
function svgReference(c: string, family: string, d: string): Reference | null {
  const shape = shapeOf(d);
  return shape ? { c, family, shape, d } : null;
}

/** the document's printed glyphs, one reference a distinct outline (its character as the page names it) */
export function docReferences(doc: DocModel): Reference[] {
  const raw = doc.raw, named = new Map<number, string>(), out: Reference[] = [];
  for (let p = 0; p < doc.pages; p++) {
    const g = doc.page(p).glyphs;
    for (let k = 0; k < g.n; k++) {
      const r = g.raw[k]!, kind = r >= 0 ? raw.pages[p]!.glyphs.kind[r]! : -1;
      if (kind >= 0 && !named.has(kind) && !isSpace(g.c[k]!) && CANDIDATE.test(g.c[k]!)) named.set(kind, g.c[k]!);
    }
  }
  for (const [kind, c] of named) {
    const f = doc.fonts[raw.kinds.font[kind]!], family = f ? `${f.family}${f.bold ? "-bold" : ""}${f.italic ? "-italic" : ""}` : "";   // (its face as
    const ref = svgReference(c, family, raw.kinds.outline[kind]!);                                                                     //  outlinereads names it)
    if (ref) out.push(ref);
  }
  return out;
}

const fontRefs = new Map<string, Reference[]>();

/** a font file's Latin, Greek and symbol glyphs as references; a symbol-encoded one's (Symbol, MT Extra) by its private
 *  codes, read through the encoding */
export function fontReferences(file: string, family: string, encoding: Encoding = null): Reference[] {
  let have = fontRefs.get(file);
  if (have) return have;
  const font = new mupdf.Font(family, fs.readFileSync(file)), chars: string[] = [], codes: number[] = [];
  if (encoding) {
    for (let o = 0xF021; o <= 0xF0FF; o++) {
      const c = fontChar(String.fromCodePoint(o), encoding);
      if (c && CANDIDATE.test(c) && font.encodeCharacter(o) > 0) { chars.push(c); codes.push(o); }
    }
  } else {
    for (let cp = 0x21; cp < 0x2300; cp++) {
      const c = String.fromCodePoint(cp);
      if ((cp < 0x250 || (0x370 <= cp && cp < 0x400) || cp >= 0x2000) && CANDIDATE.test(c) && font.encodeCharacter(cp) > 0) { chars.push(c); codes.push(cp); }
    }
  }
  const kinds = glyphKinds(codes.map((o) => ({ font, gid: font.encodeCharacter(o) })));
  have = chars.flatMap((c, i) => { const r = svgReference(c, family, kinds.outline[i]!); return r ? [r] : []; });
  fontRefs.set(file, have);
  return have;
}

// ── clusters and their characters

/** a character drawn as a filled outline: a filled shape no bigger than a character, not a rectangle, detailed enough */
function glyphlike(pg: PageModel, d: number, em: number): boolean {
  const ds = pg.drawings, w = ds.box[4 * d + 2]! - ds.box[4 * d]!, h = ds.box[4 * d + 3]! - ds.box[4 * d + 1]!;
  if (ds.kind[d] !== DrawKind.SHAPE || ds.fill[d] === -1 || ds.stroke[d] !== -1 || w > 1.4 * em || h > 1.4 * em || w * h <= 0) return false;
  let n = 0, rects = 0;
  for (let i = ds.items.start[d]!; i < ds.items.start[d + 1]!; i++) { n++; if (ds.items.kind[i] === Item.RE) rects++; }
  return n >= 3 && rects < n;
}

/** a short filled bar: a minus drawn as a shape (BAR: at most its height, its width between the two, em) */
function bar(pg: PageModel, d: number, em: number): boolean {
  const ds = pg.drawings, w = ds.box[4 * d + 2]! - ds.box[4 * d]!, h = ds.box[4 * d + 3]! - ds.box[4 * d + 1]!;
  return ds.fill[d] !== -1 && ds.stroke[d] === -1 && h <= BAR.h * em && BAR.w[0] * em <= w && w <= BAR.w[1] * em;
}
const BAR = { h: 0.12, w: [0.2, 0.8] } as const;

/** the page's clusters: three or more character shapes within half an em of one another, or a drawn stacked fraction
 *  (stacked), a word of text on their line within an em and a half, detailed (DETAIL items a shape on average) with a
 *  curve among them; a bar in or beside one (a minus) joins it */
interface Word { box: Box; size: number; base: number; c: string }
/** the page's printed characters, left to right, each its size and its line's baseline (once a page) */
function pageWords(pg: PageModel): Word[] {
  const had = WORDS.get(pg);
  if (had) return had;
  const g = pg.glyphs, ls = pg.lines(), words: Word[] = [];
  for (let l = 0; l < ls.n; l++) {
    for (let i = ls.start[l]!; i < ls.start[l + 1]!; i++) {
      const k = ls.order[i]!;
      if (!isSpace(g.c[k]!) && g.dir[k] === 0 && g.raw[k]! >= 0) words.push({ box: [g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!], size: g.size[k]!, base: ls.y[k]!, c: ls.c.get(k) ?? g.c[k]! });
    }
  }
  const size = textSize(words), out = words.filter((w) => w.size >= TINY * size);   // (no glyph far smaller than the page's
  WORDS.set(pg, out);                                                                //  text: an invisible one)
  return out;
}
const WORDS = new WeakMap<PageModel, Word[]>();
const TINY = 0.4;
const textSize = (words: readonly Word[]): number => words.map((w) => w.size).sort((a, b) => a - b)[words.length >> 1]!;

/** the character of text on a cluster's line nearest it, within an em and a half either side or inside it: its em and
 *  baseline are the cluster's */
function lineWord(words: readonly Word[], [x0, y0, x1, y1]: Box): Word | null {
  const mid = (y0 + y1) / 2, gap = (w: Word) => Math.min(Math.abs(w.box[2] - x0), Math.abs(w.box[0] - x1));
  const near = words.filter((w) => w.box[1] < mid && mid < w.box[3] + 0.5 * w.size && (Math.abs(w.box[2] - x0) < 1.5 * w.size || Math.abs(w.box[0] - x1) < 1.5 * w.size || (w.box[0] > x0 && w.box[2] < x1)));
  return near.length ? near.reduce((a, b) => (gap(b) < gap(a) ? b : a)) : null;
}

/** the character of text nearest a box, on any side: over or under it too, a fraction's other part; no script's: the 3
 *  of N5 Applications 2021 scheme Q1's "…³" */
function nearestWord(words: readonly Word[], [x0, y0, x1, y1]: Box): Word | null {
  const gap = (w: Word) => Math.max(0, w.box[0] - x1, x0 - w.box[2], w.box[1] - y1, y0 - w.box[3]), size = textSize(words);
  const full = words.filter((w) => w.size >= FULL_SIZE * size);
  return full.length ? full.reduce((a, b) => (gap(b) < gap(a) ? b : a)) : null;
}
const FULL_SIZE = 0.8;                                 // of the page's text size: no script's

/** a drawn stacked fraction: fewer shapes than a cluster asks, a short rule (FRACTION em) across them, within its
 *  width, and their contours, some wholly over it, some wholly under (a numerator and denominator drawn as one outline:
 *  old AH Chemistry 2015's ½ and 1½ coefficients). The rule stays a drawing: the formula's bar its digits are read with,
 *  as a fraction printed in glyphs is */
function stacked(pg: PageModel, group: readonly number[], em: number): boolean {
  const ds = pg.drawings, b = (d: number): Box => [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
  const g = group.map(b).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]);
  const contours = group.flatMap((d) => drawingContours(pg, d)), tol = FRACTION.tol * em;
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] !== DrawKind.H) continue;
    const [x0, y0, x1, y1] = b(d), y = (y0 + y1) / 2;
    if (x1 - x0 < FRACTION.w[0] * em || x1 - x0 > FRACTION.w[1] * em || g[0] < x0 - tol || g[2] > x1 + tol || !(g[1] < y && y < g[3])) continue;
    if (contours.some((c) => c.every(([, cy]) => cy < y)) && contours.some((c) => c.every(([, cy]) => cy > y))) return true;
  }
  return false;
}
const FRACTION = { w: [0.3, 1.2], tol: 0.1 } as const;   // em: a stacked fraction's rule (old AH Chemistry 2015's ½, 0.57), its
                                                          //  digits within its width but this
export function outlineClusters(pg: PageModel): Cluster[] {
  const ds = pg.drawings, out: Cluster[] = [], words = pageWords(pg);
  if (!words.length) return out;
  const em0 = textSize(words);
  const cand = Array.from({ length: ds.n }, (_, d) => d).filter((d) => glyphlike(pg, d, em0));
  const box = (d: number): Box => [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
  const taken = new Set<number>();
  for (const seed of cand) {
    if (taken.has(seed)) continue;
    const group = [seed], todo = [seed];
    taken.add(seed);
    while (todo.length) {
      const b = box(todo.pop()!);
      for (const o of cand) {
        if (taken.has(o)) continue;
        const c = box(o);
        if (c[0] < b[2] + 0.5 * em0 && b[0] < c[2] + 0.5 * em0 && c[1] < b[3] + 0.5 * em0 && b[1] < c[3] + 0.5 * em0) { taken.add(o); group.push(o); todo.push(o); }
      }
    }
    if (group.length < 3 && !stacked(pg, group, em0)) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, items = 0, curve = false;
    for (const d of group) {
      const b = box(d); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]);
      for (let i = ds.items.start[d]!; i < ds.items.start[d + 1]!; i++) { items++; if (ds.items.kind[i] === Item.C) curve = true; }
    }
    if (items / group.length < DETAIL || !curve || group.length > 60) continue;
    for (let d = 0; d < ds.n; d++) {                 // (a minus drawn as a bar, too few items to look like a character: one
      if (taken.has(d) || !bar(pg, d, em0)) continue; //  in or beside the cluster is one of its characters)
      const b = box(d), cy = (b[1] + b[3]) / 2;
      if (b[0] < x1 + 0.5 * em0 && x0 - 0.5 * em0 < b[2] && y0 <= cy && cy <= y1) {
        taken.add(d); group.push(d); x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[2]);
      }
    }
    const near = lineWord(words, [x0, y0, x1, y1]);
    out.push({ page: pg.index, drawings: group.sort((a, b) => ds.box[4 * a]! - ds.box[4 * b]!), box: [x0, y0, x1, y1], em: near?.size ?? (y1 - y0) / 0.7, baseline: near?.base ?? NaN });
  }
  return out;
}

/** a cluster's characters: its shapes, those whose ink overlaps across joined (an "i"'s dot over its stem), each
 *  matched against the references */
export function readCluster(pg: PageModel, cl: Cluster, refs: readonly Reference[]): Found[] {
  const groups: { drawings: number[]; contours: Contour[]; box: Box }[] = [];
  const boxOf = (cs: readonly Contour[]): Box => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of cs) for (const [x, y] of c) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return [x0, y0, x1, y1];
  };
  for (const d of cl.drawings) {                     // (each drawing's contours by character: one shape may hold a word, "cot")
    for (const c of drawingContours(pg, d)) {
      const b = boxOf([c]);
      const dot = (q: Box) => q[2] - q[0] <= DOT * cl.em && q[3] - q[1] <= DOT * cl.em;
      const g = groups.find((x) => Math.min(x.box[2], b[2]) - Math.max(x.box[0], b[0]) > 0.6 * Math.min(x.box[2] - x.box[0], b[2] - b[0])
        && Math.max(0, b[1] - x.box[3], x.box[1] - b[3]) <= (dot(b) && dot(x.box) ? 2.5 : 1) * JOIN * cl.em);   // (an i's dot over its
                                                                              //  stem, a colon's dots; not a numerator over its denominator)
      if (g) { if (!g.drawings.includes(d)) g.drawings.push(d); g.contours.push(c); g.box = [Math.min(g.box[0], b[0]), Math.min(g.box[1], b[1]), Math.max(g.box[2], b[2]), Math.max(g.box[3], b[3])]; }
      else groups.push({ drawings: [d], contours: [c], box: b });
    }
  }
  groups.sort((a, b) => a.box[0] - b.box[0]);
  return groups.map(({ contours, ...grp }) => {
    const r = raster(contours, PX / cl.em, false);
    if (!r) return { ...grp, c: null, score: 0, rival: null, ref: null };
    return { ...grp, ...matchShape({ ...r, bottom: (cl.baseline - grp.box[3]) / cl.em, height: (grp.box[3] - grp.box[1]) / cl.em }, Number.isNaN(cl.baseline), refs) };
  });
}

/** a shape's character: the reference it overlaps best, placed as it is on the line (anywhere where free: no line known),
 *  at least SHAPE_MIN and SHAPE_LEAD ahead of the next character's */
function matchShape(shape: Shape, free: boolean, refs: readonly Reference[]): Pick<Found, "c" | "score" | "rival" | "ref"> {
  const best = new Map<string, { score: number; ref: Reference }>();
  for (const ref of refs) {
    const placed = free || (Math.abs(ref.shape.bottom - shape.bottom) <= PLACE && Math.abs(ref.shape.height - shape.height) <= PLACE);
    const script = !placed && shape.height >= SCRIPT[0] * ref.shape.height && shape.height <= SCRIPT[1] * ref.shape.height && /^[0-9a-z+\-−]$/.test(ref.c);
    const apart = !placed && Math.abs(ref.shape.height - shape.height) <= PLACE && /^[\p{L}\p{N}]$/u.test(ref.c);
    if (!placed && !script && !apart) continue;        // (a script: a digit, small letter or sign at a script's size, anywhere; a
                                                       //  fraction's letter or digit, full size off the line)
    const s = overlap(shape, ref.shape);
    if (s > (best.get(ref.c)?.score ?? 0)) best.set(ref.c, { score: s, ref });
  }
  const ranked = [...best].sort((a, b) => b[1].score - a[1].score);
  if (!ranked.length) return { c: null, score: 0, rival: null, ref: null };
  let [top, { score, ref }] = ranked[0]!;
  const same = ranked.filter(([, v]) => score - v.score < SHAPE_LEAD && overlap(v.ref.shape, ref.shape) >= SAME_SHAPE).map(([c]) => c);
  const rival = ranked.find(([c]) => !same.includes(c));
  const latin = /^\p{Script=Greek}$/u.test(top) ? same.find((c) => /^[A-Za-z0-9]$/.test(c)) : undefined;   // (one shape, two characters:
  if (latin) { top = latin; ref = best.get(latin)!.ref; }                                                         //  the Latin one, not its Greek twin)
  let ok = score >= SHAPE_MIN && score - (rival?.[1].score ?? 0) >= SHAPE_LEAD;
  if (!ok && score >= SHAPE_MIN) {                    // (characters alike within a cell, 8 and B: the one alike cell for cell, well ahead)
    const close = ranked.filter(([c, v]) => score - v.score < SHAPE_LEAD && !(same.includes(c) && c !== top)).map(([c, v]) => [c, exact(shape, v.ref.shape), v.ref] as const).sort((a, b) => b[1] - a[1]);
    if (close.length > 1 && close[0]![1] - close[1]![1] >= EXACT_LEAD) {
      const [c, , r] = close[0]!;
      return { c, score: best.get(c)!.score, rival: close[1]![0], ref: r };
    }
  }
  return { c: ok ? top : null, score, rival: ok ? rival?.[0] ?? null : top, ref: ok ? ref : null };   // (unread: the nearest its hint)
}

export const EXACT_LEAD = 0.05;
/** shared ink over all ink, cell for cell, 0 where the aspect ratios differ by more than ASPECT (the naming tool's) */
export const iou = (a: Shape, b: Shape): number => (Math.max(a.aspect, b.aspect) / Math.max(Math.min(a.aspect, b.aspect), 1e-6) > ASPECT ? 0 : exact(a, b));
/** the share of both shapes' ink they share cell for cell (no allowance: what tells shapes alike within a cell apart) */
function exact(a: Shape, b: Shape): number {
  let both = 0, either = 0;
  for (let i = 0; i < a.bits.length; i++) { both += a.bits[i]! & b.bits[i]!; either += a.bits[i]! | b.bits[i]!; }
  return either ? both / either : 0;
}

// ── pictures: characters printed as a bitmap

export const PICTURE = { h: 3, w: 16, least: [0.5, 0.3], blob: 1.5, bar: 0.15, long: 2.5, rule: 0.65 } as const;   // em: a picture
                         // this tall and wide at most, its ink as wide or as tall as least at least, may be characters, none
                         // of its ink's blobs taller than blob (wider only as a bar, a rule or an arrow); a bar no thicker
                         // than bar and long times its thickness; one longer than rule (a minus is 0.56) a rule wherever
export const SPECK = 6;                                // px: a blob of fewer is no ink (an edge's antialiasing)
export const RULE = "─";                               // a rule read from a picture (a fraction's bar): no character, a bar
                                                       // for its formula (outlinereads.ts)
export const ELLIPSIS = { alike: 0.3, apart: [0.5, 4], solid: 0.6 } as const;   // three round dots in a row, alike and on one
                         // foot within alike of their size, apart by apart times it, evenly within alike, each solid (this
                         // share of its box inked, an o a ring): one character, an ellipsis (MathType's …, on its own a
                         // picture), by their own size (a picture of the three alone says no em)
export const MARK = { arrow: [0.8, 2], tall: 0.2, head: 2, shaft: 1, under: 1.2, letters: [2, 3], ring: 0.3, beside: 0.3, high: 0.3, dot: 0.16, solid: 0.7, over: [0.5, 1.2] } as const;
                         // em: a mark a picture holds alone (Higher and N5 Mathematics' schemes, each vector's arrow, 0.9-1.6 em by
                         // 0.1-0.18, all with the head to the right; AH Engineering Science's degrees and recurring dots). An
                         // arrow this wide, no taller than tall, its shaft within shaft px of one thickness over its left half,
                         // its head head times that, letters of a line to the number letters within under under its foot; a ring
                         // (no ink at its middle) no wider or taller than ring, beside of a letter or digit's right and high
                         // over its baseline; a dot no wider or taller than dot, solid inked, over a letter or digit, its foot by
                         // over of that one's size over its baseline
export interface Bitmap { ink: Uint8Array; w: number; h: number; x0: number; y0: number; scale: number }   // ink 1 a pixel
                                                       // inked, w × h; its top left corner on the page (pt); px a pt

/** the page's pictures no bigger than a few characters (PICTURE, by the page's text size), none touching another (a
 *  tile of a larger picture: a photograph cut in strips, a dashed line drawn a dash a picture), and that size */
export function smallPictures(pg: PageModel): { pics: number[]; em: number } {
  const words = pageWords(pg), pics = pg.pictures, out: number[] = [];
  if (!words.length) return { pics: out, em: 0 };
  const em = textSize(words), b = pics.box;
  const touch = (i: number, j: number) => b[4 * i]! <= b[4 * j + 2]! + TILE && b[4 * j]! <= b[4 * i + 2]! + TILE && b[4 * i + 1]! <= b[4 * j + 3]! + TILE && b[4 * j + 1]! <= b[4 * i + 3]! + TILE;
  for (let i = 0; i < pics.n; i++) {
    const w = b[4 * i + 2]! - b[4 * i]!, h = b[4 * i + 3]! - b[4 * i + 1]!;
    if (!(w > 0 && h > 0 && h <= PICTURE.h * em && w <= PICTURE.w * em)) continue;
    let tile = false;
    for (let j = 0; j < pics.n && !tile; j++) tile = j !== i && touch(i, j);
    if (!tile) out.push(i);
  }
  return { pics: out, em };
}
export const TILE = 0.5;                               // pt: pictures this near each other are tiles of one

/** a bitmap's blobs of ink (8-connected), each its pixels and box (px, end exclusive), specks left out */
function inkBlobs(bm: Bitmap): { px: number[]; box: Box }[] {
  const seen = new Uint8Array(bm.w * bm.h), out: { px: number[]; box: Box }[] = [], stack: number[] = [];
  for (let start = 0; start < seen.length; start++) {
    if (!bm.ink[start] || seen[start]) continue;
    const px: number[] = [];
    let x0 = bm.w, y0 = bm.h, x1 = 0, y1 = 0;
    seen[start] = 1; stack.push(start);
    while (stack.length) {
      const i = stack.pop()!, x = i % bm.w, y = (i - x) / bm.w;
      px.push(i); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, j = ny * bm.w + nx;
        if (nx >= 0 && nx < bm.w && ny >= 0 && ny < bm.h && bm.ink[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    if (px.length >= SPECK) out.push({ px, box: [x0, y0, x1, y1] });
  }
  return out;
}

/** a picture's ink read as characters: marks alone (pictureMarks) and a speck between digits (point) by what they
 *  stand on, else its blobs joined into characters (pictureGroups), each matched against the references at the
 *  picture's own size and baseline (fitScale: a bitmap is often scaled past the text beside it), null where its ink is
 *  no characters (none, a blob too large for one, bars alone, one shape with no text on its line); the line of text
 *  beside it gives the first guess */
export function readPicture(pg: PageModel, pic: number, bm: Bitmap, em0: number, refs: readonly Reference[]): { cl: Cluster; found: Found[] } | null {
  const blobs = inkBlobs(bm);
  if (!blobs.length) return null;
  const pt = (b: Box) => onPage(bm, b);
  const all = pt([Math.min(...blobs.map((b) => b.box[0])), Math.min(...blobs.map((b) => b.box[1])), Math.max(...blobs.map((b) => b.box[2])), Math.max(...blobs.map((b) => b.box[3]))]);
  const word = lineWord(pageWords(pg), all);
  let em = word?.size ?? em0, base = word?.base ?? NaN;
  const wd = (b: Box) => b[2] - b[0], ht = (b: Box) => b[3] - b[1];
  const tiny = wd(all) < PICTURE.least[0] * em && ht(all) < PICTURE.least[1] * em;   // (ink smaller than a character's: a speck, or a decimal point)
  const small = pictureMarks(pg, pic, bm, blobs, all, em, base) ?? (tiny ? point(pg, pic, all) : null);
  if (small || tiny) return small;
  if (blobs.some((b) => ht(b.box) > PICTURE.blob * em * bm.scale || (wd(b.box) > PICTURE.blob * em * bm.scale && ht(b.box) > PICTURE.bar * em * bm.scale))) return null;
  const shapes = (emPx: number) => pictureGroups(blobs, emPx).map((g) => {
    const W = wd(g.box), H = ht(g.box), img = new Uint8Array(W * H);
    for (const i of g.px) { const x = i % bm.w, y = (i - x) / bm.w; img[(y - g.box[1]) * W + (x - g.box[0])] = 1; }
    return { box: pt(g.box), bits: reduce(img, W, H), aspect: W / H, kind: g.kind };
  });
  let got = shapes(em * bm.scale);
  if (got.every((g) => g.kind === "dots")) em = nearestWord(pageWords(pg), all)?.size ?? em;   // (ink that says no size: its neighbour's, N5 2024 scheme Q1's …/12)
  const fit = got.every((g) => g.kind === "dots") ? null : fitScale(got, refs, em0, word ? { em, base } : null);
  if (fit) {
    if (Math.abs(fit.em / em - 1) > 0.1) got = shapes(fit.em * bm.scale);
    em = fit.em; base = fit.base;
  }
  const rule = (g: { box: Box; kind?: string }) => g.kind === "rule" || (!g.kind && ht(g.box) <= PICTURE.bar * em && wd(g.box) > PICTURE.rule * em);   // (a bar
  const found = got.map((g): Found => {                                                                                                 //  longer than a minus too)
    if (rule(g)) return { drawings: [], box: g.box, c: RULE, score: 1, rival: null, ref: null };
    const m = matchShape({ bits: g.bits, aspect: g.aspect, bottom: Number.isNaN(base) ? 0 : (base - g.box[3]) / em, height: ht(g.box) / em }, Number.isNaN(base), refs);
    return { drawings: [], box: g.box, ...(g.kind === "dots" && !m.c ? { c: "…", score: 1, rival: null, ref: null } : m) };   // (three dots: an ellipsis,
  });                                                                                                              //  however placed)
  const chars = found.filter((f) => f.c !== RULE);
  if (!chars.length || (chars.length === 1 && !word && chars[0]!.c !== "…")) return null;   // (a bar alone, a lone shape with no text on its line: a
  return { cl: { page: pg.index, drawings: [], picture: pic, box: all, em, baseline: base }, found };   //  diagram's line or circle, no character)
}

const onPage = (bm: Bitmap, b: Box): Box => [bm.x0 + b[0] / bm.scale, bm.y0 + b[1] / bm.scale, bm.x0 + b[2] / bm.scale, bm.y0 + b[3] / bm.scale];

/** a blob an arrow by its shape: a level shaft of one thickness, a head at least MARK.head times that in its right half */
function arrowShaped({ px, box }: { px: number[]; box: Box }, bm: Bitmap): boolean {
  const W = box[2] - box[0], top = new Int32Array(W).fill(bm.h), foot = new Int32Array(W);
  for (const i of px) {
    const x = i % bm.w, y = (i - x) / bm.w, col = x - box[0];
    if (y < top[col]!) top[col] = y;
    if (y >= foot[col]!) foot[col] = y + 1;
  }
  const half = W >> 1, thick = Array.from(top, (t, col) => foot[col]! - t), shaft = thick[half >> 1]!;
  return thick.slice(half >> 2, half).every((t) => Math.abs(t - shaft) <= MARK.shaft) && Math.max(...thick.slice(half)) >= MARK.head * shaft;   // (past its tail's end, rounded)
}

/** the mark a blob is, by its shape and what it stands on: an arrow over a vector's letters, a ring against a letter or
 *  digit's top right, a dot over one (a recurring decimal's); null for any other ink (a bullet, a tick box, a speck) */
function markOf(ws: readonly Word[], blob: { px: number[]; box: Box }, bm: Bitmap, [x0, y0, x1, y1]: Box, em: number): string | null {
  const W = x1 - x0, H = y1 - y0, cx = (x0 + x1) / 2, alnum = ws.filter((w) => /^[\p{L}\p{N}]$/u.test(w.c));
  if (MARK.arrow[0] * em <= W && W <= MARK.arrow[1] * em && H <= MARK.tall * em) {
    const under = alnum.filter((w) => x0 - 0.5 <= (w.box[0] + w.box[2]) / 2 && (w.box[0] + w.box[2]) / 2 <= x1 + 0.5 && 0 < w.base - y1 && w.base - y1 < MARK.under * w.size);
    return arrowShaped(blob, bm) && MARK.letters[0] <= under.length && under.length <= MARK.letters[1] ? "→" : null;
  }
  const b = blob.box, mid = bm.ink[((b[1] + b[3]) >> 1) * bm.w + ((b[0] + b[2]) >> 1)];
  if (W > MARK.ring * em || H > MARK.ring * em) return null;
  if (!mid) return alnum.some((w) => Math.abs(x0 - w.box[2]) <= MARK.beside * w.size && MARK.high * w.size <= w.base - y1 && w.base - y0 <= w.size) ? "°" : null;
  if (W > MARK.dot * em || H > MARK.dot * em || blob.px.length < MARK.solid * (b[2] - b[0]) * (b[3] - b[1])) return null;
  return alnum.some((w) => w.box[0] - 0.5 <= cx && cx <= w.box[2] + 0.5 && MARK.over[0] * w.size <= w.base - y1 && w.base - y1 <= MARK.over[1] * w.size) ? "˙" : null;
}

/** a picture holding marks and nothing else, read: every blob one (a blob unread would be lost with the picture), three
 *  dots in a row none (an ellipsis, pictureGroups') */
function pictureMarks(pg: PageModel, pic: number, bm: Bitmap, blobs: readonly { px: number[]; box: Box }[], all: Box, em: number, base: number): { cl: Cluster; found: Found[] } | null {
  const ws = pageWords(pg), found: Found[] = [];
  for (const b of [...blobs].sort((p, q) => p.box[0] - q.box[0])) {
    const box = onPage(bm, b.box), c = markOf(ws, b, bm, box, em);
    if (!c) return null;
    found.push({ drawings: [], box, c, score: 1, rival: null, ref: null });
  }
  if (pictureGroups(blobs, em * bm.scale).some((g) => g.kind === "dots")) return null;
  return { cl: { page: pg.index, drawings: [], picture: pic, box: all, em, baseline: base }, found };
}

/** a speck of ink between two digits of its line, on one baseline, each within POINT_GAP of their size of it: a decimal
 *  point printed as a picture (old AH Chemistry 2011 MS's, each point a bitmap), "·" its foot over the baseline (by
 *  RAISED of their size), else "." */
function point(pg: PageModel, pic: number, ink: Box): { cl: Cluster; found: Found[] } | null {
  const ws = pageWords(pg), cy = (ink[1] + ink[3]) / 2;
  const by = (left: boolean) => ws.find((w) => /^\p{Nd}$/u.test(w.c) && w.box[1] < cy && cy < w.box[3] + 0.2 * w.size
    && Math.abs(left ? ink[0] - w.box[2] : w.box[0] - ink[2]) <= POINT_GAP * w.size);
  const l = by(true), r = by(false);
  if (!l || !r || Math.abs(l.base - r.base) > 0.1 * l.size) return null;
  const c = l.base - ink[3] > RAISED * l.size ? "·" : ".";
  return { cl: { page: pg.index, drawings: [], picture: pic, box: ink, em: l.size, baseline: l.base }, found: [{ drawings: [], box: ink, c, score: 1, rival: null, ref: null }] };
}
export const POINT_GAP = 0.5, RAISED = 0.15;

/** a picture's blobs as characters, left to right: blobs one over another joined as readCluster joins contours (an i's
 *  dot, a colon), bars (thin, long for their height) only with each other (=, ≡); then each bar with ink over and under
 *  it a rule (a fraction's bar), else joined to the one shape right over or under it (≤, ≥, ±; ÷'s dots); three round
 *  solid dots in a row, alike, evenly apart, one (an ellipsis, by their own size: the picture's may be any) */
function pictureGroups(blobs: readonly { px: number[]; box: Box }[], emPx: number): { px: number[]; box: Box; kind?: "dots" | "rule" }[] {
  type G = { px: number[]; box: Box; kind?: "dots" | "rule"; thin: boolean };
  const wd = (b: Box) => b[2] - b[0], ht = (b: Box) => b[3] - b[1], cx = (b: Box) => (b[0] + b[2]) / 2;
  const thin = (b: Box) => ht(b) <= PICTURE.bar * emPx && wd(b) >= PICTURE.long * ht(b), dot = (b: Box) => wd(b) <= DOT * emPx && ht(b) <= DOT * emPx;
  const over = (a: Box, b: Box) => Math.max(0, b[1] - a[3], a[1] - b[3]);
  const merge = (g: G, b: { px: number[]; box: Box }) => { g.px.push(...b.px); g.box = [Math.min(g.box[0], b.box[0]), Math.min(g.box[1], b.box[1]), Math.max(g.box[2], b.box[2]), Math.max(g.box[3], b.box[3])]; };
  let groups: G[] = [];
  for (const b of [...blobs].sort((p, q) => p.box[0] - q.box[0] || p.box[1] - q.box[1])) {
    const t = thin(b.box);
    const g = groups.find((x) => x.thin === t && (t
      ? Math.abs(x.box[0] - b.box[0]) <= 0.1 * emPx && Math.abs(x.box[2] - b.box[2]) <= 0.1 * emPx && over(x.box, b.box) <= JOIN * emPx
      : Math.min(x.box[2], b.box[2]) - Math.max(x.box[0], b.box[0]) > 0.6 * Math.min(wd(x.box), wd(b.box)) && over(x.box, b.box) <= (dot(b.box) && dot(x.box) ? 2.5 : 1) * JOIN * emPx));
    if (g) merge(g, b);
    else groups.push({ px: [...b.px], box: [...b.box], thin: t });
  }
  for (const bar of groups.filter((g) => g.thin)) {  // (a bar: a fraction's, or part of the sign over or under it)
    const on = (g: G) => !g.thin && bar.box[0] <= cx(g.box) && cx(g.box) <= bar.box[2];
    const above = groups.filter((g) => on(g) && g.box[3] <= bar.box[1] + 1 && bar.box[1] - g.box[3] <= emPx);
    const below = groups.filter((g) => on(g) && g.box[1] >= bar.box[3] - 1 && g.box[1] - bar.box[3] <= emPx);
    const near = [...above, ...below].filter((g) => over(g.box, bar.box) <= JOIN * emPx);
    const divide = above.length === 1 && below.length === 1 && near.length === 2 && near.every((g) => dot(g.box) && Math.abs(cx(g.box) - cx(bar.box)) <= 0.1 * emPx);
    if (divide) { for (const g of near) { merge(bar, g); groups = groups.filter((x) => x !== g); } bar.thin = false; continue; }   // (÷)
    if (above.length && below.length) { bar.kind = "rule"; continue; }
    const sign = near.length === 1 && wd(near[0]!.box) <= 1.3 * wd(bar.box) && wd(bar.box) <= 1.3 * wd(near[0]!.box) ? near[0]! : null;
    if (sign) { merge(sign, bar); groups = groups.filter((x) => x !== bar); }   // (≤ ≥ ±: the bar under or over its sign)
  }
  groups.sort((p, q) => p.box[0] - q.box[0]);
  for (let i = 0; i + 2 < groups.length; i++) {
    const [a, b, c] = [groups[i]!, groups[i + 1]!, groups[i + 2]!], g1 = b.box[0] - a.box[2], g2 = c.box[0] - b.box[2], d = Math.max(wd(a.box), ht(a.box));
    const round = (x: G) => !x.thin && Math.abs(wd(x.box) - ht(x.box)) <= ELLIPSIS.alike * d && Math.abs(wd(x.box) - wd(a.box)) <= ELLIPSIS.alike * d
      && Math.abs(x.box[3] - a.box[3]) <= ELLIPSIS.alike * d && x.px.length >= ELLIPSIS.solid * wd(x.box) * ht(x.box);
    if (![a, b, c].every(round)) continue;
    if (g1 < ELLIPSIS.apart[0] * d || g2 < ELLIPSIS.apart[0] * d || Math.max(g1, g2) > ELLIPSIS.apart[1] * d || Math.abs(g1 - g2) > ELLIPSIS.alike * d) continue;
    groups.splice(i, 3, { px: [...a.px, ...b.px, ...c.px], box: [a.box[0], Math.min(a.box[1], b.box[1], c.box[1]), c.box[2], Math.max(a.box[3], b.box[3], c.box[3])], kind: "dots", thin: false });
  }
  return groups.map(({ thin: _, ...g }) => g);
}

export const FIT = { alike: 0.9, tall: 0.3, range: [0.6, 2.5], most: 200, gain: 0.2 } as const;   // a shape this alike a reference
                         // this tall (em) or more says its size and baseline; within range of the page's text size; the
                         // most of them tried; over the line's, by gain a shape at least
/** a picture's size and baseline (pt): of those its shapes alike their references say, the one the most of them are
 *  read placed at, by their summed overlap; the line's (line) unless one reads its shapes better by FIT.gain a shape;
 *  null where none says one */
function fitScale(shapes: readonly { box: Box; bits: Uint8Array; aspect: number }[], refs: readonly Reference[], text: number, line: { em: number; base: number } | null): { em: number; base: number } | null {
  const pairs = shapes.map((sh) => refs.flatMap((ref) => {
    const score = overlap({ ...sh, bottom: 0, height: 0 }, ref.shape);
    return score >= SHAPE_MIN ? [{ ref, score }] : [];
  }));
  const tries = new Map<string, { em: number; base: number }>();
  shapes.forEach((sh, i) => {
    for (const { ref, score } of pairs[i]!) {
      if (score < FIT.alike || ref.shape.height < FIT.tall) continue;
      const em = (sh.box[3] - sh.box[1]) / ref.shape.height, base = sh.box[3] + ref.shape.bottom * em;
      if (em < FIT.range[0] * text || em > FIT.range[1] * text) continue;
      const key = `${Math.round(em * 10)},${Math.round(base * 5)}`;
      if (!tries.has(key) && tries.size < FIT.most) tries.set(key, { em, base });
    }
  });
  const read = (t: { em: number; base: number }) => {
    let sum = 0;
    shapes.forEach((sh, i) => {
      const bottom = (t.base - sh.box[3]) / t.em, height = (sh.box[3] - sh.box[1]) / t.em;
      let m = 0;
      for (const { ref, score } of pairs[i]!) if (score > m && Math.abs(ref.shape.bottom - bottom) <= PLACE && Math.abs(ref.shape.height - height) <= PLACE) m = score;
      sum += m;
    });
    return sum;
  };
  let best: { em: number; base: number } | null = null, top = 0;
  for (const t of tries.values()) {
    const sum = read(t);
    if (sum > top + 1e-9) { top = sum; best = t; }
  }
  return line && (!best || top < read(line) + FIT.gain * shapes.length) ? line : best;
}
