// The builder's pages as the papers print them: a whole exam with nothing cut or past a foot, questions broken between parts, the answer grid and its table, marking
// rows over pages, a printed page taller than the builder's, graph paper and additional diagrams, a booklet's last page
// of credits, answer spaces and ruled lines, turn-over and end marks, the marks column, parts taken out, the marking
// scheme's tools, and what prints of a masked drawing.
import { web as webOf, go, until, frames, loadCourse, assert } from "./old-site.mjs";

// each test with the builder's scripts in as it opens a page: they are called before the builder is opened, which loads them
const web = (name, options, fn) => typeof options === "function" ? webOf(name, { parts: ["builder"] }, options) : webOf(name, { parts: ["builder"], ...options }, fn);

// the course's builder with these questions (exam: as the exam is, its covers and pages)
async function build(page, course, ids, { exam = false } = {}) {
  if (course) await loadCourse(page, course);
  await page.evaluate(async ([ids, exam]) => { await need(ids); state.basket = ids; for (const m of [BD.keep, BD.space, BD.breaks, BD.pbreaks]) m.clear(); if (exam) Object.assign(BD.L, BD_EXAM); go("build"); }, [ids, exam]);
  await until(page, () => document.querySelector(".bd-book .bd-page") && !BD.later.length, null, "the paper drawn");
}

web("a whole exam built (Higher Physics' newest, with its sheets, answer grid and marking scheme): no answer space cut below its size, no grid row or block past a page's foot", { at: "higher-physics/browse" }, async page => {
  const bad = await page.evaluate(async () => {
    const by = {};
    for (const e of C.entries) if (!e.local) (by[`${seriesOf(e).folder}_${year(e)}`] ||= []).push(e);
    const exam = Object.keys(by).sort((a, b) => +b.slice(-4) - +a.slice(-4))[0];
    const ids = by[exam].sort((a, b) => (a.source.section || "").localeCompare(b.source.section || "") || a.source.q - b.source.q).map(e => e.id);
    Object.assign(state, { basket: ids });
    for (const m of [BD.keep, BD.space, BD.breaks, BD.pbreaks]) m.clear();
    Object.assign(BD.L, { space: true, booklets: true, sheets: Object.fromEntries(C.sheets.map(s => [s.id, !s.separate])) }, BD_EXAM);
    await need(ids);
    const out = [], short = id => id.replace(/^.*_(p\d_q\d+)$/, "$1");
    for (const answers of [false, ...bdAnswerBooks() ? [true] : []]) for (const b of bdBooklets(answers)) b.pages.forEach((pg, k) => {
      const at = `${exam}, ${answers ? "answer booklet " : ""}${b.n}, page ${k + 1}`;
      if (pg.kind === "grid" && 132.5 + pg.ids.length * 24.1 > 790) out.push(`${at}: the grid's rows run past the page`);
      if (pg.kind !== "questions") return;
      for (const bl of pg.blocks) {
        if (!bl.el && !bl.draw && bl.item && !pg.spaces && b.def.answers && bl.h < Math.min(bdSpaceOf(bl.item, bl.part), bdMaxSpace()) - 0.5) out.push(`${at}: ${short(bl.item)} (${bl.part})'s space cut`);
        const end = bl.y + bl.h - (bl.gap || 0);
        if (end > pg.g.bottom + 0.5 && bl.head !== "end") out.push(`${at}: ${bl.item ? `${short(bl.item)} (${bl.part})` : bl.head} runs ${Math.round(end - pg.g.bottom)} pt past the foot`);
      }
    });
    bdSchemePages().forEach((a4, k) => {
      const foot = +a4.dataset.bottom;
      for (const w of a4.querySelectorAll(".bd-msblock")) {
        const el = w.firstChild, end = parseFloat(w.style.top) + (parseFloat(el.style.height) || 0) * (el._z || 1);
        if (end > foot + 0.5) out.push(`${exam}, marking scheme, page ${k + 1}: ${w.dataset.item ? short(w.dataset.item) : "a table"} runs ${Math.round(end - foot)} pt past the foot`);
      }
    });
    return { exam, n: ids.length, pages: bdBooklets(false).reduce((n, b) => n + b.pages.length, 0), out };
  });
  assert.ok(bad.n > 10 && bad.pages > 10, `a whole exam: ${JSON.stringify(bad)}`);
  assert.deepEqual(bad.out, []);
});

