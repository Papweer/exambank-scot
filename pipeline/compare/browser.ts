// The comparison's browser (docs/converter/6_checks.md, "How it runs"): BROWSERS Chromiums in the main thread, PAGES
// pages on pieces.html in each, every page drawing a question and capturing its columns at SCALE device pixels per
// point.
//   Pieces.open(pages?) -> Pieces (one browser); grow(n) (n browsers); draw(course, q) -> { meta, pngs } (a PNG per
//   column); close()
//   drawer(chromium) -> the stamp of what draws a question (this code, the page, the site's core it imports, the
//     site's fonts, Chromium): a capture made with the same stamp of the same export is reused
//   fontStamps() -> the site's fonts and their metrics, each file's stamp (the drawer's and the checker's)
// The pages are served by route from the repository (site/, tools/devsite/) and a course's export (/export/<course>/:
// its figure files), nothing listening. A page draws one question at a time; draw waits for a free one.
// No emulation: Chromium runs at SCALE device pixels a CSS pixel itself, each page's window is sized to the column
// it shows, and the capture is the whole window (CDP's, its fast encoding). A clip or Playwright's scale factor is
// emulation, applied and undone around each copy: under load the copy came before Chromium had rastered the tiles
// the emulation exposed (AH GC 2026 Q3, every draw of 16 on a loaded machine), and the next question read a
// devicePixelRatio of 1. Each capture's size is checked against its column's.

import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type CDPSession, type Page } from "playwright";
import { loadCourse } from "../core/course.ts";
import { ROOT } from "../core/root.ts";
import { fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { pathToFileURL } from "node:url";
import { SCALE } from "../render/layers.ts";    // (the printed planes' scale: captured at it, pixel for pixel)

export const PAGES = 2, BROWSERS = 3, MAX_PX = 8000;   // (MAX_PX: a column's height, the tallest window; N5 CS's 247
                                    // questions drawn in 18 s on two browsers of two pages, 15 s on three, 14 s on four)
const HOST = "http://pieces.local";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".woff2": "font/woff2", ".ttf": "font/ttf" };

export interface FrameMeta { key: string; column: number; clip: number[]; origin: number[]; objects: Record<string, [number, number, number, number]>; slots: Record<string, string>;
  maths?: Record<string, number[][]> }   // (a text's formulas in order: [x0, y0, x1, y1, height over the baseline])
export interface DrawMeta { columns: number[][]; frames: FrameMeta[]; drawer?: string; digest?: string | null }   // (drawer, digest: what drew it, of which export)

export const fontStamps = (): string[] =>
  fs.readdirSync(path.join(ROOT, "site", "fonts")).filter((f) => /\.(woff2|json)$/.test(f)).sort().map((f) => fileStamp(path.join(ROOT, "site", "fonts", f)));

export function drawer(chromium: string): string {
  const core = ["fontmetrics.js", "piece.js", "maths.js", "scheme.js"].map((f) => moduleStamp(pathToFileURL(path.join(ROOT, "site", "js", "core", f)).href));
  return stamp(moduleStamp(new URL("./browser.ts", import.meta.url).href), fileStamp(path.join(ROOT, "tools", "devsite", "pieces.html")), ...core, ...fontStamps(), chromium).slice(0, 16);
}

/** a page's request as a file: the repository's site/ and tools/devsite/, and a course's export (its PIPELINE_OUT copy's
 *  where one is set: the seeded-fault suite's figure files), never outside them */
function local(url: string): string | null {
  const p = decodeURIComponent(new URL(url).pathname);
  const m = /^\/export\/([a-z0-9-]+)\/(.+)$/.exec(p), base = m ? loadCourse(m[1]!).path.export : ROOT;
  const file = m ? path.join(base, m[2]!) : p.startsWith("/site/") || p.startsWith("/tools/devsite/") ? path.join(ROOT, p) : null;
  return file && !path.relative(base, file).startsWith("..") && fs.existsSync(file) ? file : null;
}

