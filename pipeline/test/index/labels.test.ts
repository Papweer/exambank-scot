import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTree, calloutsDropped, classifyLabel, dropStrayRomans, ninthLetter, reprinted, type Found } from "../../index/labels.ts";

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
  assert.equal(classifyLabel("(k)", 70, W, false), null);
  assert.deepEqual(classifyLabel("8.A", 60, W, true, null, new Set("AB")), ["A", null]);   // (Higher Environmental Science 2021's)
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

test("a scheme reprinting the question: its labels before the answers' go, the answers' bare or headed by the number", () => {
  const keys = (xs: Found[]) => xs.map((x) => `${x.letter}${x.numbered ? "#" : ""}`);
  const bare = [f("a", null, 70, 100), f("b", null, 70, 120), f("a", null, 60, 300, "a"), f("b", null, 60, 400, "b")];
  assert.deepEqual(reprinted(bare).map((x) => x.text), ["a", "b"]);   // (old AH Mathematics 2013)
  const opened = [{ ...f("a", null, 70, 100), numbered: true as const }, ...bare.slice(1)];
  assert.deepEqual(reprinted(opened).map((x) => x.text), ["a", "b"]);   // (its reprint's first label beside the number: 2013 Q15)
  const headed = [f("a", null, 70, 100), f("b", null, 70, 120), { ...f("a", null, 70, 300), numbered: true as const }, { ...f("b", null, 70, 400), numbered: true as const }];
  assert.deepEqual(keys(reprinted(headed)), ["a#", "b#"]);           // (old Higher Mathematics 2010: "1 (a)", "1 (b)")
  const first = [{ ...f("a", null, 70, 100), numbered: true as const }, f("b", null, 70, 200)];
  assert.deepEqual(keys(reprinted(first)), ["a#", "b"]);             // (its first part's label beside the number: kept)
  const subs = [{ ...f("a", null, 70, 100), numbered: true as const }, f(null, "i", 90, 100), f(null, "ii", 90, 115), f("b", null, 70, 130),
    { ...f("a", null, 70, 300), numbered: true as const }, { ...f("b", null, 70, 500), numbered: true as const }];
  assert.deepEqual(keys(reprinted(subs)), ["a#", "b#"]);             // (2010 Q22: "22 (a) (i) … (ii) … (b)", its blocks "22 (a)", "22 (b)")
  const carried = [{ ...f("a", null, 70, 100), numbered: true as const }, f("b", null, 70, 200), f("c", null, 70, 300), { ...f("c", null, 70, 60), numbered: true as const }];
  assert.equal(reprinted(carried).length, 4);                        // (a part carried over a page with its number: (a), (b) have no twin)
  const nextPage = [{ ...f("a", null, 70, 80), numbered: true as const }, { ...f("a", null, 70, 80), seg: 1, numbered: true as const }, f("b", null, 70, 600)];
  assert.equal(reprinted(nextPage).length, 3);                       // (carried over to the next page's region, "9. (a)" again: kept)
  const page2 = [...subs, { ...f("c", null, 70, 50), seg: 1, numbered: true as const }, { ...f("d", null, 70, 80), seg: 1 },
    { ...f("c", null, 70, 200), seg: 1, numbered: true as const }, { ...f("d", null, 70, 500), seg: 1, numbered: true as const }];
  const kept = reprinted(page2);
  assert.deepEqual(keys(kept), ["a#", "b#", "c#", "d#"]);           // (2010 Q22: (c) and (d) restated atop the next page over their blocks:
  assert.equal(kept[2]!.y, 50);                                      //  (c)'s row opens with the restatement, never (b)'s)
  const goesOn = [{ ...f("a", null, 70, 100), numbered: true as const }, f(null, "i", 90, 100), f(null, "ii", 90, 300), { ...f("a", null, 70, 60), numbered: true as const }, f(null, "iii", 90, 60)];
  assert.equal(reprinted(goesOn).length, 5);                         // (… and goes on "(iii)": its (i) and (ii) rows of their own)
});

