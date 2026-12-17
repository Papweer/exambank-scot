// A question's page: its address, title and head, print, a face failing to load, zoom in place, supplementary sheets
// (text layer, zoom, panning, full screen) and maps, credits, sources and marking principles, what a screen reader is
// told, and parts drawn as printed when some are left out.
import { web, visit, go, until, frames, idle, loadCourse, assert, ABORTED } from "./site.mjs";

const written = page => page.evaluate(() => C.entries.find(e => e.type === "written").id);

web("a question's page draws it, its address opens it again on a reload, its tab names it, and its head has its description, canonical address and scheme's words", { at: "higher-physics/browse" }, async page => {
  const id = await written(page);
  await go(page, ["question", id], () => document.querySelector(".ph-title") && document.querySelector(".main .sheet"));
  await page.reload();
  await until(page, () => C && document.querySelector(".ph-title") && document.querySelector(".main .sheet"));
  const got = await page.evaluate(id => ({ at: location.pathname.endsWith(`/question/${id}`) && state.arg === id, title: document.title === pageTitle() && document.title.startsWith(`${C.title} ${titleOf(C.byId[id])}`),
    d: $('meta[name="description"]').content, lead: `${C.title} ${titleOf(C.byId[id])}: `, c: $('link[rel="canonical"]')?.href, want: `https://${SITE.domain}${addressOf("question", id)}`, s: $(".q-scheme-words")?.textContent || "" }), id);
  assert.ok(got.at && got.title, "its address and title");
  assert.ok(got.d.startsWith(got.lead) && got.d.length > got.lead.length + 20 && got.d.length <= 160, `description: ${got.d}`);
  assert.equal(got.c, got.want);
  assert.ok(got.s.length > 20, "its scheme's words");
});

