// The editor: adding a thing where a click puts it (between rows, before a part's first, below everything, into a
// marking table's cell, by a tap), what comes after it moved down to make room; a marking row a box round its texts;
// and the answer spaces (picked, trimmed, sized by their grip, ruled, moved among the rows, added, deleted).
import { web, frames, assert } from "./old-site.mjs";
import { edit, inFrame, picked, words, apart, rowsOf, ysOf, check, obj } from "./ed.mjs";

const at = "higher-physics/browse", clock = true;

// the new thing picked: {fk, id, t, x, y (in what holds it: a cell's in its cell), w, idx (its place in its list)}
const made = page => page.evaluate(() => { const r = ED.sels[0], o = r && edObj(r);
  return o && { fk: r.fk, id: r.id, t: o.t, x: o.x, y: o.y, w: o.w, h: o.t === "table" ? o.rows.reduce((a, b) => a + b, 0) : null, idx: edObjects(r.fk).indexOf(o) }; });
const lineOf = (page, fk) => page.evaluate(fk => { const st = edStyle(fk); return st.size * (st.lf || 1.2); }, fk);
const GAP = page => page.evaluate(() => ED_GAP);
// how far each thing moved, by id
const moved = (was, now, ids) => ids.map(id => Math.round((now[id] - was[id]) * 100) / 100);
const pinned = page => page.evaluate(() => { const out = []; for (const p of Object.keys(ED.q.pieces)) for (const o of edObjects(`q:${p}`)) if (edPinned(o)) out.push(o.id); return out; });

web("adding: a text clicked in between two rows goes after the first at the text edge, typed in at once, what comes after moved down by it and its gap", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  await page.click('[data-ed="add"][data-v="text"]');
  const fk = "q:b", rows = await rowsOf(page, fk), gap = await GAP(page), h = await lineOf(page, fk), pins = await pinned(page);
  const [prev, next] = [rows[0], rows[1]], was = await ysOf(page, fk);
  const into = await page.evaluate(([fk, ids]) => edObjects(fk).findIndex(o => ids.includes(o.id)), [fk, rows.slice(1).flatMap(r => r.ids)]);
  const p = await inFrame(page, fk, 200, (prev.bottom + next.vtop) / 2);
  await page.mouse.click(p.x, p.y);
  const m = await made(page), now = await ysOf(page, fk), edge = await page.evaluate(fk => edAfterLabel(fk), fk);
  const step = Math.min(gap, next.top - prev.bottom);
  check(m?.fk === fk && m.t === "text" && m.x === edge && Math.abs(m.y - (prev.bottom + step)) < 0.06 && m.idx === into, "after the first row, at the text edge after the letter, before what follows it", { m, edge, into, prev: prev.bottom, step });
  const before = moved(was, now, prev.ids), after = moved(was, now, rows.slice(1).flatMap(r => r.ids).filter(id => !pins.includes(id)));
  check(before.every(d => d === 0) && after.every(d => Math.abs(d - (h + step)) < 0.6 && Math.abs(d - after[0]) < 0.15), "what comes before stays, what comes after moves down by it and its gap", { before, after, h, step });
  await page.keyboard.type("Placed text.");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  assert.equal(words(await obj(page, fk, m.id)), "Placed text.", "typed in at once");
});

web("adding: a table before a part's first row goes at its top, the part's label staying; one undo takes it away, the rest back", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const fk = "q:c", rows = await rowsOf(page, fk), gap = await GAP(page), pins = await pinned(page), was = await ysOf(page, fk);
  await page.click('[data-ed="add"][data-v="table"]');
  const p = await inFrame(page, fk, 200, Math.max(0, rows[0].vtop - 1));
  await page.mouse.click(p.x, p.y);
  const m = await made(page), now = await ysOf(page, fk), edge = await page.evaluate(fk => edAfterLabel(fk), fk);
  const top = rows.flatMap(r => r.ids), rest = top.filter(id => !pins.includes(id)), label = top.filter(id => pins.includes(id));
  const d = moved(was, now, rest);
  check(m?.t === "table" && m.y === Math.round(rows[0].top * 10) / 10 && m.x === edge, "at the part's top, at its text edge", { m, edge, top: rows[0].top });
  check(moved(was, now, label).every(v => v === 0) && d.every(v => Math.abs(v - (m.h + gap)) < 0.01), "the label stays, the rest moves down by the table and its gap", { d, h: m.h, gap });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  const back = await ysOf(page, fk);
  check(!(m.id in back) && moved(was, back, rest).every(v => v === 0), "one undo takes it away, the rest back", moved(was, back, rest));
});

