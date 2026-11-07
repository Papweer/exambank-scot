// End-to-end check of the website (site/build/, made by `.venv/bin/python site/build.py`) in a headless browser:
//   npm test                          (Firefox where Playwright has it, else Chromium, as on the run machine; BROWSER=chromium or firefox to choose)
// Serves the build on a free local port (site/serve.py: the page at every address, as a host serves it), walks every
// page (Browse, a question's page by its address, Back and Forward, Practice in both modes and a shared set, the paper
// builder with its covers, marking instructions, export and a share link, a question's credits on its page and on a built
// paper's last page, the editor briefly (a copy saved), My library, the theme menu) and fails on any failed check, page
// error, console error, failed request or data file fetched without its version.
import { chromium, firefox } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { serveBuild, useChromium } from "./serve.mjs";

const { base, out: OUT, close } = await serveBuild();

const browser = await (useChromium() ? chromium : firefox).launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const answerLeave = p => p.on("dialog", d => d.type() === "beforeunload" ? d.accept() : d.dismiss());   // (a reload with work not saved: the browser's asking, answered)
answerLeave(page);
const problems = [];
let failed = 0, attacking = false, blocked = 0;
const check = (ok, label, info = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${label}${!ok && info ? `: ${info}` : ""}`); };
const watch = p => {
  p.on("pageerror", e => problems.push(`page error: ${e.message}`));
  p.on("console", m => {
    if (m.type() !== "error" || /downloadable font/.test(m.text())) return;
    if (attacking && /Content Security Policy/.test(m.text())) return void blocked++;   // (a tampered file's handlers, refused by the CSP too: expected)
    problems.push(`console: ${m.text()}${process.env.WHERE ? ` @ ${JSON.stringify(m.location())} ${p.url()}` : ""}`);
  });
  p.on("response", r => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url()}`); });
  p.on("request", r => { if (/\/data\/.+\.(json|png|jpg)/.test(r.url()) && !/\?v=\w+/.test(r.url())) problems.push(`no version: ${r.url()}`); });
  p.on("request", r => { if (/^https?:/.test(r.url()) && !r.url().startsWith(base)) problems.push(`another site: ${r.url()}`); });   // (About says none is)
};
watch(page);
const finish = async () => {
  for (const p of problems) check(false, p);
  if (failed) await page.screenshot({ path: path.join(OUT, "site-failure.png") }).catch(() => {});
  await browser.close();
  close();
  console.log(failed ? `${failed} failed` : "all passed");
  process.exit(failed ? 1 : 0);
};
process.on("uncaughtException", async err => { check(false, "a step threw", err.message.split("\n")[0]); await finish(); });
const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 30000 });
const visit = async (where, ready) => { await page.evaluate(([p, a]) => go(p, a), where); await until(ready); };   // (the app's own move: what the page holds stays)
const count = () => page.$eval("#b-count", el => parseInt(el.textContent.replace(/,/g, ""), 10));

// ---------- the start page; Browse: a course, named in the address; filters, search, a question opened ----------
const fontsAsked = [];                                          // (the questions' fonts: none fetched by a page drawing no question)
page.on("request", r => { if (/\/fonts\/sqa-/.test(r.url())) fontsAsked.push(r.url()); });
await page.goto(base);
await until(() => document.querySelector(".landing [data-act='course-menu']") && document.querySelector(".pop.cp"));
check(await page.evaluate(() => C === null && location.pathname === "/" && !document.querySelector("#navbar [data-go].nb-link")
        && document.querySelectorAll("#navbar .nb-link.nb-off").length === 4 && document.querySelector('[data-act="settings"]').disabled),
      "a first visit opens a page with only a button to choose a subject, the course picker over it, no course loaded, the bar's pages greyed");
check(await page.$eval("#sitefoot", el => !el.hidden && el.textContent.startsWith("The past-paper questions and marking instructions on this website are an original creation of Qualifications Scotland.")
        && el.querySelector(".sf-about").getAttribute("href") === "/about"), "and the start page's foot, its About at /about");
const pills = await page.evaluate(() => ({ levels: [...document.querySelectorAll(".cp-card small")].map(s => s.textContent),
  counts: LEVELS.map(([, name]) => plural(SITE.courses.filter(c => c.level === name).length, "course")),
  listed: LEVELS.map(([id]) => cpBoxes(id).match(/data-act="cp-pick"/g).length), all: LEVELS.map(([, name]) => SITE.courses.filter(c => c.level === name).length) }));
check(pills.levels.join() === pills.counts.join() && pills.listed.join() === pills.all.join(), "it lists every course on the site, level by level", JSON.stringify(pills));
check(await page.evaluate(() => !state.starred.size && !localStorage.getItem("qb-course")), "a first visit: no course starred, none kept as chosen");
check(!fontsAsked.length, "the start page fetches none of the questions' fonts", fontsAsked.join(" "));
const pillsAt = () => page.evaluate(() => [...document.querySelectorAll(".cp-pill")].map(p => { const r = p.getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round).join(","); }).join(" "));
await page.evaluate(() => document.fonts.ready);              // (the page's font in, and the picker's opening slide over:
await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished)));   //  nothing moves under the measuring)
const unstarring = await pillsAt();
await page.click('[data-act="cp-star-edit"]');
check(await pillsAt() === unstarring && !!(await page.$(".cp-pill .cp-star")), "Choose starred moves no subject");
await page.click('[data-act="cp-star-edit"]');
const cpSize = () => page.$eval(".pop.cp", el => `${Math.round(el.offsetWidth)}x${Math.round(el.offsetHeight)}`);
const sizes = [await cpSize()];
for (const lv of ["higher", "ah", "n5"]) { await page.click(`.pop [data-act="cp-level"][data-v="${lv}"]`); sizes.push(await cpSize()); }
check(new Set(sizes).size === 1, "the picker keeps its size as the level changes", sizes.join(" "));   // (every level's boxes drawn, one over another)
await page.click('.cp-boxes.on .cp-pill[data-act="cp-pick"][data-subject="Biology"]');   // (a course of both kinds of question, chosen by name)
await until(() => document.querySelectorAll(".hm .hm-card").length === 4);
check(await page.evaluate(() => location.pathname === "/n5-biology/home"), "the address names the course and the page", await page.evaluate(() => location.pathname));
check(await page.$eval("#sitefoot", el => el.textContent.startsWith("The past-paper questions and marking instructions on this website are an original creation of Qualifications Scotland.")),
      "the start page's foot has its own line about the site's content");
check(await page.$eval("#sitefoot .sf-about", (a, at) => a.getAttribute("href") === at, await page.evaluate(() => addressOf("about"))), "and a link to About");
check(await page.$eval("#sitefoot .sf-maker", a => a.closest("p").textContent.endsWith("Made by Papweer") && a.href === "https://github.com/Papweer" && a.target === "_blank"),
      "and who made it, linked to their GitHub in a new tab");
const footWords = () => page.evaluate(() => [...document.querySelectorAll(".site-foot")].filter(f => !f.hidden).map(f => f.querySelector("p:not(:last-child)")?.textContent || "").join("|"));
await visit(["practice"], () => document.querySelector(".pr-setup"));
check(await footWords() === "", "Practice's setup, which shows no question, has no wording in its foot");
await visit(["about"], () => document.querySelector(".ab"));
check(await page.$eval(".ab", el => el.textContent.includes(SITE.contact) && /Privacy/.test(el.textContent) && el.querySelectorAll('a[href^="ui-fonts/"]').length === SITE.fonts.length
        && /Qualifications Scotland's grade statistics and course reports/.test(el.textContent)),
      "About gives the contact address, the privacy note, the fonts' licences and the reports' credit");
const lic = await page.evaluate(async () => {
  const texts = await Promise.all(SITE.software.map(([, , at]) => fetch(at).then(r => r.ok ? r.text() : ""))), lib = await fetch("pdf-lib/pdf-lib.min.js").then(r => r.text());
  return { all: texts.every(Boolean), pako: texts.some(t => /pako 1\./.test(t) && /Jean-loup Gailly/.test(t)), map: /sourceMappingURL/.test(lib) };
});
check(lic.all && lic.pako && !lic.map, "every library's licence is served, what the PDF libraries roll in (pako, zlib) among them, and no source map is named", JSON.stringify(lic));
await page.evaluate(() => go("home"));
await page.click('.hm [data-go="browse"]');
await until(() => document.querySelectorAll(".card").length > 0);
check(await page.evaluate(() => document.documentElement.dataset.scheme === "default-light" || document.documentElement.dataset.scheme === "default-dark"), "a default colour scheme");
const starChip = "#b-filters .b-f[data-f='starred'] [data-act='f-chip']";
check(await page.evaluate(sel => !B.starred.size && !document.querySelector(sel), starChip), "no question starred at first, and no Starred in the filters");
const starred = await page.$eval(".card [data-act='b-star']", el => el.dataset.id);
await page.click(".card [data-act='b-star']");
await until(sel => document.querySelector(sel), starChip);   // (Starred first in the filters once one is: the starred only, a press away)
check(await page.evaluate(sel => document.querySelector("#b-filters .b-f")?.dataset.f === "starred" && document.querySelector(sel).textContent.includes("1"), starChip), "a question starred: Starred first in the filters, with its count");
await page.click(starChip);
await until(() => results().length === 1);
check(await page.evaluate(id => results()[0].id === id, starred), "Starred lists the starred questions");
await page.click(starChip);
await until(() => results().length > 1);
const all = await count();
check(all > 100, "Browse counts the course's questions", String(all));
await page.setViewportSize({ width: 1366, height: 650 });     // (a laptop's screen: the filters are pushed up there if anything does)
await page.evaluate(() => new Promise(ok => requestAnimationFrame(() => { scrollTo(0, document.scrollingElement.scrollHeight); requestAnimationFrame(() => requestAnimationFrame(ok)); })));
check(await page.evaluate(() => {
  const f = document.querySelector(".browse .filters").getBoundingClientRect(), bar = document.querySelector("#navbar").getBoundingClientRect();
  return f.top >= bar.bottom && f.bottom <= innerHeight && document.querySelector("#sitefoot").hidden
    && document.querySelector("#b-results .site-foot").textContent.includes("This content is an original creation of Qualifications Scotland.");
}), "Browse's foot, with Qualifications Scotland's wording, is under its results; at the page's end the filters stay clear of the bar");
await page.evaluate(() => scrollTo(0, 0));
await page.setViewportSize({ width: 1400, height: 900 });
check(await page.evaluate(() => !C.mine?.length && !document.querySelector('.filters .b-f[data-f="mine"]')), "no filter for your own questions before there are any");
await page.click('.b-f[data-f="type"] .chip[data-v="mcq"]');
await until(n => parseInt(document.querySelector("#b-count").textContent.replace(/,/g, ""), 10) < n, all);
const mcq = await count();
await page.fill("#b-q", "capacitor");
await until(n => parseInt(document.querySelector("#b-count").textContent.replace(/,/g, ""), 10) < n, mcq);
check(true, "the type filter and the search narrow the results");
await until(() => C.searchIn === true);
check(await page.evaluate(() => typeof C.searchV === "string" && Object.keys(C.search).length > C.entries.length / 2),
      "the question words come in a file of their own, fetched as the search is first used");
await page.click('[data-act="f-clear"]');
await until(n => parseInt(document.querySelector("#b-count").textContent.replace(/,/g, ""), 10) === n, all);
await page.click(".card [data-act='b-open']");
await until(() => document.querySelector(".b-modal .sheet"));
await page.click('.b-modal [data-act="b-tab"][data-v="scheme"]');
await until(() => document.querySelector(".b-modal .sheet, .b-modal .answer-key"));
check(true, "a question opens over the results, with its scheme");
check(await page.$eval('.b-modal a[data-go="question"]', a => a.target === "_blank"), "its Open in new page opens another tab");
await page.evaluate(() => { B.preview = C.entries.find(e => e.type === "mcq").id; B.previewTab = "scheme"; renderModal(); });
await until(() => document.querySelector(".b-modal .answer-box"));
check(true, "a multiple-choice answer is boxed on its question");
await page.keyboard.press("Escape");
await page.click(".filters .b-unit .b-unit-open");
check(await page.evaluate(() => document.querySelectorAll(".filters .b-topics").length === 1 && !B.sel.topic?.size), "a unit's name opens its topics, picking none");
await page.click('.filters [data-act="f-unit"]');
check(await page.evaluate(() => document.querySelectorAll('#b-applied .chip[data-f="topic"]').length === 1 && document.querySelector('#b-applied .chip[data-unit]')), "a whole unit chosen: one chip");
await page.click('#b-applied .chip[data-unit]');
await until(() => !B.sel.topic?.size);
check(await page.evaluate(() => [...document.querySelectorAll(".card .b-tagrow")].every(r => r.scrollWidth <= r.clientWidth + 1)), "a card's units and topics fit their lines");
check(await page.evaluate(() => !document.querySelector(".b-cycle") && (!C.unit.OFF || C.unit.OFF.colour === "off" && document.querySelector('.b-unit[data-unit="OFF"] .count').textContent === "0")),
      "no current-course box: the unit off the course grey, counting 0 until one of its topics is chosen");
await page.click('[data-act="b-view"][data-v="table"]');
await until(() => document.querySelector(".b-table"));
await page.click(".b-table tbody tr td:nth-child(2)");
await until(() => document.querySelector(".b-modal .sheet"));
check(true, "a table row's click opens its question");
await page.keyboard.press("Escape");
await page.click('[data-act="b-view"][data-v="cards"]');
await page.click('[data-act="b-selecting"]');
await page.keyboard.press("Control+a");
check(await page.evaluate(() => B.picked.size === results().length && results().length > 24), "Ctrl+A in Select picks every result");
await page.click('[data-act="b-selecting"]');
await page.evaluate(() => { B.sel.hard = new Set(["yes"]); update(); });   // (a part filter: the parts it leaves out are cut where they were, Show draws them)
const cutOne = await page.evaluate(() => results().find(e => browseKeep(e))?.id);
await page.evaluate(id => { B.preview = id; B.previewTab = "question"; renderModal(); }, cutOne);
await until(() => document.querySelector(".b-modal .q-cut"));
check(/hidden by your filters/.test(await page.$eval(".b-modal .q-cut", el => el.textContent)), "parts a filter leaves out are cut, with a note");
await page.evaluate(id => toggleBasket(id), cutOne);
check(await page.evaluate(id => BD.keep.get(id)?.length < bdLeaves(id).length, cutOne), "a question added from Browse leaves out the parts its filters do");
await page.evaluate(id => toggleBasket(id), cutOne);
const cuts = await page.$$eval(".b-modal .q-cut:not(.q-shown)", els => els.length);
await page.click(".b-modal .q-cut:not(.q-shown) .q-cut-show");
await until(n => document.querySelector(".b-modal .sheet") && document.querySelectorAll(".b-modal .q-cut:not(.q-shown)").length < n && document.querySelector(".b-modal .q-shown"), cuts);
check(true, "Show draws them, under a line with Hide");
await page.click(".b-modal .q-shown .q-cut-show");
await until(n => document.querySelector(".b-modal .sheet") && document.querySelectorAll(".b-modal .q-cut:not(.q-shown)").length === n && !document.querySelector(".b-modal .q-shown"), cuts);
check(true, "Hide leaves them out again");
await page.evaluate(() => { B.previewTab = "scheme"; renderModal(); });   // (the marking scheme cuts their rows too)
await until(() => document.querySelector(".b-modal .b-desk.filled .sheet"));
check(await page.evaluate(id => { const q = C.q[id], keep = withRevealed(id, browseKeep(C.byId[id]));
  const out = CORE.scheme.schemeRows(q).length > CORE.scheme.schemeRows(q, k => k === "q" || keep.includes(k)).length;
  return !out || /hidden by your filters/.test(document.querySelector(".b-modal .q-cut")?.textContent); }, cutOne), "the marking scheme cuts their rows, with a note");
if (await page.$(".b-modal .q-cut:not(.q-shown)")) {
  await page.click(".b-modal .q-cut:not(.q-shown) .q-cut-show");
  await until(() => document.querySelector(".b-modal .q-shown"));
  await page.click(".b-modal .q-shown .q-cut-show");
  await until(() => document.querySelector(".b-modal .b-desk.filled .sheet") && !document.querySelector(".b-modal .q-shown"));
  check(true, "and Show and Hide there too");
}
await page.keyboard.press("Escape");
await page.evaluate(() => { delete B.sel.hard; update(); });

// ---------- a question's page ----------
const qid = await page.evaluate(() => C.entries.find(e => e.type === "written").id);
await visit(["question", qid], () => document.querySelector(".ph-title") && document.querySelector(".main .sheet"));
check(true, "a question's page draws the question");
await page.reload();
await until(() => document.querySelector(".ph-title") && document.querySelector(".main .sheet"));
check(await page.evaluate(id => location.pathname.endsWith(`/question/${id}`) && state.arg === id, qid), "its address opens it again on a reload");
check(await page.evaluate(id => document.title === pageTitle() && document.title.startsWith(`${C.title} ${titleOf(C.byId[id])}`), qid), "the tab's title names the course and the question", await page.title());
{                                                               // (what a search engine reads beside the title: its address is served the start page)
  const head = await page.evaluate(id => ({ d: $('meta[name="description"]').content, c: $('link[rel="canonical"]')?.href, s: $(".q-scheme-words")?.textContent || "",
    lead: `${C.title} ${titleOf(C.byId[id])}: `, at: `https://${SITE.domain}${addressOf("question", id)}` }), qid);
  check(head.d.startsWith(head.lead) && head.d.length > head.lead.length + 20 && head.d.length <= 160 && head.c === head.at && head.s.length > 20,
        "a question's page has its own description and canonical address, and its marking scheme's words", JSON.stringify(head));
}
check(await page.evaluate(id => B.starred.has(id) && B.starred.size === 1, starred), "a question starred stays starred after a reload");
{                                                               // (a write the browser refuses, its storage full: said once)
  const refused = await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    $("#toasts").innerHTML = "";
    const kept = [store.set("zoom", 1), store.set("zoom", 1)];
    Storage.prototype.setItem = set;
    const said = $$("#toasts .toast").filter(t => /not keeping/.test(t.textContent)).length;
    $("#toasts").innerHTML = "";
    return { kept, said };
  });
  check(!refused.kept.some(Boolean) && refused.said === 1, "a write the browser's full storage refuses is said, once", JSON.stringify(refused));
}
{                                                               // (two tabs: each writes on what is stored, not on its own copy, and
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }), at = `${base}${await page.evaluate(() => C.id)}/browse`;   //  hears the
  const [one, two] = [await ctx.newPage(), await ctx.newPage()];   //  other's)
  for (const p of [one, two]) { watch(p); await p.goto(at); await p.waitForFunction(() => typeof C !== "undefined" && C && document.querySelector("#b-q"), null, { timeout: 30000 }); }
  const ids = await one.evaluate(() => C.entries.slice(0, 2).map(e => e.id));
  await one.evaluate(id => { toggleStar(id); noteTry(id, 1, 2); }, ids[0]);
  await two.waitForFunction(id => !!recOf(id), ids[0], { timeout: 5000 }).catch(() => {});   // (Chromium's storage reaches another tab's process a moment later)
  await two.evaluate(id => { toggleStar(id); noteTry(id, 2, 2); }, ids[1]);
  await one.waitForFunction(id => B.starred.has(id), ids[1], { timeout: 5000 }).catch(() => {});
  const both = await one.evaluate(([a, b]) => ({ stored: (store.get("starred")[C.id] || []).length, tries: [a, b].filter(x => store.get("record")[C.id]?.[x]).length,
    heard: B.starred.has(b) && !!recOf(b) }), ids);
  check(both.stored === 2 && both.tries === 2 && both.heard, "two tabs: each one's stars and tries kept, and heard by the other", JSON.stringify(both));
  await ctx.close();
}
{                                                               // (the browser's print; the page's title and its sheet
  const printedQ = () => page.evaluate(() => {                  //  at its printed size, nothing of the app's, in the light scheme's ink)
    const s = $(".main .desk > .sheet"), shown = el => !!el && getComputedStyle(el).display !== "none";
    return { title: shown($(".ph-title")), sheet: shown(s), width: s.getBoundingClientRect().width / Math.min(PRINT * s._fit.w, PRINT_ROOM.w),
             app: [".navbar", ".qbar", ".ph-actions", ".side > .panel:not(.q-sheets)"].filter(q => shown($(q))), ink: getComputedStyle($(".app")).color }; });
  await page.emulateMedia({ media: "print" });
  const light = await printedQ();
  await page.evaluate(() => { document.documentElement.dataset.scheme = THEMES.dark[0][0]; });
  const dark = await printedQ();
  await page.emulateMedia({ media: null });
  await page.evaluate(() => applyTheme());
  check(light.title && light.sheet && Math.abs(light.width - 1) < 0.01 && !light.app.length && light.ink === dark.ink && dark.ink === "rgb(22, 24, 27)",
        "printed, a question's page is its title and its sheet at its printed size, black on white in a dark scheme too", JSON.stringify([light, dark]));
}
{                                                               // (a face of the questions' font that fails to load stops nothing: the
  const p = await browser.newPage({ viewport: { width: 1200, height: 800 } }), errors = [];   //  question drawn, and a toast says so)
  p.on("pageerror", e => errors.push(e.message));
  await p.route(/sqa-font-Bold\.woff2/, r => r.abort());
  await p.goto(`${base}${await page.evaluate(() => C.id)}/question/${qid}`);
  await p.waitForFunction(() => document.querySelector(".main .sheet") && /font did not load/.test(document.querySelector("#toasts").textContent), null, { timeout: 30000 }).catch(() => {});
  const got = await p.evaluate(() => ({ sheet: !!document.querySelector(".main .sheet"), said: /font did not load/.test(document.querySelector("#toasts").textContent) }));
  check(got.sheet && got.said && !errors.length, "a face of the questions' font failing to load: the question still drawn, and said", JSON.stringify({ ...got, errors }));
  await p.close();
}
const at = await page.evaluate(() => location.pathname);
await page.evaluate(() => go("question", "no_such_id"));
await until(() => state.page === "browse" && document.querySelector("#toasts .toast"));
check(/isn't on the site/.test(await page.textContent("#toasts")), "an unknown question's address: Browse, saying why");
await page.goBack();
await until(at => location.pathname === at && document.querySelector(".main .sheet"), at);
check(true, "Back then leaves it");
await page.goBack();
await until(() => document.querySelectorAll(".card").length > 0);
check(await page.evaluate(() => state.page === "browse"), "Back goes back to Browse");
await page.goForward();
await until(() => document.querySelector(".ph-title") && document.querySelector(".main .sheet"));

// ---------- the editor (briefly: npm run test:editor walks the whole of it): a copy edited and saved, in My questions ----------
await page.click('.ph-actions [data-act="edit"]');
await until(() => document.querySelectorAll(".ed-sheet").length > 1 && document.querySelector(".ed-status"));
const text = await page.evaluate(() => { const sf = ED.surfaces[0], b = edBoxes(sf).find(x => x.o.t === "text"), r = sf.el.getBoundingClientRect(); return { x: r.left + b.x + 8, y: r.top + b.y + b.h / 2 }; });
await page.mouse.click(text.x, text.y);
await page.keyboard.press("ArrowRight");
check((await page.textContent(".ed-status")).includes("Unsaved"), "the editor opens a copy; a move is a change not saved");
await page.click('[data-ed="save"]');
await until(() => location.pathname.includes("/edit/local-") && C.mine.length === 1);
check(true, "Save keeps the copy in My questions");
await page.click('[data-ed="back"]');
await until(() => !location.pathname.includes("/edit/"));
await visit(["question", await page.evaluate(() => C.mine[0].id)], () => document.querySelector(".main .sheet"));
check(await page.$eval(".main .sheet", el => /not the original/.test(el.querySelector(".q-adapted")?.textContent || "")), "the copy says under it that it is modified, not the original");
await page.evaluate(() => go("browse"));
await until(() => document.querySelector(".filters"));
check(await page.evaluate(() => !!document.querySelector('.filters .b-f[data-f="mine"] .chip[data-v="yes"]')), "your own questions: a filter on the sidebar once there are some");

// ---------- Practice: one at a time, then as a paper with its clock and its marking ----------
await visit(["practice"], () => document.querySelector(".pr-sum"));
const before = await page.evaluate(() => prPool().length);
await page.click('.pr-what [data-act="f-more"]');
await page.click('.b-mw .b-f[data-f="hard"] .chip[data-v="yes"]');
await page.click('.b-mw-foot [data-act="f-more-close"]');
check(await page.evaluate(n => prPool().length < n && PR.sel.hard?.has("yes") && !B.sel.hard?.size && !document.querySelector(".b-mw")
  && !!document.querySelector('.pr-what [data-act="f-remove"][data-f="hard"]'), before), "Practice's All filters: its own choices, a chip for each on the setup");
await page.click('.pr-what [data-act="f-clear"]');
await until(n => prPool().length === n, before);
const mix = await page.evaluate(() => {                   // (the papers in 10 questions, on average: 50 shuffles, and a true shuffle's
  const pool = prPool(), by = {}, k = 10;                   //  from the pool's questions per paper, whichever course the test is on)
  for (const e of pool) by[e.source.paper] = (by[e.source.paper] || 0) + 1;
  const absent = n => { let p = 1; for (let i = 0; i < k; i++) p *= Math.max(0, pool.length - n - i) / (pool.length - i); return p; };
  let seen = 0;
  for (let seed = 1; seed <= 50; seed++) seen += new Set(prShuffled(pool, seed).slice(0, k).map(e => e.source.paper)).size;
  return [seen / 50, Object.values(by).reduce((s, n) => s + 1 - absent(n), 0)];
});
check(mix[0] > mix[1] * .85, "Shuffled mixes the papers: 10 questions from as many papers as a true shuffle's, on average (4.3)", mix.join(" for "));
await page.click('[data-act="pr-opts"]');                   // (the orders: Shuffled, Newest paper first, each with multiple choice first)
await page.click('[data-act="pr-order"][data-v="paper"]');
const newest = await page.evaluate(() => prChosen().map(e => e.id));
await page.click("label.pr-mcfirst");
check(await page.evaluate(ids => { const got = prChosen(), k = got.findIndex(e => e.type !== "mcq");
  return [...document.querySelectorAll('[data-act="pr-order"]')].map(b => b.textContent.trim()).join("|") === "Shuffled|Newest paper first"
    && got.map(e => e.id).sort().join() === [...ids].sort().join() && (k < 0 || got.slice(k).every(e => e.type !== "mcq"))
    && ids.every((id, i) => !i || newestFirst(C.byId[ids[i - 1]], C.byId[id]) <= 0); }, newest),
  "Practice's orders: Newest paper first, and multiple choice first keeps the questions chosen, its own first");
await page.click("label.pr-mcfirst");
await page.click('[data-act="pr-order"][data-v="shuffle"]');
await page.click('[data-act="pr-opts"]');
await page.click('[data-act="pr-start"]');
await until(() => document.querySelectorAll(".pr-step").length > 0 && document.querySelector(".main .sheet"));
check(true, "Practice one at a time");
check(await page.evaluate(() => !document.querySelector(".pr-onepage .pagehead") && !!document.querySelector('.pr-onebar [data-act="pr-end"]')),
      "one at a time has no page head: its run bar is the top, End in it");
if (await page.evaluate(() => C.byId[PR.run.items[PR.run.i].id].type === "written")) {
  check(await page.evaluate(() => document.querySelector(".pr-one").classList.contains("solo") && !document.querySelector(".pr-answer").getClientRects().length
    && !!document.querySelector('.pr-qhead [data-act="pr-reveal"]')), "a written question takes the whole width, Show the marking scheme in its head");
  await page.click('.pr-qhead [data-act="pr-reveal"]');
  await until(() => document.querySelector(".pr-one.wide .pr-msdesk .sheet") && !document.querySelector('.pr-qhead [data-act="pr-reveal"]'));
}
check(await page.evaluate(() => { const q = document.querySelector(".pr-one > .pr-spanel").getBoundingClientRect(), a = document.querySelector(".pr-answer").getBoundingClientRect();
  return Math.abs(q.top - a.top) < 1 && Math.abs(q.bottom - a.bottom) < 1 && document.documentElement.scrollHeight <= innerHeight; }),
  "one at a time fits the screen, the question and the answer column (the letters, or the scheme shown) in line");
// (multiple choice clicked where it is printed: marked as a letter is one at a time, picked and cleared as a paper; zoomed,
// a click still picks and a press dragged moves the question)
await page.evaluate(() => startRun(C.entries.filter(e => e.type === "mcq" && e.answer).slice(0, 3), { mode: "one", name: "Options" }));
await until(() => document.querySelector(".main .q-opt"));
const opts = await page.evaluate(() => { const e = C.byId[PR.run.items[0].id]; return { n: $$(".q-opt").length, keys: optionKeys().length, wrong: optionKeys().find(k => k !== e.answer) }; });
check(opts.n === opts.keys, "a multiple-choice question's options are buttons where they are printed", JSON.stringify(opts));
await page.click(`.q-opt[data-v="${opts.wrong}"]`);
await until(() => document.querySelector(".main .answer-box.wrong"));
check(await page.evaluate(w => !document.querySelector(".q-opt") && PR.run.chosen[PR.run.items[0].id] === w && !!document.querySelector(`.answer-opt[data-v="${w}"][data-state="wrong"]`)
  && document.querySelectorAll(".main .answer-box:not(.wrong)").length === 1, opts.wrong), "an option clicked is marked as its letter is: the answer boxed in green, the wrong one in red");
await page.evaluate(() => startRun(C.entries.filter(e => e.type === "mcq" && e.answer).slice(0, 3), { mode: "paper", timer: "off", name: "Options" }));
await until(() => document.querySelector('.q-opt[data-i="0"][data-act="pr-pick"]'));
const picked = () => page.evaluate(() => ({ on: $$('.q-opt[data-i="0"][aria-pressed="true"]').map(b => b.dataset.v), letter: $$('#pr-mc-0 .answer-opt[aria-checked="true"]').map(b => b.dataset.v), chosen: Object.values(PR.run.chosen), boxed: $$(".main .answer-box").length }));
await page.click(`.q-opt[data-i="0"][data-v="${opts.wrong}"]`);
const one = await picked();
await page.click(`.q-opt[data-i="0"][data-v="${opts.wrong}"]`);
const none = await picked();
check(one.on.join() === opts.wrong && one.letter.join() === opts.wrong && one.chosen.join() === opts.wrong && !one.boxed && !none.on.length && !none.letter.length && !none.chosen.length,
      "as a paper an option clicked is picked, unmarked, with its letter, and clicked again is cleared", JSON.stringify([one, none]));
const onOpt = await page.evaluate(() => { const b = document.querySelector('.q-opt[data-i="0"]'), mid = () => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  b.scrollIntoView({ block: "center" });
  zmAt(zmPlace(b.closest(".desk > .sheet")), mid(), 2);
  const p = mid(); return document.elementFromPoint(...p) === b ? p : null; });   // (where the zoom put it, held to the box's edges)
check(!!onOpt, "zoomed, an option is still what is under the pointer");
await page.mouse.click(...onOpt);
const shift = () => page.evaluate(() => { const v = document.querySelector(".desk > .sheet")._zm; return [v.k, ...v.t]; });
const held = await shift();
check(held[0] === 2 && (await picked()).chosen.length === 1, "zoomed, an option clicked is still picked", JSON.stringify(held));
await page.mouse.move(...onOpt); await page.mouse.down(); await page.mouse.move(onOpt[0] - 40, onOpt[1] - 20, { steps: 4 }); await page.mouse.up();
const moved = await shift();
check((await picked()).chosen.length === 1 && Math.hypot(moved[1] - held[1], moved[2] - held[2]) > 10, "zoomed, a press on an option dragged moves the question and picks nothing", JSON.stringify([held, moved]));
await page.evaluate(() => { PR.mode = "paper"; PR.timer = "exam"; go("practice"); });
await until(() => document.querySelector('[data-act="pr-start"]'));
await page.click('[data-act="pr-start"]');
await until(() => document.querySelectorAll(".pr-pq").length > 0 && document.querySelector("#pr-timer"));
const pauseHeld = await page.evaluate(async () => { const b = $(".pr-pausebtn"); b.focus(); await new Promise(r => setTimeout(r, 1300)); return document.activeElement === b && b.isConnected; });
check(pauseHeld, "a timed paper's Pause keeps its place and its focus as the clock ticks");
await page.evaluate(() => { PR.run.used = 60; PR.run.finished = true; go("practice", "mark"); });
await until(() => document.querySelectorAll(".pr-section").length > 0);
check(true, "Practice as a paper, timed, then marked");
const run = await page.evaluate(() => PR.run.items.map(it => it.id).join());
await page.reload();
await until(() => document.querySelectorAll(".pr-section").length > 0);
check(await page.evaluate(ids => location.pathname.endsWith("/practice/mark") && PR.run?.finished && PR.run.items.map(it => it.id).join() === ids, run),
      "a set being marked comes back after a reload");
const set = await page.evaluate(() => { const ids = C.entries.slice(0, 3).map(e => e.id); return { ids: ids.join(), link: shareLink(ids, null, "paper") }; });
const shared = await browser.newPage(); answerLeave(shared);
watch(shared);
await shared.goto(set.link);
await shared.waitForFunction(() => typeof PR !== "undefined" && PR.src?.from === "link" && document.querySelector(".pr-sum"), null, { timeout: 30000 });
check(await shared.evaluate(() => [PR.src.ids.join(), PR.mode, location.pathname + location.hash]).then(([ids, mode, at]) => ids === set.ids && mode === "paper" && at.endsWith("/practice")),
      "a shared set's link opens it in Practice", set.link);
await shared.close();

// ---------- the paper builder: empty at first; then two booklets, covers with the notice, marking instructions, export, a
// share link ----------
await visit(["build"], () => document.querySelector(".bd-canvas .empty"));
check(await page.evaluate(() => !state.basket.length && !bdPaperList().length), "the builder starts on an empty paper, no paper saved");
check(/Unsaved/.test(await page.textContent(".bd-saveline")), "a paper never saved says so");
{                                                               // (axe's rules)
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(300);
  const unnamed = await page.evaluate(() => $$("button").filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== "hidden")
    .filter(b => !(b.getAttribute("aria-label") || b.innerText || b.title || "").trim()).map(b => b.dataset.act || b.className));
  await page.setViewportSize({ width: 1400, height: 900 });
  const dim = await page.evaluate(() => TH_ALL.filter(([, id]) => ["base", "mantle"].some(k => thContrast(TH_PAL[id].subtext0, TH_PAL[id][k]) < 4.5)).map(t => t[1]));
  check(!unnamed.length && !dim.length, "at 360 px every button of the builder has a name, and a zero count's chip reads at 4.5:1 in every scheme", JSON.stringify({ unnamed, dim }));
}
await page.evaluate(() => { const on = C.entries.filter(e => e.in_spec !== "no");
  state.basket = [...on.filter(e => e.type === "mcq").slice(0, 8), ...on.filter(e => e.type === "written" && e.marks <= 10).slice(0, 4)].map(e => e.id); go("build"); });
