// The editor's typing: a text clicked again typed in, Enter, undo, the decimal point a paper prints, the symbols, the
// compact bar, formulas in a line as one character, a piece growing to hold what is typed; undo and redo while
// typing; the typing aids ("x10^"), a bold word typed over, a click while typing, a new size, a toast's Undo, a
// marking row's cells emptied, Ctrl+S with a field typed in; the hidden settings typed in as drawn; ↑ and ↓; a line
// with a tall formula, and an underline, as the page draws them.
import { web, frames, assert } from "./site.mjs";
import { edit, where, seen, picked, obj, words, later, apart, clickTwice, textIn, check, status, mine, until, soon } from "./ed.mjs";

const at = "higher-physics/browse", clock = true;
const text = async (page, ref) => words(await obj(page, ref.fk, ref.id));

web("typing: a picked text clicked again is typed in; typed, Backspace, Enter, undo; a 2025 paper's decimal point a \".\"; the symbols' ⇌; Esc ends it, the text still picked", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q4");
  const t = await textIn(page, "q:stem"), before = await text(page, t);
  await clickTwice(page, await where(page, t.id, 0.02, 0.1));
  assert.ok(await page.evaluate(() => !!ET && !!ET.ce), "a picked text clicked again is typed in");
  await page.evaluate(() => { ET.a = ET.f = { p: 0, i: 0 }; txDraw(); });
  await page.keyboard.type("Hello ");
  assert.equal(await text(page, t), "Hello " + before, "typed at the start");
  for (let k = 0; k < 6; k++) await page.keyboard.press("Backspace");
  assert.equal(await text(page, t), before, "Backspace takes it out again");
  const paras = (await obj(page, t.fk, t.id)).paras.length;
  await page.keyboard.type("x");
  await page.keyboard.press("Enter");
  assert.equal((await obj(page, t.fk, t.id)).paras.length, paras + 1, "Enter starts a paragraph");
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
  assert.equal(await text(page, t), before, "undo puts it back");
  await page.evaluate(() => { const o = txObj(); ET.a = ET.f = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) }; txDraw(); });
  await page.keyboard.type(" 3.5");
  assert.equal((await text(page, t)).slice(-4), " 3.5", "a 2025 paper's decimal point stays \".\"");
  await page.click('[data-tx="sym"]');
  await page.click('.ed-sympop .ed-sym[data-v="⇌"]');
  assert.equal((await text(page, t)).slice(-1), "⇌", "the symbols' reactions row puts ⇌ in, as text");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape");
  assert.ok(await page.evaluate(() => ET) === null && await picked(page) === t.id, "Esc ends the typing, the text still picked");
});

