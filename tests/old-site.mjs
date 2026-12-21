// The browser tests' site and browsers: the build served once for the run (serve.mjs), and a browser for each test
// running at once, Firefox where Playwright has it, else Chromium (the run machine); BROWSER=chromium or firefox to
// choose. They are closed when every test has ended, which lets the run end (its tests share one process: tests/run.mjs).
//
// `web(name, options, fn)` is a test with a browser context of its own, so nothing is kept from another test. It fails on
// any page error, console error, failed request, request to another site, or data file fetched without its version.
// Waiting is on what the page says, never on a fixed time (`until`, `frames`); the app's own timers are moved on by its
// clock (`clock: true`, then `page.clock.fastForward`).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, firefox } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { OUT, serveBuild, want } from "./serve.mjs";

export { assert, OUT };
let served, server = null, browsers = [];
const site = () => served ||= serveBuild().then(s => (server = s));
// a browser no test is using, launched when none is free: one page at a time in each (Firefox's windows side by side
// in one browser lose clicks and drags), so as many browsers as tests run at once
function borrow(kind) {
  let b = browsers.find(x => x.kind === kind && !x.busy);
  if (!b) browsers.push(b = { kind, launched: (kind === "chromium" ? chromium : firefox).launch() });
  b.busy = true;
  return b;
}
// the run's browsers closed and its copy of the build removed: once every test has ended, or a run cut short
export function stopServing() { server?.close(); server = null; }   // (a run cut short: its browsers close with the process)
export async function closeAll() {
  for (const b of browsers) await (await b.launched).close();
  if (served) (await served).close();
  browsers = []; served = null;
}
after(closeAll);
export const base = async () => (await site()).base;

// The problems a page reports: what fails a test whatever it checks
function watch(page, base, allow) {
  const problems = [];
  page.on("pageerror", e => problems.push(`page error: ${e.message}`));
  page.on("console", m => {
    if (m.type() !== "error" || /downloadable font/.test(m.text()) || allow?.test(m.text())) return;
    problems.push(`console: ${m.text()}`);
  });
  page.on("response", r => { const p = `HTTP ${r.status()} ${r.url()}`; if (r.status() >= 400 && !allow?.test(p)) problems.push(p); });
  page.on("request", r => {
    const u = r.url();
    if (/\/data\/.+\.(json|png|jpg)/.test(u) && !/\?v=\w+/.test(u)) problems.push(`no version: ${u}`);
    if (/^https?:/.test(u) && !u.startsWith(base)) problems.push(`another site: ${u}`);   // (About says none is)
  });
  page.on("dialog", d => d.type() === "beforeunload" ? d.accept() : d.dismiss());   // (leaving with work not saved: answered)
  return problems;
}

// what Chromium says of a request a test made fail (page.route's abort)
export const ABORTED = /Failed to load resource: net::ERR_FAILED/;

// A page in a fresh context: {page, ctx, base, newPage}. options: viewport, touch, clock (the app's timers on Playwright's
// clock), browser ("chromium" for a test only Chromium can run), allow (console errors expected), context (more of
// Playwright's context options)
export async function openContext({ viewport = { width: 1400, height: 900 }, touch = false, clock = false, browser, allow, context = {} } = {}) {
  const { base } = await site(), b = borrow(browser || "firefox");
  const ctx = await (await b.launched).newContext({ viewport, hasTouch: touch, acceptDownloads: true, ...context });
  ctx.on("close", () => { b.busy = false; });
  const problems = [];
  const newPage = async () => {
    const p = await ctx.newPage();
    problems.push(watch(p, base, allow));
    if (clock) await p.clock.install();
    return p;
  };
  return { ctx, base, newPage, page: await newPage(), problems: () => problems.flat() };
}

const slug = s => s.replace(/[^a-z0-9]+/gi, "-").slice(0, 80);

// A browser test: fn(page, {ctx, base, newPage}) with a fresh page (at `at`, an address under the site, when given;
// `parts`: the parts loaded as each address is visited, for a test calling into them before their page loads them,
// app.js PARTS; `skip`: why it isn't run)
export function web(name, options, fn) {
  if (typeof options === "function") [options, fn] = [{}, options];
  const { at, timeout = 90000, parts = [], skip, ...rest } = options;
  test(name, { timeout, skip }, async () => {
    const s = await openContext(rest);
    s.page.parts = parts;
    try {
      if (at) await visit(s.page, at);
      await fn(s.page, s);
    } catch (err) {
      fs.mkdirSync(path.join(OUT, "fail"), { recursive: true });
      await s.page.screenshot({ path: path.join(OUT, "fail", `${slug(name)}.png`) }).catch(() => {});
      throw err;
    } finally {
      await s.ctx.close();
    }
    assert.deepEqual(s.problems(), [], "the pages reported problems");
  });
}

// ---------- waiting on the page ----------
// until fn(arg) is true in the page (as it redraws: polled each frame), else fails naming what was waited for
export async function until(page, fn, arg, what = String(fn)) {
  try { await page.waitForFunction(fn, arg, { timeout: 20000 }); }
  catch (err) { throw new Error(`waited for ${what.slice(0, 200)}: ${err.message.split("\n")[0]}`); }
}
// fn(arg) true in the page within a few seconds, or false: a wait whose failing is the test's to say, not a timeout
// that stops the run (what a step does a moment later: MathJax drawing, a store answering)
export async function soon(page, fn, arg, ms = 8000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; }
}
// two frames drawn: what a change put off to the next frame is on the page
export const frames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

// the page at rest: nothing drawn as "Loading" (render draws again once its questions and faces are in), the builder's
// later blocks drawn, the fonts in, and two frames drawn
export async function idle(page) {
  await until(page, () => !document.querySelector("#main .loading") && !(typeof BD !== "undefined" && BD.later?.length) && document.fonts.status === "loaded", null, "the page at rest");
  await frames(page);
}

// An address of the site opened afresh, its course loaded and its page drawn ("higher-physics/browse", "", "about")
export async function visit(page, at) {
  await page.goto(`${await base()}${at}`);
  const [course, pg] = at.split("?")[0].split("/");   // (a query its page's own)
  if (!course || course === "about") await until(page, () => typeof SITE !== "undefined" && document.querySelector("#main > *"), null, "the page");
  else await until(page, ([c, p]) => typeof C !== "undefined" && C?.id === c && (!p || state.page === p) && document.querySelector("#main > *"), [course, pg], `${at} drawn`);
  if (page.parts?.length) await page.evaluate(parts => Promise.all(parts.map(p => loadPart(p))), page.parts);
  await idle(page);
}
// the app's own move to a page (`go`), what the page holds kept
export async function go(page, where, ready, what) {
  await page.evaluate(([p, a]) => go(p, a), Array.isArray(where) ? where : [where]);
  await idle(page);
  if (ready) await until(page, ready, null, what);
}
// another course loaded in place
export const loadCourse = (page, id) => page.evaluate(id => loadCourse(id), id);
// the centre of what a selector finds, scrolled into view
export async function centre(page, sel) {
  const box = await page.locator(sel).first().boundingBox() ?? (await page.locator(sel).first().scrollIntoViewIfNeeded(), await page.locator(sel).first().boundingBox());
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