web("N5 Physics: a question taller than a page breaks between its parts, each space whole; multiple choice fills grid pages and its answer table; the grid and its instructions each can go", { at: "n5-physics/browse" }, async page => {
  await build(page, null, ["modern_2023_p2_q7"], { exam: true });
  const tall = await page.evaluate(() => {
    const pages = bdBooklets().flatMap(b => b.pages).filter(p => p.kind === "questions"), space = pages.flatMap(p => p.blocks).find(b => !b.el && !b.draw && b.part === "a.i");
    return { over: pages.filter(p => p.over).length, whole: Math.abs(space?.h - bdSpaceOf("modern_2023_p2_q7", "a.i")) < 0.5 };
  });
  assert.deepEqual(tall, { over: 0, whole: true });
  const mc = await page.evaluate(async () => {
    const ids = C.entries.filter(e => e.type === "mcq" && e.in_spec !== "no").slice(0, 40).map(e => e.id);
    await need(ids);
    state.basket = ids;
    const grids = bdBooklets().flatMap(b => b.pages).filter(p => p.kind === "grid").map(p => p.ids.length);
    const tables = bdSchemePages().flatMap(a4 => $$(".bd-msblock", a4).filter(w => w.querySelector(".bd-mstable")).map(w => ({ end: parseFloat(w.style.top) + w.querySelectorAll("tr").length * BD_MCR, rows: w.querySelectorAll("tbody tr").length })));
    return { grids, sum: grids.reduce((a, b) => a + b, 0), tables: tables.length, rows: tables.reduce((a, t) => a + t.rows, 0), over: tables.filter(t => t.end > BD_MSBOTTOM).length };
  });
  assert.ok(mc.grids.length > 1 && mc.grids.slice(0, -1).every(n => n === mc.grids[0]) && mc.grids.at(-1) <= mc.grids[0], `grid pages full but the last: ${mc.grids}`);
  assert.deepEqual([mc.sum, mc.over], [40, 0]);
  assert.ok(mc.tables > 1, "the answer table over more than one page");
  const grid = await page.evaluate(() => {
    const kinds = () => bdBooklets().flatMap(b => b.pages.map(p => p.kind)), n = k => kinds().filter(x => x === k).length;
    BD.L.gridHow = false; const noHow = [n("grid") > 0, n("mcqhow")];
    BD.L.grid = false; const noGrid = [n("grid"), n("mcqhow"), bdBooklets().some(b => /Answer grid/.test(bdNameOf(b.def)))];
    BD.L.grid = BD.L.gridHow = true;
    return { noHow, noGrid };
  });
  assert.deepEqual(grid, { noHow: [true, 0], noGrid: [0, 0, false] });
});

