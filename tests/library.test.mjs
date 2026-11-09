// My library, paper files and what the browser keeps: a saved paper and your questions listed, a paper file read into
// another browser, a tampered file bringing in nothing that runs, storage the browser refuses, and two tabs at once.
import { web, visit, go, until, assert, openContext } from "./site.mjs";

// a copy of a bank question saved, as the editor saves one: its id
async function copy(page) {
  await page.evaluate(async () => { await loadEditor(); await editQuestion(C.entries.find(e => e.type === "written").id); });
  await until(page, () => ED.q && document.querySelector(".ed-sheet"));
  await page.evaluate(() => { const t = edObjects("q:stem").find(o => o.t === "text"); ED.sels = [{ fk: "q:stem", id: t.id }]; edNudge(1, 0, 0.5); });
  await page.click('[data-ed="save"]');
  await until(page, () => C.mine.length === 1 && location.pathname.includes("/edit/local-"), null, "the copy saved");
  return page.evaluate(() => C.mine[0].id);
}

web("My library lists the paper saved and your questions; a paper file holding one of yours, read into another browser, brings the paper and your question", { at: "higher-physics/browse" }, async page => {
  await copy(page);
  await page.evaluate(async () => { state.basket = C.entries.filter(e => e.in_spec !== "no").slice(0, 3).map(e => e.id); go("build"); await need(state.basket); });
  await until(page, () => document.querySelector(".bd-book .bd-page"));
  await page.click('[data-act="bd-save"]');
  await go(page, ["library"], () => document.querySelector("#lb-papers .lb-item") && document.querySelector("#lb-mine .lb-item"));
  assert.deepEqual(await page.evaluate(() => [$$("#lb-papers .lb-item").length, $$("#lb-mine .lb-item").length]), [1, 1]);
  const file = await page.evaluate(() => JSON.stringify(bdFileOf({ ...bdSnap(), title: "Shared prelim", basket: [...state.basket.slice(0, 3), C.mine[0].id] })));
  const other = await openContext();
  try {
    await visit(other.page, "higher-physics/library");
    const read = await other.page.evaluate(async text => {
      await lbImported([new File([text], "Shared prelim.paper.json")]);
      const p = bdPaperList().find(x => x.title === "Shared prelim"), own = p?.snap.basket.find(id => id.startsWith("local-"));
      return { found: !!p, n: p?.snap.basket.length, own: !!own && C.mine.some(e => e.id === own) && !!C.byId[own] };
    }, file);
    assert.deepEqual(read, { found: true, n: 4, own: true });
    assert.deepEqual(other.problems(), []);
  } finally { await other.ctx.close(); }
});

web("a tampered paper file (script in an id, a formula and the cover, layout values out of range): nothing in it runs, its layout clamped, its cover's words cleaned, a question with a bad field left out", { at: "higher-physics/browse", allow: /Content Security Policy/ }, async page => {
  await copy(page);
  const bad = await page.evaluate(() => {
    const f = bdFileOf({ ...bdSnap(), title: "Shared prelim", basket: [...C.entries.slice(0, 3).map(e => e.id), C.mine[0].id] }), q0 = f.questions[0], evil = '"><img src=x onerror="window.__ran=1">';
    f.questions.push({ ...q0, id: `local-x${evil}` }, { ...q0, id: "local-y", meta: { ...q0.meta, unit: evil } });
    for (const m of Object.values(q0.maths || {})) m.svg = `<svg xmlns="http://www.w3.org/2000/svg"><img src="x" onerror="window.__ran=1"/><g onload="window.__ran=1"><use href="javascript:x"/></g></svg>`;
    f.paper = { ...f.paper, title: "Tampered", L: { ...f.paper.L, extra: 500, time: "x" }, cover: { edits: { "one|note": '<b>bold</b><img src=x onerror="window.__ran=1">' } } };
    return JSON.stringify(f);
  });
  const reader = await openContext({ allow: /Content Security Policy/ });
  try {
    await visit(reader.page, "higher-physics/library");
    await reader.page.evaluate(async text => { await lbImported([new File([text], "t.paper.json")]); bdOpenPaper(bdPaperList().find(x => x.title === "Tampered").id); }, bad);
    await until(reader.page, () => state.page === "build" && document.querySelector(".bd-book .bd-page") && !BD.later.length, null, "the paper opened");
    await reader.page.evaluate(() => go("library"));
    await until(reader.page, () => document.querySelector(".lb"));
    const got = await reader.page.evaluate(() => { const p = bdPaperList().find(x => x.title === "Tampered");
      return { ran: !!window.__ran, extra: p.snap.L.extra, time: p.snap.L.time, edit: p.snap.cover.edits["one|note"], unit: C.mine.some(e => /onerror/.test(e.unit || "")) }; });
    assert.deepEqual(got, { ran: false, extra: 6, time: null, edit: "<b>bold</b>", unit: false });
    assert.deepEqual(reader.problems(), []);
  } finally { await reader.ctx.close(); }
});

web("a write the browser's full storage refuses is said, once", { at: "higher-physics/browse" }, async page => {
  const refused = await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    $("#toasts").innerHTML = "";
    const kept = [store.set("zoom", 1), store.set("zoom", 1)];
    Storage.prototype.setItem = set;
    return { kept, said: $$("#toasts .toast").filter(t => /not keeping/.test(t.textContent)).length };
  });
  assert.deepEqual(refused, { kept: [false, false], said: 1 });
});

web("two tabs: each one's stars and tries kept, and heard by the other", async (page, { newPage }) => {
  const two = await newPage();
  for (const p of [page, two]) await visit(p, "higher-physics/browse");
  const ids = await page.evaluate(() => C.entries.slice(0, 2).map(e => e.id));
  await page.evaluate(id => { toggleStar(id); noteTry(id, 1, 2); }, ids[0]);
  await until(two, id => !!recOf(id), ids[0], "the first tab's try heard");
  await two.evaluate(id => { toggleStar(id); noteTry(id, 2, 2); }, ids[1]);
  await until(page, id => B.starred.has(id) && !!recOf(id), ids[1], "the second tab's star and try heard");
  assert.deepEqual(await page.evaluate(([a, b]) => ({ stored: (store.get("starred")[C.id] || []).length, tries: [a, b].filter(x => store.get("record")[C.id]?.[x]).length }), ids), { stored: 2, tries: 2 });
});
