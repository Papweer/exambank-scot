// The editor's saving: a draft over a reload, Save making your copy and its versions, Cancel, the bank's question
// changed since, a backup, a new question, Browse's filter for your own, a new question's page, the builder taking
// your copy; a copy reopened as saved; what the browser keeps when it cannot (a failed write, no storage, two tabs, a
// backup's versions and papers, deleting several); two courses' questions of one id; and work not saved.
import fs from "node:fs";
import { web, frames, idle, assert } from "./site.mjs";
import { edit, textIn, check, until, soon, status, mine, save } from "./ed.mjs";

const at = "higher-physics/browse", clock = true;
const answer = page => page.evaluate(() => ED.q.answer);
// two letters of a multiple-choice question that are not its answer
const others = page => page.evaluate(() => optGroups().map(g => g.key).filter(k => k !== ED.q.answer));
const opened = page => until(page, () => typeof ED !== "undefined" && ED.q && document.querySelector(".ed-sheet"), null, "the editor");

web("saving: a change not saved said so, kept as a draft over a reload; Save makes your copy, the address naming it, again a second version; Versions shows them and goes back to one; Cancel discards, the saved copy staying", { at, clock }, async page => {
  await edit(page, "modern_2026_p1_q1");
  const [x, y] = await others(page);
  await page.click(`.ed-answer [data-v="${x}"]`);
  assert.deepEqual([await status(page), await page.$eval("[data-ed-status]", e => e.dataset.kind)], ["Unsaved", "dirty"], "unsaved, said so (its red dot)");
  await page.clock.fastForward(600);                         // (past the draft's moment: written)
  await until(page, () => bkDraft(ED.id, ED.course), null, "the draft written");
  await page.reload();
  await opened(page);
  check(await answer(page) === x && (await status(page)).includes("Unsaved") && (await page.textContent("#toasts")).includes("are back"), "the draft is back after a reload", await status(page));
  await page.keyboard.press("Control+s");
  await until(page, () => C.mine.length === 1 && location.pathname.includes("/edit/local-"), null, "your copy saved");
  check(await status(page) === "Saved" && await page.$eval("[data-ed-status]", e => e.dataset.kind) === "saved" && (await page.textContent("[data-ed-title]")).startsWith("Your copy of"), "Save makes your copy (Saved, its green dot), and the address names it", await status(page));
  await page.click(`.ed-answer [data-v="${y}"]`);
  await save(page);
  await page.click('[data-ed="versions"]');
  const vs = await page.evaluate(() => [...document.querySelectorAll(".ed-v b")].map(e => e.textContent));
  check(vs.length === 4 && vs[0] === "Now" && vs[3] === "The bank's question", "versions: now, two saves, the bank's question", vs.join(" | "));
  await page.click('[data-ed="vshow"][data-v="1"]');
  assert.ok(await page.evaluate(() => ED.showOrig && edShown().answer) === x && (await page.textContent(".ed-note")).includes("Saved"), "an earlier one shown");
  await page.click('.ed-note [data-ed="vback"]');
  assert.ok(await page.evaluate(() => !ED.showOrig && ED.q.answer) === x && (await status(page)).includes("Unsaved"), "gone back to it, to be saved");
  await page.click('[data-ed="more"]');
  await page.click('.pop [data-ed="leave"]');
  await page.click('.app [role="dialog"] .btn.danger');
  await until(page, () => /\/question\/local-/.test(location.pathname) && document.querySelector(".sheet"), null, "your copy's page");
  assert.ok(!!(await page.$('[data-act="edit"][data-id^="local-"]')) && await page.evaluate(() => C.q[C.mine[0].id].answer) === y, "Cancel discards, the saved copy stays; the way back is to your copy's page");
});

web("a change not saved is kept as a draft when the page is left at once after it, before its draft's timer", { at, clock }, async page => {
  await edit(page, "modern_2026_p1_q1");
  const [x] = await others(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));   // (the clock held: the draft's 500 ms never comes)
  await page.click(`.ed-answer [data-v="${x}"]`);
  await page.reload();                                       // (leaving: pagehide writes the draft, edDraftFlush)
  await opened(page);
  assert.equal(await answer(page), x);
});

