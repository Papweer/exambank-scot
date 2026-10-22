import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc, inkTop } from "../../index/doc.ts";
import { findQuestions } from "../../index/questions.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

test("N5 Physics 2023 P: 25 + 14 questions, Paper 2 found, each first region from its number's ink top", () => {
  const course = loadCourse("n5-physics"), names = buildNames(course), doc = loadDoc(course, "modern_2023_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const { questions, numbers } = findQuestions(ix);
  assert.deepEqual([1, 2].map((p) => questions.filter((q) => q.part === p).length), [25, 14]);
  assert.deepEqual(questions.filter((q) => q.part === 2).map((q) => q.q), Array.from({ length: 14 }, (_, i) => i + 1));
  assert.equal(numbers?.face, "sans");
  for (const q of questions) {
    const r = q.regions[0]!, page = ix.page(r.page);
    assert.equal(r.page, q.page);
    assert.ok(r.rect[1] <= q.box[1] && r.rect[1] >= inkTop(ix, page, q.box[1], r.rect[0], r.rect[2]) - 0.01, `Q${q.part}.${q.q}`);
  }
});
