// Drawings and pictures from the raw trace (docs/converter/1_reading.md, "Drawings, paint-outs and pictures"; PyMuPDF's
// line-art device's). A path op's items are PyMuPDF's: its points through the ctm in C
// floats, three lines closed on their start a rectangle, four lines of a stroke closed on their start a quad; a stroke
// whose items equal those of the drawing just before it, a fill, joins it ("fs"). A path's subpaths more than SPLIT
// apart are drawings of their own; a drawing prints where some of it lies in its clip window; an opaque white fill
// without a stroke is a paint-out, not a drawing. A rule (H or V) is thin: straight lines that are not (a panel, a
// circuit or a box drawn as one polyline) are a shape.
// Boxes and items are handed on rounded to 0.01 pt (page.ts).
//   pageDrawings(raw, p) -> { drawings, paintOuts } (pathItems: PyMuPDF's items for a path op)
//   pagePictures(raw, p) -> Pictures
//   lineCap(ds, d, width), asLine(ds, d): a rule drawn as a line shape (its width, colour, dash and ends)
//   printsWith(g, k): the drawings a glyph prints with (here, not in page.ts, so that the checker's stamp holds no reader)

import { intersect as meet, isEmpty as empty, union as join, type Box } from "../core/geom.ts";
import { r2Even as r2, roundEven } from "../core/geom.ts";
import { UnionFind } from "../core/spatial.ts";
import { settleBlack, WHITE } from "./colour.ts";
import type { Glyphs } from "./page.ts";
import { Cmd, Op, Picture, Within, transformPoint, type RawDoc, type RawPage } from "./trace.ts";

export const SPLIT = 10;          // pt: a path's subpaths this far apart are separate drawings
export const SPLIT_MAX = 400;     // subpaths: a path of more (hatching, a grid) stays one drawing
export const STRAIGHT = 0.6;      // pt: a line whose ends differ by less than this in x (or y) is vertical (horizontal)
export const RULE = 2.5;          // pt: a box thinner than this is a rule
const UNBOUNDED = 1e7;            // pt: MuPDF's infinite bounds come out near ±2^31 (× the ctm)

export const Item = { L: 0, C: 1, RE: 2, QU: 3 } as const;
export const DrawKind = { H: 0, V: 1, SHAPE: 2 } as const;

/** one path's items: kind, 8 coordinates each (l: a, b; c: a, p1, p2, b; re: x0, y0, x1, y1; qu: ul, ur, ll, lr),
 *  the raw command that completed it, and a rectangle's orientation */
interface ItemList { kind: number[]; xy: number[]; cmd: number[]; orient: number[] }

export interface PathItems {      // CSR: drawing d's items are start[d] .. start[d + 1]
  start: Int32Array; kind: Uint8Array; xy: Float64Array; cmd: Int32Array;
  turn?: Int8Array;                 // a rectangle's way round as drawn, ±1 (its corners are kept normalised): a frame's two
}                                   // rectangles drawn opposite ways leave the inner one a hole (none: +1)
export interface Drawings {
  n: number;
  kind: Uint8Array;               // DrawKind
  box: Float64Array;              // 4n, within its clip
  fill: Int32Array; stroke: Int32Array;      // 0xRRGGBB (near-black as 0), −1 none
  width: Float32Array;            // stroke width, pt
  dash: Uint8Array;
  cap: Uint8Array;                // how it ends, as a line (Cap): a fill's sides are its ends, a stroke's as its cap sets
  seq: Int32Array;                // the paint number (the fill's for a merged fill and stroke)
  op: Int32Array; op2: Int32Array;           // the raw op; a merged stroke's op, −1
  items: PathItems;
}
/** a line's ends as the site draws them: square (its own, joining a rule's corners), butt, round */
export const Cap = { SQUARE: 0, BUTT: 1, ROUND: 2 } as const;
const CAP_OF_PDF: Record<number, number> = { 0: Cap.BUTT, 1: Cap.ROUND, 2: Cap.SQUARE, 3: Cap.BUTT };   // (MuPDF's: butt, round,
                                                                                                         //  square, triangle)
