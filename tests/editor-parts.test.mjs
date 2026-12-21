// The editor's question and its parts: the details (the panel, the window's table, a part's marks over its printed
// marks, its topic, demand, relationships, what it uses and what is printed for it), the parts moved, deleted, put in a
// level, given sub-parts and added; a question's text optional where it has parts, a question of no parts; a new
// question's parts and marking; a part's bar on the page; frames no part owns (merged marking rows, sources) kept;
// renaming a question; a part's skills; and what a copy keeps of what its pages need.
import { web, frames, assert } from "./old-site.mjs";
import { edit, where, seen, check, until, soon, status, textIn, save } from "./ed.mjs";

const at = "higher-physics/browse", clock = true, context = { reducedMotion: "reduce" };   // (the page scrolled to a part at once)
const Q = page => page.evaluate(() => JSON.parse(JSON.stringify({ parts: ED.q.parts, meta: ED.q.meta, marks: ED.q.marks, ms: Object.fromEntries(Object.entries(ED.q.ms).map(([k, v]) => [k, v.marks])) })));
const named = label => label.split(".").map(x => `(${x})`).join("");
const partOf = (q, label) => q.parts.find(p => p.label === label);
// a part picked in the sidebar: its details in the panel
async function pickPart(page, k) {
  await page.click(`.ed-orow[data-k="${k}"] .ed-olbl`);
  await until(page, k => document.querySelector(".ea-side .ed-phead b")?.textContent === `Part ${k.split(".").map(x => `(${x})`).join("")}`, k, `${k}'s details in the panel`);
}

web("details: the window's table, every part's, the page under it still; a mark more, the total and the marking row following; a topic, the question's topics following; non-routine, so the question; Ctrl+Z undoing in the window, which stays", { at, clock, context }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const q0 = await Q(page);
  const under = await page.evaluate(() => document.querySelector("#ed-canvas").getBoundingClientRect().top);
  await page.click(".dt-topline");
  assert.ok(await page.evaluate(([top, n]) => document.querySelectorAll(".dt-win .ed-dt tbody tr[data-k]").length === n
    && Math.abs(document.querySelector("#ed-canvas").getBoundingClientRect().top - top) < 1, [under, q0.parts.length]), "opened in a window, every part's in its table, the page under it still");
  const k = q0.parts.find(p => p.marks != null).label, m0 = partOf(q0, k).marks;
  await page.click(`.ed-dt tr[data-k="${k}"] [data-dt-act="marks"][data-d="1"]`);
  let q1 = await Q(page);
  assert.deepEqual([partOf(q1, k).marks, q1.marks, q1.ms[k]], [m0 + 1, q0.marks + 1, String(m0 + 1)], "a mark more in the table, the total and the marking row follow");
  const topic = await page.evaluate(k => [...document.querySelectorAll(`.ed-dt tr[data-k="${k}"] select[data-dt="topic"] option`)].map(o => o.value).find(v => v && v !== ED.q.parts.find(p => p.label === k).meta?.topic), k);
  await page.selectOption(`.ed-dt tr[data-k="${k}"] select[data-dt="topic"]`, topic);
  q1 = await Q(page);
  assert.ok(partOf(q1, k).meta.topic === topic && q1.meta.topics.includes(topic), "the topic set, the question's topics follow");
  await page.click(`.ed-dt tr[data-k="${k}"] .check:has([data-dt="nonroutine"])`);
  q1 = await Q(page);
  assert.ok(partOf(q1, k).meta.routine === false && q1.meta.routine === false, "non-routine, so is the question");
  await page.keyboard.press("Control+z");
  assert.ok(partOf(await Q(page), k).meta.routine !== false && !!(await page.$(".dt-win")), "Ctrl+Z undoes in the window, which stays open");
});

