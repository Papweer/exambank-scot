import { test } from "node:test";
import assert from "node:assert/strict";
import { Cap, DrawKind, Item, lineCap, pageDrawings, type Drawings } from "../../pdf/paths.ts";
import { Cmd, Op, type RawDoc } from "../../pdf/trace.ts";
import { page } from "./rawpage.ts";

const M = Cmd.MOVE, L = Cmd.LINE, Z = Cmd.CLOSE;
const box = (x0: number, y0: number, x1: number, y1: number): [number, ...number[]][] => [[M, x0, y0], [L, x1, y0], [L, x1, y1], [L, x0, y1], [Z]];
const kinds = (raw: RawDoc) => { const { drawings: d } = pageDrawings(raw, 0); return [...d.items.kind]; };

test("three lines closed on their start are a rectangle; four of a stroke, a quad", () => {
  assert.deepEqual(kinds(page([{ kind: Op.FILL_PATH, cmds: box(10, 10, 50, 30) }])), [Item.RE]);
  const quad: [number, ...number[]][] = [[M, 10, 10], [L, 50, 12], [L, 48, 40], [L, 12, 38], [L, 10, 10]];
  assert.deepEqual(kinds(page([{ kind: Op.STROKE_PATH, cmds: quad }])), [Item.QU]);
  assert.deepEqual(kinds(page([{ kind: Op.FILL_PATH, cmds: quad }])), [Item.L, Item.L, Item.L, Item.L]);   // (fills: no quads)
  const { drawings: d } = pageDrawings(page([{ kind: Op.FILL_PATH, cmds: box(50, 10, 10, 30) }]), 0);
  assert.deepEqual([...d.items.xy.slice(0, 4)], [10, 10, 50, 30]);                // (normalised, as get_drawings hands it on)
});

test("a stroke after a fill with the same items is one drawing; a white fill alone is a paint-out", () => {
  const raw = page([{ kind: Op.FILL_PATH, cmds: box(10, 10, 50, 30), colour: 0xFF0000 },
    { kind: Op.STROKE_PATH, cmds: box(10, 10, 50, 30), colour: 0x0000FF, width: 2 },
    { kind: Op.FILL_PATH, cmds: box(100, 100, 200, 200), colour: 0xFFFFFF }]);
  const { drawings: d, paintOuts } = pageDrawings(raw, 0);
  assert.equal(d.n, 1);
  assert.deepEqual([d.fill[0], d.stroke[0], d.width[0], d.op[0], d.op2[0], d.seq[0]], [0xFF0000, 0x0000FF, 2, 0, 1, 0]);
  assert.deepEqual([...paintOuts.box], [100, 100, 200, 200]);
});

test("a rule is thin: straight lines that are not are a shape, filled or stroked (N5 CS 2014 Q15's panel, N5 Physics 2014 Q4's circuit)", () => {
  const panel: [number, ...number[]][] = [[M, 65.9, 180], [L, 495.4, 180], [L, 495.4, 659.8], [L, 65.9, 659.8], [L, 65.9, 180]];
  assert.deepEqual([...pageDrawings(page([{ kind: Op.FILL_PATH, cmds: panel }]), 0).drawings.kind], [DrawKind.SHAPE]);   // (no upright)
  const wires: [number, ...number[]][] = [[M, 195, 151.5], [L, 244.7, 151.5], [L, 244.7, 232.2], [L, 120.7, 232.2], [L, 120.7, 151.5], [L, 170.9, 151.5]];
  assert.deepEqual([...pageDrawings(page([{ kind: Op.STROKE_PATH, cmds: wires }]), 0).drawings.kind], [DrawKind.SHAPE]);  // (no table)
  assert.deepEqual([...pageDrawings(page([{ kind: Op.STROKE_PATH, cmds: [[M, 10, 50], [L, 300, 50]] }]), 0).drawings.kind], [DrawKind.H]);
});

test("subpaths more than 10 pt apart are drawings of their own, unless there are over 400", () => {
  const two = [...box(10, 10, 20, 20), ...box(32, 10, 42, 20)];
  assert.equal(pageDrawings(page([{ kind: Op.FILL_PATH, cmds: two }]), 0).drawings.n, 2);
  const near = [...box(10, 10, 20, 20), ...box(25, 10, 35, 20)];
  assert.equal(pageDrawings(page([{ kind: Op.FILL_PATH, cmds: near }]), 0).drawings.n, 1);
  const many = Array.from({ length: 401 }, (_, i) => box(30 * i, 0, 30 * i + 5, 5)).flat();
  assert.equal(pageDrawings(page([{ kind: Op.FILL_PATH, cmds: many }]), 0).drawings.n, 1);
});

test("a window of no width shows a stroke lying along it, not one crossing it; kinds", () => {
  const along = page([{ kind: Op.STROKE_PATH, cmds: [[M, 100, 10], [L, 100, 90]], window: 1 }], [[100, 0, 100, 100]]);
  const { drawings: d } = pageDrawings(along, 0);
  assert.equal(d.n, 1);
  assert.equal(d.kind[0], DrawKind.V);
  const across = page([{ kind: Op.STROKE_PATH, cmds: [[M, 50, 50], [L, 150, 50]], window: 1 }], [[100, 0, 100, 40]]);
  assert.equal(pageDrawings(across, 0).drawings.n, 0);
  const shape = page([{ kind: Op.STROKE_PATH, cmds: [[M, 0, 0], [L, 30, 40]] }]);
  assert.equal(pageDrawings(shape, 0).drawings.kind[0], DrawKind.SHAPE);
});

test("a fill that stops within 0.5 pt of its window is cut to that margin, not kept whole (N5 Biology 2024 Q8's stripes)", () => {
  const stripe = page([{ kind: Op.FILL_PATH, cmds: [[M, 100, -90], [L, 300, 120], [L, 100, 120], [Z]], window: 1 }], [[200, 120.3, 220, 140]]);
  const { drawings: d } = pageDrawings(stripe, 0);
  assert.equal(d.n, 1);
  assert.deepEqual([...d.box.slice(0, 4)], [199.5, 119.8, 220.5, 120]);
});

test("a line's ends: a thick one's as printed (a fill's band butt, a stroke's own cap), a thin one's square (the site's)", () => {
  const ds = { cap: Uint8Array.of(Cap.BUTT, Cap.ROUND, Cap.SQUARE) } as unknown as Drawings;
  assert.deepEqual([lineCap(ds, 0, 12.78), lineCap(ds, 1, 2), lineCap(ds, 2, 4), lineCap(ds, 0, 0.48)], ["butt", "round", undefined, undefined]);
});
