import { test } from "node:test";
import assert from "node:assert/strict";
import type { Box } from "../../core/geom.ts";
import { chunks, Crossings, Ends, spaceGaps, type ChunkCtx } from "../../text/chunks.ts";
import { page, width, word, type Spec } from "./glyphs.ts";

const SZ = 11;
const ctx = (o: Partial<ChunkCtx> = {}): ChunkCtx =>
  ({ widest: 0.4, space: null, vrules: [], starts: null, options: "ABCD", fonts: [{ family: "house" }, { family: "code" }], ...o });
const end = (ws: Spec[]) => ws.at(-1)!.x + ws.at(-1)!.w!;
const sp = (x: number, o: Partial<Spec> = {}): Spec => ({ c: " ", x, y: 100, sz: SZ, w: width(" ", SZ), ...o });

/** the one line's chunks, as their text */
function cut(specs: Spec[], o: Partial<ChunkCtx> = {}): string[] {
  const pg = page(specs), ln = pg.lines();
  assert.equal(ln.n, 1);
  return chunks(pg, ln.order.subarray(0, ln.start[1]), ctx(o)).map((c) => c.map((k) => pg.glyphs.c[k]).join(""));
}

/** words with a space glyph after each and the next starting `gap` em past the last letter */
function spaced(words: string[], gap: number | number[], x = 100): Spec[] {
  const out: Spec[] = [];
  words.forEach((w, i) => {
    const ws = word(w, x);
    out.push(...ws);
    if (i < words.length - 1) { out.push(sp(end(ws))); x = end(ws) + (Array.isArray(gap) ? gap[i]! : gap) * SZ; }
  });
  return out;
}

test("a wide gap cuts, a justified line stretched alike does not", () => {
  const value = word("value", 100);                  // (100 pt apart would be two lines: 2 em)
  assert.deepEqual(cut([...value, ...word("(1)", end(value) + 2 * SZ)]), ["value", "(1)"]);
  assert.deepEqual(cut(spaced(["one", "two", "three", "four"], 0.6)), ["one two three four"]);
});

test("a label and a tab cut a chunk", () => {
  const bullet: Spec = { c: "•", x: 100, y: 100, sz: SZ, w: width("•", SZ) };
  assert.deepEqual(cut([bullet, ...word("text", 100 + bullet.w! + SZ)], { widest: 1.2, space: 0.28 }), ["•", "text"]);
  assert.deepEqual(cut([bullet, ...word("text", 100 + bullet.w! + SZ)], { widest: 1.2 }), ["•text"]);   // (no body space known)
});

test("a printed tab cuts however short its jump (N5 Computing Science 2025 Q12)", () => {
  const label = word("Line 24", 100), stmt = word("SET", end(label) + 0.36 * SZ);
  const tab: Spec = { c: "\t", x: end(label), y: 100, sz: SZ, w: 0.36 * SZ };
  assert.deepEqual(cut([...label, tab, ...stmt], { widest: 0.6 }), ["Line 24", "SET"]);
  assert.deepEqual(cut([...label, sp(end(label)), ...stmt], { widest: 0.6 }), ["Line 24 SET"]);
});

test("an operator binds a gap up to an em after it", () => {
  const plus = word("E +", 100);
  assert.deepEqual(cut([...plus, ...word("energy", end(plus) + 0.8 * SZ)]), ["E +energy"]);
  assert.deepEqual(cut([...plus, ...word("energy", end(plus) + 1.2 * SZ)]), ["E +", "energy"]);
});

