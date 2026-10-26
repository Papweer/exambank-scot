// A sheet's page as the site shows it (docs/converter/5_assembly.md, "The site export"; as Python's export made them):
// an image of the page without the paper's footer, rendered by mupdf.js.
//   sheetImage(page, how) -> { bytes, ext, w, h }: w and h the image's size in pt
// A course's sheet (data sheet, relationships sheet) is line art at SHEET_DPI, cut above its printed "page NN" (the paper
// numbers its own pages); a supplementary sheet is in colour at SUPP_DPI, cut above its footer and the copy's stamp in
// its bottom margin (scotpapers.com's), a JPEG where pictures cover PHOTO of it (a render, a photograph), else a PNG.

import * as mupdf from "mupdf";
import type { Box } from "../core/geom.ts";
import { release } from "../pdf/mupdf.ts";
import { JPEG_QUALITY } from "../render/pictures.ts";   // (the figures' photographs' quality)

export const SHEET_DPI = 130;
export const SUPP_DPI = 150;         // a supplementary sheet's page: dimensions and small labels read at this
const PHOTO = 0.08;                  // share of a page its pictures cover from which it is a JPEG
const FOOT = 0.9;                    // of the page's height: a footer word starts below this
const ABOVE = 6;                     // pt: the cut above the footer's top
export const RENDER = `${SHEET_DPI}/${SUPP_DPI}/${PHOTO}/${JPEG_QUALITY}/${FOOT}/${ABOVE}`;   // (the images' cache key)

export interface SheetImage { bytes: Uint8Array; ext: "png" | "jpg"; w: number; h: number }

const r2 = (v: number) => Math.round(v * 100) / 100;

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

/** a sheet's page ("sheet": a course's; "supp": a paper's supplementary sheet) as an image without its footer */
export function sheetImage(page: mupdf.Page, how: "sheet" | "supp"): SheetImage {
  const [, , pw, ph] = page.getBounds(), { words, images } = contents(page);
  const foot = words.filter((w) => w.y0 > ph * FOOT && (w.text === "page"
    || (how === "supp" && (w.text.includes("scotpapers") || w.text.startsWith("Looking"))))).map((w) => w.y0);
  const clip: Box = [0, 0, pw, foot.length ? Math.min(...foot) - ABOVE : ph];
  const inter = (b: Box) => Math.max(0, Math.min(b[2], clip[2]) - Math.max(b[0], clip[0])) * Math.max(0, Math.min(b[3], clip[3]) - Math.max(b[1], clip[1]));
  const photo = how === "supp" && images.reduce((a, b) => a + inter(b), 0) > PHOTO * clip[2] * clip[3];
  return { bytes: render(page, clip, how === "supp" ? SUPP_DPI : SHEET_DPI, photo), ext: photo ? "jpg" : "png", w: r2(clip[2]), h: r2(clip[3]) };
}