web("your copy: the bank's question changed since said over it and on its card; My questions' backup holds it; a new question in My questions at once, badged for what it lacks; Browse's filter for your own; a new question's page draws its marking scheme; from the builder your copy takes the original's place, and deleting it asks first, taking it out of the paper too", { at, clock }, async page => {
  await edit(page, "modern_2026_p1_q1");
  const [x] = await others(page);
  await page.click(`.ed-answer [data-v="${x}"]`);
  await save(page);
  await page.evaluate(() => { const r = BK.recs.get(C.mine[0].id); r.q.derived_from.hash = "an older version"; });
  await page.evaluate(() => editQuestion(C.mine[0].id));
  await until(page, () => document.querySelector(".ed-sheet"), null, "your copy in the editor");
  assert.ok(!!(await page.$(".ed-note.ed-changed")), "the bank's changed: said over your copy");
  await page.evaluate(() => go("library"));
  await until(page, () => document.querySelector(".lb-card"), null, "My library's cards");
  assert.ok(!!(await page.$(".lb-card .lb-changed")), "the bank's changed: said on its card");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-act="lb-backup"]')]);
  const file = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  check(file.kind === "bank" && file.questions.length === 1 && file.questions[0].derived_from?.id === "modern_2026_p1_q1", "a backup downloads your questions", dl.suggestedFilename());
  await page.click('.ph-actions [data-act="new-question"]');
  await page.click('.app [role="dialog"] .dialog-actions button:nth-child(2)');
  await until(page, () => ED.isNew && ET?.ref?.fk === "q:stem", null, "a new question typed in");
  assert.equal(await mine(page), 2, "a new question: in My questions at once");
  await page.keyboard.type("A ball is thrown upwards.");
  await page.keyboard.press("Escape");
  await save(page);
  await page.click('[data-ed="back"]');                     // (the way back: saved, nothing to keep as a draft)
  await until(page, () => document.querySelectorAll(".lb-card").length === 2, null, "two cards");
  assert.ok(await page.evaluate(() => document.querySelectorAll(".lb-card .lb-badge").length === 1 && [...document.querySelectorAll(".lb-card b")].some(b => b.textContent.includes("A ball is thrown"))),
            "two cards, the new one by its words, badged (no marks, no marking)");
  await page.evaluate(() => go("browse"));
  await until(page, () => document.querySelector(".card"), null, "Browse");
  const bank = await page.evaluate(() => document.querySelectorAll(".card").length);
  if (await page.isVisible('.b-f[data-f="mine"] .chip[data-v="yes"]')) await page.click('.b-f[data-f="mine"] .chip[data-v="yes"]');
  else { await page.click('[data-act="f-more"]'); await page.click('.b-mw .b-f[data-f="mine"] .chip[data-v="yes"]'); await page.click('[data-act="f-more-close"]'); }
  await until(page, () => document.querySelector("#b-count")?.textContent.startsWith("2 "), null, "Browse's count of your own");
  assert.ok(bank > 2 && await page.evaluate(() => [...document.querySelectorAll(".card")].every(c => c.dataset.id.startsWith("local-"))), "your own questions when their filter is on");
  const made = await page.evaluate(() => C.mine.find(e => !e.from).id);
  await page.evaluate(id => go("question", id), made);
  await until(page, () => document.querySelector('.qbar [data-v="scheme"]'), null, "the new question's page");
  await page.click('.qbar [data-v="scheme"]');
  assert.ok(await soon(page, () => document.querySelector("#desk .scheme")), "a new question's page: its marking scheme drawn");
  await page.evaluate(() => { state.basket = C.entries.filter(e => e.in_spec !== "no" && !e.local).slice(0, 3).map(e => e.id); go("build"); });   // (the builder starts empty)
  await until(page, () => document.querySelector(".bd-page"), null, "the builder");
  const orig = await page.evaluate(() => state.basket[0]);
  await page.evaluate(id => loadEditor().then(() => editQuestion(id)), orig);
  await until(page, () => document.querySelector(".ed-sheet"), null, "the paper's question in the editor");
  await page.evaluate(() => { const t = edObjects("q:stem").find(o => o.t === "text"); ED.sels = [{ fk: "q:stem", id: t.id }]; edNudge(1, 0, 0.5); });
  await page.click('[data-ed="save"]');
  await until(page, o => !state.basket.includes(o), orig, "the original out of the paper");
  const lid = await page.evaluate(() => state.basket[0]);
  assert.ok(lid.startsWith("local-") && await page.evaluate(id => C.byId[id].from, lid) === orig, "your copy saved takes the original's place in the paper");
  await page.evaluate(() => go("library"));
  await until(page, () => document.querySelector(".lb-card"), null, "My library");
  await page.click(`[data-act="lb-menu"][data-v="q:${lid}"]`);
  await page.click('.pop [data-act="lb-del"]');
  assert.ok((await page.textContent(".app [role=dialog]")).includes("paper"), "deleting a question your paper uses asks first");
  await page.click('.app [role="dialog"] .btn.danger');
  assert.ok(await page.evaluate(id => !state.basket.includes(id) && !C.byId[id], lid), "deleted, it is out of the paper too");
});

