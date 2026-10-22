import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { clearStamps, fileStamp, moduleStamp } from "../../core/stamp.ts";

test("a module's stamp follows its imports and nothing else", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stamp-"));
  const w = (f: string, t: string) => { fs.writeFileSync(path.join(dir, f), t); clearStamps(); };
  w("a.ts", 'import { b } from "./b.ts";\nimport type { X } from "./x.ts";\nexport const a = b;\n');
  w("b.ts", 'export { c } from "./c.ts";\nexport const b = 1;\n');
  w("c.ts", "export const c = 2;\n");
  w("x.ts", "export type X = number;\n");
  w("d.ts", "export const d = 3;\n");
  const a = path.join(dir, "a.ts");
  const first = moduleStamp(a);
  w("d.ts", "export const d = 4;\n");
  assert.equal(moduleStamp(a), first);              // (not imported)
  w("c.ts", "export const c = 5;\n");
  const second = moduleStamp(a);
  assert.notEqual(second, first);                   // (imported through b's re-export)
  w("x.ts", "export type X = string;\n");
  assert.notEqual(moduleStamp(a), second);          // (type imports count too)
  fs.rmSync(dir, { recursive: true });
});

test("a file's stamp changes with its content", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stamp-"));
  const f = path.join(dir, "x.txt");
  fs.writeFileSync(f, "one");
  const a = fileStamp(f);
  fs.writeFileSync(f, "two!");
  assert.notEqual(fileStamp(f), a);
  fs.rmSync(dir, { recursive: true });
});
