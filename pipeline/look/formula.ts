// The formula look (stage3-formulas 5.11; look.py's formula): a formula's ink as MathJax draws it against its printed
// ink, on one rasteriser (mupdf) at SCALE px/pt.
//   drawnInk(t, size, sy) -> Ink: MathJax's paths and rules filled (its height times sy), with SVG_PAD round its box
//   printedInk(ctx, doc, page, glyphs, drawings, box, baseline) -> Ink: the formula's own glyphs and drawings replayed
//     from its page (nothing beside it is in the crop); the pictures its glyphs were read from (a formula printed as a
//     bitmap) cut to those glyphs' ink and the bars read with them
//   lookAt(printed, drawn, size) -> Look: the two aligned column by column (dynamic time warping: MathJax spaces a
//     formula a little differently everywhere; a glyph in the wrong place or size, missing or extra, leaves ink of one
//     side the other cannot explain), judged: ink of one side the other cannot explain within FAR em, BLOB em² of it
//     in one place, fails, as does CLOSE_BLOB em² of it unexplained even within the tight tolerance (a glyph its
//     neighbours seem to explain from afar) and a formula drawn SIZE times taller or shorter than printed (by more
//     than TOL_Y)
// Ink is a bit per pixel (grey under INK), its baseline's row kept so both sides stand on one row.

import * as mupdf from "mupdf";
import type { Box } from "../core/geom.ts";
import { fills, type Matrix, type Typeset } from "../maths/mathjax.ts";
import { release } from "../pdf/mupdf.ts";
import type { QuestionContext } from "../run/context.ts";
import type { SourceName } from "../core/course.ts";
import type { FrameIR } from "../assemble/ir.ts";
import { framePlanes, planeSelections, SCALE } from "../render/layers.ts";

export const INK = 170;             // grey level under which a pixel is ink (a formula's thin strokes, a fraction's bar)
export const TOL_Y = 0.08;          // em: a column's ink is explained by the other side's within this up or down (Termes'
                                    // letters stand a little higher or lower than MathType's Times)
export const TOL_X = 1;             // px: and this far across
export const STRETCH = 0.5;         // px of ink: what the alignment pays to stretch or squeeze by a column
export const FAR = 0.15;            // em: ink with none of the other side's this close, where the alignment puts it,
export const BLOB = 0.025;          // em²: this much of it in one place, is a difference the eye sees
export const CLOSE_BLOB = 0.02;     // em²: ink unexplained even within the tight tolerance, this much in one place, is
                                    // a glyph missing, extra or off its place (the far test lets a glyph's neighbours
                                    // explain it: "a + c" passed for "a + b + c")
export const SIZE = 1.3;            // a formula drawn this much taller or shorter than printed
export const SVG_PAD = 300;         // MathJax units: what its paths draw past its box (an italic f's hook) taken in
export const PAD = 0.3;             // em round a printed formula's box (a radical's tick past its glyphs' boxes)

export interface Ink { w: number; h: number; data: Uint8Array; base: number }   // data: 1 ink; base: the baseline's row
export interface Look {
  ok: boolean; why: string;
  fine: boolean;                              // failing only by the tight tolerance's marks (shapes and places a little off)
  far: [[number, Box][], [number, Box][]];   // printed then drawn: each mark (em², its box in px of the drawn ink)
  closeMarks: [[number, Box][], [number, Box][]];   // and of ink unexplained within the tight tolerance (TOL_Y, TOL_X)
  near: [number, number];                     // each side's share of ink unexplained within the tolerance
  tall: number;                               // drawn ink's height over printed
}

type M = Matrix;
const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

