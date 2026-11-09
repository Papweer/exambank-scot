// The editor's formulas: the visual editor (MathLive) and what it prints as (MathJax), placed clear of the formula,
// live as typed, Done, a click outside and Cancel; a new formula typed as it looks, as big as the paper's, kept over a
// reload; nuclides, a formula's own spacing, numbers' size and settings, an arrow's length; a scheme row printed for two
// parts; and MathJax's extensions loaded each after those it needs.
import { web, frames, idle, assert } from "./site.mjs";
import { edit, seen, inFrame, check, until, soon } from "./ed.mjs";

const at = "higher-physics/browse", clock = true;
// the first formula on the page standing alone: {fk, id, tex}
const aFormula = page => page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.parent == null && b.o.t === "text" && edKind(b.o) === "Formula") return { id: b.id, fk: b.fk, tex: b.o.paras[0].runs.find(x => "tex" in x).tex }; });
const texOf = (page, f) => page.evaluate(f => edFind(edObjects(f.fk), f.id).paras[0].runs.find(x => "tex" in x).tex, f);
const opened = page => until(page, () => FX?.mf && document.querySelector(".ed-fx math-field") && document.querySelector(".ed-fx .ed-fxpre svg"), null, "the formula editor, what it prints as drawn");
const closed = page => soon(page, () => typeof FX !== "undefined" && FX === null);
// a formula opened by a double click on it, in view
async function open(page, f) {
  const p = await seen(page, f.id);
  await page.mouse.dblclick(p.x, p.y);
  await opened(page);
}

web("formulas: a double click opens one in the visual editor, what it prints as drawn by MathJax, clear of the formula on a laptop's height; opened and closed it is untouched; typed in and Done, one undo step; it changes as typed, a click outside keeps it, Cancel puts it back", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q25");
  const f = await aFormula(page);
  await open(page, f);
  await page.click('[data-fx="done"]');
  assert.ok(await closed(page) && await texOf(page, f) === f.tex && await page.evaluate(() => ED.undo.length) === 0, "opened and closed, it is untouched");
  await page.setViewportSize({ width: 1400, height: 720 });
  await frames(page); await idle(page);                      // (the sheets fitted to it again first)
  await open(page, f);
  const over = await page.evaluate(id => { const p = $(".ed-fxpop").getBoundingClientRect();
    for (const sf of ED.surfaces) { const b = edBoxes(sf).find(x => x.id === id); if (b) { const r = sf.el.getBoundingClientRect(), l = r.left + b.x, t = r.top + b.y;
      return { over: p.left < l + b.w && p.right > l && p.top < t + b.h && p.bottom > t, pop: [Math.round(p.top), Math.round(p.bottom)], formula: [Math.round(t), Math.round(t + b.h)] }; } } }, f.id);
  check(!over.over, "the formula editor opens clear of the formula", over);
  await page.click('[data-fx="cancel"]');
  await closed(page);
  await page.setViewportSize({ width: 1400, height: 900 });
  await frames(page); await idle(page);
  const typeIn = async more => { await open(page, f); await page.focus(".ed-fx math-field"); await page.keyboard.press("End"); await page.keyboard.type(more); };
  await typeIn("+1");
  await page.click('[data-fx="done"]');
  assert.ok(await closed(page), "Done closes it");
  assert.equal(await texOf(page, f), f.tex + "+1", "typed in the field, Done changes it");
  await page.keyboard.press("Control+z");
  assert.equal(await texOf(page, f), f.tex, "Done's change one undo step");
  await typeIn("+2");
  assert.ok(await soon(page, ([f, tex]) => edFind(edObjects(f.fk), f.id).paras[0].runs.find(x => "tex" in x).tex === tex, [f, f.tex + "+2"]) && !!(await page.$(".ed-fx")), "the question changes as the formula is typed, before Done");
  await page.mouse.click(5, 300);
  assert.ok(await closed(page) && !(await page.$(".ed-fx")) && await texOf(page, f) === f.tex + "+2", "a click outside keeps the change and ends the formula editor");
  await page.keyboard.press("Control+z");
  assert.equal(await texOf(page, f), f.tex, "the page's keys work again, and the session is one undo step");
  await typeIn("+3");
  await soon(page, ([f, tex]) => edFind(edObjects(f.fk), f.id).paras[0].runs.find(x => "tex" in x).tex === tex, [f, f.tex + "+3"]);
  await page.click('[data-fx="cancel"]');
  assert.ok(await closed(page) && await texOf(page, f) === f.tex, "Cancel puts it back as it was");
});