web("adding: in a marking table a text goes into the cell clicked, at its text edge there and as wide as it, what is under it in the cell moved down, its row grown; lines typed grow the row, deleted shrink it back", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const fk = "ms:c";
  // a cell with two texts or more, clicked between its first two
  const cell = await page.evaluate(fk => {
    const t = edObjects(fk).find(o => o.t === "table"), ex = tbOffsets(t.cols).map(v => v + t.x), ey = tbOffsets(t.rows).map(v => v + t.y);
    for (const c of t.cells) {
      const ts = (c.children || []).filter(o => o.t === "text").sort((a, b) => a.y - b.y), st = edStyle(fk);
      if (ts.length < 2) continue;
      const foot = ts[0].y + textBox(ts[0], st), box = [ex[c.c], ey[c.r], ex[c.c + (c.cs || 1)], ey[c.r + (c.rs || 1)]];
      return { r: c.r, c: c.c, box, x: box[0] + Math.min(...ts.map(o => o.x)), y: box[1] + (foot + ts[1].y) / 2, under: ts.slice(1).map(o => o.id), over: [ts[0].id],
               others: t.cells.filter(x => x !== c).flatMap(x => (x.children || []).map(o => o.id)) };
    }
  }, fk);
  const row = () => page.evaluate(([fk, r]) => edObjects(fk).find(o => o.t === "table").rows[r], [fk, cell.r]);
  const was = await ysOf(page, fk), row0 = await row();
  await page.click('[data-ed="add"][data-v="text"]');
  const p = await inFrame(page, fk, (cell.box[0] + cell.box[2]) / 2, cell.y);
  await page.mouse.click(p.x, p.y);
  const m = await made(page), now = await ysOf(page, fk), row1 = await row(), down = moved(was, now, cell.under);
  check(m?.fk === fk && Math.abs(m.x - (cell.x - cell.box[0])) < 0.01 && Math.abs(m.w - Math.round(cell.box[2] - cell.x - 4)) <= 1, "in the cell clicked, at its text edge, as wide as it", { m, cell });
  check(moved(was, now, [...cell.over, ...cell.others]).every(v => v === 0) && down.every(v => v > 10 && v === down[0]) && row1 > row0, "what is under it in the cell moves down, the other cells stay, the row grows", { down, row0, row1 });
  const under0 = (await ysOf(page, fk))[cell.under[0]];
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Enter"); await page.keyboard.type("more"); }
  const row2 = await row(), under1 = (await ysOf(page, fk))[cell.under[0]];
  check(await page.evaluate(() => ET?.ref?.fk) === fk && row2 > row1 + 60 && under1 > under0 + 60 && Math.abs((row2 - row1) - (under1 - under0)) < 1,
        "lines typed into it grow its row, what is under the text moving down with it", { row1, row2, under0, under1 });
  for (let i = 0; i < 6 * 5; i++) await page.keyboard.press("Backspace");
  const row3 = await row(), under2 = (await ysOf(page, fk))[cell.under[0]];
  check(Math.abs(row3 - row1) < 0.5 && Math.abs(under2 - under0) < 0.5, "deleted again, the row shrinks back and what is under the text comes back up", { row1, row3, under0, under2 });
});

web("marking: a marking row is a box round its texts: a text in it is picked by a click at the row's level, its table never is; dragged past the row's foot the row grows, and back up it shrinks", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const fk = "ms:c";
  const id = await page.evaluate(fk => { const t = edObjects(fk).find(o => o.t === "table"); return t.cells.flatMap(c => (c.children || []).filter(o => o.t === "text" && ptWords(o))).sort((a, b) => b.y - a.y)[0].id; }, fk);
  const row = () => page.evaluate(([fk, id]) => { const t = edObjects(fk).find(o => o.t === "table"); return t.rows[t.cells.find(c => (c.children || []).some(o => o.id === id)).r]; }, [fk, id]);
  const boxOf = (at = 1 / 4) => page.evaluate(([fk, id, at]) => { const sf = edSurfaceOf({ fk }), b = edBoxes(sf).find(x => x.fk === fk && x.id === id);
    $(".ed-desk").scrollTop += sf.el.getBoundingClientRect().top + b.y - innerHeight * at;   // (in view, room under it, or over it, to drag)
    const r = sf.el.getBoundingClientRect();
    return { x: r.left + b.x + Math.min(15, b.w / 2), y: r.top + b.y + b.h / 2, parent: b.parent }; }, [fk, id, at]);
  let bx = await boxOf();
  await page.mouse.click(bx.x, bx.y);
  check(await picked(page) === id && bx.parent === null && await page.evaluate(fk => !edBoxes(edSurfaceOf({ fk })).some(b => b.fk === fk && b.o.t === "table"), fk),
        "picked by a click, at the row's level; its table no thing to pick", await picked(page));
  const rowA = await row();
  const past = await page.evaluate(([fk, y]) => edSurfaceOf({ fk }).el.closest(".ed-block").getBoundingClientRect().bottom - 2 - y, [fk, bx.y]);   // (to the foot of its own sheet: past it, the next part's)
  await page.mouse.move(bx.x, bx.y); await page.mouse.down(); await page.mouse.move(bx.x, bx.y + past, { steps: 8 }); await page.mouse.up();
  await frames(page);
  const rowB = await row();
  await apart(page);
  bx = await boxOf(3 / 4);                                  // (low in the window: the drag back up kept in it, where its let-go is heard)
  await page.mouse.move(bx.x, bx.y); await page.mouse.down(); await page.mouse.move(bx.x, bx.y - past, { steps: 8 }); await page.mouse.up();
  await frames(page);
  check(rowB > rowA + 5 && Math.abs(await row() - rowA) < 1.5, "dragged past the row's foot it grows, and back up the row shrinks again", [rowA, rowB, await row()]);
});

