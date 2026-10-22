import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeStores, Store } from "../../core/store.ts";

test("a stale record is missed, not wiped; old records are pruned", () => {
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
  assert.equal(s.count(), 2);
  assert.equal(s.prune(-1), 2);                                // (everything older than tomorrow)
  assert.equal(s.count(), 0);
  assert.equal(other.count(), 1);
  closeStores();
  fs.rmSync(dir, { recursive: true });
});
