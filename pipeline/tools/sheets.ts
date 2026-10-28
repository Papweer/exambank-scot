// A sheet's page as the site shows it (docs/converter/5_assembly.md, "The site export"): the page without the paper's
// footer, as the page's own vectors (MuPDF's SVG, as the figures', the maintainer's choice of 2026-10-28), or as an image
// rendered by mupdf.js where that SVG is too large.
//   sheetPage(page, pg, dirs, how) -> { bytes, ext, w, h, text }: the page as the site gets it, its SVG or (blend modes,
//     or compressed over SVG_OVER times the image) its image, and its text layer's JSON
//   sheetSvg(page, how) -> { bytes, w, h }: its glyphs as plain paths, each defined once and used where it prints, its
//     pictures as JPEGs at most PICTURE_PPI; no font named anywhere (no <text>, no font-family, no font file; MuPDF's
//     glyph ids renamed; fontcheck.ts checks every one)
//   sheetImage(page, how) -> { bytes, ext, w, h }: w and h the image's size in pt
//   sheetText(pg, dirs, clip) -> { w, h, runs }: its text for the site's text layer (select, copy, find, read aloud): runs
//     of one line, size and level, characters as the pipeline reads them (its glyph names), in reading order
// A course's sheet (data sheet, relationships sheet) is line art at SHEET_DPI, cut above its printed "page NN" (the paper
// numbers its own pages); a supplementary sheet is in colour at SUPP_DPI, cut above its footer and the copy's stamp in
// its bottom margin (scotpapers.com's), a JPEG where pictures cover PHOTO of it (a render, a photograph), else a PNG.

import zlib from "node:zlib";
import * as mupdf from "mupdf";
import { isSpace } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { release } from "../pdf/mupdf.ts";
import type { PageModel } from "../pdf/page.ts";
import { wordGap } from "../text/rows.ts";
import { JPEG_QUALITY } from "../render/pictures.ts";   // (the figures' photographs' quality)
import { prune, roundPath } from "../render/svg.ts";

export const SHEET_DPI = 130;
export const PICTURE_PPI = 200;      // a picture in a sheet's SVG: at most this at its printed size (the page images: 150)
export const SUPP_DPI = 150;         // a supplementary sheet's page: dimensions and small labels read at this
const PHOTO = 0.08;                  // share of a page its pictures cover from which it is a JPEG
const FOOT = 0.9;                    // of the page's height: a footer word starts below this
const ABOVE = 6;                     // pt: the cut above the footer's top
export const SVG_OVER = 2;           // a page's SVG, compressed, over this many times its image's bytes: the image
const GUTTER = 6;                    // pt: a gap down a region at least this wide parts its columns (or a table's)
const SAME_ROW = 2;                  // pt: lines whose baselines lie this close are one row
const BAND = 0.8;                    // of a region's lines' median height: a gap across it this tall parts it into bands
export const RENDER = `${SHEET_DPI}/${SUPP_DPI}/${PHOTO}/${JPEG_QUALITY}/${FOOT}/${ABOVE}/${PICTURE_PPI}/${SVG_OVER}/${GUTTER}/${SAME_ROW}/${BAND}`;   // (the cache key)

export interface SheetImage { bytes: Uint8Array; ext: "png" | "jpg"; w: number; h: number }

const r2 = (v: number) => Math.round(v * 100) / 100, r1 = (v: number) => Math.round(v * 10) / 10;

/** a page's words (split at spaces within each line), each with the top of its box; and its images' boxes */
function contents(page: mupdf.Page): { words: { text: string; y0: number }[]; images: Box[] } {
  const st = page.toStructuredText("preserve-images"), words: { text: string; y0: number }[] = [], images: Box[] = [];
  let text = "", y0 = Infinity;
  const end = () => { if (text) words.push({ text, y0 }); text = ""; y0 = Infinity; };
  try {
    st.walk({
      onImageBlock: (b, _m, image) => { release(image); images.push([b[0], b[1], b[2], b[3]]); },
      onChar: (c, _o, font, _s, q) => {
        release(font);
        if (/\s/.test(c)) { end(); return; }
        text += c; y0 = Math.min(y0, q[1], q[3]);
      },
      endLine: end,
    });
  } finally { release(st); }
  return { words, images };
}

/** the page's text, as much of it as the site's sheet test counts (a relationships sheet's cover has little) */
export function textLength(page: mupdf.Page): number {
  const st = page.toStructuredText("preserve-whitespace");
  try { return st.asText().trim().length; } finally { release(st); }
}

