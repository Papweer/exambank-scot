// Courses of each exam shape, in Browse, Practice and the builder, as their papers print them: one written section,
// two papers with and without a calculator, a choice of sections, the mathematics family's papers and old Higher's
// multiple choice, sciences of two papers, data booklets and worksheets, History's and Geography's marking instructions,
// and the four families' booklets.
import { web, visit, go, until, idle, assert } from "./site.mjs";
import fs from "node:fs";

// each booklet built of the paper in hand: its key, name, kinds of pages, sections' heads and cover's words
const booklets = (page, answers = false) => page.evaluate(answers => {
  const books = bdBooklets(answers);
  BD.pagesNow = books;
  return books.map(b => ({ key: b.def.key, name: bdNameOf(b.def), kinds: b.pages.map(pg => pg.kind), heads: b.pages.flatMap(pg => (pg.blocks || []).filter(x => x.head === "section").map(x => x.el.textContent)),
                           cover: html(`<div>${cvCover(b.pages[0])}</div>`).textContent }));
}, answers);
// the course's builder with a paper of two written questions from each section, as an exam (its covers and pages)
async function exam(page, course) {
  await visit(page, `${course}/build`);
  await page.evaluate(async () => {
    const ids = courseSections().flatMap(([k]) => C.entries.filter(e => sectionOf(e) === k && e.type === "written").slice(0, 2)).map(e => e.id);
    await need(ids);
    state.basket = ids;
    Object.assign(BD.L, BD_EXAM);
  });
}
const fullExam = async page => { await page.evaluate(() => { PR.count = "custom"; PR.customBy = "marks"; go("practice"); }); await idle(page); };

web("one written section (AH Physics): no type to choose, none named on cards; Practice's full exam of it at its marks; papers print their total and no SECTION 1", { at: "ah-physics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  assert.ok(await page.evaluate(() => !$('.b-f[data-f="type"]') && C.entries.every(e => e.type === "written") && !$(".card .card-ref > span:not(.rec)")));
  await fullExam(page);
  await until(page, () => document.querySelector('[data-act="pr-fullexam"]'));
  assert.deepEqual(await page.evaluate(() => [$$(".pr-cfield").length, $('[data-act="pr-fullexam"]').textContent.trim()]), [1, await page.evaluate(() => `A full exam: ${C.profile.exam[courseSections()[0][0]].marks} marks`)]);
  await page.evaluate(() => { state.basket = C.entries.filter(e => e.in_spec !== "no").slice(0, 3).map(e => e.id); go("build"); });
  await until(page, () => document.querySelector(".bd-book .bd-section"));
  assert.ok(await page.$$eval(".bd-section", els => els.every(e => /Total marks/.test(e.textContent) && !/SECTION/.test(e.textContent))));
});

web("a topic off the current course lists what its count said, questions wholly off the course among them; a paper is practised with the parts it keeps (AH Physics)", { at: "ah-physics/browse" }, async page => {
  const off = await page.evaluate(() => {
    B.sel = {}; update();
    const c = counts(FILTER.topic), t = topicsOfUnit("OFF").find(x => c[x] > 0);
    selOf("topic").add(t); update();
    const list = results(), out = { n: list.length === c[t], whole: list.some(e => e.in_spec === "no"),
      shown: list.filter(e => e.in_spec !== "no").every(e => { const k = browseKeep(e); return !k || e.parts.filter(p => p.topic === t).every(p => k.includes(p.label)); }) };
    B.sel = {}; update();
    return out;
  });
  assert.deepEqual(off, { n: true, whole: true, shown: true });
  // (a part left out of a paper, off the course when added from Browse, is not practised)
  const made = await page.evaluate(() => {
    const e = C.entries.find(x => x.in_spec === "partial" && browseKeep(x)), b = document.createElement("button");
    state.basket = [e.id]; BD.keep.clear(); go("browse"); toggleBasket(e.id); toggleBasket(e.id);
    b.dataset.act = "pr-paper"; document.body.appendChild(b); b.click(); b.remove();
    return { kept: !!BD.keep.get(e.id)?.length, practised: prParts(e, null)?.slice().sort(), shown: browseKeep(e).slice().sort() };
  });
  assert.deepEqual(made.practised, made.shown);
  assert.ok(made.kept);
});

