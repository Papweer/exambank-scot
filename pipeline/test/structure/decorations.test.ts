import { test } from "node:test";
import assert from "node:assert/strict";
import { DrawKind, Item } from "../../pdf/paths.ts";
import { underlines } from "../../structure/decorations.ts";
import { loose, strokeEnds } from "../../pdf/strokes.ts";
import { buildRules } from "../../pdf/rulelines.ts";

/** a line of 11 pt glyphs on baseline y from x (6 pt each), and horizontal rules [x0, x1, y] */
function page(text: string, x: number, y: number, rules: [number, number, number][], extra: [number, number, number, number][] = [], ink = 0) {
  const n = text.length, box: number[] = [], all = [...rules.map(([x0, x1, ry]) => [x0, ry, x1, ry] as const), ...extra];
  for (let k = 0; k < n; k++) box.push(x + 6 * k, y - 9, x + 6 * k + 6, y + 2);
  const glyphs = { n, c: [...text], size: new Float64Array(n).fill(11), dir: new Uint8Array(n), y: new Float64Array(n).fill(y), box: Float64Array.from(box), color: new Uint32Array(n) };
  const xy = all.flatMap(([x0, y0, x1, y1]) => [x0, y0, x1, y1, 0, 0, 0, 0]);
  const drawings = { n: all.length, kind: Uint8Array.from(all.map(([, y0, , y1]) => (y0 === y1 ? DrawKind.H : DrawKind.V))),
    box: Float64Array.from(all.flatMap(([x0, y0, x1, y1]) => [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)])),
    dash: new Uint8Array(all.length), stroke: new Int32Array(all.length).fill(ink), fill: new Int32Array(all.length).fill(-1), items: { start: Int32Array.from({ length: all.length + 1 }, (_, i) => i), kind: new Uint8Array(all.length).fill(Item.L), xy: Float64Array.from(xy) } };
  const pg = { glyphs, drawings, rules: () => buildRules(pg as never) };
  return pg as never;
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => i);

test("decorations: a rule just under a word underlines it; one running far past it, or joining a line, does not", () => {
  const pg = page("plates", 100, 200, [[100, 136, 201.5]]);
  assert.deepEqual([...underlines(pg, ids(6), [0], [0])], [[0, [0, 1, 2, 3, 4, 5]]]);
  const long = page("plates", 100, 200, [[100, 200, 201.5]]);
  assert.equal(underlines(long, ids(6), [0], [0]).size, 0);
  const wire = page("12 V", 100, 200, [[100, 124, 201.5]], [[124, 201.5, 124, 260]]);   // (a wire under a label: its line runs on)
  assert.equal(underlines(wire, ids(4), [0], [0, 1]).size, 0);
  assert.equal(underlines(page("169-p<", 100, 200, [[100, 136, 202]], [], 0xff0000), ids(6), [0], [0]).size, 0);   // (a red rule under black working: its own)
});

test("decorations: a table's rule drawn cell by cell is no underline of the line reaching into its first cell, an underline in pieces is", () => {
  const cells = page("plates", 100, 200, [[100, 134, 201.5], [134.5, 400, 201.5]]);
  assert.equal(underlines(cells, ids(6), [0, 1], [0, 1]).size, 0);
  const pieces = page("plates", 100, 200, [[100, 118, 201.5], [118.5, 136, 201.5]]);
  assert.equal(underlines(pieces, ids(6), [0, 1], [0, 1]).size, 2);
});

