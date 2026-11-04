import { test } from "node:test";
import assert from "node:assert/strict";
import { Claims, ItemKind, NOBODY, PAGE, PENDING, Why } from "../../structure/claims.ts";

// a page of three glyphs (the second ringed by drawing 1, the third read from drawing 2's outline) and three drawings
const page = { index: 0, w: 100, h: 100,
  glyphs: { n: 3, box: new Float64Array(12), ring: Int32Array.from([-1, 1, -1]), outline: Int32Array.from([-1, -1, 2]) },
  drawings: { n: 3, box: new Float64Array(12) }, pictures: { n: 0, box: new Float64Array(0) } } as never;
const furniture = [{ glyph: Uint8Array.from([1, 0, 0]), drawing: Uint8Array.from([0, 0, 0]), bands: new Float64Array(0), continued: new Float64Array(0) }];

test("claims: furniture copied in, a second owner refused and recorded, a glyph's ring and outline claimed with it", () => {
  const c = new Claims([page], furniture);
  assert.deepEqual([c.owner(ItemKind.GLYPH, 0, 0), c.why(ItemKind.GLYPH, 0, 0)], [PAGE, Why.FURNITURE]);
  assert.equal(c.claim(ItemKind.GLYPH, 0, 1, 7, Why.TEXT), true);
  assert.deepEqual([c.owner(ItemKind.DRAWING, 0, 1), c.why(ItemKind.DRAWING, 0, 1)], [7, Why.RING]);
  assert.equal(c.claim(ItemKind.GLYPH, 0, 2, 8, Why.FIGURE), true);
  assert.deepEqual([c.owner(ItemKind.DRAWING, 0, 2), c.why(ItemKind.DRAWING, 0, 2)], [8, Why.FIGURE]);
  assert.equal(c.claim(ItemKind.GLYPH, 0, 1, 9, Why.TEXT), false);
  assert.equal(c.claim(ItemKind.GLYPH, 0, 1, 7, Why.TEXT), false);   // (its own again: no conflict)
  assert.deepEqual(c.conflicts, [{ kind: ItemKind.GLYPH, page: 0, id: 1, owner: 7, refused: 9, why: Why.TEXT }]);
  assert.equal(c.owner(ItemKind.DRAWING, 0, 0), NOBODY);
});

test("claims: the page's furniture given to an object with its reason (a total read as a question's marks); another owner's kept", () => {
  const c = new Claims([page], furniture);
  c.give(ItemKind.GLYPH, 0, 0, PAGE, 5, Why.SLOT);
  assert.deepEqual([c.owner(ItemKind.GLYPH, 0, 0), c.why(ItemKind.GLYPH, 0, 0)], [5, Why.SLOT]);
  assert.equal(c.claim(ItemKind.GLYPH, 0, 0, 5, Why.SLOT), false);
  assert.deepEqual(c.conflicts, []);
  c.give(ItemKind.GLYPH, 0, 0, PAGE, 6, Why.SLOT);                     // (not the page's now: stays the slot's)
  assert.equal(c.owner(ItemKind.GLYPH, 0, 0), 5);
});

test("claims: a glyph given on gives the drawing it was read from with it (an outline character a formula takes)", () => {
  const c = new Claims([page], furniture);
  c.claim(ItemKind.GLYPH, 0, 2, PENDING, Why.FORMULA);
  assert.equal(c.owner(ItemKind.DRAWING, 0, 2), PENDING);
  c.give(ItemKind.GLYPH, 0, 2, PENDING, 4);
  assert.deepEqual([c.owner(ItemKind.GLYPH, 0, 2), c.owner(ItemKind.DRAWING, 0, 2)], [4, 4]);
});
