import { test } from "node:test";
import assert from "node:assert/strict";
import { metrics } from "../../core/site.ts";
import type { FontInfo } from "../../pdf/page.ts";
import { runs, type RunCtx } from "../../structure/runs.ts";
import { page, width, type Spec } from "../text/glyphs.ts";

const font: FontInfo = { name: "Trebuchet2010", family: "house", role: "text", encoding: null, bold: false, italic: false, mono: false, asc: 0.8 };
const ctx: RunCtx = { size: 11, space: 0.3, sup: 0.67, sub: 0.67, rules: [], spaces: null, wide: null, house: true, code: [], codeSize: {}, fonts: [font], hasChar: () => true };
const m = metrics("Regular"), kern = (p: string) => (m.kern[p] ?? 0) / m.upem;

/** a word set from x at 11 pt, each pair kerned by kerned(pair) em and tracked by track em */
function set(text: string, x: number, kerned: (p: string) => number, track = 0, o: Partial<Spec> = {}): Spec[] {
  const out: Spec[] = [];
  [...text].forEach((c, i) => {
    if (i) x += kerned(text[i - 1]! + c) * 11 + track * 11;
    out.push({ c, x, y: 100, sz: 11, w: width(c, 11), ...o });
    x += width(c, 11);
  });
  return out;
}
const runsOf = (specs: Spec[]) => {
  const pg = page(specs), ln = pg.lines();
  return runs(pg, ln, Array.from(ln.order.subarray(ln.start[0]!, ln.start[1]!)), ctx);
};

test("runs: a run printed with kerning off is kern 0 when its pairs' kerning comes to 0.06 em (Wo and ve)", () => {
  assert.ok(kern("Wo") <= -0.035 && kern("ve") <= -0.015, `${kern("Wo")} ${kern("ve")}`);
  assert.equal(runsOf(set("Wove", 100, () => 0))[0]!.kern, 0);
  assert.equal(runsOf(set("Wove", 100, kern))[0]!.kern, undefined);       // (kerned as sqa-font kerns it)
  assert.equal(runsOf(set("Wo", 100, () => 0))[0]!.kern, undefined);      // (one pair of 0.04 em: too little to tell)
});

test("runs: a turned line's tracking is measured along it", () => {
  const up = set("PICTORIAL", 100, kern, -0.01).map((s) => ({ ...s, dir: 1, x: 300, y: 400 - (s.x - 100) }));
  assert.equal(runsOf(up)[0]!.ls, -0.01);
});
