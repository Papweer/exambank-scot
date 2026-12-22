import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc } from "../../index/doc.ts";
import { findQuestions } from "../../index/questions.ts";
import { sections } from "../../index/headings.ts";
import { mentioned, missingSheets, readSupplements, refs, wholePaper } from "../../index/supplements.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

test("refs: the questions and parts a sheet's heading names", () => {
  const r = (t: string) => refs(t).map(([q, ps]) => `${q}:${ps.join(",")}`).join(" ");
  assert.equal(r("Supplementary sheet 1 for use with question 1 (a) (i), (ii) and (iv)"), "1:a.i,a.ii,a.iv");
  assert.equal(r("Supplementary sheet for use with questions 3 (b) and 3 (d)"), "3:b,d");
  assert.equal(r("Supplementary sheet for use with question 1 (a) to 1 (d)"), "1:a,b,c,d");
  assert.equal(r("Supplementary sheet for use with question 6 (f)–(h)"), "6:f,g,h");
  assert.equal(r("Supplementary sheet 3 for use with question 3 (f) (i) to (v)"), "3:f.i,f.ii,f.iii,f.iv,f.v");
  assert.equal(r("Supplementary sheet for use with question 2"), "2:");
  assert.equal(r("Supplementary sheet for use with question 2 (a) and (a) (ii)"), "2:a.ii");   // (a part named with its sub-parts: those)
  assert.equal(r("Supplementary sheet 2"), "");
});

test("AH Graphic Communication 2024: two sheets printed on one turned page, each under its heading; sheets for the questions naming them", () => {
  const c = loadCourse("ah-graphic-communication"), names = buildNames(c), paper = loadDoc(c, "modern_2024_paper", names);
  const ix = ixDoc(paper, docMeasures(paper, names)), supp = loadDoc(c, "modern_2024_supp", names), sheets = readSupplements(supp, docMeasures(supp, names).furniture, mentioned(ix, findQuestions(ix).questions));
  assert.deepEqual(sheets.map((s) => `${s.n} p${s.pages.map((p) => p.page).join("+")}↻${s.pages[0]!.turn} for ${s.for.map((f) => `Q${f.q}(${f.parts.join(",")})`).join(" ")}`),
    ["1 p1↻90 for Q2(d)", "2 p2↻90 for Q4(a)", "3 p3↻90 for Q4(b)", "4 p3↻90 for Q4(c)", "4a p4↻90 for Q5(a)", "4b p5↻90 for Q5(a)"]);
  assert.ok(sheets.every((s) => s.text.length > 20 && !s.spread));
});

test("supplements: a sheet a question names that its paper lacks is listed, numbered or not", () => {
  const sheet = (n: string, qs: number[]) => ({ n, title: "", pages: [], for: qs.map((q) => ({ q, parts: [] })), spread: false, text: "" });
  const named = new Map<string, (string | null)[]>([["1_3", ["1", "2"]], ["1_4", ["4"]], ["1_5", [null]], ["1_6", [null]]]);
  assert.deepEqual([...missingSheets(named, [sheet("1", [3]), sheet("2", [3]), sheet("3", [6])])], [["1_4", ["4"]], ["1_5", ["?"]]]);
});

test("supplements: in a paper of two parts, a sheet is the part's whose question names it (AH Biology 2024's passage, Section 2 Q1)", () => {
  const sheet = { n: "1", title: "", pages: [], for: [{ part: 2, q: 1, parts: [] }], spread: false, text: "" };
  assert.deepEqual([...missingSheets(new Map([["2_1", [null]]]), [sheet])], []);
  assert.deepEqual([...missingSheets(new Map([["1_1", [null]]]), [sheet])], [["1_1", ["?"]]]);   // (not Section 1's Q1)
});

test("Higher Applications of Mathematics 2025: a pre-release booklet's documents as sheets, each for the questions naming its title", () => {
  const c = loadCourse("higher-applications-of-mathematics"), names = buildNames(c), paper = loadDoc(c, "modern_2025_paper", names);
  const ix = ixDoc(paper, docMeasures(paper, names)), supp = loadDoc(c, "modern_2025_supp", names), sheets = readSupplements(supp, docMeasures(supp, names).furniture, mentioned(ix, findQuestions(ix).questions));
  assert.deepEqual(sheets.map((s) => `${s.n} p${s.pages.map((p) => p.page).join("+")} for ${s.for.map((f) => f.q).join(",")}`),
    ["1 p1 for 3", "2 p2 for 6", "3 p3 for 9", "4 p4+5 for "]);
});

test("refs: a worksheet's heading names its question and parts (AH Engineering Science)", () => {
  const r = (t: string) => refs(t).map(([q, ps]) => `${q}:${ps.join(",")}`).join(" ");
  assert.equal(r("Worksheet for question 2"), "2:");
  assert.equal(r("Worksheet for question 10 (c)"), "10:c");
});

test("AH Business Management 2024: a Case Study booklet is one sheet, for every question of the section whose rubric says to read it", () => {
  const c = loadCourse("ah-business-management"), names = buildNames(c), paper = loadDoc(c, "modern_2024_paper", names);
  const ix = ixDoc(paper, docMeasures(paper, names)), supp = loadDoc(c, "modern_2024_supp", names), { questions } = findQuestions(ix), asked = mentioned(ix, questions);
  wholePaper(ix, supp, questions, asked, sections(ix));
  const sheets = readSupplements(supp, docMeasures(supp, names).furniture, asked);
  assert.deepEqual(sheets.map((s) => `${s.title} p${s.pages.map((p) => p.page).join("+")} for ${s.for.map((f) => f.q).join(",")}`), ["Case study p1+2+3+4+5+6+7 for 1,2,3,4,5,6"]);
});

test("Higher Photography 2025: each photograph's page is a sheet for the question its heading names", () => {
  const c = loadCourse("higher-photography"), names = buildNames(c), paper = loadDoc(c, "modern_2025_paper", names);
  const ix = ixDoc(paper, docMeasures(paper, names)), supp = loadDoc(c, "modern_2025_supp", names), sheets = readSupplements(supp, docMeasures(supp, names).furniture, mentioned(ix, findQuestions(ix).questions));
  assert.deepEqual(sheets.map((s) => `${s.n} p${s.pages.map((p) => p.page).join("+")} for ${s.for.map((f) => f.q).join(",")}`), ["1 p1 for 11", "2 p2 for 12"]);
  assert.ok(sheets.every((s) => s.pages[0]!.head), "its heading's place is kept");
});