export class Pieces {
  private free: Page[] = [];
  private waiting: ((p: Page) => void)[] = [];
  private cdp = new Map<Page, CDPSession>();
  private windows = new Map<Page, number>();
  private browsers: Browser[] = [];
  private perBrowser: number;
  readonly errors: string[] = [];
  private constructor(perBrowser: number) { this.perBrowser = perBrowser; }

  /** one browser's pages open (its version for the checker stamp); grow() adds the others */
  static async open(pages = PAGES): Promise<Pieces> {
    const out = new Pieces(pages);
    await out.grow(1);
    return out;
  }

  /** browsers launched until there are n */
  async grow(n: number): Promise<void> {
    const args = ["--disable-gpu-vsync", "--disable-frame-rate-limit", `--force-device-scale-factor=${SCALE}`,
      "--disable-checker-imaging"];   // (no picture decoded after the tiles it is in are rastered)
    await Promise.all(Array.from({ length: n - this.browsers.length }, async () => {
      const browser = await chromium.launch({ args });
      this.browsers.push(browser);
      const context = await browser.newContext({ viewport: null });
      await context.route(`${HOST}/**`, async (route) => {
        const file = local(route.request().url());
        if (!file) return route.fulfill({ status: 404 });
        return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] ?? "application/octet-stream", body: fs.readFileSync(file) });
      });
      for (let i = 0; i < this.perBrowser; i++) {
        const page = await context.newPage();
        page.on("pageerror", (e) => this.errors.push(e.message));
        await page.goto(`${HOST}/tools/devsite/pieces.html`);
        await page.evaluate(() => (globalThis as unknown as { ready: Promise<void> }).ready);
        const cdp = await context.newCDPSession(page);
        this.cdp.set(page, cdp);
        this.windows.set(page, (await cdp.send("Browser.getWindowForTarget")).windowId);
        this.give(page);
      }
    }));
  }

  get pages(): number { return this.cdp.size; }

  private async take(): Promise<Page> {
    return this.free.pop() ?? new Promise((resolve) => this.waiting.push(resolve));
  }

  private give(p: Page): void {
    const next = this.waiting.shift();
    if (next) next(p); else this.free.push(p);
  }

  /** a question drawn and captured: its frames' meta and a PNG per column */
  async draw(course: string, q: unknown): Promise<{ meta: DrawMeta; pngs: Uint8Array[] }> {
    const page = await this.take();
    try {
      const cdp = this.cdp.get(page)!, windowId = this.windows.get(page)!;
      const columns = await page.evaluate(([qq, base, maxPx, scale]) => (globalThis as unknown as { pack(q: unknown, o: unknown): Promise<number[][]> }).pack(qq, { base, maxPx, scale }),
        [q, `/export/${course}/`, MAX_PX, SCALE] as const);
      const pngs: Uint8Array[] = [];
      let meta: DrawMeta | null = null;
      for (const [k, [, , w, h]] of columns.entries()) {
        if (!(w! > 0 && h! > 0)) { pngs.push(new Uint8Array(0)); continue; }
        await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width: w!, height: h! } });
        meta = await page.evaluate((kk) => (globalThis as unknown as { show(k: number): Promise<DrawMeta | null> }).show(kk), k) ?? meta;
        const png = Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true })).data, "base64");
        if (png.readUInt32BE(16) !== w! * SCALE || png.readUInt32BE(20) !== h! * SCALE)
          throw new Error(`column ${k} captured ${png.readUInt32BE(16)}×${png.readUInt32BE(20)} px, not ${w! * SCALE}×${h! * SCALE}`);
        pngs.push(new Uint8Array(png));
      }
      return { meta: meta ?? { columns, frames: [] }, pngs };
    } finally {
      this.give(page);
    }
  }

  version(): string { return this.browsers[0]!.version(); }

  async close(): Promise<void> { await Promise.all(this.browsers.map((b) => b.close())); }
}
