// Outline characters, the trial (stage1-pdf 5.11): formulas whose characters are drawn as filled paths, not text
// (AH Mathematics 2018-2019's MathType set as outlines), read back as characters by their shapes.
//   outlineClusters(pg) -> the page's clusters of character-like shapes beside its text, each with its em and baseline
//   readCluster(cluster, refs) -> each character found in it: the drawings it is, its box, the character matched or null
//   docReferences(doc) -> the document's own printed glyphs as reference shapes; fontReferences(file, family) -> a font's
// Shapes are compared as 24 × 24 bitmaps of their ink (drawn at 64 px an em, cropped, reduced), as names.py did: the
// best overlap (shared ink over all ink) at least SHAPE_MIN and SHAPE_LEAD ahead of the next character, aspect ratios
// within 1.25, bottom and height within PLACE em of the reference's. References are the document's printed glyphs, the
// project's own fonts and the installed copies of the papers' (core/fonts.ts: Times New Roman, Symbol, MT Extra; the
// user, 2026-10-23), opened by the run, nothing of them kept.

import fs from "node:fs";
import * as mupdf from "mupdf";
import { isSpace } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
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
export interface Cluster { page: number; drawings: number[]; box: Box; em: number; baseline: number }
export interface Found { drawings: number[]; box: Box; c: string | null; score: number; rival: string | null; ref: Reference | null }

// ── drawing a shape

/** contours of an SVG path's data (absolute and relative M L H V C Q Z), curves flattened */
function svgContours(d: string): Contour[] {
  const out: Contour[] = [];
  let cur: Contour = [], cmd = "", rel = false, cx = 0, cy = 0, sx = 0, sy = 0;
  const nums: number[] = [];
  const flush = () => { if (cur.length > 2) out.push(cur); cur = []; };
  const need: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0 };
  const run = () => {
    const ox = rel ? cx : 0, oy = rel ? cy : 0, a = nums;
    if (cmd === "M") { flush(); cx = sx = a[0]! + ox; cy = sy = a[1]! + oy; cur.push([cx, cy]); cmd = "L"; return; }
    if (cmd === "L") { cx = a[0]! + ox; cy = a[1]! + oy; cur.push([cx, cy]); }
    else if (cmd === "H") { cx = a[0]! + ox; cur.push([cx, cy]); }
    else if (cmd === "V") { cy = a[0]! + oy; cur.push([cx, cy]); }
    else if (cmd === "C") { bezier(cur, cx, cy, a[0]! + ox, a[1]! + oy, a[2]! + ox, a[3]! + oy, a[4]! + ox, a[5]! + oy); cx = a[4]! + ox; cy = a[5]! + oy; }
    else if (cmd === "Q") {
      const qx = a[0]! + ox, qy = a[1]! + oy, ex = a[2]! + ox, ey = a[3]! + oy;
      bezier(cur, cx, cy, cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey); cx = ex; cy = ey;
    }
  };
  for (const [tok] of d.matchAll(/[MLHVCQZmlhvcqz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)) {
    if (/[A-Za-z]/.test(tok)) {
      cmd = tok.toUpperCase(); rel = tok !== cmd; nums.length = 0;
      if (cmd === "Z") { cx = sx; cy = sy; flush(); }
      continue;
    }
    nums.push(Number(tok));
    if (nums.length === need[cmd]) { run(); nums.length = 0; }
  }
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
  const bits = new Uint8Array(SHAPE * SHAPE);         // (each cell inked where half its area or more is: a pixel's
  for (let r = 0; r < SHAPE; r++) for (let c = 0; c < SHAPE; c++) {   //  sample shifted a row or column at 24 px)
    const ya = Math.floor((r * H) / SHAPE), yb = Math.max(ya + 1, Math.floor(((r + 1) * H) / SHAPE));
    const xa = Math.floor((c * W) / SHAPE), xb = Math.max(xa + 1, Math.floor(((c + 1) * W) / SHAPE));
    let ink = 0;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) ink += img[y * W + x]!;
    bits[r * SHAPE + c] = ink * 2 >= (yb - ya) * (xb - xa) ? 1 : 0;
  }
  return { bits, aspect: (x1 - x0) / (y1 - y0) };
}

/** the share of both shapes' ink the other explains within a cell (a pixel's offset or a heavier stroke is no
 *  difference; a missing or added stroke is) */
export function overlap(a: Shape, b: Shape): number {
  if (Math.max(a.aspect, b.aspect) / Math.max(Math.min(a.aspect, b.aspect), 1e-6) > ASPECT) return 0;
  const near = (m: Uint8Array, i: number) => {
    const r = Math.floor(i / SHAPE), c = i % SHAPE;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < SHAPE && cc >= 0 && cc < SHAPE && m[rr * SHAPE + cc]) return true;
    }
    return false;
  };
  let inkA = 0, inkB = 0, okA = 0, okB = 0;
  for (let i = 0; i < a.bits.length; i++) {
    if (a.bits[i]) { inkA++; if (near(b.bits, i)) okA++; }
    if (b.bits[i]) { inkB++; if (near(a.bits, i)) okB++; }
  }
  return inkA + inkB ? (okA + okB) / (inkA + inkB) : 0;
}

