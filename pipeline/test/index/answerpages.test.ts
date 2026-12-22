// The pages headed "ANSWER SPACE" after a paper's last task: they end it, and are the answer area of every task they serve.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc } from "../../index/doc.ts";
import { findQuestions } from "../../index/questions.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

function questions(course: string, paper: string) {
  const c = loadCourse(course), names = buildNames(c), doc = loadDoc(c, `${paper}_paper`, names);
  return findQuestions(ixDoc(doc, docMeasures(doc, names))).questions;
}
const pages = (rs: readonly { page: number }[] | undefined) => (rs ?? []).map((r) => r.page);

for (const [course, paper, first] of [["higher-french", "modern_2024", 8], ["higher-urdu", "modern_2024", 10], ["higher-cantonese", "modern_2024", 6]] as const)
  test(`answer pages end the last scenario and serve both (${course} ${paper})`, () => {
    const tasks = questions(course, paper).filter((q) => q.part === 2);
    assert.deepEqual(tasks.map((q) => pages(q.regions)), [[first - 1], [first - 1]]);
    assert.deepEqual(tasks.map((q) => pages(q.answerArea)), [0, 1].map(() => [first, first + 1, first + 2, first + 3]));
    assert.ok(!tasks.some((q) => q.text.includes("Scenario number")));
  });

test("one writing task takes its own answer pages, the same way (N5 French 2024)", () => {
  const q = questions("n5-french", "modern_2024").find((x) => x.part === 2)!;
  assert.deepEqual([pages(q.regions), pages(q.answerArea)], [[13], [14, 15, 16, 17]]);
});

test("each paper's pages are its own tasks' (Higher French 2015's Directed writing and Writing)", () => {
  const qs = questions("higher-french", "old_2015").filter((q) => q.part > 1), last = Math.max(...qs.flatMap((q) => pages(q.regions)));
  for (const q of qs) assert.ok(pages(q.answerArea).length > 0 && !pages(q.regions).some((p) => pages(q.answerArea).includes(p)), `${q.part} ${q.q}`);
  assert.ok(last < Math.max(...qs.flatMap((q) => pages(q.answerArea))));
});

test("two printed lines make no heading: \"Space for working and answer\" twice on a page ends no paper (AH Physics 2018 Q15, 2020 Q16)", () => {
  for (const [paper, n, last] of [["modern_2018", 15, [34, 35, 36, 37]], ["modern_2020", 16, [39, 40, 41]]] as const) {
    const q = questions("ah-physics", paper).find((x) => x.q === n)!;
    assert.deepEqual([pages(q.regions), pages(q.answerArea)], [[...last], []]);
  }
});