web("details: nothing picked, the panel keeps the part last picked in; its printed marks stepped by the arrow keys and put back by Esc, + and Enter one undo step, the marking row's max mark following; what it uses and what is printed for it, a formula there typeset and kept", { at, clock, context }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const k = await page.evaluate(() => ED.q.parts.find(p => p.marks != null && ED.q.pieces[p.label]?.objects.some(o => o.t === "slot" && o.k === "marks")).label);
  await pickPart(page, k);
  const t = await textIn(page, `q:${k}`), p = await seen(page, t.id);
  await page.mouse.click(p.x, p.y);
  for (let i = 0; i < 3 && await page.evaluate(() => ED.sels.length || ED.part); i++) await page.keyboard.press("Escape");
  assert.equal(await page.textContent(".ea-side .ed-phead b"), `Part ${named(k)}`, "nothing picked, the panel keeps the part last picked in");
  const slot = await page.evaluate(k => ED.q.pieces[k].objects.find(o => o.t === "slot" && o.k === "marks").id, k);
  const marks = () => page.evaluate(k => ({ part: ED.q.parts.find(p => p.label === k).marks, ms: ED.q.ms[k].marks, undo: ED.undo.length }), k);
  const m0 = await marks();
  let sp = await seen(page, slot);
  await page.mouse.click(sp.x, sp.y);
  assert.ok(await page.isVisible(".dt-markpop"), "a click on a part's printed marks opens − n + over them");
  await page.keyboard.press("ArrowUp"); await page.keyboard.press("ArrowUp");
  const m1 = await marks();
  await page.keyboard.press("Escape");
  const m2 = await marks();
  check(m1.part === m0.part + 2 && m1.ms === String(m0.part + 2) && m2.part === m0.part && m2.undo === m0.undo && !(await page.$(".dt-markpop")), "the arrow keys step them, the marking row's max mark following; Esc puts them back", [m0, m1, m2]);
  sp = await seen(page, slot);
  await page.mouse.click(sp.x, sp.y);
  await page.click('.dt-markpop [data-mk][data-d="1"]');
  await page.keyboard.press("Enter");
  const m3 = await marks();
  await page.keyboard.press("Control+z");
  const m4 = await marks();
  check(m3.part === m0.part + 1 && m3.undo === m0.undo + 1 && m4.part === m0.part && !(await page.$(".dt-markpop")), "+ then Enter keeps a mark more, one undo step", [m3, m4]);
  for (let i = 0; i < 3 && await page.evaluate(() => ED.sels.length || ED.part); i++) await page.keyboard.press("Escape");
  // a later part uses an earlier one; what is printed for it, its power raised; a formula in it typeset, drawn and kept
  const [later, uses] = await page.evaluate(() => { const ps = ED.q.parts.filter(p => ED.q.pieces[p.label] && !ED.q.parts.some(c => c.parent === p.label)); return [ps.at(-2).label, ps[0].label]; });
  await pickPart(page, later);
  await page.click(".ea-side .dt-rare > summary");            // (what it depends on, under More)
  await page.click(`.ea-side [data-dt-act="dep"][data-v="${uses}"]`);
  await page.fill('.ea-side textarea[data-dt="given"]', "The mass of nucleus X is 3.9 x 10^-25 kg.");
  await page.locator('.ea-side textarea[data-dt="given"]').blur();
  const b = partOf(await Q(page), later);
  check(b.depends_on?.includes(uses) && b.given?.some(r => r.sup && r.s === "−25") && b.given.some(r => r.s.includes("3.9 × 10")), "it uses the part named; what is printed for it, its power raised", b);
  await page.fill('.ea-side textarea[data-dt="given"]', "Its energy is $E=\\dfrac{hc}{\\lambda}$ in J.");
  await page.locator('.ea-side textarea[data-dt="given"]').blur();
  await soon(page, () => document.querySelector(".ea-side .dt-givenp .maths svg"));
  const fx = await page.evaluate(k => ({ given: ED.q.parts.find(p => p.label === k).given.some(r => r.tex === "E=\\dfrac{hc}{\\lambda}"), drawn: !!document.querySelector(".ea-side .dt-givenp .maths svg"),
                                         kept: [...bkFormulaKeys(ED.q)].some(k => k.endsWith("|E=\\dfrac{hc}{\\lambda}") && CORE.maths.mathsEntry(k)?.svg) }), later);
  assert.deepEqual(fx, { given: true, drawn: true, kept: true }, "a formula in what is printed for it typeset, drawn and kept");
});

