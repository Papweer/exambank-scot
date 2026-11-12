import { test } from "node:test";
import assert from "node:assert/strict";
import type { Box } from "../../core/geom.ts";
import { clusters, figures, isRect, type FigItem, type FigText } from "../../structure/figures.ts";

const SIZE = 10;
const line = (id: number, x0: number, y0: number, x1: number, y1: number): FigItem =>
  ({ kind: "drawing", id, box: [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)], segs: [[x0, y0, x1, y1]], fill: -1, stroke: 0 });
const rect = (id: number, [x0, y0, x1, y1]: Box, fill = -1): FigItem =>
  ({ kind: "drawing", id, box: [x0, y0, x1, y1], segs: [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]], fill, stroke: fill >= 0 ? -1 : 0 });
const curve = (id: number, [x0, y0, x1, y1]: Box): FigItem =>   // (a slanted zigzag across the box: a drawing)
  ({ kind: "drawing", id, box: [x0, y0, x1, y1], segs: [[x0, y1, (x0 + x1) / 2, y0], [(x0 + x1) / 2, y0, x1, y1]], fill: -1, stroke: 0 });
const picture = (id: number, box: Box): FigItem => ({ kind: "picture", id, box });
const text = (id: number, box: Box, words = "x"): FigText => ({ id, box, lines: [box], words: words.split(" "), rot: false });
const labels = (items: FigItem[], texts: FigText[], starts: number[] = []) => figures(items, texts, { size: SIZE, starts }).flatMap((f) => f.labels).sort((a, b) => a - b);

test("figures: items within 8 pt cluster, further apart they do not; boxes merged until none meet", () => {
  const cs = clusters([[0, 0, 10, 10], [17, 0, 20, 10], [28, 0, 40, 10], [100, 0, 110, 10]]);   // (gaps 7, 8, 60)
  assert.deepEqual(cs.map(([, m]) => m), [[0, 1, 2], [3]]);
  assert.deepEqual(clusters([[0, 0, 100, 2], [0, 6, 2, 50], [50, 52, 60, 60]]).map(([, m]) => m.length), [3]);   // (an L, then what its box reaches)
});

test("figures: a rectangle is four sides along its box and nothing else (never a path of level and upright bonds)", () => {
  assert.ok(isRect(rect(0, [0, 0, 50, 20]).segs!));
  assert.ok(!isRect([[0, 0, 20, 0], [20, 0, 20, 10], [20, 10, 40, 10], [40, 10, 40, 0]]));   // (old Higher Chemistry 2014 Q12's backbone)
});

test("figures: a text its strokes reach within an em, and one touching it; never a block far off", () => {
  const items = [curve(0, [100, 100, 200, 200])];
  const texts = [text(1, [205, 120, 230, 130], "Pivot"), text(2, [205, 133, 240, 143], "axle"), text(3, [100, 300, 400, 310], "The arm turns about the pivot.")];
  assert.deepEqual(labels(items, texts), [1, 2]);
});

test("figures: a drawing takes the block whose nearest thing is its ink, within 3 em (an axis's title past its values), never the body's", () => {
  const graph = [line(0, 100, 100, 100, 200), line(1, 100, 200, 300, 200), curve(2, [100, 120, 300, 190])];
  const values = text(1, [180, 204, 190, 213], "10"), title = text(2, [170, 222, 230, 232], "Time (s)");   // (a gap of 0.9 em over it)
  const stem = text(3, [60, 60, 400, 85], "The graph shows how the rate changed");
  assert.deepEqual(labels(graph, [values, title, stem], [60]), [1, 2]);
  assert.deepEqual(labels(graph, [values, title, { ...stem, box: [60, 75, 400, 92] }], [60]), [1, 2]);   // (the stem at the column's start: the body's)
  const wide = text(4, [62, 140, 96, 150], "10000"), turned = { ...text(5, [40, 110, 51, 170], "MTOE"), rot: true };   // (a turned title past wide values:
  assert.deepEqual(labels(graph, [wide, turned]), [4, 5]);                                                               //  Higher Geography 2017 Q11, 49 pt off)
});

test("figures: the body's line is no figure's unless the ink shuts it in or points at it (a stroke's free end, the line past it)", () => {
  const strand = [line(0, 147, 144, 527, 144), line(1, 147, 144, 527, 144), line(2, 167, 123, 167, 142)];   // (revised Higher Biology 2013 Q19, drawn twice)
  assert.deepEqual(labels(strand, [text(1, [79, 133, 140, 144], "DNA strand")], [79]), [1]);
  const table = [line(0, 100, 130, 400, 130), line(1, 100, 130, 100, 200), line(2, 250, 130, 250, 200)];   // (its rules end on one another: old AH Biology 2009 Q4's stem over its table)
  assert.deepEqual(labels(table, [text(1, [79, 110, 540, 124], "Which line in the table below classifies correctly")], [79]), []);
});

