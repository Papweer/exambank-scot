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
    assert.equal((await post({ key: "modern_2024_p1_q2:paper", status: "ok", digest: "0123456789abcdef", kinds: ["a1b2c3"] })).status, 204);
    const drawn = JSON.parse(fs.readFileSync(file, "utf8")).question["modern_2024_p1_q2:paper"];   // (what the page drew, not the server's)
    assert.deepEqual([drawn.digest, drawn.kinds], ["0123456789abcdef", ["a1b2c3"]]);
    assert.equal((await post({ key: "modern_2024_p1_q2:paper", status: "" })).status, 204);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).question, {});
    assert.deepEqual(fs.readdirSync(dir), ["review.json"]);
    assert.equal((await post({ key: "modern_2024_p1_q2:paper", status: "wrong", note: "a note" })).status, 204);
    const { items, verdicts } = await (await fetch(`${base}/api/questions/n5-design-and-manufacture`)).json() as { items: { id: string; todo: Record<string, { digest?: string }> }[]; verdicts: Record<string, { status: string; note: string }> };
    assert.ok(items.length > 50 && items.every((q) => q.todo.paper));
    assert.deepEqual([verdicts["modern_2024_p1_q2:paper"]?.status, verdicts["modern_2024_p1_q2:paper"]?.note], ["wrong", "a note"], "the verdicts come with the list, from the file given");
    const courses = await (await fetch(`${base}/api/courses`)).json() as { id: string; sides: number; ok: number; wrong: number; cleared: number; open: number; changed: number }[];
    const one = courses.find((c) => c.id === "n5-design-and-manufacture")!;
    assert.equal(one.ok + one.wrong + one.cleared + one.open + one.changed, one.sides, "each side in one state");
    assert.ok(one.wrong >= 1 && one.sides >= items.length);
    const home = await fetch(`${base}/`, { redirect: "manual" });
    assert.equal(home.status, 302);
    assert.equal(home.headers.get("location"), "/tools/devsite/review.html");
    assert.equal((await fetch(`${base}/%E0%A4%A`)).status, 400, "an address that cannot be decoded is refused, the server left running");
    const q = await (await fetch(`${base}/export/n5-design-and-manufacture/q/modern_2024_p1_q2.json`)).json() as { id: string; pieces: object };
    assert.ok(q.id === "modern_2024_p1_q2" && Object.keys(q.pieces).length, "a question from the development export");
    assert.equal((await fetch(`${base}/export/n5-design-and-manufacture/q/nothing.json`)).status, 404);
    assert.equal((await fetch(`${base}/courses/../.env`)).status, 404);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("serve: outlines are read aside: the server answers meanwhile, the page told how far it has got, and each request after the reading reads again", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "serve-")), file = path.join(dir, "review.json");
  let finish: (reads: []) => void = () => {}, reads = 0, tell: (done: number, total: number) => void = () => {};
  const server = createServer({ review: () => file, readOutlines: (_c, progress) => { reads++; tell = progress; return new Promise((r) => { finish = r; }); } });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`, url = `${base}/api/outlines/n5-design-and-manufacture`;
  try {
    assert.equal((await fetch(url)).status, 202, "not read yet");
    tell(3, 54);
    assert.equal((await fetch(`${base}/api/questions/n5-design-and-manufacture`)).status, 200, "the rest answers while it reads");
    const going = await fetch(url);
    assert.equal(going.status, 202);
    assert.deepEqual(await going.json(), { done: 3, total: 54 });
    assert.equal(reads, 1, "a reading under way is joined, not begun again");
    finish([]);
    const done = await fetch(url);
    assert.equal(done.status, 200);
    assert.deepEqual(await done.json(), []);
    assert.equal((await fetch(url)).status, 202, "asked again, read again: what it reads may have changed");
    assert.equal(reads, 2);
    finish([]);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("serve: a reading that fails says so, and the next request reads again", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "serve-"));
  let reads = 0;
  const server = createServer({ review: () => path.join(dir, "review.json"), readOutlines: () => { reads++; return Promise.reject(new Error("no such course")); } });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/outlines/n5-design-and-manufacture`;
  try {
    const failed = await fetch(url);
    assert.equal(failed.status, 500);
    assert.equal(await failed.text(), "no such course");
    await fetch(url);
    assert.equal(reads, 2);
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

test("serve: a course's papers, a side's page sizes, and a page drawn with its regions", async () => {
  const server = createServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/pages/higher-french`;
  try {
    assert.ok((await (await fetch(base)).json() as string[]).includes("modern_2024"));
    const sizes = await (await fetch(`${base}/modern_2024/ms`)).json() as [number, number][], page = await fetch(`${base}/modern_2024/ms/4`);
    assert.ok(sizes.length > 10 && sizes[4]![0] > sizes[4]![1], "a landscape scheme");
    assert.equal(page.headers.get("content-type"), "image/png");
    const png = Buffer.from(await page.arrayBuffer());
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], sizes[4]!.map((v) => Math.ceil(v * 2)));
    assert.equal((await fetch(`${base}/modern_2024/ms/99`)).status, 404);
    assert.equal((await fetch(`${base}/modern_1900/ms`)).status, 404);
  } finally { server.close(); }
});
