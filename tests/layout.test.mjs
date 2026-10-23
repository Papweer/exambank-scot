// The JavaScript layout model against the Python one: every fixture placed identically (tools/tests/layout_fixtures.json,
// written by tools/tests/make_layout_fixtures.py).   npm run test:layout   (under a second)
import fs from "node:fs";
import { setMetrics } from "../site/js/core/fontmetrics.js";
import { place, textBox, wordsOf } from "../site/js/core/layout.js";
import { addMaths } from "../site/js/core/maths.js";

setMetrics(JSON.parse(fs.readFileSync(new URL("../site/fonts/metrics.json", import.meta.url))));
const fixtures = JSON.parse(fs.readFileSync(new URL("../tools/tests/layout_fixtures.json", import.meta.url)));
addMaths(fixtures.maths);
const cases = fixtures.cases;
for (const c of cases) for (const p of c.section.paras) for (const r of p.runs)   // (Python's format: its letter spacing, em, is the
  if (typeof r.ls === "number") { r.track = Math.round(r.ls * 1000); delete r.ls; } //  site's tracking, thousandths of an em)
const close = (a, b) => Math.abs(a - b) < 1e-3;
let bad = 0;
for (const c of cases) {
  const got = place(c.section, c.style);
  const ok = got.length === c.expect.length && got.every((l, i) => {
    const e = c.expect[i];
    return close(l.x, e.x) && close(l.baseline, e.baseline) && close(l.width, e.width) && l.runs.length === e.runs.length
      && l.runs.every((r, k) => close(r.x, e.runs[k][0]) && close(r.width, e.runs[k][1]));
  });
  if (!ok) { bad++; if (bad <= 5) console.log("differs:", c.id, JSON.stringify(got[0]).slice(0, 200), JSON.stringify(c.expect[0]).slice(0, 200)); }
}
console.log(`${cases.length - bad}/${cases.length} layout fixtures agree`);
// the hooks the converter uses: words end where their line does (unjustified), a section's height reaches its last line
for (const c of cases.slice(0, 200)) {
  const lines = place(c.section, c.style), words = wordsOf(c.section, c.style);
  lines.forEach((l, i) => {
    const last = words[i].at(-1), plain = c.section.paras.every((p) => !p.align && !p.runs.some((r) => r.tab || "tex" in r));
    if (plain && last && Math.abs(last.x1 - (l.x + l.width)) > 0.01 && !/ $/.test(String(l.runs.at(-1)?.run.s ?? ""))) { bad++; if (bad <= 5) console.log("words end apart from their line:", c.id, last.x1, l.x + l.width); }
  });
  if (lines.length && textBox(c.section, c.style) < lines.at(-1).baseline) { bad++; console.log("a height above the last baseline:", c.id); }
}
process.exit(bad ? 1 : 0);
