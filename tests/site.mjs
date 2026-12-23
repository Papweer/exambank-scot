// The browser tests' helpers (docs/site/testing.md, "Running the tests").
import { test, before, after } from "node:test";
import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium, firefox } from "playwright";
import * as mupdf from "mupdf";
import fs from "node:fs";
import path from "node:path";
import { OUT, serveBuild, want } from "./serve.mjs";

export { assert, OUT };
export const IPAD = { viewport: { width: 1180, height: 708 }, touch: true };
export const PHONE = { viewport: { width: 390, height: 800 }, touch: true };

const SHOWS = 4000, LOADS = 10000, FILE = 20000;   // ms at most: for a step to show its result, a page to load, a file to be made

let served, browsers = [], slow = [];
const site = () => served ||= serveBuild();
// One page at a time in each browser: Firefox's windows side by side in one lose clicks and drags.
function borrow(kind) {
  let b = browsers.find(x => x.kind === kind && !x.busy);
  if (!b) browsers.push(b = { kind, launched: (kind === "chromium" ? chromium : firefox).launch() });
  b.busy = true;
  return b;
}
// Started before the tests, so that a test's time is its own.
before(async () => {
  const started = Array.from({ length: Number(process.env.BROWSERS) || 1 }, () => borrow(want()));
  await Promise.all([site(), ...started.map(b => b.launched)]);
  for (const b of started) b.busy = false;
});
after(async () => {
  await Promise.all(browsers.map(async b => (await b.launched).close()));
  if (served) (await served).close();
  if (slow.length) console.log(`over 5 s:\n  ${slow.join("\n  ")}`);
});

// What fails a test whatever it checks
function watch(page, base, allow) {
  const problems = [];
  page.on("pageerror", e => problems.push(`page error: ${e.message}`));
  page.on("console", m => {
    if (m.type() === "error" && !/downloadable font/.test(m.text()) && !allow?.test(m.text())) problems.push(`console: ${m.text()}`);
  });
  page.on("response", r => { const p = `HTTP ${r.status()} ${r.url()}`; if (r.status() >= 400 && !allow?.test(p)) problems.push(p); });
  page.on("request", r => {
    const u = r.url();
    if (/\/data\/.+\.(json|png|jpg)/.test(u) && !/\?v=\w+/.test(u)) problems.push(`no version: ${u}`);
    if (/^https?:/.test(u) && !u.startsWith(base)) problems.push(`another site: ${u}`);
  });
  page.on("dialog", d => d.type() === "beforeunload" ? d.accept() : d.dismiss());
  return problems;
}

export async function openContext({ viewport = { width: 1400, height: 900 }, touch = false, clock = false, browser, allow, context = {} } = {}) {
  const { base } = await site(), b = borrow(browser || want()), problems = [], opened = [];
  const open = async () => {
    const ctx = await (await b.launched).newContext({ viewport, hasTouch: touch, acceptDownloads: true, ...context });
    opened.push(ctx);
    ctx.setDefaultTimeout(SHOWS);
    ctx.setDefaultNavigationTimeout(LOADS);
    const newPage = async () => {
      const p = await ctx.newPage();
      problems.push(watch(p, base, allow));
      if (clock) await p.clock.install();
      return p;
    };
    return { ctx, base, newPage, page: await newPage() };
  };
  const close = async () => { await Promise.all(opened.map(c => c.close())); b.busy = false; };
  // elsewhere(): a page with storage of its own, as on another device
  return { ...await open(), elsewhere: async () => (await open()).page, close, problems: () => problems.flat() };
}

export function web(name, options, fn) {
  if (typeof options === "function") [options, fn] = [{}, options];
  const { at, ...rest } = options;
  test(name, { timeout: 30000 }, async () => {
    const s = await openContext(rest), t0 = performance.now();
    try {
      if (at !== undefined) await visit(s.page, at);
      await fn(s.page, s);
      assert.deepEqual(s.problems(), [], "the page reported problems");
    } catch (err) {
      fs.mkdirSync(path.join(OUT, "fail"), { recursive: true });
      await s.page.screenshot({ path: path.join(OUT, "fail", `${name.replace(/[^a-z0-9]+/gi, "-").slice(0, 80)}.png`) }).catch(() => {});
      throw err;
    } finally {
      const took = (performance.now() - t0) / 1000;
      if (took > 5) slow.push(`${took.toFixed(1)} s  ${name}`);
      await s.close();
    }
  });
}

