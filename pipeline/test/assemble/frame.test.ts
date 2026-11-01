import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide } from "../../structure/region.ts";
import { styleOf } from "../../structure/style.ts";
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

test("frames: a region with no rules of its own has its row's edges (AH History 2022 MS Q8, its row's second page unruled)", () => {
  const ctx = new QuestionContext(loadCourse("ah-history"), "modern_2022_p1_q8", env), s = claimSide(ctx, "ms");
  const f = buildFrame(ctx, s, s.pieces.findIndex((p) => p.key === "q"), styleOf(ctx.measures(s.doc)));
  assert.deepEqual(f.regions.map((r) => r.at[0]), [42.36, 42.36]);
});

test("frames: an old paper's blank with its mark at its foot is the part's space, its mark at the text's foot (old Higher Chemistry 2015 P2 Q1 (b)(iii))", () => {
  const ctx = new QuestionContext(loadCourse("higher-chemistry"), "old_higher_2015_p2_q1", env), s = claimSide(ctx, "paper");
  const f = buildFrame(ctx, s, s.pieces.findIndex((p) => p.key === "b.iii"), styleOf(ctx.measures(s.doc))), mark = f.objects.find((o) => o.t === "slot" && o.k === "marks")!;
  assert.ok(f.space! > 100 && f.h < 90, `space ${f.space}, h ${f.h}`);
  assert.ok(mark.y < 80, `mark at ${mark.y}`);
});

test("frames: a frame is as wide as any of its regions' content, not its first's (N5 Chemistry 2020 P1 Q10's shared stem)", () => {
  const ctx = new QuestionContext(loadCourse("n5-chemistry"), "modern_2020_p1_q10", env), s = claimSide(ctx, "paper");
  const f = buildFrame(ctx, s, s.pieces.findIndex((p) => p.key === "stem"), styleOf(ctx.measures(s.doc)));
  const widest = Math.max(...f.objects.map((o) => o.x + ("w" in o && typeof o.w === "number" ? o.w : 0)));
  assert.ok(f.regions.length > 1 && f.w >= widest - 0.01, `${f.w} < ${widest}`);
});

test("frames: on a ruled paper a blank too small to write in, with no lines, is no space; one answer line stays (N5 CS 2022 P1 Q10)", () => {
  const ctx = new QuestionContext(loadCourse("n5-computing-science"), "modern_2022_p1_q10", env), s = claimSide(ctx, "paper"), st = styleOf(ctx.measures(s.doc));
  const frame = (key: string) => buildFrame(ctx, s, s.pieces.findIndex((p) => p.key === key), st);
  assert.equal(frame("d").space, 0);                                  // (its stem's 7 pt gap before (d)(i))
  const line = frame("b.i");                                           // ("State …": one ruled line under it)
  assert.ok(line.spaceStyle?.k === "lines" && line.space! > 30, `${line.space}`);
});