web("two papers, without and with a calculator (AH Mathematics): the calculator the question type, said on each card; a full exam of both; each paper a booklet, no answer space in it, its answer booklet behind the switch", { at: "ah-mathematics/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  assert.ok(await page.evaluate(() => FILTER.type?.name === "Calculator" && ["noncalc", "calc"].every(s => C.entries.some(e => e.section === s))));
  assert.ok(await page.$$eval(".card .card-ref", els => els.length > 0 && els.every(e => /(Non-c|C)alculator/.test(e.textContent))));
  await fullExam(page);
  await until(page, () => document.querySelector('[data-act="pr-fullexam"]'));
  assert.equal(await page.$eval('[data-act="pr-fullexam"]', el => el.textContent.trim()), await page.evaluate(() => `A full exam: ${courseSections().map(([k]) => C.profile.exam[k].marks).join(" + ")}`));
  await page.evaluate(() => { const on = C.entries.filter(e => e.in_spec !== "no");
    state.basket = ["noncalc", "calc"].flatMap(s => on.filter(e => e.section === s).slice(0, 2)).map(e => e.id); BD.L.booklets = true; BD.L.space = true; go("build"); });
  await until(page, () => document.querySelector(".bd-book .bd-page"));
  assert.ok(await page.$$eval(".bd-book", els => els.length === 2) && await page.$$eval(".bd-contents .fgroup-title", els => els.some(e => e.textContent.includes("Paper 1 · Non-calculator"))), "two booklets");
  assert.equal(await page.$$eval(".bd-book .bd-space", els => els.length), 0, "no answer space in the question papers");
  await page.click('.bd-jump [data-v="answers"]');
  await until(page, () => document.querySelector(".bd-abspace"));
  assert.ok(await page.$$eval(".bd-abnum", els => els.length > 0 && els.every(e => /^\d+\./.test(e.textContent))) && await page.$$eval(".bd-marker", els => els.length === 2), "the answer booklets: spaces under their numbers, the marker's grid");
});

web("a part's stated result holding a formula is drawn as a formula on the pages and in the builder, inside its frame, and kept and taken in from a file (AH Mathematics 2023 P2 Q7 (b) without (a))", { at: "ah-mathematics/browse" }, async page => {
  const id = "modern_2023_p2_q7";
  await page.evaluate(async id => { await need([id]); state.basket = [id]; BD.keep.set(id, ["b"]); go("build"); }, id);
  await until(page, () => document.querySelector(".bd-givenblock .maths svg"));
  const given = await page.evaluate(id => {
    const { el } = drawQuestion(C.q[id], { keep: ["b"] }), q = structuredClone(C.q[id]);
    document.body.append(el);
    const drawn = g => { const f = g?.querySelector(".maths"), r = g?.getBoundingClientRect(), b = f?.getBoundingClientRect();
                         return !!f?.querySelector("svg") && !g.querySelector(".missing") && b.top >= r.top - 0.5 && b.bottom <= r.bottom + 0.5; };
    const out = { page: drawn(el.querySelector(".q-given")), builder: drawn($(".bd-givenblock .bd-given")) };
    el.remove();
    delete q.ms;                                           // (its pictures are addresses here, a file's are data URLs)
    const tex = C.q[id].parts.find(p => p.label === "b").given.find(r => r.tex).tex;
    out.file = !!bkClean(q)?.parts.find(p => p.label === "b").given.some(r => r.tex === tex) && !bkClean({ ...q, parts: [{ label: "b", given: [{ tex: 5 }] }] }) && [...bkFormulaKeys(q)].some(k => k.endsWith(`|${tex}`));
    return out;
  }, id);
  assert.deepEqual(given, { page: true, builder: true, file: true });
});

