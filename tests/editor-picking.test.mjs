// The editor: picking (a click, a click again, Shift, a rectangle, Pick several, the menu), grouping, resizing, moving
// with its snaps and limits, turning, dragging into another part, the page scrolled under a drag, redrawing only what
// changed, the page's view, and touch.
import { web, until, frames, assert } from "./old-site.mjs";
import { edit, things, where, seen, inFrame, picked, obj, words, later, apart, clickTwice, drag, check } from "./ed.mjs";

const at = "higher-physics/browse", clock = true;         // (Higher Physics' questions; the page's clock moved past a double click)

web("picking: a first click picks the figure, its label outlined under the pointer, a click again the label, Esc back up; Shift adds; a rectangle picks what it rounds; Ctrl+G groups, undone", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q4");
  const t = await things(page, "q:stem"), label = t.labels.at(-1);
  const p = await where(page, label);
  await page.mouse.click(p.x, p.y);
  assert.equal(await picked(page), t.figure);
  await page.mouse.move(p.x + 1, p.y);
  assert.equal(await page.evaluate(() => ED.hover?.id), label, "its label outlined");
  await apart(page);
  await page.mouse.click(p.x, p.y);
  assert.equal(await picked(page), label);
  await page.keyboard.press("Escape");
  assert.equal(await picked(page), t.figure);
  await page.keyboard.press("Escape");
  const [a, b] = [await where(page, t.options[0]), await where(page, t.options[1])];
  await page.mouse.click(a.x, a.y);
  await page.keyboard.down("Shift"); await page.mouse.click(b.x, b.y); await page.keyboard.up("Shift");
  assert.equal(await picked(page), t.options.slice(0, 2).join());
  await page.keyboard.press("Escape");
  const top = await where(page, t.options[0], 0, 0), bot = await where(page, t.options.at(-1), 1, 1);
  await page.mouse.move(top.x - 10, top.y - 6); await page.mouse.down(); await page.mouse.move(bot.x + 60, bot.y + 6, { steps: 6 }); await page.mouse.up();
  assert.equal(await picked(page), t.options.join());
  await page.keyboard.press("Control+g");
  assert.deepEqual(await page.evaluate(() => ({ n: ED.sels.length, t: edSelObj()?.t, kids: edSelObj()?.children?.length })), { n: 1, t: "group", kids: t.options.length });
  await page.keyboard.press("Control+z");
  assert.equal(await page.evaluate(() => edObjects("q:stem").filter(o => o.role === "option").length), t.options.length, "undo ungroups them");
  const group = () => page.evaluate(() => { const b = document.querySelector('.ed-props [data-ed="group"]'); return { off: b.disabled, why: b.title, n: ED.sels.length }; });
  await page.evaluate(ids => edSelect(ids.map(id => ({ fk: "q:stem", id }))), t.options.slice(0, 2));
  assert.deepEqual(await group(), { off: false, why: "", n: 2 }, "two options: Group open");
  await page.evaluate(ids => edSelect(ids.map(id => ({ fk: "q:stem", id }))), [t.options[0], label]);   // (the label in the figure: a list apart)
  const g = await group();
  assert.ok(g.off && g.why, "an option and the figure's label: Group greyed, saying why");
  await page.keyboard.press("Control+g");
  assert.equal(await picked(page), [t.options[0], label].join(), "Ctrl+G groups nothing");
});

web("resizing: a corner scales a figure and its text; a text made narrower is broken again to its width, its words as they were, Undo putting its lines back", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q4");
  const t = await things(page, "q:stem");
  let p = await where(page, t.labels.at(-1));
  await page.mouse.click(p.x, p.y);
  const [w0, size0] = await page.evaluate(id => [edSelObj().w, edFind(edObjects("q:stem"), id).size ?? ED.q.style.size], t.labels[0]);
  const se = await page.locator(".ed-h.se").boundingBox();
  await drag(page, { x: se.x + se.width / 2, y: se.y + se.height / 2 }, 60, 30);
  const [w1, size1] = await page.evaluate(id => [edSelObj().w, edFind(edObjects("q:stem"), id).size], t.labels[0]);
  assert.ok(w1 > w0 * 1.1 && size1 > size0, JSON.stringify({ w0, w1, size0, size1 }));
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape");
  const text = t.texts[0], lines = async () => { const o = await obj(page, "q:stem", text); return { breaks: o.paras.flatMap(p => p.runs).filter(r => r.lb).length, words: words(o).replace(/\s+/g, " ").trim(), w: o.w }; };
  const l0 = await lines();
  p = await where(page, text);
  await page.mouse.click(p.x, p.y);
  const e = await page.locator(".ed-h.e").boundingBox();
  await drag(page, { x: e.x + e.width / 2, y: e.y + e.height / 2 }, -150, 0);
  const l1 = await lines();
  assert.ok(l1.w < l0.w - 50 && l1.breaks > l0.breaks && l1.words === l0.words, JSON.stringify([l0, l1]));
  await page.keyboard.press("Control+z");
  assert.equal((await lines()).breaks, l0.breaks);
});

web("copy and paste make a new text of its own; a right click lists everything under the pointer", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q4");
  const t = await things(page, "q:stem");
  let p = await where(page, t.texts[1], 0.2);
  await page.mouse.click(p.x, p.y);
  await page.keyboard.press("Control+c"); await page.keyboard.press("Control+v");
  const pasted = await page.evaluate(() => ED.sels[0]?.id);
  assert.ok(pasted && !t.all.includes(pasted), String(pasted));
  assert.ok(await page.evaluate(id => edObjects("q:stem").some(o => o.id === id), pasted), "in the question");
  await page.keyboard.press("Delete");
  p = await where(page, t.labels.at(-1));
  await page.mouse.click(p.x, p.y, { button: "right" });
  assert.ok(await page.$$eval(".ed-hereitem", els => els.length) >= 2, "the figure and its label listed");
});

