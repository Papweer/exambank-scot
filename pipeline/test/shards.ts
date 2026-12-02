// The pipeline's unit tests in a few processes (docs/converter/run_and_tools.md, "Tests"): the test files split into
// SHARDS shards (node --test-shard), each run in one process (--test-isolation=none), side by side. A process a file
// spent most of the suite's CPU loading the same modules and documents again (251 s against 105 s, 25 s wall against
// 15). Each shard's output is printed whole as it ends; the exit code is 1 when any shard failed.
//   node pipeline/test/shards.ts [pattern]           (npm run test:pipeline; pattern: "pipeline/test/**/*.test.ts")

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";

const SHARDS = Math.max(1, Math.min(6, Math.floor(os.availableParallelism() / 2)));
const pattern = process.argv[2] ?? "pipeline/test/**/*.test.ts";
const t0 = performance.now(), totals = { tests: 0, pass: 0, fail: 0 };

const node = (args: string[]): Promise<{ code: number, text: string }> => new Promise((resolve) => {
  const child = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "pipe"] });
  const out: Buffer[] = [];
  child.stdout.on("data", (b: Buffer) => out.push(b));
  child.stderr.on("data", (b: Buffer) => out.push(b));
  child.on("close", (code) => resolve({ code: code ?? 1, text: Buffer.concat(out).toString("utf8") }));
});
const count = (text: string) => { for (const k of ["tests", "pass", "fail"] as const) totals[k] += Number(new RegExp(`^ℹ ${k} (\\d+)$`, "m").exec(text)?.[1] ?? 0); };

// The public repository leaves out the papers, the courses' indexes and reports, and the fonts, so many files cannot
// load there (a shard's files share one process, and one missing file stops them all). Without the fonts' metrics each
// file runs on its own, and one that fails on a missing left-out file is reported skipped, naming it.
const LEFT_OUT = /ENOENT[^\n]*?((?:site\/(?:fonts|data)|courses\/[^/\s'"]+\/(?:papers|index|reports)|shared\/(?:fonts|font_sources|booklet_reference))(?:\/[^\s'"]*)?)/;
let codes: number[], skipped = 0;
if (fs.existsSync("site/fonts/metrics.json")) {
  codes = await Promise.all(Array.from({ length: SHARDS }, (_, i) => node(["--test", "--test-isolation=none", `--test-shard=${i + 1}/${SHARDS}`, pattern])
    .then(({ code, text }) => { process.stdout.write(text); count(text); return code; })));
} else {
  const files = fs.globSync(pattern).sort(), queue = [...files];
  codes = [];
  await Promise.all(Array.from({ length: SHARDS }, async () => {
    for (let f; (f = queue.shift()); ) {
      const { code, text } = await node(["--test", f]), missing = LEFT_OUT.exec(text)?.[1];
      if (code && missing) { skipped++; process.stdout.write(`- ${f} skipped: needs ${missing}, which the public repository leaves out\n`); continue; }
      if (code) process.stdout.write(text);
      count(text); codes.push(code);
    }
  }));
}
process.stdout.write(`\n${SHARDS} shards: tests ${totals.tests}, pass ${totals.pass}, fail ${totals.fail}${skipped ? `, ${skipped} files skipped` : ""} in ${((performance.now() - t0) / 1000).toFixed(1)} s\n`);
process.exitCode = codes.some((c) => c !== 0) ? 1 : 0;