export const CAP_MIN = 1;           // pt: a line this thick is exported with its own ends; a thinner one's square ends (the site's,
                                    // joining a rule's corners) are within a quarter point of any
/** a drawing drawn as a line of that width: its ends as the format writes them, where not the site's square ones (N5 CS
 *  2021's grey header bands, filled rectangles drawn as 12.8 pt lines, ran 6.4 pt past their cells' rules) */
export function lineCap(ds: Drawings, d: number, width: number): "butt" | "round" | undefined {
  if (width < CAP_MIN || ds.cap[d] === Cap.SQUARE) return undefined;
  return ds.cap[d] === Cap.ROUND ? "round" : "butt";
}
/** a rule (H or V) as a line shape: its width (its stroke's, else its thickness; 0.25 pt at least), its colour (its
 *  stroke's, else its fill's: N5 CS 2021's grey title bands), its dash and its ends */
export function asLine(ds: Drawings, d: number): { width: number; colour: number; dash: boolean; cap?: "butt" | "round" } {
  const b = ds.box, across = ds.kind[d] === DrawKind.H ? b[4 * d + 3]! - b[4 * d + 1]! : b[4 * d + 2]! - b[4 * d]!;
  const width = ds.stroke[d]! >= 0 && ds.width[d]! > 0 ? ds.width[d]! : across, cap = lineCap(ds, d, width);
  return { width: Math.max(width, 0.25), colour: ds.stroke[d]! >= 0 ? ds.stroke[d]! : ds.fill[d]!, dash: ds.dash[d] === 1, ...(cap ? { cap } : {}) };
}
/** the drawings glyph k prints with: the outline it was read from, all of them where several, a fake bold's stroke */
export function printsWith(g: Glyphs, k: number): number[] {
  const parts = g.parts?.get(k);
  return parts ? [...parts] : g.outline[k]! >= 0 ? [g.outline[k]!] : [];
}
export interface PaintOuts {
  n: number; box: Float64Array; seq: Int32Array; op: Int32Array;
  cover: Uint8Array;              // a rectangle painted opaque, some of it in its clip: its box is what it hides
}
export interface Pictures {
  n: number;
  kind: Uint8Array;               // Picture: IMAGE, IMAGE_MASK, SHADE, TILE
  box: Float64Array;              // 4n, what its clip shows
  full: Float64Array;             // 4n, the whole of it
  seq: Int32Array; op: Int32Array; mask: Uint8Array; px: Int32Array;      // px: 2n
}

type Rect = [number, number, number, number];

const PATH_OPS = new Set<number>([Op.FILL_PATH, Op.STROKE_PATH, Op.CLIP_PATH, Op.CLIP_STROKE_PATH]);

