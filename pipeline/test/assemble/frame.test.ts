import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide, styleOf } from "../../structure/region.ts";
import { buildFrame } from "../../assemble/frame.ts";

const course = loadCourse("n5-design-and-manufacture"), env = workerEnv();

test("frames: a paper piece's origin at the number edge and its first object, as Python's", () => {
  const ctx = new QuestionContext(course, "modern_2024_p1_q2", env), s = claimSide(ctx, "paper");
  const f = buildFrame(ctx, s, s.pieces.findIndex((p) => p.key === "stem"), styleOf(ctx.measures(s.doc)));
  // (py-final: source [{at: [66.5, 62.77], dy: 0, page: 11}, …], w 451.68; its second region, an empty continuation
  // on page 12, the index drops)
  assert.deepEqual(f.regions.map((r) => [r.page, r.at, r.dy]), [[11, [66.5, 62.77], 0]]);
  assert.equal(f.w, 451.68);
  assert.ok(f.objects.some((o) => o.t === "slot" && o.k === "num" && o.x === 0 && o.y === 0));
});

test("frames: a scheme row's origin at its leftmost column rule, its cells' objects placed in their cells", () => {
  const ctx = new QuestionContext(course, "modern_2024_p1_q2", env), s = claimSide(ctx, "ms");
  const f = buildFrame(ctx, s, s.pieces.findIndex((p) => p.key === "q"), styleOf(ctx.measures(s.doc)));
  assert.equal(f.regions[0]!.at[0], 42.24);   // (py-final: at [42.24, 81.84], w 510.94)
  const table = f.objects.find((o) => o.t === "table");
  assert.ok(table && table.t === "table" && table.cells[0]!.children.some((c) => c.t === "slot" && c.k === "num"));
});