web("pasted things go where they are pasted: under what is picked, a question's text into a marking cell fitted to it, the marks beside the lines under it moved down with them; with nothing picked, at the pointer in another part; words copied typing keep their formula; words from elsewhere a new text, $…$ a formula", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const boxes = fk => page.evaluate(fk => edBoxes(edSurfaceOf({ fk })).filter(b => b.fk === fk && b.o.t !== "slot" && b.o.t !== "table").map(b => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h })), fk);
  const clash = (bs, ids) => bs.filter(b => ids.includes(b.id)).flatMap(m => bs.filter(r => !ids.includes(r.id) && Math.min(m.x + m.w, r.x + r.w) - Math.max(m.x, r.x) > 2 && Math.min(m.y + m.h, r.y + r.h) - Math.max(m.y, r.y) > 2).map(r => r.id));
  const sels = () => page.evaluate(() => ED.sels.map(r => r.id));
  const src = await page.evaluate(() => ED.q.pieces["a.i"].objects.find(o => o.t === "text").id);
  let p = await seen(page, src);
  await page.mouse.click(p.x, p.y);
  await page.keyboard.press("Control+c");
  const cell = await page.evaluate(() => { const t = ED.q.ms.b.objects.find(o => o.t === "table"), c = t.cells.find(c => c.r === 0 && c.children?.filter(x => x.t === "text").length > 3);
    const first = c.children.filter(x => x.t === "text").sort((a, b) => a.y - b.y)[0]; return { id: first.id, under: c.children.filter(x => x.t === "text" && x.y > first.y + 5).map(x => x.id) }; });
  const before = await boxes("ms:b");
  p = await seen(page, cell.id);
  await later(page);
  await page.mouse.click(p.x, p.y);
  await page.keyboard.press("Control+v");
  const into = await page.evaluate(() => { const r = ED.sels[0], c = edCellOf(r.fk, r.id), o = edObj(r), [x0, , x1] = edCellBox(c.t, c.c); return { fk: r.fk, fits: o.x >= 0 && x0 + o.x + o.w <= x1 }; });
  const after = await boxes("ms:b"), pasted = await sels(), dy = cell.under.map(id => after.find(b => b.id === id).y - before.find(b => b.id === id).y);
  check(into.fk === "ms:b" && into.fits && !clash(after, pasted).length, "the question's text pasted into the marking cell picked, fitted to it, over nothing", into);
  check(dy.every(d => d > 5 && Math.abs(d - dy[0]) < 1), "what was under it in the cell, each step's mark too, moved down together", dy);
  await page.keyboard.press("Escape");
  const tb = await page.evaluate(() => ED.q.pieces.b.objects.find(o => o.t === "text").id);
  p = await seen(page, tb, 0.5, 1);
  await page.mouse.move(p.x, p.y + 30);
  await page.keyboard.press("Control+v");
  check(await page.evaluate(() => ED.sels[0]?.fk) === "q:b" && !clash(await boxes("q:b"), await sels()).length, "nothing picked: pasted at the pointer, in (b), over nothing");
  const formula = await page.evaluate(() => ED.q.pieces.stem.objects.find(o => o.t === "text" && o.paras.some(p => p.runs.some(r => "tex" in r))).id);
  await page.evaluate(id => txBegin({ fk: "q:stem", id }, null, "all"), formula);
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Escape");
  await page.evaluate(id => txBegin({ fk: "q:b", id }), tb);
  await page.keyboard.press("Control+v");
  await page.keyboard.press("Escape");
  check(await page.evaluate(id => edFind(edObjects("q:b"), id).paras.some(p => p.runs.some(r => "tex" in r)), tb), "words copied typing, pasted into another text: their formula a formula");
  await page.evaluate(() => { const t = document.body.appendChild(document.createElement("textarea")); t.value = "Show that $E = mc^2$ holds."; t.select(); });
  await page.keyboard.press("Control+c");
  await page.evaluate(() => { document.querySelector("body > textarea").remove(); edSelect([]); });
  await page.keyboard.press("Control+v");
  assert.deepEqual(await page.evaluate(() => { const o = edObj(ED.sels[0]); return o && { t: o.t, tex: o.paras[0].runs.filter(r => "tex" in r).map(r => r.tex) }; }), { t: "text", tex: ["E = mc^2"] }, "words from elsewhere: a new text, $…$ in them a formula");
});

web("moving: a drag away and back snaps to where it was printed, a ghost showing it; straight down it stays in line; a move keeps the page's scroll", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q4");
  const text = (await things(page, "q:stem")).texts[0], x = async () => (await obj(page, "q:stem", text)).x;
  let p = await where(page, text, 0.3, 0.3);
  await page.mouse.click(p.x, p.y);
  const x0 = await x();
  await drag(page, p, 40, 25, 5);
  const x1 = await x();
  p = await where(page, text, 0.3, 0.3);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x - 37, p.y - 23, { steps: 6 });
  const ghost = !!(await page.$(".ed-ghost"));
  await page.mouse.up();
  assert.ok(x1 > x0 + 10 && Math.abs(await x() - x0) < 0.01 && ghost, JSON.stringify({ x0, x1, x2: await x(), ghost }));
  p = await where(page, text, 0.3, 0.3);
  await drag(page, p, 3, 60);
  const moved = await obj(page, "q:stem", text);
  assert.ok(Math.abs(moved.x - x0) < 0.01 && moved.y > 20, `in line: ${moved.x} vs ${x0}`);
  await page.keyboard.press("Control+z");
  await edit(page, "modern_2026_p2_q6");
  await page.evaluate(() => { $(".ed-desk").scrollTop = 900; });
  const low = await page.evaluate(() => { for (const sf of ED.surfaces) { const r = sf.el.getBoundingClientRect(), b = edBoxes(sf).find(x => x.parent == null && x.o.t === "text" && r.top + x.y > 250 && r.top + x.y < innerHeight - 100); if (b) return { x: r.left + b.x + 8, y: r.top + b.y + b.h / 2 }; } return null; });
  const y0 = await page.evaluate(() => $(".ed-desk").scrollTop);
  assert.ok(low && y0 > 500, "a text low on the page, scrolled to");
  await page.mouse.click(low.x, low.y);
  await drag(page, low, 30, 4, 4);
  assert.ok(Math.abs(await page.evaluate(() => $(".ed-desk").scrollTop) - y0) < 2, "the scroll kept");
});

