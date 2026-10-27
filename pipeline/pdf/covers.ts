// What a later paint hides (docs/converter/1_reading.md, "Furniture", hidden text): opaque paint, at alpha 1 and in no
// group blended otherwise than normally, over what was painted before it. A page's covers are its images without a mask
// (their own outline, the unit square through their matrix, within their clip: a turned photograph's box has empty
// corners, old AH Physics 2012 Q3's), its white paint-outs that are covers (paths.ts), and its other filled shapes
// (Higher CS 2018 Q14's grey pill over a first copy of its label). Thin rules never cover: a line struck through text
// is no paint over it.
//   covers(doc, p) -> { under(x, y, seq), holds(box, seq) }: the point lies under a cover painted after seq; one such cover
//     holds the box whole

import { Grid } from "../core/spatial.ts";
import type { DocModel } from "./page.ts";
import { DrawKind, Item } from "./paths.ts";
import { Op, Picture } from "./trace.ts";

export interface Covers { under(x: number, y: number, seq: number): boolean; holds(b: ArrayLike<number>, seq: number): boolean }

const NORMAL = 0;                   // mupdf.Device.BLEND_MODES' index of "Normal"
const STEPS = 8;                    // a curve's segments when a point is tested against a filled shape

/** per op: painted inside a group blended otherwise than normally */
function blended(doc: DocModel, p: number): Uint8Array {
  const ops = doc.raw.pages[p]!.ops, out = new Uint8Array(ops.n), stack: number[] = [];
  let odd = 0;
  for (let op = 0; op < ops.n; op++) {
    const k = ops.kind[op]!;
    if (k === Op.BEGIN_GROUP) { const b = ops.extra[4 * op + 2]!; stack.push(b); if (b !== NORMAL) odd++; }
    else if (k === Op.END_GROUP && stack.length) { if (stack.pop() !== NORMAL) odd--; }
    out[op] = odd > 0 ? 1 : 0;
  }
  return out;
}

/** the winding number of a drawing's outline (its subpaths closed, curves flattened) about the point (its parity the
 *  even-odd rule's count) */
function winding(doc: DocModel, p: number, d: number, x: number, y: number): number {
  const it = doc.page(p).drawings.items;
  let w = 0, sx = NaN, sy = NaN, lx = NaN, ly = NaN;
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    if (ay <= y ? by > y && (bx - ax) * (y - ay) - (x - ax) * (by - ay) > 0 : by <= y && (bx - ax) * (y - ay) - (x - ax) * (by - ay) < 0) w += ay <= y ? 1 : -1;
  };
  const close = () => { if (!Number.isNaN(sx) && (lx !== sx || ly !== sy)) edge(lx, ly, sx, sy); sx = sy = lx = ly = NaN; };
  for (let i = it.start[d]!; i < it.start[d + 1]!; i++) {
    const xy = it.xy.subarray(8 * i, 8 * i + 8), k = it.kind[i]!;
    if (k === Item.RE || k === Item.QU) {
      close();
      const pts = k === Item.RE ? [xy[0]!, xy[1]!, xy[2]!, xy[1]!, xy[2]!, xy[3]!, xy[0]!, xy[3]!] : [xy[0]!, xy[1]!, xy[2]!, xy[3]!, xy[6]!, xy[7]!, xy[4]!, xy[5]!];
      for (let j = 0; j < 4; j++) edge(pts[2 * j]!, pts[2 * j + 1]!, pts[(2 * j + 2) % 8]!, pts[(2 * j + 3) % 8]!);
      continue;
    }
    if (Number.isNaN(lx) || Math.abs(xy[0]! - lx) > 0.01 || Math.abs(xy[1]! - ly) > 0.01) { close(); sx = lx = xy[0]!; sy = ly = xy[1]!; }
    if (k === Item.L) { edge(lx, ly, xy[2]!, xy[3]!); lx = xy[2]!; ly = xy[3]!; continue; }
    for (let s = 1; s <= STEPS; s++) {             // (a curve: a0, p1, p2, b)
      const t = s / STEPS, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
      const px = a * xy[0]! + b * xy[2]! + c * xy[4]! + e * xy[6]!, py = a * xy[1]! + b * xy[3]! + c * xy[5]! + e * xy[7]!;
      edge(lx, ly, px, py); lx = px; ly = py;
    }
  }
  close();
  return w;
}

export function covers(doc: DocModel, p: number): Covers {
  const pg = doc.page(p), raw = doc.raw.pages[p]!, ops = raw.ops, odd = blended(doc, p);
  const opaque = (op: number) => ops.alpha[op] === 1 && ops.galpha[op] === 1 && !odd[op];
  const boxes: number[] = [], seqs: number[] = [], inside: ((x: number, y: number) => boolean)[] = [];
  const add = (b: ArrayLike<number>, seq: number, test: (x: number, y: number) => boolean) => { boxes.push(b[0]!, b[1]!, b[2]!, b[3]!); seqs.push(seq); inside.push(test); };
  const pics = pg.pictures;
  for (let i = 0; i < pics.n; i++) {
    const op = pics.op[i]!;
    if (pics.kind[i] !== Picture.IMAGE || pics.mask[i] || !opaque(op)) continue;
    const m = ops.ctm.subarray(6 * op, 6 * op + 6), det = m[0]! * m[3]! - m[1]! * m[2]!;
    if (det === 0) continue;
    add(pics.box.subarray(4 * i, 4 * i + 4), pics.seq[i]!, (x, y) => {   // (in the unit square: the image's own outline)
      const dx = x - m[4]!, dy = y - m[5]!, u = (dx * m[3]! - dy * m[2]!) / det, v = (dy * m[0]! - dx * m[1]!) / det;
      return u >= 0 && u <= 1 && v >= 0 && v <= 1;
    });
  }
  const po = pg.paintOuts;
  for (let i = 0; i < po.n; i++) {
    if (!po.cover[i]) continue;
    const b = po.box.subarray(4 * i, 4 * i + 4);   // (its own box: a cell's white shading after the rule it meets,
    add(b, po.seq[i]!, (x, y) => b[0]! <= x && x <= b[2]! && b[1]! <= y && y <= b[3]!);   //  Higher CS 2024 MS Q5's)
  }
  const ds = pg.drawings;
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] !== DrawKind.SHAPE || ds.fill[d]! < 0 || !opaque(ds.op[d]!)) continue;
    const evenOdd = ops.extra[4 * ds.op[d]! + 2] === 1;   // (its fill rule, as traced: an even-odd ring leaves its hole)
    add(ds.box.subarray(4 * d, 4 * d + 4), ds.seq[d]!, (x, y) => { const w = winding(doc, p, d, x, y); return evenOdd ? w % 2 !== 0 : w !== 0; });
  }
  const grid = new Grid(Float64Array.from(boxes));
  return {
    under(x, y, seq) {
      let hit = false;
      grid.visit([x, y, x, y], 0, (i) => { if (!hit && seqs[i]! > seq && inside[i]!(x, y)) hit = true; });
      return hit;
    },
    holds(b, seq) {
      let hit = false;
      grid.visit([b[0]!, b[1]!, b[2]!, b[3]!], 0, (i) => {
        if (!hit && seqs[i]! > seq && inside[i]!(b[0]!, b[1]!) && inside[i]!(b[2]!, b[1]!) && inside[i]!(b[0]!, b[3]!) && inside[i]!(b[2]!, b[3]!)) hit = true;
      });
      return hit;
    },
  };
}