web("the panel: a long parts' list takes the room the details leave, scrolling only in a full column; a click on a part's bare paper makes it the part worked on; the rows of the parts on the screen marked, and kept in sight, as the page scrolls", { at, clock, context }, async page => {
  await edit(page, "modern_2025_p2_q10");
  const room = () => page.evaluate(() => {
    const b = $(".ea-ppanel"), side = $(".ea-side"), h = side.getBoundingClientRect().height, max = parseFloat(getComputedStyle(side).maxHeight);
    return { scrolls: b.scrollHeight > b.clientHeight + 1, full: h >= max - 1, over: b.getBoundingClientRect().bottom > side.getBoundingClientRect().bottom + 1 || h > max + 1, half: b.clientHeight >= (max - 10) / 2 - 1 };
  });
  for (const height of [900, 620]) {                         // (the list whole; then too long for the column)
    await page.setViewportSize({ width: 1400, height });
    await frames(page);
    const r = await room();
    check(!r.over && (!r.scrolls || r.full && r.half), `${height} px high: the list in the column, scrolling only once the column is full, at half of it at least`, r);
  }
  const k = await page.evaluate(() => ED.q.parts.at(-1).label);
  const p = await page.evaluate(k => {                       // (the paper left of the part's frame: nothing there)
    const sf = edSurfaceOf({ fk: `q:${k}` }), f = sf.frames[0].el.getBoundingClientRect(), s = sf.el.getBoundingClientRect();
    f.top < 200 || ($(".ed-desk").scrollTop += f.top - 200);
    const g = sf.frames[0].el.getBoundingClientRect();
    return { x: s.left + 3, y: g.top + Math.min(20, g.height / 2) };
  }, k);
  await page.mouse.click(p.x, p.y);
  await until(page, k => ED.part === k && !ED.sels.length && $(`.ed-orow[data-k="${k}"]`).getAttribute("aria-selected") === "true", k, `${k} the part worked on`);
  await page.evaluate(() => { $(".ed-desk").scrollTop = 0; });
  await until(page, () => $(".ed-orow[data-stem]").classList.contains("ed-oseen") && !$$(".ed-orow[data-k]").at(-1).classList.contains("ed-oseen"), null, "the question's text in view, its last part not");
  await page.evaluate(k => { $(`.ed-block[data-key="${k}"]`).scrollIntoView({ block: "center" }); }, k);
  await until(page, k => { const r = $(`.ed-orow[data-k="${k}"]`), b = $(".ea-ppanel").getBoundingClientRect(), y = r.getBoundingClientRect();
    return r.classList.contains("ed-oseen") && !$(".ed-orow[data-stem]").classList.contains("ed-oseen") && y.top >= b.top && y.bottom <= b.bottom; }, k, "the last part in view, its row in the list's sight");
  const sub = await page.evaluate(() => ED.q.parts.find(p => p.label.includes(".") && $(`.ed-block[data-key="${ptUp(p.label)}"]`)).label);
  for (const [past, lit] of [[5, false], [-40, true]]) {     // (a lead-in's text just under the bar, its paper's foot in view; then its text in view)
    await page.evaluate(([k, past]) => { const f = edSurfaceOf({ fk: `q:${ptUp(k)}` }).frames[0].el; $(".ed-desk").scrollTop += f.getBoundingClientRect().bottom - edSeen().top + past; }, [sub, past]);
    await until(page, ([k, lit]) => $(`.ed-orow[data-k="${k}"]`).classList.contains("ed-oseen") && $(`.ed-block[data-key="${ptUp(k)}"]`).getBoundingClientRect().bottom > $(".ea-bar").getBoundingClientRect().bottom
      && $(`.ed-orow[data-k="${ptUp(k)}"]`).classList.contains("ed-oseen") === lit, [sub, lit], `${sub} in view, its lead-in ${lit ? "marked, its text in view" : "not, only its paper's foot"}`);
  }
});

