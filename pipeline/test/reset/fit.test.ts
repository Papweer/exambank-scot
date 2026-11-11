import { test } from "node:test";
import assert from "node:assert/strict";
import { fitGroup, fitText, holdSpaces, lines, over, squeezed, SHRINK, SLACK, SQUEEZED, TOL, GROUP_MIN, type Fitting } from "../../reset/fit.ts";
import { CLEAR, limit, type Obstacle } from "../../reset/rooms.ts";
import type { TextIR } from "../../assemble/ir.ts";
import type { Run } from "../../structure/runs.ts";
import type { Style } from "../../structure/sections.ts";

const style: Style = { size: 11, lf: 1.2, ps: 5.65, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 }, space: 0.3 };
const text = (runs: Run[][], w = 300): TextIR => ({ t: "text", id: 1, printed: { region: 0, page: 0, box: [0, 0, 0, 0] }, x: 0, y: 0, w, h: 14, paras: runs.map((r) => ({ runs: r })) });
const ends = (t: TextIR) => lines(t, style).map((l) => l.x + l.w);
const fitting = (t: TextIR, limits: number[], more: Partial<Fitting> = {}): Fitting => ({ t, limits, code: false, inGroup: false, lone: true, ...more });

test("fit: a line fitted by its spaces that would close them past a third is tracked for the rest; one they can take is left", () => {
  const set = (cut: number) => { const t = text([[{ s: "Average number of waggle dances performed" }]]); t.paras[0]!.align = "ja"; t.w = ends(t)[0]! - cut; return t; };
  const space = 11 * 0.278, wide = set(14), fine = set(1);
  holdSpaces(wide, style); holdSpaces(fine, style);
  assert.ok(wide.paras[0]!.runs[0]!.track! < 0);
  assert.ok(ends(wide)[0]! - wide.w <= 5 * SHRINK * space + TOL);
  assert.equal(fine.paras[0]!.runs[0]!.track, undefined);
  const hand = text([[{ s: "Z = (A + B) (A + C)", track: 53 }]]);   // (tracking its width does not bear out: N5 Engineering Science 2024 Q12's)
  hand.paras[0]!.align = "ja"; hand.w = ends(hand)[0]! - 12;
  holdSpaces(hand, style);
  assert.ok(hand.paras[0]!.runs[0]!.track! < 30);
});

test("fit: a text that fits keeps everything; its width holds its lines", () => {
  const t = text([[{ s: "Mild steel" }]], 40), e = ends(t)[0]!;
  assert.equal(fitText(fitting(t, [e + 5]), style), "fits");
  assert.deepEqual(t.paras[0]!.runs, [{ s: "Mild steel" }]);
  assert.equal(t.w, Math.round(e * 100) / 100);
});

test("fit: 3% over takes one negative tracking, the least that fits every line (thousandths of an em)", () => {
  const t = text([[{ s: "1 mark for each correct response" }, { lb: 1 }, { s: "up to 3 marks" }]]), [a, b] = ends(t) as [number, number];
  const f = fitting(t, [a / 1.03, b + 20]), least = (a - a / 1.03) / lines(t, style)[0]!.chars;
  assert.equal(fitText(f, style), "track");
  const tr = t.paras[0]!.runs.filter((r) => r.s).map((r) => r.track);
  assert.ok(tr.every((v) => v !== undefined && v < 0 && Number.isInteger(v) && v === tr[0]), JSON.stringify(tr));
  assert.ok(over(t, style, f.limits) <= TOL);
  assert.ok(-tr[0]! / 1000 >= least && -tr[0]! / 1000 <= least + 0.001, `${tr[0]} against ${least * 1000}`);
});

