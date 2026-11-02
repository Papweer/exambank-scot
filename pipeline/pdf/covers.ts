// What a later paint hides (docs/converter/1_reading.md, "Furniture", hidden text): opaque paint, at alpha 1, in no
// group blended otherwise than normally and under no soft mask, over what was painted before it. A page's covers are its images without a mask
// (their own outline, the unit square through their matrix, within their clip: a turned photograph's box has empty
// corners, old AH Physics 2012 Q3's), its white paint-outs that are covers (paths.ts), and its other filled shapes
// (Higher CS 2018 Q14's grey pill over a first copy of its label). Thin rules never cover: a line struck through text
// is no paint over it.
//   covers(doc, p) -> { holds(box, seq) }: a cover painted after seq holds the box whole (its corners and middle in it, and a shape's outline nowhere through it: a shape need not be
//     convex); together(box, seq): white patches painted after seq hold it between them, meeting over a glyph

import { Grid } from "../core/spatial.ts";
import type { DocModel } from "./page.ts";
import { DrawKind, meetsBox, opOutline, outline } from "./paths.ts";
import { Op, Picture } from "./trace.ts";

export interface Covers { holds(b: ArrayLike<number>, seq: number): boolean; together(b: ArrayLike<number>, seq: number): boolean }

const NORMAL = 0;                   // mupdf.Device.BLEND_MODES' index of "Normal"
const EDGE_IN = 0.5;                // pt: an outline this far inside a box's sides passes through it (one along its edge does not)
const POINTS = 5;                   // along each side: where a box is looked at under several covers
const SLACK = 0.01;                 // pt: a cover's box may fall this short of its shape (boxes are rounded to 0.01 pt, paths.ts)

/** per op: painted inside a group blended otherwise than normally, or under a soft mask (the graphics state's: its
 *  definition, then what it masks until the clip it pushed is popped; AH Physics 2019 Q3's photograph over a beam that
 *  shows through it) */
function translucent(doc: DocModel, p: number): Uint8Array {
  const ops = doc.raw.pages[p]!.ops, out = new Uint8Array(ops.n), groups: number[] = [], clips: boolean[] = [];
  let odd = 0, masks = 0;
  for (let op = 0; op < ops.n; op++) {
    const k = ops.kind[op]!;
    if (k === Op.BEGIN_GROUP) { const b = ops.extra[4 * op + 2]!; groups.push(b); if (b !== NORMAL) odd++; }
    else if (k === Op.END_GROUP && groups.length) { if (groups.pop() !== NORMAL) odd--; }
    else if (k === Op.CLIP_PATH || k === Op.CLIP_STROKE_PATH || k === Op.CLIP_TEXT || k === Op.CLIP_STROKE_TEXT || k === Op.CLIP_IMAGE_MASK) clips.push(false);
    else if (k === Op.BEGIN_MASK) clips.push(true);
    else if (k === Op.END_MASK) masks++;            // (its definition done: what follows is masked)
    else if (k === Op.POP_CLIP && clips.length) { if (clips.pop()) masks = Math.max(0, masks - 1); }
    out[op] = odd > 0 || masks > 0 ? 1 : 0;
  }
  return out;
}

/** each edge of a drawing's outline (paths.ts outline()) */
function edges(doc: DocModel, p: number, d: number, edge: (ax: number, ay: number, bx: number, by: number) => void): void {
  const it = doc.page(p).drawings.items, idx: number[] = [];
  for (let i = it.start[d]!; i < it.start[d + 1]!; i++) idx.push(i);
  outline(it.kind, it.xy, it.turn, idx, edge);
}

/** the winding number of an outline about the point (its parity the even-odd rule's count) */
function windingOf(walk: (edge: (ax: number, ay: number, bx: number, by: number) => void) => void, x: number, y: number): number {
  let w = 0;
  walk((ax, ay, bx, by) => {
    if (ay <= y ? by > y && (bx - ax) * (y - ay) - (x - ax) * (by - ay) > 0 : by <= y && (bx - ax) * (y - ay) - (x - ax) * (by - ay) < 0) w += ay <= y ? 1 : -1;
  });
  return w;
}
const winding = (doc: DocModel, p: number, d: number, x: number, y: number) => windingOf((e) => edges(doc, p, d, e), x, y);