web("typing: a 2015 paper's decimal point is \"·\"; words highlighted bring the compact bar, its B bold; a formula is one character to ←, Shift+→ and Delete, the caret before one starting the text in a character of no width; the piece grows to hold lines typed past its foot, and undone is as tall as it was", { at, clock }, async page => {
  await edit(page, "revised_higher_2015_p1_q30");
  const t = await page.evaluate(() => { const sf = ED.surfaces[0], b = edBoxes(sf).find(x => x.parent == null && x.o.t === "text" && edKind(x.o) === "Text"); return b && { fk: b.fk, id: b.id }; });
  await page.evaluate(t => txBegin(t, null), t);
  await page.keyboard.type(" 3.5");
  assert.equal((await text(page, t)).replace(/¶/g, "").slice(-4), " 3·5", "a 2015 paper's decimal point is \"·\"");
  await page.evaluate(() => { ET.a = { p: 0, i: 0 }; ET.f = { p: 0, i: 4 }; txDraw(); });
  assert.ok(await soon(page, () => document.querySelector(".ed-selbar")?.checkVisibility()), "words highlighted bring the compact bar");
  assert.equal(await page.evaluate(() => $$(".ed-selbar [data-txq]").map(b => b.getAttribute("aria-label")).join()), "Bold,Italic,Underline,Superscript,Subscript", "the compact bar names its tools");
  await page.click('.ed-selbar [data-txq="b"]');
  assert.deepEqual(await page.evaluate(t => { const r = edFind(edObjects(t.fk), t.id).paras[0].runs[0]; return { b: !!r.b, n: r.s.length, kept: !txCollapsed() }; }, t), { b: true, n: 4, kept: true }, "its B makes them bold, still highlighted");
  // a formula is one character: ← reaches the place before one that starts the text, typed there; Shift+→ selects and lights it
  await page.evaluate(() => { const o = txObj(), r = o.paras[0].runs; r.unshift({ tex: "x" }, { s: "a" }); ET.a = ET.f = { p: 0, i: 2 }; txCeRender(); });
  const placed = [];
  for (let k = 0; k < 3; k++) { await page.keyboard.press("ArrowLeft"); placed.push(await page.evaluate(() => ET.f.i)); }
  assert.deepEqual(placed, [1, 0, 0], "← goes over a formula to the text's very start");
  await page.keyboard.type("Z");
  const typedBefore = await page.evaluate(t => edFind(edObjects(t.fk), t.id).paras[0].runs.slice(0, 2), t);
  check(typedBefore[0].s === "Z" && typedBefore[1].tex === "x", "what is typed there goes before the formula", typedBefore);
  await page.keyboard.press("Shift+ArrowRight");
  assert.deepEqual(await page.evaluate(() => ({ a: ET.a.i, f: ET.f.i, lit: document.querySelectorAll(".ed-cemon").length })), { a: 1, f: 2, lit: 1 }, "Shift+→ selects a formula, lit");
  // a caret before a formula starting the text stands in a character of no width; its edge's click puts it there, its middle's opens it
  await page.evaluate(() => { const o = txObj(); o.paras[0].runs.unshift({ tex: "y" }); ET.a = ET.f = { p: 0, i: 0 }; txCeRender(); });
  const guard = await page.evaluate(() => { const sel = getSelection(), z = $(".ed-cez"); return { in: sel.focusNode.parentElement === z, narrow: z.getBoundingClientRect().width < 0.01, at: txCePos(sel.focusNode, sel.focusOffset).i }; });
  assert.deepEqual(guard, { in: true, narrow: true, at: 0 }, "the caret before a formula stands in a character of no width");
  const edgeL = await page.evaluate(() => { ET.a = ET.f = { p: 0, i: 3 }; txDraw(); const r = $(".ed-cem").getBoundingClientRect(); return { x: r.left - 2, y: r.top - 3 }; });
  await page.mouse.click(edgeL.x, edgeL.y);
  assert.ok(await page.evaluate(() => ET?.f.i === 0 && !FX), "a click on a starting formula's edge puts the caret before it");
  await apart(page);
  const middle = await page.evaluate(() => { const r = $(".ed-cem > i").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(middle.x, middle.y);
  assert.ok(await page.evaluate(() => !!FX), "a click on a formula's middle still opens it");
  await page.evaluate(() => { edPopClose(); ET.a = ET.f = { p: 0, i: 0 }; txRefocus(); txDraw(); });
  await page.keyboard.press("Delete");
  await page.evaluate(() => { const { atoms } = txAtoms(txObj().paras[0]); ET.a = { p: 0, i: atoms.findIndex(a => a.tex === "x") }; ET.f = { p: 0, i: ET.a.i + 1 }; txDraw(); });
  await page.keyboard.press("Delete");
  assert.ok(await page.evaluate(t => !edFind(edObjects(t.fk), t.id).paras[0].runs.some(r => r.tex === "x"), t), "Delete takes the selected formula away");
  // lines typed past the piece's foot: the piece grows to hold them, and undo takes it back
  const tall = () => page.evaluate(t => { const sf = edSurfaceOf(t), r = sf.el.getBoundingClientRect(), b = edBoxOf(sf, t); return { sheet: r.height, foot: b.y + b.h }; }, t);
  const was = await tall();
  await page.evaluate(() => { const o = txObj(); ET.a = ET.f = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) }; txDraw(); });
  for (let k = 0; k < 15; k++) { await page.keyboard.press("Enter"); await page.keyboard.type("x"); }
  const grown = await tall();
  check(grown.sheet > was.sheet && grown.foot <= grown.sheet, "the piece grows to hold lines typed past its foot", [was, grown]);
  for (let k = 0; k < 40 && (await tall()).sheet > was.sheet; k++) await page.keyboard.press("Control+z");
  check(Math.abs((await tall()).sheet - was.sheet) < 1, "undone, the piece is as tall as it was", [was, await tall()]);
});

