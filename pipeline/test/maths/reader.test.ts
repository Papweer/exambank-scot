import { test } from "node:test";
import assert from "node:assert/strict";
import type { Box } from "../../core/geom.ts";
import { print } from "../../maths/latex.ts";
import { bar, IT, MTX, read, SANS, stroke, SYM, TEXT, TEXT_IT, UP, word, type D, type G } from "./page.ts";
import { width } from "../text/glyphs.ts";

const texts = (gs: G[], ds = [] as Parameters<typeof read>[1], size = 11) => read(gs, ds, size).map((f) => f.text.replace(/\s/g, ""));
const texs = (gs: G[], ds = [] as Parameters<typeof read>[1], size = 11) => read(gs, ds, size).map((f) => f.tex);

// ── what is a formula ──

test("prescripts stack into a formula", () => {
  const found = texts([{ c: "2", x: 100, y: 95.6, sz: 7.33 }, { c: "1", x: 100, y: 102.7, sz: 7.33 }, { c: "H", x: 105 }]);
  assert.equal(found.length, 1);
  assert.ok(["21H", "12H"].includes(found[0]!), String(found[0]));
});

test("a lone prescript joins the formula it stands before", () => {
  const found = texts([{ c: "=", x: 146, y: 440.6, sz: 12, w: 6.7 }, { c: "a", x: 155.8, y: 442.1, sz: 8, w: 3.5 },
    { c: "n", x: 159.4, y: 440.6, sz: 12, f: IT, w: 6 }, { c: "g", x: 165.4, y: 442.1, sz: 8, w: 4 }]);
  assert.deepEqual(found, ["ang"]);
});

test("an italic letter in upright text is maths, an italic phrase is not", () => {
  const where = word("where ", 100), is = word(" is", 146);
  assert.deepEqual(texts([...where, { c: "v", x: 140, f: IT }, ...is]), ["v"]);
  assert.deepEqual(texts(word("deduct", 100, { f: TEXT_IT })), []);
});

test("one Times glyph is text, two are maths", () => {
  assert.deepEqual(texts([...word("5 ", 100), { c: "Ω", x: 112, f: UP }]), []);
  assert.equal(texts([{ c: "3", x: 100, f: UP }, { c: "0", x: 105.5, f: UP }]).length, 1);
});

test("a formula never cuts a number", () => {
  const z = [{ c: "z", x: 100, f: IT }, { c: "=", x: 106, f: UP }, { c: "0", x: 114, f: UP }, { c: ".", x: 119.5, f: UP }, ...word("159", 122.25)];
  assert.deepEqual(texts(z), ["z=0.159"]);
});

test("a mark set bold beside a formula is the text's; a formula set bold keeps its bold digits", () => {
  const regular = [{ c: "(", x: 100, f: UP }, { c: "1", x: 104, f: UP }, { c: "+", x: 112, f: SYM }, { c: "x", x: 121, f: IT },
    { c: ")", x: 127, f: UP }, ...word("1M", 131.5, { b: true })];
  assert.deepEqual(texts(regular), ["(1+x)"]);
  const bold = [{ c: "y", x: 100, f: IT, b: true }, { c: "=", x: 108, f: SYM }, { c: "−", x: 117, f: SYM }, ...word("2,", 124, { b: true }),
    { c: "x", x: 133, f: IT, b: true }, { c: "=", x: 141, f: SYM }, ...word("3", 150, { b: true })];
  assert.deepEqual(texts(bold), ["y=−2,x=3"]);
});

test("a script keeps its signs' printed gaps (TeX spaces none there), and a function name in it is unspaced", () => {
  const up = { y: 95, sz: 7 };
  const gs = [{ c: "p", x: 100, f: IT }, { c: "k", x: 106, f: IT, ...up }, { c: "+", x: 112, f: SYM, ...up }, { c: "1", x: 118.5, f: UP, ...up }];
  assert.deepEqual(texs(gs), ["p^{k\\ +\\ 1}"]);
  const ln = [{ c: "e", x: 100, f: IT }, { c: "l", x: 106, f: UP, ...up }, { c: "n", x: 108, f: UP, ...up }, { c: "4", x: 114, f: UP, ...up }];
  assert.deepEqual(texs(ln), ["e^{\\ln4}"]);
});

test("a part referred to by its question's number is text: its letter in italic between brackets", () => {
  assert.deepEqual(texts([...word("QUESTION 14(", 100), { c: "b", x: 172.3, f: TEXT_IT }, { c: ")", x: 178.3 }]), []);
});

test("small italic letters on a letter's baseline are its subscript, not the formula's size", () => {
  const gs = [{ c: "T", x: 134.9, y: 128.8, sz: 12.26, f: IT, w: 6.8 }, ...word("kelvin", 141.7, { y: 128.8, sz: 7.1, f: IT }),
    { c: "=", x: 161.2, y: 128.8, sz: 12.26, f: SYM, w: 6.7 }, { c: "x", x: 171.4, y: 128.8, sz: 12.26, f: IT, w: 5.4 }];
  const [f] = read(gs);
  assert.equal(f!.size, 12.26);
  assert.equal(f!.tex, "T_{\\mathit{kelvin}}=x");
});

test("a full-size relation set low stays on the baseline", () => {
  const gs = [{ c: "f", x: 222.8, y: 361.4, sz: 10.39, f: IT, w: 2.9 }, ...word("obs", 226.3, { y: 363.98, sz: 6.64, f: IT }),
    { c: "=", x: 237.7, y: 364.22, sz: 10.34, f: SYM, w: 5.8 }];
  assert.deepEqual(texs(gs), ["f_{\\mathit{obs}}="]);
});

test("a construct reaches back over a MathType sign before it, never over the text's", () => {
  const num = { c: "E", x: 141, y: 94, f: IT, w: 7 }, den = { c: "t", x: 142.5, y: 108, f: IT, w: 3.4 }, rule = bar(140.5, 148.5, 98);
  assert.deepEqual(texs([{ c: "P", x: 120, y: 101.7, f: IT, w: 7 }, { c: "=", x: 130, y: 101.7, f: SYM, w: 6.7 }, num, den], [rule]), ["P=\\dfrac{E}{t}"]);
  const text = texs([...word("so", 110, { y: 101.7 }), { c: "=", x: 130, y: 101.7, w: 6.7 }, num, den], [rule]);
  assert.deepEqual(text, ["\\dfrac{E}{t}"]);
});

test("MathType's digits in a sans face before a sign and a fraction are one formula", () => {
  const gs = [{ c: "9", x: 120, y: 101.7, f: SANS, w: 6 }, { c: "⋅", x: 126, y: 101.7, f: SYM, w: 3 }, { c: "8", x: 129, y: 101.7, f: SANS, w: 6 },
    { c: "=", x: 138, y: 101.7, f: SYM, w: 6.7 }, { c: "v", x: 148, y: 94, f: IT, w: 5 }, { c: "t", x: 149, y: 108, f: IT, w: 3.4 }];
  assert.deepEqual(texs(gs, [bar(147.5, 153.5, 98)]), ["9{\\cdot}8=\\dfrac{v}{t}"]);
});

test("Word's en dash between letters is a minus", () => {
  const gs = [{ c: "(", x: 100, f: UP, w: 3.7 }, { c: "V", x: 103.7, f: IT, w: 6.8 }, { c: "2", x: 110.5, y: 101.6, sz: 7, f: IT, w: 3.5 },
    { c: "–", x: 117, f: UP, w: 5.5 }, { c: "V", x: 125.3, f: IT, w: 6.8 }, { c: "1", x: 132.1, y: 101.6, sz: 7, f: IT, w: 3.5 }, { c: ")", x: 135.6, f: UP, w: 3.7 }];
  assert.deepEqual(texs(gs), ["(V_{2}-V_{1})"]);
});

// ── scripts ──

test("subscripts the page set on another column's row attach to their letters", () => {
  const label = word("(ii)", 106.5, { y: 546.7, sz: 11.04 });
  const gs = [...label, { c: "E", x: 133.7, y: 544.74, sz: 8.25, f: IT, w: 5 }, { c: "2", x: 138.6, y: 546.82, sz: 5.02, w: 2.6 },
    { c: "−", x: 143.9, y: 544.74, sz: 8.25, f: SYM, w: 4.5 }, { c: "E", x: 150.3, y: 544.74, sz: 8.25, f: IT, w: 5 },
    { c: "1", x: 154.8, y: 546.82, sz: 5.02, w: 2.6 }, { c: "=", x: 160, y: 544.74, sz: 8.25, f: SYM, w: 4.6 },
    { c: "h", x: 166.7, y: 544.74, sz: 8.25, f: IT, w: 4.1 }, { c: "f", x: 170.8, y: 544.74, sz: 8.25, f: IT, w: 2.2 }];
  assert.deepEqual(texs(gs.filter((g) => !label.includes(g))), ["E_{2}-E_{1}=hf"]);
  assert.deepEqual(texs(gs), ["E_{2}-E_{1}=hf"]);
});

test("a superscript before a slash is its base's, not a case fraction over a letter level with it", () => {
  const gs = [{ c: "V", x: 182.5, y: 478.68, sz: 10.98, f: IT, w: 6.7 }, { c: "2", x: 189.2, y: 473.7, sz: 7.02, f: UP, w: 3.6 },
    { c: "/", x: 192.7, y: 478.68, sz: 10.99, f: UP, w: 3.1 }, { c: "P", x: 195.8, y: 478.68, sz: 10.98, f: IT, w: 6.7 }];
  assert.deepEqual(texs(gs), ["V^{2}/P"]);
});

// ── fractions and bars ──

test("a fraction's kind by its place, as the style's fit takes it: a \\dfrac's display, a \\frac's in the line (styles.ts' num1 and denom1 measured on the first alone)", () => {
  const kinds = (fs: ReturnType<typeof read>) => fs.map((f) => Object.fromEntries(print(f.tree, f.baseline, { size: f.size }).fractions));
  const shown = [{ c: "P", x: 120, y: 101.7, f: IT, w: 7 }, { c: "=", x: 130, y: 101.7, f: SYM, w: 6.7 }, { c: "E", x: 141, y: 94, f: IT, w: 7 }, { c: "t", x: 142.5, y: 108, f: IT, w: 3.4 }];
  assert.deepEqual(kinds(read(shown, [bar(140.5, 148.5, 98)])), [{ "": "display" }]);
  const half = [...word("(g)", 110, { y: 100, sz: 10, f: UP }), { c: "1", x: 131.6, y: 96.4, sz: 6.7, f: UP, w: 2.4 }, { c: "2", x: 131.4, y: 103, sz: 6.7, f: UP, w: 2.7 }];
  assert.deepEqual(kinds(read(half, [bar(131, 136.7, 98.6)], 10, "serif")), [{ "": "text" }]);
});

test("a case fraction of the text's face: small Times digits in a paper set in Times are one (old AH Chemistry 2015's ½N₂ and 1½H₂), a \\frac", () => {
  const half = (x: number): G[] => [{ c: "1", x: x + 0.2, y: 96.4, sz: 6.7, f: UP, w: 2.4 }, { c: "2", x, y: 103, sz: 6.7, f: UP, w: 2.7 }];
  const gs = [...word("(g)", 110, { y: 100, sz: 10, f: UP }), ...half(131.4), ...word("N", 134.6, { y: 100, sz: 10, f: UP })];
  assert.deepEqual(read(gs, [bar(131, 136.7, 98.6)], 10, "serif").map((f) => f.tex), ["\\frac{1}{2}"]);
  const mixed = [...word("(g)", 110, { y: 100, sz: 10, f: UP }), { c: "1", x: 126, y: 100, sz: 10, f: UP, w: 5 }, ...half(131.4), ...word("H", 134.6, { y: 100, sz: 10, f: UP })];
  assert.deepEqual(read(mixed, [bar(131, 136.7, 98.6)], 10, "serif").map((f) => f.tex), ["1\\frac{1}{2}"]);
});

test("a fraction before brackets set a little lower stays in its formula", () => {
  const gs = [{ c: "s", x: 352.46, y: 127.43, sz: 12.23, f: IT, w: 4.76 }, { c: "=", x: 360.18, y: 127.43, sz: 12.23, f: SYM, w: 6.71 },
    { c: "1", x: 370.34, y: 119.82, sz: 12.23, f: UP, w: 6.11 }, { c: "2", x: 370.53, y: 136.87, sz: 12.23, f: UP, w: 6.11 },
    { c: "(", x: 378.62, y: 128.31, sz: 12.03, f: SYM, w: 4.01 }, { c: "u", x: 383.21, y: 127.43, sz: 12.23, f: IT, w: 6.11 },
    { c: "+", x: 391.69, y: 127.43, sz: 12.23, f: SYM, w: 6.71 }, { c: "v", x: 400.31, y: 127.43, sz: 12.23, f: IT, w: 5.43 },
    { c: ")", x: 406.61, y: 128.31, sz: 12.03, f: SYM, w: 4.01 }, { c: "t", x: 411.68, y: 127.43, sz: 12.23, f: IT, w: 3.4 }];
  assert.deepEqual(texts(gs, [{ box: [369.76, 124.16, 376.91, 124.66], kind: "h" }], 12), ["s=12(u+v)t"]);
});

test("an underlined letter after an equals sign over a number is a fraction", () => {
  const gs: G[] = [...word("path", 200, { y: 225.2, sz: 11.03, f: UP }), { c: "=", x: 228.9, y: 225.2, sz: 11.03, f: UP, w: 6.2 },
    { c: "λ", x: 237.9, y: 225.2, sz: 11.03, f: SYM, w: 6.1, box: [237.9, 216.2, 244, 227.2], ink: [238, 217.5, 243.8, 225.2] }, { c: "2", x: 237.8, y: 237.9, sz: 11.03, f: UP, w: 5.5 }];
  assert.ok(texts(gs, [{ box: [237.9, 226.44, 243.9, 226.98], kind: "h" }]).some((t) => t.includes("2λ") || t.includes("λ2")));
});

test("a mark under a long bar is no part of the fraction", () => {
  const num = word("6×10×7×10", 120, { y: 210, f: UP }), den = [...word("(3×10)", 128, { y: 223, f: UP }), ...word("(½)", 163, { y: 223, f: UP })];
  const [f] = read([...num, ...den], [{ box: [120, 212.5, 173, 213], kind: "h" }]);
  assert.deepEqual([...f!.text.replace(/\s/g, "")].sort(), [..."6×10×7×10(3×10)"].sort());
});

test("an underline broken at its spaces is no fraction bar", () => {
  const num = [...word("1·00", 180, { y: 533, f: UP }), { c: "×", x: 203, y: 533, f: UP, w: 5.5 }, ...word("10", 209, { y: 533, f: UP })];
  const den = [...word("3·14", 181, { y: 546, f: UP }), ...word("×10", 209, { y: 546, f: UP })];
  assert.ok(!texs([...num, ...den], [bar(179.1, 202.4, 536.85), bar(208.6, 228.1, 536.85)]).some((t) => t.includes("frac")));
});

test("fractions side by side keep their bars", () => {
  const gs = [{ c: "a", x: 101, y: 120, f: IT }, { c: "3", x: 101, y: 134 }, { c: "+", x: 111, y: 127, w: 6 }, { c: "b", x: 121, y: 120, f: IT }, { c: "2", x: 121, y: 134 }];
  const [f] = texs(gs, [bar(100, 108, 124), bar(120, 128, 124)]);
  assert.equal(f!.match(/frac/g)?.length, 2, String(f));
});

test("a denominator is its first line, not the line under it", () => {
  const num = word("1.6", 116, { y: 96, sz: 7.4 });
  const den = [...word("4", 112, { y: 106, sz: 7.4 }), { c: "·", x: 116.2, y: 105, sz: 7.4, w: 2 }, ...word("85", 118.2, { y: 106, sz: 7.4 })];
  const under = [{ c: "W", x: 100, y: 115, sz: 7.4, f: IT }, { c: "=", x: 107, y: 115, sz: 7.4, w: 4 }, { c: "Q", x: 113, y: 115, sz: 7.4, f: IT }, { c: "V", x: 119, y: 115, sz: 7.4, f: IT }];
  const found = read([...num, ...den, ...under], [bar(111, 133, 100)]);
  const frac = found.find((f) => f.tex.includes("frac"))!;
  assert.ok(!/W|Q|V/.test(frac.tex), frac.tex);
});

test("lines underlined in a table's cell are no fraction: a descender cut by the rule, or the next line flush left and short", () => {
  const cut = [...word("labelled diagram", 377, { y: 157.82, f: UP })].map((g) => (g.c === "g" ? { ...g, ink: [g.x, 151, g.x + 5, 161] as [number, number, number, number] } : g));
  const own = word("own", 377, { y: 170.42, f: UP });
  const end = Math.max(...cut.map((g) => g.x + (g.w ?? 0))) + 4;
  assert.ok(!texs([...cut, ...own], [bar(377, end, 159.25)]).some((t) => t.includes("frac")));
  const line = word("Other answers 20,", 377, { y: 157.82, f: UP }), next = word("16·7", 377, { y: 170.42, f: UP });
  const right = 377 + line.reduce((s, g) => s + (g.w ?? 0), 0);
  const plain = (g: G) => ({ ...g, w: g.w ?? undefined });
  assert.ok(!texs([...line.map(plain), ...next], [bar(377, right, 159.25)]).some((t) => t.includes("frac")));
});

test("function names spaced as operators are their formula's: \"cos θ + i sin θ\" (old AH Mathematics 2012 scheme Q16)", () => {
  const g = (c: string, x: number, w: number, f?: number): G => ({ c, x, sz: 12, w, ...(f === undefined ? {} : { f }) });
  const line = [g("=", 225.63, 6.77), g(" ", 232.4, 3), ...word("cos", 235.4, { sz: 12 }), g("θ", 253.3, 6.25, IT), g("+", 265.4, 7.2, SYM),
    g("i", 277.9, 3.34, IT), ...word("sin", 285.7, { sz: 12 }), g("θ", 302.2, 6.25, IT), g(" ", 308.9, 3), ...word("and", 311.9, { sz: 12 })];
  assert.deepEqual(texts(line, [], 12), ["cosθ+isinθ"]);   // (cos 0.16 em before θ, sin 0.37 em after i: an operator's room)
});

test("MT Extra's symbols in text are the text's, as Symbol's are: a text equation's ⇋ (N5 Chemistry 2015 Q5), a state's ℓ", () => {
  const line = [...word("3H", 248, { sz: 10 }), { c: "2", x: 259, y: 102.9, sz: 7.27 }, ...word("(g)", 263.3, { sz: 10 }), { c: "⇋", x: 282, sz: 10, w: 11.8, f: MTX },
    ...word("2NH", 299.4, { sz: 10 }), { c: "3", x: 317.3, y: 102.9, sz: 7.27 }, ...word("(", 321.4, { sz: 10 }), { c: "ℓ", x: 325.7, sz: 10, w: 4.4, f: MTX }, ...word(")", 330.1, { sz: 10 })];
  assert.deepEqual(texts(line.map((g) => ({ ...g, y: g.y ?? 100 })), [], 10), []);
  assert.deepEqual(texts([{ c: "x", x: 100, f: IT }, { c: "∈", x: 106, f: SYM }, { c: "ℝ", x: 114, w: 7, f: MTX }]), ["x∈ℝ"]);   // (within a formula: its)
});