await until(() => document.querySelector(".bd-book .bd-page"));
{                                                               // (a new paper is a test; Exam pages turns the exam's on)
  const exam = () => page.evaluate(() => { const box = $("[data-bd-exam]"); return { on: box.checked, mixed: box.indeterminate, count: $(".bd-examfold .bd-link").textContent.trim() }; });
  const test = await page.evaluate(() => ({ first: $(".bd-page").dataset.kind, firstQ: !!$(".bd-page .bd-block[data-first]"), sheets: $$('.bd-page:is([data-kind="sheet"], [data-kind="cover"])').length }));
  const none = await exam();
  await page.click(".bd-exam > .bd-setrow > .check");
  await until(() => document.querySelector('.bd-page[data-kind="cover"]'));
  const all = await exam();
  if (!(await page.isVisible(".bd-exampieces"))) await page.click(".bd-examfold");
  await page.click('.bd-exampieces .check:has([data-bd-set="cover"])');
  const some = await exam();
  await page.click(".bd-exam > .bd-setrow > .check");
  const again = { ...await exam(), cover: await page.evaluate(() => BD.L.cover) };
  check(test.first === "questions" && test.firstQ && !test.sheets && !none.on && !none.mixed && /^0 of \d/.test(none.count),
        "a new paper is a test: no covers, sheets or exam pages, its first page a question's", JSON.stringify({ test, none }));
  check(all.on && !all.mixed && some.mixed && !some.on && /^5 of 6/.test(some.count) && again.on && again.cover,
        "Exam pages ticks the exam's pages at once; one of them left out shows −, and a tick brings them all", JSON.stringify({ all, some, again }));
  await page.evaluate(() => bdApply({ sheets: Object.fromEntries(C.sheets.map(s => [s.id, !s.separate])) }));   // (as an exam has them, for what follows)
}
await until(() => document.querySelectorAll(".bd-book .bd-page").length > 10);
const books = await page.$$eval(".bd-book", els => els.map(b => b.querySelectorAll(".bd-page").length));
check(books.length === 2 && books.every(n => n % 4 === 0), "two booklets of whole folded sheets", JSON.stringify(books));
{
  const drawn = () => page.evaluate(() => $$(".bd-book .bd-page").map(p => p.outerHTML.replace(/blob:[^"]+/g, "blob:")).join("\n"));
  const first = await page.evaluate(async () => { scrollTo(0, 0); redraw(); await Promise.resolve();
    const blocks = $$(".bd-book .bd-block:not(.bd-space)"), done = blocks.filter(w => w.firstElementChild);
    return { blocks: blocks.length, now: done.length, top: !!$(".bd-book .bd-block:not(.bd-space)")?.firstElementChild, left: BD.later.length }; });
  await until(() => !BD.later.length);
  const later = await drawn();
  await page.evaluate(() => { BD.eager = true; redraw(); });
  const eager = await drawn();
  await page.evaluate(() => { BD.eager = false; redraw(); });
  check(first.now > 0 && first.top && first.left > 0 && first.now + first.left === first.blocks && later === eager,
        "a change draws the questions in view at once and the rest after; then every page is as if drawn at once", JSON.stringify(first));
}
{
  const clear = () => page.evaluate(() => { toast("Removed question 3", () => {}); const t = $$(".toast").at(-1).getBoundingClientRect(), f = $(".bd-corner").getBoundingClientRect();
    return t.bottom <= f.top || t.top >= f.bottom ? "" : JSON.stringify([t.top, t.bottom, f.top, f.bottom]); });
  const wide = await clear();
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  const phone = await clear();
  await page.setViewportSize({ width: 1400, height: 900 }); await page.waitForTimeout(300);
  check(!wide && !phone, "a toast stands clear of the builder's zoom at the pages' foot, on a desktop and a phone", wide || phone);
}
{
  const tools = () => page.evaluate(() => {
    const id = paperItems().written[0], first = $(`.bd-block[data-item="${id}"][data-first]`);
    first.scrollIntoView({ block: "center" }); BD.hov = id; bdTools();
    const q = $(".bd-qtools"), t = q.getBoundingClientRect(), pg = first.closest(".bd-page").getBoundingClientRect();
    const out = { inside: t.left >= pg.left && t.right <= pg.right, narrow: q.classList.contains("narrow"), named: $$(".btn", q).every(b => b.textContent.trim()) };
    BD.hov = null; bdTools();
    return out;
  });
  const wide = await tools();
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.evaluate(() => { BD.layOpen = true; redraw(); }); await page.waitForTimeout(300);
  const narrow = await tools();
  await page.evaluate(() => { BD.layOpen = false; redraw(); });
  await page.setViewportSize({ width: 1400, height: 900 }); await page.waitForTimeout(300);
  check(wide.inside && !wide.narrow && narrow.inside && narrow.narrow && narrow.named,
        "a question's tools stay on its page: with their words where they fit, icons still named where the page is narrow (1024 px, Layout open)", JSON.stringify({ wide, narrow }));
}
{
  const tools = () => page.evaluate(() => Object.fromEntries($$("#nb-tools [data-act='bd-undo']").map(b => [b.dataset.d, !b.disabled])));
  const was = await page.evaluate(() => BD.L.edges);
  await page.evaluate(() => bdApply({ edges: !BD.L.edges })); await page.waitForTimeout(300);
  const changed = await tools();
  await page.click('#nb-tools [data-d="-1"]'); await page.waitForTimeout(300);
  const undone = { edges: await page.evaluate(() => BD.L.edges), ...await tools() };
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
  const phone = await tools();
  await page.setViewportSize({ width: 1400, height: 900 }); await page.waitForTimeout(400);
  const back = await tools();
  check(changed["-1"] && undone.edges === was && undone["1"] && !Object.keys(phone).length && back["1"],
        "Undo and Redo in the site's bar on the builder: a change undone there, Redo then ready; none on a phone", JSON.stringify({ changed, undone, phone, back }));
}
check(await page.evaluate(() => { const slot = $(".bd-page > .bd-addslot[data-act='bd-addq']"), mark = $$(".bd-endmark").at(-1);
  return slot && !$(".bd-scroll > .bd-addslot") && slot.parentElement === mark.closest(".bd-page") && slot.getBoundingClientRect().top > mark.getBoundingClientRect().bottom; }), "Add questions stands right under the paper's end mark");
check(await page.evaluate(() => { const b = $(".bd-contents .bd-addtop[data-act='bd-addq']"); return b === $(".bd-contents .panel-body > :first-child") && b.classList.contains("primary"); }),
      "and first in the contents, solid");
await page.evaluate(() => $(".bd-page > .bd-addslot").scrollIntoView({ block: "center" }));
await page.click(".bd-page > .bd-addslot");
await until(() => state.adding && state.page === "browse");
check(true, "and a click on it goes to add questions");
await page.evaluate(() => { state.adding = false; go("build"); });
await until(() => document.querySelector(".bd-book .bd-page"));
await page.click('[data-act="course-menu"]');
await page.click('.pop [data-act="cp-level"]:not([aria-selected="true"])');
check(await page.evaluate(() => !!document.querySelector(".pop.cp")), "the course picker stays open on the builder as a level is chosen");
await page.keyboard.press("Escape");
check(await page.$$eval(".bd-page[data-kind='cover'] .bd-notice", els => els.length === 2 && els.every(e => /Qualifications Scotland/.test(e.textContent) && !/practice/i.test(e.textContent))),
      "each cover carries the notice");
const edges = await page.evaluate(async () => {           // (Layout's Grey edges: the answer booklet's, as printed, unless left out)
  const on = document.querySelectorAll(".bd-ab .bd-edge").length;
  bdApply({ edges: false }); await new Promise(r => setTimeout(r, 300));
  const off = document.querySelectorAll(".bd-edge").length;
  bdApply({ edges: true }); await new Promise(r => setTimeout(r, 300));
  return [on, off, !!document.querySelector('[data-bd-set="edges"]')];
});
check(edges[0] > 0 && edges[1] === 0 && edges[2], "an answer booklet's grey edges, as printed, an option in Layout", JSON.stringify(edges));
const listed = await page.evaluate(async () => { const was = state.basket; state.basket = [...was, C.mine[0].id]; render(); await new Promise(r => setTimeout(r, 300));
  const out = { line: !!document.querySelector(".bd-sheets .q-adapted"), ends: [...document.querySelectorAll(".bd-endnote")].map(e => e.textContent) };
  state.basket = was; render(); return out; });
check(!listed.line && listed.ends.some(t => /^(Section \d )?Q\d+ has been modified from the Qualifications Scotland original\./.test(t)),
      "a copy in a paper is listed at its booklet's end as modified, with no line under it", JSON.stringify(listed));
await page.evaluate(() => { BD.zoom = 1; bdFit(); });          // (two pages across, from a zoom set by hand: both in view)
await page.click('[data-act="bd-view"][data-v="spread"]');
await until(() => document.querySelector('.bd-sheets[data-view="spread"]'));
check(await page.evaluate(() => { const [a, b] = $$(".bd-sheets .bd-page"), c = $(".bd-canvas").getBoundingClientRect(), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  return Math.abs(ra.top - rb.top) < 1 && rb.left > ra.right && rb.right <= c.right; }), "two pages across: side by side, both in view");
await page.click('[data-act="bd-view"][data-v="column"]');
await until(() => document.querySelector('.bd-sheets[data-view="column"]'));
check(await page.evaluate(() => [...$$(".bd-head .bd-jump button")].map(b => b.textContent).join("|")) === "Question paper|Answer booklet|Marking scheme",
      "over the pages, one switch: each booklet, then the marking scheme, in words");
await page.click('.bd-jump [data-v="ms"]');
await until(() => document.querySelectorAll(".bd-mspage").length > 1);
check(await page.$eval(".bd-msnote", el => /Qualifications Scotland/.test(el.textContent)) && await page.$eval('.bd-jump [data-v="ms"]', b => b.getAttribute("aria-selected") === "true"),
      "the marking instructions, with their copyright note, the switch on Marking scheme");
await page.click('.bd-jump [data-v="1"]');
await until(() => document.querySelector(".bd-page[data-kind='cover']"));
await page.click(".bd-page[data-kind='cover']");
await until(() => document.querySelectorAll(".cv-tabs button").length === 3);
check(true, "the cover editor opens");
await page.click('[data-act="cv-done"]');
await page.click('[data-act="bd-printwin"]');
const docNames = (await page.$$eval(".bd-printlist .check-label b", els => els.map(e => e.textContent))).join();
check(docNames === "Question paper,Answer booklet,Marking scheme", "Print lists both booklets by name, and the marking scheme", docNames);
const printed = await page.evaluate(() => {                     // (the print view: each document's pages, each sheet A4 at 96 px an inch)
  const view = bdPrintView(BD.docs), sheets = [...view.querySelectorAll(".pv-sheet")].map(s => s.getBoundingClientRect());
  return { sheets: sheets.length, pages: BD.docs.reduce((n, d) => n + bdDocCount(d), 0),
           a4: sheets.every(r => Math.abs(r.width - 793.7) < 0.5 && Math.abs(r.height - 1122.5) < 0.5) };
});
check(printed.sheets === printed.pages && printed.a4, "the print view: every page of them, each on an A4 sheet", JSON.stringify(printed));
await page.emulateMedia({ media: "print" });
const onlyView = await page.evaluate(() => [...document.body.children].filter(el => getComputedStyle(el).display !== "none").map(el => el.id || el.tagName).join());
await page.emulateMedia({ media: null });
check(onlyView === "printview", "while the print view is in the page, nothing else prints", onlyView);
if (process.env.BROWSER === "chromium") {                      // (Chromium's print to PDF: the sheets as A4 pages, the site's fonts embedded)
  const mupdf = await import("mupdf");
  const doc = mupdf.Document.openDocument(await page.pdf({ preferCSSPageSize: true }), "application/pdf"), fonts = new Set();
  const sizes = [...Array(doc.countPages()).keys()].map(k => { const p = doc.loadPage(k), [x0, y0, x1, y1] = p.getBounds();
    p.getObject().get("Resources").get("Font").forEach(f => fonts.add(f.get("BaseFont").asName().replace(/^[A-Z]{6}\+/, "")));
    return Math.round(x1 - x0) === 595 && Math.round(y1 - y0) === 842; });
  check(sizes.length === printed.pages && sizes.every(Boolean) && [...fonts].every(f => /^sqa-/.test(f)), "printed: as many A4 pages, in the site's own fonts only", `${sizes.length} pages, ${[...fonts].join(" ")}`);
}
await page.evaluate(() => $("#printview")?.remove());                 // (Chromium's print: afterprint has taken it away already)
await page.click('.bd-printwin [data-act="bd-printclose"]');
{                                                               // (Download PDF, as one: the print view's pages, each A4, the
  const mupdf = await import("mupdf"), left = [];               //  site's fonts embedded, its words there, nothing left out)
  const note = m => { if (/The PDF leaves out/.test(m.text())) left.push(m.text()); };
  page.on("console", note);
  await page.click('[data-act="bd-printwin"]');
  await page.click('[data-act="bd-pdffiles"][data-v="one"]');
  const words = await page.evaluate(() => { const v = bdPrintView(BD.docs.slice(0, 1), true), t = v.querySelector(".pv-sheet").innerText; v.remove();
    return [...new Set(t.match(/[A-Za-z]{4,}/g))]; });
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.click('[data-act="bd-pdfgo"]')]);
  const doc = mupdf.Document.openDocument(fs.readFileSync(await file.path()), "application/pdf"), fonts = new Set();
  const a4 = [...Array(doc.countPages()).keys()].every(k => { const p = doc.loadPage(k), [x0, y0, x1, y1] = p.getBounds();
    p.getObject().get("Resources").get("Font").forEach(f => { const d = f.get("DescendantFonts").get(0).get("FontDescriptor");
      fonts.add(`${f.get("BaseFont").asName().replace(/-\d+$/, "")}${d.get("FontFile2").isNull() ? " (not embedded)" : ""}`); });
    return Math.round(x1 - x0) === 595 && Math.round(y1 - y0) === 842; });
  const text = doc.loadPage(0).toStructuredText().asText(), lost = words.filter(w => !text.includes(w));
  const named = file.suggestedFilename() === `${await page.evaluate(() => BD.title)}.pdf`;
  check(doc.countPages() === printed.pages && a4 && [...fonts].every(f => /^sqa-[a-z]+-\w+$/.test(f)) && !lost.length && !left.length && named,
        "Download PDF: one file of the print view's pages, each A4, in the site's fonts embedded, its words there, nothing left out",
        `${doc.countPages()} pages of ${printed.pages}; ${[...fonts].join(", ")}; lost: ${lost.join(" ")}; ${left.join("; ")}; ${file.suggestedFilename()}`);
  page.off("console", note);
  await until(() => !document.querySelector(".bd-printwin"));
}
await page.evaluate(() => { CV.words.line = "Prelim"; });   // (the cover as changed goes in the link)
await page.click('[data-act="bd-share"]');
const link = await page.$eval(".bd-sharewin .share-link input", el => el.value);
const basket = await page.evaluate(() => paperItems().all.join());
const other = await browser.newPage(); answerLeave(other);
watch(other);
await other.goto(link);
await other.waitForFunction(() => document.querySelectorAll(".bd-page").length > 0, null, { timeout: 30000 });
check(await other.evaluate(() => paperItems().all.join()) === basket, "a share link opens the same paper");
check(await other.evaluate(() => CV.words.line) === "Prelim", "a share link carries the cover as changed");
await other.close();
await page.evaluate(() => { CV.words.line = CV_WORDS.line; });
await page.click('.bd-sharewin [data-act="bd-shareclose"]');
await page.click('[data-act="bd-save"]');
check(/Saved just now/.test(await page.textContent(".bd-saveline")), "Save saves the paper");
const saved = await page.evaluate(async () => { await bdKeepNow(); return paperItems().all.join(); });
await page.reload();
await until(() => document.querySelectorAll(".bd-book .bd-page").length > 10);
check(await page.evaluate(ids => paperItems().all.join() === ids && bdPaperList().length === 1, saved) && /Saved/.test(await page.textContent(".bd-saveline")),
      "after a reload: the saved paper, and the paper in hand as saved");
// Rename; the covers' Reset to the exam with Undo; a question's answer spaces from its ⋯ by keyboard;
// no answer space: no "Answer grid" in the booklet's name and no extra pages
await page.click('[data-act="bd-papers"]');
await page.click('.pop [data-act="bd-rename"]');
await page.fill("#bd-rename", "Waves test");
await page.keyboard.press("Enter");
check(await page.evaluate(() => BD.title) === "Waves test" && (await page.textContent(".bd-pname")).includes("Waves test"), "Rename names the paper");
const spaced = await page.evaluate(() => state.basket.find(id => document.querySelector(`.bd-space[data-item="${id}"]`)));
await page.focus(`.bd-crow[data-id="${spaced}"]`);
await page.keyboard.press("Tab");                          // (the row's ⋯, shown while the row has the focus)
await page.keyboard.press("Enter");
await page.click('.pop [data-act="bd-spaces"]');
await until(() => document.querySelector(".bd-sprows .bd-sprow"));
const lines0 = await page.evaluate(() => document.querySelector(".bd-sprow .bd-slabel").textContent);
await page.focus('.bd-sprow [data-act="bd-sp"][data-d="1"]');
await page.keyboard.press("Enter");
await page.waitForFunction(b => document.querySelector(".bd-sprow .bd-slabel")?.textContent !== b, lines0).catch(() => {});
check(await page.evaluate(b => document.querySelector(".bd-sprow .bd-slabel").textContent !== b && document.activeElement?.dataset.d === "1", lines0),
      "a question's ⋯ has its answer spaces, changed from the keyboard");
await page.click('#layer [data-dlg="0"]');
const noSpace = await page.evaluate(() => { BD.L.space = false; const books = bdBooklets(false), names = books.map(b => bdNameOf(b.def)), extra = books.some(b => b.pages.some(p => p.kind === "extra")); BD.L.space = true; return { names, extra }; });
check(!noSpace.extra && noSpace.names.every(n => !/Answer grid/.test(n)), "no answer space: no answer grid named, no extra pages", JSON.stringify(noSpace));
await page.evaluate(() => toggleBasket(state.basket[0]));
await page.waitForTimeout(800);                                 // (kept soon after a change)
await page.reload();
await until(() => document.querySelectorAll(".bd-book .bd-page").length > 10);
check(await page.evaluate(n => state.basket.length === n - 1, saved.split(",").length) && /Unsaved/.test(await page.textContent(".bd-saveline")),
      "a change not saved: kept, and said to be not saved");

// ---------- My library ----------
await visit(["library"], () => document.querySelectorAll("#lb-papers .lb-item").length > 0 && document.querySelectorAll("#lb-mine .lb-item").length > 0);
check(await page.$$eval("#lb-papers .lb-item", els => els.length === 1), "My library lists the paper saved, and your questions");

// ---------- paper files: a paper holding one of your questions, written out and read into a fresh browser; a tampered
// file (script in an id, a formula and the cover, layout values out of range) brings in nothing that runs ----------
const paperFile = await page.evaluate(() => JSON.stringify(bdFileOf({ ...bdSnap(), title: "Shared prelim", basket: [...state.basket.slice(0, 3), C.mine[0].id] })));
const reader = await browser.newPage(); answerLeave(reader);
watch(reader);
await reader.goto(`${base}${await page.evaluate(() => C.id)}/library`);
await reader.waitForFunction(() => typeof lbImported !== "undefined" && document.querySelector(".lb"), null, { timeout: 30000 });
const read = await reader.evaluate(async text => {
  await lbImported([new File([text], "Shared prelim.paper.json")]);
  const p = bdPaperList().find(x => x.title === "Shared prelim"), own = p?.snap.basket.find(id => id.startsWith("local-"));
  return { found: !!p, n: p?.snap.basket.length, own: !!own && C.mine.some(e => e.id === own) && !!C.byId[own] };
}, paperFile);
check(read.found && read.n === 4 && read.own, "a paper file read into another browser: the paper in Saved papers, your question with it", JSON.stringify(read));
const bad = JSON.parse(paperFile), q0 = bad.questions[0], evil = '"><img src=x onerror="window.__ran=1">';
bad.questions.push({ ...q0, id: `local-x${evil}` }, { ...q0, id: "local-y", meta: { ...q0.meta, unit: evil } });
for (const m of Object.values(q0.maths || {})) m.svg = `<svg xmlns="http://www.w3.org/2000/svg"><img src="x" onerror="window.__ran=1"/><g onload="window.__ran=1"><use href="javascript:x"/></g></svg>`;
bad.paper = { ...bad.paper, title: "Tampered", L: { ...bad.paper.L, extra: 500, time: "x" }, cover: { edits: { "one|note": `<b>bold</b><img src=x onerror="window.__ran=1">` } } };
attacking = true;
const tampered = await reader.evaluate(async text => {
  await lbImported([new File([text], "t.paper.json")]);
  const p = bdPaperList().find(x => x.title === "Tampered");
  bdOpenPaper(p.id);
  await new Promise(r => setTimeout(r, 800));
  go("library");
  await new Promise(r => setTimeout(r, 800));
  return { ran: !!window.__ran, extra: p.snap.L.extra, time: p.snap.L.time, edit: p.snap.cover.edits["one|note"], unit: C.mine.some(e => /onerror/.test(e.unit || "")) };
}, JSON.stringify(bad));
attacking = false;
check(!tampered.ran && tampered.extra === 6 && tampered.time === null && tampered.edit === "<b>bold</b>" && !tampered.unit,
      "a tampered paper file: nothing in it runs, its layout clamped, its cover's words cleaned, a question with a bad field left out", JSON.stringify(tampered));
await reader.close();

// ---------- a course whose exam is one written section (Advanced Higher Physics): no type to choose, a full exam of
// its one section, papers that print their total and no "SECTION 1" ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "ah-physics"))) {
  await page.evaluate(async () => { await loadCourse("ah-physics"); go("browse"); });
  await until(() => C.id === "ah-physics" && document.querySelectorAll(".card").length > 0);
  check(await page.evaluate(() => !document.querySelector('.b-f[data-f="type"]') && C.entries.every(e => e.type === "written")
                                  && !document.querySelector(".card .card-ref > span:not(.rec)")),
        "a course without multiple choice: no question type to choose, none named on its cards");
  const off = await page.evaluate(() => {                     // (a topic of the unit off the course chosen: it filters as any topic)
    B.sel = {}; update();
    const c = counts(FILTER.topic), t = topicsOfUnit("OFF").find(x => c[x] > 0);
    selOf("topic").add(t); update();
    const list = results(), out = { t, n: list.length, expected: c[t], whole: list.filter(e => e.in_spec === "no").length,
      shown: list.filter(e => e.in_spec !== "no").every(e => { const k = browseKeep(e); return !k || e.parts.filter(p => p.topic === t).every(p => k.includes(p.label)); }) };
    B.sel = {}; update();
    return out;
  });
  check(off.n === off.expected && off.whole > 0 && off.shown,
    "a topic off the current course lists what its count said, questions wholly off the course among them, its matching parts shown", JSON.stringify(off));
  await page.evaluate(() => { PR.count = "custom"; PR.customBy = "marks"; go("practice"); });
  await until(() => document.querySelector('[data-act="pr-fullexam"]'));
  check(await page.evaluate(() => document.querySelectorAll(".pr-cfield").length === 1
                                  && /A full exam: 130 marks/.test(document.querySelector('[data-act="pr-fullexam"]').textContent)),
        "its Practice offers a full exam of one section");
  await page.evaluate(() => { state.basket = C.entries.filter(e => e.in_spec !== "no").slice(0, 3).map(e => e.id); go("build"); });
  await until(() => document.querySelectorAll(".bd-book .bd-page").length > 0);
  check(await page.$$eval(".bd-section", els => els.length > 0 && els.every(e => /Total marks/.test(e.textContent) && !/SECTION/.test(e.textContent))),
        "its papers print their total, no SECTION 1");
  // (a paper is practised as it was made: a part it left out, off the course when it was added from Browse, is not
  // practised: the maintainer's bug list, 2026-10-29)
  const made = await page.evaluate(() => {
    const e = C.entries.find(x => x.in_spec === "partial" && browseKeep(x)), b = document.createElement("button");
    state.basket = [e.id]; BD.keep.clear(); go("browse"); toggleBasket(e.id); toggleBasket(e.id);   // (added from Browse)
    b.dataset.act = "pr-paper"; document.body.appendChild(b); b.click(); b.remove();
    return { kept: BD.keep.get(e.id), practised: prParts(e, null), shown: browseKeep(e) };
  });
  check(made.kept?.length && JSON.stringify(made.practised?.slice().sort()) === JSON.stringify(made.shown.slice().sort()),
        "a paper is practised with the parts it keeps, an off-course part it left out not practised", JSON.stringify(made));
  await page.evaluate(() => { state.basket = []; BD.keep.clear(); PR.src = null; });
}

// ---------- pagination (National 5 Physics): a question taller than a page broken between its parts, each space whole
// (2023 P2 Q7); more multiple-choice questions than a grid page holds carried on, and their answer table; a marking row
// the SQA printed over two pages cut where its page broke, no page left holding only headings (2022 P2 Q9) ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "n5-physics"))) {
  await page.evaluate(async () => { await loadCourse("n5-physics"); await need(["modern_2023_p2_q7", "modern_2022_p2_q9"]); });
  const tall = await page.evaluate(() => {
    Object.assign(state, { basket: ["modern_2023_p2_q7"] }); BD.keep.clear(); BD.space.clear(); Object.assign(BD.L, { space: true, booklets: true }, BD_EXAM);   // (the exam's pages)
    const pages = bdBooklets().flatMap(b => b.pages).filter(p => p.kind === "questions"), space = pages.flatMap(p => p.blocks).find(b => !b.el && !b.draw && b.part === "a.i");   // (a space: nothing to draw)
    return { over: pages.filter(p => p.over).length, space: space?.h, want: bdSpaceOf("modern_2023_p2_q7", "a.i") };
  });
  check(!tall.over && Math.abs(tall.space - tall.want) < 0.5, "a question taller than a page breaks between its parts, its space whole", JSON.stringify(tall));
  const mc = await page.evaluate(async () => {
    const ids = C.entries.filter(e => e.type === "mcq" && e.in_spec !== "no").slice(0, 40).map(e => e.id);
    await need(ids);
    state.basket = ids;
    const grids = bdBooklets().flatMap(b => b.pages).filter(p => p.kind === "grid").map(p => p.ids.length);
    const tables = bdSchemePages().flatMap(a4 => [...a4.querySelectorAll(".bd-msblock")].filter(w => w.querySelector(".bd-mstable"))
      .map(w => parseFloat(w.style.top) + w.querySelectorAll("tr").length * BD_MCR));
    return { grids, tables: tables.length, over: tables.some(end => end > BD_MSBOTTOM) };
  });
  check(mc.grids.join() === "27,13" && mc.tables === 2 && !mc.over, "40 multiple-choice questions: two grid pages and the answer table over two pages", JSON.stringify(mc));
  const grid = await page.evaluate(() => {                 // (Layout's Answer grid and its instructions page: the maintainer's bug list)
    const kinds = () => bdBooklets().flatMap(b => b.pages.map(p => p.kind)), n = k => kinds().filter(x => x === k).length;
    BD.L.gridHow = false; const noHow = [n("grid"), n("mcqhow")];
    BD.L.grid = false; const noGrid = [n("grid"), n("mcqhow"), bdBooklets().map(b => bdNameOf(b.def)).join("|")];
    BD.L.grid = BD.L.gridHow = true;
    return { noHow, noGrid };
  });
  check(grid.noHow[0] === 2 && grid.noHow[1] === 0 && grid.noGrid[0] === 0 && grid.noGrid[1] === 0 && !/Answer grid/.test(grid.noGrid[2]),
        "the answer grid's instructions page and the grid itself can each be left out", JSON.stringify(grid));
  const ms = await page.evaluate(() => {
    state.basket = ["modern_2022_p2_q9"]; BD.keep.clear();
    return bdSchemePages().slice(1).map(a4 => [a4.querySelectorAll(".bd-msblock[data-item]").length, "over" in a4.dataset]);
  });
  check(ms.every(([n, over]) => n > 0 && !over) && ms.length >= 2, "a marking row printed over two pages is cut where its page broke, no page of headings only", JSON.stringify(ms));
  // a single printed page taller than the builder's, made so from 2023 P2 Q7's stem: its page opened only
  // as far as it needs, its foot first, at most to the room the papers printed in, without crop marks and with its
  // margin moved up; what is still too tall drawn smaller
  const opened = await page.evaluate(() => {
    const id = "modern_2023_p2_q7", was = C.q[id], G = bdFormat().page.answers;
    const at = h => {
      C.q[id] = structuredClone(was);
      C.q[id].pieces.stem.h = h;
      Object.assign(state, { basket: [id] }); BD.keep.clear();
      const books = bdBooklets(), book = books.find(b => b.pages.some(p => p.blocks?.some(x => x.part === "stem")));
      const pg = book.pages.find(p => p.blocks?.some(x => x.part === "stem")), bl = pg.blocks.find(x => x.part === "stem"), a4 = bdPage(pg, 0, false, book);
      return { top: pg.g.top, bottom: pg.g.bottom, over: pg.over, scale: bl.scale || 1, crops: a4.querySelectorAll(".bd-crop").length, lift: parseFloat(a4.style.getPropertyValue("--lift")) || 0 };
    };
    try { return { G, foot: BD_TALL.foot, fits: at(G.bottom - G.top - 30), little: at(G.bottom - G.top + 20), much: at(G.bottom - G.top + 200) }; } finally { C.q[id] = was; }
  });
  const { G, foot, fits, little, much } = opened;
  check(fits.top === G.top && fits.bottom === G.bottom && fits.crops === 4 && little.top === G.top && Math.abs(little.bottom - G.bottom - 20) < 1.5
        && little.scale === 1 && !little.over && little.crops === 0 && much.top < G.top && much.bottom === foot && much.lift > 0 && much.scale < 1 && !much.over,
        "a printed page taller than the builder's opens its page as far as it needs, then is drawn smaller", JSON.stringify(opened));
}

