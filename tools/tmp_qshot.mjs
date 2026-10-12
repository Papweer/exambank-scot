import { chromium } from "playwright";
const [port, ...jobs] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--font-render-hinting=none"] });
const errs = [];
for (const job of jobs) {
  const [id, side] = job.split(":");
  const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  p.on("pageerror", e => errs.push(String(e))); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(`http://127.0.0.1:${port}/tools/devsite/review/questions.html#${id}`);
  await p.waitForSelector("#c .stack, #c .note", { timeout: 20000 });
  if (side === "ms") { await p.keyboard.press("s"); await p.waitForTimeout(800); await p.waitForSelector("#c .stack, #c .note"); }
  await p.waitForTimeout(800);
  await p.screenshot({ path: `/tmp/claude-1000/shot_${id}_${side}.png`, fullPage: true });
  await p.close();
}
console.log(JSON.stringify(errs.slice(0, 5)));
await b.close();