test("fit: a lone sign a fraction of a point over (no tracking fits one letter) stands at its size, its table untouched", () => {
  const t = text([[{ s: "•" }]], 6), e = ends(t)[0]!;
  const f = fitting(t, [e - 0.68], { inGroup: true });
  assert.equal(fitText(f, style), "stands");
  assert.equal(t.size, undefined);
  assert.equal(fitText(fitting(text([[{ s: "•" }]], 6), [e - SLACK - 0.1], { inGroup: true }), style), "group");   // (further over: its group decides)
});

test("fit: 8% over in a figure gives all its labels one size; code is never re-broken or set smaller", () => {
  const a = text([[{ s: "plywood" }]]), b = text([[{ s: "pine" }]]);
  const fa = fitting(a, [ends(a)[0]! / 1.08], { inGroup: true }), fb = fitting(b, [ends(b)[0]! + 30], { inGroup: true });
  assert.equal(fitText(fa, style), "group");
  assert.equal(fitText(fb, style), "fits");
  const { scale, over: still } = fitGroup([fa, fb], [fa], style);
  assert.ok(scale > 0.92 && scale < 0.93, String(scale));
  assert.equal(a.size, b.size);
  assert.deepEqual(still, []);
  const code = text([[{ s: "SET total TO total + 1", font: "code" }, { lb: 1 }, { s: "SEND total TO DISPLAY", font: "code" }]]), runs = structuredClone(code.paras);
  assert.equal(fitText(fitting(code, ends(code).map((e) => e / 1.08), { code: true }), style), "overflow");
  assert.deepEqual(code.paras, runs);
  assert.equal(code.size, undefined);
});

test("fit: a group's size undoes the tracking the fit gave a text, never the tracking it printed with", () => {
  const a = text([[{ s: "plywood" }]]), b = text([[{ s: "1 mark for each response", track: -12 }]]);
  const fa = fitting(a, [ends(a)[0]! / 1.08], { inGroup: true }), fb = fitting(b, [ends(b)[0]! / 1.02], { inGroup: true });
  assert.equal(fitText(fa, style), "group");
  assert.equal(fitText(fb, style), "track");          // (tighter still than printed)
  assert.ok(b.paras[0]!.runs[0]!.track! < -12);
  fitGroup([fa, fb], [fa], style);                     // (its size alone fits it: the fit's tracking goes, its own stays)
  assert.equal(b.paras[0]!.runs[0]!.track, -12);
});

test("fit: a body paragraph is re-broken at its room, its forced breaks kept", () => {
  const t = text([[{ s: "The handle is made from a hard wearing " }, { lb: 1 }, { s: "plastic." }, { br: 1 }, { s: "Give one reason." }]]);
  const [first] = ends(t) as [number];
  const W = first * 0.8, f = fitting(t, [W, W, W]);
  assert.equal(fitText(f, style), "rebroken");
  const runs = t.paras[0]!.runs, br = runs.findIndex((r) => r.br);
  assert.equal(runs.filter((r) => r.br).length, 1);
  assert.deepEqual(runs.slice(br + 1), [{ s: "Give one reason." }]);
  assert.ok(ends(t).every((e) => e <= W + TOL));
  assert.equal(t.w, Math.round(W * 100) / 100);
});

test("fit: a short label is set to its room, never under GROUP_MIN", () => {
  const t = text([[{ s: "Aluminium" }]]), e = ends(t)[0]!;
  assert.equal(fitText(fitting(t, [e / 1.1]), style), "shrunk");
  assert.ok(t.size! < 11 && t.size! >= 11 * GROUP_MIN);
  assert.ok(t.lf! > style.lf);                       // (its line pitch kept)
  const u = text([[{ s: "Aluminium" }]]);
  assert.equal(fitText(fitting(u, [e / 1.3]), style), "overflow");
  assert.equal(u.size, Math.round(11 * GROUP_MIN * 100) / 100);
});

