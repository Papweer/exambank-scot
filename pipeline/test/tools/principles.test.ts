import { test } from "node:test";
import assert from "node:assert/strict";
import type { Course } from "../../core/course.ts";
import type { IndexFile } from "../../index/write.ts";
import { linkPrinciples, principlesFile, principleSets } from "../../tools/export-site.ts";

test("a set of general principles alone is kept once, and its questions link to it", () => {
  const course = { config: {}, series: () => ({ id: "current" }) } as unknown as Course;
  const file = { principles: [{ n: "general", title: "General marking principles for Higher Sociology", regions: [] }], questions: [] } as unknown as IndexFile;
  const marking = principleSets(course, new Map([["modern_2025", file], ["modern_2026", file]])), harvest = new Map();
  const questions = ["modern_2025", "modern_2026"].map((paper) => {
    const q = { id: `${paper}_p1_q1`, ms_style: {}, ms: { q: { marks: "4" }, "principle:general": { h: 10, objects: [] } } };
    linkPrinciples(q, paper, marking, harvest);
    return q as Record<string, unknown>;
  });
  for (const q of questions) {
    assert.deepEqual(Object.keys(q.ms as object), ["q"]);
    assert.deepEqual(q.principles, { set: "current", types: [] });
  }
  const sets = principlesFile(marking, harvest);
  assert.equal(sets.length, 1);
  assert.equal(sets[0]!.general.from, "modern_2026");
  assert.deepEqual(sets[0]!.types, []);
});
