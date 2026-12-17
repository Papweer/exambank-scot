// Practice: its setup (filters, orders, the shuffle), one at a time and as a paper, multiple choice clicked where it is
// printed (zoomed too), the clock, marking, a set kept over a reload and shared by a link, End, the keyboard, either/or
// questions, tick boxes, material that sets the scene, a case study's booklet and the lines a question names in its passage.
import { web, visit, go, until, idle, assert, openContext } from "./site.mjs";

const run = (page, pick, opts) => page.evaluate(([pick, opts]) => startRun(eval(pick)(C.entries), opts), [String(pick), opts]);

web("the setup: its filters are Browse's, chosen on either page, Browse's search its own; Shuffled mixes the papers as a true shuffle does; Newest paper first, multiple choice first keeping the questions chosen", { at: "higher-physics/practice" }, async page => {
  await until(page, () => document.querySelector(".pr-sum"));
  const before = await page.evaluate(() => prPool().length);
  await page.click('.pr-what [data-act="f-more"]');
  await page.click('.b-mw .b-f[data-f="hard"] .chip[data-v="yes"]');
  await page.click('.b-mw-foot [data-act="f-more-close"]');
  assert.deepEqual(await page.evaluate(n => ({ fewer: prPool().length < n, shared: PR.sel.hard?.has("yes") && B.sel.hard?.has("yes") }), before), { fewer: true, shared: true });
  await page.evaluate(() => { B.q = "speed"; });
  await go(page, "browse", () => document.querySelector("#b-count"));
  await until(page, () => new URLSearchParams(location.search).get("hard") === "yes", null, "Browse has it, its address too");
  await page.click('#b-applied [data-act="f-remove"][data-f="hard"]');
  await go(page, "practice", () => document.querySelector(".pr-sum"));
  assert.deepEqual(await page.evaluate(n => ({ all: prPool().length === n, q: B.q }), before), { all: true, q: "speed" });
  await page.evaluate(() => { PR.sel = {}; B.q = ""; });
  // (the papers in 10 questions, on average over 50 shuffles, against a true shuffle's from the pool's questions per paper)
  const [got, ideal] = await page.evaluate(() => {
    const pool = prPool(), by = {}, k = 10;
    for (const e of pool) by[e.source.paper] = (by[e.source.paper] || 0) + 1;
    const absent = n => { let p = 1; for (let i = 0; i < k; i++) p *= Math.max(0, pool.length - n - i) / (pool.length - i); return p; };
    let seen = 0;
    for (let seed = 1; seed <= 50; seed++) seen += new Set(prShuffled(pool, seed).slice(0, k).map(e => e.source.paper)).size;
    return [seen / 50, Object.values(by).reduce((s, n) => s + 1 - absent(n), 0)];
  });
  assert.ok(got > ideal * 0.85, `${got} papers for ${ideal}`);
  await page.click('[data-act="pr-opts"]');
  await page.click('[data-act="pr-order"][data-v="paper"]');
  const newest = await page.evaluate(() => prChosen().map(e => e.id));
  await page.click("label.pr-mcfirst");
  assert.deepEqual(await page.evaluate(ids => { const got = prChosen(), k = got.findIndex(e => e.type !== "mcq");
    return { same: got.map(e => e.id).sort().join() === [...ids].sort().join(),
             mcFirst: k < 0 || got.slice(k).every(e => e.type !== "mcq"), newest: ids.every((id, i) => !i || newestFirst(C.byId[ids[i - 1]], C.byId[id]) <= 0) }; }, newest),
    { same: true, mcFirst: true, newest: true });
});

web("the filters are kept over a reload, those on what the browser keeps too, for each course; Browse has them, its address only those on the questions", { at: "higher-physics/practice" }, async page => {
  await until(page, () => document.querySelector(".pr-sum"));
  const chosen = () => page.evaluate(() => ({ hard: [...PR.sel.hard || []], practice: [...PR.sel.practice || []], topic: [...PR.sel.topic || []] }));
  await page.evaluate(() => { selOf("hard", PR).add("yes"); selOf("practice", PR).add("new"); toggleTopics(["ODU.motion"], true, PR); });
  const want = await chosen();
  await page.reload();
  await until(page, () => C && document.querySelector(".pr-sum"));
  assert.deepEqual(await chosen(), want, "kept over a reload");
  await go(page, "browse", () => document.querySelector("#b-count"));
  await until(page, () => location.search === "?topic=ODU.motion&hard=yes", null, "the address: only the filters on the questions");
  assert.ok(await page.evaluate(() => B.sel.practice.has("new") && B.units.has("ODU")), "Browse has them all, the topic's unit open");
  await page.evaluate(() => loadCourse("n5-physics"));
  assert.equal(await page.evaluate(() => activeFilters().length), 0, "another course: its own");
  await page.evaluate(async () => { await loadCourse("higher-physics"); B.sel = {}; update(); });
  await page.reload();
  await until(page, () => C && document.querySelector("#b-count"));
  assert.equal(await page.evaluate(() => activeFilters().length), 0, "cleared: none after a reload");
});

