import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide, type TextObj } from "../../structure/region.ts";

// real texts of N5 Design and Manufacture whose sections equal Python's (tools/objectsdiff.ts)
const course = loadCourse("n5-design-and-manufacture"), env = workerEnv();
const texts = (id: string, side: "paper" | "ms", page: number) =>
  claimSide(new QuestionContext(course, id, env), side).objects.filter((o): o is TextObj => o.kind === "text" && o.page === page);
const plain = (o: TextObj) => o.section.paras.map((p) => p.runs.map((r) => (r.lb ? "⏎" : r.br ? "↵" : r.tab ? "⇥" : r.s)).join("")).join(" ¶ ");
const find = (os: TextObj[], start: string) => { const o = os.find((x) => plain(x).startsWith(start)); assert.ok(o, `no text starting ${start}`); return o!; };

test("sections: a bullet's text hangs at its text, its lines broken soft at its cell's inner edge", () => {
  const o = find(texts("modern_2014_p1_q1", "ms", 2), "•⇥One mark for each suitable");
  assert.equal(plain(o), "•⇥One mark for each suitable⏎consideration up to a⏎maximum of two marks");
  assert.equal(o.section.paras[0]!.hang, 21);
});

test("sections: a justified paragraph (j), its width its lines' edge", () => {
  const o = find(texts("modern_2014_p1_q1", "paper", 1), "State the name of a hardwood");
  assert.equal(o.section.paras[0]!.align, "j");
  assert.ok(plain(o).includes("⏎") && !plain(o).includes("↵"));
});

test("sections: a paragraph whose last line was fitted too (ja); one printed condensed has its letter spacing", () => {
  assert.equal(find(texts("modern_2018_p1_q2", "paper", 9), "The information gathered from questionnaires").section.paras[0]!.align, "ja");
  const runs = find(texts("modern_2017_p1_q1", "paper", 1), "The pegs and inserts used are").section.paras[0]!.runs;
  assert.equal(runs[0]!.ls, -0.012);
});

test("sections: list items a line apart are paragraphs with no paragraph step (ps 0); an underline marks its words", () => {
  const list = find(texts("modern_2019_p1_q7", "paper", 18), "metals");
  assert.deepEqual([list.section.ps, list.section.paras.length], [0, 3]);
  const under = texts("modern_2023_p1_q8", "ms", 19).flatMap((o) => o.section.paras.flatMap((p) => p.runs)).find((r) => r.u);
  assert.equal(under?.s, "ABS");
});
