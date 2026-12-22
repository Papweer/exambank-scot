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
  assert.deepEqual(e.of("modern_2017_paper", q("a", 20))?.criteria?.map((c) => c.name), ["Knowledge", "Analysis"]);
  assert.equal(e.of("modern_2017_paper", q("b", 10)), undefined);
  assert.equal(e.of("old_higher_2014_paper", q("c", 20)), undefined);
  assert.deepEqual(e.unused(), [1]);
  assert.equal(e.of("modern_2021_paper", q("d", 22))?.criteria?.[0]?.marks, 22);
  assert.equal(e.of("modern_2022_paper", q("e", 22)), undefined);
  assert.deepEqual(e.unused(), []);
});

test("an essay entry restricted by sections matches only questions in those sections", () => {
  const e = essays(withEssays([{ sections: ["role"], ...bar(20, [[0, 9], [10, 20]]) }]));
  assert.equal(e.of("modern_2022_paper", q("a", 20, [], "content")), undefined);
  assert.equal(e.of("modern_2022_paper", q("b", 20, [{ label: "a" }], "content")), undefined);
  assert.equal(e.of("modern_2022_paper", q("c", 20, [], "role"))?.criteria?.[0]?.marks, 20);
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

test("a question marked from set marks only, or in equal units, takes its entry's", () => {
  const e = essays(withEssays([{ sections: ["writing"], marks: 40, pegs: [0, 4, 8, 40] }, { sections: ["reading"], marks: 20, units: 10 }]));
  assert.deepEqual(e.of("modern_2022_paper", q("a", 40, [], "writing"))?.pegs, [0, 4, 8, 40]);
  assert.equal(e.of("modern_2022_paper", q("b", 20, [], "reading"))?.units, 10);
  assert.equal(e.of("modern_2022_paper", q("c", 20, [], "writing")), undefined);
  assert.equal(e.of("modern_2022_paper", q("d", 20, [{ label: "a" }], "reading")), undefined, "one of the same marks in parts is marked part by part");
  assert.deepEqual(e.unused(), []);
});

test("set marks not rising from 0 to the marks, units that share them unevenly, or no way of marking or two stop the export", () => {
  for (const pegs of [[4, 40], [0, 4], [0, 8, 4, 40], [0, 4, 4, 40]]) assert.throws(() => essays(withEssays([{ marks: 40, pegs }])), /pegs/);
  for (const units of [3, 0, 40.5]) assert.throws(() => essays(withEssays([{ marks: 40, units }])), /units/);
  assert.throws(() => essays(withEssays([{ marks: 40 }])), /one of/);
  assert.throws(() => essays(withEssays([{ marks: 40, units: 10, pegs: [0, 40] }])), /one of/);
});
