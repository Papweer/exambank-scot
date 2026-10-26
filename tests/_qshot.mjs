import { firefox } from "playwright";
const [url, out] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1400 }, deviceScaleFactor: 2 });
await page.goto(url); await page.waitForTimeout(3500);
await page.evaluate(() => { for (const h of document.querySelectorAll("header, .topbar, nav")) h.style.display = "none"; });
const el = await page.$(".piece");
await el.screenshot({ path: out });
await browser.close();