web("formulas: a new one typed as it looks (1/2 a fraction) where the click was, as big as the paper's formulas over its text's size, one put in at the caret so too; kept with the question, drawn after a save and a reload", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q25");
  await page.click('[data-ed="add"][data-v="maths"]');
  const p = await inFrame(page, "q:stem", 100, await page.evaluate(() => edHolder("q:stem").h - 2));
  await page.mouse.click(p.x, p.y);
  await until(page, () => FX?.mf, null, "the formula editor");
  await page.focus(".ed-fx math-field");
  await page.keyboard.type("1/2");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("mv^2");
  await page.click('[data-fx="done"]');
  assert.ok(await closed(page), "Done closes it");
  const made = await page.evaluate(() => { const o = edSelObj(), last = Math.max(...edObjects("q:stem").filter(x => x !== o).map(x => x.y)); return { tex: o?.paras?.[0]?.runs?.[0]?.tex, after: o.y > last, size: o.paras[0].runs[0].size, text: ED.q.style.size }; });
  check(/^\\frac(\{1\}\{2\}|12)mv\^2$/.test(made.tex || "") && made.after, "a new one typed as it looks, where the click was", made);
  check(Math.abs(made.size / made.text - 12 / 11) < 0.03, "as big as the paper's formulas, over its text's size", made);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  const t = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.parent == null && b.fk.startsWith("q:") && b.o.t === "text" && edKind(b.o) === "Text" && !b.o.paras.some(p => p.runs.some(r => "tex" in r))) { const r = sf.el.getBoundingClientRect(); return { id: b.id, fk: b.fk, x: r.left + b.x + 4, y: r.top + b.y + 6 }; } return null; });
  await page.mouse.dblclick(t.x, t.y);
  await until(page, () => ET, null, "typing in a text");
  await page.keyboard.press("Control+m");
  await until(page, () => FX?.mf, null, "the formula editor at the caret");
  await page.focus(".ed-fx math-field");
  await page.keyboard.type("x+y");
  await soon(page, () => FX?.shown?.includes("x+y"));
  await page.click('[data-fx="done"]');
  await closed(page);
  const inText = await page.evaluate(t => { const o = edFind(edObjects(t.fk), t.id); return { size: o.paras.flatMap(p => p.runs).find(r => "tex" in r)?.size, text: o.size ?? ED.q.style.size }; }, t);
  check(Math.abs(inText.size / inText.text - 12 / 11) < 0.03, "one put in at the caret as big as the paper's formulas too", inText);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.keyboard.press("Control+s");
  await until(page, () => location.pathname.includes("/edit/local-") && C.byId[ED.id]?.local, null, "the copy saved");
  const keptKeys = await page.evaluate(() => Object.keys(BK.recs.get(ED.id)?.q.maths || {}));
  await page.reload();
  await until(page, () => typeof ED !== "undefined" && ED.q && document.querySelector(".ed-sheet"), null, "the editor after a reload");
  await idle(page);
  check(keptKeys.some(k => /mv\^2/.test(k)) && await page.evaluate(() => !document.querySelector("#ed-canvas .maths.missing") && document.querySelectorAll("#ed-canvas .maths svg").length > 0),
        "kept with the question, the new one drawn after a save and a reload", keptKeys.filter(k => /mv/.test(k)));
});

