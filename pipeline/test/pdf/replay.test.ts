import { test } from "node:test";
import assert from "node:assert/strict";
import * as mupdf from "mupdf";
import { loadCourse } from "../../core/course.ts";
import { release } from "../../pdf/mupdf.ts";
import { rawDoc } from "../../pdf/raw.ts";
import { ALL, openDoc, replay } from "../../pdf/replay.ts";
import { Op } from "../../pdf/trace.ts";

const SCALE = 1.5;

/** the page drawn by MuPDF, and by a replay of the selection, as grey pixels */
function rasters(source: string, p: number, sel: (n: number) => Parameters<typeof replay>[2]) {
  const course = loadCourse("n5-physics"), raw = rawDoc(course, source), doc = openDoc(course.pdf(source), raw);
  try {
    const page = doc.page(p), m = mupdf.Matrix.scale(SCALE, SCALE);
    const whole = page.toPixmap(m, mupdf.ColorSpace.DeviceGray, false);
    const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, whole.getBounds() as mupdf.Rect, false);
    pix.clear(255);
    const dev = new mupdf.DrawDevice(m, pix);
    replay(doc, p, sel(raw.pages[p]!.ops.n), dev);
    dev.close();
    const out = { page: new Uint8Array(whole.getPixels()), replay: new Uint8Array(pix.getPixels()), raw: raw.pages[p]! };
    release(dev, pix, whole);
    return out;
  } finally {
    doc.close();
  }
}

test("a page replayed whole draws exactly what MuPDF draws; replaying nothing, nothing", () => {
  const { page, replay: again, raw } = rasters("modern_2023_paper", 6, () => ALL(rawDoc(loadCourse("n5-physics"), "modern_2023_paper").pages[6]!));
  let differ = 0;
  for (let i = 0; i < page.length; i++) if (page[i] !== again[i]) differ++;
  assert.equal(differ, 0);
  assert.ok(raw.ops.n > 100);
  const none = rasters("modern_2023_paper", 6, (n) => ({ ops: new Uint8Array(n) }));
  assert.ok(none.replay.every((v) => v === 255));
});

test("a partial text op draws only its chosen glyphs", () => {
  const raw = rawDoc(loadCourse("n5-physics"), "modern_2023_paper").pages[6]!;
  const op = [...raw.ops.kind].findIndex((k, i) => k === Op.FILL_TEXT && raw.ops.count[i]! > 5);
  const one = (keep: boolean) => (n: number) => {
    const ops = new Uint8Array(n), glyphs = new Uint8Array(raw.glyphs.n);
    ops[op] = 2;
    if (keep) glyphs[raw.ops.first[op]!] = 1;
    return { ops, glyphs };
  };
  const first = rasters("modern_2023_paper", 6, one(true)), nothing = rasters("modern_2023_paper", 6, one(false));
  const ink = (a: Uint8Array) => a.reduce((n, v) => n + (v < 128 ? 1 : 0), 0);
  assert.ok(ink(first.replay) > 0 && ink(nothing.replay) === 0);
});
