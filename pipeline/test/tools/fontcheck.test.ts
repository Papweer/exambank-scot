import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../core/root.ts";
import { facePattern, fontNames, svgFonts, ttfNames } from "../../tools/fontcheck.ts";

const faces = facePattern();

test("a papers' font is found where a font is declared, never in LaTeX, code or the words of a sentence", () => {
  assert.deepEqual(fontNames(".a { font: bold 12px Arial, sans-serif; }", "css", faces), ["bold 12px Arial, sans-serif"]);
  assert.deepEqual(fontNames('<text font-family="Times New Roman">x</text>', "svg", faces), ["Times New Roman"]);
  assert.deepEqual(fontNames('const s = `"${f}", "Segoe UI", Consolas, monospace`;', "js", faces).length, 1);   // (a script's font stack)
  assert.deepEqual(fontNames('tex = "a\\\\times b"; for (const k of Symbol.iterator) say("three times as much");', "js", faces), []);
  assert.deepEqual(fontNames('.b { font-family: "sqa-font", system-ui, sans-serif; }', "css", faces), []);
});

test("the site's own fonts name none of the papers' in their name records", () => {
  const names = ttfNames(fs.readFileSync(path.join(ROOT, "site", "fonts", "sqa-font-Regular.ttf")));
  assert.ok(names.some((n) => /sqa-font/i.test(n)), names.join(" | "));
  assert.ok(!names.some((n) => faces.test(n)));
});

test("an SVG holds no text element, font face, font file or face name, a picture's data aside; a sheet's, no MuPDF glyph id", () => {
  assert.deepEqual(svgFonts('<svg><path id="g1_83" d="M0 0"/><use xlink:href="#g1_83"/></svg>', faces, true), []);
  assert.deepEqual(svgFonts('<svg><text x="0">a</text></svg>', faces, false), ["a <text> element"]);
  assert.deepEqual(svgFonts('<svg><style>@font-face { src: url(a.woff2) }</style></svg>', faces, false), ["a font face", "a font file"]);
  assert.deepEqual(svgFonts('<svg><desc>Arial</desc></svg>', faces, false), ['the name "Arial"']);
  assert.deepEqual(svgFonts('<svg><image xlink:href="data:image/png;base64,QXJpYWwK+Arial+"/></svg>', faces, false), []);
  assert.deepEqual(svgFonts('<svg><path id="font_1_83" d="M0 0"/></svg>', faces, true), ["MuPDF's glyph ids (font_…)"]);
  assert.deepEqual(svgFonts('<svg><path id="font_1_83" d="M0 0"/></svg>', faces, false), []);   // (a figure's: no name in it)
});