web("a question's page links the questions before and after it in the papers, oldest first, a paper's parts by their numbers, as its words for search engines do", { at: "n5-history/browse" }, async (page, { base }) => {
  assert.deepEqual(await page.evaluate(() => paperOrder().filter((e, i, o) => i && o[i - 1].source.paper === e.source.paper
    && +o[i - 1].source.section.slice(1) > +e.source.section.slice(1)).map(e => e.id)), [], "each paper's parts in order");
  const [id, want] = await page.evaluate(() => {                      // (the last question of a part: its next is the next part's first)
    const o = paperOrder(), i = o.findIndex((e, i) => o[i + 1]?.source.paper === e.source.paper && o[i + 1].source.section !== e.source.section);
    return [o[i].id, [o[i - 1], o[i + 1]].map(e => addressOf("question", e.id))];
  });
  await go(page, ["question", id], () => document.querySelector(".q-psteps"));
  assert.deepEqual(await page.evaluate(() => $$(".q-psteps a").map(a => new URL(a.href).pathname)), want, "the head's");
  const raw = await (await fetch(`${base}n5-history/question/${id}`)).text();
  assert.deepEqual([...raw.matchAll(/<p><a href="([^"]+)">/g)].map(m => m[1]), want, "the page's words'");
});

web("printed, a question's page is its title and its sheet at its printed size, nothing of the app's, black on white in a dark scheme too", { at: "higher-physics/browse" }, async page => {
  await go(page, ["question", await written(page)], () => document.querySelector(".main .desk .sheet"));
  const printed = () => page.evaluate(() => {
    const s = $(".main .desk .sheet"), shown = el => !!el && getComputedStyle(el).display !== "none";
    return { title: shown($(".ph-title")), sheet: shown(s), size: Math.abs(s.getBoundingClientRect().width / Math.min(PRINT * s._fit.w, PRINT_ROOM.w) - 1) < 0.01,
             app: [".navbar", ".qbar", ".ph-actions", ".side > .panel:not(.q-sheets)"].filter(q => shown($(q))), ink: getComputedStyle($(".app")).color };
  });
  await page.emulateMedia({ media: "print" });
  const light = await printed();
  await page.evaluate(() => { document.documentElement.dataset.scheme = THEMES.dark[0][0]; });
  const dark = await printed();
  assert.deepEqual(light, { title: true, sheet: true, size: true, app: [], ink: "rgb(22, 24, 27)" });
  assert.deepEqual(dark, light);
});

web("a face of the questions' font failing to load stops nothing: the question drawn, and said", { allow: ABORTED }, async page => {
  await page.route(/sqa-font-Bold\.woff2/, r => r.abort());
  const id = "modern_2024_p2_q7";
  await visit(page, `higher-physics/question/${id}`);
  await until(page, () => document.querySelector(".main .sheet") && document.querySelector("#toasts .toast"), null, "the sheet and the toast");
});

web("a screen reader is told a formula as an image named in words, and a figure as a figure", { at: "ah-physics/browse" }, async page => {
  const id = await page.evaluate(async () => { const ids = C.entries.filter(e => e.in_spec !== "no").slice(0, 30).map(e => e.id); await need(ids); return ids.find(id => Object.keys(C.q[id].maths || {}).length); });
  await go(page, ["question", id], () => document.querySelector(".main .sheet .maths[aria-label]"));
  const [role, label] = await page.$eval(".main .sheet .maths[aria-label]", el => [el.getAttribute("role"), el.getAttribute("aria-label")]);
  assert.ok(role === "img" && label.length > 0 && !/\\/.test(label), `${role}: ${label}`);
  await loadCourse(page, "higher-physics");
  await go(page, ["question", "modern_2024_p2_q7"], () => document.querySelector(".main .sheet .group.figure"));   // (its photographs)
  const figs = await page.$$eval(".main .sheet .group.figure", els => els.map(el => `${el.getAttribute("role")}: ${el.getAttribute("aria-label")}`));
  assert.ok(figs.length && figs.every(f => /^img: Figure/.test(f)), figs.join("; "));
});

web("a question's copy that fails, an error or a page cut short, is fetched from the host again", { at: "higher-physics/browse", allow: /^HTTP 404 .*\/question\// }, async page => {
  const id = await written(page);
  for (const bad of [{ status: 404, body: "" }, { status: 200, cut: true }]) {
    let first = true;
    const its = u => u.pathname.endsWith(`/question/${id}`);
    await page.route(its, async route => {
      if (!first) return route.continue();
      first = false;
      if (!bad.cut) return route.fulfill(bad);
      const r = await route.fetch(), text = await r.text();
      return route.fulfill({ response: r, body: text.slice(0, text.indexOf('id="q-data"') + 200) });
    });
    const got = await page.evaluate(id => questionData(C, id, C.files[id]).then(d => !!d.q, e => String(e)), id);
    await page.unroute(its);
    assert.equal(got, true, `${JSON.stringify(bad)}: ${got}`);
  }
});

web("zoom in place: a double click on words selects, not zooms; Ctrl and the wheel over a question zoom it in its frame, not the page, nothing on the page moved; Back to its size", { at: "higher-physics/browse" }, async page => {
  await go(page, ["question", await written(page)], () => document.querySelector(".main .zm-view > .sheet"));
  await page.dblclick(".main .zm-view > .sheet .text .run");
  assert.ok(await page.evaluate(() => !$(".main .zm-view.zm-on") && getSelection().toString().trim().length > 0), "a double click on words: one chosen, no zoom");
  const laid = () => page.evaluate(() => [".main .desk", ".main .zm-view", ".side", ".main .zm-view > .sheet"].map(q => { const el = $(q); return [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]; }));
  const before = await laid();
  const box = await page.locator(".main .zm-view > .sheet").first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 80);
  await page.keyboard.down("Control"); await page.mouse.wheel(0, -300); await page.keyboard.up("Control");
  await until(page, () => document.querySelector(".main .zm-view.zm-on"), null, "zoomed");
  const z = await page.evaluate(() => { const v = $(".main .zm-view"), st = ZS.get(v), r = $(".main .zm-view > .sheet").getBoundingClientRect();
    return { k: st.k, page: visualViewport.scale, across: v.scrollWidth > v.clientWidth, extent: Math.abs(r.width + st.m[0][0] + st.m[0][1] - v.scrollWidth) <= 1 }; });
  assert.ok(z.k > 1.5 && z.page === 1 && z.across && z.extent, JSON.stringify(z));
  assert.deepEqual(await laid(), before, "nothing laid out again");
  await page.click(".main .desk > .zm-reset");
  assert.ok(await page.evaluate(() => !$(".main .zm-view.zm-on") && !$(".main .zm-view > .sheet").style.transform));
});