web("undo while typing: Ctrl+Z with the focus off the text takes the words back and the focus returns, then what came before; redo the same; a new text an undo left empty goes when typing ends, redo bringing its words; the bar's Undo past the text's adding ends the typing", { at, clock }, async page => {
  await edit(page, "modern_2025_p2_q4");
  const state = () => page.evaluate(() => ({ typing: !!ET, focus: document.activeElement === ET?.ce, words: ET ? txObj().paras[0].runs.map(r => r.s || "").join("") : null }));
  const id = await page.evaluate(() => edBoxes(edSurfaceOf({ fk: "q:a" })).find(x => x.fk === "q:a" && x.o.t === "text" && x.w > 40).id);
  const x0 = async () => (await obj(page, "q:a", id)).x;
  let p = await seen(page, id);
  const start = await x0();
  await page.mouse.click(p.x, p.y); await apart(page);
  await page.keyboard.press("ArrowRight"); await later(page);
  p = await seen(page, id);
  await page.mouse.click(p.x, p.y);
  await until(page, () => ET, null, "typing in it");
  const plain = (await state()).words;
  await page.keyboard.type("ab");
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("Control+z");
  assert.deepEqual(await state(), { typing: true, focus: true, words: plain }, "typing, the focus off the text, Ctrl+Z takes the words back and the focus returns");
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("Control+z");
  assert.equal(await x0(), start, "and again, what came before the typing");
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("Control+y"); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press("Control+Shift+z");
  const s = await state();
  check(s.words !== plain && s.words.includes("ab"), "redo: the same, the focus off the text", s);
  await page.keyboard.press("Escape");
  const place = await page.evaluate(() => { edArm("text"); const r = edSurfaceOf({ fk: "q:a" }).frames.find(f => f.fk === "q:a").el.getBoundingClientRect(); return { x: r.left + 60, y: r.top + r.height - 5 }; });
  await page.mouse.click(place.x, place.y);
  await until(page, () => ET, null, "the new text typed in");
  const fresh = await page.evaluate(() => ET.ref.id), has = async () => { const o = await obj(page, "q:a", fresh); return o ? o.paras[0].runs.map(r => r.s || "").join("") : null; };
  await page.keyboard.press("Control+a"); await page.keyboard.press("Backspace"); await later(page);
  await page.keyboard.type("words"); await later(page);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape");
  assert.equal(await has(), null, "a text an undo left empty goes when typing ends");
  await page.keyboard.press("Control+Shift+z");
  assert.equal(await has(), "words", "redo: its words come back all the same");
  await page.keyboard.press("Control+z");
  assert.equal(await has(), null, "undo: and go again");
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
  assert.ok(await has() === null && await page.evaluate(() => !ET), "back past the text's adding, nothing typed in");
  await page.keyboard.press("Control+Shift+z"); await page.keyboard.press("Control+Shift+z");
  await clickTwice(page, await seen(page, fresh));
  await until(page, () => ET, null, "typing in it again");
  await page.keyboard.press("Control+End"); await page.keyboard.type(" longer");
  await page.click('[data-tx="undo"]');
  const shorter = await state();
  check(shorter.typing && shorter.words === await has(), "the bar's Undo while typing, the caret kept in the shorter text", shorter);
  for (let i = 0; i < 6 && await page.evaluate(() => !!ET); i++) await page.click('[data-tx="undo"]');
  assert.ok(await page.evaluate(() => !ET && !$(".ed-ce")) && await has() === null, "the bar's Undo past the text's adding ends the typing, nothing left typed in");
});

