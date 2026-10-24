import { test } from "node:test";
import assert from "node:assert/strict";
import { readPicture, RULE, type Bitmap } from "../../pdf/outlines.ts";
import { page, word } from "../text/glyphs.ts";

/** a bitmap at 10 px a pt, its top left corner at (200, 90), with these rectangles (pt, from that corner) inked; dots:
 *  discs of that diameter at those centres */
function bitmap(rects: [number, number, number, number][], dots: [number, number, number][] = []): Bitmap {
  const w = 400, h = 200, ink = new Uint8Array(w * h), k = 10;
  for (const [x0, y0, x1, y1] of rects) for (let y = y0 * k; y < y1 * k; y++) for (let x = x0 * k; x < x1 * k; x++) ink[y * w + x] = 1;
  for (const [cx, cy, d] of dots) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x + 0.5 - cx * k) ** 2 + (y + 0.5 - cy * k) ** 2 <= (d * k / 2) ** 2) ink[y * w + x] = 1;
  return { ink, w, h, x0: 200, y0: 90, scale: k };
}

test("pictures: three round dots in a row are one ellipsis, however small; a bar with ink over and under it a rule", () => {
  const pg = page(word("so", 205, { y: 100, sz: 11 }));
  const dots = readPicture(pg, 0, bitmap([], [[2, 9, 1.2], [5, 9, 1.2], [8, 9, 1.2]]), 11, []);
  assert.deepEqual(dots?.found.map((f) => f.c), ["…"]);
  assert.equal(dots?.cl.picture, 0);
  const frac = readPicture(pg, 3, bitmap([[2, 2, 4, 5], [1, 6, 9, 6.6], [2, 7.5, 4, 10.5]]), 11, []);
  assert.deepEqual(frac?.found.map((f) => f.c), [RULE, null, null]);   // (left to right, the bar first; its digits unread here: no
                                                                       //  references)
  const le = readPicture(pg, 3, bitmap([[2, 2, 4, 5], [2, 5.8, 4, 6.3]]), 11, []);
  assert.equal(le?.found.length, 1);                 // (a bar right under a shape as wide: one character, ≤)
  const ring = readPicture(pg, 0, bitmap([[1.4, 8.4, 2.6, 9.6], [6.4, 8.4, 7.6, 9.6]]), 11, []);
  assert.equal(ring?.found.length, 2);                // (two dots are no ellipsis)
  assert.equal(readPicture(pg, 0, bitmap([[1, 1, 30, 19]]), 11, []), null);   // (a blob too large for a character: no characters)
  assert.equal(readPicture(pg, 0, bitmap([[1, 9, 12, 9.6]]), 11, []), null);    // (a bar alone: a line)
  assert.equal(readPicture(page(word("so", 170, { y: 300 })), 0, bitmap([[2, 2, 4, 5]]), 11, []), null);   // (one shape, no text on its line)
});
