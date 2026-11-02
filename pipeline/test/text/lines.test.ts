import { test } from "node:test";
import assert from "node:assert/strict";
import { isSpace } from "../../core/chars.ts";
import { buildLines } from "../../text/rows.ts";
import { page, word, type Spec } from "./glyphs.ts";

/** each line's glyphs: character as the line reads it, level, y */
function lines(specs: Spec[]) {
  const pg = page(specs), ln = buildLines(pg);
  return Array.from({ length: ln.n }, (_, i) => [...ln.order.subarray(ln.start[i]!, ln.start[i + 1]!)]
    .map((k) => ({ c: ln.c.get(k) ?? pg.glyphs.c[k]!, lv: ln.lv[k]!, y: ln.y[k]! })));
}

// (Python's cases, from its unit tests)
test("a superscript attaches to its base", () => {
  const base = word("m s", 100), end = base.at(-1)!.x + base.at(-1)!.w!;
  const [ln, more] = lines([...base, ...word("−1", end, { y: 95.6, sz: 7.33 })]);
  assert.equal(more, undefined);
  assert.deepEqual(ln!.filter((h) => !isSpace(h.c)).map((h) => h.lv), [0, 0, 1, 1]);
});

test("a word beside a larger formula is text, its baseline a little off; a script with a word in it at script size stays one (Higher Mathematics 2019 MS's \"Accept\")", () => {
  const f = word("zy", 150, { y: 100, sz: 13 }), levels = (w: Spec[]) => lines([...w, ...f]).flat().filter((h) => /\p{L}/u.test(h.c) && !"zy".includes(h.c)).map((h) => h.lv);
  assert.ok(levels(word("Accept", 118, { y: 100.7, sz: 11 })).every((l) => l === 0));
  assert.ok(lines([...f, ...word("max", 163, { y: 103, sz: 7.5 })]).flat().filter((h) => "max".includes(h.c)).every((h) => h.lv === -1));
});

test("a word a little off a bullet's level is text; its number stays its script (old Higher Mathematics 2010 MS)", () => {
  const dot: Spec = { c: "•", x: 100, y: 100, sz: 14, w: 5 };
  const number = lines([dot, ...word("8", 105.5, { y: 95, sz: 7 })]);
  assert.equal(number.length, 1);
  assert.equal(number[0]!.find((h) => h.c === "8")!.lv, 1);
  assert.ok(lines([dot, ...word("evaluate", 106, { y: 101, sz: 11 })]).flat().filter((h) => h.c !== "•").every((h) => h.lv === 0));
});

test("a word over a larger text along it, a little off its level, is no text beside it (N5 Computing Science 2014 Q15's \"Crete\" over \"25°C\")", () => {
  const ln = lines([...word("Crete", 100, { y: 98, sz: 9 }), ...word("25C", 110, { y: 100, sz: 12 })]);
  assert.ok(ln.flat().filter((h) => "Crete".includes(h.c) && h.c !== "C").every((h) => h.lv === 1));
});

test("a run of tiny labels before a word stays as it was, no text of the line (N5 Computing Science 2014 Q15's \"27° 20°\")", () => {
  const ln = lines([...word("2720", 100, { y: 99, sz: 4 }), ...word("25C", 112, { y: 101, sz: 10 })]);
  assert.ok(ln.flat().filter((h) => h.c === "7").every((h) => h.lv !== 0));
});

test("a word in a fraction's part, far off its line's level, stays a script of the line", () => {
  const f = word("zy", 150, { y: 100, sz: 13 });
  assert.ok(lines([...f, ...word("cos", 163, { y: 106.5, sz: 10 })]).flat().filter((h) => "cos".includes(h.c)).every((h) => h.lv === -1));
});

test("a power under an examiner's tick is its letter's, no script of the tick (old Higher Mathematics 2012 MS's 3x²)", () => {
  const ln = lines([...word("3x", 100, { y: 120, sz: 10 }), ...word("2", 112, { y: 116, sz: 5.8 }), { c: "✓", x: 109, y: 110, sz: 11, w: 9 }]);
  const two = ln.find((l) => l.some((h) => h.c === "2"))!;
  assert.ok(two.some((h) => h.c === "x"));
  assert.equal(two.find((h) => h.c === "2")!.lv, 1);
});

