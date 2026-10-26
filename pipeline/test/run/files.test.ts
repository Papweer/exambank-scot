import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { writeQuestion } from "../../run/files.ts";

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
