import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { structureCheck } from "../../checks/structure.ts";
import { claimSide } from "../../structure/region.ts";
import { slots } from "../../structure/slots.ts";

const env = workerEnv();
const cells = (c: string, id: string) => structureCheck(new QuestionContext(loadCourse(c), id, env)).failures.filter((f) => f.code === "cell");

test("structure: a turned text in its cell is measured by its turned box (AH CS 2022 Q8's \"Inner query\")", () => {
  assert.deepEqual(cells("ah-computing-science", "modern_2022_p1_q8"), []);
});

test("structure: a table printed across its cell's rules is the frame's, not the cell's (Higher CS 2021 Q13's scheme)", () => {
  assert.deepEqual(cells("higher-computing-science", "modern_2021_p1_q13"), []);
});

test("slots: a scheme's number set lower than its row's first line is its number slot (N5 CS 2017 Q1)", () => {
  const s = claimSide(new QuestionContext(loadCourse("n5-computing-science"), "modern_2017_p1_q1", env), "ms");
  assert.deepEqual(s.slots.filter((x) => x.kind === "num").map((x) => x.text), ["1."]);
});

test("slots: a scheme's number heads its row: a part's top word out in a column is no number (AH 2024 Q1 (b)'s power's 1, Higher 2026 Q4 (b)(i)'s 4), and nor is a word of the row over it (old Higher 2007 P2 Q2's triangle's 2)", () => {
  for (const [c, id, n] of [["ah-mathematics", "modern_2024_p1_q1", "1"], ["higher-mathematics", "modern_2026_p1_q4", "4"], ["higher-mathematics", "old_higher_2007_p2_q2", "2"]] as const) {
    const s = claimSide(new QuestionContext(loadCourse(c), id, env), "ms");
    assert.ok(s.slots.filter((x) => x.kind === "num").every((x) => x.text.startsWith(n) && x.box[0] < 100), `${id}: ${JSON.stringify(s.slots.filter((x) => x.kind === "num"))}`);
  }
});

const msSlots = (c: string, id: string) => { const ctx = new QuestionContext(loadCourse(c), id, env); return slots(ctx, "ms", new Map(), ctx.spec().msPieces); };

test("slots: a scheme's number is on its row's first line at its left, under a formula's limits, a mark set high or a direction over the table; a heading one document prints at one place for each of its papers is no furniture (old AH History 2014); a marking principle's is none (AH History 2022's \"25 mark question\", Higher Politics 2022's \"1 mark\")", () => {
  for (const [c, id, n] of [["ah-mathematics", "modern_2018_p1_q12", "12."], ["higher-art-and-design", "modern_2019_p1_q1", "1."], ["higher-geography", "old_higher_2010_p1_q6", "Question 6:"],
    ["ah-history", "old_ah_2014_p12_q2", "Question 2"], ["ah-history", "modern_2022_p1_q25", "Question 25"], ["higher-politics", "modern_2022_p1_q1", "1."]] as const) {
    assert.deepEqual(msSlots(c, id).filter((x) => x.kind === "num").map((x) => x.text), [n], id);
  }
});

test("slots: a scheme's number printed joined to its label is the number's slot, shown as printed, its stop the text's (Higher 2015 Q10's \"10(a).\", old Biology's \"2A\")", () => {
  for (const [c, id, n, label] of [["higher-mathematics", "modern_2015_p1_q10", "10", "(a)"], ["higher-biology", "old_higher_2011_p3_q2", "2", "A"]] as const) {
    const s = msSlots(c, id), nums = s.filter((x) => x.kind === "num");   // (each alternative's: "2A", "2B")
    assert.ok(nums.length && nums.every((x) => x.text === n && x.form === "#"), `${id}: ${JSON.stringify(nums)}`);
    assert.ok(s.some((x) => x.kind === "label" && x.text === label), id);
  }
});

const failed = (c: string, id: string, code: string) => structureCheck(new QuestionContext(loadCourse(c), id, env)).failures.filter((f) => f.code === code);

test("options: letters that are a diagram's labels are its options (Higher Biology 2022 Q11)", () => {
  assert.deepEqual(failed("higher-biology", "modern_2022_p1_q11", "options"), []);
});

test("marks: a row's one mark covers the parts printed in it (Higher Biology 2023 Q15's 9)", () => {
  assert.deepEqual(failed("higher-biology", "modern_2023_p2_q15", "marks"), []);
});

test("underlines: a rule deep under a line with another line under its start is a fraction's, drawn (Higher Biology 2020 Q20's Rf)", () => {
  const s = claimSide(new QuestionContext(loadCourse("higher-biology"), "modern_2020_p1_q20", env), "paper");
  assert.equal([...s.underlines.values()].reduce((n, m) => n + m.size, 0), 0);
});