// ---------- a course of two papers, without and with a calculator (Advanced Higher Mathematics): the calculator as
// the question type, each question saying which; a full exam of both; Paper 1 and Paper 2 as booklets, their answer
// booklets behind a button ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "ah-mathematics"))) {
  await page.evaluate(async () => { await loadCourse("ah-mathematics"); go("browse"); });
  await until(() => C.id === "ah-mathematics" && document.querySelectorAll(".card").length > 0);
  check(await page.evaluate(() => FILTER.type?.name === "Calculator" && C.entries.some(e => e.section === "noncalc") && C.entries.some(e => e.section === "calc")),
        "a course of two papers: the calculator is its question type");
  check(await page.$$eval(".card .card-ref", els => els.length > 0 && els.every(e => /(Non-c|C)alculator/.test(e.textContent))),
        "each question says whether a calculator is allowed");
  await page.evaluate(() => { PR.count = "custom"; PR.customBy = "marks"; go("practice"); });
  await until(() => document.querySelector('[data-act="pr-fullexam"]'));
  check(await page.evaluate(() => /A full exam: 35 \+ 80/.test(document.querySelector('[data-act="pr-fullexam"]').textContent)),
        "its Practice offers a full exam of both papers");
  await page.evaluate(() => {
    const on = C.entries.filter(e => e.in_spec !== "no");
    state.basket = [...on.filter(e => e.section === "noncalc").slice(0, 2), ...on.filter(e => e.section === "calc").slice(0, 2)].map(e => e.id);
    BD.L.booklets = true; BD.L.space = true; go("build");
  });
  await until(() => document.querySelectorAll(".bd-book .bd-page").length > 0);
  check(await page.$$eval(".bd-book", els => els.length === 2) && await page.$$eval(".bd-contents .fgroup-title", els => els.map(e => e.textContent).join("|").includes("Paper 1 · Non-calculator")),
        "Paper 1 and Paper 2 are booklets of their own");
  check(await page.$$eval(".bd-book .bd-space", els => els.length === 0), "the question papers print no answer space");
  await page.click('.bd-jump [data-v="answers"]');
  await until(() => document.querySelectorAll(".bd-abspace").length > 0);
  check(await page.$$eval(".bd-abnum", els => els.length > 0 && els.every(e => /^\d+\./.test(e.textContent))) && await page.$$eval(".bd-marker", els => els.length === 2),
        "the switch's Answer booklet shows each paper's answer booklet: spaces under their numbers, the marker's grid");
  await page.click('.bd-jump [data-v="1"]');
  // a part's stated result holding a formula (2023 P2 Q7 (b) without (a)): drawn as a formula on the pages and in the
  // builder, inside its frame, and taken in from a file
  const gid = "modern_2023_p2_q7";
  await page.evaluate(async id => { await need([id]); state.basket = [id]; BD.keep.set(id, ["b"]); redraw(); }, gid);
  await until(() => document.querySelector(".bd-givenblock"));
  const given = await page.evaluate(id => {
    const { el } = drawQuestion(C.q[id], { keep: ["b"] }), q = structuredClone(C.q[id]);
    document.body.append(el);
    const drawn = g => { const f = g?.querySelector(".maths"), r = g?.getBoundingClientRect(), b = f?.getBoundingClientRect();
                         return !!f?.querySelector("svg") && !g.querySelector(".missing") && b.top >= r.top - 0.5 && b.bottom <= r.bottom + 0.5; };
    const out = { page: drawn(el.querySelector(".q-given")), builder: drawn(document.querySelector(".bd-givenblock .bd-given")) };
    el.remove();
    delete q.ms;                                           // (its pictures are addresses here, a file's are data URLs)
    out.file = !!bkClean(q)?.parts.find(p => p.label === "b").given.some(r => r.tex === "y=2e^{5x}-3e^{2x}")
      && !bkClean({ ...q, parts: [{ label: "b", given: [{ tex: 5 }] }] }) && bkFormulaKeys(q).has("11.00|y=2e^{5x}-3e^{2x}");
    BD.keep.delete(id); state.basket = [];
    return out;
  }, gid);
  check(given.page && given.builder && given.file, "a stated result's formula drawn on the pages and in the builder, inside its frame, and kept and taken in from a file", JSON.stringify(given));
}

