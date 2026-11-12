import { test } from "node:test";
import assert from "node:assert/strict";
import type { Box } from "../../core/geom.ts";
import { DrawKind, Item } from "../../pdf/paths.ts";
import type { PageModel } from "../../pdf/page.ts";
import { buildRules } from "../../pdf/rulelines.ts";
import { grids } from "../../structure/tables.ts";

type Line = ({ h: [number, number, number] } | { v: [number, number, number] } | { head: [number, number][] }) & { w?: number };

/** a page of black rules (h: [x0, x1, y], v: [x, y0, y1]; 0.48 pt wide, else w) and filled triangles (arrowheads);
 *  covers, white boxes painted over them all; glyphs, [character, box] at 10 pt */
function page(lines: Line[], covers: Box[] = [], glyphs: [string, Box][] = []): PageModel {
  const kind: number[] = [], box: number[] = [], fill: number[] = [], start = [0], ik: number[] = [], xy: number[] = [], widths: number[] = [];
  for (const l of lines) {
    if ("head" in l) {
      const ps = l.head, xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
      kind.push(DrawKind.SHAPE); box.push(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)); fill.push(0);
      ps.forEach((p, k) => { const q = ps[(k + 1) % ps.length]!; ik.push(Item.L); xy.push(p[0], p[1], q[0], q[1], 0, 0, 0, 0); });
    } else if ("h" in l) {
      const [x0, x1, y] = l.h;
      kind.push(DrawKind.H); box.push(x0, y - 0.24, x1, y + 0.24); fill.push(-1); ik.push(Item.L); xy.push(x0, y, x1, y, 0, 0, 0, 0);
    } else {
      const [x, y0, y1] = l.v;
      kind.push(DrawKind.V); box.push(x - 0.24, y0, x + 0.24, y1); fill.push(-1); ik.push(Item.L); xy.push(x, y0, x, y1, 0, 0, 0, 0);
    }
    start.push(ik.length); widths.push(l.w ?? 0.48);
  }
  const n = kind.length;
  const drawings = { n, kind: Uint8Array.from(kind), box: Float64Array.from(box), fill: Int32Array.from(fill), stroke: Int32Array.from(fill.map((f) => (f < 0 ? 0 : -1))),
    width: Float32Array.from(widths), dash: new Uint8Array(n), seq: Int32Array.from({ length: n }, (_, i) => i), op: new Int32Array(n), op2: new Int32Array(n).fill(-1),
    items: { start: Int32Array.from(start), kind: Uint8Array.from(ik), xy: Float64Array.from(xy), cmd: new Int32Array(ik.length) } };
  let rules: ReturnType<typeof buildRules> | undefined;
  const paintOuts = { n: covers.length, box: Float64Array.from(covers.flat()), seq: Int32Array.from(covers, (_, i) => n + i), op: new Int32Array(covers.length), cover: new Uint8Array(covers.length).fill(1) };
  const g = { n: glyphs.length, c: glyphs.map(([c]) => c), box: Float64Array.from(glyphs.flatMap(([, b]) => b)), size: Float32Array.from(glyphs, () => 10),
    dir: new Uint8Array(glyphs.length), y: Float64Array.from(glyphs, ([, b]) => b[3]) };
  const pg = { index: 0, w: 600, h: 800, drawings, paintOuts, glyphs: g, rules: () => (rules ??= buildRules(pg as never)) };
  return pg as never;
}
const all = () => true, region: Box = [0, 0, 600, 800];
/** a word in each cell of a grid's rows and columns */
const fill = (xs: number[], ys: number[]): Box[] => ys.slice(1).flatMap((_y, r) => xs.slice(1).map((_x, c) => [xs[c]! + 2, ys[r]! + 2, xs[c]! + 8, ys[r]! + 8] as Box));

test("tables: one rule no upright meets is no table: a fraction's bar over its denominator's moduli", () => {
  const lines: Line[] = [{ h: [100, 140, 409.1] }, ...[101, 117, 119, 139].map((x) => ({ v: [x, 410.6, 428.2] as [number, number, number] }))];
  assert.equal(grids(page(lines), region, all, all, [[103, 396, 115, 407], [121, 396, 137, 407], [103, 414, 115, 425], [121, 414, 137, 425]], false).length, 0);
});

test("tables: a ruled grid, a cell spanning where its side is not drawn", () => {
  const xs = [50, 150, 250, 350], ys = [100, 130, 160];
  const lines: Line[] = [...ys.map((y) => ({ h: [50, 350, y] as [number, number, number] })), { v: [50, 100, 160] }, { v: [350, 100, 160] }, { v: [150, 100, 160] }, { v: [250, 130, 160] }];
  const [g] = grids(page(lines), region, all, all, fill(xs, ys), false);
  assert.deepEqual(g!.xs, xs);
  assert.deepEqual(g!.ys, ys);
  assert.deepEqual(g!.cells.map((c) => [c.r, c.c, c.rs, c.cs]), [[0, 0, 1, 1], [0, 1, 1, 2], [1, 0, 1, 1], [1, 1, 1, 1], [1, 2, 1, 1]]);
  assert.deepEqual(g!.rules.v, [[0, 0, 2], [1, 0, 2], [2, 1, 2], [3, 0, 2]]);
});

