// Each distinct glyph of a document (font object, glyph id): its outline, exact ink box and outline key. mupdf.js's
// text bounds are the font's box, not the glyph's ink, so the outlines come from one pass of MuPDF's SVG writer:
// with text=path it writes every glyph once as <path id="font_<f>_<g>" d="…"> (em, y up) and places each shown glyph
// with a <use>, in show order. Exact, and independent of the rasteriser.
//   glyphKinds(glyphs) -> GlyphKinds
//   inkBox(d) -> [x0, y0, x1, y1] (em, y up), or null for no ink: the tight box, curve extremes solved
//   outlineKey(d, adv): the first 8 bytes of sha1 over the path data and round(adv × 1000). Two subsets of one font
//     give one key (one outline); MuPDF's outline export, not its rasteriser, could move it (mupdf stays pinned)

import crypto from "node:crypto";
import * as mupdf from "mupdf";
import { release } from "./mupdf.ts";

export interface GlyphKinds {
  adv: Float32Array;          // advance, em
  ink: Float32Array;          // 4n: ink box, em, y up; NaN×4 for none (a space)
  key: BigUint64Array;
  outline: string[];          // the path data
}

const EM = 1000, COLUMNS = 40, PITCH = 3 * EM;   // (each glyph at its own place, 3 em apart)
const DEF = /<path id="(font_\d+_\d+)" d="([^"]*)"/g;
const TYPE3 = /<g id="(font_\d+_\d+)"/g;           // (a Type 3 glyph, written as its drawing: no outline, so no ink. Old Higher
                                                     // Mathematics 2010's scheme has one, Ghostscript's 0.12 pt speck)
const USE = /<use xlink:href="#(font_\d+_(\d+))"/g;

export function glyphKinds(glyphs: readonly { font: mupdf.Font; gid: number }[]): GlyphKinds {
  const n = glyphs.length;
  const out: GlyphKinds = { adv: new Float32Array(n), ink: new Float32Array(4 * n), key: new BigUint64Array(n), outline: [] };
  if (!n) return out;
  const text = new mupdf.Text();
  glyphs.forEach(({ font, gid }, k) => {
    text.showGlyph(font, [EM, 0, 0, -EM, (k % COLUMNS) * PITCH + EM, Math.floor(k / COLUMNS) * PITCH + 2 * EM], gid, 0);
  });
  const buf = new mupdf.Buffer(), writer = new mupdf.DocumentWriter(buf, "svg", "text=path");
  const dev = writer.beginPage([0, 0, COLUMNS * PITCH, Math.ceil(n / COLUMNS) * PITCH]);
  let svg: string;
  try {
    dev.fillText(text, mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, [0], 1);
    writer.endPage();
    writer.close();
    svg = buf.asString();
  } finally {
    release(dev, writer, buf, text);
  }
  const defs = new Map<string, string>();
  for (const m of svg.matchAll(DEF)) defs.set(m[1]!, m[2]!);
  for (const m of svg.matchAll(TYPE3)) defs.set(m[1]!, "");
  let k = 0;
  for (const m of svg.matchAll(USE)) {
    const g = glyphs[k], d = defs.get(m[1]!);
    if (!g || Number(m[2]) !== g.gid || d === undefined) throw new Error(`glyph outlines: use ${k} is ${m[1]}, not glyph ${g?.gid}`);
    const adv = g.font.advanceGlyph(g.gid, 0);
    out.adv[k] = adv;
    out.ink.set(inkBox(d) ?? [NaN, NaN, NaN, NaN], 4 * k);
    out.key[k] = outlineKey(d, adv);
    out.outline.push(d);
    k++;
  }
  if (k !== n) throw new Error(`glyph outlines: ${k} uses for ${n} glyphs`);
  return out;
}

export function outlineKey(d: string, adv: number): bigint {
  return crypto.createHash("sha1").update(`${d}\u0000${Math.round(adv * 1000)}`).digest().readBigUInt64BE(0);
}

const TOKEN = /[MLHVCQZmlhvcqz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0 };

export function inkBox(d: string): [number, number, number, number] | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  };
  let cmd = "", rel = false, cx = 0, cy = 0, sx = 0, sy = 0;
  const a: number[] = [];
  const run = () => {   // (one command with its arguments, absolute or relative)
    const ox = rel ? cx : 0, oy = rel ? cy : 0;
    switch (cmd) {
      case "M":
        cx = sx = a[0]! + ox; cy = sy = a[1]! + oy;
        cmd = "L";                                         // (pairs after a move are lines)
        return;
      case "L": add(cx, cy); cx = a[0]! + ox; cy = a[1]! + oy; break;
      case "H": add(cx, cy); cx = a[0]! + ox; break;
      case "V": add(cx, cy); cy = a[0]! + oy; break;
      case "C": {
        const px = [cx, a[0]! + ox, a[2]! + ox, a[4]! + ox], py = [cy, a[1]! + oy, a[3]! + oy, a[5]! + oy];
        add(cx, cy);
        for (const t of cubicExtremes(px)) add(cubic(px, t), cubic(py, t));
        for (const t of cubicExtremes(py)) add(cubic(px, t), cubic(py, t));
        cx = px[3]!; cy = py[3]!;
        break;
      }
      case "Q": {
        const px = [cx, a[0]! + ox, a[2]! + ox], py = [cy, a[1]! + oy, a[3]! + oy];
        add(cx, cy);
        for (const t of [quadExtreme(px), quadExtreme(py)]) if (t !== null) add(quad(px, t), quad(py, t));
        cx = px[2]!; cy = py[2]!;
        break;
      }
    }
    add(cx, cy);
  };
  for (const [tok] of d.matchAll(TOKEN)) {
    const c = tok.charCodeAt(0);
    if (c >= 65) {                                         // (a letter: a command)
      cmd = tok.toUpperCase(); rel = tok !== cmd; a.length = 0;
      if (cmd === "Z") { cx = sx; cy = sy; }
      continue;
    }
    if (!(cmd in ARGS) || cmd === "Z") throw new Error(`path data: number after ${cmd || "nothing"}: ${d.slice(0, 60)}`);
    a.push(Number(tok));
    if (a.length === ARGS[cmd]) { run(); a.length = 0; }
  }
  return x1 < x0 ? null : [x0, y0, x1, y1];
}

const cubic = (p: number[], t: number) => {
  const u = 1 - t;
  return u * u * u * p[0]! + 3 * u * u * t * p[1]! + 3 * u * t * t * p[2]! + t * t * t * p[3]!;
};
const quad = (p: number[], t: number) => (1 - t) * (1 - t) * p[0]! + 2 * (1 - t) * t * p[1]! + t * t * p[2]!;

/** where a cubic's derivative is zero inside (0, 1) */
function cubicExtremes(p: number[]): number[] {
  const a = -p[0]! + 3 * p[1]! - 3 * p[2]! + p[3]!, b = 2 * (p[0]! - 2 * p[1]! + p[2]!), c = p[1]! - p[0]!;
  const ts: number[] = [];
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) ts.push(-c / b);
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const r = Math.sqrt(disc);
      ts.push((-b + r) / (2 * a), (-b - r) / (2 * a));
    }
  }
  return ts.filter((t) => t > 0 && t < 1);
}

function quadExtreme(p: number[]): number | null {
  const den = p[0]! - 2 * p[1]! + p[2]!;
  if (Math.abs(den) < 1e-12) return null;
  const t = (p[0]! - p[1]!) / den;
  return t > 0 && t < 1 ? t : null;
}
