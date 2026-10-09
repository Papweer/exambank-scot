// End-to-end check of the site in a headless browser (Chrome via Playwright).
//   cd tests && npm install && npm test        (optionally: BROWSER=firefox npm test)
// Serves ../site on a local port, walks through every view, exports both PDFs and fails on any console error,
// page error or failed request.
import { chromium, firefox } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../site");
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "out");
const PORT = 8765;
fs.mkdirSync(OUT, { recursive: true });

const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: SITE, stdio: "ignore" });
await new Promise(r => setTimeout(r, 800));
const engine = process.env.BROWSER === "firefox" ? firefox : chromium;
const browser = await engine.launch(engine === chromium ? { channel: "chrome" } : {});
const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, acceptDownloads: true });

const problems = [];
process.on("uncaughtException", async err => {   // a step failed outright: show what the page reported first
  console.error("FAILED at a step: " + err.message.split("\n").slice(0, 8).join("\n"));
  if (problems.length) console.error(problems.join("\n"));
  try { await page.screenshot({ path: path.join(OUT, "failure.png") }); } catch { }
  process.exit(1);
});
page.on("console", m => { if (m.type() === "error") problems.push("console: " + m.text()); });
page.on("pageerror", e => problems.push("pageerror: " + e.message));
page.on("response", r => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url()}`); });
const base = `http://127.0.0.1:${PORT}/index.html`;
const go = async (hash, wait = 1200) => { await page.goto(base + hash); await page.waitForTimeout(wait); };
const check = (cond, msg) => { if (!cond) problems.push("check failed: " + msg); };
const text = sel => page.textContent(sel);

// browse + filters
await go("#/browse", 2000);
const total = Number(await text(".resultbar b"));
check(total > 250, `browse shows ${total} questions`);
await page.$eval("details:has([data-unit=ODU])", d => d.open = true);
await page.check("[data-unit=ODU]"); await page.waitForTimeout(600);
check(page.url().includes("topic=ODU"), "ticking a unit selects its topics");
await page.uncheck("[data-f=topic][value='ODU.motion']"); await page.waitForTimeout(600);
check(!(await page.isChecked("[data-unit=ODU]")), "unticking a topic clears the unit tick");
await go("#/browse?topic=ODU.collisions&type=mcq&kind=recall");
check(Number(await text(".resultbar b")) < total, "filters narrow the list");
await page.click(".card .thumb"); await page.waitForTimeout(600);
check(await page.$("#modal .qview") !== null, "question modal opens");
await page.click("#modal [data-act=toggle-ms]"); await page.waitForTimeout(300);
check(!(await page.$eval("#modal .ms-wrap", el => el.classList.contains("hidden"))), "marking scheme toggles in the modal");
await page.click("#modal a[href^='#/q/']"); await page.waitForTimeout(500);
check(await page.$eval("#modal", m => m.hidden), "Open page closes the modal");

// practice: setup screen, then items
await go("#/practice");
check(await page.$(".practice .qview") === null, "practice starts on the filter screen");
await go("#/practice?topic=ODU.gravitation&go=1&i=0", 2000);
check(await page.$(".practice .qview") !== null, "practice shows a question after start");
await page.keyboard.press("m"); await page.waitForTimeout(300);
check(!(await page.$eval(".practice .ms-wrap", el => el.classList.contains("hidden"))), "M reveals the marking scheme");
await page.keyboard.press("ArrowRight"); await page.waitForTimeout(500);
check((await text(".practice .toolbar b")) === "2", "arrow key moves to the next question");
await go("#/practice?topic=ODU.gravitation&kind=calculation&only=modern_2024_p2_q1&go=1&i=0", 2500);   // (a)(iii) needs the (a)(i) results
check((await text(".qhead .src")).includes("parts"), "a written question is trimmed to matching parts");
check(await page.$(".given") !== null, "omitted earlier results are given");
await page.click("[data-act=practice-add-parts]"); await page.waitForTimeout(400);
check(Number(await text("#basket-count")) >= 1, "practice can add the shown parts to the paper");