test("a table's rule between a bar and a part parts them: a bold weight underlined in its cell, over the next row's, is no fraction (N5 Applications 2026 MS Q6)", () => {
  const top = word("29.9", 290, { y: 228 }), under = word("24.4", 290.5, { y: 242.6 });
  const end = 290 + top.reduce((s, g) => s + width(g.c, 11), 0), u: D = { box: [290, 229.4, end, 230.4], kind: "h" };   // (its 1 pt underline, spanning it exactly)
  assert.ok(texs([...top, ...under], [u]).some((t) => t.includes("frac")));   // (with no row rule, read as one)
  assert.ok(!texs([...top, ...under], [u, bar(262.7, 333.2, 231.55)]).some((t) => t.includes("frac")));   // (the row's rule, cell wide, between them)
});

test("a ruled table's rows are no fraction: its columns stand apart", () => {
  const head = [{ c: "V", x: 380, y: 260, f: IT }, { c: "I", x: 410, y: 260, f: IT }, { c: "R", x: 440, y: 260, f: IT }];
  const row = [...word("11", 378, { y: 274 }), ...word("40", 408, { y: 274 }), ...word("0·275", 434, { y: 274 })];
  assert.ok(!texs([...head, ...row], [bar(376, 462, 265)]).some((t) => t.includes("frac")));
});

test("Word's fraction, its numerator underlined in the line, stays in its formula", () => {
  const gs = [{ c: "V", x: 130.6, y: 571.15, f: IT, w: 6.8 }, { c: "o", x: 137.4, y: 572.71, sz: 6.96, f: IT, w: 3.5 }, { c: "=", x: 146.3, y: 571.15, f: UP, w: 6.2 },
    ...word("2", 155.5, { y: 571.15, f: UP }), { c: "×", x: 165, y: 571.15, f: UP, w: 6.2 }, { c: "R", x: 177.4, y: 571.15, f: IT, w: 6.7 },
    { c: "f", x: 184.1, y: 572.71, sz: 6.96, f: IT, w: 1.9 }, { c: "R", x: 176.5, y: 583.78, f: IT, w: 6.8 }, { c: "i", x: 183.3, y: 585.34, sz: 6.96, f: IT, w: 1.9 }];
  assert.deepEqual(texs(gs, [{ box: [177.4, 572.4, 186, 572.8], kind: "h" }]), ["V_{o}=2\\times\\dfrac{R_{f}}{R_{i}}"]);
});

test("a stroke through a letter cancels it", () => {
  const found = read([{ c: "m", x: 119, y: 191.7, f: UP, w: 8.6 }, { c: "v", x: 127.6, y: 191.7, f: UP }], [stroke(118.5, 196.5, 127.5, 178.5)]);
  assert.ok(found[0]!.tex.startsWith("\\cancel{\\mathrm{m}}"), found[0]!.tex);
  assert.deepEqual(found[0]!.drawings, [0]);
});

test("a line struck through a sign is no overline", () => {
  const minus = { c: "–", x: 429.2, y: 132.19, sz: 8.63, f: SANS, w: 4.8, ink: [429.4, 128.7, 433.8, 129.6] as [number, number, number, number] };
  assert.ok(!texs([minus], [bar(429.3, 434, 129.1)]).some((t) => t.includes("bar")));
});

// ── brackets ──

test("a mark's stretched brackets stay the text's", () => {
  const mark = [{ c: "(", x: 307, y: 474, sz: 7.5, sy: 1.5, f: SANS, w: 2.5, box: [307, 465, 309.5, 476.3] as [number, number, number, number] }, { c: "1", x: 309.5, y: 474, sz: 7.5, f: SANS, w: 4.2 },
    { c: ")", x: 313.7, y: 474, sz: 7.5, sy: 1.5, f: SANS, w: 2.5, box: [313.7, 465, 316.2, 476.3] as [number, number, number, number] }];
  assert.deepEqual(texs([...word("h = 2.10", 250, { y: 474 }), ...mark]), []);
});

test("a Greek capital that looks Latin, set against a Latin letter, is the Latin one (a nuclide's Np, its N Symbol's)", () => {
  const np = (n: string) => [{ c: "2", x: 100, y: 116, sz: 8, f: UP, w: 4 }, { c: "3", x: 104, y: 116, sz: 8, f: UP, w: 4 }, { c: "7", x: 108, y: 116, sz: 8, f: UP, w: 4 },
    { c: "9", x: 104, y: 124, sz: 8, f: UP, w: 4 }, { c: "3", x: 108, y: 124, sz: 8, f: UP, w: 4 }, { c: n, x: 112, y: 120, sz: 11, f: SYM, w: 7.9 },
    { c: "p", x: 119.9, y: 120, sz: 11, f: UP, w: 5.5 }];   // (Higher Physics 2025 Q6's ²³⁷₉₃Np)
  assert.deepEqual(texs(np("Ν")), ["\\prescript{237}{93}{\\mathrm{Np}}"]);
  assert.deepEqual(texs(np("Ν").filter((g) => g.c !== "p")), ["\\prescript{237}{93}{Ν}"]);   // (alone: Greek as printed)
});

test("scripts after a slash are the next letter's prescripts, never the slash's (N5 Chemistry 2020's \"¹₁p / ¹₁H\")", () => {
  const gs = [{ c: "/", x: 100, y: 120, sz: 11, f: UP, w: 3 }, { c: "1", x: 103.2, y: 116, sz: 8, f: UP, w: 4 }, { c: "1", x: 103.2, y: 124, sz: 8, f: UP, w: 4 },
    { c: "p", x: 107.4, y: 120, sz: 11, f: UP, w: 5.5 }];
  assert.deepEqual(texs(gs), ["/\\prescript{1}{1}{\\mathrm{p}}"]);
  const power = [{ c: "(", x: 100, y: 120, sz: 11, f: UP, w: 3.7, sy: 1.3, box: [100, 110, 103.7, 124] as [number, number, number, number] },
    { c: "x", x: 104, y: 120, sz: 11, f: IT, w: 5.5 }, { c: ")", x: 110, y: 120, sz: 11, f: UP, w: 3.7, sy: 1.3, box: [110, 110, 113.7, 124] as [number, number, number, number] },
    { c: "2", x: 114, y: 114, sz: 7.3, f: UP, w: 3.7 }, { c: "×", x: 119.5, y: 120, sz: 11, f: SYM, w: 6 }, { c: "y", x: 126.5, y: 120, sz: 11, f: IT, w: 5.5 }];
  assert.ok(!texs(power).join("").includes("prescript"), JSON.stringify(texs(power)));   // (a construct still takes its power)
});

test("a bullet's number is the step's, never a prescript of the formula after it (a scheme's \"•⁴ (4, 0)\")", () => {
  const gs = [{ c: "•", x: 100, y: 120, sz: 11, f: SYM, w: 5 }, { c: " ", x: 105, y: 120, sz: 11, w: 3 }, { c: "4", x: 106.5, y: 115, sz: 7, w: 3.6 },
    { c: "x", x: 112, y: 120, sz: 12, f: IT, w: 6 }, { c: "=", x: 119, y: 120, sz: 12, f: SYM, w: 7 }, { c: "4", x: 127, y: 120, sz: 12, f: UP, w: 6 }];
  assert.deepEqual(texs(gs), ["x=4"]);
  const digit = [{ c: "•", x: 100, y: 120, sz: 11, f: SYM, w: 5 }, { c: " ", x: 105, y: 120, sz: 11, w: 3 }, { c: "6", x: 106.5, y: 115, sz: 7, w: 3.6 }, { c: " ", x: 110.1, y: 115, sz: 7, w: 1.5 },
    { c: "0", x: 112, y: 120, sz: 12, f: UP, w: 6 }, { c: "·", x: 118, y: 120, sz: 12, f: UP, w: 3 }, { c: "5", x: 121, y: 120, sz: 12, f: UP, w: 6 }];
  assert.ok(texs(digit).join("").startsWith("0"), JSON.stringify(texs(digit)));   // (the formula's first digit is no part of the number)
  const nCr = [{ c: "•", x: 100, y: 120, sz: 11, f: SYM, w: 5 }, { c: " ", x: 105, y: 120, sz: 11, w: 3 }, { c: "1", x: 106.5, y: 115, sz: 7, w: 3.6 }, { c: " ", x: 110.1, y: 115, sz: 7, w: 1.5 },
    { c: "1", x: 112, y: 115, sz: 7, f: UP, w: 3.6 }, { c: "3", x: 115.6, y: 115, sz: 7, f: UP, w: 3.6 }, { c: "C", x: 119.4, y: 120, sz: 12, f: IT, w: 8 }];
  assert.deepEqual(texs(nCr), ["\\prescript{13}{}{C}"]);        // (nor a prescript of it, 2016 AH Mathematics' "•¹ ¹³C_r")
});

test("a script with its base before it is no prescript of what follows, its gap measured in the base's em", () => {
  const typed = [{ c: "u", x: 100, y: 120, sz: 12, f: IT, w: 6 }, { c: "n", x: 106.2, y: 123, sz: 7.3, f: IT, w: 3.6 }, { c: " ", x: 109.8, y: 123, sz: 7.3, w: 1.8 },
    { c: "+", x: 111.6, y: 123, sz: 7.3, w: 4 }, { c: " ", x: 115.6, y: 123, sz: 7.3, w: 1.8 }, { c: "1", x: 117.4, y: 123, sz: 7.3, w: 3.6 },
    { c: "=", x: 122, y: 120, sz: 12, f: SYM, w: 7 }, { c: "5", x: 130, y: 120, sz: 12, f: UP, w: 6 }];
  assert.deepEqual(texs(typed), ["u_{n\\ +\\ 1}=5"]);          // (its typed spaces kept)
  const square = [{ c: "x", x: 428.86, y: 700.88, sz: 8.5, f: IT, w: 3.93 }, { c: "2", x: 433.68, y: 697.07, sz: 5.9, f: UP, w: 2.96 },
    { c: "−", x: 438.76, y: 700.88, sz: 8.5, f: SYM, w: 6.59 }, { c: "2", x: 446.57, y: 700.88, sz: 8.5, f: UP, w: 4.23 }, { c: "x", x: 450.41, y: 700.88, sz: 8.5, f: IT, w: 3.93 }];
  assert.deepEqual(texs(square), ["x^{2}-2x"]);                 // (old Higher 2008: 0.89 pt from its x, 0.15 em of the x, more of the 2)
});

test("an integral's limit at a root's upper left is no index of it (old AH 2012 Q8's ∫₀² √(16 − x²))", async () => {
  await (await import("../../maths/mathjax.ts")).startMathJax();
  const gs = [{ c: "∫", x: 108, y: 118, sz: 18, f: SYM, w: 5 }, { c: "2", x: 114, y: 109, sz: 7.3, f: UP, w: 3.7 }, { c: "x", x: 131, y: 115, sz: 12, f: IT, w: 6 }];
  assert.ok(!texs(gs, [bar(129, 145, 101), stroke(119, 113, 121, 111), stroke(121, 111, 125, 118), stroke(125, 118, 129, 101)], 12).join("").includes("sqrt["));
});

test("Word's stretched arrow over letters is a vector: its head and U+20D7s overlapping along it (old Higher 2013 scheme's AT→)", () => {
  const body = [0, 1.8, 3.6, 5.4, 7.2].map((d) => ({ c: "\u20D7", x: 100 + d, y: 134.7, w: 3.2 })), gs = [...body, { c: "→", x: 109.3, y: 134.7, w: 4.1 }, ...word("AT", 100, { y: 136.8, w: 6.7 })];
  const tex = texs(gs).join("");
  assert.ok(tex.includes("overrightarrow") && !tex.includes("\u20D7"), tex!);
});

test("a number after a sign the formula took joins it, a typed space between; a word's start or a sign left out stays the text's", () => {
  const eq = (after: string, sign = "=") => texs([...word("x", 100, { y: 120, f: IT }), ...word(sign, 106, { y: 120, f: SYM }), ...word(" ", 112, { y: 120, f: TEXT, w: 3 }), ...word(after, 115, { y: 120, f: TEXT })]);
  assert.deepEqual(eq("41"), ["x=41"]);
  assert.deepEqual(eq("3CO"), ["x="]);
  assert.deepEqual(eq("-3"), ["x=-3"]);
  assert.deepEqual(eq("then"), ["x="]);
});

test("an italic product of letters against a formula joins it, a word or a unit stays the text's; \"at\" only after a sign", () => {
  const after = (w: string, sign = "=") => texs([...word("V", 100, { y: 120, f: IT }), ...word(sign, 107, { y: 120, f: SYM }), ...word(w, 114, { y: 120, f: TEXT_IT })]);
  assert.deepEqual(after("IR"), ["V=IR"]);
  assert.deepEqual(after("at", "+"), ["V+at"]);
  assert.deepEqual(after("and"), ["V="]);
  assert.deepEqual(after("kN"), ["V="]);
  assert.deepEqual(after("words"), ["V="]);
});

test("words said as words stay the text's: \"but\", \"any\", a hyphened \"4-bit\", \"pos\"; a power's base after a sign is a product", () => {
  const after = (w: string, sign = "=") => texs([...word("V", 100, { y: 120, f: IT }), ...word(sign, 107, { y: 120, f: SYM }), ...word(w, 114, { y: 120, f: TEXT_IT })]);
  assert.deepEqual(after("but"), ["V="]);
  assert.deepEqual(after("any"), ["V="]);
  assert.deepEqual(after("pos"), ["V="]);
  const power = texs([...word("V", 100, { y: 120, f: IT }), ...word("=", 107, { y: 120, f: SYM }), ...word("ka", 114, { y: 120, f: TEXT_IT }), { c: "x", x: 124, y: 123, sz: 7, f: TEXT_IT }]);
  assert.ok(power[0]!.startsWith("V="), JSON.stringify(power));
  assert.deepEqual(texs([...word("4", 100, { y: 120, f: TEXT }), ...word("−", 106, { y: 120, f: SYM }), ...word("bit", 112, { y: 120, f: TEXT_IT })]), []);
});

test("a scheme's mark after a formula in an editor's faces stays the text's; a number a sign takes, or in the formula's own face, does not", () => {
  const frac: D[] = [bar(100, 120, 116)], top = word("12", 104, { y: 112, f: UP }), den = word("4", 108, { y: 128, f: UP });
  const after = (gs: G[]) => texs([...word("x", 84, { y: 120, f: IT }), ...word("=", 91, { y: 120, f: SYM }), ...top, ...den, ...gs], frac);
  assert.deepEqual(after(word("1", 130, { y: 120, f: TEXT })), ["x=\\dfrac{12}{4}"]);
  assert.deepEqual(texs([...word("x", 100, { y: 120, f: IT }), ...word("=", 107, { y: 120, f: SYM }), ...word("4", 114, { y: 120, f: TEXT })]), ["x=4"]);
  const script = [...word("x", 100, { y: 120, f: IT }), { c: "2", x: 106, y: 116, sz: 7, f: UP }];
  assert.deepEqual(texs([...script, ...word("1", 114, { y: 120, f: TEXT })]), ["x^{2}"]);
  const log = [...word("log", 100, { y: 120, f: UP }), { c: "a", x: 116, y: 123, sz: 7, f: IT }];
  assert.deepEqual(texs([...log, ...word("9", 122, { y: 120, f: TEXT })]), ["\\log_{a}9"]);
});

test("a function's name takes the capitals of its angle in the text's face, no word's: cos A, cos DEF", () => {
  const cos = (w: string) => texs([...word("2", 90, { y: 120, f: UP }), ...word("cos", 97, { y: 120, f: UP }), ...word(" ", 113, { y: 120, f: TEXT, w: 3 }), ...word(w, 116, { y: 120, f: TEXT })]);
  assert.deepEqual(cos("A"), ["2\\cos\\mathrm{A}"]);
  assert.deepEqual(cos("DEF"), ["2\\cos\\text{DEF}"]);
  assert.deepEqual(cos("Then"), ["2\\cos"]);
  const set = texs([...word("2sinAcosA", 90, { y: 120, f: UP })]);
  assert.deepEqual(set, ["2\\sin\\mathrm{A}\\cos\\mathrm{A}"]);
});

test("a closing bracket before a seed, its open one a label's, stays text: (ab) x = 2, as Higher 2017 scheme Q5's (a) PQ→", () => {
  const gs: G[] = [...word("(ab)", 90, { y: 120, f: TEXT }), ...word("x", 108, { y: 120, f: IT }), ...word("=2", 114, { y: 120, f: SYM })];
  assert.deepEqual(texs(gs), ["x=2"]);
});

test("one arrow over a modulus's letters, or one of two parted by a stop, is a vector: |OD|, OB.OD (old Higher 2014 scheme Q4)", () => {
  const head = (x0: number, x1: number): G => ({ c: "→", x: x0, y: 294, sz: 12, f: SYM, w: x1 - x0 });
  const bar = (x: number): G => ({ c: "|", x, y: 303, sz: 12, f: SYM, w: 2 });
  assert.match(texs([bar(100), ...word("OD", 102, { y: 303, f: UP, w: 8.5 }), bar(119), head(100, 120)]).join(""), /overrightarrow\{\\mathrm\{OD\}\}/);
  const dot: G = { c: ".", x: 116.5, y: 303, sz: 12, f: UP, w: 3 };
  const two = texs([...word("OB", 100, { y: 303, f: UP, w: 8.5 }), dot, ...word("OD", 118, { y: 303, f: UP, w: 8.5 }), head(100, 117), head(118, 135)]).join("");
  assert.equal(two.match(/overrightarrow/g)?.length, 2, two);
});

test("one arrow over letters with subscripts is a vector, as long as they are: C₁C₃→ (Higher 2025 scheme Q14)", () => {
  const head: G = { c: "→", x: 54, y: 629, sz: 11, f: SYM, w: 21 };
  const gs: G[] = [...word("C", 54, { y: 639, f: IT, w: 7 }), { c: "1", x: 61, y: 642, sz: 8, f: UP, w: 2.5 }, ...word("C", 64, { y: 639, f: IT, w: 7 }), { c: "3", x: 71, y: 642, sz: 8, f: UP, w: 3 }, head];
  assert.match(texs(gs).join(""), /overrightarrow\{C_\{1\}C_\{3\}\}/);
});

test("an arrow drawn whole, one filled outline over letters, is a vector; over none, no glyph (old AH Mathematics 2013 Q9's AB→)", () => {
  const letters = word("AB", 118, { y: 186 });
  const outline: D[] = [{ box: [118, 176.4, 132, 178.5], kind: "shape", lines: [[118, 177.7, 118, 177.2], [118, 177.2, 130.3, 177.2], [130.3, 177.2, 130, 176.4], [130, 176.4, 132, 177.5], [132, 177.5, 130, 178.5], [130, 178.5, 130.3, 177.7], [130.3, 177.7, 118, 177.7]] }];
  assert.match(texs(letters, outline).join(""), /overrightarrow\{\\mathrm\{AB\}\}/);
  assert.ok(!texs(word("x", 300, { y: 186, f: IT }), outline).join("").includes("overrightarrow"));
});

test("an arrow drawn over letters, a stroke and an open head, is a vector; a comma under its tip no letter; a graph's axis none (old Higher 2015 Q12's 3RS→)", () => {
  const arrow = (x0: number, x1: number): D[] => [bar(x0, x1, 101), { box: [x1 - 3.5, 97.7, x1, 104.3], kind: "shape", lines: [[x1 - 3.5, 97.7, x1, 101], [x1, 101, x1 - 3.5, 104.3]] }];
  const letters = [...word("RS", 100, { y: 113, f: UP, w: 7.5 }), { c: ",", x: 115, y: 113, f: UP, w: 3 }];
  assert.match(texs(letters, arrow(102, 116)).join(""), /overrightarrow\{\\mathrm\{RS\}\}/);
  assert.ok(!texs(word("x", 300, { y: 160, f: IT }), arrow(102, 116)).join("").includes("overrightarrow"));
});