web("a copy of a question with a drawing, saved and opened again after a reload: as saved, its drawing the bank's, its move kept", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q4");
  const t = await textIn(page, "q:stem");
  const img = await page.evaluate(() => { const walk = l => { for (const o of l) { if (o.t === "img") return o.id; const f = walk(o.children || []); if (f) return f; } return null; }; return walk(edObjects("q:stem")); });
  await page.evaluate(t => { ED.sels = [t]; edNudge(1, 0, 0.5); }, t);
  await save(page);
  await page.reload();
  await opened(page);
  await idle(page);
  const st = await page.evaluate(([img, t]) => ({ dirty: edDirty(), changed: edChanged({ fk: "q:stem", id: img }), moved: edChanged(t), status: document.querySelector(".ed-status").textContent }), [img, t]);
  assert.deepEqual(st, { dirty: false, changed: false, moved: true, status: "Saved" });
});

web("storage: a failed write is not saved, the changes still to save; Save works once the browser keeps it; a question saved in one tab is in the other, and a save keeps the versions the other kept; a backup holds the questions with their versions and the saved papers, Import bringing them back once under new ids; with no storage a save lasts the visit, said so; deleting several asks first, its Undo staying till closed", { at, clock }, async (page, { newPage, base }) => {
  const other = await newPage();
  await other.goto(`${base}higher-physics/library`);
  await until(other, () => document.querySelector(".lb"), null, "My library in the other tab");
  await edit(page, "modern_2026_p1_q1");
  const [x, y, z] = await others(page);
  await page.click(`.ed-answer [data-v="${x}"]`);
  await page.evaluate(() => { BK.db.transaction = () => { throw new Error("blocked"); }; });
  await page.click('[data-ed="save"]');
  await until(page, () => /Not saved/.test(document.querySelector("#toasts").textContent), null, "Not saved said");
  check((await status(page)).includes("Unsaved") && await page.evaluate(() => !ED.saving && location.pathname.endsWith("/edit/modern_2026_p1_q1")), "a failed write is not saved, the changes still to save, the address the bank question's", await status(page));
  await page.evaluate(() => { delete BK.db.transaction; });
  await save(page);
  assert.ok(await page.evaluate(() => location.pathname.endsWith(`/edit/${ED.id}`) && ED.id.startsWith("local-")), "Save works again once the browser keeps it, the address then your copy's");
  assert.ok(await soon(other, () => C.mine.length === 1), "a question saved in one tab is in the other");
  const id = await page.evaluate(() => ED.id);
  await other.evaluate(async ([id, a]) => { const r = BK.recs.get(id); r.versions.unshift({ at: new Date(Date.now() + 1000).toISOString(), snap: JSON.stringify({ ...JSON.parse(r.versions[0].snap), answer: a }) }); await bkWrite("questions", s => s.put(r), { key: id }); }, [id, y]);
  await until(page, id => BK.recs.get(id).versions.length === 2, id, "the other tab's version heard");
  await page.click(`.ed-answer [data-v="${z}"]`);
  await page.click('[data-ed="save"]');
  assert.ok(await soon(page, id => BK.recs.get(id).versions.length === 3, id), "a save keeps the versions another tab kept");
  assert.deepEqual(await page.evaluate(id => { const b = bkBackup(); return { n: b.questions.length, v: b.versions[id]?.length }; }, id), { n: 1, v: 3 }, "a backup holds your questions with their versions");
  const restored = await page.evaluate(async id => {
    const file = new File([JSON.stringify(bkBackup())], "backup.json");
    bkDelete([id]);
    let asked = 0; const f = navigator.storage?.persist?.bind(navigator.storage);   // (restoring asks the browser to keep the storage, as a Save does)
    if (navigator.storage) navigator.storage.persist = () => { asked++; return f ? f() : Promise.resolve(false); };
    await bkImport([file]);
    return { versions: C.mine.map(e => BK.recs.get(e.id).versions.length), asked };
  }, id);
  assert.deepEqual(restored, { versions: [3], asked: 1 }, "Import brings a backup's versions back, and asks the browser to keep the storage");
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
  assert.deepEqual(papersBack, { held: 1, renamed: true, again: 1 }, "a backup holds the saved papers, restored with every field under its questions' new ids, once");
  await edit(page, await page.evaluate(() => C.mine[0].id));
  await page.evaluate(() => { window._db = BK.db; BK.db = null; });
  await page.click(`.ed-answer [data-v="${x}"]`);
  await page.click('[data-ed="save"]');
  await until(page, () => /this visit only/.test(document.querySelector("#toasts").textContent), null, "a save for this visit only said");
  assert.ok(!(await status(page)).includes("Unsaved"), "with none, a save lasts the visit and says so");
  await page.evaluate(() => { BK.db = window._db; });
  await page.evaluate(async () => { await bkDuplicate(C.mine[0].id); go("library"); });
  await until(page, () => document.querySelector(".lb-card"), null, "My library");
  await page.click('[data-act="lb-select"][data-v="q"]');
  await page.click('[data-act="lb-all"][data-v="q"]');
  await page.click('[data-act="lb-bdel"]');
  assert.equal(await page.textContent(".app [role=dialog] .dialog-title"), "Delete 2 questions?", "deleting several asks first");
  await page.click('.app [role="dialog"] .btn.danger');
  await page.clock.fastForward(4000);                       // (past a toast's own time: this one stays)
  assert.ok(!!(await page.$("#toasts .toast .toast-x")) && await mine(page) === 0, "deleted, its Undo stays until closed");
  await page.click("#toasts .toast .btn");
  assert.equal(await mine(page), 2, "Undo brings them back");
});