function render(page: mupdf.Page, clip: Box, dpi: number, jpeg: boolean): Uint8Array {
  const k = dpi / 72, w = Math.ceil(clip[2] * k - 0.001), h = Math.ceil(clip[3] * k - 0.001);   // (MuPDF's rounding of a clip)
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
  pix.clear(255);
  pix.setResolution(dpi, dpi);
  const dev = new mupdf.DrawDevice([k, 0, 0, k, 0, 0], pix);
  try {
    page.run(dev, mupdf.Matrix.identity);
    dev.close();
    return jpeg ? pix.asJPEG(JPEG_QUALITY) : pix.asPNG();
  } finally { release(dev, pix); }
}

/** the part of a sheet's page the site shows: above its footer (and a supplementary sheet's copy stamp); whether its
 *  pictures cover PHOTO of it */
function shown(page: mupdf.Page, how: "sheet" | "supp"): { clip: Box; photo: boolean } {
  const [, , pw, ph] = page.getBounds(), { words, images } = contents(page);
  const foot = words.filter((w) => w.y0 > ph * FOOT && (w.text === "page"
    || (how === "supp" && (w.text.includes("scotpapers") || w.text.startsWith("Looking"))))).map((w) => w.y0);
  const clip: Box = [0, 0, pw, foot.length ? Math.min(...foot) - ABOVE : ph];
  const inter = (b: Box) => Math.max(0, Math.min(b[2], clip[2]) - Math.max(b[0], clip[0])) * Math.max(0, Math.min(b[3], clip[3]) - Math.max(b[1], clip[1]));
  return { clip, photo: how === "supp" && images.reduce((a, b) => a + inter(b), 0) > PHOTO * clip[2] * clip[3] };
}

/** a sheet's page ("sheet": a course's; "supp": a paper's supplementary sheet) as an image without its footer */
export function sheetImage(page: mupdf.Page, how: "sheet" | "supp"): SheetImage {
  const { clip, photo } = shown(page, how);
  return { bytes: render(page, clip, how === "supp" ? SUPP_DPI : SHEET_DPI, photo), ext: photo ? "jpg" : "png", w: r2(clip[2]), h: r2(clip[3]) };
}

/** a sheet's page as MuPDF's SVG of its vectors, cut above its footer: glyph outlines to a thousandth of an em (their
 *  paths are in ems), the rest to a hundredth of a point; MuPDF's glyph ids ("font_1_83") renamed ("g1_83") and its
 *  Inkscape namespace dropped, so no word of a font is left in it; null where it paints with blend modes (a browser
 *  does not draw MuPDF's as printed: the figures' rule) */
