// A sheet's page as the site shows it (docs/converter/5_assembly.md, "The site export"): the page without the paper's
// footer, as the page's own vectors (MuPDF's SVG, as the figures', the maintainer's choice of 2026-10-28), every page so.
//   sheetPage(page, pg, dirs, how) -> { bytes, w, h, text }: the page as the site gets it, its SVG and its text layer's JSON
//   sheetSvg(page, how) -> { bytes, w, h }: its glyphs as plain paths, each defined once and used where it prints, its
//     pictures as JPEGs at most PICTURE_PPI; no font named anywhere (no <text>, no font-family, no font file; MuPDF's
//     glyph ids renamed; fontcheck.ts checks every one); w and h the page as cut, in pt
//   sheetText(pg, dirs, clip) -> { w, h, runs }: its text for the site's text layer (select, copy, find, read aloud): runs
//     of one line, size and level, characters as the pipeline reads them (its glyph names), in reading order
// A course's sheet (data sheet, relationships sheet) is cut above its printed "page NN" (the paper numbers its own
// pages), a booklet's kept (its pages cited by number); a supplementary sheet above its footer and the copy's stamp in
// its bottom margin (scotpapers.com's); down to the foot of whatever of the page's own starts above them, the footer's
// words then clipped out by their boxes.

import * as mupdf from "mupdf";
import { isSpace } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { release } from "../pdf/mupdf.ts";
import type { PageModel } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import { wordGap } from "../text/rows.ts";
import { compact, matchFixed, vocabulary } from "../core/vocabulary.ts";
import { JPEG_QUALITY } from "../render/pictures.ts";   // (the figures' photographs' quality)
import { prune, roundPath, slim } from "../render/svg.ts";

