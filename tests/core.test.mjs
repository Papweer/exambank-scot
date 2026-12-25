// The rendering core, which the converter shares: where it puts each word, against the printed papers themselves.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { setMetrics } from "../site/js/core/fontmetrics.js";
import { place, wordsOf } from "../site/js/core/layout.js";
import { txRuns } from "../site/js/core/rebreak.js";
import { addMaths } from "../site/js/core/maths.js";
import { texSpeak } from "../site/js/core/speech.js";

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url));
setMetrics(JSON.parse(read("site/fonts/metrics.json")));

// the words the core draws in a piece or a marking row, but formulas, each at its start and its line's foot, in points
function drawn(objects, style, x = 0, y = 0) {
  return objects.flatMap(o => {
    const at = [x + (o.x || 0), y + (o.y || 0)];
    if (o.t === "text") return wordsOf(o, style).flat().filter(w => !w.formula).map(w => ({ text: w.text.trim(), x: at[0] + w.x0, y: at[1] + w.baseline }));
    if (o.t === "table") {
      const before = (sizes, n) => sizes.slice(0, n).reduce((a, b) => a + b, 0);
      return o.cells.flatMap(c => drawn(c.children || [], style, at[0] + before(o.cols, c.c), at[1] + before(o.rows, c.r)));
    }
    return drawn(o.children || [], style, ...at);
  });
}
// the letters of a printed page, each at its start and its line's foot
function printed(pdf, page) {
  const letters = [];
  mupdf.Document.openDocument(read(pdf), "application/pdf").loadPage(page).toStructuredText("preserve-spans")
    .walk({ onChar(c, [x, y]) { letters.push({ c, x, y }); } });
  return letters;
}

// (page: the PDF's, counted from 0; first: words only there, at the start of the piece)
// 0.7 pt is a quarter of a millimetre: a justified line is set a little differently where the paper has two spaces
for (const [what, course, id, side, key, pdf, page, first] of [
  ["a multiple-choice question", "higher-physics", "modern_2026_p1_q1", "pieces", "stem", "modern/2026_paper", 2, "travelling"],
  ["a figure's labels and powers of ten", "higher-physics", "modern_2020_p2_q2", "pieces", "stem", "modern/2020_paper", 18, "consists"],
  ["a marking scheme's columns", "higher-physics", "modern_2020_p2_q2", "ms", "b.ii", "modern/2020_ms", 3, "velocity."],
  ["justified lines", "n5-history", "modern_2014_p10_q2", "pieces", "source:A", "modern/2014_paper", 11, "Liberals"],
]) test(`${what}: every word is where the paper prints it`, () => {
  const q = JSON.parse(read(`site/data/${course}/q/${id}.json`));
  addMaths(q.maths || {});
  const words = drawn(q[side][key].objects, side === "ms" ? q.ms_style : q.style), letters = printed(`courses/${course}/papers/${pdf}.pdf`, page);
  const anchor = words.find(w => w.text === first), at = i => ({ x: letters[i].x, y: letters[i].y });
  const text = letters.map(l => l.c).join(""), from = at(text.indexOf(first)), dx = from.x - anchor.x, dy = from.y - anchor.y;
  assert.ok(words.length > 10, `only ${words.length} words`);
  for (const w of words) {
    const near = letters.filter(l => l.c === w.text[0]).map(l => Math.hypot(l.x - dx - w.x, l.y - dy - w.y));
    assert.ok(Math.min(...near) < 0.7, `"${w.text}" is ${Math.min(...near).toFixed(2)} pt from where it's printed`);
  }
});

