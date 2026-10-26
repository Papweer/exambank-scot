// screenshot the review page's original and converted panes, cut into strips: course id side outprefix [strips]
import { firefox } from "playwright";
const [course, id, side, out, n = "3"] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1400 }, deviceScaleFactor: 1.5 });
await page.goto(`http://127.0.0.1:8770/tools/devsite/review.html?course=${course}#${id}:${side}`);
await page.waitForFunction(() => document.querySelector("#c") && !document.querySelector("#c .note"), null, { timeout: 30000 });
await page.waitForTimeout(2500);
await page.evaluate(() => { for (const e of document.querySelectorAll("header, .bar, .top, #keys")) e.style.position = "static"; });
const o = await (await page.$(".pair")).boundingBox();
const k = +n;
for (let i = 0; i < k; i++)
  await page.screenshot({ path: `${out}_${i}.png`, fullPage: true, clip: { x: o.x, y: o.y + o.height * i / k, width: o.width, height: o.height / k + 20 } });
await browser.close();
