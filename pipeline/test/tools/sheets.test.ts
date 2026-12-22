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
  assert.deepEqual(t.runs.slice(0, 8).map((r) => r.s), ["d = vt", "s = vt", "v = u +at", "s = ut +", "1", "2", "at", "2"]);
});

test("a sheet's photograph keeps the colours the PDF draws: a CMYK JPEG's Adobe inversion is the PDF's to undo, not the picture's (AH Graphic Communication 2026's sheet 1)", () => {
  const gc = loadCourse("ah-graphic-communication"), doc = mupdf.Document.openDocument(fs.readFileSync(gc.pdf("modern_2026_supp")), "application/pdf"), page = doc.loadPage(2);
  const N = 16, thumb = (image: mupdf.Image) => {
    const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, N, N], false), dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
    pix.clear(255); dev.fillImage(image, [N, 0, 0, N, 0, 0], 1); dev.close();
    return pix.getPixels();
  };
  let printed: Uint8Array | null = null;
  page.run(new mupdf.Device({ fillImage(image: mupdf.Image) { printed ??= Uint8Array.from(thumb(image)); } }), mupdf.Matrix.identity);
  const svg = new TextDecoder().decode(sheetSvg(page, "supp").bytes), b64 = /data:image\/jpeg;base64,([^"]*)"/.exec(svg)![1]!;
  const shown = thumb(new mupdf.Image(Buffer.from(b64.replace(/\s/g, ""), "base64")));
  let d = 0;
  for (let i = 0; i < shown.length; i++) d += Math.abs(shown[i]! - printed![i]!);
  assert.ok(d / shown.length < 12, `mean difference ${(d / shown.length).toFixed(1)}`);   // (negative: over 100)
});

test("the cut above a sheet's footer never crosses the page's own words: a turned page's heading up its edge keeps its first letter (AH Graphic Communication 2026's sheet 1)", () => {
  const gc = loadCourse("ah-graphic-communication"), doc = mupdf.Document.openDocument(fs.readFileSync(gc.pdf("modern_2026_supp")), "application/pdf"), page = doc.loadPage(2);
  const model = loadDoc(gc, "modern_2026_supp", buildNames(gc)), got = sheetPage(page, model.page(2), model.dirs, "supp");
  const t = JSON.parse(new TextDecoder().decode(got.text)) as { runs: { s: string }[] };
  assert.ok(got.h >= 813.5 && got.h <= 814.04, String(got.h));                    // (the heading ends at 813.5, the footer starts at 814.04)
  assert.ok(t.runs.some((r) => r.s.startsWith("Supplementary sheet 1")), t.runs.map((r) => r.s).join(" | ").slice(0, 200));
});

test("a sheet shown to its foot loses its footer's \"page\" and the number after it, not only the word (N5 Mathematics' formulae list, 2026)", () => {
  const n5 = loadCourse("n5-mathematics"), doc = mupdf.Document.openDocument(fs.readFileSync(n5.pdf("modern_2026_paper")), "application/pdf"), page = doc.loadPage(1);
  const model = loadDoc(n5, "modern_2026_paper", buildNames(n5)), got = sheetPage(page, model.page(1), model.dirs, "sheet");
  const runs = (JSON.parse(new TextDecoder().decode(got.text)) as { runs: { s: string }[] }).runs.map((r) => r.s.trim());
  assert.ok(got.h > 827.6, String(got.h));                                       // (down to its foot: its corner marks, the footer at 814 to 827.6)
  assert.ok(!runs.some((s) => /\bpage\b|^02$/.test(s)), runs.slice(-4).join(" | "));   // (its powers' 2s are runs of their own)
});

for (const [paper, footer] of [["modern_2015_supp", "Page two"], ["modern_2016_supp", "Page 02"]] as const)
  test(`a supplementary sheet loses a footer with a capital, its number in words or digits: "${footer}" (Higher English)`, () => {
    const english = loadCourse("higher-english"), doc = mupdf.Document.openDocument(fs.readFileSync(english.pdf(paper)), "application/pdf"), page = doc.loadPage(1);
    const model = loadDoc(english, paper, buildNames(english)), got = sheetPage(page, model.page(1), model.dirs, "supp");
    const runs = (JSON.parse(new TextDecoder().decode(got.text)) as { runs: { s: string; y: number }[] }).runs;
    assert.ok(runs.length > 20, String(runs.length));
    assert.deepEqual(runs.filter((r) => r.y > 810).map((r) => r.s), []);
  });

for (const [id, paper, no, kept] of [["ah-engineering-science", "modern_2018_supp", 0, "Worksheet for question 1"], ["ah-engineering-science", "modern_2024_supp", 1, "Worksheet for question 4"],
  ["higher-environmental-science", "modern_2024_supp", 1, "Storm Arwen"]] as const)
  test(`a sheet printed as a page of an answer booklet loses that page's frame: its grey edge, corner marks, margin column and rubric (${id} ${paper}, page ${no + 1})`, () => {
    const c = loadCourse(id), doc = mupdf.Document.openDocument(fs.readFileSync(c.pdf(paper)), "application/pdf"), page = doc.loadPage(no);
    const model = loadDoc(c, paper, buildNames(c)), got = sheetPage(page, model.page(no), model.dirs, "supp");
    const words = (JSON.parse(new TextDecoder().decode(got.text)) as { runs: { s: string }[] }).runs.map((r) => r.s).join(" ");
    assert.ok(words.includes(kept), words.slice(0, 120));
    assert.ok(!/MARKS|MARGIN|DO NOT|Total marks|Attempt ALL/.test(words), words.slice(0, 160));
    const svg = new TextDecoder().decode(got.bytes), drawn = [...svg.slice(svg.indexOf("</defs>")).matchAll(/<path\b[^>]*>/g)].map(([tag]) => {
      const [a, b, c, d, e, f] = (/transform="matrix\(([^)]*)\)"/.exec(tag)?.[1] ?? "1,0,0,1,0,0").split(",").map(Number) as [number, number, number, number, number, number];
      const [, x, y] = /\sd="M(-?[\d.]+)[ ,]?(-?[\d.]+)/.exec(tag)!.map(Number) as [number, number, number];
      return [a * x + c * y + e, b * x + d * y + f] as const;
    });
    assert.ok(drawn.length > 5 || id.startsWith("higher"), String(drawn.length));
    assert.deepEqual(drawn.filter(([x, y]) => x < 40 || x > 535 || y < 40), []);
  });
