// What the pages draw, kept to compare: a change meant to alter nothing proved by it, as `npm test` cannot (a broken CSS rule
// hid nothing a test looked at: the 2026-11-02 cleanup). Each state's DOM and a screenshot, in tests/out/states/<tag>/:
//   node tests/page-states.mjs TAG [BASE]      (Firefox, about 2.5 minutes; BASE: the states it is compared with)
// Seven courses' start page, Browse, questions and schemes, Practice, the builder with and without space, marking
// instructions and the editor; My library and About; a phone, a tablet and a dark theme. Randomness and the clock are fixed,
// so a run repeats exactly. Each state differing is named, with where its DOM first differs.
import { firefox } from "playwright";
import crypto from "node:crypto";
import fs from "node:fs";
import { serveBuild } from "./serve.mjs";

const [tag, against] = process.argv.slice(2), { base, out, close } = await serveBuild();
if (!tag) { console.error("node tests/page-states.mjs TAG [BASE]"); process.exit(1); }
const dir = t => `${out}/states/${t}`, hash = b => crypto.createHash("sha1").update(b).digest("hex").slice(0, 12);
fs.rmSync(dir(tag), { recursive: true, force: true });
fs.mkdirSync(dir(tag), { recursive: true });
const browser = await firefox.launch(), states = {}, errors = [];
const pause = ms => new Promise(r => setTimeout(r, ms));
const fixed = () => {
  let s = 12345;
  const next = () => (s = Math.imul(s, 1664525) + 1013904223 >>> 0);
  Math.random = () => next() / 2 ** 32;
  crypto.getRandomValues = a => { for (let i = 0; i < a.length; i++) a[i] = next() >>> (32 - a.BYTES_PER_ELEMENT * 8 || 0); return a; };
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}";
    document.head.appendChild(st);
  });
};
async function fresh(viewport, scheme) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
  await ctx.addInitScript(fixed);
  if (scheme) await ctx.addInitScript(s => localStorage.setItem("qb-scheme", s), JSON.stringify(scheme));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date("2026-11-02T10:00:00Z"));
  page.on("pageerror", e => errors.push(e.message));
  return { ctx, page };
}
async function state(page, name, full = false) {
  await page.evaluate(async full => {                      // (lazy pages drawn: scrolled through first)
    await document.fonts.ready;
    if (full) { for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 25)); } scrollTo(0, 0); }
  }, full);
  await pause(250);
  const dom = (await page.evaluate(() => document.body.innerHTML)).replace(/\?v=[0-9a-f]+/g, "?v").replace(/blob:[^"' )]+/g, "blob:").replace(/127\.0\.0\.1:\d+/g, "HOST");
  const png = await page.screenshot({ fullPage: full, animations: "disabled", caret: "hide" });
  fs.writeFileSync(`${dir(tag)}/${name}.html`, dom);
  fs.writeFileSync(`${dir(tag)}/${name}.png`, png);
  states[name] = [hash(dom), hash(png)];
}
const until = (page, fn) => page.waitForFunction(fn, null, { timeout: 20000 });
const cards = page => until(page, () => document.querySelector(".card, .b-row, tr"));
const sheet = page => until(page, () => document.querySelector("#main .sheet"));
const setup = page => until(page, () => document.querySelector('[data-act="pr-start"]'));
const blocks = page => until(page, () => document.querySelector(".bd-block"));

const { ctx, page } = await fresh({ width: 1400, height: 900 });
await page.goto(base);
await until(page, () => document.querySelector(".landing"));
await state(page, "landing");
for (const [course, s] of [["n5-physics", "n5p"], ["higher-mathematics", "hm"], ["ah-mathematics", "ahm"], ["higher-history", "hh"], ["higher-graphic-communication", "hgc"], ["n5-geography", "n5g"], ["higher-chemistry", "hc"]]) {
  await page.goto(`${base}${course}/home`);
  await page.waitForFunction(c => typeof C !== "undefined" && C?.id === c, course, { timeout: 20000 });
  await pause(300);
  await state(page, `${s}-home`);
  await page.goto(`${base}${course}/browse`);
  await cards(page);
  await pause(600);
  await state(page, `${s}-browse`);
  const ids = await page.evaluate(() => {                  // (one of each kind the course has)
    const all = C.entries.filter(e => !e.local), pick = f => all.find(f)?.id;
    return [...new Set([all.at(-1).id, pick(e => e.type === "mcq" && e.answer), pick(e => e.supp?.length), pick(e => e.sources?.length), pick(e => e.parts?.length > 3), all[all.length >> 1].id].filter(Boolean))];
  });
  for (const [k, id] of ids.entries()) {
    await page.evaluate(id => go("question", id), id);
    await sheet(page);
    await pause(200);
    await state(page, `${s}-q${k}`, true);
    if (k > 1) continue;
    await page.evaluate(() => { state.tab = "scheme"; render(); });
    await pause(250);
    await state(page, `${s}-q${k}-ms`, true);
    await page.evaluate(() => { state.tab = "question"; });
  }
  await page.evaluate(() => go("practice"));
  await setup(page);
  await pause(200);
  await state(page, `${s}-practice`);
  await page.evaluate(ids => startRun(ids.map(id => C.byId[id]), { mode: "one", name: "States" }), ids);
  await pause(800);
  await state(page, `${s}-run`);
  await page.evaluate(ids => startRun(ids.map(id => C.byId[id]), { mode: "paper", timer: "off", name: "States" }), ids);
  await pause(800);
  await state(page, `${s}-runpaper`, true);
  await page.evaluate(async ids => { await need(ids); state.basket = [...ids]; go("build"); }, ids);
  await blocks(page);
  await pause(500);
  await state(page, `${s}-build`, true);
  await page.evaluate(() => { BD.L.space = false; render(); });
  await pause(400);
  await state(page, `${s}-build-nospace`, true);
  await page.evaluate(() => { BD.L.space = true; render(); });
  if (await page.$('[data-act="bd-scheme"]')) {
    await page.click('[data-act="bd-scheme"]');
    await pause(500);
    await state(page, `${s}-build-ms`, true);
    await page.click('[data-act="bd-scheme"]');
    await pause(200);
  }
  await page.evaluate(id => loadEditor().then(() => editQuestion(id)), ids[0]);
  await until(page, () => document.querySelector(".ea"));
  await pause(800);
  await state(page, `${s}-edit`, true);
  await page.evaluate(() => { state.basket = []; localStorage.clear(); });
}
await page.goto(`${base}n5-physics/library`);
await pause(900);
await state(page, "library");
await page.goto(`${base}n5-physics/about`);
await pause(500);
await state(page, "about");
await ctx.close();
for (const [viewport, name, scheme] of [[{ width: 390, height: 800 }, "phone"], [{ width: 820, height: 1100 }, "tablet"], [{ width: 1400, height: 900 }, "dark", { mode: "dark" }]]) {
  const { ctx, page } = await fresh(viewport, scheme);
  await page.goto(`${base}higher-physics/browse`);
  await cards(page);
  await pause(600);
  await state(page, `${name}-browse`);
  const id = await page.evaluate(() => C.entries.at(-1).id);
  await page.evaluate(id => go("question", id), id);
  await sheet(page);
  await pause(300);
  await state(page, `${name}-question`);
  await page.evaluate(() => go("practice"));
  await setup(page);
  await pause(300);
  await state(page, `${name}-practice`);
  await page.evaluate(async id => { await need([id]); state.basket = [id]; go("build"); }, id);
  await blocks(page);
  await pause(500);
  await state(page, `${name}-build`);
  await ctx.close();
}
await browser.close();
close();
fs.writeFileSync(`${dir(tag)}/states.json`, JSON.stringify(states));
console.log(`${Object.keys(states).length} states, ${errors.length} page errors${errors.length ? `: ${errors.slice(0, 3).join("; ")}` : ""}`);
if (against) {
  const was = JSON.parse(fs.readFileSync(`${dir(against)}/states.json`)), changed = Object.keys(states).filter(k => states[k].join() !== was[k]?.join());
  for (const k of changed) {
    const [a, b] = [against, tag].map(t => fs.readFileSync(`${dir(t)}/${k}.html`, "utf8"));
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    console.log(`${k}: ${states[k][0] === was[k]?.[0] ? "pixels" : `DOM from character ${i}: ${JSON.stringify(a.slice(Math.max(0, i - 40), i + 60))}`}`);
  }
  console.log(changed.length ? `${changed.length} differ from ${against}` : `every state as ${against}`);
}
process.exit(errors.length ? 1 : 0);
