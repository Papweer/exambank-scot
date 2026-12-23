import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";
import { runs } from "../../structure/answers.ts";

test("ruled lines filling a sketch box's height beside it are its answer area (N5 D&M 2024 Q1 (c)(iv))", () => {
  const c = loadCourse("n5-design-and-manufacture"), pg = loadDoc(c, "modern_2024_paper", buildNames(c)).page(6);
  const all = Array.from({ length: pg.drawings.n }, (_, d) => d), glyphs = Array.from({ length: pg.glyphs.n }, (_, k) => k);
  const out = runs(pg, true, [24, 94.55, 534.17, 716.59], glyphs, all, new Set());
  const box = out.find((r) => r.k === "box")!;
  assert.equal(out.filter((r) => r.k === "lines").length, 0);
  assert.equal(box.d.size, 20);                       // (the box and its 19 lines, 14-21 pt left of it)
  assert.ok(box.top <= 166 && box.bottom >= 662.5, `${box.top} ${box.bottom}`);
});

test("a line short of the edge under the text it answers is an answer line for the structure, not the index's (N5 Biology 2024 Q7)", () => {
  const c = loadCourse("n5-biology"), pg = loadDoc(c, "modern_2024_paper", buildNames(c)).page(22);
  const all = Array.from({ length: pg.drawings.n }, (_, d) => d), glyphs = Array.from({ length: pg.glyphs.n }, (_, k) => k);
  const rect: [number, number, number, number] = [24, 450, 534.17, 779.7], ys = (short: boolean) => runs(pg, true, rect, glyphs, all, new Set(), false, short).flatMap((r) => r.ys.map(Math.round));
  assert.deepEqual(ys(false), [539, 566]);            // ((a)(ii)'s two lines to the edge)
  assert.deepEqual(ys(true), [490, 539, 566, 615, 683]);   // (and (a)(i)'s, (a)(iii)'s and (b)'s one-word lines)
});

test("an answer line stands alone: a drawing's line an upright meets along it is none (N5 Biology 2015 Q3's DNA strand, 2018 Q14's lines are)", () => {
  const c = loadCourse("n5-biology"), names = buildNames(c), lines = (src: string, p: number, rect: [number, number, number, number]) => {
    const pg = loadDoc(c, src, names).page(p), all = Array.from({ length: pg.drawings.n }, (_, d) => d), glyphs = Array.from({ length: pg.glyphs.n }, (_, k) => k);
    return runs(pg, true, rect, glyphs, all, new Set(), false, true).flatMap((r) => r.ys).map(Math.round);
  };
  assert.deepEqual(lines("modern_2015_paper", 15, [24, 67, 505, 235]), []);
  assert.deepEqual(lines("modern_2018_paper", 31, [24, 500, 505, 615]).length, 2);
});

test("a box with a picture at its top is written in below it; a frame a picture fills is none (AH Graphic Communication 2025 Q3 (a)(ii), (iii), N5 Graphic Communication 2018)", () => {
  const boxes = (course: string, src: string, p: number) => {
    const c = loadCourse(course), pg = loadDoc(c, src, buildNames(c)).page(p);
    const all = Array.from({ length: pg.drawings.n }, (_, d) => d), glyphs = Array.from({ length: pg.glyphs.n }, (_, k) => k);
    return runs(pg, true, [0, 0, pg.w, pg.h], glyphs, all, new Set()).filter((r) => r.k === "box").map((r) => Math.round(r.top));
  };
  assert.deepEqual(boxes("ah-graphic-communication", "modern_2025_paper", 10), [102, 440]);
  assert.ok(!boxes("n5-graphic-communication", "modern_2018_paper", 31).includes(95));
});