web("a choice of sections (N5 Computing Science): Section the question type; Practice's full exam with either; one booklet whose cover gives the choice, its summary counting it once; short schemes share a page; a PDF for each document printed alone", { at: "n5-computing-science/browse" }, async page => {
  await until(page, () => document.querySelector(".card"));
  assert.ok(await page.evaluate(() => FILTER.type?.name === "Section" && courseSections().every(([k]) => C.entries.some(e => e.section === k))));
  assert.ok(await page.$$eval(".card .card-ref", els => els.length > 0 && els.every(e => /Software and systems|Database|Web/.test(e.textContent))), "each card names its section");
  await fullExam(page);
  await until(page, () => document.querySelector('[data-act="pr-fullexam"]'));
  const offers = await page.$$eval('[data-act="pr-fullexam"]', els => els.map(e => [e.dataset.pick, e.textContent]));
  assert.deepEqual(offers.map(([k]) => k), await page.evaluate(() => choiceSections()), "one for each choice");
  await page.click('[data-act="pr-fullexam"][data-pick="web"]');
  assert.deepEqual(await page.evaluate(() => [PR.custom.marks.core > 0, PR.custom.marks.web > 0, PR.custom.marks.database]), [true, true, 0], "with Web: no Database");
  await page.evaluate(() => { const on = C.entries.filter(e => e.in_spec !== "no" && e.source.paper === "modern_2024_paper");
    state.basket = courseSections().flatMap(([k]) => on.filter(e => e.section === k).slice(0, 2)).map(e => e.id); Object.assign(BD.L, BD_EXAM); go("build"); });
  await until(page, () => document.querySelector(".bd-book .bd-page") && !BD.later.length);
  const cover = await page.$eval(".bd-book .bd-page", el => el.textContent);
  assert.ok(await page.$$eval(".bd-book", els => els.length === 1) && /Attempt EITHER Section 2 OR Section 3/.test(cover) && /SECTION 3 — Web design and development/.test(cover), cover.slice(0, 300));
  const sum = await page.evaluate(() => { const ids = state.basket, m = k => bdMarksOf(ids.filter(id => C.byId[id].section === k));
    return { text: bdSummaryMarks(ids), once: m("core") + Math.max(m("database"), m("web")), all: bdMarksOf(ids) }; });
  assert.equal(sum.text, `${sum.once} marks (${sum.all} with both choices)`);
  // (a question whose whole scheme fits where the last ended goes there, its rows joining the table above under one header)
  const ms = await page.evaluate(() => bdSchemePages().slice(1).map(a4 => [a4.querySelectorAll(".bd-msblock[data-first]").length, $$(".bd-msblock[data-item]", a4).filter(w => w.querySelector('[data-piece="head"]')).length]));
  assert.ok(ms.some(([qs, heads]) => qs > 1 && heads < qs), JSON.stringify(ms));
  await page.evaluate(() => { BD.pdfFiles = "each"; bdPrintWindow(); });
  await until(page, () => document.querySelector(".bd-printwin"));
  await page.click('.bd-printwin [data-act="bd-printmenu"]');
  await until(page, () => document.querySelector('.pop [data-act="bd-printone"]'));
  assert.ok(await page.$$eval('.pop [data-act="bd-printone"]', (els, n) => els.length === n && els.every(b => /^Print the /.test(b.textContent.trim())), await page.evaluate(() => BD.printing.size)));
});

web("a course of named sections (Higher Computing Science): Custom starts with marks in each section", { at: "higher-computing-science/browse" }, async page => {
  await fullExam(page);
  await until(page, () => document.querySelector("[data-pr-custom]"));
  const custom = await page.evaluate(() => ({ fields: $$("[data-pr-custom]").map(i => +i.value), sections: courseSections().length, sum: $(".pr-sum").textContent }));
  assert.ok(custom.fields.length === custom.sections && custom.fields.every(v => v > 0) && !/^0 questions/.test(custom.sum), JSON.stringify(custom));
});

web("the mathematics family's exams as their papers print them: names, covers and calculators; National 5 answered in the paper; one paper of Mechanics; Statistics' tables; sections by number in one booklet; papers called papers", async page => {
  await exam(page, "ah-mathematics");
  let b = await booklets(page);
  assert.deepEqual(b.map(x => x.name), ["Paper 1 (Non-calculator)", "Paper 2"]);
  assert.ok(/You must NOT use a calculator/.test(b[0].cover) && /scale drawings/.test(b[0].cover), b[0].cover.slice(0, 300));
  await exam(page, "n5-mathematics");
  b = await booklets(page);
  assert.deepEqual(b.map(x => x.key), ["paper1", "paper2"]);
  assert.ok(b.every(x => x.kinds.includes("extra")) && /in this booklet/.test(b[0].cover) && !/answer booklet|scale drawings/.test(b[0].cover) && !(await page.evaluate(() => bdFormat().answerBooks)), "answered in the paper");
  await exam(page, "ah-mathematics-of-mechanics");
  b = await booklets(page);
  assert.ok(b.length === 1 && b[0].name === "Question paper" && /^Total marks/.test(b[0].heads[0]) && /You may use a calculator/.test(b[0].cover) && /significant figures/.test(b[0].cover) && !/must NOT/.test(b[0].cover), JSON.stringify(b[0]).slice(0, 400));
  await exam(page, "ah-statistics");
  b = await booklets(page);
  const answers = await booklets(page, true);
  assert.deepEqual(b.map(x => x.name), ["Paper 1", "Paper 2"]);
  assert.ok([...b, ...answers].every(x => !/NOT use a calculator/.test(x.cover)) && b.every(x => /You may use a calculator/.test(x.cover) && /Reference may be made to the Statistical Formulae and Tables/.test(x.cover)), "never told not to use a calculator, its tables named");
  assert.equal(answers[0].name, "Paper 1\nAnswer booklet");
  await page.evaluate(() => { BD.L.booklets = false; });
  const heads = (await booklets(page))[0].heads;
  assert.ok(heads.length === 2 && heads.every((h, k) => h.startsWith(`SECTION ${k + 1} — `) && !/PAPER/.test(h)), JSON.stringify(heads));
  await page.evaluate(() => { BD.L.booklets = true; });
  assert.deepEqual(await page.evaluate(() => { startRun(state.basket.map(id => C.byId[id]), { mode: "paper", timer: "off", name: "Look" }); return [sectionHead(), runSections().map(g => g.title)]; }),
                   ["Paper", ["Paper 1", "Paper 2"]]);
});