web("a marking row printed over two pages is cut where its page broke, no page of headings only; a printed page taller than the builder's opens its page as far as it needs, then is drawn smaller; a section's heading never alone on its page", { at: "n5-physics/browse" }, async page => {
  await build(page, null, ["modern_2022_p2_q9"], { exam: true });
  const ms = await page.evaluate(() => bdSchemePages().slice(1).map(a4 => [a4.querySelectorAll(".bd-msblock[data-item]").length > 0, "over" in a4.dataset]));
  assert.ok(ms.length >= 2 && ms.every(([some, over]) => some && !over), JSON.stringify(ms));
  // (2023 P2 Q7's stem made taller than the page: its page opened only as far as it needs, its foot first, at most to the
  //  room the papers printed in, without crop marks, its margin moved up; still too tall, drawn smaller)
  //  (after another question, as a section's first it opens under its heading)
  const before = await page.evaluate(() => C.entries.find(e => e.type === "written" && e.id !== "modern_2023_p2_q7" && e.marks <= 3).id);
  await page.evaluate(ids => need(ids), ["modern_2023_p2_q7", before]);
  const opened = await page.evaluate(before => {
    const id = "modern_2023_p2_q7", was = C.q[id], G = bdFormat().page.answers;
    const at = (h, first = false) => {
      C.q[id] = structuredClone(was);
      C.q[id].pieces.stem.h = h;
      state.basket = first ? [id] : [before, id]; BD.keep.clear();
      const its = x => x.item === id && x.part === "stem", books = bdBooklets(), book = books.find(b => b.pages.some(p => p.blocks?.some(its)));
      const pg = book.pages.find(p => p.blocks?.some(its)), bl = pg.blocks.find(its), a4 = bdPage(pg, 0, false, book);
      return { top: pg.g.top, bottom: pg.g.bottom, over: !!pg.over, scale: bl.scale || 1, crops: a4.querySelectorAll(".bd-crop").length, lift: parseFloat(a4.style.getPropertyValue("--lift")) || 0,
               headed: pg.blocks.some(x => x.head === "section") };
    };
    try { return { G, foot: BD_TALL.foot, fits: at(G.bottom - G.top - 30), little: at(G.bottom - G.top + 20), much: at(G.bottom - G.top + 200),
                   under: [-30, 20, 60, 200].map(d => at(G.bottom - G.top + d, true)) }; } finally { C.q[id] = was; }
  }, before);
  const { G, foot, fits, little, much, under } = opened;
  assert.deepEqual(fits, { top: G.top, bottom: G.bottom, over: false, scale: 1, crops: 4, lift: 0, headed: false }, "a page that fits");
  assert.ok(little.top === G.top && Math.abs(little.bottom - G.bottom - 20) < 1.5 && little.scale === 1 && !little.over && little.crops === 0, `opened at its foot: ${JSON.stringify(little)}`);
  assert.ok(much.top < G.top && much.bottom === foot && much.lift > 0 && much.scale < 1 && !much.over, `opened to the room, then smaller: ${JSON.stringify(much)}`);
  // (the same, first in its section: under its heading, the page opened as far as that needs; too tall for that, but not
  //  for a page of its own, drawn smaller under it all the same)
  const [a, b, d, c] = under;
  assert.ok(under.every(u => u.headed && !u.over), `under its heading: ${JSON.stringify(under)}`);
  assert.ok(a.top === G.top && a.bottom > G.bottom && a.scale === 1 && b.top < G.top && b.scale === 1 && d.bottom === foot && d.scale < 1 && c.bottom === foot && c.scale < much.scale, JSON.stringify(under));
});