web("the typing aids: \"x10^\" typed writes × 10 and raises the power, always on; typing over a bold word keeps it bold; a click while typing picks at once; a new size re-breaks the lines; a toast's Undo leaves a later change alone", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q4");
  const t = await textIn(page, "q:stem", o => o.paras.some(p => p.runs.some(r => r.b && /four/.test(r.s || ""))));
  const runs = async () => (await obj(page, t.fk, t.id)).paras.flatMap(p => p.runs);
  await page.evaluate(t => { txBegin(t, null); const o = txObj(); ET.a = ET.f = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) }; txDraw(); }, t);
  await page.keyboard.type(" 4 x10^6 m");
  let r = await runs();
  const sup = r.findIndex(x => x.sup && x.s === "6");
  check(sup > 0 && /4 × 10$/.test(r[sup - 1].s || ""), "x10^ writes × 10 and raises the power", r.slice(-4));
  assert.ok(!await page.$('[data-tx="aids"]'), "the typing aids are always on, no switch for them");
  const four = await page.evaluate(() => { const o = txObj(); for (let p = 0; p < o.paras.length; p++) { const s = txAtoms(o.paras[p]).atoms.map(a => a.c ?? "\u0000").join(""), i = s.indexOf("four"); if (i >= 0) return { p, i }; } return null; });
  await page.evaluate(at => { ET.a = { p: at.p, i: at.i }; ET.f = { p: at.p, i: at.i + 4 }; txDraw(); }, four);
  await page.keyboard.type("six");
  r = await runs();
  check(r.some(x => x.b && /six/.test(x.s || "")), "typing over a bold word keeps it bold", r.filter(x => x.b));
  await page.keyboard.press("Escape");
  await page.evaluate(t => txBegin(t, null), t);
  const fig = await page.evaluate(() => edBoxes(ED.surfaces[0]).find(b => b.parent == null && b.o.t !== "text" && b.o.t !== "slot")?.id);
  const fp = await where(page, fig);
  await page.mouse.click(fp.x, fp.y);
  assert.ok(await page.evaluate(() => !ET) && await picked(page) === fig, "a click while typing picks at once");
  const breaks = async () => (await runs()).filter(x => x.lb).length;
  const lb0 = await breaks();
  await page.evaluate(t => { ED.sels = [t]; edSetProp("size", "20"); }, t);
  check(await breaks() > lb0, "a new size re-breaks the text's lines", [lb0, await breaks()]);
  await page.keyboard.press("Control+z");
  // a toast's Undo, after another change: not the other change
  const x1 = await page.evaluate(([t, fig]) => { ED.sels = [t]; edDelete(); ED.sels = [{ fk: t.fk, id: fig }]; edNudge(1, 0, 5); return edFind(edObjects(t.fk), fig).x; }, [t, fig]);
  await page.click("#toasts .toast:has-text('deleted') .btn");
  assert.ok(await page.evaluate(([t, fig, x]) => edFind(edObjects(t.fk), fig).x === x && !edFind(edObjects(t.fk), t.id), [t, fig, x1]), "a toast's Undo leaves a later change alone");
});

web("Delete on a marking row's cells keeps their slots; Ctrl+S keeps a field typed in; a new question left untouched is not kept", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q4");
  const slots = await page.evaluate(() => {
    const fk = Object.keys(ED.q.ms).map(k => `ms:${k}`).find(k => edObjects(k).some(o => o.t === "table")), t = edObjects(fk).find(o => o.t === "table");
    const count = () => edObjects(fk).flatMap(function all(o) { return [o, ...(o.children || []), ...(o.cells || []).flatMap(c => (c.children || []).flatMap(all))]; }).filter(o => o.t === "slot").length;
    const n0 = count(); ED.tbSel = { fk, id: t.id, r0: 0, c0: 0, r1: t.rows.length - 1, c1: t.cols.length - 1 }; tbClear(); ED.tbSel = null;
    return { n0, n1: count() };
  });
  check(slots.n0 > 0 && slots.n1 === slots.n0, "Delete on a row's cells keeps its slots", slots);
  const sized = await page.evaluate(() => { const fk = `q:${Object.keys(ED.q.pieces)[0]}`, t = edObjects(fk).find(o => o.t === "text"); edSelect([{ fk, id: t.id }]); return { fk, id: t.id }; });
  await page.fill('.ea-props [data-ed-prop="size"]', "13");
  await page.keyboard.press("Control+s");
  await until(page, () => location.pathname.includes("/edit/local-"), null, "the copy saved");
  assert.equal(await page.evaluate(({ fk, id }) => BK.recs.get(ED.id)?.q.pieces[fk.slice(2)]?.objects.find(o => o.id === id)?.size, sized), 13, "Ctrl+S keeps a field typed in");
  await page.keyboard.press("Escape");
  await page.evaluate(() => go("library"));
  await until(page, () => document.querySelector(".lb"), null, "My library");
  const n = await mine(page);
  await page.click('.ph-actions [data-act="new-question"]');
  await page.click('.app [role="dialog"] .dialog-actions button:nth-child(2)');
  await until(page, () => ED.isNew && document.querySelector(".ed-sheet"), null, "a new question");
  await page.keyboard.press("Escape");
  await page.click('[data-ed="back"]');
  await until(page, () => document.querySelector(".lb"), null, "My library again");
  assert.equal(await mine(page), n, "New question left untouched is not kept");
});

