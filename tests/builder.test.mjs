// The paper builder: a new paper, Exam pages, its booklets drawn in view first, its tools, Undo and Redo, covers, views,
// Print and its PDFs, a share link, saving and keeping, Rename, answer spaces, zoom and an iPad's pinch.
import { web, go, until, frames, idle, centre, assert, openContext } from "./site.mjs";
import fs from "node:fs";

// a paper of 8 multiple-choice and 4 short written questions of the course open, as the exam has its sheets
const paper = page => page.evaluate(() => { const on = C.entries.filter(e => e.in_spec !== "no");
  state.basket = [...on.filter(e => e.type === "mcq").slice(0, 8), ...on.filter(e => e.type === "written" && e.marks <= 10).slice(0, 4)].map(e => e.id);
  go("build"); bdApply({ sheets: Object.fromEntries(C.sheets.map(s => [s.id, !s.separate])) }); });
const built = async page => { await until(page, () => document.querySelectorAll(".bd-book .bd-page").length > 1, null, "the paper drawn"); await idle(page); };
const resize = async (page, width, height) => { await page.setViewportSize({ width, height }); await frames(page); };

web("the builder starts on an empty paper, never saved; at 360 px every button has a name, and a zero count's chip reads at 4.5:1 in every scheme", { at: "higher-physics/build" }, async page => {
  await until(page, () => document.querySelector(".bd-canvas .empty"));
  assert.ok(await page.evaluate(() => !state.basket.length && !bdPaperList().length), "no paper");
  assert.match(await page.textContent(".bd-saveline"), /Unsaved/);
  await resize(page, 360, 800);
  assert.deepEqual(await page.evaluate(() => $$("button").filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== "hidden")
    .filter(b => !(b.getAttribute("aria-label") || b.innerText || b.title || "").trim()).map(b => b.dataset.act || b.className)), [], "buttons with no name");
  assert.deepEqual(await page.evaluate(() => TH_ALL.filter(([, id]) => ["base", "mantle"].some(k => thContrast(TH_PAL[id].subtext0, TH_PAL[id][k]) < 4.5)).map(t => t[1])), [], "schemes too dim");
});

web("a new paper is a test (no covers, sheets or exam pages); Exam pages ticks them at once, one left out shows −, a tick brings them all", { at: "higher-physics/browse" }, async page => {
  await page.evaluate(() => { state.basket = C.entries.filter(e => e.in_spec !== "no" && e.type === "written").slice(0, 3).map(e => e.id); go("build"); });
  await until(page, () => document.querySelector(".bd-book .bd-page"));
  const exam = () => page.evaluate(() => { const box = $("[data-bd-exam]"), [n, of] = $(".bd-examfold .bd-link").textContent.match(/\d+/g).map(Number); return { on: box.checked, mixed: box.indeterminate, n, of }; });
  assert.deepEqual(await page.evaluate(() => ({ first: $(".bd-page").dataset.kind, firstQ: !!$(".bd-page .bd-block[data-first]"), sheets: $$('.bd-page:is([data-kind="sheet"], [data-kind="cover"])').length })),
                   { first: "questions", firstQ: true, sheets: 0 });
  const none = await exam();
  assert.ok(!none.on && !none.mixed && none.n === 0 && none.of > 1, JSON.stringify(none));
  await page.click(".bd-exam > .bd-setrow > .check");
  await until(page, () => document.querySelector('.bd-page[data-kind="cover"]'));
  assert.deepEqual(await exam(), { on: true, mixed: false, n: none.of, of: none.of });
  if (!(await page.isVisible(".bd-exampieces"))) await page.click(".bd-examfold");
  await page.click('.bd-exampieces .check:has([data-bd-set="cover"])');
  assert.deepEqual(await exam(), { on: false, mixed: true, n: none.of - 1, of: none.of });
  await page.click(".bd-exam > .bd-setrow > .check");
  assert.deepEqual({ ...await exam(), cover: await page.evaluate(() => BD.L.cover) }, { on: true, mixed: false, n: none.of, of: none.of, cover: true });
});

