import { firefox } from "playwright";
const [svg, out, scale = "1.5", dpr = "1"] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: +dpr });
const fs = await import("fs");
await page.setContent(`<body style="margin:0;background:#fff"><div style="transform:scale(${scale});transform-origin:0 0">${fs.readFileSync(svg, "utf8")}</div></body>`);
await page.waitForTimeout(500);
await page.screenshot({ path: out });
await browser.close();
