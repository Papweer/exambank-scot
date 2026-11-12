import { before, test } from "node:test";
import assert from "node:assert/strict";
import { assembleQuestion, readingOrder } from "../../assemble/question.ts";
import type { ObjIR } from "../../assemble/ir.ts";
import type { ExportFrame, ExportObj, ExportQuestion, Work } from "../../assemble/exported.ts";
import { canonical } from "../../core/json.ts";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { STAGES } from "../../run/stages.ts";
import { startMathJax } from "../../maths/mathjax.ts";
import { walk } from "../../../site/js/core/frame.js";

const env = workerEnv(), course = loadCourse("n5-design-and-manufacture");
before(startMathJax);                               // (a formula course's questions: a convert worker's readying)
const written = (id: string, c = course): { q: ExportQuestion; work: Work } => {
  const { question, work } = assembleQuestion(new QuestionContext(c, id as never, env));
  return { q: question, work };
};
/** the question's frames by the work file's key, in the export's order */
const framesOf = (q: ExportQuestion): [string, ExportFrame][] => [
  ...Object.entries(q.pieces).map(([k, f]) => [`paper/${k}`, f] as const), ...Object.entries(q.ms ?? {}).map(([k, f]) => [`ms/${k}`, f] as const),
  ...(q.ms_head ? [["ms/head", q.ms_head] as const] : []),
].flatMap(([k, f]) => (f.same === undefined ? [[k, f] as [string, ExportFrame]] : []));
const objects = (f: ExportFrame): ExportObj[] => [...walk(f.objects)].map(([o]) => o);

test("the writer: ids dense and unique over both sides, each object with its work entry", () => {
  const { q, work } = written("modern_2024_p1_q2");
  const ids = framesOf(q).flatMap(([, f]) => objects(f)).flatMap((o) => (o.id ? [o.id] : []));
  assert.ok(ids.length > 3);
  assert.equal(new Set(ids).size, ids.length, "an id written twice");
  assert.deepEqual(ids.map((id) => Number(id.slice(1))).sort((a, b) => a - b), ids.map((_, i) => i + 1));
  for (const id of ids) assert.ok(work.objects[id], `no work entry for ${id}`);
});

test("the writer: each frame's objects stand in one of its regions, and its planes are kept region by region", () => {
  const { q, work } = written("modern_2024_p1_q2");
  for (const [key, f] of framesOf(q)) {
    assert.equal(work.planes[key]?.length, f.source.length, key);
    for (const o of objects(f)) if (o.id) assert.ok(work.objects[o.id]!.region < f.source.length, `${key} ${o.id}`);
  }
});

test("the writer: each side's face and style go with it, and a scheme's own style with the scheme", () => {
  const { q, work } = written("modern_2024_p1_q2");
  assert.equal(typeof work.face.paper?.house, "boolean");
  assert.ok(q.style && q.ms_style && work.face.ms);
  assert.deepEqual(q.source.paper, "modern_2024_paper");
});

test("the writer: a question written twice is the same bytes, figures' files apart (the export digest stands on it)", () => {
  const a = written("modern_2024_p1_q2"), b = written("modern_2024_p1_q2");
  assert.equal(canonical(a.q), canonical(b.q));
  assert.equal(canonical(a.work), canonical(b.work));
});

test("the writer: a re-set side's report names objects of the question", () => {
  const { q, work } = written("modern_2024_p1_q2"), known = new Set(framesOf(q).flatMap(([, f]) => objects(f)).flatMap((o) => (o.id ? [o.id] : [])));
  for (const r of Object.values(work.reset ?? {})) for (const id of [...r.rebroken, ...r.shrunk, ...r.overflow, ...r.squeezed]) assert.ok(known.has(id), id);
});

test("the export stage: a part merged into another piece is written as { same }, holding nothing, and counted so", () => {
  const ctx = new QuestionContext(loadCourse("n5-graphic-communication"), "modern_2024_p1_q2" as never, env);
  const { question } = assembleQuestion(ctx), frames = [...Object.values(question.pieces), ...Object.values(question.ms ?? {})];
  assert.ok(frames.some((f) => f.same !== undefined && f.objects === undefined));
  const out = STAGES.export!(ctx);
  assert.deepEqual(out.failures, []);
  assert.ok(out.counts.objects! > 0);
});

