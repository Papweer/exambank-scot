import { test } from "node:test";
import assert from "node:assert/strict";
import { pack, unpack } from "../../core/packed.ts";

test("pack keeps strings, numbers and typed arrays; another magic is refused", () => {
  const value = { name: "x", n: 3, nested: { a: Float64Array.from([1.5, -2]), b: Uint8Array.from([7]) }, list: [Int32Array.from([1, 2, 3])] };
  const back = unpack<typeof value>(pack(value, 0x31545354), 0x31545354);
  assert.equal(back.name, "x");
  assert.deepEqual([...back.nested.a], [1.5, -2]);
  assert.ok(back.nested.b instanceof Uint8Array && back.nested.b[0] === 7);
  assert.deepEqual([...back.list[0]!], [1, 2, 3]);
  assert.throws(() => unpack(pack(value, 0x31545354), 0x32545354));
});
