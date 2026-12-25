import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { headingOf, headings, offHeadings } from "../../index/headings.ts";
import { ixDoc } from "../../index/doc.ts";
import { indexPaper } from "../../index/run.ts";
import { readIndex, type IndexFile } from "../../index/write.ts";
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

test("a mark in the marks column on a heading's line is the question's before it, never the heading's title (Higher History 2021 Paper 1 Q32)", () => {
  const germany = headsOf("higher-history", "modern_2021").find((h) => h.kind === "part" && h.title.startsWith("Germany"))!;
  assert.equal(germany.title, "Germany, 1815−1939");
  assert.ok(germany.mark);
  const c = loadCourse("higher-history"), { file, facts } = indexPaper(c, "modern_2021", buildNames(c));
  const q = file.questions.find((e) => e.part === 2 && e.q === 32)!;
  assert.ok(q.regions.some((r) => r.page === germany.page && r.rect[1] <= germany.mark![1] && germany.mark![3] <= r.rect[3]));
  assert.equal(facts.find((f) => f.part === 2 && f.q === 32)?.marks, 22);
  assert.equal(q.marks_apart, undefined);
});

test("a region leaves out the section heading it opens or ends on, and keeps a heading that is a table's row or a sentence", () => {
  const trimmed = (course: string, paper: string, set: (f: IndexFile) => void) => {
    const c = loadCourse(course), names = buildNames(c), f = readIndex(c, paper)!, ix = (s: string) => { const d = loadDoc(c, s, names); return ixDoc(d, docMeasures(d, names)); };
    set(f);
    offHeadings(f, ix(f.sources.paper), ix(f.sources.ms!));
    return f;
  };
  const latin = trimmed("ah-latin", "modern_2026", (f) => { f.questions.find((q) => q.part === 2 && q.q === 2)!.scheme!.regions[0]!.rect[1] = 42; });
  assert.ok(latin.questions.find((q) => q.part === 2 && q.q === 2)!.scheme!.regions[0]!.rect[1] > 54);   // ("Section 2 - Verse" over its table)
  const german = trimmed("ah-german", "modern_2026", (f) => { f.questions.find((q) => q.q === 9)!.regions.at(-1)!.rect[3] = 700; });
  assert.ok(german.questions.find((q) => q.q === 9)!.regions.at(-1)!.rect[3] < 660);   // ("SECTION 2 — TRANSLATION" under it)
  for (const [course, paper] of [["n5-graphic-communication", "modern_2019"], ["n5-drama", "modern_2026"]] as const)   // (Q6's "Section 4" row;
    assert.deepEqual(trimmed(course, paper, () => {}), readIndex(loadCourse(course), paper));   //  "Section 2 tests …", its principles' last line)
});
