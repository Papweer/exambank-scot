import { firefox } from "playwright";
const [url] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage();
page.on("console", m => { if (m.type() === "error" || m.type() === "warning") console.log(m.type(), m.text()); });
page.on("pageerror", e => console.log("pageerror", e.message, e.stack?.split("\n").slice(0, 4).join(" | ")));
await page.goto(url); await page.waitForTimeout(3000);
await browser.close();
