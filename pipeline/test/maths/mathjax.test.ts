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

test("a letter's advance holds no italic correction; a subscript starts at its base's advance, a superscript after its italic correction", () => {
  const file = path.join(ROOT, "shared", "mathjax", "advances.json");
  const tuned = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {}, sub = tuned.sub ?? {}, sup = tuned.sup ?? {};
  const code = (b: string) => String(0x1D44E + b.charCodeAt(0) - 0x61);          // (its mathematical italic: MathJax's)
  const at = (b: string, script: string, shift: Record<string, number>) => glyph(typeset(`${b}${script}{2}`), "2").x - typeset(b).w - (shift[code(b)] ?? 0);
  assert.ok(Math.abs(typeset("f").w - 0.278) < 1e-9, `${typeset("f").w}`);
  for (const b of ["x", "v", "f"]) assert.ok(Math.abs(at(b, "_", sub)) < 1e-9, `${b}: ${at(b, "_", sub)}`);
  assert.ok(at("f", "^", sup) > at("x", "^", sup) + 0.05, `${at("f", "^", sup)} ${at("x", "^", sup)}`);   // (f's correction 0.15 em, x's none)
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

test("dot spaces a decimal point between digits by its place's em, a number's own point too, and nothing else", () => {
  const at = (t: Typeset, c: string, k = 0) => t.glyphs.filter((g) => g.c === c)[k]!.x;
  for (const tex of ["1{\\cdot}5", "1.5"]) {
    const plain = typeset(tex), spaced = typeset(tex, { dot: [0.1, 0.05] }), p = tex.includes(".") ? "." : "⋅";
    assert.ok(Math.abs(at(spaced, p) - at(plain, p) - 0.1) < 1e-3 && Math.abs(at(spaced, "5") - at(plain, "5") - 0.15) < 1e-3, tex);
  }
  const s0 = typeset("x_{1{\\cdot}5}"), s1 = typeset("x_{1{\\cdot}5}", { dot: [0.1, 0] }), share = glyph(s0, "1").s;
  assert.ok(Math.abs(at(s1, "⋅") - at(s0, "⋅") - 0.1 * share) < 1e-3, "in a script, its em");
  const other = "a{\\cdot}b+x\\cdot5";              // (no point between digits: as it was)
  assert.equal(shape(typeset(other, { dot: [0.1, 0.05] })), shape(typeset(other)));
});

test("a tall bracket round a line is its glyph stretched to MathType's reach, spaced as what it holds; taller ones are pieces", () => {
  const line = typeset("x\\left(y\\right)z"), plain = typeset("x(y)z"), at = (t: Typeset, c: string) => glyph(t, c).x;
  assert.deepEqual(line.glyphs.map((g) => g.c), plain.glyphs.map((g) => g.c));   // (its normal glyph, not pieces)
  const [, o] = STYLE.stretch_pad!.open!, [cb, ca] = STYLE.stretch_pad!.close!;   // (no thin space either side: MathType's spaces)
  assert.ok(Math.abs(at(line, "(") - at(plain, "(")) < 1e-3 && Math.abs(at(line, "𝑦") - at(plain, "𝑦") - o) < 1e-3, "opening");
  assert.ok(Math.abs(at(line, ")") - at(plain, ")") - o - cb) < 1e-3 && Math.abs(at(line, "𝑧") - at(plain, "𝑧") - o - cb - ca) < 1e-3, "closing");
  const stretch = Number(/scale\(1 ([\d.]+)\)/.exec(line.svg)?.[1]), strut = STYLE.strut!, a = 0.25;
  assert.ok(Math.abs(stretch - (2 * Math.max(strut[0] - a, strut[1] + a) + 2 * STYLE.fence!) / GLYPHS.delimiters["40"].sizes[0]) < 1e-3, String(stretch));
  assert.ok(Math.abs(line.h - (a + (2 * Math.max(strut[0] - a, strut[1] + a) + 2 * STYLE.fence!) / 2)) < 0.01, `its height ${line.h}`);
  assert.ok(typeset("\\left(\\dfrac{\\dfrac{a}{b}}{c}\\right)").glyphs.some((g) => g.c === "⎛"));
});

test("a fraction's bar over its parts by frac.over; beside it more space by its neighbour's class, none at a row's end", () => {
  const f = STYLE.frac!, plain = { ...STYLE, frac: { over: 0.1, ord: 0, rel: 0, bin: 0 } }, bar = (t: Typeset) => t.rules[0]!;
  const gaps = (tex: string) => { const a = typeset(tex), b = typeset(tex, {}, plain); return [bar(a).x - bar(b).x, bar(a).w - bar(b).w, a.w - b.w]; };
  const near = (got: number[], want: number[]) => assert.ok(got.every((v, i) => Math.abs(v - want[i]!) < 1e-3), `${got} against ${want}`);
  near(gaps("x\\dfrac{a}{b}y"), [f.ord!, 2 * (f.over! - 0.1), 2 * f.ord! + 2 * (f.over! - 0.1)]);
  near(gaps("v=\\dfrac{a}{b}=c"), [f.rel!, 2 * (f.over! - 0.1), 2 * f.rel! + 2 * (f.over! - 0.1)]);
  near(gaps("V=-\\dfrac{a}{b}"), [f.ord!, 2 * (f.over! - 0.1), f.ord! + 2 * (f.over! - 0.1)]);   // (a unary minus: no operator)
  near(gaps("2+\\dfrac{a}{b}+3"), [f.bin!, 2 * (f.over! - 0.1), 2 * f.bin! + 2 * (f.over! - 0.1)]);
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