/** PyMuPDF's jm_lineart_path and its Walker over a path op's raw commands (empty: no lines or curves) */
function pathItems(page: RawPage, op: number): { items: ItemList; rect: Rect | null } {
  const out: ItemList = { kind: [], xy: [], cmd: [], orient: [] };
  const fill = page.ops.kind[op] === Op.FILL_PATH, ctm = page.ops.ctm, m = 6 * op;
  const cmds = page.paths.cmd, pts = page.paths.pts;
  let rect: Rect | null = null, k = page.ops.pt[op]!;
  let lx = 0, ly = 0, fx = 0, fy = 0, havemove = false, linecount = 0;
  const include = (x: number, y: number) => {
    if (!rect) return;
    if (x < rect[0]) rect[0] = x;
    if (y < rect[1]) rect[1] = y;
    if (x > rect[2]) rect[2] = x;
    if (y > rect[3]) rect[3] = y;
  };
  const push = (kind: number, xy: number[], c: number, orient = 0) => {
    out.kind.push(kind); out.cmd.push(c); out.orient.push(orient);
    for (let i = 0; i < 8; i++) out.xy.push(xy[i] ?? 0);
  };
  const n = () => out.kind.length;
  const at = (i: number, j: number) => out.xy[8 * i + j]!;
  const drop = (from: number) => { out.kind.length = from; out.cmd.length = from; out.orient.length = from; out.xy.length = 8 * from; };
  const checkquad = (c: number) => {          // (jm_checkquad: the last 4 lines closing on the first one's start)
    const i = n() - 4;
    if (at(i + 3, 2) !== at(i, 0) || at(i + 3, 3) !== at(i, 1)) return;
    linecount = 0;
    const q = [at(i, 0), at(i, 1), at(i + 3, 0), at(i + 3, 1), at(i + 1, 0), at(i + 1, 1), at(i + 2, 0), at(i + 2, 1)];  // ul ur ll lr
    drop(i);
    push(Item.QU, q, c);
  };
  const checkrect = (c: number): boolean => {  // (jm_checkrect: three lines and the close are an axis-aligned rectangle)
    linecount = 0;
    const i = n() - 3;
    const llx = at(i, 0), lly = at(i, 1), lrx = at(i, 2), lry = at(i, 3);
    const urx = at(i + 2, 0), ury = at(i + 2, 1), ulx = at(i + 2, 2), uly = at(i + 2, 3);
    if (lly !== lry || llx !== ulx || ury !== uly || urx !== lrx) return false;
    drop(i);
    // (as PyMuPDF's C layer makes it, unnormalised: the fill-and-stroke merge compares these; normalise() comes after)
    if (uly < lry) push(Item.RE, [ulx, uly, lrx, lry], c, 1);
    else push(Item.RE, [llx, lly, urx, ury], c, -1);
    return true;
  };
  for (let c = page.ops.first[op]!, end = c + page.ops.count[op]!; c < end; c++) {
    switch (cmds[c]) {
      case Cmd.MOVE: {
        const [x, y] = transformPoint(pts[k]!, pts[k + 1]!, ctm, m);
        k += 2;
        lx = fx = x; ly = fy = y;
        if (!rect) rect = [x, y, x, y];
        havemove = true;
        linecount = 0;
        break;
      }
      case Cmd.LINE: {
        const [x, y] = transformPoint(pts[k]!, pts[k + 1]!, ctm, m);
        k += 2;
        include(x, y);
        push(Item.L, [lx, ly, x, y], c);
        lx = x; ly = y;
        if (++linecount === 4 && !fill) checkquad(c);
        break;
      }
      case Cmd.CURVE: {
        linecount = 0;
        const [x1, y1] = transformPoint(pts[k]!, pts[k + 1]!, ctm, m), [x2, y2] = transformPoint(pts[k + 2]!, pts[k + 3]!, ctm, m);
        const [x3, y3] = transformPoint(pts[k + 4]!, pts[k + 5]!, ctm, m);
        k += 6;
        include(x1, y1); include(x2, y2); include(x3, y3);
        push(Item.C, [lx, ly, x1, y1, x2, y2, x3, y3], c);
        lx = x3; ly = y3;
        break;
      }
      case Cmd.CLOSE:
        if (linecount === 3 && checkrect(c)) break;  // (and havemove stays, as in PyMuPDF)
        linecount = 0;
        if (havemove && (lx !== fx || ly !== fy)) {
          push(Item.L, [lx, ly, fx, fy], c);
          lx = fx; ly = fy;
        }
        havemove = false;
        break;
    }
  }
  return { items: out, rect };
}

// (the helpers below grow boxes in place: a heavy page has a million items, and arrays per item cost more than the work)
const NONE = (): Rect => [Infinity, Infinity, -Infinity, -Infinity];
function add(b: Rect, x: number, y: number): void {
  if (x < b[0]) b[0] = x;
  if (x > b[2]) b[2] = x;
  if (y < b[1]) b[1] = y;
  if (y > b[3]) b[3] = y;
}

/** get_drawings' Rect(...).normalize() of each rectangle, after the merge has compared them as made */
function normalise(items: ItemList): void {
  const xy = items.xy;
  for (let i = 0; i < items.kind.length; i++) {
    if (items.kind[i] !== Item.RE) continue;
    const b = 8 * i, x0 = xy[b]!, y0 = xy[b + 1]!, x1 = xy[b + 2]!, y1 = xy[b + 3]!;
    xy[b] = Math.min(x0, x1); xy[b + 1] = Math.min(y0, y1); xy[b + 2] = Math.max(x0, x1); xy[b + 3] = Math.max(y0, y1);
  }
}

