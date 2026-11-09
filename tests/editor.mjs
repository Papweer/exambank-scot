// The question editor in the website (site/build/, made by `.venv/bin/python site/build.py`), walked in a headless
// browser: picking (a click, a click again, Shift, a rectangle, Pick several), moving with snapping, resizing,
// grouping, the menu, touch; adding (where a click puts it); typing (the typing aids, the compact bar) and formulas
// (MathLive, MathJax); tables and
// options; the question's details and its parts; saving (a copy, a draft over a reload, versions, Cancel), My
// questions, a new question, the bank's question changed, Browse's filter for your own, the builder taking your copy.
//   npm run test:editor               (Firefox where Playwright has it, else Chromium; BROWSER= to choose; ONLY=tables,details for some)
// A few minutes: npm test (tests/site.test.mjs) walks the editor briefly; this is the whole of it.
import { chromium, firefox } from "playwright";
import fs from "node:fs";
import { serveBuild, inChromium as useChromium } from "./serve.mjs";

const { base, close } = await serveBuild();
const browser = await (useChromium() ? chromium : firefox).launch();
const problems = [];
let failed = 0;
const check = (ok, label, info = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${label}${!ok && info ? `: ${info}` : ""}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

// a fresh browser (nothing of yours kept), on the site
async function fresh({ touch = false, viewport = { width: 1400, height: 1000 } } = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("dialog", d => d.type() === "beforeunload" ? d.accept() : d.dismiss());   // (a reload with changes not saved: the browser's asking, answered)
  page.on("pageerror", e => problems.push(`page error: ${e.message} (${e.stack?.split("\n").slice(0, 5).join(" < ") || ""})`));
  page.on("console", m => { if (m.type() === "error" && !/downloadable font/.test(m.text())) problems.push(`console: ${m.text()}`); });
  await page.goto(`${base}higher-physics/browse`);           // (the checks below use Higher Physics' questions)
  await page.waitForFunction(() => document.querySelectorAll(".card").length > 0, null, { timeout: 30000 });
  return { ctx, page };
}
const openParts = page => page.evaluate(() => { if (!ED.partsOpen) edPartsMenu(true); });   // (Parts ▾: the parts' list, its rows in it)
const open = async (page, id) => { await page.evaluate(id => loadEditor().then(() => editQuestion(id)), id); await page.waitForFunction(id => ED.id === id && document.querySelector(".ed-sheet"), id, { timeout: 30000 }); };
// the point on screen of an object's box (fx, fy: where in it, 0..1)
const where = (page, id, fx = 0.5, fy = 0.5) => page.evaluate(([id, fx, fy]) => {
  for (const sf of ED.surfaces) { const b = edBoxes(sf).find(x => x.id === id); if (b) { const r = sf.el.getBoundingClientRect(); return { x: r.left + b.x + b.w * fx, y: r.top + b.y + b.h * fy }; } }
  return null; }, [id, fx, fy]);
// the same, the object scrolled to the middle of the screen first
const seen = async (page, id) => { await page.evaluate(id => { for (const sf of ED.surfaces) { const b = edBoxes(sf).find(x => x.id === id); if (b) window.scrollBy({ top: sf.el.getBoundingClientRect().top + b.y - innerHeight / 2, behavior: "instant" }); } }, id); return where(page, id); };
// the point on screen of a place in a piece (x and y: pt in its frame), scrolled to the middle first
const inFrame = (page, fk, x, y) => page.evaluate(([fk, x, y]) => {
  const sf = edSurfaceOf({ fk }), fr = sf?.frames.find(f => f.fk === fk);
  if (!fr) return null;
  const at = () => { const b = fr.el.getBoundingClientRect(); return { x: b.left + x * sf.s, y: b.top + y * sf.s }; };
  window.scrollBy({ top: at().y - innerHeight / 2, behavior: "instant" });
  return at(); }, [fk, x, y]);
const picked = page => page.evaluate(() => ED.sels.map(r => r.id).join(","));
const status = page => page.textContent(".ed-status");
const mine = page => page.evaluate(() => C.mine.length);

async function picking() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2025_p1_q4");
  check((await page.textContent("[data-ed-title]")).includes("a copy") && (await page.textContent(".ea-crumb")).includes("Browse"), "the editor opens a copy, its way back named");
  // click again: the figure; its label outlined under the pointer; a second click picks the label; Esc back up
  let p = await where(page, "o7");
  await page.mouse.click(p.x, p.y);
  check(await picked(page) === "o3", "a first click picks the figure", await picked(page));
  await page.mouse.move(p.x + 1, p.y);
  check(await page.evaluate(() => ED.hover?.id) === "o7", "over the picked figure, its label is outlined", await page.evaluate(() => ED.hover?.id));
  await pause(450);
  await page.mouse.click(p.x, p.y);
  check(await picked(page) === "o7", "a second click picks the label", await picked(page));
  await page.keyboard.press("Escape");
  check(await picked(page) === "o3", "Esc goes back up to the figure", await picked(page));
  await page.keyboard.press("Escape");
  // several: shift-click two options; a rectangle round all five; group and ungroup them
  const a = await where(page, "o9"), b = await where(page, "o12");
  await page.mouse.click(a.x, a.y);
  await page.keyboard.down("Shift"); await page.mouse.click(b.x, b.y); await page.keyboard.up("Shift");
  check(await picked(page) === "o9,o12", "Shift-click adds an option", await picked(page));
  await page.keyboard.press("Escape");
  const top = await where(page, "o9", 0, 0), bot = await where(page, "o21", 1, 1);
  await page.mouse.move(top.x - 10, top.y - 6); await page.mouse.down(); await page.mouse.move(bot.x + 60, bot.y + 6, { steps: 6 }); await page.mouse.up();
  check(await picked(page) === "o9,o12,o15,o18,o21", "a rectangle picks the five options", await picked(page));
  await page.keyboard.press("Control+g");
  const g = await page.evaluate(() => ({ n: ED.sels.length, t: edSelObj()?.t, kids: edSelObj()?.children?.length }));
  check(g.n === 1 && g.t === "group" && g.kids === 5, "Ctrl+G groups them", JSON.stringify(g));
  await page.keyboard.press("Control+z");
  check(await page.evaluate(() => edObjects("q:stem").filter(o => o.role === "option").length) === 5, "undo ungroups them");
  // a corner scales the figure, its text too
  await page.keyboard.press("Escape");
  p = await where(page, "o7");
  await page.mouse.click(p.x, p.y);
  const hb = await (await page.$(".ed-h.se")).boundingBox();
  const before = await page.evaluate(() => ({ w: edSelObj().w }));
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down(); await page.mouse.move(hb.x + 60, hb.y + 30, { steps: 6 }); await page.mouse.up();
  const after = await page.evaluate(() => ({ w: edSelObj().w, size: edFind(edObjects("q:stem"), "o5").size }));
  check(after.w > before.w * 1.1 && after.size > 11, "a corner scales the figure and its text", `${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
  await page.keyboard.press("Control+z");
  // a text made narrower by its handle: its lines broken again to the width, the words as they were
  await page.keyboard.press("Escape");
  const lines = () => page.evaluate(() => { const o = edFind(edObjects("q:stem"), "o2"); return { breaks: o.paras.flatMap(p => p.runs).filter(r => r.lb).length, words: o.paras.map(p => p.runs.map(r => r.s ?? "").join("")).join("").replace(/\s+/g, " ").trim(), w: o.w }; });
  const l0 = await lines();
  p = await where(page, "o2", 0.5, 0.5);
  await page.mouse.click(p.x, p.y);
  const eb = await (await page.$(".ed-h.e")).boundingBox();
  await page.mouse.move(eb.x + eb.width / 2, eb.y + eb.height / 2); await page.mouse.down(); await page.mouse.move(eb.x - 150, eb.y + eb.height / 2, { steps: 6 }); await page.mouse.up();
  const l1 = await lines();
  check(l1.w < l0.w - 50 && l1.breaks > l0.breaks && l1.words === l0.words, "a text made narrower: its lines broken again, its words as they were", `${JSON.stringify(l0)} -> ${JSON.stringify(l1)}`);
  await page.keyboard.press("Control+z");
  check((await lines()).breaks === l0.breaks, "undo puts its lines back");
  // copy and paste; the menu on a right click
  await page.keyboard.press("Escape");
  p = await where(page, "o8", 0.2, 0.5);
  await page.mouse.click(p.x, p.y);
  await page.keyboard.press("Control+c"); await page.keyboard.press("Control+v");
  const pasted = await page.evaluate(() => ED.sels[0]?.id);
  check(pasted && pasted !== "o8", "copy and paste makes a new text", String(pasted));
  await page.keyboard.press("Delete");
  p = await where(page, "o7");
  await page.mouse.click(p.x, p.y, { button: "right" });
  check(await page.$$eval(".ed-hereitem", els => els.length) >= 2, "a right click lists what is under the pointer");
  await page.keyboard.press("Escape");
  // a drag away and back snaps to where it was printed; straight down it stays in line
  await page.keyboard.press("Escape");
  p = await where(page, "o2", 0.3, 0.3);
  await page.mouse.click(p.x, p.y);
  const x0 = await page.evaluate(() => edFind(edObjects("q:stem"), "o2").x);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 40, p.y + 25, { steps: 5 }); await page.mouse.up();
  const x1 = await page.evaluate(() => edFind(edObjects("q:stem"), "o2").x);
  p = await where(page, "o2", 0.3, 0.3);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x - 37, p.y - 23, { steps: 6 });
  const ghost = await page.$(".ed-ghost") !== null;
  await page.mouse.up();
  const x2 = await page.evaluate(() => edFind(edObjects("q:stem"), "o2").x);
  check(x1 > x0 + 10 && Math.abs(x2 - x0) < 0.01 && ghost, "a drag back snaps to the printed place", `${x0} ${x1} ${x2} ghost ${ghost}`);
  p = await where(page, "o2", 0.3, 0.3);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 3, p.y + 60, { steps: 6 }); await page.mouse.up();
  const line = await page.evaluate(() => edFind(edObjects("q:stem"), "o2"));
  check(Math.abs(line.x - x0) < 0.01 && line.y > 20, "moved down, it stays in line with where it was printed", `${line.x} vs ${x0}`);
  await page.keyboard.press("Control+z");
  // Pick several (the toolbar's)
  await page.keyboard.press("Escape");
  await page.click(".ed-severalbtn");
  const a2 = await where(page, "o9"), b2 = await where(page, "o12");
  await page.mouse.click(a2.x, a2.y); await page.mouse.click(b2.x, b2.y);
  check(await picked(page) === "o9,o12" && await page.isVisible(".ed-pickstrip"), "Pick several: two clicks pick two, the strip shows", await picked(page));
  await page.click('.ed-pickstrip [data-ed="mod"]');
  check(!(await page.isVisible(".ed-pickstrip")), "Done ends picking several");
  // a move keeps the page where it was scrolled to
  await open(page, "modern_2026_p2_q6");
  await page.evaluate(() => window.scrollTo(0, 900));
  const low = await page.evaluate(() => { for (const sf of ED.surfaces) { const r = sf.el.getBoundingClientRect(), b = edBoxes(sf).find(x => x.parent == null && x.o.t === "text" && r.top + x.y > 250 && r.top + x.y < innerHeight - 100); if (b) return { x: r.left + b.x + 8, y: r.top + b.y + b.h / 2 }; } return null; });
  const y0 = await page.evaluate(() => window.scrollY);
  if (low) { await page.mouse.click(low.x, low.y); await page.mouse.move(low.x, low.y); await page.mouse.down(); await page.mouse.move(low.x + 30, low.y + 4, { steps: 4 }); await page.mouse.up(); }
  const y1 = await page.evaluate(() => window.scrollY);
  check(!!low && y0 > 500 && Math.abs(y1 - y0) < 2, "a move keeps the page's scroll", `${y0} -> ${y1}`);
  await ctx.close();
}

async function touch() {
  const { ctx, page } = await fresh({ touch: true, viewport: { width: 820, height: 1180 } });
  await open(page, "modern_2025_p1_q4");
  const bars = () => page.evaluate(() => ({ site: !!$("#navbar").offsetHeight, top: Math.round($(".ea-bar")?.getBoundingClientRect().top ?? -1) }));
  const bare = await bars();                                // (the site's bar gone, the editor's at the top)
  check(!bare.site && bare.top === 0, "touch: the editor has no site bar, its own bar at the top", JSON.stringify(bare));
  const p = await where(page, "o7");
  await page.touchscreen.tap(p.x, p.y);
  check(await picked(page) === "o3", "touch: a tap picks the figure", await picked(page));
  await pause(450);
  await page.touchscreen.tap(p.x, p.y);
  check(await picked(page) === "o7", "touch: a second tap picks its label", await picked(page));
  const q = await where(page, "o5");                         // ("not to scale", 87 by 20 px: a short text, a handle each side)
  for (let k = 0; k < 2 && await picked(page) !== "o5"; k++) { await pause(450); await page.touchscreen.tap(q.x, q.y); }
  const grabbed = await page.evaluate(() => {               // (a point of the text's own box taken by a handle)
    const sf = ED.surfaces.find(s => edBoxes(s).some(b => b.id === "o5")), b = edBoxes(sf).find(x => x.id === "o5"), r = sf.el.getBoundingClientRect(), y = r.top + b.y + b.h / 2;
    const xs = Array.from({ length: Math.floor(b.w) - 1 }, (_, k) => r.left + b.x + 1 + k);
    return { handles: $$(".ed-h.e, .ed-h.w").length, inside: xs.filter(x => document.elementFromPoint(x, y)?.closest(".ed-h")).length };
  });
  check(grabbed.handles > 0 && !grabbed.inside, "touch: a picked text's handles stand outside it, no point of the text theirs", JSON.stringify(grabbed));
  await page.click('[data-ed="drawer"][data-v="item"]');
  check(await page.$(".ea-side.open") !== null, "touch: the panel opens over the page");
  await page.click(".ed-scrim");
  await page.click('[data-ed="parts"]');
  check(await page.isVisible(".ea-partsm.open .ed-orow"), "touch: Parts opens the parts' list");
  await page.keyboard.press("Escape");
  await open(page, "modern_2026_p2_q6");
  const mslot = await page.evaluate(() => ED.q.pieces["a.i"].objects.find(o => o.t === "slot" && o.k === "marks").id), mat = await seen(page, mslot);
  await page.touchscreen.tap(mat.x, mat.y);
  check(await page.isVisible(".dt-markpop"), "touch: a tap on a part's printed marks opens − n + over them");
  await page.keyboard.press("Escape");
  // (a part's row: ↑ ↓ ⋯, its label and marks in view)
  await page.click('[data-ed="parts"]');
  await page.locator(".ed-orow[data-k] .ed-olbl").nth(1).tap();
  await openParts(page);
  const row = await page.evaluate(() => {
    const row = $('.ed-orow[aria-selected="true"][data-k]'), acts = $(".ed-oacts", row), a = acts.getBoundingClientRect();
    const under = el => { const b = el.getBoundingClientRect(); return b.right > a.left && b.left < a.right; };
    return { k: row.dataset.k, tools: $$("button", acts).map(b => b.dataset.pt).join(), under: [".ed-olbl", ".ed-omarks"].filter(s => under($(s, row))) };
  });
  check(row.tools === "op,op,rowmenu" && !row.under.length, "touch: a part's row has ↑ ↓ ⋯, its label and marks in view", JSON.stringify(row));
  await page.keyboard.press("Escape");
  await open(page, "modern_2025_p1_q25");                    // (the formula editor over the page, from the bar to the keyboard)
  const fq = await seen(page, "o3");
  await page.touchscreen.tap(fq.x, fq.y); await pause(450); await page.touchscreen.tap(fq.x, fq.y);
  await page.waitForSelector(".ed-fx math-field", { timeout: 30000 });
  await page.waitForFunction(() => window.mathVirtualKeyboard?.visible, null, { timeout: 30000 });
  await page.evaluate(() => new Promise(done => {           // (the keyboard up and the editor placed over it: neither moved for 400 ms)
    let last = "", since = 0;
    const tick = now => {
      const at = JSON.stringify([mathVirtualKeyboard.boundingRect.top, $(".ed-fxpop").getBoundingClientRect().bottom, visualViewport.height]);
      if (at !== last) { last = at; since = now; }
      if (now - since > 400) done(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  const dock = await page.evaluate(() => { const p = $(".ed-fxpop").getBoundingClientRect(), bar = $(".ea-bar").getBoundingClientRect().bottom;
    const kb = Math.min(window.mathVirtualKeyboard?.visible ? mathVirtualKeyboard.boundingRect.top : innerHeight, visualViewport.offsetTop + visualViewport.height);
    return { left: p.left, width: Math.round(p.width), screen: innerWidth, top: Math.round(p.top - bar), gap: Math.round(kb - p.bottom) }; });
  check(dock.left === 8 && dock.width === dock.screen - 16 && dock.top >= 0 && dock.top <= 12 && dock.gap >= 0 && dock.gap <= 12,
        "touch: the formula editor fills the page's room, from the editor's bar to the keyboard", JSON.stringify(dock));
  await page.click('[data-fx="cancel"]');
  await page.evaluate(() => go("browse"));
  await page.waitForFunction(() => document.querySelectorAll(".card").length > 0, null, { timeout: 30000 });
  check((await bars()).site, "touch: the site bar is back on leaving the editor");
  await ctx.close();
  const phone = await fresh({ viewport: { width: 390, height: 800 } });
  await phone.page.evaluate(() => loadEditor().then(() => editQuestion("modern_2025_p1_q4")));
  await phone.page.waitForSelector(".main .empty");
  check((await phone.page.textContent(".main")).includes("bigger screen"), "a phone: editing needs a bigger screen");
  await phone.ctx.close();
}

async function adding() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q6");
  const ys = fk => page.evaluate(fk => Object.fromEntries(edObjects(fk).map(o => [o.id, o.y])), fk);
  const made = () => page.evaluate(() => { const r = ED.sels[0], o = r && edObj(r); return o && { fk: r.fk, id: r.id, t: o.t, x: o.x, y: o.y, w: o.w, idx: edObjects(r.fk).indexOf(o) }; });
  const lineOf = fk => page.evaluate(fk => { const st = edStyle(fk); return st.size * (st.lf || 1.2); }, fk);
  const moved = (was, now, ids) => ids.map(id => Math.round((now[id] - was[id]) * 10) / 10);
  // between two rows: after the first, at the text edge; what comes after moves down, its gap kept
  await page.click('[data-ed="add"][data-v="text"]');
  check(await page.isVisible(".ed-armstrip") && await page.getAttribute('[data-ed="add"][data-v="text"]', "aria-pressed") === "true", "adding: Add › Text waits for a click, the strip says so");
  let was = await ys("q:b");
  const at21 = await page.evaluate(() => edObjects("q:b").findIndex(o => o.id === "o21"));
  const edge = await page.evaluate(() => edAfterLabel("q:b"));   // (where text goes after the letter: the maintainer, 2026-11-05)
  let p = await inFrame(page, "q:b", 200, 50);
  await page.mouse.move(p.x, p.y); await page.mouse.move(p.x + 2, p.y);
  const ghost = await page.$(".ed-addghost") && await page.textContent("[data-ed-armtext]");
  check(/^Click or tap where the text goes/.test(ghost || ""), "adding: over the page, a line shows the place, the strip what to do", ghost);
  await page.mouse.click(p.x + 2, p.y);
  await pause(200);
  let m = await made(), now = await ys("q:b"), h = await lineOf("q:b");
  const d = moved(was, now, ["o19", "o20", "o21", "o29", "o30"]);
  check(m?.fk === "q:b" && m.t === "text" && m.x === edge && Math.abs(m.y - 53) < 0.6 && m.idx === at21, "adding: a click between two rows puts it after the first, where text goes after the letter", JSON.stringify(m));
  check(d[0] === 0 && d[1] === 0 && Math.abs(d[2] - (h + 8)) < 0.6 && Math.abs(d[2] - d[3]) < 0.15 && Math.abs(d[3] - d[4]) < 0.15, "adding: what comes after moves down to make room", d.join());   // (moved alike: 21.25 can round either way)
  await page.keyboard.type("Placed text.");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  check((await page.evaluate(id => edSnippet(edObj({ fk: "q:b", id })), m.id)) === "Placed text.", "adding: the new text typed in at once");
  // before a part's first row: its label stays; a table, undone in one step
  await page.click('[data-ed="add"][data-v="table"]');
  was = await ys("q:c");
  const edgeC = await page.evaluate(() => edAfterLabel("q:c"));
  p = await inFrame(page, "q:c", 200, 2);
  await page.mouse.click(p.x, p.y);
  await pause(200);
  m = await made(); now = await ys("q:c");
  const d2 = moved(was, now, ["o31", "o32", "o33", "o40"]);
  check(m?.t === "table" && m.y === 0 && m.x === edgeC && d2[0] === 0 && d2[1] === 74 && d2[2] === 74 && d2[3] === 74, "adding: before the first row, the part's label stays, the rest moves", `${JSON.stringify(m)} ${d2}`);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  now = await ys("q:c");
  check(!now[m.id] && moved(was, now, ["o32", "o33"]).every(v => v === 0), "adding: one undo takes it away, the rest back");
  // a marking table: into the cell clicked, at its text edge there, as wide as it; what is under it in the cell moves
  // down and its row grows, the other cells stay
  await page.click('[data-ed="add"][data-v="text"]');
  const cellYs = () => page.evaluate(() => { const out = {}, walk = l => { for (const o of l) { out[o.id] = o.y; for (const c of o.cells || []) walk(c.children || []); } }; walk(edObjects("ms:c")); return out; });
  const rowOf = () => page.evaluate(() => edObjects("ms:c").find(o => o.t === "table").rows[0]);
  was = await cellYs();
  const row0 = await rowOf();
  p = await inFrame(page, "ms:c", 400, 32);
  await page.mouse.click(p.x, p.y);
  await pause(200);
  m = await made(); now = await cellYs();
  const d3 = moved(was, now, ["o85", "o86", "o87", "o88", "o90"]), row1 = await rowOf();   // (the cell's lines read as its texts since full run 2)
  check(m?.fk === "ms:c" && m.x === 4.2 && Math.abs(m.w - 184.6) < 1 && m.y > 29 && m.y < 40 && d3.slice(0, 3).every(v => v === 0) && d3[3] > 10 && d3[3] === d3[4] && row1 > row0,
        "adding: in a marking table, into the cell clicked, as wide as it", `${JSON.stringify(m)} ${d3} ${row0} -> ${row1}`);
  // typed longer: the cell's row grows to hold it, what is under it in the cell moving down (the maintainer's bug list)
  const under0 = (await cellYs()).o90;
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Enter"); await page.keyboard.type("more"); }
  await pause(200);
  const row2 = await rowOf(), under1 = (await cellYs()).o90;
  check(await page.evaluate(() => ET?.ref?.fk) === "ms:c" && row2 > row1 + 60 && under1 > under0 + 60 && Math.abs((row2 - row1) - (under1 - under0)) < 1,
        "typing: lines typed into a marking cell grow its row, what is under the text in the cell moving down with it", `${row1} -> ${row2}, ${under0} -> ${under1}`);
  for (let i = 0; i < 6 * 5; i++) await page.keyboard.press("Backspace");
  await pause(200);
  const row3 = await rowOf(), under2 = (await cellYs()).o90;
  check(Math.abs(row3 - row1) < 0.5 && Math.abs(under2 - under0) < 0.5, "typing: the lines deleted again, the row shrinks back and what is under the text comes back up",
        `${row2} -> ${row3} (${row1}), ${under1} -> ${under2} (${under0})`);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  // a marking row is a box round its texts, not a table (the maintainer's bug list): a text in it is picked by a click,
  // at the row's level, the table never is; dragged down past the row's foot, the row grows, and back up, shrinks
  const boxOf = (id, at = 1 / 4) => page.evaluate(([id, at]) => { const sf = edSurfaceOf({ fk: "ms:c" }), b = edBoxes(sf).find(x => x.fk === "ms:c" && x.id === id);
    window.scrollBy({ top: sf.el.getBoundingClientRect().top + b.y - innerHeight * at, behavior: "instant" });   // (in view, room under it, or over it, to drag)
    const r = sf.el.getBoundingClientRect();
    return { x: r.left + b.x + Math.min(15, b.w / 2), y: r.top + b.y + b.h / 2, parent: b.parent }; }, [id, at]);
  await page.evaluate(() => edSelect([]));
  let bx = await boxOf("o90");
  await page.mouse.click(bx.x, bx.y);
  await pause(200);
  check(await picked(page) === "o90" && bx.parent === null && await page.evaluate(() => !edBoxes(edSurfaceOf({ fk: "ms:c" })).some(b => b.fk === "ms:c" && b.o.t === "table")),
        "marking: a text in a marking row is picked by a click, at the row's level; its table is no thing to pick", await picked(page));
  const rowA = await rowOf();
  const past = await page.evaluate(y => edSurfaceOf({ fk: "ms:c" }).el.closest(".ed-block").getBoundingClientRect().bottom - 2 - y, bx.y);   // (to the foot of its own sheet: past it, the next part's)
  await page.mouse.move(bx.x, bx.y); await page.mouse.down(); await page.mouse.move(bx.x, bx.y + past, { steps: 8 }); await page.mouse.up();
  await pause(300);
  const rowB = await rowOf();
  bx = await boxOf("o90", 3 / 4);                          // (low in the window: the drag back up kept in it, where its let-go is heard)
  await page.mouse.move(bx.x, bx.y); await page.mouse.down(); await page.mouse.move(bx.x, bx.y - past, { steps: 8 }); await page.mouse.up();
  await pause(300);
  check(rowB > rowA + 5 && Math.abs(await rowOf() - rowA) < 1.5, "marking: a text dragged past the row's foot grows it, and back up the row shrinks again (to where the drag left it)", `${rowA} -> ${rowB} -> ${await rowOf()}`);
  await page.keyboard.press("Escape");
  // below everything: after the last row, nothing moves
  await page.click('[data-ed="add"][data-v="text"]');
  was = await ys("q:d");
  const end = await page.evaluate(() => edHolder("q:d").h - 2);
  p = await inFrame(page, "q:d", 200, end);
  await page.mouse.click(p.x, p.y);
  await pause(200);
  m = await made(); now = await ys("q:d");
  check(m?.fk === "q:d" && Math.abs(m.y - 20.9) < 0.6 && moved(was, now, ["o41", "o42", "o43"]).every(v => v === 0), "adding: below everything, after the last row, nothing moved", JSON.stringify(m));
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  // Esc lets go of it; its button again too
  await page.click('[data-ed="add"][data-v="picture"]');
  await page.keyboard.press("Escape");
  await page.click('[data-ed="add"][data-v="maths"]'); await page.click('[data-ed="add"][data-v="maths"]');
  check(await page.evaluate(() => ED.arming === null) && !(await page.isVisible(".ed-armstrip")), "adding: Esc lets go of it, its button again too");
  await ctx.close();
  // touch: a tap between two options puts it there
  const t = await fresh({ touch: true, viewport: { width: 820, height: 1180 } });
  await open(t.page, "modern_2026_p1_q1");
  await t.page.tap('[data-ed="add"][data-v="text"]');
  const ys2 = () => t.page.evaluate(() => Object.fromEntries(edObjects("q:stem").map(o => [o.id, o.y])));
  was = await ys2();
  const at9 = await t.page.evaluate(() => edObjects("q:stem").findIndex(o => o.id === "o9"));
  p = await inFrame(t.page, "q:stem", 200, 100.5);
  await t.page.touchscreen.tap(p.x, p.y);
  await pause(300);
  now = await ys2();
  const tm = await t.page.evaluate(() => { const r = ED.sels[0]; return r && edObjects(r.fk).indexOf(edObj(r)); });
  const d4 = moved(was, now, ["o3", "o6", "o9", "o15"]);
  check(d4[0] === 0 && d4[1] === 0 && d4[2] > 10 && d4[2] === d4[3] && tm === at9, "touch: a tap between two options puts it between them", `${d4} at ${tm}`);
  await t.ctx.close();
}

async function typing() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2025_p1_q4");
  const text = () => page.evaluate(() => edFind(edObjects("q:stem"), "o2").paras.map(p => p.runs.map(r => r.s ?? (r.tex ? `$${r.tex}$` : "")).join("")).join("¶"));
  const before = await text();
  const p = await where(page, "o2", 0.02, 0.1);
  await page.mouse.click(p.x, p.y);
  await pause(450);
  await page.mouse.click(p.x, p.y);
  check(await page.evaluate(() => !!ET && !!ET.ce), "typing: a picked text clicked again is typed in");
  await page.evaluate(() => { ET.a = ET.f = { p: 0, i: 0 }; txDraw(); });
  await page.keyboard.type("Hello ");
  check(await text() === "Hello " + before, "typing: typed at the start", (await text()).slice(0, 40));
  for (let k = 0; k < 6; k++) await page.keyboard.press("Backspace");
  check(await text() === before, "typing: Backspace takes it out again", (await text()).slice(0, 40));
  const paras = await page.evaluate(() => edFind(edObjects("q:stem"), "o2").paras.length);
  await page.keyboard.type("x");
  await page.keyboard.press("Enter");
  check(await page.evaluate(() => edFind(edObjects("q:stem"), "o2").paras.length) === paras + 1, "typing: Enter starts a paragraph");
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
  check(await text() === before, "typing: undo puts it back", (await text()).slice(0, 40));
  await page.evaluate(() => { const o = txObj(); ET.a = ET.f = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) }; txDraw(); });
  await page.keyboard.type(" 3.5");
  check((await text()).slice(-4) === " 3.5", `typing: a 2025 paper's decimal point stays "."`, (await text()).slice(-4));
  await page.click('[data-tx="sym"]');
  await page.click('.ed-sympop .ed-sym[data-v="⇌"]');
  check((await text()).slice(-1) === "⇌", "typing: the symbols' reactions row puts ⇌ in, as text", (await text()).slice(-3));
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape");
  check(await page.evaluate(() => ET) === null && await picked(page) === "o2", "typing: Esc ends the typing, the text still picked");
  // an older paper's: "·"; words highlighted bring the compact bar
  await open(page, "revised_higher_2015_p1_q30");
  const t = await page.evaluate(() => { const sf = ED.surfaces[0], b = edBoxes(sf).find(x => x.parent == null && x.o.t === "text" && edKind(x.o) === "Text"); return b && { fk: b.fk, id: b.id }; });
  await page.evaluate(t => txBegin(t, null), t);
  await page.keyboard.type(" 3.5");
  const end2 = await page.evaluate(t => edFind(edObjects(t.fk), t.id).paras.map(p => p.runs.map(r => r.s ?? "").join("")).join("").slice(-4), t);
  check(end2 === " 3·5", `typing: a 2015 paper's decimal point is "·"`, JSON.stringify(end2));
  await page.evaluate(() => { ET.a = { p: 0, i: 0 }; ET.f = { p: 0, i: 4 }; txDraw(); });
  await page.waitForSelector(".ed-selbar", { timeout: 3000 }).catch(() => {});
  check(await page.isVisible(".ed-selbar"), "typing: words highlighted bring the compact bar");
  check(await page.evaluate(() => $$(".ed-selbar [data-txq]").map(b => b.getAttribute("aria-label")).join()) === "Bold,Italic,Underline,Superscript,Subscript", "typing: the compact bar names its tools");
  if (await page.$(".ed-selbar")) {
    await page.click('.ed-selbar [data-txq="b"]');
    const bold = await page.evaluate(t => { const r = edFind(edObjects(t.fk), t.id).paras[0].runs[0]; return { b: !!r.b, s: r.s, kept: !txCollapsed() }; }, t);
    check(bold.b && bold.s.length === 4 && bold.kept, "typing: its B makes them bold, still highlighted", JSON.stringify(bold));
  }
  // a formula is one character: ← reaches the place before one that starts the text, typed there; Shift+→ selects and lights it
  await page.evaluate(() => { const o = txObj(), r = o.paras[0].runs; r.unshift({ tex: "x" }, { s: "a" }); ET.a = ET.f = { p: 0, i: 2 }; txCeRender(); });
  const placed = [];
  for (let k = 0; k < 3; k++) { await page.keyboard.press("ArrowLeft"); placed.push(await page.evaluate(() => ET.f.i)); }
  check(placed.join() === "1,0,0", "typing: ← goes over a formula to the text's very start", placed.join());
  await page.keyboard.type("Z");
  const typedBefore = await page.evaluate(t => edFind(edObjects(t.fk), t.id).paras[0].runs.slice(0, 2), t);
  check(typedBefore[0].s === "Z" && typedBefore[1].tex === "x", "typing: what is typed there goes before the formula", JSON.stringify(typedBefore));
  await page.keyboard.press("Shift+ArrowRight");
  const lit = await page.evaluate(() => ({ a: ET.a.i, f: ET.f.i, lit: document.querySelectorAll(".ed-cemon").length }));
  check(lit.a === 1 && lit.f === 2 && lit.lit === 1, "typing: Shift+→ selects a formula, lit", JSON.stringify(lit));
  // a caret before a formula starting the text stands in a character of no width; its edge's click puts it there, its middle's opens it
  await page.evaluate(() => { const o = txObj(); o.paras[0].runs.unshift({ tex: "y" }); ET.a = ET.f = { p: 0, i: 0 }; txCeRender(); });
  const guard = await page.evaluate(() => { const sel = getSelection(), z = $(".ed-cez"); return { in: sel.focusNode.parentElement === z, w: z.getBoundingClientRect().width, at: txCePos(sel.focusNode, sel.focusOffset).i }; });
  check(guard.in && guard.w < 0.01 && guard.at === 0, "typing: the caret before a formula stands in a character of no width", JSON.stringify(guard));
  const edgeL = await page.evaluate(() => { ET.a = ET.f = { p: 0, i: 3 }; txDraw(); const r = $(".ed-cem").getBoundingClientRect(); return { x: r.left - 2, y: r.top - 3 }; });
  await page.mouse.click(edgeL.x, edgeL.y);
  check(await page.evaluate(() => ET?.f.i === 0 && !FX), "typing: a click on a starting formula's edge puts the caret before it", JSON.stringify(await page.evaluate(() => ET?.f)));
  const middle = await page.evaluate(() => { const r = $(".ed-cem > i").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(middle.x, middle.y);
  check(await page.evaluate(() => !!FX), "typing: a click on a formula's middle still opens it");
  await page.evaluate(() => { edPopClose(); ET.a = ET.f = { p: 0, i: 0 }; txRefocus(); txDraw(); });
  await page.keyboard.press("Delete");
  await page.evaluate(() => { ET.a = ET.f = { p: 0, i: 1 }; const { atoms } = txAtoms(txObj().paras[0]); ET.a = { p: 0, i: atoms.findIndex(a => a.tex === "x") }; ET.f = { p: 0, i: ET.a.i + 1 }; txDraw(); });
  await page.keyboard.press("Delete");
  check(await page.evaluate(t => !edFind(edObjects(t.fk), t.id).paras[0].runs.some(r => r.tex === "x"), t), "typing: Delete takes the selected formula away");
  // lines typed past the piece's foot: the piece grows to hold them, and undo takes it back
  const tall = () => page.evaluate(t => { const sf = edSurfaceOf(t), r = sf.el.getBoundingClientRect(), b = edBoxOf(sf, t); return { sheet: r.height, foot: b.y + b.h }; }, t);
  const was = await tall();
  await page.evaluate(() => { const o = txObj(); ET.a = ET.f = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) }; txDraw(); });
  for (let k = 0; k < 15; k++) { await page.keyboard.press("Enter"); await page.keyboard.type("x"); }
  const grown = await tall();
  check(grown.sheet > was.sheet && grown.foot <= grown.sheet, "typing: the piece grows to hold lines typed past its foot", JSON.stringify([was, grown]));
  for (let k = 0; k < 40 && (await tall()).sheet > was.sheet; k++) await page.keyboard.press("Control+z");
  check(Math.abs((await tall()).sheet - was.sheet) < 1, "typing: undone, the piece is as tall as it was");
  await ctx.close();
}

// a picture or group turned from its handle (any angle, held at 15°; Shift by 15°; Alt no hold), drawn and printed about
// its centre, the frame holding it; what is picked dragged over another part goes into it, undone as one step
async function undoTyping() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2025_p2_q4");
  const state = () => page.evaluate(() => ({ undo: ED.undo.length, redo: ED.redo.length, typing: !!ET, focus: document.activeElement === ET?.ce, words: ET ? txObj().paras[0].runs.map(r => r.s || "").join("") : null }));
  const id = await page.evaluate(() => edBoxes(edSurfaceOf({ fk: "q:a" })).find(x => x.fk === "q:a" && x.o.t === "text" && x.w > 40).id);
  const x0 = () => page.evaluate(id => edFind(edObjects("q:a"), id).x, id);
  let p = await seen(page, id);
  const start = await x0();
  await page.mouse.click(p.x, p.y); await pause(450);
  await page.keyboard.press("ArrowRight"); await pause(1300);
  p = await seen(page, id);
  await page.mouse.click(p.x, p.y); await page.waitForFunction(() => ET);
  const plain = (await state()).words;
  await page.keyboard.type("ab");
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("Control+z");
  let s = await state();
  check(s.typing && s.focus && s.words === plain, "undo: typing, the focus off the text, Ctrl+Z takes the words back and the focus returns", JSON.stringify(s));
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("Control+z");
  check(await x0() === start, "undo: and again, what came before the typing");
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("Control+y"); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press("Control+Shift+z");
  s = await state();
  check(s.words !== plain && s.words.includes("ab"), "redo: the same, the focus off the text", JSON.stringify(s));
  await page.keyboard.press("Escape");
  // a new text's words undone, typing ended: it goes, and redo brings the words back
  const place = await page.evaluate(() => { edArm("text"); const r = edSurfaceOf({ fk: "q:a" }).frames.find(f => f.fk === "q:a").el.getBoundingClientRect(); return { x: r.left + 60, y: r.top + r.height - 5 }; });
  await page.mouse.click(place.x, place.y); await page.waitForFunction(() => ET);
  const fresh1 = await page.evaluate(() => ET.ref.id), has = () => page.evaluate(id => { const o = edFind(edObjects("q:a"), id); return o ? o.paras[0].runs.map(r => r.s || "").join("") : null; }, fresh1);
  await page.keyboard.press("Control+a"); await page.keyboard.press("Backspace"); await pause(1600);
  await page.keyboard.type("words"); await pause(1600);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape"); await pause(100);
  check(await has() === null, "undo: a text an undo left empty goes when typing ends", String(await has()));
  await page.keyboard.press("Control+Shift+z"); await pause(100);
  check(await has() === "words", "redo: its words come back all the same", String(await has()));
  await page.keyboard.press("Control+z"); await pause(100);
  check(await has() === null, "undo: and go again", String(await has()));
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z"); await pause(100);
  check(await has() === null && await page.evaluate(() => !ET), "undo: back past the text's adding, nothing typed in");
  // the bar's Undo while typing: the text shorter, then gone, the typing over
  await page.keyboard.press("Control+Shift+z"); await page.keyboard.press("Control+Shift+z"); await pause(100);
  const q = await seen(page, fresh1);
  await page.mouse.click(q.x, q.y); await pause(450); await page.mouse.click(q.x, q.y); await page.waitForFunction(() => ET);
  await page.keyboard.press("Control+End"); await page.keyboard.type(" longer"); await pause(100);
  await page.click('[data-tx="undo"]');
  s = await state();
  check(s.typing && s.words === await has(), "undo: the bar's Undo while typing, the caret kept in the shorter text", JSON.stringify(s));
  for (let i = 0; i < 6 && await page.evaluate(() => !!ET); i++) await page.click('[data-tx="undo"]');
  check(await page.evaluate(() => !ET && !$(".ed-ce")), "undo: the bar's Undo past the text's adding, nothing left typed in");
  check(await has() === null, "undo: the bar's Undo past the text's adding ends the typing", String(await has()));
  await ctx.close();
}
const whereOn = where;                                     // (turning has a where of its own)
async function turning() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2025_p1_q4");
  const p = await seen(page, "o3");
  await page.mouse.click(p.x, p.y);
  await page.waitForSelector(".ed-h.rot");
  const turn = async (dx, dy, key) => {
    const h = await page.evaluate(() => { const r = $(".ed-h.rot").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.move(h.x, h.y); await page.mouse.down();
    if (key) await page.keyboard.down(key);
    await page.mouse.move(h.x + dx, h.y + dy, { steps: 3 });
    if (key) await page.keyboard.up(key);
    const rot = await page.evaluate(() => edFind(edObjects("q:stem"), "o3").rot);
    await page.mouse.up();
    await page.keyboard.press("Control+z");
    return rot;
  };
  const free = await turn(30, 4), shifted = await turn(30, 4, "Shift"), held = await turn(55, 0), bare = await turn(55, 0, "Alt");
  check(free % 15 !== 0 && shifted % 15 === 0 && shifted !== 0, "turning: any angle by default, by 15° with Shift", JSON.stringify([free, shifted]));
  check(held % 15 === 0 || bare % 15 !== 0, "turning: held near a 15° step, Alt lets it go", JSON.stringify([held, bare]));
  const drawn = await page.evaluate(() => {
    const o = edFind(edObjects("q:stem"), "o3"), plain = CORE.frame.frameHeight({ objects: [{ ...o, rot: 0, y: 0 }] }, ED.q.style), tall = CORE.frame.frameHeight({ objects: [{ ...o, rot: 90, y: 0 }] }, ED.q.style);
    return { plain, tall, w: o.w, h: o.h };
  });
  check(Math.abs(drawn.tall - (drawn.h + drawn.w) / 2) < 0.01 && Math.abs(drawn.plain - drawn.h) < 0.01, "turning: a frame holds what a turned figure reaches", JSON.stringify(drawn));
  await open(page, "modern_2025_p2_q4");
  const moved = await page.evaluate(() => { const sf = edSurfaceOf({ fk: "q:a" }), b = edBoxes(sf).find(x => x.fk === "q:a" && x.o.t === "text" && x.w > 40); return { id: b.id }; });
  const from = await seen(page, moved.id);
  await page.mouse.click(from.x, from.y); await pause(350);
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  const into = await page.evaluate(() => { const r = edSurfaceOf({ fk: "q:b" }).el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 30 }; });
  await page.mouse.move(into.x, into.y, { steps: 4 });
  const lit = await page.evaluate(() => edSurfaceOf({ fk: "q:b" }).el.classList.contains("ed-dropto"));
  await page.mouse.up();
  const where = () => page.evaluate(id => ["q:a", "q:b"].filter(fk => edFind(edObjects(fk), id)), moved.id);
  check(lit && (await where()).join() === "q:b" && await page.evaluate(id => ED.sels[0]?.id === id && ED.sels[0].fk === "q:b" && ED.part === "b", moved.id), "dragging: over another part it goes into that part, still picked", (await where()).join());
  await page.keyboard.press("Control+z");
  check((await where()).join() === "q:a", "dragging: undone as one step");
  // from a marking cell: over the next part's question it goes to that part's marking, under what is there
  const cell = await page.evaluate(() => edBoxes(edSurfaceOf({ fk: "ms:a" })).find(x => x.fk === "ms:a" && x.o.t === "text").id);
  const inMs = () => page.evaluate(id => ["ms:a", "ms:b"].filter(fk => edFind(edObjects(fk), id)).join(), cell);
  const c0 = await seen(page, cell);
  await page.mouse.click(c0.x, c0.y); await pause(450);
  await page.mouse.move(c0.x, c0.y); await page.mouse.down();
  const overQ = await page.evaluate(() => { const r = edSurfaceOf({ fk: "q:b" }).el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.min(r.top + 20, innerHeight - 60) }; });
  await page.mouse.move(overQ.x, overQ.y, { steps: 4 });
  const litMs = await page.evaluate(() => edSurfaceOf({ fk: "ms:b" }).el.classList.contains("ed-dropto"));
  await page.mouse.up();
  const footed = await page.evaluate(id => { const c = edCellOf("ms:b", id), h = edHolder("ms:b"); return c && h.objects.find(o => o.t === "table") === c.t; }, cell);
  check(litMs && await inMs() === "ms:b" && footed, "dragging: a marking cell's text over the next part's question goes to its marking", await inMs());
  await page.keyboard.press("Control+z");
  // the page scrolled under a drag: the thing stays with the pointer; near the foot the page scrolls by itself
  const d0 = await seen(page, moved.id);
  await page.mouse.click(d0.x, d0.y); await pause(450);
  await page.mouse.move(d0.x, d0.y); await page.mouse.down();
  await page.mouse.move(d0.x + 30, d0.y + 10, { steps: 3 });
  const off = () => page.evaluate(id => { const el = edSurfaceOf({ fk: "q:a" }).frames[0].el.querySelector(`[data-id="${id}"]`).getBoundingClientRect(); return el.top; }, moved.id);
  const t0 = await off();
  await page.mouse.wheel(0, 120); await pause(200);
  check(Math.abs(await off() - t0) < 2, "dragging: scrolled under it, it stays with the pointer", `${t0} ${await off()}`);
  const y0 = await page.evaluate(() => scrollY);
  await page.mouse.move(d0.x + 30, 995, { steps: 2 });
  const t1 = await off(); await pause(400);
  check(await page.evaluate(() => scrollY) > y0 && Math.abs(await off() - t1) < 40, "dragging: near the screen's foot the page scrolls, it with the pointer", `${await page.evaluate(() => scrollY)} ${y0}`);
  await page.mouse.move(d0.x, d0.y); await page.keyboard.press("Escape"); await page.mouse.up();
  await pause(100);
  if (await page.evaluate(() => ED.undo.length)) await page.keyboard.press("Control+z");
  // an undo off the screen: the page goes to what changed
  const u0 = await seen(page, moved.id);
  await page.mouse.click(u0.x, u0.y); await pause(450);
  await page.keyboard.press("ArrowRight"); await pause(1300);
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await page.keyboard.press("Control+z"); await pause(100);
  const shown = await whereOn(page, moved.id);
  check(shown.y > 100 && shown.y < 1000, "undo: off the screen, the page scrolls to what changed", JSON.stringify(shown));
  await ctx.close();
}