web("hidden settings while typing: a paragraph printed unkerned and a scaled run typed in as the page draws them; a sign and its variant one character to Backspace; a character's size, colour and scale and a paragraph's indent set, Size's field too", { at, clock }, async page => {
  await edit(page, "modern_2016_p1_q8");                     // (its stem's "−︀": a minus with its variant)
  const t = await textIn(page, "q:stem", o => o.paras.some(p => p.runs.some(r => (r.s || "").includes("−︀"))));
  const r = await page.evaluate(ref => {
    const o = edFind(edObjects(ref.fk, ED.q), ref.id);
    o.paras[0].kern = 0;
    const run = o.paras[0].runs.find(x => "s" in x && x.s.length > 3);
    run.sx = run.sy = 0.9;
    txBegin(ref, null);
    const kern = getComputedStyle(ET.ce.querySelector(".ed-cel")).fontKerning, scaled = [...ET.ce.querySelectorAll("span[data-a]")].some(s => /scale\(0\.9/.test(s.style.transform));
    const at = txObj().paras.map(p => txAtoms(p).atoms.findIndex(a => a.c === "−︀")), p = at.findIndex(i => i >= 0);
    ET.a = ET.f = { p, i: at[p] + 1 }; txDraw(); txBackspace();
    const left = txObj().paras.map(p => p.runs.map(x => x.s ?? "").join("")).join("");
    ET.a = { p: 0, i: 0 }; ET.f = { p: 0, i: 3 }; txDraw();
    txSetChar("size", "14"); txSetChar("color", "#ff0000"); txSetChar("scale", "80"); txSetChar("hang", "12");
    const p0 = txObj().paras[0], r0 = p0.runs[0];
    return { kern, scaled, variant: p >= 0, gone: !left.includes("︀"), size: r0.size, color: r0.color, sx: r0.sx, sy: r0.sy, hang: p0.hang };
  }, t);
  assert.deepEqual(r, { kern: "none", scaled: true, variant: true, gone: true, size: 14, color: "#ff0000", sx: 0.8, sy: 0.8, hang: 12 });
  await page.click('[data-tx="char"]');
  await until(page, () => document.querySelector(".ed-charpop input[data-txset=size]"), null, "Size and colour's fields");
  await page.fill(".ed-charpop input[data-txset=size]", "16");
  await page.press(".ed-charpop input[data-txset=size]", "Enter");
  assert.ok(await page.evaluate(() => txObj().paras[0].runs[0].size === 16), "Size and colour's fields set them");
});

web("↑ and ↓ while typing: the same place on the line above, the text's start from its first line, back down to the same place, its end from its last", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q7");
  const t = await textIn(page, "q:stem", o => o.paras.length > 1);   // (two paragraphs, each wrapped)
  const at = (p, i) => page.evaluate(([t, p, i]) => { if (!ET) txBegin(t, null); ET.a = ET.f = { p, i }; txDraw(); }, [t, p, i]);
  const here = () => page.evaluate(() => { txSyncSel(); const G = txGeom(), L = txLineOf(G, ET.f); return { p: ET.f.p, i: ET.f.i, line: G.lines.indexOf(L), x: txX(L, ET.f.i, G.st) }; });
  const key = async k => { await page.keyboard.press(k); await frames(page); return here(); };
  await at(0, 0);
  const lines = await page.evaluate(() => txGeom().lines.map(l => [l.p, l.s, l.e]));
  const [, s1, e1] = lines[1];
  await at(0, Math.round((s1 + e1) / 2));
  const from = await here(), up = await key("ArrowUp"), top = await key("ArrowUp"), down = await key("ArrowDown");
  await at(lines.at(-1)[0], lines.at(-1)[2] - 2);
  const end = await key("ArrowDown");
  check(up.line === from.line - 1 && Math.abs(up.x - from.x) < 6, "↑ from a wrapped line goes to the same place on the line above", { from, up });
  check(top.p === 0 && top.i === 0 && down.line === 1 && Math.abs(down.x - from.x) < 6, "↑ on the first line goes to the start, and ↓ comes back to the same place", { top, down });
  check(end.line === lines.length - 1 && end.i === lines.at(-1)[2], "↓ on the last line goes to the end", end);
});