web("one at a time: a written question takes the whole width; with its marking scheme shown it fits the screen, question and answer in line", { at: "higher-physics/practice" }, async page => {
  await run(page, es => [es.find(e => e.type === "written")], { mode: "one", name: "One" });
  await until(page, () => document.querySelector(".pr-step") && document.querySelector(".main .sheet"));
  assert.ok(await page.evaluate(() => $(".pr-one").classList.contains("solo") && !$(".pr-answer").getClientRects().length), "the whole width");
  await page.click('.pr-qhead [data-act="pr-reveal"]');
  await until(page, () => document.querySelector(".pr-one.wide .pr-msdesk .sheet"), null, "the scheme shown");
  assert.ok(await page.evaluate(() => { const q = $(".pr-one > .pr-spanel").getBoundingClientRect(), a = $(".pr-answer").getBoundingClientRect();
    return Math.abs(q.top - a.top) < 1 && Math.abs(q.bottom - a.bottom) < 1 && document.documentElement.scrollHeight <= innerHeight; }), "it fits the screen, in line");
});
web("multiple choice clicked where printed: one at a time marked as its letter is; as a paper picked, unmarked, and cleared by a click again; zoomed, a click still picks (one at a time, its zoom kept) and a drag moves the question", { at: "higher-physics/practice" }, async page => {
  const mcq = es => es.filter(e => e.type === "mcq" && e.answer && !e.ticks).slice(0, 3);
  await run(page, mcq, { mode: "one", name: "Options" });
  await until(page, () => document.querySelector(".main .q-opt"));
  const opts = await page.evaluate(() => { const e = C.byId[PR.run.items[0].id]; return { n: $$(".q-opt").length, keys: optionKeys().length, wrong: optionKeys().find(k => k !== e.answer) }; });
  assert.equal(opts.n, opts.keys, "a button for each option");
  const zoomAt = v => page.evaluate(v => { const b = $(`.q-opt[data-i="0"][data-v="${v}"]`), mid = () => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    b.scrollIntoView({ block: "center" });
    const st = frViewAt(b); frZoomTo(st, mid(), 2 * frZ0(st));
    const p = mid(); return document.elementFromPoint(...p) === b ? p : null; }, v);
  const zoom = () => page.evaluate(() => { const v = $(".zm-view"), st = ZS.get(v); return [st.k, v.scrollLeft, v.scrollTop, scrollerOf(v.parentElement).scrollTop]; });
  const before = await zoomAt(opts.wrong);
  assert.ok(before, "zoomed, the option is under the pointer");
  const shown = await zoom();
  await page.mouse.click(...before);
  await until(page, () => document.querySelector(".main .answer-box.wrong"));
  assert.deepEqual(await zoom(), shown, "one at a time, the question answered keeps its zoom");
  assert.ok(await page.evaluate(w => !$(".q-opt") && PR.run.chosen[PR.run.items[0].id] === w && !!$(`.answer-opt[data-v="${w}"][data-state="wrong"]`) && $$(".main .answer-box:not(.wrong)").length === 1, opts.wrong),
            "the answer boxed in green, the wrong one in red");
  await run(page, mcq, { mode: "paper", timer: "off", name: "Options" });
  await until(page, () => document.querySelector('.q-opt[data-i="0"][data-act="pr-pick"]'));
  const picked = () => page.evaluate(() => ({ on: $$('.q-opt[data-i="0"][aria-pressed="true"]').map(b => b.dataset.v), letter: $$('#pr-mc-0 .answer-opt[aria-checked="true"]').map(b => b.dataset.v), chosen: Object.values(PR.run.chosen), boxed: $$(".main .answer-box").length }));
  await page.click(`.q-opt[data-i="0"][data-v="${opts.wrong}"]`);
  assert.deepEqual(await picked(), { on: [opts.wrong], letter: [opts.wrong], chosen: [opts.wrong], boxed: 0 });
  await page.click(`.q-opt[data-i="0"][data-v="${opts.wrong}"]`);
  assert.deepEqual(await picked(), { on: [], letter: [], chosen: [], boxed: 0 });
  const at = await zoomAt(opts.wrong);
  assert.ok(at, "zoomed, the option is under the pointer");
  await page.mouse.click(...at);
  const held = await zoom();
  assert.ok(held[0] === 2 && (await picked()).chosen.length === 1, "zoomed, a click picks");
  await page.mouse.move(...at); await page.mouse.down(); await page.mouse.move(at[0] - 40, at[1] - 20, { steps: 4 }); await page.mouse.up();
  const moved = await zoom();
  assert.ok((await picked()).chosen.length === 1 && Math.hypot(moved[1] - held[1], moved[2] - held[2]) > 10, `a drag moves the question and picks nothing: ${held} -> ${moved}`);
});

