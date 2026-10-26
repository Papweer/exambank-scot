import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { boxTop, ixDoc } from "../../index/doc.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

test("a label in a box of its own starts at the box's top; a point in no box has none (AH GC 2025 P Q3 (a)(ii), page 11)", () => {
  const c = loadCourse("ah-graphic-communication"), names = buildNames(c), d = loadDoc(c, "modern_2025_paper", names), ix = ixDoc(d, docMeasures(d, names));
  const pg = ix.page(10), top = boxTop(ix, pg, 86, 116.5, 18);
  assert.ok(top !== null && Math.abs(top - 79.23) < 0.3, String(top));   // ("(ii) Stage 2" in its box, the box's top beside the margin's titles)
  assert.equal(boxTop(ix, pg, 60, 116.5, 18), null);
});