web("with Exam pages, booklets of whole folded sheets; a change draws the questions in view at once and the rest after, then every page as if drawn at once", { at: "higher-physics/browse" }, async page => {
  await paper(page);
  await page.evaluate(() => bdApply(BD_EXAM));             // (its blank pages for booklet printing among them)
  await built(page);
  assert.deepEqual(await page.$$eval(".bd-book", els => els.map(b => b.querySelectorAll(".bd-page").length % 4)), [0, 0], "two booklets, whole sheets");
  const drawn = () => page.evaluate(() => $$(".bd-book .bd-page").map(p => p.outerHTML.replace(/blob:[^"]+/g, "blob:")).join("\n"));
  const first = await page.evaluate(async () => { scrollTo(0, 0); redraw(); await Promise.resolve();
    const blocks = $$(".bd-book .bd-block:not(.bd-space)"), done = blocks.filter(w => w.firstElementChild);
    return { now: done.length > 0, top: !!$(".bd-book .bd-block:not(.bd-space)")?.firstElementChild, later: BD.later.length > 0, all: done.length + BD.later.length === blocks.length }; });
  assert.deepEqual(first, { now: true, top: true, later: true, all: true });
  await until(page, () => !BD.later.length);
  const later = await drawn();
  await page.evaluate(() => { BD.eager = true; redraw(); });
  const eager = await drawn();
  await page.evaluate(() => { BD.eager = false; redraw(); });
  assert.ok(later === eager, "drawn later as at once");
});

web("the builder's tools: a toast clear of its zoom, a question's tools on its page (named icons where narrow), Undo and Redo in the site's bar but on a phone, Add questions under the end mark", { at: "higher-physics/browse" }, async page => {
  await paper(page);
  await built(page);
  const clear = () => page.evaluate(() => { toast("Removed question 3", () => {}); const t = $$(".toast").at(-1).getBoundingClientRect(), f = $(".bd-corner").getBoundingClientRect();
    return t.bottom <= f.top || t.top >= f.bottom; });
  assert.ok(await clear(), "a toast clear of the zoom, on a desktop");
  await resize(page, 390, 844);
  assert.ok(await clear(), "and a phone");
  await resize(page, 1400, 900);
  const tools = () => page.evaluate(() => {
    const id = paperItems().written[0], first = $(`.bd-block[data-item="${id}"][data-first]`);
    first.scrollIntoView({ block: "center" }); BD.hov = id; bdTools();
    const q = $(".bd-qtools"), t = q.getBoundingClientRect(), pg = first.closest(".bd-page").getBoundingClientRect();
    const out = { inside: t.left >= pg.left && t.right <= pg.right, narrow: q.classList.contains("narrow"), named: $$(".btn", q).every(b => b.textContent.trim()) };
    BD.hov = null; bdTools();
    return out;
  });
  assert.deepEqual(await tools(), { inside: true, narrow: false, named: true });
  await resize(page, 1024, 768);
  await page.evaluate(() => { BD.layOpen = true; redraw(); });
  await frames(page);
  assert.deepEqual(await tools(), { inside: true, narrow: true, named: true }, "at 1024 px with Layout open");
  await page.evaluate(() => { BD.layOpen = false; redraw(); });
  await resize(page, 1400, 900);
  const bar = () => page.evaluate(() => Object.fromEntries($$("#nb-tools [data-act='bd-undo']").map(b => [b.dataset.d, !b.disabled])));
  const was = await page.evaluate(() => BD.L.edges);
  await page.evaluate(() => bdApply({ edges: !BD.L.edges }));
  assert.equal((await bar())["-1"], true, "Undo ready");
  await page.click('#nb-tools [data-d="-1"]');
  assert.deepEqual([await page.evaluate(() => BD.L.edges), (await bar())["1"]], [was, true], "undone, Redo ready");
  await resize(page, 390, 844);
  assert.deepEqual(await bar(), {}, "none on a phone");
  await resize(page, 1400, 900);
  assert.ok(await page.evaluate(() => { const slot = $(".bd-page > .bd-addslot[data-act='bd-addq']"), mark = $$(".bd-endmark").at(-1);
    return !!slot && !$(".bd-scroll > .bd-addslot") && slot.parentElement === mark.closest(".bd-page") && slot.getBoundingClientRect().top > mark.getBoundingClientRect().bottom; }), "Add questions under the end mark");
  assert.ok(await page.evaluate(() => { const b = $(".bd-contents .bd-addtop[data-act='bd-addq']"); return b === $(".bd-contents .panel-body > :first-child") && b.classList.contains("primary"); }), "and first in the contents, solid");
  await page.evaluate(() => $(".bd-page > .bd-addslot").scrollIntoView({ block: "center" }));
  await page.click(".bd-page > .bd-addslot");
  await until(page, () => state.adding && state.page === "browse");
});

web("the covers carry the notice; an answer booklet's grey edges as printed, an option in Layout; the course picker stays open as a level is chosen", { at: "higher-physics/browse" }, async page => {
  await paper(page);
  await page.evaluate(() => bdApply(BD_EXAM));
  await built(page);
  const notices = await page.$$eval(".bd-page[data-kind='cover'] .bd-notice", els => els.map(e => /Qualifications Scotland/.test(e.textContent) && !/practice/i.test(e.textContent)));
  assert.ok(notices.length === (await page.$$eval(".bd-book", b => b.length)) && notices.every(Boolean), JSON.stringify(notices));
  const edges = () => page.evaluate(() => document.querySelectorAll(".bd-ab .bd-edge, .bd-edge").length);
  assert.ok(await edges() > 0 && await page.$('[data-bd-set="edges"]'), "edges, and the option");
  await page.evaluate(() => bdApply({ edges: false }));
  await until(page, () => !document.querySelector(".bd-edge"), null, "no edges");
  await page.click('[data-act="course-menu"]');
  await page.click('.pop [data-act="cp-level"]:not([aria-selected="true"])');
  assert.ok(await page.$(".pop.cp"), "the picker still open");
});

web("views: two pages across both in view; one switch over the pages for each booklet and the marking scheme, which carries its note; the cover editor opens", { at: "higher-physics/browse" }, async page => {
  await paper(page);
  await page.evaluate(() => bdApply(BD_EXAM));
  await built(page);
  await page.evaluate(() => { BD.zoom = 1; bdFit(); });   // (from a zoom set by hand)
  await page.click('[data-act="bd-view"][data-v="spread"]');
  await until(page, () => document.querySelector('.bd-sheets[data-view="spread"]'));
  assert.ok(await page.evaluate(() => { const [a, b] = $$(".bd-sheets .bd-page"), c = $(".bd-canvas").getBoundingClientRect(), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    return Math.abs(ra.top - rb.top) < 1 && rb.left > ra.right && rb.right <= c.right; }), "side by side, in view");
  await page.click('[data-act="bd-view"][data-v="column"]');
  await until(page, () => document.querySelector('.bd-sheets[data-view="column"]'));
  assert.deepEqual(await page.evaluate(() => $$(".bd-head .bd-jump button").map(b => b.textContent)), ["Question paper", "Answer booklet", "Marking scheme"]);
  await page.click('.bd-jump [data-v="ms"]');
  await until(page, () => document.querySelectorAll(".bd-mspage").length > 1);
  assert.ok(await page.evaluate(() => /Qualifications Scotland/.test($(".bd-msnote").textContent) && $('.bd-jump [data-v="ms"]').getAttribute("aria-selected") === "true"));
  await page.click('.bd-jump [data-v="1"]');
  await until(page, () => document.querySelector(".bd-page[data-kind='cover']"));
  await idle(page);
  await page.click(".bd-page[data-kind='cover']");
  await until(page, () => document.querySelectorAll(".cv-tabs button").length === 3, null, "the cover editor");
});

web("Print lists the documents by name; the print view is every page of them on A4, nothing else printed; Download PDF one file of its pages, A4, in the site's fonts embedded, its words there", { at: "higher-physics/browse" }, async page => {
  await paper(page);
  await page.evaluate(() => bdApply(BD_EXAM));
  await built(page);
  await page.click('[data-act="bd-printwin"]');
  assert.deepEqual(await page.$$eval(".bd-printlist .check-label b", els => els.map(e => e.textContent)), ["Question paper", "Answer booklet", "Marking scheme"]);
  const printed = await page.evaluate(() => {                 // (each sheet A4 at 96 px an inch)
    const view = bdPrintView(BD.docs), sheets = $$(".pv-sheet", view).map(s => s.getBoundingClientRect());
    return { sheets: sheets.length, pages: BD.docs.reduce((n, d) => n + bdDocCount(d), 0), a4: sheets.every(r => Math.abs(r.width - 793.7) < 0.5 && Math.abs(r.height - 1122.5) < 0.5) };
  });
  assert.ok(printed.sheets === printed.pages && printed.a4, JSON.stringify(printed));
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.evaluate(() => [...document.body.children].filter(el => getComputedStyle(el).display !== "none").map(el => el.id || el.tagName).join()), "printview");
  await page.emulateMedia({ media: null });
  await page.evaluate(() => $("#printview")?.remove());
  const left = [];
  page.on("console", m => { if (/The PDF leaves out/.test(m.text())) left.push(m.text()); });
  await page.click('[data-act="bd-pdffiles"][data-v="one"]');
  const words = await page.evaluate(() => { const v = bdPrintView(BD.docs.slice(0, 1), true), t = v.querySelector(".pv-sheet").innerText; v.remove(); return [...new Set(t.match(/[A-Za-z]{4,}/g))]; });
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.click('[data-act="bd-pdfgo"]')]);
  const mupdf = await import("mupdf"), doc = mupdf.Document.openDocument(fs.readFileSync(await file.path()), "application/pdf"), fonts = new Set();
  const a4 = [...Array(doc.countPages()).keys()].every(k => { const p = doc.loadPage(k), [x0, y0, x1, y1] = p.getBounds();
    p.getObject().get("Resources").get("Font").forEach(f => { const d = f.get("DescendantFonts").get(0).get("FontDescriptor");
      fonts.add(`${f.get("BaseFont").asName().replace(/-\d+$/, "")}${d.get("FontFile2").isNull() ? " (not embedded)" : ""}`); });
    return Math.round(x1 - x0) === 595 && Math.round(y1 - y0) === 842; });
  const text = doc.loadPage(0).toStructuredText().asText();
  assert.deepEqual({ pages: doc.countPages(), a4, fonts: [...fonts].filter(f => !/^sqa-[a-z]+-\w+$/.test(f)), lost: words.filter(w => !text.includes(w)), left, name: file.suggestedFilename() },
                   { pages: printed.pages, a4: true, fonts: [], lost: [], left: [], name: `${await page.evaluate(() => BD.title)}.pdf` });
  await until(page, () => !document.querySelector(".bd-printwin"));
});

web("Chromium's print to PDF: the print view's sheets as A4 pages, in the site's own fonts only", { at: "higher-physics/browse", browser: "chromium" }, async page => {
  await paper(page);
  await built(page);
  await page.click('[data-act="bd-printwin"]');
  const pages = await page.evaluate(() => { bdPrintView(BD.docs); return BD.docs.reduce((n, d) => n + bdDocCount(d), 0); });
  const mupdf = await import("mupdf"), doc = mupdf.Document.openDocument(await page.pdf({ preferCSSPageSize: true }), "application/pdf"), fonts = new Set();
  const sizes = [...Array(doc.countPages()).keys()].map(k => { const p = doc.loadPage(k), [x0, y0, x1, y1] = p.getBounds();
    p.getObject().get("Resources").get("Font").forEach(f => fonts.add(f.get("BaseFont").asName().replace(/^[A-Z]{6}\+/, "")));
    return Math.round(x1 - x0) === 595 && Math.round(y1 - y0) === 842; });
  assert.deepEqual({ pages: sizes.length, a4: sizes.every(Boolean), other: [...fonts].filter(f => !/^sqa-/.test(f)) }, { pages, a4: true, other: [] });
});

web("a share link opens the same paper with its cover as changed in another browser; Save saves it, and after a reload the saved paper and the paper in hand are as saved; Rename names it", { at: "higher-physics/browse" }, async page => {
  await paper(page);
  await built(page);
  await page.evaluate(() => { CV.words.line = "Prelim"; });
  await page.click('[data-act="bd-share"]');
  const link = await page.$eval(".bd-sharewin .share-link input", el => el.value), items = await page.evaluate(() => paperItems().all.join());
  const other = await openContext();                         // (a browser of its own: nothing in hand to ask about first)
  try {
    await other.page.goto(link);
    await until(other.page, ids => document.querySelector(".bd-page") && paperItems().all.join() === ids, items, "the same paper");
    await until(other.page, () => CV.words.line === "Prelim", null, "its cover's words");
    assert.deepEqual(other.problems(), []);
  } finally { await other.ctx.close(); }
  await page.evaluate(() => { CV.words.line = CV_WORDS.line; });
  await page.click('.bd-sharewin [data-act="bd-shareclose"]');
  await page.click('[data-act="bd-save"]');
  assert.match(await page.textContent(".bd-saveline"), /Saved just now/);
  const saved = await page.evaluate(async () => { await bdKeepNow(); return paperItems().all.join(); });
  await page.reload();
  await built(page);
  assert.ok(await page.evaluate(ids => paperItems().all.join() === ids && bdPaperList().length === 1, saved), "the paper as saved");
  assert.match(await page.textContent(".bd-saveline"), /Saved/);
  await page.click('[data-act="bd-papers"]');
  await page.click('.pop [data-act="bd-rename"]');
  await page.fill("#bd-rename", "Waves test");
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => BD.title), "Waves test");
  assert.match(await page.textContent(".bd-pname"), /Waves test/);
});

