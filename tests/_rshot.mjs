import { firefox } from "playwright";
const [course, id, side, out, pane = "c"] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1400 }, deviceScaleFactor: 1.5 });
await page.goto(`http://127.0.0.1:8770/tools/devsite/review.html?course=${course}#${id}:${side}`);
await page.waitForFunction(() => document.querySelector("#c") && !document.querySelector("#c .note"), null, { timeout: 30000 });
await page.waitForTimeout(2500);
await (await page.$("#" + pane)).screenshot({ path: out });
await browser.close();
