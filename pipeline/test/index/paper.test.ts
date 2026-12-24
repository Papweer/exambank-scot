import fs from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { keysAt } from "../../index/overrides.ts";
import { indexPaper } from "../../index/run.ts";
import { buildNames } from "../../pdf/names.ts";

const indexed = (c: string, paper: string) => { const course = loadCourse(c); return indexPaper(course, paper, buildNames(course)); };
const marks = (r: ReturnType<typeof indexed>, part: number, q: number) => r.facts.find((f) => f.part === part && f.q === q)!.parts.map((p) => [p.label, p.marks]);
const rows = (c: string, paper: string, part: number, q: number) => indexed(c, paper).file.questions.find((e) => e.part === part && e.q === q)!.scheme!.rows;

test("a rubric naming questions gives them alternatives, a capital under a two-digit number among them (Higher Environmental Science 2023 Q10)", () => {
  assert.deepEqual(marks(indexed("higher-environmental-science", "modern_2023"), 2, 10), [["A", 10], ["B", 10]]);
});

test("an alternative's own (a) and (b) are its text, a scheme's misprinted (a) its capital (Higher Environmental Science 2016 Q10, Q11)", () => {
  const r = indexed("higher-environmental-science", "modern_2016");
  assert.deepEqual([marks(r, 1, 10), marks(r, 1, 11)], [[["A", 10], ["B", 10]], [["A", 10], ["B", 10]]]);
});

test("the rubric's questions with \"(a) … OR (b)\" are answered by one part (N5 Environmental Science 2014 Q12), and a section's removal is no gap", () => {
  const a = indexed("n5-environmental-science", "modern_2014"), b = indexed("n5-environmental-science", "modern_2021");
  assert.equal(a.facts.find((f) => f.q === 12)!.marks, 7);
  assert.ok(!b.problems.some((p) => /no question/.test(p)), b.problems.join("; "));
});

test("a scheme's row keeps its label a point under its rule, no rule between it and the next (N5 Engineering Science 2014 Q6)", () => {
  assert.deepEqual(marks(indexed("n5-engineering-science", "modern_2014"), 1, 6), [["a", 1], ["b", 1]]);
});

test("a scheme's capitals name its alternatives, each its inner a, b, c its own (old AH Biology 2013 Q8)", () => {
  const q = indexed("ah-biology", "old_ah_2013").file.questions.find((x) => x.part === 2 && x.q === 8)!;
  assert.equal(q.scheme!.rows.B![0]!.page, 21);
});

test("marking principles: tables \"Question type —\" (AH Classical Studies), roman headings (N5), and no type in a wrapped sentence (Environmental Science)", () => {
  const titles = (c: string) => indexed(c, "modern_2025").file.principles!.map((p) => p.title);
  assert.deepEqual(titles("ah-classical-studies").slice(1), ["Source analysis", "Source evaluation", "Source comparison", "Comparison with modern source", "Essay"]);
  assert.equal(titles("n5-classical-studies").length, 11);   // (ten and the general ones)
  assert.deepEqual(indexed("n5-environmental-science", "modern_2025").file.principles ?? [], []);
});

test("an essay takes its paper's grid, the general principles beside it, and no other type runs on into the grid", () => {
  for (const [c, paper, marks, pages] of [["higher-history", "modern_2026", 22, [46]], ["ah-history", "modern_2022", 25, [3, 4, 5, 6]], ["ah-classical-studies", "modern_2017", 25, [6, 7]]] as const) {
    const { file } = indexed(c, paper), grid = file.principles!.at(-1)!, essays = file.questions.filter((q) => q.marks === marks);
    assert.deepEqual(grid.regions.map((r) => r.page), pages, paper);
    assert.ok(essays.length && essays.every((q) => q.principles!.filter((n) => n !== "general").join() === grid.n), paper);
    assert.ok(file.questions.every((q) => q.marks === marks || !q.principles?.includes(grid.n)), paper);
    assert.ok(file.principles!.every((t) => t === grid || t.regions.every((r) => !(pages as readonly number[]).includes(r.page))), paper);
  }
});