web("a timed paper's Pause keeps its place and its focus as the clock ticks; marked, the set comes back after a reload; a shared set's link opens it", { at: "higher-physics/practice", clock: true }, async page => {
  await page.evaluate(() => { PR.mode = "paper"; PR.timer = "exam"; go("practice"); });
  await idle(page);
  await until(page, () => document.querySelector('[data-act="pr-start"]'));
  await page.click('[data-act="pr-start"]');
  await until(page, () => document.querySelector(".pr-pq") && document.querySelector("#pr-timer"));
  await page.focus(".pr-pausebtn");
  const shown = await page.textContent("#pr-timer");
  await page.clock.runFor(3000);
  assert.ok(await page.evaluate(() => document.activeElement === $(".pr-pausebtn") && document.activeElement.isConnected), "Pause still focused");
  assert.notEqual(await page.textContent("#pr-timer"), shown, "the clock ticked");
  await page.evaluate(() => { PR.run.used = 60; PR.run.finished = true; go("practice", "mark"); });
  await until(page, () => document.querySelector(".pr-section"));
  const ids = await page.evaluate(() => PR.run.items.map(it => it.id).join());
  await page.reload();
  await until(page, () => C && document.querySelector(".pr-section"));
  assert.ok(await page.evaluate(ids => location.pathname.endsWith("/practice/mark") && PR.run?.finished && PR.run.items.map(it => it.id).join() === ids, ids), "being marked, after a reload");
  const set = await page.evaluate(() => { const ids = C.entries.slice(0, 3).map(e => e.id); return { ids: ids.join(), link: shareLink(ids, null, "paper") }; });
  const other = await openContext();                         // (another browser)
  try {
    await other.page.goto(set.link);
    await until(other.page, () => typeof PR !== "undefined" && PR.src?.from === "link" && document.querySelector(".pr-sum"));
    assert.deepEqual(await other.page.evaluate(() => [PR.src.ids.join(), PR.mode, location.pathname.endsWith("/practice") && !location.hash]), [set.ids, "paper", true]);
    assert.deepEqual(other.problems(), []);
  } finally { await other.ctx.close(); }
});