web("zoomed, the wheel scrolls the question in its frame and a drag moves it both ways, Back to its size held in view at its top right", { at: "higher-physics/browse" }, async page => {
  await go(page, ["question", await written(page)], () => document.querySelector(".main .zm-view > .sheet"));
  const box = await page.locator(".main .zm-view > .sheet").first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 40);
  await page.keyboard.down("Control"); await page.mouse.wheel(0, -400); await page.keyboard.up("Control");
  await until(page, () => document.querySelector(".main .zm-view.zm-on"), null, "zoomed");
  const state = () => page.evaluate(() => { const v = $(".main .zm-view"), r = v.parentElement.getBoundingClientRect(), b = $(".main .desk > .zm-reset").getBoundingClientRect();
    return { across: v.scrollLeft, down: v.scrollTop, page: scrollY, corner: Math.round(r.right - parseFloat(getComputedStyle(v.parentElement).paddingRight) - b.right) === 6 && b.top >= $("#navbar").getBoundingClientRect().bottom && b.bottom <= innerHeight }; });
  const s0 = await state();
  await page.mouse.wheel(0, 200);
  await until(page, top => $(".main .zm-view").scrollTop > top, s0.down, "the frame scrolled");
  const s1 = await state();
  assert.ok(s1.across === s0.across && s1.page === s0.page, `the wheel: down the frame, not across it nor the page: ${JSON.stringify([s0, s1])}`);
  const b = await page.locator(".main .zm-view").first().boundingBox(), x = b.x + b.width / 2, y = Math.min(b.y + b.height / 2, 400);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 120, y - 60, { steps: 6 }); await page.mouse.up();
  const s2 = await state();
  assert.ok(s2.across > s1.across && s2.down > s1.down && s1.corner && s2.corner, `a drag: across and down its frame, Back to its size in view at its top right: ${JSON.stringify([s1, s2])}`);
});

web("an iPad's pinch on a question: the point between the fingers stays put, nothing scrolled while they are down, the frame scrolled to it as they lift; a double tap zooms nothing; back to its size, nothing scrolled across", { at: "higher-physics/browse" }, async page => {
  await go(page, ["question", await written(page)], () => document.querySelector(".main .zm-view > .sheet"));
  const r = await page.evaluate(() => {                    // (as Safari sends it: two touch pointers)
    const v = $(".main .zm-view"), s = $(".main .zm-view > .sheet"), b = s.getBoundingClientRect(), x = b.left + b.width / 2, y = Math.min(b.top + b.height / 2, innerHeight / 2);
    const ptr = (type, id, dx) => s.firstElementChild.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x + dx, clientY: y, bubbles: true, cancelable: true }));
    const f0 = [(x - b.left) / b.width, (y - b.top) / b.height], off = () => { const n = s.getBoundingClientRect(); return Math.hypot(n.left + f0[0] * n.width - x, n.top + f0[1] * n.height - y); };
    ptr("pointerdown", 1, -40); ptr("pointerdown", 2, 40);
    for (let i = 1; i <= 8; i++) { ptr("pointermove", 1, -40 - 10 * i); ptr("pointermove", 2, 40 + 10 * i); }
    const live = { k: ZS.get(v).k, off: off(), scrolled: v.scrollLeft + v.scrollTop + scrollY, on: v.classList.contains("zm-on") };
    ptr("pointerup", 1, -120); ptr("pointerup", 2, 120);
    return { live, off: off(), across: v.scrollLeft, page: scrollY };
  });
  assert.ok(r.live.k > 2 && r.live.off < 2 && r.live.scrolled === 0 && !r.live.on, `while the fingers are down: ${JSON.stringify(r.live)}`);
  assert.ok(r.off < 2 && r.across > 0 && r.page === 0, `as they lift: ${JSON.stringify(r)}`);
  const tap = await page.evaluate(() => {
    const v = $(".main .zm-view"), st = ZS.get(v), s = $(".main .zm-view > .sheet"), b = s.getBoundingClientRect(), at = { clientX: b.left + 30, clientY: Math.max(b.top, 0) + 30, bubbles: true };
    frRest(st);
    s.dispatchEvent(new PointerEvent("pointerdown", { ...at, pointerType: "touch" })); s.dispatchEvent(new MouseEvent("dblclick", at));
    const k = st.k;
    s.dispatchEvent(new PointerEvent("pointerdown", { ...at, pointerType: "mouse" })); s.dispatchEvent(new MouseEvent("dblclick", at));
    const k2 = st.k, across = v.scrollLeft;
    s.dispatchEvent(new MouseEvent("dblclick", at));
    return { k, k2, across, back: st.k, after: v.scrollLeft };
  });
  assert.ok(tap.k === 1 && tap.k2 > 2 && tap.back === 1 && tap.after === 0, `a tap's double: none; a mouse's: in, then back, nothing left scrolled across: ${JSON.stringify(tap)}`);
});

