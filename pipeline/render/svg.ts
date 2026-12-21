// Figure files (docs/converter/5_assembly.md, "Writers: figure files, pictures, printed planes"): a figure's
// own items replayed into MuPDF's SVG writer, its glyphs as paths, in the figure's box (its members' box and PAD round
// it), numbers rounded; a file over SVG_MAX, or one using blend modes (which a browser does not draw as MuPDF writes
// them), is a PNG at RASTER px/pt instead.
//   selectionOf(raw, pg, items) -> Selection: the ops (whole, or partial: a text op's glyph rows, a path op's
//   commands) that draw the items, and the paint-outs over them (white fills the page model keeps apart from drawings);
//   a tile picture's cell whole
//   paintsIn(pg, fig) -> the white a figure paints over its ink, drawn by it: the paint-outs whose middle is inside its
//   box, and the covers over some of its ink, painted after it (a label's white backing cutting its line, old AH
//   Physics 2014 Q7's "105 mm" across its arrow, a figure of its own)
//   figureFile(doc, page, sel, box, hooks?) -> { kind, bytes }
//   round(svg), roundPath(d, places): its numbers rounded; slim(svg): without default attributes or a clip path twice;
//   prune(svg) -> the SVG without empty groups, unused clip paths and the definitions nothing drawn uses
//   svgFaults(svg) -> what a browser would draw wrong or not at all: a reference to an id the file lacks, a pattern
//   tile painted with nothing that something fills with (the export stage's "figure" failures)

import * as mupdf from "mupdf";
import type { Box } from "../core/geom.ts";
import type { PageModel } from "../pdf/page.ts";
import { replay, type OpenDoc, type ReplayHooks, type Selection } from "../pdf/replay.ts";
import { Cmd, Op, type RawPage } from "../pdf/trace.ts";
import { Item } from "../pdf/paths.ts";
import { release } from "../pdf/mupdf.ts";

const PAD = 1.0, SVG_MAX = 2e6, RASTER = 4;

/** whether something the selection paints lies in a group with a blend mode (not merely its groups replayed round it) */
function blended(raw: RawPage, sel: Selection): boolean {
  const ops = raw.ops, open: number[] = [];
  for (let op = 0; op < ops.n; op++) {
    const k = ops.kind[op]!;
    if (k === Op.BEGIN_GROUP) open.push(ops.extra[4 * op + 2]!);
    else if (k === Op.END_GROUP) open.pop();
    else if (sel.ops[op] && PAINTS.has(k) && open.some((bm) => bm !== 0)) return true;
  }
  return false;
}
const PAINTS: ReadonlySet<number> = new Set([Op.FILL_PATH, Op.STROKE_PATH, Op.FILL_TEXT, Op.STROKE_TEXT, Op.FILL_SHADE, Op.FILL_IMAGE, Op.FILL_IMAGE_MASK]);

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
  for (const i of items.pictures) {
    const op = pg.pictures.op[i]!;
    ops[op] = 1;
    if (raw.ops.kind[op] !== Op.BEGIN_TILE) continue;
    for (let o = op + 1, depth = 1; o < raw.ops.n && depth; o++) {   // (a tile's cell whole: never a page item, its pattern's
      const k = raw.ops.kind[o]!;                                    //  spots and stipple, AH CS 2026 Q4's snakes)
      if (k === Op.BEGIN_TILE) depth++;
      else if (k === Op.END_TILE) depth--;
      ops[o] = 1;
    }
  }
  for (const i of items.paints ?? []) ops[pg.paintOuts.op[i]!] = 1;   // (white painted over its ink: a logo's lettering)
  for (const k of items.glyphs)
    for (const [row, op] of [[pg.glyphs.raw[k]!, pg.glyphs.op[k]!] as const, ...pg.glyphs.copies?.get(k) ?? []])
      if (row >= 0) { glyphs[row] = 1; if (ops[op] !== 1) ops[op] = 2; }
  return { ops, cmds, glyphs };
}

export function paintsIn(pg: PageModel, fig: { cluster: Box; drawings: readonly number[] }): number[] {
  const po = pg.paintOuts, box = fig.cluster, over = new Set(coversOver(pg, fig.drawings)), out: number[] = [];
  for (let i = 0; i < po.n; i++) {
    const cx = (po.box[4 * i]! + po.box[4 * i + 2]!) / 2, cy = (po.box[4 * i + 1]! + po.box[4 * i + 3]!) / 2;
    if ((box[0] <= cx && cx <= box[2] && box[1] <= cy && cy <= box[3]) || over.has(i)) out.push(i);
  }
  return out;
}

