// Browse: its counts, stars, filters and search, the question's window, the table view, Select, a filter's parts cut
// where they were, supplementary sheets, a question printed in several papers, and the keyboard's focus.
import { web, go, until, frames, assert } from "./site.mjs";

const count = page => page.$eval("#b-count", el => parseInt(el.textContent.replace(/,/g, ""), 10));

web("Browse counts its results; a star puts Starred first in the filters, which lists the starred", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  assert.ok(await page.evaluate(() => /^default-(light|dark)$/.test(document.documentElement.dataset.scheme)), "a default colour scheme");
  assert.equal(await count(page), await page.evaluate(() => results().length));
  const chip = "#b-filters .b-f[data-f='starred'] [data-act='f-chip']";
  assert.ok(await page.evaluate(sel => !B.starred.size && !document.querySelector(sel), chip), "nothing starred, no Starred filter");
  const id = await page.$eval(".card [data-act='b-star']", el => el.dataset.id);
  await page.click(".card [data-act='b-star']");
  await until(page, sel => document.querySelector(sel), chip);
  assert.ok(await page.evaluate(sel => document.querySelector("#b-filters .b-f")?.dataset.f === "starred" && /^Starred questions\s*1$/.test(document.querySelector(sel).textContent.trim()), chip), "Starred first, with its count");
  await page.click(chip);
  await until(page, () => results().length === 1);
  assert.equal(await page.evaluate(() => results()[0].id), id);
  await page.reload();
  await until(page, () => C && document.querySelector(".card"));
  assert.deepEqual(await page.evaluate(() => [...B.starred]), [id], "kept over a reload");
});

web("the type filter and the search narrow the results, the question words fetched as the search is first used; Clear brings all back", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  const all = await count(page);
  assert.ok(await page.evaluate(() => !C.mine?.length && !document.querySelector('.filters .b-f[data-f="mine"]')), "no filter for your own questions before there are any");
  await page.click('.b-f[data-f="type"] .chip[data-v="mcq"]');
  await until(page, n => parseInt(document.querySelector("#b-count").textContent.replace(/,/g, ""), 10) < n, all, "the count narrowed");
  const mcq = await count(page);
  assert.equal(mcq, await page.evaluate(() => C.entries.filter(e => e.type === "mcq" && results().includes(e)).length));
  assert.ok(await page.evaluate(() => !C.searchIn), "the search file not fetched before a search");
  await page.fill("#b-q", "capacitor");
  await until(page, () => C.searchIn === true);
  await until(page, n => parseInt(document.querySelector("#b-count").textContent.replace(/,/g, ""), 10) < n, mcq);
  assert.ok(await page.evaluate(() => typeof C.searchV === "string" && Object.keys(C.search).length > C.entries.length / 2), "the search's own file");
  await page.click('[data-act="f-clear"]');
  await until(page, n => parseInt(document.querySelector("#b-count").textContent.replace(/,/g, ""), 10) === n, all);
});

web("at the page's end on a laptop's screen the foot carries the wording under the results, the filters clear of the bar", { at: "higher-physics/browse", viewport: { width: 1366, height: 650 } }, async page => {
  await until(page, () => document.querySelector(".card"));
  await page.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight));
  await frames(page);
  assert.deepEqual(await page.evaluate(() => {
    const f = $(".browse .filters").getBoundingClientRect(), bar = $("#navbar").getBoundingClientRect();
    return { below: f.top >= bar.bottom, onScreen: f.bottom <= innerHeight, siteFoot: $("#sitefoot").hidden, words: $("#b-results .site-foot").textContent.includes(QS_WORDS) };
  }), { below: true, onScreen: true, siteFoot: true, words: true });
});