test("tables: a level rule from an upright to a free end inside its cell is no cell side: a fraction's bar against the cell's side (old AH Physics 2011 MS Q8)", () => {
  const xs = [50, 150, 350], ys = [100, 200];
  const lines: Line[] = [...ys.map((y) => ({ h: [50, 350, y] as [number, number, number] })), ...xs.map((x) => ({ v: [x, 100, 200] as [number, number, number] })), { h: [166, 349.4, 150] }];
  const words: Box[] = [...fill(xs, ys), [170, 140, 200, 148], [200, 152, 230, 160]];
  const [g] = grids(page(lines, [], [["=", [156, 146, 162, 154]]]), region, all, all, words, false);
  assert.deepEqual(g!.ys, ys);
  assert.deepEqual(g!.rules.h, [[0, 0, 2], [1, 0, 2]]);
  const [row] = grids(page(lines), region, all, all, words, false);   // (no sign on its level beside its free end: a row's rule)
  assert.deepEqual(row!.ys, [100, 150, 200]);
});

test("tables: a white cover painted over a table's uprights cuts them: drawn where they show, the cells under it one (old AH Chemistry 2014 MS Q10)", () => {
  const xs = [50, 150, 250, 350], ys = [100, 300];
  const lines: Line[] = [...ys.map((y) => ({ h: [50, 350, y] as [number, number, number] })), ...xs.map((x) => ({ v: [x, 100, 300] as [number, number, number] }))];
  const [g] = grids(page(lines, [[120, 150, 280, 250]]), region, all, all, fill(xs, ys), false);
  assert.deepEqual(g!.ys, [100, 150, 250, 300]);
  assert.deepEqual(g!.rules.v, [[0, 0, 3], [1, 0, 1], [1, 2, 3], [2, 0, 1], [2, 2, 3], [3, 0, 3]]);
  assert.ok(g!.cells.some((c) => c.r === 1 && c.c === 0 && c.cs === 3), JSON.stringify(g!.cells));
});

test("tables: a cover hides a rule only across its ink: a stroke past the cover's edge still prints (old Higher Biology 2008 Q20)", () => {
  const xs = [50, 150, 250], ys = [100, 140, 180];
  const lines: Line[] = [...ys.map((y) => ({ h: [50, 250, y] as [number, number, number] })), ...xs.map((x) => ({ v: [x, 100, 180] as [number, number, number] }))];
  const kept = grids(page(lines, [[40, 95, 149.93, 140]]), region, all, all, fill(xs, ys), false)[0]!;
  assert.ok(kept.rules.v.some(([e, a]) => e === 1 && a === 0), JSON.stringify(kept.rules.v));
  const cut = grids(page(lines, [[40, 95, 150.3, 140]]), region, all, all, fill(xs, ys), false)[0]!;
  assert.ok(!cut.rules.v.some(([e, a]) => e === 1 && a === 0), JSON.stringify(cut.rules.v));
});

test("tables: what a cover leaves of an upright, too short to make a row, is kept to draw (old AH Chemistry 2014 MS Q10's stubs)", () => {
  const xs = [50, 150, 250, 350], ys = [100, 400];
  const lines: Line[] = [...ys.map((y) => ({ h: [50, 350, y] as [number, number, number] })), ...xs.map((x) => ({ v: [x, 100, 400] as [number, number, number] }))];
  const [g] = grids(page(lines, [[120, 116, 280, 250]]), region, all, all, [...fill(xs, ys), ...fill(xs, [260, 300])], false);
  assert.deepEqual(g!.ys, [100, 250, 400]);
  assert.deepEqual(g!.stubs?.map((t) => t.box), [[150, 100, 150, 116], [250, 100, 250, 116]]);
  assert.equal(g!.rules.v.filter(([e]) => e === 1 || e === 2).length, 2);
});

test("tables: graph paper with few words is a graph's grid, no table", () => {
  const lines: Line[] = [];
  for (let k = 0; k <= 20; k++) lines.push({ h: [100, 300, 100 + 10 * k] }, { v: [100 + 10 * k, 100, 300] });
  assert.equal(grids(page(lines), region, all, all, [[102, 102, 108, 108]], false).length, 0);
});

