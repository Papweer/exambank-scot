// Pictures in figure files (docs/converter/5_assembly.md,
// "Writers: figure files, pictures, originals, printed planes"): what the replay sends the SVG writer in a picture's
// place, made once per document image and size drawn. A picture printed in CMYK is converted to RGB; one embedded
// denser than the site draws it (SITE_PX: a photograph at the print's 300 dpi is about 4 px/pt) is drawn down to that
// density where that at least halves its pixels (a re-encoding is worth its loss only there). No PDF object is edited;
// the memo keeps each original with its replacement, so no pointer is reused while the document is open.
//   pictureHook() -> { image(img, m): the replacement for an image drawn by m, or null for the image itself }
// A replacement is a JPEG where that is at most half its PNG (a photograph), else a PNG (line art and flat colour kept
// lossless). It carries no soft mask: the PDF interpreter draws a picture's mask before it, as a clip (clipImageMask),
// which the replay forwards as printed, and the SVG writer embeds no mask of an image's own.

import * as mupdf from "mupdf";
import { release } from "../pdf/mupdf.ts";

export const SITE_PX = 8 / 3;     // px/pt: a question at its printed size, 4/3 CSS px a pt (site/js/ui.js PRINT), on a 2x screen
export const JPEG_QUALITY = 85;

/** an image's pixels at w × h in a colour space, drawn by MuPDF's scaler */
function drawn(img: mupdf.Image, w: number, h: number, cs: mupdf.ColorSpace): mupdf.Pixmap {
  const pix = new mupdf.Pixmap(cs, [0, 0, w, h], false), dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
  pix.clear(255);
  try { dev.fillImage(img, [w, 0, 0, h, 0, 0], 1); dev.close(); } finally { release(dev); }
  return pix;
}

export function pictureHook(): { image(img: mupdf.Image, m: mupdf.Matrix): mupdf.Image | null } {
  const memo = new Map<unknown, Map<string, { img: mupdf.Image; out: mupdf.Image | null }>>();
  return {
    image(img, m) {
      const w = img.getWidth(), h = img.getHeight();
      let tw = Math.min(w, Math.ceil(Math.hypot(m[0]!, m[1]!) * SITE_PX)), th = Math.min(h, Math.ceil(Math.hypot(m[2]!, m[3]!) * SITE_PX));
      if (w * h < 2 * tw * th) { tw = w; th = h; }    // (kept: under twice the pixels it needs)
      const key = (img as unknown as { pointer: unknown }).pointer, size = `${tw}x${th}`;
      const sizes = memo.get(key) ?? memo.set(key, new Map()).get(key)!, have = sizes.get(size);
      if (have) return have.out;
      const cs = img.getColorSpace();
      let out: mupdf.Image | null = null;
      if (tw < w || th < h || cs?.isCMYK()) {
        const base = new mupdf.Image(img.toPixmap());  // (its pixels alone: its mask is the interpreter's clip)
        const pix = drawn(base, tw, th, cs?.isGray() ? mupdf.ColorSpace.DeviceGray : mupdf.ColorSpace.DeviceRGB);
        const png = pix.asPNG(), jpeg = pix.asJPEG(JPEG_QUALITY);
        out = new mupdf.Image(jpeg.length * 2 <= png.length ? jpeg : png);
        release(base, pix);
      }
      sizes.set(size, { img, out });
      return out;
    },
  };
}
