import * as mupdf from "mupdf";
import fs from "node:fs";
import { web, visit, reload, shows, gone, until, idle, download, screen, paperAt, codes, assert, IPAD, PHONE } from "./site.mjs";

// 2026 Paper 1 Questions 1 and 2 (1 mark each), 2020 Paper 2 Question 2 (9 marks), 2026 Paper 2 Question 1 (14 marks)
const FOUR = "A0BA0CApCA1B";
const TRAIN = "modern_2020_p2_q2";                // (a) 4 marks, (b)(i) 3, (b)(ii) 2
const row = (page, id) => page.locator(`[role="listitem"][data-id="${id}"]`);
const toSection2 = page => page.click('[data-act="bd-jump"][data-v="2"]');   // a page is drawn as it nears the screen
const contents = page => page.locator('[data-act="bd-qmenu"]').evaluateAll(l => l.map(b => b.dataset.id));
async function fromMenu(page, id, act) {
  await row(page, id).hover();
  await page.click(`[data-act="bd-qmenu"][data-id="${id}"]`);
  await page.click(act === "open" ? '.pop [data-go="question"]' : `.pop [data-act="${act}"]`);
}
// where a question's parts are on the builder's pages: each part's top, in shares of a page's width from the first's
const tops = (page, id) => page.locator(`#main [data-item="${id}"][data-key]`).evaluateAll(l => {
  const at = l.map(e => e.getBoundingClientRect()), { width } = l[0].closest(".sheet, .page, svg")?.getBoundingClientRect() || at[0];
  return Object.fromEntries(l.map((e, i) => [e.dataset.key, (at[i].top - at[0].top) / width]));
});

// ---------- the one printed exam: 2026, both papers and the marking scheme ----------
const EXAM = codes("A0", 25) + codes("A1", 14);
const KEY = "ABCCCBADEDDEECABECABDCBDC";          // the printed marking instructions' answers to Paper 1
const upTo = n => Array.from({ length: n }, (_, i) => i + 1);

function readPdf(file) {
  const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf");
  return Array.from({ length: doc.countPages() }, (_, i) => {
    const page = doc.loadPage(i), [, , width, height] = page.getBounds(), lines = [];
    let line, pictures = 0;
    page.toStructuredText("preserve-images").walk({
      onImageBlock() { pictures++; },
      beginLine([left, top, right, bottom]) { line = { left, top, right, bottom, text: "" }; },
      onChar(c) { line.text += c; },
      endLine() { line.text = line.text.trim(); if (line.text) lines.push(line); },
    });
    return { width, height, lines, pictures, text: lines.map(l => l.text).join(" ") };
  });
}
const numbers = pages => pages.flatMap(p => p.lines.filter(l => l.left < 120 && /^\d+\.( |$)/.test(l.text)).map(l => parseInt(l.text)));

web("a whole exam prints with every question, mark, picture and answer", { at: paperAt(EXAM, { cover: true, grid: true, sheets: { datasheet: true, relationships: true }, extra: 1, pad: true, edges: true, gridHow: true }) }, async page => {
  await shows(page, "39 questions · 155 marks");
  await page.click('[data-act="bd-printwin"]');
  await page.click('[data-act="bd-pdffiles"][data-v="one"]');
  const pages = readPdf((await download(page, () => page.click('[data-act="bd-pdfgo"]'))).path);
  const second = pages.findIndex(p => /Total marks — 155/.test(p.text)), scheme = pages.findIndex((p, i) => i > second && /Marking instructions/.test(p.text));
  const [paper1, paper2, answers] = [pages.slice(0, second), pages.slice(second, scheme), pages.slice(scheme)];

  assert.deepEqual(numbers(paper1), upTo(25), "Section 1's questions in order");
  assert.deepEqual(numbers(paper2.slice(2)), upTo(14), "Section 2's questions in order");
  assert.deepEqual(numbers(answers), [...upTo(25), ...upTo(14)], "the marking scheme's questions in order");
  // the numbers alone on their lines whose middle is in a column, `from` to `to` points across, added up
  const column = (pages, from, to) => pages.flatMap(p => p.lines).filter(l => /^\d{1,2}$/.test(l.text) && (l.left + l.right) / 2 > from && (l.left + l.right) / 2 < to)
    .reduce((sum, l) => sum + Number(l.text), 0);
  assert.equal(column(paper2, 510, 530), 130, "the marks in Section 2's margin add up to its total");
  assert.equal(column(answers, 330, 346), 130, "and so do those in its marking scheme");
  const key = answers.flatMap(p => p.lines).filter(l => /^[A-E]$/.test(l.text)).map(l => l.text).join("");
  assert.equal(key.slice(0, 25), KEY, "Section 1's answers are the printed ones");

  assert.ok(paper1.some(p => /A car is travelling/.test(p.text)), "Section 1's first question can be read");
  const pictures = n => paper2.filter((p, i) => numbers(paper2.slice(2, i + 1)).at(-1) === n).reduce((sum, p) => sum + p.pictures, 0);
  assert.deepEqual([5, 7, 14].map(pictures), [1, 6, 2], "the photographs of Questions 5, 7 and 14");
  for (const [i, p] of pages.entries()) {
    assert.ok(Math.abs(p.width - 595) < 1 && Math.abs(p.height - 842) < 1, `page ${i + 1} is A4 (${p.width} × ${p.height})`);
    for (const l of p.lines) {
      assert.ok(l.left > 5 && l.top > 5 && l.right < p.width - 5 && l.bottom < p.height - 5, `page ${i + 1} cuts off "${l.text}"`);
      const under = p.lines.find(o => o !== l && o.text.length > 12 && l.text.length > 12 && Math.min(o.right, l.right) - Math.max(o.left, l.left) > 4
        && Math.min(o.bottom, l.bottom) - Math.max(o.top, l.top) > 0.6 * Math.min(o.bottom - o.top, l.bottom - l.top));
      assert.ok(!under, `page ${i + 1} prints "${l.text}" over "${under?.text}"`);
    }
  }
});