/** an SVG path's absolute commands (MathJax's: M L H V Q C Z) as a mupdf path; quadratics raised to cubics */
function pathOf(d: string): mupdf.Path {
  const p = new mupdf.Path(), tok = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0;
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i]!)) cmd = tok[i++]!;
    switch (cmd) {
      case "M": x = num(); y = num(); p.moveTo(x, y); sx = x; sy = y; cmd = "L"; break;
      case "L": x = num(); y = num(); p.lineTo(x, y); break;
      case "H": x = num(); p.lineTo(x, y); break;
      case "V": y = num(); p.lineTo(x, y); break;
      case "Q": { const cx = num(), cy = num(), ex = num(), ey = num();
        p.curveTo(x + (2 / 3) * (cx - x), y + (2 / 3) * (cy - y), ex + (2 / 3) * (cx - ex), ey + (2 / 3) * (cy - ey), ex, ey); x = ex; y = ey; break; }
      case "C": { const a = num(), b = num(), c = num(), e = num(); x = num(); y = num(); p.curveTo(a, b, c, e, x, y); break; }
      case "Z": case "z": p.closePath(); x = sx; y = sy; if (i < tok.length && !/[A-Za-z]/.test(tok[i]!)) i++; break;
      default: throw new Error(`a path command MathJax never draws: ${cmd}`);
    }
  }
  return p;
}

/** a typeset's ink at size pt (its height times sy), SVG_PAD units round its box */
export function drawnInk(t: Typeset, size: number, sy = 1, scale = SCALE): Ink {
  const { fills: fs, viewBox: [vx, vy, vw, vh] } = fills(t);
  const unit = (size / 1000) * scale, W = Math.ceil((vw + 2 * SVG_PAD) * unit), H = Math.ceil((vh + 2 * SVG_PAD) * unit * sy);
  const base: M = [unit, 0, 0, unit * sy, -(vx - SVG_PAD) * unit, -(vy - SVG_PAD) * unit * sy];
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [0, 0, Math.max(W, 1), Math.max(H, 1)], false);
  pix.clear(255);
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
  try {
    for (const f of fs) {
      const clips = f.clips.map((c) => { const r = new mupdf.Path(); r.rect(c.x, c.y, c.x + c.w, c.y + c.h); dev.clipPath(r, false, mul(base, c.m)); return r; });
      const path = pathOf(f.d);
      dev.fillPath(path, false, mul(base, f.m), mupdf.ColorSpace.DeviceGray, [0], 1);
      release(path);
      for (const r of clips) { dev.popClip(); release(r); }
    }
    dev.close();
    const px = pix.getPixels(), data = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) data[i] = px[i]! < INK ? 1 : 0;
    return { w: W, h: H, data, base: -(vy - SVG_PAD) * unit * sy };
  } finally {
    release(dev, pix);
  }
}

/** a formula's printed ink: its own glyphs and drawings replayed from its page, PAD em round its box */
export function printedInk(ctx: QuestionContext, doc: SourceName, page: number, glyphs: readonly number[], drawings: readonly number[], box: Box, baseline: number, size: number): Ink {
  const pad = PAD * size, rect: Box = [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad];
  const frame = { side: "paper", key: "", regions: [{ doc, page, rect, at: [rect[0], rect[1]], dy: 0 }], w: rect[2] - rect[0], h: rect[3] - rect[1], objects: [] } as unknown as FrameIR;
  const raw = ctx.doc(doc).raw.pages[page]!, pg = ctx.page(doc, page);
  const sel = planeSelections(raw, pg, { glyphs: [...glyphs], drawings: [...drawings], pictures: [] });
  const { text, lines } = framePlanes(ctx.pdf(doc), frame, [sel], { text: true, lines: true });
  const W = text!.w, H = text!.h, data = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) data[i] = Math.min(text!.data[i]!, lines!.data[i]!) < INK ? 1 : 0;
  const read = glyphs.filter((k) => pg.glyphs.pics?.has(k)), pics = [...new Set(read.map((k) => pg.glyphs.pics!.get(k)!))];
  if (pics.length) {                                  // (a picture's ink where the formula's glyphs and bars were read)
    const own: Box[] = [...read.map((k): Box => [pg.glyphs.ink[4 * k]!, pg.glyphs.ink[4 * k + 1]!, pg.glyphs.ink[4 * k + 2]!, pg.glyphs.ink[4 * k + 3]!]),
      ...pg.rulesRead.filter((r) => pics.includes(r.pic) && r.box[0] >= rect[0] && r.box[2] <= rect[2] && r.box[1] >= rect[1] && r.box[3] <= rect[3]).map((r) => r.box)];
    const drawn = framePlanes(ctx.pdf(doc), frame, [planeSelections(raw, pg, { glyphs: [], drawings: [], pictures: pics })], { lines: true }).lines!;
    const m = PICTURE_CUT * SCALE;
    for (const b of own) {
      const x0 = Math.max(0, Math.floor((b[0] - rect[0]) * SCALE - m)), x1 = Math.min(W, Math.ceil((b[2] - rect[0]) * SCALE + m));
      const y0 = Math.max(0, Math.floor((b[1] - rect[1]) * SCALE - m)), y1 = Math.min(H, Math.ceil((b[3] - rect[1]) * SCALE + m));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (drawn.data[y * W + x]! < INK) data[y * W + x] = 1;
    }
  }
  return { w: W, h: H, data, base: (baseline - rect[1]) * SCALE };
}
export const PICTURE_CUT = 0.5;     // pt round a glyph read from a picture: its print cut there