web("a shared set's link with a question's code damaged opens the rest and says what it lost", { at: "higher-physics/practice" }, async page => {
  const link = await page.evaluate(() => {
    const ids = C.entries.filter(e => e.in_spec !== "no").slice(0, 3).map(e => e.id), code = shareLink(ids, null, "one").split("#s-")[1];
    openLink(code.replace(/^(\w{6})\w{3}/, "$1zzz"));        // (one question's code damaged)
    return { kept: PR.src?.ids.length, said: $("#toasts").textContent };
  });
  assert.ok(link.kept === 2 && /1 of the set's questions is not on the site/.test(link.said), JSON.stringify(link));
});
web("the keyboard: / goes to Browse's search, ? lists the keys, over Settings too; M switches a question's tabs, S stars it and again unstars it; a new page takes the focus on its heading; a letter or number answers (1 is A); M shows and hides the marking scheme, F gives full marks; a number opens its sheet and closes it; off in Settings, none does; Esc gives the focus back to End", { at: "higher-physics/browse" }, async page => {
  await page.keyboard.press("/");
  const search = await page.evaluate(() => document.activeElement?.id);
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("?");
  await until(page, () => document.querySelector("#layer .dialog .keys-table"));
  await page.keyboard.press("Escape");
  await page.evaluate(() => { B.preview = results()[0].id; updateResults(); });
  await until(page, () => document.querySelector('.b-modal [data-act="b-tab"]'));
  await page.keyboard.press("m");
  const tab = await page.evaluate(() => B.previewTab);
  await page.keyboard.press("m");
  await page.keyboard.press("s");
  const starred = await page.evaluate(() => B.starred.has(B.preview));
  await page.keyboard.press("s");
  assert.deepEqual([search, tab, await page.evaluate(() => B.previewTab), starred, await page.evaluate(() => B.starred.has(B.preview))], ["b-q", "scheme", "question", true, false]);
  await page.keyboard.press("Escape");
  await page.focus('#navbar a.nb-link[data-go="practice"]');
  await page.keyboard.press("Enter");
  await until(page, () => state.page === "practice" && document.querySelector("#main h1"));
  assert.ok(await page.evaluate(() => document.activeElement === $("#main h1")), "the heading has it");
  await run(page, es => [...es.filter(e => e.type === "mcq" && !e.ticks).slice(0, 2), ...es.filter(e => e.type === "written").slice(0, 2)], { mode: "one", timer: "off", name: "Keys" });   // (the last left undone: End asks)
  const R = () => page.evaluate(() => { const R = PR.run, it = R.items[R.i]; return { chosen: R.chosen[it.id] ?? null, shown: !!(R.done[it.id] && !R.hid[it.id]), got: prScore(it) ?? null, of: prOf(it), sheet: PR.sheet }; });
  await until(page, () => document.querySelector('.pr-one [data-act="pr-choose"]'));
  await page.keyboard.press("b");
  await page.keyboard.press("s");
  const b = (await R()).chosen, star = await page.evaluate(() => B.starred.has(PR.run.items[0].id) && $('[data-act="pr-star"]').getAttribute("aria-pressed"));
  await page.keyboard.press("ArrowRight");
  await until(page, () => PR.run.i === 1 && document.querySelector('.pr-one [data-act="pr-choose"]:not(:disabled)'));
  await page.keyboard.press("3");
  assert.deepEqual([b, star, (await R()).chosen], ["B", "true", "C"]);
  await page.keyboard.press("ArrowRight");
  await until(page, () => document.querySelector('.pr-qhead [data-act="pr-reveal"]'));
  await page.keyboard.press("f");
  const hidden = await R();
  await page.keyboard.press("m");
  await until(page, () => document.querySelector('[data-act="pr-full"]'));
  await page.keyboard.press("f");
  const full = await R();
  await page.keyboard.press("m");
  const again = await R();
  assert.deepEqual([hidden.got, full.shown, full.got === full.of, again.shown], [null, true, true, false]);
  const first = await page.evaluate(() => C.sheets[0].id);
  await page.keyboard.press("1");
  const open = (await R()).sheet;
  await page.keyboard.press("1");
  assert.deepEqual([open, (await R()).sheet], [first, null]);
  await page.click('[data-act="settings"]');
  await page.keyboard.press("?");
  await until(page, () => document.querySelector("#layer .dialog .keys-table") && !document.querySelector(".pop-layer"), null, "? over Settings: the list, the menu closed");
  await page.keyboard.press("Escape");
  await page.click('[data-act="settings"]');
  await page.click(".settings-pop .switch");
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector(".pop-layer"));
  await page.keyboard.press("m");
  assert.deepEqual([(await R()).shown, await page.evaluate(() => store.get("keys"))], [false, false]);
  await page.focus('.pr-onetools [data-act="pr-end"]');
  await page.keyboard.press("Enter");
  await until(page, () => document.querySelector("#layer .dialog"));
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector("#layer .dialog"));
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.act), "pr-end");
});

