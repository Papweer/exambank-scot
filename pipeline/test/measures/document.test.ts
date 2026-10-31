import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { docMeasures, measureDoc } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";
import { profile } from "../../measures/profile.ts";

test("a document's measures come back from the cache as measured (N5 Physics 2023 MS)", () => {
  const course = loadCourse("n5-physics"), names = buildNames(course), doc = loadDoc(course, "modern_2023_ms", names);
  const fresh = measureDoc(doc), cached = docMeasures(doc, names), again = docMeasures(doc, names);
  for (const m of [cached, again]) {
    assert.deepEqual(m.profile, JSON.parse(JSON.stringify(fresh.profile)));
    assert.deepEqual(m.text, JSON.parse(JSON.stringify(fresh.text)));
    assert.deepEqual([...m.footer], [...fresh.footer]);
    assert.deepEqual(m.furniture.map((f) => [...f.glyph]), fresh.furniture.map((f) => [...f.glyph]));
    assert.deepEqual(m.totals, fresh.totals.map((t) => ({ ...t, box: [...t.box] })));
  }
  assert.equal(fresh.text.space, 0.3016);                 // (Python's: TrebuchetMS's word space)
  assert.equal(fresh.paper, false);
});

test("a house-named body Word set is no house paper: its lines hold no one step (N5 Geography 2025's scheme, its paper the same font by InDesign)", () => {
  const course = loadCourse("n5-geography"), names = buildNames(course), family = (s: string) => profile(loadDoc(course, s as never, names)).body.family;
  assert.equal(family("modern_2025_ms"), "sans");
  assert.equal(family("modern_2025_paper"), "house");
});

