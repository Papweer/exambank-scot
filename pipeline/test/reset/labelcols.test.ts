import { test } from "node:test";
import assert from "node:assert/strict";
import { CLEAR, INSET, widenLabels } from "../../reset/labelcols.ts";
import type { FrameIR, ObjIR } from "../../assemble/ir.ts";
import { layout } from "../../core/site.ts";

const style = { size: 11, lf: 1.2, ps: 5, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 } } as never;
const base = { id: 0, printed: { region: 0, page: 0, box: [0, 0, 0, 0] as [number, number, number, number] } };
const slot = (k: "num" | "label", part: string | null, x = 5.4): ObjIR => ({ ...base, t: "slot", k, part, x, y: 0, w: 0, h: 0, fill: { s: "" } });
const text = (x: number): ObjIR => ({ ...base, t: "text", x, y: 0, w: 50, h: 12, paras: [{ runs: [{ s: "answer" }] }] } as never);
// an old scheme's row: number, part and subpart columns as narrow as "8 c i", the answer column, the marks
const frame = (key: string, at: number, cells: ObjIR[][], cols = [21.6, 16.2, 27, 275.4, 59.56]): FrameIR => ({ side: key === "head" ? "head" : "ms", key, w: 400, h: 30,
  regions: [{ doc: "x_2010_ms" as never, page: 0, rect: [0, 0, 600, 800], at: [at, 100], dy: 0 }],
  objects: key === "head" ? cells.flat() : [{ ...base, t: "table", x: 0.24, y: 0, w: 400, h: 30, cols: [...cols], rows: [30],
    cells: cells.map((children, c) => ({ r: 0, c, children })), rules: { h: [], v: [] }, stroke: 0.48 }] } as FrameIR);

test("label columns: a label column its labels overrun widens into the answer column's room; the answer stays, the header's rule moves", () => {
  const a = frame("c.i", 22, [[slot("num", null)], [slot("label", "c", CLEAR)], [slot("label", "c.i")], [text(90)], []], [21.6, 12, 31.2, 275.4, 59.56]);
  const head = frame("head", 22, [[{ ...base, t: "shape", k: "line", x: 65.04, y: 0, w: 0, h: 26 } as ObjIR, { ...base, t: "shape", k: "rect", x: 65.28, y: 0, w: 248, h: 26 } as ObjIR]]);
  const need = 2 * CLEAR + layout.runWidth({ s: "(c)" } as never, style) - 12;
  const moves = widenLabels([a, head], style, "8.");
  const t = a.objects[0] as Extract<ObjIR, { t: "table" }>;
  assert.ok(need > 0 && Math.abs(t.cols[1]! - (12 + need)) < 0.02, `${t.cols}`);
  assert.ok(Math.abs(t.cols[3]! - (275.4 - need)) < 0.02);
  assert.ok(Math.abs((t.cells[3]!.children[0]!.x) - (90 - need)) < 0.02);            // (the answer where it printed)
  assert.ok(Math.abs(head.objects[0]!.x - (65.04 + need)) < 0.02);                    // (the header's rule at the boundary, moved)
  assert.ok(Math.abs(head.objects[1]!.x - (65.28 + need)) < 0.02 && Math.abs(head.objects[1]!.w - (248 - need)) < 0.02);
  assert.deepEqual(moves.get(head)!.map(([x]) => x), [33.84, 65.04]);
});

