// A test worker for pool.test.ts: the pool's protocol with synthetic tasks.
import { serveTasks } from "../../run/worker.ts";

serveTasks({
  ok: (task) => ({ n: Number(task.key) }),
  slow: async (task, at) => { at("sleeping"); await new Promise((r) => setTimeout(r, 50)); return { n: Number(task.key) }; },
  spin: (_task, at) => { at("spinning"); for (;;) { /* (a task that never ends: the watchdog's) */ } },
  fail: () => { throw new Error("a deliberate failure"); },
  die: () => { process.exit(3); },
});