// The words of a line as they're seen, from the left. `*` is round what's in bold.
const seen = text => {
  const atoms = text.split("*").flatMap((s, k) => [...s].map(c => ({ c, st: k % 2 ? { b: 1 } : {} })));
  return place({ w: 400, paras: [{ runs: txRuns(atoms, new Set()) }] }, { size: 11, lf: 1.2, ps: 0 })[0].runs.sort((a, b) => a.x - b.x).map(r => r.run.s.trim());
};
test("a word in bold keeps its place in a phrase that runs the other way", () => {
  assert.deepEqual(seen("Translate یہ میرا *سکول* ہے now"), ["Translate", "ہے", "سکول", "یہ میرا", "now"], "Urdu in English");
  assert.deepEqual(seen("یہ my *new* school ہے"), ["ہے", "my", "new", "school", "یہ"], "English in Urdu");
  assert.deepEqual(seen("This is *my* school"), ["This is", "my", "school"], "English alone");
});

test("a screen reader says a small slashed fraction as a fraction, and a power as a power", () => {
  for (const [tex, words] of [
    ["s=ut+{}^{1}/_{2}at^{2}", "s equals u t plus 1 over 2 a t squared"],
    ["\\sqrt{1-({}^{v}/_{c})^{2}}", "the square root of 1 minus ( v over c ) squared"],
    ["{}^{s}/{\\scriptstyle\\sqrt{n}}", "s over the square root of n"],
    ["x^{4}/3", "x to the power 4 over 3"],
  ]) assert.equal(texSpeak(tex).words, words);
});

test("a screen reader says an italic word as a word, and a product as its letters", () => {
  for (const [tex, words] of [
    ["Total=2100", "Total equals 2100"],
    ["d=area\\ under\\ graph", "d equals area under graph"],
    ["(\\mathrm{N}\\ to\\ right)", "( N to right )"],
    ["no.\ufe00\\ revolutions=11", "no . revolutions equals 11"],
    ["v_{max}", "v sub max"],
    ["ycosx=\\int xydx", "y c o s x equals the integral of x y d x"],
    ["cos\\kern0.13em ec", "c o s e c"],
  ]) assert.equal(texSpeak(tex).words, words);
});

test("a screen reader says a word whole when its last letter carries the power, but a unit apart", () => {
  for (const [tex, words] of [
    ["\\text{heigh}\\mathrm{t}^{2}", "height squared"],
    ["f(x)=\\text{undefine}\\mathrm{d}_{4}", "f ( x ) equals undefined sub 4"],
    ["\\text{rad}\\mathrm{s}^{-1}", "rad s to the power minus 1"],
    ["\\text{metres}\\ \\mathrm{s}^{-1}", "metres s to the power minus 1"],
  ]) assert.equal(texSpeak(tex).words, words);
});

test("a screen reader says a decimal with no digit before its point as a decimal, and a product as times", () => {
  for (const [tex, words] of [
    ["56({\\cdot}7.\ufe00.\ufe00.\ufe00)", "56 ( .7 . . . )"],
    ["4\\left(.\ufe00125\\right)", "4 ( .125 )"],
    ["P=\\cdot2^{2}\\times5", "P equals .2 squared times 5"],
    ["(2)\\cdot3", "( 2 ) times 3"],
    ["174\\cdot(26)", "174 times ( 26 )"],
  ]) assert.equal(texSpeak(tex).words, words);
});

test("a screen reader says a unit whole when its letters are set apart, but two units apart", () => {
  for (const [tex, words] of [
    ["9.\ufe014\\ \\mathrm{N}\\ \\mathrm{k}\\mathrm{g}^{-1}", "9.4 N kg to the power minus 1"],
    ["135\\ \\mathrm{c}\\mathrm{m}^{3}", "135 cm cubed"],
    ["6\\ \\mathrm{m}\\mathrm{s}^{-1}", "6 m s to the power minus 1"],
  ]) assert.equal(texSpeak(tex).words, words);
});

test("a screen reader says only the scripts printed before a letter", () => {
  for (const [tex, words] of [
    ["\\prescript{}{Y}{v}_{T}", "pre-subscript Y v sub T"],
    ["\\prescript{13}{}{C}_{r}", "pre-superscript 13 C sub r"],
    ["\\prescript{131}{54}{\\mathrm{Xe}}", "pre-superscript 131 pre-subscript 54 Xe"],
  ]) assert.equal(texSpeak(tex).words, words);
});