web("a pinch round a question zooms the question, never the page; one started on the page stays the page's", { at: "higher-physics/browse" }, async page => {
  await go(page, ["question", await written(page)], () => document.querySelector(".main .zm-view > .sheet"));
  const zoomed = () => page.evaluate(() => ZS.get($(".main .zm-view")).k);
  const nav = await page.locator("#navbar").boundingBox(), sheet = await page.locator(".main .zm-view > .sheet").boundingBox();
  await page.evaluate(() => { window._noPageZoom = e => e.ctrlKey && e.preventDefault(); addEventListener("wheel", _noPageZoom, { passive: false }); });   // (the
  await page.keyboard.down("Control");                     //  browser's own zoom held off after the site has let it be: the test's layout kept)
  await page.mouse.move(nav.x + nav.width / 2, nav.y + nav.height / 2); await page.mouse.wheel(0, -100);   // (the page's: not taken)
  await page.mouse.move(sheet.x + sheet.width / 2, sheet.y + 60); await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await page.evaluate(() => removeEventListener("wheel", _noPageZoom));
  assert.equal(await zoomed(), 1, "a pinch begun on the page stays the page's over the question");
  const bar = await page.locator(".main .qbar").boundingBox();
  await page.evaluate(() => { pageZoomTill = 0; });         // (a new gesture: the page's one ended)
  await page.keyboard.down("Control"); await page.mouse.move(bar.x + bar.width - 10, bar.y + bar.height / 2); await page.mouse.wheel(0, -300); await page.keyboard.up("Control");
  assert.ok(await zoomed() > 1.5, "Ctrl and the wheel beside the question, in its column: the question zoomed");
  const k = await page.evaluate(() => {                    // (two fingers on its desk, round the question)
    const v = $(".main .zm-view"), desk = v.parentElement, r = desk.getBoundingClientRect(), y = r.top + 8, x = r.left + r.width / 2;
    frRest(ZS.get(v));
    const ptr = (type, id, dx) => desk.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x + dx, clientY: y, bubbles: true, cancelable: true }));
    ptr("pointerdown", 1, -40); ptr("pointerdown", 2, 40); ptr("pointermove", 1, -80); ptr("pointermove", 2, 80); ptr("pointerup", 1, -80); ptr("pointerup", 2, 80);
    return ZS.get(v).k;
  });
  assert.ok(k > 1.5, `a pinch on its desk: the question zoomed (${k})`);
});

