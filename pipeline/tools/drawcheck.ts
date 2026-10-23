// Every exported question drawn by the site's rendering core (stage2-assembly 6.6's check): each paper piece through
// renderPiece and the scheme through renderScheme, in Chromium, from the course's pipeline/export/.
//   node pipeline/tools/drawcheck.ts --course C [ids…] [--shot out.png]   (--shot: the first id drawn, as a picture)
// A question fails when drawing it throws, or a piece comes out with no size or a size that is not a number. The
// page serves site/js/core as ES modules, site/fonts, and the export, from a local port.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { loadCourse } from "../core/course.ts";
import { ROOT } from "../core/root.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, shot: { type: "string" } } });
if (!values.course) { process.stderr.write("usage: drawcheck.ts --course C [ids…]\n"); process.exit(2); }
const course = loadCourse(values.course), dir = path.join(course.path.export, "q");
const ids = positionals.length ? positionals : fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".work.json")).map((f) => f.slice(0, -5)).sort();

const PAGE = `<!doctype html><meta charset="utf-8"><body><script type="module">
import { setMetrics } from "/core/fontmetrics.js";
import { addMaths } from "/core/maths.js";
import { renderPiece } from "/core/piece.js";
import { renderScheme } from "/core/scheme.js";
window.ready = fetch("/fonts/metrics.json").then((r) => r.json()).then(setMetrics);
window.draw = async (id) => {
  const q = await (await fetch("/q/" + id + ".json")).json(), out = [];
  addMaths(q.maths || {});
  document.body.innerHTML = "";
  for (const [key, piece] of Object.entries(q.pieces)) {
    try {
      const el = renderPiece(piece, q.style);
      el.style.margin = "12px 40px"; el.style.outline = "1px dashed #ccc";
      document.body.appendChild(el);
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height >= 0) || !Number.isFinite(r.width + r.height)) out.push(key + ": drawn " + r.width + "×" + r.height);
    } catch (e) { out.push(key + ": " + e.message); }
  }
  if (Object.keys(q.ms || {}).length) {
    try { const el = renderScheme(q); if (el) document.body.appendChild(el); } catch (e) { out.push("scheme: " + e.message); }
  }
  return out;
};
</script>`;

const TYPES: Record<string, string> = { ".js": "text/javascript", ".json": "application/json", ".ttf": "font/ttf", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  const file = url === "/" ? null : url.startsWith("/core/") ? path.join(ROOT, "site", "js", url.slice(1)) : url.startsWith("/fonts/") ? path.join(ROOT, "site", url.slice(1))
    : url.startsWith("/q/") ? path.join(dir, url.slice(3)) : undefined;
  if (file === null) { res.writeHead(200, { "content-type": "text/html" }); res.end(PAGE); return; }
  if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = (server.address() as { port: number }).port;
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 700, height: 900 } }), errors: string[] = [];
page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
try {
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.evaluate(() => (globalThis as unknown as { ready: Promise<void> }).ready);
  let bad = 0;
  for (const id of ids) {
    const problems = await page.evaluate((qid) => (globalThis as unknown as { draw(id: string): Promise<string[]> }).draw(qid), id);
    if (problems.length) { bad++; console.log(`${id}: ${problems.join("; ")}`); }
    if (values.shot && id === ids[0]) await page.screenshot({ path: values.shot, fullPage: true });
  }
  console.log(`${course.id}: ${ids.length - bad} of ${ids.length} questions drawn${errors.length ? `; ${errors.length} page errors: ${errors.slice(0, 3).join("; ")}` : ""}`);
  process.exitCode = bad || errors.length ? 1 : 0;
} finally {
  await browser.close();
  server.close();
}