const PICTURE_PPI = 200;      // a picture in a sheet's SVG: at most this at its printed size (the page images were 150)
const FOOT = 0.9;                    // of the page's height: a footer word starts below this
const ABOVE = 6;                     // pt: the cut above the footer's top
const OVER_BARCODE = 8;              // pt: above a barcode's: over the page's corner marks too, level with its top or nearly
const HOLE = 0.5;                    // pt: a footer word taken out by its box and this much round it
const MARGIN = 0.85;                 // of the page's width: an answer booklet's margin column stands right of this
const GUTTER = 6;                    // pt: a gap down a region at least this wide parts its columns (or a table's)
const SAME_ROW = 2;                  // pt: lines whose baselines lie this close are one row
const BAND = 0.8;                    // of a region's lines' median height: a gap across it this tall parts it into bands
const BARCODE = /^\*[A-Z0-9]{6,}\*$/;  // (a paper's barcode, printed as its code between stars: it names a real paper, so never on a sheet shown or printed here)
const NUMBER = /^(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/i;   // (a printed page's)
const STAMP = { site: vocabulary().stamp.site, first: vocabulary().stamp.start.split(" ")[0]! };   // (a supplementary sheet's copy
                                     // stamp: a word naming its site, or its first word)
export const RENDER = `${JPEG_QUALITY}/${FOOT}/${ABOVE}/${PICTURE_PPI}/${GUTTER}/${SAME_ROW}/${BAND}/${BARCODE.source}/${OVER_BARCODE}/holes${HOLE}/frame${MARGIN}`;   // (the cache key)

const r2 = (v: number) => Math.round(v * 100) / 100, r1 = (v: number) => Math.round(v * 10) / 10;

/** a page's words (split at spaces within each line), each with its box */
interface Word { text: string; x0: number; y0: number; x1: number; y1: number }
function words(page: mupdf.Page): Word[] {
  const st = page.toStructuredText("preserve-whitespace"), out: Word[] = [];
  let text = "", x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const end = () => { if (text) out.push({ text, x0, y0, x1, y1 }); text = ""; x0 = y0 = Infinity; x1 = y1 = -Infinity; };
  try {
    st.walk({
      onChar: (c, _o, font, _s, q) => {
        release(font);
        if (/\s/.test(c)) { end(); return; }
        text += c; y0 = Math.min(y0, q[1], q[3], q[5], q[7]); y1 = Math.max(y1, q[1], q[3], q[5], q[7]);
        x0 = Math.min(x0, q[0], q[2], q[4], q[6]); x1 = Math.max(x1, q[0], q[2], q[4], q[6]);
      },
      endLine: end,
    });
  } finally { release(st); }
  return out;
}

/** the page's text, as much of it as the site's sheet test counts (a relationships sheet's cover has little) */
export function textLength(page: mupdf.Page): number {
  const st = page.toStructuredText("preserve-whitespace");
  try { return st.asText().trim().length; } finally { release(st); }
}

/** a box lies in another, to HOLE */
const within = (b: Box, f: Box) => b[0] >= f[0] - HOLE && b[1] >= f[1] - HOLE && b[2] <= f[2] + HOLE && b[3] <= f[3] + HOLE;

/** an SVG page of MuPDF's without what it draws in these boxes: each of its paths by its ends, each glyph by its origin
 *  (taken out, not clipped: the build finds a sheet's ink with MuPDF, which draws what an SVG's clip paths hide) */
function without(svg: string, boxes: readonly Box[]): string {
  if (!boxes.length) return svg;
  const at = svg.indexOf("</defs>");
  return svg.slice(0, at) + svg.slice(at).replace(/<(path|use)\b[^>]*\/>\n?/g, (tag, kind: string) => {
    const [a, b, c, d, e, f] = (/transform="matrix\(([^)]*)\)"/.exec(tag)?.[1] ?? "1,0,0,1,0,0").split(/[\s,]+/).map(Number) as [number, number, number, number, number, number];
    const ends: [number, number][] = [];
    let x = 0, y = 0;
    if (kind === "use") ends.push([0, 0]);
    else for (const [, op, rest] of /\sd="([^"]*)"/.exec(tag)![1]!.matchAll(/([A-Z])([^A-Z]*)/g)) {
      const v = (rest!.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? []).map(Number), step = op === "H" || op === "V" ? 1 : 2;
      for (let i = 0; i + step <= v.length; i += step) { if (op === "H") x = v[i]!; else if (op === "V") y = v[i]!; else [x, y] = [v[i]!, v[i + 1]!]; ends.push([x, y]); }
    }
    const xs = ends.map(([px, py]) => a * px + c * py + e), ys = ends.map(([px, py]) => b * px + d * py + f);
    const box: Box = [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys)), Math.max(...xs), Math.max(...ys)];
    return boxes.some((o) => within(box, o)) ? "" : tag;
  });
}

/** what of a sheet's page the site shows: box, above its footer, its barcode (and a supplementary sheet's copy stamp),
 *  ABOVE over it, but down to the foot of anything of the page's own that starts above the footer (a word, a drawing
 *  or a picture: a turned page's heading up its edge, AH GC 2026's sheet 1; its pictures 13.7 pt below, AH GC 2024's
 *  sheets 3 and 4; a data booklet's table, Chemistry's page 8), the footer's own words (its "page" and
 *  number, its barcode, a copy's stamp) then taken out by their boxes (holes), and an answer booklet's page frame
 *  (bookletFrame). A booklet (book: a file sheet, its pages
 *  cited by number) keeps its printed "page NN" (61 pages had lost them) */
interface Shown { box: Box; holes: Box[]; frame: Box[] }

/** the frame of a sheet printed as a page of an answer booklet, which prints "DO NOT WRITE IN THIS MARGIN" over a ruled
 *  column (AH Engineering Science's worksheets, the first page of Higher Environmental Science's source booklets): that
 *  column to the page's edge, the "MARKS" beside its heading, the grey bar down the other edge, what is drawn above or
 *  below the column (the corner marks), and the paper's directions over the page's own words ("Total marks — 20",
 *  "Attempt ALL questions"). None on any other page */
