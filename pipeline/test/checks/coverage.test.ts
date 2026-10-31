import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { sharedGroups } from "../../structure/shared.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { borders, coverage } from "../../checks/coverage.ts";
import { claimSide } from "../../structure/region.ts";
import { ItemKind, NOBODY, Why } from "../../structure/claims.ts";

const course = loadCourse("n5-design-and-manufacture"), env = workerEnv();

test("coverage: a converted question accounts for every item; an item no object holds is lost, a second claim doubled", () => {
  const ctx = new QuestionContext(course, "modern_2024_p1_q2", env), clean = coverage(ctx);
  assert.deepEqual(clean.failures, []);
  assert.ok(clean.counts["paper.glyph"]! > 100 && clean.counts["ms.glyph"]! > 100);
  const s = ctx.node("side:paper", () => claimSide(ctx, "paper")), [page, m] = [...s.members][0]!;
  const k = [...m.glyph.keys()].find((i) => m.glyph[i]! >= 0 && s.claims.why(ItemKind.GLYPH, page, i) === Why.TEXT)!;
  s.claims.pages.get(page)!.owner[ItemKind.GLYPH][k] = NOBODY;         // (a text's glyph that no object holds)
  s.claims.claim(ItemKind.GLYPH, page, k, 7, Why.TEXT);
  s.claims.claim(ItemKind.GLYPH, page, k, 8, Why.FIGURE);              // (and a second claim on it)
  const codes = coverage(ctx).failures.map((f) => f.code).sort();
  assert.deepEqual(codes, ["doubled"]);
  s.claims.pages.get(page)!.owner[ItemKind.GLYPH][k] = NOBODY;
  assert.deepEqual(coverage(ctx).failures.map((f) => f.code).sort(), ["doubled", "lost"]);
});

test("coverage: a border under a table cuts nothing, nor one through a cell, the parts merged by it ()", () => {
  const ctx = new QuestionContext(loadCourse("higher-computing-science"), "modern_2023_p1_q5", env), [a, b] = ctx.spec().pieces;
  assert.deepEqual(borders(ctx), []);                                   // ((a)'s table ends at 285.9 pt, the border 302)
  (a!.regions[0]!.rect as unknown as number[])[3] = (b!.regions[0]!.rect as unknown as number[])[1] = 220;   // (into the third row)
  assert.deepEqual(sharedGroups(ctx, `${ctx.spec().paper}_paper`, ctx.spec().pieces).groups, [[0, 1]]);
  assert.deepEqual(borders(ctx), []);
});
