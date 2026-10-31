import { test, before } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { mathsCheck, unsound } from "../../checks/maths.ts";
import { startMathJax } from "../../maths/mathjax.ts";
import { mathsMisses } from "../../maths/run.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimedSides } from "../../structure/region.ts";
import { clearMaths } from "../../../site/js/core/maths.js";

before(async () => { await startMathJax(); mathsMisses(); clearMaths(); });   // (as a convert worker readies a formula course)

const CODES = new Set(["maths-compile", "maths-structure", "maths-place", "maths-look", "maths-fine", "maths-malformed", "maths-split"]);

test("maths: every formula of a question's sides checked, each failure its side, piece, LaTeX and place (AH Mathematics 2025 Q7: two scheme pages, formulas read from a picture)", () => {
  const ctx = new QuestionContext(loadCourse("ah-mathematics"), "modern_2025_p2_q7", workerEnv());
  const formulas = [...claimedSides(ctx)].reduce((n, s) => n + s.formulas.length, 0), r = mathsCheck(ctx);
  assert.ok(formulas > 10);
  assert.equal(r.counts.formulas, formulas);
  assert.equal(r.counts.failing, r.failures.filter((f) => f.code !== "maths-malformed" && f.code !== "maths-split").length);
  for (const f of r.failures) {
    assert.ok(CODES.has(f.code), f.code);
    assert.ok((f.side === "paper" || f.side === "ms") && f.piece && f.text, JSON.stringify(f));
    assert.match(f.message, /^p\d+ \[\d+,\d+,\d+,\d+\] /);
  }
});

test("maths: a course without formulas (course.json formulas: false) checks none", () => {
  const ctx = new QuestionContext(loadCourse("n5-graphic-communication"), "modern_2016_p1_q4", workerEnv());
  assert.deepEqual(mathsCheck(ctx), { failures: [], counts: { formulas: 0, failing: 0 } });
});

test("a formula's tree: a script needs a base; brackets pair (the Mathematics courses' misreadings)", () => {
  const g = (c: string) => ({ kind: "g", c }) as never, row = (...atoms: object[]) => ({ k: "row", atoms }) as never, at = (c: string, more = {}) => ({ base: g(c), ...more });
  assert.deepEqual(unsound(row(at("("), at("x"), at(")"))), { noBase: false, unpaired: 0 });
  assert.deepEqual(unsound(row(at("a"), at(")"))), { noBase: false, unpaired: 1 });                  // ("(1 +" in the text)
  assert.deepEqual(unsound(row(at("("), at("z"), at("("))), { noBase: false, unpaired: 2 });         // (|z| read as brackets)
  assert.deepEqual(unsound(row(at("U", { presup: row(at("2")) }))), { noBase: false, unpaired: 0 });   // (a nuclide)
  assert.deepEqual(unsound(row(at("0", { presup: row(at("2")) }))), { noBase: true, unpaired: 0 });
});