test("tables: a dimension line between extension lines, arrowheads at its ends, is no table", () => {
  const lines: Line[] = [{ v: [100, 90, 130] }, { v: [200, 90, 130] }, { h: [100, 106, 110] }, { h: [106, 194, 110] }, { h: [194, 200, 110] },
    { head: [[100, 110], [106, 108], [106, 112]] }, { head: [[200, 110], [194, 108], [194, 112]] }];
  assert.equal(grids(page(lines), region, all, all, [[140, 100, 150, 108], [120, 112, 130, 120]], false).length, 0);
});

test("tables: a scheme row's uprights, its borders the rows' round it, are one table, its edges their borders", () => {
  const xs = [50, 100, 300], lines: Line[] = xs.map((x) => ({ v: [x, 98, 230] as [number, number, number] }));   // (ending just
  const rect: Box = [0, 102, 600, 200], words = fill(xs, [102, 200]);                                              //  inside its top, past its foot)
  const [g] = grids(page(lines), rect, all, all, words, true);
  assert.deepEqual([g?.xs, g?.ys], [xs, [98, 200]]);
  assert.deepEqual(g!.rules.h, []);                               // (its edges draw nothing)
  assert.equal(grids(page(lines), rect, all, all, words, false).length, 0);   // (a paper's uprights are not joined so)
});

test("tables: a scheme's frame split from a grid drawn inside one of its cells, set on its border", () => {
  const lines: Line[] = [{ h: [50, 500, 100] }, { h: [50, 500, 300] }, { v: [50, 100, 300] }, { v: [200, 100, 300] }, { v: [500, 100, 300] },
    { v: [250, 100, 180] }, { v: [350, 100, 180] }, { h: [250, 350, 140] }, { h: [250, 350, 180] }];   // (a small table hung from the top border)
  const words: Box[] = [[60, 110, 70, 120], [420, 250, 430, 260], [260, 110, 270, 120], [260, 150, 270, 160]];
  const gs = grids(page(lines), region, all, all, words, true).map((g) => [g.xs, g.ys, g.frame]);
  assert.deepEqual(gs.sort((a, b) => (a[1] as number[])[1]! - (b[1] as number[])[1]!), [[[250, 350], [100, 140, 180], false], [[50, 200, 500], [100, 300], true]]);
});

test("tables: a scheme's frame takes a column's rules each reaching a border, never a modulus bar in line with one in a row the column spans", () => {
  const lines: Line[] = [{ h: [50, 500, 100] }, { h: [50, 500, 200] }, { h: [50, 500, 300] }, { v: [50, 100, 300] }, { v: [500, 100, 300] },
    { v: [200, 100, 200] }, { v: [200, 240, 262] }];   // (the column ruled in the top row only, a bar under it in the row below)
  const words: Box[] = [[60, 110, 70, 120], [210, 110, 220, 120], [60, 245, 70, 255], [205, 245, 215, 255]];
  const frame = grids(page(lines), region, all, all, words, true).frame ?? [];
  assert.ok(frame.includes(5));
  assert.ok(!frame.includes(6));
});

test("tables: a joint too short for a rule, between a scheme's uprights, is the scheme's, never a figure's (Higher Fashion and Textile Technology 2022 MS)", () => {
  const lines: Line[] = [{ h: [50, 500, 100] }, { h: [50, 500, 200] }, { h: [50, 500, 300] }, { v: [50, 100, 200] }, { v: [500, 100, 200] },
    { v: [50, 200, 201.9] }, { v: [500, 200, 201.9] }, { v: [50, 201.9, 300] }, { v: [500, 201.9, 300] }];
  const words: Box[] = [[60, 110, 70, 120], [60, 210, 70, 220]];
  assert.deepEqual(grids(page(lines), region, all, all, words, true).frame?.filter((d) => d === 5 || d === 6), [5, 6]);
});

test("tables: a 2 pt border round one cell of a thin grid keeps its width, the rest the table's stroke", () => {
  const xs = [50, 150, 250], ys = [100, 130, 160];
  const lines: Line[] = [...ys.map((y) => ({ h: [50, 250, y] as [number, number, number] })), ...xs.map((x) => ({ v: [x, 100, 160] as [number, number, number] })),
    { h: [150, 250, 130], w: 2 }, { h: [150, 250, 160], w: 2 }, { v: [150, 130, 160], w: 2 }, { v: [250, 130, 160], w: 2 }];   // (drawn over the thin)
  const [g] = grids(page(lines), region, all, all, fill(xs, ys), false);
  assert.equal(g!.stroke, 0.48);
  assert.deepEqual(g!.rules.h, [[0, 0, 2], [1, 0, 1], [1, 1, 2, 2], [2, 0, 1], [2, 1, 2, 2]]);
  assert.deepEqual(g!.rules.v, [[0, 0, 2], [1, 0, 1], [1, 1, 2, 2], [2, 0, 1], [2, 1, 2, 2]]);
});

