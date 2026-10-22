import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { canonical, writeIfChanged } from "../../core/json.ts";

test("canonical JSON sorts keys by code point and prints numbers as JavaScript does", () => {
  assert.equal(canonical({ b: 1, a: [2, -0, 1e-7], c: { y: "x", x: null } }), '{"a":[2,0,1e-7],"b":1,"c":{"x":null,"y":"x"}}');
  assert.equal(canonical({ "￿": 1, "\u{1F600}": 2 }), '{"￿":1,"\u{1F600}":2}');   // (code points, not UTF-16)
  assert.equal(canonical({ x: undefined, y: 1 }), '{"y":1}');
  assert.throws(() => canonical({ x: NaN }));
});

test("canonical JSON follows a path's key order and indents", () => {
  const order = (at: readonly string[]) => (at.length === 0 ? ["format", "paper"] : undefined);
  assert.equal(canonical({ z: 1, paper: "p", format: 1 }, { order }), '{"format":1,"paper":"p","z":1}');
  assert.equal(canonical({ a: [1, 2], b: {} }, { indent: 2 }), '{\n  "a": [\n    1,\n    2\n  ],\n  "b": {}\n}');
});

test("writeIfChanged writes only a changed text", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "json-"));
  const file = path.join(dir, "sub", "f.json");
  assert.equal(writeIfChanged(file, "a"), true);
  assert.equal(writeIfChanged(file, "a"), false);
  assert.equal(writeIfChanged(file, "b"), true);
  assert.equal(fs.readFileSync(file, "utf8"), "b");
  fs.rmSync(dir, { recursive: true });
});