async function formulas() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2025_p1_q25");
  const formulaOf = f => page.evaluate(f => edFind(edObjects(f.fk), f.id).paras[0].runs.find(x => "tex" in x).tex, f);
  const f = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.parent == null && b.o.t === "text" && edKind(b.o) === "Formula") { const r = sf.el.getBoundingClientRect(); return { id: b.id, fk: b.fk, x: r.left + b.x + b.w / 2, y: r.top + b.y + b.h / 2, tex: b.o.paras[0].runs.find(x => "tex" in x).tex }; } return null; });
  check(!!f, "formulas: a formula to change");
  if (f) {
    await page.mouse.dblclick(f.x, f.y);
    await page.waitForSelector(".ed-fx math-field", { timeout: 30000 });
    await page.waitForSelector(".ed-fx .ed-fxpre svg", { timeout: 30000 });
    check(true, "formulas: the formula opens in the visual editor, what it prints as drawn by MathJax");
    await page.click('[data-fx="done"]');
    await pause(300);
    check(await formulaOf(f) === f.tex && await page.evaluate(() => ED.undo.length) === 0, "formulas: opened and closed, it is untouched", await formulaOf(f));
    {                                                         // (clear of the formula, wherever it stands, on a laptop's
      await page.setViewportSize({ width: 1400, height: 720 });   //  height too)
      await pause(400);                                       // (the sheets fitted to it again first)
      const y0 = await page.evaluate(() => scrollY), mid = await seen(page, f.id);
      await page.mouse.dblclick(mid.x, mid.y);
      await page.waitForSelector(".ed-fx .ed-fxpre svg", { timeout: 30000 }); await pause(300);
      const over = await page.evaluate(id => { const p = $(".ed-fxpop").getBoundingClientRect();
        for (const sf of ED.surfaces) { const b = edBoxes(sf).find(x => x.id === id); if (b) { const r = sf.el.getBoundingClientRect(), l = r.left + b.x, t = r.top + b.y;
          return { over: p.left < l + b.w && p.right > l && p.top < t + b.h && p.bottom > t, pop: [Math.round(p.top), Math.round(p.bottom)], formula: [Math.round(t), Math.round(t + b.h)] }; } } }, f.id);
      await page.click('[data-fx="cancel"]'); await pause(300);
      await page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), y0);
      await page.setViewportSize({ width: 1400, height: 1000 }); await pause(400);
      check(!over.over, "formulas: the formula editor opens clear of a formula in the middle of the screen", JSON.stringify(over));
    }
    await page.mouse.dblclick(f.x, f.y);
    await page.waitForSelector(".ed-fx math-field");
    await page.focus(".ed-fx math-field");
    await page.keyboard.press("End");
    await page.keyboard.type("+1");
    await pause(300);
    await page.click('[data-fx="done"]');
    await pause(500);
    check(await formulaOf(f) === f.tex + "+1", "formulas: typed in the field, Done changes it", await formulaOf(f));
    await page.keyboard.press("Control+z");
    await pause(300);
    check(await formulaOf(f) === f.tex, "formulas: Done's change one undo step", await formulaOf(f));
    // live (the maintainer's bug list): the question changes as it is typed; a click outside keeps it and ends the
    // formula editor, the page's keys working again; the session is one undo step; Cancel puts it back
    const typeIn = async more => { await page.mouse.dblclick(f.x, f.y); await page.waitForSelector(".ed-fx math-field"); await page.focus(".ed-fx math-field");
      await page.keyboard.press("End"); await page.keyboard.type(more); await pause(500); };
    await typeIn("+2");
    check(await formulaOf(f) === f.tex + "+2" && !!(await page.$(".ed-fx")), "formulas: the question changes as the formula is typed, before Done", await formulaOf(f));
    await page.mouse.click(5, 300);
    await pause(400);
    check(!(await page.$(".ed-fx")) && await page.evaluate(() => FX === null) && await formulaOf(f) === f.tex + "+2", "formulas: a click outside keeps the change and ends the formula editor", await formulaOf(f));
    await page.keyboard.press("Control+z");
    await pause(300);
    check(await formulaOf(f) === f.tex, "formulas: the page's keys work again, and the session is one undo step", await formulaOf(f));
    await typeIn("+3");
    await page.click('[data-fx="cancel"]');
    await pause(300);
    check(await formulaOf(f) === f.tex && await page.evaluate(() => FX === null), "formulas: Cancel puts it back as it was", await formulaOf(f));
  }
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.click('[data-ed="add"][data-v="maths"]');
  const below = await page.evaluate(() => { return edHolder("q:stem").h - 2; });
  let p = await inFrame(page, "q:stem", 100, below);
  await page.mouse.click(p.x, p.y);
  await page.waitForSelector(".ed-fx math-field", { timeout: 15000 });
  await page.focus(".ed-fx math-field");
  await page.keyboard.type("1/2");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("mv^2");
  await pause(300);
  await page.click('[data-fx="done"]');
  await pause(500);
  const made = await page.evaluate(() => { const o = edSelObj(), last = Math.max(...edObjects("q:stem").filter(x => x !== o).map(x => x.y)); return { tex: o?.paras?.[0]?.runs?.[0]?.tex, after: o.y > last }; });
  check(/^\\frac(\{1\}\{2\}|12)mv\^2$/.test(made.tex || "") && made.after, "formulas: a new one typed as it looks (1/2 a fraction), where the click was", JSON.stringify(made));
  const sized = await page.evaluate(() => ({ size: edSelObj().paras[0].runs[0].size, text: ED.q.style.size }));
  check(Math.abs(sized.size / sized.text - 12 / 11) < 0.03, "formulas: a new one as big as the paper's formulas, over its text's size", JSON.stringify(sized));
  {                                                         // (one put in at the caret, in a text typed in: so too)
    await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
    const t = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.parent == null && b.fk.startsWith("q:") && b.o.t === "text" && edKind(b.o) === "Text" && !b.o.paras.some(p => p.runs.some(r => "tex" in r))) { const r = sf.el.getBoundingClientRect(); return { id: b.id, fk: b.fk, x: r.left + b.x + 4, y: r.top + b.y + 6 }; } return null; });
    await page.mouse.dblclick(t.x, t.y); await pause(300);
    await page.keyboard.press("Control+m");
    await page.waitForSelector(".ed-fx math-field", { timeout: 15000 });
    await page.focus(".ed-fx math-field");
    await page.keyboard.type("x+y");
    await pause(500);
    await page.click('[data-fx="done"]'); await pause(500);
    const inText = await page.evaluate(t => { const o = edFind(edObjects(t.fk), t.id); return { size: o.paras.flatMap(p => p.runs).find(r => "tex" in r)?.size, text: o.size ?? ED.q.style.size }; }, t);
    check(Math.abs(inText.size / inText.text - 12 / 11) < 0.03, "formulas: one put in at the caret as big as the paper's formulas too", JSON.stringify(inText));
    await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
    await page.keyboard.press("Control+z"); await pause(300);
  }
  // kept with the question: saved and reloaded, the new formula drawn, nothing missing
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.keyboard.press("Control+s");
  await pause(1500);
  const keptKeys = await page.evaluate(() => Object.keys(BK.recs.get(ED.id)?.q.maths || {}));
  await page.reload();
  await page.waitForSelector(".ed-sheet", { timeout: 30000 });
  await pause(800);
  check(keptKeys.some(k => /mv\^2/.test(k)) && await page.evaluate(() => !document.querySelector("#ed-canvas .maths.missing") && [...document.querySelectorAll("#ed-canvas .maths svg")].length > 0),
        "formulas: kept with the question, the new one drawn after a save and a reload", keptKeys.filter(k => /mv/.test(k)).join(" "));
  // a nuclide: its number changed in the field, \prescript kept
  await open(page, "modern_2026_p2_q6");
  const nu = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.o.t === "text") { const r = b.o.paras.flatMap(p => p.runs).find(x => x.tex?.includes("\\prescript")); if (r) return { fk: b.fk, id: b.id, tex: r.tex }; } return null; });
  check(!!nu, "nuclides: one to change");
  if (nu) {
    nu.at = await page.evaluate(nu => { const o = edFind(edObjects(nu.fk), nu.id); const run = { ref: { fk: nu.fk, id: nu.id } }; o.paras.forEach((p, pi) => txAtoms(p).atoms.forEach((a, i) => { if (a.tex === nu.tex && run.p == null) Object.assign(run, { p: pi, i }); })); txOpenFormula(run); return { p: run.p, i: run.i }; }, nu);
    await page.waitForSelector(".ed-fx math-field", { timeout: 15000 });
    await pause(200);
    check(await page.evaluate(() => (FX.mf.errors || []).length) === 0, "nuclides: MathLive knows \\prescript");
    await page.evaluate(() => { const mf = FX.mf; for (let off = 0; off < mf.lastOffset; off++) { mf.selection = { ranges: [[off, off + 1]] }; if (/^\d$/.test(mf.getValue(mf.selection, "latex"))) { mf.insert("7"); break; } } mf.dispatchEvent(new Event("input")); });
    await pause(300);
    await page.click('[data-fx="done"]');
    await pause(600);
    const now = await page.evaluate(nu => txAtoms(edFind(edObjects(nu.fk), nu.id).paras[nu.at.p]).atoms[nu.at.i].tex, nu);
    check(/^\\prescript\{/.test(now) && now !== nu.tex && now.replace(/\d/g, "") === nu.tex.replace(/\d/g, ""), "nuclides: a number changed, \\prescript kept", `${nu.tex} -> ${now}`);
  }
  // a formula's own spacing and numbers' size: an = or a digit picked in the field shows its setting, Done keeps it
  await open(page, "modern_2026_p2_q12");
  const eq = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.o.t === "text") { let hit = null;
    b.o.paras.forEach((p, pi) => txAtoms(p).atoms.forEach((a, i) => { if (!hit && /^[A-Za-z]=\d/.test(a.tex || "")) hit = { fk: b.fk, id: b.id, p: pi, i, tex: a.tex }; }));
    if (hit) return hit; } return null; });
  check(!!eq, "spacing: a formula with = and digits");
  if (eq) {
    const atom = () => page.evaluate(eq => { const a = txAtoms(edFind(edObjects(eq.fk), eq.id).paras[eq.p]).atoms[eq.i]; return { tex: a.tex, rel: a.rel ?? null, num: a.num ?? null }; }, eq);
    const reopen = async () => { await page.evaluate(eq => { const sf = edSurfaceOf({ fk: eq.fk }), b = edBoxes(sf).find(x => x.id === eq.id);   // (in view first,
      window.scrollBy({ top: sf.el.getBoundingClientRect().top + b.y - innerHeight / 3, behavior: "instant" });              //  as a formula clicked is)
      txOpenFormula({ ref: { fk: eq.fk, id: eq.id }, p: eq.p, i: eq.i }); }, eq);
      await page.waitForFunction(() => FX?.mf && document.querySelector(".ed-fx .ed-fxpre svg"), null, { timeout: 15000 }); };
    const clickOn = latex => page.evaluate(latex => { const mf = FX.mf; for (let k = 1; k <= mf.lastOffset; k++) { const e = mf.getElementInfo(k);
      if (latex.test(e?.latex || "") && e.bounds) { const b = e.bounds; return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; } } return null; }, latex);
    const before = await atom();
    await reopen();
    let p = await clickOn(/^=$/);
    await page.mouse.click(p.x, p.y);
    await page.waitForSelector('.ed-fxown:not([hidden]) [data-k="rel"]', { timeout: 5000 }).catch(() => {});
    const label = await page.evaluate(() => document.querySelector(".ed-fxown:not([hidden]) .ed-fxlbl")?.textContent);
    check(label === "Space around =", "spacing: the = picked in the field shows its space", label);
    const out = () => page.evaluate(() => parseFloat(document.querySelector(".ed-fxown output")?.textContent));
    const wide = () => page.evaluate(() => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("width")));
    const v0 = await out(), w0 = await wide();
    await page.click('[data-fx="own"][data-k="rel"][data-d="1"]');
    await page.waitForFunction(w0 => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("width")) > w0, w0, { timeout: 5000 }).catch(() => {});
    check(Math.abs(await out() - (v0 + 0.05)) < 0.006 && await wide() > w0, "spacing: + widens it, what it prints as too", `${v0} -> ${await out()}`);
    await page.click('[data-fx="done"]');
    await pause(600);
    const after = await atom();
    check(after.tex === before.tex && Math.abs(after.rel - Math.round((v0 + 0.05) * 100) / 100) < 1e-9, "spacing: Done keeps it on the formula", JSON.stringify({ before, after }));
    await reopen();
    p = await clickOn(/^\d$/);
    await page.mouse.click(p.x, p.y);
    await page.waitForSelector('.ed-fxown:not([hidden]) [data-k="num"]', { timeout: 5000 }).catch(() => {});
    await page.click(`[data-fx="own"][data-k="num"][data-v="${before.num ? "" : "1"}"]`);
    await pause(300);
    await page.click('[data-fx="done"]');
    await pause(600);
    check((await atom()).num === (before.num ? null : 1), "spacing: a digit picked shows the numbers' size, changed and kept", JSON.stringify(await atom()));
    await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
    check(JSON.stringify(await atom()) === JSON.stringify(before), "spacing: undo puts both back", JSON.stringify(await atom()));
    // the formula's own settings for all of it (This formula): its height and its digits' face changed and kept; one set
    // back to its style's is not stored
    const own = () => page.evaluate(eq => { const a = txAtoms(edFind(edObjects(eq.fk), eq.id).paras[eq.p]).atoms[eq.i]; return { sy: a.sy ?? null, fs: a.fs ?? null, digits: a.digits ?? null }; }, eq);
    const high = () => page.evaluate(() => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("height")));
    const o0 = await own();
    await reopen();
    await page.click(".ed-fxmore > summary");
    const h0 = await high();
    await page.click('[data-fx="all"][data-k="sy"][data-d="1"]');
    await page.click('[data-fx="all"][data-k="sy"][data-d="1"]');
    await page.waitForFunction(h0 => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("height")) > h0, h0, { timeout: 5000 }).catch(() => {});
    check(await high() > h0, "formula settings: a greater height draws it taller", `${h0} -> ${await high()}`);
    await page.click('[data-fx="all"][data-k="fs"][data-d="1"]');
    await page.click(`[data-fx="all"][data-k="digits"][data-v="${o0.digits ? "" : "serif"}"]`);
    await page.click('[data-fx="done"]');
    await pause(600);
    const o1 = await own();
    check(o1.sy > (o0.sy ?? 1) && o1.fs != null && o1.digits === (o0.digits ? null : "serif"), "formula settings: its height, fractions and digits changed and kept", JSON.stringify({ o0, o1 }));
    await reopen();
    await page.click(".ed-fxmore > summary");
    await page.click('[data-fx="all"][data-k="sy"][data-d="0"]');
    await page.click('[data-fx="all"][data-k="fs"][data-d="0"]');
    await page.click(`[data-fx="all"][data-k="digits"][data-v="${o0.digits ?? ""}"]`);
    await page.click('[data-fx="done"]');
    await pause(600);
    check(JSON.stringify(await own()) === JSON.stringify({ sy: null, fs: null, digits: o0.digits }), "formula settings: Standard leaves it the style's, not stored", JSON.stringify(await own()));
  }
  // a scheme row printed for two parts (revised Higher 2014 P1 Q29: (b)'s marking in (a)'s row): edited under its first
  await open(page, "revised_higher_2014_p1_q29");                                                        // part
  const merged = await page.evaluate(() => ({ same: ED.q.ms?.b?.same ?? null, rows: [...document.querySelectorAll(".ed-msblock")].map(b => b.dataset.ms), objs: edObjects("ms:a").length }));
  check(merged.same === "a" && merged.rows.includes("a") && !merged.rows.includes("b") && merged.objs > 0, "a merged scheme row: edited under its first part", JSON.stringify(merged));
  // an arrow's length, as printed (Higher 2026 P2 Q6's nuclear equations: 1.08 em): picked, it shows and changes
  await open(page, "modern_2026_p2_q6");
  const ar = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.o.t === "text") { let hit = null;
    b.o.paras.forEach((p, pi) => txAtoms(p).atoms.forEach((a, i) => { if (!hit && /\\rightarrow/.test(a.tex || "") && a.arrow) hit = { fk: b.fk, id: b.id, p: pi, i, arrow: a.arrow }; }));
    if (hit) return hit; } return null; });
  check(ar?.arrow > 1, "arrows: the printed length kept on the formula", JSON.stringify(ar));
  if (ar) {
    const arrowOf = () => page.evaluate(ar => txAtoms(edFind(edObjects(ar.fk), ar.id).paras[ar.p]).atoms[ar.i].arrow ?? null, ar);
    await page.evaluate(ar => { const sf = edSurfaceOf({ fk: ar.fk }), b = edBoxes(sf).find(x => x.id === ar.id);
      window.scrollBy({ top: sf.el.getBoundingClientRect().top + b.y - innerHeight / 3, behavior: "instant" });
      txOpenFormula({ ref: { fk: ar.fk, id: ar.id }, p: ar.p, i: ar.i }); }, ar);
    await page.waitForFunction(() => FX?.mf && document.querySelector(".ed-fx .ed-fxpre svg"), null, { timeout: 15000 });
    await page.evaluate(() => { const mf = FX.mf; for (let k = 1; k <= mf.lastOffset; k++) if (/^\\(rightarrow|to)$/.test(mf.getElementInfo(k)?.latex || "")) { mf.position = k; break; } });
    await page.waitForSelector('.ed-fxown:not([hidden]) [data-k="arrow"]', { timeout: 5000 }).catch(() => {});
    const shown = await page.evaluate(() => [...document.querySelectorAll(".ed-fxown .ed-fxset")].map(e => e.textContent.replace(/\s+/g, " ").trim()));
    check(shown.some(t => t.startsWith("Arrow length") && t.includes(`${ar.arrow.toFixed(2)} em`)), "arrows: an arrow picked shows its length", JSON.stringify(shown));
    const w0 = await page.evaluate(() => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("width")));
    await page.click('[data-fx="own"][data-k="arrow"][data-d="1"]');
    await page.waitForFunction(w0 => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("width")) > w0, w0, { timeout: 5000 }).catch(() => {});
    await page.click('[data-fx="done"]');
    await pause(600);
    check(await arrowOf() === Math.round((ar.arrow + 0.1) * 100) / 100, "arrows: longer, and Done keeps it", String(await arrowOf()));
    await page.keyboard.press("Control+z");
    check(await arrowOf() === ar.arrow, "arrows: undo puts it back", String(await arrowOf()));
  }
  // every setting a formula's drawing is keyed by is one the editor keeps: a run's `vec`, `word` opened and closed
  const lost = await page.evaluate(() => { const read = new Set();
    CORE.maths.mathsOwn(new Proxy({}, { get: (t, k) => { read.add(k); } }));
    return [...read].filter(k => !FX_SETTINGS.includes(k)); });
  check(!lost.length, "formula settings: the editor keeps all the drawing's key reads", lost.join(", "));
  await ctx.close();
}

