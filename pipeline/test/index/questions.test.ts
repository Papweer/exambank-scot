import fs from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc, inkTop } from "../../index/doc.ts";
import { unanswered } from "../../index/facts.ts";
import { ALL_ON, ANY_OF_REST, EITHER_LIST, EITHER_SECTION, FROM_LIST } from "../../index/choices.ts";
import { findQuestions } from "../../index/questions.ts";
import { SOURCE_STOP } from "../../index/sources.ts";
import { PICTURE_FOR } from "../../index/studies.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

test("N5 Modern Studies: each source question has Sources 1, 2 and 3, however its labels print; the question all answer is in neither part", { skip: !fs.existsSync(loadCourse("n5-modern-studies").pdf("modern_2025_paper")) }, () => {
  const course = loadCourse("n5-modern-studies"), names = buildNames(course);
  const read = (paper: string) => { const doc = loadDoc(course, `${paper}_paper`, names); return findQuestions(ixDoc(doc, docMeasures(doc, names))).questions; };
  const sources = (qs: ReturnType<typeof read>, part: number, q: number) => qs.find((x) => x.part === part && x.q === q)!.sources?.map((s) => s.n).sort().join("");
  for (const [paper, part, q] of [["modern_2014", 2, 3], ["modern_2015", 1, 3], ["modern_2015", 1, 15], ["modern_2017", 1, 9], ["modern_2022", 1, 14], ["modern_2025", 1, 7]] as const)
    assert.equal(sources(read(paper), part, q), "123", `${paper} ${part}_${q}`);   // (each part's own: a numbered source atop a page; "Source 1"; a title after a colon; "MARKS" beside it)
  const y2025 = read("modern_2025");
  assert.deepEqual(y2025.find((x) => x.q === 7)!.context, { section: "DEMOCRACY IN SCOTLAND AND THE UNITED KINGDOM" });
  assert.equal(y2025.find((x) => x.q === 6)!.context?.part, "DEMOCRACY IN THE UNITED KINGDOM");
});