web("adding: below everything it goes after the last row, its gap over it, nothing moved", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const fk = "q:d", rows = await rowsOf(page, fk), gap = await GAP(page), was = await ysOf(page, fk);
  await page.click('[data-ed="add"][data-v="text"]');
  const p = await inFrame(page, fk, 200, await page.evaluate(fk => edHolder(fk).h - 2, fk));
  await page.mouse.click(p.x, p.y);
  const m = await made(page), now = await ysOf(page, fk);
  check(m?.fk === fk && Math.abs(m.y - (rows.at(-1).bottom + gap)) < 0.06 && moved(was, now, Object.keys(was)).every(v => v === 0), "after the last row, nothing moved", { m, last: rows.at(-1).bottom });
});

web("adding by touch: a tap between two options puts it between them", { at, clock, touch: true, viewport: { width: 820, height: 1180 } }, async page => {
  await edit(page, "modern_2026_p1_q1");
  const fk = "q:stem", rows = await rowsOf(page, fk), i = Math.floor(rows.length / 2) - 1, pins = await pinned(page), was = await ysOf(page, fk);
  await page.tap('[data-ed="add"][data-v="text"]');
  const p = await inFrame(page, fk, 200, (rows[i].bottom + rows[i + 1].vtop) / 2);
  await page.touchscreen.tap(p.x, p.y);
  await frames(page);
  const now = await ysOf(page, fk), m = await made(page);
  const into = await page.evaluate(([fk, ids]) => edObjects(fk).findIndex(o => ids.includes(o.id) && o.id !== ED.sels[0]?.id), [fk, rows.slice(i + 1).flatMap(r => r.ids)]);
  const before = moved(was, now, rows.slice(0, i + 1).flatMap(r => r.ids)), after = moved(was, now, rows.slice(i + 1).flatMap(r => r.ids).filter(id => !pins.includes(id)));
  check(before.every(v => v === 0) && after.every(v => v > 10 && v === after[0]) && m?.idx === into - 1, "the options over it stay, those under it move down, it goes between them", { before, after, m, into });
});