web("a change not saved is kept soon after, and said to be not saved after a reload", { at: "higher-physics/browse", clock: true }, async page => {
  await paper(page);
  await built(page);
  await page.click('[data-act="bd-save"]');
  const n = await page.evaluate(async () => { await bdKeepNow(); toggleBasket(state.basket[0]); return state.basket.length; });
  await page.clock.fastForward(600);                         // (kept soon after a change)
  await until(page, () => !bdKeepTimer && bdSig() === bdKeptSig, null, "kept");
  await page.reload();
  await until(page, () => C && document.querySelectorAll(".bd-book .bd-page").length > 1);
  assert.equal(await page.evaluate(() => state.basket.length), n);
  assert.match(await page.textContent(".bd-saveline"), /Unsaved/);
});

web("a change not saved is kept when the page is left at once after it, before its keeping's timer", { at: "higher-physics/browse", clock: true }, async page => {
  await paper(page);
  await built(page);
  const n = await page.evaluate(async () => { await bdKeepNow(); return state.basket.length - 1; });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));   // (the clock held: bdKeepSoon's 500 ms never comes)
  await page.evaluate(() => toggleBasket(state.basket[0]));
  await page.reload();                                       // (leaving hides the page, which keeps it: bdKeepNow)
  await until(page, () => C && document.querySelectorAll(".bd-book .bd-page").length > 1);
  assert.equal(await page.evaluate(() => state.basket.length), n);
});

