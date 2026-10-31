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

test("grid: before every column, the first column's move (old Higher Physics 2007 Q11's options 1.5 pt left of the stem's text), but at the number's edge none", () => {
  const num = slot("num", 0, 0), stem = text(14.63, 0), options = text(13.12, 40), fig = text(3.9, 80), atEdge = text(0.6, 120);
  gridMove([frame([num, stem, options, fig, atEdge])], { mcq: 21.37 }, true);
  assert.deepEqual([stem.x, options.x, fig.x, atEdge.x], [21.37, 19.86, 10.64, 0.6]);
});

test("grid: a figure or table moves to the frame's right edge at most (past it, it would be cut); a text re-breaks", () => {
  const num = slot("num", 0, 0), stem = text(19.8, 0), wide: ObjIR = { t: "table", id: 0, printed, x: 30, y: 20, w: 448, h: 50, cols: [448], rows: [50], cells: [], rules: { h: [], v: [] }, stroke: 0.5 };
  gridMove([frame([num, stem, wide])], { mcq: 27.6 }, true);
  assert.deepEqual([stem.x, wide.x], [27.6, 32]);   // (the frame 480 wide)
});

test("grid: figures side by side move alike, the one at the frame's edge holding the others (old Higher Human Biology 2010 Q30's pyramid halves)", () => {
  const img = (x: number, w: number): ObjIR => ({ t: "img", id: 0, printed, x, y: 20, w, h: 200, src: "f.svg" });
  const num = slot("num", 0, 0), stem = text(19.8, 0), left = img(300, 80), right = img(400, 79), below: ObjIR = { ...img(30, 100), y: 300 };
  const { moved } = gridMove([frame([num, stem, left, right, below])], { mcq: 27.8 }, true);
  assert.deepEqual([left.x, right.x, below.x], [301, 401, 38]);   // (the right half to the edge, 1 of 8: the left half with it, the
  assert.equal(moved.get(left), 1);                               //  gap between them as printed; a figure below its full move)
});

test("grid: a heading's title stays beside its number and is no column, its body under it with the number (old Higher Geography's \"Question 3:  Population Geography\")", () => {
  const num: SlotIR = { ...slot("num", 0, 0), fill: { s: "Question 3:", b: 1 } }, title = text(71.5, 0.5), body = text(0, 28);
  const a = slot("label", 0, 70, "a"), aText = text(18, 70);
  const frames = [frame([num, title, body]), frame([a, aText])];
  assert.deepEqual(starts(frames, false), { part: [18] });
  gridMove(frames, { num: 56.89, part: 51.03 }, false);
  assert.deepEqual([num.x, title.x, body.x, a.x, aText.x], [0, 71.5, 0, 33.03, 51.03]);   // (the body under the heading at the
                                                                                          //  number's edge, in no column: stays)
});

test("grid: what stands inside a figure moves as the figure does, held at the frame's edge (old Higher Geography's framed newspaper extract)", () => {
  const num = slot("num", 0, 0), stem = text(14.63, 0), boxed: ObjIR = { t: "img", id: 0, printed, x: 20, y: 30, w: 450, h: 60, src: "f.svg" };
  const quote = { ...text(26, 36), w: 430 };
  gridMove([frame([num, stem, boxed, quote])], { mcq: 30 }, true);
  assert.deepEqual([stem.x, boxed.x, quote.x], [30, 30, 36]);   // (the frame held at the edge, moved 10 of 15.37: the quote with it,
                                                                 //  6 pt inside it as printed, not 15.37 through its side)
});

test("grid: a label moves with its level, though a figure's box takes it in (old Higher Geography 2011 P2 Q5 (a))", () => {
  const a = slot("label", 21.41, 0, "a"), aText = text(51.03, 112), boxed: ObjIR = { t: "img", id: 0, printed, x: 22.1, y: 0, w: 466.38, h: 91.51, src: "f.svg" };
  const b = slot("label", 21.41, 0, "b"), bText = text(51.03, 0);
  gridMove([frame([a, boxed, aText]), frame([b, bText])], { part: 52.3 }, false);
  assert.deepEqual([a.x, boxed.x, aText.x, b.x], [22.68, 22.1, 52.3, 22.68]);   // (the figure held at the edge: 0)
});

test("grid: a text a tall formula lifts over the number's line is still beside it, the line's start (old AH Mathematics 2013 P1 Q8)", () => {
  const num = { ...slot("num", 0, 0), h: 12 }, lifted = { ...text(21.1, -4.3), h: 21 }, tail = text(207.9, 0);
  assert.deepEqual(starts([frame([num, lifted, tail])], false), { num: [21.1] });
});