web("a supplementary sheet: its words over the page unseen, copied as printed; its pages zoom together, stretched as it goes and made where the pointer is; dragged when zoomed", { at: "n5-graphic-communication/browse" }, async page => {
  const id = await page.evaluate(() => C.entries.find(e => suppsOf(e.id).length).id);
  await go(page, ["question", id], () => document.querySelector(".q-sheets .sp-doc img"));
  await until(page, () => document.querySelector(".q-sheets .sp-text.on .sp-words > span"));
  const [words, colour] = await page.evaluate(() => { const l = $(".q-sheets .sp-text"), r = document.createRange(); r.selectNodeContents(l); getSelection().removeAllRanges(); getSelection().addRange(r);
    const t = getSelection().toString(); getSelection().removeAllRanges(); return [t, getComputedStyle($(".sp-words > span", l)).color]; });
  assert.match(words, /Supplementary sheet \d/i);
  assert.equal(colour, "rgba(0, 0, 0, 0)");
  // (while it goes on, only stretched by a transform, its width and zoom as they were; made once it rests, the point under
  //  the pointer where it was; its zoom shown outside the pages as it goes)
  const live = await page.evaluate(() => {
    const d = $(".q-sheets .sp-doc"), img = $(".sp-page img", d), was = [d.offsetWidth, d._k || 1], at = img.getBoundingClientRect(), box = d.getBoundingClientRect();
    const f = [box.left + 40, box.top + 30], u = [(f[0] - at.left) / at.width, (f[1] - at.top) / at.height];
    docLive(d, f, 1.6); docLive(d, f, 2);
    const zb = d.closest(".sp-frame").querySelector(":scope > .zm-reset"), zr = zb.getBoundingClientRect(), fr = d.closest(".sp-frame").getBoundingClientRect();
    const during = { same: d.offsetWidth === was[0] && (d._k || 1) === was[1], stretched: /scale\(/.test(d.style.transform), shown: !zb.hidden && /200%/.test(zb.textContent) && !d.contains(zb) && Math.abs(zr.width - zb.offsetWidth) < 0.5 && zr.left - fr.left < 10 };
    docSettle(d);
    const r = img.getBoundingClientRect(), moved = Math.hypot(r.left + u[0] * r.width - f[0], r.top + u[1] * r.height - f[1]) < 1.5;
    const made = { k: +d._k.toFixed(3), width: d.style.width, transform: d.style.transform, moved };
    docAt(d, f, 1);
    return { during, made };
  });
  assert.deepEqual(live, { during: { same: true, stretched: true, shown: true }, made: { k: 2, width: "200%", transform: "", moved: true } });
  const doc = await page.locator(".q-sheets .sp-doc").boundingBox();
  await page.mouse.move(doc.x + doc.width / 2, doc.y + 60);
  await page.keyboard.down("Control"); await page.mouse.wheel(0, -300); await page.keyboard.up("Control");
  await until(page, () => { const d = document.querySelector(".q-sheets .sp-doc"); return d._k > 1.5 && !d._live; }, null, "the wheel's zoom made");
  assert.deepEqual(await page.evaluate(() => { const d = $(".q-sheets .sp-doc"); return [d.offsetWidth > d.parentElement.clientWidth * 1.5, !d.closest(".sp-frame").querySelector(":scope > .zm-reset").hidden]; }), [true, true]);
  await idle(page);                                         // (its words fitted after the layout)
  const fit = await page.evaluate(() => { const l = $(".q-sheets .sp-text.on"), w = l.firstChild; return [+w.style.transform.match(/scale\(([\d.]+)\)/)?.[1], l.clientWidth / parseFloat(w.style.width)]; });
  assert.ok(Math.abs(fit[0] - fit[1]) < 0.01, `its words scaled to the page by a transform: ${fit}`);
  const pan = () => page.evaluate(() => { const d = $(".q-sheets .sp-doc"); return [docScroller(d, "x").scrollLeft, docScroller(d, "y").scrollTop, String(getSelection()).length]; });
  const before = await pan();
  await page.mouse.move(doc.x + doc.width / 2, doc.y + 120); await page.mouse.down();
  await page.mouse.move(doc.x + doc.width / 2 - 90, doc.y + 60, { steps: 6 }); await page.mouse.up();
  const after = await pan();
  assert.ok(after[0] > before[0] + 40 && after[1] > before[1] + 20 && !after[2] && await page.evaluate(() => $(".q-sheets .sp-doc").classList.contains("sp-drag")), `dragged, nothing selected: ${before} -> ${after}`);
});

web("Geography: a question marked as a whole prints its mark beside its printed parts; a map drawn from its smaller copy until zoomed past it, zooming to its pixels twice over", { at: "higher-geography/browse" }, async page => {
  const geo = await page.evaluate(() => ({ map: C.entries.find(e => suppsOf(e.id).some(s => s.map))?.id, whole: C.entries.find(e => e.parts.length && !leafParts(e).length)?.id }));
  assert.ok(geo.map && geo.whole, JSON.stringify(geo));
  assert.ok(await page.evaluate(async id => { await need([id]); const q = C.q[id];
    return Object.values(q.pieces).some(p => JSON.stringify(fillSlots(q, p, 1)).includes(`"_fill":{"s":"${q.marks}"`)); }, geo.whole), "its mark in its slot under \"q\"");
  await go(page, ["question", geo.map], () => document.querySelector(".q-sheets .sp-doc img")?.naturalWidth);
  const small = await page.evaluate(() => { const img = $(".q-sheets .sp-doc img"); return [img.currentSrc.includes("-view.jpg"), img.naturalWidth]; });
  const far = await page.evaluate(() => { const d = $(".q-sheets .sp-doc"), r = d.getBoundingClientRect(), want = 2 * d.dataset.px / d.offsetWidth;
    docAt(d, [r.left, r.top], 100); const k = d._k; docAt(d, [r.left, r.top], 1); return { k, want }; });
  assert.ok(far.k > 5 && Math.abs(far.k - far.want) < 0.01, JSON.stringify(far));
  await page.evaluate(() => { $(".q-sheets .sp-doc").style.width = "600%"; });
  await until(page, () => !document.querySelector(".q-sheets .sp-doc img").currentSrc.includes("-view.jpg") && document.querySelector(".q-sheets .sp-doc img").complete);
  const big = await page.evaluate(() => $(".q-sheets .sp-doc img").naturalWidth);
  assert.ok(small[0] && big > small[1] * 2, JSON.stringify([small, big]));
});

web("a question's credits are under it on its page, a line for each part or sheet they name, each credit once", { at: "higher-graphic-communication/question/modern_2024_p1_q1" }, async page => {
  await until(page, () => document.querySelector(".q-credits"));
  const got = await page.evaluate(() => {
    const q = C.q[location.pathname.split("/").pop()], cs = creditsOf(q), refs = [...new Set(cs.map(c => creditRef(c)))];
    const lines = $$(".q-credits p");
    return { lines: lines.length, refs: refs.length, credits: $$(".q-credits p > span").length, all: cs.length,
             named: lines.every((p, i) => (p.querySelector("i")?.textContent || "") === (refs[i] ? `${refs[i]}:` : "")) };
  });
  assert.ok(got.refs > 1 && got.all > got.refs, JSON.stringify(got));
  assert.deepEqual(got, { ...got, lines: got.refs, credits: got.all, named: true });
});

web("History: a question's short sources beside it one after another, not in its drawing, printed under it; its scheme's principles folded over it, Show drawing them", { at: "higher-history/browse" }, async page => {
  const id = await page.evaluate(() => C.entries.find(e => e.sources?.length > 1).id);
  await go(page, ["question", id], () => document.querySelector(".q-sheets .src-desk .sheet") && document.querySelector("#desk .qdraw"));
  await until(page, id => $$(".q-sheets .src-desk .sheet").length === C.byId[id].sources.length, id, "every source drawn");
  const side = await page.evaluate(id => ({ tabs: $$(".q-sheets [data-act=q-sheet]").length, sheets: $$(".q-sheets .src-desk .sheet").length === C.byId[id].sources.length,
    drawn: $("#desk .qdraw").children.length === Object.keys(C.q[id].pieces).filter(k => !k.startsWith("source:")).length }), id);
  assert.deepEqual(side, { tabs: 0, sheets: true, drawn: true });
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.evaluate(() => $$(".q-sheets .src-desk .sheet").filter(s => s.getBoundingClientRect().height > 0).length), await page.evaluate(id => C.byId[id].sources.length, id), "printed, its sources");
  await page.emulateMedia({ media: null });
  await page.evaluate(() => $('[role=tab][data-v="scheme"]').click());
  await until(page, () => document.querySelector(".scheme-sheet [data-act=q-principles]"));
  const rows = () => page.evaluate(() => $$(".scheme-sheet [data-piece]").map(p => p.dataset.piece));
  const shut = await rows();
  await page.click(".scheme-sheet [data-act=q-principles]");
  await until(page, () => document.querySelector(".scheme-sheet [data-piece^='principle:']"));
  const open = await rows();
  assert.ok(!shut.some(k => k.startsWith("principle:")) && open[0].startsWith("principle:"), JSON.stringify({ shut, open }));
  assert.deepEqual(open.filter(k => !k.startsWith("principle:")), shut);
});

