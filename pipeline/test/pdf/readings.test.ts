import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAIN, READINGS as R, type G } from "../../pdf/read.ts";
import { DrawKind, Item, type Drawings } from "../../pdf/paths.ts";

let next = 0;
/** a glyph as page.py held it: 10 pt, black, upright, its box one em from its origin */
function g(c: string, x: number, y: number, over: Partial<G> = {}): G {
  const sz = over.sz ?? 10;
  return { c, font: 0, fname: "F", sz, b: false, i: false, col: 0, dir: [1, 0], x, y, bb: [x, y - 0.8 * sz, x + 0.5 * sz, y + 0.2 * sz],
    sq: next++, raw: next, op: 0, sy: 1, ink: null, barcode: false, ...over };
}

test("printed circled numbers: alone, sized to keep their width", () => {
  const [c] = R.printedCircled([g("③", 100, 100, { sz: 20, bb: [100, 80, 124.8, 104] })]);
  assert.equal(c!.sz, 20);                                          // (24.8 wide over sqa-font's 1.24 em)
  assert.equal(c!.px, 100);
});

test("a ligature's zero-width follower moves to its end; a lone extender is a bar on its text's baseline", () => {
  const f = g("f", 100, 100, { bb: [100, 92, 106, 102], sq: 7 }), i = g("i", 100, 100, { bb: [100, 92, 100, 102], sq: 7 });
  R.ligatures([f, i]);
  assert.deepEqual([i.x, i.bb[0], i.bb[2], i.px], [106, 106, 106, 100]);
  const bar = g("⏐", 200, 102), text = g("C", 205.5, 100);
  R.loneExtenders([text, bar]);
  assert.deepEqual([bar.c, bar.y, bar.py], ["|", 100, 102]);
});

test("an en dash half as large again between text of one size: a minus, an en dash between digits", () => {
  const dash = g("–", 110, 100, { sz: 14 }), digits = [g("1", 100, 100), dash, g("2", 120, 100)];
  R.minus(digits);
  assert.deepEqual([dash.c, dash.sz], ["–", 10]);
  const minus = g("–", 110, 100, { sz: 14 });
  R.minus([g("a", 100, 100), minus, g("b", 120, 100)]);
  assert.equal(minus.c, "−");
});

test("harpoons over each other are one ⇌ in the text beside them", () => {
  const out = R.harpoons([g("A", 80, 100), g("⇀", 100, 99), g("↽", 102, 102)]);
  assert.deepEqual(out.map((e) => e.c), ["A", "⇌"]);
  assert.deepEqual([out[1]!.y, out[1]!.raw], [100, -1]);
});

test("two letters drawn alike take the small one beside a small letter", () => {
  const il = g("Il", 106, 100);
  R.settleCase([g("a", 100, 100), il]);
  assert.equal(il.c, "l");
  const alone = g("Il", 100, 100);
  R.settleCase([alone]);
  assert.equal(alone.c, "I");
});

test("a flipped glyph is set upright where its ink prints; a tall bracket takes its ink's height", () => {
  const sign = g("+", 100, 100, { bb: [100, 98, 105, 108], ink: [100.5, 99, 104.5, 106] });   // (box under its origin)
  R.unflip([sign]);
  assert.deepEqual([sign.y, sign.bb[1], sign.bb[3]], [105, 97, 107]);
  const bracket = g("(", 100, 100, { ink: [100, 85, 104, 105] });
  R.inked([bracket]);
  assert.deepEqual([bracket.bb[1], bracket.bb[3]], [85, 105]);
  const barcode = g("*", 100, 100, { ink: [100, 70, 104, 105], barcode: true });
  R.inked([barcode]);
  assert.equal(barcode.bb[1], 92);
});

test("a ¾ against an arrow in its font is the arrow's shaft", () => {
  const shaft = g("¾", 100, 100);
  R.shafts([shaft, g("→", 105.5, 100)]);
  assert.equal(shaft.c, "⎯");
});

