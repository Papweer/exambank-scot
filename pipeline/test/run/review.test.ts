import { test } from "node:test";
import assert from "node:assert/strict";
import { canonical } from "../../core/json.ts";
import { kindsOf, reviewEntry, sideDigest } from "../../run/review.ts";
import type { Report } from "../../run/stages.ts";

const q = { id: "modern_2024_p1_q1", source: { paper: "modern_2024_paper", ms: "modern_2024_ms" }, pieces: { stem: { objects: [] } }, ms: { q: { objects: [] } }, style: {}, ms_style: {} };
const ok = (stage: string): Report => ({ stage, ok: true, failures: [], counts: {} });
const checks = () => new Map(["coverage", "layout", "spacing", "structure", "reset", "maths"].map((s) => [s, ok(s)] as const));

test("review: a stage that threw (no side) is on both sides, as a reason and as malformed", () => {
  const reports = checks();
  reports.set("export", { stage: "export", ok: false, counts: {}, failures: [{ code: "thrown", message: "boom", at: "question" }] });
  const e = reviewEntry(q as never, {}, reports);
  for (const side of ["paper", "ms"]) {
    assert.ok(e.todo[side]!.why.includes("conversion failed in export at question: boom"), JSON.stringify(e.todo[side]));
    assert.deepEqual(e.todo[side]!.malformed, ["conversion failed in export at question: boom"]);
  }
});

test("review: a clean side has no reason but that it was not compared", () => {
  const e = reviewEntry(q as never, {}, checks());
  assert.deepEqual([e.todo.paper!.why, e.todo.paper!.malformed], [["not compared"], undefined]);
});

test("review: a figure's labels hold no side open on their own, but are named on a side something else does", () => {
  const figure = { ...q, pieces: { stem: { objects: [{ t: "group", role: "figure", id: "o1", x: 0, y: 0, w: 100, h: 50, children: [] }] } } };
  const work = { objects: { o1: { far: true, long: true } } }, compared = { frames: {}, objects: { n: 0, cleared: 0 } };
  const clean = reviewEntry(figure as never, work as never, checks(), compared).todo["paper"]!;
  assert.deepEqual([clean.why, clean.marks], [[], undefined]);
  const open = reviewEntry(figure as never, work as never, checks()).todo["paper"]!;
  assert.deepEqual(open.why, ["not compared", "figures: 1 with labels far off", "figures: 1 label of five words or more"]);
});

test("review: a maths reason names its formulas, LaTeX and measure, and marks each where the page sets it", () => {
  const withFormula = { ...q, ms_style: { size: 11, lf: 1.2, ps: 5.65, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 } },
    ms: { b: { objects: [{ t: "text", id: "o5", x: 10, y: 20, w: 200, h: 14, paras: [{ runs: [{ s: "v = " }, { tex: "({-}9\\cdot8)t" }] }] }] } } };
  const reports = checks();
  reports.set("maths", { stage: "maths", ok: false, counts: {}, failures: [{ code: "maths-place", side: "ms", piece: "b", text: "({-}9\\cdot8)t",
    measure: "drawn 1.11 times as wide; \"t\" -0.29 em along from where printed", message: "p2 [184,217,218,229] drawn 1.11 times as wide; \"t\" -0.29 em along from where printed" }] });
  const ms = reviewEntry(withFormula as never, {}, reports).todo.ms!;
  assert.ok(ms.why.includes("maths: 1 formula set off their print: ({-}9\\cdot8)t (drawn 1.11 times as wide; \"t\" -0.29 em along from where printed)"), JSON.stringify(ms.why));
  assert.equal(ms.marks?.length, 1);
  assert.equal(ms.marks![0]!.piece, "b");
  assert.ok(ms.marks![0]!.box[0]! > 10, `the formula's own box, after "v = ": ${ms.marks![0]!.box}`);
});

test("review: a re-set side's re-broken paragraphs and shrunk labels are reasons, marked; with none and nothing found it is cleared", () => {
  const withText = { ...q, ms_style: { size: 11, lf: 1.2, ps: 5.65, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 } },
    ms: { q: { objects: [{ t: "text", id: "o3", x: 0, y: 0, w: 100, h: 14, paras: [{ runs: [{ s: "Answer" }] }] },
      { t: "text", id: "o4", x: 0, y: 20, w: 40, h: 10, paras: [{ runs: [{ s: "label" }] }] }] } } };
  const e = reviewEntry(withText as never, { reset: { ms: { rebroken: ["o3"], shrunk: ["o4"], squeezed: [], overlaps: [] } } }, checks());
  assert.equal(e.reset.ms, true);
  assert.ok(e.todo.ms!.why.includes("re-set: 1 paragraph re-broken"), JSON.stringify(e.todo.ms!.why));
  assert.ok(e.todo.ms!.why.includes("re-set: 1 label shrunk to fit"), JSON.stringify(e.todo.ms!.why));
  assert.deepEqual(e.todo.ms!.marks?.map((m) => m.title), ["re-set: this paragraph was re-broken", "re-set: this label was shrunk to fit"]);
  const same = reviewEntry(withText as never, { reset: { ms: { rebroken: [], shrunk: [], squeezed: [], overlaps: [] } } }, checks(), { frames: {} });
  assert.equal(same.reset.ms, false);
  assert.deepEqual([same.todo.ms!.why, same.todo.ms!.malformed], [[], undefined]);
});