test("a source no question names is the next one's (AH Classical Studies 2016 Q28's)", () => {
  const q = indexed("ah-classical-studies", "modern_2016").file.questions.find((x) => x.q === 28)!;
  assert.deepEqual(q.sources!.map((s) => s.n), ["E"]);
});

test("the last of a paper's rows gives way to the next paper's box over its first row (old Higher Mathematics 2009's 2.01)", () => {
  const f = indexed("higher-mathematics", "old_higher_2009").file.questions, q = (p: number, n: number) => f.find((x) => x.part === p && x.q === n)!;
  assert.deepEqual(q(1, 24).scheme!.regions.map((r) => r.page), [9]);
  assert.ok(q(2, 1).scheme!.regions[0]!.rect[1] < 73);
});

test("marking types: tables with no name printed take their command for one, the essays' grids no type (AH Classical Studies 2016-19)", () => {
  const titles = (paper: string) => indexed("ah-classical-studies", paper).file.principles!.map((p) => p.title).slice(1);
  assert.deepEqual(titles("modern_2016").slice(0, 2), ["To what extent", "In what ways"]);
  assert.ok(titles("modern_2018").every((t) => !/marks/.test(t)), titles("modern_2018").join("; "));
});

test("a short strip over the next question's header, no upright through it, is no run-on: that one's title (Higher Geography 2021's \"Question 4: Energy\")", () => {
  const q = indexed("higher-geography", "modern_2021").file.questions.find((x) => x.part === 2 && x.q === 3)!;
  assert.ok(q.scheme!.regions.every((r) => r.page !== 25), JSON.stringify(q.scheme!.regions));
});

test("a scheme ends at the next section's heading over the next question's header; the introduction under it is no question's (Higher Drama 2018 and 2024)", () => {
  const scheme = (paper: string, q: number) => indexed("higher-drama", paper).file.questions.find((e) => e.q === q)!.scheme!;
  assert.ok(scheme("modern_2024", 7).regions.every((r) => r.page < 12), JSON.stringify(scheme("modern_2024", 7).regions));
  assert.equal(scheme("modern_2024", 8).regions[0]!.page, 12);
  assert.ok(scheme("modern_2018", 6).regions.every((r) => r.page < 10), JSON.stringify(scheme("modern_2018", 6).regions));
});

test("a scheme's last row atop the next question's page, its part's label first, is its own; a note there is the next one's", () => {
  const { file } = indexed("higher-biology", "revised_higher_2012"), scheme = (q: number) => file.questions.find((e) => e.part === 2 && e.q === q)!.scheme!;
  assert.ok("c.iii" in scheme(3).rows, Object.keys(scheme(3).rows).join());
  assert.ok(!("iii" in scheme(4).rows), Object.keys(scheme(4).rows).join());
  const maths = indexed("higher-mathematics", "old_higher_2014").file.questions.find((e) => e.part === 2 && e.q === 4)!.scheme!;
  assert.equal(maths.regions[0]!.rect[1] < 80, true);   // ("Throughout this question treat coordinates …", over its first row)
});

test("a mark on a line naming a Total is a mark; only \"Total marks\" is not (N5 Economics 2021 Q5)", { skip: !fs.existsSync(loadCourse("n5-economics").pdf("modern_2021_paper")) }, () => {
  assert.equal(indexed("n5-economics", "modern_2021").file.questions.find((e) => e.q === 5)!.marks, 10);
});

test("a study after a removed question is the next one's; a section's lead its first question names stays there (N5 Business Management 2021)", { skip: !fs.existsSync(loadCourse("n5-business-management").pdf("modern_2021_paper")) }, () => {
  const { questions } = indexed("n5-business-management", "modern_2021").file, q = (n: number) => questions.find((e) => e.q === n)!;
  assert.deepEqual(q(2).sources?.map((s) => s.n), ["case"]);
  assert.ok(q(3).text.startsWith("Product life cycle"), q(3).text);
  for (const n of [3, 4, 5, 6, 7]) assert.equal(q(n).sources, undefined, `Q${n}`);
});

test("marks one under another on lines of words are no scale; a section's closing total is no question's; Section 2's first question on its heading's page (old Higher Business Management 2011)", { skip: !fs.existsSync(loadCourse("higher-business-management").pdf("old_higher_2011_paper")) }, () => {
  const { file, problems } = indexed("higher-business-management", "old_higher_2011");
  assert.equal(file.questions.find((e) => e.part === 2 && e.q === 1)!.marks, 25);
  assert.deepEqual(problems, []);
});