test("a vertical rule between two glyphs cuts; one off the line, through a glyph's edge or between a word's letters set tight does not", () => {
  const a = word("12", 100), b = word("34", end(a) + 0.3 * SZ), mid = (end(a) + b[0]!.x) / 2;
  const rule = (x: number, y0: number, y1: number): Box => [x - 0.25, y0, x + 0.25, y1];
  assert.deepEqual(cut([...a, ...b], { vrules: [rule(mid, 80, 120)] }), ["12", "34"]);
  assert.deepEqual(cut([...a, ...b], { vrules: [rule(mid, 40, 80)] }), ["1234"]);
  assert.deepEqual(cut([...a, ...b], { vrules: [rule(end(a) - 0.5, 80, 120)] }), ["1234"]);
  const exe = word("exe", 100), rcise = word("rcise", end(exe) + 0.01 * SZ);   // (old AH Biology 2012's "exercise", a rule
  assert.deepEqual(cut([...exe, ...rcise], { vrules: [rule(end(exe), 80, 120)] }), ["exercise"]);   // through it)
  const of = word("of", 100), dev = word("Developing", end(of) + 0.05 * SZ);   // (AH History 2016's scheme: two cells' lines
  assert.deepEqual(cut([...of, sp(end(of)), ...dev], { vrules: [rule(end(of) + 0.025 * SZ, 80, 120)] }), ["of", "Developing"]);   //  flush to their column rule)
  const mark = word("Mark", 100), add = word("Additional", end(mark) + 0.074 * SZ);   // (Higher Administration 2015's header,
  assert.deepEqual(cut([...mark, ...add], { vrules: [rule(end(mark) + 0.037 * SZ, 80, 120)] }), ["Mark", "Additional"]);   //  no space in its line: the rule clear between)
});

test("a drawn line crossing the letters' height in a gap of a tenth of an em or more cuts (a structural formula's bond); one above them, or in a tighter gap, does not", () => {
  const ch2 = word("CH", 100), wide = word("CH", end(ch2) + 0.35 * SZ), tight = word("CH", end(ch2) + 0.05 * SZ);
  const bond = (x0: number, x1: number, y0 = 90, y1 = 102) => new Crossings([[x0 + 0.5, y1, x1 - 0.5, y0]]);   // (rising across the gap)
  assert.deepEqual(cut([...ch2, ...wide], { crossings: bond(end(ch2), wide[0]!.x) }), ["CH", "CH"]);
  assert.deepEqual(cut([...ch2, ...wide], { crossings: bond(end(ch2), wide[0]!.x, 80, 88) }), ["CHCH"]);
  assert.deepEqual(cut([...ch2, ...tight], { crossings: bond(end(ch2) - 0.5, tight[0]!.x + 0.5) }), ["CHCH"]);
});

test("two words strokes each end at cut (a structure's atoms spaced over their bonds); one met, none, a stroke running along them, or a word space do not", () => {
  const oh = word("OH", 100), h = word("H", end(oh) + 0.35 * SZ), line = [...oh, sp(end(oh)), ...h];
  const over = (ws: Spec[], d: number) => [(ws[0]!.x + end(ws)) / 2, 100 - 0.75 * SZ - 1, 0, -1, d];   // (a bond's end 1 pt over the
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: new Ends([over(oh, 1), over(h, 2)]) }), ["OH", "H"]);    //  word, up from it)
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: new Ends([over(oh, 1), over(h, 1)]) }), ["OH H"]);       // (one drawing's lines: a grid's)
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: new Ends([over(h, 2)]) }), ["OH H"]);
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: new Ends([over(oh, 1), [end(h) + 0.6 * SZ, 95, 1, 0, 2]]) }), ["OH H"]);
  assert.deepEqual(cut(line, { widest: 0.6 }), ["OH H"]);
  const near = word("H", end(oh) + 0.26 * SZ), phrase = [...oh, sp(end(oh)), ...near];   // (a word space apart: "200 µF")
  assert.deepEqual(cut(phrase, { widest: 0.6, space: 0.26, ends: new Ends([over(oh, 1), over(near, 2)]) }), ["OH H"]);
  const arrow = [[oh[0]!.x - 1, 100 - 0.75 * SZ - 1, 1, 0], [end(h) + 1, 100 - 0.75 * SZ - 1, -1, 0]];   // (an arrow over both, its ends
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: new Ends(arrow) }), ["OH H"]);                        //  past them: "(step 1)")
  const leader = [(end(oh) + h[0]!.x) / 2, 100 + 0.25 * SZ + 0.5, 0, 1];   // (one leader's end under the gap: "moveable piston")
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: new Ends([leader]) }), ["OH H"]);
  const of = word("of", 100), at = word("at", end(of) + 0.35 * SZ), words = [...of, sp(end(of)), ...at];   // (a line of words: small
  assert.deepEqual(cut(words, { widest: 0.6, space: 0.26, ends: new Ends([over(of, 1), over(at, 2)]) }), ["of at"]);   //  letters)
  const hatch = Array.from({ length: 7 }, (_, k) => [oh[0]!.x + 4 * k, 100 + 0.25 * SZ + 0.5, 0, 1, k]);   // (a hatch under them, its
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: new Ends(hatch) }), ["OH H"]);                              //  lines 4 pt apart: "Spider plant")
});

