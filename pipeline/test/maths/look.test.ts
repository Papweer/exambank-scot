import { test, before } from "node:test";
import assert from "node:assert/strict";
import { startMathJax, STYLE, typeset } from "../../maths/mathjax.ts";
import { byPlace, places } from "../../maths/places.ts";
import { lookByWidths, spacingFit } from "../../maths/settings.ts";
import { metrics } from "../../core/site.ts";
import { drawnInk, lookAt, type Ink } from "../../look/formula.ts";
import type { Expect, MG } from "../../maths/tree.ts";

before(() => startMathJax());

/** the printed side as MathJax set it: each glyph where the typeset put it, at `size`, moved along by `shift(k)` */
const expectOf = (tex: string, size: number, shift = (_k: number) => 0): Expect[] =>
  typeset(tex).glyphs.map((g, k) => ({ c: g.c, place: g.place, k, x: g.x * size + shift(k), dy: g.y * size, share: g.s }));
const moved = (ink: Ink, dx: number): Ink => {
  const data = new Uint8Array(ink.w * ink.h);
  for (let y = 0; y < ink.h; y++) for (let x = 0; x < ink.w; x++) if (ink.data[y * ink.w + x] && x + dx >= 0 && x + dx < ink.w) data[y * ink.w + x + dx] = 1;
  return { ...ink, data };
};

test("arrows over letters count by their heads, their shafts crossing (old Higher 2014 scheme Q4's OB.OD), and say nothing along", () => {
  const over = (c: string, x: number) => ({ c, x, y: 0, s: 1, place: "over" });
  assert.deepEqual(byPlace([over("←", 0), over("←", 12), over("→", 10), over("→", 22)], 10).get("over")!.map((g) => g.c), ["→", "→"]);
});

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

test("two bars side by side stay two, a bar's pieces one; a combining hat and MathJax's are one (old AH Chemistry 2010 Q23's ‖, AH Statistics 2023's p̂)", () => {
  const at = (x: number, c = "|") => ({ c, x, y: null, s: null, place: "" });
  assert.equal(byPlace([at(0), at(1.44)], 10).get("")!.length, 2);
  assert.equal(byPlace([at(0), at(0.1)], 10).get("")!.length, 1);
  assert.equal(byPlace([at(0, "\u0302")], 10).get("")![0]!.c, byPlace([at(0, "ˆ")], 10).get("")![0]!.c);
});

test("each fraction's denominator has its own shift: one set lower is no glyph off (old Higher 2010 scheme Q7)", () => {
  const tex = "\\dfrac{a}{2}=\\frac{1}{3}", ex = expectOf(tex, 10).map((e) => (e.place === "den" ? { ...e, dy: e.dy === null ? null : e.dy + (e.c === "2" ? 4 : 1) } : e));
  const p = places(ex, typeset(tex), 10, 1);
  assert.ok(p.pairs.every((q) => q.dy === null || Math.abs(q.dy) < 1e-6), JSON.stringify(p.pairs));
});

test("an unnamed font's look is whose widths its letters print on", () => {
  const on = (face: string, text: string) => [...text].map((c) => { const m = metrics(face), w = (m.adv[c]! / m.upem) * 11; return { c, size: 11, box: [0, 0, w, 11] }; }) as unknown as MG[];
  assert.equal(lookByWidths(on("Regular", "livestock")), "sans");
  assert.equal(lookByWidths(on("SerifRegular", "livestock")), "serif");
  assert.equal(lookByWidths(on("Regular", "mass").slice(0, 3)), null);           // (too few to tell)
  assert.equal(lookByWidths([...on("Regular", "lives"), ...on("SerifRegular", "tock")]), null);   // (a mix)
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

test("the spacing fit: each fraction's part apart: the gap between two fractions is no space round a sign", () => {
  const tex = "\\dfrac{a}{b}=\\dfrac{c}{8\\times9}", t = typeset(tex), eq = t.glyphs.findIndex((g) => g.c === "=");
  const wider = expectOf(tex, 12, (k) => (k > eq ? 1.2 * 12 : 0));   // (all that follows the "=" printed further on: its own gap, no ×'s)
  const fit = spacingFit(wider, t, 12, STYLE);
  assert.equal(fit.bin, undefined, JSON.stringify(fit));
});

test("the spacing fit: a minus after a comma is its number's own, no operator whose gap measures the rest", () => {
  const tex = "(2,-0\\cdot49)", t = typeset(tex), at = t.glyphs.findIndex((g) => g.c === "−");
  assert.ok(at > 0);
  assert.deepEqual(spacingFit(expectOf(tex, 12, (k) => (k === at ? 0.3 * 12 : k > at ? 0.6 * 12 : 0)), t, 12, STYLE), {});   // (TeX sets none: a gap there sets no bin)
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
