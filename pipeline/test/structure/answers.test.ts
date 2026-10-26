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