web("a question opens over the results with its scheme, its Open in new page another tab; a multiple-choice answer boxed", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  await page.click(".card [data-act='b-open']");
  await until(page, () => document.querySelector(".b-modal .sheet"));
  await page.keyboard.press("Escape");
  await page.evaluate(() => { B.preview = C.entries.find(e => e.type === "written").id; B.previewTab = "question"; renderModal(); });   // (the first cards: multiple choice)
  await until(page, () => document.querySelector(".b-modal .sheet"));
  await page.click('.b-modal [data-act="b-tab"][data-v="scheme"]');
  await until(page, () => document.querySelector(".b-modal .b-desk.filled .scheme"), null, "the scheme drawn");
  assert.equal(await page.$eval('.b-modal a[data-go="question"]', a => a.target), "_blank");
  await page.evaluate(() => { B.preview = C.entries.find(e => e.type === "mcq").id; B.previewTab = "scheme"; renderModal(); });
  await until(page, () => document.querySelector(".b-modal .answer-box"), null, "the answer boxed");
  await page.keyboard.press("Escape");
  await page.click('[data-act="b-view"][data-v="table"]');
  await until(page, () => document.querySelector(".b-table"));
  await page.click(".b-table tbody tr td:nth-child(2)");
  await until(page, () => document.querySelector(".b-modal .sheet"), null, "a table row's question");
});

web("units: a unit's name opens its topics picking none, the whole unit one chip; each counts what picking it lists, only one with none grey", { at: "n5-graphic-communication/browse" }, async page => {
  await until(page, () => document.querySelector(".b-unit .count"));
  await page.click(".filters .b-unit .b-unit-open");
  assert.ok(await page.evaluate(() => document.querySelectorAll(".filters .b-topics").length === 1 && !B.sel.topic?.size), "its topics, none picked");
  await page.click('.filters [data-act="f-unit"]');
  assert.ok(await page.evaluate(() => $$('#b-applied .chip[data-f="topic"]').length === 1 && !!$("#b-applied .chip[data-unit]")), "one chip");
  await page.click("#b-applied .chip[data-unit]");
  await until(page, () => !B.sel.topic?.size);
  const units = await page.evaluate(() => $$("#b-filters .b-unit").filter(el => el.dataset.unit !== "OFF").map(el => {
    const u = el.dataset.unit, shown = +el.querySelector(".count").textContent;
    B.sel.topic = new Set(topicsOfUnit(u)); const listed = results().length; B.sel = {};
    return { u, shown, listed, grey: !!C.unit[u].off };
  }));
  assert.deepEqual(units.filter(x => x.shown !== x.listed || (x.shown === 0) !== x.grey), []);
  assert.ok(await page.evaluate(() => !$(".b-cycle") && (!C.unit.OFF || C.unit.OFF.colour === "off" && $('.b-unit[data-unit="OFF"] .count').textContent === "0")), "the unit off the course grey, counting 0");
  assert.ok(await page.evaluate(() => $$(".card .b-tagrow").every(r => r.scrollWidth <= r.clientWidth + 1)), "a card's units and topics fit their lines");
});

web("Select: Ctrl+A picks every result", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  await page.click('[data-act="b-selecting"]');
  await page.keyboard.press("Control+a");
  assert.ok(await page.evaluate(() => B.picked.size === results().length && results().length > 1));
});

web("a part filter cuts the parts it leaves out where they were, with a note, Show and Hide; the scheme too; a question added keeps the cut", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  const id = await page.evaluate(() => { B.sel.hard = new Set(["yes"]); update(); const id = results().find(e => browseKeep(e))?.id; B.preview = id; B.previewTab = "question"; renderModal(); return id; });
  await until(page, () => document.querySelector(".b-modal .q-cut"));
  assert.match(await page.$eval(".b-modal .q-cut", el => el.textContent), /hidden by your filters/);
  assert.ok(await page.evaluate(id => { toggleBasket(id); const cut = BD.keep.get(id)?.length < bdLeaves(id).length; toggleBasket(id); return cut; }, id), "added from Browse, its cut parts left out");
  const cuts = await page.$$eval(".b-modal .q-cut:not(.q-shown)", els => els.length);
  await page.click(".b-modal .q-cut:not(.q-shown) .q-cut-show");
  await until(page, n => document.querySelector(".b-modal .sheet") && document.querySelectorAll(".b-modal .q-cut:not(.q-shown)").length < n && document.querySelector(".b-modal .q-shown"), cuts, "Show");
  await page.click(".b-modal .q-shown .q-cut-show");
  await until(page, n => document.querySelector(".b-modal .sheet") && document.querySelectorAll(".b-modal .q-cut:not(.q-shown)").length === n && !document.querySelector(".b-modal .q-shown"), cuts, "Hide");
  // (a question whose scheme has rows of the parts cut: the scheme cuts them, with its note)
  const cutRows = await page.evaluate(async () => {
    const ids = results().filter(e => browseKeep(e) && e.type === "written").slice(0, 40).map(e => e.id);
    await need(ids);
    return ids.find(id => { const q = C.q[id], keep = withRevealed(id, browseKeep(C.byId[id]));
      return CORE.scheme.schemeRows(q).length > CORE.scheme.schemeRows(q, k => k === "q" || keep.includes(k)).length; });
  });
  assert.ok(cutRows, "a question whose scheme has rows to cut");
  await page.evaluate(id => { B.preview = id; B.previewTab = "scheme"; renderModal(); }, cutRows);
  await until(page, () => document.querySelector(".b-modal .b-desk.filled .sheet"));
  assert.match(await page.$eval(".b-modal .q-cut", el => el.textContent), /hidden by your filters/);
});

