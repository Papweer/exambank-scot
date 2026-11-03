// What stands between a question's or part's last mark and the next one's label (audit plan-converter-fixes.md, group
// G): the paper's directions, a coherence line, numbered material, a section's lead, a part's set-up over a page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc } from "../../index/doc.ts";
import { readOverrides, readParts } from "../../index/parts.ts";
import { findQuestions } from "../../index/questions.ts";
import { readScheme } from "../../index/scheme.ts";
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

test("material its title numbers stays with that question, past its last mark (Higher Geography 2016: )", () => {
  const qs = questions("higher-geography", "modern_2016");
  assert.ok(textOf(qs, 1).includes("Q1A") && !textOf(qs, 2).includes("Q1A"));
  assert.ok(textOf(qs, 7).includes("Q7") && !textOf(qs, 8).includes("Diagram Q7"));
});

test("a section's lead fills its heading's page, its question on the next (N5 Environmental Science 2018: )", () => {
  const qs = questions("n5-environmental-science", "modern_2018"), q10 = qs.find((x) => x.q === 10)!;
  assert.ok(!textOf(qs, 9).includes("Glen Clova"));
  assert.deepEqual(q10.sources?.map((s) => s.n), ["case"]);
  assert.equal(q10.section, 2);
});

test("a part's set-up over a page goes to the part it sets up, where no answer space ends the part (N5 Applications 2022 Q4: )", () => {
  const c = loadCourse("n5-applications-of-mathematics"), names = buildNames(c);
  const doc = loadDoc(c, "modern_2022_paper", names), ix = ixDoc(doc, docMeasures(doc, names));
  const msDoc = loadDoc(c, "modern_2022_ms", names), ms = ixDoc(msDoc, docMeasures(msDoc, names));
  const qs = findQuestions(ix).questions, q = qs.find((x) => x.part === 2 && x.q === 4)!, scheme = readScheme(ms, qs);
  const got = readParts(ix, ms, q, scheme.written.find((w) => w.part === 2 && w.q === 4) ?? null, readOverrides(ix));
  const words = (label: string) => got.parts.find((p) => p.label === label)!.regions.flatMap((r) => ix.page(r.page).words
    .filter((w) => w.box[1] >= r.rect[1] && w.box[3] <= r.rect[3] && w.box[0] >= r.rect[0] - 1 && w.box[2] <= r.rect[2] + 1).map((w) => w.text)).join(" ");
  assert.ok(words("c").includes("Isaac sells sandwiches") && !words("b").includes("Isaac sells sandwiches"));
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