test("twins: the same glyph a hair over is one bold glyph; again at another size, one glyph (Higher GC 2024 Q2's ⑥)", () => {
  const out = R.undouble([g("A", 100, 100), g("A", 100.3, 100)]);
  assert.deepEqual([out.length, out[0]!.b], [1, true]);
  const six = R.undouble([g("6", 100, 100, { sz: 10 }), g("6", 100, 100, { sz: 11 })]);
  assert.deepEqual([six.length, six[0]!.b], [1, false]);
});

test("a white letter under the same letter in another colour is a halo", () => {
  const out = R.halos([g("S", 100, 100, { col: 0xFFFFFF }), g("s", 101, 100.5, { col: 0x336699 }), g("T", 120, 100, { col: 0xFFFFFF })]);
  assert.deepEqual(out.map((e) => e.c), ["s", "T"]);
});

test("a white copy a hair off its letter is its halo, read before a fake bold (AH CS 2023 Q4's \"Size\")", () => {
  const out = CHAIN.reduce((a, read) => read(a), [g("z", 100, 100, { col: 0xFFFFFF }), g("z", 100.3, 100.2)]);
  assert.deepEqual(out.map((e) => [e.c, e.col, e.b]), [["z", 0, false]]);
});

test("a digit centred in a drawn ring is a circled number, the ring its own", () => {
  const ring: Drawings = { n: 1, kind: Uint8Array.of(DrawKind.SHAPE), box: Float64Array.of(96, 86, 110, 100), fill: Int32Array.of(-1),
    stroke: Int32Array.of(0), width: Float32Array.of(0.5), dash: Uint8Array.of(0), cap: Uint8Array.of(0), seq: Int32Array.of(0), op: Int32Array.of(0), op2: Int32Array.of(-1),
    items: { start: Int32Array.of(0, 4), kind: Uint8Array.of(Item.C, Item.C, Item.C, Item.C), xy: new Float64Array(32), cmd: new Int32Array(4) } };
  const [one] = R.drawnCircled([g("3", 100.5, 97, { sz: 10, bb: [100.5, 89, 105.5, 99] })], ring);
  assert.deepEqual([one!.c, one!.ring], ["③", 0]);
  const step = [g("p", 88, 97, { sz: 10, bb: [88, 89, 94, 99] }), g("B", 100, 97, { sz: 10, bb: [100, 89, 106, 99] })];
  assert.deepEqual(R.drawnCircled(step, ring).map((e) => e.c), ["p", "Ⓑ"]);   // (old AH Chemistry's "step Ⓑ")
  assert.deepEqual(R.drawnCircled([g("A", 100, 97, { sz: 10, bb: [100, 89, 106, 99] })], ring).map((e) => e.c), ["A"]);   // (a meter's ring: no text beside it)
  const wired: Drawings = { ...ring, n: 2, kind: Uint8Array.of(DrawKind.SHAPE, DrawKind.H), box: Float64Array.of(96, 86, 110, 100, 110, 92.75, 140, 93.25),
    fill: Int32Array.of(-1, 0), stroke: Int32Array.of(0, -1), width: Float32Array.of(0.5, 0), dash: Uint8Array.of(0, 0), cap: Uint8Array.of(0, 0), seq: Int32Array.of(0, 1),
    op: Int32Array.of(0, 1), op2: Int32Array.of(-1, -1), items: { start: Int32Array.of(0, 4, 5), kind: Uint8Array.of(Item.C, Item.C, Item.C, Item.C, Item.L), xy: new Float64Array(40), cmd: new Int32Array(5) } };
  const fresh = [g("p", 88, 97, { sz: 10, bb: [88, 89, 94, 99] }), g("B", 100, 97, { sz: 10, bb: [100, 89, 106, 99] })];
  assert.deepEqual(R.drawnCircled(fresh, wired).map((e) => e.c), ["p", "B"]);   // (its ring on a wire: a circuit's, "Ⓐ 3·0 A")
});