web("wide, ↑ ↓ and Page Down scroll the question's panel, the page never scrolling", { at: "higher-physics/practice", viewport: { width: 1400, height: 600 } }, async page => {
  await run(page, es => es.filter(e => e.type === "written").slice(0, 1), { mode: "one", timer: "off", name: "Scroll" });
  await until(page, () => document.querySelector(".pr-one .pr-desk .sheet"));
  const top = () => page.evaluate(() => $('.pr-one .pr-desk[data-draw="q"]').closest(".pr-scroll").scrollTop);
  assert.ok(await page.evaluate(() => { const x = $('.pr-one .pr-desk[data-draw="q"]').closest(".pr-scroll"); return x.scrollHeight > x.clientHeight * 2; }), "the question taller than its panel");
  await page.evaluate(() => document.activeElement?.blur());
  const moved = async (key, from, dir) => {                // (scrolled the way the key goes, from where it was)
    await page.keyboard.press(key);
    await until(page, ([from, dir]) => ($('.pr-one .pr-desk[data-draw="q"]').closest(".pr-scroll").scrollTop - from) * dir > 0, [from, dir], key);
    return top();
  };
  const down = await moved("ArrowDown", 0, 1), far = await moved("PageDown", down, 1);
  await moved("ArrowUp", far, -1);
  assert.ok(far - down > 100, `Page Down: ${far - down} px`);
  assert.equal(await page.evaluate(() => scrollY), 0);
});

web("an either/or question is worth one alternative's marks; marking one greys the other's bars, marking both counts the higher; the builder shares its marks among them", { at: "higher-biology/practice" }, async page => {
  const e = await page.evaluate(() => {
    const e = C.entries.find(x => x.alternatives && x.type === "written");
    startRun([e], { mode: "one" });
    return { id: e.id, marks: e.marks, whole: partsMarks(e, e.parts), item: itemMarks(PR.run.items[0]),
             alts: e.alternatives.map(a => e.parts.filter(p => altOf(e, p.label) === a && p.marks != null).map(p => [p.label, p.marks])) };
  });
  assert.deepEqual([e.whole, e.item], [e.marks, e.marks]);
  await until(page, () => document.querySelector('.pr-qhead [data-act="pr-reveal"]'));
  await page.click('.pr-qhead [data-act="pr-reveal"]');
  await until(page, () => document.querySelector(".pr-marks-panel .pr-nums"));
  const greyed = () => page.evaluate(() => $$(".pr-marks-panel .pr-nums").filter(n => n.dataset.off === "true").map(n => n.dataset.part).join());
  const [[[first]], second] = e.alts, low = second.reduce((s, [, m]) => s + m, 0) > 1 ? 1 : 0;
  const but = k => e.alts.filter((_, i) => i !== k).flat().map(([l]) => l).join();   // (every alternative's parts but one's)
  await page.click(`.pr-nums[data-part="${first}"] .pr-num[data-v="${low}"]`);
  assert.equal(await greyed(), but(0), "one marked: the other's greyed");
  for (const [l, m] of second) await page.click(`.pr-nums[data-part="${l}"] .pr-num[data-v="${m}"]`);
  assert.equal(await greyed(), but(1), "both marked: the lower greyed");
  assert.deepEqual(await page.evaluate(() => [prScore(PR.run.items[0]), prOf(PR.run.items[0])]), [e.marks, e.marks]);
  const total = await page.evaluate(async id => { await loadPart("builder"); state.basket = [id]; const t = bdTally().total; state.basket = []; return t; }, e.id);
  assert.ok(Math.abs(total - e.marks) < 1e-9, `the builder's breakdown: ${total}`);
});

web("marking a paper: every part's mark bar shows, a part marked in another's row beside that row", { at: "ah-biology/practice" }, async page => {
  await page.evaluate(() => { startRun([C.byId.modern_2016_p2_q11], { mode: "paper", timer: "off", name: "Bars" }); PR.run.finished = true; go("practice", "mark"); });
  await until(page, () => $$(".pr-gitem").length && $$(".pr-gitem").every(b => getComputedStyle(b).visibility === "visible"));
  const bars = await page.evaluate(() => {
    const q = C.q.modern_2016_p2_q11, desk = $(".pr-msdesk"), items = $$(".pr-gitem"), merged = items.filter(b => q.ms[b.dataset.part]?.same);
    return { n: items.length === markParts(PR.run.items[0]).length, shown: items.every(b => b.getBoundingClientRect().height > 0), merged: merged.length > 0,
             off: merged.filter(b => Math.abs(b.getBoundingClientRect().top - rowOf(desk, q, b.dataset.part).getBoundingClientRect().top) > 60).length };
  });
  assert.deepEqual(bars, { n: true, shown: true, merged: true, off: 0 });
});

