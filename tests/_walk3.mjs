import { firefox } from "playwright";
const [base, out] = process.argv.slice(2);
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const problems = [];
page.on("pageerror", e => problems.push(`page error: ${e.message}`));
page.on("console", m => { if (m.type() === "error" && !/downloadable font/.test(m.text())) problems.push(`console: ${m.text()}`); });
for (const c of ["higher-computing-science", "ah-computing-science"]) {
  await page.goto(`${base}/${c}/browse`); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${c}-browse.png` });
}
await page.goto(`${base}/ah-computing-science/question/modern_2022_p1_q7`); await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/ah-question.png` });
await page.goto(`${base}/n5-computing-science/edit/modern_2024_p1_q7`); await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/edit.png` });
console.log(problems.join("\n") || "no problems");
await browser.close();
