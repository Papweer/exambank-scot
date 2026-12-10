import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { creditOverrides, readCredits, reference } from "../../index/credits.ts";
import { ixDoc } from "../../index/doc.ts";
import { readOverrides, readParts, type QuestionParts } from "../../index/parts.ts";
import { findQuestions } from "../../index/questions.ts";
import { readScheme } from "../../index/scheme.ts";
import { mentioned, readSupplements } from "../../index/supplements.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

function credits(course: string, paper: string, withSheets = false) {
  const c = loadCourse(course), names = buildNames(c), doc = loadDoc(c, `${paper}_paper`, names), ix = ixDoc(doc, docMeasures(doc, names));
  const msDoc = loadDoc(c, `${paper}_ms`, names), ms = ixDoc(msDoc, docMeasures(msDoc, names)), { questions } = findQuestions(ix), scheme = readScheme(ms, questions);
  const parts = new Map<string, QuestionParts>(), overrides = readOverrides(ix);
  for (const q of questions) parts.set(`${q.part}_${q.q}`, readParts(ix, ms, q, scheme.written.find((w) => w.part === q.part && w.q === q.q) ?? null, overrides));
  const supp = withSheets ? loadDoc(c, `${paper}_supp`, names) : null;
  const sheets = supp ? readSupplements(supp, docMeasures(supp, names).furniture, mentioned(ix, questions)) : [];
  return readCredits(doc, supp, questions, parts, creditOverrides(c), false, sheets);
}

test("credits: a reference read by one grammar, its locators, what it names and where it stops", () => {
  const read = (t: string) => { const r = reference(t); return r && { ...r, end: t.slice(r.end) }; };
  assert.deepEqual(read("Section 3 Part A, Source A\tBlackMac/Shutterstock.com"), { section: 3, part: "A", material: { kind: "source", label: "A", text: "Source A" }, end: "\tBlackMac/Shutterstock.com" });
  assert.deepEqual(read("Section One—Sky Sports logo"), { section: 1, end: "—Sky Sports logo" });
  assert.deepEqual(read("Diagram 10B—68866420 Alis Leonte"), { material: { kind: "named", text: "Diagram 10B" }, q: 10, end: "—68866420 Alis Leonte" });
  assert.deepEqual(read("Table Question 6—Adapted extract"), { material: { kind: "named", text: "Table Question 6" }, q: 6, letter: undefined, qText: "Question 6", end: "—Adapted extract" });
  assert.deepEqual(read("Question 10.A – Water Footprint"), { q: 10, letter: "A", qText: "Question 10.A", end: " – Water Footprint" });
  assert.equal(read("Question 1\tImage 1: Image is taken")!.material, undefined);   // (never across the tab: the credit's own label)
  assert.equal(read("Case Study — Logo — Monzo")!.material!.kind, "case study");
  assert.deepEqual(read("Passage 1 – Article is adapted")!.material, { kind: "passage", label: "1", text: "Passage 1" });
  assert.equal(read("Case study of a business"), null);                           // (material without a label needs a separator)
  assert.equal(read("Image 2: George Sultan/Pexels.com"), null);                  // (an image opens no reference)
  assert.equal(read("question paper, and seek permissions."), null);
  assert.equal(read("Section 1 Question – Andrew Newell Wyeth")!.broken, "Question");
  assert.deepEqual(read("Supplementary sheet 1 for use with question 2 (d): Robcartorres"), { sheet: "1", q: 2, sheetQ: true, end: " (d): Robcartorres" });
});

test("Higher Design and Manufacture 2016: a credit a line, the capital the outline votes for (the file codes Oleksii's O as o)", () => {
  const got = credits("higher-design-and-manufacture", "modern_2016").credits;
  assert.deepEqual(got["modern_2016_p1_q2"], [{ text: "Veniamin Kraskov/shutterstock.com" }]);
  assert.deepEqual(got["modern_2016_p1_q4"], [{ text: "Oleksii lezhov/shutterstock.com" }]);
});

test("N5 Computing Science 2021: credits the paper numbers wrongly moved by credit_overrides.json", () => {
  const got = credits("n5-computing-science", "modern_2021").credits;
  assert.deepEqual(Object.keys(got).sort(), ["modern_2021_p1_q13", "modern_2021_p1_q20"]);
  assert.deepEqual(got["modern_2021_p1_q20"], [{ text: "mubus7/shutterstock.com" }]);
});

test("N5 Art and Design 2019: labels the reference column wraps are the credit's, the setter's note beside them left out", () => {
  const { credits: got, problems } = credits("n5-art-and-design", "modern_2019");
  assert.deepEqual(got["modern_2019_p1_q10"]!.map((c) => c.what), ["(Top image)", "(Bottom left image)", "(Bottom right image)"]);
  assert.equal(got["modern_2019_p1_q10"]![2]!.text, "Photograph of “Prince Felipe Science Museum” is taken from Butterfly Engineering by Daniyal Farhani, CRADINK.");
  assert.ok(!Object.values(got).flat().some((c) => /every effort|happy to/.test(c.text)));
  assert.deepEqual(problems, []);
});

test("N5 Media 2018: a section's material credited on the section's question", () => {
  const got = credits("n5-media", "modern_2018").credits;
  assert.deepEqual(got["modern_2018_p1_q6"]!.map((c) => c.what), ["Text A", "Text A", "Text A", "Text B", "Text C"]);
  assert.match(got["modern_2018_p1_q6"]![0]!.text, /^Film poster, ‘Haywire’ .* \(trading as Momentum Pictures\) 2011\.$/);
});

test("N5 Classical Studies 2019: a source named by section and part, on the question holding it", () => {
  const got = credits("n5-classical-studies", "modern_2019").credits;
  assert.deepEqual(got["modern_2019_p1_q13"], [{ text: "BlackMac/Shutterstock.com", what: "Source A" }]);
  assert.equal(got["modern_2019_p1_q19"]![0]!.what, "Source A");
});

test("AH Graphic Communication 2023: a supplementary sheet's credits on the sheet", () => {
  const got = credits("ah-graphic-communication", "modern_2023", true).sheets;
  assert.deepEqual([...got].map(([n, cs]) => [n, cs.map((c) => c.text)]), [["1", ["kstudija/shutterstock.com"]], ["2", ["korisbo/shutterstock.com"]],
    ["4", ["TomTomTom CreativeHub/shutterstock.com"]], ["6", ["Woodlea location plan is reproduced by kind permission of Briar Homes."]]]);
});
