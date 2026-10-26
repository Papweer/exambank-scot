// the builder with some questions: course ids(comma) out [space key=value,...]
import { firefox } from "playwright";
const [course, ids, out, sets = ""] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1400 }, deviceScaleFactor: 1.5 });
page.on("pageerror", e => console.log("pageerror", e.message));
await page.goto(`http://127.0.0.1:8100/${course}/build`); await page.waitForTimeout(2500);
await page.evaluate(ids => { state.basket = ids.split(","); BD.space.clear(); go("build"); }, ids);
await page.waitForTimeout(2500);
await page.evaluate(sets => { for (const kv of sets.split(",").filter(Boolean)) { const [k, v] = kv.split("="); bdSetSpace(k, +v); } }, sets);
await page.waitForTimeout(1500);
const pages = await page.$$(".bd-book .bd-page");
const el = pages.find ? pages[Math.min(pages.length - 1, 1)] : pages[0];
await el.screenshot({ path: out });
await browser.close();