async function tables() {
  const { ctx, page } = await fresh();
  await open(page, "revised_higher_2012_p1_q33");
  const tid = await page.evaluate(() => edObjects("q:stem").find(o => o.t === "table")?.id);
  const T = () => page.evaluate(id => { const t = edFind(edObjects("q:stem"), id); return JSON.parse(JSON.stringify({ cols: t.cols, rows: t.rows, cells: t.cells.map(c => ({ r: c.r, c: c.c, rs: c.rs, cs: c.cs })), g: tbGrids(t) })); }, tid);
  const sel = () => page.evaluate(() => ED.tbSel && [ED.tbSel.r0, ED.tbSel.c0, ED.tbSel.r1, ED.tbSel.c1].join(","));
  const box = async (s, f = 0.5) => { const b = await (await page.$(s)).boundingBox(); return { x: b.x + b.width * f, y: b.y + b.height * f }; };
  const sum = a => a.reduce((x, y) => x + y, 0);
  const t0 = await T();
  let p = await where(page, tid);
  await page.mouse.click(p.x, p.y);
  const shown = await page.evaluate(() => ({ lines: document.querySelectorAll(".ed-tbl").length, bars: document.querySelectorAll(".ed-tbbar").length }));
  check(await picked(page) === tid && shown.lines > 0 && shown.bars === t0.cols.length + t0.rows.length, "tables: a click picks the table, its lines and bars shown", JSON.stringify(shown));
  p = await box('.ed-tbl.h[data-e="2"][data-k="0"]');
  await page.mouse.click(p.x, p.y);
  check(t0.g.H[2][0] && !(await T()).g.H[2][0], "tables: a tap on a line takes it away");
  await page.keyboard.press("Control+z");
  check((await T()).g.H[2][0], "tables: undo draws it again");
  p = await box('.ed-tbl.v[data-e="1"][data-k="1"]');
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 30, p.y, { steps: 6 });
  const label = await page.evaluate(() => document.querySelector(".ed-tbmeasure")?.textContent);
  await page.mouse.up();
  let t1 = await T();
  check(t1.cols[0] > t0.cols[0] + 10 && Math.abs(sum(t1.cols) - sum(t0.cols)) < 0.05 && !!label && t1.g.V[1][1] === t0.g.V[1][1], "tables: a drag on a line resizes the columns either side", `${t0.cols} -> ${t1.cols}, ${label}`);
  await page.keyboard.press("Control+z");
  p = await box('.ed-tbbar.col[data-k="0"]');
  await page.mouse.click(p.x, p.y);
  check(await sel() === `0,0,${t0.rows.length - 1},0`, "tables: a column's bar picks the column", await sel());
  await pause(450);
  p = await box('.ed-tbbar.col[data-k="0"]', 0.15);
  await page.mouse.click(p.x, p.y);
  check(await page.isVisible('.ed-poplayer [data-tb="right"]'), "tables: a click anywhere on the picked column's bar opens its menu");
  await page.click('[data-tb="right"]');
  t1 = await T();
  check(t1.cols.length === t0.cols.length + 1 && await sel() === `0,1,${t0.rows.length - 1},1`, "tables: Insert a column right, the new column picked", `${t1.cols} ${await sel()}`);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  p = await where(page, tid, 0.25, 0.5);
  await page.mouse.click(p.x, p.y); await pause(450); await page.mouse.click(p.x, p.y);
  check((await sel())?.split(",")[1] === "0", "tables: a click again picks the cell under it", await sel());
  const q2 = await where(page, tid, 0.75, 0.5);
  await pause(450);
  await page.keyboard.down("Shift"); await page.mouse.click(q2.x, q2.y); await page.keyboard.up("Shift");
  check((await sel())?.split(",")[3] === "1", "tables: Shift-click picks the cells between", await sel());
  await page.click('.ed-props [data-tb="merge"]');
  t1 = await T();
  const merged = t1.cells.find(c => c.cs === 2);
  check(!!merged && t1.cells.length === t0.cells.length - 1 && !t1.g.V[1][merged.r], "tables: Merge makes them one cell (the line between gone)", JSON.stringify(merged));
  await page.click('.ed-props [data-tb="split"]');
  t1 = await T();
  check(!t1.cells.some(c => c.cs > 1 || c.rs > 1) && t1.g.V[1].every(Boolean), "tables: Split makes them single cells again, the line drawn");
  const before = await sel();
  await page.keyboard.press("Tab");
  const after = await sel();
  check(before !== after && after.split(",")[1] === "1", "tables: Tab goes to the next cell", `${before} -> ${after}`);
  const c = after.split(",").map(Number);
  const cellPt = await page.evaluate(([id, r, c]) => { for (const sf of ED.surfaces) { const G = tbGeom(sf, { fk: "q:stem", id }); if (G) { const b = sf.el.getBoundingClientRect(); return { x: b.left + (G.cx[c] + G.cx[c + 1]) / 2, y: b.top + (G.cy[r] + G.cy[r + 1]) / 2 }; } } return null; }, [tid, c[0], c[1]]);
  await pause(450);
  await page.mouse.click(cellPt.x, cellPt.y);
  await pause(200);
  const typing = await page.evaluate(() => ET?.ref?.id);
  check(!!typing, "tables: a click on the picked cell types in it", String(typing));
  if (typing) {
    await page.keyboard.type("Z");
    await pause(200);
    check((await page.evaluate(id => edFind(edObjects("q:stem"), id).paras.flatMap(p => p.runs).map(r => r.s || "").join(""), typing)).includes("Z"), "tables: typed in the cell");
    await page.keyboard.press("Tab");
    await pause(200);
    const next = await page.evaluate(() => ET?.cell && [ET.cell.at.r0, ET.cell.at.c0].join(","));
    check(!!next && next !== `${c[0]},${c[1]}`, "tables: Tab while typing types in the next cell", String(next));
    await page.keyboard.press("Shift+Tab");
    await pause(200);
    await page.keyboard.press("Escape");
    check(await picked(page) === tid && await sel() === after, "tables: Esc after typing goes back to the cell", `${await picked(page)} ${await sel()}`);
  }
  if (await sel()) await page.keyboard.press("Delete");
  const emptied = await page.evaluate(([id, s]) => { const t = edFind(edObjects("q:stem"), id), [r, c] = s.split(",").map(Number); return (t.cells.find(x => x.r === r && x.c === c)?.children || []).length; }, [tid, after]);
  check(emptied === 0, "tables: Delete empties the picked cell", String(emptied));
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  const first = await sel();
  await page.keyboard.press("Enter");
  check(first === "0,0,0,0" && !!(await page.evaluate(() => ET?.cell)), "tables: Enter picks the first cell, Enter again types in it", String(first));
  await page.keyboard.press("Escape");
  const rows0 = (await T()).rows.length;
  p = await box('.ed-tbbar.row[data-k="1"]');
  await page.mouse.click(p.x, p.y);
  await pause(450);
  p = await box('.ed-tbbar.row[data-k="1"]', 0.8);
  await page.mouse.click(p.x, p.y);
  await page.click('[data-tb="below"]');
  check((await T()).rows.length === rows0 + 1 && await sel() === `2,0,2,${t0.cols.length - 1}`, "tables: a row's menu inserts a row below, picked", await sel());
  // the plus strips at its side and below: a column, a row, at the end
  const n0 = await T();
  await page.click(".ed-tbadd.col");
  let t2 = await T();
  check(t2.cols.length === n0.cols.length + 1 && await sel() === `0,${n0.cols.length},${t2.rows.length - 1},${n0.cols.length}`, "tables: the plus at its side adds a column at the end, picked", `${t2.cols.length} ${await sel()}`);
  await page.keyboard.press("Control+z");
  await page.click(".ed-tbadd.row");
  t2 = await T();
  check(t2.rows.length === n0.rows.length + 1 && await sel() === `${n0.rows.length},0,${n0.rows.length},${t2.cols.length - 1}`, "tables: the plus below adds a row at the end, picked", `${t2.rows.length} ${await sel()}`);
  await page.keyboard.press("Control+z");
  // a column's bar dragged past the next one's middle: the column moved there, what its cells hold with it
  const heads = () => page.evaluate(id => edFind(edObjects("q:stem"), id).cells.filter(c => c.r === 0).sort((a, b) => a.c - b.c).map(c => (c.children || []).map(o => edSnippet(o)).join("|")), tid);
  const h0 = await heads();
  const b0 = await (await page.$('.ed-tbbar.col[data-k="0"]')).boundingBox(), b1 = await (await page.$('.ed-tbbar.col[data-k="1"]')).boundingBox();
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2); await page.mouse.down();
  await page.mouse.move(b1.x + b1.width * 0.9, b0.y + b0.height / 2, { steps: 8 });
  const moving = await page.isVisible(".ed-tbmove:not(.at)") && await page.isVisible(".ed-tbmove.at");
  await page.mouse.up();
  const h1 = await heads();
  check(moving && h0[0] && h1[0] === h0[1] && h1[1] === h0[0] && await sel() === `0,1,${n0.rows.length - 1},1`, "tables: a column's bar dragged moves the column (its copy with the pointer, a line where it goes)", `${h0} -> ${h1} ${await sel()}`);
  await page.keyboard.press("Control+z");
  const lines = await page.evaluate(() => {                 // (a column moved past a merged cell: the lines)
    const t = { cols: [10, 20, 30], rows: [5, 5], cells: [{ r: 0, c: 0 }, { r: 0, c: 1, cs: 2 }, { r: 1, c: 0 }, { r: 1, c: 1 }, { r: 1, c: 2 }] }, g = tbGrids(t);
    g.V[2][0] = false; tbSetGrids(t, g);
    const can = [tbMovable(t, "c", 0), tbMovable(t, "c", 1)];
    tbMove(t, "c", 0, 3);
    const n = tbGrids(t);
    return { can, cols: t.cols.join(), merged: t.cells.find(c => c.cs === 2).c, inside: n.V[1][0], edge: n.V[2][0], rest: n.V[1][1] && n.V[2][1] && n.V[0].every(Boolean) && n.V[3].every(Boolean) && n.H.every(l => l.every(Boolean)) };
  });
  check(lines.can[0] && !lines.can[1] && lines.cols === "20,30,10" && lines.merged === 0 && !lines.inside && lines.edge && lines.rest, "tables: a moved column takes its lines; a merged cell keeps its, the edges stay; one merged across can't move", JSON.stringify(lines));
  await page.click('[data-ed="add"][data-v="table"]');
  const below = await page.evaluate(() => { return edHolder("q:stem").h - 2; });
  p = await inFrame(page, "q:stem", 100, below);
  await page.mouse.click(p.x, p.y);
  await pause(200);
  const made = await page.evaluate(() => { const o = edSelObj(); return o && { t: o.t, cols: o.cols.length, rows: o.rows.length, all: Object.values(tbGrids(o)).every(G => G.every(l => l.every(Boolean))) }; });
  check(made?.t === "table" && made.cols === 3 && made.rows === 3 && made.all, "tables: Add › Table makes three by three, every line drawn", JSON.stringify(made));
  await ctx.close();
}