/** the white covers painted over some of these drawings, after them */
export function coversOver(pg: PageModel, drawings: readonly number[]): number[] {
  const po = pg.paintOuts, ds = pg.drawings, out: number[] = [];
  for (let i = 0; i < po.n; i++) if (po.cover[i] && drawings.some((d) => ds.seq[d]! < po.seq[i]! && boxesMeet(ds.box, d, po.box, i))) out.push(i);
  return out;
}

/** two boxes overlap (each 4 numbers at its index in its array), not only touch */
function boxesMeet(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number): boolean {
  return a[4 * i]! < b[4 * j + 2]! && b[4 * j]! < a[4 * i + 2]! && a[4 * i + 1]! < b[4 * j + 3]! && b[4 * j + 1]! < a[4 * i + 3]!;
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
  const out: string[] = [];
  let number = false;                               // (whether the last token was a number: the test on the string
  for (const m of d.matchAll(/([A-Za-z])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g)) {   //  itself flattened it each time)
    if (m[1]) { out.push(m[1]); number = false; continue; }
    const v = fmt(Number(m[2]), places);
    out.push(number && !v.startsWith("-") ? ` ${v}` : v);
    number = true;
  }
  return out.join("");
}

/** an SVG's numbers rounded: path data to 2 places, matrices to 4, positions and sizes to 2 */
export function round(svg: string): string {
  return svg.replace(/(\sd=")([^"]*)"/g, (_, a: string, d: string) => `${a}${roundPath(d, 2)}"`)
    .replace(/(transform="matrix\()([^)]*)\)/g, (_, a: string, m: string) => `${a}${m.split(/[\s,]+/).filter(Boolean).map((x) => fmt(Number(x), 4, 4)).join(",")})`)
    .replace(/(\s(?:x|y|width|height)=")(-?\d*\.\d+)"/g, (_, a: string, v: string) => `${a}${fmt(Number(v), 2)}"`);
}

/** an SVG without what draws nothing: the stroke attributes at their default (miter joins, butt caps, a
 *  miter limit of 4; a limit where the join is no miter), the Inkscape namespace nothing uses, and a clip path drawn
 *  twice one. A tenth of the figures' raw bytes (what a browser parses), hardly any of what is sent compressed; MuPDF's
 *  y-flips (matrix(1,0,0,-1,…)) stay: baked into the paths' data they took 5% more raw off but compressed 2-3% worse */
export function slim(svg: string): string {
  if (!svg.includes("inkscape:")) svg = svg.replace(/\sxmlns:inkscape="[^"]*"/, "");
  svg = svg.replace(/<path\b[^>]*>/g, (tag) => {
    const t = tag.replace(/\sstroke-linejoin="miter"|\sstroke-linecap="butt"|\sstroke-miterlimit="4"/g, "");
    return /\sstroke-linejoin="(?:round|bevel)"/.test(t) ? t.replace(/\sstroke-miterlimit="[^"]*"/, "") : t;
  });
  // MuPDF omits stroke-width for 0 w text strokes, which SVG defaults to 1 em (Higher Mandarin Traditional 2022 P1 Q1's "。").
  svg = svg.replace(/<use\b[^>]*>/g, (tag) => (/\sstroke="(?!none")/.test(tag) && !/\sstroke-width="/.test(tag) ? tag.replace(/(\s*\/?>)$/, ' stroke-width="0"$1') : tag));
  const first = new Map<string, string>(), same = new Map<string, string>();
  svg = svg.replace(/<clipPath id="([^"]+)"([^>]*)>([\s\S]*?)<\/clipPath>\s*/g, (all, id: string, attrs: string, body: string) => {
    const key = attrs + body, was = first.get(key);
    if (was === undefined || /\sid="/.test(body)) { first.set(key, id); return all; }   // (a body naming an id of its own: kept)
    same.set(id, was);
    return "";
  });
  return same.size ? svg.replace(/url\(#([^)]+)\)/g, (all, id: string) => (same.has(id) ? `url(#${same.get(id)})` : all)) : svg;
}

/** an SVG without the groups that hold nothing and the clip paths nothing uses (a figure's selection replays the
 *  groups round what it paints: N5 D&M 2022 Q9's answer lines carried the parasol's, 73 KB a line), nor the
 *  definitions nothing drawn uses */
export function prune(svg: string): string {
  for (let was = ""; was !== svg;) { was = svg; svg = svg.replace(/<g\b[^>]*>\s*<\/g>\s*/g, ""); }
  svg = usedDefs(svg);
  const used = new Set([...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]!));
  return svg.replace(/<clipPath id="([^"]+)">[\s\S]*?<\/clipPath>\s*/g, (all, id: string) => (used.has(id) ? all : "")).replace(/<defs>\s*<\/defs>\s*/g, "");
}

