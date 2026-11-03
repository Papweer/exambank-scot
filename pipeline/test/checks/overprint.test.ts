import { test } from "node:test";
import assert from "node:assert/strict";
import { overprinted } from "../../checks/coverage.ts";

test("coverage: letters printed one over another are listed, kerned or stacked marks not", () => {
  const q = (s: string) => ({ pieces: { stem: { w: 100, h: 100, objects: [{ id: "o1", t: "text", x: 0, y: 0, paras: [{ runs: [{ s }] }] }] } } }) as never;
  const work = (lb: number[]) => ({ objects: { o1: { lb } } }) as never;
  // (revised AH Biology 2014 Q1's "100" printed twice: its copies read as "11000", each digit over its twin)
  assert.equal(overprinted(q("11000"), work([0, 0, 6, 12, 0.4, 0, 6.4, 12, 6, 0, 12, 12, 6.5, 0, 12.5, 12, 12, 0, 18, 12])).length, 1);
  assert.deepEqual(overprinted(q("AV"), work([0, 0, 7, 12, 5.5, 0, 12.5, 12])), []);         // (a kerned pair, 0.21 of its width)
  assert.deepEqual(overprinted(q(",'"), work([0, 0, 2.5, 12, 0.8, 0, 3.2, 12])), []);        // (a comma and a quote stacked: no letters)
});