test("an arrow of extenders over letters is a vector in any face (old Higher 2011 scheme's, an unnamed subset)", () => {
  const other = 0;                                    // (the page's text face: no maths face)
  const gs = [{ c: "⎯", x: 100, y: 110, sz: 10, f: other, w: 4 }, { c: "⎯", x: 103.5, y: 110, sz: 10, f: other, w: 4 }, { c: "→", x: 107, y: 110, sz: 10, f: other, w: 4 },
    { c: "O", x: 100, y: 120, sz: 10, f: IT, w: 6 }, { c: "B", x: 106, y: 120, sz: 10, f: IT, w: 5 }];
  assert.ok(texs(gs).join("").includes("overrightarrow"), JSON.stringify(texs(gs)));
});

test("a root's index stands by its middle, a digit's edge no reason to lose it (2024 Higher scheme Q5's cube root)", () => {
  const gs = [{ c: "3", x: 118.6, y: 111, sz: 7.3, f: UP, w: 3.75 }, { c: "x", x: 131, y: 115, sz: 12, f: IT, w: 6 }];
  assert.deepEqual(texs(gs, [bar(129, 145, 101), stroke(119, 113, 121, 111), stroke(121, 111, 125, 118), stroke(125, 118, 129, 101)], 12), ["\\sqrt[3]{x}"]);
});

test("a bracketed number with a power is no scheme's mark (2023 Higher scheme Q8's \"(1)⁴\" over a 4)", () => {
  const gs = [{ c: "(", x: 100, y: 120, sz: 11, f: SYM, w: 3.7 }, { c: "1", x: 104, y: 120, sz: 11, f: UP, w: 5.5 }, { c: ")", x: 110, y: 120, sz: 11, f: SYM, w: 3.7 },
    { c: "4", x: 114, y: 114, sz: 7.3, f: UP, w: 3.7 }, { c: "4", x: 107, y: 136, sz: 11, f: UP, w: 5.5 }];
  assert.ok(texs(gs, [bar(100, 119, 124)]).join("").includes("^{4}}{4}"), JSON.stringify(texs(gs, [bar(100, 119, 124)])));
});

test("a fraction's part never reaches over another bar (old Higher 2011 scheme Q7's y over x^{½})", () => {
  const gs = [{ c: "y", x: 106, y: 110, sz: 11, f: IT, w: 5.5 }, { c: "x", x: 102, y: 132, sz: 11, f: IT, w: 5.5 },
    { c: "1", x: 109, y: 123, sz: 6, f: UP, w: 3 }, { c: "2", x: 109, y: 131, sz: 6, f: UP, w: 3 }];
  assert.deepEqual(texs(gs, [bar(100, 116, 114), bar(108.5, 112.5, 125)]), ["\\dfrac{y}{x^{\\frac{1}{2}}}"]);
});

test("a construct's own bar cuts off no fraction's part: a root in a denominator (t/√x)", () => {
  const gs = [{ c: "t", x: 110, y: 106, sz: 11, f: IT, w: 4 }, { c: "x", x: 112, y: 124, sz: 11, f: IT, w: 5.5 }, { c: "√", x: 100, y: 124, sz: 11, f: SYM, w: 7, box: [100, 112, 107, 126] as [number, number, number, number] }];
  assert.deepEqual(texs(gs, [bar(98, 124, 110), bar(107, 120, 113)]), ["\\dfrac{t}{\\sqrt{x}}"]);
});

test("a bracket's digits go back with the bracket a formula closes; a text's bracket stays the text's", () => {
  const power = [{ c: "(", x: 100, y: 120, sz: 11, w: 3.7 }, { c: "1", x: 103.7, y: 120, sz: 11, w: 5.5 }, { c: "6", x: 109.2, y: 120, sz: 11, w: 5.5 }, { c: ")", x: 114.7, y: 120, sz: 11, w: 3.7 },
    { c: "3", x: 119, y: 113, sz: 7, f: UP, w: 3.6 }, { c: "=", x: 125, y: 120, sz: 11, f: SYM, w: 6 }, { c: "5", x: 133, y: 120, sz: 11, f: UP, w: 5.5 }];
  assert.deepEqual(texs(power).map((t) => t.replace(/\\left|\\right/g, "")), ["(16)^{3}=5"]);
  const unit = [...word("Force ", 100), { c: "(", x: 130, y: 120, sz: 11, w: 3.7 }, { c: "N", x: 133.7, y: 120, sz: 11, w: 7 }, { c: ")", x: 140.7, y: 120, sz: 11, f: UP, w: 3.7 }];
  assert.ok(!texs(unit).join("").includes("N"), JSON.stringify(texs(unit)));
});

test("a root drawn as line art takes its index, not a power (2024 Higher scheme Q5's cube root)", () => {
  const gs = [{ c: "3", x: 118, y: 109, sz: 7.3, f: UP, w: 3.7 }, { c: "x", x: 131, y: 115, sz: 12, f: IT, w: 6 }];
  assert.deepEqual(texs(gs, [bar(129, 145, 101), stroke(119, 113, 121, 111), stroke(121, 111, 125, 118), stroke(125, 118, 129, 101)], 12), ["\\sqrt[3]{x}"]);
});

test("a mark in another ink is no script of the formula it stands under (2017 Higher's red wavy line of \"/\\/\\\")", () => {
  const formula = [{ c: "k", x: 100, y: 120, sz: 12, f: IT, w: 6 }, { c: "−", x: 107, y: 120, sz: 12, f: SYM, w: 7 }, { c: "5", x: 115, y: 120, sz: 12, f: UP, w: 6 }];
  const wavy = [..."/\\/\\"].map((c, i) => ({ c, x: 100 + 2 * i, y: 124, sz: 6, w: 2, color: 0xff0000 }));
  assert.deepEqual(texs([...formula, ...wavy]), ["k-5"]);
});

test("brackets stretched upright round a line are tall brackets, unless the line is printed so as a whole", () => {
  const formula = (sy: number, all = 1) => [{ c: "(", x: 134.4, y: 421, sz: 11.5, sy, f: SYM, w: 3.8 }, { c: "F", x: 139.6, y: 420.2, sz: 11.65, f: IT, w: 7.1, sy: all },
    { c: "=", x: 150.5, y: 420.2, sz: 11.65, f: SYM, w: 6.4, sy: all }, { c: ")", x: 157.7, y: 421, sz: 11.5, sy, f: SYM, w: 3.8 },
    ...word("IlB", 163.4, { y: 420.2, sz: 11.65, f: IT, sy: all })];   // (AH Physics 2023 scheme Q10's "(F =) IlB")
  assert.deepEqual(texs(formula(1.316), [], 11.65), ["\\left(F=\\right)IlB"]);
  assert.deepEqual(texs(formula(1), [], 11.65), ["(F=)IlB"]);
  assert.deepEqual(texs(formula(1.057, 1.057), [], 11.65), ["(F=)IlB"]);
});

test("tall brackets built of pieces each sit on the formula's baseline", () => {
  const pieces = (x: number, open: boolean) => [{ c: open ? "⎛" : "⎞", x, y: 339.59, w: 3.7 }, { c: open ? "⎜" : "⎟", x, y: 346.87, w: 3.7 }, { c: open ? "⎝" : "⎠", x, y: 352.44, w: 3.7 }]
    .map((g) => ({ ...g, sz: 9.75, f: SYM, box: [g.x, g.y - 8, g.x + 3.7, g.y + 1.8] as [number, number, number, number] }));
  const body = (x: number, d: string) => [...word(d, x, { y: 344.5, sz: 9.75, f: SANS })];
  const gs = [{ c: "E", x: 151, y: 344.5, sz: 9.75, f: IT, w: 6 }, { c: "=", x: 159.1, y: 344.5, sz: 9.75, f: SYM, w: 5.3 },
    ...pieces(166.4, true), ...body(172, "0.18"), ...pieces(233.8, false), { c: "+", x: 239.2, y: 344.5, sz: 9.75, f: SYM, w: 5.3 },
    ...pieces(246, true), ...body(252, "0.24"), ...pieces(314.7, false)];
  const strut = "\\rule[-0.91em]{0em}{2.32em}";   // (printed taller than the number they hold: drawn so)
  assert.deepEqual(texs(gs, [], 9.75), [`E=\\left(${strut}0.18\\right)+\\left(${strut}0.24\\right)`]);
});

test("a choice of words in tall brackets keeps its centring and its rows' distance, lines of working their left edge", () => {
  const tall = (c: string, x: number): G => ({ c, x, y: 520, sz: 11, sy: 4, f: SYM, w: 4, box: [x, 490, x + 4, 535] });
  const centred = [tall("(", 230), ...word("hydrogen", 239.2, { y: 503.3 }), ...word("hydroxide", 237.6, { y: 529.7 }), tall(")", 288)];
  assert.deepEqual(texs(centred).map((t) => t.replace(/\\kern[\d.-]+em/g, "")), ["\\left(\\begin{gathered}\\text{hydrogen}\\\\[1.10em]\\text{hydroxide}\\end{gathered}\\right)"]);   // (2.4 em apart)
  const left = [tall("(", 230), ...word("hydrogen", 237.6, { y: 503.3 }), ...word("hydroxide", 237.6, { y: 529.7 }), tall(")", 288)];
  assert.ok(texs(left)[0]!.includes("\\begin{aligned}&"), String(texs(left)[0]));
});

test("a nuclide's prescripts stack whole, the lower one under its base's line", () => {
  const neutron = [{ c: "0", x: 132.6, y: 677.86, sz: 8.04, b: true, w: 4.7 }, { c: "1", x: 132.6, y: 670.42, sz: 8.04, b: true, w: 4.7 },
    { c: "n", x: 137.3, y: 674.98, sz: 11.04, b: true, w: 6.5 }];
  assert.deepEqual(texs(neutron), ["\\prescript{1}{0}{\\mathbf{n}}"]);
  const electron = [{ c: "0", x: 150.7, y: 635.5, sz: 8.04, f: UP, w: 4.5 }, { c: "e", x: 155.2, y: 639.46, sz: 11.04, f: UP, w: 5.4 },
    { c: "-", x: 163, y: 636.94, sz: 6.96, f: UP, w: 2.3 }, { c: "−", x: 150.7, y: 646.06, sz: 8.04, f: SYM, w: 6 }, { c: "1", x: 156.7, y: 646.06, sz: 8.04, f: UP, w: 4.5 }];
  assert.deepEqual(texs(electron), ["\\prescript{0}{-1}{\\mathrm{e}}^{-}"]);
});

test("a combining overline is the bar over the letter its ink stands over (N5 Physics 2016 MS Q10's v̄)", () => {
  const gs: G[] = [{ c: "𝑠", x: 395, f: IT, w: 4.6 }, { c: "=", x: 401, f: UP, w: 6.7 }, { c: "𝑣", x: 409.6, f: IT, w: 5.2 },
    { c: "̅", x: 414.8, f: IT, w: 0, ink: [409.9, 92.3, 413.9, 92.9] }, { c: "𝑡", x: 414.8, f: IT, w: 3.6 }];
  assert.deepEqual(texs(gs), ["s=\\bar{v}t"]);
});

test("a fraction's parts keep their printed word spaces (Higher Chemistry 2019 Q4's \"mass of alcohol\")", () => {
  const top = word("mass of alcohol", 120, { y: 95 }), bottom = word("mass of cider", 124, { y: 112 });
  const x1 = Math.max(...top.map((g) => g.x)) + 6;
  const [tex] = texs([{ c: "=", x: 105, y: 102.5, f: UP, w: 6.2 }, ...top, ...bottom], [bar(118, x1, 99)]);
  assert.ok(/mass\}?\\ .*of.*\\ .*alcohol/.test(tex!) && /mass\}?\\ .*of.*\\ .*cider/.test(tex!), tex!);
});

test("a word underlined in a justified line is no numerator: its line runs on past the bar over its own wide word spaces (AH Physics 2017 MS Q9)", () => {
  const gs: G[] = [];
  let x = 60;
  for (const w of ["reflected", "interfere", "(to", "create", "maxima"]) {   // (word spaces stretched to 0.67 em)
    const ws = word(w, x, { y: 100 }); gs.push(...ws);
    x = ws.at(-1)!.x + (ws.at(-1)!.w ?? 5) + 0.67 * 11;
  }
  const under = gs.filter((g) => "interfere".includes(g.c) && g.x > 100 && g.x < 160);
  const x0 = Math.min(...under.map((g) => g.x)), x1 = Math.max(...under.map((g) => g.x + (g.w ?? 5)));
  gs.push(...word("minima).", x0, { y: 114 }));
  assert.ok(!texs(gs, [bar(x0, x1, 101.8)]).some((t) => t?.includes("frac")));
});

test("a gap before a fraction is a space, as before a glyph (old AH Mathematics 2013 Q16's \"or \\dfrac{…}\")", () => {
  const gs: G[] = [{ c: "y", x: 100, f: IT, w: 5 }, { c: "=", x: 108, f: UP, w: 6.2 }, { c: "k", x: 117, f: IT, w: 5 }, { c: "a", x: 126.5, y: 95, f: IT, w: 5 }, { c: "b", x: 126.5, y: 109, f: IT, w: 5 }];
  const tex = texs(gs, [bar(125, 133, 99)]).join(" ; ");   // (k, then a 3 pt gap: past SPACE's 2.4)
  assert.ok(/k\\ \\dfrac/.test(tex!), `got ${tex}`);
});

test("script levels: a fraction's part under a script is a level deeper, as MathJax sets it (AH Physics 2018 MS Q15's t_{(1/2)})", async () => {
  const { levelOf } = await import("../../maths/settings.ts");
  assert.deepEqual(["num", "sup", "sub/num", "sub/den/sup", "num/sup"].map(levelOf), [0, 1, 2, 3, 1]);
});

test("a bracket the formula closes is taken from before it, over signs and digits (Higher Physics 2017 Q10's \"(×10⁶ m⁻¹)\")", () => {
  const gs: G[] = [{ c: "(", x: 420.52, w: 3.99, sz: 12, f: UP }, { c: "×", x: 424.84, w: 6.59, sz: 12, f: SYM }, { c: "1", x: 433.48, w: 6.29, sz: 12 },
    { c: "0", x: 440.44, w: 6.29, sz: 12 }, { c: "6", x: 446.86, y: 94.6, w: 3.63, sz: 6.94 }, { c: "m", x: 452.08, w: 10.11, sz: 12 },
    { c: "−", x: 462.28, y: 94.6, w: 3.81, sz: 6.94, f: SYM }, { c: "1", x: 466.42, y: 94.6, w: 3.64, sz: 6.94 }, { c: ")", x: 470.26, w: 3.99, sz: 12, f: UP }];
  assert.deepEqual(texs(gs, [], 12), ["(\\times10^{6}\\mathrm{m}^{-1})"]);   // (and it ends: the next formula starting again at its ")" never did)
});

test("a tall brace's label at the text's size, beside it, is none of its scripts (AH Biology 2019 Q4 (b)'s \"both required / for channel / opening\")", async () => {
  await (await import("../../maths/mathjax.ts")).startMathJax();   // (a lone brace is sized by MathJax's)
  const brace: G = { c: "}", x: 390.7, y: 447.9, sz: 19.43, sy: 1.67, f: UP, box: [390.7, 430.7, 398.3, 459.2] };
  const label = [...word("both required", 400.8, { y: 434.7, b: true }), ...word("for channel", 400.8, { y: 447.9, b: true }), ...word("opening", 400.8, { y: 461.1, b: true })];
  assert.deepEqual(texts([...word("ATP binding", 300, { y: 438.7 }), ...word("phosphorylation", 302.2, { y: 456.7 }), brace, ...label]), ["}"]);
});

test("a vector stands on its letters' baseline, its arrow over them: its line reads on (old Higher Mathematics 2009 MS Q7's p − q ≡ AC)", () => {
  const line = [{ c: "p", x: 331, y: 386, f: IT, w: 5 }, { c: "−", x: 338, y: 386, f: SYM, w: 5.5 }, { c: "q", x: 346, y: 386, f: IT, w: 5 }, { c: "≡", x: 353.7, y: 386, f: SYM, w: 5.5 },
    { c: "A", x: 362.9, y: 386, f: IT, w: 6.1 }, { c: "C", x: 368.9, y: 386, f: IT, w: 6.7 }];
  const arrow = [{ c: "⎯", x: 362.1, y: 375.9, f: MTX, w: 4.1 }, { c: "⎯", x: 365.7, y: 375.9, f: MTX, w: 4.1 }, { c: "⎯", x: 369.4, y: 375.9, f: MTX, w: 4.1 }, { c: "→", x: 371.6, y: 375.9, f: MTX, w: 4.1 }];
  const found = read([...line, ...arrow], [], 10);
  assert.equal(found.length, 1, found.map((f) => f.tex).join(" | "));
  assert.ok(found[0]!.tex.endsWith("\\overrightarrow{AC}") && Math.abs(found[0]!.baseline - 386) < 0.5, `${found[0]!.tex} ${found[0]!.baseline}`);
});

test("a gap every such letter shows is that letter's, no word space: a lone one is (AH Physics revised 2013's reflectivity; Mechanics 2021's rad s)", () => {
  const over = (t: string, gaps: Record<number, number>): G[] => { let x = 100; return [...[...t].map((c, i) => { const g = { c, x, y: 110, f: UP, w: 5 }; x += 5 + (gaps[i] ?? 0); return g; }), { c: "2", x: 112, y: 128, f: UP, w: 5 }]; };
  const read = (t: string, gaps: Record<number, number>) => texs(over(t, gaps), [bar(99, 104 + 5 * t.length, 114)])[0]!;
  assert.ok(!read("tatbtcd", { 0: 0.9, 2: 0.9, 4: 0.9, 5: -1 }).includes("\\ "));   // (its boxes off, c into d's)
  assert.ok(read("rads", { 2: 0.95 }).includes("\\ "));
  assert.ok(read("poweroforx", { 4: 1, 7: 1 }).includes("\\ "));                     // (flush: "power for consumer"'s r before a word, twice)
});

test("a bar drawn over one letter spans it, as over several (AH Statistics 2021 P2 Q7's X̄): an accent's one width would cover half of it", () => {
  assert.deepEqual(texs([{ c: "X", x: 100, y: 120, f: IT, w: 7.3 }], [bar(100, 107.5, 110)]), ["\\overline{X}"]);
});

test("a text-face sign set against a barred letter, what it acts on the text's, is the text's (N5 Engineering Science 2024 Q12's (Ā + C))", () => {
  const gs = [{ c: "A", x: 100, y: 120, f: TEXT, w: 6.3 }, { c: "+", x: 108.4, y: 120, f: TEXT, w: 5.8 }, { c: "C", x: 116.3, y: 120, f: TEXT, w: 6.3 }];
  const got = texs(gs, [bar(100, 106.3, 110)]);
  assert.ok(got.length === 1 && got[0]!.includes("overline") && !got[0]!.includes("+"), JSON.stringify(got));
});

test("a rule in a colour its glyphs are not is an examiner's, no overline of the line under it (old Higher Mathematics 2011 MS's red underlines)", () => {
  const gs = [{ c: "−", x: 100, y: 120, f: SYM, w: 5.5 }, { c: "p", x: 106, y: 120, f: IT, w: 5 }, { c: "<", x: 113, y: 120, f: SYM, w: 5.5 }, ...word("133", 120, { y: 120, f: UP, w: 5 })];
  assert.ok(!texs(gs, [{ ...bar(100, 136, 110), stroke: 0xff0000 }]).some((t) => t?.includes("overline")));
  assert.ok(texs(gs, [bar(100, 136, 110)]).some((t) => t?.includes("overline")));   // (black, as they are: an overline)
});

