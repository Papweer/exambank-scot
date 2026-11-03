// A paper's printed totals read once (audit plan-converter-fixes.md, group H): a part's total is no question's, and a
// scheme's marks are never a graph's scale.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc } from "../../index/doc.ts";
import { partTotal, schemeMarks } from "../../index/marks.ts";
import { indexPaper } from "../../index/run.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

const indexed = (c: string, paper: string) => { const course = loadCourse(c); return indexPaper(course, paper, buildNames(course)); };

test("a part's last question's one total is its part's: the part's marks, or more than its own where a question has gone", () => {
  assert.ok(partTotal([30], true, 5, 30, false));
  assert.ok(!partTotal([30], false, 5, 30, false));   // (not its part's last question)
  assert.ok(!partTotal([5], true, 5, 5, false));      // (a part of one question: its own total)
  assert.ok(!partTotal([50], true, 5, 40, false));    // (no question gone: a misread, left to the facts' check)
  assert.ok(partTotal([50], true, 5, 40, true));      // (old Higher Business Management 2013's, its Q1 gone)
});

test("old Higher History's \"(30)\" closing a Special Topic is recorded as its part's, the paper's facts clean (2014 Paper 2 Q4)", () => {
  const { file } = indexed("higher-history", "old_higher_2014"), q = file.questions.find((e) => e.part === 2 && e.q === 4)!;
  assert.deepEqual(q.part_totals?.map((t) => t.value), [30]);
  assert.equal(q.marks, 5);
});

test("a scheme's marks are never its graph's axis numbers under the Max mark column (revised AH Physics 2013 Q15)", () => {
  const c = loadCourse("ah-physics"), names = buildNames(c), doc = loadDoc(c, "revised_ah_2013_ms", names), ms = ixDoc(doc, docMeasures(doc, names));
  const q = indexed("ah-physics", "revised_ah_2013").file.questions.find((e) => e.part === 1 && e.q === 15)!;
  for (const rs of Object.values(q.scheme!.rows)) assert.ok(!schemeMarks(ms, rs).some((m) => m.value === 30));
});