web("graph paper: additional paper at the booklet's back with the question printing its page, a question's own straight after it; additional pages off, the line goes and what was under it closes up", { at: "n5-physics/browse" }, async page => {
  const text = () => page.evaluate(() => { bdDrawAll(); return $$(".bd-block").map(b => b.textContent).join(" "); });
  await build(page, null, ["modern_2023_p2_q7"]);
  const graph = await page.evaluate(() => { const b = bdBooklets(false).at(-1), k = b.pages.findIndex(p => p.kind === "graph");
    return { k: k + 1, at: [...BD.backAt.values()], flag: !!$(".bd-crow .bd-crefs"), head: $('.bd-page[data-kind="graph"] .bd-backhead')?.textContent, svg: !!$('.bd-page[data-kind="graph"] .bd-graph') }; });
  const said = (await text()).match(/graph paper, if required, can be found on page (\d+)/)?.[1];
  assert.ok(graph.k > 0 && graph.at.includes(graph.k) && !graph.flag && graph.svg && /^ADDITIONAL GRAPH PAPER FOR QUESTION 1 \(a\)\(i\)$/.test(graph.head) && said === String(graph.k).padStart(2, "0"), JSON.stringify({ graph, said }));
  const h = () => page.evaluate(() => bdBooklets(false).flatMap(b => b.pages).flatMap(p => p.blocks || []).filter(x => x.part === "a.i").map(x => x.h)[0]);
  const was = await h();
  await page.evaluate(() => { BD.L.back = false; redraw(); });
  assert.ok(!/graph paper, if required/.test(await text()) && !(await page.$('.bd-page[data-kind="graph"]')) && await h() < was, "off: no line, no page, closed up");
  await page.evaluate(() => { BD.L.back = true; });
  await build(page, "higher-physics", ["modern_2018_p2_q13", "modern_2018_p2_q12"]);
  const order = () => page.evaluate(() => bdBooklets(false).at(-1).pages.map(p => p.kind === "graph" ? (p.more ? "more" : "own") : p.kind === "questions" ? `q:${p.blocks?.some(b => b.item === "modern_2018_p2_q12") ? 12 : 13}` : "").filter(Boolean).join(" "));
  const on = await order(), own = await page.evaluate(() => bdBooklets(false).at(-1).pages.findIndex(p => p.kind === "graph" && !p.more) + 1);
  const ruled = (await text()).match(/square-ruled paper on page (\d+)/)?.[1];
  await page.evaluate(() => { BD.L.back = false; redraw(); });
  const off = await order();
  await page.evaluate(() => { BD.L.back = true; redraw(); });
  assert.ok(/q:13 own q:12/.test(on) && / more$/.test(on) && /own/.test(off) && !/more/.test(off) && ruled === String(own).padStart(2, "0"), JSON.stringify({ on, off, ruled, own }));
});

web("answer pages: those a question's words name straight after it, its line saying which, the alternatives' space after the one kept; its share of the pages after its paper's questions, the space on its own page none", { at: "higher-biology/browse" }, async page => {
  await build(page, null, ["modern_2024_p2_q15"]);
  const pages = () => page.evaluate(() => { bdDrawAll(); const b = bdBooklets(false).at(-1);
    return { at: b.pages.flatMap((p, k) => (p.kind === "answers" ? [k + 1] : [])), heads: $$('.bd-page[data-kind="answers"] .bd-backhead').map(h => h.textContent),
      said: $$(".bd-block").map(x => x.textContent).join(" ").match(/space below and on pages (\d+) and\s*(\d+)/)?.slice(1).map(Number),
      spaces: $$(".bd-space").map(s => s.dataset.part), after: b.pages.flatMap(p => p.blocks || []).filter(x => x.item).map(x => x.part).at(-1) }; });
  const both = await pages();
  assert.ok(both.at.length === 2 && both.at[1] === both.at[0] + 1 && JSON.stringify(both.said) === JSON.stringify(both.at)
    && /^SPACE FOR ANSWER FOR QUESTION 1$/.test(both.heads[0]) && /^SPACE FOR ANSWER FOR QUESTION 1 \(continued\)$/.test(both.heads[1]), JSON.stringify(both));
  await page.evaluate(() => { BD.keep.set("modern_2024_p2_q15", ["A"]); redraw(); });
  const one = await pages();
  assert.ok(JSON.stringify(one.spaces) === '["B"]' && one.after === "B" && one.at.length === 2, JSON.stringify(one));   // (B's space, after A)
  await build(page, "higher-environmental-science", ["modern_2024_p2_q10"]);
  const es = await page.evaluate(() => ({ at: bdBooklets(false).at(-1).pages.filter(p => p.kind === "answers").length, spaces: $$(".bd-space").length }));
  assert.ok(es.at === 2 && es.spaces === 0, JSON.stringify(es));
});

