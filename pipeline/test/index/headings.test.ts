import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { headingOf, headings } from "../../index/headings.ts";
import { ixDoc } from "../../index/doc.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

const headsOf = (course: string, paper: string) => {
  const c = loadCourse(course), names = buildNames(c), doc = loadDoc(c, `${paper}_paper`, names);
  return headings(ixDoc(doc, docMeasures(doc, names)));
};

test("a part named alone reads as a heading, a letter or a number", () => {
  assert.equal(headingOf("Part B")?.kind, "part");
  assert.equal(headingOf("Part 2")?.key, "2");
  assert.equal(headingOf("Part of the answer"), null);
});

test("a part named alone is a heading at the margin (AH Mathematics 2021) or centred (old AH History 2014), never standing in beside a drawing (N5 Design and Manufacture 2018 Q8)", () => {
  assert.deepEqual(headsOf("ah-mathematics", "modern_2021").filter((h) => h.kind === "part").map((h) => h.key), ["A", "B"]);
  assert.deepEqual(headsOf("ah-statistics", "modern_2021").filter((h) => h.kind === "part").map((h) => h.key), ["A", "B"]);   // (its "Part B" on the margin column's "MARKS" line)
  assert.ok(headsOf("ah-history", "old_ah_2014").some((h) => h.kind === "part" && h.key === "2"));
  assert.deepEqual(headsOf("n5-design-and-manufacture", "modern_2018").filter((h) => h.kind === "part"), []);
});

test("a bold title over a question's number under a section heading with no part headings is its part's (old Higher History 2013's Paper 1)", () => {
  const hs = headsOf("higher-history", "old_higher_2013");
  assert.deepEqual(hs.filter((h) => h.kind === "section").map((h) => h.key), ["BRITISH HISTORY", "EUROPEAN AND WORLD"]);
  const parts = hs.filter((h) => h.kind === "part").map((h) => h.title);
  assert.equal(parts[0], "Church, State and Feudal Society");
  assert.equal(parts.length, 14 + 5);              // (its contexts, then Paper 2's special topics)
});
