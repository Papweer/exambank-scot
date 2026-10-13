// Screenshots of pieces for the comparison (tools/converter/compare.py runs it):
//   echo '{"base": "http://127.0.0.1:PORT", "course": "...", "ids": [...], "out": "dir"}' | node tools/shoot.mjs
// Chromium (Playwright's, pinned) at 3 px per pt with hinting off (sqa-font is unhinted); one PNG per piece,
// <out>/<id>--<side>--<piece>.png; prints the list of files written as JSON.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const job = JSON.parse(fs.readFileSync(0, "utf8"));
fs.mkdirSync(job.out, { recursive: true });
const browser = await chromium.launch({ args: ["--font-render-hinting=none", "--disable-lcd-text"] });
const page = await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 3 });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
const written = [];
for (let k = 0; k < job.ids.length; k += 20) {
  const ids = job.ids.slice(k, k + 20);
  await page.goto(`${job.base}/tools/devsite/pieces.html?compare=1&course=${job.course}&ids=${ids.join(",")}`);
  await page.waitForSelector("body[data-ready='1']", { timeout: 60000 });
  for (const el of await page.$$(".piece[id]")) {           // (the pieces themselves, not a scheme row's cells)
    const id = await el.getAttribute("id");
    const box = await el.boundingBox();
    if (!box || box.width < 1 || box.height < 1) continue;      // an empty piece (nothing but a region of space)
    const file = path.join(job.out, id.slice(3) + ".png");
    await el.screenshot({ path: file, animations: "disabled" });
    written.push(file);
  }
}
await browser.close();
process.stdout.write(JSON.stringify({ written, errors }));
