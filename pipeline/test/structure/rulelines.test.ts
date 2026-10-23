import { test } from "node:test";
import assert from "node:assert/strict";
import type { Box } from "../../core/geom.ts";
import { DrawKind, Item, type Drawings } from "../../pdf/paths.ts";
import type { PageModel } from "../../pdf/page.ts";
import { buildRules } from "../../structure/rulelines.ts";

/** drawings of straight strokes: each a box (H when wider than tall) with its strokes as l items ([x0, y0, x1, y1]),
 *  one along its box when none is given */
function page(specs: { box: Box; strokes?: Box[] }[], w = 595): PageModel {
  const n = specs.length, kinds: number[] = [], xy: number[] = [], start = [0], kind: number[] = [];
  for (const s of specs) {
    const [x0, y0, x1, y1] = s.box, h = x1 - x0 >= y1 - y0;
    kinds.push(h ? DrawKind.H : DrawKind.V);
    for (const [a, b, c, d] of s.strokes ?? [h ? [x0, (y0 + y1) / 2, x1, (y0 + y1) / 2] : [(x0 + x1) / 2, y0, (x0 + x1) / 2, y1]] as Box[]) {
      kind.push(Item.L); xy.push(a, b, c, d, 0, 0, 0, 0);
    }
    start.push(kind.length);
  }
  const drawings: Drawings = { n, kind: Uint8Array.from(kinds), box: Float64Array.from(specs.flatMap((s) => [...s.box])), fill: new Int32Array(n).fill(-1),
    stroke: new Int32Array(n), width: new Float32Array(n).fill(0.5), dash: new Uint8Array(n), cap: new Uint8Array(n), seq: Int32Array.from(specs, (_, i) => i),
    op: new Int32Array(n), op2: new Int32Array(n).fill(-1),
    items: { start: Int32Array.from(start), kind: Uint8Array.from(kind), xy: Float64Array.from(xy), cmd: new Int32Array(kind.length) } };
  return { doc: "test", index: 0, w, h: 842, drawings } as unknown as PageModel;
}
const hline = (x0: number, x1: number, y: number) => ({ box: [x0, y, x1, y] as Box });
const vline = (x: number, y0: number, y1: number) => ({ box: [x, y0, x, y1] as Box });

test("pieces end to end are one chain; a gap wider than JOIN parts them; a chain keeps its gaps", () => {
  const ends = Array.from({ length: 10 }, (_, k) => hline(50 + 12.7 * k, 50 + 12.7 * (k + 1), 100));
  const r = buildRules(page([...ends, hline(178.5, 220, 100.4), hline(230, 260, 100)]));
  assert.equal(r.chains.n, 2);
  assert.deepEqual([r.chains.from[0], r.chains.to[0], r.chains.from[1], r.chains.to[1]], [50, 220, 230, 260]);
  assert.ok(Math.abs(r.chains.drawn[0]! - 168.5) < 1e-9);
  const gaps = [...r.chains.gap.subarray(r.chains.start[0], r.chains.start[1])].map((g) => Math.round(g * 100) / 100);
  assert.deepEqual(gaps, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1.5]);
  assert.deepEqual([...r.chainOf.subarray(0, 11)], Array(11).fill(0));
  assert.deepEqual([...r.near(0, 101, 1)], [1, 0]);                  // (by at: 100, then 100.2)
  assert.deepEqual([...r.near(1, 101, 1)], []);
});

test("an H drawing's strokes apart are pieces of their own (two fraction bars in one path); touching, one", () => {
  const apart = page([{ box: [100, 200, 150, 200], strokes: [[100, 200, 120, 200], [130, 200, 150, 200]] }]);
  const r = buildRules(apart);
  assert.equal(r.pieces.n, 2);
  assert.deepEqual([...r.pieces.box], [100, 200, 120, 200, 130, 200, 150, 200]);
  assert.deepEqual([...r.first], [0, 2]);
  const touching = buildRules(page([{ box: [100, 200, 150, 200], strokes: [[100, 200, 120.4, 200], [120.8, 200, 150, 200]] }]));
  assert.equal(touching.pieces.n, 1);
});

test("a rule drawn in steps is one; pieces at one height or climbing a curve stay apart", () => {
  const steps = page([hline(100, 110, 200), hline(110.3, 125, 201), hline(125.2, 140, 200)]);
  assert.deepEqual(buildRules(steps).stepped([0, 1, 2], 2.0), [[0, 1, 2]]);
  assert.deepEqual(buildRules(steps).stepped([0, 1, 2], 20), [[0], [1], [2]]);   // (no piece a bar long)
  const flat = page([hline(100, 110, 200), hline(110.3, 125, 200.1)]);
  assert.deepEqual(buildRules(flat).stepped([0, 1], 2.0), [[0], [1]]);
  const curve = page([hline(100, 103, 200), hline(103.2, 106, 200.5), hline(106.2, 109, 201), hline(109.2, 112, 201.4)]);
  assert.deepEqual(buildRules(curve).stepped([0, 1, 2, 3], 2.0), [[0], [1], [2], [3]]);
});

test("graph paper drawn a square at a time is one chain per line", () => {
  const squares = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
    const x = 100 + 5 * i, y = 300 + 5 * j;
    squares.push(hline(x, x + 5, y), hline(x, x + 5, y + 5), vline(x, y, y + 5), vline(x + 5, y, y + 5));
  }
  const r = buildRules(page(squares));
  assert.equal(r.pieces.n, 400);
  assert.deepEqual([0, 1].map((a) => [...r.chains.axis].filter((x) => x === a).length), [11, 11]);
  assert.ok([...r.chains.drawn].every((d) => Math.abs(d - 50) < 1e-9));
});

test("row rules: an old scheme's rule drawn a column at a time, gaps at the joints; short or broken rules are not", () => {
  const row = [{ box: [50, 300, 200, 300.2] as Box }, { box: [202, 300, 400, 300.2] as Box }, { box: [402, 300.4, 545, 300.6] as Box }];
  const short = [hline(50, 150, 400)], broken = [hline(50, 150, 500), hline(300, 400, 500), hline(450, 545, 500)];
  const r = buildRules(page([...row, ...short, ...broken]));
  const rules = [...r.rowRules(0.4 * 595, 0.8)].map((i) => r.levels.at[i]);
  assert.deepEqual(rules, [(300 + 300.2) / 2]);
  assert.equal(r.levels.n, 3);
  assert.ok(Math.abs(r.levels.drawn[0]! - 491) < 1e-9);
});