// ---------- a course whose candidates choose one of two sections (National 5 Computing Science: Section 1, then
// Database or Web): the sections by name, a full exam with either, one booklet whose cover gives the choice and counts
// one of them ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "n5-computing-science"))) {
  await page.evaluate(async () => { await loadCourse("n5-computing-science"); go("browse"); });
  await until(() => C.id === "n5-computing-science" && document.querySelectorAll(".card").length > 0);
  check(await page.evaluate(() => FILTER.type?.name === "Section" && ["core", "database", "web"].every(k => C.entries.some(e => e.section === k))),
        "a course of named sections: Section is its question type, every question in one");
  check(await page.$$eval(".card .card-ref", els => els.length > 0 && els.every(e => /Software and systems|Database|Web/.test(e.textContent))),
        "each question names its section, shortly");
  await page.evaluate(() => { PR.count = "custom"; PR.customBy = "marks"; go("practice"); });
  await until(() => document.querySelector('[data-act="pr-fullexam"]'));
  check(await page.$$eval('[data-act="pr-fullexam"]', els => els.map(e => e.textContent).join("|") === "A full exam with Database: 55 + 25|A full exam with Web: 55 + 25"),
        "its Practice offers a full exam with either choice");
  await page.click('[data-act="pr-fullexam"][data-pick="web"]');
  check(await page.evaluate(() => PR.custom.marks.core === 55 && PR.custom.marks.web === 25 && PR.custom.marks.database === 0),
        "a full exam with Web: Section 1 and Web, no Database");
  await page.evaluate(() => {
    const on = C.entries.filter(e => e.in_spec !== "no" && e.source.paper === "modern_2024_paper");
    state.basket = ["core", "database", "web"].flatMap(k => on.filter(e => e.section === k).slice(0, 2)).map(e => e.id);
    Object.assign(BD.L, BD_EXAM);                              // (its covers)
    go("build");
  });
  await until(() => document.querySelectorAll(".bd-book .bd-page").length > 0);
  const cover = await page.$eval(".bd-book .bd-page", el => el.textContent);
  check(await page.$$eval(".bd-book", els => els.length === 1) && /Attempt EITHER Section 2 OR Section 3/.test(cover)
        && /SECTION 3 — Web design and development/.test(cover),
        "one question and answer booklet, its cover giving the choice of Section 2 or 3");
  const sum = await page.evaluate(() => { const ids = state.basket, m = k => bdMarksOf(ids.filter(id => C.byId[id].section === k));
    return { text: bdSummaryMarks(ids), once: m("core") + Math.max(m("database"), m("web")), all: bdMarksOf(ids) }; });
  check(sum.text === `${sum.once} marks (${sum.all} with both choices)`, "the summary counts a choice of sections once, as the cover does", JSON.stringify(sum));
  // the marking scheme: a question whose whole scheme fits where the last ended goes there, its rows joining the table
  // above under one header (the maintainer, 2026-10-27); Print a button for each document with a PDF for each
  const ms = await page.evaluate(() => bdSchemePages().slice(1).map(a4 => [a4.querySelectorAll(".bd-msblock[data-first]").length,
    [...a4.querySelectorAll(".bd-msblock[data-item]")].filter(w => w.querySelector('[data-piece="head"]')).length]));
  check(ms.some(([qs, heads]) => qs > 1 && heads < qs), "short questions' schemes share a page, one table under one header", JSON.stringify(ms));
  await page.evaluate(() => { BD.pdfFiles = "each"; bdPrintWindow(); });
  await until(() => document.querySelector(".bd-printwin"));
  await page.click('.bd-printwin [data-act="bd-printmenu"]');
  await until(() => document.querySelector('.pop [data-act="bd-printone"]'));
  check(await page.$$eval('.pop [data-act="bd-printone"]', (els, n) => els.length === n && els.every(b => /^Print the /.test(b.textContent.trim())), await page.evaluate(() => BD.printing.size)),
        "with a PDF for each, Print opens a menu of the documents, each printed alone");
  await page.evaluate(() => { closePop(); BD.pdfFiles = "one"; bdCloseLayer(); BD.docs = null; });
  // ruled answer space: the paper's lines, a line more or less at its pitch
  await page.evaluate(() => { state.basket = ["modern_2024_p1_q7"]; BD.space.clear(); go("build"); });
  await until(() => document.querySelectorAll(".bd-arule").length > 0);
  const ruled = () => page.$$eval('.bd-space[data-part="b"] .bd-arule', els => els.length);
  const before = await ruled();
  await page.evaluate(() => { const key = "modern_2024_p1_q7|b"; bdSetSpace(key, bdSpaceOf("modern_2024_p1_q7", "b") + bdUnit(key)); });
  await until(b => document.querySelectorAll('.bd-space[data-part="b"] .bd-arule').length !== b, before);
  check(before === 2 && await ruled() === 3, "a part's ruled answer space: the paper's two lines, a line more is three", `${before} -> ${await ruled()}`);
}

// ---------- a working space inside a part (Higher Computing Science 2026 Q2(a): "Space for working" over a blank, the
// answer's template under it): the question page closes it with its note; the builder draws it under its note, and
// closed, takes the note with it ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "higher-computing-science"))) {
  const id = "modern_2026_p1_q2", note = sel => page.$$eval(sel, els => els.some(e => /Space for working/.test(e.textContent)));
  await page.evaluate(async id => { await loadCourse("higher-computing-science"); go("question", id); }, id);
  await until(() => document.querySelector(".piece"));
  check(await page.evaluate(id => C.q[id].pieces.a.spaces?.[0]?.note != null, id) && !await note(".piece"),
        "the question page closes a working space inside a part, its note too");
  await page.evaluate(id => { state.basket = [id]; BD.space.clear(); go("build"); }, id);
  await until(() => document.querySelector('.bd-space[data-part="a@1"]'));
  const shown = await note(".bd-book .bd-block");
  await page.evaluate(id => bdSetSpace(`${id}|a@1`, 0), id);
  await until(() => !document.querySelector('.bd-space[data-part="a@1"]') || document.querySelector('.bd-space[data-part="a@1"]').offsetHeight < 1);
  check(shown && !await note(".bd-book .bd-block"), "the builder draws a working space under its note; closed, the note goes with it");
}

// ---------- merged frames drawn whole (a part printed in another's frame: `same`): (b) in (a)'s piece, made so from
// Higher Computing Science 2021 Q8 as the converter merges one (a figure or a table's cell across their border: no
// question has one at present), and old Higher Chemistry 2007 Q12's (a)(ii) in (a)(i)'s marking row; a part kept
// alone keeps it ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "higher-computing-science"))) {
  await page.evaluate(async () => { await loadCourse("higher-computing-science"); await need(["modern_2021_p1_q8"]); });
  const piece = await page.evaluate(() => {
    const q = structuredClone(C.q.modern_2021_p1_q8), a = q.pieces.a, b = q.pieces.b, words = keep => drawQuestion(q, { keep }).el.textContent;
    a.objects.push(...b.objects.map(o => ({ ...o, y: (o.y || 0) + a.h })));
    a.h += b.h;
    q.pieces.b = { same: "a" };
    return { same: q.pieces.b.same, alone: words(["b"]), both: words(["a", "b"]), a: Object.keys(trimmed(q, new Set(["b"])).pieces).join() };
  });
  check(piece.same === "a" && piece.a === "a,b,stem" && piece.alone === piece.both && /\(b\)/.test(piece.alone), "a part printed in another's frame: kept alone, its frame drawn whole", JSON.stringify({ ...piece, alone: piece.alone.slice(0, 80), both: piece.both.slice(0, 80) }));
}
if (await page.evaluate(() => SITE.courses.some(c => c.id === "higher-chemistry"))) {
  await page.evaluate(async () => { await loadCourse("higher-chemistry"); await need(["old_higher_2007_p2_q12"]); });
  const row = await page.evaluate(() => {
    const q = C.q.old_higher_2007_p2_q12, words = k => drawScheme(trimmed(q, new Set([k]))).el.textContent;
    return { same: q.ms["a.ii"].same, i: words("a.i"), ii: words("a.ii") };
  });
  check(row.same === "a.i" && row.i === row.ii && /\(ii\)/.test(row.ii), "a part marked in another's row: kept alone, the row drawn whole", JSON.stringify(row).slice(0, 200));
}

// ---------- a supplementary sheet's words found by search (N5 Graphic Communication 2024 Q4's sheet: "fillets", printed
// on it and in no question) ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "n5-graphic-communication"))) {
  await page.evaluate(async () => { await loadCourse("n5-graphic-communication"); go("browse"); });
  await until(() => document.querySelector("#b-q"));
  await page.fill("#b-q", "fillets");
  await until(() => results().length === 1);
  check(await page.evaluate(() => results()[0].id === "modern_2024_p1_q4"), "a word printed on a supplementary sheet finds the question using it");
  await page.click(".card [data-act='b-open']");
  await until(() => document.querySelector(".b-modal .b-pv-q .sheet") && document.querySelector(".b-modal .b-pv-sheets .sp-page img"));
  check(await page.evaluate(() => { const q = document.querySelector(".b-pv-q").getBoundingClientRect(), s = document.querySelector(".b-pv-sheets").getBoundingClientRect();
    return document.querySelector(".b-modal-box").classList.contains("with-sheets") && s.left >= q.right && Math.abs(s.top - q.top) < 1; }), "Browse's window shows the question's supplementary sheet beside it");
  await page.keyboard.press("Escape");
  await page.evaluate(() => go("question", "modern_2024_p1_q4"));
  await until(() => document.querySelector(".q-sheets .sp-page img"));
  check(await page.evaluate(() => [...document.querySelectorAll(".qbar [role=tab]")].length === 2 && document.querySelector(".q-sheets").getBoundingClientRect().left > document.querySelector(".qmain").getBoundingClientRect().right),
        "the question's page shows it beside the question, with no tab of its own");
  await page.evaluate(() => go("browse"));
  await until(() => document.querySelector("#b-q"));
  await page.fill("#b-q", "");
  const flat = await page.evaluate(async () => {           // (a drawing through a mask printed as a picture: Chromium's print
    const was = state.basket, ids = C.entries.filter(e => e.source.paper === "modern_2024_paper").map(e => e.id);   //  frames it)
    await need(ids);
    const id = ids.find(id => [...MASKED].some(u => JSON.stringify([C.q[id].pieces, C.q[id].ms]).includes(u)));
    if (!id) return null;
    state.basket = [id];
    const view = bdPrintView(bdDocs()), masked = () => $$("img", view).filter(i => MASKED.has(i.src)).length;
    await Promise.all($$("img", view).map(i => i.decode().catch(() => {})));
    const before = masked();
    await bdFlatten(view);
    const out = { before, after: masked(), pictures: $$("img", view).filter(i => i.src.startsWith("blob:") && !MASKED.has(i.src)).length };
    view.remove(); state.basket = was;
    return out;
  });
  check(flat && flat.before > 0 && flat.after === 0, "printing, a drawing through a mask is drawn as a picture", JSON.stringify(flat));
}

// ---------- credits (N5 Computing Science 2019 Q15(b)(ii)'s picture): under the question on its page, a part's with its
// label; a built paper's last page lists them, as the papers do, only while the part is kept ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "n5-computing-science"))) {
  const id = "modern_2019_p1_q15";
  await page.evaluate(async id => { await loadCourse("n5-computing-science"); go("question", id); }, id);
  await until(() => document.querySelector(".piece"));
  check(await page.$eval(".q-credits", el => /^Acknowledgement of copyright\(b\)\(ii\) – Image is taken from /.test(el.textContent)).catch(() => false),
        "a question's page shows its credits under it, a part's with its label");
  const last = () => page.$$eval(".bd-book .bd-page", els => [els.at(-1).dataset.kind, els.at(-1).textContent]);
  await page.evaluate(id => { state.basket = [id]; BD.keep.clear(); Object.assign(BD.L, BD_EXAM); go("build"); }, id);   // (the exam's pages: its blank ones)
  await until(() => document.querySelector(".bd-book .bd-page[data-kind='credits']"));
  const [kind, text] = await last();
  check(kind === "credits" && /Acknowledgement of copyright\s*Question 1 \(b\)\(ii\)\s*Image is taken from/.test(text),
        "a built paper's last page lists its questions' credits by their numbers in it", `${kind}: ${text.slice(0, 120)}`);
  await page.evaluate(id => { BD.keep.set(id, ["a"]); go("build"); }, id);
  await until(() => document.querySelector(".bd-book .bd-page") && !document.querySelector(".bd-page[data-kind='credits']"));
  check((await last())[0] === "blank", "a credit for a part left out is not listed");
  await page.evaluate(id => BD.keep.delete(id), id);
}

// ---------- Browse and Practice (2026-10-26): a unit counts what picking it lists, and is coloured so;
// a kind found part by part; a search as printed; a year's papers one after another;
// Practice's custom sizes for a course of named sections; its times rounded; End asks first
// while questions are left, and the results lead back ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "n5-graphic-communication"))) {
  await page.evaluate(async () => { await loadCourse("n5-graphic-communication"); go("browse"); });
  await until(() => document.querySelector(".b-unit .count"));
  const units = await page.evaluate(() => [...document.querySelectorAll("#b-filters .b-unit")].filter(el => el.dataset.unit !== "OFF").map(el => {
    const u = el.dataset.unit, shown = +el.querySelector(".count").textContent;
    B.sel.topic = new Set(topicsOfUnit(u)); const listed = results().length; B.sel = {};
    return { u, shown, listed, grey: C.unit[u].off };
  }));
  check(units.length > 0 && units.every(x => x.shown === x.listed && (x.shown === 0) === x.grey), "a unit counts the questions picking it lists, and only a unit with none is grey", JSON.stringify(units));
}
await page.evaluate(async () => { await loadCourse("higher-physics"); go("browse"); });
await until(() => document.querySelector("#b-q"));
await page.evaluate(() => searchReady()); await until(() => C.searchIn === true);   // (the question words in: a search's own file)
const searched = await page.evaluate(() => {
  const n = q => { B.q = q; return results().length; }, out = { dot: n("1.6"), middot: n("1·6"), unit: n("m s-1"), printed: n("m s − 1"), phrase: n('"kinetic energy"'), loose: n("kinetic energy") };
  B.q = ""; return out;
});
check(searched.dot === searched.middot && searched.dot > 0 && searched.unit === searched.printed && searched.unit > 0 && searched.phrase > 0 && searched.phrase <= searched.loose,
      "a search matches as printed: a point or a middle dot, a minus or a hyphen, a phrase in quotes", JSON.stringify(searched));
const kinds = await page.evaluate(() => { B.sel = { kind: new Set(["explanation"]) }; const ids = results().map(e => e.id); B.sel = {}; return { n: ids.length, byQuestion: C.entries.filter(e => e.in_spec !== "no" && e.kind === "explanation").length }; });
check(kinds.n > kinds.byQuestion, "a kind of question finds the questions with a part of that kind", JSON.stringify(kinds));
const order = await page.evaluate(() => { B.sort = "new"; const r = results().filter(e => year(e) === year(results()[0])), papers = r.map(e => e.source.paper + e.source.section);
  return papers.every((p, i) => !i || p === papers[i - 1] || !papers.slice(i).includes(papers[i - 1])); });
check(order, "newest first: a year's papers one after another, not question by question");
// a question printed in another paper too: "Also in" under its title in Browse's window and on its page;
// the Years filter and the search find it by that paper
const copy = await page.evaluate(() => { const e = C.entries.find(e => copiesOf(e).some(c => year(c) !== year(e))), c = e && copiesOf(e).find(c => year(c) !== year(e));
  return e && { id: e.id, also: alsoIn(e), name: longLabel(c), y: year(c), ref: shortLabel(c) }; });
check(!!copy && copy.also.includes(copy.name), "a question kept for several papers names them", JSON.stringify(copy));
if (copy) {
  check(await page.evaluate(({ id, y, ref }) => {
    B.sel = { year: { lo: y, hi: y } }; const byYear = results().some(e => e.id === id); B.sel = {};
    B.q = ref; const bySearch = results().some(e => e.id === id); B.q = "";
    return byYear && bySearch;
  }, copy), "the Years filter and the search find it by the paper it was also printed in");
  await page.evaluate(id => { B.preview = id; updateResults(); }, copy.id);
  await until(() => document.querySelector(".b-modal .b-pv-also"));
  check(await page.$eval(".b-modal .b-pv-also", (el, also) => el.textContent === also, copy.also), "Browse's window says it under the title");
  await page.evaluate(id => { B.preview = null; updateResults(); go("question", id); }, copy.id);
  await until(() => document.querySelector(".ph-title"));
  check(await page.$eval(".pagehead .ph-sub", (el, also) => el.textContent === also, copy.also).catch(() => false), "and so does its page");
  await page.evaluate(() => go("browse"));
  await until(() => document.querySelector("#b-q"));
}
check(await page.evaluate(() => [minutes(7170), minutes(7199.9), minutes(3599.6), minutes(5400)].join()) === "2 h,2 h,1 h,1 h 30 min", "times round to the minute before hours are taken");
await page.evaluate(() => { PR.src = null; PR.count = "5"; PR.order = "shuffle"; PR.mode = "one"; go("practice"); });
await until(() => document.querySelector('[data-act="pr-start"]'));
await page.click('[data-act="pr-start"]');
await until(() => document.querySelector(".pr-onebar"));
await page.click('.pr-onetools [data-act="pr-end"]');
await until(() => document.querySelector("#layer .dialog"));
check(await page.$eval("#layer .dialog-title", el => el.textContent) === "End with 5 questions not done?", "End asks first while questions are left undone");
await page.click("#layer [data-dlg='1']");
await until(() => document.querySelector('.pagehead [data-act="pr-reopen"]'));
await page.click('.pagehead [data-act="pr-reopen"]');
await until(() => document.querySelector(".pr-onebar"));
check(true, "the results lead back to the questions");
await page.evaluate(() => { go("browse"); PR.run = null; prKeep(); });
if (await page.evaluate(() => SITE.courses.some(c => c.id === "higher-computing-science"))) {
  await page.evaluate(async () => { await loadCourse("higher-computing-science"); PR.src = null; PR.count = "custom"; PR.customBy = "marks"; go("practice"); });
  await until(() => document.querySelector("[data-pr-custom]"));
  const custom = await page.evaluate(() => ({ fields: [...document.querySelectorAll("[data-pr-custom]")].map(i => +i.value), sum: document.querySelector(".pr-sum").textContent }));
  check(custom.fields.length === 3 && custom.fields.every(v => v > 0) && !/^0 questions/.test(custom.sum), "a course of named sections: Custom starts with marks in each section", JSON.stringify(custom));
  await page.evaluate(() => { PR.count = "10"; });
}
// a builder row says where its question names a page as printed; the covers' Reset to the exam has Undo;
// a Practice link says what it lost, and leaves your own questions out; the practice record clears
if (await page.evaluate(() => SITE.courses.some(c => c.id === "n5-physics"))) {
  await page.evaluate(async () => { await loadCourse("n5-chemistry"); state.basket = ["modern_2025_p2_q4"]; go("build"); });
  await until(() => document.querySelector(".bd-crow"));
  const crefs = await page.evaluate(() => ({ title: document.querySelector(".bd-crow .bd-crefs")?.title, rows: [...document.querySelectorAll(".bd-crow")].map(r => r.textContent.trim().replace(/\s+/g, " ")) }));
  check(/page \d+/.test(crefs.title), "a builder row says its question names a page as printed", JSON.stringify(crefs));
  await page.evaluate(async () => { await loadCourse("n5-physics"); state.basket = ["modern_2023_p2_q7"]; go("build"); });
  await until(() => document.querySelector(".bd-crow"));
  const lineOf = () => { bdDrawAll(); return $$(".bd-block").map(b => b.textContent).join(" ").match(/graph paper, if required, can be found on page \d+/)?.[0]; };   // (the questions drawn: bdDrawLater)
  const graph = await page.evaluate(`(() => { const lineOf = ${lineOf}; redraw(); const b = bdBooklets(false).at(-1), k = b.pages.findIndex(p => p.kind === "graph");
    return { k: k + 1, at: [...BD.backAt.values()], flag: !!$(".bd-crow .bd-crefs"), head: $('.bd-page[data-kind="graph"] .bd-backhead')?.textContent, svg: !!$('.bd-page[data-kind="graph"] .bd-graph'), text: lineOf() }; })()`);
  check(graph.k > 0 && graph.at.includes(graph.k) && !graph.flag && graph.svg && /^ADDITIONAL GRAPH PAPER FOR QUESTION 1 \(a\)\(i\)$/.test(graph.head) && graph.text?.endsWith(`page ${String(graph.k).padStart(2, "0")}`),
        "additional graph paper comes to the booklet's back, and the question prints that page", JSON.stringify(graph));
  const off = await page.evaluate(`(() => { const lineOf = ${lineOf}, h = () => bdBooklets(false).flatMap(b => b.pages).flatMap(p => p.blocks || []).filter(x => x.part === "a.i").map(x => x.h)[0], was = h(); BD.L.back = false; redraw(); const out = { text: lineOf(), graph: !!$('.bd-page[data-kind="graph"]'), shorter: h() < was }; BD.L.back = true; redraw(); return out; })()`);
  check(!off.text && !off.graph && off.shorter, "with additional pages off, the line saying where they are goes too, what stood under it closing up", JSON.stringify(off));
  await page.evaluate(async () => { await loadCourse("higher-physics"); const ids = ["modern_2018_p2_q13", "modern_2018_p2_q12"]; await need(ids); state.basket = ids; go("build"); });
  await until(() => document.querySelector(".bd-crow") && document.querySelector('.bd-page[data-kind="graph"]'));
  const own = await page.evaluate(() => { const order = pages => pages.map(p => p.kind === "graph" ? (p.more ? "more" : "own") : p.kind === "questions" ? `q:${p.blocks?.some(b => b.item === "modern_2018_p2_q12") ? 12 : 13}` : "").filter(Boolean).join(" ");
    const on = order(bdBooklets(false).at(-1).pages); BD.L.back = false; redraw(); const off = order(bdBooklets(false).at(-1).pages); BD.L.back = true; redraw(); bdDrawAll(); return { on, off, text: $$(".bd-block").map(b => b.textContent).join(" ").match(/square-ruled paper on page \d+/)?.[0], page: bdBooklets(false).at(-1).pages.findIndex(p => p.kind === "graph" && !p.more) + 1 }; });
  check(/q:13 own q:12/.test(own.on) && / more$/.test(own.on) && /own/.test(own.off) && !/more/.test(own.off) && own.text?.endsWith(String(own.page).padStart(2, "0")), "a question's own graph paper comes straight after it, whatever the switch; only additional paper goes to the back", JSON.stringify(own));
  await page.evaluate(async () => { await loadCourse("n5-physics"); });
  const copy = await page.evaluate(async () => { const id = "modern_2025_p2_q13"; await need([id]); state.basket = [id]; redraw(); const pg = $('.bd-page[data-kind="additional"]'), k = bdBooklets(false).at(-1).pages.findIndex(p => p.kind === "additional") + 1;
    bdDrawAll(); const said = $$(".bd-block").map(b => b.textContent).join(" ").match(/An additional diagram, if required, can be found on page (\d+)/)?.[1]; BD.L.back = false; redraw(); bdDrawAll(); const gone = !/additional diagram/.test($$(".bd-block").map(b => b.textContent).join(" ")); BD.L.back = true; redraw();
    return { additional: C.q[id].additional, said: +said === k, gone, head: $('.bd-page[data-kind="additional"]')?.querySelector(".bd-backhead")?.textContent, drawn: !!$('.bd-page[data-kind="additional"]')?.querySelector("img, svg"), keptOut: (BD.keep.set(id, C.q[id].parts.filter(p => p.marks != null && p.label !== C.q[id].additional[0].part).map(p => p.label)), bdBooklets(false).some(b => b.pages.some(p => p.kind === "additional"))) }; });
  await page.evaluate(() => { BD.keep.clear(); state.basket = []; });
  check(copy.additional?.length && /^ADDITIONAL DIAGRAM FOR QUESTION 1 /.test(copy.head) && copy.drawn && !copy.keptOut && copy.said && copy.gone, "a diagram the paper offers again comes as a copy, while its part is kept, the question saying which page, and not with the switch off", JSON.stringify(copy));
  await page.evaluate(() => go("question", "modern_2023_p2_q7"));
  await until(() => document.querySelector(".desk .sheet"));
  check(await page.evaluate(() => !/Additional graph paper/.test($(".desk .sheet").textContent)), "a question's page names no additional graph paper: only a built paper has it");
  await page.evaluate(() => go("build"));
  await until(() => document.querySelector(".bd"));
  const reset = await page.evaluate(() => { CV.words.line = "Prelim"; cvOpen?.(); document.querySelector('[data-act="cv-reset"]')?.click(); const after = CV.words.line;
    document.querySelector("#toasts .toast:last-child .btn")?.click(); const back = CV.words.line; document.querySelector('[data-act="cv-done"]')?.click(); return { after, back }; });
  check(reset.after !== "Prelim" && reset.back === "Prelim", "Reset to the exam has Undo", JSON.stringify(reset));
  const apart = await page.evaluate(() => {                  // (a sheet the SQA issues apart, as course.json's separate marks one)
    const s = C.sheets[0]; if (!s) return null;
    s.separate = true; const was = BD.L.sheets[s.id]; BD.L.sheets[s.id] = true;
    const out = { off: !sheetOn(s.id), line: cvFacts().sheets("") };
    delete s.separate; if (was != null) BD.L.sheets[s.id] = was; else delete BD.L.sheets[s.id];
    return out;
  });
  check(!apart || (apart.off && /^Reference may be made to the /.test(apart.line) && !/ on page/.test(apart.line)), "a sheet issued apart is never in the paper, even one switched on in a saved paper, its cover naming it", JSON.stringify(apart));
  await page.evaluate(() => { CV.words.line = CV_WORDS.line; state.basket = []; });
}
await page.evaluate(async () => { await loadCourse("higher-physics"); });
const links = await page.evaluate(() => {
  const ids = C.entries.filter(e => e.in_spec !== "no").slice(0, 3).map(e => e.id), link = shareLink(ids, null, "one").split("#s-")[1];
  const cut = link.replace(/^(\w{6})\w{3}/, "$1zzz");          // (one question's code damaged)
  openLink(cut);
  const said = document.querySelector("#toasts").textContent;
  return { kept: PR.src?.ids.length, said };
});
check(links.kept === 2 && /1 of the set's questions is not on the site/.test(links.said), "a Practice link says a question it names is not on the site", JSON.stringify(links));
await page.evaluate(() => { PR.src = null; noteTry(C.entries[0].id, 1, 2); });
await page.click('[data-act="settings"]');
await page.click('.pop [data-act="clear-record"]');
check(await page.evaluate(() => !recOf(C.entries[0].id) && /cleared/.test(document.querySelector("#toasts").textContent)), "Settings clears the course's practice record, with Undo");

// ---------- a label printed in a scheme row left out goes on the first row drawn under it (old AH
// Chemistry 2011 Q5, "(b) (i)" in one row, (b)(i) off the course: "(b)" drawn with "(ii)") ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "ah-chemistry"))) {
  const id = "old_ah_2011_p2_q5";
  const row = await page.evaluate(async id => {
    await loadCourse("ah-chemistry"); await need([id]);
    const keep = (C.byId[id].parts || []).filter(p => p.label !== "b.i").map(p => p.label), d = drawScheme(C.q[id], keep, { cut: partsCut(C.byId[id]) });
    document.body.appendChild(d.el);                       // (laid out to read its lines, then gone)
    const piece = d.el.querySelector('[data-piece="b.ii"]'), words = piece?.innerText.replace(/\s+/g, " ");
    d.el.remove();
    return { cut: d.el.querySelector(".q-cut")?.textContent, words };
  }, id);
  check(/\(b\)/.test(row.words || "") && /\(ii\)/.test(row.words || "") && /Part \(b\)\(i\) not on the current course/.test(row.cut || ""), "a scheme's row left out is cut with a note, and a label printed in it drawn on the next row under it", JSON.stringify(row));
}

