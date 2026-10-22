import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadCourse } from "../../core/course.ts";
import { decodeRaw, encodeRaw, rawKey, rawOf } from "../../pdf/raw.ts";
import { traceDoc } from "../../pdf/trace.ts";

test("a raw trace survives encoding: decoded equal, re-encoded identical", () => {
  const raw = traceDoc(fs.readFileSync(loadCourse("n5-physics").pdf("modern_2023_paper")), { pages: [3, 17] });
  const bytes = encodeRaw(raw), back = decodeRaw(bytes);
  assert.deepStrictEqual(back, raw);                   // (typed arrays element by element, NaN equal to NaN)
  assert.deepEqual(encodeRaw(back), bytes);
  assert.ok(back.kinds.key instanceof BigUint64Array && back.pages[1]!.ops.ctm instanceof Float32Array);
  assert.throws(() => decodeRaw(new Uint8Array([1, 2, 3])));
});

test("the cache traces once, keeps one file a PDF, and traces a damaged file again", () => {
  const pdf = loadCourse("ah-mathematics").pdf("old_ah_2007_paper");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "raw-"));
  const stale = path.join(dir, "p-0123456789abcdef.bin"), other = path.join(dir, "p2-0123456789abcdef.bin");
  fs.writeFileSync(stale, "an older trace");
  fs.writeFileSync(other, "another PDF's");
  const first = rawOf(pdf, dir, "p");
  const file = path.join(dir, `p-${rawKey(pdf)}.bin`);
  assert.deepEqual(fs.readdirSync(dir).sort(), [path.basename(file), path.basename(other)].sort());
  const mtime = fs.statSync(file).mtimeMs;
  assert.deepStrictEqual(rawOf(pdf, dir, "p"), first);
  assert.equal(fs.statSync(file).mtimeMs, mtime);       // (read, not traced again)
  fs.writeFileSync(file, "damaged");
  const warned: string[] = [], emit = process.emitWarning;
  process.emitWarning = ((w: string | Error) => { warned.push(String(w)); }) as typeof process.emitWarning;
  try {
    assert.deepStrictEqual(rawOf(pdf, dir, "p"), first);
  } finally {
    process.emitWarning = emit;
  }
  assert.match(warned.join(), /unreadable, traced again/);
  fs.rmSync(dir, { recursive: true });
});
