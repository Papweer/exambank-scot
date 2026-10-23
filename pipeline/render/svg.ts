// Figure files (stage2-output 4.2, 5.1): a figure's own items replayed into MuPDF's SVG writer, its glyphs as paths,
// in the figure's box (its members' box and PAD round it), numbers rounded; a file over SVG_MAX is a PNG at RASTER
// px/pt instead, decided by its payload.
//   selectionOf(raw, pg, items) -> Selection: the ops (whole, or partial: a text op's glyph rows, a path op's
//   commands) that draw the items, and the paint-outs over them (white fills the page model keeps apart from drawings)
//   paintsIn(pg, box) -> the paint-outs whose middle is inside a box (the white a figure paints over its ink, drawn by it)
//   figureFile(doc, page, sel, box, hooks?) -> { kind, bytes }

import * as mupdf from "mupdf";
import type { Box } from "../core/geom.ts";
import type { PageModel } from "../pdf/page.ts";
import { replay, type OpenDoc, type ReplayHooks, type Selection } from "../pdf/replay.ts";
import { Cmd, type RawPage } from "../pdf/trace.ts";
import { Item } from "../pdf/paths.ts";
import { release } from "../pdf/mupdf.ts";

export const PAD = 1.0, SVG_MAX = 2e6, RASTER = 4;

export function selectionOf(raw: RawPage, pg: PageModel, items: { drawings: readonly number[]; pictures: readonly number[]; glyphs: readonly number[]; paints?: readonly number[] }): Selection {
  const ops = new Uint8Array(raw.ops.n), cmds = new Uint8Array(raw.paths.cmd.length), glyphs = new Uint8Array(raw.glyphs.n), ds = pg.drawings;
  const perOp = new Map<number, number>();            // (an op's drawings, to tell whole from partial)
  for (let d = 0; d < ds.n; d++) perOp.set(ds.op[d]!, (perOp.get(ds.op[d]!) ?? 0) + 1);
  const chosen = new Map<number, number>();
  for (const d of items.drawings) chosen.set(ds.op[d]!, (chosen.get(ds.op[d]!) ?? 0) + 1);
  for (const d of items.drawings) {
    const op = ds.op[d]!, op2 = ds.op2[d]!, whole = chosen.get(op) === perOp.get(op);
    for (const o of op2 >= 0 ? [op, op2] : [op]) {
      if (whole) { ops[o] = 1; continue; }
      if (ops[o] !== 1) ops[o] = 2;
      for (let j = ds.items.start[d]!; j < ds.items.start[d + 1]!; j++) {   // (its commands; a merged stroke's at the same offsets)
        const c = ds.items.cmd[j]!;
        if (c < 0) continue;
        let at = o === op ? c : raw.ops.first[op2]! + (c - raw.ops.first[op]!);
        cmds[at] = 1;
        if (ds.items.kind[j] === Item.RE || ds.items.kind[j] === Item.QU)   // (a rectangle is its close: its lines and move with it,
          while (at > raw.ops.first[o]! && raw.paths.cmd[at] !== Cmd.MOVE) cmds[--at] = 1;   //  Higher CS 2019 Q14's grey cells)
      }
    }
  }
  for (const i of items.pictures) ops[pg.pictures.op[i]!] = 1;
  for (const i of items.paints ?? []) ops[pg.paintOuts.op[i]!] = 1;   // (white painted over its ink: a logo's lettering)
  for (const k of items.glyphs) { const row = pg.glyphs.raw[k]!, op = pg.glyphs.op[k]!; if (row >= 0) { glyphs[row] = 1; if (ops[op] !== 1) ops[op] = 2; } }
  return { ops, cmds, glyphs };
}

export function paintsIn(pg: PageModel, box: Box): number[] {
  const po = pg.paintOuts, out: number[] = [];
  for (let i = 0; i < po.n; i++) {
    const cx = (po.box[4 * i]! + po.box[4 * i + 2]!) / 2, cy = (po.box[4 * i + 1]! + po.box[4 * i + 3]!) / 2;
    if (box[0] <= cx && cx <= box[2] && box[1] <= cy && cy <= box[3]) out.push(i);
  }
  return out;
}

/** a number to `places` decimals (a matrix entry keeps 4 significant digits at least: a glyph's scale) */
function fmt(v: number, places: number, significant = 0): string {
  let p = places;
  if (significant && v !== 0) p = Math.max(p, significant - 1 - Math.floor(Math.log10(Math.abs(v))));
  const r = Math.round(v * 10 ** p) / 10 ** p, t = String(r);
  return t === "-0" ? "0" : t;
}

/** path data with its numbers rounded, written again token by token: a number rounded to a whole one keeps a space
 *  from the next (in "12.004-.004" the point and the sign part them; rounded, "12 0" must) */
export function roundPath(d: string, places: number): string {
  let out = "";
  for (const m of d.matchAll(/([A-Za-z])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g)) {
    if (m[1]) { out += m[1]; continue; }
    const v = fmt(Number(m[2]), places);
    if (/[\d.]$/.test(out) && !v.startsWith("-")) out += " ";
    out += v;
  }
  return out;
}

/** an SVG's numbers rounded: path data to 2 places, matrices to 4, positions and sizes to 2 */
export function round(svg: string): string {
  return svg.replace(/(\sd=")([^"]*)"/g, (_, a: string, d: string) => `${a}${roundPath(d, 2)}"`)
    .replace(/(transform="matrix\()([^)]*)\)/g, (_, a: string, m: string) => `${a}${m.split(/[\s,]+/).filter(Boolean).map((x) => fmt(Number(x), 4, 4)).join(",")})`)
    .replace(/(\s(?:x|y|width|height)=")(-?\d*\.\d+)"/g, (_, a: string, v: string) => `${a}${fmt(Number(v), 2)}"`);
}

export function figureFile(doc: OpenDoc, page: number, sel: Selection, box: Box, hooks?: ReplayHooks & { jpeg?(svg: string): string }): { kind: "svg" | "png"; bytes: Uint8Array } {
  const b = [box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD], w = b[2]! - b[0]!, h = b[3]! - b[1]!;
  const ctm = mupdf.Matrix.translate(-b[0]!, -b[1]!), buf = new mupdf.Buffer(), writer = new mupdf.DocumentWriter(buf, "svg", "text=path");
  try {
    const dev = writer.beginPage([0, 0, w, h]);
    replay(doc, page, sel, dev, ctm, hooks);
    writer.endPage();
    writer.close();
    const svg = round(hooks?.jpeg ? hooks.jpeg(buf.asString()) : buf.asString());
    if (svg.length <= SVG_MAX) return { kind: "svg", bytes: new TextEncoder().encode(svg) };
  } finally {
    release(writer); release(buf);
  }
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, Math.ceil(w * RASTER), Math.ceil(h * RASTER)], true);
  pix.clear();
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
  try {
    replay(doc, page, sel, dev, mupdf.Matrix.concat(ctm, mupdf.Matrix.scale(RASTER, RASTER)), hooks);
    dev.close();
    return { kind: "png", bytes: pix.asPNG() };
  } finally {
    release(dev); release(pix);
  }
}