web("moving's snaps: the part's letter snaps only after it, on its line; the question's text after its number; a new text let go near there lands after the letter on its line", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const aft = await page.evaluate(() => {
    const fk = "q:b", sf = edSurfaceOf({ fk }), b = edBoxes(sf).find(x => x.fk === fk && x.parent == null && x.o.t === "text"), a = edAfterLabel(fk);
    const fx = sf.frames.find(f => f.fk === fk).el.getBoundingClientRect().left - sf.el.getBoundingClientRect().left;
    const T = edTargets(sf, [b]), letter = t => t.b?.o.t === "slot" && t.b.o.k === "label";
    return { near: a != null && Math.abs(a - ptGrid(ED.q).t[0]) < 3, at: T.xs.some(x => x.col && Math.abs(x.v - (fx + a * sf.s)) < 0.01), letterXs: T.xs.filter(letter).length, letterYs: T.ys.filter(letter).map(t => t.bl ? "line" : "edge") };
  });
  assert.deepEqual(aft, { near: true, at: true, letterXs: 0, letterYs: ["line"] });
  const stem = await page.evaluate(() => {
    const fk = "q:stem", sf = edSurfaceOf({ fk }), objs = ED.q.pieces.stem.objects, n = objs.find(o => o.t === "slot" && o.k === "num");
    const text = objs.filter(o => o.t === "text" && Math.abs(o.y - n.y) < 4).sort((a, b) => a.x - b.x)[0], a = edAfterLabel(fk);
    const b = edBoxes(sf).find(x => x.fk === fk && x.parent == null && x.o.t === "text"), fx = sf.frames.find(f => f.fk === fk).el.getBoundingClientRect().left - sf.el.getBoundingClientRect().left;
    return { text: Math.abs(a - text.x) < 0.05, afterNum: a > n.x, beforePart: a < ptGrid(ED.q).t[0] - 5, at: edTargets(sf, [b]).xs.some(x => x.col && Math.abs(x.v - (fx + a * sf.s)) < 0.01) };
  });
  assert.deepEqual(stem, { text: true, afterNum: true, beforePart: true, at: true });
  const fk = "q:a.i";
  await page.evaluate(fk => { edChange(q => { edObjects(fk, q).push({ id: "onew", t: "text", x: 160, y: 40, w: 150, paras: [{ runs: [{ s: "New words here" }] }] }); }); edSelect([{ fk, id: "onew" }]); edSurfaceOf({ fk }).el.scrollIntoView({ block: "center" }); }, fk);
  await frames(page);
  const d = await page.evaluate(fk => { const sf = edSurfaceOf({ fk }), bs = edBoxes(sf), t = bs.find(x => x.id === "onew"), l = bs.find(x => x.fk === fk && x.o.t === "slot" && x.o.k === "label" && x.o.part === "a.i"), r = sf.el.getBoundingClientRect();
    const ax = sf.frames.find(f => f.fk === fk).el.getBoundingClientRect().left - r.left + edAfterLabel(fk) * sf.s;
    return { x: r.left + t.x + t.w / 2, y: r.top + t.y + t.h / 2, dx: ax + 4 - t.x, dy: l.bl[0] + 4 - t.bl[0] }; }, fk);
  await drag(page, d, d.dx, d.dy, 12);
  const got = await page.evaluate(fk => { const bs = edBoxes(edSurfaceOf({ fk })), t = bs.find(x => x.id === "onew"), l = bs.find(x => x.fk === fk && x.o.t === "slot" && x.o.k === "label" && x.o.part === "a.i");
    return { x: Math.abs(edFind(edObjects(fk), "onew").x - edAfterLabel(fk)) < 0.05, line: Math.abs(t.bl[0] - l.bl[0]) < 0.05 }; }, fk);
  assert.deepEqual(got, { x: true, line: true });
});

web("snapping several things: dragged near where text starts after the part's letter, their left edge goes onto it and the first text's line onto the letter's; no mark is a target", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const ids = await page.evaluate(() => ED.q.pieces.b.objects.filter(o => o.t === "text").sort((a, b) => a.y - b.y).slice(0, 2).map(o => o.id));
  await page.evaluate(ids => edChange(q => { for (const o of q.pieces.b.objects) if (ids.includes(o.id)) { o.x += 40; o.y += 30; } }), ids);   // (moved off the start)
  await page.evaluate(ids => edSelect(ids.map(id => ({ fk: "q:b", id }))), ids);
  const want = await page.evaluate(ids => { const sf = edSurfaceOf({ fk: "q:b" }), bs = edBoxes(sf), fr = sf.frames[0].el.getBoundingClientRect(), base = sf.el.getBoundingClientRect();
    const lbl = bs.find(b => b.fk === "q:b" && b.o.t === "slot" && b.o.k === "label"), top = bs.find(b => b.id === ids[0]), u = edUnion(ids.map(id => bs.find(b => b.id === id)));
    return { dx: fr.left - base.left + edAfterLabel("q:b") * sf.s - u.x, dy: lbl.bl[0] - top.bl[0], marks: edTargets(sf, ids.map(id => bs.find(b => b.id === id))).ys.some(t => t.b?.o.k === "marks") }; }, ids);
  const p = await seen(page, ids[0], 0.3, 0.5);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 30, p.y + 30, { steps: 4 });
  await page.mouse.move(p.x + want.dx + 4, p.y + want.dy - 3, { steps: 6 }); await page.mouse.up();
  const now = await page.evaluate(ids => { const sf = edSurfaceOf({ fk: "q:b" }), bs = edBoxes(sf), lbl = bs.find(b => b.fk === "q:b" && b.o.t === "slot" && b.o.k === "label");
    return { x: edFind(edObjects("q:b"), ids[0]).x, start: edAfterLabel("q:b"), line: Math.abs(bs.find(b => b.id === ids[0]).bl[0] - lbl.bl[0]) }; }, ids);
  check(Math.abs(now.x - now.start) < 0.5 && now.line < 0.5 && !want.marks, "on the start, on the letter's line, no mark a target", { ...now, marks: want.marks });
});

