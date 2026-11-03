import { test } from "node:test";
import assert from "node:assert/strict";
import type { Box } from "../../core/geom.ts";
import { removals, startUnder, type NoticeLine } from "../../index/removed.ts";

const line = (y: number, text: string, x = 60): NoticeLine => ({ text, words: text.split(" ").map((t, i) => ({ text: t, box: [x + i * 40, y, x + i * 40 + 35, y + 11] as Box })) });
const question = (part: number, q: number, page: number, y: number, rect: [number, number, number, number] = [0, y, 595, 800]) => ({ part, q, page, box: [60, y, 70, y + 11] as Box, regions: [{ page, rect }] });

test("a picture's notice takes the question the line over it names, above that question's number (N5 Art and Design 2018 Q9)", () => {
  const got = removals([[], [line(100, "Image for Q9"), line(300, "This image has been removed due to copyright restrictions.")]], [question(1, 8, 0, 100), question(1, 9, 1, 500)]);
  assert.deepEqual([...got.left], ["1_9"]);
  assert.deepEqual(got.problems, []);
});

test("a picture's notice with no such line takes the question printing it, its wrapped lines one notice (Higher Photography 2025 Q4, N5 Media 2026 Q6)", () => {
  const pages = [[line(120, "This image has been removed for copyright"), line(132, "purposes but can be accessed by following")]];
  assert.deepEqual([...removals(pages, [question(1, 4, 0, 80, [0, 80, 595, 400]), question(1, 5, 0, 400)]).left], ["1_4"]);
});

test("a picture's notice reaching no question is a problem, not passed over", () => {
  const got = removals([[line(50, "This image has been removed due to copyright restrictions.")]], [question(1, 1, 0, 300)], "p");
  assert.deepEqual([[...got.left], got.problems], [[], ["p page 0: a picture's copyright notice takes no question"]]);
});

test("a whole question's notice marks its part, the part the next number is in, and takes nothing (N5 Business Management 2016, old Higher 2013)", () => {
  const got = removals([[line(200, "This question has been removed due to copyright restrictions.")]], [question(1, 2, 0, 400), question(2, 1, 1, 100)]);
  assert.deepEqual([[...got.left], [...got.parts]], [[], [1]]);
  const notes = ["Questions removed due to copyright issues", "The information and questions have been removed due to copyright restrictions."];
  for (const n of notes) assert.deepEqual([...removals([[line(200, n)]], [question(1, 2, 1, 100)]).parts], [1]);
});

test("a passage's or case study's notice takes nothing: its questions stand alone (old Higher Business Management 2013)", () => {
  for (const n of ["This passage has been removed due to copyright issues.", "Case study removed due to copyright issues"]) {
    const got = removals([[line(200, n)]], [question(1, 2, 0, 400)]);
    assert.deepEqual([[...got.left], [...got.parts], got.problems], [[], [], []]);
  }
});

test("words that only sound like a notice are none: \"removed for clarity\" on a drawing", () => {
  const got = removals([[line(120, "Some of the bonds have been removed for clarity")]], [question(1, 1, 0, 80)]);
  assert.deepEqual([[...got.left], [...got.parts], got.problems], [[], [], []]);
});

test("a section's removal notice takes its part, no copyright named (N5 Environmental Science 2021's cover)", () => {
  assert.deepEqual([...removals([[line(200, "SECTION 2 has been removed.")]], [question(1, 2, 1, 100)]).parts], [1]);
});

test("a question's notice belongs to no region: one it opens starts under it, one left empty goes (N5 Business Management 2016 Q2's case study)", () => {
  const { notices } = removals([[line(100, "This question has been removed due to copyright restrictions.")]], [question(1, 2, 1, 100)]);
  assert.equal(notices.length, 1);
  const regions = [{ page: 0, rect: [24, 70, 571, 812] as Box }, { page: 1, rect: [24, 70, 571, 812] as Box }];
  const got = startUnder(notices, regions, () => false, (r) => r.page === 0 && r.rect[1] > 100);   // (the notice's page blank under it)
  assert.deepEqual(got, [{ page: 1, rect: [24, 70, 571, 812] }]);
  assert.deepEqual(startUnder(notices, regions, () => true, () => false), regions);   // (words of its own above it: no notice opens it)
});
