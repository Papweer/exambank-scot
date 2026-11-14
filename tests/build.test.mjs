// What the build (site/build/) publishes, read as files: no internal notes in the app, every library's licence, every
// multiple-choice question keyed, nothing of the papers' fonts (fontcheck.ts), and what is taken down gone (hide.test.py).
// A run without a build fails here, as the browser tests do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";

const BUILD = new URL("../site/build/", import.meta.url), DATA = new URL("../site/data/", import.meta.url);
const read = f => fs.readFileSync(new URL(f, BUILD), "utf8");
const AUDIT = /\baudit\s+[A-Z]{2,4}-\d/;

test("the published app holds no internal notes: no data note, stylesheet comment, papers' equation editor or font, maintainer or audit id", () => {
  const found = [];
  for (const f of ["app.js", ...fs.readdirSync(BUILD).filter(f => /^edit\..*\.js$/.test(f)), "app.css"]) {
    const t = read(f);
    for (const re of [/"_":"/, /MathType|Cambria/, /the maintainer/, AUDIT, ...(f.endsWith(".css") ? [/\/\*/] : [])]) if (re.test(t)) found.push(`${f}: ${re}`);
  }
  for (const f of fs.readdirSync(new URL("licences/", BUILD)))              // (other people's words, maintainers among them)
    if (AUDIT.test(read(`licences/${f}`))) found.push(`licences/${f}: an audit id`);
  assert.deepEqual(found, []);
});

test("every library's licence is served, what the PDF libraries roll in (pako, zlib) among them, and no source map is named", () => {
  const files = JSON.parse(read("app.js").match(/\bsoftware:(\[\[.*?\]\])/)[1]).map(([, , at]) => at.split("?")[0]);
  assert.deepEqual(files.filter(f => !fs.existsSync(new URL(f, BUILD))), []);
  const texts = files.map(read);
  assert.ok(texts.some(t => /pako 1\./.test(t) && /Jean-loup Gailly/.test(t)), "pako's licence, with zlib's authors");
  assert.ok(!/sourceMappingURL/.test(read("pdf-lib/pdf-lib.min.js")), "pdf-lib names a source map");
});

test("every multiple-choice question on the site has its key", () => {
  const keyless = [];
  for (const c of JSON.parse(fs.readFileSync(new URL("courses.json", DATA), "utf8"))) {
    const f = new URL(`${c.id}/index.json`, DATA);
    if (fs.existsSync(f)) for (const e of JSON.parse(fs.readFileSync(f, "utf8"))) if (e.type === "mcq" && !e.answer) keyless.push(`${c.id} ${e.id}`);
  }
  assert.deepEqual(keyless, []);
});

// a check of its own run as it is, its output the failure's message
const passes = (cmd, args) => new Promise(done => execFile(cmd, args, { cwd: new URL("..", import.meta.url), maxBuffer: 1 << 24 },
  (err, out, errs) => done(err ? `${err.message}\n${out}${errs}`.trim() : "")));
test("nothing of the papers' fonts is published (fontcheck.ts)", async () => assert.equal(await passes("node", ["pipeline/tools/fontcheck.ts"]), ""));
test("what is taken off the site is gone from it (hide.test.py)", async () => assert.equal(await passes(".venv/bin/python", ["tests/hide.test.py"]), ""));

test("the sitemap names a sitemap per course, holding its pages and every question the site has, each dated", () => {
  const locs = (f, tag) => [...read(f).matchAll(new RegExp(`<${tag}><loc>https://exambank\\.scot/([^<]*)</loc>(?:<lastmod>([^<]*)</lastmod>)?`, "g"))];
  const maps = locs("sitemap.xml", "sitemap").map(m => m[1]), wrong = [];
  for (const id of fs.readdirSync(new URL("data/", BUILD))) {
    const course = fs.readdirSync(new URL(`data/${id}/`, BUILD)).find(f => /^course\..*\.json$/.test(f));
    if (!course) continue;
    if (!maps.includes(`sitemaps/${id}.xml`)) { wrong.push(`${id}: no sitemap`); continue; }
    const urls = new Map(locs(`sitemaps/${id}.xml`, "url").map(m => [m[1], m[2]]));
    for (const at of [...["home", "browse", "practice"].map(p => `${id}/${p}`), ...JSON.parse(read(`data/${id}/${course}`)).index.map(e => `${id}/question/${e.id}`)])
      if (!/^\d{4}-\d\d-\d\d$/.test(urls.get(at) ?? "")) wrong.push(`${at}: ${urls.has(at) ? "undated" : "missing"}`);
  }
  assert.deepEqual(wrong.slice(0, 10), []);
});