/** grow b by the points an item passes through (a curve's ends; its control points only bound it) */
function addEnds(items: ItemList, i: number, b: Rect): void {
  const xy = items.xy, o = 8 * i, kind = items.kind[i];
  add(b, xy[o]!, xy[o + 1]!);
  if (kind === Item.L || kind === Item.RE) add(b, xy[o + 2]!, xy[o + 3]!);
  else if (kind === Item.C) add(b, xy[o + 6]!, xy[o + 7]!);
  else { add(b, xy[o + 2]!, xy[o + 3]!); add(b, xy[o + 4]!, xy[o + 5]!); add(b, xy[o + 6]!, xy[o + 7]!); }
}

/** grow b by the points an item lists (a rectangle or quad lists none) */
function addPoints(items: ItemList, i: number, b: Rect): void {
  const xy = items.xy, o = 8 * i, kind = items.kind[i];
  if (kind !== Item.L && kind !== Item.C) return;
  add(b, xy[o]!, xy[o + 1]!); add(b, xy[o + 2]!, xy[o + 3]!);
  if (kind === Item.C) { add(b, xy[o + 4]!, xy[o + 5]!); add(b, xy[o + 6]!, xy[o + 7]!); }
}

function endsBox(items: ItemList, idx: readonly number[]): Rect {
  const b = NONE();
  for (const i of idx) addEnds(items, i, b);
  return b;
}


/** subpaths grouped where they come within SPLIT -> [item indexes, box] */
function parts(items: ItemList, rect: Rect): [number[], Box][] {
  const n = items.kind.length, xy = items.xy;
  if (n === 1) return [[[0], join(rect, endsBox(items, [0]))]];
  const subs: number[][] = [];
  let lastX = NaN, lastY = NaN;                 // (NaN: no last end, after a rectangle or quad)
  for (let i = 0; i < n; i++) {
    const kind = items.kind[i]!, o = 8 * i;
    if (kind === Item.RE || kind === Item.QU || Number.isNaN(lastX) || Math.abs(xy[o]! - lastX) > 0.01 || Math.abs(xy[o + 1]! - lastY) > 0.01) subs.push([]);
    subs[subs.length - 1]!.push(i);
    if (kind === Item.L) { lastX = xy[o + 2]!; lastY = xy[o + 3]!; }
    else if (kind === Item.C) { lastX = xy[o + 6]!; lastY = xy[o + 7]!; }
    else lastX = lastY = NaN;
  }
  if (subs.length < 2 || subs.length > SPLIT_MAX) {
    const all = Array.from({ length: n }, (_, i) => i);
    return [[all, join(rect, endsBox(items, all))]];
  }
  const boxes = subs.map((sp) => endsBox(items, sp)), group = new UnionFind(subs.length);
  for (let i = 0; i < subs.length; i++) {
    const a = boxes[i]!;
    for (let j = i + 1; j < subs.length; j++) {
      const b = boxes[j]!;
      if (group.find(i) !== group.find(j) && a[0] - SPLIT <= b[2] && b[0] <= a[2] + SPLIT && a[1] - SPLIT <= b[3] && b[1] <= a[3] + SPLIT) group.union(i, j);
    }
  }
  return group.groups().map((g) => Array.from(g).flatMap((i) => subs[i]!)).map((idx) => {
    const e = endsBox(items, idx);
    if (!idx.some((i) => items.kind[i] === Item.C)) return [idx, join(meet(rect, e), e)];
    const ctrl = NONE();
    for (const i of idx) addPoints(items, i, ctrl);
    return [idx, join(meet(rect, join(ctrl, e)), e)];
  });
}

/** a rectangle item's way round as its path drew it, before normalise(): +1 where its corners run (x0, y0), (x1, y0),
 *  (x1, y1), (x0, y1) with x0 < x1, y0 < y1; checkrect() keeps its first corner's x first and its third's after */
