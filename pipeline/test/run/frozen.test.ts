import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { ROOT } from "../../core/root.ts";

const index = (...args: string[]) => spawnSync(process.execPath, [path.join(ROOT, "pipeline", "run", "cli.ts"), "index", "--check", "--workers", "1", ...args], { encoding: "utf8" });

test("an earlier series' paper is frozen: named, it's refused, whatever the options (Higher Spanish 2016)", () => {
  const run = index("--course", "higher-spanish", "old_2016", "--accept-parts");
  assert.equal(run.status, 1);
  assert.match(run.stderr, /frozen.*higher-spanish old_2016/);
  assert.doesNotMatch(run.stdout, /1 tasks/);
});

test("a course's frozen papers are left out and counted, and its current ones indexed (Higher Spanish)", () => {
  const run = index("--course", "higher-spanish");
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /4 frozen papers left out/);
  assert.match(run.stdout + run.stderr, /index: 6 tasks/);
});