/** per paint op: the clip paths in force (ops), or null under a clip no outline tells (a stroke's, text's, a mask's) */
function clipsOf(doc: DocModel, p: number): (number[] | null)[] {
  const ops = doc.raw.pages[p]!.ops, out: (number[] | null)[] = [], stack: number[] = [];   // (−1: a clip of another kind)
  for (let op = 0; op < ops.n; op++) {
    const k = ops.kind[op]!;
    if (k === Op.CLIP_PATH) stack.push(op);
    else if (k === Op.CLIP_STROKE_PATH || k === Op.CLIP_TEXT || k === Op.CLIP_STROKE_TEXT || k === Op.CLIP_IMAGE_MASK || k === Op.BEGIN_MASK) stack.push(-1);
    else if (k === Op.POP_CLIP) stack.pop();
    out.push(stack.includes(-1) ? null : [...stack]);
  }
  return out;
}

/** an outline passes through the box's inside (an edge meeting it, past EDGE_IN of its sides; a box of a line, no
 *  wider than that, along its line: old Higher Physics 2015 Q29's upright through a figure's slot) */
function crosses(walk: (edge: (ax: number, ay: number, bx: number, by: number) => void) => void, b: ArrayLike<number>): boolean {
  const ix = b[2]! - b[0]! > 2 * EDGE_IN ? EDGE_IN : 0, iy = b[3]! - b[1]! > 2 * EDGE_IN ? EDGE_IN : 0;
  const x0 = b[0]! + ix, y0 = b[1]! + iy, x1 = b[2]! - ix, y1 = b[3]! - iy;
  let hit = false;
  walk((ax, ay, bx, by) => { if (!hit && meetsBox(ax, ay, bx, by, [x0, y0, x1, y1])) hit = true; });
  return hit;
}