function turnOf(items: ItemList, i: number): number {
  const o = 8 * i, xy = items.xy, a = xy[o]!, c = xy[o + 2]!, up = items.orient[i] === 1;
  const b = up ? xy[o + 3]! : xy[o + 1]!, d = up ? xy[o + 1]! : xy[o + 3]!;
  return (c - a) * (d - b) < 0 ? -1 : 1;
}

/** a path op's outline on the page (a clip's, for what it lets show): its items, rectangles normalised with their turns */
export function opOutline(page: RawPage, op: number): { kind: number[]; xy: number[]; turn: number[] } {
  const { items } = pathItems(page, op), turn = items.kind.map((k, i) => (k === Item.RE ? turnOf(items, i) : 0));
  normalise(items);
  return { kind: items.kind, xy: items.xy, turn };
}

/** some of a drawing shows in its window (a window of no width shows a stroke lying along it): a piece of its outline
 *  (lines, curves flattened, rectangles' and quads' sides) meets the window, or, filled, its inside holds the window's
 *  middle (a lens's layers drawn whole and clipped to the figure: every end of theirs outside, old AH Physics 2007 Q10) */
function shown(box: Box, items: ItemList, idx: number[], window: Rect, filled: boolean, evenOdd: boolean, turns: readonly number[]): boolean {
  if (window[0] === -Infinity && window[2] === Infinity && window[1] === -Infinity && window[3] === Infinity) return true;
  const r = meet([box[0] - 0.5, box[1] - 0.5, box[2] + 0.5, box[3] + 0.5], window);
  const along = (window[0] >= window[2] && window[0] - 0.5 <= box[0] && box[2] <= window[2] + 0.5)
    || (window[1] >= window[3] && window[1] - 0.5 <= box[1] && box[3] <= window[3] + 0.5);
  if (empty(r) && !(along && r[0] <= r[2] && r[1] <= r[3])) return false;
  if (!idx.length || (r[0] <= box[0] && r[1] <= box[1] && box[2] <= r[2] && box[3] <= r[3])) return true;
  const g: Box = [r[0] - 0.5, r[1] - 0.5, r[2] + 0.5, r[3] + 0.5];
  let hit = false, w = 0;
  const cx = (g[0] + g[2]) / 2, cy = (g[1] + g[3]) / 2;
  outline(items.kind, items.xy, turns, idx, (ax, ay, bx, by) => {
    if (!hit && meetsBox(ax, ay, bx, by, g)) hit = true;
    if (ay <= cy ? by > cy && (bx - ax) * (cy - ay) - (cx - ax) * (by - ay) > 0 : by <= cy && (bx - ax) * (cy - ay) - (cx - ax) * (by - ay) < 0) w += ay <= cy ? 1 : -1;
  });
  return hit || (filled && (evenOdd ? w % 2 !== 0 : w !== 0));
}

/** each straight piece of an outline's items (kinds, 8 numbers each, rectangles' turns), those of idx in order: lines,
 *  curves in straight steps of STEP pt at most, rectangles' (their way round) and quads' sides; each subpath closed (a
 *  subpath ends where the next item starts elsewhere) */
