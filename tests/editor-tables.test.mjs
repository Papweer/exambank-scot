// The editor's tables: picked, a line taken away and dragged, columns and rows by their bars and menus, cells picked,
// merged, split, typed in and emptied, the plus strips, a column moved; rows moved in a "which row" table, the letters
// staying and the answer going with its row; rules at their own widths and a cell's walls; and a multiple-choice
// question's options.
import { web, frames, assert } from "./site.mjs";
import { edit, where, seen, inFrame, picked, apart, check, until } from "./ed.mjs";

const at = "higher-physics/browse", clock = true;
const sum = a => a.reduce((x, y) => x + y, 0);

web("tables: a line dragged resizes the columns either side, the width kept; Insert a column right picks it; cells merged lose the line between, split get it back; Tab goes to the next cell, typing too; a row inserted below picked; a column's bar dragged moves the column, what its cells hold with it", { at, clock }, async page => {
  await edit(page, "revised_higher_2012_p1_q33");
  const fk = "q:stem", tid = await page.evaluate(fk => edObjects(fk).find(o => o.t === "table")?.id, fk);
  const T = () => page.evaluate(([fk, id]) => { const t = edFind(edObjects(fk), id); return JSON.parse(JSON.stringify({ cols: t.cols, rows: t.rows, cells: t.cells.map(c => ({ r: c.r, c: c.c, rs: c.rs, cs: c.cs })), g: tbGrids(t) })); }, [fk, tid]);
  const sel = () => page.evaluate(() => ED.tbSel && [ED.tbSel.r0, ED.tbSel.c0, ED.tbSel.r1, ED.tbSel.c1].join(","));
  const box = async (s, f = 0.5) => { const b = await page.locator(s).first().boundingBox(); return { x: b.x + b.width * f, y: b.y + b.height * f }; };
  const t0 = await T();
  let p = await seen(page, tid);
  await page.mouse.click(p.x, p.y);
  p = await box('.ed-tbl.v[data-e="1"][data-k="1"]');
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 30, p.y, { steps: 6 }); await page.mouse.up();
  let t1 = await T();
  check(t1.cols[0] > t0.cols[0] + 10 && Math.abs(sum(t1.cols) - sum(t0.cols)) < 0.05 && t1.g.V[1][1] === t0.g.V[1][1], "a drag on a line resizes the columns either side", `${t0.cols} -> ${t1.cols}`);
  await page.keyboard.press("Control+z");
  await page.evaluate(([fk, id, n]) => { ED.sels = [{ fk, id }]; ED.tbSel = { fk, id, r0: 0, c0: 0, r1: n - 1, c1: 0 }; tbAction("right"); }, [fk, tid, t0.rows.length]);
  t1 = await T();
  assert.deepEqual([t1.cols.length, await sel()], [t0.cols.length + 1, `0,1,${t0.rows.length - 1},1`], "Insert a column right, the new column picked");
  await page.keyboard.press("Control+z");
  await page.evaluate(([fk, id]) => { ED.sels = [{ fk, id }]; ED.tbSel = { fk, id, r0: 0, c0: 0, r1: 0, c1: 1 }; tbAction("merge"); }, [fk, tid]);
  t1 = await T();
  const merged = t1.cells.find(c => c.cs === 2);
  check(!!merged && t1.cells.length === t0.cells.length - 1 && !t1.g.V[1][merged.r], "Merge makes them one cell, the line between gone", merged);
  await page.evaluate(() => tbAction("split"));
  t1 = await T();
  assert.ok(!t1.cells.some(c => c.cs > 1 || c.rs > 1) && t1.g.V[1].every(Boolean), "Split makes them single cells again, the line drawn");
  await page.evaluate(([fk, id]) => { ED.sels = [{ fk, id }]; ED.tbSel = { fk, id, r0: 0, c0: 0, r1: 0, c1: 0 }; edRefresh(); }, [fk, tid]);
  await page.keyboard.press("Tab");
  assert.equal(await sel(), "0,1,0,1", "Tab goes to the next cell");
  await page.keyboard.press("Enter");
  await until(page, () => ET?.cell, null, "typing in the cell");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => [ET?.cell?.at.r0, ET?.cell?.at.c0].join()), t0.cols.length > 2 ? "0,2" : "1,0", "Tab while typing types in the next cell");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  const rows0 = (await T()).rows.length;
  await page.evaluate(([fk, id, n]) => { ED.sels = [{ fk, id }]; ED.tbSel = { fk, id, r0: 1, c0: 0, r1: 1, c1: n - 1 }; tbAction("below"); }, [fk, tid, t0.cols.length]);
  assert.deepEqual([(await T()).rows.length, await sel()], [rows0 + 1, `2,0,2,${t0.cols.length - 1}`], "a row inserted below, picked");
  await page.keyboard.press("Control+z");
  await page.evaluate(([fk, id]) => { ED.sels = [{ fk, id }]; ED.tbSel = null; edRefresh(); }, [fk, tid]);
  await frames(page);
  // (a column's bar dragged past the next one's middle: the column moved there, what its cells hold with it)
  const heads = () => page.evaluate(([fk, id]) => edFind(edObjects(fk), id).cells.filter(c => c.r === 0).sort((a, b) => a.c - b.c).map(c => (c.children || []).map(o => edSnippet(o)).join("|")), [fk, tid]);
  const h0 = await heads();
  const b0 = await page.locator('.ed-tbbar.col[data-k="0"]').boundingBox(), b1 = await page.locator('.ed-tbbar.col[data-k="1"]').boundingBox();
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2); await page.mouse.down();
  await page.mouse.move(b1.x + b1.width * 0.9, b0.y + b0.height / 2, { steps: 8 });
  await page.mouse.up();
  const h1 = await heads();
  check(h0[0] && h1[0] === h0[1] && h1[1] === h0[0] && await sel() === `0,1,${t0.rows.length - 1},1`, "a column's bar dragged moves the column, picked where it went", `${h0} -> ${h1} ${await sel()}`);
});
web("tables: a moved column takes its lines, a merged cell keeps its, the edges stay; a column merged across can't move", { at }, async page => {
  const lines = await page.evaluate(() => loadEditor().then(() => {
    const t = { cols: [10, 20, 30], rows: [5, 5], cells: [{ r: 0, c: 0 }, { r: 0, c: 1, cs: 2 }, { r: 1, c: 0 }, { r: 1, c: 1 }, { r: 1, c: 2 }] }, g = tbGrids(t);
    g.V[2][0] = false; tbSetGrids(t, g);
    const can = [tbMovable(t, "c", 0), tbMovable(t, "c", 1)];
    tbMove(t, "c", 0, 3);
    const n = tbGrids(t);
    return { can, cols: t.cols.join(), merged: t.cells.find(c => c.cs === 2).c, inside: n.V[1][0], edge: n.V[2][0], rest: n.V[1][1] && n.V[2][1] && n.V[0].every(Boolean) && n.V[3].every(Boolean) && n.H.every(l => l.every(Boolean)) };
  }));
  assert.deepEqual(lines, { can: [true, false], cols: "20,30,10", merged: 0, inside: false, edge: true, rest: true });
});

