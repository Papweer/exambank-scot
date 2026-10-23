import { test } from "node:test";
import assert from "node:assert/strict";
import { placed } from "../../assemble/ir.ts";
import { overlaps, printedLetters, type GlyphAt } from "../../reset/overlaps.ts";
import { layout } from "../../core/site.ts";
import type { Box } from "../../core/geom.ts";
import type { FrameIR, ObjIR, TextIR } from "../../assemble/ir.ts";
import type { Style } from "../../structure/sections.ts";

const style: Style = { size: 11, lf: 1.2, ps: 5.65, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 }, space: 0.3 };

/** a frame with a table whose one cell holds two texts side by side, printed exactly as the model sets them: each
 *  letter a glyph, its box the model's */
function frame(): { f: FrameIR; a: TextIR; b: TextIR; glyph: GlyphAt } {
  const boxes: { c: string; box: Box }[] = [];
  const text = (s: string, x: number): TextIR => ({ t: "text", id: x, printed: { region: 0, page: 0, box: [0, 0, 0, 0] }, x, y: 5, w: 60, h: 14, paras: [{ runs: [{ s, _g: [] }] }] });
  const a = text("Mild steel", 4), b = text("pine", 60);
  const table: ObjIR = { t: "table", id: 9, printed: { region: 0, page: 0, box: [10, 10, 210, 50] }, x: 10, y: 10, w: 200, h: 40, cols: [200], rows: [40],
    cells: [{ r: 0, c: 0, children: [a, b] }], rules: { h: [], v: [] }, stroke: 0.5 };
  for (const t of [a, b]) {
    const run = t.paras[0]!.runs[0]!;
    for (const w of layout.wordsOf(t as never, style as never).flat()) for (const ch of w.chars) {
      run._g!.push(boxes.length);
      boxes.push({ c: ch.c, box: [10 + t.x + ch.x0, 10 + t.y + w.baseline - 0.7 * 11, 10 + t.x + ch.x1, 10 + t.y + w.baseline + 0.2 * 11] });
    }
    run._g!.splice(4, 0, -1);                        // (the space between "Mild" and "steel": put back, no glyph)
    if (t === b) run._g!.splice(4, 1);
  }
  const f: FrameIR = { side: "ms", key: "a", regions: [{ doc: "x_2020_ms", page: 0, rect: [0, 0, 300, 100], at: [0, 0], dy: 0 }], w: 300, h: 60, objects: [table] };
  return { f, a, b, glyph: (_p, k) => boxes[k]! };
}

const run = (f: FrameIR, glyph: GlyphAt, change: (a: TextIR) => void, a: TextIR) => {
  const before = new Map<ObjIR, { x: number; y: number }>(), letters = new Map<TextIR, number[] | null>();
  for (const [o, x, y] of placed(f.objects)) { before.set(o, { x, y }); if (o.t === "text") letters.set(o, printedLetters(o, glyph)); }
  change(a);
  return overlaps(f, before, letters, glyph, () => ({ segs: [], boxes: [] }), style);
};

test("overlaps: a text in a cell grown into the one beside it is found; as printed, nothing is", () => {
  const one = frame();
  assert.deepEqual(run(one.f, one.glyph, () => {}, one.a), []);
  const two = frame(), found = run(two.f, two.glyph, (a) => { a.size = 15; }, two.a);
  assert.equal(found.length, 1);
  assert.deepEqual(new Set([found[0]!.a, found[0]!.b]), new Set([two.a, two.b]));
  assert.deepEqual(found[0]!.what.sort(), ['"pine"', '"steel"']);
});

test("overlaps: a text's letters pair with its glyphs in order, a ligature's two letters with its one glyph", () => {
  const t: TextIR = { t: "text", id: 1, printed: { region: 0, page: 0, box: [0, 0, 0, 0] }, x: 0, y: 0, w: 50, h: 14, paras: [{ runs: [{ s: "fit in", _g: [7, 8, -1, 9, 10] }] }] };
  const glyph: GlyphAt = (_p, k) => ({ c: k === 7 ? "fi" : "x", box: [0, 0, 0, 0] });
  assert.deepEqual(printedLetters(t, glyph), [7, 7, 8, 9, 10]);
  t.paras[0]!.runs[0]!._g = [7, 8, 9];
  assert.equal(printedLetters(t, glyph), null);
});