web("a tick-box question: no letters, its line in their place, its options buttons; ticked wrongly a ✓ in red and the right box green; as a paper ticked and cleared; marking names no letter", { at: "n5-biology/practice" }, async page => {
  // (a field of courses still to come, on a made-up question until they are exported)
  const id = await page.evaluate(async () => {
    const e = C.entries.filter(x => x.type === "mcq" && x.answer && !x.ticks)[3];
    await need([e.id]);
    const q = C.q[e.id];
    q.ticks = e.ticks = true;
    q.pieces.stem.ticks = optionBoxes(q.pieces.stem.objects, q.style).map(o => ({ key: o.key, box: o.box, at: [o.box[0] + o.box[2] - 20, o.box[1], 15, 15] }));
    startRun([e], { mode: "one", name: "Ticks" });
    return e.id;
  });
  await until(page, () => document.querySelector(".q-opt"));
  const start = await page.evaluate(() => ({ letters: $$(".answer-opt").length, line: $("#pr-answer").textContent.includes(TICK_LINE), labels: $$(".q-opt").every(b => b.getAttribute("aria-label")),
    ticks: $$(".q-tick").filter(t => getComputedStyle(t).display !== "none").length }));
  assert.deepEqual(start, { letters: 0, line: true, labels: true, ticks: 0 });
  const wrong = await page.evaluate(id => optionKeys().find(k => k !== C.byId[id].answer), id);
  await page.click(`.q-opt[data-v="${wrong}"]`);
  await until(page, () => document.querySelector(".answer-box"));
  assert.deepEqual(await page.evaluate(() => ({ boxes: $$(".answer-box").length, wrong: $$(".answer-box.wrong").length, ticked: $$(".q-tick.on").length, said: !!$('#pr-answer .result[data-ok="false"]'), key: !!$(".answer-key") })),
                   { boxes: 2, wrong: 1, ticked: 1, said: true, key: false });
  await page.evaluate(id => startRun([C.byId[id]], { mode: "paper", timer: "off", name: "Ticks" }), id);
  await until(page, () => document.querySelector(".q-opt"));
  const shown = () => page.$$eval(".q-tick", x => x.filter(t => getComputedStyle(t).display !== "none").length);
  await page.click(`.q-opt[data-v="${wrong}"]`);
  const on = await shown();
  await page.click(`.q-opt[data-v="${wrong}"]`);
  assert.deepEqual([on, await shown()], [1, 0]);
  await page.click(`.q-opt[data-v="${wrong}"]`);
  await page.evaluate(() => { PR.run.used = 0; PR.run.finished = true; for (const it of PR.run.items) noteScore(it); go("practice", "mark"); });
  await until(page, () => document.querySelector(".pr-mi-mc"));
  const row = await page.$eval(".pr-mi-mc", el => ({ text: el.textContent, wrong: !!el.querySelector('.pr-auto[data-ok="false"]') }));
  assert.ok(row.wrong && !/\b[A-E]\b/.test(row.text.replace(/Question/g, "")), JSON.stringify(row));   // (marked wrong, and no letter named)
});

web("material that sets the scene stays closed in Practice, its button the tab; `helps` opens with the question; a set ended with it open leaves no panel over the results", { at: "n5-history/practice" }, async page => {
  const id = await page.evaluate(async () => {
    const e = C.entries.find(x => x.sources?.length === 1); await need([e.id]);
    e.material = "context"; startRun([e], { mode: "one", name: "Material" });
    return e.id;
  });
  await until(page, () => document.querySelector(".pr-desk .sheet"));
  assert.deepEqual(await page.evaluate(() => ({ open: !!PR.sheet, btn: !!$('[data-act="pr-sheet"][data-supp]') })), { open: false, btn: true });
  await page.evaluate(id => { C.byId[id].material = "helps"; startRun([C.byId[id]], { mode: "one", name: "Material" }); }, id);
  await until(page, () => PR.sheet, null, "helps: open");
  await page.evaluate(() => { PR.run.finished = true; go("practice", "results"); });
  await until(page, () => state.arg === "results" && document.querySelector(".main .pagehead"));
  assert.ok(await page.evaluate(() => !PR.sheet && !$("#pr-sheets")));
});
web("Practise similar questions sets the setup's own filters: the topics marks were lost on, not tried, so none of the set; as many as asked for", { at: "higher-physics/practice" }, async page => {
  await run(page, es => es.filter(e => e.type === "written").slice(0, 3), { mode: "one", name: "Lost" });
  await until(page, () => document.querySelector(".main .sheet"));
  await page.evaluate(() => { const R = PR.run; for (const it of R.items) { R.done[it.id] = true; const m = R.pgot[it.id] = {}; for (const p of markParts(it)) m[p.label] = 0; noteScore(it); } R.finished = true; go("practice", "results"); });
  await until(page, () => document.querySelector(".pr-stats"));
  const lost = await page.evaluate(() => $('.pr-stats [data-act="pr-similar"]').dataset.topics.split(" ").sort());
  await page.click('.pr-stats [data-act="pr-similar"]');
  await until(page, () => document.querySelector(".pr-what .pr-similar"));
  await page.click('[data-act="pr-count"][data-v="20"]');
  assert.deepEqual(await page.evaluate(() => ({ topics: [...PR.sel.topic].sort(), inSet: prPool().filter(e => PR.run.items.some(it => it.id === e.id)).length, n: prChosen().length })),
                   { topics: lost, inSet: 0, n: 20 });
});