// ── comparing two inks ──

interface Cols { n: number; words: number; bits: Uint32Array; ink: Int32Array }   // a column's rows as bits; its ink

/** an ink's columns over common rows (its baseline on row `above`), cut to the columns its ink spans */
function columns(ink: Ink, above: number, rows: number): { cols: Cols; from: number } {
  const shift = above - Math.round(ink.base);
  let c0 = ink.w, c1 = 0;
  for (let y = 0; y < ink.h; y++) for (let x = 0; x < ink.w; x++) if (ink.data[y * ink.w + x]) { if (x < c0) c0 = x; if (x >= c1) c1 = x + 1; }
  const n = Math.max(0, c1 - c0), words = (rows + 31) >>> 5, bits = new Uint32Array(n * words), cnt = new Int32Array(n);
  for (let y = 0; y < ink.h; y++) {
    const r = y + shift;
    if (r < 0 || r >= rows) continue;
    for (let x = c0; x < c1; x++) if (ink.data[y * ink.w + x]) { bits[(x - c0) * words + (r >>> 5)]! |= 1 << (r & 31); cnt[x - c0]!++; }
  }
  return { cols: { n, words, bits, ink: cnt }, from: c0 };
}

/** columns grown ry rows up and down and rx columns either way */
function grown(c: Cols, ry: number, rx: number): Cols {
  const out = new Uint32Array(c.bits.length), { n, words } = c;
  for (let i = 0; i < n; i++) {
    const col = c.bits.subarray(i * words, i * words + words);
    for (let k = -ry; k <= ry; k++) for (let w = 0; w < words; w++) {   // (shifted down by k rows, as one long word)
      let v: number;
      if (k === 0) v = col[w]!;
      else if (k > 0) v = ((col[w]! << k) | (w > 0 && k < 32 ? col[w - 1]! >>> (32 - k) : 0)) >>> 0;
      else v = ((col[w]! >>> -k) | (w + 1 < words && -k < 32 ? col[w + 1]! << (32 + k) : 0)) >>> 0;
      for (let j = Math.max(0, i - rx); j <= Math.min(n - 1, i + rx); j++) out[j * words + w]! |= v;
    }
  }
  return { n, words, bits: out, ink: c.ink };
}

const pop = (v: number) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
function andCount(a: Cols, i: number, b: Cols, j: number): number {
  let s = 0;
  for (let w = 0; w < a.words; w++) s += pop(a.bits[i * a.words + w]! & b.bits[j * b.words + w]!);
  return s;
}

/** the elastic alignment of two inks' columns: each column of one matched to one or more of the other's, in order; a
 *  match costs the ink of each column the other's (grown ty rows and TOL_X columns) does not explain, stretching costs
 *  STRETCH -> the matched pairs, in order (ties: diagonal, then up, then left, as numpy's argmin takes them) */