web("parts left out are cut as printed: a label printed on a cut part's line or scheme row goes to the next part's, in its own column", { at: "higher-chemistry/browse" }, async page => {
  // (old Higher Chemistry 2013 P2 Q7: "(b) (i) How many …", (b)(i) off the course; 2022 P2 Q5's scheme's label column)
  const lead = await page.evaluate(async () => {
    const id = "old_higher_2013_p2_q7", e = C.byId[id]; await need([id]);
    const keep = browseKeep(e), text = el => el.textContent.replace(/\s+/g, " ");
    const q = drawQuestion(C.q[id], { keep, cut: partsCut(e) }).el;
    return { q: text(q), cut: q.querySelector(".q-cut-show")?.dataset.labels, ms: text(drawScheme(C.q[id], keep, { cut: partsCut(e) }).el) };
  });
  assert.ok(!lead.q.includes("hydrogen atoms") && lead.cut === "b.i" && /\(b\) ?\(ii\) ?Phenylethanal/.test(lead.q) && /\(b\) ?\(ii\)/.test(lead.ms), JSON.stringify(lead));
  const col = await page.evaluate(async () => {
    const id = "modern_2022_p2_q5", e = C.byId[id]; await need([id]);
    const keep = keptParts(e, leafParts(e).map(p => p.label).filter(l => l !== "b.i" && l !== "b.ii")), s = drawScheme(C.q[id], keep, { cut: partsCut(e) });
    return [...s.el.querySelector('[data-piece="b.iii"]').querySelectorAll(".cell")].map(c => [parseFloat(c.style.left), c.textContent.trim()]).filter(([, t]) => /^\((b|iii)\)$/.test(t));
  });
  assert.ok(col.length === 2 && col[0][1] === "(b)" && col[1][1] === "(iii)" && col[0][0] < col[1][0], JSON.stringify(col));
  await loadCourse(page, "ah-chemistry");                      // (old AH Chemistry 2011 Q5: "(b) (i)" in one row)
  const row = await page.evaluate(async () => {
    const id = "old_ah_2011_p2_q5"; await need([id]);
    const keep = C.byId[id].parts.filter(p => p.label !== "b.i").map(p => p.label), d = drawScheme(C.q[id], keep, { cut: partsCut(C.byId[id]) });
    document.body.appendChild(d.el);
    const words = d.el.querySelector('[data-piece="b.ii"]')?.innerText.replace(/\s+/g, " ");
    d.el.remove();
    return { cut: d.el.querySelector(".q-cut-show")?.dataset.labels, words };
  });
  assert.ok(/\(b\)/.test(row.words || "") && /\(ii\)/.test(row.words || "") && row.cut === "b.i", JSON.stringify(row));
});

