import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide } from "../../structure/region.ts";
import { styleOf } from "../../structure/style.ts";
import { buildFrame } from "../../assemble/frame.ts";

const course = loadCourse("n5-design-and-manufacture"), env = workerEnv();

test("frames: a paper piece's origin at the number edge and its first object", () => {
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

const spaceOf = (c: string, id: string, key: string) => {
  const ctx = new QuestionContext(loadCourse(c), id, env), s = claimSide(ctx, "paper");
  return buildFrame(ctx, s, s.pieces.findIndex((p) => p.key === key), styleOf(ctx.measures(s.doc)));
};

test("frames: on a ruled paper a blank with no lines down to its page's foot is no space, the part answered in its table (Higher CS 2026 Q10 (b)); its box's stays (Q1 (b))", () => {
  assert.equal(spaceOf("higher-computing-science", "modern_2026_p1_q10", "b").space, 0);
  const box = spaceOf("higher-computing-science", "modern_2026_p1_q1", "b");
  assert.ok(box.spaceStyle?.k === "box" && box.space! > 100, `${box.space}`);
});

test("frames: a page's foot's blank stays under a working note (Higher Applications of Mathematics 2024 Q1 (b)), given by hand (N5 Engineering Science 2014 Q13's flowchart), under words naming it (AH Biology 2018 Q11 B (ii), \"in the space below\") and where the papers leave writing space unruled (Higher Environmental Science 2016 Q3 (b))", () => {
  assert.ok(spaceOf("higher-applications-of-mathematics", "modern_2024_p1_q1", "b").space! > 200);
  assert.ok(spaceOf("n5-engineering-science", "modern_2014_p1_q13", "stem").space! > 600);
  assert.ok(spaceOf("ah-biology", "modern_2018_p2_q11", "B.ii").space! > 400);
  assert.ok(spaceOf("higher-environmental-science", "modern_2016_p1_q3", "b").space! > 100);
});

test("frames: the blank between a working note and the answer line under it is a space inside the part (N5 Environmental Science 2024 Q9 (g)(i))", () => {
  const f = spaceOf("n5-environmental-science", "modern_2024_p1_q9", "g.i");
  assert.ok(f.spaces?.length === 1 && f.spaces[0]!.k === "blank" && f.spaces[0]!.h > 60, JSON.stringify(f.spaces));
  assert.equal(f.space, 0);                                           // (none under its answer line, the page's foot)
});

test("frames: a task's answer pages are its space, ruled as printed, nothing of them in it (Higher Cantonese 2024's scenarios, Higher and N5 French 2024)", () => {
  const grids = ["modern_2024_p2_q1", "modern_2024_p2_q2"].map((id) => spaceOf("higher-cantonese", id, "stem"));
  assert.ok(grids.every((f) => f.spaceStyle?.k === "grid" && f.space! > 2400), JSON.stringify(grids.map((f) => f.space)));
  assert.equal(grids[0]!.space, grids[1]!.space, "whichever is chosen");
  const french = spaceOf("higher-french", "modern_2024_p2_q2", "stem");
  assert.ok(french.h < 400 && french.spaceStyle?.k === "lines" && !french.objects.some((o) => o.t === "shape"), `${french.h}`);
  const n5 = spaceOf("n5-french", "modern_2024_p2_q1", "stem");
  assert.ok(n5.spaceStyle?.k === "lines" && Math.abs(n5.space! - 679.87) < 0.5, `${n5.space}`);
});

test("frames: the blank under lines shared above a question's number is no answer space (AH French 2024's essays, one direction over the four)", () => {
  const [third, fourth, fifth] = [3, 4, 5].map((n) => spaceOf("ah-french", `modern_2024_p2_q${n}`, "stem"));
  assert.ok(Math.abs(fourth!.space! - third!.space!) < 1 && Math.abs(fifth!.space! - third!.space!) < 1, JSON.stringify([third, fourth, fifth].map((f) => f!.space)));
});
