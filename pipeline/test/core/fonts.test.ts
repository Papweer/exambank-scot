import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PipelineError } from "../../core/errors.ts";
import { locate } from "../../core/fonts.ts";

test("the run's fonts: found by name in the first folder holding them, a missing one or another version named", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fonts-")), other = fs.mkdtempSync(path.join(os.tmpdir(), "fonts-"));
  fs.writeFileSync(path.join(dir, "a.ttf"), "A");
  fs.writeFileSync(path.join(other, "b.ttf"), "B");
  const hash = (s: string) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
  assert.deepEqual(locate({ "a.ttf": hash("A"), "b.ttf": hash("B") }, [dir, other]), { "a.ttf": path.join(dir, "a.ttf"), "b.ttf": path.join(other, "b.ttf") });
  assert.throws(() => locate({ "a.ttf": hash("A"), "c.ttf": "0" }, [dir]), (e) => e instanceof PipelineError && /not installed: c\.ttf/.test(e.message));
  assert.throws(() => locate({ "a.ttf": hash("other") }, [dir]), (e) => e instanceof PipelineError && /another version: .*a\.ttf/.test(e.message));
  fs.rmSync(dir, { recursive: true }); fs.rmSync(other, { recursive: true });
});