web("answer spaces: a long one is shown trimmed to its top and foot, a fold between saying its lines; a box's sides as long over the fold as under it, a ruling's first line kept", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const own = await page.evaluate(() => ED.q.parts.find(x => x.label === "b").space), K = await page.evaluate(() => ({ trimmed: SP_TRIMMED, fold: SP_FOLD, sp: SP }));
  assert.ok(own > K.trimmed + 30, `(b)'s own space long enough to be trimmed: ${own}`);
  const t = await page.evaluate(() => { const e = document.querySelector('.ed-block[data-key="b"] .ed-sp[data-i="own"]'), f = e.querySelector(".ed-spunfold");
    const er = e.getBoundingClientRect(), fr = f?.getBoundingClientRect();
    return { h: er.height / ED.scale, fold: !!e.closest(".ed-sheet").querySelector(".ed-spfold"), label: f?.textContent ?? null,
             mid: !!f && Math.abs(fr.top + fr.height / 2 - er.top - er.height / 2) < 1 }; });
  check(Math.abs(t.h - K.trimmed) < 0.5 && t.fold && /^Answer space · \d+(\.5)? lines$/.test(t.label || "") && t.mid, "trimmed, a fold between saying its lines at its middle", t);
  const kp = await page.evaluate(sp => ({ box: spKeeps(400, { k: "box", top: sp.top, pad: sp.pad }), lines: spKeeps(400, { k: "lines", first: sp.first, pitch: sp.pitch }) }), K.sp);
  check(Math.abs((kp.box[0] - K.sp.top) - (kp.box[1] - K.sp.pad)) < 0.01 && Math.abs(kp.box[0] + kp.box[1] + K.fold - K.trimmed) < 0.01 && kp.lines[0] > K.sp.first + 1,
        "a box's sides as long over the fold as under it, a ruling's first line kept", kp);
});
web("answer spaces: a press picks one and moves nothing; its grip sizes it by half lines; Lines rules it; ↑ and ↓ move it among the rows; Add › Answer space puts three ruled lines where clicked; Delete; Shift adds a text; undo back to the question as opened", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const K = await page.evaluate(() => ({ trimmed: SP_TRIMMED, sp: SP, snap: BD_SNAP }));
  const last = await page.evaluate(() => ED.q.pieces.b.objects.filter(o => o.t === "text").sort((a, b) => b.y - a.y)[0].id);   // (the piece's last text)
  const st = () => page.evaluate(last => { const p = ED.q.parts.find(x => x.label === "b"), pc = ED.q.pieces.b;
    return { pick: ED.spaces.length === 1 ? ED.spaces[0] : null, picks: ED.spaces.length, sels: ED.sels.length, own: p.space, kind: p.space_style?.k || "blank", inner: (pc.spaces || []).map(s => ({ y: s.y, h: s.h, k: s.k })),
             last: pc.objects.find(o => o.id === last)?.y }; }, last);
  const shownH = () => page.evaluate(() => document.querySelector('.ed-block[data-key="b"] .ed-sp[data-i="own"]').getBoundingClientRect().height / ED.scale);
  const target = async () => { const e = page.locator('.ed-block[data-key="b"] .ed-sp[data-i="own"]'); await e.scrollIntoViewIfNeeded(); return e.boundingBox(); };
  const s0 = await st();
  let b = await target();
  await page.mouse.move(b.x + 30, b.y + 16); await page.mouse.down(); await page.mouse.move(b.x + 30, b.y + 120, { steps: 5 }); await page.mouse.up();
  let s = await st();
  check(s.pick?.key === "b" && s.pick.i === "own" && s.own === s0.own, "a press picks it and moves nothing", s);
  const g = await page.locator(".ed-sp.on .ed-spgrip").boundingBox(), sc = await page.evaluate(() => ED.scale);
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down(); await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + 42 * sc, { steps: 6 });
  const going = await shownH();
  await page.mouse.up();
  s = await st();
  check(Math.abs(s.own - (s0.own + 42)) <= K.snap / 2 + 0.01 && Math.abs(s.own / K.snap - Math.round(s.own / K.snap)) < 0.01 && Math.abs(going - K.trimmed) < 0.5 && Math.abs(await shownH() - K.trimmed) < 0.5,
        "its grip makes it taller, by half lines, trimmed as it goes and after: nothing jumps", [s0.own, s.own, going]);
  await page.click('.ea-props [data-ed="spkind"][data-v="lines"]');
  s = await st();
  const n = (s.own - 2 * K.sp.first) / K.sp.pitch;
  check(s.kind === "lines" && Math.abs(n - Math.round(n)) < 0.01, "Lines rules it as the SQA's papers, a whole number of lines", s);
  const h = s.own;
  await page.keyboard.press("ArrowUp");
  s = await st();
  check(!s.own && s.inner.length === 1 && Math.abs(s.inner[0].y - s0.last) < 0.6 && s.inner[0].h === h && s.inner[0].k === "lines" && Math.abs(s.last - (s0.last + h)) < 0.6 && s.pick?.i === 0,
        "↑ moves it over the last row, what is under it moved down", s);
  await page.keyboard.press("ArrowDown");
  s = await st();
  check(s.own === h && !s.inner.length && Math.abs(s.last - s0.last) < 0.6 && s.pick?.i === "own", "↓ under the last row: the part's own again", s);
  await page.click('[data-ed="add"][data-v="space"]');
  const rows = await rowsOf(page, "q:b"), k = rows.findIndex(r => r.ids.includes(last));
  const p = await inFrame(page, "q:b", 200, (rows[k - 1].bottom + rows[k].vtop) / 2);
  await page.mouse.click(p.x, p.y);
  s = await st();
  check(s.inner.length === 1 && Math.abs(s.inner[0].y - s0.last) < 0.6 && s.inner[0].k === "lines" && Math.abs(s.inner[0].h - (2 * K.sp.first + 2 * K.sp.pitch)) < 0.01 && s.pick?.i === 0 && s.own === h,
        "Add › Answer space puts three ruled lines between the rows clicked, picked", s);
  const step = async (d, n) => { for (let i = 0; i < n; i++) { await apart(page); await page.click(`.ea-props [data-ed="spstep"][data-d="${d}"]`); } };
  for (let round = 0; round < 2; round++) {                 // (no lines: its foot is its top, and it stays put as it grows again)
    await step(-1, 3);
    s = await st();
    check(s.inner[0]?.h === 0 && Math.abs(s.inner[0].y - s0.last) < 0.6 && Math.abs(s.last - s0.last) < 0.6, "a line less, to none: what was under it back up", s);
    await step(1, 3);
    s = await st();
    check(Math.abs(s.inner[0].y - s0.last) < 0.6 && Math.abs(s.last - (s.inner[0].y + s.inner[0].h)) < 0.6, "a line more, from none: the space where it was, what is under it at its foot", s);
  }
  await page.keyboard.press("Delete");
  s = await st();
  check(!s.inner.length && !s.pick && Math.abs(s.last - s0.last) < 0.6, "Delete takes it away, what was under it back up", s);
  b = await target();
  const under = await page.evaluate(() => document.querySelector(".ea-bar").getBoundingClientRect().bottom);   // (in view, under the bars: the space is tall)
  await page.mouse.click(b.x + b.width / 2, Math.max(b.y, under) + 40);
  const to = await obj(page, "q:b", last), tp = await inFrame(page, "q:b", to.x + 20, to.y + 6);
  await apart(page);
  await page.keyboard.down("Shift"); await page.mouse.click(tp.x, tp.y); await page.keyboard.up("Shift");
  s = await st();
  check(s.picks === 1 && s.sels === 1, "Shift adds a text to an answer space picked, both picked", s);
  const undo0 = await page.evaluate(() => ED.undo.length);
  await page.keyboard.press("Delete");
  s = await st();
  check(!s.own && s.last === undefined && await page.evaluate(n => ED.undo.length === n + 1, undo0), "Delete takes the space and the text away, one step", s);
  await page.evaluate(() => { while (ED.undo.length) edUndo(); });
  assert.ok(await page.evaluate(() => !edDirty()), "undo brings the question back as it opened");
});