function bookletFrame(ws: readonly Word[], pg: PageModel | undefined, foot: number): Box[] {
  if (!pg) return [];
  const heading = vocabulary().margin.flatMap((m) => m.split(" ")), over = ws.filter((w) => w.x0 > pg.w * MARGIN && heading.includes(w.text));
  if (new Set(over.map((w) => w.text)).size < new Set(heading).size) return [];
  const ds = pg.drawings, all = Array.from({ length: ds.n }, (_, d): Box => [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!]);
  const left = Math.min(...over.map((w) => w.x0)), rules = all.filter((b, d) => ds.kind[d] === DrawKind.V && b[0] > pg.w * MARGIN && b[3] - b[1] > pg.h / 2);
  const rule = rules.filter((b) => b[0] <= left).sort((a, b) => b[0] - a[0])[0];
  if (!rule) return [];
  const drawn = all.filter((b) => (b[0] <= 0 && b[3] - b[1] >= pg.h - 1) || (b[1] + b[3]) / 2 < rule[1] || (b[1] + b[3]) / 2 > rule[3]);
  const beside = Math.max(...over.map((w) => w.y1)), said = ws.filter((w) => w.text === "MARKS" && w.y0 < beside), rows: Word[][] = [];
  for (const w of ws.filter((w) => w.x1 < rule[0] && w.y0 < foot && !said.includes(w)).sort((a, b) => a.y0 - b.y0)) { const row = rows.at(-1); if (row && w.y0 - row[0]!.y0 < SAME_ROW) row.push(w); else rows.push([w]); }
  for (const row of rows) {
    if (!matchFixed(vocabulary(), compact(row.sort((a, b) => a.x0 - b.x0).map((w) => w.text).join("")))) break;
    said.push(...row);
  }
  return [[rule[0], 0, pg.w, pg.h], ...drawn, ...said.map((w): Box => [w.x0, w.y0, w.x1, w.y1])];
}
function shown(page: mupdf.Page, how: "sheet" | "book" | "supp", pg?: PageModel): Shown {
  const [, , pw, ph] = page.getBounds(), ws = words(page), pages = ws.filter((w) => w.y0 > ph * FOOT && /^page$/i.test(w.text));
  // (its number too: the digits or number word after it on its row, within its height, "page 02" of N5 Mathematics' formulae list,
  //  "Page two" of Higher English 2015's passages)
  const numbered = (w: Word) => NUMBER.test(w.text) && pages.some((p) => Math.abs(p.y0 - w.y0) < SAME_ROW && w.x0 >= p.x1 && w.x0 - p.x1 < p.y1 - p.y0);
  // (a copy's stamp: every word on its row, its own page number too, as a drawing to the page's edge keeps the cut below it)
  const stamps = how === "supp" ? ws.filter((w) => w.y0 > ph * FOOT && (w.text.includes(STAMP.site) || w.text === STAMP.first)) : [];
  const stamped = (w: Word) => stamps.some((s) => Math.abs(s.y0 - w.y0) < SAME_ROW);
  const foot = ws.filter((w) => w.y0 > ph * FOOT && ((how !== "book" && (pages.includes(w) || numbered(w))) || BARCODE.test(w.text) || stamped(w)));
  const top = foot.length ? Math.min(...foot.map((w) => w.y0)) : ph;
  let cut = foot.length ? top - (foot.some((w) => BARCODE.test(w.text)) ? OVER_BARCODE : ABOVE) : ph;
  const frame = how === "supp" ? bookletFrame(ws, pg, top) : [];
  const items: Box[] = ws.filter((w) => !foot.includes(w)).map((w) => [w.x0, w.y0, w.x1, w.y1]);
  if (pg) {
    const ds = pg.drawings, ps = pg.pictures;
    for (let d = 0; d < ds.n; d++) items.push([ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!]);
    for (let p = 0; p < ps.n; p++) items.push([ps.box[4 * p]!, ps.box[4 * p + 1]!, ps.box[4 * p + 2]!, ps.box[4 * p + 3]!]);
  }
  for (const b of items) if (!frame.some((f) => within(b, f)) && b[1] < top && b[3] > cut) cut = Math.max(cut, b[3] + 0.5);   // (one running off the page: to its edge)
  cut = Math.min(cut, ph);
  const holes = foot.filter((w) => w.y0 < cut).map((w): Box => [w.x0 - HOLE, w.y0 - HOLE, w.x1 + HOLE, w.y1 + HOLE]);
  return { box: [0, 0, pw, cut], holes, frame };
}

