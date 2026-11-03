// Lost ink (docs/converter/6_checks.md, "Lost ink"): what a page prints that its page model does
// not hold, so that no later stage, check or comparison sees it (the comparison's planes replay the page model's items
// too: both sides agree on the loss). Each page is drawn by replay at SCALE: every op (the print), and the page model's
// items (those furniture finds hidden left out, as a cover hides them): its drawings, pictures and paint-outs as
// printed, its glyphs on their own laid over them (a content glyph shows: one printed twice, before and after a white
// box, is held by its first copy, old Higher Physics 2010 Q9's "6 Ω"), and a character it assembled from pieces as its
// box. Ink of the print with none of the model's within
// a pixel, in a blob of MIN px or more, is lost; a blob names the characters the reading left out there.
//   lostInk(ctx, source) -> Blob[][]: per page (once per document, cached in the course's pipeline/cache/ink.sqlite by
//     the document's stamp (pdf/raw.ts docStamp), this code and what it imports, and the data the furniture reads)
//   pageInk(ctx, source, p, left) -> Blob[]: one page's, the model's items `left` says out (furniture's hidden) left out
//   inkFailures(ctx, side, pieces) -> StageFailure[]: a side's blobs, each in the piece whose region holds its middle

import path from "node:path";
import * as mupdf from "mupdf";
import { DATA, fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { Store } from "../core/store.ts";
import type { SourceName } from "../core/course.ts";
import type { PieceSpec } from "../index/spec.ts";
import { Furn } from "../measures/furn.ts";
import { release } from "../pdf/mupdf.ts";
import { docStamp } from "../pdf/raw.ts";
import { ALL, replayMany } from "../pdf/replay.ts";
import { selectionOf } from "../render/svg.ts";
import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";

export const SCALE = 2;             // px/pt the pages are drawn at
export const INK = 160;             // grey under this is ink in the print
export const KNOWN = 230;           // grey under this in the model's drawing explains the print's ink a pixel round
export const MIN = 6;               // px: a blob smaller is anti-aliasing's
export const JOIN = 2;              // px: lost ink this near is one blob

export interface Blob { box: [number, number, number, number]; area: number; chars: string }

const CODE = new URL("./ink.ts", import.meta.url).href, MEASURES = new URL("../measures/document.ts", import.meta.url).href;   // (what is hidden: the furniture's)
const stores = new Map<string, Store>(), held = new WeakMap<object, Blob[][]>();   // (held: a worker's, per document)

export function lostInk(ctx: QuestionContext, source: SourceName): Blob[][] {
  const doc = ctx.doc(source), have = held.get(doc);
  if (have) return have;
  const out = ctx.docWork(source, () => {
    const course = ctx.course, file = path.join(course.path.cache, "ink.sqlite");
    const store = stores.get(file) ?? stores.set(file, new Store(file, "ink")).get(file)!;
    const key = stamp(docStamp(course.pdf(source), ctx.names()), moduleStamp(CODE), moduleStamp(MEASURES), fileStamp(DATA.vocabulary), fileStamp(DATA.metrics),
      fileStamp(path.join(course.dir, "course.json")));
    const cached = store.get(source, key);
    if (cached) return JSON.parse(Buffer.from(cached).toString("utf8")) as Blob[][];
    const pages: Blob[][] = [];
    for (let p = 0; p < doc.pages; p++) {
      const fu = ctx.measures(source).furniture[p]!;
      pages.push(pageInk(ctx, source, p, { glyph: (k) => fu.glyph[k] === Furn.HIDDEN, drawing: (d) => fu.drawing[d] === Furn.HIDDEN }));
    }
    store.put(source, key, Buffer.from(JSON.stringify(pages)));
    return pages;
  });
  held.set(doc, out);
  return out;
}

/** a page's lost ink: the print against the page model's items (but those `left` out), both replayed */
export function pageInk(ctx: QuestionContext, source: SourceName, p: number, left: { glyph(k: number): boolean; drawing(d: number): boolean }): Blob[] {
  const pg = ctx.page(source, p), raw = ctx.doc(source).raw.pages[p]!;
  const b = raw.box, W = Math.ceil((b[2]! - b[0]!) * SCALE), H = Math.ceil((b[3]! - b[1]!) * SCALE);
  const every = (n: number, keep: (i: number) => boolean = () => true) => { const out: number[] = []; for (let i = 0; i < n; i++) if (keep(i)) out.push(i); return out; };
  const glyphs = selectionOf(raw, pg, { glyphs: every(pg.glyphs.n, (k) => !left.glyph(k)), drawings: [], pictures: [] });
  const graphics = selectionOf(raw, pg, { glyphs: [], drawings: every(pg.drawings.n, (d) => !left.drawing(d)), pictures: every(pg.pictures.n), paints: every(pg.paintOuts.n) });
  const pix = [0, 1, 2].map(() => { const x = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [0, 0, W, H], false); x.clear(255); return x; });
  const devs = pix.map((x) => new mupdf.DrawDevice(mupdf.Matrix.identity, x));
  let print: Uint8Array, model: Uint8Array;
  try {
    replayMany(ctx.pdf(source), p, [{ sel: ALL(raw), target: devs[0]! }, { sel: graphics, target: devs[1]! }, { sel: glyphs, target: devs[2]! }],
      [SCALE, 0, 0, SCALE, -b[0]! * SCALE, -b[1]! * SCALE]);
    for (const d of devs) d.close();
    print = Uint8Array.from(pix[0]!.getPixels()); model = Uint8Array.from(pix[1]!.getPixels());
    const text = pix[2]!.getPixels();
    for (let i = 0; i < model.length; i++) if (text[i]! < model[i]!) model[i] = text[i]!;   // (the glyphs laid over)
    for (let k = 0; k < pg.glyphs.n; k++) {          // (a character the reading assembled from pieces, no one glyph of the
      if ((pg.glyphs.raw[k]! >= 0 && pg.glyphs.ring[k]! < 0) || left.glyph(k)) continue;   //  trace's: its box, old AH Chemistry 2009 Q14's ⇌; a ringed number's
                                                      //  second digit is in its one character, N5 Geography 2018's ⑫)
      const gb = pg.glyphs.box.subarray(4 * k, 4 * k + 4);
      for (let y = Math.max(0, Math.floor((gb[1]! - b[1]!) * SCALE)); y < Math.min(H, Math.ceil((gb[3]! - b[1]!) * SCALE)); y++)
        model.fill(0, y * W + Math.max(0, Math.floor((gb[0]! - b[0]!) * SCALE)), y * W + Math.min(W, Math.ceil((gb[2]! - b[0]!) * SCALE)));
    }
  } finally {
    for (const d of devs) release(d);
    for (const x of pix) release(x);
  }
  const lost = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (print[y * W + x]! >= INK) continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < W && Y < H && model[Y * W + X]! < KNOWN) { near = true; break; }
    }
    if (!near) lost[y * W + x] = 1;
  }
  const out: Blob[] = [], seen = new Uint8Array(W * H), g = raw.glyphs;
  for (let i = 0; i < W * H; i++) {
    if (!lost[i] || seen[i]) continue;
    const stack = [i];
    seen[i] = 1;
    let area = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
    while (stack.length) {
      const j = stack.pop()!, x = j % W, y = (j - x) / W;
      area++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      for (let dy = -JOIN; dy <= JOIN; dy++) for (let dx = -JOIN; dx <= JOIN; dx++) {
        const X = x + dx, Y = y + dy, n = Y * W + X;
        if (X >= 0 && Y >= 0 && X < W && Y < H && lost[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    if (area < MIN) continue;
    const box: Blob["box"] = [r1(x0 / SCALE + b[0]!), r1(y0 / SCALE + b[1]!), r1((x1 + 1) / SCALE + b[0]!), r1((y1 + 1) / SCALE + b[1]!)];
    let chars = "";                                    // (the glyphs the reading left out whose pen, on the page, stands in it)
    for (let r = 0; r < g.n; r++) {
      const op = g.op[r]!;
      if (glyphs.ops[op] === 1 || glyphs.glyphs?.[r] || g.ucs[r]! <= 0) continue;
      const m = raw.ops.ctm.subarray(6 * op, 6 * op + 6), e = g.trm[6 * r + 4]!, f = g.trm[6 * r + 5]!;
      const ex = m[0]! * e + m[2]! * f + m[4]!, ey = m[1]! * e + m[3]! * f + m[5]!;
      if (ex >= box[0] - 1 && ex <= box[2] + 1 && ey >= box[1] - 1 && ey <= box[3] + 1) chars += String.fromCodePoint(g.ucs[r]!);
    }
    out.push({ box, area, chars });
  }
  return out;
}
const r1 = (v: number) => Math.round(v * 10) / 10;

/** a side's lost ink: each blob in the piece whose region (on its page) holds its middle */
export function inkFailures(ctx: QuestionContext, side: string, pieces: readonly PieceSpec[]): StageFailure[] {
  const out: StageFailure[] = [];
  for (const piece of pieces) for (const r of piece.regions) {
    for (const bl of lostInk(ctx, r.doc as SourceName)[r.page] ?? []) {
      const cx = (bl.box[0] + bl.box[2]) / 2, cy = (bl.box[1] + bl.box[3]) / 2;
      if (cx < r.rect[0] || cx > r.rect[2] || cy < r.rect[1] || cy > r.rect[3]) continue;
      const w = r1(bl.box[2] - bl.box[0]), h = r1(bl.box[3] - bl.box[1]);
      out.push({ code: "ink", side, piece: piece.key, printed: { page: r.page, box: bl.box },
        message: `page ${r.page}: ink printed that the reading lost, ${w} × ${h} pt at ${bl.box[0]}, ${bl.box[1]}${bl.chars ? ` ("${bl.chars}")` : ""}` });
    }
  }
  return out;
}