test("a section's passage under furniture rubrics reaches its questions and stops at its part; a removed one reaches none (old Higher Business Management)", { skip: !fs.existsSync(loadCourse("higher-business-management").pdf("old_higher_2014_paper")) }, () => {
  const cased = (paper: string, part: number) => indexed("higher-business-management", paper).file.questions.filter((e) => e.part === part && e.sources?.some((s) => s.n === "case")).length;
  assert.deepEqual([cased("old_higher_2014", 1), cased("old_higher_2014", 2), cased("old_higher_2013", 1)], [9, 0, 0]);
});

test("a question's removal notice in a study's pages takes only the question (N5 Business Management 2016)", { skip: !fs.existsSync(loadCourse("n5-business-management").pdf("modern_2016_paper")) }, () => {
  assert.deepEqual(indexed("n5-business-management", "modern_2016").file.questions.find((e) => e.q === 2)!.sources?.map((s) => s.n), ["case"]);
});

test("a title over a scheme's table leaves its header to the question, headed scheme or not (old Higher Geography 2014)", () => {
  const e = indexed("higher-geography", "old_higher_2014").file.questions.find((q) => q.q === 2)!.scheme!;
  assert.ok(e.head, "no head");
  assert.ok(e.regions[0]!.rect[1] > e.head!.rect[1]);
});

test("a choice's list names its questions in no question's text; their schemes' heads are read (N5 Psychology 2019)", { skip: !fs.existsSync(loadCourse("n5-psychology").pdf("modern_2019_paper")) }, () => {
  const { questions } = indexed("n5-psychology", "modern_2019").file;
  assert.ok(!questions[0]!.text.includes("Question 3 — Phobias"), questions[0]!.text.slice(-120));
  assert.ok(questions.find((e) => e.q === 2)!.text.includes("Personality"));
  for (const e of questions) assert.ok(e.scheme?.head, `Q${e.q}`);
});

test("in a booklet course a diagram past a part's mark is the next part's; a line of instruction stays (N5 Geography 2023 Q14)", () => {
  const e = indexed("n5-geography", "modern_2023").file.questions.find((q) => q.q === 14)!, of = (l: string) => e.parts!.find((p) => p.label === l)!;
  assert.ok(of("a").regions.every((r) => r.rect[3] < 480), JSON.stringify(of("a").regions));
  assert.ok(of("b").regions.some((r) => r.rect[1] < 480), JSON.stringify(of("b").regions));
});

test("a chart past a question's last mark is the next question's, and stops a section's lead (N5 Economics 2018)", { skip: !fs.existsSync(loadCourse("n5-economics").pdf("modern_2018_paper")) }, () => {
  const { questions } = indexed("n5-economics", "modern_2018").file, [q1, q2] = questions as [typeof questions[0], typeof questions[0]];
  assert.deepEqual(q1.regions.map((r) => r.page), [1]);
  assert.equal(q2.regions[0]!.rect[1] < 100, true);
  assert.equal(q2.sources, undefined);
});

test("a case study's hand-over line is its first question's, and leaves the question before (N5 Business Management 2024)", { skip: !fs.existsSync(loadCourse("n5-business-management").pdf("modern_2024_paper")) }, () => {
  const { questions } = indexed("n5-business-management", "modern_2024").file, said = "The following questions are based on";
  assert.equal(questions.find((e) => e.q === 1)!.text.split(said).length, 2);   // (its own, opening it, and no other at its end)
  assert.ok(questions.find((e) => e.q === 2)!.text.startsWith(said));
});

test("a lead-in naming its question is that question's, and only its; naming a part, it stays between the parts (Higher Care 2022, 2019)", { skip: !fs.existsSync(loadCourse("higher-care").pdf("modern_2022_paper")) }, () => {
  const a = indexed("higher-care", "modern_2022").file.questions, q = (n: number) => a.find((e) => e.q === n)!;
  assert.ok(q(1).text.startsWith("Read the following case study and answer question 1."), q(1).text);
  for (const n of [1, 2, 3]) assert.equal(q(n).sources, undefined, `Q${n}`);
  const b = indexed("higher-care", "modern_2019");
  assert.deepEqual(marks(b, 1, 5), [["a", 2], ["b", 4]]);
  assert.equal(b.file.questions.find((e) => e.q === 6)!.sources, undefined);
});