// Higher French 2026's Directed Writing: two upright pages of marking principles, then a grid of four columns printed
// across three pages
web("a marking grid printed across the page is all there, at its printed size", { at: paperAt("~modern_2026_p2_q2", {}, "Writing", "higher-french") }, async page => {
  await page.click('[data-act="bd-jump"][data-v="ms"]');
  const heading = page.locator("#main").getByText(/^Language resource/).first();
  await heading.scrollIntoViewIfNeeded();
  await until(page, () => [...document.querySelectorAll("#main img")].every(i => i.complete));
  const { x, y, height } = await heading.boundingBox(), shade = (await screen(page)).rgb(x - 6, y + height / 2);
  assert.ok(shade.every(v => Math.abs(v - 217) < 4), `its heading row is shaded grey (${shade})`);
  await page.click('[data-act="bd-printwin"]');
  await page.click('[data-act="bd-pdffiles"][data-v="one"]');
  const pages = readPdf((await download(page, () => page.click('[data-act="bd-pdfgo"]'))).path), lines = pages.flatMap(p => p.lines);
  for (const [i, p] of pages.entries()) for (const l of p.lines) assert.ok(l.right < p.width - 5 && l.bottom < p.height - 5, `page ${i + 1} cuts off "${l.text}"`);
  const tall = words => { const l = lines.find(l => l.text.includes(words)); assert.ok(l, `"${words}" is printed`); return l.bottom - l.top; };
  const rule = tall("Always use positive marking"), last = tall("The writing may contain very few");
  assert.ok(Math.abs(rule - last) < 0.5, `the grid's words are as big as the rules' (${last}, ${rule})`);
  const across = pages.filter(p => p.width > p.height);
  assert.equal(across.length, 3, "the grid's three pages are turned");
  assert.ok(across.every(p => /Content.*Accuracy.*Language resource/.test(p.text)), "each with its columns' headings");
});