web("a question's ⋯ has its answer spaces, changed from the keyboard; with no answer space no answer grid is named and no extra pages come", { at: "higher-physics/browse" }, async page => {
  await paper(page);
  await built(page);
  const spaced = await page.evaluate(() => state.basket.find(id => document.querySelector(`.bd-space[data-item="${id}"]`)));
  await idle(page);
  await page.focus(`.bd-crow[data-id="${spaced}"]`);
  await page.keyboard.press("Tab");                          // (the row's ⋯, shown while the row has the focus)
  await page.keyboard.press("Enter");
  await until(page, () => document.activeElement?.closest(".pop") && document.querySelector('.pop [data-act="bd-spaces"]'), null, "the row's ⋯ menu, focused");
  await page.focus('.pop [data-act="bd-spaces"]');
  await page.keyboard.press("Enter");
  await until(page, () => document.querySelector(".bd-sprows .bd-sprow"));
  const lines = await page.evaluate(() => $(".bd-sprow .bd-slabel").textContent);
  await page.focus('.bd-sprow [data-act="bd-sp"][data-d="1"]');
  await page.keyboard.press("Enter");
  await until(page, b => document.querySelector(".bd-sprow .bd-slabel")?.textContent !== b, lines, "the space changed");
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.d), "1", "the focus kept");
  await page.click('#layer [data-dlg="0"]');
  assert.deepEqual(await page.evaluate(() => { BD.L.space = false; const books = bdBooklets(false), out = { grid: books.map(b => bdNameOf(b.def)).filter(n => /Answer grid/.test(n)), extra: books.some(b => b.pages.some(p => p.kind === "extra")) }; BD.L.space = true; return out; }),
                   { grid: [], extra: false });
});

