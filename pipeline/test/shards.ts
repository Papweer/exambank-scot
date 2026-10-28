// The pipeline's unit tests in a few processes (docs/converter/run_and_tools.md, "Tests"): the test files split into
// SHARDS shards (node --test-shard), each run in one process (--test-isolation=none), side by side. A process a file
// spent most of the suite's CPU loading the same modules and documents again (251 s against 105 s, 25 s wall against
// 15). Each shard's output is printed whole as it ends; the exit code is 1 when any shard failed.
//   node pipeline/test/shards.ts [pattern]           (npm run test:pipeline; pattern: "pipeline/test/**/*.test.ts")

import { spawn } from "node:child_process";
import os from "node:os";

const SHARDS = Math.max(1, Math.min(6, Math.floor(os.availableParallelism() / 2)));
const pattern = process.argv[2] ?? "pipeline/test/**/*.test.ts";
const t0 = performance.now(), totals = { tests: 0, pass: 0, fail: 0 };

const shard = (i: number): Promise<number> => new Promise((resolve) => {
  const child = spawn(process.execPath, ["--test", "--test-isolation=none", `--test-shard=${i}/${SHARDS}`, pattern], { stdio: ["ignore", "pipe", "pipe"] });
  const out: Buffer[] = [];
  child.stdout.on("data", (b: Buffer) => out.push(b));
  child.stderr.on("data", (b: Buffer) => out.push(b));
  child.on("close", (code) => {
    const text = Buffer.concat(out).toString("utf8");
    process.stdout.write(text);
    for (const k of ["tests", "pass", "fail"] as const) totals[k] += Number(new RegExp(`^ℹ ${k} (\\d+)$`, "m").exec(text)?.[1] ?? 0);
    resolve(code ?? 1);
  });
});

const codes = await Promise.all(Array.from({ length: SHARDS }, (_, i) => shard(i + 1)));
process.stdout.write(`\n${SHARDS} shards: tests ${totals.tests}, pass ${totals.pass}, fail ${totals.fail} in ${((performance.now() - t0) / 1000).toFixed(1)} s\n`);
process.exitCode = codes.some((c) => c !== 0) ? 1 : 0;