web("two courses' questions of one id: one changed and not saved, another course's Edit opens that course's question, the draft left in the one not coming back in it, then or after a reload, and kept for its own", { at, clock }, async page => {
  const id = "modern_2026_p1_q2";
  await page.evaluate(async () => { await loadCourse("n5-mathematics"); state.course = { level: "n5", subject: "Mathematics" }; });
  await edit(page, id);
  await page.evaluate(() => edChange(q => { q.marks = (q.marks || 0) + 1; }));
  await page.evaluate(() => pickCourse("higher", "Geography"));
  await until(page, () => C.id === "higher-geography" && state.page === "browse", null, "Higher Geography's Browse");
  await until(page, id => !!bkDraft(id, "n5-mathematics"), id, "the draft left in N5 Mathematics");
  await page.evaluate(id => loadEditor().then(() => editQuestion(id)), id);
  await until(page, () => state.page === "edit" && ED.q && document.querySelector(".ed-sheet"), null, "the editor");
  const here = () => page.evaluate(() => ({ course: ED.course, q: ED.q.course, undo: ED.undo.length, draft: !!bkDraft(ED.id, "higher-geography") }));
  assert.deepEqual(await here(), { course: "higher-geography", q: "higher-geography", undo: 0, draft: false }, "Edit in another course opens that course's question, the other's draft not in it");
  await page.reload();
  await until(page, () => state.page === "edit" && typeof ED !== "undefined" && ED.q && document.querySelector(".ed-sheet"), null, "the editor after a reload");
  const got = await here();
  assert.deepEqual([got.q, got.undo], ["higher-geography", 0], "nor after a reload");
  assert.ok(await page.evaluate(id => !!bkDraft(id, "n5-mathematics"), id), "N5 Mathematics' draft kept, for its own question");
});

web("work not saved: a new question says Unsaved, a red dot, the browser not asked to keep storage; leaving with changes the browser asks first; Save asks it to keep the storage, and saved, leaving asks nothing", { at, clock }, async page => {
  await page.evaluate(() => { window.asked = 0; const f = navigator.storage?.persist?.bind(navigator.storage);
    if (navigator.storage) navigator.storage.persist = () => { window.asked++; return f ? f() : Promise.resolve(false); }; });
  await page.evaluate(() => loadEditor().then(() => edStartNew("written")));
  await until(page, () => document.querySelector(".ed-sheet") && ET, null, "a new question typed in");
  const leave = () => page.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; });
  const kind = () => page.$eval("[data-ed-status]", e => e.dataset.kind);
  assert.deepEqual([await page.evaluate(() => window.asked), await status(page), await kind()], [0, "Unsaved", "dirty"], "a new question says Unsaved, a red dot, the browser not asked to keep storage");
  await page.keyboard.type("A question of my own.");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  assert.ok(await leave(), "leaving with changes not saved, the browser asks first");
  await page.keyboard.press("Control+s");
  await soon(page, () => document.querySelector("[data-ed-status]")?.textContent === "Saved");
  check(await page.evaluate(() => window.asked) >= 1 && await status(page) === "Saved" && !(await leave()), "Save asks the browser to keep the storage; saved, leaving asks nothing", `${await page.evaluate(() => window.asked)} ${await status(page)}`);
});
