import { test } from "node:test";
import assert from "node:assert/strict";
import { Pool } from "../../run/pool.ts";
import type { Result, Task } from "../../run/worker.ts";

const task = (kind: string, key: string, cost = 1): Task => ({ kind, course: "test", key, docs: [key], cost });

test("a pool of 2 runs every task; a spinning task times out, a failure and a dying worker are recorded", async () => {
  const pool = new Pool({ workers: 2, script: new URL("./worker.fixture.ts", import.meta.url), limits: { spin: 1 } });
  const tasks = [...Array.from({ length: 16 }, (_, i) => task(i % 2 ? "ok" : "slow", String(i))),
    task("spin", "spin", 100), task("fail", "fail", 50), task("die", "die", 50), task("nothing", "unknown", 0)];
  const results = new Map<string, Result>();
  const progress: string[] = [];
  try {
    await pool.run(tasks, (r) => results.set(r.key, r), (key, node) => progress.push(`${key}:${node}`));
    assert.equal(results.size, 20);
    for (let i = 0; i < 16; i++) assert.deepEqual([results.get(String(i))!.ok, results.get(String(i))!.detail], [true, { n: i }]);
    assert.deepEqual(results.get("spin")!.error, { code: "timeout", message: "over 1 s in spinning", at: "spinning" });
    assert.equal(results.get("fail")!.error!.code, "thrown");
    assert.match(results.get("die")!.error!.message, /the worker died/);
    assert.equal(results.get("unknown")!.error!.code, "bad-input");
    assert.ok(progress.includes("spin:spinning"));
    // (the pool is whole again: a second run on the same workers)
    const again = new Map<string, Result>();
    await pool.run([task("ok", "7"), task("ok", "8")], (r) => again.set(r.key, r));
    assert.equal(again.size, 2);
  } finally {
    await pool.close();
  }
});

test("a pool starts no more workers than its tasks need, and grows with them", async () => {
  const pool = new Pool({ workers: 4, script: new URL("./worker.fixture.ts", import.meta.url) });
  try {
    const got: string[] = [];
    await pool.run([task("ok", "1")], (r) => got.push(r.key));
    assert.deepEqual([got, pool.most], [["1"], 1]);
    await pool.run(Array.from({ length: 6 }, (_, i) => task("slow", String(i))), (r) => got.push(r.key));
    assert.deepEqual([got.length, pool.most], [7, 4]);
  } finally {
    await pool.close();
  }
});