// builder + paper + pdf
await go("#/build");
await page.click("[data-act=basket-clear]").catch(() => {}); await page.click("[data-act=basket-clear]").catch(() => {});
await go("#/browse?topic=ODU.collisions");
await page.$eval("details.autofill", d => d.open = true);
await page.fill("[data-b=nmcq]", "5"); await page.fill("[data-b=wmarks]", "15");
await page.click("[data-act=basket-autofill]"); await page.waitForTimeout(1500);
check(page.url().includes("#/build"), "auto-fill from Browse opens the builder");
const inBasket = Number(await text("#basket-count"));
check(inBasket >= 5, `auto-fill added ${inBasket} questions`);
await go("#/paper?ms=1", 2500);
check((await page.$$(".mscol section")).length === inBasket, "paper view shows the marking scheme beside the pages for every question");
check(await page.$$eval(".mscol section", els => els.every(e => parseFloat(e.style.top) >= 0)), "marking-scheme sections are positioned level with their questions");
check((await page.$$(".pages .blk.answergrid")).length === 0, "no answer grid without answer space");

// part selection: pick parts in the modal, see them in the builder, on the paper (relabelled) and in the share link
await go("#/q/modern_2026_p2_q1", 2000);
await page.click("[data-act=pick-parts]"); await page.waitForTimeout(800);
check((await page.$$("#modal [data-pick]")).length === 6, "part picker lists the leaf parts");   // (a)(i) is split into (A) and (B)
await page.uncheck("[data-pick='a.i.A']"); await page.uncheck("[data-pick='a.i.B']"); await page.uncheck("[data-pick='a.iii']"); await page.uncheck("[data-pick='a.iv']"); await page.waitForTimeout(200);
check((await text("#modal .pickcount")).startsWith("2 of 6"), "picker counts the ticked parts");
await page.click("#modal [data-act=pick-add]"); await page.waitForTimeout(800);
await go("#/build", 2500);
const partialHead = page.locator(".pages .blk.qhead[data-item=modern_2026_p2_q1]");
check(await partialHead.count() === 1, "builder pages contain the partial question");
await partialHead.scrollIntoViewIfNeeded(); await partialHead.hover(); await partialHead.locator("[data-act=ed-parts]").click(); await page.waitForTimeout(500);
check((await page.$$("#modal [data-bp]:checked")).length === 2 && await page.$("#modal textarea[data-bg]") !== null, "parts editor shows the selection and the given text of a dropped dependency");
await page.click("#modal [data-act=modal-close]"); await page.waitForTimeout(300);
check((await page.$$eval(".pages .blk[data-item=modern_2026_p2_q1] .plab, .pages .blk[data-item=modern_2026_p2_q1] .qt-lab", els => els.map(e => e.textContent))).includes("(a)"), "dropped parts are relabelled on the page");
check(await page.$(".pages .blk.given[data-item=modern_2026_p2_q1]") !== null, "the result of a dropped part is given");
check((await partialHead.locator(".src").textContent()).includes("[was (a)(ii)]"), "source label lists the parts used");
await page.locator(".pages .blk.part[data-item=modern_2026_p2_q1]").first().hover(); await page.waitForTimeout(300);
check(await page.$(".pages .blk.qhead[data-item=modern_2026_p2_q1].active") !== null, "hovering anywhere on a question shows its controls");
await page.click("[data-act=ms-toggle]"); await page.waitForTimeout(800);
check(await page.$(".mscol section[data-item=modern_2026_p2_q1] .mstable") !== null, "the marking scheme opens beside the pages in the builder");
await page.click("[data-act=ms-toggle]"); await page.waitForTimeout(500);
check(await page.$(".mscol") === null, "the marking scheme column closes");
await partialHead.hover(); await partialHead.locator("[data-act=ed-break]").click(); await page.waitForTimeout(800);
check(await page.$(".pages .blk.break[data-item=modern_2026_p2_q1]:not([data-auto])") !== null, "a page break can be added before a question");
await go("#/paper", 2500);
check((await page.$$(".pages .blk.qhead")).length === inBasket + 1, "paper view shows every question as pages");
await page.click("[data-act=share-dialog]"); await page.waitForTimeout(400);
const [dlj] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.click("#modal [data-act=paper-download]")]);
const jsonFile = path.join(OUT, "paper.json"); await dlj.saveAs(jsonFile);
check(JSON.parse(fs.readFileSync(jsonFile, "utf8")).items.some(it => it.id === "modern_2026_p2_q1" && it.parts?.join() === "a.ii,b"), "the paper file keeps the part selection");
await page.click("[data-act=modal-close]");