test("N5 Physics 2023 P: 25 + 14 questions, Paper 2 found, each first region from its number's ink top", () => {
  const course = loadCourse("n5-physics"), names = buildNames(course), doc = loadDoc(course, "modern_2023_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const { questions, numbers } = findQuestions(ix);
  assert.deepEqual([1, 2].map((p) => questions.filter((q) => q.part === p).length), [25, 14]);
  assert.deepEqual(questions.filter((q) => q.part === 2).map((q) => q.q), Array.from({ length: 14 }, (_, i) => i + 1));
  assert.equal(numbers?.face, "sans");
  for (const q of questions) {
    const r = q.regions[0]!, page = ix.page(r.page);
    assert.equal(r.page, q.page);
    assert.ok(r.rect[1] <= q.box[1] && r.rect[1] >= inkTop(ix, page, q.box[1], r.rect[0], r.rect[2]) - 0.01, `Q${q.part}.${q.q}`);
  }
});

test("N5 Mathematics 2021 P: Q15's 16^(3/2) atop its page starts at its numerator, a stacked script fraction one box (G12); Q14 ends on its own page", () => {
  const course = loadCourse("n5-mathematics"), names = buildNames(course), doc = loadDoc(course, "modern_2021_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const first = findQuestions(ix).questions.filter((q) => q.part === 1), at = (n: number) => first.find((q) => q.q === n)!;
  const r = at(15).regions[0]!;
  assert.equal(r.page, 11);
  assert.ok(r.rect[1] < 74 && at(15).box[1] > 83, `Q15 from ${r.rect[1]}`);   // (the 3 from 73.7, the bar at 82.2, the number's line at 83.7)
  assert.ok(!at(14).regions.some((x) => x.page === 11), "Q14 holds no region of the 3 alone");
});

test("Revised Higher Biology 2013 P: Q8 and Q9 side by side over Q10, their set-up across the page, no rule between them", () => {
  const course = loadCourse("higher-biology"), names = buildNames(course), doc = loadDoc(course, "revised_higher_2013_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const { questions } = findQuestions(ix), first = questions.filter((q) => q.part === 1), at = (n: number) => first.find((q) => q.q === n)!;
  assert.deepEqual(first.map((q) => q.q), Array.from({ length: 30 }, (_, i) => i + 1));
  const set = at(8).regions[0]!;                     // (the shared block, its two graphs whole)
  assert.ok(set.rect[0] === 0 && set.rect[2] > 590 && set.rect[3] < at(8).box[1]);
  assert.deepEqual(at(9).regions[0], set);
  assert.ok(at(8).regions[1]!.rect[2] < at(9).box[0] && at(9).regions[1]!.rect[0] > at(8).box[2]);   // (each its own column)
  assert.deepEqual(at(10).regions.map((r) => r.rect[0]), [0]);   // (Q10 across the page, none of Q9's column)
  assert.ok(at(10).regions[0]!.rect[2] > 590 && at(10).regions[0]!.rect[1] > at(8).regions[1]!.rect[3] - 1);
  assert.ok(!at(7).regions.some((r) => r.page === at(8).page));   // (the question before stops on its own page)
});

test("Revised Higher Biology 2012 P: a set-up across the page ends over its band's top, the rule the divider hangs from left out", () => {
  const course = loadCourse("higher-biology"), names = buildNames(course), doc = loadDoc(course, "revised_higher_2012_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const first = findQuestions(ix).questions.filter((q) => q.part === 1), at = (n: number) => first.find((q) => q.q === n)!;
  assert.ok(at(6).regions[0]!.rect[2] > 590 && at(6).regions[0]!.rect[3] < 351);
  assert.deepEqual(at(7).regions[0], at(6).regions[0]);
});

test("Old AH Chemistry 2014 P: a set-up in its column stays in it, though a word of it reaches the column's edge", () => {
  const course = loadCourse("ah-chemistry"), names = buildNames(course), doc = loadDoc(course, "old_ah_2014_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const first = findQuestions(ix).questions.filter((q) => q.part === 1), at = (n: number) => first.find((q) => q.q === n)!;
  assert.ok(at(20).regions[0]!.rect[2] < 300);
  assert.equal(at(23).regions.length, 1);            // (the right column's question beside it keeps its region)
});

test("N5 Geography 2024 P: 18 questions by their \"Question n\" headings (G13), titled; its choices (G14) leave 80 marks answered", () => {
  const course = loadCourse("n5-geography"), names = buildNames(course), doc = loadDoc(course, "modern_2024_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const { questions, choices } = findQuestions(ix);
  assert.deepEqual(questions.map((q) => q.q), Array.from({ length: 18 }, (_, i) => i + 1));
  assert.equal(questions.find((q) => q.q === 13)?.title, "Climate Change");
  assert.deepEqual(questions.map((q) => q.section), [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3]);
  assert.deepEqual(choices, [{ part: 1, k: 1, of: [[1], [2]] }, { part: 1, k: 2, of: [[13], [14], [15], [16], [17], [18]] }]);
  const marks = new Map([[1, 11], [2, 11], [13, 10], [14, 10], [15, 10], [16, 10], [17, 10], [18, 10]]);
  assert.deepEqual([...unanswered(choices, (_, q) => marks.get(q) ?? 0)], [[1, 51]]);
});

test("AH Statistics 2024: \"1. (continued)\" in a paper of two questions is no restart: Paper 2 starts at its cover", () => {
  const course = loadCourse("ah-statistics"), names = buildNames(course), doc = loadDoc(course, "modern_2024_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const { questions } = findQuestions(ix);
  assert.deepEqual([1, 2].map((p) => questions.filter((q) => q.part === p).length), [2, 14]);
});

test("a writing task whose length is printed with an em dash is a question (N5 Spanish 2014, \"120 —150 words\")", () => {
  const c = loadCourse("n5-spanish"), names = buildNames(c), doc = loadDoc(c, "modern_2014_paper", names);
  const writing = findQuestions(ixDoc(doc, docMeasures(doc, names))).questions.filter((q) => q.part === 2);
  assert.deepEqual(writing.map((q) => q.q), [1]);
  assert.match(writing[0]!.text, /^You are preparing an application/);
});

test("the rubrics naming a choice's questions, in the papers' wordings", () => {
  const list = (re: RegExp, t: string) => [...t.matchAll(re)].map((m) => m[0]);
  assert.deepEqual(list(EITHER_LIST, "Attempt EITHER Question 3 — depression OR Question 4 — memory OR Question 5 — stress Write clearly"), ["EITHER Question 3 — depression OR Question 4 — memory OR Question 5"]);
  assert.deepEqual(list(EITHER_LIST, "Attempt either Question 2 or Question 3 AND Attempt either Question 4 or Question 5"), ["either Question 2 or Question 3", "either Question 4 or Question 5"]);
  assert.deepEqual([...("Attempt ONE question from Q2, Q3, Q4, Q5 or Q6 if you have chosen Section 1.").matchAll(FROM_LIST)].map((m) => [m[1], m[2]]), [["ONE", "Q2, Q3, Q4, Q5 or Q6"]]);
  assert.deepEqual([...("Attempt Question 1 and ONE other from Questions 2, 3 or 4.").matchAll(FROM_LIST)].map((m) => [m[1], m[2]]), [["ONE", "2, 3 or 4"]]);
  assert.deepEqual(ANY_OF_REST.exec("Attempt questions 1 and 2 and any THREE from the following FOUR questions")?.slice(1), ["1 and 2", "THREE"]);
  assert.deepEqual(ALL_ON.exec("Attempt ALL questions on either DESCARTES or ALL questions on HUME")?.slice(1), ["DESCARTES", "HUME"]);
  assert.deepEqual(EITHER_SECTION.exec("Attempt EITHER Section 2 OR Section 3")?.slice(1), ["2", "3"]);
});

test("a source runs to its question's task; a picture's line goes with the number under it", () => {
  assert.ok(SOURCE_STOP.test("Using Sources 1, 2 and 3, what conclusions can be drawn"));
  assert.ok(SOURCE_STOP.test("You must decide which option to recommend, either ban it (Option 1) or not (Option 2)."));
  assert.ok(PICTURE_FOR.test("Images for Q12") && PICTURE_FOR.test("Image for Question 3") && !PICTURE_FOR.test("Image for the question"));
});
