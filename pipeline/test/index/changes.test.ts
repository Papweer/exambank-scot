import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadCourse, type Course } from "../../core/course.ts";
import { indexChanges } from "../../index/changes.ts";
import { openDoc } from "../../index/open.ts";
import { indexPaper, treeChanges } from "../../index/run.ts";
import { readIndex, type IndexFile } from "../../index/write.ts";
import { buildNames } from "../../pdf/names.ts";

const course = loadCourse("higher-biology"), names = buildNames(course), paper = "modern_2024", dir = fs.mkdtempSync(path.join(os.tmpdir(), "layout-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

/** the course with another layout.json */
function defined(layout: unknown): Course {
  fs.copyFileSync(path.join(course.dir, "course.json"), path.join(dir, "course.json"));
  fs.writeFileSync(path.join(dir, "layout.json"), JSON.stringify(layout));
  return Object.assign(Object.create(Object.getPrototypeOf(course) as object) as Course, course, { dir });
}

test("a run's changes name each question, by the words a region gains or loses and how far an edge moves (Higher Biology 2024)", () => {
  const was = readIndex(course, paper)!, open = (side: "paper" | "ms" | "supp") => (side === "supp" ? null : openDoc(course, `${paper}_${side}`, names));
  const changes = (change: (f: IndexFile) => void) => { const f = structuredClone(was); change(f); return indexChanges(was, f, open); };
  const at = (f: IndexFile, part: number, q: number) => f.questions.find((x) => x.part === part && x.q === q)!;
  assert.deepEqual(changes(() => {}), []);
  assert.deepEqual(changes((f) => { at(f, 2, 3).scheme!.rows["a.i"] = []; }).map((l) => l.replace(/".*"/, "…").replace(/\d+ drawings/, "n drawings").replace(/pages \d+/, "pages n")),
    ["2_3 scheme rows a.i: loses … and n drawings or pictures", "2_3 scheme rows a.i: 1 regions (pages n) -> 0 (none)"]);
  assert.deepEqual(changes((f) => { at(f, 2, 3).parts![1]!.regions[0]!.rect[3] += 0.4; at(f, 2, 3).marks++; }), [`2_3 marks: ${at(was, 2, 3).marks} -> ${at(was, 2, 3).marks + 1}`, "2_3: edges move by up to 0.40 pt (parts)"]);
  assert.match(changes((f) => { f.questions.pop(); }).join("\n"), /^2_15: \{"part":2,"q":15.* -> none$/);
});

test("a series marked ready is read by its layout definition, and a paper that isn't as it says is misread (Higher Biology 2024)", () => {
  const ready = { ready: true, layout: "current", papers: [{ mcq: 25 }, { either: ["A", "B"] }] };
  const read = indexPaper(defined({ current: ready }), paper, names);
  assert.deepEqual([read.problems, read.misread, read.file.questions.length], [[], false, 40]);
  assert.deepEqual(treeChanges(course, read.file, read.facts), []);
  const other = indexPaper(defined({ current: { ...ready, papers: [{ mcq: 25 }, {}] } }), paper, names);
  assert.ok(other.misread && other.problems.length);
  assert.throws(() => indexPaper(defined({ current: { ...ready, papers: [{ mcq: 20 }, { either: ["A", "B"] }] } }), paper, names), /course\.json/);
});