/** a sheet's page as MuPDF's SVG of its vectors, cut above its footer: glyph outlines to a thousandth of an em (their
 *  paths are in ems), the rest to a hundredth of a point; MuPDF's glyph ids ("font_1_83") renamed ("g1_83"), its
 *  data-text and Inkscape namespace dropped, so no word of a font is left in it; its pictures as the page draws them
 *  (pictures). Every page so, photographs and all (the maintainer: no page an image) */
export function sheetSvg(page: mupdf.Page, how: "sheet" | "book" | "supp", pg?: PageModel): { bytes: Uint8Array; w: number; h: number } {
  const { box: clip, holes, frame } = shown(page, how, pg), w = r2(clip[2]), h = r2(clip[3]);
  const buf = new mupdf.Buffer(), writer = new mupdf.DocumentWriter(buf, "svg", "text=path"), cut = new mupdf.Path();
  let svg: string;
  try {
    const dev = writer.beginPage([0, 0, w, h]);
    cut.rect(0, 0, w, h);
    for (const [x0, y0, x1, y1] of holes) cut.rect(x0, y0, x1, y1);   // (the footer's words: out, even-odd; mupdf's rect takes two corners)
    dev.clipPath(cut, true, mupdf.Matrix.identity);
    page.run(dev, mupdf.Matrix.identity);
    dev.popClip();
    writer.endPage();
    writer.close();
    svg = buf.asString();
  } finally { release(cut, writer, buf); }
  svg = pictures(without(svg, frame), page).replace(/ xmlns:inkscape="[^"]*"/, "").replace(/ data-text="[^"]*"/g, "").replace(/\bfont_(\d+)_(\d+)\b/g, "g$1_$2")
    .replace(/<path id="(g\d+_\d+)" d="([^"]*)"/g, (_, id: string, d: string) => `<path id="${id}" d="${roundPath(d, 3)}"`)
    .replace(/(<path(?! id="g\d)[^>]*?\sd=")([^"]*)"/g, (_, a: string, d: string) => `${a}${roundPath(d, 2)}"`);
  return { bytes: new TextEncoder().encode(prune(slim(svg))), w, h };
}

/** each picture the page paints, in order: its colours as the PDF decodes them (a CMYK JPEG's Adobe inversion, a Decode
 *  array), in RGB, without its soft mask (the SVG keeps that apart, a <mask>), at most PICTURE_PPI at its printed size,
 *  a JPEG (JPEG_QUALITY); w and h its own pixels, by which the SVG's <image> elements are matched to it */
interface Picture { w: number; h: number; jpeg: Uint8Array }
function painted(page: mupdf.Page): Picture[] {
  const out: Picture[] = [];
  page.run(new mupdf.Device({
    fillImage(image: mupdf.Image, ctm: mupdf.Matrix) {
      const w0 = image.getWidth(), h0 = image.getHeight(), wide = Math.hypot(ctm[0], ctm[1]), ppi = (72 * w0) / Math.max(wide, 1e-6);
      const k = ppi > PICTURE_PPI ? PICTURE_PPI / ppi : 1, w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
      let base: mupdf.Pixmap | null = null, rgb: mupdf.Pixmap | null = null, plain: mupdf.Image | null = null, pix: mupdf.Pixmap | null = null, dev: mupdf.DrawDevice | null = null;
      try {
        base = image.toPixmap(); rgb = base.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, false); plain = new mupdf.Image(rgb);
        pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false); pix.clear(255);
        dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
        dev.fillImage(plain, [w, 0, 0, h, 0, 0], 1);
        dev.close();
        out.push({ w: w0, h: h0, jpeg: pix.asJPEG(JPEG_QUALITY) });
      } finally { release(dev, pix, plain, rgb, base); }
    },
  }), mupdf.Matrix.identity);
  return out;
}