// ---------- the keyboard's focus: the question's window takes it and gives it back to its result;
// All filters the same; a redraw keeps it on the control pressed ----------
await page.evaluate(async () => { await loadCourse("higher-physics"); go("browse"); });
await until(() => document.querySelector("#b-list .card-ref a"));
const first = await page.evaluate(() => document.querySelector("#b-list .card-ref a").dataset.id);
await page.focus(`#b-list .card-ref a[data-id="${first}"]`);
await page.keyboard.press("Enter");
await until(() => document.querySelector(".b-modal"));
const inWin = await page.evaluate(() => document.querySelector(".b-modal").contains(document.activeElement));
await page.keyboard.press("Escape");
await until(() => !document.querySelector(".b-modal"));
check(inWin && await page.evaluate(id => document.activeElement?.dataset?.id === id, first), "the question's window takes the focus, and gives it back to its result");
await page.click('#b-filters [data-act="f-more"]');
await until(() => document.querySelector(".b-mw"));
const inMore = await page.evaluate(() => document.querySelector(".b-mw").contains(document.activeElement));
await page.keyboard.press("Escape");
check(inMore && await page.evaluate(() => document.activeElement?.dataset?.act === "f-more"), "All filters takes the focus, and gives it back");
await page.evaluate(() => { PR.src = null; go("practice"); });
await until(() => document.querySelector('[data-act="pr-count"][data-v="5"]'));
await page.focus('[data-act="pr-count"][data-v="5"]');
await page.keyboard.press("Enter");
check(await page.evaluate(() => document.activeElement?.dataset?.act === "pr-count" && document.activeElement.dataset.v === "5"), "a redraw keeps the focus on the control pressed");
await page.evaluate(() => { PR.count = "10"; });
{                                                               // (the keyboard)
  await page.evaluate(() => go("browse"));
  await until(() => document.querySelector("#b-q"));
  await page.focus('#navbar a.nb-link[data-go="practice"]');
  await page.keyboard.press("Enter");
  await until(() => state.page === "practice" && document.querySelector("#main h1"));
  const onHead = await page.evaluate(() => document.activeElement === $("#main h1"));
  await page.evaluate(() => startRun(C.entries.filter(e => e.type === "mcq" && !e.ticks).slice(0, 2), { mode: "one", timer: "off", name: "Keys" }));
  await until(() => document.querySelector('.pr-one [data-act="pr-choose"]'));
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("a");
  const stray = await page.evaluate(() => PR.run.chosen[PR.run.items[0].id] ?? null);
  await page.focus('.pr-one [data-act="pr-choose"]');
  await page.keyboard.press("b");
  const meant = await page.evaluate(() => PR.run.chosen[PR.run.items[0].id] ?? null);
  await page.focus('.pr-onetools [data-act="pr-end"]');
  await page.keyboard.press("Enter");
  await until(() => document.querySelector("#layer .dialog"));
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#layer .dialog"));
  const back = await page.evaluate(() => document.activeElement?.dataset?.act ?? document.activeElement?.tagName);
  check(onHead && !stray && meant === "B" && back === "pr-end", "keyboard: a new page takes the focus on its heading, a letter answers only from the answers, Esc gives the focus back",
        JSON.stringify({ onHead, stray, meant, back }));
  await page.evaluate(() => { go("browse"); PR.run = null; prKeep(); });
}

// ---------- a screen reader: a formula is an image named in words ----------
await page.evaluate(async () => {                          // (a question of AH Physics with a formula in its text)
  await loadCourse("ah-physics");
  const ids = C.entries.filter(e => e.in_spec !== "no").slice(0, 30).map(e => e.id);
  await need(ids);
  go("question", ids.find(id => Object.keys(C.q[id].maths || {}).length));
});
await until(() => document.querySelector(".main .sheet .maths[aria-label]"));
const said = await page.$eval(".main .sheet .maths[aria-label]", el => [el.getAttribute("role"), el.getAttribute("aria-label")]);
check(said[0] === "img" && said[1].length > 0 && !/\\/.test(said[1]), "a formula is an image named in words", said.join(": "));
await page.evaluate(async () => { await loadCourse("higher-physics"); go("question", "modern_2024_p2_q7"); });   // (its two photographs)
await until(() => document.querySelectorAll(".main .sheet .group.figure").length === 2);
const figs = await page.$$eval(".main .sheet .group.figure", els => els.map(el => `${el.getAttribute("role")}: ${el.getAttribute("aria-label")}`));
check(figs.every(f => f === "img: Figure"), "a figure is an image named as a figure, with the words printed in it", figs.join("; "));

// ---------- an address naming no course or no page says so ----------
await page.goto(`${base}higher-physics/nopage`);
await until(() => typeof C !== "undefined" && C && document.querySelector("#toasts .toast"));
check(/no page at that address/.test(await page.textContent("#toasts")) && new URL(page.url()).pathname.endsWith("/home"), "an address naming no page says so, and shows the start page");

// ---------- the theme menu: a scheme chosen is kept ----------
await page.click('[data-act="theme-menu"]');
await page.click('.th-mitem[data-v="nord"]');
await page.reload();
await until(() => document.documentElement.dataset.scheme);
check(await page.evaluate(() => document.documentElement.dataset.scheme) === "nord", "a scheme chosen is kept");
// (before app.js has run, page.html's first script, allowed by the CSP, colours the page in the scheme's colours and
//  hides the words for search engines, shown after 5 s if the app has not started; once it has, the scheme's own)
const firstFrame = async (p, url) => {
  await p.route(/\/app\.js/, r => r.abort());
  await p.goto(url);
  const seen = await p.evaluate(() => {
    const pre = document.querySelector(".pre"), shown = () => getComputedStyle(pre).visibility, before = shown();
    pre.getAnimations().forEach(a => a.finish());
    return [getComputedStyle(document.documentElement).backgroundColor, before, shown()];
  });
  await p.close();
  return seen;
};
const [chosen, fresh] = [await browser.newContext({ storageState: await page.context().storageState() }), await browser.newContext({ colorScheme: "dark" })];
const kept = await firstFrame(await chosen.newPage(), `${base}higher-physics/home`), device = await firstFrame(await fresh.newPage(), base);
await Promise.all([chosen.close(), fresh.close()]);
check(kept.join() === "rgb(46, 52, 64),hidden,visible" && device[0] === "rgb(17, 19, 24)" && await page.evaluate(() => !document.documentElement.style.background),
  "before app.js has run the page is in its scheme's colours (a first visit's as the device is set), the words for search engines hidden for 5 s", JSON.stringify([kept, device]));
const corners = await page.evaluate(async () => {          // (square corners keep a scrolling panel's space at its top and
  go("browse");                                             //  foot: the maintainer's bug list, 2026-10-27)
  await new Promise(r => setTimeout(r, 300));
  const f = $("aside.filters"), at = () => parseFloat(getComputedStyle(f).borderTopWidth), round = at();
  document.documentElement.dataset.corners = "square";
  const square = at();
  document.documentElement.dataset.corners = "round";
  return { round, square };
});
check(corners.square > 0 && corners.square === corners.round, "square corners keep a scrolling panel's space at its top and foot", JSON.stringify(corners));
// (Browse's window leaves the bar free: Paper builder takes you there while adding, the maintainer's bug list 2026-10-27)
await page.evaluate(() => go("browse"));
await until(() => document.querySelector("#b-q"));
await page.evaluate(() => { state.adding = true; B.preview = C.entries[0].id; updateResults(); });
await until(() => document.querySelector(".b-modal .sheet"));
await page.click('.nb-link[data-go="build"]');
await until(() => state.page === "build" && !document.querySelector(".b-modal"));
check(true, "with a question open in Browse's window, the bar's Paper builder goes to the builder");

// ---------- zoom in place (zoom.js): Ctrl and the wheel over a question ----------
await visit(["question", await page.evaluate(() => C.entries.find(e => e.type === "written").id)], () => document.querySelector(".main .desk > .sheet > .zm-reset"));
const zbox = await page.locator(".main .desk > .sheet").first().boundingBox();
await page.mouse.move(zbox.x + zbox.width / 2, zbox.y + 80);
await page.keyboard.down("Control"); await page.mouse.wheel(0, -300); await page.keyboard.up("Control");
await until(() => document.querySelector(".main .desk > .sheet.zm-on"));
const placed = await page.evaluate(() => [+document.querySelector(".main .desk > .sheet > .sheet-inner").style.scale, visualViewport.scale]);
// (its box widened into the room beside it, to its desk's: the maintainer, 2026-10-29)
const widened = await page.evaluate(() => { const s = $(".main .desk > .sheet"), z = s.firstElementChild._z, room = roomOf(s.parentElement), h = s.firstElementChild.offsetHeight * z;
  return { w: s.offsetWidth, want: Math.min(room, Math.ceil(s.firstElementChild.offsetWidth * z * s._zm.k)), was: Math.round(s.firstElementChild.offsetWidth * z),
           down: s.offsetHeight > h + 1 || h >= zmRoomUnder(s) };   // (a short question: taller, into the room under it)
});
await page.click(".main .desk > .sheet > .zm-reset");
const back = await page.evaluate(() => !document.querySelector(".main .desk > .sheet.zm-on") && !document.querySelector(".main .desk > .sheet > .sheet-inner").style.scale && !$(".main .desk > .sheet").style.width);
check(placed[0] > 1.5 && placed[1] === 1 && back, "zoom in place: Ctrl and the wheel over a question zoom it in its box, not the page; Back to its size", JSON.stringify(placed));
check(widened.w > widened.was && Math.abs(widened.w - widened.want) <= 1 && widened.down, "a zoomed question's box grows into the room beside it, to its desk's width, and under it", JSON.stringify(widened));

// ---------- an either/or question (e.alternatives): one alternative's marks; in Practice both may be marked, the higher
// counted and the other greyed (the maintainer, 2026-10-28) ----------
await page.goto(`${base}higher-biology/practice`);
await until(() => typeof C !== "undefined" && C?.id === "higher-biology" && document.querySelector(".pr-sum"));
const either = await page.evaluate(() => {
  const e = C.entries.find(x => x.alternatives && x.type === "written");
  if (!e) return null;
  startRun([e], { mode: "one" });
  return { id: e.id, marks: e.marks, whole: partsMarks(e, e.parts), alts: e.alternatives.map(a => e.parts.filter(p => altOf(e, p.label) === a && p.marks != null).map(p => [p.label, p.marks])) };
});
if (!either) check(false, "an either/or question in Higher Biology to try");
else {
  check(either.whole === either.marks && await page.evaluate(() => itemMarks(PR.run.items[0])) === either.marks, "an either/or question's parts are worth one alternative's marks", JSON.stringify(either));
  await until(() => document.querySelector('.pr-qhead [data-act="pr-reveal"]'));
  await page.click('.pr-qhead [data-act="pr-reveal"]');
  await until(() => document.querySelector(".pr-marks-panel .pr-nums"));
  const offs = () => page.evaluate(() => [...document.querySelectorAll(".pr-marks-panel .pr-nums")].filter(n => n.dataset.off === "true").map(n => n.dataset.part).join());
  const [[[a1]], second] = either.alts, low = second.reduce((s, [, m]) => s + m, 0) > 1 ? 1 : 0;
  await page.click(`.pr-nums[data-part="${a1}"] .pr-num[data-v="${low}"]`);
  const once = await offs();
  for (const [l, m] of second) await page.click(`.pr-nums[data-part="${l}"] .pr-num[data-v="${m}"]`);
  const both = await offs(), score = await page.evaluate(() => [prScore(PR.run.items[0]), prOf(PR.run.items[0])]);
  const but = k => either.alts.filter((_, i) => i !== k).flat().map(([l]) => l).join();   // (every alternative's parts but one's)
  check(once === but(0) && both === but(1) && score.join() === `${either.marks},${either.marks}`,
    "marking one alternative greys the other's bars; marking both counts the higher, the lower greyed", JSON.stringify({ once, both, score }));
  const tally = await page.evaluate(id => { state.basket = [id]; const t = bdTally(), alts = C.byId[id].alternatives.length; state.basket = []; return { total: t.total, alts }; }, either.id);
  check(Math.abs(tally.total - either.marks) < 1e-9, "the builder's breakdown shares an either/or question's marks among its alternatives (half each of two)", JSON.stringify(tally));
}

// ---------- a sheet's pages zoom together, as a PDF reader's (zoom.js); full screen: the bar and the page's head gone,
// Esc leaves it ----------
await page.goto(`${base}n5-graphic-communication/browse`);
await until(() => typeof C !== "undefined" && C?.id === "n5-graphic-communication" && document.querySelector("#b-q"));
const withSheet = await page.evaluate(() => C.entries.find(e => suppsOf(e.id).length)?.id);
if (!withSheet) check(false, "a question with a supplementary sheet in N5 Graphic Communication");
else {
  // (Browse's window: the tags one row under the title, the rest as +N, which opens them out; Question and Marking
  //  scheme, Open in new tab and Add to paper floating at the question's foot: the maintainer, 2026-10-28)
  await page.evaluate(id => { B.preview = id; renderModal(); }, withSheet);
  await until(() => document.querySelector(".b-modal .desk .sheet") && !document.querySelector(".b-pv-head .b-tagmore").hidden);
  const pv = await page.evaluate(() => {
    const row = $(".b-pv-head .b-tagrow"), more = $(":scope > .b-tagmore", row), one = row.offsetHeight < 30, n = more.textContent;
    more.click();
    return { one, n, opened: row.classList.contains("all") && [...row.children].every(x => !x.hidden), float: getComputedStyle($(".b-pv-q > .b-pv-float")).position,
             parts: !!$(".b-pv-float .b-pv-tabs [data-act=b-tab]") && /Open in new tab/.test($(".b-pv-acts").textContent) && !!$(".b-pv-acts [data-add]"),
             corner: !$(".b-pv-q .b-pv-acts").offsetParent && !!$(".b-pv-sheets > .b-pv-float .b-pv-acts").offsetParent };   // (beside sheets: at the window's foot's right)
  });
  check(pv.one && /^\+\d+$/.test(pv.n) && pv.opened && pv.float === "sticky" && pv.parts && pv.corner, "Browse's window: its tags one row with +N, which opens them out; its tabs floating at the question's foot, its actions at the window's", JSON.stringify(pv));
  await page.evaluate(() => { B.preview = null; renderModal(); });
  await visit(["question", withSheet], () => document.querySelector(".q-sheets .sp-doc img") && document.querySelector(".qbar .zm-full"));
  // (a sheet's text layer: its words over the page, unseen, selected and copied as printed: app.js fillText)
  await until(() => document.querySelector(".q-sheets .sp-text.on .sp-words > span"));
  const layered = await page.evaluate(() => { const l = $(".q-sheets .sp-text"), r = document.createRange(); r.selectNodeContents(l); getSelection().removeAllRanges(); getSelection().addRange(r);
    const t = getSelection().toString(); getSelection().removeAllRanges(); return [t, getComputedStyle($(".sp-words > span", l)).color]; });
  check(/Supplementary sheet \d/i.test(layered[0]) && layered[1] === "rgba(0, 0, 0, 0)", "a sheet's text layer: its words over the page, unseen, copied as printed", JSON.stringify(layered[0].slice(0, 80)));
  const dbox = await page.locator(".q-sheets .sp-doc").boundingBox();
  await page.mouse.move(dbox.x + dbox.width / 2, dbox.y + 60);
  // (while it goes on, only stretched: its width and zoom as they were, a transform; made once it rests, the point under
  // the pointer where it was: the maintainer, 2026-10-29)
  const live = await page.evaluate(() => {
    const d = $(".q-sheets .sp-doc"), img = $(".sp-page img", d), was = [d.offsetWidth, d._k || 1], at = img.getBoundingClientRect(), box = d.getBoundingClientRect();
    const f = [box.left + 40, box.top + 30], u = [(f[0] - at.left) / at.width, (f[1] - at.top) / at.height];   // (a point on the page: its picture runs past its edge, cropped)
    docLive(d, f, 1.6); docLive(d, f, 2);
    const zb = d.closest(".sp-frame").querySelector(":scope > .zm-reset"), zr = zb.getBoundingClientRect(), fr = d.closest(".sp-frame").getBoundingClientRect();
    const shown = !zb.hidden && /200%/.test(zb.textContent) && !d.contains(zb) && Math.abs(zr.width - zb.offsetWidth) < 0.5 && zr.left - fr.left < 10;   // (its zoom shown as it goes, outside the pages, at its size)
    const during = [d.offsetWidth === was[0] && (d._k || 1) === was[1], /scale\(/.test(d.style.transform), shown];
    docSettle(d);
    const r = img.getBoundingClientRect(), moved = Math.hypot(r.left + u[0] * r.width - f[0], r.top + u[1] * r.height - f[1]);
    const made = [+d._k.toFixed(3), d.style.width, d.style.transform];
    docAt(d, f, 1);
    return { during, made, moved: +moved.toFixed(1) };
  });
  check(live.during.every(Boolean) && live.made[0] === 2 && live.made[1] === "200%" && !live.made[2] && live.moved < 1.5,
    "a sheet stretched while zooming, its zoom made once it rests, the point under the pointer kept", JSON.stringify(live));
  await page.keyboard.down("Control"); await page.mouse.wheel(0, -300); await page.keyboard.up("Control");
  await until(() => !document.querySelector(".q-sheets .sp-doc")._live);
  const sheetZoom = await page.evaluate(() => { const d = $(".q-sheets .sp-doc"); return [d._k, d.offsetWidth > d.parentElement.clientWidth * 1.5, !d.closest(".sp-frame").querySelector(":scope > .zm-reset").hidden]; });
  check(sheetZoom[0] > 1.5 && sheetZoom[1] && sheetZoom[2], "a sheet's pages zoom together: Ctrl and the wheel widen them all, Back to its size shown", JSON.stringify(sheetZoom));
  await page.waitForTimeout(100);                          // (textFit: after the layout)
  const wordsFit = await page.evaluate(() => { const l = $(".q-sheets .sp-text.on"), w = l.firstChild; return [+w.style.transform.match(/scale\(([\d.]+)\)/)?.[1], l.clientWidth / parseFloat(w.style.width)]; });
  check(Math.abs(wordsFit[0] - wordsFit[1]) < 0.01, "a zoomed sheet's words scaled to the page by a transform, not laid out again", JSON.stringify(wordsFit));
  // (zoomed, a supplementary sheet is dragged by the mouse, its words not selected: the maintainer, 2026-10-29)
  const panAt = () => page.evaluate(() => { const d = $(".q-sheets .sp-doc"); return [docScroller(d, "x").scrollLeft, docScroller(d, "y").scrollTop, String(getSelection()).length]; });
  const before = await panAt();
  await page.mouse.move(dbox.x + dbox.width / 2, dbox.y + 120); await page.mouse.down();
  await page.mouse.move(dbox.x + dbox.width / 2 - 90, dbox.y + 60, { steps: 6 }); await page.mouse.up();
  const after = await panAt();
  check(after[0] > before[0] + 40 && after[1] > before[1] + 20 && !after[2] && await page.evaluate(() => $(".q-sheets .sp-doc").classList.contains("sp-drag")),
    "a zoomed supplementary sheet is dragged about by the mouse, its words not selected", JSON.stringify({ before, after }));
  await page.click(".qbar .zm-full");
  await until(() => document.documentElement.classList.contains("full"));
  const inFull = await page.evaluate(() => [getComputedStyle($("#navbar")).display, getComputedStyle($(".main > .pagehead")).display, !!$(".q-sheets .sp-doc")]);
  await page.keyboard.press("Escape");
  await until(() => !document.documentElement.classList.contains("full"));
  check(inFull.join() === "none,none,true" && await page.evaluate(() => getComputedStyle($("#navbar")).display !== "none"),
    "full screen: the bar and the page's head gone, the sheet kept; Esc leaves it", inFull.join());
}

// ---------- Geography (the social subjects' profile): a question marked as a whole printing its mark beside its
// printed parts; the map drawn from its smaller copy until zoomed past it; the builder's question paper and answer
// booklet, and the map a PDF of its own at its printed size ----------
await page.goto(`${base}higher-geography/browse`);
await until(() => typeof C !== "undefined" && C?.id === "higher-geography" && document.querySelector("#b-q"));
const geo = await page.evaluate(() => ({ map: C.entries.find(e => suppsOf(e.id).some(s => s.map))?.id, alone: C.entries.find(e => !e.parts.length && e.type === "written")?.id,
                                          whole: C.entries.find(e => e.parts.length && !leafParts(e).length)?.id }));
if (!geo.map || !geo.alone || !geo.whole) check(false, "Higher Geography: a question with a map, one without parts and one marked as a whole", JSON.stringify(geo));
else {
  const wholeMark = await page.evaluate(async id => { await need([id]); const q = C.q[id];
    return Object.values(q.pieces).some(p => JSON.stringify(fillSlots(q, p, 1)).includes(`"_fill":{"s":"${q.marks}"`)); }, geo.whole);
  check(wholeMark, "a question marked as a whole prints its mark beside its printed parts (its slot under \"q\")", geo.whole);
  await visit(["question", geo.map], () => document.querySelector(".q-sheets .sp-doc img")?.naturalWidth);
  const small = await page.evaluate(() => { const img = $(".q-sheets .sp-doc img"); return [img.currentSrc.includes("-view.jpg"), img.naturalWidth]; });
  // (a map zooms past five times, until one of its pixels is two CSS pixels across: the maintainer, 2026-10-29)
  const far = await page.evaluate(() => { const d = $(".q-sheets .sp-doc"), r = d.getBoundingClientRect(), want = 2 * d.dataset.px / d.offsetWidth;
    docAt(d, [r.left, r.top], 100); const k = d._k; docAt(d, [r.left, r.top], 1); return { k, want }; });
  check(far.k > 5 && Math.abs(far.k - far.want) < 0.01, "a map zooms past five times, to its pixels twice over", JSON.stringify(far));
  await page.evaluate(() => { $(".q-sheets .sp-doc").style.width = "600%"; });
  await until(() => !$(".q-sheets .sp-doc img").currentSrc.includes("-view.jpg"));
  const big = await page.evaluate(() => $(".q-sheets .sp-doc img").naturalWidth);
  check(small[0] && big > small[1] * 2, "a map is drawn from its smaller copy, the picture swapped in once zoomed past it", JSON.stringify([small, big]));
  await page.evaluate(ids => { state.basket = ids; }, [geo.map, geo.alone]);
  await visit(["build"], () => document.querySelector(".bd-page[data-kind='questions']"));
  const books = await page.evaluate(id => bdDocs().filter(d => d.book).map(d => [d.book.def.key, d.book.pages.filter(pg => pg.kind === "questions").length,
    d.book.pages.some(pg => (pg.blocks || []).some(b => b.item === id && b.part === "q" && b.h > 0))]), geo.alone);
  check(JSON.stringify(books.map(b => b[0])) === '["paper","answers"]' && books.every(b => b[1] > 0) && books[1][2],
    "Geography's builder: a question paper and an answer booklet, a question without parts given its space", JSON.stringify(books));
  check(await page.evaluate(() => FILTERS.some(f => f.id === "hard") && !FILTERS.some(f => f.id === "demand") && !/Routine/.test(bdBalance())),
    "a course with routine alone unlabelled keeps its difficulty filter, with no routine filter or group in a paper's breakdown");
  await page.click('[data-act="bd-printwin"]');
  const [map] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.click('[data-act="bd-mappdf"][data-v="0"]')]);
  const mupdf = await import("mupdf"), mdoc = mupdf.Document.openDocument(fs.readFileSync(await map.path()), "application/pdf");
  const [, , mw, mh] = mdoc.loadPage(0).getBounds(), size = await page.evaluate(() => bdMaps()[0].s.pages[0].size);
  check(mdoc.countPages() === 1 && Math.abs(mw - size[0]) < 1 && Math.abs(mh - size[1]) < 1, "a built paper's map: a PDF of its own at its printed size", JSON.stringify([mw, mh, size]));
  await page.click('.dialog-actions [data-act="bd-printclose"]');
  await page.evaluate(() => { state.basket = []; });
}