web("old Higher Mathematics' multiple choice: answered as any other question (no grid, none offered), in its scheme's table at its marks, marked so in Practice as a paper and one at a time", async page => {
  await exam(page, "higher-mathematics");
  const old = await page.evaluate(async () => {
    const mc = C.entries.filter(e => e.type === "mcq").slice(0, 3), written = C.entries.filter(e => e.source.paper === mc[0].source.paper && e.type === "written").slice(0, 1);
    const ids = [...mc, ...written, ...C.entries.filter(e => e.section === "calc").slice(0, 1)].map(e => e.id);
    await need(ids);
    state.basket = ids;
    return { mc: mc.map(e => e.id), written: written.map(e => e.id), marks: mc.map(e => e.marks), n: ids.length };
  });
  const cover = (await booklets(page))[0].cover, gridded = await booklets(page, true);
  assert.ok(gridded.every(b => !b.kinds.includes("grid") && !b.kinds.includes("mcqhow")) && !/answer grid/i.test(cover), "no answer grid or its instructions");
  assert.ok(await page.evaluate(n => !paperItems().mcq.length && paperItems().written.length === n && !$('[data-bd-set="grid"]'), old.n), "none offered");
  const table = await page.evaluate(() => { const pages = bdSchemePages(); return { marks: [...new Set(pages.flatMap(pg => $$(".bd-mstable td:last-child", pg).map(td => td.textContent)))], schemes: new Set(pages.flatMap(pg => $$(".bd-msblock[data-item]", pg).map(x => x.dataset.item))).size }; });
  assert.deepEqual(table, { marks: [...new Set(old.marks.map(String))], schemes: 2 });
  const marked = await page.evaluate(({ mc, written }) => {
    startRun([...mc.slice(0, 2), written[0]].map(id => C.byId[id]), { mode: "paper", timer: "off", name: "Look" });
    const R = PR.run, [right, wrong] = R.items;
    R.chosen[right.id] = C.byId[right.id].answer; R.chosen[wrong.id] = optionKeys().find(k => k !== C.byId[wrong.id].answer);
    return [prScore(right), prScore(wrong), prOf(right), runSections().length];
  }, old);
  assert.deepEqual(marked, [old.marks[0], 0, old.marks[0], 1]);
  await page.evaluate(() => { PR.run.finished = true; go("practice", "mark"); });
  await until(page, () => document.querySelector(".pr-mi-mc"));
  assert.ok(await page.evaluate(m => $$(".pr-mi-mc td:nth-child(3)").every(td => td.textContent === String(m)) && $$(".pr-mi-q").length === 1, old.marks[0]), "marking: its table, then the written scheme");
  await page.evaluate(({ mc }) => startRun([C.byId[mc[2]]], { mode: "one", timer: "off", name: "One" }), old);
  await until(page, () => document.querySelector('.pr-one [data-act="pr-choose"]'));
  await page.click(`.pr-one [data-act="pr-choose"][data-v="${await page.evaluate(({ mc }) => C.byId[mc[2]].answer, old)}"]`);
  assert.deepEqual(await page.evaluate(({ mc }) => [recOf(mc[2])?.got, recOf(mc[2])?.of], old), [old.marks[2], old.marks[2]]);
});

web("a part marked over its unmarked sub-parts, kept alone, keeps them and its scheme, in the builder too (AH Statistics)", { at: "ah-statistics/browse" }, async page => {
  const alone = await page.evaluate(async () => {
    await need(["modern_2017_p1_q7"]);
    const q = C.q.modern_2017_p1_q7, e = C.byId[q.id], keep = keptParts(e, ["b"]), d = drawQuestion(q, { keep, cut: partsCut(e) }), s = drawScheme(q, keep);
    BD.keep.set("modern_2019_p1_q11", ["b"]);
    const built = ["b", "b.i", "b.ii"].every(l => bdKeeps("modern_2019_p1_q11", l)) && !bdKeeps("modern_2019_p1_q11", "a");
    BD.keep.delete("modern_2019_p1_q11");
    return { keep: keep.sort().join(), cut: $$(".q-cut", d.el).map(c => c.textContent).join(), rows: s ? s.el.querySelectorAll("[data-piece]").length : 0, built };
  });
  assert.ok(alone.keep === "b,b.i,b.ii" && /^Part \(a\) hidden/.test(alone.cut) && !/\(b\)/.test(alone.cut) && alone.rows > 0 && alone.built, JSON.stringify(alone));
});