web("parts: one moved up by its tool takes the name of the one before, which takes its, what each uses with it, each row saying what it was; a sub-part deleted, the next takes its name and its lead-in's label; a part put in a level under the one before at that level's indent; a sub-part under a marked part takes its marks, what it uses and its marking, the new one typed in; a part added after the last of 0 marks, typed in, what it lacks listed", { at, clock, context }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const tops = await page.evaluate(() => ED.q.parts.filter(p => !p.parent).map(p => p.label));   // (a, b, c, d)
  const [A, B, Cc] = tops;
  const sub = await page.evaluate(A => ED.q.parts.filter(p => p.parent === A).map(p => p.label), A);   // (a.i, a.ii)
  // B uses the last of A's; C moved up is B, B (with what it uses) is C
  await page.evaluate(([B, uses]) => edChange(q => { q.parts.find(p => p.label === B).depends_on = [uses]; }), [B, sub.at(-1)]);
  const cText = (await textIn(page, `q:${Cc}`)).id;
  await page.click(`.ed-orow[data-k="${Cc}"] .ed-oacts [data-op="up"]`);
  const q1 = await Q(page);
  const moved = await page.evaluate(([id, B]) => ({ text: ED.q.pieces[B].objects.some(o => o.id === id), slots: ED.q.pieces[B].objects.filter(o => o.t === "slot").map(o => o.part),
    ms: (function slots(l) { return l.flatMap(o => o.t === "slot" ? [o] : [...slots(o.children || []), ...(o.cells || []).flatMap(c => slots(c.children || []))]); })(ED.q.ms[B].objects).filter(o => o.k !== "num").map(o => o.part),
    was: [...document.querySelectorAll(".ed-was")].map(e => e.textContent).join() }), [cText, B]);
  check(moved.text && moved.slots.every(p => p === B) && moved.ms.every(p => p === B) && partOf(q1, Cc).depends_on?.join() === sub.at(-1), `${named(Cc)} moved up by its tool is ${named(B)}, and the old ${named(B)} (with what it uses) is ${named(Cc)}`, moved);
  check(moved.was.includes(`was ${named(Cc)}`) && moved.was.includes(`was ${named(B)}`), "after the move each relabelled row says what it was", moved.was);
  await page.keyboard.press("Control+z");
  // the first sub-part deleted from its menu: the second takes its name, and carries its lead-in's label
  await page.click(`.ed-orow[data-k="${sub[0]}"]`, { button: "right" });
  await page.click(`.pop [data-op="remove"][data-k="${sub[0]}"]`);
  const gone = await page.evaluate(k => ({ labels: ED.q.parts.map(p => p.label), slots: ED.q.pieces[k].objects.filter(o => o.t === "slot" && o.k === "label").map(o => o.part).sort() }), sub[0]);
  check(gone.labels.join() === [A, ...sub.slice(0, -1), B, ...tops.slice(2)].join() && gone.slots.join() === [A, sub[0]].join(), `${named(sub[0])} deleted, ${named(sub[1])} is ${named(sub[0])} and carries ${named(A)}'s label`, gone);
  await page.keyboard.press("Control+z");
  // B in a level: under A, the next of its sub-parts, its text at the last one's indent
  await page.focus(`.ed-orow[data-k="${B}"]`);               // (a row's level by the keyboard: Alt+→)
  await page.keyboard.press("Alt+ArrowRight");
  const ind = await page.evaluate(([A, n, last]) => { const k = ED.q.parts.filter(p => p.parent === A).map(p => p.label)[n], p = ED.q.pieces[k], t = p?.objects.find(o => o.t === "text"), t2 = ED.q.pieces[last].objects.find(o => o.t === "text");
    return { k, label: p?.objects.find(o => o.t === "slot" && o.k === "label")?.part, x: t && Math.round(t.x * 10) / 10, at: Math.round(t2.x * 10) / 10 }; }, [A, sub.length, sub.at(-1)]);
  check(ind.k && ind.label === ind.k && ind.x === ind.at, `${named(B)} in a level is under ${named(A)}, its text at its level's indent`, ind);
  await page.keyboard.press("Control+z");
  // a sub-part under B, a marked part: B(i) takes its marks, what it uses and its marking; B is a lead-in
  const q0 = await Q(page), bWas = partOf(q0, B), bRow = q0.ms[B];
  await page.evaluate(B => ptDo("sub", B), B);
  await until(page, B => ET?.ref?.fk === `q:${B}.ii`, B, "the new sub-part typed in");
  const sub1 = await Q(page), bi = partOf(sub1, `${B}.i`);
  check(partOf(sub1, B).marks == null && bi?.marks === bWas.marks && bi.depends_on?.join() === bWas.depends_on?.join() && sub1.ms[`${B}.i`] === bRow && !(B in sub1.ms),
        `a sub-part under ${named(B)}: ${named(B)}(i) takes its marks, what it uses and its marking`, bi);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  // the toolbar's Part: the places shown on the page; the one after the last adds the next, typed in at once
  const last = tops.at(-1), next = String.fromCharCode(last.charCodeAt(0) + 1);
  await page.click('[data-pt="addpart"]');
  await page.click(`.ed-pslots .ed-slot[data-op="after"][data-k="${last}"]`);
  await until(page, next => ET?.ref?.fk === `q:${next}`, next, "the new part typed in");
  const e0 = await page.evaluate(next => ({ marks: ED.q.parts.find(p => p.label === next).marks, shown: fillSlots(ED.q, ED.q.pieces[next], 1).objects.find(o => o.t === "slot" && o.k === "marks")?._fill?.s }), next);
  assert.deepEqual(e0, { marks: 0, shown: "0" }, "a new part's marks are 0, a 0 shown");
  await page.keyboard.type("Explain your answer.");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.click(".dt-topline");
  const warns = await page.evaluate(() => [...document.querySelectorAll(".dt-win .dt-wl")].map(e => e.textContent));
  check(warns.includes(`${named(next)} has no marks`) && warns.includes(`${named(next)}'s marking is empty`), "what the new part still needs is listed", warns.join("; "));
});

