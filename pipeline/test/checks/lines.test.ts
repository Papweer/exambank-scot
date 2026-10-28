import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { layoutCheck } from "../../checks/layout.ts";
import { spacingCheck } from "../../checks/spacing.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";

const env = workerEnv(), q4 = () => new QuestionContext(loadCourse("n5-graphic-communication"), "modern_2016_p1_q4", env);

test("spacing: a drawing's numbers printed tighter than sqa-font sets them, each pair flagged with the word a correction would pin (N5 GC 2016 Q4's \"123\")", () => {
  const f = spacingCheck(q4()).failures.filter((x) => x.code === "spacing");
  const twelve = f.find((x) => /"12" in "123" printed 0\.10 em tighter/.test(x.message));
  assert.ok(twelve, f.map((x) => x.message).join("\n"));
  assert.equal((twelve.entry as { text: string }).text, "123");
  assert.ok(f.every((x) => x.side === "paper"));
});

test("layout: the same numbers' lines measured wider in sqa-font than printed, each by its text (N5 GC 2016 Q4)", () => {
  const f = layoutCheck(q4()).failures.filter((x) => x.text === "123");
  assert.equal(f.length, 1, f.map((x) => x.message).join("\n"));
  assert.match(f[0]!.message, /dw 1\.6\d/);
});