web("table rows: a row's bar dragged moves the row; in a \"which row\" table the letters stay, in its cells or beside it, the answer going with its row, undone as one", { at, clock }, async page => {
  const pickTable = async () => {
    const p = await page.evaluate(() => { for (const sf of ED.surfaces) { const b = edBoxes(sf).find(x => x.o.t === "table" && x.parent == null); if (b) { const r = sf.el.getBoundingClientRect(); window.scrollBy(0, r.top + b.y - 250); const r2 = sf.el.getBoundingClientRect(); return { id: b.id, fk: b.fk, x: r2.left + b.x + b.w / 2, y: r2.top + b.y + b.h / 2 }; } } return null; });
    await page.mouse.click(p.x, p.y);
    await frames(page);
    return p;
  };
  const dragRow = async (k, onto) => {                      // (row k's bar taken by its middle, let go 90% down row onto's)
    const a = await page.locator(`.ed-tbbar.row[data-k="${k}"]`).boundingBox(), b = await page.locator(`.ed-tbbar.row[data-k="${onto}"]`).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, b.y + b.height * 0.9, { steps: 8 });
    const shown = await page.isVisible(".ed-tbmove:not(.at)") && await page.isVisible(".ed-tbmove.at.h");
    await page.mouse.up();
    await frames(page);
    return shown;
  };
  // each row's words and letter (in its cells, else beside it), the letters' places beside their rows, the answer
  const state = (fk, id) => page.evaluate(([fk, id]) => {
    const list = edObjects(fk), t = edFind(list, id), y = tbOffsets(t.rows), mid = r => t.y + y[r] + t.rows[r] / 2;
    const words = r => t.cells.filter(c => c.r === r).flatMap(c => (c.children || []).filter(o => o.t !== "slot")).map(o => edSnippet(o)).join("|");
    const inCells = r => t.cells.filter(c => c.r === r).flatMap(c => (c.children || []).filter(o => o.t === "slot" && o.k === "key").map(o => o.key)).join("");
    const beside = list.filter(o => o.t === "slot" && o.k === "key").map(o => { const r = t.rowkeys.indexOf(o.key); return Math.round((o.y + (o._h || 10) / 2 - mid(r)) * 10) / 10; });
    return { rows: t.rows.map((_, r) => words(r)), letters: t.rows.map((_, r) => inCells(r) || t.rowkeys[r] || ""), cells: t.rows.map((_, r) => inCells(r)).join(), beside: beside.join(), answer: ED.q.answer };
  }, [fk, id]);
  // where the answer's row went, its letter there
  const answerAfter = (s0, s1) => s1.letters[s1.rows.indexOf(s0.rows[s0.letters.indexOf(s0.answer)])];
  await edit(page, "modern_2015_p1_q3");                    // (letters in the table's first column)
  let tb = await pickTable();
  let s0 = await state(tb.fk, tb.id);
  const shown = await dragRow(1, 3);
  let s1 = await state(tb.fk, tb.id);
  check(shown && s1.rows[3] === s0.rows[1] && s1.rows[1] === s0.rows[2] && s1.rows[2] === s0.rows[3] && s1.rows[4] === s0.rows[4], "a row's bar dragged moves the row (its copy with the pointer, a line where it goes)", [s0.rows, s1.rows]);
  check(s0.cells.replace(/,/g, "") && s1.cells === s0.cells && s1.answer === answerAfter(s0, s1) && s1.answer !== s0.answer, "the letters stay in their cells, the answer goes with its row", { s0, s1 });
  await page.keyboard.press("Control+z");
  assert.equal((await state(tb.fk, tb.id)).answer, s0.answer, "one undo puts the row and the answer back");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await edit(page, "modern_2017_p1_q12");                   // (letters beside the table)
  tb = await pickTable();
  s0 = await state(tb.fk, tb.id);
  const last = s0.rows.length - 1;
  await dragRow(last, 0);
  s1 = await state(tb.fk, tb.id);
  check(s0.beside && s1.rows[1] === s0.rows[last] && s1.beside === s0.beside && s1.answer === answerAfter(s0, s1), "letters beside the table stay by their rows, the answer goes with its row", { s0, s1 });
});