web("a question's text: left empty with parts, folded away, its number on the first part's line, added again with its number; no parts: the question its text with its own marks and marking; a part added takes them; its one part made the question itself, saved so", { at, clock, context }, async page => {
  await page.evaluate(() => go("library"));
  await until(page, () => document.querySelector('.ph-actions [data-act="new-question"]'), null, "My library");
  await page.click('.ph-actions [data-act="new-question"]');
  await page.click('.app [role="dialog"] .dialog-actions button:nth-child(2)');
  await until(page, () => ED.isNew && ET?.ref?.fk === "q:stem", null, "a new question typed in");
  await page.keyboard.press("Escape");
  await page.evaluate(() => ptDo("parts"));
  await until(page, () => ET?.ref?.fk === "q:a", null, "(a) typed in");
  await page.keyboard.press("Escape");
  await until(page, () => document.querySelector('.ed-addstem[data-pt="stem"]'), null, "the line to add the question's text");
  assert.deepEqual(await page.evaluate(() => ({ stem: !!ED.q.pieces.stem, num: ED.q.pieces.a.objects.some(o => o.t === "slot" && o.k === "num") })), { stem: false, num: true }, "left empty, folded away, its number on (a)'s line");
  await page.click('.ed-addstem[data-pt="stem"]');
  await until(page, () => ET?.ref?.fk === "q:stem", null, "the question's text typed in");
  await page.keyboard.type("A ball is thrown upwards.");
  await page.keyboard.press("Escape");
  assert.ok(await page.evaluate(() => !!ED.q.pieces.stem && !$('.ed-addstem[data-pt="stem"]') && ED.q.pieces.stem.objects.some(o => o.t === "slot" && o.k === "num")), "added again, its number with it");
  await page.evaluate(() => { ptDo("remove", "b"); ptDo("remove", "a"); });
  const whole = await page.evaluate(() => ({ parts: ED.q.parts.length, row: !!ED.q.ms.q, marksSlot: ED.q.pieces.stem.objects.some(o => o.t === "slot" && o.k === "marks"), warn: dtWarnings().map(w => w.text).includes("The question has no marks") }));
  assert.deepEqual(whole, { parts: 0, row: true, marksSlot: true, warn: true }, "its last part deleted, the question is its text, with its own marks and marking");
  await page.evaluate(() => ptPick("q"));
  for (let i = 0; i < 2; i++) await page.click('.dt-win [data-dt-act="marks"][data-k="q"][data-d="1"]');
  assert.ok(await page.evaluate(() => ED.q.marks === 2 && ED.q.ms.q.marks === "2"), "its own marks set in its details");
  await page.keyboard.press("Escape");
  await page.evaluate(() => ptDo("end"));
  await page.keyboard.type("Calculate its speed.");
  await page.keyboard.press("Escape");
  assert.deepEqual(await page.evaluate(() => ({ parts: ED.q.parts.map(p => `${p.label}:${p.marks}`).join(), q: !!ED.q.ms.q, a: !!ED.q.ms.a, stemMarks: ED.q.pieces.stem.objects.some(o => o.t === "slot" && o.k === "marks") })),
                   { parts: "a:2", q: false, a: true, stemMarks: false }, "a part added takes the question's marks and marking");
  await page.evaluate(() => ptDo("whole", "a"));
  const merged = await page.evaluate(() => { const ts = ED.q.pieces.stem.objects.filter(o => o.t === "text"); return { parts: ED.q.parts.length, marks: ED.q.marks, x: ts.map(o => o.x) }; });
  check(merged.parts === 0 && merged.marks === 2 && merged.x.length === 2 && Math.abs(merged.x[0] - merged.x[1]) < 0.5, "its one part made the question itself, its text under the question's, at its indent", merged);
  await page.click('[data-ed="save"]');
  await until(page, () => C.byId[ED.id]?.local && C.byId[ED.id].marks === 2, null, "saved");
  assert.ok(await page.evaluate(() => C.byId[ED.id].parts.length === 0), "saved as a question of no parts");
});

