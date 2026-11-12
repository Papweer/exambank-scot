import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../core/root.ts";
import { drawn, forgetTypesets, sized, startMathJax, STYLE, typeset, type Typeset } from "../../maths/mathjax.ts";
import { offLine } from "../../maths/places.ts";

const GLYPHS = JSON.parse(fs.readFileSync(path.join(ROOT, "shared", "mathjax", "glyphs.json"), "utf8"));
const glyph = (t: Typeset, c: string) => t.glyphs.find((g) => g.c === c)!;
const shape = (t: Typeset) => JSON.stringify([t.w, t.h, t.d, t.glyphs, t.rules]);

before(() => startMathJax());

test("a vector's arrow as tall as it is printed (vec), its foot 0.88 em up, as wide as its letters; a formula after it the font's again", () => {
  const tex = "\\overrightarrow{\\mathrm{PQ}}", plain = typeset(tex), small = typeset(tex, { vec: 0.14 });
  assert.ok(Math.abs(small.h - 1.1) < 0.02 && small.w < plain.w - 0.2, `${small.h} ${small.w} ${plain.w}`);
  forgetTypesets();
  assert.equal(shape(typeset(tex)), shape(plain));
});

test("a display fraction's own numerator and denominator shifts (n1, d1) move its parts, each by what it differs from the style's; the next formula the style's again", () => {
  const tex = "\\dfrac{a}{b}", plain = typeset(tex), own = typeset(tex, { n1: 0.9, d1: 1.0 }), y = (t: Typeset, c: string) => glyph(t, c).y;
  const n1 = STYLE.params?.num1 ?? 0.676, d1 = STYLE.params?.denom1 ?? 0.686;   // (a denominator raised no nearer its bar than TeX's gap)
  assert.ok(Math.abs((y(plain, "𝑎") - y(own, "𝑎")) - (0.9 - n1)) < 1e-3, `${y(plain, "𝑎")} ${y(own, "𝑎")}`);
  assert.ok(Math.abs((y(own, "𝑏") - y(plain, "𝑏")) - (1.0 - d1)) < 1e-3, `${y(plain, "𝑏")} ${y(own, "𝑏")}`);
  forgetTypesets();
  assert.equal(shape(typeset(tex)), shape(plain));
});

test("a style set again typesets as it did the first time", () => {
  const tex = "E=\\dfrac{1}{2}mv^{2}+\\sqrt{x}", first = shape(typeset(tex));
  const other = { ...STYLE, params: { ...STYLE.params, num1: 0.9, sup1: 0.5 }, surd: { floor: 1.2, over: 0.3, foot: 0.2, left: 0.1, inside: 0.7, end: 0.1 }, space: { thickmathspace: 0.5 } };
  forgetTypesets();
  assert.notEqual(shape(typeset(tex, {}, other)), first);
  forgetTypesets();
  assert.equal(shape(typeset(tex, {}, { ...STYLE })), first);
});

test("a radical's bar stands at MathType's floor over a short radicand, its gap over a tall one's top; a power under it as high as on a line", () => {
  const top = (tex: string) => -Math.min(...typeset(tex).rules.filter((r) => r.place === "rad").map((r) => r.y)), surd = STYLE.surd!;   // (over a
                                                      //  fraction's bar there)
  assert.ok(Math.abs(top("\\sqrt{3}") - top("\\sqrt{y}")) < 1e-6, `${top("\\sqrt{3}")} ${top("\\sqrt{y}")}`);   // (one bar height)
  assert.ok(Math.abs(top("\\sqrt{3}") - surd.floor) < 0.02, `${top("\\sqrt{3}")}`);
  const tall = typeset("\\dfrac{1}{2}"), over = top("\\sqrt{\\dfrac{1}{2}}") - tall.h;
  assert.ok(Math.abs(over - surd.over) < 0.02, `${over}`);
  const two = (tex: string) => typeset(tex).glyphs.find((g) => g.c === "2")!.y;
  assert.ok(Math.abs(two("\\sqrt{x^{2}}") - two("x^{2}")) < 1e-6 && Math.abs(two("\\dfrac{1}{x^{2}}") - two("\\dfrac{x^{2}}{1}") - (typeset("\\dfrac{1}{x^{2}}").glyphs.find((g) => g.c === "𝑥")!.y - typeset("\\dfrac{x^{2}}{1}").glyphs.find((g) => g.c === "𝑥")!.y)) < 1e-6);
});