/** a JPEG's components (4: CMYK, which browsers and MuPDF read apart), from its frame header */
function jpegComponents(b: Uint8Array): number {
  for (let i = 2; i + 9 < b.length && b[i] === 0xFF;) {
    const mk = b[i + 1]!, len = (b[i + 2]! << 8) | b[i + 3]!;
    if (mk >= 0xC0 && mk <= 0xC2) return b[i + 9]!;
    i += 2 + len;
  }
  return 0;
}

/** the SVG's pictures as the page draws them (painted): each <image> but a mask's the next picture of its size; MuPDF's
 *  own data kept where it is no larger and is a PNG without transparency to lose, or a JPEG of 1 or 3 components (a CMYK
 *  JPEG never: read on its own, its colours come out negative, AH GC 2026's sheet 1); a soft mask's picture (inside a
 *  <mask>: N5 GC 2023's sheet 2) and one with transparency as MuPDF wrote them */
function pictures(svg: string, page: mupdf.Page): string {
  if (!svg.includes("<image ")) return svg;
  const todo = painted(page), masks = [...svg.matchAll(/<mask\b[\s\S]*?<\/mask>/g)].map((m) => [m.index!, m.index! + m[0].length] as const);
  return svg.replace(/<image ([^>]*?)xlink:href="data:image\/(png|jpeg);base64,([^"]*)"/g, (all: string, attrs: string, kind: string, b64: string, at: number) => {
    if (masks.some(([a, b]) => a <= at && at < b)) return all;
    const w = Number(/\bwidth="(\d+)"/.exec(attrs)?.[1]), h = Number(/\bheight="(\d+)"/.exec(attrs)?.[1]);
    const i = todo.findIndex((p) => p.w === w && p.h === h);
    if (i < 0) return all;
    const pic = todo.splice(i, 1)[0]!, bytes = Buffer.from(b64.replace(/\s/g, ""), "base64");
    if (kind === "png") {
      const img = new mupdf.Image(bytes), pix = img.toPixmap();
      try { if (pix.getAlpha() || img.getImageMask()) return all; } finally { release(pix, img); }
    }
    const keep = bytes.length <= pic.jpeg.length && (kind === "png" || [1, 3].includes(jpegComponents(bytes)));
    return keep ? all : `<image ${attrs}xlink:href="data:image/jpeg;base64,${Buffer.from(pic.jpeg).toString("base64")}"`;
  });
}

interface TextRun { s: string; x: number; y: number; size: number; w: number; a?: number }
interface Line { runs: TextRun[]; box: Box; base: number }

/** a sheet page's text for the site's text layer, in the page's own (unturned) points, cut as its picture is: each line
 *  of the page model a run per stretch of one level and size (a script a run of its own), a space where the line has a
 *  glyph for one or a word gap (rows.ts), the space at a run's end its own; a run's x and y its first glyph's origin on
 *  its baseline, w its length along its line, a its turn in degrees clockwise (only where not 0); lines in reading order
 *  (readingOrder) */
export function sheetText(pg: PageModel, dirs: readonly number[], { box: clip, holes, frame }: Shown): { w: number; h: number; runs: TextRun[] } {
  const g = pg.glyphs, ln = pg.lines(), ch = (k: number) => (ln.c.get(k) ?? g.c[k]!).replace(/\t/g, " ");
  const at = (x: number, y: number, b: Box) => b[0] <= x && x <= b[2] && b[1] <= y && y <= b[3];
  const inside = (k: number) => { const x = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, y = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2; return at(x, y, clip) && !holes.some((h) => at(x, y, h)) && !frame.some((h) => at(x, y, h)); };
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

/** a sheet's page as the site gets it: its SVG, and its text layer as JSON */
export function sheetPage(page: mupdf.Page, pg: PageModel, dirs: readonly number[], how: "sheet" | "book" | "supp"): { bytes: Uint8Array; w: number; h: number; text: Uint8Array } {
  const svg = sheetSvg(page, how, pg), text = new TextEncoder().encode(JSON.stringify({ format: 1, ...sheetText(pg, dirs, shown(page, how, pg)) }) + "\n");
  return { ...svg, text };
}
