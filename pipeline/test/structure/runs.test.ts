import { test } from "node:test";
import assert from "node:assert/strict";
import { metrics } from "../../core/site.ts";
import type { FontInfo } from "../../pdf/page.ts";
import { asPrinted, runs, type RunCtx } from "../../structure/runs.ts";
import { page, width, type Spec } from "../text/glyphs.ts";

const font: FontInfo = { name: "Trebuchet2010", family: "house", role: "text", encoding: null, bold: false, italic: false, mono: false, asc: 0.8 };
const times: FontInfo = { ...font, name: "TimesNewRomanPSMT", family: "serif" };
const ctx: RunCtx = { size: 11, space: 0.28, sup: 0.67, sub: 0.67, rules: [], spaces: { "\u2006": 1 / 6, "\u2009": 1 / 8, "\u200a": 1 / 24 }, wide: null, house: true,
  code: [], codeSize: {}, fonts: [font, times], hasChar: () => true };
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
const runsOf = (specs: Spec[], then?: (pg: ReturnType<typeof page>, out: ReturnType<typeof runs>) => void) => {
  const pg = page(specs), ln = pg.lines(), out = runs(pg, ln, Array.from(ln.order.subarray(ln.start[0]!, ln.start[1]!)), ctx);
  then?.(pg, out);
  return out;
};
/** words set one after another from x, each gap em (no space glyph) before the next */
const apart = (words: string[], gaps: number[], x = 100, o: Partial<Spec> = {}): Spec[] =>
  words.flatMap((w, i) => { const out = set(w, x, kern, 0, o); x = out[out.length - 1]!.x + width(w[w.length - 1]!, 11) + (gaps[i] ?? 0) * 11; return out; });
const text = (rs: ReturnType<typeof runs>) => rs.map((r) => r.s ?? "").join("");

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

test("runs: a line's spaces as wide as a breadcrumb's, all of them wide, are set as printed where the paragraph is not justified", () => {
  const specs = apart([">", "website", ">", "vulpes"], [0.45, 0.6, 0.45]);
  assert.equal(text(runsOf(specs)), "> website > vulpes");               // (all wide: a justified line's, as far as runs know)
  const out = runsOf(specs, (pg, rs) => asPrinted(pg, rs, ctx));
  assert.ok([...text(out)].length > 18 && text(out).replace(/\s+/g, " ") === "> website > vulpes", JSON.stringify(text(out)));
});

test("runs: a space beside a sign at another size is the text's (AH CS 2026 Q1's 12 pt Times arrow, its 11 pt spaces)", () => {
  const arrow: Spec = { c: "→", x: 0, y: 100, sz: 12, w: 12, font: 1 };
  const specs = [...set("2", 100, kern)], end = specs[0]!.x + width("2", 11);
  specs.push({ c: " ", x: end, y: 100, sz: 11, w: width(" ", 11) }, { ...arrow, x: end + width(" ", 11) },
    { c: " ", x: end + width(" ", 11) + 12, y: 100, sz: 11, w: width(" ", 11) }, ...set("swap", end + 2 * width(" ", 11) + 12, kern));
  const out = runsOf(specs), after = out.find((r, i) => i > 0 && out[i - 1]!.font === "serif");
  assert.deepEqual([after?.s?.[0], after?.size], [" ", undefined]);
});


test("runs: a sign printed narrower than sqa-font draws it keeps its advance (the papers' × in Trebuchet 2010, Symbol's in sqa-font)", () => {
  const specs = set("2×3", 100, kern), narrow = 0.025 * 11;
  specs[1]!.w = width("×", 11) - narrow; specs[2]!.x -= narrow;
  const out = runsOf(specs);
  assert.deepEqual(out.map((r) => [r.s, r.ls]), [["2", undefined], ["×", -0.025], ["3", undefined]]);
  assert.equal(out.some((r) => "_adv" in r && r.s !== "×"), false);
});
