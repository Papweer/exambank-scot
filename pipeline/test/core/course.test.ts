import { test } from "node:test";
import assert from "node:assert/strict";
import { allCourses, loadCourse } from "../../core/course.ts";

test("a course's sources, papers and series", () => {
  const c = loadCourse("n5-physics");
  assert.ok(c.sources().includes("modern_2023_paper"));
  assert.ok(c.papers().includes("modern_2023"));
  assert.equal(c.series("modern_2023_paper").id, "current");
  assert.equal(c.series("modern_2016").id, "first");
  assert.equal(c.pdf("modern_2023_ms").endsWith("courses/n5-physics/papers/modern/2023_ms.pdf"), true);
  assert.equal(c.isMcq("modern_2023", 1, 5), true);
  assert.equal(c.isMcq("modern_2023", 2, 5), false);
  assert.equal(c.sourceLabel("modern_2023", 2, 4), "N5 2023 Section 2 Q4");
  assert.equal(c.paperOf("modern_2023_p2_q4"), "modern_2023");
});

test("a label names each part by its own name where the series gives one for each (old Higher History)", () => {
  const c = loadCourse("higher-history");
  assert.equal(c.sourceLabel("old_higher_2013", 1, 3), "Higher (old) 2013 Paper 1 Q3");
  assert.equal(c.sourceLabel("old_higher_2013", 2, 3), "Higher (old) 2013 Special Topic 1 Q3");
});

test("question ids come from the index, merged questions left out", () => {
  const c = loadCourse("higher-chemistry");
  const ids = c.ids();
  assert.ok(ids.length > 100);
  for (const [dropped, kept] of c.merged()) {
    assert.ok(!ids.includes(dropped));
    assert.equal(c.kept(dropped), kept);
  }
  assert.deepEqual([...ids].sort(), ids);
});

test("a series leaves out a question by its marks", () => {
  const c = Object.create(loadCourse("n5-physics"));
  c.series = () => ({ left_out: { q: [], marks: 20, why: "its essay" } });
  c.indexQuestions = () => [{ part: 1, q: 4, marks: 19 }, { part: 1, q: 5, marks: 20 }, { part: 1, q: 6, marks: 25 }, { part: 1, q: 7 }];
  assert.deepEqual([4, 5, 6, 7].map((q) => c.leftOut("modern_2023", 1, q)), [false, true, true, false]);
});

test("a series leaves out a section's questions", () => {
  const c = Object.create(loadCourse("n5-physics"));
  c.series = () => ({ left_out: { q: [], sections: [1], why: "the case study's" } });
  c.indexQuestions = () => [{ part: 1, q: 5, section: 1, marks: 8 }, { part: 1, q: 6, section: 2, marks: 8 }, { part: 1, q: 7, section: null, marks: 8 }];
  assert.deepEqual([5, 6, 7].map((q) => c.leftOut("modern_2023", 1, q)), [true, false, false]);
});

test("every course loads", () => {
  const ids = allCourses();
  assert.equal(ids.length >= 16, true);
  for (const id of ids) assert.ok(loadCourse(id).papers().length > 0, id);
});
