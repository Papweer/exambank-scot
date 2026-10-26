import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { covers } from "../../pdf/covers.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

test("a turned photograph covers its own outline, not its box's empty corner (old AH Physics 2012 P Q3)", () => {
  const c = loadCourse("ah-physics"), cv = covers(loadDoc(c, "old_ah_2012_paper", buildNames(c)), 6);
  assert.equal(cv.under(230, 134, 22), false);         // ("ass of 66·0 kg", printed in the corner)
  assert.equal(cv.under(272.8, 134.2, 24), true);      // (its full stop, under the photograph's edge: not printed)
  assert.equal(cv.under(300, 250, 22), true);
  assert.equal(cv.under(300, 250, 70), false);         // (painted after it)
});

test("a white paint-out covers its own box, not a rule it only meets (Higher CS 2024 MS Q5)", () => {
  const c = loadCourse("higher-computing-science"), cv = covers(loadDoc(c, "modern_2024_ms", buildNames(c)), 3);
  assert.equal(cv.holds([325.27, 204.02, 365.23, 204.5], 173), false);   // (the row's rule, the cell's shading under it)
  assert.equal(cv.under(345, 206, 173), true);
});