test("fit: a sentence printed on one line breaks at a word space on a paper, never on a scheme", () => {
  const s = "Describe non-specific defences that the body uses to protect itself from pathogens.";
  const t = text([[{ s }]]), W = ends(t)[0]! - 60;
  assert.equal(fitText(fitting(t, [W]), style), "rebroken");
  assert.equal(t.paras[0]!.runs.filter((r) => r.lb).length, 1);
  assert.ok(ends(t).every((e) => e <= W + TOL));
  const u = text([[{ s }]]);
  assert.equal(fitText(fitting(u, [W], { lone: false }), style), "overflow");
  assert.equal(u.paras[0]!.runs.length, 1);
});

test("rooms: a line runs to the first thing beside it, never short of its printed end", () => {
  const self = text([[{ s: "x" }]]), other = text([[{ s: "y" }]]);
  const line = { x0: 100, x1: 180, top: 200, bottom: 212, base: 209, right: 400 };
  const ob = (box: [number, number, number, number], seg?: [number, number, number, number]): Obstacle => ({ owner: other, box, ...(seg ? { seg } : {}) });
  assert.equal(limit([], line, self, 400), 400);
  assert.equal(limit([ob([250, 190, 250, 230], [250, 190, 250, 230])], line, self, 400), 250 - CLEAR);   // (an upright beside it)
  assert.equal(limit([ob([250, 220, 300, 240])], line, self, 400), 400);                                  // (below its band)
  assert.equal(limit([ob([150, 195, 160, 215])], line, self, 400), 400);                                  // (inside what it printed)
  assert.equal(limit([ob([178, 195, 190, 215])], line, self, 400), 180);                                  // (touching it: its end kept)
  assert.equal(limit([ob([220, 190, 260, 230], [260, 190, 220, 230])], line, self, 400), 220 + 40 * (230 - 211) / 40 - CLEAR);   // (a slanted stroke: where it enters the band)
  assert.equal(limit([{ owner: self, box: [250, 190, 260, 230] }], line, self, 400), 400);                // (its own lines)
});

test("fit: a text over at its long lines flows at their room, a short last line's narrow room no rule for them, no word left alone (revised Higher Biology 2013 Q8)", () => {
  const a = "The flasks were placed in a water bath at twenty for ten minutes. After", b = "of yeast suspension was added to each and oxygen sensors fitted as shown";
  const t = text([[{ s: a }, { lb: 1 }, { s: b }, { lb: 1 }, { s: "in the diagram." }]], 300), [w1, w2, w3] = ends(t) as [number, number, number], W = Math.max(w1, w2) - 30;
  const f = fitting(t, [W, W, w3 + 120]);
  assert.equal(fitText(f, style), "rebroken");
  assert.equal(t.w, Math.round(W * 100) / 100);
  assert.equal(lines(t, style).length, 3, JSON.stringify(t.paras[0]!.runs));
  assert.ok(lines(t, style).every((l) => l.w <= W + TOL), JSON.stringify(lines(t, style)));
});

test("fit: printed breaks past the push stay where the pushed words fit the next line", () => {
  const a = "The flasks were placed in a water bath at twenty degrees", c = "A third line as printed";
  const t = text([[{ s: a }, { lb: 1 }, { s: "for ten minutes." }, { lb: 1 }, { s: c }]], 400), [w1, , w3] = ends(t) as [number, number, number];
  fitText(fitting(t, [w1 - 40, w1 - 40, w3 + 5]), style);
  assert.deepEqual(t.paras[0]!.runs.at(-1), { s: c });
  assert.equal(lines(t, style).length, 3, JSON.stringify(t.paras[0]!.runs));
});

test("a justified line well past its text's width is squeezed; a plain one is not", () => {
  const t = text([[{ s: "words set in a justified paragraph over its width" }]], 100), e = ends(t)[0]!;
  assert.equal(squeezed(t, style), false);
  t.paras[0]!.align = "j";
  assert.equal(squeezed(t, style), true);
  t.w = e - SQUEEZED + 1;
  assert.equal(squeezed(t, style), false);
});
