import { test } from "node:test";
import assert from "node:assert/strict";
import { alongLines, rowAnchors } from "../../reset/reset.ts";
import { compact } from "../../../site/js/core/compact.js";
import { SET_WITH } from "../../text/design.ts";
import { lines } from "../../reset/fit.ts";
import { drawnAt } from "../../reset/rooms.ts";
import type { FrameIR, ObjIR, TableIR, TextIR } from "../../assemble/ir.ts";
import type { Style } from "../../structure/sections.ts";

const style: Style = { size: 11, lf: 1.2, ps: 5.65, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 }, space: 0.3 };
/** a one-line text at x, printed from px to px1 */
const text = (id: number, s: string, x: number, px1: number, px = x): TextIR => ({ t: "text", id, printed: { region: 0, page: 0, box: [px, 0, px1, 12] }, x, y: 0, w: px1 - px, h: 14,
  paras: [{ runs: [{ s }] }], src: { x: px, y: 0, lines: [{ x0: px, x1: px1, top: 0, bottom: 12, base: 10, right: null }] } } as unknown as TextIR);

test("re-set: what was set with a line's end keeps its printed gap to the line's re-set end, a chain link by link; a tab's stays", () => {
  const eq = text(1, "C6H5CHO + CH3CHO", 0, 103.5), arrow = text(2, "→", 106.1, 116), product = text(3, "C6H5CHCHCHO", 118.5, 198.5);
  const tabbed = text(4, "(aq)", 198.5 + SET_WITH * 11 + 5, 230);
  const anchors = new Map<ObjIR, { to: ObjIR; line: number }>([[arrow, { to: eq, line: 0 }], [product, { to: arrow, line: 0 }], [tabbed, { to: product, line: 0 }]]);
  const end = (t: TextIR) => t.x + lines(t, style)[0]!.w, next = new Map<ObjIR, ObjIR>([[eq, arrow], [arrow, product], [product, tabbed]]);
  alongLines(anchors, style, true, () => false, (to) => next.get(to) ?? null, () => false);
  assert.ok(Math.abs(arrow.x - (end(eq) + 2.6)) < 0.01, `arrow at ${arrow.x}, the equation ending at ${end(eq)}`);
  assert.ok(Math.abs(product.x - (end(arrow) + 2.5)) < 0.01, `product at ${product.x}`);
  assert.equal(tabbed.x, 198.5 + SET_WITH * 11 + 5);       // (further than SET_WITH: at a tab, it stays)
});

test("re-set: a rider stays where something is drawn between it and its line (a structure's bond), or after a line held to its print", () => {
  const c = text(1, "C", 0, 20), h = text(2, "H", 30, 37), bond = { t: "shape" } as unknown as ObjIR;
  alongLines(new Map<ObjIR, { to: ObjIR; line: number }>([[h, { to: c, line: 0 }]]), style, true, () => false, () => bond, () => false);
  assert.equal(h.x, 30);
  alongLines(new Map<ObjIR, { to: ObjIR; line: number }>([[h, { to: c, line: 0 }]]), style, true, () => false, () => h, () => true);
  assert.equal(h.x, 30);                                 // (a bond meeting it from below: where the bond puts it)
  const times = text(3, "NO2(aq) +", 0, 50), arrow = text(4, "→", 52.5, 62);
  alongLines(new Map<ObjIR, { to: ObjIR; line: number }>([[arrow, { to: times, line: 0 }]]), style, true, (t) => t === times, () => arrow, () => false);
  assert.equal(arrow.x, 52.5);                           // (in its printed design at its printed size: it ends where its print did, what follows stays)
  alongLines(new Map<ObjIR, { to: ObjIR; line: number }>([[arrow, { to: times, line: 0 }]]), style, false, (t) => t === times, () => arrow, () => false);
  assert.notEqual(arrow.x, 52.5);                        // (the frame set at another size: it follows)
});

test("re-set: a stroke meets a box by its own line, not its box (a diagonal bond's box covers labels it never reaches)", () => {
  const owner = { t: "group" } as unknown as ObjIR, bond = (x0: number, y0: number, x1: number, y1: number) => ({ owner, box: [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)] as [number, number, number, number], seg: [x0, y0, x1, y1] as const });
  assert.equal(drawnAt([bond(0, 0, 40, 40)], [30, 2, 38, 10]), false);   // (in the bond's box, off its line)
  assert.equal(drawnAt([bond(0, 0, 40, 40)], [18, 15, 26, 23]), true);   // (on it)
  assert.equal(drawnAt([bond(10, 30, 10, 12)], [6, 3, 14, 11]), true);    // (an upright ending 1 pt under the atom)
});

test("re-set: a letter beside a table's row rides the row, not the text over it (old Higher Physics 2011 Q13's row keys)", () => {
  const para = { ...text(1, "Which row in the table gives the capacitance", 0, 200), h: 40 } as TextIR;
  const formula = { ...text(2, "= (500 ± 25) µC", 90, 160), y: 20, h: 12 } as TextIR;   // (over the table's right side, unmoved)
  const table = { t: "table", id: 3, x: 30, y: 60, w: 180, h: 70, cols: [90, 90], rows: [25, 22.5, 22.5], cells: [], rules: { h: [], v: [] }, stroke: 0.5 } as unknown as TableIR;
  const keys = ["A", "B"].map((k, i) => ({ ...text(4 + i, k, 10, 17), y: 90 + 22.5 * i, h: 12 } as TextIR));
  const anchors = new Map<ObjIR, { to: ObjIR; line: number; dy: number }>();
  rowAnchors([para, formula, table, ...keys], 11, anchors);
  assert.deepEqual(keys.map((k) => anchors.get(k)?.line), [1, 2]);
  const frame = { objects: [para, formula, table, ...keys], h: 140 } as unknown as FrameIR;
  compact(frame, { height: (o: ObjIR) => (o === para ? 30 : undefined), anchors,   // (the paragraph re-set 10 pt shorter)
    lineTop: (t: ObjIR, n: number) => (t as TableIR).rows.slice(0, n).reduce((a, b) => a + b, 0) });
  assert.equal(table.y, 60);
  assert.deepEqual(keys.map((k) => k.y), [90, 112.5]);
});

test("re-set: an option's letter rides its option's first line, down with it where the option above grew (revised Higher Biology 2012 Q21)", () => {
  const letters = ["A", "B", "C"].map((k, i) => ({ ...text(1 + i, k, 0, 7), y: 20 * i, h: 12 } as TextIR));
  const texts = ["short life cycle", "storage organs and vegetative reproduction", "high seed output"].map((s, i) => ({ ...text(4 + i, s, 20, 200), y: 20 * i, h: 12 } as TextIR));
  const anchors = new Map<ObjIR, { to: ObjIR; line: number; dy: number }>(letters.map((l, i) => [l, { to: texts[i]!, line: 0, dy: 0 }]));
  const frame = { objects: [...letters, ...texts], h: 52 } as unknown as FrameIR;
  compact(frame, { height: (o: ObjIR) => (o === texts[1] ? 24 : undefined), anchors, lineTop: () => 0 });   // (B's text a line longer)
  assert.deepEqual(texts.map((t) => t.y), [0, 20, 52]);
  assert.deepEqual(letters.map((l) => l.y), [0, 20, 52]);
});