// rows dragged by their bars; in a "which row" table the letters stay (in its cells, or beside it) and the answer
// goes with its row
async function tableRows() {
  const { ctx, page } = await fresh();
  const pickTable = async () => {
    const p = await page.evaluate(() => { for (const sf of ED.surfaces) { const b = edBoxes(sf).find(x => x.o.t === "table" && x.parent == null); if (b) { const r = sf.el.getBoundingClientRect(); window.scrollBy(0, r.top + b.y - 250); const r2 = sf.el.getBoundingClientRect(); return { id: b.id, fk: b.fk, x: r2.left + b.x + b.w / 2, y: r2.top + b.y + b.h / 2 }; } } return null; });
    await page.mouse.click(p.x, p.y);
    await pause(200);
    return p;
  };
  const dragRow = async (k, onto) => {                      // (row k's bar taken by its middle, let go 90% down row onto's)
    const a = await (await page.$(`.ed-tbbar.row[data-k="${k}"]`)).boundingBox(), b = await (await page.$(`.ed-tbbar.row[data-k="${onto}"]`)).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, b.y + b.height * 0.9, { steps: 8 });
    const shown = await page.isVisible(".ed-tbmove:not(.at)") && await page.isVisible(".ed-tbmove.at.h");
    await page.mouse.up();
    await pause(200);
    return shown;
  };
  const state = (fk, id) => page.evaluate(([fk, id]) => {
    const list = edObjects(fk), t = edFind(list, id), y = tbOffsets(t.rows), mid = r => t.y + y[r] + t.rows[r] / 2;
    const words = r => t.cells.filter(c => c.r === r).flatMap(c => (c.children || []).filter(o => o.t !== "slot")).map(o => edSnippet(o)).join("|");
    const cellKeys = t.rows.map((_, r) => t.cells.filter(c => c.r === r).flatMap(c => (c.children || []).filter(o => o.t === "slot" && o.k === "key").map(o => o.key)).join(""));
    const beside = list.filter(o => o.t === "slot" && o.k === "key").map(o => { const r = t.rowkeys.indexOf(o.key); return Math.round((o.y + (o._h || 10) / 2 - mid(r)) * 10) / 10; });
    return { rows: t.rows.map((_, r) => words(r)), keys: t.rowkeys.join(""), cellKeys: cellKeys.join(","), beside: beside.join(","), answer: ED.q.answer };
  }, [fk, id]);
  // letters in the table's first column (answer A): A's row moved below C's
  await open(page, "modern_2015_p1_q3");
  let tb = await pickTable();
  let s0 = await state(tb.fk, tb.id);
  const shown = await dragRow(1, 3);
  let s1 = await state(tb.fk, tb.id);
  check(shown && s1.rows[3] === s0.rows[1] && s1.rows[1] === s0.rows[2] && s1.rows[2] === s0.rows[3] && s1.rows[4] === s0.rows[4], "table rows: a row's bar dragged moves the row (its copy with the pointer, a line where it goes)", `${JSON.stringify(s0.rows)} -> ${JSON.stringify(s1.rows)}`);
  check(s1.keys === s0.keys && s0.cellKeys === ",A,B,C,D,E" && s1.cellKeys === s0.cellKeys && s0.answer === "A" && s1.answer === "C", "table rows: a \"which row\" table's letters stay in their cells, the answer goes with its row", `${s0.cellKeys} -> ${s1.cellKeys}, ${s0.answer} -> ${s1.answer}`);
  await page.keyboard.press("Control+z");
  check((await state(tb.fk, tb.id)).answer === "A", "table rows: one undo puts the row and the answer back");
  // letters beside the table (answer E): E's row moved to the top, under the heading
  await open(page, "modern_2017_p1_q12");
  tb = await pickTable();
  s0 = await state(tb.fk, tb.id);
  await dragRow(5, 0);
  s1 = await state(tb.fk, tb.id);
  check(s1.rows[1] === s0.rows[5] && s1.keys === s0.keys && s1.beside === s0.beside && s0.answer === "E" && s1.answer === "A", "table rows: letters beside the table stay by their rows, the answer goes with its row", `${s0.beside} -> ${s1.beside}, ${s0.answer} -> ${s1.answer}`);
  await ctx.close();
}

async function options() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p1_q1");
  const mc = await page.evaluate(() => ({ space: !!document.querySelector('[data-ed="add"][data-v="space"]'), trim: !!document.querySelector('[data-ed="trimsp"]'), label: document.querySelector(".ed-block:has(.ed-answer)")?.firstElementChild?.textContent.trim() }));
  check(!mc.space && !mc.trim && mc.label === "Marking", "options: a multiple-choice question has no Answer space to add or Trim space, its marking named Marking alone (the maintainer, 2026-11-05)", JSON.stringify(mc));
  await page.click('.ed-answer [data-v="C"]');
  check(await page.evaluate(() => ED.q.answer) === "C", "options: the marking's C makes it the answer");
  await page.keyboard.press("Control+z");
  const ids = () => page.evaluate(() => ({ ans: ED.q.answer, k: Object.fromEntries(optGroups().map(g => [g.key, g.children.filter(c => c.t !== "slot").map(c => c.id).join()])) }));
  const was = await ids(), aid = await page.evaluate(() => optGroups().find(g => g.key === "A").id);
  check(was.ans === "A", "options: undo puts the answer back", was.ans);
  const pa = await where(page, aid, 0.6, 0.5);
  await page.mouse.click(pa.x, pa.y);
  check(await picked(page) === aid && await page.evaluate(() => document.querySelector('.ed-props [data-ed-check="answer"]')?.checked) === true, "options: a click picks option A, its panel says it is the answer");
  await page.click('.ed-props [data-ed="swap"][data-v="B"]');
  const now = await ids();
  check(now.k.A === was.k.B && now.k.B === was.k.A && now.ans === "B", "options: Swap with B swaps their contents, the answer goes with A's", JSON.stringify(now));
  await ctx.close();
}

async function details() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q6");
  const Q = () => page.evaluate(() => JSON.parse(JSON.stringify({ parts: ED.q.parts, meta: ED.q.meta, marks: ED.q.marks, ms: Object.fromEntries(Object.entries(ED.q.ms).map(([k, v]) => [k, v.marks])) })));
  const q0 = await Q();
  await openParts(page);
  const rows = await page.evaluate(() => ({ n: document.querySelectorAll(".ed-orow[data-k]").length, lead: document.querySelectorAll(".ed-orow.lead").length, labels: [...document.querySelectorAll(".ed-orow[data-k] .ed-olbl")].map(e => e.textContent).join(" ") }));
  check(rows.n === 6 && rows.lead === 1 && rows.labels === "(a) (a)(i) (a)(ii) (b) (c) (d)", "parts: a row a part in Parts, its whole name, (a) a lead-in", JSON.stringify(rows));
  // the details over the question: a line, opening with every part's in a table
  check((await page.textContent(".dt-topline")).includes("This question"), "details: a line at the panel's top says what the question has");
  const under = await page.evaluate(() => document.querySelector("#ed-canvas").getBoundingClientRect().top);
  await page.click(".dt-topline");
  check(await page.evaluate(top => document.querySelectorAll(".dt-win .ed-dt tbody tr[data-k]").length === 6
    && Math.abs(document.querySelector("#ed-canvas").getBoundingClientRect().top - top) < 1, under), "details: opened in a window, every part's in its table, the page under it still");
  await page.click('.ed-dt tr[data-k="a.i"] [data-dt-act="marks"][data-d="1"]');
  let q1 = await Q();
  check(q1.parts.find(p => p.label === "a.i").marks === 2 && q1.marks === q0.marks + 1 && q1.ms["a.i"] === "2", "details: a mark more in the table, the total and the marking row follow", `${q1.marks} ${q1.ms["a.i"]}`);
  await page.selectOption('.ed-dt tr[data-k="a.i"] select[data-dt="topic"]', "PW.standard_model");
  q1 = await Q();
  check(q1.parts.find(p => p.label === "a.i").meta.topic === "PW.standard_model" && q1.meta.topics.includes("PW.standard_model"), "details: the topic set, the question's topics follow");
  await page.click('.ed-dt tr[data-k="a.i"] [data-dt-act="demand"][data-v="non"]');
  q1 = await Q();
  check(q1.parts.find(p => p.label === "a.i").meta.routine === false && q1.meta.routine === false, "details: non-routine, so is the question");
  await page.keyboard.press("Control+z");
  check((await Q()).parts.find(p => p.label === "a.i").meta.routine !== false && !!(await page.$(".dt-win")), "details: Ctrl+Z undoes in the window, which stays open");
  await page.keyboard.press("Control+y");
  await page.keyboard.press("Escape");
  check(!(await page.$(".dt-win")) && !(await page.evaluate(() => DT.top)), "details: Esc closes the window");
  // a part picked in the sidebar: its details in the panel
  await openParts(page);
  await page.click('.ed-orow[data-k="a.i"] .ed-olbl');
  await pause(600);                                          // (the page scrolling to the part: a menu opened meanwhile closes)
  check((await page.textContent(".ea-side .ed-phead b")) === "Part (a)(i)", "details: a part picked in the sidebar, its details in the panel");
  {
    const ai = await page.evaluate(() => ED.q.pieces["a.i"].objects.find(o => o.t === "text").id), at = await where(page, ai);
    await page.mouse.click(at.x, at.y);
    const props = await page.evaluate(() => ({ picked: ED.sels.map(r => r.id).join(), marks: !!$('.ea-side [data-dt-act="marks"][data-k="a.i"]'), inPanel: !!$(".ea-side [data-ed-prop]"),
      fold: $(".ea-props details[data-ed-fold]")?.open, x: $('.ea-props [data-ed-prop="x"]')?.checkVisibility(), size: $('.ea-props [data-ed-prop="size"]')?.checkVisibility() }));
    check(props.picked === ai && props.marks && !props.inPanel && props.fold === false && !props.x && props.size,
          "details: a text picked: its part's details in the panel, its size in the bars' row, its place and spacing under Layout", JSON.stringify(props));
    await page.click(".ea-props details[data-ed-fold] > summary");
    const under = await page.evaluate(() => { const d = $(".ea-props details[data-ed-fold]"), s = d.querySelector("summary").getBoundingClientRect(), p = d.querySelector(":scope > .ed-props").getBoundingClientRect();
      return Math.abs(p.left - s.left) < 1 && p.top >= s.bottom && p.top - s.bottom < 12; });   // (under its button, not the bar's corner: the maintainer, 2026-11-06)
    await page.evaluate(() => edPanels());
    const kept = await page.evaluate(() => $(".ea-props details[data-ed-fold]").open && $('.ea-props [data-ed-prop="x"]').checkVisibility());
    await page.click(".ea-props details[data-ed-fold] > summary");
    check(under && kept, "details: Layout opens under its button, and stays open as the panel is drawn again");
    for (let k = 0; k < 3 && await page.evaluate(() => ED.sels.length || ED.part); k++) await page.keyboard.press("Escape");
    check((await page.textContent(".ea-side .ed-phead b")) === "Part (a)(i)", "details: nothing picked, the panel keeps the part last picked in");
  }
  {
    const slot = await page.evaluate(() => ED.q.pieces["a.i"].objects.find(o => o.t === "slot" && o.k === "marks").id);
    const marks = () => page.evaluate(() => ({ part: ED.q.parts.find(p => p.label === "a.i").marks, ms: ED.q.ms["a.i"].marks, undo: ED.undo.length }));
    const m0 = await marks();
    let at = await seen(page, slot);
    await page.mouse.click(at.x, at.y);
    check(await page.isVisible(".dt-markpop"), "details: a click on a part's printed marks opens − n + over them");
    await page.keyboard.press("ArrowUp"); await page.keyboard.press("ArrowUp");
    const m1 = await marks();
    await page.keyboard.press("Escape");
    const m2 = await marks();
    check(m1.part === m0.part + 2 && m1.ms === String(m0.part + 2) && m2.part === m0.part && m2.undo === m0.undo && !(await page.$(".dt-markpop")),
          "details: the arrow keys step them, the marking row's max mark following; Esc puts them back", JSON.stringify([m0, m1, m2]));
    at = await seen(page, slot);
    await page.mouse.click(at.x, at.y);
    await page.click('.dt-markpop [data-mk="1"]');
    await page.keyboard.press("Enter");
    const m3 = await marks();
    await page.keyboard.press("Control+z");
    const m4 = await marks();
    check(m3.part === m0.part + 1 && m3.undo === m0.undo + 1 && m4.part === m0.part && !(await page.$(".dt-markpop")), "details: + then Enter keeps a mark more, one undo step", JSON.stringify([m3, m4]));
    for (let k = 0; k < 3 && await page.evaluate(() => ED.sels.length || ED.part); k++) await page.keyboard.press("Escape");   // (the panel: (a)(i)'s details again)
  }
  await page.click('.ea-side [data-dt-act="rels"]');
  await page.fill(".dt-relpop [data-dt-find]", "hf");
  const shown = await page.evaluate(() => [...document.querySelectorAll(".dt-rel")].filter(e => !e.hidden).map(e => e.dataset.name));
  check(shown.length >= 2 && shown.every(s => s.toLowerCase().includes("hf")), "details: a search narrows the relationships", shown.join(" "));
  await page.check('.dt-relpop label:has(input[value="E=hf"])');   // (the site's tick box: its label, the input under its box)
  await page.click('.dt-relpop [data-dt-act="close"]');
  check((await Q()).parts.find(p => p.label === "a.i").meta.formulas.includes("E=hf"), "details: a relationship ticked");
  await openParts(page);
  await page.click('.ed-orow[data-k="b"] .ed-olbl');
  await pause(600);
  await page.click('.ea-side [data-dt-act="dep"][data-v="a.ii"]');
  await page.fill('.ea-side textarea[data-dt="given"]', "The mass of nucleus X is 3.9 x 10^-25 kg.");
  await page.locator('.ea-side textarea[data-dt="given"]').blur();
  const b = (await Q()).parts.find(p => p.label === "b");
  check(b.depends_on?.join() === "a.ii" && b.given?.some(r => r.sup && r.s === "−25") && b.given.some(r => r.s.includes("3.9 × 10")), "details: (b) uses (a)(ii); what is printed for it, its power raised", JSON.stringify(b.given));
  // a formula in it ("$…$"): typeset, drawn under the field as the paper prints it, and kept with the copy
  await page.fill('.ea-side textarea[data-dt="given"]', "Its energy is $E=\\dfrac{hc}{\\lambda}$ in J.");
  await page.locator('.ea-side textarea[data-dt="given"]').blur();
  await page.waitForFunction(() => document.querySelector(".ea-side .dt-givenp .maths svg"), null, { timeout: 30000 }).catch(() => {});
  const fx = await page.evaluate(() => ({ given: ED.q.parts.find(p => p.label === "b").given, drawn: !!document.querySelector(".ea-side .dt-givenp .maths svg"),
                                           kept: [...bkFormulaKeys(ED.q)].some(k => k.endsWith("|E=\\dfrac{hc}{\\lambda}") && CORE.maths.mathsEntry(k)?.svg) }));
  check(fx.given.some(r => r.tex === "E=\\dfrac{hc}{\\lambda}") && fx.drawn && fx.kept, "details: a formula in what is printed for it typeset, drawn and kept", JSON.stringify(fx));
  // the parts: (c) up a place by its tool in Parts, the rows saying what they were
  const cText = await page.evaluate(() => ED.q.pieces.c.objects.find(o => o.t === "text").id);
  await openParts(page);
  await page.click('.ed-orow[data-k="c"] .ed-oacts [data-op="up"]');
  q1 = await Q();
  const moved = await page.evaluate(id => ({ text: ED.q.pieces.b.objects.some(o => o.id === id), slots: ED.q.pieces.b.objects.filter(o => o.t === "slot").map(o => o.part), ms: (function slots(l) { return l.flatMap(o => o.t === "slot" ? [o] : [...slots(o.children || []), ...(o.cells || []).flatMap(c => slots(c.children || []))]); })(ED.q.ms.b.objects).filter(o => o.k !== "num").map(o => o.part),
    was: [...document.querySelectorAll(".ed-was")].map(e => e.textContent).join() }), cText);
  check(moved.text && moved.slots.every(p => p === "b") && moved.ms.every(p => p === "b") && q1.parts.find(p => p.label === "c").depends_on?.join() === "a.ii", "parts: (c) moved up by its tool is (b), and the old (b) (with what it uses) is (c)", JSON.stringify(moved));
  check(moved.was.includes("was (c)") && moved.was.includes("was (b)"), "parts: after the move each relabelled row says what it was", moved.was);
  await page.keyboard.press("Control+z");
  await pause(300);
  // (a)(i) deleted from its menu: (a)(ii) is (a)(i), and carries (a)'s label
  await openParts(page);
  await page.click('.ed-orow[data-k="a.i"]', { button: "right" });
  await page.click('.pop [data-op="remove"][data-k="a.i"]');
  const gone = await page.evaluate(() => ({ labels: ED.q.parts.map(p => p.label).join(), slots: ED.q.pieces["a.i"].objects.filter(o => o.t === "slot" && o.k === "label").map(o => o.part).sort().join() }));
  check(gone.labels === "a,a.i,b,c,d" && gone.slots === "a,a.i", "parts: (a)(i) deleted, (a)(ii) is (a)(i) and carries (a)'s label", JSON.stringify(gone));
  await page.keyboard.press("Control+z");
  await pause(300);
  // (b) in a level: under (a), it is (a)(iii), its text at the (a)(ii)'s indent
  await openParts(page);
  await page.focus('.ed-orow[data-k="b"]');                  // (a row's level by the keyboard: Alt+→; Tab moves on)
  await page.keyboard.press("Alt+ArrowRight");
  const ind = await page.evaluate(() => { const p = ED.q.pieces["a.iii"], t = p?.objects.find(o => o.t === "text"), t2 = ED.q.pieces["a.ii"].objects.find(o => o.t === "text");
    return { label: p?.objects.find(o => o.t === "slot" && o.k === "label")?.part, x: t && Math.round(t.x * 10) / 10, at: Math.round(t2.x * 10) / 10 }; });
  check(ind.label === "a.iii" && ind.x === ind.at, "parts: (b) in a level is (a)(iii), its text at its level's indent", JSON.stringify(ind));
  await page.keyboard.press("Control+z");
  await pause(300);
  // a sub-part under (b), a marked part: (b)(i) takes its marks, what it uses and its marking; (b) is a lead-in
  const bWas = (await Q()).parts.find(p => p.label === "b"), bRowMarks = (await Q()).ms.b;
  await openParts(page);
  await page.hover('.ed-orow[data-k="b"]');                   // (a row's tools: ↑ ↓ and ⋯, the rest in ⋯'s menu)
  check(await page.$$eval('.ed-orow[data-k="b"] .ed-oacts button', bs => bs.map(b => b.dataset.op || b.dataset.pt).join()) === "up,down,rowmenu", "parts: a row's tools are up, down and ⋯");
  await page.click('.ed-orow[data-k="b"] .ed-oacts [data-pt="rowmenu"]');
  check((await page.textContent('.pop [data-op="sub"]')).includes("(b)(ii)"), "parts: ⋯ names the sub-part it adds");
  await page.click('.pop [data-op="sub"]');
  await pause(200);
  const sub1 = await Q(), bi = sub1.parts.find(p => p.label === "b.i");
  check(await page.evaluate(() => ET?.ref?.fk) === "q:b.ii" && sub1.parts.find(p => p.label === "b").marks == null && bi?.marks === bWas.marks && bi.depends_on?.join() === "a.ii" && sub1.ms["b.i"] === bRowMarks && !("b" in sub1.ms),
        "parts: a sub-part under (b): (b)(i) takes its marks, what it uses and its marking; the new (b)(ii) typed in at once", JSON.stringify(bi));
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await pause(300);
  // the toolbar's Part: the places shown on the page; the one after (d) adds (e), typed in at once
  await page.click('[data-pt="addpart"]');
  check(await page.$$eval(".ed-pslots .ed-slot", n => n.length) > 3 && !(await page.$$eval(".ed-msblock", n => n.length)), "parts: Part shows the places on the page, the marking out of the way");
  await page.click('.ed-pslots .ed-slot[data-op="after"][data-k="d"]');
  await pause(200);
  check(await page.evaluate(() => ET?.ref?.fk) === "q:e" && !(await page.$(".ed-pslots")), "parts: the place after (d) adds (e), typed in at once, the places gone");
  const e0 = await page.evaluate(() => ({ marks: ED.q.parts.find(p => p.label === "e").marks,
    shown: fillSlots(ED.q, ED.q.pieces.e, 1).objects.find(o => o.t === "slot" && o.k === "marks")?._fill?.s }));
  check(e0.marks === 0 && e0.shown === "0", "parts: a new part's marks are 0, a 0 shown (the maintainer, 2026-11-05)", JSON.stringify(e0));
  await page.keyboard.type("Explain your answer.");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.click(".dt-topline");                          // (the details' window)
  const warns = await page.evaluate(() => [...document.querySelectorAll(".dt-win .dt-wl")].map(e => e.textContent));
  check(warns.includes("(e) has no marks") && warns.includes("(e)'s marking is empty"), "details: what (e) still needs is listed", warns.join("; "));
  await page.keyboard.press("Escape");
  await ctx.close();
}

async function saving() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p1_q1");
  // a change, not saved: kept as a draft over a reload
  await page.click('.ed-answer [data-v="C"]');
  check(await status(page) === "Unsaved" && await page.$eval("[data-ed-status]", e => e.dataset.kind) === "dirty", "saving: unsaved, said so (its red dot)", await status(page));
  await pause(800);
  await page.reload();
  await page.waitForSelector(".ed-sheet", { timeout: 30000 });
  await pause(200);
  check(await page.evaluate(() => ED.q.answer) === "C" && (await status(page)).includes("Unsaved") && (await page.textContent("#toasts")).includes("are back"), "saving: the draft is back after a reload", await status(page));
  // Save: your copy (the address names it); again: a second version
  await page.keyboard.press("Control+s");
  await page.waitForFunction(() => C.mine.length === 1 && location.pathname.includes("/edit/local-"));
  check(await status(page) === "Saved" && await page.$eval("[data-ed-status]", e => e.dataset.kind) === "saved" && (await page.textContent("[data-ed-title]")).startsWith("Your copy of"), "saving: Save makes your copy (Saved, its green dot), and the address names it", await status(page));
  await page.click('.ed-answer [data-v="D"]');
  await page.click('[data-ed="save"]');
  await pause(300);
  await page.click('[data-ed="versions"]');
  const vs = await page.evaluate(() => [...document.querySelectorAll(".ed-v b")].map(e => e.textContent));
  check(vs.length === 4 && vs[0] === "Now" && vs[3] === "The bank's question", "versions: now, two saves, the bank's question", vs.join(" | "));
  await page.click('[data-ed="vshow"][data-v="1"]');
  check(await page.evaluate(() => ED.showOrig && edShown().answer) === "C" && (await page.textContent(".ed-note")).includes("Saved"), "versions: an earlier one shown");
  await page.click('.ed-note [data-ed="vback"]');
  check(await page.evaluate(() => !ED.showOrig && ED.q.answer) === "C" && (await status(page)).includes("Unsaved"), "versions: gone back to it (to be saved)", await status(page));
  // Cancel discards; the question's page offers your copy
  await page.click('[data-ed="more"]');
  await page.click('.pop [data-ed="leave"]');
  await page.click('.app [role="dialog"] .btn.danger');
  await page.waitForFunction(() => /\/question\/local-/.test(location.pathname));   // (opened by a reload: back to the question's page, now your copy's)
  await page.waitForSelector(".sheet");
  check(!!(await page.$('[data-act="edit"][data-id^="local-"]')) && await page.evaluate(() => C.q[C.mine[0].id].answer) === "D", "saving: Cancel discards, the saved copy stays; the way back is to your copy's page");
  // the bank's question changed since: said over your copy and on its card
  await page.evaluate(() => { const r = BK.recs.get(C.mine[0].id); r.q.derived_from.hash = "an older version"; });
  await page.click('[data-act="edit"][data-id^="local-"]');
  await page.waitForSelector(".ed-sheet");
  check(!!(await page.$(".ed-note.ed-changed")), "the bank's changed: said over your copy");
  await page.evaluate(() => go("library"));
  await page.waitForSelector(".lb-card");
  check(!!(await page.$(".lb-card .lb-changed")), "the bank's changed: said on its card");
  // My questions: a backup
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-act="lb-backup"]')]);
  const file = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  check(file.kind === "bank" && file.questions.length === 1 && file.questions[0].derived_from?.id === "modern_2026_p1_q1", "My questions: a backup downloads your questions", dl.suggestedFilename());
  // a new written question: typed in at once; what it lacks is badged on its card
  await page.click('.ph-actions [data-act="new-question"]');
  await page.click('.app [role="dialog"] .dialog-actions button:nth-child(2)');
  await page.waitForFunction(() => ED.isNew && ET?.ref?.fk === "q:stem", null, { timeout: 30000 });
  check(await mine(page) === 2, "a new question: in My questions at once, typed in");
  await page.keyboard.type("A ball is thrown upwards.");
  await page.keyboard.press("Escape");
  await page.click('[data-ed="save"]');
  await pause(300);
  await page.click('[data-ed="back"]');                     // (the way back: saved, nothing to keep as a draft)
  await page.waitForSelector(".lb-card");
  check(await page.evaluate(() => document.querySelectorAll(".lb-card").length === 2 && document.querySelectorAll(".lb-card .lb-badge").length === 1 && [...document.querySelectorAll(".lb-card b")].some(b => b.textContent.includes("A ball is thrown"))),
        "My questions: two cards, the new one by its words, badged (no marks, no marking)");
  // Browse: yours only when their filter asks
  await page.evaluate(() => go("browse"));
  await page.waitForSelector(".card");
  const bank = await page.evaluate(() => document.querySelectorAll(".card").length);
  await page.click('.b-f[data-f="mine"] .chip[data-v="yes"]').catch(async () => { await page.click('[data-act="f-more"]'); await page.click('.b-mw .b-f[data-f="mine"] .chip[data-v="yes"]'); await page.click('[data-act="f-more-close"]'); });
  await page.waitForFunction(() => document.querySelector("#b-count")?.textContent.startsWith("2 "));
  check(bank > 2 && await page.evaluate(() => [...document.querySelectorAll(".card")].every(c => c.dataset.id.startsWith("local-"))), "Browse: your own questions when their filter is on");
  // the new one's own page: its marking scheme drawn (it has no paper: number 1, as its question)
  const made = await page.evaluate(() => C.mine.find(e => !e.from).id);
  await page.evaluate(id => go("question", id), made);
  await page.waitForSelector('.qbar [data-v="scheme"]');
  await page.click('.qbar [data-v="scheme"]');
  await page.waitForSelector("#desk .scheme", { timeout: 10000 }).catch(() => {});
  check(!!(await page.$("#desk .scheme")), "a new question's page: its marking scheme drawn");
  // from the builder, your copy takes the original's place; deleting it says the paper uses it
  await page.evaluate(() => { state.basket = C.entries.filter(e => e.in_spec !== "no").slice(0, 3).map(e => e.id); go("build"); });   // (the builder starts empty)
  await page.waitForSelector(".bd-page");
  const orig = await page.evaluate(() => state.basket[0]);
  await page.evaluate(id => loadEditor().then(() => editQuestion(id)), orig);
  await page.waitForSelector(".ed-sheet");
  await page.evaluate(() => { const t = edObjects("q:stem").find(o => o.t === "text"); ED.sels = [{ fk: "q:stem", id: t.id }]; edNudge(1, 0, 0.5); });
  await page.click('[data-ed="save"]');
  await page.waitForFunction(o => !state.basket.includes(o), orig);
  const lid = await page.evaluate(() => state.basket[0]);
  check(lid.startsWith("local-") && await page.evaluate(id => C.byId[id].from, lid) === orig, "the builder: your copy saved takes the original's place in the paper");
  await page.evaluate(() => go("library"));
  await page.waitForSelector(".lb-card");
  await page.click(`[data-act="lb-menu"][data-v="q:${lid}"]`);
  await page.click('.pop [data-act="lb-del"]');
  check((await page.textContent(".app [role=dialog]")).includes("paper"), "deleting a question your paper uses asks first");
  await page.click('.app [role="dialog"] .btn.danger');
  check(await page.evaluate(id => !state.basket.includes(id) && !C.byId[id], lid), "deleted, it is out of the paper too");
  await ctx.close();
}

