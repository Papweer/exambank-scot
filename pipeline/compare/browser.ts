// The comparison's browser (stage2-output 5.5): BROWSERS Chromiums in the main thread, PAGES pages on pieces.html in
// each, every page drawing a question and capturing its columns at SCALE device pixels per point (CDP's capture, its
// fast encoding: one browser's captures run one at a time, so more browsers draw more at once).
//   Pieces.open(pages?, browsers?) -> Pieces; draw(course, q) -> { meta, pngs } (a PNG per column); close()
// The pages are served by route from the repository (site/, tools/devsite/) and a course's export (/export/<course>/:
// its figure files), nothing listening. A page draws one question at a time; draw waits for a free one.

import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type CDPSession, type Page } from "playwright";
import { ROOT } from "../core/root.ts";

export const SCALE = 3, PAGES = 2, BROWSERS = 2, MAX_PX = 16000;   // (60 N5 CS questions: one browser of six pages 124 ms
                                    // a question, four of three 74 ms)
const HOST = "http://pieces.local";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".woff2": "font/woff2", ".ttf": "font/ttf" };

export interface FrameMeta { key: string; column: number; clip: number[]; origin: number[]; objects: Record<string, number[]>; slots: Record<string, string> }
export interface DrawMeta { columns: number[][]; frames: FrameMeta[] }

function local(url: string): string | null {
  const p = decodeURIComponent(new URL(url).pathname);
  const m = /^\/export\/([a-z0-9-]+)\/(.+)$/.exec(p);
  const file = m ? path.join(ROOT, "courses", m[1]!, "pipeline", "export", m[2]!) : p.startsWith("/site/") || p.startsWith("/tools/devsite/") ? path.join(ROOT, p) : null;
  return file && !path.relative(ROOT, file).startsWith("..") && fs.existsSync(file) ? file : null;
}

export class Pieces {
  private free: Page[] = [];
  private waiting: ((p: Page) => void)[] = [];
  private cdp = new Map<Page, CDPSession>();
  private browsers: Browser[];
  readonly errors: string[] = [];
  private constructor(browsers: Browser[]) { this.browsers = browsers; }

  static async open(pages = PAGES, browsers = BROWSERS): Promise<Pieces> {
    const out = new Pieces(await Promise.all(Array.from({ length: browsers }, () => chromium.launch({ args: ["--disable-gpu-vsync", "--disable-frame-rate-limit"] }))));
    await Promise.all(out.browsers.map(async (browser) => {
      const context = await browser.newContext({ deviceScaleFactor: SCALE, viewport: { width: 1200, height: 900 } });
      await context.route(`${HOST}/**`, async (route) => {
        const file = local(route.request().url());
        if (!file) return route.fulfill({ status: 404 });
        return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] ?? "application/octet-stream", body: fs.readFileSync(file) });
      });
      for (let i = 0; i < pages; i++) {
        const page = await context.newPage();
        page.on("pageerror", (e) => out.errors.push(e.message));
        await page.goto(`${HOST}/tools/devsite/pieces.html`);
        await page.evaluate(() => (globalThis as unknown as { ready: Promise<void> }).ready);
        out.cdp.set(page, await context.newCDPSession(page));
        out.free.push(page);
      }
    }));
    return out;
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
      const meta = await page.evaluate(([qq, base, maxPx]) => (globalThis as unknown as { draw(q: unknown, o: unknown): Promise<DrawMeta> }).draw(qq, { base, maxPx }), [q, `/export/${course}/`, MAX_PX] as const);
      const pngs: Uint8Array[] = [];
      for (const [x, y, w, h] of meta.columns) {
        if (!(w! > 0 && h! > 0)) { pngs.push(new Uint8Array(0)); continue; }
        const shot = await this.cdp.get(page)!.send("Page.captureScreenshot", { format: "png", clip: { x: x!, y: y!, width: w!, height: h!, scale: SCALE }, captureBeyondViewport: true, optimizeForSpeed: true });
        pngs.push(new Uint8Array(Buffer.from(shot.data, "base64")));   // (CDP's own capture, fast encoding: the same pixels as Playwright's, in half the time)
      }
      return { meta, pngs };
    } finally {
      this.give(page);
    }
  }

  version(): string { return this.browsers[0]!.version(); }

  async close(): Promise<void> { await Promise.all(this.browsers.map((b) => b.close())); }
}
