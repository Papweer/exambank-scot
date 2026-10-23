import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../core/root.ts";
import { forgetTypesets, sized, startMathJax, STYLE, typeset, type Typeset } from "../../maths/mathjax.ts";

const GLYPHS = JSON.parse(fs.readFileSync(path.join(ROOT, "shared", "mathjax", "glyphs.json"), "utf8"));
const glyph = (t: Typeset, c: string) => t.glyphs.find((g) => g.c === c)!;
const shape = (t: Typeset) => JSON.stringify([t.w, t.h, t.d, t.glyphs, t.rules]);

before(() => startMathJax());

test("a style set again typesets as it did the first time", () => {
  const tex = "E=\\dfrac{1}{2}mv^{2}+\\sqrt{x}", first = shape(typeset(tex));
  const other = { ...STYLE, params: { ...STYLE.params, num1: 0.9, sup1: 0.5 }, surd_gap: 0.3, space: { thickmathspace: 0.5 } };
  forgetTypesets();
  assert.notEqual(shape(typeset(tex, {}, other)), first);
  forgetTypesets();
  assert.equal(shape(typeset(tex, {}, { ...STYLE })), first);
});

test("letters have no italic correction: f as wide as its advance, its power as far after it as after x", () => {
  const f = typeset("f"), gap = (base: string) => glyph(typeset(`${base}^{2}`), "2").x - typeset(base).w;
  assert.ok(Math.abs(f.w - 0.278) < 1e-9, `${f.w}`);
  assert.ok(Math.abs(gap("f") - gap("x")) < 1e-9, `${gap("f")} ${gap("x")}`);
  assert.ok(Math.abs(typeset("V").w - 0.611) < 1e-9);
});

test("both digit faces at the formula's number share: full size with num 1", () => {
  const house = typeset("1", { num: 1 }), serif = typeset("1", { num: 1, digits: "serif" });   // (MathJax's SVG rounds)
  assert.ok(Math.abs(house.h - GLYPHS.normal["49"][0] / GLYPHS.number) < 1e-3, `${house.h}`);   // (MathJax's SVG
  assert.ok(Math.abs(serif.h - 0.676) < 1e-3, `${serif.h}`);    // (Termes's own 1)    // (Termes's own 1)
  assert.ok(Math.abs(typeset("1", { digits: "serif" }).h - 0.676 * GLYPHS.number) < 1e-3);
});

test("ss2 sizes the second level of scripts only", () => {
  const plain = typeset("x^{a^{b}}", { ss: 0.6 }), two = typeset("x^{a^{b}}", { ss: 0.6, ss2: 0.3 });
  const s = (t: Typeset, c: string, v: number) => assert.ok(Math.abs(glyph(t, c).s - v) < 1e-3, `${c} ${glyph(t, c).s}`);
  s(plain, "𝑎", 0.6); s(two, "𝑎", 0.6);
  s(plain, "𝑏", 0.4);                                          // (MathJax's least: 0.6² is under it)
  s(two, "𝑏", 0.3);
});

test("places, TeX's errors, and sizes", () => {
  const t = typeset("\\dfrac{a}{b_{1}}+\\sqrt[3]{c}");
  assert.deepEqual(t.glyphs.map((g) => [g.c, g.place]), [["𝑎", "num"], ["𝑏", "den"], ["1", "den/sub"], ["+", ""], ["√", "rad"], ["3", "idx"], ["𝑐", "rad"]]);
  assert.equal(t.rules.length >= 1, true);
  const bad = typeset("\\foo x");
  assert.equal(bad.ok, false);
  assert.equal(bad.error, "Undefined control sequence \\foo");
  const s = sized(t, 12, 1.25);
  assert.ok(Math.abs(s.w - t.w * 12) < 1e-9 && Math.abs(s.h - t.h * 15) < 1e-9);
  assert.match(s.svg, /^<svg preserveAspectRatio="none" /);
  assert.equal(sized(t, 12).svg, t.svg);
});