export function outline(kind: ArrayLike<number>, xy: ArrayLike<number>, turn: ArrayLike<number> | undefined, idx: Iterable<number>,
  edge: (ax: number, ay: number, bx: number, by: number) => void): void {
  let sx = NaN, sy = NaN, lx = NaN, ly = NaN;
  const close = () => { if (!Number.isNaN(sx) && (lx !== sx || ly !== sy)) edge(lx, ly, sx, sy); sx = sy = lx = ly = NaN; };
  for (const i of idx) {
    const o = 8 * i, k = kind[i]!;
    if (k === Item.RE || k === Item.QU) {
      close();
      const pts = k === Item.QU ? [xy[o]!, xy[o + 1]!, xy[o + 2]!, xy[o + 3]!, xy[o + 6]!, xy[o + 7]!, xy[o + 4]!, xy[o + 5]!]
        : rectCorners(xy[o]!, xy[o + 1]!, xy[o + 2]!, xy[o + 3]!, turn?.[i] || 1);
      for (let j = 0; j < 4; j++) edge(pts[2 * j]!, pts[2 * j + 1]!, pts[(2 * j + 2) % 8]!, pts[(2 * j + 3) % 8]!);
      continue;
    }
    if (Number.isNaN(lx) || Math.abs(xy[o]! - lx) > 0.01 || Math.abs(xy[o + 1]! - ly) > 0.01) { close(); sx = lx = xy[o]!; sy = ly = xy[o + 1]!; }
    if (k === Item.L) { edge(lx, ly, xy[o + 2]!, xy[o + 3]!); lx = xy[o + 2]!; ly = xy[o + 3]!; continue; }
    const hull = Math.hypot(xy[o + 2]! - xy[o]!, xy[o + 3]! - xy[o + 1]!) + Math.hypot(xy[o + 4]! - xy[o + 2]!, xy[o + 5]! - xy[o + 3]!)
      + Math.hypot(xy[o + 6]! - xy[o + 4]!, xy[o + 7]! - xy[o + 5]!), n = Math.min(STEPS_MAX, Math.max(4, Math.ceil(hull / STEP)));
    for (let st = 1; st <= n; st++) {               // (a curve: a0, p1, p2, b; its control polygon bounds its length)
      const t = st / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
      const px = a * xy[o]! + b * xy[o + 2]! + c * xy[o + 4]! + e * xy[o + 6]!, py = a * xy[o + 1]! + b * xy[o + 3]! + c * xy[o + 5]! + e * xy[o + 7]!;
      edge(lx, ly, px, py); lx = px; ly = py;
    }
  }
  close();
}
const STEP = 1, STEPS_MAX = 64;     // pt: a curve's straight steps at most this long (a narrow gap between two curves, a
                                    // figure's legs, stays a gap); and how many steps at most

/** a normalised rectangle's corners in its way round */
export const rectCorners = (x0: number, y0: number, x1: number, y1: number, turn: number): number[] =>
  turn >= 0 ? [x0, y0, x1, y0, x1, y1, x0, y1] : [x0, y0, x0, y1, x1, y1, x1, y0];