web("a part's letter picked with a text: Delete and Copy take the text, the letter stays", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const pick = () => page.evaluate(() => { const t = ED.q.pieces.b.objects.find(o => o.t === "text"), l = ED.q.pieces.b.objects.find(o => o.t === "slot" && o.k === "label");
    edSelect([{ fk: "q:b", id: t.id }, { fk: "q:b", id: l.id }]); return [t.id, l.id]; });
  const [t, l] = await pick();
  await page.keyboard.press("Control+c");
  assert.deepEqual(await page.evaluate(() => ED.clip?.objs.map(o => o.t)), ["text"], "copied: the text alone");
  await page.keyboard.press("Delete");
  assert.deepEqual(await page.evaluate(([t, l]) => [!!edFind(edObjects("q:b"), t), !!edFind(edObjects("q:b"), l)], [t, l]), [false, true], "deleted: the text, the letter left");
});

web("moving's limits: never wholly off its page, 8 pt of it left on dragged or nudged up, left or right; a table's lines and bars move with it as it is dragged", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  // (the top text of a piece at the top of its page: nothing above it to be dragged into)
  const [fk, id] = await page.evaluate(() => { for (const sf of ED.surfaces) { const fk = sf.frames[0]?.fk, ts = fk?.startsWith("q:") && edObjects(fk).filter(o => o.t === "text" && txHasText(o));
    if (ts?.length) return [fk, ts.sort((a, b) => a.y - b.y)[0].id]; } });
  const edges = id => page.evaluate(([fk, id]) => { const sf = edSurfaceOf({ fk }), b = edBoxOf(sf, { fk, id });
    return { left: b.x / sf.s, right: (b.x + b.w) / sf.s, bottom: (b.y + b.h) / sf.s, w: sf.el.getBoundingClientRect().width / sf.s, on: ED_ON }; }, [fk, id]);
  await page.evaluate(([fk, id]) => edSelect([{ fk, id }]), [fk, id]);
  const o = await obj(page, fk, id), p = await inFrame(page, fk, o.x + 20, o.y + 6);
  await frames(page);
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  await page.mouse.move(p.x, 5, { steps: 10 });             // (as far up as the window goes: past the page's top)
  await page.mouse.up();
  let e = await edges(id);
  assert.ok(Math.abs(e.bottom - e.on) < 1, `dragged up: ${JSON.stringify(e)}`);
  await page.keyboard.press("Shift+ArrowUp"); await page.keyboard.press("Shift+ArrowUp");
  e = await edges(id);
  assert.ok(e.bottom > e.on - 0.5, `nudged up: ${JSON.stringify(e)}`);
  await page.evaluate(() => edNudge(-1, 0, 2000));
  e = await edges(id);
  assert.ok(Math.abs(e.right - e.on) < 1, `nudged left: ${JSON.stringify(e)}`);
  await page.evaluate(() => edNudge(1, 0, 4000));
  e = await edges(id);
  assert.ok(Math.abs(e.w - e.left - e.on) < 1, `and right: ${JSON.stringify(e)}`);
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z"); await page.keyboard.press("Escape");
  const table = await page.evaluate(fk => {                // (a table added in the piece: the one not there before)
    const ids = () => Object.entries(ED.q.pieces).flatMap(([k, p]) => p.objects.filter(o => o.t === "table").map(o => ({ fk: `q:${k}`, id: o.id }))), had = ids().map(r => r.id);
    const sf = edSurfaceOf({ fk }), b = sf.frames.find(f => f.fk === fk).el.getBoundingClientRect();
    edAdd("table", edAddAt(sf, b.left + 200 * sf.s, b.top + 20 * sf.s));
    return ids().find(r => !had.includes(r.id));
  }, fk);
  await page.keyboard.press("Escape");
  await page.evaluate(r => { edSelect([r]); edRefresh(); }, table);
  await frames(page);
  const corner = () => page.evaluate(() => { const c = $(".ed-tbcorner"); return c && [parseFloat(c.style.left), parseFloat(c.style.top)]; });
  const c0 = await corner(), sb = await page.locator(".ed-selbox").boundingBox();
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await page.mouse.down();
  for (let i = 1; i <= 5; i++) await page.mouse.move(sb.x + sb.width / 2 + 8 * i, sb.y + sb.height / 2 + 6 * i);
  const c1 = await corner();
  await page.mouse.up();
  assert.ok(c0 && c1 && Math.abs(c1[0] - c0[0] - 40) < 6 && Math.abs(c1[1] - c0[1] - 30) < 6, JSON.stringify([c0, c1]));
});

