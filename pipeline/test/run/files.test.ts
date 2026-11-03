import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { clearTemporary, removeQuestion, writeQuestion } from "../../run/files.ts";

test("files: a question's stale figures go only when this run wrote its question file", () => {
  const exp = fs.mkdtempSync(path.join(os.tmpdir(), "export-")), dir = path.join(exp, "q", "x");
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ["fig-0.svg", "fig-1.svg"]) fs.writeFileSync(path.join(dir, f), "old");
  writeQuestion(exp, "x", [{ path: "q/x/fig-0.svg", text: "new" }]);   // (no question file: the export did not run, or threw)
  assert.deepEqual(fs.readdirSync(dir).sort(), ["fig-0.svg", "fig-1.svg"]);
  writeQuestion(exp, "x", [{ path: "q/x.json", text: "{}" }, { path: "q/x/fig-0.svg", text: "new" }]);
  assert.deepEqual(fs.readdirSync(dir), ["fig-0.svg"]);
  assert.equal(fs.readFileSync(path.join(dir, "fig-0.svg"), "utf8"), "new");
  fs.rmSync(exp, { recursive: true });
});

test("files: a question no longer in its course goes from the export, its neighbour stays", () => {
  const exp = fs.mkdtempSync(path.join(os.tmpdir(), "export-")), q = path.join(exp, "q");
  fs.mkdirSync(path.join(q, "x"), { recursive: true });
  for (const f of ["x.json", "x.work.json", "x/fig-0.svg", "x2.json"]) fs.writeFileSync(path.join(q, f), "{}");
  removeQuestion(exp, "x");
  assert.deepEqual(fs.readdirSync(q), ["x2.json"]);
  fs.rmSync(exp, { recursive: true });
});

test("files: the temporary files a killed run left are cleared, a figure folder's too", () => {
  const exp = fs.mkdtempSync(path.join(os.tmpdir(), "export-")), dir = path.join(exp, "q", "x");
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ["q/x.json", "q/x.work.json.1084304.0.ktdyvx.tmp", "q/x/fig-0.svg", "q/x/fig-0.svg.1.2.abc.tmp"]) fs.writeFileSync(path.join(exp, f), "");
  assert.equal(clearTemporary(exp), 2);
  assert.deepEqual([fs.readdirSync(path.join(exp, "q")).sort(), fs.readdirSync(dir)], [["x", "x.json"], ["fig-0.svg"]]);
  assert.equal(clearTemporary(path.join(exp, "none")), 0);
  fs.rmSync(exp, { recursive: true });
});