web("a part printed in another's frame or marked in another's row, kept alone, draws that frame or row whole", { at: "higher-computing-science/browse" }, async page => {
  // (2021 Q8's (b) put in (a)'s piece as the converter merges one; old Higher Chemistry 2007 Q12's (a)(ii) in (a)(i)'s row)
  const piece = await page.evaluate(async () => {
    await need(["modern_2021_p1_q8"]);
    const q = structuredClone(C.q.modern_2021_p1_q8), a = q.pieces.a, b = q.pieces.b, words = keep => drawQuestion(q, { keep }).el.textContent;
    a.objects.push(...b.objects.map(o => ({ ...o, y: (o.y || 0) + a.h })));
    a.h += b.h;
    q.pieces.b = { same: "a" };
    return { alone: words(["b"]), both: words(["a", "b"]), kept: Object.keys(trimmed(q, new Set(["b"])).pieces).sort().join() };
  });
  assert.ok(piece.kept === "a,b,stem" && piece.alone === piece.both && /\(b\)/.test(piece.alone), JSON.stringify(piece).slice(0, 300));
  await loadCourse(page, "higher-chemistry");
  const row = await page.evaluate(async () => {
    await need(["old_higher_2007_p2_q12"]);
    const q = C.q.old_higher_2007_p2_q12, words = k => drawScheme(trimmed(q, new Set([k]))).el.textContent;
    return { same: q.ms["a.ii"].same, i: words("a.i"), ii: words("a.ii") };
  });
  assert.ok(row.same === "a.i" && row.i === row.ii && /\(ii\)/.test(row.ii), JSON.stringify(row).slice(0, 300));
});

