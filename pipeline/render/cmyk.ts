// CMYK pictures (stage2-output 5.1): a picture printed in CMYK is converted to RGB once per document image, and the
// replay sends the converted image in its place, so the SVG writer embeds it as a JPEG (an unmasked one; a masked one
// as its pixmap with its mask). No PDF object is edited; the memo keeps each original with its replacement, so no
// pointer is reused while the document is open.
//   cmykHook() -> { image(img): the RGB image, or null for one not in CMYK; jpeg(svg): the SVG with each masked
//   picture's PNG swapped for a JPEG of it }
// mupdf.js makes a masked image only from a pixmap, which the SVG writer embeds as PNG; the written PNG is found by its
// bytes (MuPDF's encoder, run on the same pixmap) and replaced by the JPEG, the mask kept as written.

import * as mupdf from "mupdf";

export function cmykHook(): { image(img: mupdf.Image): mupdf.Image | null; jpeg(svg: string): string } {
  const memo = new Map<unknown, { img: mupdf.Image; rgb: mupdf.Image | null }>(), swaps = new Map<string, string>();
  return {
    jpeg(svg) {                                       // (the writer wraps its base64 at 64 characters)
      if (!swaps.size) return svg;
      return svg.replace(/data:image\/png;base64,([A-Za-z0-9+/=\s]+)/g, (m: string, b64: string) => swaps.get(b64.replace(/\s+/g, "")) ?? m);
    },
    image(img) {
      const key = (img as unknown as { pointer: unknown }).pointer, have = memo.get(key);
      if (have) return have.rgb;
      let rgb: mupdf.Image | null = null;
      const cs = img.getColorSpace();
      if (cs?.isCMYK()) {
        const pix = img.toPixmap().convertToColorSpace(mupdf.ColorSpace.DeviceRGB), mask = img.getMask();
        rgb = mask ? new mupdf.Image(pix, mask) : new mupdf.Image(pix.asJPEG(90));
        if (mask) swaps.set(Buffer.from(pix.asPNG()).toString("base64"), `data:image/jpeg;base64,${Buffer.from(pix.asJPEG(90)).toString("base64")}`);
      }
      memo.set(key, { img, rgb });
      return rgb;
    },
  };
}
