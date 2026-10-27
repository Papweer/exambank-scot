import { test } from "node:test";
import assert from "node:assert/strict";
import { LOOKAHEAD, order, Queue } from "../../run/scheduler.ts";
import type { Task } from "../../run/worker.ts";

const task = (key: string, cost: number, docs: string[] = []): Task => ({ key, cost, docs } as unknown as Task);

test("scheduler: costliest first, ties by key; a worker takes, among the next few, the task whose documents it holds most of", () => {
  assert.deepEqual(order([task("b", 1), task("a", 1), task("c", 5)]).map((t) => t.key), ["c", "a", "b"]);
  const q = new Queue([task("big", 9, ["p1"]), task("x", 3, ["p2"]), task("y", 2, ["p2", "m2"])]);
  q.add(task("mid", 5, ["p3"]));
  assert.equal(q.size, 4);
  assert.equal(q.next(() => false)?.key, "big");                  // (nothing held: the costliest)
  assert.equal(q.next((d) => d === "p2" || d === "m2")?.key, "y");   // (the one whose documents it holds most of)
  assert.equal(q.next(() => false)?.key, "mid");
  assert.equal(q.next(() => false)?.key, "x");
  assert.equal(q.next(() => false), undefined);
  const far = new Queue([...Array.from({ length: LOOKAHEAD }, (_, i) => task(`t${i}`, 100 - i)), task("held", 1, ["d"])]);
  assert.equal(far.next((d) => d === "d")?.key, "t0");            // (past the lookahead: not reached for)
});