web("an additional diagram comes as a copy while its part is kept, the question saying which page, not with additional pages off; a question's page names no additional paper", { at: "n5-physics/browse" }, async page => {
  await build(page, null, ["modern_2025_p2_q13"]);
  const copy = await page.evaluate(() => {
    const id = "modern_2025_p2_q13", text = () => { bdDrawAll(); return $$(".bd-block").map(b => b.textContent).join(" "); };
    const pg = $('.bd-page[data-kind="additional"]'), k = bdBooklets(false).at(-1).pages.findIndex(p => p.kind === "additional") + 1;
    const said = text().match(/An additional diagram, if required, can be found on page (\d+)/)?.[1];
    const out = { has: !!C.q[id].additional?.length, head: /^ADDITIONAL DIAGRAM FOR QUESTION 1 /.test(pg?.querySelector(".bd-backhead")?.textContent), drawn: !!pg?.querySelector("img, svg"), said: +said === k };
    BD.L.back = false; redraw(); out.gone = !/additional diagram/.test(text()); BD.L.back = true; redraw();
    BD.keep.set(id, C.q[id].parts.filter(p => p.marks != null && p.label !== C.q[id].additional[0].part).map(p => p.label));
    out.keptOut = !bdBooklets(false).some(b => b.pages.some(p => p.kind === "additional"));
    BD.keep.clear();
    return out;
  });
  assert.deepEqual(copy, { has: true, head: true, drawn: true, said: true, gone: true, keptOut: true });
  await go(page, ["question", "modern_2023_p2_q7"], () => document.querySelector(".desk .sheet"));
  assert.ok(!/Additional graph paper/.test(await page.$eval(".desk .sheet", el => el.textContent)));
});

web("a builder row says where its question names a page as printed; a sheet issued apart is never in the paper, its cover naming it", { at: "n5-chemistry/browse" }, async page => {
  await build(page, null, ["modern_2025_p2_q4"]);
  assert.match(await page.evaluate(() => $(".bd-crow .bd-crefs")?.title || ""), /page \d+/);
  const apart = await page.evaluate(() => {                  // (as course.json's `separate` marks a sheet the SQA issues apart)
    const s = C.sheets[0]; s.separate = true; BD.L.sheets[s.id] = true;
    const out = { off: !sheetOn(s.id), line: cvFacts().sheets("") };
    delete s.separate; delete BD.L.sheets[s.id];
    return out;
  });
  assert.ok(apart.off && /^Reference may be made to the /.test(apart.line) && !/ on page/.test(apart.line), JSON.stringify(apart));
});

web("a built paper's last page lists its questions' credits by their numbers in it, only while the part is kept", { at: "n5-computing-science/browse" }, async page => {
  const last = () => page.$$eval(".bd-book .bd-page", els => [els.at(-1).dataset.kind, els.at(-1).textContent]);
  await build(page, null, ["modern_2019_p1_q15"], { exam: true });   // (the exam's pages: its blank ones)
  const [kind, text] = await last();
  assert.equal(kind, "credits");
  assert.match(text, /Acknowledgement of copyright\s*Question 1 \(b\)\(ii\)\s*Image is taken from/);
  await page.evaluate(() => { BD.keep.set("modern_2019_p1_q15", ["a"]); redraw(); });
  await until(page, () => !document.querySelector(".bd-page[data-kind='credits']"), null, "no credits page");
});

web("a science paper prints the sheet its question reads as a booklet of its own (AH Biology's passage), and none without such a question", { at: "ah-biology/browse" }, async page => {
  const ids = await page.evaluate(() => ({ on: C.entries.find(e => suppsOf(e.id).length).id, off: C.entries.find(e => e.type === "written" && !suppsOf(e.id).length).id }));
  await build(page, null, [ids.on]);
  const books = () => page.evaluate(() => bdDocs().filter(d => d.book).map(d => [d.book.def.key, d.book.pages.filter(pg => pg.kind === "supp").length]));
  const on = await books(), pages = await page.evaluate(id => suppsOf(id)[0].pages.length, ids.on);
  assert.ok(on.at(-1)[0] === "supps" && on.at(-1)[1] === pages && on.slice(0, -1).every(b => !b[1]), JSON.stringify(on));
  await until(page, () => document.querySelector(".bd-page[data-kind='supp']"), null, "its pages drawn");
  await build(page, null, [ids.off]);
  assert.deepEqual((await books()).filter(b => b[0] === "supps"), []);
});

