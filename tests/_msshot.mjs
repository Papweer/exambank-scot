import { firefox } from "playwright";
const [course, id, out] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1400 }, deviceScaleFactor: 1.5 });
await page.goto(`http://127.0.0.1:8100/${course}/question/${id}`); await page.waitForTimeout(2500);
await page.evaluate(() => { state.tab = "scheme"; render(); }); await page.waitForTimeout(2500);
await (await page.$("main")).screenshot({ path: out });
await browser.close();
