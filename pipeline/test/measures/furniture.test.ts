import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { vocabulary } from "../../core/vocabulary.ts";
import { Furn, footerLine, furniture } from "../../measures/furniture.ts";
import { profile } from "../../measures/profile.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc, type PageModel } from "../../pdf/page.ts";

const course = loadCourse("n5-physics"), names = buildNames(course);

/** the page's text with each reason's glyphs, spaces left out */
function byReason(pg: PageModel, mark: Uint8Array): Map<number, string> {
  const out = new Map<number, string>();
  for (let k = 0; k < pg.glyphs.n; k++) if (mark[k] && pg.glyphs.c[k] !== " ") out.set(mark[k]!, (out.get(mark[k]!) ?? "") + pg.glyphs.c[k]);
  return out;
}

test("a scheme's column titles are its header, in a band; Section 2 is a fixed phrase; the footer line is set (N5 Physics 2023 MS)", () => {
  const doc = loadDoc(course, "modern_2023_ms", names), prof = profile(doc), fu = furniture(doc, prof), pg = doc.page(2);
  assert.equal(prof.body.font, "TrebuchetMS");
  const why = byReason(pg, fu.pages[2]!.glyph);
  assert.equal(why.get(Furn.HEADER), "QuestionExpectedresponseMaxmarkAdditionalguidance");
  assert.equal(why.get(Furn.FIXED), "Section2");
  assert.equal(why.get(Furn.FOOTER), "page08");
  const bands = fu.pages[2]!.bands, line = footerLine(pg, vocabulary(course));
  assert.equal(bands.length, 2);
  assert.ok(bands[0]! < 70 && bands[1]! > 100);
  assert.ok(0.9 * pg.h < line && line < 0.97 * pg.h);
});

test("a paper's \"(continued)\" row and its margin note are furniture (N5 Physics 2023 P, page 20)", () => {
  const doc = loadDoc(course, "modern_2023_paper", names), fu = furniture(doc, profile(doc)), pg = doc.page(19);
  const why = byReason(pg, fu.pages[19]!.glyph);
  assert.equal(why.get(Furn.FIXED), "1.(a)(continued)");
  assert.equal(why.get(Furn.REPEATED), "MARKSWRITEINTHISMARGIN");
  assert.equal(why.get(Furn.HEADER), "DONOT");
  assert.equal(why.get(Furn.FOOTER), "page07[Turnover");
});