web("rule widths: an edit keeps a table's thick rules, a width written only where it differs from the stroke; a picked cell's walls, one set to 2.5 pt, one taken away (Higher Computing Science 2026 Q7 (a))", { at, clock }, async page => {
  await page.evaluate(() => loadCourse("higher-computing-science"));
  await edit(page, "modern_2026_p1_q7");
  const ref = await page.evaluate(() => { for (const fk of Object.keys(ED.q.pieces).map(k => `q:${k}`)) { const t = edObjects(fk).find(o => o.t === "table" && [...o.rules.h, ...o.rules.v].some(x => x.length > 3)); if (t) return { fk, id: t.id }; } });
  assert.ok(ref, "a table with rules of their own widths");
  const wide = () => page.evaluate(r => { const t = edFind(edObjects(r.fk), r.id); return [...t.rules.h, ...t.rules.v].filter(x => x.length > 3).map(x => x.join(":")).sort().join(" "); }, ref);
  const w0 = await wide();
  const w1 = await page.evaluate(r => { ED.sels = [r]; edChange(q => tbInsert(edFind(edObjects(r.fk, q), r.id), "c", 0)); const t = edFind(edObjects(r.fk), r.id); return [...t.rules.h, ...t.rules.v].filter(x => x.length > 3).length; }, ref);
  await page.keyboard.press("Control+z");
  check(w1 === w0.split(" ").length && await wide() === w0, "an edit keeps the thick rules, Undo puts the table back", `${w0} / ${w1}`);
  assert.ok(await page.evaluate(r => { const t = edFind(edObjects(r.fk), r.id); return [...t.rules.h, ...t.rules.v].every(x => x.length === 3 || Math.abs(x[3] - (t.stroke || 0.5)) > 0.25); }, ref), "a width is written only where it differs from the stroke");
  await page.evaluate(r => { ED.sels = [r]; ED.tbSel = { ...r, r0: 0, c0: 0, r1: 0, c1: 0 }; edPanels(); }, ref);
  await page.click('.ea-props [data-tb="walls"]');
  await until(page, () => document.querySelector('.ed-wallspop [data-tbwallw="top"]'), null, "Walls ▾'s menu");
  await page.fill('.ed-wallspop [data-tbwallw="top"]', "2.5");
  await page.press('.ed-wallspop [data-tbwallw="top"]', "Enter");
  await page.evaluate(() => document.activeElement?.blur());
  const top = await page.evaluate(r => edFind(edObjects(r.fk), r.id).rules.h.find(x => x[0] === 0 && x[1] === 0), ref);
  check(top?.[3] === 2.5, "a picked cell's top wall set to 2.5 pt, in Walls ▾'s menu", top);
  await page.click('.ed-wallspop label:has([data-tbwall="left"])');
  assert.ok(!await page.evaluate(r => edFind(edObjects(r.fk), r.id).rules.v.some(x => x[0] === 0 && x[1] <= 0 && x[2] > 0), ref), "a wall taken away");
});

web("options: Swap swaps two options' contents, the answer going with the answer's", { at, clock }, async page => {
  await edit(page, "modern_2026_p1_q1");
  const ids = () => page.evaluate(() => ({ ans: ED.q.answer, k: Object.fromEntries(optGroups().map(g => [g.key, g.children.filter(c => c.t !== "slot").map(c => c.id).join()])) }));
  const was = await ids(), [first, other] = await page.evaluate(ans => { const ks = optGroups().map(g => g.key); return [ans, ks.find(k => k !== ans)]; }, was.ans);
  await page.evaluate(k => { const g = optGroups().find(g => g.key === k); edSelect([{ fk: "q:stem", id: g.id }]); }, first);
  await page.evaluate(k => optSwap(k), other);
  const now = await ids();
  assert.deepEqual([now.k[first], now.k[other], now.ans], [was.k[other], was.k[first], other]);
});