web("search matches as printed (a point or a middle dot, a minus or a hyphen, a phrase in quotes); a kind finds questions by their parts; newest first keeps a year's papers together", { at: "higher-physics/browse" }, async page => {
  await page.evaluate(() => searchReady());
  await until(page, () => C.searchIn === true);
  const got = await page.evaluate(() => {
    const n = q => { B.q = q; return results().length; };
    const out = { dot: n("1.6"), middot: n("1·6"), unit: n("m s-1"), printed: n("m s − 1"), phrase: n('"kinetic energy"'), loose: n("kinetic energy") };
    B.q = ""; return out;
  });
  assert.ok(got.dot > 0 && got.dot === got.middot && got.unit > 0 && got.unit === got.printed && got.phrase > 0 && got.phrase <= got.loose, JSON.stringify(got));
  const kinds = await page.evaluate(() => { B.sel = { kind: new Set(["explanation"]) }; const n = results().length; B.sel = {}; return { n, whole: C.entries.filter(e => e.in_spec !== "no" && e.kind === "explanation").length }; });
  assert.ok(kinds.n > kinds.whole, JSON.stringify(kinds));
  assert.ok(await page.evaluate(() => { B.sort = "new"; const r = results(), papers = r.filter(e => year(e) === year(r[0])).map(e => e.source.paper + e.source.section);
    return papers.every((p, i) => !i || p === papers[i - 1] || !papers.slice(i).includes(papers[i - 1])); }), "a year's papers one after another");
});

web("a question printed in other papers too names them in Browse's window and on its page; the Years filter and the search find it by them", { at: "higher-physics/browse" }, async page => {
  await page.evaluate(() => searchReady());
  await until(page, () => C.searchIn === true);
  const copy = await page.evaluate(() => { const e = C.entries.find(e => copiesOf(e).some(c => year(c) !== year(e))), c = copiesOf(e).find(c => year(c) !== year(e));
    return { id: e.id, also: alsoIn(e), name: longLabel(c), y: year(c), ref: shortLabel(c) }; });
  assert.ok(copy.also.includes(copy.name), JSON.stringify(copy));
  assert.deepEqual(await page.evaluate(({ id, y, ref }) => {
    B.sel = { year: { lo: y, hi: y } }; const byYear = results().some(e => e.id === id); B.sel = {};
    B.q = ref; const bySearch = results().some(e => e.id === id); B.q = "";
    return { byYear, bySearch }; }, copy), { byYear: true, bySearch: true });
  await page.evaluate(id => { B.preview = id; updateResults(); }, copy.id);
  await until(page, () => document.querySelector(".b-modal .b-pv-also"));
  assert.equal(await page.$eval(".b-modal .b-pv-also", el => el.textContent), copy.also);
  await page.evaluate(id => { B.preview = null; updateResults(); go("question", id); }, copy.id);
  await until(page, () => document.querySelector(".pagehead .ph-sub"));
  assert.equal(await page.$eval(".pagehead .ph-sub", el => el.textContent), copy.also);
});

