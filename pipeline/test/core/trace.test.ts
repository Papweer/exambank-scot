import { test } from "node:test";
import assert from "node:assert/strict";
import { TRACING, trace, tracing } from "../../core/trace.ts";
import { chunks } from "../../text/chunks.ts";
import { buildRows } from "../../text/rows.ts";
import { page, width, word } from "../text/glyphs.ts";

const prime = () => page([{ c: "f", x: 10, y: 100 }, { c: "′", x: 14, y: 99.3, sz: 10 }, { c: "(", x: 17, y: 100 }]);

test("off, trace keeps nothing; tracing keeps a rule's events with their subjects and measures", () => {
  assert.equal(TRACING, false);
  trace("nobody.listens", [1]);
  const { value, events } = tracing(() => buildRows(prime()));
  assert.equal(value.n, 1);
  assert.deepEqual(events.map((e) => [e.rule, e.subjects]), [["rows.primes", ["test/0/g1"]]]);
  assert.ok(Math.abs(events[0]!.measured!.rise! - 0.7) < 1e-9);
  assert.equal(TRACING, false);
});

test("a selection keeps the events touching it; the census counts rules and their subjects", () => {
  assert.deepEqual(tracing(() => buildRows(prime()), { select: (s) => s.endsWith("/g0") }).events, []);
  const { census } = tracing(() => { buildRows(prime()); buildRows(prime()); }, { census: true });
  assert.deepEqual(Object.fromEntries(census), { "rows.primes": { events: 2, subjects: 1 } });
  const mine = tracing(() => buildRows(prime()), { census: true, select: (s) => s.endsWith("/g0") }).census;   // (a census of one
  assert.deepEqual(Object.fromEntries(mine), {});                                                             //  question's items)
});

test("a chunk cut says why: a label and a tab (docs/converter/1_reading.md, 'Chunks')", () => {
  const bullet = { c: "•", x: 100, y: 100, sz: 11, w: width("•", 11) }, pg = page([bullet, ...word("text", 100 + bullet.w + 11)]), ln = pg.lines();
  const ctx = { widest: 1.2, space: 0.28, vrules: [], strokes: [], starts: null, options: "ABCD", fonts: [{ family: "house" as const }] };
  const { events } = tracing(() => chunks(pg, ln.order.subarray(0, ln.start[1]), ctx));
  assert.deepEqual(events.map((e) => [e.rule, e.subjects[0]]), [["chunks.label", "test/0/g1"]]);
});
