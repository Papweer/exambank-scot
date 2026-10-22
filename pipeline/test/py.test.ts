import { test } from "node:test";
import assert from "node:assert/strict";
import { pyMedian, pyRound } from "../core/py.ts";

test("pyRound rounds as Python's round() does", () => {
  // (x, n, Python's round(x, n)), from CPython 3.14
  const cases: [number, number, number][] = [
    [0.125, 2, 0.12], [0.375, 2, 0.38], [2.5, 0, 2], [3.5, 0, 4], [-0.125, 2, -0.12], [2.675, 2, 2.67],
    [1.005, 2, 1], [10.125, 2, 10.12], [-2.5, 0, -2], [0.5, 0, 0], [1.5, 0, 2], [242.025, 2, 242.03],
    [-1.375, 2, -1.38], [7, 2, 7], [123.456, 1, 123.5], [0, 2, 0],
  ];
  for (const [x, n, want] of cases) assert.equal(pyRound(x, n), want, `round(${x}, ${n})`);
});

test("pyMedian takes the mean of the middle two of an even count", () => {
  assert.equal(pyMedian([3, 1, 2]), 2);
  assert.equal(pyMedian([4, 1, 3, 2]), 2.5);
  assert.throws(() => pyMedian([]));
});