web("a new question has no parts till Add parts, its marking its own with the scheme's header; Add parts makes (a) and (b), each row a text to type in, printing its number, label and marks; a lead-in takes a text of its own, its label moved to it, and left empty folds away; a part's bar keeps its height with its tools; a new table and row a text in each cell; a marking piece no place outside its lines; a row grown goes back; the question's text left empty folds away, its number staying on the first part's line through a move and a delete", { at, clock, context }, async page => {
  await page.evaluate(() => loadEditor().then(() => edStartNew("written")));
  await until(page, () => ED.isNew && ET?.ref?.fk === "q:stem", null, "a new question typed in");
  assert.ok(await page.evaluate(() => !ED.q.parts.length && !!ED.q.ms.q && ED.q.pieces.stem.objects.some(o => o.k === "marks") && !!$('.ed-addstem[data-op="parts"]')), "no parts, its marking its own, and Add parts under it");
  assert.deepEqual(await page.evaluate(() => ({ head: !!ED.q.ms_head, text: (JSON.stringify(ED.q.ms.q).match(/"t":"text"/g) || []).length, num: JSON.stringify(ED.q.ms.q).includes('"k":"num"'), marks: JSON.stringify(ED.q.ms.q).includes('"k":"marks"') })),
                   { head: true, text: 2, num: true, marks: true }, "its marking has the scheme's header, the number, the marks, and a text for the answer and the guidance");
  await page.keyboard.type("A ball is thrown upwards.");
  await page.keyboard.press("Escape");
  await page.click('.ed-addstem[data-op="parts"]');
  await until(page, () => ED.q.parts.length === 2, null, "two parts");
  await page.keyboard.press("Escape");
  assert.deepEqual(await page.evaluate(() => ({ parts: ED.q.parts.map(p => p.label).join(), rows: Object.keys(ED.q.ms).join(), text: JSON.stringify(ED.q.ms.b).includes('"t":"text"'), add: !!$('.ed-addstem[data-op="parts"]') })),
                   { parts: "a,b", rows: "a,b", text: true, add: false }, "Add parts makes (a) and (b), each marking row with a text to type in");
  assert.deepEqual(await page.evaluate(() => { edChange(q => { q.parts[0].marks = 2; }); const f = o => JSON.stringify(ED.q.ms[o]); return { a: ["num", "label", "marks"].every(k => f("a").includes(`"k":"${k}"`)), b: ["label", "marks"].every(k => f("b").includes(`"k":"${k}"`)) }; }),
                   { a: true, b: true }, "a part's row prints its number, label and marks as the course's do");
  await page.evaluate(() => ptDo("sub", "a"));
  await page.keyboard.press("Escape");
  await until(page, () => document.querySelector('[data-pt="leadtext"][data-k="a"]'), null, "the lead-in's line for a text");
  const labelsBefore = await page.evaluate(() => ED.q.pieces["a.i"].objects.filter(o => o.k === "label").map(o => o.part).join());
  await page.click('[data-pt="leadtext"][data-k="a"]');
  await until(page, () => ET?.ref?.fk === "q:a", null, "the lead-in typed in");
  await page.keyboard.type("Its height is measured.");
  await page.keyboard.press("Escape");
  await until(page, () => !ET, null, "typing ended");
  const lead = await page.evaluate(() => ({ a: ED.q.pieces.a?.objects.filter(o => o.k === "label").map(o => o.part).join(), i: ED.q.pieces["a.i"].objects.filter(o => o.k === "label").map(o => o.part).join(), marks: ED.q.pieces.a?.objects.some(o => o.k === "marks") }));
  assert.deepEqual({ labelsBefore, ...lead }, { labelsBefore: "a,a.i", a: "a", i: "a.i", marks: false }, "a lead-in takes a text of its own, its label moved to it");
  await page.evaluate(() => { const o = ED.q.pieces.a.objects.find(x => x.t === "text"); txBegin({ fk: "q:a", id: o.id }, null, "all"); });
  await page.keyboard.press("Delete");
  await page.keyboard.press("Escape");
  await until(page, () => !ET, null, "typing ended");
  await page.mouse.click(5, 300);
  assert.ok(await soon(page, () => !ED.q.pieces.a) && await page.evaluate(() => ED.q.pieces["a.i"].objects.filter(o => o.k === "label").map(o => o.part).join() === "a,a.i"), "left empty it folds away, the label back on the part under it");
  const barHeights = await page.evaluate(() => { const bar = $('.ed-block[data-key="b"] > .ed-plabel'), acts = bar.querySelector(".ed-oacts"), on = bar.offsetHeight;
    acts.style.display = "none"; const off = bar.offsetHeight; acts.style.display = ""; return [on, off]; });
  assert.equal(barHeights[0], barHeights[1], "a part's tools in its bar make it no taller");
  const table = await page.evaluate(() => { const fk = "q:stem", at = { fk, x: 24, y: 40, room: 300, line: 40, move: [], below: 8, next: 0, last: 30, bottom: 30 }; tbNew(at);
    const t = ED.q.pieces.stem.objects.find(o => o.t === "table"); return { cells: t.cells.length, each: t.cells.every(c => c.children.length === 1 && c.children[0].t === "text"), ids: new Set(t.cells.map(c => c.children[0].id)).size === t.cells.length }; });
  assert.deepEqual(table, { cells: 9, each: true, ids: true }, "a new table has a text in each cell");
  assert.equal(await page.evaluate(() => { const t = ED.q.pieces.stem.objects.find(o => o.t === "table"); ED.sels = [{ fk: "q:stem", id: t.id }]; ED.tbSel = { fk: "q:stem", id: t.id, r0: 0, r1: 0, c0: 0, c1: 0 }; tbAction("addrow");
    const u = ED.q.pieces.stem.objects.find(o => o.t === "table"); return u.cells.length === 12 && u.cells.every(c => c.children?.length === 1); }), true, "and a row added has one in each of its cells");
  assert.ok(await page.evaluate(() => { const sf = edSurfaceOf({ fk: "ms:b" }), fr = sf?.frames.find(f => f.fk === "ms:b"); if (!fr) return false; const r = fr.el.getBoundingClientRect(); return !!edAddAt(sf, r.left + 20, r.bottom + 60)?.cell; }), "a marking piece offers no place outside its lines");
  const shrunk = await page.evaluate(() => { const row = ED.q.ms.b.objects.find(o => o.t === "table"), h0 = row.rows[0], cell = row.cells.find(c => c.children?.some(o => o.t === "text")), id = `o${edMaxId() + 1}`;
    edChange(q => { const t = q.ms.b.objects.find(x => x.t === "table"); t.cells.find(c => c.c === cell.c).children.push({ id, t: "img", src: "x", x: 4, y: 4, w: 50, h: 200 }); }); const grown = ED.q.ms.b.objects.find(x => x.t === "table").rows[0];
    edChange(q => { const c = q.ms.b.objects.find(x => x.t === "table").cells.find(c => c.c === cell.c); c.children = c.children.filter(x => x.id !== id); }); return [h0, grown, ED.q.ms.b.objects.find(x => x.t === "table").rows[0]]; });
  check(shrunk[1] > 200 && Math.abs(shrunk[2] - shrunk[0]) < 0.5, "a marking row grown goes back when what grew it moves away", shrunk);
  await page.evaluate(() => loadEditor().then(() => edStartNew("written")));
  await until(page, () => ED.isNew && ET?.ref?.fk === "q:stem" && !ED.q.pieces.b && !ED.q.pieces.a, null, "another new question");
  await page.evaluate(() => ptDo("parts"));
  await page.keyboard.press("Escape");
  await until(page, () => document.querySelector('.ed-addstem[data-pt="stem"]'), null, "the line to add the question's text");
  assert.ok(await page.evaluate(() => !ED.q.pieces.stem && ED.q.pieces.a.objects.some(o => o.k === "num")), "Add parts with the question's text left empty folds it away, its number on (a)");
  const tools = await page.evaluate(() => { const bar = $('.ed-block[data-key="a"] > .ed-plabel'); return $$(".ed-oacts button", bar).map(b => b.dataset.op || "more").join(); });
  check(/after/.test(tools) && /sub/.test(tools), "a part's bar on the page has Add a part and Add a sub-part", tools);
  const numOn = () => page.evaluate(() => Object.entries(ED.q.pieces).filter(([, p]) => p.objects?.some(o => o.k === "num")).map(([k]) => k).join());
  await page.evaluate(() => ptDo("down", "a"));
  await page.keyboard.press("Escape");
  assert.equal(await numOn(), "a", "(a) moved down, the question's number stays on the first part's line");
  await page.evaluate(() => ptDo("sub", "b"));
  await page.keyboard.press("Escape");
  await page.evaluate(() => ptDo("remove", "a"));
  assert.equal(await numOn(), "a.i", "(a) deleted, the number goes on the first part's line, a sub-part's under a lead-in with no text");
});