test("figures: a figure's outline reaches nothing; a box round a passage takes none of it, a diagram in a box its labels", () => {
  const frame = rect(0, [50, 50, 450, 200]);
  assert.deepEqual(labels([frame], [text(1, [60, 55, 440, 190], "Peter Scott & Co., the Hawick-based textile manufacturer")]), []);
  assert.deepEqual(labels([frame, curve(1, [100, 80, 200, 150])], [text(2, [205, 100, 240, 110], "valve"), text(3, [300, 160, 440, 190], "Figure 1")]), [2]);
});

test("figures: a box round a text reaches no text (a band behind a heading, a boxed word); a box round nothing is a key's symbol", () => {
  const bands = [rect(0, [40, 100, 550, 115], 0xd9d9d9), rect(1, [44, 102, 546, 113], 0xd9d9d9)];   // (a cell's shading in its row's: Higher Mathematics' "Commonly Observed Responses:")
  assert.deepEqual(labels(bands, [text(1, [46, 102, 210, 113], "Commonly Observed Responses:"), text(2, [46, 118, 200, 128], "Candidate A")]), []);
  assert.deepEqual(labels([rect(0, [100, 100, 130, 114])], [text(1, [102, 101, 128, 113], "−2"), text(2, [100, 118, 200, 128], "next line")]), []);
  assert.deepEqual(labels([rect(0, [100, 100, 110, 110])], [text(1, [116, 100, 200, 110], "unaffected male")]), [1]);   // (AH Biology 2023 Q11's key)
});

test("figures: a table drawn as a figure reaches its cells' texts; a frame's columns, ruled one way only, none (old Higher Mathematics' notes)", () => {
  const table = [rect(0, [100, 100, 400, 200]), line(1, 250, 100, 250, 200), line(2, 100, 130, 400, 130)];   // (old Higher Biology 2007 Q11)
  assert.deepEqual(labels(table, [text(1, [120, 110, 230, 120], "Statement"), text(2, [260, 140, 390, 150], "Lactose present")]), [1, 2]);
  const columns = [rect(0, [100, 100, 400, 200]), line(1, 250, 100, 250, 200)];
  assert.deepEqual(labels(columns, [text(1, [110, 110, 240, 190], "alternative method shown in detail")]), []);
});

test("figures: a line alone joins the texts past its two ends (a bond), never one beside it (an answer line, a rule)", () => {
  assert.deepEqual(labels([line(0, 140, 105, 160, 105)], [text(1, [110, 100, 138, 110], "HOOC"), text(2, [162, 100, 185, 110], "CH2")]), [1, 2]);
  assert.deepEqual(labels([line(0, 136, 105, 141, 105)], [text(1, [102, 100, 135, 110], "HOOC"), text(2, [142, 100, 162, 110], "CH2")]), [1, 2]);   // (however short: revised Higher Chemistry 2015 Q14)
  assert.deepEqual(labels([line(0, 120, 110, 400, 110)], [text(1, [100, 100, 115, 110], "2")]), []);   // (old Higher Human Biology 2014 Q1)
  assert.deepEqual(labels([line(0, 100, 110, 400, 110)], [text(1, [100, 98, 300, 108], "the rule's paragraph")]), []);
});

test("figures: a dot among the text, and a picture beside a text, reach nothing; a picture reaches what lies on it", () => {
  assert.deepEqual(labels([rect(0, [200, 105, 200.5, 105.5], 0)], [text(1, [100, 100, 199, 110], "At •3 treat as")]), []);
  const photo = picture(0, [100, 100, 200, 200]);
  assert.deepEqual(labels([photo], [text(1, [205, 120, 300, 130], "However we also have a lot of"), text(2, [120, 150, 180, 160], "Oban")]), [2]);
});

test("figures: a figure in a cell takes labels from its cell only; a text two figures reach is the nearer's", () => {
  const items = [curve(0, [100, 100, 150, 150])];
  const texts = [text(1, [146, 128, 160, 138], "A"), text(2, [146, 141, 190, 151], "(1 mark)")];
  const [f] = figures(items, texts, { size: SIZE, starts: [], alike: (_box, t) => t.box[0] < 160 && t.id !== 2 });
  assert.deepEqual(f!.labels, [1]);
  const two = figures([curve(0, [100, 100, 150, 150]), curve(1, [200, 100, 250, 150])], [text(1, [160, 120, 170, 130], "B")], { size: SIZE, starts: [] });
  assert.deepEqual(two.map((g) => g.labels), [[1], []]);
});