// ---------- A science paper with a question on a supplementary sheet (AH Biology's passage): the sheet a booklet of its
// own, in two booklets and one, and none in a paper without such a question ----------
await page.goto(`${base}ah-biology/browse`);
await until(() => typeof C !== "undefined" && C?.id === "ah-biology" && document.querySelector("#b-q"));
const passage = await page.evaluate(() => { const on = C.entries.find(e => suppsOf(e.id).length); return { on: on?.id, off: C.entries.find(e => e.type === "written" && !suppsOf(e.id).length)?.id }; });
const inBooks = () => page.evaluate(() => bdDocs().filter(d => d.book).map(d => [d.book.def.key, d.book.pages.filter(pg => pg.kind === "supp").length]));
await page.evaluate(ids => { state.basket = ids; }, [passage.on]);
await visit(["build"], () => document.querySelector(".bd-page[data-kind='questions']"));
const printedSheet = await inBooks();
await until(() => document.querySelector(".bd-page[data-kind='supp']"));
check(printedSheet.at(-1)[0] === "supps" && printedSheet.at(-1)[1] === (await page.evaluate(id => suppsOf(id)[0].pages.length, passage.on)) && printedSheet.slice(0, -1).every(b => !b[1]),
      "a science paper prints the sheet its question reads, a booklet of its own", JSON.stringify(printedSheet));
await page.evaluate(async ids => { await need(ids); state.basket = ids; render(); }, [passage.off]);
await until(() => !document.querySelector(".bd-page[data-kind='supp']") && document.querySelector(".bd-page[data-kind='questions']"));
check((await inBooks()).every(b => b[0] !== "supps"), "a science paper with no such question has no supplementary sheets booklet", JSON.stringify(await inBooks()));
await page.evaluate(() => { state.basket = []; });

// ---------- History's sources (the maintainer, 2026-10-28: "a sources panel"): beside the question naming them, short
// ones one after another (the maintainer's bug list, 2026-10-29), left out of its drawing; in a built paper, above it ----------
await page.goto(`${base}higher-history/browse`);
await until(() => typeof C !== "undefined" && C?.id === "higher-history" && document.querySelector("#b-q"));
const named = await page.evaluate(() => C.entries.find(e => e.sources?.length > 1)?.id);
if (!named) check(false, "Higher History: a question naming two sources");
else {
  await visit(["question", named], () => document.querySelector(".q-sheets .src-desk .sheet") && document.querySelector("#desk .qdraw"));
  await until(id => $$(".q-sheets .src-desk > .sheet").length === C.byId[id].sources.length, named);
  const side = await page.evaluate(id => ({ tabs: $$(".q-sheets [data-act=q-sheet]").length, sheets: $$(".q-sheets .src-desk > .sheet").length, n: C.byId[id].sources.length,
    drawn: $("#desk .qdraw").children.length, own: Object.keys(C.q[id].pieces).filter(k => !k.startsWith("source:")).length }), named);
  check(side.tabs === 0 && side.sheets === side.n && side.drawn === side.own, "a question's short sources beside it one after another, not in its drawing", JSON.stringify(side));
  await page.emulateMedia({ media: "print" });
  const printedSrc = await page.evaluate(() => $$(".q-sheets .src-desk > .sheet").filter(s => s.getBoundingClientRect().height > 0).length);
  await page.emulateMedia({ media: null });
  check(printedSrc === side.n, "printed, its sources come under it", `${printedSrc} of ${side.n}`);
  await page.evaluate(id => { state.basket = [id]; }, named);
  await visit(["build"], () => document.querySelector(".bd-page[data-kind='questions']"));
  const order = await page.evaluate(id => bdDocs()[0].book.pages.flatMap(pg => pg.blocks || []).filter(b => b.item === id).map(b => b.part.split(":")[0]), named);
  check(order[0] === "source" && order.indexOf("stem") > order.lastIndexOf("source"), "a built paper prints a question's sources above it", order.join());
  await page.evaluate(() => { state.basket = []; });
}
// (a scheme's marking principles for its type of question folded into a line over it, Show drawing them there: the
// maintainer, 2026-10-29)
const ruled = await page.evaluate(() => C.entries.find(e => e.sources?.length)?.id);
await visit(["question", ruled], () => document.querySelector("#desk .qdraw"));
await page.evaluate(() => $$("[role=tab]").find(b => /scheme/i.test(b.textContent))?.click());
await until(() => document.querySelector(".scheme-sheet [data-act=q-principles]"));
const drawnRows = () => page.evaluate(() => $$(".scheme-sheet [data-piece]").map(p => p.dataset.piece));
const shut = await drawnRows();
await page.click(".scheme-sheet [data-act=q-principles]");
await until(() => document.querySelector(".scheme-sheet [data-piece^='principle:']"));
const opened = await drawnRows();
check(!shut.some(k => k.startsWith("principle:")) && opened[0].startsWith("principle:") && opened.filter(k => !k.startsWith("principle:")).join() === shut.join(),
  "a scheme's marking principles are folded over it, Show drawing them above its rows", JSON.stringify({ shut, opened }));
await page.click(".scheme-sheet [data-act=q-principles]");
// (History's parts carry neither routine nor challenging, its profile's unlabelled: the maintainer, 2026-10-29)
check(await page.evaluate(() => !FILTERS.some(f => f.id === "hard" || f.id === "demand") && !/Routine/.test(bdBalance())),
  "History has no routine or difficulty filter, nor a routine group in a paper's breakdown");
// (a source a part names, N5 2022-23's alternatives' "Source E" with (b), above that part; with the part left out, gone)
await page.goto(`${base}n5-history/build`);
await until(() => typeof C !== "undefined" && C?.id === "n5-history");
const partSrc = await page.evaluate(async () => {
  for (const e of C.entries.filter(e => e.alternatives && e.sources?.length > 1)) {
    await need([e.id]);
    const owned = Object.entries(C.q[e.id].pieces).filter(([k, p]) => k.startsWith("source:") && p.part);
    if (owned.length) return { id: e.id, owned: owned.map(([k, p]) => [k, p.part]) };
  }
  return null;
});
if (!partSrc) check(false, "N5 History: an either/or question whose sources name their parts");
else {
  const blocks = () => page.evaluate(id => bdDocs()[0].book.pages.flatMap(pg => pg.blocks || []).filter(b => b.item === id).map(b => b.part).filter((k, i, a) => a.indexOf(k) === i), partSrc.id);
  await page.evaluate(id => { state.basket = [id]; BD.keep.delete(id); render(); }, partSrc.id);
  await until(() => document.querySelector(".bd-page[data-kind='questions']"));
  const whole = await blocks();
  const [src, part] = partSrc.owned.at(-1), other = partSrc.owned.find(([, p]) => p !== part)?.[1];
  await page.evaluate(([id, keep]) => { BD.keep.set(id, [keep]); render(); }, [partSrc.id, other]);
  await until(() => document.querySelector(".bd-page[data-kind='questions']"));
  const kept = await blocks();
  check(whole.indexOf(src) === whole.indexOf(part) - 1 && whole.indexOf(src) > 0 && !kept.includes(src) && !kept.includes(part),
    "a source a part names prints above that part, and goes with it", JSON.stringify({ whole, kept, src, part }));
  await page.evaluate(id => { BD.keep.delete(id); state.basket = []; }, partSrc.id);
}

// ---------- a part left out whose printed line holds its lead-in's label ("(b) (i) How many …", (b)(i) off the course,
// Higher Chemistry Old 2013 P2 Q7): the line cut, "(b)" on (ii)'s line, as the scheme does (the maintainer's bug list,
// 2026-10-29: (b)(i) was shown, its scheme row cut) ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "higher-chemistry"))) {
  const lead = await page.evaluate(async () => {
    await loadCourse("higher-chemistry"); const id = "old_higher_2013_p2_q7", e = C.byId[id]; await need([id]);
    const keep = browseKeep(e), d = drawQuestion(C.q[id], { keep, cut: partsCut(e) }), s = drawScheme(C.q[id], keep, { cut: partsCut(e) });
    const text = el => el.textContent.replace(/\s+/g, " ");
    return { keep, q: text(d.el), ms: text(s.el) };
  });
  check(!lead.q.includes("hydrogen atoms") && /Part \(b\)\(i\) not on the current course.*\(b\) ?\(ii\) ?Phenylethanal/.test(lead.q) && /\(b\) ?\(ii\)/.test(lead.ms),
    "a part left out whose line holds its lead-in's label: cut, the label on the next part's line, as in the scheme", JSON.stringify(lead));
  // (a label in a scheme table's column of its own goes in that column of the next row drawn, not over its label: 2022
  // P2 Q5 with (b)(i) and (ii) left out)
  const col = await page.evaluate(async () => {
    const id = "modern_2022_p2_q5", e = C.byId[id]; await need([id]);
    const keep = keptParts(e, leafParts(e).map(p => p.label).filter(l => l !== "b.i" && l !== "b.ii")), s = drawScheme(C.q[id], keep, { cut: partsCut(e) });
    return [...s.el.querySelector('[data-piece="b.iii"]').querySelectorAll(".cell")].map(c => [parseFloat(c.style.left), c.textContent.trim()]).filter(([, t]) => /^\((b|iii)\)$/.test(t));
  });
  check(col.length === 2 && col[0][1] === "(b)" && col[1][1] === "(iii)" && col[0][0] < col[1][0], "a carried label goes in its own column of the row", JSON.stringify(col));
}

// ---------- the builder: a space dragged past the room under its question goes to its page's foot, the parts after it
// to the next page, the question staying (the maintainer's bug list, 2026-10-29); New page shown pressed while on ----------
if (await page.evaluate(() => SITE.courses.some(c => c.id === "higher-chemistry"))) {
  const grow = await page.evaluate(async () => {
    await loadCourse("higher-chemistry");
    const e = C.entries.find(x => x.type === "written" && x.in_spec === "yes" && leafParts(x).length >= 3 && x.marks <= 8);
    state.basket = [e.id]; BD.keep.clear(); BD.space.clear(); BD.pbreaks.clear(); BD.breaks.clear(); go("build");
    return e.id;
  });
  await until(id => document.querySelector(`.bd-space[data-item="${id}"]`), grow);
  const key = await page.evaluate(id => { const k = `${id}|${leafParts(C.byId[id])[0].label}`; BD.sp = k; bdTools(); return k; }, grow);
  await until(() => document.querySelector(".bd-stools:not([hidden]) .bd-shandle"));
  const before = await page.evaluate(k => ({ under: bdUnder(k), room: bdSpaceRoom(k), z: BD.z, page: $$(".bd-page").indexOf(bdSpaceEl(k).parentElement) }), key);
  await page.evaluate(() => { const h = $(".bd-stools .bd-shandle"); scrollBy(0, h.getBoundingClientRect().top - 120); });   // (the handle near the top: room to drag)
  await page.waitForTimeout(100);
  const hb = await page.locator(".bd-stools .bd-shandle").boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + (before.under + 60) * before.z, { steps: 8 }); await page.mouse.up();
  await until(() => !document.body.classList.contains("bd-resizing"));
  await page.waitForTimeout(300);
  const after = await page.evaluate(([k, id]) => {
    const pages = $$(".bd-page"), next = leafParts(C.byId[id])[1].label, of = el => pages.indexOf(el.closest(".bd-page"));
    return { brk: BD.pbreaks.has(k), space: of(bdSpaceEl(k)), first: of($(`.bd-block[data-item="${id}"][data-first]`)), next: of($(`.bd-space[data-item="${id}"][data-part="${next}"]`)) };
  }, [key, grow]);
  check(before.room > before.under && after.brk && after.space === before.page && after.first === before.page && after.next === before.page + 1,
    "a space dragged past the room under its question: the parts after it on the next page, the question staying", JSON.stringify({ before, after }));
  const pressed = await page.evaluate(id => { const b = () => (BD.hov = id, bdTools(), $('.bd-qtools [data-act="bd-break"]').getAttribute("aria-pressed"));
    const off = b(); BD.breaks.add(id); render(); const on = b(); BD.breaks.delete(id); BD.hov = null; render(); return [off, on]; }, grow);   // (a click draws the page again)
  check(pressed.join() === "false,true", "the question's New page tool is pressed while it starts a new page", pressed.join());
  // (the pages zoomed as a question is: Ctrl and the wheel over them, the point under the pointer kept)
  await page.evaluate(() => { BD.zoom = null; bdFit(); const s = $(".bd-sheets"); scrollBy(0, s.getBoundingClientRect().top - 150); });
  const sb = await page.locator(".bd-sheets").first().boundingBox(), at = [sb.x + sb.width * 0.4, 300];
  const pt = () => page.evaluate(([x, y]) => { const r = $(".bd-sheets").getBoundingClientRect(); return [(x - r.left) / BD.z, (y - r.top) / BD.z, BD.z / PRINT]; }, at);
  const z0 = await pt();
  await page.mouse.move(...at);
  await page.keyboard.down("Control"); await page.mouse.wheel(0, -200); await page.keyboard.up("Control");
  await page.waitForTimeout(100);
  const z1 = await pt();
  check(z1[2] > z0[2] * 1.3 && Math.abs(z1[0] - z0[0]) < 1 && Math.abs(z1[1] - z0[1]) < 1, "the builder's pages zoom with Ctrl and the wheel, about the pointer", JSON.stringify({ z0, z1 }));
  // (an iPad's pinch as Safari sends it: two touch pointers, and its gesture events, which have no point)
  await page.mouse.move(5, 5);
  await page.evaluate(() => { BD.zoom = null; bdFit(); const s = $(".bd-sheets"); scrollBy(0, s.getBoundingClientRect().top - 150); });
  const p0 = await pt();
  const still = await page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    const ptr = (type, id, dx) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x + dx, clientY: y, bubbles: true, cancelable: true }));
    const gest = (type, scale) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { scale }));
    ptr("pointerdown", 1, -40); ptr("pointerdown", 2, 40); gest("gesturestart", 1);
    const scrolls = () => [scrollY, $(".bd-scroll").scrollLeft, BD.z].join();
    const before = scrolls();
    for (let i = 1; i <= 8; i++) { ptr("pointermove", 1, -40 - 5 * i); ptr("pointermove", 2, 40 + 5 * i); gest("gesturechange", (80 + 10 * i) / 80); }
    const during = scrolls();
    ptr("pointerup", 1, -80); ptr("pointerup", 2, 80); gest("gestureend", 2);
    return during === before;
  }, at);
  const p1 = await pt();
  check(still && p1[2] > p0[2] * 1.5 && Math.abs(p1[0] - p0[0]) < 1 && Math.abs(p1[1] - p0[1]) < 1,
    "an iPad's pinch stretches the builder's pages about the fingers, nothing scrolled or zoomed until a finger lifts, its gesture events not moving the page", JSON.stringify({ still, p0, p1 }));
  await page.evaluate(() => { BD.zoom = null; bdFit(); });
  await page.evaluate(() => { state.basket = []; BD.space.clear(); BD.pbreaks.clear(); });
}

// ---------- History's marking instructions as its papers print them (the maintainer's bug list, 2026-10-29): the
// principles of its types once, first; a section's name and each part's heading; Higher's schemes on pages turned ----------
if (await page.evaluate(() => ["n5-history", "higher-history"].every(c => SITE.courses.some(x => x.id === c)))) {
  for (const c of ["n5-history", "higher-history"]) {
    const mi = await page.evaluate(async c => {
      await loadCourse(c);
      const byU = {};
      for (const e of C.entries.filter(e => /^modern_2024_p1/.test(e.id))) byU[e.unit] ||= e.id;
      const ids = Object.values(byU).slice(0, 2);
      await need(ids);
      Object.assign(state, { basket: ids }); BD.keep.clear();
      const pages = bdSchemePages(), heads = pages.map(p => [...p.querySelectorAll(".bd-mshead")].map(h => h.textContent));
      const qs = pages.findIndex(p => /Marking instructions for each question/.test(p.textContent));
      return { heads: heads.flat(), rulesFirst: /General marking principles/.test(pages[1]?.textContent || "") && qs > 1,   // (the general principles' own heading)
               rulesInRows: pages.slice(qs).some(p => p.querySelector('.bd-msblock[data-item] [data-piece^="principle:"]')),
               turned: pages.slice(qs).map(p => p.classList.contains("bd-land")), over: pages.some(p => p.dataset.over != null) };
    }, c);
    const parts = mi.heads.filter(h => /^PART [AB] — /.test(h)).length, section = mi.heads.some(h => /^Section 1 — Scottish Contexts$/.test(h));
    check(mi.rulesFirst && !mi.rulesInRows && parts === 2 && (c === "n5-history" ? section && !mi.turned.some(Boolean) : mi.turned.every(Boolean)) && !mi.over,
      `${c}: its marking instructions as its papers': the principles once, first; its section and parts headed; ${c === "n5-history" ? "upright" : "on pages turned"}`, JSON.stringify(mi));
  }
  await page.evaluate(() => { state.basket = []; });
}
// (and Geography's: National 5's one table under no section's heading, Higher's sections named; both on pages turned)
if (await page.evaluate(() => ["n5-geography", "higher-geography"].every(c => SITE.courses.some(x => x.id === c)))) {
  for (const c of ["n5-geography", "higher-geography"]) {
    const mi = await page.evaluate(async c => {
      await loadCourse(c);
      const bySec = {};
      for (const e of C.entries.filter(e => /^modern_2024/.test(e.id))) bySec[sectionOf(e)] ||= e.id;
      const ids = Object.values(bySec);
      await need(ids);
      Object.assign(state, { basket: ids }); BD.keep.clear();
      const pages = bdSchemePages(), qs = pages.findIndex(p => /Marking instructions for each question/.test(p.textContent));
      return { n: ids.length, heads: pages.flatMap(p => [...p.querySelectorAll(".bd-mshead")].map(h => h.textContent)), rulesFirst: qs > 1,
               turned: pages.slice(qs).every(p => p.classList.contains("bd-land")), over: pages.some(p => p.dataset.over != null) };
    }, c);
    const sections = mi.heads.filter(h => /^Section \d/.test(h));
    check(mi.rulesFirst && mi.turned && !mi.over && (c === "n5-geography" ? !sections.length : sections[0] === "Section 1 — Physical Environments" && sections.length === mi.n),
      `${c}: its marking instructions as its papers': ${c === "n5-geography" ? "no section headings" : "its sections named"}, on pages turned`, JSON.stringify(mi));
  }
  await page.evaluate(() => { state.basket = []; });
}

// ---------- the mathematics family's exams, each course as its papers print it: each paper's booklets and what its cover
// says of a calculator; old Higher's multiple choice in Paper 1, 2 marks each, answered on a grid in its answer booklet,
// in its scheme's table and in Practice ----------
const covered = answers => page.evaluate(answers => {
  const books = bdBooklets(answers);
  BD.pagesNow = books;
  return books.map(b => ({ key: b.def.key, name: bdNameOf(b.def), kinds: b.pages.map(pg => pg.kind), heads: b.pages.flatMap(pg => (pg.blocks || []).filter(x => x.head === "section").map(x => x.el.textContent)),
                           cover: html(`<div>${cvCover(b.pages[0])}</div>`).textContent }));
}, answers);
const buildIn = async course => {                            // (the course's builder, a paper of two questions from each section)
  await page.goto(`${base}${course}/build`);
  await until(id => typeof C !== "undefined" && C?.id === id && document.querySelector(".main"), course);
  await page.evaluate(async () => {
    const ids = courseSections().flatMap(([k]) => C.entries.filter(e => sectionOf(e) === k && e.type === "written").slice(0, 2)).map(e => e.id);
    await need(ids);
    state.basket = ids;
    Object.assign(BD.L, BD_EXAM);                            // (an exam's covers and pages, which these are about)
  });
};
await buildIn("ah-mathematics");
let booked = await covered(false);
check(booked.map(b => b.name).join() === "Paper 1 (Non-calculator),Paper 2" && /You must NOT use a calculator/.test(booked[0].cover) && /scale drawings/.test(booked[0].cover),
      "AH Mathematics' papers keep their names and covers", JSON.stringify(booked.map(b => b.name)));
