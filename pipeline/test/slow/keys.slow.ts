// (slow, opt-in: npm run test:slow; run it at every index landing) A second reading of every multiple-choice key (audit
// ; , group C): a multiple-choice question has no scheme pieces, so after the index
// nothing draws or compares its letter, and a convert-time check would read the same index. Here each scheme's words
// come from pdftotext -layout instead: on the pages printing most question numbers, a number and a letter on a line
// ("12  C", "12. (C)", or a coded "1.12 C"), each against the index file's key. A key read as one letter and another
// than the index's fails; one not read, or read as several letters, is left (89 of 4,504 on 2026-11-03, all agreeing
// where read). Needs pdftotext (poppler-utils).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { allCourses, loadCourse } from "../../core/course.ts";
import { readIndex } from "../../index/write.ts";

const run = promisify(execFile);
const PAIR = /(?<![\d.·\w])(\d{1,2})(?:\.|\s*\)|)\s{1,60}\(?([A-Ea-e])(?:\)|\.)?(?=\s|$)/g;
const CODED = /(?<!\d)(\d)\.(\d{2})\s+([A-E])(?=\s|$)/g;   // (a coded number: "1.12 C" is question 12)
const PAGES = 6;                    // the pages printing most question numbers a key is read from

/** each wanted question's letters as the scheme's text prints them */
function read(text: string, want: ReadonlySet<number>): Map<number, Set<string>> {
  const pages = text.split("\f").map((pg) => {
    const got = new Map<number, string[]>(), add = (n: number, c: string) => got.set(n, [...(got.get(n) ?? []), c.toUpperCase()]);
    for (const line of pg.split("\n")) {
      for (const m of line.matchAll(CODED)) if (m[1] === "1" && want.has(Number(m[2]))) add(Number(m[2]), m[3]!);
      for (const m of line.matchAll(PAIR)) if (want.has(Number(m[1]))) add(Number(m[1]), m[2]!);
    }
    return got;
  });
  const key = new Map<number, Set<string>>();
  for (const got of [...pages].sort((a, b) => b.size - a.size).slice(0, PAGES)) {
    if (got.size < Math.max(3, want.size / 4)) continue;
    for (const [n, cs] of got) for (const c of cs) (key.get(n) ?? key.set(n, new Set()).get(n)!).add(c);
  }
  return key;
}

test("keys: every multiple-choice key the scheme's text prints as one letter is the index's", { timeout: 600_000 }, async () => {
  const jobs: { course: string; paper: string; pdf: string; key: Map<number, string> }[] = [];
  for (const c of allCourses()) {
    const course = loadCourse(c);
    for (const paper of course.papers()) {
      const file = readIndex(course, paper);
      if (!file?.key.length || !file.sources.ms) continue;
      jobs.push({ course: c, paper, pdf: course.pdf(file.sources.ms as never), key: new Map(file.key.map(([n, a]) => [Number(n), a])) });
    }
  }
  const differ: string[] = [];
  let agree = 0, unread = 0;
  for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(async (j) => {
    const { stdout } = await run("pdftotext", ["-layout", j.pdf, "-"], { maxBuffer: 64 << 20 });
    const got = read(stdout, new Set(j.key.keys()));
    for (const [n, a] of j.key) {
      const cs = got.get(n);
      if (!cs || cs.size > 1) unread++;
      else if (cs.has(a)) agree++;
      else differ.push(`${j.course} ${j.paper} question ${n}: the index's key ${a}, the scheme prints ${[...cs][0]}`);
    }
  }));
  process.stdout.write(`keys: ${jobs.length} schemes, ${agree} agree, ${unread} not read as one letter, ${differ.length} differ\n`);
  assert.ok(agree > 0);
  assert.deepEqual(differ, []);
});