web("Higher Applications' sheets go by the names its questions call them, printed as a booklet of their own", async page => {
  await exam(page, "higher-applications-of-mathematics");
  const got = await page.evaluate(async () => {
    const on = C.byId.modern_2026_p1_q11, bad = C.entries.filter(e => suppsOf(e.id).some(s => /\s{2}|\t|^\d/.test(suppShort(s)))).map(e => e.id);
    await need([on.id]);
    state.basket = [on.id];
    return { name: suppsOf(on.id).map(s => suppShort(s)).join(), bad, books: bdBooklets(false).map(b => b.def.key) };
  });
  assert.deepEqual(got, { name: "Honeybees", bad: [], books: ["paper", "supps"] });
});

web("a science of two papers: a question and answer booklet for each with its own total, both in one booklet its sections by number (Higher Environmental Science's exam, on Higher Chemistry's questions)", async page => {
  await exam(page, "higher-chemistry");
  const marks = await page.evaluate(async () => {
    const { booklet, ...was } = C.profile;
    C.profile = profileOf({ ...was, family: "sciences", exam: { paper1: { name: "Paper 1: case study", short: "Case study", marks: 20, minutes: 45 }, paper2: { name: "Paper 2", short: "Paper 2", marks: 80, minutes: 120 } } });
    const written = C.entries.filter(e => e.type === "written").slice(0, 4);
    written.forEach((e, i) => { e.section = i < 2 ? "paper1" : "paper2"; });
    state.basket = written.map(e => e.id);
    await need(state.basket);
    return [bdMarksOf(state.basket.slice(0, 2)), bdMarksOf(state.basket.slice(2))];
  });
  const b = await booklets(page);
  assert.deepEqual(b.map(x => x.name), ["Paper 1", "Paper 2"]);
  assert.ok(b.every((x, k) => x.kinds.includes("extra") && x.heads.length === 1 && x.cover.includes(`Total marks — ${marks[k]}`) && /spaces provided in this booklet/.test(x.cover)) && await page.evaluate(() => sectionHead() === "Paper"),
            JSON.stringify(b.map(x => [x.heads, x.cover.slice(0, 160)])));
  await page.evaluate(() => { BD.L.booklets = false; });
  const one = (await booklets(page))[0];
  assert.ok(one.name === "Question and answer booklet" && one.heads.length === 2 && one.heads.every((h, k) => h.startsWith(`SECTION ${k + 1} — `) && !/PAPER/.test(h)), JSON.stringify(one.heads));
});

web("a technology's data booklet is named on the cover, never in the paper or Layout, a document of its own to print (Engineering Science's, on Design and Manufacture's)", async page => {
  await exam(page, "n5-design-and-manufacture");
  await page.evaluate(() => { C.sheets = [{ id: "data", title: "Data Booklet", separate: true, pages: [{ src: "/x.png" }] }]; });
  const b = await booklets(page);
  assert.ok(/Reference may be made to the Data Booklet/.test(b[0].cover) && !b[0].kinds.includes("sheet"), "named on the cover");
  assert.deepEqual(await page.evaluate(() => { BD.L.sheets.data = true; const inPaper = bdBooklets(false)[0].pages.some(p => p.kind === "sheet"), d = bdDocs().find(x => x.apart);
    const pg = d && bdDocPages(d)[0], offered = bdLayout().includes("data-bd-sheet"); delete BD.L.sheets.data;
    return { inPaper, offered, name: d?.name, n: d && bdDocCount(d), kind: pg?.dataset.kind }; }), { inPaper: false, offered: false, name: "Data Booklet", n: 1, kind: "sheet" });
});