test("a radical stands by its ink: what it holds and an operand before it from the sign's left ink, its outline at every height", () => {
  const surd = STYLE.surd!, sign = (tex: string) => typeset(tex).glyphs.find((g) => g.c === "√")!;
  const gap = (tex: string, c: string, inside: number) => typeset(tex, {}, { ...STYLE, surd: { ...surd, inside } }).glyphs.find((g) => g.c === c)!.x;
  assert.ok(Math.abs(gap("\\sqrt{3}", "3", 0.8) - gap("\\sqrt{3}", "3", 0.7) - 0.1) < 1e-6);
  const at = (tex: string, c: string) => { const t = typeset(tex); return t.glyphs.find((g) => g.c === c)!.x - sign(tex).x; };
  assert.notEqual(at("\\sqrt{3}", "3"), at("\\sqrt{(}", "("));   // (each by its first glyph's bearing, no fixed box)
  const left = (l: number) => typeset("3\\sqrt{x}", {}, { ...STYLE, surd: { ...surd, left: l } }).glyphs.find((g) => g.c === "√")!.x;
  assert.ok(Math.abs(left(0.2) - left(0.1) - 0.1) < 1e-6);
  const beside = (l: number) => typeset("x+\\sqrt{x}", {}, { ...STYLE, surd: { ...surd, left: l } }).glyphs.find((g) => g.c === "√")!.x;
  assert.ok(Math.abs(beside(0.2) - beside(0.1)) < 1e-6);   // (after an operator: its own)
  const index = (share: number, up: number) => { const t = typeset("\\sqrt[3]{x}", {}, { ...STYLE, surd: { ...surd, index: [surd.index![0], up, share] } }); return t.glyphs.find((g) => g.c === "3")!; };
  assert.ok(index(0.8, 0.5).s > index(0.5, 0.5).s, "its size");
  assert.ok(index(0.5, 0.6).y < index(0.5, 0.4).y, "its height");
  const bar = (tex: string, end: number) => typeset(tex, {}, { ...STYLE, surd: { ...surd, end } }).w;
  assert.ok(Math.abs(bar("\\sqrt{3}", 0.2) - bar("\\sqrt{3}", 0.1) - 0.1) < 1e-6);
  const widths = ["\\sqrt{3}", "\\sqrt{\\dfrac{1}{2}}", "\\sqrt{\\dfrac{\\dfrac{1}{2}}{3}}"].map((tex) => /<path[^>]*data-c="221A"[^>]*d="([^"]*)"/.exec(typeset(tex).svg)![1]!);
  for (const p of widths) assert.equal(Math.max(...[...p.matchAll(/[ML](-?\d+)/g)].map((m) => Number(m[1]))), 652, p);   // (no wider for being taller)
});

test("a function's name set by its ink (fn) both sides, after a script too; before a bracket by the bracket's ink", () => {
  const at = (tex: string, c: string, fn: number) => typeset(tex, {}, { ...STYLE, fn }).glyphs.find((g) => g.c === c)!.x;
  assert.ok(Math.abs(at("2\\sin x", "𝑥", 0.3) - at("2\\sin x", "𝑥", 0.2) - 0.2) < 1e-6);   // (both sides)
  assert.ok(Math.abs(at("2\\sin x", "s", 0.3) - at("2\\sin x", "s", 0.2) - 0.1) < 1e-6);
  assert.ok(Math.abs(at("x+\\sin x", "s", 0.3) - at("x+\\sin x", "s", 0.2)) < 1e-6);   // (after an operator: its own)
  assert.ok(Math.abs(at("x^{2}\\sin x", "s", 0.3) - at("x^{2}\\sin x", "s", 0.2) - 0.1) < 1e-6);   // (after a script too)
  assert.ok(Math.abs(at("\\sin(x)", "(", 0.3) - at("\\sin(x)", "(", 0.2)) < 1e-6);
  assert.ok(Math.abs(at("\\sin 3", "3", 0.2) - at("\\sin x", "𝑥", 0.2)) > 1e-3);      // (by the argument's bearing)
});