function align(o: Cols, r: Cols, dO: Cols, dR: Cols): [number, number][] {
  const n = o.n, m = r.n, W = m + 1, D = new Float32Array((n + 1) * W).fill(Infinity), step = new Uint8Array(n * m);
  D[0] = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const cost = o.ink[i]! - andCount(o, i, dR, j) + r.ink[j]! - andCount(dO, i, r, j);
    const a = D[i * W + j]!, b = D[i * W + j + 1]! + STRETCH, c = D[(i + 1) * W + j]! + STRETCH;
    let k = 0, best = a;
    if (b < best) { best = b; k = 1; }
    if (c < best) { best = c; k = 2; }
    D[(i + 1) * W + j + 1] = cost + best;
    step[i * m + j] = k;
  }
  const path: [number, number][] = [];
  for (let i = n - 1, j = m - 1; i >= 0 && j >= 0;) {
    path.push([i, j]);
    const k = step[i * m + j];
    if (k === 0) { i--; j--; } else if (k === 1) i--; else j--;
  }
  return path.reverse();
}

/** each side's ink the other's matched columns (grown ry, rx) do not explain, as bit columns */
function unexplained(o: Cols, r: Cols, path: readonly [number, number][], ry: number, rx: number): [Cols, Cols] {
  const dO = grown(o, ry, rx), dR = grown(r, ry, rx), w = o.words;
  const coverO = new Uint32Array(o.bits.length), coverR = new Uint32Array(r.bits.length);
  for (const [i, j] of path) for (let k = 0; k < w; k++) { coverO[i * w + k]! |= dR.bits[j * w + k]!; coverR[j * w + k]! |= dO.bits[i * w + k]!; }
  const left = (c: Cols, cover: Uint32Array): Cols => {
    const bits = new Uint32Array(c.bits.length), ink = new Int32Array(c.n);
    for (let i = 0; i < c.bits.length; i++) { bits[i] = (c.bits[i]! & ~cover[i]!) >>> 0; ink[(i / w) | 0]! += pop(bits[i]!); }
    return { n: c.n, words: w, bits, ink };
  };
  return [left(o, coverO), left(r, coverR)];
}

/** the 8-connected marks of bit columns -> [area, [x0, y0, x1, y1] in column/row units] */
function marks(c: Cols, rows: number): [number, Box][] {
  const at = (x: number, y: number) => x >= 0 && x < c.n && y >= 0 && y < rows && ((c.bits[x * c.words + (y >>> 5)]! >>> (y & 31)) & 1) === 1;
  const seen = new Uint8Array(c.n * rows), out: [number, Box][] = [];
  for (let x = 0; x < c.n; x++) {
    if (!c.ink[x]) continue;
    for (let y = 0; y < rows; y++) {
      if (!at(x, y) || seen[x * rows + y]) continue;
      const stack = [x, y];
      seen[x * rows + y] = 1;
      let n = 0, x0 = x, y0 = y, x1 = x, y1 = y;
      while (stack.length) {
        const yy = stack.pop()!, xx = stack.pop()!;
        n++; x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const a = xx + dx, b = yy + dy;
          if (at(a, b) && !seen[a * rows + b]) { seen[a * rows + b] = 1; stack.push(a, b); }
        }
      }
      out.push([n, [x0, y0, x1 + 1, y1 + 1]]);
    }
  }
  return out;
}

const rowSpan = (c: Cols, rows: number): number => {
  let lo = rows, hi = -1;
  for (let x = 0; x < c.n; x++) for (let w = 0; w < c.words; w++) {
    const v = c.bits[x * c.words + w]!;
    if (!v) continue;
    lo = Math.min(lo, w * 32 + (31 - Math.clz32(v & -v)));
    hi = Math.max(hi, w * 32 + (31 - Math.clz32(v)));
  }
  return hi >= lo ? hi - lo + 1 : 0;
};