// Where the ink is in a box of a picture: its left, top, right and bottom, in shares of the picture's width
function inkIn(shot, { x, y, right, foot }) {
  const w = shot.getWidth(), data = shot.getPixels(), stride = shot.getStride(), n = shot.getNumberOfComponents();
  let [l, t, r, b] = [Infinity, Infinity, -1, -1];
  for (let v = Math.floor(y * w); v < foot * w; v++) for (let u = Math.floor(x * w); u < right * w; u++)
    if (data[v * stride + u * n] < 128) { l = Math.min(l, u); r = Math.max(r, u); t = Math.min(t, v); b = Math.max(b, v); }
  return [l, t, r, b].map(k => k / w);
}
web("typed Urdu and Chinese are in the PDF, where the page has them", { at: "higher-urdu/library", viewport: { width: 1400, height: 1500 }, context: { deviceScaleFactor: 2 } }, async page => {
  await page.click('[data-act="new-question"]');
  await until(page, () => document.activeElement.isContentEditable);
  await page.keyboard.insertText("یہ میرا سکول ہے");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Translate 我的学校很大。");
  await page.keyboard.press("Escape");
  await page.click('[data-ed="save"]');
  await until(page, () => /\/edit\/local-/.test(location.pathname));
  const id = page.url().match(/local-[^/?#]+/)[0];
  await visit(page, paperAt(`~${id}`, {}, "Urdu", "higher-urdu"));
  const sheet = page.locator(".bd-page", { hasText: "میرا" }).first();
  await sheet.scrollIntoViewIfNeeded();
  await idle(page);
  const lines = await sheet.evaluate(p => { const s = p.getBoundingClientRect(); return [...p.querySelectorAll(".run")].filter(e => /میرا|学校/.test(e.textContent)).map(e => {
    const r = e.getBoundingClientRect(), up = r.height * 0.7;
    return { text: e.textContent, x: (r.left - s.left - 3) / s.width, right: (r.right - s.left + 3) / s.width, y: (r.top - s.top - up) / s.width, foot: (r.bottom - s.top + up) / s.width }; }); });
  assert.equal(lines.length, 2, `both are on the page (${JSON.stringify(lines)})`);
  const shown = new mupdf.Image(await sheet.screenshot()).toPixmap();
  await page.click('[data-act="bd-printwin"]');
  const file = await download(page, () => page.click('[data-act="bd-pdfgo"]'));
  const doc = mupdf.Document.openDocument(fs.readFileSync(file.path), "application/pdf"), text = readPdf(file.path);
  const at = text.findIndex(p => /Translate/.test(p.text));
  assert.ok(at >= 0, "the English beside them is still text");
  const printed = doc.loadPage(at).toPixmap(mupdf.Matrix.scale(3, 3), mupdf.ColorSpace.DeviceRGB, false, true);
  for (const l of lines) {
    const page = inkIn(shown, l), pdf = inkIn(printed, l), off = Math.max(...page.map((v, i) => Math.abs(v - pdf[i]))) * text[at].width;
    assert.ok(off < 1.2, `"${l.text}" is as the page has it (${off.toFixed(2)} pt off: ${page.map(v => v.toFixed(3))}, in the PDF ${pdf.map(v => v.toFixed(3))})`);
  }
});

// Higher Photography prints each paper's photographs for Questions 11 and 12 on a sheet each, 1 and 2
web("a question brings only its own photograph's sheet, under its number in the paper", { at: paperAt("~modern_2019_p1_q12~modern_2025_p1_q12", {}, "Photographs", "higher-photography") }, async page => {
  await page.click('[data-act="bd-jump"][data-v="2"]');
  const sheets = page.locator('#main img[src*="-supp-"]');
  await shows(page, "Supplementary sheet 1 for use with question 1");
  assert.deepEqual(await sheets.evaluateAll(l => l.map(i => [i.src.match(/modern_\d+-supp-\d+/)[0], i.parentElement.textContent.trim()])),
    [["modern_2019-supp-2", "Supplementary sheet 1 for use with question 1"], ["modern_2025-supp-2", "Supplementary sheet 2 for use with question 2"]]);
});

// 2026 Paper 1's Questions 1 to 3 are about one article, 2025's about another
const passages = page => page.locator('#main [data-key="source:case"]').evaluateAll(l => l.map(e => e.dataset.item));
web("questions together share one printing of their passage, and those kept apart are marked", { at: paperAt("~modern_2026_p1_q1~modern_2026_p1_q2~modern_2025_p1_q1~modern_2026_p1_q3", {}, "Reading", "higher-french") }, async page => {
  await until(page, () => document.querySelectorAll('#main [data-item="modern_2026_p1_q3"][data-key]').length > 1);
  assert.deepEqual(await passages(page), ["modern_2026_p1_q1", "modern_2025_p1_q1", "modern_2026_p1_q3"], "printed again only after another article");
  const apart = page.locator(".bd-capart");
  assert.deepEqual(await apart.evaluateAll(l => l.map(e => e.closest("[data-id]").dataset.id)), ["modern_2026_p1_q3"], "the question kept from its passage");
  assert.match(await apart.getAttribute("title"), /question 2\b/, "and which question to put it beside");
  await fromMenu(page, "modern_2025_p1_q1", "bd-remove");
  await until(page, () => document.querySelectorAll('#main [data-key="source:case"]').length === 1);
  assert.equal(await apart.count(), 0, "nothing to mark once they are together");
});

web("a question's own words call it by its number in the paper", { at: paperAt("~modern_2026_p1_q4~modern_2026_p1_q3", {}, "Rivers", "higher-geography") }, async page => {
  await shows(page, "Study Diagram Q1");
  await shows(page, "Look at Diagram Q2");
  const named = (await page.locator("#main .bd-page").allInnerTexts()).join(" ").match(/Diagram Q\d/g);
  assert.deepEqual([...new Set(named)].sort(), ["Diagram Q1", "Diagram Q2"], "none by its number in the exam");
});

web("a marking scheme calls its question by its number in the paper", { at: paperAt("~modern_2016_p1_q10", {}, "Roads", "higher-geography") }, async page => {
  await page.click('[data-act="bd-jump"][data-v="ms"]');
  await shows(page, "Diagram Q1C makes it clear");
  const named = (await page.locator("#main .bd-page").allInnerTexts()).join(" ").match(/Diagram Q\d+/g);
  assert.deepEqual([...new Set(named)], ["Diagram Q1"], "none by its number in the exam");
});

// ---------- changing a paper ----------
web("a moved question stays where it's put, and can be put back", { at: paperAt(FOUR) }, async page => {
  const [first, second, ...rest] = await contents(page);
  assert.equal(first, "modern_2026_p1_q1");
  await row(page, first).click();
  await page.keyboard.press("Alt+ArrowDown");
  await until(page, id => document.querySelector('[data-act="bd-qmenu"]').dataset.id === id, second);
  const pages = () => page.locator("#main [data-item][data-key=stem]").evaluateAll(l => l.map(e => e.dataset.item));
  assert.deepEqual((await pages()).slice(0, 2), [second, first], "the pages follow the contents");
  await reload(page);
  assert.deepEqual(await contents(page), [second, first, ...rest], "the same after a reload");
  await row(page, first).dragTo(row(page, second), { targetPosition: { x: 60, y: 4 } });
  await until(page, id => document.querySelector('[data-act="bd-qmenu"]').dataset.id === id, first);
  await page.click('[data-act="bd-undo"][data-d="-1"]');
  await until(page, id => document.querySelector('[data-act="bd-qmenu"]').dataset.id === id, second);
});

async function leaveOutA(page) {                   // by keyboard
  await fromMenu(page, TRAIN, "bd-parts");
  await page.locator(`[data-act="bd-remove"][data-id="${TRAIN}"]:visible`).focus();
  await page.keyboard.press("Tab");
  const box = page.locator('[data-act="bd-pdrop"][data-part="a"]:focus');
  await until(page, () => { const r = document.activeElement.getBoundingClientRect(); return document.activeElement.dataset.part === "a" && r.top > 60 && r.bottom < innerHeight; });
  await box.press("Space");
  await shows(page, "4 questions · 21 marks");
}

web("a part left out leaves the paper, its marks and its scheme, and comes back", { at: paperAt(FOUR, { cover: true }), context: { reducedMotion: "reduce" } }, async page => {
  await toSection2(page);
  await shows(page, "Total marks — 25");
  await fromMenu(page, TRAIN, "bd-parts");
  await page.locator(`#main [data-item="${TRAIN}"][data-key="a"]`).scrollIntoViewIfNeeded();
  await page.click('[data-act="bd-pdrop"][data-part="a"]');
  await shows(page, "4 questions · 21 marks");
  await toSection2(page);
  await shows(page, "Total marks — 21");
  await gone(page, `#main [data-item="${TRAIN}"][data-key="a"]`);
  await page.click('[data-act="bd-jump"][data-v="ms"]');
  await row(page, TRAIN).click();
  await shows(page, "The passenger and engine are travelling at the same velocity");
  assert.doesNotMatch(await page.locator("#main").innerText(), /3·0759/, "the answer to part (a) is gone");
  await toSection2(page);
  await page.click('[data-act="bd-pkeep"]');
  await shows(page, "4 questions · 25 marks");
  await page.mouse.move(675, 600);
  await page.mouse.wheel(0, 800);                 // (it's printed on the next page)
  await shows(page, "Determine the tension");
  await toSection2(page);
  await shows(page, "Total marks — 25");
  await page.click('[data-act="bd-jump"][data-v="ms"]');
  await row(page, TRAIN).click();
  await shows(page, "3·0759");
});

web("a removed question comes back with Undo", { at: paperAt(FOUR) }, async page => {
  const all = await contents(page);
  await fromMenu(page, TRAIN, "bd-remove");
  await shows(page, "3 questions · 16 marks");
  await page.keyboard.press("Control+z");
  await shows(page, "4 questions · 25 marks");
  assert.deepEqual(await contents(page), all, "in its old place");
});

web("a question removed takes its answer space and page break with it, and Undo brings them back", { at: paperAt("A1BApC") }, async page => {
  await fromMenu(page, TRAIN, "bd-spaces");
  await page.click(`[data-act="bd-sp"][data-key="${TRAIN}|b.i"][data-d="1"]`);
  await page.click('[role="dialog"] [data-dlg="0"]');
  await fromMenu(page, TRAIN, "bd-break");
  const set = page.locator('[data-act="bd-spaceall"]'), broken = row(page, TRAIN).locator(".bd-cflag").first();
  await set.waitFor();
  await broken.waitFor();
  const all = await contents(page), undo = () => page.locator(".toast button", { hasText: "Undo" }).last().click();
  await fromMenu(page, TRAIN, "bd-remove");
  await shows(page, "1 question · 14 marks");
  assert.equal(await set.count(), 0, "no answer space is left set by hand");
  await undo();
  await set.waitFor();
  await broken.waitFor();
  await page.click('[data-act="bd-cmenu"]');
  await page.click('.pop [data-act="bd-clear"]');
  await page.click('[role="dialog"] [data-dlg="1"]');
  await shows(page, "No questions yet");
  assert.equal(await set.count(), 0, "nor once every question is removed");
  await undo();
  await set.waitFor();
  await broken.waitFor();
  assert.deepEqual(await contents(page), all, "in their old places");
});

web("a question removed on its own page goes back with Undo as it was", { at: paperAt(FOUR) }, async page => {
  const all = await contents(page);
  await leaveOutA(page);
  await fromMenu(page, TRAIN, "open");
  const add = page.locator(`[data-add="${TRAIN}"]:visible`);
  await add.click();
  await until(page, id => document.querySelector(`[data-add="${id}"]`).getAttribute("aria-pressed") === "false", TRAIN);
  await page.locator(".toast button", { hasText: "Undo" }).last().click();
  await until(page, id => document.querySelector(`[data-add="${id}"]`).getAttribute("aria-pressed") === "true", TRAIN);
  await page.click('[data-go="build"]:visible');
  await shows(page, "4 questions · 21 marks");
  assert.deepEqual(await contents(page), all, "in its old place");
});

web("a taller answer space moves only what's under it", { at: paperAt("ApC") }, async page => {
  const before = await tops(page, TRAIN);
  await fromMenu(page, TRAIN, "bd-spaces");
  const add = page.locator(`[data-act="bd-sp"][data-key="${TRAIN}|b.i"][data-d="1"]`);
  await add.click();
  await add.click();
  await page.click('[role="dialog"] [data-dlg="0"]');
  await gone(page, '[role="dialog"]');
  const after = await tops(page, TRAIN), moved = key => after[key] - before[key];
  for (const key of ["a", "b", "b.i"]) assert.ok(Math.abs(moved(key)) < 0.002, `(${key}) stays where it was (${moved(key)})`);
  assert.ok(moved("b.ii") > 0.03, `(b.ii) is further down (${moved("b.ii")})`);
});

web("questions numbered throughout have the same numbers in the marking scheme", { at: paperAt(FOUR) }, async page => {
  const number = n => until(page, ([id, n]) => document.querySelector(`#main [data-item="${id}"][data-first]`)?.innerText.match(/^\s*(\d+)\./m)?.[1] === n, [TRAIN, String(n)]);
  await toSection2(page);
  await number(1);
  await page.click('[data-act="bd-set"][data-k="numbering"][data-v="throughout"]');
  await number(3);
  await page.click('[data-act="bd-jump"][data-v="ms"]');
  await shows(page, "Expected response");
  await number(3);
});

web("a cover's words and boxes are kept", { at: paperAt(FOUR, { cover: true }) }, async page => {
  await toSection2(page);
  await shows(page, "Scottish candidate number");
  await page.click('[data-act="cv-open"]');
  await page.locator('[data-cv="date"]:visible').first().click();
  await page.keyboard.type("Friday 13 November");
  await page.locator('label:has([data-act="cv-field"][data-v="scn"])').click();
  await page.click('[data-act="cv-done"]');
  await reload(page);
  await toSection2(page);
  await shows(page, "Friday 13 November", "#bd-book-2");
  assert.doesNotMatch(await page.locator("#bd-book-2").innerText(), /Scottish candidate number/, "the box taken off");
});

web("the time is typed in hours and minutes, printed on the cover and kept", { at: paperAt("ApCA1B", { cover: true }) }, async page => {
  const hours = '[data-bd-time="h"]', mins = '[data-bd-time="m"]';
  await page.locator(hours).fill("1");
  await page.locator(mins).click();                          // from one straight to the other
  await page.keyboard.press("Control+a");
  await shows(page, "1 hour 25 minutes", ".bd-page");         // the page drawn again leaves the minutes selected
  await page.keyboard.type("52");
  await page.keyboard.press("Enter");
  await shows(page, "1 hour 52 minutes", ".bd-page");
  await page.click('[data-act="bd-time"][data-d="5"]');
  await shows(page, "1 hour 57 minutes", ".bd-page");
  await page.locator(mins).fill("soon");
  await page.locator(mins).press("Enter");
  assert.equal(await page.locator(mins).inputValue(), "57", "words are no time");
  await page.locator(hours).fill("0");
  await page.locator(hours).press("Tab");
  await shows(page, "57 minutes", ".bd-page");
  await reload(page);
  await shows(page, "57 minutes", ".bd-page");
  assert.deepEqual([await page.locator(hours).inputValue(), await page.locator(mins).inputValue()], ["0", "57"]);
});

// ---------- what a paper's headings, covers and marking scheme say ----------
async function words(page, sel) {                   // a page's, brought into view: one out of it may not be drawn
  const at = page.locator(sel).first();
  await at.scrollIntoViewIfNeeded();
  await until(page, s => document.querySelector(s).innerText.trim(), sel);
  return (await at.innerText()).replace(/\s+/g, " ");
}
const cover = n => `#bd-book-${n} .bd-page[data-kind="cover"]`;
const setLayout = (page, k) => page.locator(`label:has([data-bd-set="${k}"])`).click();

web("a test of one section prints its total, and no section number", { at: paperAt("ApCA1B", { cover: true }) }, async page => {
  const read = [await words(page, cover(1)), await words(page, '#bd-book-1 .bd-page[data-kind="questions"]')];
  for (const text of read) assert.match(text, /Total marks — 23 Attempt ALL questions/, "the total, over what to attempt");
  assert.equal(await page.locator('[data-act="bd-set"][data-k="booklets"]').count(), 0, "no choice of one or two booklets, which would change nothing");
  await page.click('[data-act="bd-jump"][data-v="ms"]');
  read.push(await words(page, "#main .bd-mspage:has([data-item])"));
  assert.match(read[2], /Marking instructions for each question/);
  for (const text of read) assert.doesNotMatch(text, /section \d/i, "no section is numbered");
});

web("the covers say where Section 1 is answered, as the answer grid is put in and taken out", { at: paperAt(FOUR, { cover: true }) }, async page => {
  const both = async () => [await words(page, cover(1)), await words(page, cover(2))];
  let [first, second] = await both();
  assert.match(first, /circle your answer/i, "without a grid, the question paper has the answers circled");
  assert.match(first, /give this booklet and your question and answer booklet/, "and is handed in too");
  assert.match(second, /circle your answer.* in the question paper/i, "the other cover says so");
  assert.match(second, /answers to Section 2 clearly in the spaces/, "the spaces are Section 2's");
  await setLayout(page, "grid");
  await shows(page, "Record your answers on the answer grid on page 02.", "#bd-book-2");
  [first, second] = await both();
  assert.doesNotMatch(first + second, /circle/i, "with the grid, nothing is circled");
  assert.match(first, /give your question and answer booklet/, "and only the booklet with the grid is handed in");
  await setLayout(page, "gridHow");
  await shows(page, "Instructions for completion of Section 1 are given on page 02", "#bd-book-2");
  await setLayout(page, "grid");
  await page.click('[data-act="bd-set"][data-k="space"][data-v="false"]');
  await shows(page, "on separate paper", "#bd-book-2");
  [first, second] = await both();
  assert.match(first, /circle your answer/i, "without answer space, the multiple choice is still circled");
  assert.match(first, /give this booklet and your answers/, "and handed in with the separate answers");
  assert.match(second, /give the question paper and your answers/, "as the other cover says");
});

web("worksheets have boxes for the candidate's name, and are handed in", { at: paperAt("~modern_2026_p1_q2", { cover: true }, "Worksheets", "ah-engineering-science") }, async page => {
  assert.match(await words(page, cover(2)), /Full name of centre.*Worksheet for question 1/, "the boxes, over the sheets' names");
  assert.match(await words(page, cover(1)), /give your answer booklet and worksheets/, "the question paper asks for them");
  await page.click('[data-act="cv-open"]');
  await page.locator('label:has([data-act="cv-field"][data-v="scn"])').click();
  await page.click('[data-act="cv-done"]');
  assert.doesNotMatch(await words(page, cover(2)), /Scottish candidate number/, "a box can be taken off");
});

// Higher French (old) 2018's Writing, marked by the general principles alone: its printed grid's "Content" is 194.8 pt
// from the turned page's edge
web("a question marked by the general principles is in the scheme, its grid where it's printed", { at: paperAt("~old_2018_p3_q1", {}, "Writing", "higher-french") }, async page => {
  await page.click('[data-act="bd-jump"][data-v="ms"]');
  const across = page.locator("#main .bd-land"), heading = across.first().getByText("Content", { exact: true }).first();
  await heading.scrollIntoViewIfNeeded();
  const [at, sheet] = [await heading.boundingBox(), await across.first().boundingBox()], left = (at.x - sheet.x) * 842 / sheet.width;
  assert.ok(Math.abs(left - 194.8) < 1.5, `the grid's first heading is ${left} pt across`);
  const row = '#main .bd-mspage [data-item="old_2018_p3_q1"]';
  await page.locator(row).scrollIntoViewIfNeeded();
  await shows(page, "1. Use the general marking principles. 10", row);
});

const LONG = "Higher Physics Unit 1 and Unit 2 revision assessment for all classes in the fourth, fifth and sixth years, with questions on motion, forces, energy, momentum, gravitation, special relativity and the stars";
web("a long title is clear of everything round it, on the page and in the PDF", { at: paperAt("ApC", { cover: true }, LONG) }, async page => {
  const boxes = await page.locator("#main .cv-cover").first().evaluate(c => {
    const top = c.getBoundingClientRect(), pt = 842 / top.height;
    return Object.fromEntries(["title", "when", "name"].map(k => {
      const r = document.createRange();
      r.selectNodeContents(c.querySelector(`.cv-${k}`));
      const b = [...r.getClientRects()];
      return [k, { left: Math.min(...b.map(r => r.left - top.left)) * pt, right: Math.max(...b.map(r => r.right - top.left)) * pt, top: Math.min(...b.map(r => r.top - top.top)) * pt, bottom: Math.max(...b.map(r => r.bottom - top.top)) * pt }];
    }));
  });
  const clear = ({ title, when, name }, where) => {
    assert.ok(title.bottom <= when.top + 1, `${where}, the title ends at ${title.bottom}, the time starts at ${when.top}`);
    assert.ok(when.bottom < 274, `${where}, the time ends at ${when.bottom}, over the rule at 274`);
    assert.ok(title.right < name.left, `${where}, the title reaches ${title.right}, the booklet's name starts at ${name.left}`);
  };
  clear(boxes, "on the page");
  await page.click('[data-act="bd-printwin"]');
  await page.click('[data-act="bd-pdffiles"][data-v="one"]');
  const [{ lines }] = readPdf((await download(page, () => page.click('[data-act="bd-pdfgo"]'))).path);
  const last = lines.findLast(l => /relativity|stars/.test(l.text)), when = lines.find(l => /^Time allowed/.test(l.text)), name = lines.find(l => /^Question and answer/.test(l.text));
  clear({ title: { ...last, right: Math.max(...lines.filter(l => l.top >= 157 && l.bottom <= last.bottom && l.left < 100).map(l => l.right)) }, when, name }, "in the PDF");
});

web("on a touch screen the cover's pencil covers none of its words", { at: paperAt("~modern_2026_p1_q1~modern_2026_p1_q3~modern_2026_p1_q5~modern_2026_p1_q8", { cover: true }, "Geography", "higher-geography"), ...IPAD }, async page => {
  const over = await page.locator("#main .bd-page[data-kind=cover]").first().evaluate(cover => {
    const p = cover.querySelector(".bd-coveredit").getBoundingClientRect(), walk = document.createTreeWalker(cover.querySelector(".cv-cover"), NodeFilter.SHOW_TEXT), out = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const r = document.createRange();
      r.selectNodeContents(n);
      if (n.data.trim() && [...r.getClientRects()].some(b => b.left < p.right && b.right > p.left && b.top < p.bottom && b.bottom > p.top)) out.push(n.data);
    }
    return p.width ? out : ["no pencil"];
  });
  assert.deepEqual(over, []);
});

// Firefox leaves out a border thinner than a pixel on some of a scaled cover's boxes
web("every box to fill in has all its lines", { at: paperAt(FOUR, { cover: true }) }, async page => {
  await page.click('[data-act="cv-open"]');
  await page.locator(".cv-win .cv-answers .cv-digits").waitFor();
  const boxes = await page.locator(".cv-win .cv-answers :is(.cv-box, .cv-cells)").evaluateAll(l => l.map(b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  const { rgb } = await screen(page), ink = pts => Math.min(...pts.map(([x, y]) => rgb(x, y)[0]));
  const near = v => [-2, -1, 0, 1].map(d => Math.floor(v) + d);
  assert.ok(boxes.length > 8, "the boxes are there");
  for (const [k, [l, t, r, b]] of boxes.entries()) {
    const x = l + 5, y = (t + b) / 2;
    const sides = { top: near(t).map(v => [x, v]), bottom: near(b).map(v => [x, v]), left: near(l).map(v => [v, y]), right: near(r).map(v => [v, y]) };
    for (const [side, pts] of Object.entries(sides)) assert.ok(ink(pts) < 215, `box ${k + 1} has no ${side} line (${ink(pts)})`);
  }
});

// ---------- the page around it ----------
web("zooming the pages moves nothing on them", { at: paperAt("ApC") }, async page => {
  const width = () => page.locator(`#main [data-item="${TRAIN}"][data-key="stem"]`).first().evaluate(e => e.getBoundingClientRect().width);
  const before = await tops(page, TRAIN), was = await width();
  await page.click('[data-act="bd-zoom"][data-d="1"]');
  await until(page, ([id, w]) => document.querySelector(`#main [data-item="${id}"][data-key="stem"]`).getBoundingClientRect().width > w * 1.05, [TRAIN, was]);
  const after = await tops(page, TRAIN);
  for (const key in before) assert.ok(Math.abs(after[key] - before[key]) < 0.002, `(${key}) moved by ${after[key] - before[key]} of the page's width`);
});

web("a shared paper opens the same in another browser", { at: paperAt(FOUR, { cover: true }) }, async (page, { elsewhere }) => {
  await leaveOutA(page);
  await row(page, "modern_2026_p1_q1").click();
  await page.keyboard.press("Alt+ArrowDown");
  await until(page, () => document.querySelector('[data-act="bd-qmenu"]').dataset.id === "modern_2026_p1_q2");
  await page.click('[data-act="bd-share"]');
  const link = await page.waitForFunction(() => [...document.querySelectorAll("input, textarea")].map(e => e.value).find(v => /^http.*#/.test(v))).then(h => h.jsonValue());
  const other = await elsewhere();
  await visit(other, new URL(link).pathname.slice(1) + new URL(link).hash);
  await shows(other, "4 questions · 21 marks");
  await toSection2(other);
  await shows(other, "Total marks — 21");
  assert.deepEqual(await contents(other), await contents(page), "the same questions in the same order");
});

web("the contents light the first question of the section jumped to", { at: paperAt(FOUR) }, async page => {
  await toSection2(page);
  await until(page, id => document.querySelector('[role="listitem"][data-inview="true"]')?.dataset.id === id, TRAIN);
});

web("the marks breakdown is in view however long the paper, and opens over it", { at: paperAt(codes("A0", 25) + codes("A1", 6)) }, async page => {
  const breakdown = page.locator('[data-act="bd-balance"]'), dynamics = page.locator(".bd-left").getByText("Routine or non-routine");
  const inside = async (what, name) => {
    const b = await what.boundingBox();
    assert.ok(b && b.y >= 0 && b.y + b.height <= 900, `${name} is on the screen (${JSON.stringify(b)})`);
  };
  await inside(breakdown, "the breakdown's title");
  assert.equal(await dynamics.isVisible(), false, "folded at first");
  const last = page.locator('.bd-left [role="listitem"]').last();
  await last.scrollIntoViewIfNeeded();
  await inside(last, "the last question");
  await inside(breakdown, "the breakdown's title, the contents scrolled");
  const at = await last.evaluate(r => r.getBoundingClientRect().bottom), top = (await breakdown.boundingBox()).y;
  assert.ok(at <= top, `the last question is clear of the breakdown (${at}, ${top})`);
  await breakdown.click();
  await dynamics.waitFor();
  await reload(page);
  await dynamics.waitFor();
  await inside(page.locator('.bd-left [role="listitem"]').first(), "the first question, the breakdown open");
});

web("on an iPad the paper's panel fits its buttons, and Escape closes it", { at: paperAt(FOUR), ...IPAD }, async page => {
  const button = page.locator('[data-act="bd-lay"]');
  await button.tap();
  const more = page.locator('[data-act="bd-more"]'), print = page.locator('[data-act="bd-printwin"]');
  await more.waitFor();
  const right = async l => { const b = await l.boundingBox(); return b.x + b.width; };
  assert.ok(await right(more) <= await right(print) + 1, `its last button ends at ${await right(more)}, the one over it at ${await right(print)}`);
  await page.keyboard.press("Escape");
  await gone(page, '[data-act="bd-more"]');
  assert.equal(await button.getAttribute("aria-pressed"), "false", "its button is not left pressed");
});

web("a question is found, removed and brought back by touch on a phone", { at: paperAt(FOUR), ...PHONE }, async page => {
  const right = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(right <= 390, `the page fits the screen (${right})`);
  const buttons = async () => (await page.locator('[data-act="bd-side"]').boundingBox()).y;
  const top = await buttons();
  await page.tap('[data-act="bd-side"]');
  await row(page, TRAIN).tap();
  await page.locator(`[data-act="bd-remove"][data-id="${TRAIN}"]:visible`).waitFor();
  assert.equal(await buttons(), top, "the buttons above the pages stay where they were");
  await page.tap(`[data-act="bd-remove"][data-id="${TRAIN}"]:visible`);
  await page.tap('[data-act="bd-lay"]');
  await shows(page, "3 questions · 16 marks");
  await page.locator(".toast button", { hasText: "Undo" }).last().tap();
  await shows(page, "4 questions · 25 marks");
  await page.tap('[data-act="bd-printwin"]');
  const go = await page.locator('[data-act="bd-pdfgo"]').boundingBox();
  assert.ok(go.x >= 0 && go.x + go.width <= 390 && go.y + go.height <= 800, `the PDF button is on the screen (${JSON.stringify(go)})`);
});
