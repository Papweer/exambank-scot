// What stands between a question's or part's last mark and the next one's label: the paper's directions, a coherence
// line, numbered material, a section's lead, a part's set-up over a page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc } from "../../index/doc.ts";
import { readOverrides, readParts } from "../../index/parts.ts";
import { findQuestions } from "../../index/questions.ts";
import { indexPaper } from "../../index/run.ts";
import { readScheme } from "../../index/scheme.ts";
import { shortStudies } from "../../index/studies.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

function questions(course: string, paper: string) {
  const c = loadCourse(course), names = buildNames(c), doc = loadDoc(c, `${paper}_paper`, names);
  return findQuestions(ixDoc(doc, docMeasures(doc, names))).questions;
}
const textOf = (qs: ReturnType<typeof questions>, q: number, part = 1) => qs.find((x) => x.q === q && x.part === part)!.text;

test("a paper's directions are no question's words (N5 History 2022, Higher Classical Studies 2023: decision 4)", () => {
  assert.ok(!questions("n5-history", "modern_2022").some((q) => q.text.includes("Now attempt either")));
  assert.ok(!questions("higher-classical-studies", "modern_2023").some((q) => /Attempt EITHER question \d/.test(q.text)));
});

test("the coherence line is the lead of the question it names (old Higher Biology 2010)", () => {
  const qs = questions("higher-biology", "old_higher_2010"), part = qs.find((x) => x.text.includes("available for coherence"))!.part;   // (its
  assert.ok(!textOf(qs, 1, part).includes("available for coherence"));                                                                 //  essays, a part of their own)
  assert.ok(textOf(qs, 2, part).includes("In question 2, ONE mark is available for coherence"));
});

test("a line sending the reader to the passage is the lead of the question under it (Higher French 2026, Higher Latin 2015)", () => {
  const c = loadCourse("higher-french"), { file } = indexPaper(c, "modern_2026", buildNames(c));
  const reading = file.questions.filter((q) => q.part === 1), at = (q: number) => reading.find((x) => x.q === q)!;
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((q) => (at(q).lines ?? []).map((l) => [l.from, l.to])),
    [[[1, 3]], [[4, 7]], [[8, 11]], [[12, 18]], [[19, 32]], [[33, 37]], []]);
  assert.ok(!at(6).text!.includes("as a whole") && at(7).text!.startsWith("Now consider the article as a whole."));
  const latin = questions("higher-latin", "modern_2015");
  assert.ok(!textOf(latin, 8).includes("Turn to PAGE TEN") && textOf(latin, 9).startsWith("Turn to PAGE TEN of the Prescribed Text."));
  assert.ok(textOf(latin, 11).endsWith("as a whole."), "a question's own last words stay in it");
  assert.ok(!textOf(latin, 4).includes("Turn to PAGES") && textOf(latin, 5).startsWith("Turn to PAGES SEVEN and EIGHT of the Prescribed Text."));
  assert.ok(textOf(latin, 8).startsWith("Turn to PAGE NINE of the Prescribed Text."), "a section's first question keeps its own");
  assert.deepEqual(latin.find((q) => q.q === 7)!.regions.map((r) => r.page), [1], "the question before keeps no empty strip over it");
});

test("a question keeps no empty strip over the next ones' set-up at a page's top (AH Biology 2016 Q3, N5 Chemistry 2024 Q15)", () => {
  for (const [course, q, page] of [["ah-biology", 3, 2], ["n5-chemistry", 15, 6]] as const) {
    const paper = course === "ah-biology" ? "modern_2016" : "modern_2024", found = questions(course, paper).find((x) => x.q === q && x.part === 1)!;
    assert.deepEqual(found.regions.map((r) => r.page), [page]);
  }
});

test("a lead-in is read apart from the page's heading beside it, and from its question's own raised line (AH German 2016 Q3, Higher German 2024 Q10)", () => {
  assert.ok(textOf(questions("ah-german", "modern_2016"), 3).startsWith("Re-read lines 23–34."));
  const higher = questions("higher-german", "modern_2024");
  assert.ok(!textOf(higher, 9).includes("lines 44") && textOf(higher, 10).startsWith("Re-read lines 44 – 46."));
});

test("material its title numbers stays with that question, past its last mark (Higher Geography 2016)", () => {
  const qs = questions("higher-geography", "modern_2016");
  assert.ok(textOf(qs, 1).includes("Q1A") && !textOf(qs, 2).includes("Q1A"));
  assert.ok(textOf(qs, 7).includes("Q7") && !textOf(qs, 8).includes("Diagram Q7"));
});

test("a section's lead fills its heading's page, its question on the next (N5 Environmental Science 2018)", () => {
  const qs = questions("n5-environmental-science", "modern_2018"), q10 = qs.find((x) => x.q === 10)!;
  assert.ok(!textOf(qs, 9).includes("Glen Clova"));
  assert.deepEqual(q10.sources?.map((s) => s.n), ["case"]);
  assert.equal(q10.section, 2);
});

