import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, type WorkerEnv } from "../../run/context.ts";
import { runStages } from "../../run/stages.ts";

const spin = (ms: number) => { const t = performance.now(); while (performance.now() - t < ms); };
const fakeEnv = (loadMs: number): WorkerEnv => ({
  names: () => { throw new Error("not used"); },
  doc: () => { spin(loadMs); return { doc: { pages: 1 } as never, ms: loadMs }; },
  measures: () => { throw new Error("not used"); },
  open: () => { throw new Error("not used"); },
});

test("context: nodes made once, own time without children or document loading, the failing node named", () => {
  const ctx = new QuestionContext(loadCourse("n5-design-and-manufacture"), "modern_2024_p1_q1", fakeEnv(20));
  let made = 0;
  const outer = () => ctx.node("outer", () => { spin(10); ctx.doc("modern_2024_paper"); return ctx.node("inner", () => { made++; spin(30); return 1; }) + 1; });
  assert.equal(outer(), 2);
  assert.equal(outer(), 2);
  assert.equal(made, 1);
  const own = Object.fromEntries(ctx.times);
  assert.ok(own.inner! >= 30 && own.outer! >= 10 && own.outer! < 25, JSON.stringify(own));   // (not the inner's 30, not the load's 20)
  assert.deepEqual([...ctx.docTimes], [["modern_2024_paper", 20]]);
  let tries = 0;
  assert.throws(() => ctx.node("bad", () => ctx.node("worse", () => { tries++; throw new Error("no"); })));
  assert.equal(ctx.failedAt, "worse");
  ctx.failedAt = null;                                            // (a later stage asking again: the error, not a second try)
  assert.throws(() => ctx.node("worse", () => { tries++; return 1; }), /no/);
  assert.deepEqual([tries, ctx.failedAt], [1, "worse"]);
});

test("stages: the spec stage on a real question; an unknown node's error becomes the stage's failure", () => {
  const course = loadCourse("n5-design-and-manufacture"), id = course.ids()[0]!;
  const env: WorkerEnv = { names: () => { throw new Error("not used"); }, doc: () => ({ doc: { pages: 99 } as never, ms: 0 }), measures: () => { throw new Error("not used"); }, open: () => { throw new Error("not used"); } };
  const [spec] = runStages(new QuestionContext(course, id, env), ["spec"]);
  assert.equal(spec!.ok, true);
  assert.ok(spec!.counts.regions! > 0);
  const broken: WorkerEnv = { ...env, doc: () => { throw new Error("no document"); } };
  const [bad] = runStages(new QuestionContext(course, id, broken), ["spec"]);
  assert.deepEqual([bad!.ok, bad!.failures[0]!.code, bad!.failures[0]!.message], [false, "thrown", "no document"]);
});
