import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { structureCheck } from "../../checks/structure.ts";
import { claimSide } from "../../structure/region.ts";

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