/** the words of each part of a question, by its label */
function partWords(course: string, paper: string, part: number, n: number): (label: string) => string {
  const c = loadCourse(course), names = buildNames(c), read = (src: string) => { const doc = loadDoc(c, src, names); return ixDoc(doc, docMeasures(doc, names)); };
  const ix = read(`${paper}_paper`), qs = findQuestions(ix).questions, q = qs.find((x) => x.part === part && x.q === n)!;
  const scheme = readScheme(read(`${paper}_ms`), qs), got = readParts(ix, null, q, scheme.written.find((w) => w.part === part && w.q === n) ?? null, readOverrides(ix));
  return (label) => got.parts.find((p) => p.label === label)!.regions.flatMap((r) => ix.page(r.page).words
    .filter((w) => w.box[1] >= r.rect[1] && w.box[3] <= r.rect[3] && w.box[0] >= r.rect[0] - 1 && w.box[2] <= r.rect[2] + 1).map((w) => w.text)).join(" ");
}

test("a part's set-up over a page goes to the part it sets up, where no answer space ends the part (N5 Applications 2022 Q4)", () => {
  const words = partWords("n5-applications-of-mathematics", "modern_2022", 2, 4);
  assert.ok(words("c").includes("Isaac sells sandwiches") && !words("b").includes("Isaac sells sandwiches"));
});

test("a part's set-up is under the mark before it, at its label's column, wherever its sentences end (AH Engineering Science 2019 Q7, old AH Statistics 2014)", () => {
  const bridge = partWords("ah-engineering-science", "modern_2019", 1, 7);
  assert.ok(bridge("d").startsWith("The bridge uses a number of strain gauges") && !bridge("c").includes("strain gauges"));
  const inequality = partWords("ah-statistics", "old_ah_2014", 1, 7);
  assert.ok(inequality("b").includes("inequality states that") && !inequality("a").includes("inequality states that"));
});

test("a set-up starts at the next label's column or left of it, never further in (Higher Latin 2021 Q15, N5 Applications 2019 P2 Q10)", () => {
  const latin = partWords("higher-latin", "modern_2021", 1, 15);   // (a bold line left of "(b)")
  assert.ok(latin("b").startsWith("Turn to PAGE FOURTEEN") && !latin("a").includes("Turn to PAGE"));
  const pay = partWords("n5-applications-of-mathematics", "modern_2019", 2, 10);   // ("(ii)", its numeral ending at the column)
  assert.ok(pay("c.ii").startsWith("John pays 7%") && !pay("c.i").includes("John pays 7%"));
});

test("a short set-up counts its numbers and symbols (AH Statistics 2025 Q1)", () => {
  assert.ok(partWords("ah-statistics", "modern_2025", 1, 1)("d").startsWith("Look at Table 2."));
});

test("a line at the next label's column over more of the part's answer space is the part's own (N5 Practical Cookery 2018 Q1)", () => {
  assert.ok(partWords("n5-practical-cookery", "modern_2018", 1, 1)("a").includes("Replace or add an ingredient"));
});

test("a part's own equation or a figure's framed words, left of the next label, stay with it (AH Chemistry 2018 P2 Q2, N5 Chemistry 2017 P2 Q13, N5 Biology 2015 P2 Q4)", () => {
  assert.ok(partWords("ah-chemistry", "modern_2018", 2, 2)("a.ii").includes("HOOCCH"));
  assert.ok(partWords("n5-chemistry", "modern_2017", 2, 13)("c.i").includes("2,3-dibromobutane"));
  assert.ok(partWords("n5-biology", "modern_2015", 2, 4)("a").includes("Diffuses out of the leaf"));
});

test("a frame round a photograph is no answer space: the set-up over it moves (Higher Graphic Communication 2016 Q2)", () => {
  assert.ok(partWords("higher-graphic-communication", "modern_2016", 1, 2)("f").startsWith("The final layout for the article is shown below."));
});

test("a set-up over a part and its first sub-part is the part's (AH Mathematics 2026 Paper 2 Q16)", () => {
  const words = partWords("ah-mathematics", "modern_2026", 2, 16);
  assert.ok(words("b").startsWith("For a function g(x)") && !["a", "b.i", "b.ii"].some((l) => words(l).includes("For a function")));
});