await buildIn("n5-mathematics");
booked = await covered(false);
check(booked.map(b => b.key).join() === "paper1,paper2" && booked.every(b => b.kinds.includes("extra")) && /in this booklet/.test(booked[0].cover) && !/answer booklet|scale drawings/.test(booked[0].cover)
      && !(await page.evaluate(() => bdFormat().answerBooks)), "National 5 Mathematics is answered in the paper: a question and answer booklet for each paper", JSON.stringify(booked[0]));
await buildIn("ah-mathematics-of-mechanics");
booked = await covered(false);
check(booked.length === 1 && booked[0].name === "Question paper" && /^Total marks/.test(booked[0].heads[0]) && /You may use a calculator/.test(booked[0].cover) && /significant figures/.test(booked[0].cover) && !/must NOT/.test(booked[0].cover),
      "Mathematics of Mechanics: one written paper, no sections, a calculator", JSON.stringify(booked[0]));
await buildIn("ah-statistics");
booked = await covered(false);
const statsAnswers = await covered(true);
check(booked.map(b => b.name).join() === "Paper 1,Paper 2" && [...booked, ...statsAnswers].every(b => !/NOT use a calculator/.test(b.cover)) && booked.every(b => /You may use a calculator/.test(b.cover) && /Reference may be made to the Statistical Formulae and Tables/.test(b.cover))
      && statsAnswers[0].name === "Paper 1\nAnswer booklet", "Statistics' two papers: named as printed, never told not to use a calculator, its tables named", JSON.stringify(booked.map(b => b.cover.slice(0, 200))));
await page.evaluate(() => { BD.L.booklets = false; });
const statsOne = (await covered(false))[0].heads;
check(statsOne.length === 2 && statsOne.every((h, k) => h.startsWith(`SECTION ${k + 1} — `) && !/PAPER/.test(h)), "both in one booklet: its sections by number", JSON.stringify(statsOne));
await page.evaluate(() => { BD.L.booklets = true; });
check(await page.evaluate(() => sectionHead() === "Paper" && (startRun(state.basket.map(id => C.byId[id]), { mode: "paper", timer: "off", name: "Look" }), runSections().map(g => g.title).join() === "Paper 1,Paper 2")),
      "the papers are called papers, not sections", await page.evaluate(() => JSON.stringify([sectionHead(), runSections().map(g => g.title)])));
await page.evaluate(() => { go("browse"); PR.run = null; prKeep(); state.basket = []; });   // (off its page first: its desks draw from the run)
await buildIn("higher-mathematics");
const oldHigher = await page.evaluate(async () => {
  const mc = C.entries.filter(e => e.type === "mcq").slice(0, 3), written = C.entries.filter(e => e.source.paper === mc[0].source.paper && e.type === "written").slice(0, 1);
  const second = C.entries.filter(e => e.section === "calc").slice(0, 1), ids = [...mc, ...written, ...second].map(e => e.id);
  await need(ids);
  state.basket = ids;
  return { mc: mc.map(e => e.id), written: written.map(e => e.id) };
});
booked = await covered(false);
const gridded = await covered(true);
check(gridded.every(b => !b.kinds.includes("grid") && !b.kinds.includes("mcqhow")) && !/answer grid/i.test(booked[0].cover) && await page.evaluate(n => !paperItems().mcq.length && paperItems().written.length === n && !$('[data-bd-set="grid"]'), oldHigher.mc.length + oldHigher.written.length + 1),
      "old Higher's multiple choice is answered as any other question: no answer grid, no instructions, none offered", JSON.stringify(gridded.map(b => b.kinds)));
const mcScheme = await page.evaluate(() => { const pages = bdSchemePages(); return [[...new Set(pages.flatMap(pg => [...pg.querySelectorAll(".bd-mstable td:last-child")].map(td => td.textContent)))].join(), new Set(pages.flatMap(pg => [...pg.querySelectorAll(".bd-msblock[data-item]")].map(x => x.dataset.item))).size]; });
check(mcScheme[0] === "2" && mcScheme[1] === 2, "its answers in the scheme's table, at their marks, the written ones' schemes after", JSON.stringify(mcScheme));
const mcRun = await page.evaluate(({ mc, written }) => {
  startRun([...mc.slice(0, 2), written[0]].map(id => C.byId[id]), { mode: "paper", timer: "off", name: "Look" });
  const R = PR.run, [right, wrong] = R.items;
  R.chosen[right.id] = C.byId[right.id].answer; R.chosen[wrong.id] = optionKeys().find(k => k !== C.byId[wrong.id].answer);
  return [prScore(right), prScore(wrong), prOf(right), runSections().length];
}, oldHigher);
check(mcRun.join() === "2,0,2,1", "Practice marks it at its 2 marks, in the paper's section", JSON.stringify(mcRun));
await page.evaluate(() => { PR.run.finished = true; go("practice", "mark"); });
await until(() => document.querySelector(".pr-mi-mc"));
check(await page.evaluate(() => [...document.querySelectorAll(".pr-mi-mc td:nth-child(3)")].every(td => td.textContent === "2") && document.querySelectorAll(".pr-mi-q").length === 1), "marking: its table, then the written scheme");
await page.evaluate(({ mc }) => startRun([C.byId[mc[2]]], { mode: "one", timer: "off", name: "One" }), oldHigher);   // (one at a time)
await until(() => document.querySelector('.pr-one [data-act="pr-choose"]'));
await page.click(`.pr-one [data-act="pr-choose"][data-v="${await page.evaluate(({ mc }) => C.byId[mc[2]].answer, oldHigher)}"]`);
const oneMc = await page.evaluate(({ mc }) => recOf(mc[2]), oldHigher);
check(oneMc?.got === 2 && oneMc?.of === 2, "one at a time, it is recorded at its 2 marks", JSON.stringify(oneMc));
await page.evaluate(() => { go("browse"); PR.run = null; prKeep(); state.basket = []; });   // (off its page first: its desks draw from the run)
{                                                               // (paper marking: every part's mark bar beside the row drawing it, parts
  await page.evaluate(async () => {                             //  marked in another's row among them)
    await loadCourse("ah-biology");
    startRun([C.byId.modern_2016_p2_q11], { mode: "paper", timer: "off", name: "Bars" });
    PR.run.finished = true;
    go("practice", "mark");
  });
  await until(() => $$(".pr-gitem").length && $$(".pr-gitem").every(b => getComputedStyle(b).visibility === "visible"));
  const bars = await page.evaluate(() => {
    const q = C.q.modern_2016_p2_q11, desk = $(".pr-msdesk"), items = $$(".pr-gitem");
    const merged = items.filter(b => q.ms[b.dataset.part]?.same), off = merged.filter(b => Math.abs(b.getBoundingClientRect().top - rowOf(desk, q, b.dataset.part).getBoundingClientRect().top) > 60);
    return { n: items.length, of: markParts(PR.run.items[0]).length, shown: items.filter(b => b.getBoundingClientRect().height > 0).length, merged: merged.length, off: off.length };
  });
  check(bars.n === bars.of && bars.shown === bars.n && bars.merged > 0 && !bars.off, "marking a paper: every part's mark bar shows, a part marked in another's row beside that row", JSON.stringify(bars));
  await page.evaluate(() => { go("browse"); PR.run = null; prKeep(); });
}
{                                                               // (a part marked over unmarked sub-parts, kept alone: its sub-parts and
  const alone = await page.evaluate(async () => {               //  its scheme with it, in Browse's and Practice's drawing and the
    await loadCourse("ah-statistics");                          //  builder's)
    await need(["modern_2017_p1_q7"]);
    const q = C.q.modern_2017_p1_q7, e = C.byId[q.id], keep = keptParts(e, ["b"]), d = drawQuestion(q, { keep, cut: partsCut(e) }), s = drawScheme(q, keep);
    BD.keep.set("modern_2019_p1_q11", ["b"]);
    const built = ["b", "b.i", "b.ii"].every(l => bdKeeps("modern_2019_p1_q11", l)) && !bdKeeps("modern_2019_p1_q11", "a");
    BD.keep.delete("modern_2019_p1_q11");
    return { keep: keep.sort().join(), cut: [...d.el.querySelectorAll(".q-cut")].map(c => c.textContent).join(), rows: s ? s.el.querySelectorAll("[data-piece]").length : 0, built };
  });
  check(alone.keep === "b,b.i,b.ii" && /^Part \(a\) hidden/.test(alone.cut) && !/\(b\)/.test(alone.cut) && alone.rows > 0 && alone.built, "a part marked over its sub-parts, kept alone, keeps them and its scheme, in the builder too", JSON.stringify(alone));
}
await buildIn("higher-applications-of-mathematics");
const sheeted = await page.evaluate(async () => {
  const on = C.entries.find(e => e.id === "modern_2026_p1_q11"), bad = C.entries.some(e => suppsOf(e.id).some(s => /\s{2}|\t|^\d/.test(suppShort(s))));
  await need([on.id]);
  state.basket = [on.id];
  return { name: suppsOf(on.id).map(s => suppShort(s)).join(), bad, books: bdBooklets(false).map(b => b.def.key) };
});
check(sheeted.name === "Honeybees" && !sheeted.bad && sheeted.books.join() === "paper,supps", "Higher Applications' sheets go by the names its questions call them, printed as a booklet of their own", JSON.stringify(sheeted));

// ---------- a science of two papers (Higher Environmental Science's exam, on Higher Chemistry's questions until it is
// exported): each a question and answer booklet with its own total; and a technology's data booklet (Engineering Science's,
// on Design and Manufacture's): named on the cover, printed when put in ----------
await buildIn("higher-chemistry");
const twoScience = await page.evaluate(async () => {
  const { booklet, ...was } = C.profile;
  C.profile = profileOf({ ...was, family: "sciences", exam: { paper1: { name: "Paper 1: case study", short: "Case study", marks: 20, minutes: 45 }, paper2: { name: "Paper 2", short: "Paper 2", marks: 80, minutes: 120 } } });
  const written = C.entries.filter(e => e.type === "written").slice(0, 4);
  written.forEach((e, i) => { e.section = i < 2 ? "paper1" : "paper2"; });
  state.basket = written.map(e => e.id);
  await need(state.basket);
  return [bdMarksOf(state.basket.slice(0, 2)), bdMarksOf(state.basket.slice(2))];
});
booked = await covered(false);
check(booked.map(b => b.name).join() === "Paper 1,Paper 2" && booked.every((b, k) => b.kinds.includes("extra") && b.heads.length === 1 && b.cover.includes(`Total marks — ${twoScience[k]}`) && /spaces provided in this booklet/.test(b.cover))
      && await page.evaluate(() => sectionHead() === "Paper"), "a science of two papers: a question and answer booklet for each, each with its own total", JSON.stringify(booked.map(b => [b.name, b.heads, b.cover.slice(0, 160)])));
await page.evaluate(() => { BD.L.booklets = false; });
const oneScience = (await covered(false))[0];
check(oneScience.name === "Question and answer booklet" && oneScience.heads.length === 2 && oneScience.heads.every((h, k) => h.startsWith(`SECTION ${k + 1} — `) && !/PAPER/.test(h)), "both in one booklet: its sections by number", JSON.stringify(oneScience.heads));
await page.evaluate(() => { BD.L.booklets = true; state.basket = []; });
await buildIn("n5-design-and-manufacture");
await page.evaluate(() => { C.sheets = [{ id: "data", title: "Data Booklet", separate: true, pages: [{ src: "/x.png" }] }]; });
booked = await covered(false);
const namedBooklet = /Reference may be made to the Data Booklet/.test(booked[0].cover) && !booked[0].kinds.includes("sheet");
const apartDoc = await page.evaluate(() => { BD.L.sheets.data = true; const inPaper = bdBooklets(false)[0].pages.some(p => p.kind === "sheet"), d = bdDocs().find(x => x.apart);
  const pg = d && bdDocPages(d)[0], offered = !bdLayout().includes("data-bd-sheet"); delete BD.L.sheets.data; state.basket = [];
  return { inPaper, offered, name: d?.name, n: d && bdDocCount(d), kind: pg?.dataset.kind }; });
check(namedBooklet && !apartDoc.inPaper && apartDoc.offered && apartDoc.name === "Data Booklet" && apartDoc.n === 1 && apartDoc.kind === "sheet", "a technology's data booklet: named on the cover, never in the paper or Layout, a document of its own to print", JSON.stringify(apartDoc));
// (AH Engineering Science's worksheets, on Higher Design and Manufacture's questions until it is exported: in the answer
// booklet in place of the part's space, the paper's number over the printed one, named on the question paper's cover)
await buildIn("higher-design-and-manufacture");
const sheeted2 = await page.evaluate(async () => {
  const e = C.entries.find(x => x.type === "written" && leafParts(x).length > 1), parts = leafParts(e).map(p => p.label);
  await need([e.id]);
  e.supp = ["1"];
  C.supps[e.source.paper] = [{ n: "1", title: `Worksheet for question ${e.source.q} (${parts[0][0]})`, for: [{ q: e.source.q, parts: [parts[0].split(".")[0]] }], spread: false, pages: [{ src: "/x.svg", w: 595, h: 842, turn: 0, head: [0.1, 0.05, 0.6, 0.08] }] }];
  state.basket = [e.id];
  const heads = bdBooklets(true).flatMap(b => b.pages.filter(pg => pg.kind === "supp").map(pg => pg.label));
  return { id: e.id, first: parts[0].split(".")[0], heads, spaces: bdBooklets(true).flatMap(b => b.pages.flatMap(pg => (pg.blocks || []).map(x => x.part))) };
});
booked = await covered(false);
check(sheeted2.heads.join() === `Worksheet for question 1 (${sheeted2.first})` && !sheeted2.spaces.some(p => p === sheeted2.first || p.startsWith(`${sheeted2.first}.`)) && sheeted2.spaces.length > 0 && /For question 1 \(.\), write your answers clearly in the worksheets/.test(booked[0].cover) && booked.length === 1,
      "a worksheet prints in the answer booklet in place of its part's space, under the paper's number, named on the cover", JSON.stringify([sheeted2, booked.map(b => b.key)]));
const left = await page.evaluate(first => { const id = state.basket[0]; BD.keep.set(id, leafParts(C.byId[id]).map(p => p.label).filter(l => l.split(".")[0] !== first)); const n = bdBooklets(true).flatMap(b => b.pages.filter(pg => pg.kind === "supp")).length; BD.keep.delete(id); return n; }, sheeted2.first);
check(left === 0, "a part left out takes its worksheet with it", String(left));
await page.evaluate(() => { BD.L.space = false; });
booked = await covered(false);
check(booked.map(b => b.key).join() === "paper,supps", "with no answer booklet a worksheet is a supplementary sheet", JSON.stringify(booked.map(b => b.key)));
await page.evaluate(() => { BD.L.space = true; state.basket = []; });
const onePage = await page.evaluate(async () => {                // (two worksheets on one page, as AH Engineering Science 2021's 7 (a) and (b))
  const e = C.entries.find(x => x.type === "written" && new Set(leafParts(x).map(p => p.label.split(".")[0])).size > 1);
  const [a, b] = [...new Set(leafParts(e).map(p => p.label.split(".")[0]))], tops = l => l.split(".")[0];
  await need([e.id]);
  const sheet = (n, l, y) => ({ n, title: `Worksheet for question ${e.source.q} (${l})`, for: [{ q: e.source.q, parts: [l] }], spread: false, pages: [{ src: "/x.svg", page: 1, turn: 0, head: [0.1, y, 0.6, y + 0.03] }] });
  e.supp = ["1", "2"];
  C.supps[e.source.paper] = [sheet("1", a, 0.1), sheet("2", b, 0.5)];
  state.basket = [e.id];
  const pages = () => bdBooklets(true).flatMap(x => x.pages.filter(pg => pg.kind === "supp")).map(pg => [pg.label, pg.more.map(m => m.label)]);
  const both = pages();
  BD.keep.set(e.id, leafParts(e).map(p => p.label).filter(l => tops(l) !== b));
  const one = pages();
  BD.keep.delete(e.id);
  state.basket = [];
  return { both, one, b };
});
check(onePage.both.length === 1 && onePage.both[0][1].join() === `Worksheet for question 1 (${onePage.b})` && onePage.one.length === 1 && onePage.one[0][1].join() === " ",
      "a page two worksheets share prints once, both numbered; a blank over the one not in the paper", JSON.stringify(onePage));
check(await page.evaluate(() => { browseFilters(); const asked = new Set(C.entries.flatMap(e => e.commands || [])), offered = FILTERS.find(f => f.id === "cmd").opts.map(o => o[0]); return offered.length > 0 && offered.every(k => asked.has(k)) && !offered.includes("complete"); }),
      "the command words offered are those the course's questions ask with");

// ---------- a given's scripts, as typed and read back ("R_A", "u_{n+1}", "f^{-1}(x)"), so an edit leaves one as it was ----------
const scripts = await page.evaluate(() => {
  const was = C.profile.formulas;
  C.profile.formulas = true;                                  // (the course open has none)
  const out = ["R_A is 39 kN", "u_{n+1} = 3u_n + 4", "log_3(x + 4)", "f^{-1}(x)", "m s^-2", "X^{H}X^{h}", "10^{16} m", "a $x^2$ b"]
    .map(t => { const runs = textRuns(t); return [JSON.stringify(runs) === JSON.stringify(textRuns(runsText(runs))), runs.map(r => r.s ?? r.tex).join("|")]; });
  C.profile.formulas = was;
  return out;
});
check(scripts.every(([same]) => same) && scripts[1][1] === "u|n+1| = 3u|n| + 4" && scripts[3][1] === "f|−1|(x)" && scripts[5][1] === "X|H|X|h",
      "a given's powers and subscripts are read as typed, braces or none, and come back as they were", JSON.stringify(scripts));
const asName = await page.evaluate(() => { const was = C.profile.formulas; C.profile.formulas = false; const runs = textRuns("mysqli_query($q)"); C.profile.formulas = was; return runs.length; });
check(asName === 1, "in a course without formulas an underscore is a name's", String(asName));

// ---------- ✓ and ✗ in each design the papers print (docs/fonts.md): the plain ones Wingdings', U+FE00 Wingdings 2's, U+FE01
// Zapf Dingbats', each on its own advance ----------
const marks = await page.evaluate(async () => {
  await document.fonts.load('100px "sqa-font"', "✓✗");
  const x = document.createElement("canvas").getContext("2d");
  x.font = '100px "sqa-font"';
  return ["✓", "✓︀", "✓︁", "✗", "✗︀", "✗︁"].map(s => x.measureText(s).width);
});
check([78.6, 76.6, 75.5, 63.5, 64.5, 57.1].every((w, k) => Math.abs(marks[k] - w) < 1), "the tick and the cross draw in each design the papers print", JSON.stringify(marks));

// ---------- a label's letter italic where the paper prints it so (a slot's `i`, docs/format.md), and only there ----------
const labelRuns = await page.evaluate(() => {
  const frame = i => ({ objects: [{ t: "slot", k: "label", part: "a", x: 0, y: 0, ...(i && { i: 1 }) }] });
  return [1, 0].flatMap(i => [fillSlots({ style: {}, source: {} }, frame(i), "1").objects[0]._fill, CORE.scheme.filled(frame(i), "", null, {}).objects[0]._fill]);
});
check(labelRuns.map(r => r.i ?? 0).join() === "1,1,0,0" && labelRuns.every(r => r.s === "(a)"), "a label is italic where its slot says so, in a question and in a scheme", JSON.stringify(labelRuns));

// ---------- the fields of the courses still to come (docs/format.md), on a hand-made fixture until they are exported:
// tick boxes, a material's state, a case study's name, a dated question; the four families' booklets ----------
await page.goto(`${base}n5-biology/browse`);
await until(() => typeof C !== "undefined" && C?.id === "n5-biology" && document.querySelector(".main"));
const tickId = await page.evaluate(async () => {
  const e = C.entries.filter(x => x.type === "mcq" && x.answer)[3];
  await need([e.id]);
  const q = C.q[e.id];
  q.ticks = e.ticks = true;
  q.pieces.stem.ticks = optionBoxes(q.pieces.stem.objects, q.style).map(o => ({ key: o.key, box: o.box, at: [o.box[0] + o.box[2] - 20, o.box[1], 15, 15] }));
  startRun([e], { mode: "one", name: "Ticks" });
  return e.id;
});
await until(() => document.querySelector(".q-opt"));
const tickStart = await page.evaluate(() => ({ letters: $$(".answer-opt").length, line: $("#pr-answer").textContent, labels: $$(".q-opt").map(b => b.getAttribute("aria-label")),
  ticks: $$(".q-tick").filter(t => getComputedStyle(t).display !== "none").length }));
await page.keyboard.press("a");
const tickKey = await page.evaluate(id => PR.run.chosen[id] ?? null, tickId);
check(!tickStart.letters && /Tick a box on the question/.test(tickStart.line) && tickStart.labels.every(l => /^Tick: /.test(l)) && !tickStart.ticks && !tickKey,
      "a tick-box question: no letters, its line in their place, its options buttons, no letter key", JSON.stringify(tickStart));
const tickWrong = await page.evaluate(id => optionKeys().find(k => k !== C.byId[id].answer), tickId);
await page.click(`.q-opt[data-v="${tickWrong}"]`);
await until(() => document.querySelector(".answer-box"));
check(await page.evaluate(() => $$(".answer-box").length === 2 && $$(".answer-box.wrong").length === 1 && $$(".q-tick.on").length === 1 && /right box/.test($("#pr-answer").textContent) && !$(".answer-key")),
      "ticked wrongly: a ✓ in the box ticked, red, the right box green");
await page.evaluate(id => { startRun([C.byId[id]], { mode: "paper", timer: "off", name: "Ticks" }); }, tickId);
await until(() => document.querySelector(".q-opt"));
const shownTicks = () => page.$$eval(".q-tick", x => x.filter(t => getComputedStyle(t).display !== "none").length);
await page.click(`.q-opt[data-v="${tickWrong}"]`);
const tickedOn = await shownTicks();
await page.click(`.q-opt[data-v="${tickWrong}"]`);
const tickedOff = await shownTicks();
check(tickedOn === 1 && tickedOff === 0 && /Tick a box/.test(await page.$eval(".pr-mc", el => el.textContent)), "as a paper, a click ticks the box and a click again clears it", `${tickedOn} ${tickedOff}`);
await page.click(`.q-opt[data-v="${tickWrong}"]`);
await page.evaluate(() => { PR.run.used = 0; PR.run.finished = true; for (const it of PR.run.items) noteScore(it); go("practice", "mark"); });
await until(() => document.querySelector(".pr-mi-mc"));
const tickRow = await page.$eval(".pr-mi-mc", el => el.textContent);
check(/On the question/.test(tickRow) && /You ticked the wrong box/.test(tickRow) && !/\b[A-E]\b/.test(tickRow.replace(/Question/g, "")), "marking names no letter of a tick-box question", tickRow);
check(await page.evaluate(id => { const q = C.q[id], w = tickAnswer(q, C.byId[id].answer), row = q.pieces.stem.objects.flatMap(function words(o) { return o.t === "text" ? o.paras.flatMap(p => p.runs.map(r => r.s)) : (o.children || o.cells?.flatMap(c => c.children) || []).flatMap(words); });
  const blank = { pieces: { stem: { objects: [], ticks: [{ key: "A", at: [0, 0, 9, 9], box: [0, 0, 9, 9] }, { key: "B", at: [0, 20, 9, 9], box: [0, 20, 9, 9] }] } } };
  return w.split(" ").every(x => row.includes(x)) && tickAnswer(blank, "B") === "Box 2 of 2"; }, tickId), "a tick-box answer in a table: its option's words, or which box where it is a picture");