web("nuclides: one's number changed in the field, \\prescript kept; a scheme row printed for two parts edited under its first; an arrow's printed length shown, made longer and kept, undone; the editor keeps every setting a formula's drawing reads", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const nu = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.o.t === "text") { const r = b.o.paras.flatMap(p => p.runs).find(x => x.tex?.includes("\\prescript")); if (r) return { fk: b.fk, id: b.id, tex: r.tex }; } return null; });
  assert.ok(nu, "a nuclide to change");
  nu.at = await page.evaluate(nu => { const o = edFind(edObjects(nu.fk), nu.id); const run = { ref: { fk: nu.fk, id: nu.id } }; o.paras.forEach((p, pi) => txAtoms(p).atoms.forEach((a, i) => { if (a.tex === nu.tex && run.p == null) Object.assign(run, { p: pi, i }); })); txOpenFormula(run); return { p: run.p, i: run.i }; }, nu);
  await opened(page);
  assert.equal(await page.evaluate(() => (FX.mf.errors || []).length), 0, "MathLive knows \\prescript");
  await page.evaluate(() => { const mf = FX.mf; for (let off = 0; off < mf.lastOffset; off++) { mf.selection = { ranges: [[off, off + 1]] }; if (/^\d$/.test(mf.getValue(mf.selection, "latex"))) { mf.insert("7"); break; } } mf.dispatchEvent(new Event("input")); });
  await page.click('[data-fx="done"]');
  await closed(page);
  const now = await page.evaluate(nu => txAtoms(edFind(edObjects(nu.fk), nu.id).paras[nu.at.p]).atoms[nu.at.i].tex, nu);
  check(/^\\prescript\{/.test(now) && now !== nu.tex && now.replace(/\d/g, "") === nu.tex.replace(/\d/g, ""), "a number changed, \\prescript kept", `${nu.tex} -> ${now}`);
  // an arrow's length, as printed (its nuclear equations'): picked, it shows and changes
  const ar = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.o.t === "text") { let hit = null;
    b.o.paras.forEach((p, pi) => txAtoms(p).atoms.forEach((a, i) => { if (!hit && /\\rightarrow/.test(a.tex || "") && a.arrow) hit = { fk: b.fk, id: b.id, p: pi, i, arrow: a.arrow }; }));
    if (hit) return hit; } return null; });
  check(ar?.arrow > 1, "the printed length kept on the formula", ar);
  const arrowOf = () => page.evaluate(ar => txAtoms(edFind(edObjects(ar.fk), ar.id).paras[ar.p]).atoms[ar.i].arrow ?? null, ar);
  await page.evaluate(ar => { const sf = edSurfaceOf({ fk: ar.fk }), b = edBoxes(sf).find(x => x.id === ar.id);
    window.scrollBy({ top: sf.el.getBoundingClientRect().top + b.y - innerHeight / 3, behavior: "instant" });
    txOpenFormula({ ref: { fk: ar.fk, id: ar.id }, p: ar.p, i: ar.i }); }, ar);
  await opened(page);
  await page.evaluate(() => { const mf = FX.mf; for (let k = 1; k <= mf.lastOffset; k++) if (/^\\(rightarrow|to)$/.test(mf.getElementInfo(k)?.latex || "")) { mf.position = k; break; } });
  await soon(page, () => document.querySelector('.ed-fxown:not([hidden]) [data-k="arrow"]'));
  const shown = await page.evaluate(() => [...document.querySelectorAll(".ed-fxown .ed-fxset")].map(e => e.textContent.replace(/\s+/g, " ").trim()));
  check(shown.some(t => t.startsWith("Arrow length") && t.includes(`${ar.arrow.toFixed(2)} em`)), "an arrow picked shows its length", shown);
  const w0 = await page.evaluate(() => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("width")));
  await page.click('[data-fx="own"][data-k="arrow"][data-d="1"]');
  await soon(page, w0 => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("width")) > w0, w0);
  await page.click('[data-fx="done"]');
  await closed(page);
  assert.equal(await arrowOf(), Math.round((ar.arrow + 0.1) * 100) / 100, "longer, and Done keeps it");
  await page.keyboard.press("Control+z");
  assert.equal(await arrowOf(), ar.arrow, "undo puts it back");
  const lost = await page.evaluate(() => { const read = new Set();
    CORE.maths.mathsOwn(new Proxy({}, { get: (t, k) => { read.add(k); } }));
    return [...read].filter(k => !FX_SETTINGS.includes(k)); });
  assert.deepEqual(lost, [], "the editor keeps all the drawing's key reads");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await edit(page, "revised_higher_2014_p1_q29");           // ((b)'s marking printed in (a)'s row)
  const merged = await page.evaluate(() => ({ same: ED.q.ms?.b?.same ?? null, rows: [...document.querySelectorAll(".ed-msblock")].map(b => b.dataset.ms), objs: edObjects("ms:a").length }));
  check(merged.same === "a" && merged.rows.includes("a") && !merged.rows.includes("b") && merged.objs > 0, "a merged scheme row: edited under its first part", merged);
});