web("frames no part owns: a part added beside merged marking rows keeps them, one step undone whole; a change that throws leaves the copy as it was; a part added keeps a question's sources and its either/or; a copy keeps its sources and paper's number through a backup and its import; a paper file holding it comes in whole, a question it cannot read said", { at, clock, context }, async page => {
  const addLast = async () => {
    const last = await page.evaluate(() => ED.q.parts.at(-1).label);
    await page.click('[data-pt="addpart"]');
    await page.click(`.ed-pslots .ed-slot[data-op="after"][data-k="${last}"]`);
    await until(page, () => ET, null, "the new part typed in");
    await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  };
  const frames_ = () => page.evaluate(() => ({ parts: ED.q.parts.map(p => p.label).join(), pieces: Object.keys(ED.q.pieces).join(), undo: ED.undo.length,
    ms: Object.entries(ED.q.ms).map(([k, f]) => f.same ? `${k}>${f.same}` : k).join(), alts: (ED.q.alternatives || []).join() }));
  const nextOf = parts => String.fromCharCode(parts.split(",").filter(l => !l.includes(".")).at(-1).charCodeAt(0) + 1);
  await page.evaluate(() => loadCourse("higher-chemistry"));
  await edit(page, "revised_higher_2012_p2_q1");
  const merged0 = await frames_();
  await addLast();
  const merged1 = await frames_();
  await page.keyboard.press("Control+z");
  const n = nextOf(merged0.parts);
  check(merged0.ms.includes(">") && merged1.ms === `${merged0.ms},${n}` && merged1.parts === `${merged0.parts},${n}` && merged1.undo === 1 && JSON.stringify(await frames_()) === JSON.stringify(merged0),
        "a part added beside merged marking rows keeps them, one step undone whole", [merged0, merged1]);
  const rolled = await page.evaluate(() => {
    const was = edSnap(), steps = ED.undo.length, err = console.error, said = $$("#toasts .toast").length;
    console.error = () => {};
    edChange(q => { q.parts.pop(); delete q.pieces.a; throw new Error("a test's"); });
    console.error = err;
    return edSnap() === was && ED.undo.length === steps && $$("#toasts .toast").length === said + 1;
  });
  assert.ok(rolled, "a change that throws leaves the copy as it was, and says so");
  await page.evaluate(() => loadCourse("n5-history"));
  await edit(page, "modern_2023_p1_q30");
  const hist0 = await frames_();
  await addLast();
  const hist1 = await frames_(), sources = hist0.pieces.split(",").filter(k => k.startsWith("source:"));
  check(sources.length > 0 && sources.every(k => hist1.pieces.includes(k)) && hist1.parts === `${hist0.parts},${nextOf(hist0.parts)}` && hist0.alts && hist1.alts === hist0.alts,
        "a part added keeps the question's sources and its either/or", [hist0, hist1]);
  await page.evaluate(() => edChange(q => { q.meta.summary = "Sources kept"; }));
  await page.keyboard.press("Control+s");
  await until(page, () => C.mine.length === 1 && location.pathname.includes("/edit/local-"), null, "the copy saved");
  const srcs = () => page.evaluate(() => C.mine.map(e => Object.keys(BK.recs.get(e.id).q.pieces).filter(k => k.startsWith("source:")).join()));
  const saved = await srcs();
  const back = await page.evaluate(async () => {
    const file = new File([JSON.stringify(bkBackup())], "backup.json");
    bkDelete([C.mine[0].id]);
    const { added, refused } = await bkImport([file]);
    return { added, refused: refused || 0 };
  });
  const restored = await srcs(), printed = await page.evaluate(() => [BK.recs.get(C.mine[0].id).q.source?.q, C.mine[0].source.q]);
  check(saved.join() === sources.join() && back.added === 1 && !back.refused && restored.join() === saved.join(), "a copy keeps its sources through a backup and its import", { saved, back, restored });
  assert.deepEqual(printed, [30, 30], "a copy keeps its paper's number through a backup and its import");
  await page.evaluate(() => go("library"));
  await until(page, () => document.querySelector(".lb"), null, "My library");
  const paper = await page.evaluate(async () => {
    const own = C.mine[0].id, file = bdFileOf({ ...bdSnap(), title: "Sources", basket: [C.entries.find(e => !e.local && e.id !== C.mine[0].from).id, own] });
    file.questions.push({ ...file.questions[0], id: "local-broken", type: "essay" });
    $("#toasts").innerHTML = "";
    await lbImported([new File([JSON.stringify(file)], "Sources.paper.json")]);
    return { said: $$("#toasts .toast").length, n: bdPaperList().find(p => p.title === "Sources")?.snap.basket.length };
  });
  check(paper.n === 2 && paper.said === 1, "a paper file holding it comes in whole, and a question it cannot read is said", paper);
});

