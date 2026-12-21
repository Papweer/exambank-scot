// Browse: its counts, stars, filters and search, the question's window, the table view, Select, a filter's parts cut
// where they were, supplementary sheets, a question printed in several papers, and the keyboard's focus.
import { web, go, until, frames, assert } from "./old-site.mjs";

const count = page => page.$eval("#b-count", el => parseInt(el.textContent.replace(/,/g, ""), 10));

const address = (page, search, what) => until(page, s => location.search === s, search, what);   // (written at most every 400 ms: browse.js)
web("Browse counts its results; a star puts Starred first in the filters, which lists the starred", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  assert.equal(await count(page), await page.evaluate(() => results().length));
  const chip = "#b-filters .b-f[data-f='starred'] [data-act='f-chip']";
  const id = await page.$eval(".card [data-act='b-star']", el => el.dataset.id);
  await page.click(".card [data-act='b-star']");
  await until(page, sel => document.querySelector(sel), chip);
  assert.equal(await page.evaluate(() => document.querySelector("#b-filters .b-f")?.dataset.f), "starred", "Starred first");
  await page.click(chip);
  await until(page, () => results().length === 1);
  assert.equal(await page.evaluate(() => results()[0].id), id);
  await page.reload();
  await until(page, () => C && document.querySelector(".card"));
  assert.deepEqual(await page.evaluate(() => [...B.starred]), [id], "kept over a reload");
});

web("the address carries the choices on the questions, the search and the order, and a link or a reload shows them; not those on what this browser keeps", { at: "higher-physics/browse?topic=ODU.motion" }, async page => {
  await until(page, () => document.querySelector(".card"));
  const listed = () => page.evaluate(() => results().map(e => e.id).join());
  assert.equal(await page.evaluate(() => results().map(e => e.id).sort().join()),
    await page.evaluate(() => C.entries.filter(e => e.in_spec !== "no" && e.topics.includes("ODU.motion")).map(e => e.id).sort().join()), "a topic named: chosen alone");
  await page.evaluate(() => {
    selOf("topic").add("ODU.forces"); Object.assign(selOf("marks"), { lo: 2, hi: 6 }); selOf("rel").add("Ek=½mv²"); selOf("starred").add("yes");
    B.q = "energy"; B.sort = "marks"; update();
  });
  await address(page, "?topic=ODU.motion,ODU.forces&marks=2-6&rel=Ek-half-mv2&q=energy&sort=marks", "Starred left out");
  await page.evaluate(() => { B.sel.starred.clear(); update(); });
  const chosen = await listed();
  await page.reload();
  await until(page, () => C && document.querySelector(".card"));
  assert.equal(await listed(), chosen, "the same after a reload");
  assert.equal(await page.$eval("#b-q", el => el.value), "energy");
  await page.click(".nb-link[data-go='practice']");
  await page.click(".nb-link[data-go='browse']");
  await until(page, () => document.querySelector(".card"));
  await address(page, "?topic=ODU.motion,ODU.forces&marks=2-6&rel=Ek-half-mv2&q=energy&sort=marks", "the bar's Browse, from another page: the choices kept");
  await page.evaluate(() => { B.sel = {}; B.q = ""; B.sort = "new"; toggleTopics(topicsOfUnit("ELEC"), true); setRange("year", 2018, FILTER.year.hi); });
  await address(page, "?topic=ELEC&year=2018-", "a whole unit by its id, a range to the newest open");
  await page.goto(await page.evaluate(() => location.href));
  await until(page, () => C && document.querySelector(".card"));
  assert.deepEqual(await page.evaluate(() => [[...B.sel.topic].sort().join(), B.sel.year.lo, B.sel.year.hi]),
    await page.evaluate(() => [topicsOfUnit("ELEC").sort().join(), 2018, FILTER.year.hi]), "the unit's topics, 2018 to the newest");
  await page.evaluate(() => { B.sel = {}; update(); });
  await address(page, "", "none chosen: none in the address");
});

web("a range's end chosen past the other: the two change places", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  const hi = ".b-mw select[data-range='year'][data-end='hi']";
  await page.evaluate(() => { B.more = true; setRange("year", 2018, 2020); });
  await until(page, sel => document.querySelector(sel), hi);
  await page.selectOption(hi, "2016");
  assert.deepEqual(await page.evaluate(() => [B.sel.year.lo, B.sel.year.hi]), [2016, 2018]);
});