test("an option's letter jumping past the line's spaces is its own chunk; an article spaced as its words is not", () => {
  const letter = word("A", 100);
  const option = [...letter, sp(end(letter)), ...spaced(["the", "cat", "sat"], 0.3, end(letter) + 0.8 * SZ)];
  assert.deepEqual(cut(option, { widest: 1.0, space: 0.28 }), ["A", "the cat sat"]);
  const article = [...letter, sp(end(letter)), ...spaced(["cat", "sat", "on"], 0.45, end(letter) + 0.45 * SZ)];
  assert.deepEqual(cut(article, { widest: 1.0, space: 0.28 }), ["A cat sat on"]);
});

test("in a multiple-choice piece, a jump with no space glyph or one landing on a line's start cuts (old Higher Chemistry)", () => {
  const letter = word("D", 100), text = spaced(["the", "minimum", "energy"], 0.45, end(letter) + 0.5 * SZ);
  assert.deepEqual(cut([...letter, ...text], { widest: 1.0, space: 0.28 }), ["Dthe minimum energy"]);
  assert.deepEqual(cut([...letter, ...text], { widest: 1.0, space: 0.28, starts: [] }), ["D", "the minimum energy"]);
  const landing = [...letter, sp(end(letter)), ...word("Benzene", end(letter) + 0.5 * SZ)];
  assert.deepEqual(cut(landing, { widest: 1.0, space: 0.28, starts: [] }), ["D Benzene"]);
  assert.deepEqual(cut(landing, { widest: 1.0, space: 0.28, starts: [landing[2]!.x] }), ["D", "Benzene"]);
});

test("a prose line keeps its spaces mostly alike, a sentence end a little wider; a row of numbers does not", () => {
  const prose = spaced(["Light", "travels", "fast.", "Sound", "does", "not"], [0.5, 0.5, 0.9, 0.5, 0.5]);
  assert.deepEqual(cut(prose), ["Light travels fast. Sound does not"]);
  const numbers = spaced(["10", "20", "30", "40", "50", "60"], [0.5, 0.5, 0.9, 0.5, 0.5]);
  assert.equal(cut(numbers).length, 6);
});

test("the jumps after a line's opening labels are no word spaces: a justified line's double space after a stop stays (Higher History 2015's \"(h)  (i) For credit …\")", () => {
  const line = spaced(["(h)", "(i)", "For", "credit", "to", "be", "given,", "asked.", "Where", "candidates"], [1.4, 1.1, 0.42, 0.42, 0.42, 0.42, 0.42, 0.75, 0.42]);
  const pg = page(line), ln = pg.lines();
  assert.equal(spaceGaps(pg, ln.order.subarray(0, ln.start[1]), ctx().fonts).length, 7);   // (the two labels' jumps left out)
  assert.ok(!cut(line).includes("Where candidates"));
});