web("a worksheet prints in the answer booklet in place of its part's space, under the paper's number, named on the cover; its part left out takes it; with no answer booklet a supplementary sheet; two sharing a page print once", async page => {
  // (AH Engineering Science's worksheets, on Higher Design and Manufacture's questions until it is exported)
  await exam(page, "higher-design-and-manufacture");
  const ws = await page.evaluate(async () => {
    const e = C.entries.find(x => x.type === "written" && leafParts(x).length > 1), parts = leafParts(e).map(p => p.label);
    await need([e.id]);
    e.supp = ["1"];
    C.supps[e.source.paper] = [{ n: "1", title: `Worksheet for question ${e.source.q} (${parts[0][0]})`, for: [{ q: e.source.q, parts: [parts[0].split(".")[0]] }], spread: false, pages: [{ src: "/x.svg", w: 595, h: 842, turn: 0, head: [0.1, 0.05, 0.6, 0.08] }] }];
    state.basket = [e.id];
    return { first: parts[0].split(".")[0], heads: bdBooklets(true).flatMap(b => b.pages.filter(pg => pg.kind === "supp").map(pg => pg.label)), spaces: bdBooklets(true).flatMap(b => b.pages.flatMap(pg => (pg.blocks || []).map(x => x.part))) };
  });
  let b = await booklets(page);
  assert.deepEqual(ws.heads, [`Worksheet for question 1 (${ws.first})`]);
  assert.ok(!ws.spaces.some(p => p === ws.first || p.startsWith(`${ws.first}.`)) && ws.spaces.length > 0, "no space for its part");
  assert.ok(/For question 1 \(.\), write your answers clearly in the worksheets/.test(b[0].cover) && b.length === 1, b[0].cover.slice(0, 300));
  assert.equal(await page.evaluate(first => { const id = state.basket[0]; BD.keep.set(id, leafParts(C.byId[id]).map(p => p.label).filter(l => l.split(".")[0] !== first)); const n = bdBooklets(true).flatMap(b => b.pages.filter(pg => pg.kind === "supp")).length; BD.keep.delete(id); return n; }, ws.first), 0, "its part left out takes it");
  await page.evaluate(() => { BD.L.space = false; });
  b = await booklets(page);
  assert.deepEqual(b.map(x => x.key), ["paper", "supps"]);
  await page.evaluate(() => { BD.L.space = true; });
  const shared = await page.evaluate(async () => {        // (two worksheets on one page, as AH Engineering Science 2021's 7 (a) and (b))
    const e = C.entries.find(x => x.type === "written" && new Set(leafParts(x).map(p => p.label.split(".")[0])).size > 1);
    const [a, b] = [...new Set(leafParts(e).map(p => p.label.split(".")[0]))];
    await need([e.id]);
    const sheet = (n, l, y) => ({ n, title: `Worksheet for question ${e.source.q} (${l})`, for: [{ q: e.source.q, parts: [l] }], spread: false, pages: [{ src: "/x.svg", page: 1, turn: 0, head: [0.1, y, 0.6, y + 0.03] }] });
    e.supp = ["1", "2"];
    C.supps[e.source.paper] = [sheet("1", a, 0.1), sheet("2", b, 0.5)];
    state.basket = [e.id];
    const pages = () => bdBooklets(true).flatMap(x => x.pages.filter(pg => pg.kind === "supp")).map(pg => [pg.label, pg.more.map(m => m.label)]);
    const both = pages();
    BD.keep.set(e.id, leafParts(e).map(p => p.label).filter(l => l.split(".")[0] !== b));
    const one = pages();
    BD.keep.delete(e.id);
    return { both, one, b };
  });
  assert.deepEqual([shared.both.length, shared.both[0][1], shared.one.length, shared.one[0][1]], [1, [`Worksheet for question 1 (${shared.b})`], 1, ["\u00a0"]], "printed once, both numbered; a blank over the one not in the paper");
  assert.ok(await page.evaluate(() => { browseFilters(); const asked = new Set(C.entries.flatMap(e => e.commands || [])), offered = FILTERS.find(f => f.id === "cmd").opts.map(o => o[0]); return offered.length > 0 && offered.every(k => asked.has(k)) && !offered.includes("complete"); }),
            "the command words offered are those the course's questions ask with");
});

web("History's marking instructions as its papers print them: the principles of its types once, first; its section and parts headed; Higher's on pages turned", async page => {
  for (const c of ["n5-history", "higher-history"]) {
    await visit(page, `${c}/build`);
    const mi = await page.evaluate(async () => {
      const byU = {};
      for (const e of C.entries.filter(e => /^modern_2024_p1/.test(e.id))) byU[e.unit] ||= e.id;
      const ids = Object.values(byU).slice(0, 2);
      await need(ids);
      state.basket = ids; BD.keep.clear();
      const pages = bdSchemePages(), heads = pages.flatMap(p => $$(".bd-mshead", p).map(h => h.textContent)), qs = pages.findIndex(p => /Marking instructions for each question/.test(p.textContent));
      return { heads, rulesFirst: /General marking principles/.test(pages[1]?.textContent || "") && qs > 1, rulesInRows: pages.slice(qs).some(p => p.querySelector('.bd-msblock[data-item] [data-piece^="principle:"]')),
               turned: pages.slice(qs).map(p => p.classList.contains("bd-land")), over: pages.some(p => p.dataset.over != null) };
    });
    const parts = mi.heads.filter(h => /^PART [AB] — /.test(h)).length, section = mi.heads.some(h => /^Section 1 — Scottish Contexts$/.test(h));
    assert.ok(mi.rulesFirst && !mi.rulesInRows && parts === 2 && !mi.over, `${c}: ${JSON.stringify(mi).slice(0, 400)}`);
    assert.ok(c === "n5-history" ? section && !mi.turned.some(Boolean) : mi.turned.every(Boolean), `${c}: ${c === "n5-history" ? "upright, its section named" : "on pages turned"}`);
  }
});