export function sheetSvg(page: mupdf.Page, how: "sheet" | "supp"): { bytes: Uint8Array; w: number; h: number } | null {
  const { clip } = shown(page, how), w = r2(clip[2]), h = r2(clip[3]);
  const buf = new mupdf.Buffer(), writer = new mupdf.DocumentWriter(buf, "svg", "text=path"), cut = new mupdf.Path();
  let svg: string;
  try {
    const dev = writer.beginPage([0, 0, w, h]);
    cut.rect(0, 0, w, h);
    dev.clipPath(cut, false, mupdf.Matrix.identity);
    page.run(dev, mupdf.Matrix.identity);
    dev.popClip();
    writer.endPage();
    writer.close();
    svg = buf.asString();
  } finally { release(cut, writer, buf); }
  if (/mix-blend-mode/.test(svg)) return null;
  svg = pictures(svg).replace(/ xmlns:inkscape="[^"]*"/, "").replace(/ data-text="[^"]*"/g, "").replace(/\bfont_(\d+)_(\d+)\b/g, "g$1_$2")
    .replace(/<path id="(g\d+_\d+)" d="([^"]*)"/g, (_, id: string, d: string) => `<path id="${id}" d="${roundPath(d, 3)}"`)
    .replace(/(<path(?! id="g\d)[^>]*?\sd=")([^"]*)"/g, (_, a: string, d: string) => `${a}${roundPath(d, 2)}"`);
  return { bytes: new TextEncoder().encode(prune(svg)), w, h };
}

/** the SVG's pictures as JPEGs (JPEG_QUALITY), at most PICTURE_PPI at their printed size (MuPDF's matrix on the group
 *  round each): a photograph or render the PDF holds losslessly, or as a JPEG far finer than the page shows, is most of a
 *  sheet's bytes (Higher GC 2026's sheet 2, 8 MB); one with transparency, or whose JPEG is no smaller, stays as it is */
function pictures(svg: string): string {
  return svg.replace(/<image ([^>]*?)xlink:href="data:image\/(png|jpeg);base64,([^"]*)"/g, (all: string, attrs: string, _kind: string, b64: string, at: number) => {
    const m = /<g transform="matrix\(([^)]*)\)">\s*$/.exec(svg.slice(Math.max(0, at - 200), at));
    const [a, b] = m ? m[1]!.split(/[\s,]+/).map(Number) : [NaN, NaN], ppi = 72 / Math.hypot(a!, b!);
    const bytes = Buffer.from(b64.replace(/\s/g, ""), "base64"), image = new mupdf.Image(bytes);
    let pix: mupdf.Pixmap | null = null, out: mupdf.Pixmap | null = null, dev: mupdf.DrawDevice | null = null;
    try {
      if (image.getImageMask()) return all;
      pix = image.toPixmap();
      if (pix.getAlpha()) return all;
      const k = Number.isFinite(ppi) && ppi > PICTURE_PPI ? PICTURE_PPI / ppi : 1;
      const w = Math.max(1, Math.round(pix.getWidth() * k)), h = Math.max(1, Math.round(pix.getHeight() * k));
      out = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
      out.clear(255);
      dev = new mupdf.DrawDevice(mupdf.Matrix.identity, out);
      dev.fillImage(image, [w, 0, 0, h, 0, 0], 1);
      dev.close();
      const jpeg = out.asJPEG(JPEG_QUALITY);
      if (jpeg.length >= bytes.length) return all;
      return `<image ${attrs}xlink:href="data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}"`;
    } finally { release(dev, out, pix, image); }
  });
}

export interface TextRun { s: string; x: number; y: number; size: number; w: number; a?: number }
interface Line { runs: TextRun[]; box: Box; base: number }

/** a sheet page's text for the site's text layer, in the page's own (unturned) points, cut as its picture is: each line
 *  of the page model a run per stretch of one level and size (a script a run of its own), a space where the line has a
 *  glyph for one or a word gap (rows.ts), the space at a run's end its own; a run's x and y its first glyph's origin on
 *  its baseline, w its length along its line, a its turn in degrees clockwise (only where not 0); lines in reading order
 *  (readingOrder) */
export function sheetText(pg: PageModel, dirs: readonly number[], clip: Box): { w: number; h: number; runs: TextRun[] } {
  const g = pg.glyphs, ln = pg.lines(), ch = (k: number) => (ln.c.get(k) ?? g.c[k]!).replace(/\t/g, " ");
  const inside = (k: number) => { const x = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, y = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2; return clip[0] <= x && x <= clip[2] && clip[1] <= y && y <= clip[3]; };
  const lines: Line[] = [];
  for (let l = 0; l < ln.n; l++) {
    const ids = Array.from(ln.order.subarray(ln.start[l]!, ln.start[l + 1]!)).filter((k) => inside(k) && ch(k) !== "\uFFFD");
    for (let i = 0; i + 1 < ids.length; i++) {          // (glyphs stacked one over the other, top first: a fraction's 1 over 2)
      const [p, q] = [ids[i]!, ids[i + 1]!], over = Math.min(g.a1[p]!, g.a1[q]!) - Math.max(g.a0[p]!, g.a0[q]!);
      if (over > 0.5 * Math.min(g.a1[p]! - g.a0[p]!, g.a1[q]! - g.a0[q]!) && g.box[4 * q + 1]! < g.box[4 * p + 1]! - 1) { ids[i] = q; ids[i + 1] = p; }
    }
    const runs: TextRun[] = [];
    let cur: number[] = [];
    const flush = () => {
      const ink = cur.filter((k) => !isSpace(ch(k)));
      if (ink.length) {
        let s = "", prev = -1;
        for (const k of cur) {
          if (prev >= 0 && !isSpace(ch(k)) && !isSpace(ch(prev)) && wordGap(pg, prev, k)) s += " ";
          s += ch(k); prev = k;
        }
        const k0 = ink[0]!, d = g.dir[k0]!, a = Math.round((Math.atan2(dirs[2 * d + 1]!, dirs[2 * d]!) * 180) / Math.PI);
        runs.push({ s, x: r1(g.x[k0]!), y: r1(d === 0 ? ln.y[k0]! : g.y[k0]!), size: r1(g.size[k0]! * g.sy[k0]!), w: r1(g.a1[cur[cur.length - 1]!]! - g.a0[k0]!), ...(a ? { a } : {}) });
      }
      cur = [];
    };
    for (const k of ids) {
      const last = [...cur].reverse().find((q) => !isSpace(ch(q)));
      if (!isSpace(ch(k)) && last !== undefined && (ln.lv[k] !== ln.lv[last] || Math.abs(g.size[k]! - g.size[last]!) > 0.05 * g.size[last]!)) flush();
      if (cur.length || !isSpace(ch(k))) cur.push(k);
    }
    flush();
    if (!runs.length) continue;
    const ks = ids.filter((k) => !isSpace(ch(k)));
    lines.push({ runs, base: ln.baseline[l]!, box: [Math.min(...ks.map((k) => g.box[4 * k]!)), Math.min(...ks.map((k) => g.box[4 * k + 1]!)), Math.max(...ks.map((k) => g.box[4 * k + 2]!)), Math.max(...ks.map((k) => g.box[4 * k + 3]!))] });
  }
  return { w: r2(clip[2] - clip[0]), h: r2(clip[3] - clip[1]), runs: readingOrder(lines).flatMap((l) => l.runs) };
}

