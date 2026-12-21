// The website's tests (docs/site/testing.md): every tests/*.test.mjs in one process, sharing one served build.
//   node tests/run.mjs [WORD…]       (npm test runs them all)
// A WORD naming a file (practice, editor…) runs that file, any other the tests whose names hold it.
import { run } from "node:test";
import { spec } from "node:test/reporters";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const leftOut = ["site/data/courses.json", "site/fonts/metrics.json"].filter(f => !fs.existsSync(path.join(HERE, "..", f)));
if (leftOut.length) { console.log(`skipped: the website's tests need ${leftOut.join(" and ")}, which the public repository leaves out`); process.exit(0); }

const all = fs.readdirSync(HERE).filter(f => f.endsWith(".test.mjs")).sort();
const names = (w, f) => f.startsWith(`${w}.`) || f.startsWith(`${w}-`);
const words = process.argv.slice(2), named = words.filter(w => all.some(f => names(w, f)));
const files = named.length ? all.filter(f => named.some(w => names(w, f))) : all;
const patterns = words.filter(w => !named.includes(w));

const WAITS = /\b(waitForTimeout|setTimeout|setInterval|setDefaultTimeout)\b|\btimeout\s*:/;
const waiting = files.filter(f => !fs.readFileSync(path.join(HERE, f), "utf8").includes("old-site.mjs")).flatMap(f => fs.readFileSync(path.join(HERE, f), "utf8").split("\n")
  .flatMap((line, i) => WAITS.test(line) ? [`tests/${f}:${i + 1}: ${line.trim()}`] : []));
if (waiting.length) { console.error(`A test can't wait or set a timeout (docs/site/testing.md, "Writing a test"):\n${waiting.join("\n")}`); process.exit(1); }

// Each test running at once has a browser of its own, so the free memory limits them as well as the cores.
const GB_PER_JOB = 0.75;
const free = () => { try { return Number(/MemAvailable:\s+(\d+)/.exec(fs.readFileSync("/proc/meminfo", "utf8"))[1]) / 2 ** 20; } catch { return os.freemem() / 2 ** 30; } };
const JOBS = Number(process.env.JOBS) || Math.max(1, Math.min(6, Math.floor(os.availableParallelism() / 2), Math.floor(free() / GB_PER_JOB)));
process.env.BROWSERS = patterns.length ? 1 : JOBS;           // (how many site.mjs starts)
fs.rmSync(path.join(HERE, "out", "fail"), { recursive: true, force: true });

const t0 = performance.now();
const stream = run({ files: files.map(f => path.join(HERE, f)), isolation: "none", concurrency: JOBS, ...(patterns.length && { testNamePatterns: patterns }) });
stream.on("test:fail", () => { process.exitCode = 1; });
stream.on("end", () => process.stdout.write(`${files.length} files, ${JOBS} at a time, ${((performance.now() - t0) / 1000).toFixed(1)} s\n`));
stream.compose(spec).pipe(process.stdout);
