import { test } from "node:test";
import assert from "node:assert/strict";
import { columnEdge } from "../../structure/region.ts";
import { page, word, width } from "../text/glyphs.ts";

const end = (text: string, x: number) => x + [...text].reduce((a, c) => a + width(c, 11), 0);

test("a two-column page's column ends where two of its lines do, whatever a short line or the other column does", () => {
  const left = "the same words across the whole column here", right = "the same words across the whole column too";
  const pg = page([100, 112].flatMap((y) => [...word(left, 60, { y }), ...word(right, 320, { y })]).concat(word("short", 60, { y: 136 }), word("a longer line of its own than the rest", 320, { y: 136 })));
  assert.ok(Math.abs(columnEdge(pg, [24, 0, 295, 800]) - end(left, 60)) < 0.01);
  assert.ok(Math.abs(columnEdge(pg, [301, 0, 577, 800]) - end(right, 320)) < 0.01);
});

test("labels level near a column's start are no edge: it has its region's (old Higher Biology 2015 Q22's page)", () => {
  const pg = page(["A", "B", "C", "D"].flatMap((t, i) => word(t, 40, { y: 100 + 12 * i })));
  assert.equal(columnEdge(pg, [24, 0, 295, 800]), 295);
});