/** the gaps along one axis no line's box crosses, gap wide at least: the lines between, in order, where there are two
 *  parts or more */
function parts(lines: readonly Line[], axis: 0 | 1, gap: number): Line[][] | null {
  const lo = (l: Line) => l.box[axis]!, hi = (l: Line) => l.box[axis + 2]!, sorted = [...lines].sort((a, b) => lo(a) - lo(b));
  const out: Line[][] = [];
  let end = -Infinity;
  for (const l of sorted) {
    if (!out.length || lo(l) - end >= gap) out.push([]);
    out[out.length - 1]!.push(l);
    end = Math.max(end, hi(l));
  }
  return out.length > 1 ? out : null;
}

/** lines in reading order: a region parted down its whole height (GUTTER) is columns, read one after another, unless
 *  most lines either side of a part share a baseline (a table: read by rows); else parted across by a paragraph's gap
 *  (BAND of its lines' height: never between a column's lines, so a heading over two columns parts them from it), bands
 *  top to bottom; else rows (baselines within SAME_ROW), each left to right */
function readingOrder(lines: readonly Line[]): Line[] {
  if (lines.length < 2) return [...lines];
  const cols = parts(lines, 0, GUTTER);
  const table = cols && cols.slice(1).some((c, i) => c.filter((l) => cols[i]!.some((m) => Math.abs(m.base - l.base) <= SAME_ROW)).length >= c.length / 2);
  if (cols && !table) return cols.flatMap(readingOrder);
  const heights = lines.map((l) => l.box[3] - l.box[1]).sort((a, b) => a - b), bands = parts(lines, 1, BAND * heights[heights.length >> 1]!);
  if (bands) return bands.flatMap(readingOrder);
  const out = [...lines].sort((a, b) => a.base - b.base), rows: Line[][] = [];
  for (const l of out) { const row = rows[rows.length - 1]; if (row && l.base - row[0]!.base <= SAME_ROW) row.push(l); else rows.push([l]); }
  return rows.flatMap((r) => r.sort((a, b) => a.box[0] - b.box[0]));
}

/** a sheet's page as the site gets it: its SVG, or its image where the SVG paints with blend modes or, compressed, is
 *  over SVG_OVER times the image's bytes (a page of photographs: Higher GC 2022's sheet 2); its text layer as JSON */
export function sheetPage(page: mupdf.Page, pg: PageModel, dirs: readonly number[], how: "sheet" | "supp"): { bytes: Uint8Array; ext: "svg" | "png" | "jpg"; w: number; h: number; text: Uint8Array } {
  const svg = sheetSvg(page, how), img = sheetImage(page, how), { clip } = shown(page, how);
  const text = new TextEncoder().encode(JSON.stringify({ format: 1, ...sheetText(pg, dirs, clip) }) + "\n");
  if (svg && zlib.gzipSync(svg.bytes).length <= SVG_OVER * img.bytes.length) return { bytes: svg.bytes, ext: "svg", w: svg.w, h: svg.h, text };
  return { ...img, text };
}
