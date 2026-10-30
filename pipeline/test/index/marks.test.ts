import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc } from "../../index/doc.ts";
import { readFacts } from "../../index/facts.ts";
import { schemeNumbers } from "../../index/marks.ts";
import { readOverrides, readParts, type QuestionParts } from "../../index/parts.ts";
import { findQuestions } from "../../index/questions.ts";
import { readScheme } from "../../index/scheme.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

function open(course: string, paper: string) {
  const c = loadCourse(course), names = buildNames(c), at = (src: string) => { const d = loadDoc(c, src, names); return ixDoc(d, docMeasures(d, names)); };
  return { ix: at(`${paper}_paper`), ms: at(`${paper}_ms`) };
}

/** the paper's facts as "label:marks …" by question number, and its problems */
function factsOf(course: string, paper: string) {
  const { ix, ms } = open(course, paper), { questions } = findQuestions(ix), scheme = readScheme(ms, questions), overrides = readOverrides(ix);
  const parts = new Map<string, QuestionParts>();
  for (const q of questions) parts.set(`${q.part}_${q.q}`, readParts(ix, ms, q, scheme.written.find((w) => w.part === q.part && w.q === q.q) ?? null, overrides));
  const { facts, problems } = readFacts(ix, ms, questions, scheme.written, parts, {});
  return { of: (part: number, q: number) => facts.find((f) => f.part === part && f.q === q)!.parts.map((p) => `${p.label}:${p.marks}`).join(" "), problems, ms };
}

test("revised Higher Biology 2013 scheme: the key over two pages, the first holding the fewer", () => {
  const { ix, ms } = open("higher-biology", "revised_higher_2013"), { key } = readScheme(ms, findQuestions(ix).questions);
  assert.deepEqual(key.map(([n]) => n), Array.from({ length: 30 }, (_, i) => i + 1));
  assert.deepEqual([key[0], key[8], key[29]], [[1, "B"], [9, "C"], [30, "B"]]);
});

test("old AH Mathematics 2013 scheme: a fraction's 8 over 3 in the notes across the Max mark column is no mark", () => {
  const { ms } = open("ah-mathematics", "old_ah_2013");
  assert.ok(ms.page(3).words.some((w) => w.text === "8") && ms.page(3).words.some((w) => w.text === "3"));   // (two words, stacked)
  assert.deepEqual(schemeNumbers(ms, [{ page: 3, rect: [0, 463.8, 595.3, 786.1] }]), []);
});

test("old Higher Physics 2015: the scheme's Inner Margin marks by part, Q26 (b)(ii) marked (A) and (B) as the paper prints", () => {
  const { of, ms } = factsOf("higher-physics", "old_higher_2015"), cols = ms.maxColumns();
  assert.ok(cols[4] && cols[10] && cols[10][0] > 450, "Section B's Inner Margin, not Section A's Max mark");
  assert.equal(of(1, 26), "a.i:2 a.ii:2 b.i:1 b.ii.A:1 b.ii.B:2 b.iii:1");
  assert.equal(of(1, 28), "a.i:1 a.ii:1 b.i:1 b.ii:2 b.iii:1");
});

test("old Higher Mathematics 2007 scheme: its coded numbers, not the instructions to markers' list; parts the paper marks kept", () => {
  const { ix, ms } = open("higher-mathematics", "old_higher_2007"), { written } = readScheme(ms, findQuestions(ix).questions);
  assert.deepEqual(written.filter((w) => w.part === 1).map((w) => w.regions[0]!.page), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  const { of } = factsOf("higher-mathematics", "old_higher_2007");
  assert.equal(of(1, 3), "a:2 b:2");                  // ("Find (a)" in the scheme's reprint: no row, the paper's 2 kept)
  assert.equal(of(1, 8), "a:1 b:3 c:5");
});

test("old Higher Mathematics 2009's 6 pt codes and 2011's numbers past a digit in the working each find their schemes", () => {
  for (const [paper, part, q] of [["old_higher_2009", 1, 21], ["old_higher_2009", 2, 7], ["old_higher_2011", 2, 5], ["old_higher_2011", 2, 6]] as const) {
    const { ix, ms } = open("higher-mathematics", paper), { written } = readScheme(ms, findQuestions(ix).questions);
    assert.ok(written.find((w) => w.part === part && w.q === q)?.regions.length, `${paper} ${part} ${q}`);
  }
});

test("N5 Mathematics 2024 scheme: a 1 pt digit before \"11.\" hides no question", () => {
  const { ix, ms } = open("n5-mathematics", "modern_2024"), { written } = readScheme(ms, findQuestions(ix).questions);
  assert.equal(written.find((w) => w.part === 2 && w.q === 11)?.regions[0]?.page, 36);
});

test("a stem printing marks of its own makes the question whole: old AH Mathematics 2010 Q16", () => {
  assert.equal(factsOf("ah-mathematics", "old_ah_2010").of(1, 16), "q:10");
});

test("a mark printed on a parent's line goes to its first sub-part: Higher Graphic Communication 2026 Q1 (h)(i)", () => {
  assert.equal(factsOf("higher-graphic-communication", "modern_2026").of(1, 1), "a:2 b:2 c:2 d:2 e:2 f:1 g.i:2 g.ii:2 h.i:2 h.ii:2 i:1");
});

test("AH Chemistry 2014 Q8's '(a )' read as its part (a), its mark the part's: no missed label left to report", () => {
  const { of, problems } = factsOf("ah-chemistry", "old_ah_2014");
  assert.equal(of(2, 8), "a:1 b.i:1 b.ii:1 b.iii:2");
  assert.ok(!problems.some((p) => p.includes("a missed label?")));
});

test("a marks column starting under a \"Marks\" heading part way down: its marks read, nothing over the heading a mark; a graph's turned \"(g)\" no part (old Higher Biology 2007 Q6, 2012 Q10)", () => {
  const q6 = factsOf("higher-biology", "old_higher_2007");
  assert.equal(q6.of(2, 6), "a.i:2 a.ii:1 a.iii:1 a.iv:1 b:1 c.i:1 c.ii:1");
  assert.match(factsOf("higher-biology", "old_higher_2012").of(2, 10), /^a\.i:2 a\.ii:1 b:1/);
});

test("N5 Mathematics 2024 scheme: a worked response's tick \"✓1\" across the Max mark column is no mark, and its \"(b)\" no part", () => {
  const { of, problems } = factsOf("n5-mathematics", "modern_2024");
  assert.equal(of(1, 12), "a:2 b:1 c:2");
  assert.deepEqual(problems, []);
});

test("N5 Mathematics 2026 scheme: a blank page between Q13's rows ends nothing, a note numbered 6 is no question 6", () => {
  const { of, problems } = factsOf("n5-mathematics", "modern_2026");
  assert.equal(of(2, 13), "a:1 b:2 c:4");
  assert.equal(of(2, 6), "a:2 b:3");
  assert.deepEqual(problems, []);
});

test("AH Statistics 2025: a graph's scale along its foot, its last number in the marks column, is no mark", () => {
  const { of } = factsOf("ah-statistics", "modern_2025");
  assert.ok(!of(1, 1).startsWith("q:"));
  assert.ok(of(1, 1).startsWith("a:"));
});