// layout options: answer space, continuous numbering, cover options and sheets
await go("#/build", 1500);
await page.click("[data-act=layout-set][data-key=answerSpace][data-value='1']"); await page.waitForTimeout(400);
await page.click("[data-act=layout-set][data-key=numbering][data-value=continuous]"); await page.waitForTimeout(400);
await page.check("[data-b=marksTable]"); await page.check("[data-b=relationshipsSheet]"); await page.waitForTimeout(300);
await page.fill("[data-b=title]", "Time allowed: 45 minutes."); await page.press("[data-b=title]", "Tab"); await page.waitForTimeout(200);
await page.$eval(".toc .trow details", d => d.open = true);
check((await page.$$(".toc .trow .menu button")).length >= 3, "each contents row has an options menu");
check(await page.$(".panel table.breakdown") !== null, "builder shows the marks breakdown");
check((await page.$$(".pages .blk.lines")).length > 0, "answer space is drawn after parts in the builder");
// drag the bar under the first answer space two lines down
const handle = page.locator(".pages .blk.lines .handle").first();
await handle.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
const hb = await handle.boundingBox();
await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down();
await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + 56, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(800);
check(await page.evaluate(() => JSON.parse(localStorage.hp_basket).items.some(it => Object.keys(it.space).length)), "dragging the bar sets the answer space of that part");
// drag a question into a new place using the contents list
const order = () => page.$$eval(".pages .blk.qhead[data-kind=written]", els => els.map(e => e.dataset.item));
const before = await order();
const rows = page.locator(".toc .trow[data-kind=written]");
await rows.first().scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
const gb = await rows.nth(1).locator(".grip").boundingBox(), tb = await rows.first().boundingBox();
await page.mouse.move(gb.x + 3, gb.y + 3); await page.mouse.down(); await page.mouse.move(gb.x + 3, tb.y + 2, { steps: 8 }); await page.waitForTimeout(300); await page.mouse.up(); await page.waitForTimeout(1200);
const after = await order();
check(after[0] === before[1] && after[1] === before[0], "a question can be dragged into a new position in the contents list");
await go("#/paper", 3000);
const nums = await page.$$eval(".pages .seg .qnum, .pages .cbody .qt-num", els => els.map(e => parseInt(e.textContent)).filter(n => !Number.isNaN(n)));
check(nums.length === inBasket + 1 && nums.every((n, i) => n === i + 1), "continuous numbering runs across the sections, in the number column");
check((await page.$$(".pages .blk.lines")).length > 0, "answer space is drawn after parts");
check((await page.$$(".pages .blk.sheet img")).length === 4, "data sheet and relationships sheet are included");
check((await text(".pages .blk.cover")).includes("Time allowed"), "the title appears on the cover");
check(await page.$(".pages .blk.cover table") !== null, "marks table appears on the cover");
check((await page.$$(".pages .blk.answergrid table.grid tr.q")).length === Number(await page.$$eval(".pages .blk.qhead[data-kind=mcq]", els => els.length)), "with answer space, an answer grid page lists the multiple-choice questions");
check((await page.$$(".pages .blk.instructions .bub")).length === 15 && (await page.$$eval(".pages [data-ref]", els => els.map(e => e.textContent))).every(t => /^page \d\d/.test(t)), "the Section 1 instructions page has its bubbles and resolved page references");
check((await page.$$(".pages .booklet")).length === 2 && (await page.$$(".pages .booklet[data-n='2'] .blk.answergrid")).length === 1, "Paper 1 and Paper 2 are separate booklets, the grid in Paper 2");
check((await page.$$eval(".pages .booklet[data-n='1'] .pg .pageno", els => els[0].textContent)) === "page 01" && (await page.$$eval(".pages .booklet[data-n='2'] .pg .pageno", els => els[0].textContent)) === "page 01", "each booklet numbers its pages from 1");
await page.click("[data-act=export-dialog]"); await page.waitForTimeout(400);
for (const sel of ["[data-act=pdf-paper][data-booklet='1']", "[data-act=pdf-paper][data-booklet='2']", "[data-act=pdf-ms]"]) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.click(`#modal ${sel}`)]);
  const file = path.join(OUT, sel.replace(/\W+/g, "") + ".pdf"); await dl.saveAs(file);
  check(fs.statSync(file).size > 20000, `${sel} produced a PDF`);
}
await page.click("[data-act=modal-close]");
await go("#/families", 1500);
await go("#/papers");

await browser.close();
server.kill();
if (problems.length) { console.error("FAILED\n" + problems.join("\n")); process.exit(1); }
console.log("all checks passed");
