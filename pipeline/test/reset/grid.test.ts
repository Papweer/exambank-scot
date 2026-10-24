import { test } from "node:test";
import assert from "node:assert/strict";
import { gridMove, levelOf, starts } from "../../reset/grid.ts";
import type { FrameIR, ObjIR, SlotIR, TextIR } from "../../assemble/ir.ts";

const printed = { region: 0, page: 0, box: [0, 0, 0, 0] as [number, number, number, number] };
const slot = (k: SlotIR["k"], x: number, y: number, part: string | null = null): SlotIR => ({ t: "slot", id: 0, printed, x, y, w: 10, h: 10, k, part, fill: {} });
const text = (x: number, y: number): TextIR => ({ t: "text", id: 0, printed, x, y, w: 100, h: 10, paras: [] });
const frame = (objects: ObjIR[]): FrameIR => ({ side: "paper", key: "k", regions: [], w: 480, h: 100, objects });

test("grid: a label's level by its part's depth; the number's a multiple-choice stem's level where one", () => {
  assert.equal(levelOf(slot("num", 0, 0), false), "num");
  assert.equal(levelOf(slot("num", 0, 0), true), "mcq");
  assert.deepEqual(["a", "a.i", "a.i.A"].map((p) => levelOf(slot("label", 0, 0, p), false)), ["part", "sub", "subsub"]);
  assert.equal(levelOf(slot("marks", 450, 0, "a"), false), null);
});

test("grid: each level's text column moves onto the grid, labels with it, the rest by the column it starts in", () => {
  const stem = text(19.8, 0), a = slot("label", 25.9, 30, "a"), aText = text(48.6, 30), ai = slot("label", 51.9, 60, "a.i"), aiText = text(76.9, 60);
  const under = text(80, 75), marks = slot("marks", 450, 60, "a.i"), num = slot("num", 0, 0);
  const frames = [frame([num, stem]), frame([a, aText]), frame([ai, aiText, under, marks])];
  assert.deepEqual(starts(frames, false), { num: [19.8], part: [48.6], sub: [76.9] });
  const { shift, moved } = gridMove(frames, { num: 25.9, part: 48.6, sub: 77.8 }, false);
  assert.deepEqual(shift, { num: 6.1, part: 0, sub: 0.9 });
  assert.equal(moved.get(under), 0.9);
  assert.deepEqual([num.x, stem.x, a.x, aText.x, ai.x, aiText.x, under.x, marks.x], [0, 25.9, 25.9, 48.6, 52.8, 77.8, 80.9, 450]);
});

test("grid: a question in a second column measures from its own number", () => {
  const num = slot("num", 252.8, 0), stem = text(269.4, 0), option = text(272.3, 30);
  gridMove([frame([num, stem, option])], { mcq: 24.8 }, true);
  assert.deepEqual([num.x, stem.x, option.x], [252.8, 277.6, 280.5]);
});

test("grid: a figure or table moves to the frame's right edge at most (past it, it would be cut); a text re-breaks", () => {
  const num = slot("num", 0, 0), stem = text(19.8, 0), wide: ObjIR = { t: "table", id: 0, printed, x: 30, y: 20, w: 448, h: 50, cols: [448], rows: [50], cells: [], rules: { h: [], v: [] }, stroke: 0.5 };
  gridMove([frame([num, stem, wide])], { mcq: 27.6 }, true);
  assert.deepEqual([stem.x, wide.x], [27.6, 32]);   // (the frame 480 wide)
});
