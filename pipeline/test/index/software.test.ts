import { test } from "node:test";
import assert from "node:assert/strict";
import { onSoftware } from "../../index/software.ts";

const qs = [5, 7, 8, 9, 12].map((q) => ({ part: 1, q }));

test("a cover's questions on software, by number", () => {
  assert.deepEqual([...onSoftware("Questions 5, 8 and 12 must be completed on software and then be printed.", qs)], ["1_5", "1_8", "1_12"]);
  assert.deepEqual([...onSoftware("Questions 5,\n7 and 9 must\nbe completed on software", qs)], ["1_5", "1_7", "1_9"]);
});

test("a cover saying nothing of software leaves every question in", () => {
  assert.equal(onSoftware("Attempt ALL questions. You may use a calculator.", qs).size, 0);
});
