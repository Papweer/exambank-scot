// The JavaScript layout model against the Python one: every fixture placed identically (tools/tests/layout_fixtures.json,
// written by tools/tests/make_layout_fixtures.py).   npm run test:layout   (under a second)
import fs from "node:fs";
import { setMetrics } from "../site/js/core/fontmetrics.js";
import { place } from "../site/js/core/layout.js";
import { addMaths } from "../site/js/core/maths.js";

setMetrics(JSON.parse(fs.readFileSync(new URL("../site/fonts/sqa-font-metrics.json", import.meta.url))));
const fixtures = JSON.parse(fs.readFileSync(new URL("../tools/tests/layout_fixtures.json", import.meta.url)));
addMaths(fixtures.maths);
const cases = fixtures.cases;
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
process.exit(bad ? 1 : 0);
