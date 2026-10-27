import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServer, diffPng } from "../../tools/serve.ts";
import { planes } from "../../compare/planes.ts";

test("serve: a verdict is recorded with the side's digest, only as JSON, the file written whole; questions carry their verdicts' state", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "serve-")), file = path.join(dir, "review.json");   // (never a course's live review.json)
  const server = createServer({ review: () => file });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    const post = (body: unknown, type = "application/json") => fetch(`${base}/api/review/n5-design-and-manufacture`, { method: "POST", headers: { "content-type": type }, body: JSON.stringify(body) });
    assert.equal((await post({ key: "modern_2024_p1_q2:paper", status: "ok" }, "text/plain")).status, 415);
    assert.equal((await post({ key: "modern_2024_p1_q2:nowhere", status: "ok" })).status, 400);
    assert.equal((await post({ key: "modern_2024_p1_q2:paper", status: "ok", note: "fine" })).status, 204);
    const v = JSON.parse(fs.readFileSync(file, "utf8")).question["modern_2024_p1_q2:paper"];
    assert.equal(v.status, "ok");
    assert.match(v.digest, /^[0-9a-f]{16}$/);
    assert.equal((await post({ key: "modern_2024_p1_q2:paper", status: "" })).status, 204);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).question, {});
    assert.deepEqual(fs.readdirSync(dir), ["review.json"]);
    const list = await (await fetch(`${base}/api/questions/n5-design-and-manufacture`)).json() as { id: string; todo: Record<string, { digest?: string }> }[];
    assert.ok(list.length > 50 && list.every((q) => q.todo.paper));
    const q = await (await fetch(`${base}/export/n5-design-and-manufacture/q/modern_2024_p1_q2.json`)).json() as { id: string; pieces: object };
    assert.ok(q.id === "modern_2024_p1_q2" && Object.keys(q.pieces).length, "a question from the development export");
    assert.equal((await fetch(`${base}/export/n5-design-and-manufacture/q/nothing.json`)).status, 404);
    assert.equal((await fetch(`${base}/courses/../.env`)).status, 404);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("serve: the diff lays a side kept in place over its original: ink in only one of them is an edge's fringe", (t) => {
  const got = diffPng("n5-design-and-manufacture", "modern_2024_p1_q2", "paper");
  if (!got) return t.skip("no comparison of this export (compare it)");
  assert.equal(got.scale, 3);
  const { w, h, graphics: red, formulas: blue } = planes(got.png);   // (the PNG's red channel: 255 less the converted's ink; blue: the original's)
  let ink = 0, apart = 0;
  for (let i = 0; i < w * h; i++) {
    const orig = 255 - blue.data[i]!, conv = 255 - red.data[i]!;
    if (Math.max(orig, conv) >= 128) { ink++; if (Math.abs(orig - conv) >= 128) apart++; }
  }
  assert.ok(ink > 10000 && apart / ink < 0.15, `${apart} of ${ink} inked pixels in one only (5.6% when measured)`);
});