// a copy of a question with a drawing, saved and opened again after a reload: as saved, its drawing the bank's own
async function copies() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2025_p1_q4");
  const img = await page.evaluate(() => { const walk = l => { for (const o of l) { if (o.t === "img") return o.id; const f = walk(o.children || []); if (f) return f; } return null; }; return walk(edObjects("q:stem")); });
  await page.evaluate(() => { ED.sels = [{ fk: "q:stem", id: "o2" }]; edNudge(1, 0, 0.5); });
  await page.click('[data-ed="save"]');
  await page.waitForFunction(() => location.pathname.includes("/edit/local-"));
  await pause(300);
  await page.reload();
  await page.waitForFunction(() => typeof ED !== "undefined" && ED.q && document.querySelector(".ed-sheet"), null, { timeout: 30000 });
  await pause(300);
  const st = await page.evaluate(id => ({ dirty: edDirty(), changed: edChanged({ fk: "q:stem", id }), moved: edChanged({ fk: "q:stem", id: "o2" }), status: document.querySelector(".ed-status").textContent }), img);
  check(!st.dirty && !st.changed && st.moved && st.status.includes("Saved"), "a copy reopened after a reload: as saved, its drawing the bank's (not changed), its move kept", JSON.stringify(st));
  await ctx.close();
}

// flows that broke: "x10^" raises its power; typing over a bold word keeps it bold;
// Delete on a marking row's cells keeps their slots; the Size field re-breaks a text; Ctrl+S
// keeps a field typed in; a click while typing picks at once; a toast's Undo takes back only its own
// step; New question left untouched is not kept
async function fixes() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q4");
  const runs = id => page.evaluate(id => edFind(edObjects("q:stem"), id).paras.flatMap(p => p.runs), id);
  await page.evaluate(() => { txBegin({ fk: "q:stem", id: "o2" }, null); const o = txObj(); ET.a = ET.f = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) }; txDraw(); });
  for (const k of " 4 x10^6 m") { await page.keyboard.type(k); await pause(150); }
  let r = await runs("o2");
  const sup = r.findIndex(x => x.sup && x.s === "6");
  check(sup > 0 && /4 × 10$/.test(r[sup - 1].s || ""), "fixes: x10^ writes × 10 and raises the power", JSON.stringify(r.slice(-4)));
  check(!await page.$('[data-tx="aids"]'), "fixes: the typing aids are always on, no switch for them");
  const four = await page.evaluate(() => { const o = txObj(); for (let p = 0; p < o.paras.length; p++) { const s = txAtoms(o.paras[p]).atoms.map(a => a.c ?? "\u0000").join(""), i = s.indexOf("four"); if (i >= 0) return { p, i }; } return null; });
  await page.evaluate(at => { ET.a = { p: at.p, i: at.i }; ET.f = { p: at.p, i: at.i + 4 }; txDraw(); }, four);
  await page.keyboard.type("six");
  r = await runs("o2");
  check(r.some(x => x.b && /six/.test(x.s || "")), "fixes: typing over a bold word keeps it bold", JSON.stringify(r.filter(x => x.b)));
  await page.keyboard.press("Escape");
  // a click on another thing while typing picks it at once
  await page.evaluate(() => txBegin({ fk: "q:stem", id: "o2" }, null));
  const fig = await page.evaluate(() => edBoxes(ED.surfaces[0]).find(b => b.parent == null && b.o.t !== "text" && b.o.t !== "slot")?.id);
  const fp = await where(page, fig);
  await page.mouse.click(fp.x, fp.y);
  check(await page.evaluate(() => !ET) && await picked(page) === fig, "fixes: a click while typing picks at once", await picked(page));
  // the Size field re-breaks the text's lines
  const breaks = () => page.evaluate(() => edFind(edObjects("q:stem"), "o2").paras.flatMap(p => p.runs).filter(x => x.lb).length);
  const lb0 = await breaks();
  await page.evaluate(() => { ED.sels = [{ fk: "q:stem", id: "o2" }]; edSetProp("size", "20"); });
  const lb1 = await breaks();
  check(lb1 > lb0, "fixes: a new size re-breaks the text's lines", `${lb0} -> ${lb1}`);
  await page.keyboard.press("Control+z");
  // a toast's Undo, after another change: not the other change
  await page.evaluate(() => { ED.sels = [{ fk: "q:stem", id: "o2" }]; edDelete(); ED.sels = [{ fk: "q:stem", id: "o1" }]; edNudge(1, 0, 5); });
  const x1 = await page.evaluate(() => edFind(edObjects("q:stem"), "o1").x);
  await page.click("#toasts .toast:has-text('deleted') .btn");
  check(await page.evaluate(x => edFind(edObjects("q:stem"), "o1").x === x && !edFind(edObjects("q:stem"), "o2"), x1), "fixes: a toast's Undo leaves a later change alone");
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
  // Delete on a marking row's cells keeps their slots
  const slots = await page.evaluate(() => {
    const fk = Object.keys(ED.q.ms).map(k => `ms:${k}`).find(k => edObjects(k).some(o => o.t === "table")), t = edObjects(fk).find(o => o.t === "table");
    const count = () => edObjects(fk).flatMap(function all(o) { return [o, ...(o.children || []), ...(o.cells || []).flatMap(c => (c.children || []).flatMap(all))]; }).filter(o => o.t === "slot").length;
    const n0 = count(); ED.tbSel = { fk, id: t.id, r0: 0, c0: 0, r1: t.rows.length - 1, c1: t.cols.length - 1 }; tbClear(); ED.tbSel = null;
    return { n0, n1: count() };
  });
  check(slots.n0 > 0 && slots.n1 === slots.n0, "fixes: Delete on a row's cells keeps its slots", JSON.stringify(slots));
  // Ctrl+S with a field typed in: the field kept (a text's size, in the bars' row)
  const sized = await page.evaluate(() => { const fk = `q:${Object.keys(ED.q.pieces)[0]}`, t = edObjects(fk).find(o => o.t === "text"); edSelect([{ fk, id: t.id }]); return { fk, id: t.id }; });
  await page.fill('.ea-props [data-ed-prop="size"]', "13");
  await page.keyboard.press("Control+s");
  await page.waitForFunction(() => location.pathname.includes("/edit/local-"), null, { timeout: 10000 }).catch(() => {});
  check(await page.evaluate(({ fk, id }) => BK.recs.get(ED.id)?.q.pieces[fk.slice(2)]?.objects.find(o => o.id === id)?.size, sized) === 13, "fixes: Ctrl+S keeps a field typed in");
  // New question left untouched: not kept
  await page.keyboard.press("Escape");                        // (the question's window closed)
  await page.evaluate(() => go("library"));
  await page.waitForSelector(".lb");
  const n = await mine(page);
  await page.click('.ph-actions [data-act="new-question"]');
  await page.click('.app [role="dialog"] .dialog-actions button:nth-child(2)');
  await page.waitForFunction(() => ED.isNew && document.querySelector(".ed-sheet"), null, { timeout: 30000 });
  await page.keyboard.press("Escape");
  await page.click('[data-ed="back"]');
  await page.waitForSelector(".lb");
  check(await mine(page) === n, "fixes: New question left untouched is not kept");
  await ctx.close();
}

// a table's rules at their own widths (Higher CS 2026 Q7 (a)'s highlighted boxes): an edit keeps them, a
// width written only where it differs from the stroke; a picked cell's walls, each drawn or not, set to a thickness
async function ruleWidths() {
  const { ctx, page } = await fresh();
  await page.evaluate(async () => { await loadCourse("higher-computing-science"); });
  await open(page, "modern_2026_p1_q7");
  const ref = { fk: "q:a", id: "o94" }, wide = () => page.evaluate(r => { const t = edFind(edObjects(r.fk), r.id); return [...t.rules.h, ...t.rules.v].filter(x => x.length > 3).map(x => x.join(":")).sort().join(" "); }, ref);
  const w0 = await wide();
  await page.evaluate(r => { ED.sels = [r]; edChange(q => tbInsert(edFind(edObjects(r.fk, q), r.id), "c", 0)); }, ref);
  const w1 = await page.evaluate(r => { const t = edFind(edObjects(r.fk), r.id); return [...t.rules.h, ...t.rules.v].filter(x => x.length > 3).length; }, ref);
  await page.keyboard.press("Control+z");
  check(w0.length > 0 && w1 === w0.split(" ").length && await wide() === w0, "rule widths: an edit keeps the thick rules, Undo puts the table back", `${w0} / ${w1}`);
  const thin = await page.evaluate(r => { const t = edFind(edObjects(r.fk), r.id); return [...t.rules.h, ...t.rules.v].every(x => x.length === 3 || Math.abs(x[3] - (t.stroke || 0.5)) > 0.25); }, ref);
  check(thin, "rule widths: a width is written only where it differs from the stroke");
  await page.evaluate(r => { ED.sels = [r]; ED.tbSel = { ...r, r0: 0, c0: 0, r1: 0, c1: 0 }; edPanels(); }, ref);
  check(!await page.$('.ea-props [data-tbwall]'), "rule widths: the walls not in the bars' row, only Walls ▾");   // (four stacked made the row tall)
  await page.click('.ea-props [data-tb="walls"]');
  await page.waitForSelector('.ed-wallspop [data-tbwallw="top"]');
  await page.fill('.ed-wallspop [data-tbwallw="top"]', "2.5");
  await page.press('.ed-wallspop [data-tbwallw="top"]', "Enter");
  await page.evaluate(() => document.activeElement?.blur());
  const top = await page.evaluate(r => edFind(edObjects(r.fk), r.id).rules.h.find(x => x[0] === 0 && x[1] === 0), ref);
  check(top && top[3] === 2.5, "rule widths: a picked cell's top wall set to 2.5 pt, in Walls ▾'s menu", JSON.stringify(top));
  await page.uncheck('.ed-wallspop [data-tbwall="left"]').catch(async () => { await page.click('.ed-wallspop label:has([data-tbwall="left"])'); });
  const left = await page.evaluate(r => edFind(edObjects(r.fk), r.id).rules.v.some(x => x[0] === 0 && x[1] <= 0 && x[2] > 0), ref);
  check(!left, "rule widths: a wall taken away");
  const kept = await page.evaluate(() => { const p = document.querySelector(".ed-wallspop"); return p && `${p.querySelector('[data-tbwallw="top"]').value} ${p.querySelector('[data-tbwall="left"]').checked} ${p.querySelector('[data-tbwallw="left"]').value}`; });
  check(kept === "2.5 false ", "rule widths: the menu open through the changes, showing them", kept);
  await page.keyboard.press("Escape");
  check(!await page.$(".ed-wallspop"), "rule widths: Esc closes the menu");
  await ctx.close();
}

// Two courses' questions of one id (a course's ids its own: modern_2026_p1_q2 in each; the maintainer's steps,
// 2026-11-05): N5 Mathematics' Q2 changed and not saved, Higher Geography chosen, its Q2's Edit opens Higher
// Geography's, and the draft left in the one does not come back in the other's, then or after a reload
async function sameIds() {
  const { ctx, page } = await fresh();
  const id = "modern_2026_p1_q2";
  await page.evaluate(async () => { await loadCourse("n5-mathematics"); state.course = { level: "n5", subject: "Mathematics" }; });
  await open(page, id);
  await page.evaluate(() => edChange(q => { q.marks = (q.marks || 0) + 1; }));
  await page.evaluate(() => pickCourse("higher", "Geography"));
  await page.waitForFunction(() => C.id === "higher-geography" && state.page === "browse", null, { timeout: 30000 });
  await page.waitForFunction(id => !!bkDraft(id, "n5-mathematics"), id, { timeout: 10000 });
  await page.evaluate(id => loadEditor().then(() => editQuestion(id)), id);
  await page.waitForFunction(() => state.page === "edit" && ED.q && document.querySelector(".ed-sheet"), null, { timeout: 30000 });
  const at = () => page.evaluate(() => ({ course: ED.course, q: ED.q.course, undo: ED.undo.length, draft: !!bkDraft(ED.id, "higher-geography") }));
  let got = await at();
  check(got.course === "higher-geography" && got.q === "higher-geography", "same ids: Edit in another course opens that course's question", JSON.stringify(got));
  check(got.undo === 0 && !got.draft, "same ids: the other course's draft does not come back in it", JSON.stringify(got));
  await page.reload();
  await page.waitForFunction(() => state.page === "edit" && typeof ED !== "undefined" && ED.q && document.querySelector(".ed-sheet"), null, { timeout: 30000 });
  got = await at();
  check(got.q === "higher-geography" && got.undo === 0, "same ids: nor after a reload", JSON.stringify(got));
  check(await page.evaluate(id => !!bkDraft(id, "n5-mathematics"), id), "same ids: N5 Mathematics' draft kept, for its own question");
  await ctx.close();
}

// A text with a formula taller than its line (old Higher Mathematics 2007 P2 Q11 (b)'s "(−1/2, b)"): its words stay
// where they are as typing in it begins (the maintainer, 2026-11-05: they moved down 2.9 px)
async function formulaLine() {
  const { ctx, page } = await fresh();
  await page.evaluate(async () => { await loadCourse("higher-mathematics"); });
  await open(page, "old_higher_2007_p2_q11");
  const ref = await page.evaluate(() => ({ fk: "q:b", id: ED.q.pieces.b.objects.find(o => o.t === "text" && o.paras.some(p => p.runs.some(r => "tex" in r))).id }));
  const words = sel => page.evaluate(([sel, ref]) => {
    const root = sel === "drawn" ? edSurfaceOf(ref).frames.find(f => f.fk === ref.fk).el.querySelector(`[data-id="${ref.id}"]`) : ET.ce, out = [];
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) { const m = n.data.match(/\S+/); if (!m) continue; const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); out.push(r.getBoundingClientRect().bottom); }
    return out; }, [sel, ref]);
  const before = await words("drawn");
  await page.evaluate(ref => { edSelect([ref]); txBegin(ref); }, ref); await pause(300);
  const after = await words("typing"), moved = before.map((y, i) => after[i] - y);
  check(before.length > 1 && after.length === before.length && moved.every(d => Math.abs(d) < 0.3), "formula line: typing begun in a text with a tall formula, no word moves", moved.map(d => d.toFixed(2)).join(" "));
  await ctx.close();
}

// A question's name (the maintainer, 2026-11-05): a click on the editor's title renames it, an edit like any (Unsaved,
// undone), kept with the copy saved and its name in My library; My library's Rename names it too, empty its name as made
async function rename() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q6");
  const title = () => page.textContent("[data-ed-title]");
  await page.click("[data-ed-title] .ea-tname");
  await page.fill(".ea-tinput", "Nuclear decay, my set");
  await page.press(".ea-tinput", "Enter");
  check(await title() === "Nuclear decay, my set" && await status(page) === "Unsaved", "rename: the title renamed, Unsaved", await title());
  await page.keyboard.press("Control+z");
  check((await title()).endsWith("· a copy") && !(await page.evaluate(() => ED.q.meta.summary)), "rename: Undo takes the name away", await title());
  await page.keyboard.press("Control+Shift+z");
  await page.click("[data-ed-title] .ea-tname");
  await page.press(".ea-tinput", "Escape");
  check(await title() === "Nuclear decay, my set", "rename: Esc keeps it as it was");
  await page.click('[data-ed="save"]');
  await page.waitForFunction(() => C.byId[ED.id]?.local, null, { timeout: 15000 });
  const id = await page.evaluate(() => ED.id);
  check(await page.evaluate(id => shortLabel(C.byId[id]) === "Nuclear decay, my set" && longLabel(C.byId[id]) === "Nuclear decay, my set", id), "rename: saved, the copy is called by its name");
  await page.evaluate(() => { LB.toMine = true; go("library"); });
  await page.waitForSelector(`.lb-card [data-lb-open="q:${id}"], [data-lb-open="q:${id}"]`, { timeout: 15000 }).catch(() => {});
  await page.click(`[data-lb-open="q:${id}"] [data-act="lb-menu"]`);
  await page.click('.pop [data-act="lb-qrename"]');
  await page.fill("#lb-qrename", "Decay again");
  await page.press("#lb-qrename", "Enter");
  await page.waitForFunction(id => shortLabel(C.byId[id]) === "Decay again", id, { timeout: 5000 }).catch(() => {});
  check(await page.evaluate(id => shortLabel(C.byId[id]) === "Decay again" && ED.q.meta.summary === "Decay again" && !edDirty(), id), "rename: My library's Rename names it, the editor's copy with it");
  await page.click(`[data-lb-open="q:${id}"] [data-act="lb-menu"]`);
  await page.click('.pop [data-act="lb-qrename"]');
  await page.fill("#lb-qrename", "");
  await page.press("#lb-qrename", "Enter");
  await page.waitForFunction(id => !bkName(C.q[id]), id, { timeout: 5000 }).catch(() => {});
  check(await page.evaluate(id => shortLabel(C.byId[id]).startsWith("Your ") && !bkName(C.q[id]), id), "rename: an empty name gives it its name as made", await page.evaluate(id => shortLabel(C.byId[id]), id));
  await ctx.close();
}

// An underlined word as typing begins in it: its underline where the page draws it, the font's (piece.js; the typing
// copy builds its own spans, edtext.js: the converter session's underline fix, a7eb6912c5)
// Skills it also tests (eddetails.js): those chosen as tags, Add or Change opening a menu of the course's, a tick there
// kept (the maintainer, 2026-11-06: AH Chemistry's ten as chips ran long)
async function skills() {
  const { ctx, page } = await fresh();
  await page.goto(`${base}ah-chemistry/edit/modern_2023_p2_q5`);
  await page.waitForSelector(".ed-sheet", { timeout: 30000 });
  await openParts(page);
  await page.click('.ed-orow[data-k="a"] .ed-olbl');
  await pause(600);
  const field = () => page.evaluate(() => { const f = document.querySelector(".ea-side .dt-skills");
    return f && { chips: f.querySelectorAll(".chip").length, tags: [...f.querySelectorAll(".tag")].map(e => e.textContent), btn: f.querySelector('[data-dt-act="skills"]')?.textContent.trim() }; });
  const mine = () => page.evaluate(() => ED.q.parts.find(p => p.label === "a").meta.skills || []);
  let f = await field();
  check(f && !f.chips && !f.tags.length && f.btn === "Add", "skills: none yet, no chips: Add", JSON.stringify(f));
  await page.click('.ea-side [data-dt-act="skills"]');
  const n = await page.locator(".dt-skillpop .dt-rel").count();
  check(n === 10, "skills: Add opens a menu of the course's ten", String(n));
  await page.locator(".dt-skillpop .dt-rel").nth(1).check();   // (the site's tick box: its label, the input under its box)
  const ticked = await mine();
  f = await field();
  check(ticked.length === 1 && f.tags.length === 1 && f.btn === "Change" && await page.isVisible(".dt-skillpop"), "skills: a tick in the menu adds it, a tag in the panel, the menu still open", JSON.stringify([ticked, f]));
  await page.click('.dt-skillpop [data-dt-act="close"]');
  await page.keyboard.press("Control+z");
  check(!(await mine()).length && !(await page.$(".dt-skillpop")) && (await field()).btn === "Add", "skills: Done closes it; Ctrl+Z takes the skill away");
  await ctx.close();
}
async function underline() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2015_p2_q6");
  const ref = await page.evaluate(() => {                   // (in its marking: a cell's text, the marking shown)
    const find = (list, fk) => { for (const o of list || []) { if (o.t === "text" && o.paras.some(p => p.runs.some(r => r.u && r.s?.trim()))) return { fk, id: o.id };
      const got = find(o.children, fk) || (o.cells || []).reduce((a, c) => a || find(c.children, fk), null); if (got) return got; } return null; };
    for (const [k, row] of Object.entries(ED.q.ms || {})) { const r = find(row.objects, `ms:${k}`); if (r && edSurfaceOf({ fk: r.fk })) return r; }
    return null; });
  const look = sel => page.evaluate(([sel, ref]) => {
    const root = sel === "drawn" ? edSurfaceOf(ref).frames.find(f => f.fk === ref.fk).el.querySelector(`[data-id="${ref.id}"]`) : ET.ce;
    const span = [...root.querySelectorAll("span")].find(e => getComputedStyle(e).textDecorationLine.includes("underline") && e.textContent.trim());
    const cs = span && getComputedStyle(span);
    return cs && `${cs.textUnderlinePosition} ${cs.textDecorationThickness}`; }, [sel, ref]);
  const drawn = await look("drawn");
  await page.evaluate(ref => { edSelect([ref]); txBegin(ref); }, ref); await pause(200);
  const typing = await look("typing");
  check(!!ref && drawn === typing && /from-font/.test(drawn || ""), "underline: typing begun, an underline drawn as the page draws it (the font's)", `${drawn} / ${typing}`);
  await ctx.close();
}

