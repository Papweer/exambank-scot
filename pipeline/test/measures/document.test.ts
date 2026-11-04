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

test("a document's line step is measured over runs of lines, a coarse grid's rounding cancelled (N5 History 2019's scheme: gaps of 12.72 and 12.84 pt, its texts stepping 12.77); the gaps' mode still chooses which step", () => {
  const course = loadCourse("n5-history"), names = buildNames(course), lf = measureDoc(loadDoc(course, "modern_2019_ms", names)).text.lf;
  assert.ok(Math.abs(lf - 12.77 / 11.04) <= 0.002, String(lf));   // (its 11.04 pt lines 12.77-12.78 apart; 1.15 from single gaps' mode: 0.08 pt short a line)
  const later = measureDoc(loadDoc(course, "modern_2025_ms", names)).text.lf;   // (a 300 dpi grid: gaps of 12.72 and 12.96 pt, a
  assert.ok(Math.abs(later - 12.776 / 11.04) <= 0.002, String(later));        //  26-line text 12.776 apart first to last)
});

test("a document's line step is its gaps' mode's: runs of lines at another step do not choose it (a cover's display lines, a scheme's one-line bullets)", () => {
  const lf = (c: string, src: string) => { const course = loadCourse(c); return measureDoc(loadDoc(course, src, buildNames(course))).text.lf; };
  assert.equal(lf("n5-mathematics", "modern_2019_paper"), 1.2);   // (its runs: the cover's 18 pt "National / Qualifications / 2019" at 20 pt, the instructions at 1.2)
  assert.ok(Math.abs(lf("n5-design-and-manufacture", "modern_2014_ms") - 12.78 / 11.04) <= 0.002);   // (its bullets step 13.50 pt, a line and the space after a paragraph)
});