web("a space dragged past the room under its question goes to its page's foot, the parts after it to the next page; New page shown pressed while on", { at: "higher-chemistry/browse" }, async page => {
  const id = await page.evaluate(() => { const e = C.entries.find(x => x.type === "written" && x.in_spec === "yes" && leafParts(x).length >= 3 && x.marks <= 8);
    state.basket = [e.id]; go("build"); return e.id; });
  await until(page, id => document.querySelector(`.bd-space[data-item="${id}"]`), id);
  await idle(page);
  const key = await page.evaluate(id => `${id}|${leafParts(C.byId[id])[0].label}`, id);
  const before = await page.evaluate(k => { scrollBy(0, bdSpaceEl(k).getBoundingClientRect().top - 140);   // (room under it to drag)
    return { under: bdUnder(k), room: bdSpaceRoom(k), z: BD.z, page: $$(".bd-page").indexOf(bdSpaceEl(k).parentElement) }; }, key);
  const sp = await page.evaluate(k => { const r = bdSpaceEl(k).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(20, r.height / 2) }; }, key);
  await page.mouse.move(sp.x, sp.y); await page.mouse.move(sp.x + 2, sp.y + 1);   // (pointed at: its tools shown)
  await until(page, () => document.querySelector(".bd-stools:not([hidden]) .bd-shandle"), null, "the space's handle");
  const h = await centre(page, ".bd-stools .bd-shandle");
  await page.mouse.move(h.x, h.y); await page.mouse.down();
  await page.mouse.move(h.x, h.y + (before.under + 60) * before.z, { steps: 8 }); await page.mouse.up();
  await until(page, () => !document.body.classList.contains("bd-resizing"), null, "the drag ended");
  await frames(page); await idle(page);                    // (the pages drawn again a frame after the release)
  const after = await page.evaluate(([k, id]) => {
    const pages = $$(".bd-page"), next = leafParts(C.byId[id])[1].label, of = el => pages.indexOf(el.closest(".bd-page"));
    return { brk: BD.pbreaks.has(k), space: of(bdSpaceEl(k)), first: of($(`.bd-block[data-item="${id}"][data-first]`)), next: of($(`.bd-space[data-item="${id}"][data-part="${next}"]`)) };
  }, [key, id]);
  assert.ok(before.room > before.under, JSON.stringify(before));
  assert.deepEqual(after, { brk: true, space: before.page, first: before.page, next: before.page + 1 });
  assert.deepEqual(await page.evaluate(id => { const b = () => (BD.hov = id, bdTools(), $('.bd-qtools [data-act="bd-break"]').getAttribute("aria-pressed"));
    const off = b(); BD.breaks.add(id); render(); const on = b(); BD.breaks.delete(id); BD.hov = null; render(); return [off, on]; }, id), ["false", "true"]);
});