// what the browser keeps, when it cannot: a failed write is "Not saved", the changes still to
// save; no storage at all, kept for the visit and said so. Two tabs: a question saved in one is in the other,
// and a save keeps the versions the other kept. A backup holds every course's questions and their versions, and Import
// brings the versions back. Deleting several asks first, and its Undo stays until closed
async function storage() {
  const { ctx, page } = await fresh();
  const other = await ctx.newPage();
  await other.goto(`${base}higher-physics/library`);
  await other.waitForSelector(".lb");
  await open(page, "modern_2026_p1_q1");
  await page.click('.ed-answer [data-v="C"]');
  await page.evaluate(() => { BK.db.transaction = () => { throw new Error("blocked"); }; });
  await page.click('[data-ed="save"]');
  await page.waitForFunction(() => /Not saved/.test(document.querySelector("#toasts").textContent));
  check((await status(page)).includes("Unsaved") && await page.evaluate(() => !ED.saving && location.pathname.endsWith("/edit/modern_2026_p1_q1")),
        "storage: a failed write is not saved, the changes still to save, the address the bank question's", await status(page));
  await page.evaluate(() => { delete BK.db.transaction; });
  await page.click('[data-ed="save"]');
  await page.waitForFunction(() => (document.querySelector(".ed-status")?.textContent || "").includes("Saved"));
  check(await page.evaluate(() => location.pathname.endsWith(`/edit/${ED.id}`) && ED.id.startsWith("local-")), "storage: Save works again once the browser keeps it, the address then your copy's");
  await other.waitForFunction(() => C.mine.length === 1, null, { timeout: 10000 }).then(() => check(true, "storage: a question saved in one tab is in the other"),
                                                                                    () => check(false, "storage: a question saved in one tab is in the other"));
  const id = await page.evaluate(() => ED.id);
  await other.evaluate(async id => { const r = BK.recs.get(id); r.versions.unshift({ at: new Date(Date.now() + 1000).toISOString(), snap: JSON.stringify({ ...JSON.parse(r.versions[0].snap), answer: "A" }) }); await bkWrite("questions", s => s.put(r), { key: id }); }, id);
  await page.waitForFunction(id => BK.recs.get(id).versions.length === 2, id);
  await page.click('.ed-answer [data-v="D"]');
  await page.click('[data-ed="save"]');
  await page.waitForFunction(id => BK.recs.get(id).versions.length === 3, id).then(() => check(true, "storage: a save keeps the versions another tab kept"), () => check(false, "storage: a save keeps the versions another tab kept"));
  const back = await page.evaluate(id => { const b = bkBackup(); return { n: b.questions.length, v: b.versions[id]?.length }; }, id);
  check(back.n === 1 && back.v === 3, "storage: a backup holds your questions with their versions", JSON.stringify(back));
  const restored = await page.evaluate(async id => {
    const file = new File([JSON.stringify(bkBackup())], "backup.json");
    bkDelete([id]);
    let asked = 0; const f = navigator.storage?.persist?.bind(navigator.storage);   // (restoring asks the browser to keep the storage, as a Save does)
    if (navigator.storage) navigator.storage.persist = () => { asked++; return f ? f() : Promise.resolve(false); };
    await bkImport([file]);
    return { versions: C.mine.map(e => BK.recs.get(e.id).versions.length), asked };
  }, id);
  check(restored.versions.length === 1 && restored.versions[0] === 3 && restored.asked === 1, "storage: Import brings a backup's versions back, and asks the browser to keep the storage", JSON.stringify(restored));
  const papersBack = await page.evaluate(async () => {         // (its saved papers too, under its questions' new ids)
    const mine = C.mine[0].id, snap = { ...bdBlank(), title: "With mine", basket: [mine], breaks: [mine], msbreaks: [mine] };
    bdPaperList().push({ id: "paper-t", title: snap.title, at: Date.now(), snap });
    await bdKeepNow();
    const file = new File([JSON.stringify(bkBackup())], "backup.json"), held = JSON.parse(await file.text()).papers.length;
    bkDelete([mine]); bdPaperList().length = 0; await bdKeepNow();
    await lbImported([file]);
    const now = C.mine[0]?.id, p = bdPaperList().find(x => x.title === "With mine");
    await lbImported([file]);
    const again = bdPaperList().filter(x => x.title === "With mine").length;
    bdPaperList().length = 0; await bdKeepNow();               // (gone again: the checks after it count questions alone)
    return { held, renamed: !!now && now !== mine && [p?.snap.basket, p?.snap.breaks, p?.snap.msbreaks].every(l => l?.join() === now), again };
  });
  check(papersBack.held === 1 && papersBack.renamed && papersBack.again === 1, "storage: a backup holds the saved papers, restored with every field under its questions' new ids, once", JSON.stringify(papersBack));
  await open(page, await page.evaluate(() => C.mine[0].id));
  const db = await page.evaluate(() => { window._db = BK.db; BK.db = null; return true; });
  await page.click('.ed-answer [data-v="B"]');
  await page.click('[data-ed="save"]');
  await page.waitForFunction(() => /this visit only/.test(document.querySelector("#toasts").textContent));
  check(db && !(await status(page)).includes("Unsaved"), "storage: with none, a save lasts the visit and says so", await status(page));
  await page.evaluate(() => { BK.db = window._db; });
  await page.evaluate(async () => { await bkDuplicate(C.mine[0].id); go("library"); });
  await page.waitForSelector(".lb-card");
  await page.click('[data-act="lb-select"][data-v="q"]');
  await page.click('[data-act="lb-all"][data-v="q"]');
  await page.click('[data-act="lb-bdel"]');
  check((await page.textContent(".app [role=dialog] .dialog-title")) === "Delete 2 questions?", "deleting several asks first");
  await page.click('.app [role="dialog"] .btn.danger');
  await pause(4000);
  check(!!(await page.$("#toasts .toast .toast-x")) && await mine(page) === 0, "deleted, its Undo stays until closed");
  await page.click("#toasts .toast .btn");
  check(await mine(page) === 2, "Undo brings them back");
  await ctx.close();
}

// a marking row printed with room to spare (Higher Physics 2020 P2 Q2 (b)(ii): 42.6 pt under its text): lines typed
// keep it at its height until they fill it, then it grows with the cells' bottom margin only under them (the maintainer:
// the least height is fine, but not added to the end of what it holds)
async function markingRoom() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2020_p2_q2");
  const fk = "ms:b.ii";
  const st = () => page.evaluate(fk => { const t = edObjects(fk).find(o => o.t === "table"), sty = edStyle(fk);
    let foot = -Infinity; for (const c of t.cells) for (const m of c.children || []) foot = Math.max(foot, (m.y || 0) + (m.t === "text" ? textBox(m, sty) : m.h || 0));
    return { row: t.rows[0], under: t.rows[0] - foot }; }, fk);
  const s0 = await st();
  await page.evaluate(fk => txBegin({ fk, id: "o63" }, null), fk);
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter"); await page.keyboard.type("x");
  await pause(200);
  const s1 = await st();
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Enter"); await page.keyboard.type("x"); }
  await pause(200);
  const s2 = await st();
  check(s0.under > 40 && Math.abs(s1.row - s0.row) < 0.01 && s2.row > s0.row + 50 && Math.abs(s2.under - 4.3) < 0.05,
        "marking: a row printed with room keeps its height while lines fit in it, then grows with only the cells' margin under them", JSON.stringify([s0, s1, s2]));
  await ctx.close();
}

// ---------- MathJax's extensions loaded each after those it needs, however its files arrive (\cancel
// ran before the enclose it is built on) ----------
async function mathjaxOrder() {
  const { ctx, page } = await fresh();
  await page.route("**/extensions/enclose.js*", async r => { await pause(400); await r.continue(); });   // (enclose last in)
  const t = await page.evaluate(() => loadEditor().then(() => edTypeset("\\cancel{x}", 12)).then(r => ({ ok: r.ok, error: r.error }), e => ({ ok: false, error: String(e) })));
  check(t.ok, "mathjax: \\cancel typesets with enclose.js arriving last", JSON.stringify(t));
  await ctx.close();
}

// ---------- a change draws again only the sheets it touched ----------
// ---------- the hidden settings while typing: a paragraph printed unkerned set so, a scaled run drawn
// scaled, a sign and its variant one character; a character's size, colour and scale and a paragraph's indent set ----------
async function hidden() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2016_p1_q8");                    // (its stem's "−︀": a minus with its variant)
  const r = await page.evaluate(() => {
    const t = edFind(edObjects("q:stem", ED.q), "o2");
    t.paras[0].kern = 0;
    const run = t.paras[0].runs.find(x => "s" in x && x.s.length > 3);
    run.sx = run.sy = 0.9;
    txBegin({ fk: "q:stem", id: "o2" }, null);
    const kern = getComputedStyle(ET.ce.querySelector(".ed-cel")).fontKerning, scaled = [...ET.ce.querySelectorAll("span[data-a]")].some(s => /scale\(0\.9/.test(s.style.transform));
    const at = txObj().paras.map(p => txAtoms(p).atoms.findIndex(a => a.c === "−︀")), p = at.findIndex(i => i >= 0);
    ET.a = ET.f = { p, i: at[p] + 1 }; txDraw(); txBackspace();
    const left = txObj().paras.map(p => p.runs.map(x => x.s ?? "").join("")).join("");
    ET.a = { p: 0, i: 0 }; ET.f = { p: 0, i: 3 }; txDraw();
    txSetChar("size", "14"); txSetChar("color", "#ff0000"); txSetChar("scale", "80"); txSetChar("hang", "12");
    const p0 = txObj().paras[0], r0 = p0.runs[0];
    return { kern, scaled, variant: p >= 0, gone: !left.includes("︀"), size: r0.size, color: r0.color, sx: r0.sx, sy: r0.sy, hang: p0.hang };
  });
  check(r.kern === "none" && r.scaled, "hidden settings: a paragraph printed unkerned and a scaled run, typed in as the page draws them", JSON.stringify(r));
  check(r.variant && r.gone, "hidden settings: a sign and its variant are one character to Backspace", JSON.stringify(r));
  check(r.size === 14 && r.color === "#ff0000" && r.sx === 0.8 && r.sy === 0.8 && r.hang === 12, "hidden settings: a character's size, colour and scale, and a paragraph's indent, set", JSON.stringify(r));
  await page.click('[data-tx="char"]');
  await page.waitForFunction(() => document.querySelector(".ed-charpop input[data-txset=size]"));
  await page.fill(".ed-charpop input[data-txset=size]", "16");
  await page.press(".ed-charpop input[data-txset=size]", "Enter");
  check(await page.evaluate(() => txObj().paras[0].runs[0].size === 16), "hidden settings: Size and colour's fields set them");
  await ctx.close();
}

// ---------- ↑ and ↓ while typing: the line above or below at the same place, wrapped or not, across paragraphs; the
// text's start on its first line, its end on its last (the maintainer's bug list, 2026-10-27: Firefox went to the start)
async function arrows() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q7");                    // (its stem's first text: two paragraphs, each wrapped)
  const at = (p, i) => page.evaluate(([p, i]) => { if (!ET) txBegin({ fk: "q:stem", id: "o2" }, null); ET.a = ET.f = { p, i }; txDraw(); }, [p, i]);
  const where = () => page.evaluate(() => { txSyncSel(); const G = txGeom(), L = txLineOf(G, ET.f); return { p: ET.f.p, i: ET.f.i, line: G.lines.indexOf(L), x: txX(L, ET.f.i, G.st) }; });
  const key = async k => { await page.keyboard.press(k); await pause(80); return where(); };
  await at(0, 0);
  const lines = await page.evaluate(() => txGeom().lines.map(l => [l.p, l.s, l.e]));
  const [, s1, e1] = lines[1];
  await at(0, Math.round((s1 + e1) / 2));
  const from = await where(), up = await key("ArrowUp"), top = await key("ArrowUp"), down = await key("ArrowDown");
  await at(lines.at(-1)[0], lines.at(-1)[2] - 2);
  const end = await key("ArrowDown");
  check(up.line === from.line - 1 && Math.abs(up.x - from.x) < 6, "arrows: ↑ from a wrapped line goes to the same place on the line above", JSON.stringify({ from, up }));
  check(top.p === 0 && top.i === 0 && down.line === 1 && Math.abs(down.x - from.x) < 6, "arrows: ↑ on the first line goes to the start, and ↓ comes back to the same place", JSON.stringify({ top, down }));
  check(end.line === lines.length - 1 && end.i === lines.at(-1)[2], "arrows: ↓ on the last line goes to the end", JSON.stringify(end));
  await ctx.close();
}

// ---------- a part's bar on the page has its sidebar row's tools on hover, ↑ ↓ ⋯ (the maintainer's bug list,
// 2026-10-27) ----------
async function barTools() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q7");
  const sel = '.ed-block[data-key="b"] > .ed-plabel', bar = await page.$(sel);
  await bar.scrollIntoViewIfNeeded();
  const r = await bar.boundingBox();
  await page.mouse.move(r.x + 5, r.y + r.height / 2);
  await page.mouse.move(r.x + 60, r.y + r.height / 2, { steps: 4 });
  await page.waitForFunction(sel => document.querySelectorAll(`${sel} .ed-oacts button`).length === 5, sel);   // (up, down, a part after, a sub-part, ⋯)
  const was = await page.evaluate(() => ED.q.parts.map(p => p.label).join(" "));
  await page.click(`${sel} .ed-oacts [data-op="up"]`);
  await page.waitForFunction(was => ED.q.parts.map(p => p.label).join(" ") !== was, was);
  check(await page.evaluate(() => ED.q.parts.filter(p => !p.label.includes(".")).length === 3 && ED.q.parts.some(p => p.label === "b.iv")),
        "a part's bar on the page has its row's tools on hover: ↑ moves it", await page.evaluate(() => ED.q.parts.map(p => p.label).join(" ")));
  await ctx.close();
}

async function redraw() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q7");
  const r = await page.evaluate(() => {
    const els = () => ED.surfaces.map(sf => sf.el);
    const k = ED.surfaces.findIndex(sf => sf.frames.some(f => f.fk.startsWith("q:") && ED.q.pieces[f.fk.slice(2)].objects.some(o => o.t === "text")));
    const fk = ED.surfaces[k].frames.find(f => f.fk.startsWith("q:")).fk, o = ED.q.pieces[fk.slice(2)].objects.find(x => x.t === "text");
    const at = () => ED.surfaces[k].frames.find(f => f.fk === fk).el.querySelector(`[data-id="${o.id}"]`).style.left;
    const kept = (a, b) => a.filter((el, i) => i !== k && el === b[i]).length;
    const e0 = els(), x0 = at();
    ED.sels = [{ fk, id: o.id }];
    edNudge(1, 0, 5);
    const e1 = els(), x1 = at();
    edUndo();
    const e2 = els(), x2 = at();
    const p = { sf: ED.surfaces[k] };                       // (a drag the browser took for a scroll: nothing moved, the thing back)
    edDragStart(p); edDragMove(p, { shiftKey: false, altKey: false }, 40 * p.sf.s, 0);
    const x3 = at();
    edRefresh();
    const x4 = at();
    const part = ED.q.parts.find(x => x.marks && ED.q.pieces[x.label]), m = part.marks;
    edChange(q => { q.parts.find(x => x.label === part.label).marks = m + 1; });
    const named = $(`.ed-block[data-key="${part.label}"] .ed-plabel`)?.textContent || "";
    return { n: e0.length, kept1: kept(e1, e0), new1: e1[k] !== e0[k], kept2: kept(e2, e1), new2: e2[k] !== e1[k], x0, x1, x2, x3, x4, named, m };
  });
  check(r.n > 10 && r.kept1 === r.n - 1 && r.new1 && r.x1 !== r.x0, "redraw: a nudge draws again only its own sheet", JSON.stringify(r));
  check(r.kept2 === r.n - 1 && r.new2 && r.x2 === r.x0, "redraw: its undo too, the thing back", JSON.stringify(r));
  check(r.x3 !== r.x0 && r.x4 === r.x0, "redraw: a drag given up puts the thing back", JSON.stringify(r));
  check(r.named.includes(`${r.m + 1} marks`), "redraw: a part's new marks are drawn", r.named);
  await ctx.close();
}

// a question's text optional where it has parts, and a question of no parts (the maintainer, 2026-10-29)
async function questionText() {
  const { ctx, page } = await fresh();
  await page.evaluate(() => go("library"));
  await page.waitForSelector('.ph-actions [data-act="new-question"]');
  await page.click('.ph-actions [data-act="new-question"]');
  await page.click('.app [role="dialog"] .dialog-actions button:nth-child(2)');
  await page.waitForFunction(() => ED.isNew && ET?.ref?.fk === "q:stem", null, { timeout: 30000 });
  await page.keyboard.press("Escape");
  await page.evaluate(() => ptDo("parts"));
  await page.waitForFunction(() => ET?.ref?.fk === "q:a");
  await page.keyboard.press("Escape");
  await page.waitForSelector('.ed-addstem[data-pt="stem"]');
  const folded = await page.evaluate(() => ({ stem: !!ED.q.pieces.stem, num: ED.q.pieces.a.objects.some(o => o.t === "slot" && o.k === "num") }));
  check(!folded.stem && folded.num, "question text: left empty, folded away, its number on (a)'s line", JSON.stringify(folded));
  await page.click('.ed-addstem[data-pt="stem"]');
  await page.waitForFunction(() => ET?.ref?.fk === "q:stem");
  await page.keyboard.type("A ball is thrown upwards.");
  await page.keyboard.press("Escape");
  check(await page.evaluate(() => !!ED.q.pieces.stem && !$('.ed-addstem[data-pt="stem"]') && ED.q.pieces.stem.objects.some(o => o.t === "slot" && o.k === "num")), "question text: added again, its number with it");
  await page.evaluate(() => { ptDo("remove", "b"); ptDo("remove", "a"); });
  const whole = await page.evaluate(() => ({ parts: ED.q.parts.length, row: !!ED.q.ms.q, marksSlot: ED.q.pieces.stem.objects.some(o => o.t === "slot" && o.k === "marks"), warn: dtWarnings().map(w => w.text) }));
  check(whole.parts === 0 && whole.row && whole.marksSlot && whole.warn.includes("The question has no marks"), "no parts: its last part deleted, the question is its text, with its own marks and marking", JSON.stringify(whole));
  await page.evaluate(() => ptPick("q"));
  for (let i = 0; i < 2; i++) await page.click('.dt-win [data-dt-act="marks"][data-k="q"][data-d="1"]');
  check(await page.evaluate(() => ED.q.marks === 2 && ED.q.ms.q.marks === "2"), "no parts: its own marks set in its details");
  await page.keyboard.press("Escape");
  await page.evaluate(() => ptDo("end"));
  await page.keyboard.type("Calculate its speed.");
  await page.keyboard.press("Escape");
  const parted = await page.evaluate(() => ({ parts: ED.q.parts.map(p => `${p.label}:${p.marks}`).join(), q: !!ED.q.ms.q, a: !!ED.q.ms.a, stemMarks: ED.q.pieces.stem.objects.some(o => o.t === "slot" && o.k === "marks") }));
  check(parted.parts === "a:2" && !parted.q && parted.a && !parted.stemMarks, "no parts: a part added takes the question's marks and marking", JSON.stringify(parted));
  await page.evaluate(() => ptDo("whole", "a"));
  const merged = await page.evaluate(() => { const ts = ED.q.pieces.stem.objects.filter(o => o.t === "text"); return { parts: ED.q.parts.length, marks: ED.q.marks, x: ts.map(o => o.x) }; });
  check(merged.parts === 0 && merged.marks === 2 && merged.x.length === 2 && Math.abs(merged.x[0] - merged.x[1]) < 0.5, "no parts: its one part made the question itself, its text under the question's, at its indent", JSON.stringify(merged));
  await page.click('[data-ed="save"]');
  await page.waitForFunction(() => C.byId[ED.id]?.local && C.byId[ED.id].marks === 2);
  check(await page.evaluate(() => C.byId[ED.id].parts.length === 0), "no parts: saved as a question of no parts");
  await ctx.close();
}

// The maintainer's list: a new question has no parts till Add parts; a lead-in's text; a default text in marking rows and cells
async function newParts() {
  const { ctx, page } = await fresh();
  await page.evaluate(() => loadEditor().then(() => edStartNew("written")));
  await page.waitForFunction(() => ED.isNew && ET?.ref?.fk === "q:stem", null, { timeout: 30000 });
  check(await page.evaluate(() => !ED.q.parts.length && !!ED.q.ms.q && ED.q.pieces.stem.objects.some(o => o.k === "marks") && !!$('.ed-addstem[data-op="parts"]')),
        "a new question has no parts, its marking its own, and Add parts under it");
  const row = await page.evaluate(() => ({ head: !!ED.q.ms_head, text: (JSON.stringify(ED.q.ms.q).match(/"t":"text"/g) || []).length, num: JSON.stringify(ED.q.ms.q).includes('"k":"num"'), marks: JSON.stringify(ED.q.ms.q).includes('"k":"marks"') }));
  check(row.head && row.num && row.marks && row.text === 2, "its marking has the scheme's header, the number, the marks, and a text for the answer and the guidance", JSON.stringify(row));
  await page.keyboard.type("A ball is thrown upwards.");
  await page.keyboard.press("Escape");
  await page.click('.ed-addstem[data-op="parts"]');
  await page.waitForFunction(() => ED.q.parts.length === 2);
  await page.keyboard.press("Escape");
  const two = await page.evaluate(() => ({ parts: ED.q.parts.map(p => p.label).join(), rows: Object.keys(ED.q.ms).join(), text: JSON.stringify(ED.q.ms.b).includes('"t":"text"'), add: !!$('.ed-addstem[data-op="parts"]') }));
  check(two.parts === "a,b" && two.rows === "a,b" && two.text && !two.add, "Add parts makes (a) and (b), each marking row with a text to type in", JSON.stringify(two));
  const shown = await page.evaluate(() => { edChange(q => { q.parts[0].marks = 2; }); const f = o => JSON.stringify(ED.q.ms[o]); return { a: ["num", "label", "marks"].every(k => f("a").includes(`"k":"${k}"`)), b: ["label", "marks"].every(k => f("b").includes(`"k":"${k}"`)), text: $$(".ed-msblock").map(b => b.textContent).join(" ") }; });
  check(shown.a && shown.b, "a part's row prints its number, label and marks as the course's do", JSON.stringify(shown).slice(0, 200));
  await page.evaluate(() => ptDo("sub", "a"));
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector('[data-pt="leadtext"][data-k="a"]'));
  const labelsBefore = await page.evaluate(() => ED.q.pieces["a.i"].objects.filter(o => o.k === "label").map(o => o.part).join());
  await page.click('[data-pt="leadtext"][data-k="a"]');
  await page.waitForFunction(() => ET?.ref?.fk === "q:a");
  await page.keyboard.type("Its height is measured.");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !ET);
  const lead = await page.evaluate(() => ({ a: ED.q.pieces.a?.objects.filter(o => o.k === "label").map(o => o.part).join(), i: ED.q.pieces["a.i"].objects.filter(o => o.k === "label").map(o => o.part).join(), marks: ED.q.pieces.a?.objects.some(o => o.k === "marks") }));
  check(labelsBefore === "a,a.i" && lead.a === "a" && lead.i === "a.i" && !lead.marks, "a lead-in takes a text of its own, its label moved to it", JSON.stringify({ labelsBefore, lead }));
  await page.evaluate(() => { const o = ED.q.pieces.a.objects.find(x => x.t === "text"); txBegin({ fk: "q:a", id: o.id }, null, "all"); });
  await page.keyboard.press("Delete");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !ET);
  await page.mouse.click(5, 300);
  await page.waitForFunction(() => !ED.q.pieces.a);
  check(await page.evaluate(() => ED.q.pieces["a.i"].objects.filter(o => o.k === "label").map(o => o.part).join() === "a,a.i"), "left empty it folds away, the label back on the part under it");
  const barHeights = await page.evaluate(() => { const bar = $('.ed-block[data-key="b"] > .ed-plabel'), acts = bar.querySelector(".ed-oacts") || bar.appendChild(html('<span class="ed-oacts"><button class="iconbtn"></button></span>').firstChild), was = bar.offsetHeight;
    acts.style.display = "flex"; const on = bar.offsetHeight; acts.style.display = ""; return [was, on]; });   // (its tools shown, as on hover)
  check(barHeights[0] === barHeights[1], "pointing at a part's letter moves nothing", JSON.stringify(barHeights));
  // a table's cells, a marking piece's places, a row back to its height
  const table = await page.evaluate(() => { const fk = "q:stem", at = { fk, x: 24, y: 40, room: 300, line: 40, move: [], below: 8, next: 0, last: 30, bottom: 30 }; tbNew(at);
    const t = ED.q.pieces.stem.objects.find(o => o.t === "table"); return { cells: t.cells.length, each: t.cells.every(c => c.children.length === 1 && c.children[0].t === "text"), ids: new Set(t.cells.map(c => c.children[0].id)).size + 1 === t.cells.length + 1 }; });
  check(table.cells === 9 && table.each && table.ids, "a new table has a text in each cell", JSON.stringify(table));
  const added = await page.evaluate(() => { const t = ED.q.pieces.stem.objects.find(o => o.t === "table"); ED.sels = [{ fk: "q:stem", id: t.id }]; ED.tbSel = { fk: "q:stem", id: t.id, r0: 0, r1: 0, c0: 0, c1: 0 }; tbAction("addrow");
    const u = ED.q.pieces.stem.objects.find(o => o.t === "table"); return u.cells.length; });
  check(added === 12, "and a row added has one in each of its cells", added);
  const inCell = await page.evaluate(() => { const sf = edSurfaceOf({ fk: "ms:b" }), fr = sf?.frames.find(f => f.fk === "ms:b"); if (!fr) return null; const r = fr.el.getBoundingClientRect(); const at = edAddAt(sf, r.left + 20, r.bottom + 60); return { cell: !!at?.cell }; });
  check(inCell?.cell, "a marking piece offers no place outside its lines", JSON.stringify(inCell));
  const shrunk = await page.evaluate(() => { const row = ED.q.ms.b.objects.find(o => o.t === "table"), h0 = row.rows[0], cell = row.cells.find(c => c.children?.some(o => o.t === "text")), o = cell.children.find(x => x.t === "text");
    edChange(q => { const t = q.ms.b.objects.find(x => x.t === "table"); t.cells.find(c => c.c === cell.c).children.push({ id: "o999", t: "img", src: "x", x: 4, y: 4, w: 50, h: 200 }); }); const grown = ED.q.ms.b.objects.find(x => x.t === "table").rows[0];
    edChange(q => { const c = q.ms.b.objects.find(x => x.t === "table").cells.find(c => c.c === cell.c); c.children = c.children.filter(x => x.id !== "o999"); }); return [h0, grown, ED.q.ms.b.objects.find(x => x.t === "table").rows[0]]; });
  check(shrunk[1] > 200 && Math.abs(shrunk[2] - shrunk[0]) < 0.5, "a marking row grown goes back when what grew it moves away", JSON.stringify(shrunk));
  await page.evaluate(() => loadEditor().then(() => edStartNew("written")));
  await page.waitForFunction(() => ED.isNew && ET?.ref?.fk === "q:stem" && !ED.q.pieces.b && !ED.q.pieces.a, null, { timeout: 30000 });
  await page.evaluate(() => ptDo("parts"));
  await page.keyboard.press("Escape");
  await page.waitForSelector('.ed-addstem[data-pt="stem"]');
  check(await page.evaluate(() => !ED.q.pieces.stem && ED.q.pieces.a.objects.some(o => o.k === "num")), "Add parts with the question's text left empty folds it away, a line to add it, its number on (a)");
  const tools = await page.evaluate(() => { const bar = $('.ed-block[data-key="a"] > .ed-plabel'); ptActs(bar); return $$(".ed-oacts button", bar).map(b => b.dataset.op || "more").join(); });
  check(/after/.test(tools) && /sub/.test(tools), "a part's bar on the page has Add a part and Add a sub-part", tools);
  await ctx.close();
}

