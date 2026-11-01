import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide } from "../../structure/region.ts";
import { styleOf } from "../../structure/style.ts";
import { buildFrame } from "../../assemble/frame.ts";
import { framePlanes, planeSelections } from "../../render/layers.ts";

test("planes: a scheme row's text plane holds its texts and slots, its lines plane its table, in the frame's coordinates", () => {
  const course = loadCourse("n5-design-and-manufacture"), ctx = new QuestionContext(course, "modern_2024_p1_q2", workerEnv()), s = claimSide(ctx, "ms");
  const k = s.pieces.findIndex((p) => p.key === "q"), f = buildFrame(ctx, s, k, styleOf(ctx.measures(s.doc)));
  const owned = (rno: number) => {
    const page = f.regions[rno]!.page, glyphs: number[] = [], drawings: number[] = [];
    for (const o of s.objects) if (o.piece === k && s.regionOf.get(o.id) === rno) { if (o.kind === "text") glyphs.push(...o.glyphs); if (o.kind === "table" || o.kind === "frame") drawings.push(...o.items); if (o.kind === "shape") drawings.push(o.drawing); }
    for (const sl of s.slots) if (sl.page === page && (s.members.get(page)?.glyph[sl.glyphs[0]!] ?? -1) === k) glyphs.push(...sl.glyphs);
    return { glyphs, drawings, pictures: [] };
  };
  const sels = f.regions.map((r, rno) => planeSelections(ctx.doc(s.doc).raw.pages[r.page]!, ctx.page(s.doc, r.page), owned(rno)));
  const { text, lines } = framePlanes(ctx.pdf(s.doc), f, sels, { text: true, lines: true });
  const ink = (p: { data: Uint8Array }) => p.data.reduce((n, v) => n + (v < 140 ? 1 : 0), 0);
  assert.equal(text!.w, Math.ceil(f.w * 3));
  assert.ok(ink(text!) > 150000 && ink(lines!) > 5000, `${ink(text!)} ${ink(lines!)}`);   // (py-final's text crop: 167,882 ink pixels, all within a pixel)
  const column = Math.round(0.24 * 3);                  // (the table's left rule at x 0.24 pt: drawn down the lines plane)
  let dark = 0;
  for (let y = 0; y < lines!.h; y++) if (lines!.data[y * lines!.w + column]! < 220 || lines!.data[y * lines!.w + column + 1]! < 220) dark++;   // (INK for lines: 220)
  assert.ok(dark > 0.9 * lines!.h, `${dark} of ${lines!.h}`);
});