test("a sign at twice its line's text takes the next line's full-size type as no limit (old Higher 2008 P1 Q14)", () => {
  const f = 12, gs = [{ c: "∫", x: 114.9, y: 71.5, sz: 23.9, f: SYM, w: 6.5, ink: [114.9, 49.6, 121.8, 74.1] as Box }, ...word("4", 123.2, { y: 65.2, sz: f, w: 6.1 }),
    { c: "x", x: 130.6, y: 65.2, sz: f, f: IT, w: 6 }, ...word("−4", 106.6, { y: 88.5, sz: f, w: 6.5 }), ...word("cos", 120.1, { y: 88.5, sz: f, w: 5.8 })];
  assert.ok(!texs(gs, [], f).some((t) => /limits/.test(t)), texs(gs, [], f).join(" | "));
});

test("a limit's fraction past the sign's middle is still its limit (old Higher 2015 P1 Q19's 3π/4)", () => {
  const gs = [{ c: "∫", x: 195.4, y: 275.4, sz: 17.8, f: SYM, w: 4.9, ink: [195.5, 259.1, 200.6, 277.4] as Box }, { c: "3", x: 201.9, y: 258.9, sz: 7.9, w: 4.1, f: UP }, { c: "π", x: 206.2, y: 258.9, sz: 7.9, w: 4.3, f: SYM },
    { c: "4", x: 204.4, y: 268.3, sz: 7.9, w: 4.1, f: UP }, { c: "0", x: 199.8, y: 278.3, sz: 8.9, w: 4.6, f: UP }, { c: "a", x: 217.2, y: 271.2, sz: 11.9, f: IT, w: 6.2 }];
  const [tex] = texs(gs, [bar(201.9, 210.9, 260.4)], 12);
  assert.ok(/_\{0\}\^\{|\^\{.*\}_\{0\}/.test(tex!) && !/prescript/.test(tex!), tex!);
});

test("a root at a script's size over a closing bracket is its exponent (Mechanics 2026 scheme Q15's […]^{√6})", () => {
  const gs = [{ c: "⎡", x: 121, y: 178.5, sz: 12.1, f: SYM, w: 4.7, ink: [121, 167.4, 125, 179.5] as Box }, { c: "⎣", x: 121, y: 190.1, sz: 12.1, f: SYM, w: 4.7, ink: [121, 178.9, 125, 191] as Box },
    { c: "x", x: 130, y: 187.1, sz: 12.1, f: IT, w: 5.3 }, { c: "⎤", x: 177.7, y: 178.5, sz: 12.1, f: SYM, w: 4.7, ink: [177.9, 167.4, 182.1, 179.5] as Box }, { c: "⎦", x: 177.7, y: 190.1, sz: 12.1, f: SYM, w: 4.7, ink: [177.9, 178.9, 182.1, 191] as Box },
    { c: "6", x: 188.2, y: 170.6, sz: 7.4, w: 3.9, f: UP }];
  const root: D = { box: [183.2, 163.2, 192.7, 171.5], kind: "shape", lines: [[183.4, 168.9, 184.2, 168.5], [184.2, 168.5, 186.2, 171.5], [186.2, 171.5, 188.3, 163.7], [188.3, 163.65, 192.7, 163.65]] };
  assert.deepEqual(texs(gs, [root], 11).length, 1);
});

test("full size after a smaller script, nearer the line than it, is back on the line (old Higher 2015 P1 Q16's log_e 6)", () => {
  const f = 12, gs = [...word("log", 132.1, { y: 135.4, sz: f, w: 5.3 }), { c: "e", x: 148.5, y: 138.7, sz: 9, f: IT, w: 3.6 }, { c: "6", x: 154.7, y: 137.6, sz: f, f: UP, w: 6.3 }, { c: "4", x: 143.4, y: 150.8, sz: f, f: UP, w: 6.3 }];
  assert.deepEqual(texs(gs, [bar(131.6, 161.3, 140.5)], f), ["\\dfrac{\\log_{e}6}{4}"]);
});

test("a small fraction after a tall bracket is its exponent (old Higher 2012 P1 Q14's (2x − 1)^½)", () => {
  const gs = [{ c: "∫", x: 112.7, y: 394.8, sz: 22.1, sy: 1.19, f: SYM, w: 6, ink: [112.7, 370.7, 119.1, 397.6] as Box }, { c: "(", x: 121.8, y: 387.5, sz: 10.9, sy: 1.63, f: SYM, w: 3.7, box: [121.8, 375.5, 125.5, 391] as Box, ink: [122.4, 375.5, 125.1, 391] as Box },
    { c: "2", x: 125.1, y: 386.1, sz: 10.9, f: UP, w: 5.7 }, { c: "x", x: 130.9, y: 386.1, sz: 10.9, f: IT, w: 5.8 }, { c: "−", x: 139.3, y: 386.1, sz: 10.9, f: SYM, w: 6 }, { c: "1", x: 147.2, y: 386.1, sz: 10.9, f: UP, w: 5.7 },
    { c: ")", x: 152, y: 387.6, sz: 10.9, sy: 1.63, f: SYM, w: 3.7, box: [152, 375.6, 155.7, 391] as Box, ink: [152.4, 375.6, 155.1, 391] as Box },
    { c: "1", x: 156.1, y: 374.9, sz: 7.3, f: UP, w: 3.8 }, { c: "2", x: 155.8, y: 383, sz: 7.3, f: UP, w: 3.8 }];
  const [tex] = texs(gs, [bar(155.8, 159.9, 376.6)], 11);
  assert.ok(tex!.endsWith("\\left(2x-1\\right)^{\\tfrac{1}{2}}"), tex!);
});

test("a rule through a number is a scale's tick, no fraction of the numbers either side (N5 Biology 2019 Q3's cylinders)", () => {
  const d = (t: string, x: number, y: number) => word(t, x, { y, sz: 2.7, w: 1.4, ink: undefined });
  const gs = [...d("40", 129, 226.4), ...d("30", 129, 235.3), ...d("20", 129, 244.3)].map((g) => ({ ...g, ink: [g.x, g.y! - 2, g.x + 1.3, g.y! + 0.05] as Box }));
  assert.ok(!texs(gs, [bar(123.4, 132.67, 234.39)], 11).some((t) => t.includes("frac")));
});

test("one arrow shorter than the two capitals under it is their vector (old Higher 2008 P2 Q2's PQ→), a word above it no label", () => {
  const gs = [...word("down", 140, { y: 514.8, sz: 12, w: 6.9 }), { c: "→", x: 112.5, y: 523.4, sz: 12, f: SYM, w: 11.8 }, { c: "P", x: 108.5, y: 532.7, sz: 12, w: 7.6 }, { c: "Q", x: 116.2, y: 532.7, sz: 12, w: 9.6 }];
  assert.deepEqual(texs(gs, [], 12), ["\\overrightarrow{\\mathrm{PQ}}"]);
});

test("a formula reaches back to the brackets it closes over the text's digits and signs (old Higher 2013 scheme Q5)", () => {
  const f = 11, gs = [...word("[(3", 368.4, { y: 149.7, sz: f, w: 3.7, f: UP }), { c: " ", x: 381, y: 149.7, sz: f, w: 3, f: UP }, { c: "–", x: 384.1, y: 149.7, sz: f, w: 5.5, f: UP }, { c: " ", x: 389.6, y: 149.7, sz: f, w: 2.8, f: UP },
    { c: "2", x: 392.4, y: 149.7, sz: f, w: 5.5, f: UP }, { c: "x", x: 397.9, y: 149.7, sz: f, w: 4.9, f: TEXT_IT }, { c: ")", x: 402.8, y: 149.7, sz: f, w: 3.7, f: UP }, { c: "]", x: 406.5, y: 149.7, sz: f, w: 3.6, f: UP }];
  assert.deepEqual(texs(gs, [], f), ["[(3-2x)]"]);
});

test("a limit's small fraction takes no bracket of the next line beside its denominator (Higher 2015 P1 Q12's ∫^{3π/4})", () => {
  const gs: G[] = [{ c: "∫", x: 187.5, y: 283.6, sz: 21, f: SYM, w: 5.7, ink: [187.5, 264.5, 193.2, 285.9] }, { c: "3", x: 196.2, y: 263.8, sz: 7.9, w: 3.9, f: UP }, { c: "π", x: 200.1, y: 263.8, sz: 7.9, w: 4, f: UP },
    { c: "4", x: 198.3, y: 271.6, sz: 7.9, w: 4, f: UP }, { c: "0", x: 193.3, y: 284.6, sz: 8, w: 4, f: UP }, { c: "(", x: 201.8, y: 277.6, sz: 12, w: 4, f: UP }, { c: "a", x: 205.8, y: 277.6, sz: 12, w: 6, f: IT }, { c: ")", x: 212, y: 277.6, sz: 12, w: 4, f: UP }];
  const [tex] = texs(gs, [bar(195.52, 204.88, 265.28)], 12);
  assert.ok(!/prescript/.test(tex!) && /frac\{3/.test(tex!), tex!);
});

test("a denominator's power reaching up to the bar keeps its letter (2026 Higher P1 Q2's 7/x²)", () => {
  const gs: G[] = [{ c: "7", x: 200, y: 239.9, sz: 11, w: 5.8, f: UP }, { c: "x", x: 198, y: 256.4, sz: 12, w: 5.3, f: IT }, { c: "2", x: 203.5, y: 251.6, sz: 7.3, w: 3.8, f: UP }];
  assert.deepEqual(texs(gs, [bar(197.6, 207.6, 244.4)], 12), ["\\dfrac{7}{x^{2}}"]);
});

test("digits stacked in brackets set against what follows are a binomial, no mark (AH 2025 scheme Q1's (4 over 3)(1/x))", () => {
  const b = (c: string, x: number): G => ({ c, x, y: 157, sz: 10.9, sy: 2.16, f: SYM, w: 3.7, box: [x, 140.6, x + 3.7, 162.1], ink: [x + 0.5, 140.6, x + 3.2, 162.1] });
  const gs: G[] = [b("(", 346.6), { c: "4", x: 351.2, y: 148.8, sz: 7.4, w: 3.9, f: SANS }, { c: "3", x: 351.3, y: 160, sz: 7.4, w: 3.9, f: SANS }, b(")", 356.1), b("(", 360.8), { c: "x", x: 365.6, y: 154, sz: 8.3, f: IT, w: 3.7 }, b(")", 370)];
  assert.ok(texs(gs, [], 8.3).some((t) => t.includes("\\begin{aligned}&4\\\\&3")), texs(gs, [], 8.3).join(" | "));
});

test("a function's name and what it takes run on as one limit (old AH 2009 scheme Q5's ln 3/2)", () => {
  const gs: G[] = [{ c: "∫", x: 290.4, y: 113.8, sz: 18, f: SYM, w: 4.9, ink: [290.4, 97.3, 295.7, 115.7] }, { c: "l", x: 297.7, y: 98.9, sz: 7.9, f: UP, w: 2.2 }, { c: "n", x: 299.9, y: 98.9, sz: 7.9, f: UP, w: 3.9 }, { c: "2", x: 305.7, y: 98.9, sz: 7.9, f: UP, w: 3.9 },
    { c: "l", x: 295.7, y: 117.6, sz: 7.9, f: UP, w: 2.2 }, { c: "n", x: 297.9, y: 117.6, sz: 7.9, f: UP, w: 3.9 }, { c: "3", x: 304.5, y: 114.8, sz: 6, f: UP, w: 3 }, { c: "2", x: 304.4, y: 120.1, sz: 6, f: UP, w: 3 }, { c: "e", x: 312.7, y: 110, sz: 12, f: IT, w: 5.3 }];
  const [tex] = texs(gs, [bar(304.4, 307.4, 115.3)], 12);
  assert.ok(/\\ln\\frac\{3\}\{2\}/.test(tex!), tex!);
});

test("a sign leading a script, smaller and set high, is no prescript (Mechanics 2018 scheme Q15's e^{−0·2t})", () => {
  const gs: G[] = [{ c: "e", x: 438, y: 164, sz: 12, f: IT, w: 5.3 }, { c: "−", x: 444.9, y: 154.5, sz: 6, f: SYM, w: 3.3 }, { c: "0", x: 448.2, y: 156.5, sz: 8, f: UP, w: 4.2 }, { c: "·", x: 452.4, y: 155.9, sz: 8, f: UP, w: 2.6 }, { c: "2", x: 455, y: 156.5, sz: 8, f: UP, w: 4.2 }, { c: "t", x: 459.2, y: 155.9, sz: 8, f: IT, w: 2.3 }];
  assert.ok(!texs(gs, [], 12)[0]!.includes("prescript"), texs(gs, [], 12)[0]!);
});

test("dots on the line after a power stay on the line (N5 2024 scheme Q13's x^{3/2}…)", () => {
  const gs: G[] = [{ c: "x", x: 343.1, y: 104.5, sz: 12, f: IT, w: 5.3 }, { c: "3", x: 349.3, y: 91, sz: 7, f: UP, w: 3.5 }, { c: "2", x: 349.3, y: 100.8, sz: 7, f: UP, w: 3.5 }, { c: "…", x: 355.9, y: 104.8, sz: 7, f: SYM, w: 10.3 }];
  assert.ok(!texs(gs, [bar(349, 353, 93.6)], 12)[0]!.includes("prescript"), texs(gs, [bar(349, 353, 93.6)], 12)[0]!);
});

test("large dots among digits set no line's baseline (2022 Higher scheme Q3's 7·8…)", () => {
  const gs: G[] = [{ c: "x", x: 94, y: 610, sz: 12.5, f: IT, w: 5.5 }, { c: "=", x: 102, y: 610, sz: 12.5, f: SYM, w: 6.9 }, { c: "7", x: 111, y: 610, sz: 11.4, f: UP, w: 5.9 }, { c: ".", x: 117, y: 610, sz: 12.5, f: UP, w: 3 }, { c: "8", x: 120, y: 610, sz: 11.4, f: UP, w: 5.9 }, { c: "…", x: 126, y: 610.4, sz: 15.1, f: SYM, w: 15 }];
  assert.ok(!texs(gs, [], 12)[0]!.includes("prescript"), texs(gs, [], 12)[0]!);
});

test("a stack's letter 0.25 em before the next word is the stack's base (old Higher Chemistry 2008 scheme Q5's ⁰₋₁e)", () => {
  const gs: G[] = [{ c: "0", x: 155.6, y: 92.5, sz: 6, f: UP, w: 3 }, { c: "e", x: 158.4, y: 97.7, sz: 11, f: UP, w: 4.9 }, { c: "-", x: 153.6, y: 99.5, sz: 6, f: UP, w: 2 }, { c: "1", x: 155.6, y: 99.5, sz: 6, f: UP, w: 3 }, ...word("or", 166, { y: 97.7, sz: 11, w: 5.3 })];
  assert.ok(texs(gs, [], 11).some((t) => t.includes("mathrm{e}")), texs(gs, [], 11).join(" | "));
});

test("a space set back over the next glyph, the glyphs close, stops no formula and prints no space (Word's 3·08 × 10⁴, Higher Physics 2020 scheme Q2)", () => {
  const u = (c: string, x: number, w = 5.8): G => ({ c, x, y: 221, sz: 11, f: UP, w });
  const gs: G[] = [{ c: "F", x: 134, y: 221, sz: 11, f: IT, w: 6.7 }, { c: "=", x: 144, y: 221, sz: 11, f: SYM, w: 6 }, u("3", 152.2), u("·", 159.2, 2.8), u("0", 163.3), u(" ", 169.6, 2.8), u("8", 170.1), u(" ", 176.3, 2.8), { c: "×", x: 176.5, y: 221, sz: 11, f: SYM, w: 6 }, u("1", 182.6), u("0", 188.4)];
  assert.ok(texs(gs, [], 11).some((t) => /^F=3.*08\\times10$/.test(t) && !t.includes("\\ ")), texs(gs, [], 11).join(" | "));
});

test("a set-back space stops no formula across a wider gap either (2019 Higher Q6's k > 0)", () => {
  const u = (c: string, x: number, w: number, f: number = UP): G => ({ c, x, y: 446.5, sz: 12, f, w });
  const gs: G[] = [u("k", 387.9, 5.3, IT), u(" ", 394.6, 3), u(">", 395.5, 6.6, SYM), u(" ", 402.7, 3), u("0", 403.5, 5.7)];
  assert.deepEqual(texs(gs, [], 12), ["k>0"]);
});

test("a full-size sign on its scripts' own baseline is one of them (AH Engineering 2023 scheme Q5's η_{PV + element})", () => {
  const gs: G[] = [{ c: "η", x: 133.9, y: 96.8, sz: 11.3, f: SYM, w: 6.3 }, { c: "P", x: 139.9, y: 100, sz: 7.5, f: IT, w: 4.1 }, { c: "V", x: 144, y: 100, sz: 7.5, f: IT, w: 4.4 }, { c: "+", x: 149.6, y: 100, sz: 11.3, f: SYM, w: 6.3 }, { c: "e", x: 156.1, y: 100, sz: 7.5, f: IT, w: 4.1 }];
  assert.ok(!texs(gs, [], 11)[0]!.includes("{}_"), texs(gs, [], 11)[0]!);
});

test("a big operator with nothing of its own stays text; with something, it is its formula's", () => {
  assert.deepEqual(texs([...word("the", 100, { sz: 11, w: 5 }), { c: " ", x: 115, sz: 11, w: 3 }, { c: "∑", x: 118, sz: 11, f: SYM, w: 7 }, { c: " ", x: 125, sz: 11, w: 3 }, ...word("of", 128, { sz: 11, w: 5 })], [], 11), []);
  assert.equal(texs([{ c: "∑", x: 118, sz: 11, f: SYM, w: 7 }, { c: "x", x: 125.5, sz: 11, f: IT, w: 5 }], [], 11).length, 1);
});

test("a sign on the baseline of the script of what stands against it takes no script (AH Engineering 2024 scheme Q4's ΣF_V)", () => {
  const gs: G[] = [{ c: "∑", x: 132.5, y: 133.5, sz: 15.8, f: SYM, w: 11.3, ink: [132.9, 121.7, 143.5, 135.1] }, { c: "F", x: 145.2, y: 131.1, sz: 10.5, f: IT, w: 5.6 }, { c: "V", x: 149.9, y: 134.2, sz: 7, f: IT, w: 4.1 }];
  assert.ok(texs(gs, [], 10.5).some((t) => t.includes("F_{V}")), texs(gs, [], 10.5).join(" | "));
});

test("a root over a closing bracket after its subscript is its exponent still (Mechanics 2026 scheme Q15's […]_1^{√6})", () => {
  const gs: G[] = [{ c: "⎡", x: 121, y: 178.5, sz: 12.1, f: SYM, w: 4.7, ink: [121, 167.4, 125, 179.5] }, { c: "⎣", x: 121, y: 190.1, sz: 12.1, f: SYM, w: 4.7, ink: [121, 178.9, 125, 191] },
    { c: "x", x: 130, y: 187.1, sz: 12.1, f: IT, w: 5.3 }, { c: "⎤", x: 177.7, y: 178.5, sz: 12.1, f: SYM, w: 4.7, ink: [177.9, 167.4, 182.1, 179.5] }, { c: "⎦", x: 177.7, y: 190.1, sz: 12.1, f: SYM, w: 4.7, ink: [177.9, 178.9, 182.1, 191] },
    { c: "6", x: 188.2, y: 170.6, sz: 7.4, w: 3.9, f: UP }, { c: "1", x: 183.5, y: 192, sz: 7.4, w: 3.9, f: UP }];
  const root: D = { box: [183.2, 163.2, 192.7, 171.5], kind: "shape", lines: [[183.4, 168.9, 184.2, 168.5], [184.2, 168.5, 186.2, 171.5], [186.2, 171.5, 188.3, 163.7], [188.3, 163.65, 192.7, 163.65]] };
  assert.ok(/\^\{\\sqrt\{6\}\}/.test(texs(gs, [root], 11)[0]!), texs(gs, [root], 11)[0]!);
});

test("a numerator's power as large as its letter is still its power (2017 Higher scheme Q10's x²/2)", () => {
  const gs: G[] = [{ c: "x", x: 417.8, y: 499.9, sz: 11.1, f: IT, w: 4.9 }, { c: "2", x: 423.6, y: 492, sz: 11.1, f: UP, w: 5.6 }, { c: "2", x: 421.2, y: 524.2, sz: 11.1, f: UP, w: 5.6 }];
  assert.deepEqual(texs(gs, [bar(416, 431.5, 507.7)], 11), ["\\dfrac{x^{2}}{2}"]);
});

test("Word's underline of a raised run, from the fraction bar's end over it, is no bar of its own (old Higher Chemistry 2009 scheme Q14's 1×10⁻¹⁴ over 1×10⁻¹)", () => {
  const n = (c: string, x: number, w: number, y: number, raised = false): G => ({ c, x, w, y: raised ? y - 4.98 : y, sz: raised ? 7.02 : 10.98, f: c === "×" ? SYM : UP });
  const gs: G[] = [n("1", 269.81, 5.49, 157.56), n("×", 280.85, 6.03, 157.56), n("1", 292.37, 5.49, 157.56), n("0", 297.89, 5.49, 157.56),
    n("-", 303.35, 2.34, 157.56, true), n("1", 305.7, 3.51, 157.56, true), n("4", 309.23, 3.51, 157.56, true),
    n("1", 271.1, 5.49, 171.36), n("×", 282.11, 6.03, 171.36), n("1", 293.63, 5.49, 171.36), n("0", 299.14, 5.49, 171.36),
    n("-", 304.61, 2.34, 171.36, true), n("1", 306.95, 3.51, 171.36, true)];
  const tex = texs(gs, [{ box: [269.81, 158.76, 303.35, 159.3], kind: "h" }, { box: [303.35, 153.36, 312.71, 153.72], kind: "h" }], 11).join(" ");
  assert.ok(/^\\dfrac\{1\\times10\^\{-14\}\}\{1\\times10\^\{-1\}\}$/.test(tex), tex);
});

test("a box drawn round a formula meets none of its modulus bars; a wire ending on them does (old Higher Mathematics 2007 P2 Q1's |u||v|)", () => {
  const gs: G[] = [{ c: "u", x: 104, y: 101, sz: 12, f: IT, w: 6 }, { c: "=", x: 118, y: 101, sz: 12, f: UP, w: 7 }, { c: "2", x: 128, y: 101, sz: 12, f: UP, w: 6 }];
  const upright = (x: number): D => ({ box: [x, 91.5, x, 104.5], kind: "v", lines: [[x, 91.5, x, 104.5]] });
  const box: D = { box: [80, 80, 150, 115], kind: "shape", lines: [[80, 80, 150, 80], [150, 80, 150, 115], [150, 115, 80, 115], [80, 115, 80, 80]], stroke: 0 };
  assert.ok(texs(gs, [upright(102), upright(111), box], 12).join("").includes("|"), texs(gs, [upright(102), upright(111), box], 12).join(""));
  assert.ok(!texs(gs, [upright(102), upright(111), stroke(102, 104.5, 102, 120), stroke(111, 104.5, 111, 120)], 12).join("").includes("|"));
});

test("a drawn modulus is one formula whatever stands between its bars, and a bracket may stand beside a bar (old Higher 2010 scheme Q4's |k| > 1, old AH 2013 Q13's |f(x + h)|)", () => {
  const upright = (x: number): D => ({ box: [x, 326.04, x, 339.48], kind: "v", lines: [[x, 326.04, x, 339.48]] });
  const k: G[] = [...word("with", 207.36, { y: 335.28, sz: 9.99 }), { c: "k", x: 233.76, y: 335.28, sz: 9.99, w: 4.43 },
    { c: ">", x: 242.76, y: 335.28, sz: 9.99, f: SYM, w: 5.48 }, { c: "1", x: 250.32, y: 335.28, sz: 9.99, f: UP, w: 5 }];
  const ks = texs(k, [upright(232.2), upright(239.28)], 10);
  assert.equal(ks.length, 1, JSON.stringify(ks));
  assert.equal(ks[0], "\\bigl|\\mathrm{k}\\bigr|>1");
  const f: G[] = [{ c: "f", x: 104, y: 101, sz: 12, f: IT, w: 4 }, { c: "(", x: 108.5, y: 101, sz: 12, f: UP, w: 4 }, { c: "x", x: 113, y: 101, sz: 12, f: IT, w: 6 },
    { c: "+", x: 120, y: 101, sz: 12, f: SYM, w: 6 }, { c: "h", x: 127, y: 101, sz: 12, f: IT, w: 6 }, { c: ")", x: 133.5, y: 101, sz: 12, f: UP, w: 4 }];
  const bar = (x: number): D => ({ box: [x, 91.5, x, 104.5], kind: "v", lines: [[x, 91.5, x, 104.5]] });
  assert.equal(texs(f, [bar(102), bar(139.5)], 12).join(" "), "\\bigl|f(x+h)\\bigr|");   // (the h 6.5 pt off the closing bar)
  // a cell diagram's bars, words between them, are no modulus to reach across (old AH Chemistry 2010 Q23's Ni | Ni²⁺(aq) || …)
  const cell: G[] = [...word("Ni", 94, { y: 101, sz: 12, w: 6 }), ...word("aq", 110, { y: 101, sz: 12, w: 6 }), ...word("Cu", 126, { y: 101, sz: 12, w: 6 })];
  assert.ok(!texs(cell, [bar(108), bar(124)], 12).some((t) => t.includes("a")), JSON.stringify(texs(cell, [bar(108), bar(124)], 12)));
  // nor a span holding more than its opening bar: Higher Chemistry 2016 Q12's bonds beside its carbons' ① and ②
  const bonds: G[] = [{ c: "①", x: 104, y: 101, sz: 12, f: UP, w: 9 }, { c: "②", x: 134, y: 101, sz: 12, f: UP, w: 9 }];
  assert.ok(!texs(bonds, [bar(102), bar(132)], 12).some((t) => t.includes("①") && t.includes("②")), JSON.stringify(texs(bonds, [bar(102), bar(132)], 12)));
});

test("a function's name read half italic is set upright, unless every letter reads italic (AH Mathematics 2023 scheme's s\\mathrm{in})", () => {
  const name = (fs: number[]): G[] => [{ c: "s", x: 100, f: fs[0], w: 4.7 }, { c: "i", x: 104.7, f: fs[1], w: 3.3 }, { c: "n", x: 108, f: fs[2], w: 6 },
    { c: "x", x: 116, f: IT, w: 5.5 }, { c: "=", x: 124, f: SYM, w: 6.5 }, { c: "0", x: 133, f: UP, w: 5.5 }];
  assert.match(texs(name([IT, UP, UP]))[0]!, /^\\sin/);
  assert.match(texs(name([IT, IT, IT]))[0]!, /^sin/);   // (printed italic throughout: as printed)
  const tan: G[] = [{ c: "ta", x: 100, f: IT, w: 9.9 }, { c: "n", x: 108.7, f: UP, w: 7.3 }, { c: "x", x: 118, f: IT, w: 5.5 }];   // (AH 2023 P2 Q15's
  assert.ok(!texs(tan).join(" ").includes("ta\\mathrm{n}"), texs(tan).join(" "));                                               //  "ta" one reading)
});

test("a bracket's top and foot printed apart, no extender between, are one bracket (Higher Mathematics 2023 scheme Q8's column)", () => {
  const piece = (c: string, x: number, y0: number, y1: number): G => ({ c, x, y: y1 - 1, sz: 12, f: SYM, w: 4.7, box: [x, y0, x + 4.7, y1], ink: [x + 0.3, y0, x + 4.4, y1] });
  const gs: G[] = [piece("⎛", 100, 516, 528.3), piece("⎜", 100, 528.3, 542.4), piece("⎝", 100, 542.4, 554.8),
    { c: "1", x: 108, y: 525, sz: 12, f: UP, w: 6 }, { c: "−", x: 106, y: 551, sz: 12, f: SYM, w: 6.6 }, { c: "2", x: 113, y: 551, sz: 12, f: UP, w: 6 },
    piece("⎞", 121, 516, 528.3), piece("⎠", 121, 542.4, 554.8)];
  const [tex] = texs(gs, [], 12);
  assert.ok(/\\right\)$/.test(tex!) && !/\)\\end/.test(tex!), tex!);
});

