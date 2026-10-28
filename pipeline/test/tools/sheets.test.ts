import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as mupdf from "mupdf";
import { loadCourse } from "../../core/course.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";
import { facePattern, svgFonts } from "../../tools/fontcheck.ts";
import { sheetPage, sheetSvg } from "../../tools/sheets.ts";

const course = loadCourse("higher-physics"), file = path.join(course.path.papers, "relationships_sheet.pdf");

test("a sheet's page is its own vectors: glyphs as paths defined once and used, no font's word in it (Higher Physics' relationships sheet)", () => {
  const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf"), page = doc.loadPage(1);
  const svg = new TextDecoder().decode(sheetSvg(page, "sheet")!.bytes);
  const defs = svg.match(/<path id="g\d+_\d+"/g)!.length, uses = svg.match(/<use [^>]*href="#g\d+_\d+"/g)!.length;
  assert.ok(uses > defs, `${defs} glyphs, ${uses} uses`);              // (each defined once, used where it prints)
  assert.deepEqual(svgFonts(svg, facePattern(), true), []);
  assert.ok(!/data-text|inkscape|font-family/.test(svg));
});

test("a sheet's text layer: runs in reading order, a fraction's numerator first, scripts runs of their own (Higher Physics' relationships sheet)", () => {
  const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf"), page = doc.loadPage(1);
  const model = loadDoc(course, "sheet_relationships", buildNames(course), file), got = sheetPage(page, model.page(1), model.dirs, "sheet");
  const t = JSON.parse(new TextDecoder().decode(got.text)) as { format: number; w: number; h: number; runs: { s: string }[] };
  assert.equal(got.ext, "svg");
  assert.deepEqual(t.runs.slice(0, 8).map((r) => r.s), ["d = vt", "s = vt", "v = u +at", "s = ut +", "1", "2", "at", "2"]);
});
