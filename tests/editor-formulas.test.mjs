// The editor's formulas: the visual editor (MathLive) and what it prints as (MathJax), placed clear of the formula,
// live as typed, Done, a click outside and Cancel; a new formula typed as it looks, as big as the paper's, kept over a
// reload; nuclides, an arrow's printed length and every setting kept through an edit; a scheme row printed for two
// parts; the converter's macros in the field and a tall ∫ drawn in its text typed in; what the papers print kept
// through an edit in the field, and the LaTeX put in as typed; and MathJax's extensions loaded each after those it needs.
import { web, frames, idle, assert } from "./old-site.mjs";
import { edit, seen, inFrame, check, until, soon, apart } from "./ed.mjs";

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
  await apart(page);                                         // (a press this soon after the double click that opened it is ignored)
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

web("nuclides: one's number changed in the field, \\prescript kept; a scheme row printed for two parts edited under its first; an arrow's printed length kept through an edit; the editor keeps every setting a formula's drawing reads", { at, clock }, async page => {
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
  // an arrow's length, as printed (its nuclear equations'): kept through an edit of its formula
  const ar = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.o.t === "text") { let hit = null;
    b.o.paras.forEach((p, pi) => txAtoms(p).atoms.forEach((a, i) => { if (!hit && /\\rightarrow/.test(a.tex || "") && a.arrow) hit = { fk: b.fk, id: b.id, p: pi, i, arrow: a.arrow }; }));
    if (hit) return hit; } return null; });
  check(ar?.arrow > 1, "the printed length kept on the formula", ar);
  const arrowOf = () => page.evaluate(ar => txAtoms(edFind(edObjects(ar.fk), ar.id).paras[ar.p]).atoms[ar.i].arrow ?? null, ar);
  await page.evaluate(ar => { const sf = edSurfaceOf({ fk: ar.fk }), b = edBoxes(sf).find(x => x.id === ar.id);
    $(".ed-desk").scrollTop += sf.el.getBoundingClientRect().top + b.y - innerHeight / 3;
    txOpenFormula({ ref: { fk: ar.fk, id: ar.id }, p: ar.p, i: ar.i }); }, ar);
  await opened(page);
  await page.evaluate(() => { const mf = FX.mf; mf.position = mf.lastOffset; mf.insert("x"); mf.dispatchEvent(new Event("input")); });
  await page.click('[data-fx="done"]');
  await closed(page);
  assert.equal(await arrowOf(), ar.arrow, "an edit keeps its printed length");
  const lost = await page.evaluate(() => { const read = new Set();
    CORE.maths.mathsOwn(new Proxy({}, { get: (t, k) => { read.add(k); } }));
    return [...read].filter(k => !FX_SETTINGS.includes(k)); });
  assert.deepEqual(lost, [], "the editor keeps all the drawing's key reads");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await edit(page, "revised_higher_2014_p1_q29");           // ((b)'s marking printed in (a)'s row)
  const merged = await page.evaluate(() => ({ same: ED.q.ms?.b?.same ?? null, rows: [...document.querySelectorAll(".ed-msblock")].map(b => b.dataset.ms), objs: edObjects("ms:a").length }));
  check(merged.same === "a" && merged.rows.includes("a") && !merged.rows.includes("b") && merged.objs > 0, "a merged scheme row: edited under its first part", merged);
});

web("the converter's macros: a tall ∫ opened in the field with no unknown command, closed untouched, drawn whole in its text typed in; a • kept as •", { at: "higher-mathematics/browse", clock }, async page => {
  await edit(page, "modern_2026_p1_q2");
  const f = await page.evaluate(() => { for (const sf of ED.surfaces) for (const b of edBoxes(sf)) if (b.o.t === "text") for (const [p, para] of b.o.paras.entries()) {
    const i = txAtoms(para).atoms.findIndex(a => a.tex?.includes("\\tallint"));
    if (i >= 0) { txOpenFormula({ ref: { fk: b.fk, id: b.id }, p, i }); return { fk: b.fk, id: b.id, p, i, tex: txAtoms(para).atoms[i].tex }; } } return null; });
  assert.ok(f, "a tall ∫ in a text");
  await opened(page);
  assert.deepEqual(await page.evaluate(() => FX.mf.errors.map(e => e.arg)), [], "MathLive knows \\tallint");
  const nested = await page.evaluate(() => [...ET.ce.querySelectorAll(".ed-cem svg svg")].map(s => s.getAttribute("width")));
  check(nested.length && !nested.includes("100%"), "the ∫'s and brackets' pieces keep their own sizes in the text typed in", nested);
  assert.equal(await page.evaluate(() => fxOutOf((FX.mf.value = fxInto("200e^{0•107t}"), FX.mf.getValue("latex")))), "200e^{0•107t}", "a • goes back as •");
  await page.click('[data-fx="cancel"]');
  await closed(page);
  await page.evaluate(f => txOpenFormula({ ref: { fk: f.fk, id: f.id }, p: f.p, i: f.i }), f);
  await opened(page);
  await page.click('[data-fx="done"]');
  await closed(page);
  const now = await page.evaluate(f => txAtoms(edFind(edObjects(f.fk), f.id).paras[f.p]).atoms[f.i].tex, f);
  assert.ok(now === f.tex && await page.evaluate(() => ED.undo.length) === 0, "opened and closed, it is untouched");
});

web("formulas edited in the field print as before: primes, £, °, a decimal point, upright and bold Greek, \\boldsymbol, * and \" kept as the papers have them, brackets in a function's kept; dx typed stays dx; the LaTeX put in as typed", { at, clock }, async page => {
  await edit(page, "modern_2025_p1_q25");
  const f = await aFormula(page);
  await open(page, f);
  const kinds = ["A''\\left(r\\right)=4\\mathrm{π}", "f'''(0)=-46", "f″(x)=2e^{x}", "\\left(£\\right)24.︀50", "60°", "4{·︀}7=0+½\\times9{·︀}8",
                 "\\boldsymbol{b}\\cdot\\boldsymbol{c}", "\\mathbf{π}=3.︁14", "=\\mathrm{x}\\ \\text{*}\\ 4", "\\text{\"}=0\\text{\"}", "\\ln(e^{\\sin x}(2+x)^{3})"];
  const drawnOther = await page.evaluate(async kinds => {
    const draw = async t => { const r = await edTypeset(t, 12); return r.ok ? r.svg.replace(/ (data-[\w-]+|id)="[^"]*"/g, "").replace(/<\/?g>/g, "") : `failed: ${t}`; };
    const out = [];
    for (const tex of kinds) {
      FX.mf.value = fxInto(tex);
      FX.mf.executeCommand("moveToMathfieldEnd"); FX.mf.insert("+1");
      const back = fxOutOf(FX.mf.getValue("latex"));
      if (await draw(back) !== await draw(`${tex}+1`)) out.push(`${tex} -> ${back}`);
    }
    return out;
  }, kinds);
  assert.deepEqual(drawnOther, [], "each kind prints as before after an edit");
  await page.evaluate(() => { FX.mf.value = ""; FX.mf.focus(); });
  await page.keyboard.type("dx");
  assert.equal(await page.evaluate(() => txFxTex()), "dx", "dx typed stays the letters typed");
  await page.click(".ed-fxlatex summary");
  await page.fill(".ed-fxsrc", "\\mathrm{C}\\mathrm{H}_{3}");
  await page.click('[data-fx="done"]');
  await closed(page);
  assert.equal(await texOf(page, f), "\\mathrm{C}\\mathrm{H}_{3}", "the LaTeX put in as typed, not as MathLive writes it");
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