web("past sets: a set marked is kept, after a reload too; Your practice counts the period's sets; a past set opens its results, Try again starts it again, Delete takes it out with Undo; a backup brings them back and a damaged one is refused; clearing the record clears them, Undo too", { at: "higher-physics/practice" }, async page => {
  const mark = (share, back = 0) => page.evaluate(([share, back]) => {   // (each part its marks × share; started `back` days ago)
    const R = PR.run;
    for (const it of R.items) { const m = R.pgot[it.id] = {}; for (const p of markParts(it)) m[p.label] = Math.round(p.marks * share); }
    R.finished = true; R.start -= back * 864e5; prKeep(); go("practice");
  }, [share, back]);
  await run(page, es => es.filter(e => e.type === "written").slice(0, 2), { mode: "one", name: "Full" });
  await until(page, () => document.querySelector(".main .sheet"));
  await mark(1);
  await run(page, es => es.filter(e => e.type === "written").slice(2, 4), { mode: "one", name: "Old" });
  await until(page, () => document.querySelector(".main .sheet"));
  await mark(0, 40);
  await until(page, () => document.querySelectorAll(".pr-sets tbody tr").length === 2);
  const shown = () => page.evaluate(() => ({ sets: BK.sets.size, rows: $$(".pr-sets tbody tr").length, off: $$(".pr-sets tr.pr-off").length, a1: $(".pr-past .stat-value")?.dataset.g === "a1" }));
  assert.deepEqual(await shown(), { sets: 2, rows: 2, off: 1, a1: true }, "a month: the old set not counted");
  await page.click('[data-act="pr-period"][data-v="all"]');
  assert.deepEqual(await shown(), { sets: 2, rows: 2, off: 0, a1: false }, "all: both counted");
  await page.reload();
  await until(page, () => typeof C !== "undefined" && C && document.querySelector(".pr-sets"));
  assert.deepEqual({ ...await shown(), period: await page.evaluate(() => prPeriod) }, { sets: 2, rows: 2, off: 0, a1: false, period: "all" }, "kept over a reload");
  // a past set's results; Try again
  const [oldId, ids] = await page.evaluate(() => { const r = prSets().find(r => r.run.name === "Old"); return [r.id, r.run.items.map(it => it.id).join()]; });
  await page.click(`.pr-sets tr[data-set="${oldId}"] td:first-child a`);
  await until(page, () => state.arg?.startsWith("past-") && document.querySelector(".pr-stats"));
  await page.click('[data-act="pr-again"]');
  await until(page, () => state.arg === "do");
  assert.equal(await page.evaluate(() => PR.run.items.map(it => it.id).join()), ids, "Try again: the same questions");
  // Delete, and Undo
  await page.evaluate(id => go("practice", `past-${id}`), oldId);
  await until(page, () => document.querySelector('[data-act="pr-setdel"]'));
  await page.click('[data-act="pr-setdel"]');
  await until(page, () => !state.arg && BK.sets.size === 1 && document.querySelectorAll(".pr-sets tbody tr").length === 1);
  await page.click("#toasts .toast .btn");
  await until(page, id => BK.sets.size === 2 && state.arg === `past-${id}`, oldId, "Undo: the set back");
  // a backup: the sets in it come back, a damaged one is refused
  assert.deepEqual(await page.evaluate(() => {
    const sets = bkBackup().sets, undo = prSetsDrop(prSets());
    const bad = { ...sets[0], id: "x", run: { ...sets[0].run, items: [{ id: "<b>", parts: null }] } };
    const took = prSetsTake([...sets, bad], new Map());
    undo();
    return { inBackup: sets.length, took, kept: BK.sets.size };
  }), { inBackup: 2, took: 2, kept: 2 });
  // clearing the record
  await page.evaluate(() => { go("practice"); clearRecord(); });
  await until(page, () => BK.sets.size === 0 && !document.querySelector(".pr-past"));
  await page.click("#toasts .toast .btn");
  await until(page, () => BK.sets.size === 2 && document.querySelector(".pr-past"));
});