web("the builder draws a working space inside a part under its note; closed, the note goes with it (Higher Computing Science 2026 Q2(a))", { at: "higher-computing-science/browse" }, async page => {
  const note = () => page.$$eval(".bd-book .bd-block", els => els.some(e => /Space for working/.test(e.textContent)));
  await build(page, null, ["modern_2026_p1_q2"]);
  await until(page, () => document.querySelector('.bd-space[data-part="a@1"]'));
  await page.evaluate(() => bdDrawAll());
  assert.ok(await note(), "its note drawn");
  await page.evaluate(() => bdSetSpace("modern_2026_p1_q2|a@1", 0));
  await until(page, () => !document.querySelector('.bd-space[data-part="a@1"]') || document.querySelector('.bd-space[data-part="a@1"]').offsetHeight < 1);
  await page.evaluate(() => bdDrawAll());
  assert.ok(!(await note()), "closed, its note gone");
});

web("a part's ruled answer space prints the paper's lines, a line more at its pitch (N5 Computing Science 2024 Q7(b))", { at: "n5-computing-science/browse" }, async page => {
  await build(page, null, ["modern_2024_p1_q7"]);
  await until(page, () => document.querySelector('.bd-space[data-part="b"] .bd-ink path'));
  const ruled = () => page.$$eval('.bd-space[data-part="b"] .bd-ink path', els => els.length);
  const before = await ruled(), printed = await page.evaluate(() => { const p = C.q.modern_2024_p1_q7.parts.find(p => p.label === "b"); return Math.floor((p.space - p.space_style.first) / p.space_style.pitch) + 1; });   // (a line at first, then every pitch)
  await page.evaluate(() => { const key = "modern_2024_p1_q7|b"; bdSetSpace(key, spaceStep(bdSpaceOf("modern_2024_p1_q7", "b"), bdSpaceStyle(key), 1)); });
  await until(page, b => document.querySelectorAll('.bd-space[data-part="b"] .bd-ink path').length === b + 1, before, "a line more");
  assert.equal(before, printed, "the paper's lines");
});

web("a part the exam gives no answer space has none to open; a question going on overleaf is only turned over; the end marker stays under the last question while the foot has room", { at: "higher-biology/browse" }, async page => {
  await build(page, null, ["modern_2018_p2_q10"]);
  assert.deepEqual(await page.evaluate(() => $$(".bd-space").map(s => s.dataset.part)), await page.evaluate(() => { const q = C.q.modern_2018_p2_q10;   // ((b)(iii)'s
    return q.parts.flatMap(p => [...bdInner(q.pieces[p.label]).map((_, n) => `${p.label}@${n + 1}`), ...(p.space ? [p.label] : [])]); }));   //  working space inside it)
  await build(page, "higher-engineering-science", ["modern_2022_p1_q10"]);   // (its circuit's page ends 300 pt short, the question going on)
  await until(page, () => document.querySelector(".bd-turn"));
  const turns = await page.evaluate(() => $$(".bd-turn").map(t => t.textContent));
  assert.ok(turns.length > 1 && turns.every(t => t === "[Turn over"), turns.join("|"));
  await build(page, "ah-statistics", ["modern_2025_p2_q1", "modern_2025_p2_q2"]);
  const end = await page.evaluate(() => { const blocks = bdBooklets(false).at(-1).pages.filter(p => p.kind === "questions").at(-1).blocks; return { head: blocks.at(-1).head, blocks: blocks.length }; });
  assert.ok(end.head === "end" && end.blocks > 1, JSON.stringify(end));
});

web("a question's marks go in the page's column, right-aligned; one printed far past it stays", { at: "n5-physics/browse" }, async page => {
  await build(page, null, ["modern_2023_p2_q7"]);
  const got = await page.evaluate(() => { const q = C.q.modern_2023_p2_q7, g = bdFormat().page.answers, at = x => s => bdInColumn({ objects: [{ t: "slot", k: "marks", x, _fill: { s, b: 1 } }] }, q.style, g).objects[0];
    const edge = s => g.x + at(423)(s).x + CORE.layout.width([{ s, b: 1 }], q.style);
    return { two: Math.abs(edge("2") - g.marks) < 0.01, ten: Math.abs(edge("10") - g.marks) < 0.01, far: at(490)("2").x === 490 }; });   // (423: where the paper printed it; 490: far past the column)
  assert.deepEqual(got, { two: true, ten: true, far: true });
});