web("turning: any angle, by 15° with Shift; near a 15° step it holds, Alt lets it go; a frame holds what a turned figure reaches", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q4");
  const fig = (await things(page, "q:stem")).figure, p = await seen(page, fig);
  await page.mouse.click(p.x, p.y);
  await until(page, () => document.querySelector(".ed-h.rot"));
  // (the handle turned about the figure's centre to an angle: the pointer's place for it)
  const turn = async (deg, key) => {
    const h = await page.evaluate(([fig, deg]) => { const r = $(".ed-h.rot").getBoundingClientRect(), b = edBoxOf(edSurfaceOf({ fk: "q:stem" }), { fk: "q:stem", id: fig }), s = edSurfaceOf({ fk: "q:stem" }).el.getBoundingClientRect();
      const c = [s.left + b.x + b.w / 2, s.top + b.y + b.h / 2], h = [r.left + r.width / 2, r.top + r.height / 2], d = Math.hypot(h[0] - c[0], h[1] - c[1]), a0 = Math.atan2(h[1] - c[1], h[0] - c[0]), a = a0 + deg * Math.PI / 180;
      return { from: h, to: [c[0] + d * Math.cos(a), c[1] + d * Math.sin(a)] }; }, [fig, deg]);
    await page.mouse.move(...h.from); await page.mouse.down();
    if (key) await page.keyboard.down(key);
    await page.mouse.move(...h.to, { steps: 4 });
    if (key) await page.keyboard.up(key);
    const rot = (await obj(page, "q:stem", fig)).rot ?? 0;
    await page.mouse.up();
    await page.keyboard.press("Control+z");
    return rot;
  };
  const hold = await page.evaluate(() => ED_TURN_HOLD);
  const free = await turn(22), shifted = await turn(22, "Shift"), held = await turn(30 + hold / 2), bare = await turn(30 + hold / 2, "Alt");
  assert.ok(Math.abs(free - 22) < 1 && free % 15 !== 0, `any angle: ${free}`);
  assert.ok(shifted % 15 === 0 && shifted !== 0, `by 15° with Shift: ${shifted}`);
  assert.equal(held, 30, "held at the step");
  assert.ok(Math.abs(bare - (30 + hold / 2)) < 1, `Alt lets it go: ${bare}`);
  const drawn = await page.evaluate(fig => { const o = edFind(edObjects("q:stem"), fig);
    return { plain: CORE.frame.frameHeight({ objects: [{ ...o, rot: 0, y: 0 }] }, ED.q.style), tall: CORE.frame.frameHeight({ objects: [{ ...o, rot: 90, y: 0 }] }, ED.q.style), w: o.w, h: o.h }; }, fig);
  assert.ok(Math.abs(drawn.tall - (drawn.h + drawn.w) / 2) < 0.01 && Math.abs(drawn.plain - drawn.h) < 0.01, JSON.stringify(drawn));
});

web("dragging: over another part a thing goes into it, still picked, undone as one step; a marking cell's text over the next part's question goes into that question", { at, clock }, async page => {
  await edit(page, "modern_2025_p2_q4");
  const id = await page.evaluate(() => edBoxes(edSurfaceOf({ fk: "q:a" })).find(x => x.fk === "q:a" && x.o.t === "text" && x.w > 40).id);
  const into = (fk, from, ms) => page.evaluate(([fk, from, ms]) => { const r = edSurfaceOf({ fk }).el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.min(r.top + (ms ? 20 : 30), innerHeight - 60) }; }, [fk, from, ms]);
  const parts = (id, fks) => page.evaluate(([id, fks]) => fks.filter(fk => edFind(edObjects(fk), id)), [id, fks]);
  let p = await seen(page, id);
  await page.mouse.click(p.x, p.y);
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  const to = await into("q:b");
  await page.mouse.move(to.x, to.y, { steps: 4 });
  const lit = await page.evaluate(() => edSurfaceOf({ fk: "q:b" }).el.classList.contains("ed-dropto"));
  await page.mouse.up();
  assert.ok(lit, "the part lit as it goes over");
  assert.deepEqual(await parts(id, ["q:a", "q:b"]), ["q:b"]);
  assert.ok(await page.evaluate(id => ED.sels[0]?.id === id && ED.sels[0].fk === "q:b" && ED.part === "b", id), "still picked, in its new part");
  await page.keyboard.press("Control+z");
  assert.deepEqual(await parts(id, ["q:a", "q:b"]), ["q:a"]);
  const cell = await page.evaluate(() => edBoxes(edSurfaceOf({ fk: "ms:a" })).find(x => x.fk === "ms:a" && x.o.t === "text").id);
  await later(page);
  p = await seen(page, cell);
  await page.mouse.click(p.x, p.y);
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  const over = await into("q:b", null, true);
  await page.mouse.move(over.x, over.y, { steps: 4 });
  const litQ = await page.evaluate(() => edSurfaceOf({ fk: "q:b" }).el.classList.contains("ed-dropto"));
  await page.mouse.up();
  assert.ok(litQ, "the question lit");
  assert.deepEqual(await parts(cell, ["ms:a", "ms:b", "q:b"]), ["q:b"]);
});