test("a pile's rows stay as far apart as it says, matrix_row or no: a column vector set by its printed pitch (old Higher Maths 2013 scheme Q24's)", () => {
  const ys = (tex: string) => [...new Set(typeset(tex).glyphs.filter((g) => g.place.startsWith("row")).map((g) => g.y))].sort((a, b) => a - b);
  const pitch = (tex: string) => { const y = ys(tex); return y[1]! - y[0]!; };
  assert.ok(Math.abs(pitch("\\left(\\begin{gathered}1\\\\[-0.13em]2\\end{gathered}\\right)") - 1.17) < 0.01);
  assert.ok(Math.abs(pitch("\\left(\\begin{gathered}1\\\\[0.49em]2\\end{gathered}\\right)") - 1.79) < 0.01);
});

test("a matrix's rows matrix_row apart past their struts: 1.5 em baseline to baseline at MathType's 0.5", () => {
  const ys = (st: typeof STYLE) => typeset("\\begin{pmatrix}2 & 0 \\\\ 1 & 3\\end{pmatrix}", {}, st).glyphs.filter((g) => g.place.startsWith("row")).map((g) => g.y);
  const pitch = (st: typeof STYLE) => Math.max(...ys(st)) - Math.min(...ys(st));
  assert.ok(Math.abs(pitch({ ...STYLE, matrix_row: 0.5 }) - 1.5) < 1e-6, `${pitch({ ...STYLE, matrix_row: 0.5 })}`);
  assert.ok(Math.abs(pitch({ ...STYLE, matrix_row: 0.7 }) - 1.7) < 1e-6);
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

test("fs sizes a fraction set in the line's parts only: a script's fraction, a script in a part and a display fraction as they are", () => {
  const tex = "x^{\\frac{1}{2}}+\\frac{a^{b}}{c}", plain = typeset(tex, { ss: 0.5 }), own = typeset(tex, { ss: 0.5, fs: 0.7 });
  const s = (t: Typeset, c: string, v: number) => assert.ok(Math.abs(glyph(t, c).s - v) < 1e-3, `${c} ${glyph(t, c).s}`);
  s(plain, "𝑎", 0.5); s(plain, "𝑐", 0.5);
  s(own, "𝑎", 0.7); s(own, "𝑐", 0.7);
  s(own, "𝑏", glyph(plain, "𝑏").s);                          // (level 2: ss², to MathJax's least)
  s(own, "1", glyph(plain, "1").s);                          // (a fraction in a script: level 2 too)
  s(typeset("\\dfrac{a}{c}", { ss: 0.5, fs: 0.7 }), "𝑎", 1);
});

test("a decimal in a script is the script's size, as its neighbours are: the point spaced apart from its digits stays in the script", () => {
  const sizes = (tex: string, own = {}) => typeset(tex, own).glyphs.filter((g) => /[0-9.]/.test(g.c)).map((g) => g.s);
  for (const tex of ["e^{0.43t}", "z_{0.975}", "z_{0.\ufe00975}", "e^{-0.124t}"]) {
    const size = typeset(tex).glyphs.find((g) => /[a-zt\u2212]/.test(g.c) && g.s < 1)?.s ?? sizes("x^{4}")[0]!;
    assert.deepEqual([...new Set(sizes(tex))], [size], tex);
  }
  assert.deepEqual([...new Set(sizes("x_{a_{0.5}}"))], [...new Set(sizes("x_{a_{5}}"))]);   // (a script's script the same)
  assert.equal(sizes("e^{0.43t}", { num: 1 })[0]! < 1, true);   // (digits drawn at their own share in a script too)
  assert.deepEqual([...new Set(sizes("1.5x"))], [1]);           // (a line's as it was)
});

test("a point is drawn on its face's advance, a variant on its own; an operator dot spaced as printed", () => {
  const step = (tex: string, c: string, own = {}) => { const t = typeset(tex, own); return glyph(t, "5").x - glyph(t, c).x; };
  const n = STYLE.number!, near = (got: number, want: number, what: string) => assert.ok(Math.abs(got - want) < 1e-3, `${what}: ${got} ${want}`);
  near(step("1.5", "."), 0.302 * n, "Trebuchet 2010's full stop");
  near(step("1.\uFE005", "."), 0.25 * n, "Times New Roman's");
  near(step("1.\uFE015", "."), 0.367 * n, "Trebuchet MS's");
  near(step("1{·}5", "·"), 0.367 * n, "the house middle dot");
  near(step("1{·}5", "·", { digits: "serif" }), 0.333 * n, "Times New Roman's middle dot");
  near(step("1{·\uFE00}5", "·"), 0.302 * n, "a middle dot on a full stop's advance");
  near(step("1{·\uFE00}5", "·", { digits: "serif" }), 0.25 * n, "on Times New Roman's");
  const power = (tex: string) => { const t = typeset(tex); return glyph(t, "2").x - glyph(t, ".").x; };
  near(power("1.︀^{2}") - power("1.^{2}"), (0.25 - 0.302) * n, "a script on a variant: on the point's advance, no selector's");
  const ARGS: Record<string, string> = { M: "xy", L: "xy", T: "xy", H: "x", V: "y", Q: "xyxy", S: "xyxy", C: "xyxyxy", Z: "" };
  const xs = (p: string) => {                       // (a path's x's, by its commands' arguments)
    let cmd = "M", k = 0;
    return [...p.matchAll(/([MLTHVQSCZ])|(-?[\d.]+)/g)].flatMap((m) => {
      if (m[1]) { cmd = m[1]; k = 0; return []; }
      return ARGS[cmd]![k++ % ARGS[cmd]!.length] === "x" ? [+m[2]!] : [];
    });
  };
  const bearings = (c: string) => { const [, , w, o] = GLYPHS.normal[c.codePointAt(0)!], x = xs(o.p); return [Math.min(...x) / 1000, w - Math.max(...x) / 1000]; };
  const [lsb, rsb] = bearings("⋅"), [b0, a0] = STYLE.ink!["⋅"]!;
  for (const d of ["1", "4"]) {                     // (MathType's operator dot: by its ink, whatever the digit's bearings)
    const t = typeset(`${d}\\cdot 5`);
    near(glyph(t, "⋅").x - typeset(d).w, b0 - bearings(d)[1]! - lsb!, `⋅ after ${d}`);
    near(glyph(t, "5").x - glyph(t, "⋅").x - GLYPHS.normal[0x22C5][2], a0 - rsb! - bearings("5")[0]!, `5 after ⋅`);
  }
  const [wb, wa] = STYLE.cdot!["·"]!, t = typeset("1·5");   // (Word's dot: on its box)
  near(glyph(t, "·").x - typeset("1").w, wb, "· before");
  near(glyph(t, "5").x - glyph(t, "·").x - typeset("{·}").w, wa, "· after");
  assert.equal(typeset("a\\cdot b").glyphs.length, 3);   // (no point there: spaced all the same)
});

test("a tall bracket round a line is its glyph stretched to MathType's reach, spaced as what it holds; taller ones are pieces", () => {
  const boxed = { ...STYLE, bracket: undefined }, line = typeset("x\\left(y\\right)z", {}, boxed), plain = typeset("x(y)z", {}, boxed), at = (t: Typeset, c: string) => glyph(t, c).x;
  assert.deepEqual(line.glyphs.map((g) => g.c), plain.glyphs.map((g) => g.c));   // (its normal glyph, not pieces)
  const [, o] = STYLE.stretch_pad!.open!, [cb, ca] = STYLE.stretch_pad!.close!;   // (no thin space either side: MathType's spaces)
  assert.ok(Math.abs(at(line, "(") - at(plain, "(")) < 1e-3 && Math.abs(at(line, "𝑦") - at(plain, "𝑦") - o) < 1e-3, "opening");
  assert.ok(Math.abs(at(line, ")") - at(plain, ")") - o - cb) < 1e-3 && Math.abs(at(line, "𝑧") - at(plain, "𝑧") - o - cb - ca) < 1e-3, "closing");
  const stretch = Number(/scale\(1 ([\d.]+)\)/.exec(line.svg)?.[1]), strut = STYLE.strut!, a = 0.25;
  assert.ok(Math.abs(stretch - (2 * Math.max(strut[0] - a, strut[1] + a) + 2 * STYLE.fence!) / GLYPHS.delimiters["40"].sizes[0]) < 1e-3, String(stretch));
  assert.ok(Math.abs(line.h - (a + (2 * Math.max(strut[0] - a, strut[1] + a) + 2 * STYLE.fence!) / 2)) < 0.01, `its height ${line.h}`);
  assert.ok(typeset("\\left(\\dfrac{\\dfrac{a}{b}}{c}\\right)").glyphs.some((g) => g.c === "⎛"));
});

test("brackets set by their ink (style.bracket): a neighbour with more side bearing set nearer; beside a fraction the stretched bracket's own pad", () => {
  const boxed = { ...STYLE, bracket: undefined }, at = (t: Typeset, c: string) => glyph(t, c).x;
  const one = typeset("3(1)"), two = typeset("3(2)"), b1 = typeset("3(1)", {}, boxed), b2 = typeset("3(2)", {}, boxed);
  assert.ok(Math.abs(at(b1, "1") - at(b2, "2")) < 1e-3, "on their boxes: the digit after the bracket at one place");
  assert.ok(at(one, "1") < at(two, "2") - 0.02, `by ink: "1" (wide bearings) nearer the bracket than "2": ${at(one, "1")} ${at(two, "2")}`);
  const frac = "\\left(\\dfrac{a}{b}\\right)", close = (t: Typeset) => Math.max(...t.glyphs.filter((g) => "⎞⎠⎟)".includes(g.c)).map((g) => g.x));
  assert.ok(Math.abs(close(typeset(frac)) - close(typeset(frac, {}, boxed))) < 1e-3, "a fraction inside: as on its boxes");
});

test("operators set by their ink (style.op_ink): an operand with more side bearing set nearer; a unary sign as it was", () => {
  const ink = { ...STYLE, op_ink: { "+": [0.2, 0.2] as [number, number] } }, at = (t: Typeset, c: string) => glyph(t, c).x;
  const one = typeset("1+3", {}, ink), two = typeset("2+3", {}, ink), b1 = typeset("1+3"), b2 = typeset("2+3");
  assert.ok(Math.abs(at(b1, "+") - at(b2, "+")) < 1e-3, "on their boxes: the + at one place");
  assert.ok(at(one, "+") < at(two, "+") - 0.02, `by ink: after "1" (wide bearings) nearer: ${at(one, "+")} ${at(two, "+")}`);
  const u = typeset("(+3)", {}, ink), ub = typeset("(+3)");
  assert.ok(Math.abs(at(u, "3") - at(ub, "3")) < 1e-3, "a sign after an opening bracket: unary, as it was");
});

test("a tall bracket's pieces placed as one (its extender in a viewport of its own); an operator off its gaps' middle by its document's op_shift", () => {
  const t = typeset("\\left(\\dfrac{\\dfrac{1}{2}}{\\dfrac{3}{4}}\\right)"), at = (cs: string) => t.glyphs.filter((g) => cs.includes(g.c)).map((g) => g.x);
  for (const cs of ["⎛⎜⎝", "⎞⎟⎠"]) { const xs = at(cs); assert.ok(xs.length === 3 && Math.max(...xs) - Math.min(...xs) < 1e-3, `${cs}: ${xs}`); }
  const shifted = { ...STYLE, op_shift: { "=": 0.03 } }, a = typeset("x=y", {}, shifted), b = typeset("x=y");
  assert.ok(Math.abs(glyph(a, "=").x - glyph(b, "=").x - 0.03) < 1e-3 && Math.abs(glyph(a, "𝑦").x - glyph(b, "𝑦").x) < 1e-3, "= moved right, y where it was");
  assert.ok(Math.abs(glyph(typeset("-y", {}, { ...STYLE, op_shift: { "−": 0.03 } }), "𝑦").x - glyph(typeset("-y"), "𝑦").x) < 1e-3, "a unary minus: not moved");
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

test("mathjax: the bracket, bar and big-operator heights the printer sizes by, measured from the tuned font", () => {
  const { delims, ops } = drawn();
  for (const d of ["[", "|"] as const) {
    const h = ["", "\\big", "\\Big", "\\bigg", "\\Bigg"].map((s) => delims[d][s]!);
    assert.ok(h.every((v, i) => i === 0 || v > h[i - 1]!), `${d}: ${h}`);   // (each fixed size taller than the last)
    assert.ok(Math.abs(h[1]! - 1.2) < 0.01, `${d} \\big: ${h[1]}`);         // (TeX's \big: 1.2 em)
  }
  for (const [name, [text, display]] of Object.entries(ops)) assert.ok(text < display, `${name}: ${text} ${display}`);
});

test("a tall ∫ is drawn of Symbol's pieces at its height, its stem as thin at any height; the 18 pt sign stays one glyph", () => {
  const stack = (em: number) => typeset(`\\mathop{\\tallint{${em.toFixed(2)}}}`);
  for (const em of [2, 3, 4]) {
    const t = stack(em);
    assert.ok(["⌠", "⌡"].every((c) => glyph(t, c)), `${em} em: both hooks`);
    assert.ok(Math.abs(t.h + t.d - em) < 0.02, `${em} em drawn ${t.h + t.d}`);
    assert.ok(!glyph(t, "∫"));
  }
  assert.ok(glyph(typeset("\\mathop{\\displaystyle\\int}"), "∫"));
  assert.ok(Math.abs(drawn().ops["\\int"]![1] - 1.526) < 0.001);
  const after = (tex: string, c: string) => glyph(typeset(tex), c).x;
  const gap = "{}\\kern0.04em", WIDTH = 0.686;
  for (const [next, c] of [["x", "𝑥"], ["2", "2"], ["e^{x}", "𝑒"], ["\\left(x\\right)", "("]] as const)
    assert.ok(Math.abs(after(`\\mathop{\\tallint{3.00}\\kern0.08em}\\limits_{0}^{1}${gap}${next}`, c) - (WIDTH + 0.2)) < 0.005, `after it: ${next}`);
  const fraction = typeset("\\mathop{\\tallint{3.00}\\kern0.08em}\\limits_{0}^{1}\\kern-0.115em\\dfrac{1}{x}").rules[0]!;
  assert.ok(Math.abs(fraction.x - (WIDTH + 0.2)) < 0.005, `a fraction's bar: ${fraction.x}`);
  assert.ok(Math.abs(after("\\mathop{\\tallint{3.00}\\kern-0.03em}\\nolimits_{0}^{1}", "1") - WIDTH) < 0.005, "limits beside it start at its edge");
  for (const em of [2.4, 3, 3.6]) {                  // (baselines as far inside it at any height)
    const t = typeset(`\\mathop{\\tallint{${em.toFixed(2)}}\\kern-0.03em}\\nolimits_{0}^{1}`), top = glyph(t, "⌠").y - GLYPHS.normal[0x2320][0], foot = glyph(t, "⌡").y + GLYPHS.normal[0x2321][1];
    assert.ok(Math.abs(glyph(t, "1").y - (top + 0.33)) < 0.01, `${em}: its upper limit ${glyph(t, "1").y - top}`);
    assert.ok(Math.abs(foot - glyph(t, "0").y - 0.09) < 0.01, `${em}: its lower limit ${foot - glyph(t, "0").y}`);
  }
});

test("a text-size ∫ printed in Symbol is Symbol's at its size, its stem as the display one's; Termes's stays for \\textstyle", () => {
  const height = (tex: string) => { const t = typeset(tex); return t.h + t.d; };
  assert.ok(Math.abs(drawn().symint - 1.017) < 0.002);
  assert.ok(Math.abs(height("\\symint{1.40}") - 1.40 * drawn().symint) < 0.005);
  assert.ok(Math.abs(height("\\textstyle\\int") - 1.188) < 0.002);
});

test("a formula's glyphs all under where MathJax sets them stand off its line; a fraction's parts moving apart cancel (offLine)", () => {
  const glyph = (c: string, place: string, y: number) => ({ c, place, x: 0, y, s: 1 });
  const printed = (ys: [string, string, number][]) => ys.map(([c, place, dy], k) => ({ c, place, x: k, dy, k, share: 1 })) as unknown as Parameters<typeof offLine>[0];   // (pt; MathJax's in em)
  const drawn = (ys: [string, string, number][], h: number, d: number) => ({ h, d, glyphs: ys.map(([c, place, y]) => glyph(c, place, y)) }) as unknown as Parameters<typeof offLine>[1];
  const underLine = drawn([["1", "num", -0.5], ["2", "den", 2 / 3]], 1.2, 1);
  assert.equal(offLine(printed([["1", "num", 0], ["2", "den", 14]]), underLine, 12, { h: 8, d: 18 }), 6);
  assert.equal(offLine(printed([["1", "num", 0], ["2", "den", 14]]), underLine, 12, { h: 16, d: 18 }), 0);   // (its box stayed: only its glyphs moved)
  assert.equal(offLine(printed([["1", "num", -9], ["2", "den", 9]]), drawn([["1", "num", -7 / 12], ["2", "den", 7 / 12]], 1, 1), 12, { h: 13, d: 13 }), 0);
});
