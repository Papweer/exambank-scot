import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse, type Essay } from "../../core/course.ts";
import { essays } from "../../tools/export-site.ts";

const withEssays = (list: Essay[]) => { const c = loadCourse("higher-history"); c.config.essays = list; return c; };
const q = (id: string, marks: number, parts: object[] = [], section?: string) => ({ id, marks, parts, ...(section ? { section } : {}) });
const bar = (marks: number, bands: [number, number][]) => ({ marks, criteria: [{ marks, bands }] });

test("an essay takes the criteria of the entry its marks, series and years match; one it does not match takes none", () => {
  const e = essays(withEssays([{ series: ["cfe"], marks: 20, criteria: [{ name: "Knowledge", marks: 12 }, { name: "Analysis", marks: 8 }] },
    { years: [2019, 2021], ...bar(22, [[0, 9], [10, 22]]) }]));
  assert.deepEqual(e.of("modern_2017_paper", q("a", 20))?.map((c) => c.name), ["Knowledge", "Analysis"]);
  assert.equal(e.of("modern_2017_paper", q("b", 10)), undefined);
  assert.equal(e.of("old_higher_2014_paper", q("c", 20)), undefined);
  assert.deepEqual(e.unused(), [1]);
  assert.equal(e.of("modern_2021_paper", q("d", 22))?.[0]?.marks, 22);
  assert.equal(e.of("modern_2022_paper", q("e", 22)), undefined);
  assert.deepEqual(e.unused(), []);
});

test("an essay entry restricted by sections matches only questions in those sections", () => {
  const e = essays(withEssays([{ sections: ["role"], ...bar(20, [[0, 9], [10, 20]]) }]));
  assert.equal(e.of("modern_2022_paper", q("a", 20, [], "content")), undefined);
  assert.equal(e.of("modern_2022_paper", q("b", 20, [{ label: "a" }], "content")), undefined);
  assert.equal(e.of("modern_2022_paper", q("c", 20, [], "role"))?.[0]?.marks, 20);
  assert.deepEqual(e.unused(), []);
});

test("criteria that do not add up, bands with a gap or short of the marks, two entries or parts stop the export", () => {
  assert.throws(() => essays(withEssays([{ marks: 20, criteria: [{ marks: 12 }, { marks: 6 }] }])), /add up to 18/);
  assert.throws(() => essays(withEssays([bar(20, [[0, 9], [11, 20]])])), /bands/);
  assert.throws(() => essays(withEssays([bar(20, [[1, 20]])])), /bands/);
  assert.throws(() => essays(withEssays([bar(20, [[0, 9], [10, 19]])])), /bands/);
  const two = essays(withEssays([bar(20, [[0, 20]]), { series: ["cfe"], ...bar(20, [[0, 20]]) }]));
  assert.throws(() => two.of("modern_2017_paper", q("a", 20)), /both take it/);
  assert.throws(() => essays(withEssays([bar(20, [[0, 20]])])).of("modern_2017_paper", q("a", 20, [{ label: "a" }])), /has parts/);
});
