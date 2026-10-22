import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRows } from "../../text/rows.ts";
import { page } from "./glyphs.ts";

const rowsOf = (pg: ReturnType<typeof page>) => {
  const r = buildRows(pg), out: string[] = [];
  for (let i = 0; i < r.n; i++) out.push([...r.order.subarray(r.start[i]!, r.start[i + 1]!)].map((k) => pg.glyphs.c[k]).join(""));
  return out;
};

test("a row is cut where the baseline moves 0.5 pt from its first glyph's", () => {
  const pg = page([{ c: "a", x: 10, y: 100 }, { c: "b", x: 16, y: 100.4 }, { c: "c", x: 22, y: 100.8 }, { c: "d", x: 28, y: 100.45 }]);
  assert.deepEqual(rowsOf(pg), ["abd", "c"]);       // (c is 0.8 from a's baseline; d 0.45)
});

test("a space lying on its row's letters is dropped; a word space between them stays", () => {
  const pg = page([{ c: "A", x: 10, y: 100, w: 10 }, { c: " ", x: 12, y: 100.2, w: 3 }, { c: " ", x: 20, y: 100, w: 3 }, { c: "B", x: 23, y: 100 }]);
  assert.deepEqual(rowsOf(pg), ["A B"]);
  assert.equal(buildRows(pg).row[1], -1);
});

test("a raised prime joins the row under it; a turned row stays apart", () => {
  const pg = page([{ c: "f", x: 10, y: 100 }, { c: "′", x: 14, y: 99.3, sz: 10 }, { c: "(", x: 17, y: 100 },
    { c: "x", x: 300, y: 400, dir: 1 }, { c: "y", x: 300, y: 394, dir: 1 }]);
  assert.deepEqual(rowsOf(pg), ["f′(", "xy"]);
});

test("words split at spaces and at gaps over 0.2 em", () => {
  const pg = page([{ c: "a", x: 10, y: 100 }, { c: "b", x: 15, y: 100 }, { c: "c", x: 22.1, y: 100 }, { c: " ", x: 27, y: 100 }, { c: "d", x: 32, y: 100 }]);
  const r = buildRows(pg);
  assert.deepEqual([...r.word], [0, 0, 1, -1, 2]);   // (b ends at 20: c is 2.1 past it, more than 0.2 em)
  assert.equal(r.wordStart.length, 3);
});
