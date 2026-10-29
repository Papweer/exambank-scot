import { test } from "node:test";
import assert from "node:assert/strict";
import { layout } from "../../core/site.ts";
import type { Box } from "../../core/geom.ts";
import type { TextIR } from "../../assemble/ir.ts";
import type { GlyphAt } from "../../reset/overlaps.ts";
import { atStrokes } from "../../reset/strokes.ts";
import type { Style } from "../../structure/sections.ts";

const style: Style = { size: 10, lf: 1.2, ps: 5.65, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 }, space: 0.3 };
const WIDE = 1.3;                                     // (printed this much wider than the house face, as Imprint MT's atoms are)

/** a one-line label printed at x 100 on baseline 100, each letter WIDE times its house width: the label, its glyphs and
 *  each letter's printed box */
function label(s: string): { t: TextIR; glyph: GlyphAt; boxes: Box[] } {
  const t: TextIR = { t: "text", id: 1, printed: { region: 0, page: 0, box: [0, 0, 0, 0] }, x: 20, y: 5, w: 60, h: 12, paras: [{ runs: [{ s, _g: [] }] }],
    src: { x: 100, y: 92, lines: [{ x0: 100, x1: 160, top: 92, bottom: 102, base: 100, right: null }] } };
  const boxes: Box[] = [];
  for (const ch of layout.wordsOf(t as never, style as never).flat().flatMap((w) => w.chars)) {
    t.paras[0]!.runs[0]!._g!.push(boxes.length);
    boxes.push([100 + WIDE * ch.x0, 93, 100 + WIDE * ch.x1, 102]);
  }
  return { t, glyph: (_p, k) => ({ c: s[k]!, box: boxes[k]! }), boxes };
}
const letters = (t: TextIR) => t.paras[0]!.runs[0]!._g!;
const now = (t: TextIR) => layout.wordsOf(t as never, style as never).flat().flatMap((w) => w.chars);
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test("atStrokes: an atom keeps the edge a bond meets it at, its middle where bonds meet it on both sides or from above", () => {
  const { t, glyph, boxes } = label("H"), [b] = boxes, [c] = now(t), mid = (b![1] + b![3]) / 2;
  const move = (ends: number[][]) => atStrokes(t, letters(t), glyph, ends, style);
  near(move([[b![0] - 1.1, mid, -1, 0]]), 0);                                   // (from the left: its left edge, as printed)
  near(move([[b![2] + 1.1, mid, 1, 0]]), b![2] - 100 - c!.x1);                  // (from the right: its right edge)
  near(move([[b![0] - 1.1, mid, -1, 0], [b![2] + 1.1, mid, 1, 0]]), (b![2] - 100 - c!.x1) / 2);   // (both: its middle)
  near(move([[(b![0] + b![2]) / 2, b![1] - 0.5, 0, -1]]), (b![2] - b![0]) / 2 - (c!.x1 - c!.x0) / 2);   // (from above, at its middle)
  near(move([[b![2] + 5, mid, 1, 0]]), 0);                                      // (a stroke ending further off: none)
  near(move([[b![2] + 1.1, b![1] - 0.5, -1, 0]]), 0);                           // (one running back over it: an arrow over a label)
});

test("atStrokes: a bond meeting a carbon inside a formula keeps that carbon over it; letters not paired, no move", () => {
  const { t, glyph, boxes } = label("CH3CHCH3"), k = 3, b = boxes[k]!, c = now(t)[k]!, bond = [(b[0] + b[2]) / 2, b[1] - 0.4, 0, -1];
  near(atStrokes(t, letters(t), glyph, [bond], style), (b[0] + b[2]) / 2 - 100 - (c.x0 + c.x1) / 2);
  assert.equal(atStrokes(t, letters(t).slice(1), glyph, [bond], style), 0);
});
