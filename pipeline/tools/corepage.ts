// A Chromium page with the site's rendering core loaded, for the tool that draws exported questions over their print
// (resetsheet): site/js/core as ES modules, site/fonts and a course's export served from a local port, sqa-font's
// metrics set and the site's faces loaded (sqa-font, sqa-code, sqa-serif) by window.ready.
//   corePage({ dir, script, viewport }) -> { page, close }: dir, the export's q/ folder (served at /q/); script, the
//   page's module code (it may import /core/*.js; window.ready resolves once the metrics are set)

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium, type Page } from "playwright";
import { ROOT } from "../core/root.ts";

const FAMILIES = ["sqa-font", "sqa-scheme", "sqa-code", "sqa-serif"];
const FACES = [["Regular", "normal", "normal"], ["Bold", "bold", "normal"], ["Italic", "normal", "italic"], ["BoldItalic", "bold", "italic"]] as const;
const TYPES: Record<string, string> = { ".js": "text/javascript", ".json": "application/json", ".ttf": "font/ttf", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };

export async function corePage(o: { dir: string; script: string; viewport?: { width: number; height: number } }): Promise<{ page: Page; errors: string[]; close(): Promise<void> }> {
  const faces = FAMILIES.flatMap((f) => FACES.map(([face, weight, style]) =>
    `@font-face { font-family: "${f}"; src: url("/fonts/${f}-${face}.woff2") format("woff2"); font-weight: ${weight}; font-style: ${style}; }`)).join("\n");
  const html = `<!doctype html><meta charset="utf-8"><style>${faces}</style><body><script type="module">
import { setMetrics } from "/core/fontmetrics.js";
const fonts = ${JSON.stringify(FAMILIES.flatMap((f) => FACES.map(([, weight, style]) => `${style} ${weight} 12px "${f}"`)))};
window.ready = Promise.all([fetch("/fonts/metrics.json").then((r) => r.json()).then(setMetrics), ...fonts.map((f) => document.fonts.load(f))]);
</script><script type="module">${o.script}</script>`;
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url ?? "/").split("?")[0]!);
    const file = url === "/" ? null : url.startsWith("/core/") ? path.join(ROOT, "site", "js", url.slice(1)) : url.startsWith("/fonts/") ? path.join(ROOT, "site", url.slice(1))
      : url.startsWith("/q/") ? path.join(o.dir, url.slice(3)) : undefined;
    if (file === null) { res.writeHead(200, { "content-type": "text/html" }); res.end(html); return; }
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: o.viewport ?? { width: 700, height: 900 } }), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/`);
  await page.evaluate(() => (globalThis as unknown as { ready: Promise<void> }).ready);
  return { page, errors, close: async () => { await browser.close(); server.close(); } };
}
