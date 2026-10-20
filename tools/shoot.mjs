// Screenshots of pieces for the comparison (tools/converter/compare.py runs it):
//   echo '{"base": "http://127.0.0.1:PORT", "course": "...", "ids": [...], "out": "dir", "workers": 6}' | node tools/shoot.mjs
// Chromium (Playwright's, pinned) at 3 px per pt with hinting off (sqa-font is unhinted). Each paper piece and each
// scheme frame (tools/devsite/pieces.html) three times: whole, its text alone and its drawings alone (the layer a
// class on the page: one load a batch), <out>/<id>--<side>--<piece>.png, ...--text.png, ...--graphics.png; and
// where its objects were drawn, <out>/<id>--<side>--<piece>.json (pieces.html's pieceMeta, from the shot's corner).
// `workers` pages shoot batches side by side; each shot is the page's own capture of the piece's box snapped to
// whole pixels (Page.captureScreenshot, fast encoding). Prints the pieces written as JSON.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const job = JSON.parse(fs.readFileSync(0, "utf8"));
const DPR = 3, BATCH = 8;
fs.mkdirSync(job.out, { recursive: true });
const browser = await chromium.launch({ args: ["--font-render-hinting=none", "--disable-lcd-text"] });
const context = await browser.newContext({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: DPR });
const errors = [], written = [];
const batches = [];
for (let k = 0; k < job.ids.length; k += BATCH) batches.push(job.ids.slice(k, k + BATCH));
let next = 0;

async function worker() {
  const page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const cdp = await context.newCDPSession(page);
  while (next < batches.length) {
    const ids = batches[next++];
    await page.goto(`${job.base}/tools/devsite/pieces.html?compare=1&course=${job.course}&ids=${ids.join(",")}`);
    await page.waitForSelector("body[data-ready='1']", { timeout: 120000 });
    const meta = await page.evaluate(() => window.pieceMeta);
    const shots = Object.entries(meta).filter(([, m]) => m.clip[2] > 0 && m.clip[3] > 0);   // (an empty piece: none)
    for (const layer of ["", "text", "graphics"]) {
      await page.evaluate(l => {
        document.body.classList.remove("layer-text", "layer-graphics");
        if (l) document.body.classList.add(`layer-${l}`);
      }, layer);
      for (const [id, m] of shots) {
        const [x, y, width, height] = m.clip;
        const shot = await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true,
          captureBeyondViewport: true, clip: { x, y, width, height, scale: DPR } });
        fs.writeFileSync(path.join(job.out, `${id.slice(3)}${layer ? `--${layer}` : ""}.png`), Buffer.from(shot.data, "base64"));
      }
    }
    for (const [id, m] of shots) {
      fs.writeFileSync(path.join(job.out, `${id.slice(3)}.json`), JSON.stringify(m));
      written.push(id.slice(3));
    }
  }
  await page.close();
}
await Promise.all(Array.from({ length: Math.max(1, Math.min(job.workers || 6, batches.length)) }, worker));
await browser.close();
process.stdout.write(JSON.stringify({ written, errors }));
