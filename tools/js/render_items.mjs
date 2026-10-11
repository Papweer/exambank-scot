// Render converted items (model output, or the draft) to PNG for the judge, and screenshot the review page.
//   node tools/js/render_items.mjs <id>...          -> tools/convert/render/<id>/<piece>.png, marking-<row>.png: the
//                                                     model's answer (--draft: the draft) as the site renders it
//                                                     (the review page's render view; needs the review server)
//   node tools/js/render_items.mjs --page <id>      -> tools/convert/render/<id>/review.png (the whole review page)
// Uses the Playwright installed for the site tests (tests/node_modules).
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const require = createRequire(join(root, "tests", "package.json"));
const { chromium } = require("playwright");
const BASE = process.env.REVIEW_URL || "http://localhost:8790";

const args = process.argv.slice(2);
const pageMode = args.includes("--page");
const source = args.includes("--draft") ? "draft" : "model";
const ids = args.filter(a => !a.startsWith("--"));

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1400, height: 4000 }, deviceScaleFactor: 1.5 });
page.on("pageerror", e => console.error("page error:", e.message));
for (const id of ids) {
  const out = join(root, "tools", "convert", "render", id);
  mkdirSync(out, { recursive: true });
  await page.goto("about:blank");                       // a hash-only change would not reload the page
  await page.goto(`${BASE}/site/review.html#bank=${id}&id=${id}&render=${source}`, { waitUntil: "networkidle" });
  try {
    await page.waitForSelector("#body .piece", { timeout: 20000 });
  } catch (e) {
    console.error(id, "did not render:", e.message.split("\n")[0]); continue;     // a bad answer must not end the run
  }
  await page.waitForTimeout(800);                       // figures inline lazily
  await page.addStyleTag({ content: ".bar{display:none} nav{display:none} .app{grid-template-columns:1fr}" });
  if (pageMode) {
    await page.screenshot({ path: join(out, "review.png"), fullPage: true });
    console.log(id, "review.png");
    continue;
  }
  const pieces = await page.$$("#body .piece");
  for (const el of pieces) {
    const name = (await el.$eval("h2", h => h.firstChild.textContent.trim()));
    const conv = await el.$(".conv");
    await conv.scrollIntoViewIfNeeded();
    await conv.screenshot({ path: join(out, `${name.replace(/\s+/g, "-")}.png`) });
  }
  console.log(id, pieces.length, "pieces");
}
await browser.close();