web("Geography's marking instructions: National 5's one table under no section's heading, Higher's sections named, both on pages turned; Higher's builder a question paper and an answer booklet; routine unlabelled, its difficulty filter kept", async page => {
  for (const c of ["n5-geography", "higher-geography"]) {
    await visit(page, `${c}/build`);
    const mi = await page.evaluate(async () => {
      const bySec = {};
      for (const e of C.entries.filter(e => /^modern_2024/.test(e.id))) bySec[sectionOf(e)] ||= e.id;
      const ids = Object.values(bySec);
      await need(ids);
      state.basket = ids; BD.keep.clear();
      const pages = bdSchemePages(), qs = pages.findIndex(p => /Marking instructions for each question/.test(p.textContent));
      return { n: ids.length, sections: pages.flatMap(p => $$(".bd-mshead", p).map(h => h.textContent)).filter(h => /^Section \d/.test(h)), rulesFirst: qs > 1,
               turned: pages.slice(qs).every(p => p.classList.contains("bd-land")), over: pages.some(p => p.dataset.over != null) };
    });
    assert.ok(mi.rulesFirst && mi.turned && !mi.over, `${c}: ${JSON.stringify(mi)}`);
    if (c === "n5-geography") assert.deepEqual(mi.sections, []);
    else assert.ok(mi.sections[0] === "Section 1 — Physical Environments" && mi.sections.length === mi.n, JSON.stringify(mi.sections));
  }
  const books = await page.evaluate(async () => {
    const map = C.entries.find(e => suppsOf(e.id).some(s => s.map)).id, alone = C.entries.find(e => !e.parts.length && e.type === "written").id;
    await need([map, alone]); state.basket = [map, alone]; BD.keep.clear();
    return { books: bdDocs().filter(d => d.book).map(d => [d.book.def.key, d.book.pages.some(pg => pg.kind === "questions")]),
             space: bdDocs().find(d => d.book?.def.key === "answers")?.book.pages.some(pg => (pg.blocks || []).some(b => b.item === alone && b.part === "q" && b.h > 0)) };
  });
  assert.deepEqual(books, { books: [["paper", true], ["answers", true]], space: true }, "a question without parts given its space");
  assert.ok(await page.evaluate(() => FILTERS.some(f => f.id === "hard") && !FILTERS.some(f => f.id === "demand") && !/Routine/.test(bdBalance())));
});

web("a built paper's map is a PDF of its own at its printed size (Higher Geography)", { at: "higher-geography/browse" }, async page => {
  await page.evaluate(async () => { const id = C.entries.find(e => suppsOf(e.id).some(s => s.map)).id; await need([id]); state.basket = [id]; go("build"); });
  await until(page, () => document.querySelector(".bd-page[data-kind='questions']"));
  await page.click('[data-act="bd-printwin"]');
  const [map] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.click('[data-act="bd-mappdf"][data-v="0"]')]);
  const mupdf = await import("mupdf"), doc = mupdf.Document.openDocument(fs.readFileSync(await map.path()), "application/pdf");
  const [, , w, h] = doc.loadPage(0).getBounds(), size = await page.evaluate(() => bdMaps()[0].s.pages[0].size);
  assert.ok(doc.countPages() === 1 && Math.abs(w - size[0]) < 1 && Math.abs(h - size[1]) < 1, JSON.stringify([w, h, size]));
});

