import { test } from "node:test";
import assert from "node:assert/strict";
import { outlineClusters, readPicture, RULE, type Bitmap } from "../../pdf/outlines.ts";
import { pageDrawings, type Drawings } from "../../pdf/paths.ts";
import { Cmd, Op } from "../../pdf/trace.ts";
import { page, word } from "../text/glyphs.ts";
import { page as rawPage, type Spec } from "./rawpage.ts";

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

test("pictures: a picture of marks alone is read by what they stand on, an arrow over a vector's letters, a ring beside a digit, a dot over one", () => {
  const arrow = (x0: number, x1: number): [number, number, number, number][] => [[x0, 1, x1, 1.5], [x1 - 1.5, 0.3, x1, 2.2]];
  const pg = page(word("PS", 200, { y: 104, sz: 11 }));
  const shape = bitmap(arrow(0.5, 12.5));
  assert.deepEqual(readPicture(pg, 0, shape, 11, [])?.found.map((f) => f.c), ["→"]);
  assert.equal(readPicture(page(word("so", 170, { y: 104, sz: 11 })), 0, shape, 11, []), null);          // (no letters under it: a line)
  assert.equal(readPicture(pg, 0, bitmap([[0.5, 1, 12.5, 1.6]]), 11, []), null);                          // (no head: a bar)
  const two = page([...word("PS", 200, { y: 104, sz: 11 }), ...word("AB", 214, { y: 104, sz: 11 })]);
  assert.deepEqual(readPicture(two, 0, bitmap([...arrow(0.5, 12), ...arrow(14, 26)]), 11, [])?.found.map((f) => f.c), ["→", "→"]);
  const digits = page(word("20", 200 - 2 * 5.5, { y: 100, sz: 11 }));
  const ring: [number, number, number, number][] = [[0.2, 2, 2.2, 2.5], [0.2, 3.7, 2.2, 4.2], [0.2, 2, 0.7, 4.2], [1.7, 2, 2.2, 4.2]];
  assert.deepEqual(readPicture(digits, 0, bitmap(ring), 11, [])?.found.map((f) => f.c), ["°"]);
  const over = page(word("16", 196, { y: 100, sz: 11 }));
  assert.deepEqual(readPicture(over, 0, bitmap([], [[2, 2, 1.4]]), 11, [])?.found.map((f) => f.c), ["˙"]);
  assert.equal(readPicture(page(word("so", 170, { y: 300 })), 0, bitmap(ring), 11, []), null);           // (beside no letter: a figure's)
  assert.equal(readPicture(over, 0, bitmap([[2, 1, 3.4, 4.3]]), 11, [])?.found[0]?.c === "˙", false);     // (solid and larger: no mark)
});

test("clusters: a numerator and denominator drawn as one shape across a short rule are a stacked fraction (old AH Chemistry 2015's ½), the rule left a drawing", () => {
  const M = Cmd.MOVE, L = Cmd.LINE, C = Cmd.CURVE, Z = Cmd.CLOSE;
  const one: Spec["cmds"] = [[M, 101, 90], [L, 102.1, 90], [L, 102.1, 94.5], [L, 100.2, 94.5], [C, 100.2, 93, 100.5, 92, 101, 91.5], [Z]];
  const two: Spec["cmds"] = [[M, 100, 97.5], [C, 100.5, 96.5, 102.5, 96.5, 103, 97.5], [L, 101.3, 100], [L, 103, 100], [L, 103, 101], [L, 100, 101], [L, 100, 100], [L, 101.8, 98], [Z]];
  const tall: Spec["cmds"] = [[M, 100, 90], [C, 101, 89, 102, 89, 103, 90], [L, 103, 101], [L, 102, 101], [L, 102, 92], [L, 101, 92], [L, 101, 101], [L, 100, 101], [L, 100, 95], [L, 100.5, 94], [Z]];
  const rule = (x0: number, x1: number): Spec => ({ kind: Op.STROKE_PATH, cmds: [[M, x0, 95.5], [L, x1, 95.5]], width: 0.5 });
  const clusters = (specs: Spec[]) => {
    const pg = page(word("N", 105, { y: 100 }));
    (pg as { drawings: Drawings }).drawings = pageDrawings(rawPage(specs), 0).drawings;
    return outlineClusters(pg).map((k) => k.drawings);
  };
  assert.deepEqual(clusters([{ kind: Op.FILL_PATH, cmds: [...one, ...two] }, rule(99.2, 104.9)]), [[0]]);
  assert.deepEqual(clusters([{ kind: Op.FILL_PATH, cmds: tall }, rule(99.2, 104.9)]), []);         // (no contour wholly over it)
  assert.deepEqual(clusters([{ kind: Op.FILL_PATH, cmds: [...one, ...two] }, rule(95, 113)]), []);   // (a rule too wide for one)
});

test("pictures: a speck between two digits of its line is a decimal point, raised \"·\" or on the baseline \".\" (old AH Chemistry 2011 MS's bitmap points)", () => {
  const pg = page([...word("0", 193, { y: 100, sz: 11 }), ...word("0104", 203, { y: 100, sz: 11 })]);
  assert.deepEqual(readPicture(pg, 0, bitmap([], [[1, 7, 1]]), 11, [])?.found.map((f) => f.c), ["·"]);
  assert.deepEqual(readPicture(pg, 0, bitmap([], [[1, 9.4, 1]]), 11, [])?.found.map((f) => f.c), ["."]);
  assert.equal(readPicture(page(word("so", 193, { y: 100, sz: 11 })), 0, bitmap([], [[1, 7, 1]]), 11, []), null);   // (beside no digits: a speck)
});