web("a formula's own spacing and numbers' size: an = or a digit picked in the field shows its setting, Done keeps it, undo puts both back; This formula's height, fractions and digits changed and kept, Standard leaving them the style's", { at, clock }, async page => {
  await edit(page, "modern_2026_p2_q12");
  const eq = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.o.t === "text") { let hit = null;
    b.o.paras.forEach((p, pi) => txAtoms(p).atoms.forEach((a, i) => { if (!hit && /^[A-Za-z]=\d/.test(a.tex || "")) hit = { fk: b.fk, id: b.id, p: pi, i, tex: a.tex }; }));
    if (hit) return hit; } return null; });
  assert.ok(eq, "a formula with = and digits");
  const atom = () => page.evaluate(eq => { const a = txAtoms(edFind(edObjects(eq.fk), eq.id).paras[eq.p]).atoms[eq.i]; return { tex: a.tex, rel: a.rel ?? null, num: a.num ?? null }; }, eq);
  const reopen = async () => { await page.evaluate(eq => { const sf = edSurfaceOf({ fk: eq.fk }), b = edBoxes(sf).find(x => x.id === eq.id);   // (in view first,
    window.scrollBy({ top: sf.el.getBoundingClientRect().top + b.y - innerHeight / 3, behavior: "instant" });              //  as a formula clicked is)
    txOpenFormula({ ref: { fk: eq.fk, id: eq.id }, p: eq.p, i: eq.i }); }, eq);
    await opened(page); };
  const clickOn = latex => page.evaluate(latex => { const mf = FX.mf; for (let k = 1; k <= mf.lastOffset; k++) { const e = mf.getElementInfo(k);
    if (latex.test(e?.latex || "") && e.bounds) { const b = e.bounds; return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; } } return null; }, latex);
  const before = await atom();
  await reopen();
  let p = await clickOn(/^=$/);
  await page.mouse.click(p.x, p.y);
  await soon(page, () => document.querySelector('.ed-fxown:not([hidden]) [data-k="rel"]'));
  assert.equal(await page.evaluate(() => document.querySelector(".ed-fxown:not([hidden]) .ed-fxlbl")?.textContent), "Space around =", "the = picked in the field shows its space");
  const out = () => page.evaluate(() => parseFloat(document.querySelector(".ed-fxown output")?.textContent));
  const wide = () => page.evaluate(() => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("width")));
  const v0 = await out(), w0 = await wide();
  await page.click('[data-fx="own"][data-k="rel"][data-d="1"]');
  await soon(page, w0 => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("width")) > w0, w0);
  check(Math.abs(await out() - (v0 + 0.05)) < 0.006 && await wide() > w0, "+ widens it, what it prints as too", `${v0} -> ${await out()}`);
  await page.click('[data-fx="done"]');
  await closed(page);
  const after = await atom();
  check(after.tex === before.tex && Math.abs(after.rel - Math.round((v0 + 0.05) * 100) / 100) < 1e-9, "Done keeps it on the formula", { before, after });
  await reopen();
  p = await clickOn(/^\d$/);
  await page.mouse.click(p.x, p.y);
  await soon(page, () => document.querySelector('.ed-fxown:not([hidden]) [data-k="num"]'));
  await page.click(`[data-fx="own"][data-k="num"][data-v="${before.num ? "" : "1"}"]`);
  await page.click('[data-fx="done"]');
  await closed(page);
  assert.equal((await atom()).num, before.num ? null : 1, "a digit picked shows the numbers' size, changed and kept");
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
  assert.deepEqual(await atom(), before, "undo puts both back");
  const own = () => page.evaluate(eq => { const a = txAtoms(edFind(edObjects(eq.fk), eq.id).paras[eq.p]).atoms[eq.i]; return { sy: a.sy ?? null, fs: a.fs ?? null, digits: a.digits ?? null }; }, eq);
  const high = () => page.evaluate(() => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("height")));
  const o0 = await own();
  await reopen();
  await page.click(".ed-fxmore > summary");
  const h0 = await high();
  await page.click('[data-fx="all"][data-k="sy"][data-d="1"]');
  await page.click('[data-fx="all"][data-k="sy"][data-d="1"]');
  assert.ok(await soon(page, h0 => parseFloat(document.querySelector(".ed-fxpre svg")?.getAttribute("height")) > h0, h0), "a greater height draws it taller");
  await page.click('[data-fx="all"][data-k="fs"][data-d="1"]');
  await page.click(`[data-fx="all"][data-k="digits"][data-v="${o0.digits ? "" : "serif"}"]`);
  await page.click('[data-fx="done"]');
  await closed(page);
  const o1 = await own();
  check(o1.sy > (o0.sy ?? 1) && o1.fs != null && o1.digits === (o0.digits ? null : "serif"), "its height, fractions and digits changed and kept", { o0, o1 });
  await reopen();
  await page.click(".ed-fxmore > summary");
  await page.click('[data-fx="all"][data-k="sy"][data-d="0"]');
  await page.click('[data-fx="all"][data-k="fs"][data-d="0"]');
  await page.click(`[data-fx="all"][data-k="digits"][data-v="${o0.digits ?? ""}"]`);
  await page.click('[data-fx="done"]');
  await closed(page);
  assert.deepEqual(await own(), { sy: null, fs: null, digits: o0.digits }, "Standard leaves it the style's, not stored");
});

web("MathJax's extensions load each after those it needs: \\cancel typesets with the enclose it is built on arriving last", { at }, async page => {
  // enclose.js held till every other extension asked for meanwhile has come: the order that broke \cancel
  const others = new Set(), ext = /\/mathjax\/input\/tex\/extensions\//;
  let wake = null, held = false;
  const settle = r => { if (others.delete(r) && !others.size) wake?.(); };
  page.on("request", r => { if (ext.test(r.url()) && !/enclose\.js/.test(r.url())) others.add(r); });
  page.on("requestfinished", settle); page.on("requestfailed", settle);
  await page.route(/\/extensions\/enclose\.js/, async r => { held = true; if (others.size) await new Promise(ok => { wake = ok; }); await r.continue(); });
  const t = await page.evaluate(() => loadEditor().then(() => edTypeset("\\cancel{x}", 12)).then(r => ({ ok: r.ok, error: r.error ?? null }), e => ({ ok: false, error: String(e) })));
  assert.deepEqual({ ...t, held }, { ok: true, error: null, held: true });
});