web("parts on the pages: a picked question's tick box takes a part out where it stands, with Undo; the parts left out marked where they were, on the screen only, Add back bringing them in; the last part kept stays; Ctrl+Z brings back a part and a question taken out", { at: "n5-physics/browse" }, async page => {
  const id = "modern_2023_p2_q7";
  await build(page, null, ["modern_2023_p2_q5", "modern_2023_p2_q6", id, "modern_2023_p2_q8"]);
  const leaves = await page.evaluate(id => leafParts(C.byId[id]).map(p => p.label), id);
  assert.ok(leaves.length >= 3 && leaves.includes("a.ii"), JSON.stringify(leaves));
  const marks = () => page.evaluate(id => $$(`.bd-leftout[data-item="${id}"] [data-act="bd-pkeep"]`).map(b => b.dataset.v), id);
  await page.evaluate(id => bdPick(id), id);
  await until(page, () => document.querySelector('.bd-ptick[data-part="a.ii"]'));
  await page.click('.bd-ptick[data-part="a.ii"]');
  await until(page, () => document.querySelector(".toast"));
  assert.deepEqual([await page.evaluate(id => BD.keep.get(id), id), await marks()], [leaves.filter(l => l !== "a.ii"), ["a.ii"]], "out, and marked where it was");
  await page.evaluate(() => $(".toast .btn").click());
  assert.deepEqual([await page.evaluate(id => BD.keep.has(id), id), await marks()], [false, []], "Undo puts it back");
  // (one kept: the part before it marked, and those after it at the question's end; its tick box not to be unticked)
  await page.evaluate(([id, l]) => { BD.keep.set(id, [l]); redraw(); bdPick(id, false); }, [id, leaves[1]]);
  assert.deepEqual(await marks(), [leaves[0], leaves.slice(2).join(",")]);
  assert.deepEqual(await page.evaluate(() => $$(".bd-ptick").map(t => t.disabled)), [true], "the last part kept");
  const printed = await page.evaluate(() => { const v = bdPrintView(bdDocs()), n = $$(".bd-leftout, .bd-givenedit", v).filter(e => e.getClientRects().length).length; v.remove(); return n; });
  assert.equal(printed, 0, "never printed");
  await page.evaluate(id => $$(`.bd-leftout[data-item="${id}"] [data-act="bd-pkeep"]`).at(-1).scrollIntoView({ block: "center" }), id);
  await page.evaluate(id => $$(`.bd-leftout[data-item="${id}"] [data-act="bd-pkeep"]`).at(-1).click(), id);
  assert.deepEqual(await page.evaluate(id => BD.keep.get(id), id), leaves.slice(1), "Add back");
  await page.evaluate(id => { BD.keep.set(id, BD.keep.get(id).slice(0, 1)); redraw(); }, id);
  await page.evaluate(() => document.body.focus());
  await page.keyboard.press("Control+z");
  await until(page, id => BD.keep.get(id)?.length > 1, id, "the parts back");
  await page.evaluate(id => bdRemove(id), id);
  await page.keyboard.press("Control+z");
  await until(page, id => state.basket.includes(id), id, "the question back");
});