test("a long run before a larger letter is no prescript, an isotope's number is; a closing bracket after one is no script (old Higher Mathematics 2010 MS's \"M(2,0,0) x\", N5 Mathematics 2018 Q12)", () => {
  const big = word("x", 155, { y: 100, sz: 14 });
  assert.ok(lines([...word("M(2,0,0)", 110, { y: 102, sz: 10 }), ...big]).flat().every((h) => h.lv === 0));
  const isotope = lines([...word("24", 145, { y: 95, sz: 8 }), ...word("Mg", 155, { y: 100, sz: 12 })]).flat();
  assert.ok(isotope.filter((h) => /\d/.test(h.c)).every((h) => h.lv === 1));
  assert.ok(lines([...big, ...word(")", 162.5, { y: 102, sz: 11 })]).flat().every((h) => h.lv === 0));
});

test("a raised full stop between digits is a decimal point", () => {
  const [ln] = lines([{ c: "5", x: 100, y: 100, sz: 12, w: 6.25 }, { c: ".", x: 106.25, y: 97, sz: 12, w: 3.5 }, { c: "0", x: 109.75, y: 100, sz: 12, w: 6 }]);
  assert.equal(ln!.map((h) => h.c).join(""), "5·0");
  assert.equal(ln![1]!.y, 100);
});

test("a big operator set lower on its own baseline joins the row it stands against", () => {
  const row = [...word("ds", 98.7, { y: 235.8, sz: 11.04 }), { c: "=", x: 111, y: 235.8, sz: 10.98, w: 6.2 }];
  const ints: Spec[] = [{ c: "∫", x: 92, y: 240.1, sz: 18.07, w: 4.9 }, { c: "∫", x: 121.9, y: 240.1, sz: 18.07, w: 5 }];
  const out = lines([...row, ...ints, ...word("u", 128.6, { y: 235.8, sz: 11.04 })]);
  assert.equal(out.length, 1);
  assert.equal(out[0]!.map((h) => h.c).join("").replaceAll(" ", ""), "∫ds=∫u");
  assert.ok(out[0]!.every((h) => h.y === 235.8));
});

test("scripts either side of a base on one baseline find their own bases", () => {
  const out = lines([{ c: "•", x: 324.5, y: 99.1, sz: 9.7, w: 5.1 }, { c: "1", x: 329.5, y: 94.2, sz: 6.9, w: 3.6 },
    ...word("ar", 340.5, { y: 99.08, sz: 12 }), { c: "2", x: 352.1, y: 94.18, sz: 7.31, w: 3.8 }]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0]!.map((h) => h.c), ["•", "1", "a", "r", "2"]);
  assert.deepEqual(out[0]!.map((h) => h.lv), [0, 1, 0, 0, 1]);
});

test("words beside a larger formula join its line; a small caption beside big lettering stays its own (N5 CS 2023 Q11)", () => {
  const formula = word("dx", 200, { y: 100, sz: 12.55 }), end = formula.at(-1)!.x + formula.at(-1)!.w!;
  const beside = lines([...formula, ...word("is opposite in sign", end + 2, { y: 106.8, sz: 11.04 })]);
  assert.equal(beside.length, 1);
  assert.ok(beside[0]!.every((h) => h.lv === 0));
  const caption = word("Enter your vote using", 100, { y: 177.67, sz: 10 }), right = caption.at(-1)!.x + caption.at(-1)!.w!;
  const apart = lines([...caption, { c: "C", x: right + 4, y: 200, sz: 36.14, w: 26 }]);
  assert.equal(apart.length, 2);
  assert.ok(apart.flat().every((h) => h.y === (h.c === "C" ? 200 : 177.67)));
});

test("a script's trailing spaces reach no line beside it, and spaces alone are never a script (N5 Chemistry 2017 MS Q11)", () => {
  const oh = word("OH", 290, { y: 414, sz: 11 }), minus = [{ c: "-", x: 305, y: 410.6, sz: 6.96, w: 2.3 }];
  const pad = Array.from({ length: 40 }, (_, i) => ({ c: " ", x: 308 + 2.3 * i, y: 410.6, sz: 6.96, w: 2.3 }));
  const text = word("7, the", 368, { y: 405.2, sz: 11 });
  const out = lines([...oh, ...minus, ...pad, ...text]);
  const of = (c: string) => out.find((l) => l.some((h) => h.c === c))!;
  assert.ok(of("-").some((h) => h.c === "O"));                      // ("−" is OH's superscript, its spaces with it)
  assert.ok(of("7").every((h) => h.lv === 0));                        // (none set between "7, the"'s letters)
});

