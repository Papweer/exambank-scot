import { test } from "node:test";
import assert from "node:assert/strict";
import * as mupdf from "mupdf";
import { pictureHook, SITE_PX } from "../../render/pictures.ts";

/** a W × H RGB image: a photograph's smooth shading with grain, or line art's flat white with black bars */
function picture(kind: "photo" | "lines", w = 600, h = 400): mupdf.Image {
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false), px = pix.getPixels();
  let seed = 7;
  const grain = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) % 17) - 8;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3;
    if (kind === "photo") { px[i] = (x * 255) / w + grain(); px[i + 1] = (y * 255) / h + grain(); px[i + 2] = 128 + grain(); }
    else px[i] = px[i + 1] = px[i + 2] = x % 60 < 6 ? 0 : 255;
  }
  return new mupdf.Image(pix.asPNG());
}

/** the image as MuPDF's SVG writer embeds it, drawn by m: its type and pixel size */
function written(img: mupdf.Image, m: mupdf.Matrix): { type: string; w: number; h: number } {
  const buf = new mupdf.Buffer(), writer = new mupdf.DocumentWriter(buf, "svg", "");
  const dev = writer.beginPage([0, 0, 300, 300]);
  dev.fillImage(img, m, 1);
  writer.endPage();
  writer.close();
  const svg = buf.asString(), tag = /<image\b[^>]*>/.exec(svg)![0];
  return { type: /data:image\/(\w+)/.exec(tag)![1]!, w: +/width="(\d+)"/.exec(tag)![1]!, h: +/height="(\d+)"/.exec(tag)![1]! };
}

test("a picture embedded denser than the site draws it is drawn down to the site's density: a photograph as a JPEG, line art as a PNG", () => {
  const hook = pictureHook(), m: mupdf.Matrix = [60, 0, 0, 40, 10, 10];   // (600 × 400 px over 60 × 40 pt: 10 px/pt)
  const photo = hook.image(picture("photo"), m)!;
  assert.deepEqual(written(photo, m), { type: "jpeg", w: Math.ceil(60 * SITE_PX), h: Math.ceil(40 * SITE_PX) });
  assert.deepEqual(written(hook.image(picture("lines"), m)!, m), { type: "png", w: 160, h: 107 });
});

test("a masked picture is drawn down by its pixels alone (its mask, alpha with no colour space, is the interpreter's clip)", () => {
  const w = 600, h = 400, mpix = new mupdf.Pixmap(null as unknown as mupdf.ColorSpace, [0, 0, w, h], true), a = mpix.getPixels();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = x < w / 2 ? 255 : 0;   // (as N5 D&M 2024's photographs')
  const img = new mupdf.Image(picture("photo").toPixmap(), new mupdf.Image(mpix)), m: mupdf.Matrix = [60, 0, 0, 40, 0, 0];
  assert.deepEqual(written(pictureHook().image(img, m)!, m), { type: "jpeg", w: 160, h: 107 });
});

test("a picture at the site's density, or under twice its pixels, is left as embedded; each size is made once", () => {
  const hook = pictureHook(), img = picture("photo", 300, 200);
  assert.equal(hook.image(img, [300 / SITE_PX, 0, 0, 200 / SITE_PX, 0, 0]), null);
  assert.equal(hook.image(img, [0.8 * 300 / SITE_PX, 0, 0, 0.8 * 200 / SITE_PX, 0, 0]), null);   // (0.64 of its pixels: kept)
  const small: mupdf.Matrix = [30, 0, 0, 20, 0, 0], once = hook.image(img, small);
  assert.ok(once && hook.image(img, small) === once);
});