web("the builder's pages zoom with Ctrl and the wheel about the pointer; an iPad's pinch stretches them about the fingers, nothing scrolled until a finger lifts", { at: "higher-physics/browse" }, async page => {
  await paper(page);
  await built(page);
  await page.evaluate(() => { BD.zoom = null; bdFit(); scrollBy(0, $(".bd-sheets").getBoundingClientRect().top - 150); });
  const sb = await page.locator(".bd-sheets").first().boundingBox(), at = [sb.x + sb.width * 0.4, 300];
  const pt = () => page.evaluate(([x, y]) => { const r = $(".bd-sheets").getBoundingClientRect(); return [(x - r.left) / BD.z, (y - r.top) / BD.z, BD.z / PRINT]; }, at);
  const z0 = await pt();
  await page.mouse.move(...at);
  await page.keyboard.down("Control"); await page.mouse.wheel(0, -200); await page.keyboard.up("Control");
  await until(page, z => BD.z / PRINT > z * 1.3, z0[2], "zoomed");
  const z1 = await pt();
  assert.ok(Math.abs(z1[0] - z0[0]) < 1 && Math.abs(z1[1] - z0[1]) < 1, `about the pointer: ${z0} -> ${z1}`);
  await page.mouse.move(5, 5);
  await page.evaluate(() => { BD.zoom = null; bdFit(); scrollBy(0, $(".bd-sheets").getBoundingClientRect().top - 150); });
  const p0 = await pt();
  const still = await page.evaluate(([x, y]) => {           // (as Safari sends it: two touch pointers, and gesture events with no point)
    const el = document.elementFromPoint(x, y);
    const ptr = (type, id, dx) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x + dx, clientY: y, bubbles: true, cancelable: true }));
    const gest = (type, scale) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { scale }));
    ptr("pointerdown", 1, -40); ptr("pointerdown", 2, 40); gest("gesturestart", 1);
    const scrolls = () => [scrollY, $(".bd-scroll").scrollLeft, BD.z].join(), before = scrolls();
    for (let i = 1; i <= 8; i++) { ptr("pointermove", 1, -40 - 5 * i); ptr("pointermove", 2, 40 + 5 * i); gest("gesturechange", (80 + 10 * i) / 80); }
    const during = scrolls();
    ptr("pointerup", 1, -80); ptr("pointerup", 2, 80); gest("gestureend", 2);
    return during === before;
  }, at);
  const p1 = await pt();
  assert.ok(still && p1[2] > p0[2] * 1.5 && Math.abs(p1[0] - p0[0]) < 1 && Math.abs(p1[1] - p0[1]) < 1, JSON.stringify({ still, p0, p1 }));
});
