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

// (Python's cases, from its unit tests)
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

test("words beside a larger formula join its line; a small caption beside big lettering stays its own (N5 CS 2023 Q11)", () => {
  const formula = word("dx", 200, { y: 100, sz: 12.55 }), end = formula.at(-1)!.x + formula.at(-1)!.w!;
  const beside = lines([...formula, ...word("is opposite in sign", end + 2, { y: 106.8, sz: 11.04 })]);
  assert.equal(beside.length, 1);
  assert.ok(beside[0]!.every((h) => h.lv === 0));
  const caption = word("Enter your vote using", 100, { y: 177.67, sz: 10 }), right = caption.at(-1)!.x + caption.at(-1)!.w!;
  const apart = lines([...caption, { c: "C", x: right + 4, y: 200, sz: 36.14, w: 26 }]);
  assert.equal(apart.length, 2);
  assert.ok(apart.flat().every((h) => h.y === (h.c === "C" ? 200 : 177.67)));
});

test("a script's trailing spaces reach no line beside it, and spaces alone are never a script (N5 Chemistry 2017 MS Q11)", () => {
  const oh = word("OH", 290, { y: 414, sz: 11 }), minus = [{ c: "-", x: 305, y: 410.6, sz: 6.96, w: 2.3 }];
  const pad = Array.from({ length: 40 }, (_, i) => ({ c: " ", x: 308 + 2.3 * i, y: 410.6, sz: 6.96, w: 2.3 }));
  const text = word("7, the", 368, { y: 405.2, sz: 11 });
  const out = lines([...oh, ...minus, ...pad, ...text]);
  const of = (c: string) => out.find((l) => l.some((h) => h.c === c))!;
  assert.ok(of("-").some((h) => h.c === "O"));                      // ("−" is OH's superscript, its spaces with it)
  assert.ok(of("7").every((h) => h.lv === 0));                        // (none set between "7, the"'s letters)
});
