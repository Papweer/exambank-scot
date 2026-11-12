import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide } from "../../structure/region.ts";
import { styleOf } from "../../structure/style.ts";
import { schemeGrid, titledColumn } from "../../index/schemegrid.ts";
import { cutRegions, leftOut } from "../../index/columns.ts";
import { ixDoc } from "../../index/doc.ts";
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
  const titles = head!.objects.filter((o) => o.t === "text").map((o) => o.t === "text" ? o.paras.flatMap((p) => p.runs.map((r) => r.s ?? (r.br || r.lb ? "/" : ""))).join("") : "");   // (a break
                                                      // either way: "Mark" did not fit beside "Max" in its column, a soft one)
  assert.ok(titles.includes("Max/Mark"), titles.join(" | "));
});

test("a column by its title, stacked (\"Outer\" over \"Margin\"), left out: the regions on its page end at its left rule, the frames there (old Higher Physics 2008 MS)", () => {
  const course = loadCourse("higher-physics"), ctx = new QuestionContext(course, "old_higher_2008_p1_q21", env);
  const words = ctx.ixPage("old_higher_2008_ms", 5).words, g = schemeGrid(ctx.ruled("old_higher_2008_ms", 5), words);
  const col = titledColumn(g, words, "Outer Margin");
  assert.deepEqual(col && [Math.round(col.x0), Math.round(col.x1)], [531, 567]);
  const ix = ixDoc(ctx.doc("old_higher_2008_ms"), ctx.measures("old_higher_2008_ms")), { kept, problems } = leftOut(ix, ["Outer Margin"]);
  assert.deepEqual(problems, []);
  const r = { page: 5, rect: [0, 86.5, 595.22, 790.68] as [number, number, number, number] }, over = { page: 5, rect: [0, 10, 595.22, 40] as [number, number, number, number] };
  assert.deepEqual(cutRegions(ix, [r, over], kept, true), []);
  assert.deepEqual([Math.round(r.rect[2]), over.rect[2]], [531, 595.22]);   // (one over the table keeps its width)
  const s = claimSide(ctx, "ms"), { frames, head } = schemeFrames(ctx, s, styleOf(ctx.measures(s.doc)));
  assert.ok(frames.every((f) => f.regions.every((rg) => rg.rect[2] <= 531.5)), "a frame past the rule");
  assert.ok(head && head.regions[0]!.at[0] + head.w <= 531.5, `the header to ${head && head.regions[0]!.at[0] + head.w}`);
  const titles = head!.objects.flatMap((o) => (o.t === "text" ? o.paras.flatMap((p) => p.runs.map((x) => x.s ?? "")) : [])).join(" ");
  assert.ok(!titles.includes("Outer"), titles);
});
