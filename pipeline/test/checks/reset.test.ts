import { test } from "node:test";
import assert from "node:assert/strict";
import { resetCheck } from "../../checks/reset.ts";

test("reset: a text past its room and an overlap re-setting made fail; what it re-broke, scaled, tracked and shrank is counted", () => {
  const work = { reset: {
    paper: { rebroken: ["o4"], track: ["o4", "o5"], scaled: [{ group: "o7", scale: 0.9 }], shrunk: [], overflow: ["o5"], squeezed: ["o4"],
      overlaps: [{ piece: "a", ids: ["o4", "o6"], what: ["mass", "m"], at: [1, 2, 3, 4], deeper: 1.5 }] },
    ms: { rebroken: [], track: [], scaled: [], shrunk: ["o9"], overflow: [], squeezed: [], overlaps: [] },
  } };
  const ctx = { node: () => ({ work }) } as unknown as Parameters<typeof resetCheck>[0];   // (the question as assembled)
  const { failures, counts } = resetCheck(ctx);
  assert.deepEqual(failures.map((f) => [f.code, f.side, f.ids]), [["overflow", "paper", ["o5"]], ["squeezed", "paper", ["o4"]], ["overlap", "paper", ["o4", "o6"]]]);
  assert.match(failures[2]!.message, /mass and m overlap after re-setting \(1\.5 pt/);
  assert.deepEqual(counts, { rebroken: 1, scaled: 1, track: 2, shrunk: 1 });
  assert.deepEqual(resetCheck({ node: () => ({ work: {} }) } as never), { failures: [], counts: { rebroken: 0, scaled: 0, track: 0, shrunk: 0 } });
});