web("the marking scheme: changing to it keeps the question where it was; its questions have the paper's bar and outline; New page starts a question's marking on its own page, Ctrl+Z and Ctrl+Shift+Z", { at: "n5-physics/browse" }, async page => {
  const [q7, q8] = ["modern_2023_p2_q7", "modern_2023_p2_q8"];
  await build(page, null, ["modern_2023_p2_q5", "modern_2023_p2_q6", q7, q8]);
  const kept = await page.evaluate(id => { const at = () => $(`:is(.bd-block, .bd-msblock)[data-item="${id}"]`).getBoundingClientRect().top;
    $(`.bd-block[data-item="${id}"]`).scrollIntoView({ block: "center" }); const was = at(); $('.bd-jump [data-v="ms"]').click(); return [was, at()]; }, q7);
  assert.ok(Math.abs(kept[0] - kept[1]) < 2, JSON.stringify(kept));
  const hover = async id => { const b = await page.evaluate(id => { const el = $(`.bd-msblock[data-item="${id}"][data-first]`); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.x + 40, r.y + 8]; }, id);
    await page.mouse.move(...b); await page.mouse.move(b[0] + 2, b[1] + 1); };
  await hover(q7);
  await until(page, () => !document.querySelector(".bd-qtools").hidden);
  assert.ok(await page.evaluate(id => $(".bd-qtools").dataset.id === id && !!$(".bd-hov"), q7), "the bar and outline");
  await hover(q8);
  await until(page, id => document.querySelector(`.bd-qtools[data-id="${id}"] [data-act="bd-break"]`), q8);
  await page.click('.bd-qtools [data-act="bd-break"]');
  await until(page, () => BD.msbreaks.size === 1);
  assert.equal(await page.evaluate(id => { const k = $$(".bd-mspage").findIndex(p => p.querySelector(`.bd-msblock[data-item="${id}"][data-first]`)); return $$(".bd-mspage")[k].querySelector(".bd-msblock[data-item]").dataset.item; }, q8), q8);
  for (const [key, n] of [["Control+z", 0], ["Control+Shift+z", 1], ["Control+z", 0]]) {
    await page.keyboard.press(key);
    await until(page, n => BD.msbreaks.size === n, n, `${key}: ${n} breaks`);
  }
});

web("printing, a drawing through a mask is drawn as a picture (N5 Graphic Communication 2024)", { at: "n5-graphic-communication/browse" }, async page => {
  const flat = await page.evaluate(async () => {
    const ids = C.entries.filter(e => e.source.paper === "modern_2024_paper").map(e => e.id);
    await need(ids);
    const id = ids.find(id => [...MASKED].some(u => JSON.stringify([C.q[id].pieces, C.q[id].ms]).includes(u)));
    state.basket = [id];
    const view = bdPrintView(bdDocs()), masked = () => $$("img", view).filter(i => MASKED.has(i.src)).length;
    await Promise.all($$("img", view).map(i => i.decode().catch(() => {})));
    const before = masked();
    await bdFlatten(view);
    const out = { id: !!id, before: before > 0, after: masked() };
    view.remove(); state.basket = [];
    return out;
  });
  assert.deepEqual(flat, { id: true, before: true, after: 0 });
});

web("the time allowed: back at the marks' time it is the marks' again, and time typed on the cover says so; the words beside the level have the papers' words as placeholders", { at: "ah-statistics/browse" }, async page => {
  await build(page, null, ["modern_2025_p2_q1", "modern_2025_p2_q2"]);
  const rows = await page.evaluate(() => { const note = () => !!$('.bd-lay .bd-setnote [data-act="bd-time"][data-d="0"]'), out = [note()];   // (its Use the marks: the time set apart from them)
    $('[data-act="bd-time"][data-d="5"]').click(); out.push(note()); $('[data-act="bd-time"][data-d="-5"]').click(); out.push(note(), BD.L.time);
    CV.words.time = "2 hours"; redraw(); out.push(note(), $('[data-act="bd-time"][data-d="5"]').disabled);
    $('.bd-lay .bd-link[data-act="bd-time"]').click(); out.push(note(), CV.words.time); return out; });
  assert.deepEqual(rows.map(x => x ?? ""), [false, true, false, "", true, true, false, ""]);
  const ph = await page.evaluate(() => { const c = html(`<div>${cvCover({ cover: bdRecipes(false)[0].key }, true)}</div>`); return [$('[data-cv="mast"]', c)?.dataset.ph, $('[data-cv="title"]', c)?.dataset.ph]; });
  assert.ok(/^National\nQualifications\n\d{4}$/.test(ph[0]), JSON.stringify(ph));
});