/** the printed ink against the drawn ink, the formula at size pt (both at SCALE) -> its look */
export function lookAt(printed: Ink, drawn: Ink, size: number, scale = SCALE): Look {
  const em = size * scale, none = { far: [[], []] as Look["far"], closeMarks: [[], []] as Look["closeMarks"], near: [0, 0] as [number, number], tall: 1 };
  const any = (k: Ink) => k.data.some((v) => v === 1);
  if (!any(printed) || !any(drawn)) {
    const ok = !any(printed) && !any(drawn);
    return { ok, why: ok ? "" : any(printed) ? "nothing drawn" : "nothing printed", fine: false, ...none };
  }
  const above = Math.max(Math.round(printed.base), Math.round(drawn.base));
  const rows = above + Math.max(printed.h - Math.round(printed.base), drawn.h - Math.round(drawn.base));
  const { cols: o } = columns(printed, above, rows), { cols: r, from } = columns(drawn, above, rows);
  const ty = Math.max(1, Math.round(TOL_Y * em)), far = Math.max(1, Math.round(FAR * em));
  const path = align(o, r, grown(o, ty, TOL_X), grown(r, ty, TOL_X));
  const [nearO, nearR] = unexplained(o, r, path, ty, TOL_X), [farO, farR] = unexplained(o, r, path, far, far);
  const jOf = new Map<number, number>();
  for (const [i, j] of path) if (!jOf.has(i)) jOf.set(i, j);
  const shift = Math.round(drawn.base) - above;        // (common rows to the drawn ink's)
  const drawnBox = (b: Box, printedSide: boolean): Box => {
    const x0 = printedSide ? jOf.get(b[0]) ?? 0 : b[0], x1 = printedSide ? (jOf.get(b[2] - 1) ?? 0) + 1 : b[2];
    return [x0 + from, b[1] + shift, x1 + from, b[3] + shift];
  };
  const sum = (c: Cols) => c.ink.reduce((s, v) => s + v, 0);
  const look: Omit<Look, "ok" | "why" | "fine"> = {
    far: [marks(farO, rows).map(([a, b]) => [a / em / em, drawnBox(b, true)]), marks(farR, rows).map(([a, b]) => [a / em / em, drawnBox(b, false)])],
    closeMarks: [marks(nearO, rows).map(([a, b]) => [a / em / em, drawnBox(b, true)]), marks(nearR, rows).map(([a, b]) => [a / em / em, drawnBox(b, false)])],
    near: [sum(nearO) / Math.max(sum(o), 1), sum(nearR) / Math.max(sum(r), 1)],
    tall: rowSpan(r, rows) / Math.max(rowSpan(o, rows), 1),
  };
  const why: string[] = [];
  look.far.forEach((side, k) => {
    const big = side.filter(([a]) => a >= BLOB);
    if (big.length) why.push(`${k ? "drawn, not printed" : "printed, not drawn"}: ${big.length} mark${big.length > 1 ? "s" : ""} (up to ${Math.max(...big.map(([a]) => a)).toFixed(3)} em²)`);
  });
  const gross = why.length;
  look.closeMarks.forEach((side, k) => {
    const big = side.filter(([a]) => a >= CLOSE_BLOB);
    if (big.length && !why.some((w) => w.startsWith(k ? "drawn" : "printed"))) why.push(`${k ? "drawn" : "printed"} apart: ${big.length} mark${big.length > 1 ? "s" : ""} (up to ${Math.max(...big.map(([a]) => a)).toFixed(3)} em²)`);
  });
  const tall = !(1 / SIZE <= look.tall && look.tall <= SIZE) && Math.abs(rowSpan(r, rows) - rowSpan(o, rows)) > ty;   // (within the
  if (tall) why.push(`drawn ${look.tall.toFixed(2)} times as tall as printed`);                                       //  rows' own
                                                      //  tolerance no size: a tiny label's 3 px printed and 4 drawn)
  return { ok: !why.length, why: why.join("; "), fine: !gross && !tall && why.length > 0, ...look };
}
