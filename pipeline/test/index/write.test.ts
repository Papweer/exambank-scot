import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadCourse, type Course } from "../../core/course.ts";
import { indexPaper, treeChanges } from "../../index/run.ts";
import { specOf } from "../../index/spec.ts";
import { writeIfChanged } from "../../core/json.ts";
import { indexPath, indexText, readIndex } from "../../index/write.ts";
import { buildNames } from "../../pdf/names.ts";

const course = loadCourse("n5-physics"), { file, facts } = indexPaper(course, "modern_2023", buildNames(course));

const made: string[] = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

/** a course whose index and classification live in a temporary folder */
function scratch(): Course {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "index-")), index = path.join(dir, "index"), classification = path.join(dir, "classification");
  fs.mkdirSync(index); fs.mkdirSync(classification); made.push(dir);
  return Object.assign(Object.create(Object.getPrototypeOf(course) as object) as Course, course, { path: { ...course.path, index, classification } });
}

test("canonical bytes: the same file twice, boxes on one line, keys in the format's order", () => {
  const text = indexText(file);
  assert.equal(indexText(JSON.parse(text)), text);
  assert.match(text, /^\{\n {2}"format": 1,\n {2}"paper": "modern_2023",\n {2}"sources"/);
  assert.match(text, /"rect": \[[\d.]+, [\d.]+, [\d.]+, [\d.]+\]/);
});

test("an unchanged file is not rewritten (its mtime kept)", () => {
  const c = scratch(), at = path.join(c.path.index, "modern_2023.json");
  assert.equal(writeIfChanged(at, indexText(file)), true);   // (as cli.ts index writes it)
  const t = fs.statSync(at).mtimeMs;
  assert.equal(writeIfChanged(at, indexText(file)), false);
  assert.equal(fs.statSync(at).mtimeMs, t);
  assert.deepEqual(readIndex(c, "modern_2023")?.questions.length, file.questions.length);
});

test("a changed part tree is listed against the committed index, a changed marked label against the classification", () => {
  const c = scratch();
  writeIfChanged(indexPath(c, file.paper), indexText(file));
  assert.deepEqual(treeChanges(c, file, facts), []);
  const moved = structuredClone(file), q = moved.questions.find((x) => x.parts && x.parts.length > 1)!;
  q.parts![1]!.label = "z";
  const changes = treeChanges(c, moved, facts);
  assert.deepEqual(changes.map((x) => [x.q, x.against]), [[`${q.part}_${q.q}`, "index"]]);
  fs.writeFileSync(path.join(c.path.classification, "modern_2023_paper.json"), JSON.stringify(facts.map((f) => f.q === q.q && f.part === q.part ? { ...f, parts: [{ label: "q", marks: f.marks }] } : f)));
  assert.deepEqual(treeChanges(c, file, facts).map((x) => [x.q, x.against]), [[`${q.part}_${q.q}`, "classification"]]);
});

test("the spec reader: a multiple-choice question's key letter and its one piece; a written question's stem, parts and scheme rows", () => {
  const mcq = specOf(file, 1, 1);
  assert.equal(mcq.type, "mcq");
  assert.match(mcq.answer ?? "", /^[A-E]$/);
  assert.deepEqual(mcq.pieces.map((p) => p.key), ["stem"]);
  assert.deepEqual(mcq.msPieces, []);
  const w = file.questions.find((x) => x.type === "written" && (x.parts?.length ?? 0) > 1)!, spec = specOf(file, w.part, w.q);
  assert.deepEqual(spec.pieces.map((p) => p.key).filter((k) => k !== "stem"), w.parts!.filter((p) => p.regions.length).map((p) => p.label));
  assert.ok(spec.pieces.every((p) => p.regions.every((r) => r.doc === "modern_2023_paper")));
  assert.ok(spec.msPieces.length > 0 && spec.msPieces.every((p) => p.regions.every((r) => r.doc === "modern_2023_ms")));
  assert.equal(spec.id, `modern_2023_p${w.part}_q${w.q}`);
});