test("review: a structure failure is malformed; once compared, the maths check's look gives way to the comparison's", () => {
  const reports = checks();
  reports.set("structure", { stage: "structure", ok: false, counts: {}, failures: [{ code: "sheets", side: "paper", message: "names supplementary sheet 4, which the paper lacks" }] });
  reports.set("maths", { stage: "maths", ok: false, counts: {}, failures: [{ code: "maths-look", side: "paper", piece: "stem", text: "x^{2}", measure: "drawn unlike", message: "p1 [0,0,1,1] drawn unlike" },
    { code: "maths-compile", side: "paper", piece: "stem", text: "\\frac{", measure: "does not compile", message: "p1 [0,0,1,1] does not compile" }] });
  const compared = { frames: {} };
  const paper = reviewEntry(q as never, {}, reports, compared).todo.paper!;
  assert.deepEqual(paper.malformed, ["names supplementary sheet 4, which the paper lacks"]);
  assert.ok(!paper.why.some((w) => w.startsWith("maths: 1 formula drawn unlike")), JSON.stringify(paper.why));
  assert.ok(paper.why.some((w) => w.startsWith("maths: 1 formula not compiling")), JSON.stringify(paper.why));
  const uncompared = reviewEntry(q as never, {}, reports).todo.paper!;
  assert.ok(uncompared.why.some((w) => w.startsWith("maths: 1 formula drawn unlike their print: x^{2}")), JSON.stringify(uncompared.why));
});

test("review: a question as converted and as read back from its file (keys sorted) give one review entry, its marks in one order", () => {
  const text = (id: string) => ({ t: "text", id, x: 0, y: 0, w: 50, h: 14, paras: [{ runs: [{ s: "0·5" }] }] });
  const converted = { ...q, pieces: { stem: { objects: [text("o1")] }, a: { objects: [text("o2")] } } };
  const work = { objects: { o1: { raised: true }, o2: { raised: true } } };
  const read = JSON.parse(canonical(converted)), e = reviewEntry(converted as never, work as never, checks());
  assert.deepEqual(e.todo.paper!.marks?.map((m) => m.piece), ["a", "stem"]);
  assert.deepEqual(reviewEntry(read as never, work as never, checks()), e);
});

test("review: the side digest sees a rule lost or thickened, and a shape's stroke, not sub-point noise", () => {
  const table = (rules: unknown, x = 0) => ({ ...q, pieces: { a: { objects: [{ t: "table", id: "o1", x, y: 0, cols: [50, 50], rows: [14], cells: [], rules, stroke: 0.5 },
    { t: "shape", id: "o2", k: "line", x: 0, y: 20, w: 100, h: 0, stroke: 0.5 }] } } });
  const ruled = { h: [[0, 0, 2], [1, 0, 2]], v: [[0, 0, 1], [1, 0, 1], [2, 0, 1]] };
  const d = sideDigest(table(ruled) as never, "paper");
  assert.equal(sideDigest(table(ruled, 0.3) as never, "paper"), d);
  assert.notEqual(sideDigest(table({ ...ruled, h: [[1, 0, 2]] }) as never, "paper"), d);
  assert.notEqual(sideDigest(table({ ...ruled, v: [[0, 0, 1], [1, 0, 1, 2], [2, 0, 1]] }) as never, "paper"), d);
  const thick = table(ruled);
  (thick.pieces.a.objects[1] as { stroke: number }).stroke = 2;
  assert.notEqual(sideDigest(thick as never, "paper"), d);
});

test("review: a side's digest moves with its parts' marks, the key, a formula's settings and the style its runs read, not the rest", () => {
  const side = (extra: object, runs: object[] = [{ s: "x" }], style: object = { size: 11, lf: 1.2, ps: 5, sub: { size: 0.67, down: 0.25 } }) => sideDigest({ ...q,
    parts: [{ label: "a", marks: 2 }], answer: "B", style, pieces: { stem: { objects: [{ id: "o1", t: "text", x: 0, y: 0, paras: [{ runs }] }] } }, ...extra } as never, "paper");
  const base = side({});
  assert.notEqual(side({ parts: [{ label: "a", marks: 3 }] }), base);
  assert.notEqual(side({ answer: "C" }), base);
  assert.notEqual(side({}, [{ tex: "x=1", rel: 0.2 }]), side({}, [{ tex: "x=1", rel: 0.3 }]));
  assert.equal(side({}, [{ s: "x" }], { size: 11, lf: 1.2, ps: 5, sub: { size: 0.6, down: 0.25 } }), base);   // (no subscript: its style unread)
  assert.notEqual(side({}, [{ s: "2", sub: 1 }], { size: 11, lf: 1.2, ps: 5, sub: { size: 0.6, down: 0.25 } }), side({}, [{ s: "2", sub: 1 }]));
});

test("review: a reason's kind holds through its measures and quoted words, a new kind differs", () => {
  assert.deepEqual(kindsOf(['look: "x2" drawn 1.5 pt below its print']), kindsOf(['look: "y7" drawn 2.25 pt below its print']));
  assert.notDeepEqual(kindsOf(['look: "x2" drawn 1.5 pt below its print']), kindsOf(['look: "x2" drawn heavier than printed (1.4× its ink)']));
  assert.equal(kindsOf(["a 1", "a 2"]).length, 1);
});