test("a scheme row starts at a rule touching its label's top: a page-top row stays with the part it goes on from (Higher Psychology 2015 Q1)", () => {
  const c = loadCourse("higher-psychology"), names = buildNames(c);
  const doc = loadDoc(c, "modern_2015_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const msDoc = loadDoc(c, "modern_2015_ms", names), ms = ixDoc(msDoc, docMeasures(msDoc, names));
  const qs = findQuestions(ix).questions, q = qs.find((x) => x.q === 1)!, scheme = readScheme(ms, qs);
  const got = readParts(ix, ms, q, scheme.written.find((w) => w.part === q.part && w.q === 1) ?? null, readOverrides(ix));
  const words = (label: string) => (got.ms.get(label) ?? []).flatMap((r) => ms.page(r.page).words
    .filter((w) => w.box[1] >= r.rect[1] - 1 && w.box[3] <= r.rect[3] + 1).map((w) => w.text)).join(" ");
  assert.ok(words("b").includes("Laboratory") && !words("c").includes("Laboratory"));
  assert.ok(words("c").includes("Systematic") && !words("d").includes("Systematic"));
});

const caseOf = (qs: ReturnType<typeof questions>, q: number, part = 1) => (qs.find((x) => x.q === q && x.part === part)!.sources ?? []).filter((x) => x.n === "case");

test("how to answer a section's questions starts each of them, no case study (AH French 2024, Higher English 2022, N5 Environmental Science 2018)", () => {
  const french = questions("ah-french", "modern_2024"), essays = french.filter((q) => q.part === 2 && /^Write an essay in French/.test(q.text));
  assert.equal(essays.length, 4);
  for (const q of essays) assert.deepEqual(q.sources ?? [], []);
  const english = questions("higher-english", "modern_2022");
  for (const q of [1, 2, 3]) {
    assert.ok(textOf(english, q, 3).startsWith("Answers to questions on drama should refer"), textOf(english, q, 3).slice(0, 80));
    assert.deepEqual(caseOf(english, q, 3), []);
  }
  assert.ok(textOf(english, 4, 3).startsWith("Answers to questions on prose fiction"));
  const science = questions("n5-environmental-science", "modern_2018");
  assert.ok(textOf(science, 11).startsWith("You may use diagrams where appropriate.") && !caseOf(science, 11).length);
  assert.equal(caseOf(science, 10).length, 1, "something to read stays a case study");
});

test("which questions to attempt is a direction, no question's words nor a case study (AH Biology 2017, AH and Higher RMPS, Higher Modern Studies 2017, N5 Philosophy 2022-23)", () => {
  for (const [course, paper] of [["ah-biology", "modern_2017"], ["ah-rmps", "modern_2017"], ["ah-rmps", "modern_2021"], ["higher-rmps", "modern_2015"], ["higher-rmps", "modern_2022"],
    ["higher-modern-studies", "modern_2017"], ["n5-philosophy", "modern_2022"], ["n5-philosophy", "modern_2023"]] as const) {
    const qs = questions(course, paper);
    assert.deepEqual(qs.filter((q) => (q.sources ?? []).some((x) => x.n === "case")).map((q) => q.q), [], `${course} ${paper}`);
    assert.ok(!qs.some((q) => /if you have studied|contains a choice|then attempt either|Attempt EITHER Question/i.test(q.text)), `${course} ${paper}`);
  }
});

test("an author's title under a section's heading is the heading's, its comma set regular (Higher Latin 2023)", () => {
  const qs = questions("higher-latin", "modern_2023");
  assert.ok(!qs.some((q) => q.sources?.length || q.text.includes("Metamorphoses")));
});

test("the texts one question chooses among are that question's (Higher Media 2024 Q3); how two are answered is both's (2019 Q1 and Q2)", () => {
  const qs = questions("higher-media", "modern_2024");
  assert.ok(textOf(qs, 3).startsWith("Select ONE PAIR from the following media texts") && !caseOf(qs, 3).length);
  const first = questions("higher-media", "modern_2019");
  for (const q of [1, 2]) assert.ok(textOf(first, q).startsWith("You may refer to one or more than one media text") && !caseOf(first, q).length);
});

test("a passage run on over its \"(continued)\" page stays its own question's (N5 Cantonese and Urdu 2025)", () => {
  for (const [course, own, last] of [["n5-cantonese", 1, 525], ["n5-urdu", 1, 297], ["n5-urdu", 3, 247]] as const) {
    const qs = questions(course, "modern_2025"), q = qs.find((x) => x.part === 1 && x.q === own)!, page = q.page + 1;
    assert.ok(q.regions.some((r) => r.page === page && r.rect[1] < 90 && r.rect[3] > last), `${course} Q${own}`);
    assert.ok(!qs.some((x) => x.sources?.length), course);
  }
});

test("a short case study that speaks to the candidate is listed, a passage is not (N5 Environmental Science 2018)", () => {
  const c = loadCourse("n5-environmental-science"), names = buildNames(c), doc = loadDoc(c, "modern_2018_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const qs = findQuestions(ix).questions, q = qs.find((x) => x.q === 11)!, top = q.regions[0]!;
  assert.deepEqual(shortStudies(ix, qs), []);
  const line = { ...top, rect: [top.rect[0], top.rect[1], top.rect[2], q.box[1] - 4] as typeof top.rect };   // (its lead, over its number)
  const listed = shortStudies(ix, [{ ...q, sources: [{ n: "case", regions: [line] }] }]);
  assert.equal(listed.length, 1);
  assert.match(listed[0]!, /^Q11: a case study of 1 line speaks to the candidate: "You may use diagrams/);
});