export function covers(doc: DocModel, p: number): Covers {
  const pg = doc.page(p), raw = doc.raw.pages[p]!, ops = raw.ops, see = translucent(doc, p);
  const opaque = (op: number) => ops.alpha[op] === 1 && ops.galpha[op] === 1 && !see[op];
  const boxes: number[] = [], seqs: number[] = [], inside: ((x: number, y: number) => boolean)[] = [], through: (((b: ArrayLike<number>) => boolean) | null)[] = [];
  const patches = new Set<number>();                // (the paint-outs' covers, by index)
  const add = (b: ArrayLike<number>, seq: number, test: (x: number, y: number) => boolean, edges: ((b: ArrayLike<number>) => boolean) | null = null) => {
    boxes.push(b[0]!, b[1]!, b[2]!, b[3]!); seqs.push(seq); inside.push(test); through.push(edges);
  };
  const pics = pg.pictures, clips = clipsOf(doc, p), shapes = new Map<number, ReturnType<typeof opOutline>>();
  const shape = (op: number) => shapes.get(op) ?? shapes.set(op, opOutline(raw, op)).get(op)!;
  const shows = (op: number, x: number, y: number) => clips[op]!.every((c) => {   // (each clip path in force lets it show there)
    const o = shape(c), w = windingOf((e) => outline(o.kind, o.xy, o.turn, o.kind.keys(), e), x, y);
    return ops.extra[4 * c + 2] === 1 ? w % 2 !== 0 : w !== 0;
  });
  for (let i = 0; i < pics.n; i++) {
    const op = pics.op[i]!;
    if (pics.kind[i] !== Picture.IMAGE || pics.mask[i] || !opaque(op) || !clips[op]) continue;
    const m = ops.ctm.subarray(6 * op, 6 * op + 6), det = m[0]! * m[3]! - m[1]! * m[2]!;
    if (det === 0) continue;
    add(pics.box.subarray(4 * i, 4 * i + 4), pics.seq[i]!, (x, y) => {   // (in the unit square, its own outline, and within the
      const dx = x - m[4]!, dy = y - m[5]!, u = (dx * m[3]! - dy * m[2]!) / det, v = (dy * m[0]! - dx * m[1]!) / det;   //  clip paths
      return u >= 0 && u <= 1 && v >= 0 && v <= 1 && shows(op, x, y);                                                 //  it is drawn through:
    }, (b) => clips[op]!.some((c) => { const o = shape(c); return crosses((e) => outline(o.kind, o.xy, o.turn, o.kind.keys(), e), b); }));   //  AH Physics
  }                                                                                                                     //  2019 Q3's photograph, cut round its gymnast)
  const po = pg.paintOuts;
  for (let i = 0; i < po.n; i++) {
    const op = po.op[i]!;
    if (!po.cover[i] || !clips[op]) continue;
    // (its own box, a cell's white shading after the rule it meets, Higher CS 2024 MS Q5's, and within its clip: N5 Modern
    //  Studies 2014's hatch's ground, clipped to one slice of a pie, its window the whole pie's)
    const b = po.box.subarray(4 * i, 4 * i + 4), clipped = (q: ArrayLike<number>) => clips[op]!.some((c) => { const o = shape(c); return crosses((e) => outline(o.kind, o.xy, o.turn, o.kind.keys(), e), q); });
    patches.add(seqs.length);
    add(b, po.seq[i]!, (x, y) => b[0]! <= x && x <= b[2]! && b[1]! <= y && y <= b[3]! && shows(op, x, y), clips[op]!.length ? clipped : null);
  }
  const ds = pg.drawings;
  for (let d = 0; d < ds.n; d++) {
    const op = ds.op[d]!;
    if (ds.kind[d] !== DrawKind.SHAPE || ds.fill[d]! < 0 || !opaque(op) || !clips[op]) continue;
    const evenOdd = ops.extra[4 * op + 2] === 1;   // (its fill rule, as traced: an even-odd ring leaves its hole)
    add(ds.box.subarray(4 * d, 4 * d + 4), ds.seq[d]!, (x, y) => { const w = winding(doc, p, d, x, y); return (evenOdd ? w % 2 !== 0 : w !== 0) && shows(op, x, y); },
      (b) => crosses((e) => edges(doc, p, d, e), b) || clips[op]!.some((c) => { const o = shape(c); return crosses((e) => outline(o.kind, o.xy, o.turn, o.kind.keys(), e), b); }));
  }                                                 // (a shape need not be convex: a frame drawn as a filled ring covers its corners, never what shows through
                                                    //  its hole, N5 GC 2014 Q1's panels; and only within its clip: Higher Human Biology 2023 Q8's heart, its veins over a clipped shading)
  const grid = new Grid(Float64Array.from(boxes));
  const around = (i: number, b: ArrayLike<number>) => boxes[4 * i]! - SLACK <= b[0]! && boxes[4 * i + 1]! - SLACK <= b[1]! && b[2]! <= boxes[4 * i + 2]! + SLACK && b[3]! <= boxes[4 * i + 3]! + SLACK;
  return {
    holds(b, seq) {
      const mx = (b[0]! + b[2]!) / 2, my = (b[1]! + b[3]!) / 2;
      let hit = false;
      grid.visit([mx, my, mx, my], SLACK, (i) => {   // (only a shape round its middle, and whose box holds it, before walking an outline: Higher Administration 2018's
        if (!hit && seqs[i]! > seq && around(i, b) && inside[i]!(b[0]!, b[1]!) && inside[i]!(b[2]!, b[1]!) && inside[i]!(b[0]!, b[3]!) && inside[i]!(b[2]!, b[3]!)   //  picture, 120,000 shapes)
          && inside[i]!(mx, my) && !through[i]?.(b)) hit = true;   // (its middle too: a ring whose hole is the box, its inner edge along the box's sides, Higher CS 2016 Q14's button)
      });
      return hit;
    },
    together(b, seq) {
      const later: number[] = [];
      grid.visit([b[0]!, b[1]!, b[2]!, b[3]!], 0, (i) => { if (seqs[i]! > seq && patches.has(i)) later.push(i); });   // (paint-outs alone: a page's filled shapes are thousands and costly to test)
      if (later.length < 2) return false;
      for (let u = 0; u < POINTS; u++) for (let v = 0; v < POINTS; v++) {
        const x = b[0]! + (b[2]! - b[0]!) * u / (POINTS - 1), y = b[1]! + (b[3]! - b[1]!) * v / (POINTS - 1);
        if (!later.some((i) => inside[i]!(x, y))) return false;
      }
      return true;
    },
  };
}