test("a sign a little off the baseline of what it stands between is one row with it (Symbol's = in 2016 Mechanics Q11's diagram)", () => {
  const ln = lines([{ c: "y", x: 100, y: 100, sz: 12, w: 5.3 }, { c: "=", x: 107.3, y: 101, sz: 12, w: 8.1 }, { c: "x", x: 117.4, y: 100, sz: 12, w: 5.3 }]);
  assert.equal(ln.length, 1);
});

test("a few glyphs with a sign fit a gap in their row (Word's x ≥ 0 in 2023 Higher Q6's sentence)", () => {
  const ln = lines([...word("dx,", 100, { y: 100, sz: 11 }), { c: " ", x: 116, y: 100, sz: 11, w: 3 }, { c: "x", x: 120, y: 99.4, sz: 12, w: 5.3 }, { c: "≥", x: 127, y: 99.4, sz: 12, w: 6.6 }, { c: "0", x: 135.5, y: 99.4, sz: 11, w: 5.5 }, { c: ".", x: 141.2, y: 100, sz: 11, w: 3 }]);
  assert.equal(ln.length, 1);
});

test("an arrow or a bond in a gap of its row is on it (old AH Biology 2010 Q15's food chain, old AH Chemistry 2009 Q27's CH — CH)", () => {
  const row = (a: string, sign: string, y: number, b: string) => {
    const left = word(a, 100, { y: 100, sz: 10 }), at = left.at(-1)!.x + left.at(-1)!.w! + 2.6;
    return lines([...left, { c: sign, x: at, y, sz: 10, w: 9.3 }, ...word(b, at + 9.3 + 2.6, { y: 100, sz: 10 })]);
  };
  assert.equal(row("tree", "➝", 100.9, "leaf").length, 1);
  assert.equal(row("CH", "—", 100.8, "CH").length, 1);
});

test("a sign laid over a letter is no run through it (the stray stop of old AH 2011 Q14's w.hen, a degree sign in a word)", () => {
  assert.equal(lines([{ c: "w", x: 100, y: 100, sz: 12, w: 8 }, { c: "h", x: 108, y: 100, sz: 12, w: 6 }, { c: "°", x: 106, y: 100.9, sz: 12, w: 4 }]).length, 2);
});

test("a word a little off the baseline of what it stands between keeps its own (old AH 2013 Q11's and)", () => {
  const ln = lines([{ c: "y", x: 100, y: 100, sz: 12, w: 5.3 }, ...word("and", 107.3, { y: 101, sz: 12 }), { c: "x", x: 140, y: 100, sz: 12, w: 5.3 }]);
  assert.equal(ln.length, 2);
});

test("numbers a step's bullets stand between are scripts, no phrase of three words (AH 2022 P2 Q10 scheme's •¹, •², •⁸)", () => {
  const step = (x: number, n: string): Spec[] => [{ c: "•", x, y: 100, sz: 11, w: 5 }, { c: n, x: x + 5, y: 95.4, sz: 7, w: 3.6 }, { c: " ", x: x + 8.6, y: 95.4, sz: 7, w: 2 }, { c: ",", x: x + 8.6, y: 100, sz: 11, w: 4 }];
  const ln = lines([...step(100, "1"), ...step(117, "2"), ...step(134, "8")]);
  assert.equal(ln.length, 1);
  assert.deepEqual(ln[0]!.filter((h) => /\p{Nd}/u.test(h.c)).map((h) => h.lv), [1, 1, 1]);
});

test("brackets on a baseline of their own take the one glyph they hold, and its power its base (old AH 2008 scheme Q8's (x²)^{10−r})", () => {
  const ln = lines([{ c: "(", x: 100, y: 100, sz: 12, w: 4 }, { c: "x", x: 104.2, y: 100.7, sz: 12, w: 5.3 }, { c: ")", x: 109.6, y: 100, sz: 12, w: 4 }, ...word("10", 113.5, { y: 92, sz: 7.9 })]);
  assert.equal(ln.length, 1);
});

test("a run laid over another is no one line with it (revised AH Biology 2014 Q1's 10·0 and 10.0)", () => {
  const ln = lines([...word("10·0", 100, { y: 100, sz: 12 }), ...word("10.0", 100.2, { y: 100.7, sz: 12 })]);
  assert.equal(ln.length, 2);
});
