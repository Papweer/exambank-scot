import { test } from "node:test";
import assert from "node:assert/strict";
import type { Box } from "../../core/geom.ts";
import { clusters, figures, prose, type FigItem, type FigText } from "../../structure/figures.ts";

const item = (id: number, box: Box): FigItem => ({ kind: "drawing", id, box });
const text = (id: number, box: Box, words: string, lines = 1): FigText => ({ id, box, lines, width: box[2] - box[0], x: box[0], words: words.split(" "), rot: false });

test("figures: items within 8 pt cluster, further apart they do not; boxes merged until none meet", () => {
  const cs = clusters([[0, 0, 10, 10], [17, 0, 20, 10], [28, 0, 40, 10], [100, 0, 110, 10]]);   // (gaps 7, 8, 60)
  assert.deepEqual(cs.map(([, m]) => m), [[0, 1, 2], [3]]);
  assert.deepEqual(clusters([[0, 0, 100, 2], [0, 6, 2, 50], [50, 52, 60, 60]]).map(([, m]) => m.length), [3]);   // (an L, then what its box reaches)
});

test("figures: a label touching the figure, one chained to it, never a sentence nor one far from the drawing", () => {
  const items = [item(0, [100, 100, 200, 200])];
  const texts = [text(1, [205, 120, 230, 130], "Pivot"), text(2, [240, 135, 270, 145], "axle"), text(3, [205, 160, 400, 170], "The arm turns about the pivot."),
    text(4, [330, 180, 350, 190], "Base")];
  const [f] = figures(items, texts, new Set());
  assert.deepEqual(f!.labels.sort(), [1, 2]);
  assert.ok(prose(["The", "arm", "turns", "about."]) && !prose(["battery", "of", "e.m.f."]));
});

test("figures: a figure in a cell takes labels from its cell only", () => {
  const items = [item(0, [100, 100, 150, 150])];
  const texts = [text(1, [155, 110, 170, 120], "A"), text(2, [180, 110, 200, 120], "(1 mark)")];
  const [f] = figures(items, texts, new Set(), (_box, t) => t.box[0] < 175);
  assert.deepEqual(f!.labels, [1]);
});