web("answer spaces across parts: a part's own dragged over another part goes in among its rows; Ctrl+D puts a copy under it; copied, a paste with nothing picked puts it where the pointer is, in another part", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  await page.evaluate(() => frZoomTo(edFrame(), frMid(edFrame()), .5 * PRINT));
  const state = () => page.evaluate(() => Object.fromEntries(["a.i", "b", "c"].map(k => [k, { own: ED.q.parts.find(p => p.label === k).space || 0, inner: (ED.q.pieces[k].spaces || []).map(s => s.h) }])));
  const into = (fk, y) => page.evaluate(([fk, y]) => { const sf = edSurfaceOf({ fk }), r = sf.frames[0].el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + y * sf.s }; }, [fk, y]);
  const was = await state(), h = was["a.i"].own;
  const p = await page.evaluate(() => { const e = [...document.querySelectorAll(".ed-sheet")].find(s => s._sp?.key === "a.i").querySelector(':scope > .ed-spaces > .ed-sp[data-i="own"]');
    e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 12) }; });
  await page.mouse.click(p.x, p.y);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x, p.y + 10, { steps: 3 });
  await page.evaluate(() => document.querySelector('.ed-block[data-key="b"]').scrollIntoView({ block: "center" }));
  const to = await into("q:b", 25);
  await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up();
  let now = await state();
  assert.deepEqual([now["a.i"].own, now.b.inner, now.b.own], [0, [h], was.b.own], "(a)(i)'s space taken from it into (b), among its rows, (b)'s own as it was");
  await page.keyboard.press("Control+d");
  assert.deepEqual((await state()).b.inner, [h, h], "Ctrl+D: a copy under it");
  await page.keyboard.press("Control+c");
  await page.evaluate(() => { ED.spaces = []; edSelect([]); document.querySelector('.ed-block[data-key="c"]').scrollIntoView({ block: "center" }); });
  const c = await into("q:c", 20);
  await page.mouse.move(c.x, c.y);
  await page.keyboard.press("Control+v");
  now = await state();
  assert.deepEqual([now.c.inner, now.c.own, now.b.inner.length], [[h], was.c.own, 2], "pasted into (c) where the pointer is");
});