test("label columns: the answer column's content moved along by what its left cannot give, no further than its right allows; nothing where the labels fit", () => {
  const narrow = [21.6, 12, 31.2, 275.4, 59.56];
  const a = frame("a", 22, [[slot("num", null)], [slot("label", "a", CLEAR)], [slot("label", "a.i")], [text(INSET + 1)], []], narrow), t = a.objects[0] as Extract<ObjIR, { t: "table" }>;
  const need = 2 * CLEAR + layout.runWidth({ s: "(a)" } as never, style) - 12;
  widenLabels([a], style, "8.");
  assert.ok(need > 1 && Math.abs(t.cols[1]! - (12 + need)) < 0.02);
  assert.ok(Math.abs(t.cells[3]!.children[0]!.x - INSET) < 0.02);                     // (its 1 pt of left room taken, the rest moved along)
  const tight = frame("a", 22, [[slot("num", null)], [slot("label", "a", CLEAR)], [slot("label", "a.i")], [{ ...text(INSET + 0.5), w: 275.4 - 2 * INSET - 1 } as ObjIR], []], narrow);
  widenLabels([tight], style, "8.");
  assert.ok(Math.abs((tight.objects[0] as Extract<ObjIR, { t: "table" }>).cols[1]! - 13) < 0.02);   // (0.5 pt left, 0.5 pt right: 1 pt)
  const fits = frame("a", 22, [[slot("num", null, 2)], [slot("label", "a", 0.5)], [], [text(90)], []]);
  (fits.objects[0] as Extract<ObjIR, { t: "table" }>).cols[1] = 30;
  assert.equal(widenLabels([fits], style, "8.").size, 0);
});

test("label columns: a label moves left in its column first, as far as CLEAR from its rule; the columns stay where that is enough", () => {
  const a = frame("a", 22, [[slot("num", null)], [slot("label", "a")], [slot("label", "a.i")], [text(90)], []]), t = a.objects[0] as Extract<ObjIR, { t: "table" }>;
  const over = 5.4 + layout.runWidth({ s: "(a)" } as never, style) + CLEAR - 16.2;
  assert.ok(over > 0 && over < 5.4 - CLEAR);
  assert.equal(widenLabels([a], style, "8.").size, 0);
  assert.ok(Math.abs(t.cells[1]!.children[0]!.x - (5.4 - over)) < 0.02);
  assert.equal(t.cols[1], 16.2);
});

test("label columns: tables differing from the answer column's right on are one scheme's (old Higher Geography 2013's marks rule moved over a page)", () => {
  const a = frame("c.i", 22, [[slot("num", null)], [slot("label", "c", CLEAR)], [slot("label", "c.i")], [text(90)], []], [21.6, 12, 31.2, 275.4, 59.56]);
  const b = frame("c.ii", 22, [[slot("num", null)], [slot("label", "c", CLEAR)], [slot("label", "c.ii")], [text(90)], []], [21.6, 12, 31.2, 282.4, 52.56]);
  widenLabels([a, b], style, "8.");
  const cols = (f: FrameIR) => (f.objects[0] as Extract<ObjIR, { t: "table" }>).cols;
  assert.ok(cols(a)[1]! > 12 && cols(a)[1] === cols(b)[1], `${cols(a)} ${cols(b)}`);
  assert.ok(Math.abs(cols(a)[3]! + cols(a)[1]! - 287.4) < 0.02 && Math.abs(cols(b)[3]! + cols(b)[1]! - 294.4) < 0.02);
});

test("label columns: a label outside the tables moves left between its frame's uprights (old Higher Mathematics 2013's rows' first strips)", () => {
  const up = (x: number): ObjIR => ({ ...base, t: "shape", k: "line", x, y: 0, w: 0, h: 18 } as ObjIR), label = slot("label", "b", 29.06);
  const f: FrameIR = { side: "ms", key: "b", w: 400, h: 30, regions: [{ doc: "x_2010_ms" as never, page: 0, rect: [0, 0, 600, 800], at: [0, 100], dy: 0 }], objects: [up(23.66), label, up(41.66)] } as FrameIR;
  widenLabels([f], style, "8.");
  assert.ok(label.x < 29.06 && label.x >= 23.66 + CLEAR - 0.01, `${label.x}`);
  assert.ok(label.x + layout.runWidth({ s: "(b)" } as never, style) + CLEAR <= 41.67, `${label.x}`);
});