test("a section's lead starts at the frame and picture over its words (Higher Physical Education 2017 Q4)", { skip: !fs.existsSync(loadCourse("higher-physical-education").pdf("modern_2017_paper")) }, () => {
  const r = indexed("higher-physical-education", "modern_2017"), [study] = r.file.questions.find((e) => e.q === 4)!.sources!;
  assert.ok(study!.regions[0]!.rect[1] < 129, JSON.stringify(study));   // (the frame's top rule, the rubric above it left out)
  assert.ok(study!.regions[0]!.rect[1] > 107, JSON.stringify(study));
  assert.ok(!r.problems.some((p) => /prints no picture/.test(p)), r.problems.join("; "));
});

test("acknowledgements under a question's last part end nothing (N5 Fashion and Textile Technology 2019 Q3)", { skip: !fs.existsSync(loadCourse("n5-fashion-and-textile-technology").pdf("modern_2019_paper")) }, () => {
  assert.deepEqual(marks(indexed("n5-fashion-and-textile-technology", "modern_2019"), 1, 3).map(([l]) => l), ["a", "b", "c"]);
});

test("the principles stop at the questions' heading, however worded, though it prints in a page's header band (N5 Health and Food Technology 2017, N5 Fashion and Textile Technology 2018)", { skip: !fs.existsSync(loadCourse("n5-health-and-food-technology").pdf("modern_2017_ms")) }, () => {
  assert.deepEqual(indexed("n5-health-and-food-technology", "modern_2017").file.principles!.at(-1)!.regions.map((r) => r.page), [2]);
  assert.deepEqual(indexed("n5-fashion-and-textile-technology", "modern_2018").file.principles!.at(-1)!.regions.map((r) => r.page), [2]);   // ("Specific marking instructions …")
});

test("a rubric saying what the material is starts it; \"the scenario below\" stays out (Higher Physical Education 2016, 2017)", { skip: !fs.existsSync(loadCourse("higher-physical-education").pdf("modern_2016_paper")) }, () => {
  const top = (paper: string) => indexed("higher-physical-education", paper).file.questions.find((e) => e.q === 4)!.sources![0]!.regions[0]!.rect[1];
  assert.ok(top("modern_2016") < 100);
  assert.ok(top("modern_2017") > 107);
});