test("an arrow's label is what stands over it, whatever powers its line holds beside it (old AH Mathematics 2015 scheme Q10's \"goes to\")", () => {
  const p = (c: string, x: number, f = UP): G => ({ c, x, y: 294, sz: 8, f, w: 3.6 });
  const gs: G[] = [{ c: "e", x: 100, y: 300, sz: 12, f: IT, w: 5.3 }, p("4", 105.5), p("x", 109.3, IT),
    ...[118, 122, 126, 130, 134].map((x) => ({ c: "⎯", x, y: 300, sz: 12, f: MTX, w: 4.1 })), { c: "→", x: 137.5, y: 300, sz: 12, f: MTX, w: 4.1 },
    ...[..."goes"].map((c, i) => p(c, 118 + 3.6 * i)), ...[..."to"].map((c, i) => p(c, 134 + 3.6 * i)),
    { c: "2", x: 146, y: 300, sz: 12, f: UP, w: 6 }, { c: "e", x: 152, y: 300, sz: 12, f: IT, w: 5.3 }, p("8", 157.5)];
  const tex = texs(gs, [], 12).join(" | ");
  assert.match(tex, /\\xrightarrow\{[^}]*g[^}]*o[^}]*e[^}]*s/, tex);
});

test("a word set letter-spaced, its letters at one pitch, is a word, no product of letters (Higher Environmental Science 2019 Q7's map label)", () => {
  const spaced = (w: string, pitch: number): G[] => [...w].map((c, i) => ({ c, x: 100 + i * (5 + pitch * 10), y: 120, sz: 10, f: IT, w: 5 }));
  assert.deepEqual(texs(spaced("Mediterranean", 0.3), [], 10), []);
  assert.ok(texs(spaced("abcd", 0.3).map((g, i) => (i === 2 ? { ...g, x: g.x + 2 } : g)), [], 10).length);   // (gaps unlike: as before)
});

test("a dashed upright is a table's rule, no modulus's bar", () => {
  const gs: G[] = [{ c: "T", x: 484.9, y: 320.3, sz: 9.9, f: UP, w: 6 }, { c: "6", x: 486.2, y: 333.8, sz: 9.9, f: UP, w: 5 }];
  const rule = (x: number): D => ({ box: [x, 309.6, x, 353], kind: "v", dash: 1 });
  assert.ok(!texs(gs, [rule(475.4), rule(500.3)], 10).some((t) => t.includes("vert") || t.includes("|")));
});

