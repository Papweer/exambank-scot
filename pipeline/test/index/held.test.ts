import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc } from "../../index/doc.ts";
import { headerRows, heldBoxes, unheld } from "../../index/held.ts";
import { readIndex, type IndexFile } from "../../index/write.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

const course = loadCourse("higher-french"), names = buildNames(course), d = loadDoc(course, "modern_2024_ms", names), ms = ixDoc(d, docMeasures(d, names));
const fileWith = (change: (f: IndexFile) => void): IndexFile => { const f = structuredClone(readIndex(course, "modern_2024")!); change(f); return f; };
const q5 = (f: IndexFile) => f.questions.find((q) => q.part === 1 && q.q === 5)!.scheme!;

test("scheme text in no region: a marking row left out of the index is reported, line by line, on its page (Higher French 2024 Q5)", () => {
  const on = (f: IndexFile) => unheld(ms, heldBoxes(f, "ms")).filter((l) => l.page === 4);
  const whole = on(fileWith(() => {})), cut = on(fileWith((f) => { const r = q5(f).rows.q![0]!.rect; r[1] += 60; }));
  assert.deepEqual(whole, []);
  assert.ok(cut.length >= 3 && cut.every((l) => l.box[1] > 200 && l.box[1] < 265), JSON.stringify(cut));
});

test("a header row under the titles: missing from a question that starts below it, late for one that holds it only on its next page, held by one whose header takes it in (Higher French 2024)", () => {
  const row = (head: number, ...regions: [number, number, number][]) => headerRows(ms, fileWith((f) => {
    q5(f).head!.rect[3] = head; q5(f).rows.q = regions.map(([page, y0, y1]) => ({ page, rect: [0, y0, 841.92, y1] })); }))
    .filter((h) => h.text === "Do not accept:").map((h) => [h.pages, h.lacking.includes("p1_q5"), h.late.includes("p1_q5")])[0];
  assert.deepEqual(row(92.66, [4, 201.87, 548]), [[2, 3, 4], true, false]);
  assert.deepEqual(row(92.66, [3, 400, 548], [4, 92.76, 548]), [[2, 3, 4], false, true]);
  assert.equal(row(92.66, [4, 92.76, 548]), undefined);
  assert.equal(row(113.9, [4, 201.87, 548]), undefined);
});
