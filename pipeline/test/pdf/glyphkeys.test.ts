import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { loadCourse } from "../../core/course.ts";
import { forget, release } from "../../pdf/mupdf.ts";
import { glyphKinds, inkBox } from "../../pdf/glyphkeys.ts";
import { rawDoc } from "../../pdf/raw.ts";

test("the tight box of path data solves curve extremes", () => {
  assert.deepEqual(inkBox("M0 0C0 1 1 1 1 0Z"), [0, 0, 1, 0.75]);   // (control points reach 1; the curve 0.75)
  assert.deepEqual(inkBox("M.5-.25H1V.5L.25 .5Z"), [0.25, -0.25, 1, 0.5]);
  assert.equal(inkBox(""), null);
  assert.equal(inkBox("M1 1"), null);                               // (a move draws nothing)
});

test("glyphs of N5 Physics 2023 P: one key across subsets, no ink for a space, ink below the line for g", () => {
  const doc = mupdf.Document.openDocument(fs.readFileSync(loadCourse("n5-physics").pdf("modern_2023_paper")), "application/pdf");
  const fonts = new Map<number, mupdf.Font>(), glyphs: { font: mupdf.Font; gid: number; ucs: number }[] = [], seen = new Set<string>();
  for (const p of [0, 17]) {                                        // (the cover and the back page: other subsets)
    const page = doc.loadPage(p);
    const dev = new mupdf.Device({
      fillText(t, _m, cs) {
        t.walk({ showGlyph(font, _trm, gid, ucs) {
          let f = fonts.get(font.pointer);
          if (!f) fonts.set(font.pointer, f = new mupdf.Font(font.pointer));
          if (gid >= 0 && !seen.has(`${font.pointer}:${gid}`)) { seen.add(`${font.pointer}:${gid}`); glyphs.push({ font: f, gid, ucs }); }
        } });
        release(t, cs);
      },
      fillPath(pa, _eo, _m, cs) { release(pa, cs); }, strokePath(pa, st, _m, cs) { release(pa, st, cs); },
      clipPath(pa) { release(pa); }, fillImage(i) { release(i); }, clipImageMask(i) { release(i); },
      fillShade(s) { forget(s); }, beginGroup(_r, cs) { release(cs); },
    });
    page.run(dev, mupdf.Matrix.identity);
    dev.close();
    release(dev, page);
  }
  const k = glyphKinds(glyphs);
  const of = (ucs: number, face: string) => glyphs.flatMap((g, i) => (g.ucs === ucs && g.font.getName().endsWith(`+${face}`) ? [i] : []));
  const a = of(97, "Trebuchet2010");
  assert.ok(new Set(a.map((i) => glyphs[i]!.font.pointer)).size >= 2, "two subsets print a");
  assert.equal(new Set(a.map((i) => k.key[i])).size, 1);
  const space = of(32, "Trebuchet2010")[0]!;
  assert.ok(Number.isNaN(k.ink[4 * space]!) && k.adv[space]! > 0);
  const g = of(103, "Trebuchet2010")[0]!;
  assert.ok(k.ink[4 * g + 1]! < -0.1 && k.ink[4 * g + 3]! > 0.4);  // (em, y up: the descender below the baseline)
  for (const f of fonts.values()) release(f);
  release(doc);
});

test("a Type 3 glyph is a drawing, no outline: no ink, and the document traces (old Higher Mathematics 2010 MS)", () => {
  const raw = rawDoc(loadCourse("higher-mathematics"), "old_higher_2010_ms");
  assert.ok(raw.kinds.n > 100);
  assert.ok(raw.kinds.outline.some((d: string) => d === ""));
});