web("dragging between the question and its marking and through a piece's table: a question's text over its marking goes into the cell under the pointer, narrowed to it; over another piece's table, into the cell under the pointer; out of the table onto the piece; a piece's text into its table's cell, inside it", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  await page.evaluate(() => frZoomTo(edFrame(), frMid(edFrame()), .5 * PRINT));
  const loc = id => page.evaluate(id => { for (const [fk] of edFramesOf(ED.q)) { const o = edFind(edObjects(fk), id); if (o) { const c = edCellOf(fk, id), b = c && edCellBox(c.t, c.c); return { fk, cell: c ? [c.c.r, c.c.c] : null, inside: !c || (o.x >= 0 && b[0] + o.x + o.w <= b[2] + 0.5) }; } } return null; }, id);
  const move = async (from, to) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 10 }); await page.mouse.up(); await frames(page); };
  const src = await page.evaluate(() => ED.q.pieces["a.i"].objects.find(o => o.t === "text").id);
  const guide = await page.evaluate(() => ED.q.ms["a.i"].objects.find(o => o.t === "table").cells.find(c => c.r === 0 && c.c === 5).children[0].id);
  let p = await seen(page, src);
  await page.mouse.click(p.x, p.y);
  await move(p, await where(page, guide, 0.5, 1.5));
  assert.deepEqual(await loc(src), { fk: "ms:a.i", cell: [0, 5], inside: true }, "into its marking's cell under the pointer, narrowed to it");
  const cellText = await page.evaluate(() => ED.q.pieces["a.ii"].objects.find(o => o.t === "table").cells.find(c => c.r === 1 && c.c === 1).children[0].id);
  await move(await seen(page, src), await where(page, cellText, 0.5, 1.2));
  assert.deepEqual(await loc(src), { fk: "q:a.ii", cell: [1, 1], inside: true }, "into the next part's table, the cell under the pointer");
  const foot = await page.evaluate(() => ED.q.pieces["a.ii"].objects.filter(o => o.t === "text").sort((a, b) => b.y - a.y)[0].id);
  await move(await seen(page, src), await where(page, foot, 0.3, 2));
  assert.deepEqual(await loc(src), { fk: "q:a.ii", cell: null, inside: true }, "out of the table onto the piece");
  const own = await page.evaluate(() => ED.q.pieces["a.ii"].objects.filter(o => o.t === "text").sort((a, b) => a.y - b.y)[1].id);
  await later(page);
  p = await seen(page, own);
  await page.mouse.click(p.x, p.y);
  await move(p, await where(page, cellText, 0.5, 1.2));
  assert.deepEqual(await loc(own), { fk: "q:a.ii", cell: [1, 1], inside: true }, "a piece's own text into its table's cell, inside it");
});

web("several things dragged into a short part go in as a paste does: it grows round them, nothing over another; a piece keeps the room under its lowest thing, deleted or moved up; a mark dragged off its column snaps back from far", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  await page.evaluate(() => frZoomTo(edFrame(), frMid(edFrame()), .5 * PRINT));
  const c = await things(page, "q:c"), d = await things(page, "q:d"), h = () => page.evaluate(() => [ED.q.pieces.stem.h, ED.q.pieces.d.h]), [s0, d0] = await h();
  const boxes = fk => page.evaluate(fk => edBoxes(edSurfaceOf({ fk })).filter(b => b.fk === fk && b.o.t !== "slot" && b.parent == null).map(b => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h })), fk);
  const over = bs => bs.flatMap(m => bs.filter(r => r !== m && Math.min(m.x + m.w, r.x + r.w) - Math.max(m.x, r.x) > 2 && Math.min(m.y + m.h, r.y + r.h) - Math.max(m.y, r.y) > 2).map(r => [m.id, r.id]));
  await page.evaluate(ids => edSelect(ids.map(id => ({ fk: "q:c", id }))), [...c.texts, c.figure]);
  const p = await seen(page, c.figure), to = await where(page, d.texts[0], 0.5, 1);
  await drag(page, p, to.x - p.x, to.y + 5 - p.y, 12);
  const into = await boxes("q:d");
  check([...c.texts, c.figure].every(id => into.some(b => b.id === id)) && !over(into).length, "all in (d), nothing over another", over(into));
  await page.evaluate(() => { const ts = ED.q.pieces.stem.objects.filter(o => o.t === "text"); edSelect([{ fk: "q:stem", id: ts.at(-1).id }]); edDelete(); });
  const [s1, d1] = await h();
  check(d1 - d0 > 150 && s0 - s1 > 15 && s1 > 20, "(d) grown round them; the question's text up to its first text's foot", [s0, s1, d0, d1]);
  const b = await things(page, "q:b"), b0 = await page.evaluate(() => ED.q.pieces.b.h);
  await page.evaluate(ids => edSelect(ids.map(id => ({ fk: "q:b", id }))), [b.texts.at(-1), b.slots.marks]);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowUp");
  check(Math.abs(b0 - 20 - await page.evaluate(() => ED.q.pieces.b.h)) < 0.05, "(b)'s last line and its mark moved up 20 pt: (b) as much shorter", [b0, await page.evaluate(() => ED.q.pieces.b.h)]);
  const marks = d.slots.marks, x0 = (await obj(page, "q:d", marks)).x;
  await later(page);
  const m = await seen(page, marks);
  await page.mouse.click(m.x, m.y);
  await drag(page, m, -14, 10, 8);
  check(Math.abs((await obj(page, "q:d", marks)).x - x0) < 0.05, "the mark back on its column", await obj(page, "q:d", marks));
});

web("a marking row's things dragged into another's keep their columns and widths, its mark picked with them staying in its own row, which is a line high left with no text", { at: "higher-computing-science/browse", clock, viewport: { width: 1280, height: 1500 } }, async page => {
  await edit(page, "modern_2026_p1_q19");
  await page.evaluate(() => frZoomTo(edFrame(), frMid(edFrame()), .5 * PRINT));
  const cells = k => page.evaluate(k => Object.fromEntries(ED.q.ms[k].objects[0].cells.flatMap(c => (c.children || []).map(o => [o.id, { c: c.c, w: o.w }]))), k);
  const c0 = await cells("c"), texts = Object.keys(c0).filter(id => c0[id].w), marks = Object.keys(c0).find(id => !c0[id].w && c0[id].c === 4);
  check(new Set(texts.map(id => c0[id].c)).size === 2, "row (c) has texts in two columns", c0);
  await page.evaluate(ids => edSelect(ids.map(id => ({ fk: "ms:c", id }))), [...texts, marks]);
  const b0 = await cells("b"), last = Object.keys(b0).filter(id => b0[id].c === 3).at(-1);
  await seen(page, last);
  const p = await where(page, texts.find(id => c0[id].c === 3)), to = await where(page, last, 0.5, 1);
  await drag(page, p, to.x - p.x, to.y + 3 - p.y, 12);
  const b1 = await cells("b"), c1 = await cells("c"), st = await page.evaluate(() => ED.q.ms_style);
  check(texts.every(id => b1[id]?.c === c0[id].c && b1[id].w === c0[id].w), "each text in (b) in its own column, as wide as it was", b1);
  check(c1[marks]?.c === 4 && !texts.some(id => c1[id]), "the mark back in (c)", c1);
  const row = await page.evaluate(() => ED.q.ms.c.objects[0].rows[0]);
  check(Math.abs(row - (st.size * (st.lf || 1.2) + 2 * 4.3)) < 0.05, "(c) a line high", row);
});