test("tables: a thick border drawn as a box, thin uprights to its edges and squares at its corners, makes no row of its own", () => {
  const xs = [50, 150, 250], ys = [100, 130, 160], t = 2.16;
  const lines: Line[] = [{ h: [50, 250, 100] }, { h: [50, 150, 130] }, { h: [150, 250, 130], w: t }, { h: [50, 250, 160] },
    ...xs.map((x) => ({ v: [x, 100, x === 50 ? 160 : 130 - t / 2] as [number, number, number] })),
    { v: [150, 130 + t / 2, 160] }, { v: [250, 130 + t / 2, 160] }, { v: [150, 130 - t / 2, 130 + t / 2], w: t }, { v: [250, 130 - t / 2, 130 + t / 2], w: t }];
  const [g] = grids(page(lines), region, all, all, fill(xs, ys), false);
  assert.deepEqual(g!.ys, ys);
  assert.deepEqual(g!.rules.h, [[0, 0, 2], [1, 0, 1], [1, 1, 2, t], [2, 0, 2]]);
});

test("tables: a column drawn row by row, its pieces drifting across a 1.6 pt bin's edge (101.59, 101.61), is one column", () => {
  const ys = [100, 130, 160];
  const lines: Line[] = [...ys.map((y) => ({ h: [50, 250, y] as [number, number, number] })), { v: [50, 100, 160] }, { v: [250, 100, 160] },
    { v: [101.59, 100, 130] }, { v: [101.61, 130, 160] }];
  const [g] = grids(page(lines), region, all, all, fill([50, 101.6, 250], ys), false);
  assert.equal(g!.xs.length, 3);
  assert.deepEqual(g!.cells.map((c) => [c.r, c.c, c.rs, c.cs]), [[0, 0, 1, 1], [0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 1]]);
});
test("tables: a heading row's column rule, drawn row by row and a sixth as tall as the rows under it, parts its cells", () => {
  const xs = [158, 306, 453], ys = [112, 125, 201, 214, 291];   // (old Higher Biology 2007 MS Q5's "Box 1 | Box 2" over its boxes)
  const lines: Line[] = [...ys.map((y) => ({ h: [158, 453, y] as [number, number, number] })),
    ...xs.flatMap((x) => ys.slice(1).map((y, r) => ({ v: [x, ys[r]! + 0.25, y - 0.25] as [number, number, number] })))];
  const [g] = grids(page(lines), region, all, all, fill(xs, ys), false);
  assert.deepEqual(g!.cells.map((c) => [c.r, c.c, c.rs, c.cs]), ys.slice(1).flatMap((_y, r) => [[r, 0, 1, 1], [r, 1, 1, 1]]));
  assert.deepEqual(g!.rules.v, [[0, 0, 4], [1, 0, 4], [2, 0, 4]]);
});

test("tables: two columns' rules 1.3 pt apart, each in its own rows, each drawn in its own rows only (Mechanics 2018 scheme Q12 (a) and its alternative)", () => {
  const pg = page([{ h: [100, 400, 100] }, { h: [100, 400, 200] }, { h: [100, 400, 300] }, { v: [100, 100, 300] }, { v: [400, 100, 300] },
    { v: [250, 100, 200] }, { v: [248.7, 200, 300] }]);
  const [g] = grids(pg, region, all, all, fill([100, 250, 400], [100, 200, 300]), false);
  assert.deepEqual(g!.xs, [100, 248.7, 250, 400]);
  assert.deepEqual(g!.rules.v, [[0, 0, 2], [1, 1, 2], [2, 0, 1], [3, 0, 2]]);
});

test("tables: a scheme page's column rule printed beside a row's first lines only parts them; what a cover leaves of one is the table's stubs (AH Physics 2020 MS Q15 (b), old AH Chemistry 2014 MS Q10 (c))", () => {
  const xs = [50, 150, 250, 350], ys = [100, 200, 400];
  const lines = (to: number): Line[] => [...ys.map((y) => ({ h: [50, 350, y] as [number, number, number] })), { v: [50, 100, 400] }, { v: [350, 100, 400] },
    ...[150, 250].flatMap((x) => [{ v: [x, 100, 200] as [number, number, number] }, { v: [x, 200, to] as [number, number, number] }])];
  const words = [...fill(xs, [100, 200]), ...fill(xs, [260, 300])];
  const [short] = grids(page(lines(216)), region, all, all, words, true);
  assert.deepEqual(short!.ys, [100, 200, 216, 400]);
  assert.ok(!short!.stubs, JSON.stringify(short!.stubs));
  const [covered] = grids(page(lines(400), [[120, 216, 280, 400]]), region, all, all, words, true);
  assert.deepEqual(covered!.ys, [100, 200, 400]);
  assert.deepEqual(covered!.stubs?.map((t) => t.box), [[150, 200, 150, 216], [250, 200, 250, 216]]);
});