/** the segment meets the box (Liang-Barsky: clipped to it, a piece is left) */
export function meetsBox(ax: number, ay: number, bx: number, by: number, g: Box): boolean {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [q, r] of [[-dx, ax - g[0]], [dx, g[2] - ax], [-dy, ay - g[1]], [dy, g[3] - ay]] as const) {
    if (q === 0) { if (r < 0) return false; continue; }
    const t = r / q;
    if (q < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t0 <= t1;
}

/** an item drawn level or upright: a straight line, or a rectangle thinner than a rule (rounded to 0.01 pt, ties to even) */
function straight(items: ItemList, i: number): boolean {
  const b = 8 * i, v = (j: number) => roundEven(items.xy[b + j]!, 2);
  if (items.kind[i] === Item.L) return Math.abs(v(1) - v(3)) < STRAIGHT || Math.abs(v(0) - v(2)) < STRAIGHT;
  return items.kind[i] === Item.RE && (v(3) - v(1) < RULE || v(2) - v(0) < RULE);
}

/** a drawing's kind: a rule where every item is straight and the box thin, else a shape (N5 CS 2014 Q15's page panel,
 *  four lines filled, 430 by 480 pt, was an upright through its middle; a circuit drawn as one polyline stays a figure's
 *  shape: its wires as rules would be a table) */
function drawKind(box: Box, items: ItemList, idx: number[]): number {
  const w = box[2] - box[0], h = box[3] - box[1];
  if (Math.min(w, h) >= RULE || !idx.every((i) => straight(items, i))) return DrawKind.SHAPE;
  return w >= h ? DrawKind.H : DrawKind.V;
}


function sameItems(a: ItemList, b: ItemList): boolean {
  if (a.kind.length !== b.kind.length) return false;
  for (let i = 0; i < a.kind.length; i++) if (a.kind[i] !== b.kind[i] || a.orient[i] !== b.orient[i]) return false;
  for (let i = 0; i < a.xy.length; i++) if (a.xy[i] !== b.xy[i]) return false;
  return true;
}

const windowOf = (page: RawPage, op: number): Rect => {
  const w = 4 * page.ops.window[op]!, ws = page.windows;
  return [ws[w]!, ws[w + 1]!, ws[w + 2]!, ws[w + 3]!];
};

export function pageDrawings(raw: RawDoc, p: number): { drawings: Drawings; paintOuts: PaintOuts } {
  const page = raw.pages[p]!, ops = page.ops;
  // (1) PyMuPDF's drawings: path ops with items; a stroke joins the fill appended just before it with the same items
  interface Path { op: number; op2: number; items: ItemList; rect: Rect; stroke: number; width: number; dash: boolean; cap: number }
  const capOf = (op: number) => CAP_OF_PDF[ops.extra[4 * op + 3]!] ?? Cap.SQUARE;
  const paths: Path[] = [];
  let prev: { kind: "f" | "fs" | "s" | "clip" | "group"; items: ItemList | null; path: Path | null } | null = null;
  for (let op = 0; op < ops.n; op++) {
    const kind = ops.kind[op]!;
    if (kind === Op.BEGIN_GROUP) { prev = { kind: "group", items: null, path: null }; continue; }
    if (!PATH_OPS.has(kind)) continue;
    const { items, rect } = pathItems(page, op);
    if (!items.kind.length || !rect) continue;
    if (kind === Op.CLIP_PATH || kind === Op.CLIP_STROKE_PATH) { prev = { kind: "clip", items, path: null }; continue; }
    const m = 6 * op, factor = Math.sqrt(Math.abs(ops.ctm[m]! * ops.ctm[m + 3]! - ops.ctm[m + 1]! * ops.ctm[m + 2]!));
    if (kind === Op.STROKE_PATH && prev?.kind === "f" && prev.path && sameItems(prev.items!, items)) {
      Object.assign(prev.path, { op2: op, stroke: ops.colour[op]!, width: factor * ops.extra[4 * op]!, dash: ops.extra[4 * op + 1] === 1, cap: capOf(op) });
      prev.kind = "fs";
      continue;
    }
    const path: Path = kind === Op.FILL_PATH
      ? { op, op2: -1, items, rect, stroke: -1, width: 0, dash: false, cap: Cap.BUTT }
      : { op, op2: -1, items, rect, stroke: ops.colour[op]!, width: factor * ops.extra[4 * op]!, dash: ops.extra[4 * op + 1] === 1, cap: capOf(op) };
    paths.push(path);
    prev = { kind: kind === Op.FILL_PATH ? "f" : "s", items, path };
  }
  // (2) parts that print, within their window; white fills apart
  const d = { kind: [] as number[], box: [] as number[], fill: [] as number[], stroke: [] as number[], width: [] as number[],
    dash: [] as number[], cap: [] as number[], seq: [] as number[], op: [] as number[], op2: [] as number[], start: [0], ikind: [] as number[],
    xy: [] as number[], cmd: [] as number[], turn: [] as number[] };
  const po = { box: [] as number[], seq: [] as number[], op: [] as number[], cover: [] as number[] };
  for (const path of paths) {
    if (ops.within[path.op]) continue;            // (a soft mask's definition or a tile's cell: never printed)
    const turns = path.items.kind.map((k, i) => (k === Item.RE ? turnOf(path.items, i) : 0));
    normalise(path.items);
    const window = windowOf(page, path.op);
    const fill = ops.kind[path.op] === Op.FILL_PATH ? ops.colour[path.op]! : -1;
    for (const [idx, box0] of parts(path.items, path.rect)) {
      if (!shown(box0, path.items, idx, window, fill !== -1, ops.extra[4 * path.op + 2] === 1, turns)) continue;
      // (a line, no width or height, cut to its window too: Higher GC 2019 P14's one line in five windows; one shown
      //  that stops short of its window, within shown's 0.5 pt, cut to that margin: a shading's stripe kept whole ran
      //  210 pt up over the question before, N5 Biology 2024 Q8's tube)
      const cut = meet(box0, window), near = meet(box0, [window[0] - 0.5, window[1] - 0.5, window[2] + 0.5, window[3] + 0.5]);
      const box = cut[0] <= cut[2] && cut[1] <= cut[3] ? cut : near[0] <= near[2] && near[1] <= near[3] ? near : box0;
      if (fill === WHITE && path.stroke === -1) {
        po.box.push(...box.map(r2)); po.seq.push(ops.seq[path.op]!); po.op.push(path.op);
        po.cover.push(!empty(cut) && ops.alpha[path.op] === 1 && ops.galpha[path.op] === 1 && idx.every((i) => path.items.kind[i] === Item.RE) ? 1 : 0);
        // (a cover's box is what prints: a rectangle its clip shows nothing of covers nothing, AH Chemistry 2018 P's)
        continue;
      }
      d.kind.push(drawKind(box, path.items, idx));
      d.box.push(...box.map(r2));
      d.fill.push(fill === -1 ? -1 : settleBlack(fill));
      d.stroke.push(path.stroke === -1 ? -1 : settleBlack(path.stroke));
      d.width.push(path.width);
      d.dash.push(path.stroke !== -1 && path.dash ? 1 : 0);
      d.cap.push(path.cap);
      d.seq.push(ops.seq[path.op]!);
      d.op.push(path.op); d.op2.push(path.op2);
      for (const i of idx) {
        d.ikind.push(path.items.kind[i]!); d.cmd.push(path.items.cmd[i]!); d.turn.push(turns[i]!);
        for (let j = 0; j < 8; j++) d.xy.push(r2(path.items.xy[8 * i + j]!));
      }
      d.start.push(d.ikind.length);
    }
  }
  return {
    drawings: { n: d.kind.length, kind: Uint8Array.from(d.kind), box: Float64Array.from(d.box), fill: Int32Array.from(d.fill),
      stroke: Int32Array.from(d.stroke), width: Float32Array.from(d.width), dash: Uint8Array.from(d.dash), cap: Uint8Array.from(d.cap), seq: Int32Array.from(d.seq),
      op: Int32Array.from(d.op), op2: Int32Array.from(d.op2),
      items: { start: Int32Array.from(d.start), kind: Uint8Array.from(d.ikind), xy: Float64Array.from(d.xy), cmd: Int32Array.from(d.cmd), turn: Int8Array.from(d.turn) } },
    paintOuts: { n: po.seq.length, box: Float64Array.from(po.box), seq: Int32Array.from(po.seq), op: Int32Array.from(po.op), cover: Uint8Array.from(po.cover) },
  };
}

export function pagePictures(raw: RawDoc, p: number): Pictures {
  const page = raw.pages[p]!, pics = page.pictures, ops = page.ops;
  const out = { kind: [] as number[], box: [] as number[], full: [] as number[], seq: [] as number[], op: [] as number[],
    mask: [] as number[], px: [] as number[] };
  for (let i = 0; i < pics.n; i++) {
    const op = pics.op[i]!;
    if (ops.within[op]! & (Within.MASK | Within.TILE)) continue;
    let full: Box = [pics.box[4 * i]!, pics.box[4 * i + 1]!, pics.box[4 * i + 2]!, pics.box[4 * i + 3]!];
    const box = meet(full, windowOf(page, op));
    if (empty(box)) continue;
    if (full.some((v) => Math.abs(v) > UNBOUNDED)) full = box;   // (a shading that extends without end: what shows)
    out.kind.push(pics.kind[i]!); out.box.push(...box.map(r2)); out.full.push(...full.map(r2)); out.seq.push(ops.seq[op]!); out.op.push(op);
    out.mask.push(pics.kind[i] === Picture.IMAGE ? pics.masked[i]! : 0); out.px.push(pics.px[2 * i]!, pics.px[2 * i + 1]!);
  }
  return { n: out.kind.length, kind: Uint8Array.from(out.kind), box: Float64Array.from(out.box), full: Float64Array.from(out.full),
    seq: Int32Array.from(out.seq), op: Int32Array.from(out.op), mask: Uint8Array.from(out.mask), px: Int32Array.from(out.px) };
}
