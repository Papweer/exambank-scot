// Courses whose papers work differently from Higher Physics', each against its own printed 2026 paper.
import * as mupdf from "mupdf";
import fs from "node:fs";
import { web, shows, download, paperAt, codes, assert } from "./site.mjs";

const at = (course, q) => ({ at: paperAt(q, { cover: true }, "Exam", course) });

web("Advanced Higher Maths is two papers, and only the first forbids a calculator", at("ah-mathematics", codes("A0", 7) + codes("A1", 16)), async page => {
  await shows(page, "Paper 1 (Non-calculator) Time allowed — 1 hour Total marks — 35 Attempt ALL questions. You must NOT use a calculator.", "#bd-book-1");
  await page.click('[data-act="bd-jump"][data-v="2"]');
  await shows(page, "Total marks — 80", "#bd-book-2");
  assert.doesNotMatch(await page.locator("#bd-book-2").innerText(), /NOT use a calculator/, "Paper 2 allows one");
});

web("a choice of sections counts once in a paper's total", at("n5-computing-science", codes("A0", 21)), async page => {
  await shows(page, "Total marks — 80");
  await shows(page, "Attempt EITHER Section 2 OR Section 3 SECTION 2 — Database design and development — 25 marks");
});

web("a map is printed at its own size", { at: "higher-geography/question/modern_2026_p2_q5" }, async page => {
  await page.click("[data-add]");
  await page.click('[data-go="build"]:visible');
  await page.click('[data-act="bd-printwin"]');
  await shows(page, "Ordnance Survey map extract 67 × 43 cm", '[role="dialog"]');
  const { path } = await download(page, () => page.click('[data-act="bd-mappdf"]'));
  const doc = mupdf.Document.openDocument(fs.readFileSync(path), "application/pdf"), [, , width, height] = doc.loadPage(0).getBounds();
  const cm = pt => pt / 72 * 2.54;
  assert.ok(doc.countPages() === 1 && Math.abs(cm(width) - 67) < 1 && Math.abs(cm(height) - 43) < 1, `one page of ${cm(width).toFixed(1)} × ${cm(height).toFixed(1)} cm`);
});
