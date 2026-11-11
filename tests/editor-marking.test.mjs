// The editor's marking rows: one printed with room keeping its height while lines fit; Add parts on a question of none
// keeping its printed rows; a row grown taking its frame's foot and rules along; a note dragged into another section;
// a row's last line deleted, the row ending under what is left; and the mathematics courses' sections (Notes,
// Commonly observed responses): emptied, folded away, added again headed as printed, their cells picked, moved, swapped,
// typed in and deleted.
import { web, frames, assert } from "./site.mjs";
import { check, until, later } from "./ed.mjs";

const clock = true;
const same = (a, b) => a.length === b.length && a.every((h, i) => Math.abs(h - b[i]) < 0.01);
const ready = page => until(page, () => document.querySelector(".ed-msblock .ed-sheet"), null, "the marking drawn");
// a row's table: its rows, its frame's height and foot, the rules printed low as lines of their own, its sections and the
// lines to add those it has not
const st = (page, k) => page.evaluate(k => { const f = ED.q.ms[k], t = f.objects.find(o => o.t === "table"), foot = (t.y || 0) + t.rows.reduce((a, b) => a + b, 0);
  return { rows: t.rows.slice(), h: f.h, foot, low: f.objects.filter(o => o.t === "shape").map(o => o.y).filter(y => y > foot - 40),
           secs: ptSections(t).map(s => s.kind.key), lines: [...document.querySelectorAll(`[data-pt="section"][data-k="${k}"]`)].map(b => b.dataset.sec) }; }, k);
const done = async page => { await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await frames(page); };
// a section added by its line, typed in, its own undo step
async function addSection(page, sel, words) {
  await page.click(sel);
  await until(page, () => ET, null, "the new section typed in");
  await later(page);
  await page.keyboard.type(words);
  await done(page);
}

web("marking: a row printed with room keeps its height while lines typed fit in it, then grows with only the cells' margin under them (Higher Physics 2020 P2 Q2 (b)(ii))", { at: "higher-physics/edit/modern_2020_p2_q2", clock }, async page => {
  await ready(page);
  const fk = "ms:b.ii";
  const s = () => page.evaluate(fk => { const t = edObjects(fk).find(o => o.t === "table"), sty = edStyle(fk);
    let foot = -Infinity; for (const c of t.cells) for (const m of c.children || []) foot = Math.max(foot, (m.y || 0) + (m.t === "text" ? textBox(m, sty) : m.h || 0));
    return { row: t.rows[0], under: t.rows[0] - foot }; }, fk);
  const [id, line, margin] = await page.evaluate(fk => { const t = edObjects(fk).find(o => o.t === "table"), sty = edStyle(fk);
    const low = t.cells.flatMap(c => (c.children || []).filter(o => o.t === "text")).sort((a, b) => (b.y + textBox(b, sty)) - (a.y + textBox(a, sty)))[0];
    return [low.id, sty.size * (sty.lf || 1.2), ED_CELL_FOOT]; }, fk);   // (its lowest text)
  const s0 = await s();
  await page.evaluate(([fk, id]) => txBegin({ fk, id }, null), [fk, id]);
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter"); await page.keyboard.type("x");
  const s1 = await s();
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Enter"); await page.keyboard.type("x"); }
  const s2 = await s();
  check(s0.under > line + margin && Math.abs(s1.row - s0.row) < 0.01 && s2.row > s0.row + 50 && Math.abs(s2.under - margin) < 0.05,
        "a row printed with room keeps its height while lines fit in it, then grows with only the cells' margin under them", [s0, s1, s2, line]);
});

