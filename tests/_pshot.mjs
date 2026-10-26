import { firefox } from "playwright";
const [url, out, sel = "main"] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 1400 }, deviceScaleFactor: 1.5 });
await page.goto(url); await page.waitForTimeout(3500);
const el = await page.$(sel);
await el.screenshot({ path: out });
await browser.close();