web("a word printed only on a supplementary sheet finds its question, whose window and page show the sheet beside it", { at: "n5-graphic-communication/browse" }, async page => {
  await page.fill("#b-q", "fillets");                       // (printed on 2024 Q4's sheet, in no question's own text)
  await until(page, () => C.searchIn && results().some(e => e.id === "modern_2024_p1_q4"), null, "the sheet's question found");
  await page.evaluate(() => { B.preview = "modern_2024_p1_q4"; renderModal(); });
  await until(page, () => document.querySelector(".b-modal .b-pv-q .sheet") && document.querySelector(".b-modal .b-pv-sheets .sp-page img"));
  assert.ok(await page.evaluate(() => { const q = $(".b-pv-q").getBoundingClientRect(), s = $(".b-pv-sheets").getBoundingClientRect();
    return $(".b-modal-box").classList.contains("with-sheets") && s.left >= q.right && Math.abs(s.top - q.top) < 1; }), "the window: the sheet beside the question");
  // (the window's tags one row under the title, the rest as +N, which opens them out; its tabs floating at the question's
  //  foot, its actions at the window's foot's right beside sheets)
  await until(page, () => !document.querySelector(".b-pv-head .b-tagmore").hidden);
  assert.deepEqual(await page.evaluate(() => {
    const row = $(".b-pv-head .b-tagrow"), more = $(":scope > .b-tagmore", row), one = row.offsetHeight < 30, n = /^\+\d+$/.test(more.textContent);
    more.click();
    return { one, n, opened: row.classList.contains("all") && [...row.children].every(x => !x.hidden), float: getComputedStyle($(".b-pv-q > .b-pv-float")).position,
             parts: !!$(".b-pv-float .b-pv-tabs [data-act=b-tab]") && /Open in new tab/.test($(".b-pv-acts").textContent) && !!$(".b-pv-acts [data-add]"),
             corner: !$(".b-pv-q .b-pv-acts").offsetParent && !!$(".b-pv-sheets > .b-pv-float .b-pv-acts").offsetParent };
  }), { one: true, n: true, opened: true, float: "sticky", parts: true, corner: true });
  await page.keyboard.press("Escape");
  await go(page, ["question", "modern_2024_p1_q4"], () => document.querySelector(".q-sheets .sp-page img"));
  assert.ok(await page.evaluate(() => !$$(".qbar [role=tab]").some(t => /sheet/i.test(t.textContent)) && $(".q-sheets").getBoundingClientRect().left > $(".qmain").getBoundingClientRect().right),
            "the page: beside the question, no tab of its own");
});

web("the keyboard: the question's window and All filters take the focus and give it back; a redraw keeps it on the control pressed", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector("#b-list .card-ref a"));
  const id = await page.evaluate(() => document.querySelector("#b-list .card-ref a").dataset.id);
  await page.focus(`#b-list .card-ref a[data-id="${id}"]`);
  await page.keyboard.press("Enter");
  await until(page, () => document.querySelector(".b-modal"));
  assert.ok(await page.evaluate(() => $(".b-modal").contains(document.activeElement)), "the window has it");
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector(".b-modal"));
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.id), id, "given back to its result");
  await page.click('#b-filters [data-act="f-more"]');
  await until(page, () => document.querySelector(".b-mw"));
  assert.ok(await page.evaluate(() => $(".b-mw").contains(document.activeElement)), "All filters has it");
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.act), "f-more");
  await go(page, ["practice"], () => document.querySelector('[data-act="pr-count"][data-v="5"]'));
  await page.focus('[data-act="pr-count"][data-v="5"]');
  await page.keyboard.press("Enter");
  assert.deepEqual(await page.evaluate(() => [document.activeElement?.dataset?.act, document.activeElement?.dataset?.v]), ["pr-count", "5"]);
});

web("with a question open in Browse's window while adding to a paper, the bar's Paper builder goes to the builder", { at: "higher-physics/browse" }, async page => {
  await page.evaluate(() => { state.adding = true; B.preview = C.entries[0].id; updateResults(); });
  await until(page, () => document.querySelector(".b-modal .sheet"));
  await page.click('.nb-link[data-go="build"]');
  await until(page, () => state.page === "build" && !document.querySelector(".b-modal"));
});
