import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { ROOT } from "../../core/root.ts";

const index = (...args: string[]) => spawnSync(process.execPath, [path.join(ROOT, "pipeline", "run", "cli.ts"), "index", "--workers", "1", ...args], { encoding: "utf8" });

test("papers that have an index file are left alone, whatever the options (Higher Spanish)", () => {
  const run = index("--course", "higher-spanish", "--check", "--accept-parts");
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /index: 10 papers left alone/);
  assert.doesNotMatch(run.stdout + run.stderr, /tasks/);
});

test("a named paper is read again (old Higher Spanish 2017)", () => {
  const run = index("--course", "higher-spanish", "old_2017", "--check");
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout + run.stderr, /index: 1 task/);
  assert.doesNotMatch(run.stdout, /left alone/);
});
