import { test } from "node:test";
import assert from "node:assert/strict";
import { face } from "../../core/site.ts";
import { heldAlong, sameDesign } from "../../text/design.ts";

test("design: a text is held along where its letters are drawn in their printed design, untracked, nothing in sqa-scheme", () => {
  const text = (runs: { s: string; font?: string; track?: number }[]) => ({ paras: [{ runs }] });
  assert.equal(heldAlong(text([{ s: "NO2 aq", font: "serif" }]), "tttttt".slice(0, 5)), true);   // (Times in sqa-serif)
  assert.equal(heldAlong(text([{ s: "NO2 aq" }]), "ttttt"), false);                        // (Times in the house face)
  assert.equal(heldAlong(text([{ s: "NO2 aq", font: "serif", track: -0.01 }]), "ttttt"), false);   // (tracked to fit)
  assert.equal(heldAlong(text([{ s: "abc", font: "scheme" }]), "mmm"), false);             // (sqa-scheme: spaced as set, never held)
});

test("design: a letter traced from the face it printed in is its own design in every face a run can name", () => {
  for (const b of [false, true]) for (const i of [false, true]) {
    for (const font of [undefined, "scheme"]) {
      const f = face({ font, b, i });
      assert.equal(sameDesign("1", "a", f), true, f);   // ("a": traced from Trebuchet 2010, the house face's design)
      assert.equal(sameDesign("m", "a", f), true, f);
      assert.equal(sameDesign("t", "a", f), false, f);
    }
    assert.equal(sameDesign("t", "a", face({ font: "serif", b, i })), true);
    assert.equal(sameDesign("c", "a", face({ font: "code", b, i })), true);
    assert.equal(sameDesign("1", "a", face({ font: "serif", b, i })), false);
  }
});
