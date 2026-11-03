import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { clearStamps, codeOf, fileStamp, moduleFiles, moduleStamp } from "../../core/stamp.ts";
import type { NameTable } from "../../pdf/names.ts";
import { docStamp } from "../../pdf/raw.ts";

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
  assert.equal(moduleStamp(a), second);             // (an `import type` is stripped unread)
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

test("a module's code: comments and blank lines out, strings, templates and regular expressions whole", () => {
  assert.equal(codeOf("const a = 1; // one\n\n\n/** b */\nconst b = a / 2;   /* half */\n"), "const a = 1;\nconst b = a / 2;");
  assert.equal(codeOf('const u = "http://x/*y*/"; // z'), 'const u = "http://x/*y*/";');
  assert.equal(codeOf("const t = `a // ${b /* c */ + `d ${e}`} /* f */`;"), "const t = `a // ${b + `d ${e}`} /* f */`;");
  assert.equal(codeOf("const r = /a\\/\\/[/]*/g.test(s); // r"), "const r = /a\\/\\/[/]*/g.test(s);");
  assert.equal(codeOf("return /x\\//.exec(y) ?? z / w; // q"), "return /x\\//.exec(y) ?? z / w;");
  assert.equal(codeOf("f(a)/2 // half\n+ g({ k: 1 }.k)"), "f(a)/2\n+ g({ k: 1 }.k)");
  assert.equal(codeOf("a/* gap */b"), "a b");
});

test("a module's stamp ignores its comments and spacing, never its code", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stamp-"));
  const w = (t: string) => { fs.writeFileSync(path.join(dir, "a.ts"), t); clearStamps(); return moduleStamp(path.join(dir, "a.ts")); };
  const first = w("export const a = 1;\n");
  assert.equal(w("// what a is\nexport const a = 1;   // (one)\n\n"), first);
  assert.notEqual(w("export const a = 2;\n"), first);
  assert.notEqual(w('export const a = "1 // 2";\n'), w('export const a = "1 // 3";\n'));
  fs.rmSync(dir, { recursive: true });
});

test("the checker's stamp holds no reader: a reader edit re-checks no comparison", () => {
  const at = (f: string) => fileURLToPath(new URL(`../../${f}`, import.meta.url));
  const checker = moduleFiles(at("compare/report.ts"));
  assert.ok(checker.includes(at("look/formula.ts")));
  for (const f of ["pdf/page.ts", "pdf/read.ts"]) assert.ok(!checker.includes(at(f)), f);
});

test("a document's stamp holds the reader and the glyphs' names: a reader edit remakes what the page model made", () => {
  const at = (f: string) => fileURLToPath(new URL(`../../${f}`, import.meta.url));
  const model = moduleFiles(at("pdf/page.ts"));
  for (const f of ["pdf/read.ts", "text/rows.ts", "pdf/rulelines.ts", "pdf/outlinereads.ts"]) assert.ok(model.includes(at(f)), f);
  const pdf = at("test/core/stamp.test.ts"), names = (digest: string) => ({ digest }) as NameTable;
  assert.equal(docStamp(pdf, names("a")), docStamp(pdf, names("a")));
  assert.notEqual(docStamp(pdf, names("a")), docStamp(pdf, names("b")));
});