web("the question words are fetched only as the search is first used", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  assert.ok(await page.evaluate(() => !C.searchIn), "not fetched before a search");
  await page.fill("#b-q", "capacitor");
  await until(page, () => C.searchIn === true, null, "fetched for the search");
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

web("units: each counts what picking it lists, only one with none grey; a card's units and topics fit their lines", { at: "n5-graphic-communication/browse" }, async page => {
  await until(page, () => document.querySelector(".b-unit .count"));
  const units = await page.evaluate(() => $$("#b-filters .b-unit").filter(el => el.dataset.unit !== "OFF").map(el => {
    const u = el.dataset.unit, shown = +el.querySelector(".count").textContent;
    B.sel.topic = new Set(topicsOfUnit(u)); const listed = results().length; B.sel = {};
    return { u, shown, listed, grey: !!C.unit[u].off };
  }));
  assert.deepEqual(units.filter(x => x.shown !== x.listed || (x.shown === 0) !== x.grey), []);
  assert.ok(await page.evaluate(() => !$(".b-cycle") && (!C.unit.OFF || C.unit.OFF.colour === "off" && $('.b-unit[data-unit="OFF"] .count').textContent === "0")), "the unit off the course grey, counting 0");
  assert.ok(await page.evaluate(() => $$(".card .b-tagrow").every(r => r.scrollWidth <= r.clientWidth + 1)), "a card's units and topics fit their lines");
});

web("a part filter cuts the parts it leaves out where they were, with a note; the scheme too; a question added keeps the cut", { at: "higher-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  const id = await page.evaluate(() => { B.sel.hard = new Set(["yes"]); update(); const id = results().find(e => browseKeep(e))?.id; B.preview = id; B.previewTab = "question"; renderModal(); return id; });
  await until(page, () => document.querySelector(".b-modal .q-cut"));
  assert.ok(await page.$eval(".b-modal .q-cut .q-cut-show", el => el.dataset.labels), "the parts the filters hide, cut with a Show");
  assert.ok(await page.evaluate(id => { toggleBasket(id); const cut = BD.keep.get(id)?.length < bdLeaves(id).length; toggleBasket(id); return cut; }, id), "added from Browse, its cut parts left out");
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
  assert.ok(await page.$eval(".b-modal .q-cut .q-cut-show", el => el.dataset.labels), "the parts the filters hide, cut with a Show");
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
  const both = await page.evaluate(() => {                 // (a unit and a kind: a question in only if one part is both, and the count says as much)
    const odu = new Set(topicsOfUnit("ODU"));
    B.sel = { topic: odu }; const count = counts(FILTER.kind).open;
    B.sel = { topic: odu, kind: new Set(["open"]) }; const r = results(), m = filterMatch();
    const fit = r.every(e => markedParts(e).some(p => partFits(p, m, e))), split = C.entries.some(e => e.id === "modern_2022_p2_q6" && r.includes(e));
    B.sel = {}; return { n: r.length, count, fit, split };
  });
  assert.ok(both.n > 0 && both.n === both.count && both.fit && !both.split, JSON.stringify(both));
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
  await until(page, () => document.querySelector(".b-modal .b-pv-title b"));
  assert.equal(await page.$eval(".b-modal .b-pv-title b", el => el.title), copy.also);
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
  await page.keyboard.press("Escape");
  await go(page, ["question", "modern_2024_p1_q4"], () => document.querySelector(".q-sheets .sp-page img"));
  assert.ok(await page.evaluate(() => $$(".qbar [role=tab]").filter(t => t.offsetParent).every(t => ["question", "scheme"].includes(t.dataset.v)) && $(".q-sheets").getBoundingClientRect().left > $(".qmain").getBoundingClientRect().right),
            "the page: beside the question, no tab of its own");
});

web("words printed only in a question's marking scheme find it", { at: "higher-physics/browse" }, async page => {
  await page.fill("#b-q", '"which angle applies"');        // (2015 Q1's scheme, in no question's own text)
  await until(page, () => C.searchIn && results().some(e => e.id === "modern_2015_p2_q1"), null, "the scheme's question found");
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


web("a question with no topic yet passes the topic filter when its whole unit is chosen, and only then", { at: "higher-physics/browse" }, async page => {
  const got = await page.evaluate(() => {
    const e = { ...C.entries[0], topics: [] }, ts = topicsOfUnit(e.unit);
    const other = C.units.find(u => u.id !== e.unit && topicsOfUnit(u.id).length).id;
    const on = chosen => test(FILTER.topic, e, { sel: { topic: new Set(chosen) } });
    return [on(ts), on(ts.slice(1)), on(topicsOfUnit(other)), on([...ts, ...topicsOfUnit(other)]), test(FILTER.topic, { ...e, unit: "NONE" }, { sel: { topic: new Set(ts) } })];
  });
  assert.deepEqual(got, [true, false, false, true, false]);
});