web("History has no routine or difficulty filter, nor a routine group in a paper's breakdown; a source a part names prints above that part, and goes with it", { at: "n5-history/build" }, async page => {
  assert.ok(await page.evaluate(() => !FILTERS.some(f => f.id === "hard" || f.id === "demand") && !/Routine/.test(bdBalance())));
  const own = await page.evaluate(async () => {           // (N5 2022-23's alternatives' "Source E" with (b))
    for (const e of C.entries.filter(e => e.alternatives && e.sources?.length > 1)) {
      await need([e.id]);
      const owned = Object.entries(C.q[e.id].pieces).filter(([k, p]) => k.startsWith("source:") && p.part);
      if (owned.length) return { id: e.id, owned: owned.map(([k, p]) => [k, p.part]) };
    }
  });
  assert.ok(own, "an either/or question whose sources name their parts");
  const blocks = () => page.evaluate(id => [...new Set(bdDocs()[0].book.pages.flatMap(pg => pg.blocks || []).filter(b => b.item === id).map(b => b.part))], own.id);
  await page.evaluate(id => { state.basket = [id]; BD.keep.delete(id); render(); }, own.id);
  const whole = await blocks(), [src, part] = own.owned.at(-1), other = own.owned.find(([, p]) => p !== part)[1];
  await page.evaluate(([id, keep]) => { BD.keep.set(id, [keep]); render(); }, [own.id, other]);
  const kept = await blocks();
  assert.ok(whole.indexOf(src) > 0 && whole.indexOf(src) === whole.indexOf(part) - 1 && !kept.includes(src) && !kept.includes(part), JSON.stringify({ whole, kept, src, part }));
  await page.evaluate(async () => { const e = C.entries.find(e => e.sources?.length > 1 && !e.alternatives); await need([e.id]); state.basket = [e.id]; BD.keep.clear(); render(); });
  const order = await page.evaluate(() => bdDocs()[0].book.pages.flatMap(pg => pg.blocks || []).filter(b => b.item === state.basket[0]).map(b => b.part.split(":")[0]));
  assert.ok(order[0] === "source" && order.indexOf("stem") > order.lastIndexOf("source"), `a question's sources above it: ${order}`);
});

web("the four families' booklets: one where it is answered in the paper, a paper and an answer booklet where apart; their kinds and commands the classification's and the vocabulary's, in order", async page => {
  await exam(page, "n5-history");
  for (const f of ["business", "social", "food_textiles", "expressive"]) {
    const of = async answers => { await page.evaluate(([f, a]) => { const { booklet, commands, kinds, ...own } = C.profile; C.profile = profileOf({ ...own, family: f, answers: a }); }, [f, answers]); return booklets(page); };
    const paper = await of(undefined), apart = await of("booklet"), books = await booklets(page, true);
    assert.deepEqual([paper.map(b => b.name), apart.map(b => b.name), books.map(b => b.name)], [["Question and answer booklet"], ["Question paper"], ["Answer booklet"]], f);
    assert.ok(/in this booklet/.test(paper[0].cover) && /answer booklet provided/.test(apart[0].cover), f);
  }
  const words = await page.evaluate(() => Object.fromEntries(["business", "social", "food_textiles", "expressive"].map(f => [f, Object.keys(FAMILIES[f].kinds).concat(FAMILIES[f].commands.map(c => c[0]))])));
  const vocab = JSON.parse(fs.readFileSync("shared/vocabulary.json", "utf8")).commands.families;
  const kinds = f => [...fs.readFileSync(`shared/classification/kinds/${f}.md`, "utf8").matchAll(/^- `(\w+)`/gm)].map(m => m[1]);
  assert.deepEqual(words, Object.fromEntries(Object.keys(words).map(f => [f, [...kinds(f), ...vocab[f].verbs.map(v => v[0])]])));
});

web("sections that go by number are not named twice (Higher Fashion and Textile Technology); Browse offers the kinds a course's questions are, not all its family's", async page => {
  await visit(page, "higher-fashion-and-textile-technology/build");
  await page.evaluate(async () => { state.basket = C.entries.filter(e => e.id.startsWith("modern_2023_p")).map(e => e.id); await need(state.basket); Object.assign(BD.L, BD_EXAM); redraw(); });
  await until(page, () => document.querySelector('.bd-page[data-kind="cover"]') && document.querySelector(".bd-section"));
  const got = await page.evaluate(() => ({ cover: $('.bd-page[data-kind="cover"]').innerText.replace(/\s+/g, " "), heads: $$(".bd-section b:first-child").map(b => b.textContent), groups: $$(".bd-cgroup .fgroup-title").map(h => h.firstChild.textContent),
    marks: courseSections().map(([k]) => C.profile.exam[k].marks) }));
  const [m1, m2] = got.marks;
  assert.ok(new RegExp(`Total marks — ${m1 + m2} SECTION 1 — ${m1} marks .* SECTION 2 — ${m2} marks`).test(got.cover) && got.heads[0] === `SECTION 1 — ${m1} marks`, JSON.stringify(got).slice(0, 400));
  assert.deepEqual(got.groups, ["Section 1", "Section 2"]);
  const offered = await page.evaluate(async () => { await loadCourse("higher-physical-education"); go("browse"); return { opts: FILTER.kind.opts.map(([k]) => k), asked: [...new Set(C.entries.flatMap(e => [e.kind, ...e.parts.map(p => p.kind)]).filter(Boolean))] }; });
  assert.deepEqual(offered.opts.filter(k => !offered.asked.includes(k)), [], "kinds offered no question is");
});