// ── references

const CANDIDATE = /^[A-Za-z0-9\u0391-\u03A9\u03B1-\u03C9ϕϑϵℕℤℚℝℂ+\-−×÷=<>()[\]{}|√∫∑∏±·.,:;'′″∞∂∇≤≥≠≈→←⇒∈∪∩°%/!]$/u;   // (the papers'
                                                    // characters: Latin, Greek and maths signs, no letter they never print)

/** a reference from an outline in em, y up: its ink's bottom and height in em */
function svgReference(c: string, family: string, d: string): Reference | null {
  const contours = svgContours(d);
  let y0 = Infinity, y1 = -Infinity;
  for (const k of contours) for (const [, y] of k) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const r = raster(contours, PX, true);
  return r ? { c, family, shape: { ...r, bottom: y0, height: y1 - y0 }, d } : null;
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

/** the page's clusters: three or more character shapes within half an em of one another, a word of text on their
 *  line within an em and a half, detailed (DETAIL items a shape on average) with a curve among them; a bar in or
 *  beside one (a minus) joins it */
export function outlineClusters(pg: PageModel): Cluster[] {
  const g = pg.glyphs, ds = pg.drawings, ls = pg.lines(), out: Cluster[] = [];
  const words: { box: Box; size: number; base: number }[] = [];
  for (let l = 0; l < ls.n; l++) {
    for (let i = ls.start[l]!; i < ls.start[l + 1]!; i++) {
      const k = ls.order[i]!;
      if (!isSpace(g.c[k]!) && g.dir[k] === 0) words.push({ box: [g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!], size: g.size[k]!, base: ls.y[k]! });
    }
  }
  if (!words.length) return out;
  const em0 = words.map((w) => w.size).sort((a, b) => a - b)[words.length >> 1]!;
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
    if (group.length < 3) continue;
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
    const mid = (y0 + y1) / 2;
    const near = words.filter((w) => w.box[1] < mid && mid < w.box[3] + 0.5 * w.size && (Math.abs(w.box[2] - x0) < 1.5 * w.size || Math.abs(w.box[0] - x1) < 1.5 * w.size || (w.box[0] > x0 && w.box[2] < x1)));
    near.sort((a, b) => Math.min(Math.abs(a.box[2] - x0), Math.abs(a.box[0] - x1)) - Math.min(Math.abs(b.box[2] - x0), Math.abs(b.box[0] - x1)));
    const em = near.length ? near[0]!.size : (y1 - y0) / 0.7;
    out.push({ page: pg.index, drawings: group.sort((a, b) => ds.box[4 * a]! - ds.box[4 * b]!), box: [x0, y0, x1, y1], em, baseline: near.length ? near[0]!.base : NaN });
  }
  return out;
}

/** a cluster's characters: its shapes, those whose ink overlaps across joined (an "i"'s dot over its stem), each
 *  matched against the references */
export function readCluster(pg: PageModel, cl: Cluster, refs: readonly Reference[]): Found[] {
  const ds = pg.drawings, groups: { drawings: number[]; contours: Contour[]; box: Box }[] = [];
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
    const shape: Shape = { ...r, bottom: (cl.baseline - grp.box[3]) / cl.em, height: (grp.box[3] - grp.box[1]) / cl.em };
    const best = new Map<string, { score: number; ref: Reference }>();
    for (const ref of refs) {
      const placed = Number.isNaN(cl.baseline) || (Math.abs(ref.shape.bottom - shape.bottom) <= PLACE && Math.abs(ref.shape.height - shape.height) <= PLACE);
      const script = !placed && shape.height >= SCRIPT[0] * ref.shape.height && shape.height <= SCRIPT[1] * ref.shape.height && /^[0-9a-z+\-−]$/.test(ref.c);
      const apart = !placed && Math.abs(ref.shape.height - shape.height) <= PLACE && /^[\p{L}\p{N}]$/u.test(ref.c);
      if (!placed && !script && !apart) continue;      // (a script: a digit, small letter or sign at a script's size, anywhere; a
                                                       //  fraction's letter or digit, full size off the line)
      const s = overlap(shape, ref.shape);
      if (s > (best.get(ref.c)?.score ?? 0)) best.set(ref.c, { score: s, ref });
    }
    const ranked = [...best].sort((a, b) => b[1].score - a[1].score);
    if (!ranked.length) return { ...grp, c: null, score: 0, rival: null, ref: null };
    let [top, { score, ref }] = ranked[0]!;
    const same = ranked.filter(([, v]) => score - v.score < SHAPE_LEAD && overlap(v.ref.shape, ref.shape) >= SAME_SHAPE).map(([c]) => c);
    const rival = ranked.find(([c]) => !same.includes(c));
    const latin = same.find((c) => /^[A-Za-z0-9]$/.test(c));   // (one shape, two characters: the Latin one, not its Greek twin)
    if (latin && latin !== top) { top = latin; ref = best.get(latin)!.ref; }
    const ok = score >= SHAPE_MIN && score - (rival?.[1].score ?? 0) >= SHAPE_LEAD;
    return { ...grp, c: ok ? top : null, score, rival: rival?.[0] ?? null, ref: ok ? ref : null };
  });
}
