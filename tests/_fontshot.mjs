import { firefox } from "playwright";
const [text, out, family = "sqa-serif", size = "64"] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 300 } });
await page.goto("http://127.0.0.1:8770/tools/devsite/review.html");
await page.evaluate(([t, f, s]) => { document.body.innerHTML = `<div style="font-family:'${f}';font-size:${s}px;padding:20px;background:#fff">${t}</div><div style="font-family:'Times New Roman';font-size:${s}px;padding:20px;background:#fff">${t}</div>`; }, [text, family, size]);
await page.waitForTimeout(1500);
await page.screenshot({ path: out });
await browser.close();
