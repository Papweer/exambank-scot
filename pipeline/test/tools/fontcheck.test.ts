import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../core/root.ts";
import { facePattern, fontNames, ttfNames } from "../../tools/fontcheck.ts";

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
