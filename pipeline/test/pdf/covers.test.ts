import fs from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { covers } from "../../pdf/covers.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

test("a turned photograph covers its own outline, not its box's empty corner (old AH Physics 2012 P Q3)", () => {
  const c = loadCourse("ah-physics"), cv = covers(loadDoc(c, "old_ah_2012_paper", buildNames(c)), 6);
  const at = (x: number, y: number) => [x, y, x, y];
  assert.equal(cv.holds(at(230, 134), 22), false);     // ("ass of 66·0 kg", printed in the corner)
  assert.equal(cv.holds(at(272.8, 134.2), 24), true);  // (its full stop, under the photograph's edge: not printed)
  assert.equal(cv.holds(at(300, 250), 22), true);
  assert.equal(cv.holds(at(300, 250), 70), false);     // (painted after it)
});

test("a white paint-out covers its own box, not a rule it only meets (Higher CS 2024 MS Q5)", () => {
  const c = loadCourse("higher-computing-science"), cv = covers(loadDoc(c, "modern_2024_ms", buildNames(c)), 3);
  assert.equal(cv.holds([325.27, 204.02, 365.23, 204.5], 173), false);   // (the row's rule, the cell's shading under it)
  assert.equal(cv.holds([345, 206, 345, 206], 173), true);
});

test("a cover holds a box only whole, and only opaque: not one in a ring's hole, between a frame's rectangles drawn opposite ways, a glyph a band crosses, or under a picture drawn through a soft mask", async () => {
  const { Furn } = await import("../../measures/furn.ts"), { docMeasures } = await import("../../measures/document.ts");
  const reason = (cid: string, src: string, p: number) => { const c = loadCourse(cid), names = buildNames(c), doc = loadDoc(c, src, names); return { doc, fu: docMeasures(doc, names).furniture[p]! }; };
  const gc = reason("n5-graphic-communication", "modern_2014_paper", 2), byOp = (doc: ReturnType<typeof loadDoc>, p: number, op: number) => [...Array(doc.page(p).drawings.n).keys()].find((d) => doc.page(p).drawings.op[d] === op || doc.page(p).drawings.op2[d] === op)!;
  assert.notEqual(gc.fu.drawing[byOp(gc.doc, 2, 24)], Furn.HIDDEN);   // (a coloured panel under its frame, a filled ring)
  const hp = reason("higher-physics", "old_higher_2015_paper", 20);
  assert.notEqual(hp.fu.drawing[byOp(hp.doc, 20, 11)], Furn.HIDDEN);  // (a plate inside a tube drawn as two rectangles)
  const am = reason("ah-mathematics", "old_ah_2015_ms", 15), g = am.doc.page(15).glyphs;
  const two = [...Array(g.n).keys()].find((k) => g.c[k] === "2" && Math.abs(g.box[4 * k]! - 218.5) < 1 && Math.abs(g.y[k]! - 129.6) < 1)!;
  assert.notEqual(am.fu.glyph[two], Furn.HIDDEN);                     // (a digit a grey band crosses: still read)
  const ap = reason("ah-physics", "modern_2019_paper", 5);
  assert.notEqual(ap.fu.drawing[byOp(ap.doc, 5, 81)], Furn.HIDDEN);   // (a beam the photograph over it, masked, lets show)
});

test("a white ground covers only within its clip: a pie's slices beside the hatched one (N5 Modern Studies 2014)", { skip: !fs.existsSync(loadCourse("n5-modern-studies").pdf("modern_2014_paper")) }, () => {
  const c = loadCourse("n5-modern-studies"), doc = loadDoc(c, "modern_2014_paper", buildNames(c));
  assert.equal(covers(doc, 15).holds([340, 615, 345, 620], 363), false);   // (the grey slice, painted before the hatch's ground)
});

test("a filled shape covers only within its clip (Higher Human Biology 2023 Q8's heart, its veins over a clipped shading)", () => {
  const c = loadCourse("higher-human-biology"), doc = loadDoc(c, "modern_2023_paper", buildNames(c)), ds = doc.page(26).drawings, cv = covers(doc, 26);
  const heart = Array.from({ length: ds.n }, (_, d) => d).filter((d) => ds.box[4 * d]! > 150 && ds.box[4 * d + 2]! < 300 && ds.box[4 * d + 1]! > 120 && ds.box[4 * d + 3]! < 310);
  assert.ok(heart.filter((d) => !cv.holds(ds.box.subarray(4 * d, 4 * d + 4), ds.seq[d]!)).length > 700);
});

test("a drawing shows where its outline meets its window or, filled, its inside holds the window's middle: a lens's layers drawn whole and clipped to their figure (old AH Physics 2007 P Q10)", () => {
  const c = loadCourse("ah-physics"), ds = loadDoc(c, "old_ah_2007_paper", buildNames(c)).page(15).drawings;
  const ops = new Set(Array.from(ds.op));
  assert.ok(ops.has(13) && ops.has(15));            // (the two grey layers, every end of theirs outside the figure's clip)
});