// the frames no part owns: a part added (the toolbar's Part, after the last) keeps a question's merged
// marking rows (Higher Chemistry's, a part marked in another's row: one step, undone whole) and its sources (History's);
// a change that throws leaves the copy as it was. A question with sources: a copy saved keeps them through a backup and
// its import, and a paper file holding it brings it in; one a file breaks is left out and Import says so
async function sources() {
  const { ctx, page } = await fresh();
  const addLast = async () => {
    const last = await page.evaluate(() => ED.q.parts.at(-1).label);
    await page.click('[data-pt="addpart"]');
    await page.click(`.ed-pslots .ed-slot[data-op="after"][data-k="${last}"]`);
    await pause(200);
    await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  };
  const frames = () => page.evaluate(() => ({ parts: ED.q.parts.map(p => p.label).join(), pieces: Object.keys(ED.q.pieces).join(), undo: ED.undo.length,
    ms: Object.entries(ED.q.ms).map(([k, f]) => f.same ? `${k}>${f.same}` : k).join(), alts: (ED.q.alternatives || []).join() }));
  await page.evaluate(() => loadCourse("higher-chemistry"));
  await open(page, "revised_higher_2012_p2_q1");
  const merged0 = await frames();
  await addLast();
  const merged1 = await frames();
  await page.keyboard.press("Control+z");
  await pause(200);
  check(merged0.ms.includes(">") && merged1.ms === `${merged0.ms},c` && merged1.parts === `${merged0.parts},c` && merged1.undo === 1 && JSON.stringify(await frames()) === JSON.stringify(merged0),
        "parts: a part added beside merged marking rows keeps them, one step undone whole", JSON.stringify([merged0, merged1]));
  const rolled = await page.evaluate(() => {
    const was = edSnap(), steps = ED.undo.length, err = console.error;
    console.error = () => {};
    edChange(q => { q.parts.pop(); delete q.pieces.a; throw new Error("a test's"); });
    console.error = err;
    return edSnap() === was && ED.undo.length === steps && /as it was/.test($("#toasts").textContent);
  });
  check(rolled, "parts: a change that throws leaves the copy as it was, and says so");
  await page.evaluate(() => loadCourse("n5-history"));
  await open(page, "modern_2023_p1_q30");
  const hist0 = await frames();
  await addLast();
  const hist1 = await frames();
  check(hist0.pieces.includes("source:D,source:E") && hist1.pieces.includes("source:D,source:E") && hist1.parts === `${hist0.parts},c` && hist1.alts === hist0.alts && hist1.alts === "a,b",
        "parts: a part added keeps the question's sources and its either/or", JSON.stringify([hist0, hist1]));
  await page.evaluate(() => edChange(q => { q.meta.summary = "Sources D and E"; }));
  await page.keyboard.press("Control+s");
  await page.waitForFunction(() => C.mine.length === 1 && location.pathname.includes("/edit/local-"));
  const srcs = () => page.evaluate(() => C.mine.map(e => Object.keys(BK.recs.get(e.id).q.pieces).filter(k => k.startsWith("source:")).join()));
  const saved = await srcs();
  const back = await page.evaluate(async () => {
    const file = new File([JSON.stringify(bkBackup())], "backup.json");
    bkDelete([C.mine[0].id]);
    const { added, refused } = await bkImport([file]);
    return { added, refused };
  });
  const restored = await srcs(), printed = await page.evaluate(() => [BK.recs.get(C.mine[0].id).q.source?.q, C.mine[0].source.q]);
  check(saved.join() === "source:D,source:E" && back.added === 1 && !back.refused && restored.join() === saved.join(),
        "sources: a copy keeps its sources through a backup and its import", JSON.stringify({ saved, back, restored }));
  check(printed.join() === "30,30", "a copy keeps its paper's number through a backup and its import", printed.join());
  await page.evaluate(() => go("library"));
  await page.waitForSelector(".lb");
  const paper = await page.evaluate(async () => {
    const own = C.mine[0].id, file = bdFileOf({ ...bdSnap(), title: "Sources", basket: ["modern_2023_p1_q29", own] });
    file.questions.push({ ...file.questions[0], id: "local-broken", type: "essay" });
    $("#toasts").innerHTML = "";
    await lbImported([new File([JSON.stringify(file)], "Sources.paper.json")]);
    return { said: $("#toasts").textContent, n: bdPaperList().find(p => p.title === "Sources")?.snap.basket.length };
  });
  check(paper.n === 2 && /1 question this site cannot read left out/.test(paper.said), "sources: a paper file holding it comes in whole, and a question it cannot read is said", JSON.stringify(paper));
  await ctx.close();
}

// a copy keeps what its pages need: its paper's supplementary sheets (N5 Geography's map) and its
// either/or (AH Biology's A or B), marked out of one alternative; its marks over unmarked sub-parts; a stem
// as printed
async function copyNeeds() {
  const { ctx, page } = await fresh();
  const copyOf = async (course, id) => {
    await page.evaluate(c => loadCourse(c), course);
    await open(page, id);
    await page.evaluate(() => edChange(q => { (q.meta ||= {}).summary = "Mine"; }));
    await page.keyboard.press("Control+s");
    await page.waitForFunction(() => location.pathname.includes("/edit/local-"));
    return page.evaluate(from => { const e = C.byId[ED.id], d = structuredClone(ED.q); dtDerive(d);
      return { sheets: suppsOf(ED.id).map(s => s.title).join(), bank: suppsOf(from).map(s => s.title).join(), alts: (e.alternatives || []).join(), marks: [e.marks, d.marks, C.byId[from].marks].join(),
               warns: dtWarnings(d).map(w => w.text).join("; "), stem: !!BK.recs.get(ED.id).q.pieces.stem }; }, id);
  };
  const geo = await copyOf("n5-geography", "modern_2026_p1_q1"), bio = await copyOf("ah-biology", "modern_2026_p2_q12"), stats = await copyOf("ah-statistics", "modern_2019_p1_q11");
  check(geo.sheets && geo.sheets === geo.bank, "copies: a copy keeps its paper's supplementary sheets", JSON.stringify(geo));
  check(bio.alts === "A,B" && new Set(bio.marks.split(",")).size === 1, "copies: a copy keeps its either/or, marked out of one alternative", JSON.stringify(bio));
  check(stats.marks === "9,9,9" && !stats.warns, "copies: a part marked over its sub-parts keeps its marks, and they lack none", JSON.stringify(stats));
  const worded = await copyOf("n5-fashion-and-textile-technology", "modern_2026_p1_q2");
  check(worded.stem, "copies: saved, a stem printing only \"Question 2\" keeps its line", JSON.stringify(worded));
  await page.evaluate(() => loadCourse("n5-applications-of-mathematics"));   // (its marking rows printed tighter than the papers' margin)
  await open(page, "modern_2026_p2_q6");
  const rows = () => page.evaluate(() => JSON.stringify(Object.values(ED.q.ms).flatMap(f => (f.objects || []).filter(o => o.t === "table").map(t => t.rows))));
  const printedRows = await rows();
  await page.evaluate(() => edChange(q => { (q.meta ||= {}).summary = "Changed elsewhere"; }));
  const nowRows = await rows();
  check(nowRows === printedRows, "copies: a first change elsewhere leaves the marking rows as printed", `${printedRows} -> ${nowRows} (${await page.evaluate(() => `${ED.id} ${C.id}`)})`);
  await ctx.close();
}

// Answer spaces (edspace.js): a part's own under its piece, picked as any thing (a press before it is picked moves
// nothing), its grip, Blank / Lines / Box, ↑ and ↓ moving it among the piece's rows (its own again under the last), one
// added between rows, Delete, and undo back to the question as opened
async function spaces() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q6");
  const st = () => page.evaluate(() => { const p = ED.q.parts.find(x => x.label === "b"), pc = ED.q.pieces.b;
    return { pick: ED.spaces.length === 1 ? ED.spaces[0] : null, picks: ED.spaces.length, sels: ED.sels.length, own: p.space, kind: p.space_style?.k || "blank", inner: (pc.spaces || []).map(s => ({ y: s.y, h: s.h, k: s.k })), text2: pc.objects.find(o => o.t === "text" && o.y > 200)?.y,
             props: document.querySelector(".ea-props")?.innerText.replace(/\s+/g, " ") || "" }; });
  const target = async (i = "own") => { const e = page.locator(`.ed-block[data-key="b"] .ed-sp[data-i="${i}"]`); await e.scrollIntoViewIfNeeded(); return e.boundingBox(); };
  let b = await target(), s0 = await st();
  check(!!b && b.height > 100 && s0.own === 394.95 && !s0.pick, "spaces: (b)'s own space drawn under it, nothing picked", JSON.stringify(s0));
  // a long one trimmed by default (Trim Answer Space, right of Marking: the maintainer, 2026-11-06), its top and foot a
  // fold apart, the fold saying what it is at its middle; a click on that shows it whole, its size kept, the words still at
  // its middle, where a click trims it again; the button off and on trims every one
  const shown = () => page.evaluate(() => { const e = document.querySelector('.ed-block[data-key="b"] .ed-sp[data-i="own"]'), btn = document.querySelector('[data-ed="trimsp"]'), f = e.querySelector(".ed-spunfold");
    return { h: parseFloat(e.style.height) / ED.scale, fold: !!e.closest(".ed-sheet").querySelector(".ed-spfold"), label: f?.textContent ?? null, act: f?.dataset.ed ?? null,
             mid: f ? Math.abs(parseFloat(f.style.top) + parseFloat(f.style.height) / 2 - parseFloat(e.style.height) / 2) < 1 : null,
             pressed: btn.getAttribute("aria-pressed"), title: btn.title, after: btn.previousElementSibling?.dataset.ed, struck: btn.querySelector(".icon").innerHTML.includes("m4.5 3.5") }; });
  let t = await shown();
  check(Math.abs(t.h - 68) < 0.5 && t.fold && /^Answer space · \d+(\.5)? lines$/.test(t.label || "") && t.mid && t.act === "spunfold" && t.pressed === "true" && !t.struck && t.title === "Trim Answer Space" && t.after === "marking",
        "spaces: a long one trimmed by default, its top and foot, a fold between saying what it is", JSON.stringify(t));
  const kp = await page.evaluate(() => ({ box: spKeeps(400, { k: "box", top: 11.67, pad: 24.85 }), lines: spKeeps(400, { k: "lines", first: 24.87, pitch: 27.37 }) }));
  check(Math.abs((kp.box[0] - 11.67) - (kp.box[1] - 24.85)) < 0.01 && Math.abs(kp.box[0] + kp.box[1] + 16 - 68) < 0.01 && kp.lines[0] > 24.87 + 1,
        "spaces: trimmed, a box's sides as long over the fold as under it (its printed margins unequal), a ruling's first line kept", JSON.stringify(kp));
  await page.click('.ed-block[data-key="b"] .ed-spunfold');
  t = await shown();
  const s1 = await st();
  check(Math.abs(t.h - 394.95) < 0.5 && !t.fold && t.label && t.mid && t.act === "spfold" && t.pressed === "true" && s1.own === 394.95 && !s1.pick,
        "spaces: a click on its fold shows it whole, its size as it was, its name kept at its middle, nothing picked", JSON.stringify(t));
  await page.click('.ed-block[data-key="b"] .ed-spunfold');
  t = await shown();
  check(Math.abs(t.h - 68) < 0.5 && t.fold && t.act === "spunfold", "spaces: a click on its name there trims it again", JSON.stringify(t));
  await page.click('.ed-block[data-key="b"] .ed-spunfold');
  await page.click('[data-ed="trimsp"]');
  t = await shown();
  check(Math.abs(t.h - 394.95) < 0.5 && t.pressed === "false" && t.struck && t.label === null, "spaces: Trim Answer Space off shows every space whole, no name on it, its icon struck through", JSON.stringify(t));
  await page.click('[data-ed="trimsp"]');
  t = await shown();
  check(Math.abs(t.h - 68) < 0.5 && t.fold, "spaces: on again, the one shown whole is trimmed again", JSON.stringify(t));
  b = await target();
  await page.mouse.move(b.x + 30, b.y + 16); await page.mouse.down(); await page.mouse.move(b.x + 30, b.y + 120, { steps: 5 }); await page.mouse.up();
  let s = await st();
  check(s.pick?.key === "b" && s.pick.i === "own" && s.own === 394.95 && /^Answer space in \(b\)/.test(s.props) && await page.isVisible(".ed-sp.on .ed-tag"), "spaces: a press picks it, its name and settings shown, and moves nothing", JSON.stringify(s));
  const g = await page.locator(".ed-sp.on .ed-spgrip").boundingBox(), sc = await page.evaluate(() => ED.scale);
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down(); await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + 42 * sc, { steps: 6 });
  const going = await shown();
  await page.mouse.up();
  s = await st();
  t = await shown();
  check(Math.abs(s.own - (394.95 + 42)) <= 5.3 && Math.abs(s.own / 10.5 - Math.round(s.own / 10.5)) < 0.01 && Math.abs(going.h - 68) < 0.5 && Math.abs(t.h - 68) < 0.5,
        "spaces: its grip makes it taller, by half lines, trimmed as it goes and after: nothing jumps", JSON.stringify([s.own, going.h, t.h]));
  await page.click('.ea-props [data-ed="spkind"][data-v="lines"]');
  s = await st();
  const n = (s.own - 2 * 24.87) / 27.37;
  check(s.kind === "lines" && Math.abs(n - Math.round(n)) < 0.01 && /\d+ lines/.test(s.props), "spaces: Lines rules it as the SQA's papers, a whole number of lines", JSON.stringify(s));
  const h = s.own;
  await page.keyboard.press("ArrowUp");
  s = await st();
  check(!s.own && s.inner.length === 1 && Math.abs(s.inner[0].y - 236.7) < 0.6 && s.inner[0].h === h && s.inner[0].k === "lines" && Math.abs(s.text2 - (236.7 + h)) < 0.6 && s.pick?.i === 0,
        "spaces: ↑ moves it between the rows, what is under it moved down", JSON.stringify(s));
  await page.keyboard.press("ArrowDown");
  s = await st();
  check(s.own === h && !s.inner.length && Math.abs(s.text2 - 236.7) < 0.6 && s.pick?.i === "own", "spaces: ↓ under the last row: the part's own again", JSON.stringify(s));
  await page.click('[data-ed="add"][data-v="space"]');
  const at = await inFrame(page, "q:b", 200, 200);
  await page.mouse.click(at.x, at.y); await pause(300);
  s = await st();
  check(s.inner.length === 1 && Math.abs(s.inner[0].y - 236.7) < 0.6 && s.inner[0].k === "lines" && Math.abs(s.inner[0].h - 104.48) < 0.01 && s.pick?.i === 0 && s.own === h,
        "spaces: Add › Answer space puts three ruled lines between the rows clicked, picked", JSON.stringify(s));
  await page.keyboard.press("Delete");
  s = await st();
  check(!s.inner.length && !s.pick && Math.abs(s.text2 - 236.7) < 0.6, "spaces: Delete takes it away, what was under it back up", JSON.stringify(s));
  // Shift adds an answer space to what is picked, a text too; Delete takes them all away, one step
  b = await target();
  const under = await page.evaluate(() => document.querySelector(".ea-bar").getBoundingClientRect().bottom);   // (in view, under the bars:
  await page.mouse.click(b.x + b.width / 2, Math.max(b.y, under) + 40);                                       //  the space is tall)
  const to = await page.evaluate(() => { const o = ED.q.pieces.b.objects.find(o => o.t === "text" && o.y > 200); return { x: o.x + 20, y: o.y + 6 }; });
  const tp = await inFrame(page, "q:b", to.x, to.y);       // (in view: the space is tall)
  await page.keyboard.down("Shift"); await page.mouse.click(tp.x, tp.y); await page.keyboard.up("Shift"); await pause(200);
  s = await st();
  check(s.picks === 1 && s.sels === 1 && /^2 things/.test(s.props), "spaces: Shift adds a text to an answer space picked, both picked", JSON.stringify(s));
  const undo0 = await page.evaluate(() => ED.undo.length);
  await page.keyboard.press("Delete"); await pause(200);
  s = await st();
  check(!s.own && s.text2 === undefined && await page.evaluate(n => ED.undo.length === n + 1, undo0), "spaces: Delete takes the space and the text away, one step", JSON.stringify(s));
  await page.evaluate(() => { while (ED.undo.length) edUndo(); });
  check(await page.evaluate(() => !edDirty()), "spaces: undo brings the question back as it opened");
  await ctx.close();
}

// The page's view (the maintainer's notes of 2026-11-05): the text's tools in the bars' third row while typing, never
// the toolbar; Marking a floating button at the page's corner; Ctrl and the wheel zooming about the point under it; the
// page kept in its pane, scrolled across in it when wider
async function view() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q6");
  const vis = sel => page.evaluate(sel => !!document.querySelector(sel)?.checkVisibility(), sel);
  check(!(await page.$(".ea-tools .ea-text")) && !(await vis(".ea-text")), "view: no text tools in the toolbar, none shown while nothing is typed in");
  await page.evaluate(() => { const fk = "q:b", o = edObjects(fk).find(x => x.t === "text"); txBegin({ fk, id: o.id }, null, "all"); });
  await pause(200);
  check(await vis(".ea-props .ea-text [data-tx=\"b\"]") && !(await vis(".ea-pick")) && await vis(".ea-typehint"), "view: typing, the text's tools in the third row, in place of what is picked");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  check(!(await page.$(".ea-tools [data-ed=marking]")) && await vis(".ed-floatms [data-ed=marking]"), "view: Marking a floating button, not in the toolbar");
  await page.click(".ed-floatms [data-ed=marking]");
  check(await page.evaluate(() => ED.hideMs && !document.querySelector(".ed-msblock")), "view: the floating Marking hides the marking");
  await page.click(".ed-floatms [data-ed=marking]");
  const ms = () => page.evaluate(() => { const b = document.querySelector(".ed-floatms [data-ed=marking]"); return { placing: ED.placing, pressed: b.getAttribute("aria-pressed"), off: b.disabled }; });
  await page.click('[data-pt="addpart"]');
  let m = await ms();
  check(m.placing && m.pressed === "false" && m.off, "view: placing a part, the floating Marking says the marking is hidden", JSON.stringify(m));
  await page.click('.ed-placestrip [data-pt="unplace"]');
  m = await ms();
  check(!m.placing && m.pressed === "true" && !m.off, "view: and shown again once the part is placed or given up", JSON.stringify(m));
  const sh = page.locator('.ed-block[data-key="b"] > .ed-sheet');
  await sh.scrollIntoViewIfNeeded();
  const b = await sh.boundingBox(), top = Math.max(b.y, await page.evaluate(() => document.querySelector(".ea-bar").getBoundingClientRect().bottom));   // (on the sheet,
  const px = b.x + b.width * 0.4, py = top + 80, z0 = await page.evaluate(() => ED.scale / PRINT);   //  under the bars)
  await page.mouse.move(px, py);
  await page.keyboard.down("Control"); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -100); await pause(30); } await page.keyboard.up("Control");
  await pause(600);
  const b2 = await sh.boundingBox(), z1 = await page.evaluate(() => ED.zoom), off = [b2.x + (px - b.x) * b2.width / b.width - px, b2.y + (py - b.y) * b2.width / b.width - py];
  check(z1 > z0 * 2 && Math.abs(off[0]) < 3 && Math.abs(off[1]) < 3, "view: Ctrl and the wheel zoom the page about the point under the pointer", `${z0} -> ${z1}, ${off.map(Math.round)}`);
  const pane = await page.evaluate(() => { const d = document.querySelector(".ed-desk"), r = d.getBoundingClientRect(), side = document.querySelector(".ea-side").getBoundingClientRect();
    return { across: d.scrollWidth > d.clientWidth, clear: side.left >= r.right, clip: getComputedStyle(d).overflowX }; });
  check(pane.across && pane.clear && pane.clip === "auto", "view: zoomed wider than its pane, the page scrolls across in it, clear of the panel", JSON.stringify(pane));
  await page.click('[data-ed="zoom"][data-d="0"]');
  check(await page.evaluate(() => ED.zoom === null), "view: Fit back");
  await ctx.close();
}

