// The review page in a browser, against the development server, its verdicts in a temporary file: it opens, lists, moves
// and judges, a note left is kept, the Pages tab draws a side's pages, and nothing throws.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createServer } from "../../tools/serve.ts";

const COURSE = "n5-design-and-manufacture";

test("review page: opens a course, moves, judges and keeps a note", { timeout: 60_000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "review-")), file = path.join(dir, "review.json");   // (never a course's live review.json)
  const server = createServer({ review: () => file });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const verdicts = () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).question : {}) as Record<string, { status: string; note: string }>;
  const settled = () => page.waitForFunction(`!document.querySelector("#panes").classList.contains("busy")`);
  try {
    await page.goto(base);                                 // (the address alone: no course yet, the course list)
    await page.waitForSelector(`#courses[open] a[href="?course=${COURSE}"]`);
    await page.click(`a[href="?course=${COURSE}"]`);
    await page.waitForSelector("#list button");
    await settled();
    assert.ok((await page.textContent("#progress"))!.includes("to look at"));
    assert.ok(await page.locator("#conv .piece, #conv table").count(), "the converted side is drawn");
    assert.ok(await page.locator("#orig img").count(), "and its original");

    const first = page.url();
    await page.keyboard.press("o");
    await settled();
    assert.notEqual(page.url(), first, "OK moves on");
    await page.waitForFunction(`document.querySelector("#list .dot.ok")`);
    await page.keyboard.press("k");
    await settled();
    assert.equal(page.url(), first, "and the side judged is still there to go back to");

    await page.keyboard.press("w");
    await page.keyboard.type("a note");
    await page.click("#q-label");                          // (left, not entered)
    await page.waitForFunction(`document.querySelector("#alert").hasAttribute("hidden")`);
    await assert.doesNotReject(() => waitFor(() => Object.values(verdicts()).some((v) => v.status === "wrong" && v.note === "a note")));

    await page.reload();
    await page.waitForSelector("#list button");
    await settled();
    assert.equal(await page.inputValue("#note"), "a note", "the address keeps the side, and the verdict came back with the list");

    await page.keyboard.press("u");
    await waitFor(() => !Object.keys(verdicts()).some((k) => first.endsWith(k) && verdicts()[k]!.note));

    await page.click('[data-tab="pages"]');
    await page.waitForFunction(`document.querySelector("#pages img")?.naturalWidth > 0`);
    await page.selectOption("#p-side", "ms");
    await page.waitForFunction(`document.querySelector("#pages img")?.src.includes("/ms/") && document.querySelector("#pages img").naturalWidth > 0`);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

async function waitFor(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 20));
  assert.ok(ok(), "not within two seconds");
}
