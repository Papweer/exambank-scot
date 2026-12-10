import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc } from "../../index/doc.ts";
import { numbered } from "../../index/lines.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

const c = loadCourse("higher-english"), names = buildNames(c);
const ix = (src: string) => { const d = loadDoc(c, src, names); return ixDoc(d, docMeasures(d, names)); };

test("Higher English 2016: two speakers a brace joins are one line", () => {
  const [run] = numbered(ix("modern_2016_paper"), [{ page: 7, rect: [24, 530, 571, 690] }]);
  assert.deepEqual(run!.lines.map((l) => l.n), [19, 20, 21, 22, 23, 24, 25, 26]);
  assert.deepEqual(run!.doubt, []);
});

test("Higher English 2019: each passage of the booklet is a run numbered from 1", () => {
  const supp = ix("modern_2019_supp"), pages = [1, 2, 3].map((p) => ({ page: p, rect: [0, supp.page(p).top, supp.page(p).w, supp.page(p).bottom] as [number, number, number, number] }));
  assert.deepEqual(numbered(supp, pages).map((r) => [r.lines[0]!.n, r.doubt.length]), [[1, 0], [1, 0]]);
});