// A marking row's table and what goes with it (the maintainer, 2026-11-05: Add parts on a question of none broke its
// marking): the question's own row made (a)'s keeps its printed rows (found by its id, not by the row's name), and a row
// grown carries the rules printed as lines of their own and the frame's foot with it
async function markingRows() {
  const { ctx, page } = await fresh();
  await page.goto(`${base}n5-mathematics/edit/modern_2019_p1_q1`);
  await page.waitForSelector(".ed-msblock .ed-sheet", { timeout: 30000 });
  await pause(300);
  const st = k => page.evaluate(k => { const f = ED.q.ms[k], t = f.objects.find(o => o.t === "table"), foot = (t.y || 0) + t.rows.reduce((a, b) => a + b, 0);
    return { rows: t.rows.slice(), h: f.h, foot, low: f.objects.filter(o => o.t === "shape").map(o => o.y).filter(y => y > foot - 40) }; }, k);
  const s0 = await st("q");
  await page.click('[data-pt="op"][data-op="parts"]'); await pause(400);
  const s1 = await st("a");
  check(s1.rows.every((h, i) => Math.abs(h - s0.rows[i]) < 0.01) && Math.abs(s1.h - s0.h) < 0.01, "marking rows: Add parts on a question of none, (a)'s marking keeps its printed rows", JSON.stringify([s0.rows, s1.rows]));
  await page.evaluate(() => { const t = ED.q.ms.a.objects.find(o => o.t === "table"), c = t.cells.find(x => x.r === 2), o = [...c.children].sort((a, b) => b.y - a.y)[0]; txBegin({ fk: "ms:a", id: o.id }, null); });
  await page.keyboard.press("Control+End");
  for (let i = 0; i < 4; i++) { await page.keyboard.press("Enter"); await page.keyboard.type("another response"); }
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await pause(200);
  const s2 = await st("a");
  check(s2.rows[2] > s1.rows[2] + 20 && Math.abs(s2.h - s2.foot) < 1 && s2.low.length && s2.low.every(y => Math.abs(y - s2.foot) < 1),
        "marking rows: a row grown takes its frame's foot and the rules printed under it along", JSON.stringify(s2));
  // a note dragged and let go with the pointer over Commonly observed responses is that section's (lit and named as it goes)
  await page.goto(`${base}n5-mathematics/edit/modern_2019_p1_q10`);
  await page.waitForSelector(".ed-msblock .ed-sheet", { timeout: 30000 }); await pause(300);
  const cellOf = id => page.evaluate(id => { const t = ED.q.ms.a.objects.find(o => o.t === "table"); return t.cells.findIndex(c => (c.children || []).some(o => o.id === id)); }, id);
  const { id, cor } = await page.evaluate(() => { const t = ED.q.ms.a.objects.find(o => o.t === "table");
    return { id: [...t.cells.find(c => c.r === 1).children].sort((a, b) => a.y - b.y)[2].id, cor: t.cells.findIndex(c => c.r === 2) }; });
  await page.evaluate(id => edSelect([{ fk: "ms:a", id }]), id); await pause(150);
  const g = await page.evaluate(() => { const sf = edSurfaceOf({ fk: "ms:a" }), fr = sf.frames.find(f => f.fk === "ms:a"), t = ED.q.ms.a.objects.find(o => o.t === "table");
    window.scrollBy({ top: document.querySelector(".ed-selbox").getBoundingClientRect().top - innerHeight / 3, behavior: "instant" });
    const b = document.querySelector(".ed-selbox").getBoundingClientRect(), fb = fr.el.getBoundingClientRect();
    return { x: b.left + 15, y: b.top + 6, to: fb.top + (t.rows[0] + t.rows[1] + 10) * sf.s }; });
  await page.mouse.move(g.x, g.y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(g.x, g.y + (g.to - g.y) * i / 10);
  const lit = await page.evaluate(() => document.querySelector(".ed-sec.ed-secnew span")?.textContent);
  await page.mouse.up(); await pause(300);
  check(lit === "Commonly observed responses" && await cellOf(id) === cor, "marking rows: a note let go with the pointer over another section joins it, lit and named as it goes", `${lit}, cell ${await cellOf(id)} (${cor})`);
  // a row's last line taken out: the row ends under what is left, its printed height back with Undo (the maintainer's
  // bug list: Higher Mathematics 2026 Paper 1 question 7's •4 line)
  await page.goto(`${base}higher-mathematics/edit/modern_2026_p1_q7`);
  await page.waitForSelector(".ed-msblock .ed-sheet", { timeout: 30000 }); await pause(300);
  const s3 = await st("q");
  await page.evaluate(() => edSelect(["o13", "o14", "o20", "o21", "o22", "o23"].map(id => ({ fk: "ms:q", id })))); await pause(150);
  await page.keyboard.press("Delete"); await pause(300);
  const s4 = await st("q"), left = await page.evaluate(() => { const t = ED.q.ms.q.objects.find(o => o.t === "table");
    return Math.max(...t.cells.filter(c => c.r === 0).flatMap(c => c.children).map(m => (m.y || 0) + edTall(m, edStyle("ms:q")))) + ED_CELL_FOOT; });
  check(Math.abs(s4.rows[0] - left) < 0.6 && s4.rows[0] < s3.rows[0] - 30 && Math.abs(s4.h - (s3.h - s3.rows[0] + s4.rows[0])) < 0.05 && s4.rows.slice(1).every((h, i) => Math.abs(h - s3.rows[i + 1]) < 0.01),
        "marking rows: a row's last line deleted, the row ends under what is left and the frame with it", JSON.stringify([s3.rows, s4.rows, left]));
  await page.keyboard.press("Control+z"); await pause(300);
  const s5 = await st("q");
  check(s5.rows.every((h, i) => Math.abs(h - s3.rows[i]) < 0.01) && Math.abs(s5.h - s3.h) < 0.05, "marking rows: Undo gives the row its printed height back", JSON.stringify([s3.rows, s5.rows]));
  await ctx.close();
}

// A marking row's sections (the maintainer's bug list, 2026-11-09): the mathematics courses' Notes and Commonly observed
// responses, added by a dashed line on the paper under a row without one, headed as the course prints it; kept emptied,
// folded away when its heading goes with nothing left. Any of its cells picked by a double click, typed in, moved and
// deleted (the maintainer, 2026-11-09)
async function sections() {
  const { ctx, page } = await fresh();
  const st = k => page.evaluate(k => { const f = ED.q.ms[k], t = f.objects.find(o => o.t === "table");
    return { rows: t.rows.slice(), h: f.h, secs: ptSections(t).map(s => s.kind.key), lines: [...document.querySelectorAll(`[data-pt="section"][data-k="${k}"]`)].map(b => b.dataset.sec) }; }, k);
  const same = (a, b) => a.length === b.length && a.every((h, i) => Math.abs(h - b[i]) < 0.01);
  const done = async () => { await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await pause(300); };
  await page.goto(`${base}higher-mathematics/edit/modern_2026_p1_q7`);
  await page.waitForSelector(".ed-msblock .ed-sheet", { timeout: 30000 }); await pause(300);
  const s0 = await st("q");
  await page.evaluate(() => edSelect(["o28", "o29", "o30", "o31", "o32", "o33", "o34", "o35"].map(id => ({ fk: "ms:q", id })))); await pause(150);
  await page.keyboard.press("Delete"); await pause(300);
  const e1 = await st("q");
  await page.evaluate(() => edSelect({ fk: "ms:q", id: "o25" })); await pause(150);   // (its shaded heading)
  await page.keyboard.press("Delete"); await pause(300);
  const s1 = await st("q");
  check(e1.secs.join() === "notes,cor" && !e1.lines.length && e1.rows.length === s0.rows.length && e1.rows[2] >= 20, "sections: Notes emptied stay, their cell a line tall at least, under their heading", JSON.stringify(e1));
  check(same(s1.rows, [...s0.rows.slice(0, 1), ...s0.rows.slice(3)]) && s1.secs.join() === "cor" && s1.lines.join() === "notes" && Math.abs(s1.h - (s0.h - s0.rows[1] - s0.rows[2])) < 0.05,
        "sections: their heading deleted, nothing under it, Notes fold away and a line to add them comes back", JSON.stringify([s0, s1]));
  await page.click('[data-pt="section"][data-sec="notes"]'); await pause(1500);
  await page.keyboard.type("Accept any equivalent form."); await done();
  const s2 = await st("q");
  check(s2.secs.join() === "notes,cor" && !s2.lines.length && s2.rows.length === s0.rows.length && same(s2.rows.slice(0, 1), s0.rows.slice(0, 1)) && Math.abs(s2.rows[1] - s0.rows[1]) < 0.5 && same(s2.rows.slice(3), s0.rows.slice(3)) && s2.rows[2] < 40,   // (its heading's row another paper's)
        "sections: Notes added over the responses, headed as printed, its row round the text typed", JSON.stringify(s2));
  for (let i = 0; i < 2; i++) { await page.keyboard.press("Control+z"); await pause(250); }
  const s3 = await st("q");
  for (let i = 0; i < 2; i++) { await page.keyboard.press("Control+Shift+z"); await pause(250); }
  const s4 = await st("q");
  check(same(s3.rows, s1.rows) && Math.abs(s3.h - s1.h) < 0.05 && same(s4.rows, s2.rows) && Math.abs(s4.h - s2.h) < 0.05, "sections: Undo takes the section out, Redo puts it back, every row as it was", JSON.stringify([s3, s4]));
  const gap = await page.evaluate(() => { const sf = ED.surfaces.find(x => x.frames.some(f => f.fk === "ms:q")), fr = sf.frames.find(f => f.fk === "ms:q"), t = ED.q.ms.q.objects.find(o => o.t === "table");
    const s = ptSections(t).find(x => x.kind.key === "cor"), ey = tbOffsets(t.rows).map(v => v + (t.y || 0)), y = () => fr.el.getBoundingClientRect().top + (ey[s.r1] - 4) * sf.s;
    window.scrollBy({ top: y() - innerHeight / 2, behavior: "instant" });
    return { x: fr.el.getBoundingClientRect().left + ((t.x || 0) + sum(t.cols) - 6) * sf.s, y: y() }; });
  await page.mouse.dblclick(gap.x, gap.y); await pause(300);
  const row = () => page.evaluate(() => { const t = ED.q.ms.q.objects.find(o => o.t === "table"), r = t.rows.length - 1;
    return { sel: ED.cellSel, r, n: t.cols.length, cells: t.cells.filter(c => c.r === r).sort((a, b) => a.c - b.c).map(c => ({ c: c.c, cs: c.cs || 1, ids: (c.children || []).map(o => o.id) })) }; });
  const c0 = await row();
  if (process.env.SHOT) await page.locator(".ed-msblock").first().screenshot({ path: process.env.SHOT.replace(".png", "-picked.png") });
  check(c0.sel?.r === c0.r && c0.sel.c === c0.cells.at(-1).c && c0.cells.length === 2, "cells: a double click on a cell's empty paper, things in it, picks the cell", JSON.stringify(c0));
  await page.keyboard.press("ArrowLeft"); await pause(300);
  const c1 = await row();
  check(c1.cells[0].ids.join() === c0.cells[1].ids.join() && c1.cells[1].ids.join() === c0.cells[0].ids.join() && c1.sel?.c === c0.cells[0].c, "cells: ← swaps what it holds with the cell on its left, still picked", JSON.stringify(c1));
  await page.keyboard.press("Delete"); await pause(300);
  const c2 = await row();
  check(c2.cells.length === 1 && c2.cells[0].cs === c2.n && c2.cells[0].ids.join() === c0.cells[0].ids.join(), "cells: one deleted, the cell beside it takes its place, what it holds kept", JSON.stringify(c2));
  for (let i = 0; i < 2; i++) { await page.keyboard.press("Control+z"); await pause(250); }
  const c3 = await row();
  check(JSON.stringify(c3.cells) === JSON.stringify(c0.cells), "cells: Undo puts them back", JSON.stringify(c3));
  await page.goto(`${base}n5-mathematics/edit/modern_2026_p1_q3`);
  await page.waitForSelector(".ed-msblock .ed-sheet", { timeout: 30000 }); await pause(300);
  const n0 = await st("b");
  await page.click('[data-pt="section"][data-k="b"][data-sec="notes"]'); await pause(1500);
  await page.keyboard.type("Accept x = 3 without working."); await done();
  const n1 = await st("b");
  check(n0.secs.join() === "cor" && n1.secs.join() === "notes,cor" && same(n1.rows.slice(0, 1), n0.rows.slice(0, 1)) && Math.abs(n1.rows[2] - n0.rows[1]) < 0.01,
        "sections: N5 Mathematics' Notes go over its printed responses, which stay", JSON.stringify([n0, n1]));
  const sec = () => page.evaluate(() => { const f = ED.q.ms.b, t = f.objects.find(o => o.t === "table");
    return { secs: ptSections(t).map(s => s.kind.key), r: t.cells.find(c => (c.children || []).some(o => o.id === "o129"))?.r, feet: f.objects.filter(o => o.t === "shape" && o.h < 1 && o.y > 500).map(o => o.y), h: f.h }; });
  const m0 = await sec();
  await page.evaluate(() => ptPickCell({ k: "b", r: 2, c: 0 })); await page.keyboard.press("ArrowUp"); await pause(300);
  const m1 = await sec();
  check(m0.secs.join() === "notes,cor" && m1.secs.join() === "cor,notes" && m0.r === 2 && m1.r === 1 && m1.feet.length === 4 && m1.feet.join() === m0.feet.join() && Math.abs(m1.h - m0.h) < 0.01,
        "cells: a row picked by its cell goes over the one before, what it holds with it, the table's foot where it was", JSON.stringify([m0, m1]));
  await page.goto(`${base}higher-mathematics/library`); await pause(1000);
  await page.evaluate(() => loadEditor().then(() => edStartNew("written")));
  await page.waitForSelector(".ed-msblock .ed-sheet", { timeout: 30000 }); await pause(500);
  await page.keyboard.type("Find the gradient."); await done();
  const w0 = await st("q"), on = await page.evaluate(() => { const sh = document.querySelector('.ed-msblock .ed-sheet').getBoundingClientRect(), inner = document.querySelector('.ed-msblock .ed-sheet-inner').getBoundingClientRect();
    const b = [...document.querySelectorAll('.ed-msblock .ed-sheet [data-pt="section"]')].map(e => ({ sec: e.dataset.sec, r: e.getBoundingClientRect() }));
    return b.length === 2 && b.every(({ r }) => r.left >= sh.left && r.right <= sh.right && r.top >= inner.bottom - ED_PAD * ED.scale + 7.5 && r.bottom <= sh.bottom) && b[0].sec === "notes" && b[1].r.top >= b[0].r.bottom && Math.abs(b[1].r.left - b[0].r.left) < 1; });
  check(on, "sections: the lines on the marking's paper under its rows, Notes over the responses as they go in");
  if (process.env.SHOT) await page.locator(".ed-msblock").first().screenshot({ path: process.env.SHOT });
  await page.click('[data-pt="section"][data-sec="cor"]'); await pause(1500); await done();
  const w1 = await st("q");
  await page.click('[data-pt="section"][data-sec="notes"]'); await pause(1500); await done();   // (the responses still empty)
  const w2 = await st("q");
  check(w0.lines.join() === "notes,cor" && w1.secs.join() === "cor" && w1.lines.join() === "notes" && w2.secs.join() === "notes,cor" && !w2.lines.length,
        "sections: a new question's row has both lines on its paper; one left empty stays, and the other goes in over it", JSON.stringify([w0, w1, w2]));
  const at = await page.evaluate(() => { const sf = ED.surfaces.find(x => x.frames.some(f => f.fk === "ms:q")), fr = sf.frames.find(f => f.fk === "ms:q"), t = ED.q.ms.q.objects.find(o => o.t === "table");
    const s = ptSections(t)[0], ey = tbOffsets(t.rows).map(v => v + (t.y || 0)), r = s.r1 - 1, y = () => fr.el.getBoundingClientRect().top + (ey[r] + ey[r + 1]) / 2 * sf.s;
    window.scrollBy({ top: y() - innerHeight / 2, behavior: "instant" });
    return { x: fr.el.getBoundingClientRect().left + ((t.x || 0) + 30) * sf.s, y: y() }; });
  await page.mouse.dblclick(at.x, at.y); await pause(300);
  const p0 = await page.evaluate(() => ({ sel: ED.cellSel, shown: !!document.querySelector(".ed-cellsel"), panel: !!document.querySelector('[data-ed="cellmove"]') }));
  await page.keyboard.press("ArrowDown"); await pause(300);
  const p1 = await st("q");
  await page.keyboard.press("Control+z"); await pause(250);
  const p2 = await st("q");
  await page.keyboard.press("Control+Shift+z"); await pause(250);
  const p3 = await st("q");
  await page.keyboard.press("Control+z"); await pause(250);
  check(p0.sel?.r === 2 && p0.sel.c === 0 && p0.shown && p0.panel, "cells: a double click in an empty cell picks it, outlined, its panel's moves", JSON.stringify(p0));
  const swap = [w2.rows[0], w2.rows[1], w2.rows[3], w2.rows[2], w2.rows[4]];
  check(same(p1.rows, swap) && same(p2.rows, w2.rows) && same(p3.rows, swap), "cells: ↓ puts its row under the next, Undo and Redo every row as it was", JSON.stringify([w2, p1, p2, p3]));
  await page.evaluate(() => ptPickCell({ k: "q", r: 1, c: 0 })); await page.keyboard.press("Delete"); await pause(300);
  const p4 = await st("q");
  await page.keyboard.press("Control+z"); await pause(250);
  const p5 = await st("q");
  check(p4.secs.join() === "cor" && same(p4.rows, [w2.rows[0], ...w2.rows.slice(2)]) && same(p5.rows, w2.rows) && p5.secs.join() === "notes,cor", "cells: a cell alone in its row deleted takes the row, Undo puts it back", JSON.stringify([p4, p5]));
  await page.evaluate(() => ptPickCell({ k: "q", r: 2, c: 0 })); await page.keyboard.press("Enter"); await pause(200);
  await page.keyboard.type("Accept m = 2."); await done();
  const p6 = await page.evaluate(() => ED.q.ms.q.objects.find(o => o.t === "table").cells.find(c => c.r === 2).children.map(ptWords).join(""));
  check(p6 === "Accept m = 2.", "cells: Enter on a cell picked types in it", p6);
  await page.evaluate(() => { const t = ED.q.ms.q.objects.find(o => o.t === "table"), s = ptSections(t).find(x => x.kind.key === "cor");
    edSelect([...s.head].filter(o => ptWords(o)).map(o => ({ fk: "ms:q", id: o.id }))); }); await pause(150);
  await page.keyboard.press("Delete"); await pause(300);
  const w3 = await st("q");
  check(w3.secs.join() === "notes" && w3.lines.join() === "cor", "sections: the responses' heading deleted, nothing under it, they fold away", JSON.stringify([w2, w3]));
  await page.goto(`${base}higher-mathematics/edit/old_higher_2013_p2_q4`);   // (2013's "Regularly occurring responses")
  await page.waitForSelector(".ed-msblock .ed-sheet", { timeout: 30000 }); await pause(300);
  const o0 = await st("q");
  await page.evaluate(() => { const f = ED.q.ms.q, t = f.objects.find(o => o.t === "table"), s = ptSections(t).find(x => x.kind.key === "cor");
    const over = f.objects.filter(o => o.t === "text" && ptRowAt(t, o.y || 0) >= s.r0).map(o => o.id);
    edSelect([...s.head, ...ptSectionContent(t, s).map(x => x.o)].map(o => o.id).concat(over).map(id => ({ fk: "ms:q", id }))); }); await pause(150);
  await page.keyboard.press("Delete"); await pause(300);
  const o1 = await st("q");
  await page.click('[data-pt="section"][data-sec="cor"]'); await pause(1500);
  await page.keyboard.type("Accept 0.5 for 1/2."); await done();
  const o2 = await page.evaluate(() => ptSections(ED.q.ms.q.objects.find(o => o.t === "table")).map(s => s.title));
  check(o0.secs.includes("cor") && !o0.lines.includes("cor") && !o1.secs.includes("cor") && o1.lines.includes("cor") && /^Commonly observed responses/i.test(o2.at(-1)),
        "sections: an older heading is the section's, and the section added again is headed as now printed", JSON.stringify([o0, o1, o2]));
  await page.goto(`${base}n5-physics/edit/modern_2019_p2_q11`); await page.waitForSelector(".ed-msblock .ed-sheet", { timeout: 30000 }); await pause(300);
  check(!(await page.$('[data-pt="section"]')), "sections: a course whose schemes print none has no lines");
  await ctx.close();
}

// Work not saved (the maintainer, 2026-11-05): the browser asked to keep this site's storage only by a Save, never on
// making a question; till then the state says Unsaved, a red dot, and leaving the page with changes makes the browser ask
async function unsaved() {
  const { ctx, page } = await fresh();
  await page.evaluate(() => { window.asked = 0; const f = navigator.storage?.persist?.bind(navigator.storage);
    if (navigator.storage) navigator.storage.persist = () => { window.asked++; return f ? f() : Promise.resolve(false); }; });
  await page.evaluate(() => loadEditor().then(() => edStartNew("written")));
  await page.waitForSelector(".ed-sheet", { timeout: 30000 }); await pause(300);
  const leave = () => page.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; });
  const kind = () => page.$eval("[data-ed-status]", e => e.dataset.kind);
  check(await page.evaluate(() => window.asked) === 0 && await status(page) === "Unsaved" && await kind() === "dirty", "unsaved: a new question says Unsaved, a red dot, the browser not asked to keep storage", `${await page.evaluate(() => window.asked)} ${await status(page)}`);
  await page.keyboard.type("A question of my own.");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await pause(200);
  check(await leave(), "unsaved: leaving with changes not saved, the browser asks first");
  await page.keyboard.press("Control+s");
  await page.waitForFunction(() => document.querySelector("[data-ed-status]")?.textContent === "Saved", null, { timeout: 10000 }).catch(() => {});
  check(await page.evaluate(() => window.asked) >= 1 && await status(page) === "Saved" && !(await leave()), "unsaved: Save asks the browser to keep the storage; saved, leaving asks nothing", `${await page.evaluate(() => window.asked)} ${await status(page)}`);
  await ctx.close();
}

// Moving, its limits and its look (the maintainer, 2026-11-05): nothing dragged or nudged above its page's top (its
// frame's, where the page's first line is); a table's lines and bars move with it as it is dragged
async function moving() {
  const { ctx, page } = await fresh();
  await open(page, "modern_2026_p2_q6");
  const aft = await page.evaluate(() => {                   // (a snap where text goes after the part's letter: the maintainer, 2026-11-05)
    const fk = "q:b", sf = edSurfaceOf({ fk }), b = edBoxes(sf).find(x => x.fk === fk && x.parent == null && x.o.t === "text"), a = edAfterLabel(fk);
    const fx = sf.frames.find(f => f.fk === fk).el.getBoundingClientRect().left - sf.el.getBoundingClientRect().left;
    const T = edTargets(sf, [b]), mine = t => t.b?.o.t === "slot" && t.b.o.k === "label";
    return { a, t: ptGrid(ED.q).t[0], at: T.xs.some(x => x.col && Math.abs(x.v - (fx + a * sf.s)) < 0.01), letterXs: T.xs.filter(mine).length,
             letterYs: T.ys.filter(mine).map(t => t.bl ? "line" : "edge").join() };
  });
  check(aft.a != null && Math.abs(aft.a - aft.t) < 3 && aft.at && !aft.letterXs && aft.letterYs === "line", "moving: the part's letter snaps only after it, on its line: none of its edges", JSON.stringify(aft));
  const stem = await page.evaluate(() => {                  // (the question's text: after its number, not a part's text place: the maintainer, 2026-11-06)
    const fk = "q:stem", sf = edSurfaceOf({ fk }), objs = ED.q.pieces.stem.objects, n = objs.find(o => o.t === "slot" && o.k === "num");
    const text = objs.filter(o => o.t === "text" && Math.abs(o.y - n.y) < 4).sort((a, b) => a.x - b.x)[0], a = edAfterLabel(fk);
    const b = edBoxes(sf).find(x => x.fk === fk && x.parent == null && x.o.t === "text"), fx = sf.frames.find(f => f.fk === fk).el.getBoundingClientRect().left - sf.el.getBoundingClientRect().left;
    return { a, text: text?.x, num: n.x, part: ptGrid(ED.q).t[0], at: edTargets(sf, [b]).xs.some(x => x.col && Math.abs(x.v - (fx + a * sf.s)) < 0.01) };
  });
  check(stem.a != null && Math.abs(stem.a - stem.text) < 0.05 && stem.a > stem.num && stem.a < stem.part - 5 && stem.at,
        "moving: in the question's text the snap after the letter is after its number, where its text starts, not a part's text place", JSON.stringify(stem));
  {                                                         // (a new text dragged to near there: after the letter, on its line)
    const fk = "q:a.i";
    await page.evaluate(fk => edChange(q => { edObjects(fk, q).push({ id: "onew", t: "text", x: 160, y: 40, w: 150, paras: [{ runs: [{ s: "New words here" }] }] }); }), fk);
    await page.evaluate(fk => { edSelect([{ fk, id: "onew" }]); edSurfaceOf({ fk }).el.scrollIntoView({ block: "center" }); }, fk); await pause(250);
    const d = await page.evaluate(fk => { const sf = edSurfaceOf({ fk }), bs = edBoxes(sf), t = bs.find(x => x.id === "onew"), l = bs.find(x => x.fk === fk && x.o.t === "slot" && x.o.k === "label" && x.o.part === "a.i"), r = sf.el.getBoundingClientRect();
      const ax = sf.frames.find(f => f.fk === fk).el.getBoundingClientRect().left - r.left + edAfterLabel(fk) * sf.s;
      return { x: r.left + t.x + t.w / 2, y: r.top + t.y + t.h / 2, dx: ax + 4 - t.x, dy: l.bl[0] + 4 - t.bl[0] }; }, fk);
    await page.mouse.move(d.x, d.y); await page.mouse.down(); await page.mouse.move(d.x + d.dx, d.y + d.dy, { steps: 12 }); await page.mouse.up(); await pause(200);
    const got = await page.evaluate(fk => { const sf = edSurfaceOf({ fk }), bs = edBoxes(sf), t = bs.find(x => x.id === "onew"), l = bs.find(x => x.fk === fk && x.o.t === "slot" && x.o.k === "label" && x.o.part === "a.i");
      return { x: edFind(edObjects(fk), "onew").x, after: edAfterLabel(fk), line: +(t.bl[0] - l.bl[0]).toFixed(2) }; }, fk);
    check(Math.abs(got.x - got.after) < 0.05 && Math.abs(got.line) < 0.05, "moving: a new text let go near there lands after the letter, its line on the letter's", JSON.stringify(got));
    await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z"); await page.keyboard.press("Escape");
  }
  const edges = id => page.evaluate(id => { const sf = edSurfaceOf({ fk: "q:b" }), b = edBoxOf(sf, { fk: "q:b", id });
    return { left: b.x / sf.s, right: (b.x + b.w) / sf.s, bottom: (b.y + b.h) / sf.s, w: sf.el.getBoundingClientRect().width / sf.s }; }, id);
  const id = await page.evaluate(() => ED.q.pieces.b.objects.filter(o => o.t === "text" && txHasText(o)).sort((a, b) => a.y - b.y)[0].id);   // (near the top: a drag in the window takes it past)
  await page.evaluate(id => edSelect([{ fk: "q:b", id }]), id); await pause(150);
  const p = await inFrame(page, "q:b", (await page.evaluate(id => edFind(edObjects("q:b"), id).x, id)) + 20, (await page.evaluate(id => edFind(edObjects("q:b"), id).y, id)) + 6);
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(p.x, p.y - 45 * i);
  await page.mouse.up(); await pause(300);
  let e = await edges(id);
  check(Math.abs(e.bottom - 8) < 1, "moving: a text dragged up goes past its page's top till 8 pt of it is left on the page (the maintainer, 2026-11-05)", JSON.stringify(e));
  await page.keyboard.press("Shift+ArrowUp"); await page.keyboard.press("Shift+ArrowUp"); await pause(200);
  e = await edges(id);
  check(e.bottom > 7.5, "moving: and nudged up, no further", JSON.stringify(e));
  await page.evaluate(() => edNudge(-1, 0, 2000)); await pause(200);   // (a nudge as far as it goes: Shift's 5 pt steps, at once)
  e = await edges(id);
  check(Math.abs(e.right - 8) < 1, "moving: nudged left, 8 pt of it stays on the page", JSON.stringify(e));
  await page.evaluate(() => edNudge(1, 0, 4000)); await pause(200);
  e = await edges(id);
  check(Math.abs(e.w - e.left - 8) < 1, "moving: and right, the same", JSON.stringify(e));
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z"); await page.keyboard.press("Escape"); await pause(150);   // (back, nothing picked)
  // a table's lines and bars go with it as it is dragged
  await page.click('[data-ed="add"][data-v="table"]');
  const at = await inFrame(page, "q:b", 200, 120);
  await page.mouse.click(at.x, at.y); await pause(400);
  await page.keyboard.press("Escape"); await pause(100);
  const tid = await page.evaluate(() => { const r = ED.sels[0], o = r && edObj(r); return o?.t === "table" ? r.id : null; }) ||
              await page.evaluate(() => ED.q.pieces.b.objects.filter(o => o.t === "table").at(-1)?.id);
  await page.evaluate(id => edSelect([{ fk: "q:b", id }]), tid); await page.evaluate(() => edRefresh()); await pause(200);
  const corner = () => page.evaluate(() => { const c = document.querySelector(".ed-tbcorner"); return c && [parseFloat(c.style.left), parseFloat(c.style.top)]; });
  const c0 = await corner(), sb = await page.locator(".ed-selbox").boundingBox();
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await page.mouse.down();
  for (let i = 1; i <= 5; i++) await page.mouse.move(sb.x + sb.width / 2 + 8 * i, sb.y + sb.height / 2 + 6 * i);
  const c1 = await corner();
  await page.mouse.up(); await pause(200);
  check(c0 && c1 && Math.abs(c1[0] - c0[0] - 40) < 6 && Math.abs(c1[1] - c0[1] - 30) < 6, "moving: a table's lines and bars move with it as it is dragged", JSON.stringify([c0, c1]));
  await ctx.close();
}

const ONLY = process.env.ONLY?.split(",");
const run = async (name, f) => { if (!ONLY || ONLY.includes(name)) await f(); };
process.on("uncaughtException", err => { check(false, "a step threw", err.message.split("\n")[0]); });
for (const [name, f] of [["newparts", newParts], ["picking", picking], ["markingroom", markingRoom], ["touch", touch], ["adding", adding], ["typing", typing], ["undotyping", undoTyping], ["turning", turning], ["formulas", formulas], ["tables", tables], ["tablerows", tableRows], ["options", options], ["details", details], ["saving", saving], ["copies", copies], ["storage", storage], ["sources", sources], ["copyneeds", copyNeeds], ["fixes", fixes], ["rulewidths", ruleWidths], ["redraw", redraw], ["hidden", hidden], ["bartools", barTools], ["arrows", arrows], ["mathjax", mathjaxOrder], ["questiontext", questionText], ["spaces", spaces], ["view", view], ["markingrows", markingRows], ["sections", sections], ["unsaved", unsaved], ["moving", moving], ["sameids", sameIds], ["formulaline", formulaLine], ["rename", rename], ["underline", underline], ["skills", skills]]) {
  try { await run(name, f); } catch (err) { check(false, `${name}: a step threw`, err.message.split("\n")[0]); }
}
for (const p of problems) check(false, p);
await browser.close();
close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