const TAG = /<(\/?)[A-Za-z][^>]*?(\/?)>/g, REF = /url\(#([^)]+)\)|href="#([^"]+)"/g, ID = /\bid="([^"]+)"/g, SPACE = /\s*/y;

/** the SVG's definitions kept only where the drawing refers to one (url(#id), href="#id"), or a kept one does, by an id
 *  anywhere inside it (a page's soft masks go to every figure on it, whole: replay.ts. N5 Biology 2024 Q7's 3,000 masks
 *  over one picture were 1.5 MB in each of its eight figures, drawn in none) */
function usedDefs(svg: string): string {
  const a = svg.indexOf("<defs>") + 6, b = svg.indexOf("</defs>", a);
  if (a < 6 || b < 0) return svg;
  const defs = svg.slice(a, b), kids: [number, number][] = [];
  let depth = 0, start = 0;
  for (const m of defs.matchAll(TAG)) {
    if (m[1]) { if (--depth === 0) kids.push([start, m.index + m[0].length]); }
    else if (m[2]) { if (depth === 0) kids.push([m.index, m.index + m[0].length]); }
    else if (depth++ === 0) start = m.index;
  }
  const owner = new Map<string, number>();
  kids.forEach(([s, e], i) => { for (const m of defs.slice(s, e).matchAll(ID)) owner.set(m[1]!, i); });
  const refs = (text: string) => [...text.matchAll(REF)].map((m) => (m[1] ?? m[2])!);
  const kept = new Set<number>(), todo = refs(svg.slice(0, a - 6) + svg.slice(b));
  for (let id = todo.pop(); id !== undefined; id = todo.pop()) {
    const i = owner.get(id);
    if (i === undefined || kept.has(i)) continue;
    kept.add(i);
    for (const r of refs(defs.slice(kids[i]![0], kids[i]![1]))) todo.push(r);
  }
  if (kept.size === kids.length) return svg;
  let out = "", at = 0;
  kids.forEach(([s, e], i) => {
    if (kept.has(i)) return;
    out += defs.slice(at, s);
    SPACE.lastIndex = e; SPACE.exec(defs); at = SPACE.lastIndex;
  });
  return svg.slice(0, a) + out + defs.slice(at) + svg.slice(b);
}

export function figureFile(doc: OpenDoc, page: number, sel: Selection, box: Box, hooks?: ReplayHooks): { kind: "svg" | "png"; bytes: Uint8Array } {
  const b = [box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD], w = b[2]! - b[0]!, h = b[3]! - b[1]!;
  const ctm = mupdf.Matrix.translate(-b[0]!, -b[1]!);
  const blends = blended(doc.raw.pages[page]!, sel);   // (blend modes: a PNG, drawn on white, as printed on the page; a browser
                                                      //  isolates each clipped group of MuPDF's SVG, so a screen inside one
                                                      //  blended with nothing: N5 D&M 2022 Q9's parasol came out dark)
  if (!blends) {                                     // (no SVG written for a figure that is a PNG anyway)
    const buf = new mupdf.Buffer(), writer = new mupdf.DocumentWriter(buf, "svg", "text=path");
    try {
      const dev = writer.beginPage([0, 0, w, h]);
      replay(doc, page, sel, dev, ctm, hooks);
      writer.endPage();
      writer.close();
      const svg = prune(slim(round(buf.asString())));
      if (svg.length <= SVG_MAX) return { kind: "svg", bytes: new TextEncoder().encode(svg) };
    } finally {
      release(writer); release(buf);
    }
  }
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, Math.ceil(w * RASTER), Math.ceil(h * RASTER)], true);
  if (blends) pix.clear(255); else pix.clear();
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
  try {
    replay(doc, page, sel, dev, mupdf.Matrix.concat(ctm, mupdf.Matrix.scale(RASTER, RASTER)), hooks);
    dev.close();
    return { kind: "png", bytes: pix.asPNG() };
  } finally {
    release(dev); release(pix);
  }
}

const DRAWS = /<(?:path|image|use|rect|circle|ellipse|line|polyline|polygon|text)\b/;
export function svgFaults(svg: string): string[] {
  const ids = new Set([...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!)), out: string[] = [];
  const refs = [...svg.matchAll(/(?:href="#|url\(#)([^")]+)/g)].map((m) => m[1]!);
  const missing = [...new Set(refs.filter((r) => !ids.has(r)))];
  if (missing.length) out.push(`refers to ${missing.slice(0, 3).map((r) => `#${r}`).join(", ")}, which it lacks`);
  for (const m of svg.matchAll(/<pattern\b[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/pattern>/g)) {
    if (!DRAWS.test(m[2]!) && refs.includes(m[1]!)) out.push(`fills with pattern #${m[1]}, whose tile paints nothing`);
  }
  return out;
}