test("a jump across a cell's rule is no word space: a justified cell's line beside its mark stays one (old AH Biology 2012 MS Q2 (b)(i))", () => {
  const line = spaced(["characteristic", "/", "highly", "repeatable", "/", "outside", "body", "/", "1"], [0.59, 0.59, 0.59, 0.59, 0.59, 0.59, 0.58, 2.47]);
  const mark = line.find((s) => s.c === "1")!, rule: Box = [mark.x - 1.2 * SZ - 0.25, 80, mark.x - 1.2 * SZ + 0.25, 120];
  assert.deepEqual(cut(line, { vrules: [rule] }), ["characteristic / highly repeatable / outside body /", "1"]);
});

test("a cell's spaces are its own: a wide jump in a cell of two spaces cuts though the next cell's line is justified (Mechanics 2026 MS Q1's \"•¹ use conservation of momentum\")", () => {
  const first = spaced(["step", "use", "conservation"], [0.5, 0.3]), x = end(first) + 2.15 * SZ;
  const line = [...first, sp(end(first)), ...spaced(["nine", "stated", "or", "as", "well"], [0.59, 0.59, 0.59, 0.59], x)];
  const rule: Box = [x - 1.0 * SZ - 0.25, 80, x - 1.0 * SZ + 0.25, 120];
  assert.deepEqual(cut(line, { vrules: [rule] }), ["step", "use conservation", "nine stated or as well"]);
});

test("a code face's space is no word space", () => {
  const ws = word("a", 100), b = word("b", end(ws) + 0.6 * SZ);
  for (const [font, gaps] of [[0, 1], [1, 0]] as const) {
    const pg = page([...ws, sp(end(ws), { font }), ...b]), ln = pg.lines();
    assert.equal(spaceGaps(pg, ln.order.subarray(0, ln.start[1]), ctx().fonts).length, gaps);
  }
});

test("a code line keeps its words across its printed spaces, wider than the body's word space; a jump with none cuts (Higher CS 2019 MS Q12)", () => {
  const code = (w: string, x: number) => word(w, x).map((s) => ({ ...s, font: 1 }));
  const min = code("min", 100), eq = code('="1"', end(min) + 0.6 * SZ);   // (one code space: 0.6 em, over the body's 0.4)
  assert.deepEqual(cut([...min, sp(end(min), { font: 1, w: 0.6 * SZ }), ...eq]), ['min ="1"']);
  assert.deepEqual(cut([...min, ...eq]), ["min", '="1"']);                 // (no space glyph: a tab's jump)
  const body = word("min", 100), next = word("x", end(body) + 0.6 * SZ);   // (the body face: as before)
  assert.deepEqual(cut([...body, sp(end(body), { w: 0.6 * SZ }), ...next]), ["min", "x"]);
});

test("a step named in a sentence stays in its line (\"lose •⁴ and\")", () => {
  const ws = word("lose", 100), x = end(ws) + 0.6 * SZ;
  assert.deepEqual(cut([...ws, { c: "•", x, y: 100, sz: SZ, w: 5 }, { c: "4", x: x + 5, y: 96, sz: 6, w: 3 }]), ["lose•4"]);
});

test("a scale's words, each centred in its column under a drawn grid or on its tick, are cut apart (Higher Applications 2026 P1 Q2's days); a line under no strokes, or off its columns, is one", () => {
  const pitch = 1.3 * SZ, nums = ["10", "11", "12", "13", "14"], line: Spec[] = [], centres: number[] = [];
  nums.forEach((t, i) => {
    const x = 100 + i * pitch, ws = word(t, x);
    centres.push((x + end(ws)) / 2);
    line.push(...ws);
    if (i < nums.length - 1) line.push(sp(end(ws)));
  });
  const up = (x: number) => [x, 100 - 0.75 * SZ - 2, 0, -1, 1];   // (a grid's upright, ending 2 pt over the digits, running up)
  const columns = new Ends([...centres.map((c) => up(c - pitch / 2)), up(centres.at(-1)! + pitch / 2)]);
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: columns }), nums);
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: new Ends(centres.map(up)) }), nums);
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26 }), [nums.join(" ")]);
  assert.deepEqual(cut(line, { widest: 0.6, space: 0.26, ends: new Ends(centres.map((c) => up(c + 0.4 * SZ))) }), [nums.join(" ")]);
});