async function inTime(page, fn, arg, ms) {
  try { await page.waitForFunction(fn, arg, { timeout: ms }); }
  catch (err) { throw new Error(/Timeout/.test(err.message) ? `the page never showed: ${String(fn).slice(0, 300)}${arg == null ? "" : ` for ${JSON.stringify(arg).slice(0, 200)}`}` : err.message); }
}
export const until = (page, fn, arg) => inTime(page, fn, arg, SHOWS);
// until what a selector finds is on the page and its words hold `text` (runs of spaces and line breaks as one space)
export const shows = (page, text, sel = "#main") => until(page, ([t, s]) =>
  [...document.querySelectorAll(s)].some(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.innerText.replace(/\s+/g, " ").includes(t)), [text, sel]);
export const gone = (page, sel) => until(page, s => ![...document.querySelectorAll(s)].some(e => e.checkVisibility()), sel);

const atRest = () => document.querySelector("#main > *") && !document.querySelector("#main .loading") && document.fonts.status === "loaded";
export async function idle(page) {
  await inTime(page, atRest, null, LOADS);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

// until a program or a connection of the test's own sends an event
export const happens = (from, event) => once(from, event, { signal: AbortSignal.timeout(SHOWS) })
  .catch(err => { throw err.name === "AbortError" ? new Error(`"${event}" never happened`) : err; });

export async function visit(page, at) {
  await page.goto(`${(await site()).base}${at}`);
  await idle(page);
}
export async function reload(page) {
  await page.reload();
  await idle(page);
}

// The address of a paper, as a shared link gives it. A question's code in it is its paper's and a letter: in Higher
// Physics, A0B to A0Z are 2026 Paper 1's Questions 1 to 25, A1B to A1O 2026 Paper 2's 1 to 14, ApC 2020 Paper 2's 2.
export function paperAt(q, layout = {}, title = "Waves test", course = "higher-physics") {
  const L = { time: null, booklets: true, space: true, numbering: "sections", cover: false, sheets: {}, extra: 0, back: true, pad: false,
              edges: false, relabel: true, source: false, grid: false, gridHow: false, ...layout };
  return `${course}/build#p-${Buffer.from(JSON.stringify({ t: title, q, L })).toString("base64url")}`;
}
export const codes = (paper, count) => Array.from({ length: count }, (_, i) => paper + String.fromCharCode(66 + i)).join("");   // its first `count`

// The file that `act` downloads
export async function download(page, act) {
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: FILE }), act()]);
  return { name: file.suggestedFilename(), path: await file.path() };
}

// The colours on the screen, for what an element's box can't show, such as white text: rgb(x, y) is a point's, and
// share(box, yes) how much of a box yes(rgb) holds for, 0 to 1.
export async function screen(page) {
  const shot = new mupdf.Image(await page.screenshot({ animations: "disabled" })).toPixmap();
  const data = shot.getPixels(), info = { width: shot.getWidth(), height: shot.getHeight() };
  const step = data.length / (info.width * info.height);
  const rgb = (x, y) => { const i = (Math.round(y) * info.width + Math.round(x)) * step; return [data[i], data[i + 1], data[i + 2]]; };
  const share = ({ x, y, width, height }, yes) => {
    let n = 0, of = 0;
    for (let v = Math.ceil(Math.max(0, y)); v < Math.min(info.height, y + height); v++)
      for (let u = Math.ceil(Math.max(0, x)); u < Math.min(info.width, x + width); u++) { of++; if (yes(rgb(u, v))) n++; }
    return of ? n / of : 0;
  };
  return { rgb, share };
}

// Fingers put down together, each drawn from one point to another, and lifted: real touches, which Playwright sends in
// Chromium only (browser: "chromium"). Each has its own time, a frame after the last, so a flick is one on a busy machine.
export async function touches(page, fingers, steps = 4) {
  const cdp = await page.context().newCDPSession(page);
  let timestamp = Date.now() / 1000;
  const send = (type, k) => cdp.send("Input.dispatchTouchEvent", { type, timestamp: timestamp += .016, touchPoints: type === "touchEnd" ? [] :
    fingers.map(([[x1, y1], [x2, y2]], id) => ({ id, x: x1 + (x2 - x1) * k / steps, y: y1 + (y2 - y1) * k / steps })) });
  await send("touchStart", 0);
  for (let k = 1; k <= steps; k++) await send("touchMove", k);
  await send("touchEnd");
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}