test("texts on one printed line read left to right, whatever their boxes' tops (Higher Mathematics 2016 Q12's h(x), its box above its line's)", () => {
  const text = (x: number, y: number, base: number) => ({ t: "text", x, y, w: 20, h: 12, printed: { page: 1, region: 0, box: [0, 0, 0, 0] }, paras: [], src: { x, y, lines: [{ x0: x, x1: x + 20, top: y, bottom: y + 12, base, right: null }] } }) as unknown as ObjIR;
  const words = text(10, 21, 30), formula = text(40, 19, 30.4), more = text(70, 21, 30), below = text(10, 40, 50);
  assert.deepEqual(readingOrder([below, more, formula, words], 12), [words, formula, more, below]);
});

test("re-set: a line's room runs on past its rider, which moves with it (old Higher Mathematics 2012 MS Q1's \"64 − 208 = −144\" then \"✓ •6\", a bold tick level by its baseline)", () => {
  const { work } = written("old_higher_2012_p2_q1", loadCourse("higher-mathematics"));
  assert.deepEqual(work.reset?.ms?.overflow ?? [], []);
  assert.deepEqual(work.reset?.ms?.overlaps ?? [], []);
});

test("re-set: an old paper's answer line set after its word moves onto the grid with it (old Higher Biology 2012 Q15's \"Explanation\" and its bar)", () => {
  const { work } = written("old_higher_2012_p2_q15", loadCourse("higher-biology"));
  assert.deepEqual(work.reset?.paper?.overlaps ?? [], []);
});

test("re-set: a text's room is its farthest line's, never a short first line's column edge (old Higher Mathematics 2008 MS Q1's \"Cave\" note, its heading its first line)", () => {
  const { work } = written("old_higher_2008_p2_q1", loadCourse("higher-mathematics"));
  assert.deepEqual(work.reset?.ms?.overlaps ?? [], []);
});

test("patches: a box ruled as no table leaves its rules to the figure (revised Higher Human Biology 2014 Q5's pedigree, its 1–2 line drawn)", () => {
  const { q, work } = written("revised_higher_2014_p2_q5", loadCourse("higher-human-biology"));
  assert.equal(work.corrections, undefined);
  assert.ok(!objects(q.pieces.stem as ExportFrame).some((o) => o.t === "table"));
});

test("patches: a rule added is drawn in the row whose region holds the box (old AH Mathematics 2012 MS Q16 (b)'s marks column)", () => {
  const { q, work } = written("old_ah_2012_p1_q16", loadCourse("ah-mathematics"));
  assert.equal(work.corrections, undefined);
  assert.ok(objects(q.ms!.b as ExportFrame).some((o) => o.t === "shape" && o.k === "line" && (o.h ?? 0) > 150));
});

test("patches: what a box moves the comparison judges where it moved to (AH Mechanics 2021 MS Q14's \"ALTERNATIVE SOLUTION\" box, moved onto its table)", () => {
  const { q, work } = written("modern_2021_p1_q14", loadCourse("ah-mathematics-of-mechanics"));
  assert.equal(work.corrections, undefined);
  const word = objects(q.ms!.b as ExportFrame).find((o) => o.t === "text" && (o.paras ?? []).some((p) => p.runs.some((r) => r.s?.includes("ALTERNATIVE"))))!;
  const w = work.objects[word.id!]!;
  assert.ok(w.box![1]! > 70 && w.lb![1]! > 70);   // (printed at 42.6 pt on its page, moved 32.64 pt down)
});

test("a figure's Times texts within it take sqa-serif with its labels (old Higher Biology 2007 Q30's table read as a figure: \"42\" as \"39\", \"1 × 10\" with Symbol's ×)", () => {
  const { q } = written("old_higher_2007_p1_q30", loadCourse("higher-biology"));
  const runs = objects(q.pieces.stem as ExportFrame).flatMap((o) => (o.t === "text" ? (o.paras ?? []).flatMap((p) => p.runs) : []));
  for (const s of ["39", "42", "380", "1480", "1 × 10"]) assert.equal(runs.find((r) => r.s === s)?.font, "serif", s);
  assert.equal(runs.find((r) => r.s?.startsWith("The time taken"))?.font, undefined);   // (the body keeps the house face)
});
