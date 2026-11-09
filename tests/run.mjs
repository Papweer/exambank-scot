// The website's tests (docs/site/overview.md, "Tests"): every tests/*.test.mjs in one process, so one served build and one
// browser serve them all, JOBS of them at a time (default: a quarter of the cores, at most 4), each browser test in a
// context of its own.
//   node tests/run.mjs [WORD…]       (npm test runs it whole)
// A WORD naming a file (editor, builder…) runs that file's tests, any other the tests whose names hold it. The run fails
// when any test does, and a failed browser test's screen is in tests/out/fail/. A test timing out (a wait on the page
// never met, or the test past its time) stops the whole run there: one timing out mostly means all will.
import { run } from "node:test";
import { spec } from "node:test/reporters";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const all = fs.readdirSync(HERE).filter(f => f.endsWith(".test.mjs")).sort();
const words = process.argv.slice(2), named = words.filter(w => all.some(f => f.startsWith(`${w}.`) || f.startsWith(`${w}-`)));
const files = named.length ? all.filter(f => named.some(w => f.startsWith(`${w}.`) || f.startsWith(`${w}-`))) : all;
const patterns = words.filter(w => !named.includes(w));
const JOBS = Number(process.env.JOBS) || Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 4)));
fs.rmSync(path.join(HERE, "out", "fail"), { recursive: true, force: true });

const t0 = performance.now();
const stream = run({ files: files.map(f => path.join(HERE, f)), isolation: "none", concurrency: JOBS, ...(patterns.length && { testNamePatterns: patterns }) });
const took = () => `${((performance.now() - t0) / 1000).toFixed(1)} s`;
const TIMEOUT = /Timeout \d+ms exceeded|^waited for |timed out after/;
const failed = [];
let stopping = false;
stream.on("test:fail", async ({ name, details }) => {
  if (details?.type === "suite") return;
  process.exitCode = 1;
  const why = details?.error?.cause?.message ?? details?.error?.message ?? "";
  failed.push(`✖ ${name}\n  ${why.split("\n").slice(0, 4).join("\n  ")}`);
  if (stopping || !TIMEOUT.test(why)) return;
  stopping = true;                                          // (the reporter's list of failures never comes: said here)
  process.stdout.write(`\n${failed.join("\n")}\nStopped at the first test timing out, after ${took()}.\n`);
  (await import("./site.mjs")).stopServing();              // (loaded by the tests already: importing it here first would put its
  process.exit(1);                                          //  closing hook outside their run; the browsers end with the process)
});
stream.on("end", () => process.stdout.write(`${files.length} files, ${JOBS} at a time, ${took()}\n`));
stream.compose(spec).pipe(process.stdout);