web("typing begun in a text with a formula taller than its line, no word moves (old Higher Mathematics 2007 P2 Q11 (b)); an underlined word typed in is underlined as the page draws it, the font's", { at, clock }, async page => {
  await page.evaluate(() => loadCourse("higher-mathematics"));
  await edit(page, "old_higher_2007_p2_q11");
  const ref = await textIn(page, "q:b", o => o.paras.some(p => p.runs.some(r => "tex" in r)));
  const bottoms = sel => page.evaluate(([sel, ref]) => {
    const root = sel === "drawn" ? edSurfaceOf(ref).frames.find(f => f.fk === ref.fk).el.querySelector(`[data-id="${ref.id}"]`) : ET.ce, out = [];
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) { const m = n.data.match(/\S+/); if (!m) continue; const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); out.push(r.getBoundingClientRect().bottom); }
    return out; }, [sel, ref]);
  const before = await bottoms("drawn");
  await page.evaluate(ref => { edSelect([ref]); txBegin(ref); }, ref); await frames(page);
  const after = await bottoms("typing"), moved = before.map((y, i) => after[i] - y);
  check(before.length > 1 && after.length === before.length && moved.every(d => Math.abs(d) < 0.3), "typing begun in a text with a tall formula, no word moves", moved.map(d => d.toFixed(2)).join(" "));
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.evaluate(() => loadCourse("higher-physics"));
  await edit(page, "modern_2015_p2_q6");
  const u = await page.evaluate(() => {                     // (in its marking: a cell's text, the marking shown)
    const find = (list, fk) => { for (const o of list || []) { if (o.t === "text" && o.paras.some(p => p.runs.some(r => r.u && r.s?.trim()))) return { fk, id: o.id };
      const got = find(o.children, fk) || (o.cells || []).reduce((a, c) => a || find(c.children, fk), null); if (got) return got; } return null; };
    for (const [k, row] of Object.entries(ED.q.ms || {})) { const r = find(row.objects, `ms:${k}`); if (r && edSurfaceOf({ fk: r.fk })) return r; }
    return null; });
  const look = sel => page.evaluate(([sel, ref]) => {
    const root = sel === "drawn" ? edSurfaceOf(ref).frames.find(f => f.fk === ref.fk).el.querySelector(`[data-id="${ref.id}"]`) : ET.ce;
    const span = [...root.querySelectorAll("span")].find(e => getComputedStyle(e).textDecorationLine.includes("underline") && e.textContent.trim());
    const cs = span && getComputedStyle(span);
    return cs && `${cs.textUnderlinePosition} ${cs.textDecorationThickness}`; }, [sel, u]);
  const drawn = await look("drawn");
  await page.evaluate(ref => { edSelect([ref]); txBegin(ref); }, u); await frames(page);
  const typing = await look("typing");
  check(!!u && drawn === typing && /from-font/.test(drawn || ""), "typing begun, an underline drawn as the page draws it (the font's)", `${drawn} / ${typing}`);
});