web("dragging with the page scrolled under it: the thing stays with the pointer; near the screen's foot the page scrolls by itself; an undo off the screen scrolls to what changed", { at, clock }, async page => {
  await edit(page, "modern_2025_p2_q4");
  const id = await page.evaluate(() => edBoxes(edSurfaceOf({ fk: "q:a" })).find(x => x.fk === "q:a" && x.o.t === "text" && x.w > 40).id);
  const top = () => page.evaluate(id => edSurfaceOf({ fk: "q:a" }).frames[0].el.querySelector(`[data-id="${id}"]`).getBoundingClientRect().top, id);
  const p = await seen(page, id);
  await page.mouse.click(p.x, p.y);
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  await page.mouse.move(p.x + 30, p.y + 10, { steps: 3 });
  const t0 = await top();
  await page.mouse.wheel(0, 120);
  await until(page, () => true);
  await frames(page);
  assert.ok(Math.abs(await top() - t0) < 2, `with the pointer: ${t0} ${await top()}`);
  const y0 = await page.evaluate(() => $(".ed-desk").scrollTop), foot = await page.evaluate(() => innerHeight - 5);
  await page.mouse.move(p.x + 30, foot, { steps: 2 });
  const t1 = await top();
  await page.clock.runFor(400);                              // (the edge's scroll goes on with the frames)
  await frames(page);
  assert.ok(await page.evaluate(() => $(".ed-desk").scrollTop) > y0 && Math.abs(await top() - t1) < 40, `scrolled: ${y0} -> ${await page.evaluate(() => $(".ed-desk").scrollTop)}`);
  await page.mouse.move(p.x, p.y); await page.keyboard.press("Escape"); await page.mouse.up();
  if (await page.evaluate(() => ED.undo.length)) await page.keyboard.press("Control+z");
  await later(page);
  const u = await seen(page, id);
  await page.mouse.click(u.x, u.y);
  await page.keyboard.press("ArrowRight");
  await page.evaluate(() => { $(".ed-desk").scrollTop = 1e6; });
  await page.keyboard.press("Control+z");
  await frames(page);
  const shown = await where(page, id);
  assert.ok(shown.y > 100 && shown.y < await page.evaluate(() => innerHeight), JSON.stringify(shown));
});

web("redraw: a nudge draws again only its own sheet, its undo too, the thing back; a drag given up puts it back; a part's new marks drawn", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q7");
  const r = await page.evaluate(() => {
    const els = () => ED.surfaces.map(sf => sf.el);
    const k = ED.surfaces.findIndex(sf => sf.frames.some(f => f.fk.startsWith("q:") && ED.q.pieces[f.fk.slice(2)].objects.some(o => o.t === "text")));
    const fk = ED.surfaces[k].frames.find(f => f.fk.startsWith("q:")).fk, o = ED.q.pieces[fk.slice(2)].objects.find(x => x.t === "text");
    const at = () => ED.surfaces[k].frames.find(f => f.fk === fk).el.querySelector(`[data-id="${o.id}"]`).style.left;
    const kept = (a, b) => a.filter((el, i) => i !== k && el === b[i]).length;
    const e0 = els(), x0 = at();
    ED.sels = [{ fk, id: o.id }];
    edNudge(1, 0, 5);
    const e1 = els(), x1 = at();
    edUndo();
    const e2 = els(), x2 = at();
    const p = { sf: ED.surfaces[k] };                        // (a drag the browser took for a scroll: nothing moved, the thing back)
    edDragStart(p); edDragMove(p, { shiftKey: false, altKey: false }, 40 * p.sf.s, 0);
    const x3 = at();
    edRefresh();
    const x4 = at();
    const part = ED.q.parts.find(x => x.marks && ED.q.pieces[x.label]), m = part.marks;
    edChange(q => { q.parts.find(x => x.label === part.label).marks = m + 1; });
    return { n: e0.length, others1: kept(e1, e0) === e0.length - 1, own1: e1[k] !== e0[k], moved: x1 !== x0, others2: kept(e2, e1) === e0.length - 1, own2: e2[k] !== e1[k], back: x2 === x0,
             dragged: x3 !== x0, given: x4 === x0, named: new RegExp(`\\b${m + 1}\\b`).test($(`.ed-block[data-key="${part.label}"] .ed-plabel`)?.textContent || "") };   // (its new marks shown)
  });
  assert.ok(r.n > 1, `${r.n} sheets`);
  assert.deepEqual({ ...r, n: 0 }, { n: 0, others1: true, own1: true, moved: true, others2: true, own2: true, back: true, dragged: true, given: true, named: true });
});

