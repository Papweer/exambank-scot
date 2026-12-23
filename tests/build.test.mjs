// The build's own files (site/build/): what must never go public. The papers' fonts are searched for in every file
// as the site is published (site/publish.py), and here only in the files every page loads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), BUILD = path.join(ROOT, "site/build");
const filesIn = dir => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.join(f.parentPath, f.name));

test("the files every page loads hold no notes, and no font of the papers", () => {
  const shared = fs.readdirSync(BUILD).filter(f => /\.(js|css|html)$/.test(f) && (/^(app|build|edit)\./.test(f) || f === "index.html"));
  assert.ok(["app.js", "app.css", "index.html"].every(f => shared.includes(f)), `the files were found (${shared})`);
  for (const f of shared) {
    const text = fs.readFileSync(path.join(BUILD, f), "utf8");
    for (const never of [/trebuchet|gill ?sans|mathtype|cambria/i, /\b(TODO|FIXME)\b/, /the (user|maintainer)\b.{0,20}\b20\d\d-\d\d/, /review\.json|\.agents|AGENTS\.md/, ...(f.endsWith(".css") ? [/\/\*/] : [])])
      assert.doesNotMatch(text, never, `${f} holds ${text.match(never)?.[0]}`);
  }
  for (const f of filesIn(path.join(BUILD, "fonts"))) assert.match(path.basename(f), /^sqa-(font|serif|scheme|code)-/, "only the site's own fonts");
});

test("a question taken down is in no file, and the others stay", async t => {
  fs.mkdirSync(path.join(ROOT, "tests/out"), { recursive: true });
  const out = fs.mkdtempSync(path.join(ROOT, "tests/out/takedown-")), course = "ah-engineering-science";
  t.after(() => fs.rmSync(out, { recursive: true }));
  fs.writeFileSync(path.join(out, "hidden.json"), JSON.stringify({ [course]: { questions: { modern_2026_p1_q2: "test" } } }));
  await promisify(execFile)(path.join(ROOT, ".venv/bin/python"), ["-c", `
import json, pathlib, sys
sys.path.insert(0, "site")
import build
out = pathlib.Path(sys.argv[1])
build.HIDDEN = out / "hidden.json"
course = next(c for c in json.loads((build.SITE / "data/courses.json").read_text()) if c["id"] == sys.argv[2])
build.build_course(course, out / "site", build.page_template()[0])`, out, course], { cwd: ROOT });
  const files = filesIn(path.join(out, "site"));
  const holding = words => files.filter(f => /\.(html|json|svg|txt|xml)$/.test(f) && fs.readFileSync(f, "utf8").includes(words)).map(f => path.relative(out, f));
  assert.deepEqual(files.filter(f => f.includes("2026_p1_q2.")), [], "no page of its own");
  for (const words of ["modern_2026_p1_q2\"", "uses critical path analysis to help manage", "Compare actual results against project objectives"])
    assert.deepEqual(holding(words), [], `no file holds "${words}"`);
  assert.ok(holding("modern_2026_p1_q1\"").length, "the question before it is still there");
});

test("a question can be found by a search engine: listed, with its words in its page", () => {
  const read = f => fs.readFileSync(path.join(BUILD, f), "utf8");
  assert.match(read("sitemap.xml"), /sitemaps\/higher-physics\.xml/);
  assert.match(read("sitemaps/higher-physics.xml"), /<loc>https:\/\/exambank\.scot\/higher-physics\/question\/modern_2026_p1_q1<\/loc>/);
  const page = read("higher-physics/question/modern_2026_p1_q1.html").replace(/<script[\s\S]*?<\/script>/g, "");
  assert.match(page, /<title>[^<]*Higher Physics 2026 Paper 1 Question 1/);
  assert.match(page, /The brakes are applied and the car comes to rest/);
  assert.match(read("higher-french/question/modern_2026_p1_q1.html"), /<title>[^<]*Higher French 2026 Reading Question 1/, "a paper with a name goes by it");
});

test("a question's page holds no note on why it is or isn't on the course", () => {
  const at = "higher-computing-science", id = "modern_2015_p1_q12";
  const note = JSON.parse(fs.readFileSync(path.join(ROOT, "site/data", at, "q", `${id}.json`), "utf8")).meta.spec_notes;
  assert.ok(note, "the question has a note");
  const page = fs.readFileSync(path.join(BUILD, at, "question", `${id}.html`), "utf8");
  assert.ok(page.includes(`"id":"${id}"`), "the page holds the question");
  assert.ok(!page.includes("spec_notes") && !page.includes(note), "and not its note");
});