test("a sign raised after a tall bracket is no measure of its row (old Higher 2014 scheme Q5's (…)^{−½})", () => {
  const b = (c: string, x: number): G => ({ c, x, y: 360.3, sz: 7, sy: 2.2, f: SYM, w: 3, box: [x, 346, x + 3, 364], ink: [x + 0.3, 346, x + 2.7, 364] });
  const gs: G[] = [b("(", 182), { c: "x", x: 186, y: 360.3, sz: 12, f: IT, w: 5.3 }, { c: "y", x: 192, y: 360.3, sz: 12, f: IT, w: 5.3 }, b(")", 198), { c: "−", x: 201.5, y: 351.4, sz: 7, f: SYM, w: 3.8 }, { c: "½", x: 205.5, y: 351.4, sz: 7, f: UP, w: 5 }];
  const [tex] = texs(gs, [], 12);
  assert.ok(/\^\{-/.test(tex!) && tex!.includes("½") && tex!.lastIndexOf("}") === tex!.length - 1, tex!);
});

test("two dots over one letter are a double dot, none left over (AH Mechanics 2017 Q12's ẍ)", () => {
  const dot = (x: number) => ({ c: "˙", x, y: 201.3, sz: 12, f: MTX, w: 3.9, ink: [x + 1.4, 193.9, x + 2.6, 195.1] as Box });
  assert.deepEqual(texs([{ c: "x", x: 136.8, y: 201.9, sz: 12, f: IT, w: 5.3 }, dot(136.5), dot(139.2), { c: "=", x: 145, y: 201.9, sz: 12, f: SYM, w: 6.6 }, { c: "y", x: 154.6, y: 201.9, sz: 12, f: IT, w: 5.3 }]), ["\\ddot{x}=y"]);
});

test("a spacing hat in any face is an accent over its letter (AH Statistics' p̂, Times)", () => {
  const hat: G = { c: "ˆ", x: 358.2, y: 110.4, sz: 12.4, f: UP, w: 4.1, ink: [358.6, 102.3, 362, 104.2] };
  const [tex] = texs([hat, { c: "p", x: 357.2, y: 110.9, sz: 12.4, f: IT, w: 6.2 }, { c: "−", x: 365, y: 110.9, sz: 12.4, f: SYM, w: 6 }, { c: "p", x: 373, y: 110.9, sz: 12.4, f: IT, w: 6.2 }], [], 12.4);
  assert.ok(tex?.includes("\\hat{p}") && !tex.includes("ˆ"), String(tex));
});

test("two bars side by side are one double bar, a subscript beside it no reason to be its script (AH Engineering Science 2023 MS Q9's ‖R_A‖)", () => {
  const up = (x: number, y0: number, y1: number): D => ({ box: [x, y0, x, y1], kind: "v" });
  const gs = [{ c: "R", x: 137.1, y: 633.7, f: IT, w: 6.3 }, { c: "A", x: 143.5, y: 636.9, sz: 7.3, f: IT, w: 4.5 }, { c: "=", x: 155.5, y: 633.7, f: SYM, w: 6.1 }, { c: "5", x: 164, y: 633.7, f: UP, w: 5.5 }];
  const [tex] = texs(gs, [up(134.4, 624, 638), up(136, 624, 638), up(150, 624, 638), up(151.7, 624, 638)]);
  assert.ok(/\\bigl\\\|R_\{A\}\\bigr\\\|=5/.test(tex!.replace(/\s/g, "")), String(tex));
});

test("TeX's limit operators are not used for units: a script stays a script (Higher Engineering Science 2025 Q12's teeth min⁻¹)", () => {
  const gs = [...word("min", 100, { y: 100, f: UP }), { c: "−", x: 118, y: 96, sz: 7.3, f: SYM, w: 4 }, { c: "1", x: 122, y: 96, sz: 7.3, f: UP, w: 3.9 }, { c: "=", x: 130, y: 100, f: SYM, w: 6 }, { c: "2", x: 140, y: 100, f: UP, w: 5.5 }];
  assert.ok(!texs(gs).some((t) => t?.includes("\\min")), String(texs(gs)));
});

test("two moduli side by side stay two: their middle bars are no double bar (Higher Mathematics' |u||v|)", () => {
  const up = (x: number): D => ({ box: [x, 90, x, 104], kind: "v" });
  const gs = [{ c: "u", x: 103, y: 100, f: IT, w: 5.5 }, { c: "v", x: 113, y: 100, f: IT, w: 5.5 }, { c: "=", x: 124, y: 100, f: SYM, w: 6 }, { c: "2", x: 134, y: 100, f: UP, w: 5.5 }];
  const [tex] = texs(gs, [up(101), up(109.6), up(111.4), up(120)]);
  assert.ok(!tex!.includes("\\\\|") && (tex!.match(/\|/g) ?? []).length === 4, String(tex));
});

test("a spacing hat on a baseline a little under its letter's, its ink over it, is its accent (AH Statistics 2021 Q10's p̂)", () => {
  const hat: G = { c: "ˆ", x: 329.1, y: 213.9, sz: 11.8, f: UP, w: 6.2, ink: [330.1, 204.1, 334.1, 206.2] };
  const [tex] = texs([hat, { c: "p", x: 329.2, y: 213.3, sz: 11.8, f: IT, w: 5.9, ink: [327.9, 207.9, 334.8, 216] }, { c: "=", x: 338, y: 213.3, sz: 11.8, f: SYM, w: 6 }, { c: "2", x: 347, y: 213.3, sz: 11.8, f: UP, w: 5.6 }], [], 11.8);
  assert.ok(tex?.includes("\\hat{p}"), String(tex));
});

test("a lone drawn bar inside a bracket pair is a conditional's; outside one it stays a stroke", () => {
  const bar = (x: number) => ({ box: [x, 92, x + 0.4, 104] as [number, number, number, number], kind: "v" as const });
  const tall = (c: string, x: number): G => ({ c, x, y: 104, sz: 15, sy: 1.4, f: SYM, w: 5, box: [x, 88, x + 5, 108] });
  assert.match(texs([tall("(", 100), ...word("L", 106, { f: IT, y: 102 }), ...word("CB", 116, { f: IT, y: 102 }), tall(")", 132)], [bar(114)]).join(""), /L.*\|.*C/);
  assert.ok(!texs([...word("which", 60, { y: 102 }), { c: "f", x: 120, y: 102, f: IT, w: 4 }], [bar(114)]).join("").includes("|"));
});

test("Word's macron over a letter, on a baseline of its own, is its bar (AH Statistics 2021 scheme Q7's X̄)", () => {
  assert.deepEqual(texs([{ c: "X", x: 100, f: IT, w: 7 }, { c: "¯", x: 100.5, y: 98, f: IT, w: 6 }]), ["\\bar{X}"]);
});

test("a fraction set on a tall slash, its numerator raised and its denominator lowered, is one part under its bar", () => {
  const gs: G[] = [{ c: "a", x: 108, y: 97, f: IT }, { c: "2", x: 99, y: 111, f: UP, w: 6 }, { c: "x", x: 113, y: 125, f: IT, w: 6 }];
  assert.deepEqual(texs(gs, [bar(98, 124, 100), stroke(100, 126, 114, 102)]), ["\\dfrac{a}{{}^{2}/_{x}}"]);
});

test("a slash between two whole fractions is no fraction's (AH Chemistry 2022's ½/−½); a stroke through a digit strikes it (Higher Mathematics 2016 scheme Q14)", () => {
  const half = (x: number): G[] => [{ c: "1", x, y: 96, f: UP, w: 6 }, { c: "2", x, y: 112, f: UP, w: 6 }];
  assert.ok(!texs([...half(100), ...half(122)], [bar(99, 107, 100), bar(121, 129, 100), stroke(110, 118, 120, 90)]).join("").includes("/"));
  assert.ok(!texs([{ c: "x", x: 100, f: IT, w: 6 }, { c: "=", x: 108, f: UP, w: 6 }, { c: "2", x: 116, f: UP, w: 6 }], [stroke(110, 108, 128, 88)]).join("").includes("/"));
});

test("words in lines of one size under a root are a pile; a script's line is none (AH Engineering Science 2016 Q5's I_B I_A)", () => {
  const gs = [...word("I", 130, { y: 111, f: IT }), ...word("I", 142, { y: 111, f: IT }), { c: "B", x: 134, y: 114, sz: 7, f: UP, w: 4 }, { c: "A", x: 146, y: 114, sz: 7, f: UP, w: 4 }];
  assert.ok(!texs(gs, [bar(129, 160, 101), stroke(119, 113, 121, 111), stroke(121, 111, 125, 118), stroke(125, 118, 129, 101)], 12).join("").includes("aligned"));
});

test("words in lines under one root are a pile, no letters of each other's scripts (AH Statistics 2023 Q2's table)", () => {
  const gs = [...word("crop", 130, { y: 111, f: UP }), ...word("yield", 130, { y: 124, f: UP })];
  assert.match(texs(gs, [bar(129, 160, 101), stroke(119, 113, 121, 111), stroke(121, 111, 125, 128), stroke(125, 128, 129, 101)], 12).join(""), /\\sqrt\{\\left\.\\begin\{aligned\}/);
});

test("a slash printed over a letter strikes it out (N5 Mathematics 2017 scheme Q9's cancelled x)", () => {
  const gs: G[] = [{ c: "2", x: 99.5, y: 100, f: UP, w: 6 }, { c: "x", x: 106.3, y: 100, f: IT, w: 5.5 }, { c: "/", x: 107, y: 101.4, f: UP, w: 3.4 }, { c: "+", x: 114, y: 100, f: UP, w: 6.8 }, { c: "5", x: 122.4, y: 100, f: UP, w: 6 }];
  assert.match(texs(gs).join(""), /\\cancel\{x\}/);
  assert.ok(!texs(gs).join("").includes("/"));
});

test("a true slash beside a letter stays a slash", () => {
  assert.match(texs([{ c: "a", x: 100, f: IT, w: 5.5 }, { c: "/", x: 105.7, f: UP, w: 3.4 }, { c: "b", x: 109.3, f: IT, w: 5.5 }]).join(""), /a\/b/);
});

test("strokes either side of a table's upright pair with nothing: two synthetic divisions in two cells (Higher Mathematics 2015 scheme Q3)", () => {
  const rule = (x: number) => ({ box: [x, 90, x + 0.4, 120] as [number, number, number, number], kind: "v" as const });
  const div = (x: number): G[] => [{ c: "2", x: x - 12, y: 100, f: UP, w: 6 }, { c: "1", x: x + 1, y: 100, f: UP, w: 6 }, { c: "3", x: x + 20, y: 100, f: UP, w: 6 }, { c: "7", x: x + 1, y: 115, f: UP, w: 6 }];
  assert.ok(!texs([...div(100), ...div(300)], [rule(100), rule(300), { box: [280, 60, 280.4, 170], kind: "v" }]).join("").includes("vmatrix"));
});

test("a line drawn from along a rule: a diagram's, the letters over and under it no fraction (Higher Biology 2024 P2 Q1's ribosome on its mRNA)", () => {
  const gs = [...word("AAGC", 150, { y: 95 }), ...word("CGAAGGUU", 120, { y: 112 })];
  assert.match(texs(gs, [bar(120, 176, 100)]).join(""), /\\dfrac/);
  assert.ok(!texs(gs, [bar(120, 176, 100), { box: [140, 100, 180, 140], kind: "shape", lines: [[140, 100, 160, 140], [160, 140, 180, 100]] }]).join("").includes("frac"));
});

test("a script of the next line under a ∫ stays that line's (Mechanics 2026 scheme Q17's (x − 1)³)", () => {
  const gs: G[] = [{ c: "∫", x: 110, y: 100, sz: 18, f: SYM, w: 5, box: [110, 84, 115, 112] }, { c: "x", x: 118, y: 100, f: IT, w: 6 },
    ...word("(x", 96, { y: 118, sz: 12, f: IT }), { c: ")", x: 107.5, y: 118, sz: 12, f: UP, w: 4 }, { c: "3", x: 111.5, y: 114, sz: 7.4, f: UP, w: 3.7 }];
  assert.ok(!texs(gs).join("").includes("limits_{3}"), texs(gs).join(" "));
});

test("a limit between two integrals goes to the one it stands nearer (Mechanics 2022 scheme Q14)", () => {
  const big = (y: number): G => ({ c: "∫", x: 100, y, sz: 18, f: SYM, w: 5, box: [100, y - 16, 105, y + 8] });
  const gs: G[] = [big(100), { c: "x", x: 108, y: 100, f: IT, w: 6 }, big(134), { c: "x", x: 108, y: 134, f: IT, w: 6 }, { c: "v", x: 100.5, y: 116, sz: 8, f: IT, w: 3.6 }, { c: "0", x: 100.5, y: 145, sz: 8, f: UP, w: 4 }];
  assert.match(texs(gs).join(" "), /limits_\{0\}\^\{v\}/);
});

test("a mixed number's fraction on a slash stays raised and lowered, its whole number out of it (N5 Mathematics 2015 scheme Q9's 41⅔)", () => {
  const gs: G[] = [...word("41", 100, { y: 100, f: UP }), { c: "2", x: 113, y: 96, f: UP, w: 6 }, { c: "3", x: 121, y: 106, f: UP, w: 6 }];
  assert.deepEqual(texs(gs, [stroke(114, 108, 126, 88)]), ["41{}^{2}/_{3}"]);
});

test("a same-size exponent under a root is no second line (revised AH Physics 2013 Q15's 10⁻⁶)", () => {
  const gs = [...word("10", 130, { y: 116, f: UP }), ...word("6", 143, { y: 111, f: UP })];
  assert.ok(!texs(gs, [bar(129, 160, 101), stroke(119, 113, 121, 111), stroke(121, 111, 125, 118), stroke(125, 118, 129, 101)], 12).join("").includes("aligned"));
});

test("a bar down a matrix's rows is its separator, no conditional's", () => {
  const big = (c: string, x: number): G => ({ c, x, y: 112, sz: 15, f: SYM, w: 5, box: [x, 84, x + 5, 118] });
  const rows: G[] = [100, 114].flatMap((y) => [{ c: "1", x: 110, y, f: UP, w: 6 }, { c: "2", x: 124, y, f: UP, w: 6 }, { c: "3", x: 140, y, f: UP, w: 6 }]);
  assert.match(texs([big("(", 100), ...rows, big(")", 150)], [{ box: [134, 90, 134.4, 116], kind: "v" }]).join(""), /array/);
});

test("a denominator's row comes with the fraction in its exponent, set against the bar, its baseline far under it (2026 Mechanics scheme Q12)", () => {
  const up = (c: string, x: number) => ({ c, x, y: 427.6, sz: 12, f: UP, w: 5.5 });
  const gs = [{ c: "x", x: 188, y: 402, sz: 12, f: IT, w: 5.3 }, up("(", 171), up("2", 175.2), { c: "x", x: 181.8, y: 427.6, sz: 12, f: IT, w: 5.3 }, up("−", 189.3), up("1", 196.9), up(")", 201.3),
    { c: "1", x: 206.4, y: 413.6, sz: 7.3, f: UP, w: 3.8 }, { c: "2", x: 206.2, y: 423.8, sz: 7.3, f: UP, w: 3.8 }];
  const [f] = texs(gs, [bar(170.5, 212.3, 407), bar(205.8, 210.3, 416.8)], 12);
  assert.match(f!, /^\\dfrac\{x\}\{.*2x-1.*\\t?frac\{1\}\{2\}.*\}$/, String(f));   // (its minus too, inked under the band)
});

test("two tall integrals in a column are two (2017 AH scheme Q16): a new ⌠ under a finished ⌡ starts its own", () => {
  const piece = (c: string, y: number) => ({ c, x: 137.5, y, sz: 12.1, f: SYM, w: 8.3 });
  const stack = (y: number) => [piece("⌠", y), piece("⎮", y + 9.3), piece("⌡", y + 17.2)];
  const fs = texs([...stack(350.6), { c: "x", x: 148, y: 359, sz: 12, f: IT, w: 5.3 }, ...stack(384.2), { c: "y", x: 148, y: 393, sz: 12, f: IT, w: 5.3 }], [], 12);
  assert.equal(fs.join(" ").match(/\\tallint/g)?.length, 2, fs.join(" | "));
});

// ── what the malformed formulas of the Mathematics courses taught ──

test("a bracketed number in a fraction's part is no mark: set small, its exponent as large as it (N5 Applications 2015 scheme Q5)", () => {
  const small = { sz: 6.5, f: UP, w: 3.8 }, gs = [...word("2450−", 390.4, { y: 629.4, sz: 8, f: UP, w: 4.7 }),
    { c: "(", x: 414.9, y: 624.7, ...small, w: 2.7 }, { c: "1", x: 417.6, y: 624.7, ...small }, { c: "2", x: 421.4, y: 624.7, ...small }, { c: "0", x: 425.3, y: 624.7, ...small },
    { c: ")", x: 429.1, y: 624.7, ...small, w: 2.7 }, { c: "2", x: 431.9, y: 622.6, ...small }, { c: "6", x: 423.6, y: 633.4, ...small }, { c: "5", x: 410.9, y: 643.1, sz: 8, f: UP, w: 4.7 }];
  const [tex] = texs(gs, [bar(414.94, 436.06, 627.07), bar(390.43, 435.93, 634.5)]);
  assert.match(tex!, /^\\dfrac\{2450.*\(120\)\^\{2\}.*\{6\}\}\{5\}$/);
});

test("a ½ between brackets set against what is before it is no mark (2026 Higher scheme Q8's denominator)", () => {
  const br = (c: string, x: number): G => ({ c, x, y: 237.2, sz: 12.1, sy: 1.3, f: SYM, w: 4, box: [x, 226.3, x + 4, 240.6] });
  const gs = [{ c: "a", x: 113, y: 214.4, f: IT }, { c: "1", x: 89.8, y: 236.3, f: UP, w: 5.9 }, { c: "+", x: 96.1, y: 236.3, f: SYM, w: 6.7 }, br("(", 104.6), { c: "x", x: 110, y: 236.3, f: IT, w: 5.5 }, br(")", 121.2),
    br("(", 126.3), { c: "1", x: 132.5, y: 232.4, sz: 7.5, f: UP, w: 3.9 }, { c: "2", x: 132.2, y: 239.8, sz: 7.5, f: UP, w: 3.9 }, br(")", 137.9)];
  const [tex] = texs(gs, [bar(131.49, 136.73, 233.33), bar(90.08, 142.3, 223.97)]);
  assert.ok(tex!.includes("\\frac{1}{2}") && tex!.startsWith("\\dfrac{a}"), tex!);
});

test("a small fraction with no full-size row at its height is a row of its brackets (old Higher 2009 scheme Q7's vector)", () => {
  const tall = (c: string, x: number): G => ({ c, x, y: 610, sz: 10, sy: 4, f: SYM, w: 4, box: [x, 580, x + 4, 616] });
  const gs = [tall("(", 424), { c: "3", x: 436, y: 590.4, sz: 7, f: UP, w: 3.5 }, { c: "2", x: 436, y: 599.7, sz: 7, f: UP, w: 3.5 }, { c: "0", x: 436, y: 613.1, sz: 10, f: UP, w: 5 }, tall(")", 454)];
  const [tex] = texs(gs, [bar(435, 440, 592.2)], 10);
  assert.ok(tex!.includes("\\tfrac{3}{2}\\\\") && !tex!.includes("prescript"), tex!);   // (\\tfrac: a pile's rows are set in display style)
});

test("a caret is printed as a caret, never TeX's script sign (2017 Higher scheme Q6's \"^3 → +7\")", () => {
  const gs = [{ c: "^", x: 145, f: IT, w: 5 }, { c: "3", x: 152.5, f: UP, w: 5.8 }, { c: "→", x: 159.1, f: SYM, w: 11.8 }, { c: "+", x: 174.5, f: SYM, w: 6.6 }, { c: "7", x: 183, f: UP, w: 5.8 }];
  assert.deepEqual(texs(gs), ["\\caret\\ 3\\rightarrow+7"]);
});

test("empty brackets stand as far apart as printed (2019 Higher scheme Q8's \"( )³\")", () => {
  const br = (c: string, x: number): G => ({ c, x, y: 361, sz: 12, sy: 1.5, f: SYM, w: 4, box: [x, 350, x + 4, 364] });
  const gs = [{ c: "x", x: 90, y: 360, sz: 11, f: IT }, { c: "=", x: 96, y: 360, f: SYM, w: 6 }, br("(", 103.7), br(")", 114.8)];
  assert.deepEqual(texs(gs), ["x=\\left(\\kern0.62em\\right)"]);
});

test("a fraction takes no piece of a tall bracket over it; the bracket stays whole (old Higher 2008 scheme Q7's […]³₂ over its 19⅓)", () => {
  const piece = (c: string, x: number, y: number): G => ({ c, x, y, sz: 9.5, f: SYM, w: 1.7, box: [x, y - 7.5, x + 1.7, y + 2] });
  const gs = [...[["⎡", 430.9], ["⎢", 437], ["⎣", 438.6]].map(([c, y]) => piece(c as string, 361.6, y as number)), ...word("...", 363.1, { y: 433.6, sz: 9.5, f: UP, w: 2.6 }),
    ...[["⎤", 430.9], ["⎥", 437], ["⎦", 438.6]].map(([c, y]) => piece(c as string, 370.3, y as number)),
    { c: "1", x: 370.4, y: 445, sz: 4.2, f: UP, w: 2.2 }, { c: "3", x: 370.4, y: 451, sz: 4.2, f: UP, w: 2.2 }];
  const found = texs(gs, [bar(370, 373, 446)], 9.5);
  assert.ok(found.some((t) => t.startsWith("\\left[")), JSON.stringify(found));
  assert.ok(!found.some((t) => t.includes("⎦")), JSON.stringify(found));
});

test("a step's number is no row of a tall ∫'s: it stays with the fractions it takes (2018 Mechanics scheme Q2's \"•⁵\")", () => {
  const big = { sz: 12.1, f: SYM, w: 8.3 };
  const gs = [{ c: "•", x: 324.9, y: 368.9, f: SYM, w: 5 }, { c: "5", x: 329.9, y: 364.4, sz: 7, f: UP, w: 3.7 },
    { c: "1", x: 342.4, y: 341.8, sz: 7, f: UP, w: 3.7 }, { c: "⌠", x: 339.5, y: 354.6, ...big }, { c: "⎮", x: 339.5, y: 359.7, ...big }, { c: "⌡", x: 339.5, y: 367.7, ...big }, { c: "0", x: 342.1, y: 375.5, sz: 7, f: UP, w: 3.7 },
    { c: "2", x: 357.9, y: 351.9, sz: 11.1, f: UP, w: 5.8 }, { c: "x", x: 358, y: 368.4, sz: 12.1, f: IT, w: 5.4 }, { c: "d", x: 372, y: 359, sz: 12.1, f: IT, w: 6 }, { c: "x", x: 378, y: 359, sz: 12.1, f: IT, w: 5.4 }];
  const found = texs(gs, [bar(350.12, 371.4, 356.03)]);
  assert.equal(found.filter((t) => t.includes("tallint")).length, 1);
  assert.ok(found.find((t) => t.includes("tallint"))!.includes("\\dfrac{2}{x}"), JSON.stringify(found));
});

test("a tall ∫ in a script keeps its height: the formula's size, not the script's", () => {
  const up = { y: 92, sz: 7.5, f: UP, w: 3.7 }, sign = { c: "∫", x: 106, sz: 12, f: SYM, w: 3.3, y: 92, box: [106, 80, 109.3, 96] as [number, number, number, number], ink: [106, 80, 109.3, 96] as [number, number, number, number] };
  const [tex] = texs([{ c: "e", x: 100, f: IT, w: 5.5 }, sign, { c: "x", x: 110, y: 92, sz: 7.5, f: IT, w: 3.3 }, { c: "d", x: 114, ...up }]);
  assert.ok(!tex!.includes("\\symint") || tex!.includes("\\textstyle\\symint"), tex!);
});

test("a script past its base's reach, with no base after it or none it can stand on, is the base's before it", () => {
  const up = { y: 93, sz: 7, f: UP, w: 3.6 };
  const x = { c: "x", x: 100, y: 100, sz: 16, f: IT, w: 8 }, three = { c: "3", x: 112.5, ...up };   // (4.5 pt on: past NEAR_BASE, in its line's reach)
  assert.deepEqual(texs([x, three]), ["x^{3}"]);                                   // (old Higher 2010 Q12: nothing after it)
  assert.deepEqual(texs([x, three, { c: "(", x: 118, y: 100, sz: 16, f: IT, w: 5 }, { c: "y", x: 123, y: 100, sz: 16, f: IT, w: 8 }, { c: ")", x: 131, y: 100, sz: 16, f: IT, w: 5 }]), ["x^{3}(y)"]);
  assert.deepEqual(texs([{ c: "2", x: 100, ...up }, { c: "3", x: 103.6, ...up }, { c: "U", x: 107.5, f: IT, w: 7.5 }]), ["\\prescript{23}{}{U}"]);   // (a nuclide's stays)
});

test("an exponent holding a fraction is its base's, raised however high: a raised line with a small fraction (2023 Higher scheme Q1's x^{5/3})", () => {
  const small = { sz: 6.8, f: UP, w: 3.6 };
  const gs = [{ c: "y", x: 50, y: 402.5, sz: 11.7, f: IT, w: 5.2 }, { c: "=", x: 58.2, y: 402.5, sz: 11.7, f: SYM, w: 6.5 }, { c: "x", x: 68, y: 402.5, sz: 11.7, f: IT, w: 5.2 },
    { c: "5", x: 74, y: 387.8, ...small }, { c: "3", x: 74, y: 398.4, ...small }];
  const found = texs(gs, [bar(73.82, 77.73, 390.66)], 11.7);
  assert.equal(found.length, 1, JSON.stringify(found));
  assert.match(found[0]!, /^y=x\^\{/);
});

test("arrows side by side keep their own shafts: a head ends its run (old Higher 2008 scheme Q2's PQ→ · PA→)", () => {
  const arrow = (x: number): G[] => [0, 3.9, 7.6].map((d) => ({ c: "⎯", x: x + d, y: 366.1, sz: 9.5, f: MTX, w: 3.9 })).concat({ c: "→", x: x + 8.8, y: 366.1, sz: 9.5, f: MTX, w: 3.9 });
  const gs = [...arrow(416.3), { c: "P", x: 415.8, y: 376.7, sz: 9.5, f: UP, w: 6.3 }, { c: "Q", x: 422.1, y: 376.7, sz: 9.5, f: UP, w: 7.4 }, { c: ".", x: 429, y: 376.7, sz: 9.5, f: UP, w: 2.6 },
    ...arrow(431.5), { c: "P", x: 430.9, y: 376.7, sz: 9.5, f: UP, w: 6.3 }, { c: "A", x: 437.2, y: 376.7, sz: 9.5, f: UP, w: 7.1 }];
  const [tex] = texs(gs, [], 9.5);
  assert.equal(tex!.match(/overrightarrow/g)?.length, 2, tex!);
});

test("a mark stays a mark after a power; a small fraction set against an exponent runs on in it", () => {
  const mark = [{ c: "v", x: 100, f: IT, w: 5 }, { c: "2", x: 105, y: 94, sz: 7, f: UP, w: 3.6 }, { c: "(", x: 110, w: 3.5 }, { c: "1", x: 113.5, w: 5.5 }, { c: ")", x: 119, w: 3.5 }];
  assert.deepEqual(texs(mark), ["v^{2}"]);                                          // (N5 Physics 2023 scheme Q1)
  const small = { sz: 6.5, f: UP, w: 3.3 }, gs = [{ c: "y", x: 100, f: IT, w: 5.5 }, { c: "−", x: 106, y: 92, sz: 7, f: SYM, w: 3.9 },
    { c: "1", x: 110.2, y: 87.5, ...small }, { c: "2", x: 110.2, y: 96, ...small }];
  const [tex] = texs(gs, [bar(110, 113.6, 90)]);
  assert.match(tex!, /^y\^\{/);                                                       // (old Higher 2007 scheme Q10)
  assert.ok(!tex!.includes("}\\frac") && tex!.endsWith("}"), tex!);
});

test("a small fraction after a power is no part of it: x² dy/dx (old AH Mathematics 2009 scheme Q1)", () => {
  const small = { sz: 7, f: IT, w: 3.6 }, gs = [{ c: "x", x: 100, f: IT, w: 5.5 }, { c: "2", x: 105.5, y: 92, sz: 7, f: UP, w: 3.6 },
    { c: "d", x: 109.6, y: 93.5, ...small }, { c: "y", x: 113.2, y: 93.5, ...small }, { c: "d", x: 109.6, y: 103.5, ...small }, { c: "x", x: 113.2, y: 103.5, ...small }];   // (on the axis, no exponent)
  const [tex] = texs(gs, [bar(109.5, 117, 96.5)]);
  assert.ok(tex!.startsWith("x^{2}\\") && !tex!.includes("_{"), tex!);
});

test("full-size type beside a big operator is no limit: a denominator at a tall ∫'s foot (2021 Higher Q2's 6/(x + 5)^{3/2})", () => {
  const big = { sz: 12, f: SYM, w: 8.2 };
  const gs = [{ c: "⌠", x: 110, y: 241, ...big }, { c: "⎮", x: 110, y: 253, ...big }, { c: "⌡", x: 110, y: 264.4, ...big },
    { c: "6", x: 137, y: 243.5, f: UP, w: 5.8 }, { c: "x", x: 126.4, y: 266.2, sz: 12, f: IT, w: 5.4 }, { c: "+", x: 134, y: 266.2, sz: 12, f: SYM, w: 6.6 }, { c: "5", x: 142, y: 266.2, f: UP, w: 5.8 }];
  const [tex] = texs(gs, [bar(120, 155, 249)]);
  assert.ok(!tex!.includes("nolimits") && tex!.includes("\\dfrac{6}{x+"), tex!);
});

test("Symbol's + set a little high among a Word face's stays on its line (old AH Mathematics 2015 Q2's x² + 2)", () => {
  const gs = [{ c: "a", x: 170, y: 229.5, sz: 12.1, f: IT, w: 6 }, { c: "x", x: 156, y: 248, sz: 12.1, f: IT, w: 6.2 }, { c: "2", x: 162.3, y: 242.6, sz: 9.1, f: UP, w: 4.8 },
    { c: "+", x: 170.7, y: 245.8, sz: 12.1, f: SYM, w: 6.6 }, { c: "y", x: 179.4, y: 248, sz: 12.1, f: IT, w: 6.3 }];
  assert.deepEqual(texs(gs, [bar(155.4, 186.2, 234.15)]), ["\\dfrac{a}{x^{2}+y}"]);
});

test("a base stands beside its stack of scripts up to a quarter em on (old Higher Chemistry 2010 Q40's ²⁰⁷₈₂Pb)", () => {
  const s = { sz: 7, f: UP, w: 3.6 }, gs = [...[["2", 352.5], ["0", 356], ["7", 359.5]].map(([c, x]) => ({ c: c as string, x: x as number, y: 233.6, ...s })),
    ...[["8", 356], ["2", 359.5]].map(([c, x]) => ({ c: c as string, x: x as number, y: 243.7, ...s })), { c: "P", x: 365.1, y: 240, sz: 10, f: UP, w: 6.3 }, { c: "b", x: 371.5, y: 240, sz: 10, f: UP, w: 5.7 }];
  assert.ok(texs(gs, [], 10).some((t) => t.startsWith("\\prescript{207}{82}")), JSON.stringify(texs(gs, [], 10)));
});


// ── the malformed of 2026-11-01: lines, parts, rows ──

test("a script set as large as its base is known by where it stands (2022 Higher scheme Q10's (600 − 210)ᵏ, 2019 Higher Physics scheme Q11's θ_c)", () => {
  assert.deepEqual(texs([{ c: "2", x: 100, y: 100, sz: 12, f: UP, w: 6 }, { c: "x", x: 106, y: 100, sz: 12, f: IT, w: 5.5 }, { c: "k", x: 111.5, y: 94.3, sz: 12.5, f: IT, w: 5.5 }], [], 12), ["2x^{k}"]);
  assert.deepEqual(texs([{ c: "y", x: 100, y: 100, f: IT, w: 5 }, { c: "=", x: 107, y: 100, f: SYM, w: 6 }, { c: "v", x: 115, y: 100, f: IT, w: 5 }, { c: "d", x: 120, y: 106.2, f: IT, w: 5 }]), ["y=v_{d}"]);
});

test("what a script follows goes before what it stands before (AH 2023 scheme Q7's bold e⁵ˣ on a line of its own, the comma after it on the text's)", () => {
  const gs: G[] = [...word("gives", 100), { c: "e", x: 130, y: 311.6, sz: 12.8, f: IT, w: 6 }, { c: "5", x: 136, y: 305.8, sz: 9, f: UP, w: 4.5 }, { c: "x", x: 140.5, y: 305.8, sz: 8.6, f: IT, w: 4 }, { c: ",", x: 146, y: 310.4 }];
  gs.slice(0, 5).forEach((g) => { g.y = 310.4; });
  assert.deepEqual(texs(gs), ["e^{5x}"]);
});

test("a run a little off the baseline of what it runs through is one row with it (2018 Mechanics scheme Q15's e^{−0·2t})", () => {
  const gs: G[] = [{ c: "e", x: 100, y: 100, sz: 12, f: IT, w: 5.5 }, { c: "0", x: 106, y: 96, sz: 8, f: UP, w: 4 }, { c: "·", x: 110, y: 95.4, sz: 8, f: SYM, w: 2.5 }, { c: "2", x: 113, y: 96, sz: 8, f: UP, w: 4 }, { c: "t", x: 117, y: 95.4, sz: 8, f: IT, w: 3 }];
  assert.ok(/e\^\{0.*2.*t\}/.test(texs(gs, [], 12)[0]!), texs(gs, [], 12)[0]!);
});

test("an argument in an editor's stretched brackets is no mark, its f's ink past its advance (2024 AH scheme Q7's f(0) = 1)", () => {
  const gs: G[] = [{ c: "f", x: 100, y: 100, sz: 12, f: IT, w: 3.4, ink: [100, 91, 105.8, 102.5] }, { c: "(", x: 107.3, y: 100.9, sz: 11.8, f: SYM, w: 3.9, sy: 1.32 }, { c: "0", x: 112.1, y: 100, sz: 11, f: UP, w: 5.5 },
    { c: ")", x: 118.8, y: 100.9, sz: 11.8, f: SYM, w: 3.9, sy: 1.32 }, { c: "=", x: 125.4, y: 100, sz: 12, f: SYM, w: 6.6 }, { c: "1", x: 133.8, y: 100, sz: 11, f: UP, w: 5.5 }];
  assert.deepEqual(texs(gs, [], 12), ["f\\left(0\\right)=1"]);
});

test("nor after a script (2021 AH scheme Q4's s_Q(3)), though a typed mark there is one (N5 Physics 2023 scheme Q1's v²  (1))", () => {
  const stretched: G[] = [{ c: "s", x: 100, y: 100, sz: 12, f: IT, w: 4.7 }, { c: "Q", x: 104.7, y: 103, sz: 7, f: UP, w: 5 }, { c: "(", x: 112.8, y: 100.9, sz: 11.8, f: SYM, w: 3.9, sy: 1.34 }, { c: "3", x: 117.6, y: 100, sz: 11, f: UP, w: 5.5 },
    { c: ")", x: 124.3, y: 100.9, sz: 11.8, f: SYM, w: 3.9, sy: 1.34 }];
  assert.deepEqual(texs(stretched, [], 12), ["s_{\\mathrm{Q}}\\left(3\\right)"]);
  const typed: G[] = [{ c: "v", x: 100, y: 100, sz: 12, f: IT, w: 5.3 }, { c: "2", x: 105.3, y: 95, sz: 7, f: UP, w: 3.5 }, ...word("(1)", 112, { y: 100, sz: 12 })];
  assert.deepEqual(texs(typed, [], 12), ["v^{2}"]);
});

test("a fraction's brackets with no row take the line of what they stand after, past its power (2023 AH scheme Q5's (3x)^{8−r}(−2/x²)^r)", () => {
  const sc = { y: 595.3, sz: 7, f: UP }, big = { sz: 12, f: SYM, w: 4.6 };
  const gs: G[] = [{ c: "y", x: 70, y: 602.4, sz: 12, f: IT, w: 5.3 }, { c: "=", x: 78, y: 602.4, sz: 12, f: SYM, w: 6.6 }, { c: "(", x: 89, y: 603.3, sz: 11.9, f: SYM, w: 4, sy: 1.3 }, { c: "3", x: 94, y: 602.4, sz: 11, f: UP, w: 5.5 }, { c: "x", x: 100, y: 602.4, sz: 12, f: IT, w: 5.3 }, { c: ")", x: 105.9, y: 603.3, sz: 11.9, f: SYM, w: 4, sy: 1.3 },
    { c: "8", x: 110, ...sc, w: 3.6 }, { c: "−", x: 114, ...sc, w: 3.8 }, { c: "r", x: 118.2, ...sc, f: IT, w: 2.7 },
    { c: "⎛", x: 123.8, y: 595.9, ...big }, { c: "⎜", x: 123.8, y: 605.6, ...big }, { c: "⎝", x: 123.8, y: 613.1, ...big }, { c: "−", x: 131, y: 594.9, sz: 12, f: SYM, w: 6.6 }, { c: "2", x: 137.6, y: 594.9, sz: 11, f: UP, w: 5.8 },
    { c: "x", x: 132.1, y: 611.8, sz: 12, f: IT, w: 5.3 }, { c: "2", x: 138, y: 606.4, sz: 7, f: UP, w: 3.6 }, { c: "⎞", x: 145.6, y: 595.9, ...big }, { c: "⎟", x: 145.6, y: 605.6, ...big }, { c: "⎠", x: 145.6, y: 613.1, ...big },
    { c: "r", x: 150.6, y: 587.7, sz: 7, f: IT, w: 2.7 }];
  assert.deepEqual(texs(gs, [bar(130.5, 144, 600)], 12), ["y=\\left(3x\\right)^{8-r}\\left(\\dfrac{-2}{x^{2}}\\right)^{r}"]);
});

test("a subscript past its size's reach under a bar is its letter's (N5 Physics 2020 Q7's R₁)", () => {
  const gs: G[] = [{ c: "a", x: 165, y: 93.8, sz: 13.3, f: IT, w: 6 }, { c: "R", x: 152, y: 112.7, sz: 13.3, f: IT, w: 8 }, { c: "1", x: 158, y: 116.2, sz: 7.7, f: UP, w: 4 }, { c: "+", x: 164, y: 112.7, sz: 13.3, f: SYM, w: 7 },
    { c: "R", x: 172, y: 112.7, sz: 13.3, f: IT, w: 6 }, { c: "2", x: 178, y: 116.2, sz: 7.7, f: UP, w: 4 }];
  assert.deepEqual(texs(gs, [bar(151.4, 183.2, 98.9)], 13.3), ["\\dfrac{a}{R_{1}+R_{2}}"]);
});

test("a numerator's row beside a tall bracket is the numerator's (2019 AH scheme Q17's 63(1 − …))", () => {
  const br = (c: string, x: number): G => ({ c, x, y: 251, sz: 12, sy: 2.4, f: SYM, w: 4, box: [x, 232, x + 4, 259] });
  const gs: G[] = [{ c: "6", x: 118, y: 248, f: UP, w: 6 }, { c: "3", x: 124, y: 248, f: UP, w: 6 }, br("(", 131), { c: "x", x: 136, y: 248, f: IT, w: 6 }, br(")", 143), { c: "2", x: 130, y: 276, f: UP, w: 6 }];
  assert.ok(texs(gs, [bar(116, 149, 262)])[0]!.startsWith("\\dfrac{63"), texs(gs, [bar(116, 149, 262)])[0]!);
});

test("a line above is no numerator for the 1 under its end (old Higher 2013 scheme Q23's 1/√3 under \"or −2\")", () => {
  const gs: G[] = [...word("k = 2 or", 368, { sz: 10 }).map((g) => ({ ...g, y: 419.2 })), { c: "1", x: 400, y: 427.4, sz: 7, f: UP, w: 3.5 }, { c: "2", x: 400, y: 437, sz: 7, f: UP, w: 3.5 }];
  assert.ok(texs(gs, [bar(397.9, 406.5, 430.4)], 10).some((t) => t.includes("{1}{2}")), JSON.stringify(texs(gs, [bar(397.9, 406.5, 430.4)], 10)));
});

test("a fraction's numerator takes no text past its bar (N5 Applications 2025 scheme Q5's \"4/3, this should be\")", () => {
  const gs: G[] = [{ c: "4", x: 319, y: 303.5, sz: 14, f: UP, w: 7 }, ...word(", this", 330).map((g) => ({ ...g, y: 306.5 })), { c: "3", x: 319, y: 319.2, sz: 14, f: UP, w: 7 }];
  assert.ok(!texs(gs, [bar(318.5, 326.5, 310)], 11).some((t) => t.includes("this") || t.includes("mathrm")), JSON.stringify(texs(gs, [bar(318.5, 326.5, 310)], 11)));
});

test("a ? is a numerator (N5 Mathematics 2018 scheme Q9's ?/sin 38)", () => {
  const gs: G[] = [{ c: "?", x: 139, y: 417.6, sz: 11.5, f: UP, w: 5.5 }, { c: "x", x: 127, y: 434.7, sz: 11.5, f: IT, w: 6 }, { c: "y", x: 145, y: 434.7, sz: 11.5, f: IT, w: 6 }];
  assert.ok(texs(gs, [bar(127, 155.6, 421.9)], 11.5)[0]!.startsWith("\\dfrac{?}"), texs(gs, [bar(127, 155.6, 421.9)], 11.5)[0]!);
});

test("a row under a rule running on past it over a sign is working, no denominator (2016 Higher scheme Q3's long division)", () => {
  const gs: G[] = [...word("2x", 370, { sz: 12 }).map((g) => ({ ...g, y: 449.2 })), { c: "x", x: 395, y: 467.3, sz: 12, f: IT, w: 6 }, { c: "2", x: 401, y: 467.3, sz: 12, f: UP, w: 6 }, { c: "+", x: 421, y: 467.3, sz: 12, f: SYM, w: 7 }, { c: "3", x: 430, y: 467.3, sz: 12, f: UP, w: 6 }];
  assert.ok(!texs(gs, [bar(370, 418, 452)], 12).some((t) => t.includes("frac")), JSON.stringify(texs(gs, [bar(370, 418, 452)], 12)));
});

test("a part typed off its bar's middle stays there (N5 Chemistry 2015 scheme Q15's 1)", () => {
  const gs: G[] = [...word("a", 100, { w: 40 }).map((g) => ({ ...g, y: 90 })), { c: "1", x: 132, y: 107, f: UP, w: 6 }];
  assert.ok(/\\kern[\d.]+em\s*1/.test(texs(gs, [bar(100, 140, 95)])[0]!), texs(gs, [bar(100, 140, 95)])[0]!);
});

test("a power after its subscript's end stands after it, no stack (AH Engineering 2025 scheme Q9's I_ON ²)", () => {
  const gs: G[] = [{ c: "I", x: 100, y: 100, f: IT, w: 3 }, { c: "O", x: 103, y: 103, sz: 7.3, f: IT, w: 5 }, { c: "N", x: 108, y: 103, sz: 7.3, f: IT, w: 5 }, { c: "2", x: 113.5, y: 95.6, sz: 7.3, f: UP, w: 3.6 }, { c: "+", x: 118, y: 100, f: SYM, w: 6 }, { c: "x", x: 126, y: 100, f: IT, w: 5 }];
  assert.ok(texs(gs)[0]!.includes("{}^{2}"), texs(gs)[0]!);
});

test("a limit's run stops at a bracket beside the sign (2017 AH scheme Q10's ∑ with r = 1 under it, its ⎝ on that row)", () => {
  const gs: G[] = [{ c: "∑", x: 298.1, y: 91.8, sz: 15.9, f: SYM, w: 11.3 }, { c: "n", x: 302.1, y: 76.7, sz: 6.1, f: IT, w: 3 }, { c: "r", x: 299.3, y: 100.6, sz: 6.1, f: IT, w: 2.4 }, { c: "=", x: 302.3, y: 100.6, sz: 6.1, f: SYM, w: 3.4 }, { c: "1", x: 305.3, y: 100.6, sz: 6.1, f: UP, w: 3.1 },
    { c: "x", x: 316, y: 89, sz: 10.6, f: IT, w: 5 }];
  assert.ok(texs(gs, [], 10.6)[0]!.includes("_{r=1}"), texs(gs, [], 10.6)[0]!);
});

test("a formula's first bracket it cannot close is the text's, its unit in the text (2019 Higher Physics scheme Q1's \"(a = 32·9 (m s⁻²))\")", () => {
  const gs: G[] = [{ c: "(", x: 100, y: 100, f: IT, w: 4 }, { c: "a", x: 104, y: 100, f: IT, w: 6 }, { c: "=", x: 112, y: 100, f: SYM, w: 6 }, { c: "3", x: 120, y: 100, f: UP, w: 6 }, { c: "(", x: 130, y: 100, f: TEXT, w: 4 }, ...word("m", 134).map((g) => ({ ...g, y: 100 })), { c: ")", x: 146, y: 100, f: TEXT, w: 4 }, { c: ")", x: 150, y: 100, f: TEXT, w: 4 }];
  assert.deepEqual(texs(gs), ["a=3"]);
});

test("a letter of its own against a bracket is what it names (AH Statistics 2024 scheme Q7's E(X))", () => {
  const gs: G[] = [...word("E", 100), { c: "(", x: 107, f: UP, w: 4 }, { c: "X", x: 111, f: IT, w: 7 }, { c: ")", x: 118, f: UP, w: 4 }];
  assert.ok(texs(gs)[0]!.includes("E"), texs(gs)[0]!);
});

test("a script's letter is taken with it, however far a script stands (AH Statistics 2017 scheme Q8's σ²; old Higher 2011 Q3's u_{n+1})", () => {
  assert.deepEqual(texs([{ c: "σ", x: 100, y: 100, f: SYM, w: 7 }, { c: "2", x: 110, y: 95.6, sz: 7, f: IT, w: 3.6 }, { c: "=", x: 116, y: 100, f: SYM, w: 6 }, { c: "4", x: 124, y: 100, f: IT, w: 6 }]), ["\\mathrm{σ}^{2}=4"]);
  const gs: G[] = [...word("u", 100), ...word("n", 106, { sz: 7 }).map((g) => ({ ...g, y: 103.6 })), { c: "+", x: 110, y: 103.6, sz: 7, f: SYM, w: 4 }, { c: "1", x: 114, y: 103.6, sz: 7, f: UP, w: 4 }, { c: "=", x: 120, f: SYM, w: 6 }, { c: "x", x: 128, f: IT, w: 6 }];
  assert.ok(texs(gs)[0]!.includes("_{\\mathrm{n}+1}"), texs(gs)[0]!);
});

// Equation objects (pdf/objects.ts): printed as one thing, so what the text would keep on a formula's line joins it.
test("an equation object's digits, signs and letters join the formula on its line, in the house face too", () => {
  const gs = [...word("80 000", 100, { o: 0 }), ...word("÷", 135, { o: 0 }), { c: "x", x: 145, f: IT, o: 0 }, ...word("=", 155, { o: 0 }), ...word("2", 165, { o: 0 })];
  const fs = read(gs);
  assert.equal(fs.length, 1);
  assert.equal(fs[0]!.tex.replace(/\\ /g, " "), "80 000\\div x=2");
});

test("without an object the same line is cut as before", () => {
  const gs = [...word("80 000", 100), ...word("÷", 135), { c: "x", x: 145, f: IT }, ...word("=", 155), ...word("2", 165)];
  assert.ok(read(gs).every((f) => !f.tex.includes("80")));
});

test("a word in an equation object parts two formulas, as in a line of text", () => {
  const gs = [{ c: "x", x: 100, f: IT, o: 0 }, ...word("=", 110, { o: 0 }), ...word("2", 120, { o: 0 }), ...word("and", 132, { o: 0 }), { c: "y", x: 155, f: IT, o: 0 }, ...word("=", 165, { o: 0 }), ...word("3", 175, { o: 0 })];
  assert.deepEqual(read(gs).map((f) => f.tex), ["x=2", "y=3"]);
});

test("an object's line with no seed makes no formula: digits stay text", () => {
  assert.equal(read(word("1089", 100, { o: 0 })).length, 0);
  assert.equal(read([...word("1089", 100, { o: 0 }), ...word("cm", 130, { o: 0 })]).length, 0);
});

test("a name in capitals joins, a choice's OR does not", () => {
  const gs = [...word("BC", 100, { o: 0 }), ...word("=", 118, { o: 0 }), { c: "x", x: 130, f: IT, o: 0 }];
  assert.equal(read(gs).length, 1);
  assert.ok(read(gs)[0]!.tex.includes("BC"));
  const or = [{ c: "x", x: 100, f: IT, o: 0 }, ...word("OR", 112, { o: 0 }), { c: "y", x: 135, f: IT, o: 0 }];
  assert.deepEqual(read(or).map((f) => f.tex), ["x", "y"]);
});

test("a function's name in the text face joins inside an object: tan x cos x = sin x", () => {
  const gs = [...word("tan", 100, { o: 0 }), { c: "x", x: 116.5, f: IT, o: 0 }, ...word("cos", 123, { o: 0 }), { c: "x", x: 139.5, f: IT, o: 0 }, ...word("=", 147, { o: 0 }), ...word("sin", 156, { o: 0 }), { c: "x", x: 172, f: IT, o: 0 }];
  const fs = read(gs);
  assert.equal(fs.length, 1);
  assert.ok(fs[0]!.tex.includes("\\cos"));
});

test("a formula is not cut at an object's edge: what stands beside it stays as read", () => {
  const gs = [{ c: "x", x: 100, f: IT }, ...word("=", 110), { c: "y", x: 120, f: IT, o: 0 }];
  const fs = read(gs);
  assert.equal(fs.length, 1);
});

test("a full-size ∑ stays on its line before a prescript (2016 AH scheme Q6's ∑ ¹³C_r, one object)", () => {
  const gs = [{ c: "∑", x: 100, sz: 16.5, f: SYM, y: 104, box: [100, 90, 112, 108] as Box, ink: [100, 90, 112, 108] as Box, o: 0 }, ...word("13", 114, { y: 95.6, sz: 7.3, o: 0 }), { c: "C", x: 124, f: IT, o: 0 }, { c: "r", x: 133, y: 102.7, sz: 7.3, f: IT, o: 0 }];
  const [f] = read(gs);
  assert.ok(f && !/\\prescript\{\{/.test(f.tex), f?.tex ?? "none read");
});

test("an object's columns stay apart: formulas a wide gap apart keep their places (2022 AH scheme Q4's f(x) beside f(0))", () => {
  const gs = [{ c: "x", x: 100, f: IT, o: 0 }, ...word("=", 110, { o: 0 }), ...word("2", 120, { o: 0 }), { c: "y", x: 190, f: IT, o: 0 }, ...word("=", 200, { o: 0 }), ...word("3", 210, { o: 0 })];
  assert.deepEqual(read(gs).map((f) => f.tex), ["x=2", "y=3"]);
});

test("a word's script stays with it: its last letter is no base (2022 Higher scheme Q1's Midpoint_AB)", () => {
  const gs = [...word("Midpoint", 100, { o: 0 }), ...word("AB", 139, { y: 103, sz: 7.3, o: 0 }), ...word("(", 152, { o: 0 }), { c: "x", x: 157, f: IT, o: 0 }, ...word(")", 163, { o: 0 })];
  const fs = read(gs);
  assert.ok(fs.every((f) => !f.tex.includes("mathrm{t}") && !f.tex.includes("AB")), JSON.stringify(fs.map((f) => f.tex)));
});

test("an italic note's words stay words, a letter in it a formula (old Higher 2007 P2 Q11's \"In (a) look out\")", () => {
  const it = { f: TEXT_IT, o: 0 };
  const gs = [...word("In", 100, it), ...word("(", 113, it), { c: "a", x: 117, f: IT, o: 0 }, ...word(")", 123, it), ...word("look", 130, it)];
  assert.deepEqual(read(gs).map((f) => f.tex), ["a"]);
});

test("an abbreviation is a word (old Higher 2007 P2 Q9's e.g.)", () => {
  const gs = [...word("e.g.", 100, { o: 0 }), ...word("(", 122, { o: 0 }), { c: "x", x: 127, f: IT, o: 0 }, ...word(")", 133, { o: 0 })];
  assert.ok(read(gs).every((f) => !f.tex.includes("mathrm{e}")), JSON.stringify(read(gs).map((f) => f.tex)));
});

test("two letters with a script on the last are a coefficient and its base (old AH 2015 scheme Q16's B e⁻ˣ)", () => {
  const gs = [{ c: "x", x: 90, f: IT, o: 0 }, ...word("+", 97, { o: 0 }), ...word("B", 106, { o: 0 }), ...word("e", 113.3, { o: 0 }), { c: "x", x: 119, y: 95, sz: 7.3, f: IT, o: 0 }];
  const fs = read(gs);
  assert.equal(fs.length, 1, JSON.stringify(fs.map((f) => f.tex)));
  assert.ok(/B/.test(fs[0]!.tex));
});

test("a big operator in an exponent stays there: e^{∫…} (2024 AH scheme Q13), only a prescript's sign stands on the line", () => {
  const gs = [{ c: "e", x: 100, f: IT }, { c: "∫", x: 106, y: 95, sz: 8, f: SYM, box: [106, 87, 110, 98] as Box, ink: [106, 87, 110, 98] as Box }, { c: "x", x: 111, y: 95, sz: 7.3, f: IT }, { c: "d", x: 116, y: 95, sz: 7.3, f: IT }, { c: "x", x: 120, y: 95, sz: 7.3, f: IT }];
  const [tex] = texs(gs);
  assert.ok(tex && /^e\^\{/.test(tex), tex ?? "none read");
});

test("a function's name set against its letter joins (2022 N5 scheme Q9's cosB); capitals past three letters are a word", () => {
  const cos = [{ c: "x", x: 100, f: IT, o: 0 }, ...word("×", 108, { o: 0 }), ...word("cosB", 118, { o: 0 })];
  assert.ok(read(cos)[0]!.tex.includes("cosB") || read(cos)[0]!.tex.includes("\\cos"), read(cos)[0]!.tex);
  assert.ok(/B/.test(read(cos)[0]!.tex), read(cos)[0]!.tex);
  const only = [{ c: "x", x: 100, f: IT, o: 0 }, ...word("=", 108, { o: 0 }), ...word("2", 116, { o: 0 }), ...word("ONLY", 126, { o: 0 })];
  assert.ok(!read(only)[0]!.tex.includes("ONLY"), read(only)[0]!.tex);
});

test("straight quotes stay text: a formula is no quotation's", () => {
  const gs = [...word('"', 100, { o: 0 }), { c: "a", x: 105, f: IT, o: 0 }, ...word('"', 111, { o: 0 })];
  assert.deepEqual(read(gs).map((f) => f.tex), ["a"]);
});

test("a line of words by a fraction's numerator is no subscript of it (Mechanics 2025 scheme Q6's \"find dy/dt and dx/dt\")", () => {
  const up = { y: 96.8, sz: 12.6, f: IT, w: 6 }, down = { y: 113.2, sz: 12.6, f: IT, w: 6 };
  const gs: G[] = [...word("find", 130, { y: 103.7 }), { c: "d", x: 171, ...up }, { c: "y", x: 177, ...up }, { c: "d", x: 171, ...down }, { c: "t", x: 177, ...down },
    ...word("and", 190, { y: 103.7 }), { c: "d", x: 213, ...up }, { c: "x", x: 219, ...up }, { c: "d", x: 213, ...down }, { c: "t", x: 219, ...down }];
  const fs = read(gs, [bar(171, 183, 100.5), bar(213, 225, 100.5)]);
  assert.deepEqual(fs.map((f) => f.tex), ["\\dfrac{dy}{dt}", "\\dfrac{dx}{dt}"]);
});

test("a drawn modulus bar across its line is on it, however small what stands beside it (Mechanics 2024 scheme Q19)", () => {
  const stroke1 = stroke(120, 306, 120, 330), stroke2 = stroke(150, 306, 150, 330);
  const gs: G[] = [{ c: "a", x: 100, y: 319, sz: 13.2, f: IT }, { c: "v", x: 122, y: 322.5, sz: 8.1, f: IT }, { c: "r", x: 128, y: 319, sz: 13.2, f: IT }, { c: "P", x: 136, y: 322.5, sz: 8.1, f: IT }, { c: "b", x: 155, y: 319, sz: 13.2, f: IT }];
  const fs = read(gs, [stroke1, stroke2]);
  assert.ok(fs.every((f) => !/prescript\{\}\{\\vert|\^\{\\vert/.test(f.tex)), JSON.stringify(fs.map((f) => f.tex)));
});

test("a denominator is whole: a part stopping inside a word is an underlined word's next line (Higher Human Biology 2017 scheme Q12 A's \"nucleotides\")", () => {
  const num = word("DNA", 120, { y: 90, f: UP, sz: 12, w: 8 }), den = word("nucleotides", 100, { y: 106, f: UP, sz: 12, w: 6 });
  assert.ok(!texs([...num, ...den], [bar(118, 146, 94)]).some((t) => t.includes("frac")));
});

test("a part ending where its bar does, what follows no letter of it, stays a fraction", () => {
  const num = word("dy", 120, { y: 90, f: IT, sz: 12, w: 6 }), den = word("dx", 120, { y: 106, f: IT, sz: 12, w: 6 });
  assert.ok(texs([...num, ...den], [bar(119, 133, 94)]).some((t) => t.includes("frac")));
});

test("a gap wider than a row's letter pitch is a space between upright words (AH Engineering Science 2016 Q3), letters set apart alike are one word though a pair touches (Word's cosec)", () => {
  const spaced = (text: string, gaps: Record<number, number>) => { let x = 100; return [...text].map((c, k) => { const g = { c, x, y: 100, f: UP, sz: 12, w: 6, box: [x, 91, x + 6, 103] as Box }; x += 6 + (gaps[k] ?? 0); return g; }); };
  const words = [{ c: "=", x: 90, y: 100, f: SYM, sz: 12, w: 6 }, ...spaced("powerfor", { 4: 1.8 })];
  assert.ok(texs(words).some((t) => t.includes("\\ ")), texs(words).join(" "));
  const name = [{ c: "=", x: 90, y: 100, f: SYM, sz: 12, w: 6 }, ...spaced("powerfor", { 0: 1.5, 1: 1.5, 2: 1.5, 3: 0, 4: 1.5, 5: 1.5, 6: 1.5 })];
  assert.ok(!texs(name).some((t) => t.includes("\\ ")), texs(name).join(" "));
});

test("a fraction its size leaves in doubt, raised after its base, is its power, set \\tfrac (old Higher 2014 scheme Q5's (3t+4)^{1/2})", () => {
  const gs: G[] = [{ c: "(", x: 100, y: 120, sz: 12.3, f: UP, w: 4.1 }, { c: "3", x: 104.1, y: 120, sz: 12.3, f: UP, w: 6.2 }, { c: "t", x: 110.3, y: 120, sz: 12.3, f: IT, w: 3.4 },
    { c: "+", x: 115, y: 120, sz: 12.3, f: SYM, w: 6.9 }, { c: "4", x: 123.2, y: 120, sz: 12.3, f: UP, w: 6.2 }, { c: ")", x: 129.4, y: 120, sz: 12.3, f: UP, w: 4.1 },
    { c: "1", x: 134.6, y: 107.7, sz: 10.02, f: UP, w: 5 }, { c: "2", x: 134.6, y: 118.2, sz: 10.02, f: UP, w: 5 }];
  assert.deepEqual(texs(gs, [bar(134, 140.2, 109.2)]).map((t) => t.replace(/\\left|\\right/g, "")), ["(3t+4)^{\\tfrac{1}{2}}"]);
});

test("a line of brackets and dots alone is sized by its brackets, never by its power's digits (Higher Mathematics 2015 scheme Q8's (...)^{1/2})", () => {
  const gs: G[] = [{ c: "(", x: 100, y: 120, sz: 12.12, f: UP, w: 4.1 }, ...[0, 1, 2].map((k) => ({ c: ".", x: 104 + 3.05 * k, y: 120, sz: 12.12, f: UP, w: 3.05 })),
    { c: ")", x: 113.1, y: 120, sz: 12.12, f: UP, w: 4.1 }, { c: "1", x: 118, y: 106.5, sz: 7, f: UP, w: 3.5 }, { c: "2", x: 118.1, y: 116.3, sz: 7, f: UP, w: 3.5 }];
  const got = read(gs, [bar(117.6, 122, 109.5)]);
  assert.equal(got.length, 1);
  assert.ok(Math.abs(got[0]!.size - 12.12) < 0.2, `${got[0]!.size} ${got[0]!.tex}`);
});

test("a gap inside a function's name, the letters on both sides spelling it, keeps one name and its gap as a kern (AH Mathematics 2024 scheme Q1's cos ec²3x, old AH 2013 Q6's t an)", () => {
  const up = (s: string, x: number, ws: number[]) => s.split("").map((c, i) => ({ c, x: x + ws.slice(0, i).reduce((a, b) => a + b, 0), y: 120, sz: 12, f: UP, w: ws[i]! }));
  const gs: G[] = [...up("cos", 100, [5.3, 6, 4.7]), ...up("ec", 117.56, [5.3, 5.3]), { c: "2", x: 128.4, y: 114, sz: 7, f: UP, w: 3.5 },
    { c: "3", x: 134, y: 120, sz: 12, f: UP, w: 6 }, { c: "x", x: 140, y: 120, sz: 12, f: IT, w: 6 }];
  const tex = texs(gs).join(" ");
  assert.ok(/\\operatorname\{cos\\kern0\.1\dem ec\}\^\{2\}/.test(tex), tex);
});

test("a step's small number by its bullet off the formula's line is no digit of the formula (Higher Mathematics 2015 scheme Q5's •⁸ (x−3)²…)", () => {
  const gs: G[] = [...word("state", 40, { y: 125, sz: 12 }), { c: "•", x: 90, y: 125, sz: 12, f: SYM, w: 5 }, { c: "8", x: 95.5, y: 120, sz: 7, f: UP, w: 3.5 },
    { c: "(", x: 102, y: 120, sz: 12, f: UP, w: 4 }, { c: "x", x: 106, y: 120, sz: 12, f: IT, w: 6 }, { c: "−", x: 113, y: 120, sz: 12, f: SYM, w: 7 },
    { c: "3", x: 121, y: 120, sz: 12, f: UP, w: 6 }, { c: ")", x: 127, y: 120, sz: 12, f: UP, w: 4 }, { c: "=", x: 134, y: 120, sz: 12, f: SYM, w: 7 },
    { c: "5", x: 143, y: 120, sz: 12, f: UP, w: 6 }];
  const tex = texs(gs).join(" ").replace(/\\left|\\right/g, "");
  assert.equal(tex, "(x-3)=5");
});

test("an apostrophe in a word is the word's, and a quote opening a formula and the one closing it are text, not primes (N5 Chemistry's candidate's GFM, AH Mathematics 2023 scheme's '5x')", () => {
  const den = word("candidate's", 100, { y: 132, sz: 11, f: UP }), num = word("28", 128, { y: 116, sz: 11, f: UP });
  const frac = texs([...num, ...den], [bar(99, 160, 120.5)]).join(" ");
  assert.ok(frac.includes("candidate's") && !frac.includes("}'"), frac);
  const quoted = [{ c: "'", x: 100, y: 120, sz: 12, f: UP, w: 2.5 }, { c: "5", x: 103, y: 120, sz: 12, f: UP, w: 6 }, { c: "x", x: 109, y: 120, sz: 12, f: IT, w: 6 },
    { c: "'", x: 115.5, y: 120, sz: 12, f: UP, w: 2.5 }];
  assert.deepEqual(texs(quoted), ["\\text{'}5x\\text{'}"]);
});

test("a formula starting at a prime takes back the letter the prime is set against (old Higher 2008 scheme Q6's A′(t))", () => {
  const gs: G[] = [...word("so ", 80, { y: 120, sz: 9.5 }), { c: "A", x: 100, y: 120, sz: 9.5, f: TEXT, w: 6.3 }, { c: "'", x: 106.3, y: 120, sz: 9.5, f: UP, w: 2 },
    { c: "(", x: 108.5, y: 120, sz: 9.5, f: UP, w: 3.2 }, { c: "t", x: 111.7, y: 120, sz: 9.5, f: IT, w: 2.7 }, { c: ")", x: 114.4, y: 120, sz: 9.5, f: UP, w: 3.2 }];
  const tex = texs(gs).join(" ");
  assert.ok(/A\}?'\(t\)/.test(tex.replace(/\\left|\\right/g, "")), tex);
});

test("tall brackets in a chain each take the row of the one beside them, in whatever order they are met (N5 Mathematics 2018 scheme Q18's note 7)", () => {
  const pieces = (x: number, open: boolean) => [{ c: open ? "⎛" : "⎞", x, y: 456.18 }, { c: open ? "⎜" : "⎟", x, y: 465.62 }, { c: open ? "⎝" : "⎠", x, y: 472.83 }]
    .map((g) => ({ ...g, sz: 12.2, f: SYM, w: 4.7, box: [g.x, g.y - 10.1, g.x + 4.7, g.y + 2.1] as Box }));
  const frac = (x: number, top: string, foot: string) => [...pieces(x, true), { c: top, x: x + 7.1, y: 455.27, sz: 12.2, f: IT, w: 6.1 },
    { c: foot, x: x + 7.2, y: 471.51, sz: 12.2, f: IT, w: 6.1 }, ...pieces(x + 15.5, false)];
  const gs = [...word("•¹", 75.4, { y: 461.81, sz: 11.04 }), ...frac(90.9, "o", "h"), ...frac(112.2, "a", "h"), ...frac(133.6, "o", "a")];
  for (const order of [[0, 1, 2], [0, 2, 1], [2, 1, 0]]) {
    const bars = [bar(97.3, 104.6, 459.6), bar(118.6, 126.2, 459.6), bar(140.2, 147.6, 459.6)];
    const fs = read(gs, order.map((i) => bars[i]!), 11.04);
    assert.equal(fs.length, 1, `bars in order ${order}: ${fs.map((f) => f.tex).join(" | ")}`);
    assert.ok(Math.abs(fs[0]!.baseline - 461.81) < 0.01, `bars in order ${order}: baseline ${fs[0]!.baseline}`);
  }
});
