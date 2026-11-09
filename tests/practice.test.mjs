// Practice: its setup (filters, orders, the shuffle), one at a time and as a paper, multiple choice clicked where it is
// printed (zoomed too), the clock, marking, a set kept over a reload and shared by a link, End, the keyboard, either/or
// questions, tick boxes and material that sets the scene.
import { web, visit, go, until, idle, assert, openContext } from "./site.mjs";

const run = (page, pick, opts) => page.evaluate(([pick, opts]) => startRun(eval(pick)(C.entries), opts), [String(pick), opts]);

web("the setup: All filters are Practice's own, a chip for each; Shuffled mixes the papers as a true shuffle does; Newest paper first, multiple choice first keeping the questions chosen", { at: "higher-physics/practice" }, async page => {
  await until(page, () => document.querySelector(".pr-sum"));
  const before = await page.evaluate(() => prPool().length);
  await page.click('.pr-what [data-act="f-more"]');
  await page.click('.b-mw .b-f[data-f="hard"] .chip[data-v="yes"]');
  await page.click('.b-mw-foot [data-act="f-more-close"]');
  assert.deepEqual(await page.evaluate(n => ({ fewer: prPool().length < n, own: PR.sel.hard?.has("yes") && !B.sel.hard?.size, closed: !$(".b-mw"), chip: !!$('.pr-what [data-act="f-remove"][data-f="hard"]') }), before),
                   { fewer: true, own: true, closed: true, chip: true });
  await page.click('.pr-what [data-act="f-clear"]');
  await until(page, n => prPool().length === n, before);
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
    return { orders: $$('[data-act="pr-order"]').map(b => b.textContent.trim()), same: got.map(e => e.id).sort().join() === [...ids].sort().join(),
             mcFirst: k < 0 || got.slice(k).every(e => e.type !== "mcq"), newest: ids.every((id, i) => !i || newestFirst(C.byId[ids[i - 1]], C.byId[id]) <= 0) }; }, newest),
    { orders: ["Shuffled", "Newest paper first"], same: true, mcFirst: true, newest: true });
});

web("one at a time: its run bar the top with End; a written question takes the whole width, Show the marking scheme in its head; it fits the screen, question and answer in line", { at: "higher-physics/practice" }, async page => {
  await run(page, es => [es.find(e => e.type === "written")], { mode: "one", name: "One" });
  await until(page, () => document.querySelector(".pr-step") && document.querySelector(".main .sheet"));
  assert.ok(await page.evaluate(() => !$(".pr-onepage .pagehead") && !!$('.pr-onebar [data-act="pr-end"]')), "no page head, End in the run bar");
  assert.ok(await page.evaluate(() => $(".pr-one").classList.contains("solo") && !$(".pr-answer").getClientRects().length && !!$('.pr-qhead [data-act="pr-reveal"]')), "the whole width, Show in its head");
  await page.click('.pr-qhead [data-act="pr-reveal"]');
  await until(page, () => document.querySelector(".pr-one.wide .pr-msdesk .sheet") && !document.querySelector('.pr-qhead [data-act="pr-reveal"]'), null, "the scheme shown");
  assert.ok(await page.evaluate(() => { const q = $(".pr-one > .pr-spanel").getBoundingClientRect(), a = $(".pr-answer").getBoundingClientRect();
    return Math.abs(q.top - a.top) < 1 && Math.abs(q.bottom - a.bottom) < 1 && document.documentElement.scrollHeight <= innerHeight; }), "it fits the screen, in line");
});