web("rename: a question renamed and saved is called by its name; My library's Rename names it, the editor's copy with it; an empty name gives it its name as made", { at, clock, context }, async page => {
  await edit(page, "modern_2026_p2_q6");
  await page.click("[data-ed-title] .ea-tname");
  await page.fill(".ea-tinput", "Nuclear decay, my set");
  await page.press(".ea-tinput", "Enter");
  await save(page);
  const id = await page.evaluate(() => ED.id);
  assert.ok(await page.evaluate(id => shortLabel(C.byId[id]) === "Nuclear decay, my set" && longLabel(C.byId[id]) === "Nuclear decay, my set", id), "saved, the copy is called by its name");
  await page.evaluate(() => { LB.toMine = true; go("library"); });
  await until(page, id => document.querySelector(`[data-lb-open="q:${id}"]`), id, "its card in My library");
  const rename = async name => {
    await page.click(`[data-lb-open="q:${id}"] [data-act="lb-menu"]`);
    await page.click('.pop [data-act="lb-qrename"]');
    await page.fill("#dlg-name", name);
    await page.press("#dlg-name", "Enter");
  };
  await rename("Decay again");
  assert.ok(await soon(page, id => shortLabel(C.byId[id]) === "Decay again" && ED.q.meta.summary === "Decay again" && !edDirty(), id), "My library's Rename names it, the editor's copy with it");
  await rename("");
  assert.ok(await soon(page, id => !bkName(C.q[id]) && shortLabel(C.byId[id]).startsWith("Your "), id), `an empty name gives it its name as made: ${await page.evaluate(id => shortLabel(C.byId[id]), id)}`);
});

web("a copy keeps what its pages need: its paper's supplementary sheets (N5 Geography's map), its either/or marked out of one alternative (AH Biology), its marks over unmarked sub-parts (AH Statistics), a stem printing only its number; a first change elsewhere leaves the marking rows as printed", { at, clock, context }, async page => {
  const copyOf = async (course, id) => {
    await page.evaluate(c => loadCourse(c), course);
    await edit(page, id);
    await page.evaluate(() => edChange(q => { (q.meta ||= {}).summary = "Mine"; }));
    await page.keyboard.press("Control+s");
    await until(page, () => location.pathname.includes("/edit/local-") && C.byId[ED.id]?.local, null, "the copy saved");
    return page.evaluate(from => { const e = C.byId[ED.id], d = structuredClone(ED.q); dtDerive(d);
      return { sheets: suppsOf(ED.id).map(s => s.title).join(), bank: suppsOf(from).map(s => s.title).join(), alts: (e.alternatives || []).join(), marks: [e.marks, d.marks, C.byId[from].marks],
               bankAlts: (C.byId[from].alternatives || []).join(), warns: dtWarnings(d).map(w => w.text).join("; "), stem: !!BK.recs.get(ED.id).q.pieces.stem }; }, id);
  };
  const geo = await copyOf("n5-geography", "modern_2026_p1_q1"), bio = await copyOf("ah-biology", "modern_2026_p2_q12"), stats = await copyOf("ah-statistics", "modern_2019_p1_q11");
  check(geo.sheets && geo.sheets === geo.bank, "a copy keeps its paper's supplementary sheets", geo);
  check(bio.alts && bio.alts === bio.bankAlts && new Set(bio.marks).size === 1, "a copy keeps its either/or, marked out of one alternative", bio);
  check(new Set(stats.marks).size === 1 && !stats.warns, "a part marked over its sub-parts keeps its marks, and they lack none", stats);
  const worded = await copyOf("n5-fashion-and-textile-technology", "modern_2026_p1_q2");
  check(worded.stem, "saved, a stem printing only \"Question 2\" keeps its line", worded);
  await page.evaluate(() => loadCourse("n5-applications-of-mathematics"));   // (its marking rows printed tighter than the papers' margin)
  await edit(page, "modern_2026_p2_q6");
  const rows = () => page.evaluate(() => JSON.stringify(Object.values(ED.q.ms).flatMap(f => (f.objects || []).filter(o => o.t === "table").map(t => t.rows))));
  const printedRows = await rows();
  await page.evaluate(() => edChange(q => { (q.meta ||= {}).summary = "Changed elsewhere"; }));
  assert.equal(await rows(), printedRows, "a first change elsewhere leaves the marking rows as printed");
});