web("marking rows: Add parts on a question of none, (a)'s marking keeps its printed rows; a row grown takes its frame's foot and the rules printed under it along; a note let go over another section joins it, lit and named as it goes (N5 Mathematics)", { at: "n5-mathematics/edit/modern_2019_p1_q1", clock }, async page => {
  await ready(page);
  const s0 = await st(page, "q");
  await page.click('[data-pt="op"][data-op="parts"]');
  await until(page, () => ED.q.ms.a, null, "(a)'s marking");
  await frames(page);
  const s1 = await st(page, "a");
  check(same(s1.rows, s0.rows) && Math.abs(s1.h - s0.h) < 0.01, "(a)'s marking keeps its printed rows", [s0.rows, s1.rows]);
  await page.evaluate(() => { const t = ED.q.ms.a.objects.find(o => o.t === "table"), c = t.cells.find(x => x.r === 2), o = [...c.children].sort((a, b) => b.y - a.y)[0]; txBegin({ fk: "ms:a", id: o.id }, null); });
  await page.keyboard.press("Control+End");
  for (let i = 0; i < 4; i++) { await page.keyboard.press("Enter"); await page.keyboard.type("another response"); }
  await done(page);
  const s2 = await st(page, "a");
  check(s2.rows[2] > s1.rows[2] + 20 && Math.abs(s2.h - s2.foot) < 1 && s2.low.length && s2.low.every(y => Math.abs(y - s2.foot) < 1), "a row grown takes its frame's foot and the rules printed under it along", s2);
  await page.goto(page.url().replace("modern_2019_p1_q1", "modern_2019_p1_q10"));
  await ready(page);
  const cellOf = id => page.evaluate(id => { const t = ED.q.ms.a.objects.find(o => o.t === "table"); return t.cells.findIndex(c => (c.children || []).some(o => o.id === id)); }, id);
  const { id, cor } = await page.evaluate(() => { const t = ED.q.ms.a.objects.find(o => o.t === "table");
    return { id: [...t.cells.find(c => c.r === 1).children].sort((a, b) => a.y - b.y)[2].id, cor: t.cells.findIndex(c => c.r === 2) }; });
  await page.evaluate(id => edSelect([{ fk: "ms:a", id }]), id); await frames(page);
  const g = await page.evaluate(() => { const sf = edSurfaceOf({ fk: "ms:a" }), fr = sf.frames.find(f => f.fk === "ms:a"), t = ED.q.ms.a.objects.find(o => o.t === "table");
    window.scrollBy({ top: document.querySelector(".ed-selbox").getBoundingClientRect().top - innerHeight / 3, behavior: "instant" });
    const b = document.querySelector(".ed-selbox").getBoundingClientRect(), fb = fr.el.getBoundingClientRect();
    return { x: b.left + 15, y: b.top + 6, to: fb.top + (t.rows[0] + t.rows[1] + 10) * sf.s }; });
  await page.mouse.move(g.x, g.y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(g.x, g.y + (g.to - g.y) * i / 10);
  const lit = await page.evaluate(() => document.querySelector(".ed-sec.ed-secnew span")?.textContent);
  await page.mouse.up(); await frames(page);
  assert.deepEqual([lit, await cellOf(id)], ["Commonly observed responses", cor], "a note let go with the pointer over another section joins it, lit and named as it goes");
});

web("marking rows: a row's last line deleted, the row ends under what is left and the frame with it; Undo gives the row its printed height back (Higher Mathematics 2026 P1 Q7's •4 line)", { at: "higher-mathematics/edit/modern_2026_p1_q7", clock }, async page => {
  await ready(page);
  const s3 = await st(page, "q");
  await page.evaluate(() => { const t = ED.q.ms.q.objects.find(o => o.t === "table"), texts = t.cells.filter(c => c.r === 0).flatMap(c => (c.children || []).filter(o => o.t === "text"));
    const low = Math.max(...texts.map(o => o.y));             // (its last line: the texts within a line's room of the lowest)
    edSelect(texts.filter(o => o.y > low - 8).map(o => ({ fk: "ms:q", id: o.id }))); });
  await frames(page);
  await page.keyboard.press("Delete"); await frames(page);
  const s4 = await st(page, "q"), left = await page.evaluate(() => { const t = ED.q.ms.q.objects.find(o => o.t === "table");
    return Math.max(...t.cells.filter(c => c.r === 0).flatMap(c => c.children).map(m => (m.y || 0) + edTall(m, edStyle("ms:q")))) + ED_CELL_FOOT; });
  check(Math.abs(s4.rows[0] - left) < 0.6 && s4.rows[0] < s3.rows[0] && Math.abs(s4.h - (s3.h - s3.rows[0] + s4.rows[0])) < 0.05 && same(s4.rows.slice(1), s3.rows.slice(1)),
        "the row ends under what is left and the frame with it", [s3.rows, s4.rows, left]);
  await page.keyboard.press("Control+z"); await frames(page);
  const s5 = await st(page, "q");
  check(same(s5.rows, s3.rows) && Math.abs(s5.h - s3.h) < 0.05, "Undo gives the row its printed height back", [s3.rows, s5.rows]);
});

web("sections: Notes emptied stay, under their heading; their heading deleted they fold away, a line to add them back; added again over the responses, headed as printed, Undo and Redo every row as it was; a cell double clicked picked, ← swapping it with the one on its left, one deleted the one beside taking its place, Undo putting them back (Higher Mathematics 2026 P1 Q7)", { at: "higher-mathematics/edit/modern_2026_p1_q7", clock }, async page => {
  await ready(page);
  const s0 = await st(page, "q");
  const select = ids => page.evaluate(ids => edSelect(ids.map(id => ({ fk: "ms:q", id }))), ids);
  const notes = await page.evaluate(() => { const t = ED.q.ms.q.objects.find(o => o.t === "table"), s = ptSections(t).find(x => x.kind.key === "notes");
    return { head: [...s.head].map(o => o.id), content: ptSectionContent(t, s).map(x => x.o.id) }; });
  await select(notes.content); await frames(page);
  await page.keyboard.press("Delete"); await frames(page);
  const e1 = await st(page, "q");
  await select(notes.head); await frames(page);            // (its shaded heading)
  await page.keyboard.press("Delete"); await frames(page);
  const s1 = await st(page, "q");
  check(e1.secs.join() === "notes,cor" && !e1.lines.length && e1.rows.length === s0.rows.length && e1.rows[2] >= 20, "Notes emptied stay, their cell a line tall at least, under their heading", e1);
  check(same(s1.rows, [...s0.rows.slice(0, 1), ...s0.rows.slice(3)]) && s1.secs.join() === "cor" && s1.lines.join() === "notes" && Math.abs(s1.h - (s0.h - s0.rows[1] - s0.rows[2])) < 0.05,
        "their heading deleted, nothing under it, Notes fold away and a line to add them comes back", [s0, s1]);
  await later(page);
  await addSection(page, '[data-pt="section"][data-sec="notes"]', "Accept any equivalent form.");
  const s2 = await st(page, "q");
  check(s2.secs.join() === "notes,cor" && !s2.lines.length && s2.rows.length === s0.rows.length && same(s2.rows.slice(0, 1), s0.rows.slice(0, 1)) && Math.abs(s2.rows[1] - s0.rows[1]) < 0.5 && same(s2.rows.slice(3), s0.rows.slice(3)) && s2.rows[2] < s0.rows[2],
        "Notes added over the responses, headed as printed, its row round the text typed", s2);
  for (let i = 0; i < 2; i++) { await page.keyboard.press("Control+z"); await frames(page); }
  const s3 = await st(page, "q");
  for (let i = 0; i < 2; i++) { await page.keyboard.press("Control+Shift+z"); await frames(page); }
  const s4 = await st(page, "q");
  check(same(s3.rows, s1.rows) && Math.abs(s3.h - s1.h) < 0.05 && same(s4.rows, s2.rows) && Math.abs(s4.h - s2.h) < 0.05, "Undo takes the section out, Redo puts it back, every row as it was", [s3, s4]);
  const gap = await page.evaluate(() => { const sf = ED.surfaces.find(x => x.frames.some(f => f.fk === "ms:q")), fr = sf.frames.find(f => f.fk === "ms:q"), t = ED.q.ms.q.objects.find(o => o.t === "table");
    const s = ptSections(t).find(x => x.kind.key === "cor"), ey = tbOffsets(t.rows).map(v => v + (t.y || 0)), y = () => fr.el.getBoundingClientRect().top + (ey[s.r1] - 4) * sf.s;
    window.scrollBy({ top: y() - innerHeight / 2, behavior: "instant" });
    return { x: fr.el.getBoundingClientRect().left + ((t.x || 0) + sum(t.cols) - 6) * sf.s, y: y() }; });
  await later(page);
  await page.mouse.dblclick(gap.x, gap.y); await frames(page);
  const row = () => page.evaluate(() => { const t = ED.q.ms.q.objects.find(o => o.t === "table"), r = t.rows.length - 1;
    return { sel: ED.cellSel, r, n: t.cols.length, cells: t.cells.filter(c => c.r === r).sort((a, b) => a.c - b.c).map(c => ({ c: c.c, cs: c.cs || 1, ids: (c.children || []).map(o => o.id) })) }; });
  const c0 = await row();
  check(c0.sel?.r === c0.r && c0.sel.c === c0.cells.at(-1).c && c0.cells.length === 2, "a double click on a cell's empty paper, things in it, picks the cell", c0);
  await page.keyboard.press("ArrowLeft"); await frames(page);
  const c1 = await row();
  check(c1.cells[0].ids.join() === c0.cells[1].ids.join() && c1.cells[1].ids.join() === c0.cells[0].ids.join() && c1.sel?.c === c0.cells[0].c, "← swaps what it holds with the cell on its left, still picked", c1);
  await page.keyboard.press("Delete"); await frames(page);
  const c2 = await row();
  check(c2.cells.length === 1 && c2.cells[0].cs === c2.n && c2.cells[0].ids.join() === c0.cells[0].ids.join(), "one deleted, the cell beside it takes its place, what it holds kept", c2);
  for (let i = 0; i < 2; i++) { await page.keyboard.press("Control+z"); await frames(page); }
  assert.deepEqual((await row()).cells, c0.cells, "Undo puts them back");
});

web("sections: N5 Mathematics' Notes go over its printed responses, which stay; a row picked by its cell goes over the one before, what it holds with it, the table's foot where it was", { at: "n5-mathematics/edit/modern_2026_p1_q3", clock }, async page => {
  await ready(page);
  // ((b) prints Notes over its responses, as every N5 Mathematics row with responses does: its Notes row deleted first,
  //  the responses printed alone)
  await page.evaluate(() => ptPickCell({ k: "b", r: ptSections(ED.q.ms.b.objects.find(o => o.t === "table")).find(s => s.kind.key === "notes").r0, c: 0 }));
  await page.keyboard.press("Delete"); await frames(page);
  const n0 = await st(page, "b");
  await addSection(page, '[data-pt="section"][data-k="b"][data-sec="notes"]', "Accept x = 3 without working.");
  const n1 = await st(page, "b");
  check(n0.secs.join() === "cor" && n1.secs.join() === "notes,cor" && same(n1.rows.slice(0, 1), n0.rows.slice(0, 1)) && Math.abs(n1.rows[2] - n0.rows[1]) < 0.01, "Notes go over its printed responses, which stay", [n0, n1]);
  // (the responses' row, by what its cell holds)
  const [row, held] = await page.evaluate(() => { const t = ED.q.ms.b.objects.find(o => o.t === "table"), r = ptSections(t).find(s => s.kind.key === "cor").r1 - 1;
    return [r, t.cells.find(c => c.r === r && c.children?.length).children[0].id]; });
  const sec = () => page.evaluate(held => { const f = ED.q.ms.b, t = f.objects.find(o => o.t === "table"), foot = (t.y || 0) + t.rows.reduce((a, b) => a + b, 0);
    return { secs: ptSections(t).map(s => s.kind.key), r: t.cells.find(c => (c.children || []).some(o => o.id === held))?.r,
             feet: f.objects.filter(o => o.t === "shape" && o.h < 1 && o.y > foot - 40).map(o => o.y), h: f.h }; }, held);
  const m0 = await sec();
  await page.evaluate(r => ptPickCell({ k: "b", r, c: 0 }), row);
  await page.keyboard.press("ArrowUp"); await frames(page);
  const m1 = await sec();
  check(m0.secs.join() === "notes,cor" && m1.secs.join() === "cor,notes" && m1.r === m0.r - 1 && m0.feet.length && m1.feet.join() === m0.feet.join() && Math.abs(m1.h - m0.h) < 0.01,
        "a row picked by its cell goes over the one before, what it holds with it, the table's foot where it was", [m0, m1]);
});

web("sections: a new question's row has both lines on its paper under its rows, Notes over the responses; one left empty stays, the other going in over it; a cell double clicked picked and outlined, ↓ putting its row under the next, Undo and Redo; a cell alone in its row deleted takes the row; Enter types in a cell picked; the responses' heading deleted with nothing under it folds them away", { at: "higher-mathematics/library", clock }, async page => {
  await page.evaluate(() => loadEditor().then(() => edStartNew("written")));
  await ready(page);
  await until(page, () => ET, null, "the new question typed in");
  await page.keyboard.type("Find the gradient."); await done(page);
  const w0 = await st(page, "q"), on = await page.evaluate(() => { const sh = document.querySelector(".ed-msblock .ed-sheet").getBoundingClientRect(), inner = document.querySelector(".ed-msblock .ed-sheet-inner").getBoundingClientRect();
    const b = [...document.querySelectorAll('.ed-msblock .ed-sheet [data-pt="section"]')].map(e => ({ sec: e.dataset.sec, r: e.getBoundingClientRect() }));
    return b.length === 2 && b.every(({ r }) => r.left >= sh.left && r.right <= sh.right && r.top >= inner.bottom - ED_PAD * ED.scale + 7.5 && r.bottom <= sh.bottom) && b[0].sec === "notes" && b[1].r.top >= b[0].r.bottom && Math.abs(b[1].r.left - b[0].r.left) < 1; });
  assert.ok(on, "the lines on the marking's paper under its rows, Notes over the responses as they go in");
  await later(page);
  await page.click('[data-pt="section"][data-sec="cor"]');
  await until(page, () => ET, null, "the responses typed in");
  await done(page);
  const w1 = await st(page, "q");
  await later(page);
  await page.click('[data-pt="section"][data-sec="notes"]');   // (the responses still empty)
  await until(page, () => ET, null, "Notes typed in");
  await done(page);
  const w2 = await st(page, "q");
  check(w0.lines.join() === "notes,cor" && w1.secs.join() === "cor" && w1.lines.join() === "notes" && w2.secs.join() === "notes,cor" && !w2.lines.length,
        "a new question's row has both lines on its paper; one left empty stays, and the other goes in over it", [w0, w1, w2]);
  const at = await page.evaluate(() => { const sf = ED.surfaces.find(x => x.frames.some(f => f.fk === "ms:q")), fr = sf.frames.find(f => f.fk === "ms:q"), t = ED.q.ms.q.objects.find(o => o.t === "table");
    const s = ptSections(t)[0], ey = tbOffsets(t.rows).map(v => v + (t.y || 0)), r = s.r1 - 1, y = () => fr.el.getBoundingClientRect().top + (ey[r] + ey[r + 1]) / 2 * sf.s;
    window.scrollBy({ top: y() - innerHeight / 2, behavior: "instant" });
    return { x: fr.el.getBoundingClientRect().left + ((t.x || 0) + 30) * sf.s, y: y(), r }; });
  await later(page);
  await page.mouse.dblclick(at.x, at.y); await frames(page);
  const p0 = await page.evaluate(() => ({ sel: ED.cellSel, shown: !!document.querySelector(".ed-cellsel"), panel: !!document.querySelector('[data-ed="cellmove"]') }));
  check(p0.sel?.r === at.r && p0.sel.c === 0 && p0.shown && p0.panel, "a double click in an empty cell picks it, outlined, its panel's moves", p0);
  await page.keyboard.press("ArrowDown"); await frames(page);
  const p1 = await st(page, "q");
  await page.keyboard.press("Control+z"); await frames(page);
  const p2 = await st(page, "q");
  await page.keyboard.press("Control+Shift+z"); await frames(page);
  const p3 = await st(page, "q");
  await page.keyboard.press("Control+z"); await frames(page);
  const swap = [...w2.rows.slice(0, at.r), w2.rows[at.r + 1], w2.rows[at.r], ...w2.rows.slice(at.r + 2)];
  check(same(p1.rows, swap) && same(p2.rows, w2.rows) && same(p3.rows, swap), "↓ puts its row under the next, Undo and Redo every row as it was", [w2, p1, p2, p3]);
  const notesRow = await page.evaluate(() => ptSections(ED.q.ms.q.objects.find(o => o.t === "table")).find(s => s.kind.key === "notes").r0);
  await page.evaluate(r => ptPickCell({ k: "q", r, c: 0 }), notesRow);
  await page.keyboard.press("Delete"); await frames(page);
  const p4 = await st(page, "q");
  await page.keyboard.press("Control+z"); await frames(page);
  const p5 = await st(page, "q");
  check(p4.secs.join() === "cor" && same(p4.rows, [...w2.rows.slice(0, notesRow), ...w2.rows.slice(notesRow + 1)]) && same(p5.rows, w2.rows) && p5.secs.join() === "notes,cor", "a cell alone in its row deleted takes the row, Undo puts it back", [p4, p5]);
  await page.evaluate(r => ptPickCell({ k: "q", r, c: 0 }), notesRow + 1);
  await page.keyboard.press("Enter");
  await until(page, () => ET, null, "the cell typed in");
  await page.keyboard.type("Accept m = 2."); await done(page);
  assert.equal(await page.evaluate(r => ED.q.ms.q.objects.find(o => o.t === "table").cells.find(c => c.r === r).children.map(ptWords).join(""), notesRow + 1), "Accept m = 2.", "Enter on a cell picked types in it");
  await page.evaluate(() => { const t = ED.q.ms.q.objects.find(o => o.t === "table"), s = ptSections(t).find(x => x.kind.key === "cor");
    edSelect([...s.head].filter(o => ptWords(o)).map(o => ({ fk: "ms:q", id: o.id }))); });
  await frames(page);
  await page.keyboard.press("Delete"); await frames(page);
  const w3 = await st(page, "q");
  check(w3.secs.join() === "notes" && w3.lines.join() === "cor", "the responses' heading deleted, nothing under it, they fold away", [w2, w3]);
});

web("sections: an older heading (2013's Regularly occurring responses) is the section's, and the section added again is headed as now printed; a course whose schemes print none has no lines", { at: "higher-mathematics/edit/old_higher_2013_p2_q4", clock }, async page => {
  await ready(page);
  const o0 = await st(page, "q");
  await page.evaluate(() => { const f = ED.q.ms.q, t = f.objects.find(o => o.t === "table"), s = ptSections(t).find(x => x.kind.key === "cor");
    const over = f.objects.filter(o => o.t === "text" && ptRowAt(t, o.y || 0) >= s.r0).map(o => o.id);
    edSelect([...s.head, ...ptSectionContent(t, s).map(x => x.o)].map(o => o.id).concat(over).map(id => ({ fk: "ms:q", id }))); });
  await frames(page);
  await page.keyboard.press("Delete"); await frames(page);
  const o1 = await st(page, "q");
  await addSection(page, '[data-pt="section"][data-sec="cor"]', "Accept 0.5 for 1/2.");
  const o2 = await page.evaluate(() => ptSections(ED.q.ms.q.objects.find(o => o.t === "table")).map(s => s.title));
  check(o0.secs.includes("cor") && !o0.lines.includes("cor") && !o1.secs.includes("cor") && o1.lines.includes("cor") && /^Commonly observed responses/i.test(o2.at(-1)),
        "an older heading is the section's, and the section added again is headed as now printed", [o0, o1, o2]);
  await page.goto(page.url().replace("higher-mathematics/edit/old_higher_2013_p2_q4", "n5-physics/edit/modern_2019_p2_q11"));
  await ready(page);
  assert.ok(!(await page.$('[data-pt="section"]')), "a course whose schemes print none has no lines");
});