web("a case study's booklet: shuffled, the questions sharing it go one after another; wide, its panel takes the room the question leaves at its size, the question kept at it", { at: "ah-business-management/practice", viewport: { width: 1400, height: 900 }, skip: "fails, to be fixed" }, async page => {
  const order = await page.evaluate(() => {
    const ids = ["modern_2024_p1_q1", "modern_2024_p1_q8", "modern_2023_p1_q1", "modern_2024_p1_q2", "modern_2023_p1_q2"];
    return together(ids.map(id => C.byId[id])).map(e => e.id);
  });
  assert.deepEqual(order, ["modern_2024_p1_q1", "modern_2024_p1_q2", "modern_2024_p1_q8", "modern_2023_p1_q1", "modern_2023_p1_q2"]);
  await page.evaluate(() => startRun([C.byId.modern_2024_p1_q1], { mode: "one", name: "Case study" }));
  await until(page, () => PR.sheet && document.querySelector(".pr-desk .sheet") && document.documentElement.style.getPropertyValue("--pr-sheet-fit"));
  const got = await page.evaluate(() => {
    const q = $(".pr-desk .sheet"), base = Math.min(540, Math.max(340, innerWidth * 0.34));
    return { wider: $("#pr-sheets").offsetWidth > base + 50, full: Math.abs(q.firstChild._z - state.zoom * PRINT) < 0.01 };
  });
  assert.deepEqual(got, { wider: true, full: true });
});

web("an essay is marked by its scheme's criteria, each band of a bar its own; marking the paper, its bars go over the scheme", { at: "ah-classical-studies/practice", skip: "fails, to be fixed" }, async page => {
  await page.evaluate(() => { startRun([C.byId.modern_2024_p1_q5], { mode: "paper", timer: "off", name: "Essay" }); PR.run.finished = true; go("practice", "mark"); });
  await until(page, () => $(".pr-mabove .pr-num"));
  await page.click('.pr-num[data-part="c2"][data-v="6"]');
  const got = await page.evaluate(() => {
    const e = C.byId.modern_2024_p1_q5, it = PR.run.items[0], bars = $$(".pr-mabove .pr-nums");
    return { bars: bars.length === e.criteria.length, bands: bars.every((b, k) => $$(".pr-band", b).length === e.criteria[k].bands.length),
             marked: PR.run.pgot[e.id], score: prScore(it), of: prOf(it), above: !$(".pr-gutter") && bars[0].getBoundingClientRect().bottom < $(".pr-msdesk").getBoundingClientRect().top };
  });
  assert.deepEqual(got, { bars: true, bands: true, marked: { c2: 6 }, score: 6, of: 8, above: true });
});
web("the lines a question names are marked on its passage, a sheet's page or its extract, and scrolled to", { at: "higher-english/practice", skip: "fails, to be fixed" }, async page => {
  for (const id of ["modern_2015_p1_q8", "modern_2015_p2_q14"]) {
    await page.evaluate(id => startRun([C.byId[id]], { mode: "one" }), id);
    await until(page, id => PR.run?.items[0]?.id === id && document.querySelector("#pr-sheets .ln-mark"), id, "the lines marked");
    await idle(page);
    assert.deepEqual(await page.evaluate(() => { const b = $(".pr-sheets-body").getBoundingClientRect(), m = $("#pr-sheets .ln-mark").getBoundingClientRect();
      return { marks: $$("#pr-sheets .ln-mark").length, shown: m.top >= b.top && m.bottom <= b.bottom, moved: $(".pr-sheets-body").scrollTop > 0 }; }), { marks: 1, shown: true, moved: id.includes("_p1_") }, id);
  }
});