/** two lines of 11 pt glyphs, each [text, x, baseline] (6 pt each, ink 8 pt over the baseline), and one rule [x0, x1, y] */
function twoLines(lines: [string, number, number][], [x0, x1, y]: [number, number, number]) {
  const cs: string[] = [], box: number[] = [], ink: number[] = [], ys: number[] = [];
  for (const [text, x, base] of lines) for (let k = 0; k < text.length; k++) {
    cs.push(text[k]!); ys.push(base);
    box.push(x + 6 * k, base - 9, x + 6 * k + 6, base + 2); ink.push(x + 6 * k + 0.5, base - 8, x + 6 * k + 5.5, base);
  }
  const n = cs.length, glyphs = { n, c: cs, size: new Float64Array(n).fill(11), dir: new Uint8Array(n), y: Float64Array.from(ys), box: Float64Array.from(box), ink: Float64Array.from(ink), color: new Uint32Array(n) };
  const drawings = { n: 1, kind: Uint8Array.from([DrawKind.H]), box: Float64Array.from([x0, y, x1, y]), dash: new Uint8Array(1), stroke: new Int32Array(1), fill: new Int32Array(1).fill(-1),
    items: { start: Int32Array.from([0, 1]), kind: Uint8Array.from([Item.L]), xy: Float64Array.from([x0, y, x1, y, 0, 0, 0, 0]) } };
  const pg = { glyphs, drawings, rules: () => buildRules(pg as never) };
  return { pg: pg as never, n };
}

test("decorations: a fraction's rule set in text is no underline: a line centred right under it, the rule past its words at both ends (N5 Chemistry 2018 Q6)", () => {
  const fraction = twoLines([["abcdefghij", 100, 200], ["100", 121, 214]], [98, 162, 203]);   // (the rule 2 pt past each end, "100" centred 3 pt under it)
  assert.equal(underlines(fraction.pg, ids(fraction.n), [0], [0]).size, 0);
  const exact = twoLines([["abcdefghij", 100, 200], ["100", 121, 214]], [100, 160, 203]);   // (an underline spans its words exactly)
  assert.equal(underlines(exact.pg, ids(exact.n), [0], [0]).size, 1);
  const left = twoLines([["abcdefghij", 100, 200], ["100", 100, 214]], [98, 162, 203]);   // (the next line starts where the text does: no part)
  assert.equal(underlines(left.pg, ids(left.n), [0], [0]).size, 1);
  const far = twoLines([["abcdefghij", 100, 200], ["100", 121, 222]], [98, 162, 203]);   // (a line 11 pt under it: the next, no denominator)
  assert.equal(underlines(far.pg, ids(far.n), [0], [0]).size, 1);
});

test("strokeEnds: a line's two ends running inward, a closed path none, a polyline's joints none, a bar's corners; a box's none; loose: no other stroke at the end", () => {
  /** one drawing of the items given, each [kind, its 8 numbers] */
  const drawing = (items: [number, number[]][]) => ({ drawings: { n: 1, items: { start: Int32Array.from([0, items.length]), kind: Uint8Array.from(items.map(([k]) => k)),
    xy: Float64Array.from(items.flatMap(([, p]) => [...p, ...Array(8 - p.length).fill(0)])) } } }) as never;
  const ends = (items: [number, number[]][]) => strokeEnds(drawing(items), 0).map((e) => e.map((v) => Math.round(v * 100) / 100));
  assert.deepEqual(ends([[Item.L, [0, 0, 10, 0]]]), [[0, 0, 1, 0, 0, 0, 1, 10], [10, 0, -1, 0, 0, 0, 1, 10]]);   // (x, y, the way it
  assert.deepEqual(ends([[Item.L, [0, 0, 10, 0]], [Item.L, [10, 0, 10, 10]]]), [[0, 0, 1, 0, 0, 0, 1, 10], [10, 10, 0, -1, 0, 1, 1, 10]]);   //  runs, drawing,
                                                                                                                                      //  item, straight, length)
  assert.deepEqual(ends([[Item.L, [0, 0, 10, 0]], [Item.L, [10, 0, 10, 10]], [Item.L, [10, 10, 0, 0]]]), []);
  assert.equal(ends([[Item.RE, [0, 0, 0.8, 12]]]).length, 4);
  assert.deepEqual(ends([[Item.RE, [0, 0, 20, 12]]]), []);
  const arrow = drawing([[Item.L, [0, 0, 10, 0]], [Item.L, [10, -2, 10, 2]]]);   // (a shaft whose end meets its head's base)
  const [start, finish] = strokeEnds(arrow, 0);
  assert.ok(loose(arrow, [0], start!) && !loose(arrow, [0], finish!));
});
