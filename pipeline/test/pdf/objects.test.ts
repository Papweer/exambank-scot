// Equation objects: glyphs under a transform of their own, in one clip; no paragraph set under a transform of the layout's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { equationObjects } from "../../pdf/objects.ts";
import type { PageModel } from "../../pdf/page.ts";
import type { RawPage } from "../../pdf/trace.ts";

const PAGE = [1, 0, 0, -1, 0, 842], OBJECT = [1.07, 0, 0, -1.07, 79, 199], OTHER = [0.99, 0, 0, -1, 302, 728], BLOCK = [0.03, 0, 0, 0.03, 47, 130];

/** a page of glyphs, each [character, transform, clip, its word]: an op a glyph */
function page(glyphs: [string, number[], number, number][]): { pg: PageModel; raw: RawPage } {
  const n = glyphs.length, ctm = new Float32Array(6 * n), window = new Int32Array(n);
  glyphs.forEach(([, m, w], k) => { ctm.set(m, 6 * k); window[k] = w; });
  const pg = { glyphs: { n, c: glyphs.map((g) => g[0]), op: Int32Array.from(glyphs, (_, k) => k) }, rows: () => ({ word: Int32Array.from(glyphs, (g) => g[3]) }) };
  return { pg: pg as unknown as PageModel, raw: { ops: { ctm, window } } as unknown as RawPage };
}
const objects = (glyphs: [string, number[], number, number][]) => { const { pg, raw } = page(glyphs); return [...equationObjects(pg, raw)]; };

test("a page painted under its own transform has no objects", () => {
  assert.deepEqual(objects([["a", PAGE, 0, 0], ["b", PAGE, 0, 0]]), []);
});

test("glyphs under another transform are one object, whatever else the page holds", () => {
  assert.deepEqual(objects([["a", PAGE, 0, 0], ["b", PAGE, 0, 0], ["c", PAGE, 0, 0], ["x", OBJECT, 3, 1], ["=", OBJECT, 3, 2], ["2", OBJECT, 3, 3]]), [-1, -1, -1, 0, 0, 0]);
});

test("two transforms, or one in two clips, are two objects", () => {
  assert.deepEqual(objects([["a", PAGE, 0, 0], ["b", PAGE, 0, 0], ["x", OBJECT, 3, 1], ["y", OTHER, 3, 2], ["z", OBJECT, 4, 3]]), [-1, -1, 0, 1, 2]);
});

test("a page's own transform may be offset: it scales nothing", () => {
  const OFFSET = [1, 0, 0, -1, 18, 801];
  assert.deepEqual(objects([["a", OFFSET, 0, 0], ["b", OFFSET, 0, 0]]), []);
});

test("a block of words under a transform is no object (old Higher 2007's schemes)", () => {
  assert.deepEqual(objects([["a", PAGE, 0, 0], ["b", PAGE, 0, 0], ["w", BLOCK, 0, 1], ["o", BLOCK, 0, 1], ["r", BLOCK, 0, 1], ["d", BLOCK, 0, 1], ["s", BLOCK, 0, 1]]), []);
});

test("a space takes no part in telling them", () => {
  assert.deepEqual(objects([["a", PAGE, 0, 0], ["b", PAGE, 0, 0], [" ", OBJECT, 3, -1], ["x", OBJECT, 3, 1]]), [-1, -1, -1, 0]);
});