await page.goto(`${base}n5-history/browse`);
await until(() => typeof C !== "undefined" && C?.id === "n5-history" && document.querySelector(".main"));
const matId = await page.evaluate(async () => {
  const e = C.entries.find(x => x.sources?.length === 1), q = (await need([e.id]), C.q[e.id]);
  q.pieces["source:case"] = q.pieces[`source:${e.sources[0]}`];
  delete q.pieces[`source:${e.sources[0]}`];
  e.sources = ["case"];
  e.material = "context";
  e.dated_note = "The law on this has changed.";
  B.preview = e.id; B.previewTab = "question"; render();
  return e.id;
});
await until(() => document.querySelector(".b-modal .sheet"));
const closed = await page.evaluate(() => ({ aside: $$(".b-pv-sheets").length, tab: $('[data-act="side-tab"]')?.textContent.trim(), dated: $(".b-modal .q-dated")?.textContent }));
check(!closed.aside && closed.tab === "Case study" && closed.dated === "The law on this has changed.", "material that only sets the scene is a closed tab, named; a dated question says so", JSON.stringify(closed));
await page.click('[data-act="side-tab"]');
await until(() => document.querySelector(".b-pv-sheets .sheet"));
await page.evaluate(id => { B.previewTab = "scheme"; sideOpened = null; render(); return need([id]); }, matId);
await until(() => document.querySelector(".b-modal .desk .sheet"));
check(await page.evaluate(() => !!$(".b-modal .q-dated")), "a dated question says so over its marking scheme too");
check(await page.evaluate(id => !!drawScheme({ ...C.q[id], principles: undefined }).dated, matId), "and where its course prints no marking principles");
await page.evaluate(id => { B.preview = null; go("question", id); }, matId);
await until(() => document.querySelector("#desk .sheet"));
check(await page.evaluate(() => !$(".q-sheets") && !!$('.qbar [data-act="side-tab"]') && !$(".layout.with-sheets")), "the question's page has the tab, its panel closed");
await page.evaluate(id => startRun([C.byId[id]], { mode: "one", name: "Material" }), matId);
await until(() => document.querySelector(".pr-desk .sheet"));
const contextPr = await page.evaluate(() => ({ sheet: PR.sheet, btn: $('[data-act="pr-sheet"][data-supp]')?.textContent.trim() }));
await page.evaluate(id => { C.byId[id].material = "helps"; startRun([C.byId[id]], { mode: "one", name: "Material" }); }, matId);
await until(() => PR.sheet);
check(!contextPr.sheet && contextPr.btn === "Case study", "in Practice it stays closed, its button the tab; `helps` opens with the question", JSON.stringify(contextPr));
await page.evaluate(() => { PR.run.finished = true; go("practice", "results"); });   // (the set ended with its panel open)
await until(() => state.arg === "results" && document.querySelector(".main .pagehead"));
check(await page.evaluate(() => !PR.sheet && !$("#pr-sheets")), "a set ended with its source open: no panel over the results");
check(await page.evaluate(id => {
  const e = C.byId[id], parts = e.parts, material = e.material;
  delete e.material;
  e.parts = [{ label: "a", marks: 1, material: "uses" }, { label: "b", marks: 1, material: "context" }, { label: "c", marks: 1 }];
  const shows = keep => { const s = sidesOf(id, keep); return s.length ? (s[0].closed ? "closed" : "open") : "none"; };
  const got = [shows(null), shows(["a"]), shows(["b"]), shows(["c"]), shows(["b", "c"]), shows(["a", "b"])].join();
  e.parts = parts; e.material = material;
  return got === "open,open,closed,none,closed,open";
}, matId), "a question's parts each have their own state, the most open winning, and a part with none asks for nothing");
check(await page.evaluate(id => { const e = C.byId[id], m = e.material; delete e.material; const open = !sidesOf(id)[0].closed; e.material = m; return open && sourcesName(["1", "2", "3"]) === "Sources 1, 2 and 3" && sourcesName(["1"]) === "Source 1" && sourcesName(["case", "1"]) === "Case study, Source 1"; }, matId),
      "a question with no labels has its material open, as History's; sources are named as printed");

// (the real labels, as the build keeps them: Higher Environmental Science's source booklet, its questions of one part
// and of several)
await page.goto(`${base}higher-environmental-science/browse`);
await until(() => typeof C !== "undefined" && C?.id === "higher-environmental-science" && document.querySelector(".main"));
const realMaterial = await page.evaluate(() => {
  const state = (id, keep) => { const s = sidesOf(id, keep); return s.length ? (s[0].closed ? "closed" : "open") : "none"; };
  const one = m => C.entries.find(e => !e.parts.length && e.material === m), mixed = C.entries.find(e => e.parts.some(p => p.material === "context") && e.parts.some(p => p.material === "helps"));
  const of = m => mixed.parts.filter(p => p.material === m).map(p => p.label);
  return [one("context") && state(one("context").id), one("uses") && state(one("uses").id), state(mixed.id, of("context")), state(mixed.id, of("helps"))].join();
});
check(realMaterial === "closed,open,closed,open", "a real course's material: a one-part question's own label reaches the page, and parts each have theirs", realMaterial);
const sheetCredit = await page.evaluate(async () => {           // (a supplementary booklet's acknowledgements; 2019's,
  const id = "modern_2019_p1_q1", s = suppsOf(id)[0];             //  printed on a page the site does not show; 2021's Source B, a CC
  await need([id]);                                               //  BY-SA photograph, on its last page, which it shows)
  state.basket = [id];
  const book = bdBooklets(false).find(b => b.def.key === "supps");
  const rows = (book?.pages || []).filter(p => p.kind === "credits").flatMap(p => p.rows.map(r => `${r.ref}: ${r.texts.join(" ")}`));
  state.basket = [];
  return { panel: /Source A.*Ordnance Survey/.test(html(sheetPages(s)).textContent ?? ""), rows, twice: !!suppsOf("modern_2021_p1_q1")[0]?.credits };
});
check(sheetCredit.panel && sheetCredit.rows.some(r => /^Supplementary sheet Source A: .*Ordnance Survey/.test(r)) && !sheetCredit.twice,
      "a supplementary sheet's acknowledgements show under it and on its built booklet's last page, but those its pages print", JSON.stringify(sheetCredit));

await buildIn("n5-history");                                 // (the families' booklets, on History's questions)
const familyBook = async (family, answers) => {
  await page.evaluate(([f, a]) => { const { booklet, commands, kinds, ...own } = C.profile; C.profile = profileOf({ ...own, family: f, answers: a }); }, [family, answers]);
  return covered(false);
};
for (const f of ["business", "social", "food_textiles", "expressive"]) {
  const paper = await familyBook(f, undefined), apart = await familyBook(f, "booklet"), books = await covered(true);
  check(paper.map(b => b.name).join() === "Question and answer booklet" && /in this booklet/.test(paper[0].cover) && apart.map(b => b.name).join() === "Question paper" && /answer booklet provided/.test(apart[0].cover) && books.map(b => b.name).join() === "Answer booklet",
        `${f}: a booklet where it is answered in the paper, a paper and an answer booklet where apart`, JSON.stringify([paper, apart, books].map(l => l.map(b => b.name))));
}
const familyWords = await page.evaluate(() => Object.fromEntries(["business", "social", "food_textiles", "expressive"].map(f => [f, Object.keys(FAMILIES[f].kinds).concat(FAMILIES[f].commands.map(c => c[0]))])));
const vocab = JSON.parse(fs.readFileSync("shared/vocabulary.json", "utf8")).commands.families;
const kindsOf = f => [...fs.readFileSync(`shared/classification/kinds/${f}.md`, "utf8").matchAll(/^- `(\w+)`/gm)].map(m => m[1]);
check(Object.entries(familyWords).every(([f, l]) => l.join() === [...kindsOf(f), ...vocab[f].verbs.map(v => v[0])].join()), "the four families' kinds and commands are the classification's and the vocabulary's, in order", JSON.stringify(familyWords));

// ---------- sqa-scheme: its faces as the layout measures them, and plain text to the editor ----------
await page.goto(`${base}n5-computing-science/question/modern_2026_p1_q1`);
await until(() => document.querySelector(".main .sheet") && document.querySelector('.ph-actions [data-act="edit"]'));
const schemeGaps = await page.evaluate(async () => {
  const c = document.createElement("canvas").getContext("2d"), s = "Marking instructions: WAVE", gaps = [];
  c.textRendering = "geometricPrecision";                       // (as the site sets its text: Chromium's canvas otherwise rounds each advance)
  for (const [b, i] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    c.font = `${i ? "italic" : "normal"} ${b ? "bold" : "normal"} 1000px "sqa-scheme"`;
    await document.fonts.load(c.font);
    gaps.push(Math.abs(c.measureText(s).width - CORE.layout.width([{ s, font: "scheme", b, i }], { size: 1000 })));
  }
  return gaps;
});
check(schemeGaps.every(d => d < 1) && await page.evaluate(() => Object.keys(SITE.faces).filter(k => k.startsWith("sqa-scheme|")).length === 4),
      "sqa-scheme's four faces load, for the pages and the PDFs, and measure as the layout's metrics say", JSON.stringify(schemeGaps));
await page.click('.ph-actions [data-act="edit"]');
await until(() => document.querySelectorAll(".ed-sheet").length > 1 && document.querySelector(".ed-status"));
const schemeEdit = await page.evaluate(() => {
  const { fk, id, o } = edBoxes(ED.surfaces[0]).find(x => x.o.t === "text"), ref = { fk, id }, o2 = () => edFind(edObjects(fk, ED.q), id);
  const faces = () => o2().paras.flatMap(p => p.runs.filter(r => "s" in r).map(r => r.font ?? "plain")).join(), pressed = () => $('.ea-text [data-tx="font"]')?.getAttribute("aria-pressed");
  for (const p of o.paras) for (const r of p.runs) if ("s" in r) r.font = "scheme";
  txBegin(ref, null, "all");
  const before = [pressed(), new Set(faces().split(",")).size === 1 && faces().split(",")[0]];
  txToggle("font", "code");
  const code = [pressed(), faces().split(",")[0]];
  txToggle("font", "code");
  const off = [pressed(), faces().split(",")[0]];
  for (const p of o2().paras) for (const r of p.runs) if ("s" in r) r.font = "scheme";
  ET.a = ET.f = { p: 0, i: 1 };
  return { before, code, off, typed: txStyleAt(o2(), ET.f).font };
});
check(schemeEdit.before.join() === "false,scheme" && schemeEdit.code.join() === "true,code" && schemeEdit.off.join() === "false,plain" && schemeEdit.typed === "scheme",
      "the editor takes `font: \"scheme\"` as plain text: Code off, set on and off again, and what is typed keeps it", JSON.stringify(schemeEdit));

const yourWords = await page.evaluate(() => bkWords({ pieces: { stem: { objects: [{ t: "text", paras: [{ runs: [{ s: "I", i: 1 }, { s: "n your CO" }, { s: "2", sub: 1 }, { lb: 1 }, { s: "3 × 10" }, { s: "8", sup: 1 }, { s: " m per cm" }, { s: "3", sup: 1 }, { tab: 1 }, { s: "90°︀" }] }] }] } } }));
check(yourWords === "In your CO2 3 × 10^8 m per cm3 90°", "a question of yours reads as the bank's search text: runs meet as printed, a number raised on a number a power", yourWords);

await page.evaluate(() => loadCourse("higher-fashion-and-textile-technology"));
await page.evaluate(async () => { state.basket = C.entries.filter(e => e.id.startsWith("modern_2023_p")).map(e => e.id); await need(state.basket); Object.assign(BD.L, BD_EXAM); go("build"); });
await until(() => document.querySelectorAll(".bd-book .bd-page").length > 0 && document.querySelector('.bd-page[data-kind="cover"]'));
const numbered = await page.evaluate(() => ({ cover: document.querySelector('.bd-page[data-kind="cover"]').innerText.replace(/\s+/g, " "), heads: [...document.querySelectorAll(".bd-section b:first-child")].map(b => b.textContent),
  groups: [...document.querySelectorAll(".bd-cgroup .fgroup-title")].map(h => h.firstChild.textContent) }));
check(/Total marks — 45 SECTION 1 — 15 marks .* SECTION 2 — 30 marks/.test(numbered.cover) && numbered.heads[0] === "SECTION 1 — 15 marks" && numbered.groups.join() === "Section 1,Section 2",
      "sections that go by number are not named twice", JSON.stringify(numbered));
const kindsOffered = await page.evaluate(async () => { await loadCourse("higher-physical-education"); go("browse"); return FILTER.kind.opts.map(([k]) => k); });
check(!kindsOffered.includes("studied") && kindsOffered.includes("explain"), "Browse offers the kinds a course's questions are, not all its family's", JSON.stringify(kindsOffered));
const tickNames = await page.evaluate(async () => { await loadCourse("higher-photography"); const list = "modern_2023_p1_q2", grid = "modern_2023_p1_q5"; await need([list, grid]);
  const was = C.profile.exam.written; C.profile.exam.written = { ...was, name: "Analysis" };
  const names = [nameOfSection("written"), shortOfSection("written"), namedSections()].join();
  C.profile.exam.written = was;
  return { words: tickAnswer(C.q[list], "A"), picture: tickAnswer(C.q[grid], "C"), names }; });
check(tickNames.words === "Auto-bracketing" && tickNames.picture === "Box 3 of 4", "a tick box is named by the words on its row, a picture by its place, whatever is printed on the picture", JSON.stringify(tickNames));
check(tickNames.names === "Analysis,Analysis,true", "a course may name its written section as its papers do", JSON.stringify(tickNames));
const keyless = await page.evaluate(async () => (await Promise.all(SITE.courses.map(async c => {   // (a key can fall out at export, a tick box's matched by its words)
  const { index } = await fetch(`data/${c.id}/course.${c.v}.json?v=${c.v}`).then(r => r.json());
  return index.filter(e => e.type === "mcq" && !e.answer).map(e => `${c.id} ${e.id}`); }))).flat());
check(!keyless.length, "every multiple-choice question on the site has its key", keyless.slice(0, 12).join());
await page.evaluate(async () => { await loadCourse("ah-statistics"); const ids = ["modern_2025_p2_q1", "modern_2025_p2_q2"]; await need(ids); state.basket = ids; go("build"); });
await until(() => document.querySelector(".bd-endmark"));
const endMark = await page.evaluate(() => { const blocks = bdBooklets(false).at(-1).pages.filter(p => p.kind === "questions").at(-1).blocks; return { head: blocks.at(-1).head, blocks: blocks.length }; });
check(endMark.head === "end" && endMark.blocks > 1, "the end marker stays under the last question while the page's foot has room for it", JSON.stringify(endMark));
const timeRows = await page.evaluate(async () => { const note = () => $(".bd-lay .bd-setnote")?.textContent || "", out = [note()];
  $('[data-act="bd-time"][data-d="5"]').click(); out.push(note()); $('[data-act="bd-time"][data-d="-5"]').click(); out.push(note(), BD.L.time);
  CV.words.time = "2 hours"; redraw(); out.push(note(), $('[data-act="bd-time"][data-d="5"]').disabled);
  $('.bd-lay .bd-link[data-act="bd-time"]').click(); out.push(note(), CV.words.time); return out; });
check(timeRows.join("|") === "|Set by hand · Use the marks|||Set by hand on the cover · Use the marks|true||", "the time allowed: back at the marks' time it is the marks' again, and time typed on the cover says so", timeRows.join("|"));
await page.evaluate(async () => { await loadCourse("higher-biology"); const id = "modern_2018_p2_q10"; await need([id]); state.basket = [id]; go("build"); });
await until(() => document.querySelector(".bd-space"));
const spaces = await page.evaluate(() => $$(".bd-space").map(s => s.dataset.part).join());
check(spaces === "a.ii,b.ii,b.iv", "a part the exam gives no answer space has none to open", spaces);
await page.evaluate(async () => { await loadCourse("higher-engineering-science"); const id = "modern_2022_p1_q10"; await need([id]); state.basket = [id]; go("build"); });
await until(() => document.querySelector(".bd-turn"));
const turns = await page.evaluate(() => $$(".bd-turn").map(t => t.textContent));   // (its circuit's page ends 300 pt short, the question going on)
check(turns.length > 1 && turns.every(t => t === "[Turn over"), "a question going on overleaf is only turned over, not for the next question", turns.join("|"));
await page.evaluate(async () => { await loadCourse("n5-physics"); const ids = ["modern_2023_p2_q5", "modern_2023_p2_q6", "modern_2023_p2_q7", "modern_2023_p2_q8"]; await need(ids); state.basket = ids; go("build"); });
await until(() => document.querySelector(".bd-block[data-first]"));
const inColumn = await page.evaluate(() => { const q = C.q.modern_2023_p2_q7, g = bdFormat().page.answers, mark = s => bdInColumn({ objects: [{ t: "slot", k: "marks", x: 423, _fill: { s, b: 1 } }] }, q.style, g).objects[0];
  const edge = s => g.x + mark(s).x + CORE.layout.width([{ s, b: 1 }], q.style), far = bdInColumn({ objects: [{ t: "slot", k: "marks", x: 490, _fill: { s: "2", b: 1 } }] }, q.style, g).objects[0].x;
  return [edge("2") === g.marks, Math.abs(edge("10") - g.marks) < 0.01, far]; });
check(inColumn[0] && inColumn[1] && inColumn[2] === 490, "a question's marks go in the page's column, right-aligned; one printed far past it stays", JSON.stringify(inColumn));
const q7 = "modern_2023_p2_q7", dropped = await page.evaluate(() => { const b = bdPartBlock("modern_2023_p2_q7", "a.ii"); b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); return [r.x + 60, r.y + 6]; });
await page.mouse.move(dropped[0], dropped[1]);
await page.mouse.move(dropped[0] + 3, dropped[1] + 1);
await until(() => !document.querySelector(".bd-pdrop").hidden);
await page.click(".bd-pdrop");
await until(() => document.querySelector(".toast"));
const droppedParts = await page.evaluate(id => [BD.keep.get(id)?.join(), $(".toast").textContent, $(".bd-pwin") ? 1 : 0], q7);
await page.evaluate(() => $(".toast .btn").click());
check(droppedParts[0] === "a.i,b" && /\(a\)\(ii\) removed/.test(droppedParts[1]) && await page.evaluate(id => !BD.keep.has(id), q7), "a part's × takes it out where it stands, with Undo", JSON.stringify(droppedParts));
{
  await page.evaluate(id => { BD.choosing = id; bdPartsWindow(); }, q7);
  const row = await page.evaluate(() => { const r = $$(".bd-pwin .bd-prow")[1].getBoundingClientRect(); return [r.x + 20, r.y + r.height / 2]; });
  await page.mouse.move(row[0], row[1]); await page.mouse.move(row[0] + 2, row[1] + 1);
  const pv = await page.evaluate(() => { const b = $("#bd-rowpv"), w = $(".bd-pwin").getBoundingClientRect(), r = b?.getBoundingClientRect();
    return { shown: !!r?.width, clear: !!r && (r.left >= w.right || r.right <= w.left), over: !!b?.classList.contains("over"), part: b && $(".bd-pvon", b)?.dataset.key }; });
  await page.evaluate(() => { BD.choosing = null; bdPartsWindow(); });
  check(pv.shown && pv.clear && pv.over && ["a.ii", "a"].includes(pv.part) && !(await page.$("#bd-rowpv")),
        "the parts window: a part pointed at shows the question beside it, that part outlined; gone with the window", JSON.stringify(pv));
}
const keptPlace = await page.evaluate(id => { const at = () => $(`:is(.bd-block, .bd-msblock)[data-item="${id}"]`).getBoundingClientRect().top; $(`.bd-block[data-item="${id}"]`).scrollIntoView({ block: "center" }); const was = at(); $('.bd-jump [data-v="ms"]').click(); return [was, at()]; }, q7);
check(Math.abs(keptPlace[0] - keptPlace[1]) < 2, "changing to the marking scheme keeps the question where it was on the screen", JSON.stringify(keptPlace));
const barAt = await page.evaluate(id => { const b = $(`.bd-msblock[data-item="${id}"]`), r = b.getBoundingClientRect(); return [r.x + 40, r.y + 8]; }, q7);
await page.mouse.move(barAt[0], barAt[1]);
await page.mouse.move(barAt[0] + 2, barAt[1] + 1);
await until(() => !document.querySelector(".bd-qtools").hidden);
check(await page.evaluate(id => $(".bd-qtools").dataset.id === id && !!$(".bd-hov"), q7), "the marking scheme's questions have the paper's bar and outline");
const msPage = id => page.evaluate(id => $$(".bd-mspage").findIndex(p => p.querySelector(`.bd-msblock[data-item="${id}"][data-first]`)), id);
const q8 = "modern_2023_p2_q8", was8 = await msPage(q8), onSame = await page.evaluate(([a, b]) => { const of = id => $$(".bd-mspage").findIndex(p => p.querySelector(`.bd-msblock[data-item="${id}"]`)); return of(a) === of(b); }, [q7, q8]);
await page.evaluate(id => { const b = $(`.bd-msblock[data-item="${id}"][data-first]`); b.scrollIntoView({ block: "center" }); }, q8);
const b8 = await page.evaluate(id => { const r = $(`.bd-msblock[data-item="${id}"][data-first]`).getBoundingClientRect(); return [r.x + 40, r.y + 8]; }, q8);
await page.mouse.move(b8[0], b8[1]);
await page.mouse.move(b8[0] + 2, b8[1] + 1);
await until(() => document.querySelector('.bd-qtools [data-act="bd-break"]'));
await page.click('.bd-qtools [data-act="bd-break"]');
await until(() => BD.msbreaks.size === 1);
const after8 = await page.evaluate(id => { const of = $$(".bd-mspage").findIndex(p => p.querySelector(`.bd-msblock[data-item="${id}"][data-first]`)), first = $$(".bd-mspage")[of].querySelector(".bd-msblock[data-item]").dataset.item; return { of, first }; }, q8);
check(after8.first === q8, "New page in the marking scheme starts the question's marking on a page of its own", JSON.stringify({ was8, onSame, after8 }));
await page.keyboard.press("Control+z");
await until(() => BD.msbreaks.size === 0);
await page.keyboard.press("Control+Shift+z");
await until(() => BD.msbreaks.size === 1);
await page.keyboard.press("Control+z");
await until(() => BD.msbreaks.size === 0);
check(true, "Ctrl+Z undoes it, Ctrl+Shift+Z does it again");
await page.evaluate(() => $('.bd-jump [data-v="1"]').click());   // (back to the paper)
await until(() => document.querySelector(".bd-block[data-first]"));
const undone = await page.evaluate(id => { BD.keep.set(id, ["a.i", "b"]); redraw(); return BD.keep.has(id); }, q7);
await page.evaluate(() => document.body.focus());
await page.keyboard.press("Control+z");
await until(id => !BD.keep.has(id), q7);
await page.evaluate(id => bdRemove(id), q7);
await until(id => !state.basket.includes(id), q7);
await page.keyboard.press("Control+z");
await until(id => state.basket.includes(id), q7);
check(undone, "Ctrl+Z brings back a part and a question taken out");
const placeholders = await page.evaluate(() => { const c = html(`<div>${cvCover({ cover: bdRecipes(false)[0].key }, true)}</div>`); return [$('[data-cv="mast"]', c)?.dataset.ph, $('[data-cv="title"]', c)?.dataset.ph]; });
check(placeholders[0] === "National\nQualifications\n2027" && placeholders[1] === "The paper's title", "the words beside the level have the papers' words as their placeholder", JSON.stringify(placeholders));

await finish();
