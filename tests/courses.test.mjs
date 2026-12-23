// Courses whose papers work differently from Higher Physics', each against its own printed 2026 paper.
import * as mupdf from "mupdf";
import fs from "node:fs";
import { web, visit, shows, download, paperAt, codes, assert } from "./site.mjs";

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

// Its Paper 1 is British, European and world history, and its Paper 2 Scottish history, which the site puts first
web("Higher History's sections go by name, since their numbers aren't its papers', and National 5's by number", at("higher-history", "~modern_2026_p2_q1~modern_2026_p1_q1"), async page => {
  const numbered = async where => assert.doesNotMatch(await page.locator("#main").innerText(), /section \d/i, `no section's number ${where}`);
  await shows(page, "SCOTTISH HISTORY —");
  await shows(page, "BRITISH HISTORY —");
  await numbered("in a built paper");
  await visit(page, "higher-history/practice#s-~modern_2026_p2_q1~modern_2026_p1_q1!!p");
  await page.click('[data-act="pr-start"]');
  await shows(page, "BRITISH HISTORY —");
  await numbered("in a practice paper");
  await visit(page, "higher-history");
  await shows(page, "European and world");
  await numbered("on the start page");
  await visit(page, paperAt("~modern_2026_p1_q1~modern_2026_p1_q26", { cover: true }, "Exam", "n5-history"));
  await shows(page, "SECTION 1 — SCOTTISH CONTEXTS —");
  await shows(page, "SECTION 2 — BRITISH CONTEXTS —");
});

web("a question from a paper with a name is called by it", { at: "higher-french/question/modern_2026_p1_q1" }, async page => {
  await shows(page, "2026 Reading · Question 1");
  assert.match(await page.title(), /2026 Reading Question 1\b/);
  await visit(page, "higher-french/browse");
  await page.fill("#b-q", "2026 directed writing");
  await shows(page, "2026 Directed writing Q1");
});

// Advanced Higher Statistics had one paper until 2019, and has two from 2021: 10 questions in Paper 1 and 63 in Paper 2
// up to 2025
web("a question from a year with one paper isn't put in Paper 1 or Paper 2", { at: "ah-statistics" }, async page => {
  const figures = (await page.locator("#main dl").first().innerText()).replace(/\s+/g, " ");
  assert.match(figures, /Paper 1 10 Paper 2 63/i, "the start page counts only the years with two papers");

  await visit(page, "ah-statistics/browse?type=paper2");
  await shows(page, "63 questions", "#b-results");
  await page.click('[data-act="f-clear"]:visible');
  await page.click('[data-act="b-view"][data-v="table"]');
  await page.selectOption("#b-sort", { label: "Oldest first" });
  await shows(page, "2005", "tbody tr");
  assert.doesNotMatch(await page.locator("tbody").first().innerText(), /Paper \d/, "the oldest are in neither");

  await visit(page, "ah-statistics/question/modern_2019_p1_q1");
  assert.doesNotMatch(await page.locator("#main").innerText(), /Paper \d/, "nor is 2019's, opened");
});
