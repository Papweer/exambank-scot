import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide, styleOf } from "../../structure/region.ts";
import { schemeGrid } from "../../assemble/schemegrid.ts";
import { schemeFrames } from "../../assemble/scheme.ts";

const env = workerEnv();

test("scheme grid: a page's column rules, from the page's rule chains, and its Max mark column by its title", () => {
  const course = loadCourse("n5-design-and-manufacture"), ctx = new QuestionContext(course, "modern_2024_p1_q2", env);
  const g = schemeGrid(ctx.ruled("modern_2024_ms", 11), ctx.ixPage("modern_2024_ms", 11).words);
  assert.deepEqual(g.columns.map((x) => Math.round(x * 10) / 10), [42.5, 70.8, 99.1, 127.5, 320.4, 360.1, 552.9]);
  assert.deepEqual(g.marks && [Math.round(g.marks.x0), Math.round(g.marks.x1)], [320, 360]);
});

test("scheme frames: the max mark from the Max mark column, the header band with its titles (\"Max\" over \"Mark\" one text)", () => {
  const course = loadCourse("n5-design-and-manufacture"), ctx = new QuestionContext(course, "modern_2014_p1_q1", env), s = claimSide(ctx, "ms");
  const { frames, head } = schemeFrames(ctx, s, styleOf(ctx.measures(s.doc)));
  assert.deepEqual(frames.slice(0, 2).map((f) => [f.key, f.marks]), [["a.i", "1"], ["a.ii", "2"]]);   // (py-final's)
  const titles = head!.objects.filter((o) => o.t === "text").map((o) => o.t === "text" ? o.paras.flatMap((p) => p.runs.map((r) => r.s ?? (r.br ? "/" : ""))).join("") : "");
  assert.ok(titles.includes("Max/Mark"), titles.join(" | "));
});
