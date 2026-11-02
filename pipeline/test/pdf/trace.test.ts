import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import v8 from "node:v8";
import vm from "node:vm";
import { loadCourse } from "../../core/course.ts";
import { GlyphFlag, Op, traceDoc } from "../../pdf/trace.ts";

test("a letter the file's ToUnicode names in the other case takes its font's: Higher History 2016's Trebuchet capitals", () => {
  const raw = traceDoc(fs.readFileSync(loadCourse("higher-history").pdf("modern_2016_paper")), { pages: [4] }), p = raw.pages[0]!;
  const text = Array.from(p.glyphs.ucs, (u) => String.fromCodePoint(u)).join("");
  assert.ok(text.includes("[Now go on to SECTION 2"), text);
});

const N5_2023_P = () => fs.readFileSync(loadCourse("n5-physics").pdf("modern_2023_paper"));

test("N5 Physics 2023 P page 4 traces as Python saw it", () => {
  const raw = traceDoc(N5_2023_P(), { pages: [3] });
  const p = raw.pages[0]!;
  const kinds: Record<number, number> = {};
  for (let i = 0; i < p.ops.n; i++) kinds[p.ops.kind[i]!] = (kinds[p.ops.kind[i]!] ?? 0) + 1;
  assert.deepEqual(kinds, { [Op.FILL_PATH]: 9, [Op.STROKE_PATH]: 27, [Op.CLIP_PATH]: 16, [Op.FILL_TEXT]: 53, [Op.POP_CLIP]: 16 });
  assert.equal(p.glyphs.n, 416);                       // (Python's page cache: 416 glyphs, in 53 text ops by paint number)
  assert.equal(p.paths.cmd.length, 207);
  assert.equal(p.windows.length / 4, 17);
  assert.equal(raw.fonts.n, 15);
  assert.equal(raw.kinds.n, 64);
  assert.ok([...raw.fonts.asc].every((a) => a > 0.8 && a < 0.83));
  assert.deepEqual(raw.notes, []);

  let paints = 0, next = 0;
  for (let i = 0; i < p.ops.n; i++) {
    const k = p.ops.kind[i]!, paint = k === Op.FILL_PATH || k === Op.STROKE_PATH || k === Op.FILL_TEXT;
    assert.equal(p.ops.seq[i], paint ? paints++ : -1);   // (paint numbers rise by one, and only on paint ops)
    if (k === Op.FILL_TEXT) {
      assert.equal(p.ops.first[i], next);              // (a text op's glyph rows follow the last one's)
      next += p.ops.count[i]!;
    }
  }
  assert.equal(next, p.glyphs.n);
  for (let g = 0; g < p.glyphs.n; g++) assert.ok(p.glyphs.flags[g]! & GlyphFlag.VISIBLE || p.glyphs.ucs[g] === 32);
});

test("every wrapper is let go of: a forced collection after the trace does not crash MuPDF", () => {
  v8.setFlagsFromString("--expose-gc");
  const gc = vm.runInNewContext("gc") as () => void;
  const first = traceDoc(N5_2023_P(), { pages: [0, 3, 17] });
  gc(); gc();
  const again = traceDoc(N5_2023_P(), { pages: [0, 3, 17] });
  gc();
  assert.deepEqual(again.pages.map((p) => p.ops.n), first.pages.map((p) => p.ops.n));
  assert.deepEqual([...again.kinds.key], [...first.kinds.key]);
});
