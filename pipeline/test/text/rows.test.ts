import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLines, buildRows } from "../../text/rows.ts";
import { page } from "./glyphs.ts";

const rowsOf = (pg: ReturnType<typeof page>) => {
  const r = buildRows(pg), out: string[] = [];
  for (let i = 0; i < r.n; i++) out.push([...r.order.subarray(r.start[i]!, r.start[i + 1]!)].map((k) => pg.glyphs.c[k]).join(""));
  return out;
};

test("a row is cut where the baseline moves 0.5 pt from its first glyph's", () => {
  const pg = page([{ c: "a", x: 10, y: 100 }, { c: "b", x: 16, y: 100.4 }, { c: "d", x: 22, y: 100.45 }, { c: "c", x: 28, y: 100.8 }]);
  assert.deepEqual(rowsOf(pg), ["abd", "c"]);       // (c is 0.8 from a's baseline; d 0.45)
});

test("a few full-size glyphs a little off a row, in its gaps, are its; past its end or a script's size, not", () => {
  const row = (y: number) => [{ c: "a", x: 10, y }, { c: "b", x: 16, y }, { c: "d", x: 34, y }, { c: "e", x: 40, y }];
  assert.deepEqual(rowsOf(page([...row(100), { c: "+", x: 25, y: 100.9 }])), ["ab+de"]);
  assert.deepEqual(rowsOf(page([...row(100), { c: "+", x: 52, y: 100.9 }])).sort(), ["+", "abde"]);
  assert.deepEqual(rowsOf(page([...row(100), { c: "2", x: 25, y: 100.9, sz: 7 }])).sort(), ["2", "abde"]);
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

test("a fixed space set as a space moved back stays, its box over the next letter; a space on a letter goes", () => {
  const pg = page([{ c: "O", x: 10, y: 100, w: 8 }, { c: " ", x: 18, y: 100, w: 3 }, { c: "–", x: 18.5, y: 100, w: 5.5 }, { c: "H", x: 24.5, y: 100, w: 8 }]);
  assert.deepEqual(rowsOf(pg), ["O –H"]);                                          // (AH Chemistry 2026's hair space)
  assert.deepEqual(rowsOf(page([{ c: "A", x: 10, y: 100, w: 10 }, { c: " ", x: 12, y: 100.2, w: 3 }])), ["A"]);
});

test("modulus bars a little off their line, split from it by another column's baseline, join it, the closing bar at its end (old AH 2013 scheme Q13's |f(x)|)", () => {
  const pg = page([{ c: "a", x: 10, y: 549.9, w: 6 }, ..."sketc".split("").map((c, i) => ({ c, x: 170 + 5 * i, y: 550.6, w: 5 })), { c: "=", x: 200, y: 550.6, w: 8 }, { c: "|", x: 210, y: 550.3, w: 3.5 }, { c: "f", x: 213.5, y: 550.6, w: 6 }, { c: "x", x: 220, y: 550.6, w: 6 }, { c: "|", x: 226, y: 550.3, w: 3.5 }]);
  assert.ok(rowsOf(pg).includes("sketc=|fx|"), rowsOf(pg).join(" / "));
});

test("a prime sits with the row it stands against, whichever row its baseline is nearer (2016 Higher scheme Q9's f′ beside \"e.g.\")", () => {
  const pg = page([{ c: "e", x: 10, y: 321.5 }, { c: "g", x: 16, y: 321.5 }, { c: "f", x: 36, y: 322.25, w: 3 }, { c: "′", x: 41.9, y: 321.7, sz: 11.7, w: 2.9 },
    { c: "(", x: 46.7, y: 322.25 }, { c: "k", x: 98, y: 321.5 }]);
  assert.deepEqual(rowsOf(pg).sort(), ["egk", "f′("]);
});

test("a prime on no row's letters stays on its baseline's row, at its start too", () => {
  const pg = page([{ c: "′", x: 10, y: 100, w: 3 }, { c: "a", x: 14, y: 100 }, { c: "b", x: 20, y: 100 }]);
  assert.deepEqual(rowsOf(pg), ["′ab"]);
});

test("words split at spaces and at gaps over 0.2 em", () => {
  const pg = page([{ c: "a", x: 10, y: 100 }, { c: "b", x: 15, y: 100 }, { c: "c", x: 22.1, y: 100 }, { c: " ", x: 27, y: 100 }, { c: "d", x: 32, y: 100 }]);
  const r = buildRows(pg);
  assert.deepEqual([...r.word], [0, 0, 1, -1, 2]);   // (b ends at 20: c is 2.1 past it, more than 0.2 em)
  assert.equal(r.wordStart.length, 3);
});

test("a point between two digits a little off their baseline runs through them; no other run does (2018 Mechanics scheme Q15's −0·2t, old AH 2011 Q14's stray stop in a word)", () => {
  const pg = (c: string, a: string, b: string) => page([{ c: a, x: 10, y: 100, sz: 8, w: 4 }, { c, x: 14, y: 99.4, sz: 8, w: 3 }, { c: b, x: 17, y: 100, sz: 8, w: 4 }]);
  const lines = (p: ReturnType<typeof page>) => { const l = buildLines(p), out: string[] = []; for (let i = 0; i < l.n; i++) out.push([...l.order.subarray(l.start[i]!, l.start[i + 1]!)].map((k) => p.glyphs.c[k]).join("")); return out; };
  assert.deepEqual(lines(pg("·", "0", "2")), ["0·2"]);
  assert.deepEqual(lines(pg(".", "w", "h")).sort(), [".", "wh"]);
});

test("a list's number before full-size words keeps them text beside a fraction's denominator, not its superscript (N5 Mathematics 2022 scheme Q12's \"2. Accept 4/5(x+2) for the award of\")", () => {
  const text = (s: string, x: number, w = 5.5) => s.split("").map((c, i) => ({ c, x: x + w * i, y: 229, sz: 11.04, w }));
  const pg = page([{ c: "2", x: 47, y: 229, sz: 11.04, w: 5.8 }, { c: ".", x: 52.8, y: 229, sz: 11.04, w: 4.1 }, { c: " ", x: 56.9, y: 229, sz: 11.04, w: 4.3 }, ...text("Accept", 61.2), { c: "4", x: 101.7, y: 221.2, sz: 12.95, w: 6.8 }, { c: "5", x: 101.6, y: 237.2, sz: 12.95, w: 6.8 },
    { c: "(", x: 111.3, y: 229, sz: 14.02, w: 4.6 }, { c: "x", x: 117.7, y: 228.6, sz: 14.13, w: 6.3 }, { c: "+", x: 126.9, y: 228.6, sz: 14.13, w: 7.8 },
    { c: "2", x: 137.2, y: 228.6, sz: 12.95, w: 6.8 }, { c: ")", x: 144.4, y: 229, sz: 14.02, w: 4.6 }, ...text("for", 155.2)]);
  const lv = buildLines(pg).lv;
  assert.deepEqual([lv[3], lv[8], lv[lv.length - 1]], [0, 0, 0]);   // ("A", "t" of Accept, "r" of for)
});

test("labels stepped one by one round a curve are no scripts of each other; a full-size script beside its text is (Higher Biology 2020 Q5's codon wheel; the R_f of old Higher Biology 2009)", () => {
  const arc = page([{ c: "G", x: 364.1, y: 550.1, sz: 11, w: 7.4 }, { c: "A", x: 373.8, y: 545.0, sz: 11, w: 6.3 }, { c: "C", x: 385.4, y: 536.4, sz: 11, w: 6.3 },
    { c: "U", x: 393.5, y: 530.7, sz: 11, w: 7.1 }]);
  assert.deepEqual([...buildLines(arc).lv], [0, 0, 0, 0]);
  assert.equal(buildLines(arc).n, 4);
  const rf = page([{ c: "R", x: 10, y: 100, sz: 11, w: 7 }, { c: "f", x: 17, y: 104.7, sz: 11, w: 3.5 }, { c: " ", x: 20.5, y: 100, sz: 11, w: 3 },
    ...[..."value"].map((c, i) => ({ c, x: 23.5 + 5.5 * i, y: 100, sz: 11, w: 5.5 }))]);
  assert.equal(buildLines(rf).lv[1], -1);
});
