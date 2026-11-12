import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { metrics } from "../../core/site.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc, type FontInfo } from "../../pdf/page.ts";
import { asPrinted, docKern, kerning, lifted, ownBase, paraKern, runs, track, type RunCtx } from "../../structure/runs.ts";
import { page, width, type Spec } from "../text/glyphs.ts";

const font: FontInfo = { name: "Trebuchet2010", family: "house", role: "text", encoding: null, bold: false, italic: false, mono: false, asc: 0.8 };
const times: FontInfo = { ...font, name: "TimesNewRomanPSMT", family: "serif" };
const ctx: RunCtx = { size: 11, space: 0.28, sup: 0.67, sub: 0.67, rules: [], spaces: { "\u2006": 1 / 6, "\u2009": 1 / 8, "\u200a": 1 / 24 }, wide: null, house: true, docKern: null,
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

test("runs: a glyph printed scaled takes the size of the text around it, its other axis its scale (InDesign's)", () => {
  const specs = set("a-b", 100, kern);                // (a hyphen 16.5 pt wide and 11 tall, in 11 pt text: sx 1.5)
  specs[1] = { ...specs[1]!, sz: 16.5, sy: 11 / 16.5, w: width("-", 16.5) };
  specs[2]!.x = specs[1]!.x + width("-", 16.5);
  const out = runsOf(specs), hy = out.find((r) => r.s === "-");
  assert.deepEqual([hy?.size, hy?.sx, hy?.sy], [undefined, 1.5, undefined]);
});

test("runs: a turned line's tracking is measured along it", () => {
  const up = set("PICTORIAL", 100, kern, -0.01).map((s) => ({ ...s, dir: 1, x: 300, y: 400 - (s.x - 100) }));
  assert.equal(runsOf(up)[0]!.track, -10);
});

test("runs: a line's spaces as wide as a breadcrumb's, all of them wide, are set as printed where the paragraph is not justified", () => {
  const specs = apart([">", "website", ">", "vulpes"], [0.45, 0.6, 0.45]);
  assert.equal(text(runsOf(specs)), "> website > vulpes");               // (all wide: a justified line's, as far as runs know)
  const out = runsOf(specs, (pg, rs) => asPrinted(pg, rs, ctx));
  assert.ok([...text(out)].length > 18 && text(out).replace(/\s+/g, " ") === "> website > vulpes", JSON.stringify(text(out)));
});

test("runs: a space before a run set in another face is measured to that run, not across it (Higher CS 2015 Q1's \"number −120\")", () => {
  const specs = set("number", 100, kern), x = specs[specs.length - 1]!.x + width("r", 11);
  specs.push({ c: " ", x, y: 100, sz: 11, w: width(" ", 11) }, { c: "−", x: x + width(" ", 11), y: 100, sz: 11, w: 6, font: 1 },
    ...set("120", x + width(" ", 11) + 6, kern));
  const out = runsOf(specs, (pg, rs) => asPrinted(pg, rs, ctx));
  assert.deepEqual(out.map((r) => r.s), ["number ", "−", "120"]);
});

test("runs: a superscript's own word space is measured at its size (Higher Physics 2025 Q10's \"10⁻¹⁹ J\")", () => {
  const base = set("10", 100, kern), x = base[1]!.x + width("0", 11), sup = set("19", x, kern, 0, { y: 96, sz: 7.33 }).map((g) => ({ ...g, w: width(g.c, 7.33) }));
  const end = sup[1]!.x + width("9", 7.33), space = width(" ", 7.33);
  const out = runsOf([...base, ...sup, { c: " ", x: end, y: 96, sz: 7.33, w: space }, ...set("J", end + space, kern)], (pg, rs) => asPrinted(pg, rs, ctx));
  assert.deepEqual(out.map((r) => [r.s, r.sup]), [["10", undefined], ["19 ", 1], ["J", undefined]]);
});

test("runs: a space beside a sign at another size is the text's (AH CS 2026 Q1's 12 pt Times arrow, its 11 pt spaces)", () => {
  const arrow: Spec = { c: "→", x: 0, y: 100, sz: 12, w: 12, font: 1 };
  const specs = [...set("2", 100, kern)], end = specs[0]!.x + width("2", 11);
  specs.push({ c: " ", x: end, y: 100, sz: 11, w: width(" ", 11) }, { ...arrow, x: end + width(" ", 11) },
    { c: " ", x: end + width(" ", 11) + 12, y: 100, sz: 11, w: width(" ", 11) }, ...set("swap", end + 2 * width(" ", 11) + 12, kern));
  const out = runsOf(specs), after = out.find((_, i) => i > 0 && out[i - 1]!.font === "serif");
  assert.deepEqual([after?.s?.[0], after?.size], [" ", undefined]);
});


test("runs: a Word equation's signs spaced an eighth of an em get that space back; its decimal point's room is tracking, the number whole (N5 Mathematics 2016 scheme Q1)", () => {
  const out = runsOf(apart(["35", "+", "0", "·", "08"], [0.12, 0.12, 0.12, 0.12]));
  assert.equal(text(out), "35 + 0·08");
  assert.deepEqual(out.filter((r) => r.track).map((r) => [r.s, r.track]), [["0·", 120]]);   // (its two gaps alike: one run, CSS spacing after each)
  assert.equal(text(runsOf(apart(["a", "+", "b"], [0.04, 0.04]))), "a+b");   // (a tracked line's gaps: no space)
});

test("runs: × printed in Trebuchet 2010 is its variant, the character and U+FE00 (Symbol's × is the plain one)", () => {
  const specs = set("2×3", 100, kern), narrow = 0.025 * 11;
  specs[1]!.w = width("×", 11) - narrow; specs[2]!.x -= narrow;
  const out = runsOf(specs);
  assert.deepEqual(out.map((r) => [r.s, r.track, r._g?.length]), [["2×\ufe003", undefined, 4]]);
});

test("runs: ✓ and ✗ carry their face's design: Wingdings' plain, Wingdings 2's U+FE00, Zapf Dingbats' U+FE01", () => {
  for (const [family, want] of [["wingdings", "✓"], ["wingdings2", "✓\ufe00"], ["zapf-dingbats", "✓\ufe01"]] as const) {
    const face: RunCtx = { ...ctx, fonts: [font, { ...font, family, role: "dingbat" }] };
    const specs = set("a✓", 100, kern); specs[1]!.font = 1;
    const pg = page(specs), ln = pg.lines(), out = runs(pg, ln, Array.from(ln.order.subarray(ln.start[0]!, ln.start[1]!)), face);
    assert.equal(out.map((r) => r.s).join(""), `a${want}`, family);
  }
});

test("kerning: a paragraph printed unkerned is kern 0; one kerned is not; one mixed is flagged (kept kerned)", () => {
  const para = (specs: Spec[]) => { let k; runsOf(specs, (pg, rs) => { track([rs]); k = kerning(pg, [rs], ctx.fonts); }); return k!; };   // (as
                                                      // sections.ts: its tracking first without the pairs it reads)
  assert.ok(kern("Wo") <= -0.035 && kern("ve") <= -0.015 && kern("To") <= -0.025, `${kern("Wo")} ${kern("ve")} ${kern("To")}`);
  const plain = para(set("Wove To", 100, () => 0)), kerned = para(set("Wove To", 100, kern));
  assert.deepEqual([paraKern(plain), plain.nKerned], ["unkerned", 0]);
  assert.deepEqual([paraKern(kerned), kerned.nPlain], ["kerned", 0]);
  const mixed = para(set("Wove To", 100, (p) => (p === "To" ? kern(p) : 0)));   // (Wo and ve plain, To kerned)
  assert.equal(paraKern(mixed), "mixed");
  assert.equal(paraKern(para(set("Wo", 100, () => 0))), "kerned");   // (one pair of 0.04 em printed plain: too little to tell)
});

test("kerning: a re-set document is decided once, by the share of its strong pairs printed kerned", () => {
  assert.equal(docKern({ plain: 72, kerned: 1 }), "unkerned");    // (Word: Higher CS 2015's scheme)
  assert.equal(docKern({ plain: 36, kerned: 10 }), "unkerned");   // (Word: AH CS 2024's, the least clear)
  assert.equal(docKern({ plain: 22, kerned: 68 }), "kerned");     // (InDesign in Trebuchet MS: N5 GC 2014's paper)
  assert.equal(docKern({ plain: 10, kerned: 10 }), "mixed");
  assert.equal(docKern({ plain: 2, kerned: 2 }), "unkerned");     // (too few to tell: Word's, N5 GC 2026's short scheme)
});


test("runs: an old scheme's Times text is set in sqa-serif, its fixed spaces too (a sixth space)", () => {
  const serifCtx: RunCtx = { ...ctx, house: false, serifBody: true };
  const specs = set("a", 100, kern, 0, { font: 1 }), x = specs[0]!.x + width("a", 11);
  specs.push({ c: " ", x, y: 100, sz: 11, w: 0.25 * 11, font: 1 }, ...set("b", x + 0.25 * 11 + 11 / 6, kern, 0, { font: 1 }));   // (Times' word space, 0.25 em, and a sixth)
  const pg = page(specs), ln = pg.lines(), out = runs(pg, ln, Array.from(ln.order.subarray(ln.start[0]!, ln.start[1]!)), serifCtx);
  assert.deepEqual(out.map((r) => [r.s, r.font]), [["a \u2006b", "serif"]]);   // (sqa-serif has InDesign's fixed spaces: docs/fonts.md)
});

test("runs: a Times sign printed in the heavier design (its ink set lower) is sqa-serif's variant", () => {
  const serifCtx: RunCtx = { ...ctx, house: false, serifBody: true };
  for (const [bottom, want] of [[0.12, "=\ufe00"], [0.23, "="]] as const) {
    const specs = set("a=b", 100, kern, 0, { font: 1 }), pg = page(specs), eq = specs.findIndex((g) => g.c === "=");
    pg.glyphs.ink.set([specs[eq]!.x, 100 - 0.4 * 11, specs[eq]!.x + 6, 100 - bottom * 11], 4 * eq);
    const ln = pg.lines(), out = runs(pg, ln, Array.from(ln.order.subarray(ln.start[0]!, ln.start[1]!)), serifCtx);
    assert.equal(out.map((r) => r.s).join(""), `a${want}b`, String(bottom));
  }
});

test("runs: a letter slanted by its matrix, its face upright, is set italic as one whose face is italic (Word's italic Symbol λ)", () => {
  const pg = page(set("λ = 5", 100, () => 0)), ln = pg.lines();
  pg.glyphs.slant[0] = 1;
  const out = runs(pg, ln, Array.from(ln.order.subarray(ln.start[0]!, ln.start[1]!)), ctx);
  assert.deepEqual(out.filter((r) => r.s?.trim()).map((r) => [r.s, r.i]), [["λ ", 1], ["= 5", undefined]]);   // (its space the run's before it)
});

test("runs: a Word equation's word in a text is set as its letters, bold or italic, in the serif it printed like", () => {
  const pg = page(set("𝑘𝐽 𝐚𝐧𝐝", 100, () => 0)), ln = pg.lines();
  const out = runs(pg, ln, Array.from(ln.order.subarray(ln.start[0]!, ln.start[1]!)), { ...ctx, hasChar: (c) => c.codePointAt(0)! < 0x1d400 }).filter((r) => r.s?.trim());
  assert.deepEqual(out.map((r) => [r.s, r.b, r.i, r.font]), [["kJ", undefined, 1, "serif"], ["and", 1, undefined, "serif"]]);
});

test("runs: text at the size and baseline of its chunk's text is level 0, though its page line took it for a script of a larger formula (Higher Mathematics 2019 scheme Q13's \"… find f(x) award 0/5.\")", () => {
  const pg = page([...set("to find", 40, () => 0, 0, { y: 100.6, sz: 11 }), ...set("fx", 150, () => 0, 0, { y: 100, sz: 13 }), ...set("award 0/5.", 166, () => 0, 0, { y: 100.6, sz: 11 })]), ln = pg.lines();
  const k = Array.from({ length: pg.glyphs.n }, (_, i) => i), award = k.filter((i) => pg.glyphs.x[i]! >= 166);
  assert.ok(award.every((i) => ln.lv[i] === -1), "the page line reads it as a subscript");
  const out = runs(pg, ln, k.filter((i) => pg.glyphs.size[i] === 11), ctx).filter((r) => r.s?.includes("award"));   // (the formula's glyphs its own)
  assert.equal(out[0]?.sub, undefined, JSON.stringify(out));
  const alone = runs(pg, ln, award, ctx);             // (no text of its own level beside it: lifted's to say)
  assert.equal(alone[0]?.sub, undefined, JSON.stringify(alone));
});

test("runs: a script at a script's size stays one though a small glyph of the chunk's level 0 stands on its baseline; one its line took for level 0 is one (N5 Chemistry 2019 Q11's Ca²⁺CO₃²⁻)", () => {
  const pg = page([...set("Ca", 40, () => 0, 0, { y: 100, sz: 12 }), ...set("2+", 54, () => 0, 0, { y: 95, sz: 8 }), ...set("CO", 80, () => 0, 0, { y: 100, sz: 12 }), ...set("2-", 200, () => 0, 0, { y: 95, sz: 8 })]), ln = pg.lines();
  const k = Array.from({ length: pg.glyphs.n }, (_, i) => i);
  assert.equal(ln.lv[k.find((i) => pg.glyphs.c[i] === "+")!], 1);
  assert.equal(ln.lv[k.find((i) => pg.glyphs.c[i] === "-")!], 0);   // (far from any base: level 0 on a line of its own)
  assert.equal(runs(pg, ln, k, ctx).find((r) => r.s?.includes("+"))?.sup, 1);
  assert.equal(runs(pg, ln, k, ctx).find((r) => r.s?.includes("-"))?.sup, 1);   // (level 0 to its line, a script by its size and
});                                                                             //  place: N5 Chemistry 2024 scheme Q4's "O₇²⁻")

test("lifted: a chunk's level is its full-size glyphs', a step's number raised over its bullet aside (Higher Mathematics 2019 scheme Q7's \"at •⁵.\" under a numerator's line)", () => {
  const course = loadCourse("higher-mathematics"), pg = loadDoc(course, "modern_2019_ms", buildNames(course)).page(38), g = pg.glyphs;
  const at = Array.from({ length: g.n }, (_, k) => k).filter((k) => Math.abs(g.y[k]! - 401) < 5 && g.x[k]! > 393 && g.x[k]! < 420);
  assert.ok(at.some((k) => g.c[k] === "•") && at.some((k) => g.c[k] === "5"), JSON.stringify(at.map((k) => g.c[k])));
  assert.equal(lifted(pg, at)?.shift, -1);
  // a sign printed larger than its text is no measure of it: N5 Chemistry 2014 Q13's "mol l⁻¹", its "-" at 14.65 pt
  const chem = loadCourse("n5-chemistry"), cp = loadDoc(chem, "modern_2014_paper", buildNames(chem)).page(26), cg = cp.glyphs;
  const mol = Array.from({ length: cg.n }, (_, k) => k).filter((k) => Math.abs(cg.y[k]! - 229) < 4 && cg.x[k]! > 164 && cg.x[k]! < 199);
  assert.ok(mol.some((k) => cg.c[k] === "-" && cg.size[k]! > 14), JSON.stringify(mol.map((k) => cg.c[k])));
  assert.equal(lifted(cp, mol), null);
});

test("ownBase: a run of words raised off its line stands on its own baseline, its words no script (Mechanics 2016 scheme Q7's \"•³ and 4\", 5 pt up)", () => {
  const course = loadCourse("ah-mathematics-of-mechanics"), pg = loadDoc(course, "modern_2016_ms", buildNames(course)).page(8), g = pg.glyphs, ln = pg.lines();
  const words = Array.from({ length: g.n }, (_, k) => k).filter((k) => Math.abs(g.y[k]! - 419) < 1 && g.x[k]! > 255 && g.x[k]! < 282 && g.c[k]!.trim());
  assert.equal(words.map((k) => g.c[k]).join(""), "3and4");
  assert.ok(words.every((k) => ln.lv[k] === 0) && Math.abs(ln.baseline[ln.line[words[0]!]!]! - 424) < 0.1);   // (its line's level, its line's 424)
  assert.ok(Math.abs(ownBase(pg, words)! - 419) < 0.1);
});

test("ownBase: its line's level at full size against its median, of two baselines the one most share, of equals its text's, then the lowest; never a script on a formula's line (Higher Engineering Science 2025 scheme Q11's \"R_hinge²\", Higher Mathematics 2019 scheme P2 Q8's \"at •¹.\", N5 Engineering Science 2018 Q9's \"A º\")", () => {
  const hes = loadCourse("higher-engineering-science"), pg = loadDoc(hes, "modern_2025_ms", buildNames(hes)).page(19), g = pg.glyphs;
  const chunk = Array.from({ length: g.n }, (_, k) => k).filter((k) => g.box[4 * k + 1]! > 170 && g.box[4 * k + 3]! < 186 && g.x[k]! >= 132 && g.x[k]! < 160 && g.c[k]!.trim());
  assert.equal(chunk.map((k) => g.c[k]).join(""), "Rhinge2");
  const r = chunk.find((k) => g.c[k] === "R")!;
  assert.ok(Math.abs(ownBase(pg, chunk)! - g.y[r]!) < 0.1, `${ownBase(pg, chunk)} vs ${g.y[r]}`);
  const hm = loadCourse("higher-mathematics"), mp = loadDoc(hm, "modern_2019_ms", buildNames(hm)).page(39), mg = mp.glyphs, ml = mp.lines();
  const at = Array.from({ length: mg.n }, (_, k) => k).filter((k) => mg.box[4 * k + 1]! > 430 && mg.box[4 * k + 3]! < 455 && mg.x[k]! > 465 && mg.x[k]! < 495 && mg.c[k]!.trim());
  assert.equal(at.map((k) => mg.c[k]).join(""), "at•1.");
  assert.ok(at.filter((k) => mg.c[k] !== "1").every((k) => ml.lv[k] !== 0), "its words a level off the formula's line");
  assert.ok(Math.abs(ownBase(mp, at)! - mg.y[at[0]!]!) < 0.1);
  const es = loadCourse("n5-engineering-science"), ep = loadDoc(es, "modern_2018_paper", buildNames(es)).page(5), eg = ep.glyphs;
  const gate = Array.from({ length: eg.n }, (_, k) => k).filter((k) => eg.y[k]! > 478 && eg.y[k]! < 485 && eg.x[k]! > 135 && eg.x[k]! < 152 && eg.c[k]!.trim());
  assert.deepEqual(gate.map((k) => `${eg.c[k]}${eg.size[k]}`), ["A11", "º14"]);   // (the A a level off, 4 pt over the º's baseline)
  assert.ok(Math.abs(ownBase(ep, gate)! - eg.y[gate[1]!]!) < 0.1, `${ownBase(ep, gate)}`);
});

test("runs: a glyph of a face the site has nothing like, kept in a house line, keeps its printed advance as its own tracking (N5 Engineering Science 2025 Q14's Arial t in \"−t°\")", () => {
  const arial: FontInfo = { ...font, name: "ArialMT", family: "sans" }, fonts = [font, times, arial];
  const specs: Spec[] = [{ c: "−", x: 100, y: 100, sz: 11, w: 5.76 }, { c: "t", x: 105.76, y: 100, sz: 11, w: 3.05, font: 2 }, { c: "°", x: 108.82, y: 100, sz: 11, w: 4.14 }];
  const pg = page(specs), ln = pg.lines(), ids = Array.from(ln.order.subarray(ln.start[0]!, ln.start[1]!));
  const set = (foreign?: boolean[]) => runs(pg, ln, ids, { ...ctx, fonts, ...(foreign ? { foreign } : {}) });
  const t = set([false, false, true]).find((r) => r.s === "t"), want = Math.round((3.06 / 11 - (m.adv["t"] ?? 0) / m.upem) * 1000);
  assert.equal(t?.track, want);
  assert.equal(t?._own, 1);
  assert.ok(set().every((r) => r.track === undefined), "a course that sets such faces' text: none");
  const spaced: Spec[] = [{ c: "→", x: 100, y: 100, sz: 11, w: 11, font: 2 }, { c: " ", x: 111, y: 100, sz: 11, w: 3.06, font: 2 }, { c: "2", x: 114.06, y: 100, sz: 11, w: 6.12 }];
  const sp = page(spaced), sl = sp.lines(), out = runs(sp, sl, Array.from(sl.order.subarray(sl.start[0]!, sl.start[1]!)), { ...ctx, fonts, foreign: [false, false, true] });
  assert.deepEqual(out.filter((r) => r.track !== undefined).map((r) => r.s), ["→"], "the space after it its own");   // (Higher Human Biology 2016 Q3)
});