test("a choice of question runs, labels to (ix) and (j), and a scheme's mark on the first of each run (N5 Philosophy 2022, 2024)", { skip: !fs.existsSync(loadCourse("n5-philosophy").pdf("modern_2024_paper")) }, () => {
  assert.deepEqual(indexed("n5-philosophy", "modern_2022").file.choices, [{ part: 1, k: 1, of: [[3], [4]] }]);
  const r = indexed("n5-philosophy", "modern_2024");
  assert.deepEqual(r.problems, []);
  assert.deepEqual(marks(r, 1, 1).slice(-9), ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix"].map((n) => [`d.${n}`, 1]));
  assert.deepEqual(marks(r, 1, 2).slice(-3), [["i", 3], ["j.i", 6], ["j.ii", 2]]);
});

test("a question's image printed on its page wants no sheet; a strip over a lead is no region of the question before; a dark shape is a picture (Higher Photography 2021, 2025)", { skip: !fs.existsSync(loadCourse("higher-photography").pdf("modern_2021_paper")) }, () => {
  const r = indexed("higher-photography", "modern_2021");
  assert.ok(!r.problems.some((p) => /supplementary sheet/.test(p)), r.problems.join("; "));
  assert.deepEqual(r.file.questions.find((e) => e.q === 11)!.regions.map((x) => x.page), [6, 7, 8, 9, 10]);
  assert.ok(!indexed("higher-photography", "modern_2025").problems.some((p) => /prints no picture/.test(p)));
});

test("a key given by hand has the scheme's key's form", () => {
  assert.deepEqual(keysAt({ modern_2023: { "1_3": [{ kind: "key", answer: "B", why: "the scheme prints the option's picture" }] } }, "modern_2023"), [[3, "B"]]);
});

test("a choice's second heading and the \"or\" over it are no question's (Higher Philosophy 2021 Q16); a section's heading naming a text labels it (N5 Media 2021 Q6)", { skip: !fs.existsSync(loadCourse("higher-philosophy").pdf("modern_2021_paper")) }, () => {
  assert.ok(/Meditation 1\. 2$/.test(indexed("higher-philosophy", "modern_2021").file.questions.find((e) => e.q === 16)!.text));
  assert.ok(/SECTION 2 — TEXT C Advertisement/.test(indexed("n5-media", "modern_2021").file.questions.find((e) => e.q === 6)!.text));
});

test("a heading over the next question's header is measured from its first line, however high the page's top stands (old Higher Geography 2015 Q5, AH Computing Science 2023 Q5)", { skip: !fs.existsSync(loadCourse("higher-geography").pdf("old_higher_2015_ms")) }, () => {
  assert.deepEqual(indexed("higher-geography", "old_higher_2015").file.questions.find((e) => e.part === 1 && e.q === 5)!.scheme!.regions.map((r) => r.page), [10]);
  assert.deepEqual(indexed("ah-computing-science", "modern_2023").file.questions.find((e) => e.q === 5)!.scheme!.regions.map((r) => r.page), [5, 6, 7]);
});

test("a scheme's list of its parts' titles has no row labels: each part's row starts at its title printed again over its points (old AH Biology 2008 Q8)", () => {
  const rows = indexed("ah-biology", "old_ah_2008").file.questions.find((e) => e.part === 2 && e.q === 8)!.scheme!.rows;
  assert.ok(rows["B.i"]![0]!.rect[1] > 115 && rows["B.ii"]![0]!.rect[1] > 300 && rows["B.iii"]![0]!.rect[1] > 440, JSON.stringify(rows));
});

test("a scheme row keeps its last line, close over the next row's label with no rule between them (old AH Statistics 2006 Q1)", () => {
  const { b, c } = rows("ah-statistics", "old_ah_2006", 1, 1);
  assert.ok(b![0]!.rect[3] > 260 && c![0]!.rect[1] > 260, JSON.stringify({ b, c }));
});

test("a scheme row run on to a page no rule opens keeps its text there (old Higher Business Management 2007 P2 Q2)", { skip: !fs.existsSync(loadCourse("higher-business-management").pdf("old_higher_2007_paper")) }, () => {
  const { d, e } = rows("higher-business-management", "old_higher_2007", 2, 2);
  assert.deepEqual(d!.map((r) => r.page), [14, 15]);
  assert.ok(e![0]!.rect[1] > 230, JSON.stringify(e));
});

test("a scheme's \"8.A\" is question 8's alternative A, and ends question 7 (Higher Environmental Science 2021 P2)", () => {
  const pages = (q: number) => Object.entries(rows("higher-environmental-science", "modern_2021", 2, q)).map(([k, rs]) => [k, rs.map((r) => r.page)]);
  assert.deepEqual(pages(7).at(-1), ["f", [26]]);
  assert.deepEqual(pages(8), [["A", [27]], ["B", [28, 29]]]);
  assert.deepEqual(pages(9), [["A", [30, 31, 32]], ["B", [33, 34, 35]]]);
});

test("a scheme row's top placed by hand ends the row over it there (old Higher Geography 2010 Q3)", { skip: !fs.existsSync(loadCourse("higher-geography").pdf("old_higher_2010_paper")) }, () => {
  const { a, b } = rows("higher-geography", "old_higher_2010", 1, 3);
  assert.deepEqual([a![0]!.rect[3], b![0]!.rect[1]], [385, 385]);
});

test("a scheme's row before its first part never ends through the last row of a table over it (old Higher Mathematics 2007 P1 Q7)", () => {
  const { q, a } = rows("higher-mathematics", "old_higher_2007", 1, 7);
  assert.ok(q![0]!.rect[3] === a![0]!.rect[1] && a![0]!.rect[1] < 86, JSON.stringify({ q, a }));
});
