import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTree, calloutsDropped, classifyLabel, dropStrayRomans, ninthLetter, type Found } from "../../index/labels.ts";

const W = 595;
const f = (letter: string | null, roman: string | null, x = 70, y = 100, text?: string): Found =>
  ({ seg: 0, y, x, letter, roman, box: [x, y, x + 12, y + 11], text: text ?? `(${letter ?? roman})` });

test("label forms: (a), (ii), (a)(ii), (A), (I); a scheme's bare a and ii in its label columns only", () => {
  assert.deepEqual(classifyLabel("(a)", 70, W, false), ["a", null]);
  assert.deepEqual(classifyLabel("(ii)", 70, W, false), [null, "ii"]);
  assert.deepEqual(classifyLabel("(b)(i)", 70, W, false), ["b", "i"]);
  assert.deepEqual(classifyLabel("(A)", 70, W, false), [null, "A"]);
  assert.deepEqual(classifyLabel("(II)", 70, W, false), [null, "II"]);
  assert.deepEqual(classifyLabel("a", 60, W, true), ["a", null]);
  assert.deepEqual(classifyLabel("ii", 90, W, true), [null, "ii"]);
  assert.equal(classifyLabel("a", 60, W, false), null);
  assert.equal(classifyLabel("a", 300, W, true), null);
  assert.deepEqual(classifyLabel("Ii", 90, W, true), [null, "ii"]);        // (old AH 2010's scheme)
  assert.equal(classifyLabel("(j)", 70, W, false), null);
});

test("a tree: letters, romans under them, capitals under the latest leaf, (a)(i) as one token", () => {
  const tree = buildTree([f("a", null), f(null, "i"), f(null, "A"), f(null, "B"), f(null, "ii"), f("b", "i"), f(null, "ii")]);
  assert.deepEqual(tree.map((p) => `${p.label}<${p.parent ?? ""}`), ["a<", "a.i<a", "a.i.A<a.i", "a.i.B<a.i", "a.ii<a", "b<", "b.i<b", "b.ii<b"]);
  assert.equal(tree.find((p) => p.label === "b")!.introOnly, true);
});

test("callouts before the first letter go; the ninth letter after (h); a stray bare v without its iv", () => {
  assert.deepEqual(calloutsDropped([f(null, "iii"), f("a", null), f(null, "i")]).map((x) => x.roman ?? x.letter), ["a", "i"]);
  const nine = ninthLetter([f("g", null), f("h", null), f(null, "i", 70.5)]);
  assert.equal(nine[2]!.letter, "i");
  const stray = dropStrayRomans([f("a", null), f(null, "v", 90, 120, "v")]);
  assert.equal(stray.length, 1);
});
