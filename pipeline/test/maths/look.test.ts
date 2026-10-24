import { test, before } from "node:test";
import assert from "node:assert/strict";
import { startMathJax, STYLE, typeset } from "../../maths/mathjax.ts";
import { places } from "../../maths/places.ts";
import { pointFit, spacingFit } from "../../maths/settings.ts";
import { drawnInk, lookAt, type Ink } from "../../look/formula.ts";
import type { Expect } from "../../maths/tree.ts";

before(() => startMathJax());

/** the printed side as MathJax set it: each glyph where the typeset put it, at `size`, moved along by `shift(k)` */
const expectOf = (tex: string, size: number, shift = (_k: number) => 0): Expect[] =>
  typeset(tex).glyphs.map((g, k) => ({ c: g.c, place: g.place, k, x: g.x * size + shift(k), dy: g.y * size, share: g.s }));
const moved = (ink: Ink, dx: number): Ink => {
  const data = new Uint8Array(ink.w * ink.h);
  for (let y = 0; y < ink.h; y++) for (let x = 0; x < ink.w; x++) if (ink.data[y * ink.w + x] && x + dx >= 0 && x + dx < ink.w) data[y * ink.w + x + dx] = 1;
  return { ...ink, data };
};

test("a formula set as typeset pairs every glyph in its place, none off", () => {
  const tex = "E_{k}=\\dfrac{1}{2}mv^{2}", p = places(expectOf(tex, 12), typeset(tex), 12, 1);
  assert.ok(p.same, JSON.stringify(p.differs));
  assert.ok(p.pairs.every((q) => Math.abs(q.dx) < 1e-9 && (q.dy === null || Math.abs(q.dy) < 1e-9)));
});

test("a script read on the wrong side of its base is set otherwise", () => {
  const p = places(expectOf("x^{2}", 12), typeset("x_{2}"), 12, 1);
  assert.ok(!p.same);
  assert.deepEqual(p.differs.map((d) => d.place).sort(), ["sub", "sup"]);
});

test("the spacing fit finds a relation's wider space and leaves a formula set as the style alone", () => {
  const tex = "v=u+at", t = typeset(tex), at = t.glyphs.findIndex((g) => g.c === "=");
  assert.deepEqual(spacingFit(expectOf(tex, 12), t, 12, STYLE), {});
  const wider = expectOf(tex, 12, (k) => (k === at ? 0.1 * 12 : k > at ? 0.2 * 12 : 0));   // (0.1 em more either side of "=")
  const fit = spacingFit(wider, t, 12, STYLE);
  assert.ok(fit.rel !== undefined && Math.abs(fit.rel - (STYLE.space!.thickmathspace! + 0.1)) < 0.03, JSON.stringify(fit));
});

test("the spacing fit takes a fraction's parts where its baseline has no operator", () => {
  const tex = "\\dfrac{65\\times59}{100}", t = typeset(tex), at = t.glyphs.findIndex((g) => g.c === "×");
  assert.deepEqual(spacingFit(expectOf(tex, 12), t, 12, STYLE), {});
  const wider = expectOf(tex, 12, (k) => (t.glyphs[k]!.place !== "num" ? 0 : k === at ? 0.1 * 12 : k > at ? 0.2 * 12 : 0));   // (Word's spaces round ×)
  const fit = spacingFit(wider, t, 12, STYLE);
  assert.ok(fit.bin !== undefined && Math.abs(fit.bin - (STYLE.space!.mediummathspace! + 0.1)) < 0.03, JSON.stringify(fit));
});

test("the point fit finds the space either side of a formula's decimal points", () => {
  const tex = "v=2{\\cdot}5+0{\\cdot}75", t = typeset(tex), size = 12;
  assert.deepEqual(pointFit(expectOf(tex, size), t, size), {});
  const points = t.glyphs.flatMap((g, k) => (g.c === "⋅" ? [k] : []));   // (each point 0.1 em on, what follows it 0.15)
  const wider = expectOf(tex, size, (k) => points.reduce((d, p) => d + (k === p ? 0.1 : k > p ? 0.15 : 0), 0) * size);
  assert.deepEqual(pointFit(wider, t, size), { dot: [0.1, 0.05] });
});

test("the look passes a formula against itself and a pixel's shift, and fails one missing a glyph", () => {
  const ink = drawnInk(typeset("x+y"), 12);
  assert.ok(lookAt(ink, ink, 12).ok);
  assert.ok(lookAt(moved(ink, 1), ink, 12).ok);
  assert.ok(!lookAt(ink, drawnInk(typeset("x+"), 12), 12).ok);   // (by its height or its ink; the places name the glyph:
  assert.ok(!lookAt(drawnInk(typeset("a+b+c"), 12), drawnInk(typeset("a+c"), 12), 12).ok);   //  maths/places.ts)
  const off = lookAt(drawnInk(typeset("x^{2}+1"), 12), drawnInk(typeset("x_{2}+1"), 12), 12);   // (a script on the wrong side)
  assert.ok(!off.ok && /printed(?: apart|, not drawn)/.test(off.why), off.why);
});

test("the look fails a formula drawn at another size", () => {
  const r = lookAt(drawnInk(typeset("x"), 12), drawnInk(typeset("x"), 18), 12);
  assert.ok(!r.ok && r.tall > 1.3, `${r.why} ${r.tall}`);
});
