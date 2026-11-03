import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Store } from "../../core/store.ts";

test("a stale record is missed, not wiped; a record made again replaces it", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "store-"));
  const file = path.join(dir, "c.sqlite");
  const s = new Store(file, "things");
  s.put("k1", "stamp-a", new Uint8Array([1, 2, 3]));
  s.put("k2", "stamp-a", new Uint8Array([4]));
  assert.deepEqual([...(s.get("k1", "stamp-a") ?? [])], [1, 2, 3]);
  assert.equal(s.get("k1", "stamp-b"), undefined);          // (another code's stamp: missed)
  assert.deepEqual([...(s.get("k2", "stamp-a") ?? [])], [4]); // (the other record untouched)
  const other = new Store(file, "others");                    // (two tables, one file)
  other.put("k1", "x", new Uint8Array([9]));
  s.put("k1", "stamp-b", new Uint8Array([5]));
  assert.deepEqual([[...(s.get("k1", "stamp-b") ?? [])], s.get("k1", "stamp-a")], [[5], undefined]);
  assert.deepEqual([...(other.get("k1", "x") ?? [])], [9]);
  fs.rmSync(dir, { recursive: true });
});

test("a damaged cache's error names its file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "store-"));
  const file = path.join(dir, "damaged.sqlite");
  fs.writeFileSync(file, Buffer.alloc(8192, 7));              // (no database: what a cut or zeroed file reads as)
  assert.throws(() => new Store(file, "things"), (e: Error) => e.message.startsWith(`${file}: `));
  fs.rmSync(dir, { recursive: true });
});
