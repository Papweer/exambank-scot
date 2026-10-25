import { test } from "node:test";
import assert from "node:assert/strict";
import { GlyphSheet } from "../../tools/glyphsheet.ts";

const formula = (d1: string, d2: string) => `<svg style="vertical-align: -0.2ex;" width="2ex" role="img" focusable="false"><g data-mml-node="math" data-latex="x^2">` +
  `<path data-c="1D465" d="${d1}"></path><g transform="translate(5,0)"><path data-c="32" d="${d2}" transform="scale(0.7)"></path></g></g></svg>`;

test("a formula's glyphs drawn from the sheet by content: equal outlines one id, transforms kept, MathJax's attributes gone", () => {
  const sheet = new GlyphSheet();
  const a = sheet.use(formula("M1 2L3 4Z", "M5 6Z")), b = sheet.use(formula("M5 6Z", "M1 2L3 4Z"));
  assert.equal(sheet.size, 2);
  const ids = [...a.matchAll(/href="#(g[0-9a-f]{12})"/g)].map((m) => m[1]);
  assert.equal(ids.length, 2);
  assert.match(a, /<use href="#g[0-9a-f]{12}" transform="scale\(0.7\)"\/>/);
  assert.ok(!/data-|role=|focusable=|<path/.test(a), a);
  assert.deepEqual([...b.matchAll(/href="#(g[0-9a-f]{12})"/g)].map((m) => m[1]), [ids[1], ids[0]]);   // (the same outlines, the same ids)
  const text = sheet.text();
  for (const id of ids) assert.ok(text.includes(`<path id="${id}" d="`), String(id));
  const again = new GlyphSheet();
  again.use(formula("M5 6Z", "M1 2L3 4Z"));
  assert.equal(again.text(), text);                   // (whatever the order the formulas came in)
});