web("a working space inside a part (Higher Computing Science 2026 Q2(a)) is closed on the question's page, its note with it", { at: "higher-computing-science/question/modern_2026_p1_q2" }, async page => {
  await until(page, () => document.querySelector(".piece"));
  assert.ok(await page.evaluate(() => C.q.modern_2026_p1_q2.pieces.a.spaces?.[0]?.note != null), "the question has one");
  assert.ok(!(await page.$$eval(".piece", els => els.some(e => /Space for working/.test(e.textContent)))));
});

web("material that only sets the scene is a closed tab, named; a dated question says so over its question and scheme; the states of a question's parts", { at: "n5-history/browse" }, async page => {
  // (fields of courses still to come, on a made-up question until they are exported: a case study's name, `material`, a dated note)
  const id = await page.evaluate(async () => {
    const e = C.entries.find(x => x.sources?.length === 1), q = (await need([e.id]), C.q[e.id]);
    q.pieces["source:case"] = q.pieces[`source:${e.sources[0]}`];
    delete q.pieces[`source:${e.sources[0]}`];
    Object.assign(e, { sources: ["case"], material: "context", dated_note: "The law on this has changed." });
    B.preview = e.id; B.previewTab = "question"; render();
    return e.id;
  });
  await until(page, () => document.querySelector(".b-modal .sheet"));
  await idle(page);
  assert.deepEqual(await page.evaluate(() => ({ aside: $$(".b-pv-sheets").length, tab: $('[data-act="side-tab"]')?.textContent.trim(), dated: $(".b-modal .q-dated")?.textContent })),
                   { aside: 0, tab: "Case study", dated: "The law on this has changed." });
  await page.evaluate(id => { B.previewTab = "scheme"; sideOpened = null; render(); return need([id]); }, id);
  await until(page, () => document.querySelector(".b-modal .desk .sheet") && document.querySelector(".b-modal .q-dated"), null, "the scheme's dated note");
  assert.ok(await page.evaluate(id => !!drawScheme({ ...C.q[id], principles: undefined }).dated, id), "where its course prints no principles too");
  await page.evaluate(id => { B.preview = null; go("question", id); }, id);
  await until(page, () => document.querySelector("#desk .sheet"));
  assert.ok(await page.evaluate(() => !$(".q-sheets") && !!$('.qbar [data-act="side-tab"]') && !$(".layout.with-sheets")), "its page has the tab, the panel closed");
  assert.deepEqual(await page.evaluate(id => {
    const e = C.byId[id], was = [e.parts, e.material];
    delete e.material;
    const open = !sidesOf(id)[0].closed;
    e.parts = [{ label: "a", marks: 1, material: "uses" }, { label: "b", marks: 1, material: "context" }, { label: "c", marks: 1 }];
    const shows = keep => { const s = sidesOf(id, keep); return s.length ? (s[0].closed ? "closed" : "open") : "none"; };
    const got = [null, ["a"], ["b"], ["c"], ["b", "c"], ["a", "b"]].map(shows);
    [e.parts, e.material] = was;
    return { open, got, names: [sourcesName(["1", "2", "3"]), sourcesName(["1"]), sourcesName(["case", "1"])] };
  }, id), { open: true, got: ["open", "open", "closed", "none", "closed", "open"], names: ["Sources 1, 2 and 3", "Source 1", "Case study, Source 1"] });
});

web("a real course's material labels reach the page (Higher Environmental Science's source booklet); a sheet's acknowledgements show under it", { at: "higher-environmental-science/browse" }, async page => {
  const got = await page.evaluate(() => {
    const shows = (id, keep) => { const s = sidesOf(id, keep); return s.length ? (s[0].closed ? "closed" : "open") : "none"; };
    const one = m => C.entries.find(e => !e.parts.length && e.material === m), mixed = C.entries.find(e => e.parts.some(p => p.material === "context") && e.parts.some(p => p.material === "helps"));
    const of = m => mixed.parts.filter(p => p.material === m).map(p => p.label);
    return [shows(one("context").id), shows(one("uses").id), shows(mixed.id, of("context")), shows(mixed.id, of("helps"))];
  });
  assert.deepEqual(got, ["closed", "open", "closed", "open"]);
  assert.match(await page.evaluate(() => html(sheetPages(suppsOf("modern_2019_p1_q1")[0])).textContent), /Source A.*Ordnance Survey/);
});
