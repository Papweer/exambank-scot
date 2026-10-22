import { test } from "node:test";
import assert from "node:assert/strict";
import { isSpace } from "../../core/chars.ts";
import { buildLines } from "../../text/rows.ts";
import { page, word, type Spec } from "./glyphs.ts";

/** each line's glyphs: character as the line reads it, level, y */
function lines(specs: Spec[]) {
  const pg = page(specs), ln = buildLines(pg);
  return Array.from({ length: ln.n }, (_, i) => [...ln.order.subarray(ln.start[i]!, ln.start[i + 1]!)]
    .map((k) => ({ c: ln.c.get(k) ?? pg.glyphs.c[k]!, lv: ln.lv[k]!, y: ln.y[k]! })));
}

// (Python's cases, tools/tests/test_text.py)
test("a superscript attaches to its base", () => {
  const base = word("m s", 100), end = base.at(-1)!.x + base.at(-1)!.w!;
  const [ln, more] = lines([...base, ...word("−1", end, { y: 95.6, sz: 7.33 })]);
  assert.equal(more, undefined);
  assert.deepEqual(ln!.filter((h) => !isSpace(h.c)).map((h) => h.lv), [0, 0, 1, 1]);
});

test("a raised full stop between digits is a decimal point", () => {
  const [ln] = lines([{ c: "5", x: 100, y: 100, sz: 12, w: 6.25 }, { c: ".", x: 106.25, y: 97, sz: 12, w: 3.5 }, { c: "0", x: 109.75, y: 100, sz: 12, w: 6 }]);
  assert.equal(ln!.map((h) => h.c).join(""), "5·0");
  assert.equal(ln![1]!.y, 100);
});

test("a big operator set lower on its own baseline joins the row it stands against", () => {
  const row = [...word("ds", 98.7, { y: 235.8, sz: 11.04 }), { c: "=", x: 111, y: 235.8, sz: 10.98, w: 6.2 }];
  const ints: Spec[] = [{ c: "∫", x: 92, y: 240.1, sz: 18.07, w: 4.9 }, { c: "∫", x: 121.9, y: 240.1, sz: 18.07, w: 5 }];
  const out = lines([...row, ...ints, ...word("u", 128.6, { y: 235.8, sz: 11.04 })]);
  assert.equal(out.length, 1);
  assert.equal(out[0]!.map((h) => h.c).join("").replaceAll(" ", ""), "∫ds=∫u");
  assert.ok(out[0]!.every((h) => h.y === 235.8));
});

test("scripts either side of a base on one baseline find their own bases", () => {
  const out = lines([{ c: "•", x: 324.5, y: 99.1, sz: 9.7, w: 5.1 }, { c: "1", x: 329.5, y: 94.2, sz: 6.9, w: 3.6 },
    ...word("ar", 340.5, { y: 99.08, sz: 12 }), { c: "2", x: 352.1, y: 94.18, sz: 7.31, w: 3.8 }]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0]!.map((h) => h.c), ["•", "1", "a", "r", "2"]);
  assert.deepEqual(out[0]!.map((h) => h.lv), [0, 1, 0, 0, 1]);
});
