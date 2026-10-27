import { test } from "node:test";
import assert from "node:assert/strict";
import { heldAlong } from "../../text/design.ts";

test("design: a text is held along where its letters are drawn in their printed design, untracked, no Trebuchet MS", () => {
  const text = (runs: { s: string; font?: string; track?: number }[]) => ({ paras: [{ runs }] });
  assert.equal(heldAlong(text([{ s: "NO2 aq", font: "serif" }]), "tttttt".slice(0, 5)), true);   // (Times in sqa-serif)
  assert.equal(heldAlong(text([{ s: "NO2 aq" }]), "ttttt"), false);                        // (Times in the house face)
  assert.equal(heldAlong(text([{ s: "NO2 aq", font: "serif", track: -0.01 }]), "ttttt"), false);   // (tracked to fit)
  assert.equal(heldAlong(text([{ s: "abc" }]), "mmm"), false);                              // (Trebuchet MS: never held)
});
