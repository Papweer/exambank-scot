import { test } from "node:test";
import assert from "node:assert/strict";

const { course, entries, key, marked, noteOf, sidesOf, stateOf, tally } = await import(new URL("../../../tools/devsite/queue.js", import.meta.url).href);

const side = (why: string[] = [], more = {}) => ({ why, ...more });
const item = (id: string, todo: object, more = {}) => ({ id, paper: "modern_2020_paper", reset: {}, todo, ...more });
const FILTERS = { status: "", checks: "", side: "", doubt: "", series: "", reset: false, q: "" };
const listed = (f: object, kept = new Set<string>()) => entries({ ...FILTERS, ...f }, kept).map((e: { it: { id: string }; s: string | null }) => (e.s ? `${e.it.id}:${e.s}` : e.it.id));

function load() {
  const parts = { type: "written", parts: [{ label: "a", marks: 2, topic: "T", challenging: false }] };
  Object.assign(course, {
    id: "c",
    items: [
      item("modern_2020_p1_q1", { paper: side() }, { type: "mcq" }),                                         // (cleared; multiple choice)
      item("modern_2020_p2_q1", { paper: side(["look: 1 word"]), ms: side() }),                              // (a paper to look at)
      item("modern_2020_p2_q2", { paper: side(["look"], { malformed: ["look"] }), ms: side(["look"], { verdict: "changed" }) }),
      item("modern_2020_p2_q3", { paper: side(["look"]), ms: side(["look"]) }),
    ],
    verdicts: { "modern_2020_p2_q2:ms": { status: "ok", note: "an earlier note" }, "modern_2020_p2_q3:paper": { status: "ok" }, "modern_2020_p2_q3:ms": { status: "wrong", note: "a note" } },
    index: Object.fromEntries(["modern_2020_p2_q1", "modern_2020_p2_q2"].map((id) => [id, { source: { label: `Higher 2020 Paper 2 Q${id.at(-1)}` }, ...parts }])),
    reports: { "modern_2020_p2_q2:a": [{ year: 2020, band: "some" }] }, series: [],
  });
}

test("review queue: each side stands in one state, and the labels wait for a verdict", () => {
  load();
  const [mcq, q1, q2, q3] = course.items;
  assert.deepEqual(sidesOf(mcq), ["paper"], "multiple choice: no scheme, and not in the dataset no labels");
  assert.deepEqual(sidesOf(q1), ["paper", "ms", "labels"]);
  assert.equal(stateOf(mcq, "paper"), "cleared");
  assert.equal(stateOf(q1, "paper"), "open");
  assert.equal(stateOf(q1, "labels"), "open", "nothing clears a labels side");
  assert.equal(stateOf(q2, "ms"), "changed", "a verdict that no longer holds, whatever it said");
  assert.equal(stateOf(q3, "paper"), "ok");
  assert.equal(stateOf(q3, "ms"), "wrong");
});

test("review queue: a side changed since its verdict opens its note box empty, the earlier note judged what showed before", () => {
  load();
  const [, , q2, q3] = course.items;
  assert.equal(noteOf(q2, "ms"), "");
  assert.equal(noteOf(q3, "ms"), "a note");
  q2.todo.ms.verdict = "holds";
  assert.equal(noteOf(q2, "ms"), "an earlier note", "judged again: its own note");
});

test("review queue: the tally counts the conversion's sides only, what is malformed only while it is to look at", () => {
  load();
  assert.deepEqual(tally(), { sides: 7, ok: 1, wrong: 1, cleared: 2, open: 2, changed: 1, malformed: 1 });
  course.verdicts["modern_2020_p2_q2:paper"] = { status: "ok" };
  assert.equal(tally().malformed, 0);
});

test("review queue: to look at leaves the labels out unless asked for by side", () => {
  load();
  const conversion = ["modern_2020_p2_q1:paper", "modern_2020_p2_q2:paper", "modern_2020_p2_q2:ms"];
  assert.deepEqual(listed({ status: "look" }), conversion);
  assert.deepEqual(listed({ status: "look", side: "labels" }), ["modern_2020_p2_q1:labels", "modern_2020_p2_q2:labels"]);
  assert.deepEqual(listed({ status: "look", side: "ms" }), ["modern_2020_p2_q2:ms"]);
});

test("review queue: a verdict on labels is listed under its status with the rest", () => {
  load();
  course.verdicts["modern_2020_p2_q1:labels"] = { status: "wrong" };
  assert.deepEqual(listed({ status: "wrong" }), ["modern_2020_p2_q1:labels", "modern_2020_p2_q3:ms"]);
});

test("review queue: filters", () => {
  load();
  assert.equal(listed({}).length, 4, "no filter by side: a question each");
  assert.deepEqual(listed({ checks: "malformed" }), ["modern_2020_p2_q2:paper"]);
  assert.deepEqual(listed({ status: "changed" }), ["modern_2020_p2_q2:ms"]);
  assert.deepEqual(listed({ side: "labels", doubt: "reports" }), ["modern_2020_p2_q2:labels"]);
  assert.deepEqual(listed({ q: "q2 paper" }), ["modern_2020_p2_q2"], "every word, in the id or the label");
  assert.deepEqual(listed({ q: "2020 q3" }), ["modern_2020_p2_q3"]);
});

test("review queue: a side judged stays listed until the filters change, so it can be gone back to", () => {
  load();
  const [, q1] = course.items, k = key(q1, "paper");
  course.verdicts[k] = { status: "ok" };
  assert.ok(!listed({ status: "look" }).includes(k));
  assert.ok(listed({ status: "look" }, new Set([k])).includes(k));
});

test("review queue: a multiple-choice question, or a written one not split, is one part", () => {
  assert.deepEqual(marked({ type: "mcq", marks: 1, topics: ["T", "T2", "SKILLS.s"], parts: [] }).map((p: { label: string; topic: string; secondary_topics?: string[]; skills: string[] }) => [p.label, p.topic, p.secondary_topics, p.skills]), [["q", "T", ["T2"], ["SKILLS.s"]]]);
  assert.deepEqual(marked({ type: "written", parts: [{ label: "a", marks: 2 }, { label: "b", marks: null }] }).map((p: { label: string }) => p.label), ["a"]);
});
