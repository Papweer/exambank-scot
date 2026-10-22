import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loadCourse } from "../../core/course.ts";
import { readJsonOr } from "../../core/json.ts";
import { readCredits, type CreditOverrides } from "../../index/credits.ts";
import { ixDoc } from "../../index/doc.ts";
import { readOverrides, readParts, type QuestionParts } from "../../index/parts.ts";
import { findQuestions } from "../../index/questions.ts";
import { readScheme } from "../../index/scheme.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

function credits(course: string, paper: string) {
  const c = loadCourse(course), names = buildNames(c), doc = loadDoc(c, `${paper}_paper`, names), ix = ixDoc(doc, docMeasures(doc, names));
  const msDoc = loadDoc(c, `${paper}_ms`, names), ms = ixDoc(msDoc, docMeasures(msDoc, names)), { questions } = findQuestions(ix), scheme = readScheme(ms, questions);
  const parts = new Map<string, QuestionParts>(), overrides = readOverrides(ix);
  for (const q of questions) parts.set(`${q.part}_${q.q}`, readParts(ix, ms, q, scheme.written.find((w) => w.part === q.part && w.q === q.q) ?? null, overrides));
  return readCredits(doc, null, questions, parts, readJsonOr<CreditOverrides>(path.join(c.dir, "credit_overrides.json"), {})).credits;
}

test("Higher Design and Manufacture 2016: a credit a line, the capital the outline votes for (the file codes Oleksii's O as o)", () => {
  const got = credits("higher-design-and-manufacture", "modern_2016");
  assert.deepEqual(got["modern_2016_p1_q2"], [{ text: "Veniamin Kraskov/shutterstock.com" }]);
  assert.deepEqual(got["modern_2016_p1_q4"], [{ text: "Oleksii lezhov/shutterstock.com" }]);
});

test("N5 Computing Science 2021: credits the paper numbers wrongly moved by credit_overrides.json", () => {
  const got = credits("n5-computing-science", "modern_2021");
  assert.deepEqual(Object.keys(got).sort(), ["modern_2021_p1_q13", "modern_2021_p1_q20"]);
  assert.deepEqual(got["modern_2021_p1_q20"], [{ text: "mubus7/shutterstock.com" }]);
});
