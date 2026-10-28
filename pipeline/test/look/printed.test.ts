import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { printedInk, printedInks } from "../../look/formula.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimedSides } from "../../structure/region.ts";

test("a side's printed inks made together, each page run once, are each formula's made alone (AH Mathematics 2025 Q7's scheme: two pages, formulas read from a picture)", () => {
  const ctx = new QuestionContext(loadCourse("ah-mathematics"), "modern_2025_p2_q7", workerEnv());
  const s = [...claimedSides(ctx)].find((x) => x.side === "ms")!;
  const fs = s.formulas.map((f) => ({ ...f, glyphs: f.glyphs.filter((g) => g.k >= 0).map((g) => g.k) }));
  assert.ok(fs.length > 10 && new Set(fs.map((f) => f.page)).size > 1, `${fs.length} formulas`);
  assert.ok(fs.some((f) => f.glyphs.some((k) => ctx.page(s.doc, f.page).glyphs.pics?.has(k))), "one read from a picture");
  assert.deepEqual(printedInks(ctx, s.doc, fs), fs.map((f) => printedInk(ctx, s.doc, f)));
});
