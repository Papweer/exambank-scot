import { test } from "node:test";
import assert from "node:assert/strict";
import type { FrameIR, ObjIR, TableIR, TextIR } from "../../assemble/ir.ts";
import { applyOptions, planOptions } from "../../assemble/options.ts";
import { chooseLetters, optionLetter } from "../../structure/options.ts";
import type { Style } from "../../structure/sections.ts";
import { layout } from "../../core/site.ts";

let id = 0;
const printed = { region: 0, page: 0, box: [0, 0, 0, 0] as const };
const STYLE: Style = { size: 11, lf: 1.2, ps: 5.65, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 }, space: 0.25 };
const text = (s: string, x: number, y: number, w = 8, h = 12): TextIR => ({ t: "text", id: id++, printed, x, y, w, h, paras: [{ runs: [{ s }] }] });
const line = (x: number, y: number, w: number, h: number): ObjIR => ({ t: "shape", k: "line", id: id++, printed, x, y, w, h });
const frame = (objects: ObjIR[]): FrameIR => ({ side: "paper", key: "stem", regions: [], w: 400, h: 300, objects });
const options = (f: FrameIR) => Object.fromEntries(f.objects.filter((o) => o.t === "group" && o.role === "option")
  .map((o) => [(o as { key: string }).key, (o as { children: ObjIR[] }).children.filter((c) => c.t !== "slot").map((c) => (c.t === "text" ? c.paras[0]!.runs[0]!.s : c.t))]));

test("option letters: one of each, in line; a diagram's letters left alone; Symbol's lookalikes read as letters", () => {
  const ls = [{ key: "A", x: 20, y: 40 }, { key: "B", x: 20, y: 60 }, { key: "C", x: 20, y: 80 }, { key: "D", x: 20, y: 100 }, { key: "C", x: 200, y: 10 }];
  assert.deepEqual(Object.values(chooseLetters(ls, "ABCD")!).map((l) => [l.x, l.y]), [[20, 40], [20, 60], [20, 80], [20, 100]]);
  assert.equal(chooseLetters(ls.slice(0, 3), "ABCD"), null);
  assert.equal(optionLetter(" Β ", "ABCD"), "B");
  assert.equal(optionLetter("Bc", "ABCD"), null);
});

test("a list: each option holds what is set after its letter; the stem stays the frame's", () => {
  const f = frame([text("Which is right?", 20, 0, 200), ...["A", "B", "C", "D"].flatMap((k, i) => [text(k, 20, 30 + 20 * i), text(`answer ${k}`, 40, 30 + 20 * i, 100)])]);
  const plan = planOptions(f, "ABCD");
  applyOptions(f, plan, STYLE);
  assert.equal(plan.kind, "groups");
  assert.deepEqual(options(f), { A: ["answer A"], B: ["answer B"], C: ["answer C"], D: ["answer D"] });
  assert.ok(f.objects.some((o) => o.t === "text" && o.paras[0]!.runs[0]!.s === "Which is right?"));
  const b = f.objects.find((o) => o.t === "group" && o.role === "option" && o.key === "B")!;
  assert.deepEqual([b.x, b.y], [20, 50]);         // (the group where its letter printed, its members within it)
});

test("a structural formula: its atom above its letter's line goes with it, through the bond that touches both", () => {
  const f = frame([text("A", 20, 30), text("CH3CH2C", 40, 30, 50), text("B", 20, 80), text("CH3C", 40, 80, 30), line(70, 70, 0, 10), text("O", 66, 58)]);
  applyOptions(f, planOptions(f, "AB"), STYLE);
  assert.deepEqual(options(f), { A: ["CH3CH2C"], B: ["CH3C", "shape", "O"] });
});

test("row keys: letters beside a table's rows, each a key slot where it printed", () => {
  const t: TableIR = { t: "table", id: id++, printed, x: 40, y: 20, w: 100, h: 50, cols: [50, 50], rows: [10, 10, 10, 10, 10], cells: [], rules: { h: [], v: [] }, stroke: 1 };
  const f = frame([t, ...["A", "B", "C", "D"].map((k, i) => text(k, 25, 30 + 10 * i, 6, 10))]);
  const plan = planOptions(f, "ABCD");
  applyOptions(f, plan, STYLE);
  assert.equal(plan.kind, "rowkeys");
  assert.deepEqual(t.rowkeys, ["", "A", "B", "C", "D"]);
  assert.deepEqual(f.objects.filter((o) => o.t === "slot").map((o) => (o as { key?: string }).key), ["A", "B", "C", "D"]);
});

test("a key slot draws its letter on the baseline the text set it on (a re-set paper's text has its own size)", () => {
  const a: TextIR = { ...text("A", 20, 30), size: 12, lf: 1.15 }, b: TextIR = { ...text("B", 20, 50), size: 12, lf: 1.15 };
  const f = frame([a, text("one", 40, 30, 40), b, text("two", 40, 50, 40)]);
  applyOptions(f, planOptions(f, "AB"), STYLE);
  const g = f.objects.find((o) => o.t === "group" && o.role === "option" && o.key === "A")!, slot = (g as { children: ObjIR[] }).children[0]!;
  assert.ok(slot.t === "slot" && slot.fill.size === 12);
  const slotBase = g.y + slot.y + layout.first([slot.t === "slot" ? slot.fill : {}], STYLE);
  assert.ok(Math.abs(slotBase - (a.y + layout.first(a.paras[0]!.runs, { ...STYLE, size: 12, lf: 1.15 }))) < 0.01);
});