web("multiple choice clicked where printed: one at a time marked as its letter is; as a paper picked, unmarked, and cleared by a click again; zoomed, a click still picks and a drag moves the question", { at: "higher-physics/practice" }, async page => {
  const mcq = es => es.filter(e => e.type === "mcq" && e.answer && !e.ticks).slice(0, 3);
  await run(page, mcq, { mode: "one", name: "Options" });
  await until(page, () => document.querySelector(".main .q-opt"));
  const opts = await page.evaluate(() => { const e = C.byId[PR.run.items[0].id]; return { n: $$(".q-opt").length, keys: optionKeys().length, wrong: optionKeys().find(k => k !== e.answer) }; });
  assert.equal(opts.n, opts.keys, "a button for each option");
  await page.click(`.q-opt[data-v="${opts.wrong}"]`);
  await until(page, () => document.querySelector(".main .answer-box.wrong"));
  assert.ok(await page.evaluate(w => !$(".q-opt") && PR.run.chosen[PR.run.items[0].id] === w && !!$(`.answer-opt[data-v="${w}"][data-state="wrong"]`) && $$(".main .answer-box:not(.wrong)").length === 1, opts.wrong),
            "the answer boxed in green, the wrong one in red");
  await run(page, mcq, { mode: "paper", timer: "off", name: "Options" });
  await until(page, () => document.querySelector('.q-opt[data-i="0"][data-act="pr-pick"]'));
  const picked = () => page.evaluate(() => ({ on: $$('.q-opt[data-i="0"][aria-pressed="true"]').map(b => b.dataset.v), letter: $$('#pr-mc-0 .answer-opt[aria-checked="true"]').map(b => b.dataset.v), chosen: Object.values(PR.run.chosen), boxed: $$(".main .answer-box").length }));
  await page.click(`.q-opt[data-i="0"][data-v="${opts.wrong}"]`);
  assert.deepEqual(await picked(), { on: [opts.wrong], letter: [opts.wrong], chosen: [opts.wrong], boxed: 0 });
  await page.click(`.q-opt[data-i="0"][data-v="${opts.wrong}"]`);
  assert.deepEqual(await picked(), { on: [], letter: [], chosen: [], boxed: 0 });
  const at = await page.evaluate(() => { const b = $('.q-opt[data-i="0"]'), mid = () => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    b.scrollIntoView({ block: "center" });
    zmAt(zmPlace(b.closest(".desk > .sheet")), mid(), 2);
    const p = mid(); return document.elementFromPoint(...p) === b ? p : null; });
  assert.ok(at, "zoomed, the option is under the pointer");
  await page.mouse.click(...at);
  const zoom = () => page.evaluate(() => { const v = $(".desk > .sheet")._zm; return [v.k, ...v.t]; });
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

web("End asks first while questions are left undone, and the results lead back; a damaged link says what it lost; Settings clears the practice record", { at: "higher-physics/practice" }, async page => {
  await page.evaluate(() => { PR.count = "5"; PR.mode = "one"; go("practice"); });
  await idle(page);
  await until(page, () => document.querySelector('[data-act="pr-start"]'));
  await page.click('[data-act="pr-start"]');
  await until(page, () => document.querySelector(".pr-onebar"));
  await page.click('.pr-onetools [data-act="pr-end"]');
  await until(page, () => document.querySelector("#layer .dialog"));
  assert.equal(await page.$eval("#layer .dialog-title", el => el.textContent), "End with 5 questions not done?");
  await page.click("#layer [data-dlg='1']");
  await until(page, () => document.querySelector('.pagehead [data-act="pr-reopen"]'));
  await page.click('.pagehead [data-act="pr-reopen"]');
  await until(page, () => document.querySelector(".pr-onebar"), null, "back to the questions");
  await page.evaluate(() => { go("browse"); PR.run = null; prKeep(); });
  const link = await page.evaluate(() => {
    const ids = C.entries.filter(e => e.in_spec !== "no").slice(0, 3).map(e => e.id), code = shareLink(ids, null, "one").split("#s-")[1];
    openLink(code.replace(/^(\w{6})\w{3}/, "$1zzz"));        // (one question's code damaged)
    return { kept: PR.src?.ids.length, said: $("#toasts").textContent };
  });
  assert.ok(link.kept === 2 && /1 of the set's questions is not on the site/.test(link.said), JSON.stringify(link));
  await page.evaluate(() => { PR.src = null; noteTry(C.entries[0].id, 1, 2); });
  await page.click('[data-act="settings"]');
  await page.click('.pop [data-act="clear-record"]');
  assert.ok(await page.evaluate(() => !recOf(C.entries[0].id) && /cleared/.test($("#toasts").textContent)));
});

web("the keyboard: a new page takes the focus on its heading; a letter answers only from the answers; Esc gives the focus back to End", { at: "higher-physics/browse" }, async page => {
  await page.focus('#navbar a.nb-link[data-go="practice"]');
  await page.keyboard.press("Enter");
  await until(page, () => state.page === "practice" && document.querySelector("#main h1"));
  assert.ok(await page.evaluate(() => document.activeElement === $("#main h1")), "the heading has it");
  await run(page, es => es.filter(e => e.type === "mcq" && !e.ticks).slice(0, 2), { mode: "one", timer: "off", name: "Keys" });
  await until(page, () => document.querySelector('.pr-one [data-act="pr-choose"]'));
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("a");
  assert.equal(await page.evaluate(() => PR.run.chosen[PR.run.items[0].id] ?? null), null, "a letter typed anywhere");
  await page.focus('.pr-one [data-act="pr-choose"]');
  await page.keyboard.press("b");
  assert.equal(await page.evaluate(() => PR.run.chosen[PR.run.items[0].id]), "B");
  await page.focus('.pr-onetools [data-act="pr-end"]');
  await page.keyboard.press("Enter");
  await until(page, () => document.querySelector("#layer .dialog"));
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector("#layer .dialog"));
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.act), "pr-end");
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
  const total = await page.evaluate(id => { state.basket = [id]; const t = bdTally().total; state.basket = []; return t; }, e.id);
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
  const start = await page.evaluate(() => ({ letters: $$(".answer-opt").length, line: /Tick a box on the question/.test($("#pr-answer").textContent), labels: $$(".q-opt").every(b => /^Tick: /.test(b.getAttribute("aria-label"))),
    ticks: $$(".q-tick").filter(t => getComputedStyle(t).display !== "none").length }));
  await page.keyboard.press("a");
  assert.deepEqual({ ...start, key: await page.evaluate(id => PR.run.chosen[id] ?? null, id) }, { letters: 0, line: true, labels: true, ticks: 0, key: null });
  const wrong = await page.evaluate(id => optionKeys().find(k => k !== C.byId[id].answer), id);
  await page.click(`.q-opt[data-v="${wrong}"]`);
  await until(page, () => document.querySelector(".answer-box"));
  assert.deepEqual(await page.evaluate(() => ({ boxes: $$(".answer-box").length, wrong: $$(".answer-box.wrong").length, ticked: $$(".q-tick.on").length, said: /right box/.test($("#pr-answer").textContent), key: !!$(".answer-key") })),
                   { boxes: 2, wrong: 1, ticked: 1, said: true, key: false });
  await page.evaluate(id => startRun([C.byId[id]], { mode: "paper", timer: "off", name: "Ticks" }), id);
  await until(page, () => document.querySelector(".q-opt"));
  const shown = () => page.$$eval(".q-tick", x => x.filter(t => getComputedStyle(t).display !== "none").length);
  await page.click(`.q-opt[data-v="${wrong}"]`);
  const on = await shown();
  await page.click(`.q-opt[data-v="${wrong}"]`);
  assert.deepEqual([on, await shown()], [1, 0]);
  assert.match(await page.$eval(".pr-mc", el => el.textContent), /Tick a box/);
  await page.click(`.q-opt[data-v="${wrong}"]`);
  await page.evaluate(() => { PR.run.used = 0; PR.run.finished = true; for (const it of PR.run.items) noteScore(it); go("practice", "mark"); });
  await until(page, () => document.querySelector(".pr-mi-mc"));
  const row = await page.$eval(".pr-mi-mc", el => el.textContent);
  assert.ok(/On the question/.test(row) && /You ticked the wrong box/.test(row) && !/\b[A-E]\b/.test(row.replace(/Question/g, "")), row);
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