web("the page's view: Ctrl and the wheel zoom about the pointer, the page scrolled across in its pane, clear of the panel", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const sh = page.locator('.ed-block[data-key="b"] > .ed-sheet');
  await sh.scrollIntoViewIfNeeded();
  const b = await sh.boundingBox(), top = Math.max(b.y, await page.evaluate(() => $(".ea-bar").getBoundingClientRect().bottom));
  const px = b.x + b.width * 0.4, py = top + 80, z0 = await page.evaluate(() => ED.scale);
  await page.mouse.move(px, py);
  await page.keyboard.down("Control"); for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100); await page.keyboard.up("Control");
  await page.clock.runFor(300);                              // (the wheel's zoom made once it rests)
  await until(page, z => ED.scale > z * 2, z0, "zoomed");
  await frames(page);
  const b2 = await sh.boundingBox(), off = [b2.x + (px - b.x) * b2.width / b.width - px, b2.y + (py - b.y) * b2.width / b.width - py];
  assert.ok(Math.abs(off[0]) < 3 && Math.abs(off[1]) < 3, `about the pointer: ${off}`);
  assert.deepEqual(await page.evaluate(() => { const d = $(".ed-desk"), r = d.getBoundingClientRect(), side = $(".ea-side").getBoundingClientRect();
    return { across: d.scrollWidth > d.clientWidth, clear: side.left >= r.right, clip: getComputedStyle(d).overflowX }; }), { across: true, clear: true, clip: "auto" });
});

web("touch: no site bar, the editor's own at the top; a tap picks the figure, a second its label; a short text's handles outside it; a part's row's tools clear of its label and marks", { at, clock, touch: true, viewport: { width: 820, height: 1180 } }, async page => {
  await edit(page, "modern_2025_p1_q4");
  assert.deepEqual(await page.evaluate(() => ({ site: !!$("#navbar").offsetHeight, top: Math.round($(".ea-bar")?.getBoundingClientRect().top ?? -1) })), { site: false, top: 0 });
  const t = await things(page, "q:stem"), short = t.labels[0];           // ("not to scale": a short text, a handle each side)
  const p = await where(page, t.labels.at(-1));
  await page.touchscreen.tap(p.x, p.y);
  assert.equal(await picked(page), t.figure);
  await apart(page);
  await page.touchscreen.tap(p.x, p.y);
  assert.equal(await picked(page), t.labels.at(-1));
  await apart(page);
  const q = await where(page, short);
  await page.touchscreen.tap(q.x, q.y);                      // (inside the figure already: a tap picks another of its labels)
  assert.equal(await picked(page), short);
  const grabbed = await page.evaluate(id => {
    const sf = ED.surfaces.find(s => edBoxes(s).some(b => b.id === id)), b = edBoxes(sf).find(x => x.id === id), r = sf.el.getBoundingClientRect(), y = r.top + b.y + b.h / 2;
    const xs = Array.from({ length: Math.floor(b.w) - 1 }, (_, k) => r.left + b.x + 1 + k);
    return { handles: $$(".ed-h.e, .ed-h.w").length, inside: xs.filter(x => document.elementFromPoint(x, y)?.closest(".ed-h")).length };
  }, short);
  assert.ok(grabbed.handles > 0 && !grabbed.inside, JSON.stringify(grabbed));
  await edit(page, "modern_2026_p2_q6");
  await page.locator(".ea-propsbtn").tap();                  // (upright, the panels open from Details)
  await until(page, () => Math.abs($(".ea-side").getBoundingClientRect().right - innerWidth) < 1, null, "the panels open");
  await page.locator(".ed-orow[data-k] .ed-olbl").nth(1).tap();
  const row = await page.evaluate(() => {
    const row = $('.ed-orow[aria-selected="true"][data-k]'), acts = $(".ed-oacts", row), a = acts.getBoundingClientRect();
    const under = el => { const b = el.getBoundingClientRect(); return b.right > a.left && b.left < a.right; };
    return [".ed-olbl", ".ed-omarks"].filter(s => under($(s, row)));
  });
  assert.deepEqual(row, [], "a part's row's tools clear of its label and marks");
});

web("touch: the formula editor fills the page's room from the editor's bar to the keyboard; the site bar back on leaving; a phone's editor asks for a bigger screen", { at, clock, touch: true, viewport: { width: 820, height: 1180 } }, async (page, { ctx }) => {
  await edit(page, "modern_2025_p1_q25");
  const f = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.parent == null && b.o.t === "text" && edKind(b.o) === "Formula") return b.id; });
  const p = await seen(page, f);
  await page.touchscreen.tap(p.x, p.y); await apart(page); await page.touchscreen.tap(p.x, p.y);
  await until(page, () => document.querySelector(".ed-fx math-field") && window.mathVirtualKeyboard?.visible, null, "the formula editor and its keyboard");
  await frames(page);
  const dock = await page.evaluate(() => { const p = $(".ed-fxpop").getBoundingClientRect(), bar = $(".ea-bar").getBoundingClientRect().bottom;
    const kb = Math.min(innerHeight - mathVirtualKeyboard.boundingRect.height, visualViewport.offsetTop + visualViewport.height);   // (where the keyboard
    return { left: p.left, width: Math.round(p.width), screen: innerWidth, top: Math.round(p.top - bar), gap: Math.round(kb - p.bottom) }; });   //  stands once slid up)
  assert.ok(dock.left === 8 && dock.width === dock.screen - 16 && dock.top >= 0 && dock.top <= 12 && dock.gap >= 0 && dock.gap <= 12, JSON.stringify(dock));
  await page.click('[data-fx="cancel"]');
  await page.evaluate(() => go("browse"));
  await until(page, () => document.querySelector(".card") && document.querySelector("#navbar").offsetHeight > 0, null, "the site bar back");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.evaluate(() => loadEditor().then(() => editQuestion("modern_2025_p1_q4")));
  await until(page, () => document.querySelector('.main .empty [data-act="back"]'), null, "a phone: a bigger screen asked for");
});
