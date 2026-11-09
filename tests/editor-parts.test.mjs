// The editor's question and its parts: the details (the panel, the window's table, a part's marks over its printed
// marks, its topic, demand, relationships, what it uses and what is printed for it), the parts moved, deleted, put in a
// level, given sub-parts and added; a question's text optional where it has parts, a question of no parts; a new
// question's parts and marking; a part's bar on the page; frames no part owns (merged marking rows, sources) kept;
// renaming a question; a part's skills; and what a copy keeps of what its pages need.
import { web, frames, assert } from "./site.mjs";
import { edit, where, seen, openParts, check, until, soon, status, textIn, save } from "./ed.mjs";

const at = "higher-physics/browse", clock = true, context = { reducedMotion: "reduce" };   // (the page scrolled to a part at once)
const Q = page => page.evaluate(() => JSON.parse(JSON.stringify({ parts: ED.q.parts, meta: ED.q.meta, marks: ED.q.marks, ms: Object.fromEntries(Object.entries(ED.q.ms).map(([k, v]) => [k, v.marks])) })));
const named = label => label.split(".").map(x => `(${x})`).join("");
const partOf = (q, label) => q.parts.find(p => p.label === label);
// a part picked in the sidebar: its details in the panel
async function pickPart(page, k) {
  await openParts(page);
  await page.click(`.ed-orow[data-k="${k}"] .ed-olbl`);
  await until(page, k => document.querySelector(".ea-side .ed-phead b")?.textContent === `Part ${k.split(".").map(x => `(${x})`).join("")}`, k, `${k}'s details in the panel`);
}

web("details: a row a part in Parts, its whole name, a lead-in so marked; the window's table, every part's, the page under it still; a mark more, the total and the marking row following; a topic, the question's topics following; non-routine, so the question; Ctrl+Z in the window, Esc closing it", { at, clock, context }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const q0 = await Q(page);
  await openParts(page);
  const rows = await page.evaluate(() => ({ n: document.querySelectorAll(".ed-orow[data-k]").length, lead: document.querySelectorAll(".ed-orow.lead").length, labels: [...document.querySelectorAll(".ed-orow[data-k] .ed-olbl")].map(e => e.textContent).join(" ") }));
  const leads = q0.parts.filter(p => q0.parts.some(c => c.parent === p.label)).length;
  assert.deepEqual(rows, { n: q0.parts.length, lead: leads, labels: q0.parts.map(p => named(p.label)).join(" ") });
  assert.ok((await page.textContent(".dt-topline")).includes("This question"), "a line at the panel's top says what the question has");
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
  await page.click(`.ed-dt tr[data-k="${k}"] [data-dt-act="demand"][data-v="non"]`);
  q1 = await Q(page);
  assert.ok(partOf(q1, k).meta.routine === false && q1.meta.routine === false, "non-routine, so is the question");
  await page.keyboard.press("Control+z");
  assert.ok(partOf(await Q(page), k).meta.routine !== false && !!(await page.$(".dt-win")), "Ctrl+Z undoes in the window, which stays open");
  await page.keyboard.press("Control+y");
  await page.keyboard.press("Escape");
  assert.ok(!(await page.$(".dt-win")) && !(await page.evaluate(() => DT.top)), "Esc closes the window");
});

web("details: a part picked in the sidebar, its details in the panel; a text in it picked, its size in the bars' row, its place under Layout, which opens under its button and stays open; its printed marks clicked open − n +, stepped by the arrow keys and put back by Esc, + and Enter one undo step; relationships searched and ticked; what it uses and what is printed for it, a formula there typeset and kept", { at, clock, context }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const k = await page.evaluate(() => ED.q.parts.find(p => p.marks != null && ED.q.pieces[p.label]?.objects.some(o => o.t === "slot" && o.k === "marks")).label);
  await pickPart(page, k);
  const t = await textIn(page, `q:${k}`), p = await seen(page, t.id);
  await page.mouse.click(p.x, p.y);
  const props = await page.evaluate(k => ({ picked: ED.sels.map(r => r.id).join(), marks: !!$(`.ea-side [data-dt-act="marks"][data-k="${k}"]`), inPanel: !!$(".ea-side [data-ed-prop]"),
    fold: $(".ea-props details[data-ed-fold]")?.open, x: $('.ea-props [data-ed-prop="x"]')?.checkVisibility(), size: $('.ea-props [data-ed-prop="size"]')?.checkVisibility() }), k);
  assert.deepEqual(props, { picked: t.id, marks: true, inPanel: false, fold: false, x: false, size: true }, "a text picked: its part's details in the panel, its size in the bars' row, its place under Layout");
  await page.click(".ea-props details[data-ed-fold] > summary");
  const below = await page.evaluate(() => { const d = $(".ea-props details[data-ed-fold]"), s = d.querySelector("summary").getBoundingClientRect(), p = d.querySelector(":scope > .ed-props").getBoundingClientRect();
    return Math.abs(p.left - s.left) < 1 && p.top >= s.bottom && p.top - s.bottom < 12; });
  await page.evaluate(() => edPanels());
  const kept = await page.evaluate(() => $(".ea-props details[data-ed-fold]").open && $('.ea-props [data-ed-prop="x"]').checkVisibility());
  await page.click(".ea-props details[data-ed-fold] > summary");
  assert.ok(below && kept, "Layout opens under its button, and stays open as the panel is drawn again");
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
  await page.click('.dt-markpop [data-mk="1"]');
  await page.keyboard.press("Enter");
  const m3 = await marks();
  await page.keyboard.press("Control+z");
  const m4 = await marks();
  check(m3.part === m0.part + 1 && m3.undo === m0.undo + 1 && m4.part === m0.part && !(await page.$(".dt-markpop")), "+ then Enter keeps a mark more, one undo step", [m3, m4]);
  for (let i = 0; i < 3 && await page.evaluate(() => ED.sels.length || ED.part); i++) await page.keyboard.press("Escape");
  await page.click('.ea-side [data-dt-act="rels"]');
  await page.fill(".dt-relpop [data-dt-find]", "hf");
  const shown = await page.evaluate(() => [...document.querySelectorAll(".dt-rel")].filter(e => !e.hidden).map(e => e.querySelector("input").value));
  check(shown.length >= 1 && await page.evaluate(() => [...document.querySelectorAll(".dt-rel")].filter(e => !e.hidden).every(e => e.dataset.name.toLowerCase().includes("hf"))), "a search narrows the relationships", shown);
  await page.check(`.dt-relpop label:has(input[value="${shown[0]}"])`);   // (the site's tick box: its label, the input under its box)
  await page.click('.dt-relpop [data-dt-act="close"]');
  assert.ok(partOf(await Q(page), k).meta.formulas.includes(shown[0]), "a relationship ticked");
  // a later part uses an earlier one; what is printed for it, its power raised; a formula in it typeset, drawn and kept
  const [later, uses] = await page.evaluate(() => { const ps = ED.q.parts.filter(p => ED.q.pieces[p.label] && !ED.q.parts.some(c => c.parent === p.label)); return [ps.at(-2).label, ps[0].label]; });
  await pickPart(page, later);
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

web("parts: one moved up by its tool takes the name of the one before, which takes its, what each uses with it, each row saying what it was; a sub-part deleted, the next takes its name and its lead-in's label; a part put in a level under the one before at that level's indent; a sub-part under a marked part takes its marks, what it uses and its marking, the new one typed in; Part's places on the page, after the last a new part of 0 marks, typed in, what it lacks listed", { at, clock, context }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const tops = await page.evaluate(() => ED.q.parts.filter(p => !p.parent).map(p => p.label));   // (a, b, c, d)
  const [A, B, Cc] = tops;
  const sub = await page.evaluate(A => ED.q.parts.filter(p => p.parent === A).map(p => p.label), A);   // (a.i, a.ii)
  // B uses the last of A's; C moved up is B, B (with what it uses) is C
  await page.evaluate(([B, uses]) => edChange(q => { q.parts.find(p => p.label === B).depends_on = [uses]; }), [B, sub.at(-1)]);
  const cText = (await textIn(page, `q:${Cc}`)).id;
  await openParts(page);
  await page.click(`.ed-orow[data-k="${Cc}"] .ed-oacts [data-op="up"]`);
  const q1 = await Q(page);
  const moved = await page.evaluate(([id, B]) => ({ text: ED.q.pieces[B].objects.some(o => o.id === id), slots: ED.q.pieces[B].objects.filter(o => o.t === "slot").map(o => o.part),
    ms: (function slots(l) { return l.flatMap(o => o.t === "slot" ? [o] : [...slots(o.children || []), ...(o.cells || []).flatMap(c => slots(c.children || []))]); })(ED.q.ms[B].objects).filter(o => o.k !== "num").map(o => o.part),
    was: [...document.querySelectorAll(".ed-was")].map(e => e.textContent).join() }), [cText, B]);
  check(moved.text && moved.slots.every(p => p === B) && moved.ms.every(p => p === B) && partOf(q1, Cc).depends_on?.join() === sub.at(-1), `${named(Cc)} moved up by its tool is ${named(B)}, and the old ${named(B)} (with what it uses) is ${named(Cc)}`, moved);
  check(moved.was.includes(`was ${named(Cc)}`) && moved.was.includes(`was ${named(B)}`), "after the move each relabelled row says what it was", moved.was);
  await page.keyboard.press("Control+z");
  // the first sub-part deleted from its menu: the second takes its name, and carries its lead-in's label
  await openParts(page);
  await page.click(`.ed-orow[data-k="${sub[0]}"]`, { button: "right" });
  await page.click(`.pop [data-op="remove"][data-k="${sub[0]}"]`);
  const gone = await page.evaluate(k => ({ labels: ED.q.parts.map(p => p.label), slots: ED.q.pieces[k].objects.filter(o => o.t === "slot" && o.k === "label").map(o => o.part).sort() }), sub[0]);
  check(gone.labels.join() === [A, ...sub.slice(0, -1), B, ...tops.slice(2)].join() && gone.slots.join() === [A, sub[0]].join(), `${named(sub[0])} deleted, ${named(sub[1])} is ${named(sub[0])} and carries ${named(A)}'s label`, gone);
  await page.keyboard.press("Control+z");
  // B in a level: under A, the next of its sub-parts, its text at the last one's indent
  await openParts(page);
  await page.focus(`.ed-orow[data-k="${B}"]`);               // (a row's level by the keyboard: Alt+→)
  await page.keyboard.press("Alt+ArrowRight");
  const ind = await page.evaluate(([A, n, last]) => { const k = ED.q.parts.filter(p => p.parent === A).map(p => p.label)[n], p = ED.q.pieces[k], t = p?.objects.find(o => o.t === "text"), t2 = ED.q.pieces[last].objects.find(o => o.t === "text");
    return { k, label: p?.objects.find(o => o.t === "slot" && o.k === "label")?.part, x: t && Math.round(t.x * 10) / 10, at: Math.round(t2.x * 10) / 10 }; }, [A, sub.length, sub.at(-1)]);
  check(ind.k && ind.label === ind.k && ind.x === ind.at, `${named(B)} in a level is under ${named(A)}, its text at its level's indent`, ind);
  await page.keyboard.press("Control+z");
  // a sub-part under B, a marked part: B(i) takes its marks, what it uses and its marking; B is a lead-in
  const q0 = await Q(page), bWas = partOf(q0, B), bRow = q0.ms[B];
  await openParts(page);
  await page.hover(`.ed-orow[data-k="${B}"]`);               // (a row's tools: ↑ ↓ and ⋯, the rest in ⋯'s menu)
  assert.equal(await page.$$eval(`.ed-orow[data-k="${B}"] .ed-oacts button`, bs => bs.map(b => b.dataset.op || b.dataset.pt).join()), "up,down,rowmenu", "a row's tools are up, down and ⋯");
  await page.click(`.ed-orow[data-k="${B}"] .ed-oacts [data-pt="rowmenu"]`);
  assert.ok((await page.textContent('.pop [data-op="sub"]')).includes(`${named(B)}(ii)`), "⋯ names the sub-part it adds");
  await page.click('.pop [data-op="sub"]');
  await until(page, B => ET?.ref?.fk === `q:${B}.ii`, B, "the new sub-part typed in");
  const sub1 = await Q(page), bi = partOf(sub1, `${B}.i`);
  check(partOf(sub1, B).marks == null && bi?.marks === bWas.marks && bi.depends_on?.join() === bWas.depends_on?.join() && sub1.ms[`${B}.i`] === bRow && !(B in sub1.ms),
        `a sub-part under ${named(B)}: ${named(B)}(i) takes its marks, what it uses and its marking`, bi);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  // the toolbar's Part: the places shown on the page; the one after the last adds the next, typed in at once
  const last = tops.at(-1), next = String.fromCharCode(last.charCodeAt(0) + 1);
  await page.click('[data-pt="addpart"]');
  assert.ok(await page.$$eval(".ed-pslots .ed-slot", n => n.length) > 3 && !(await page.$$eval(".ed-msblock", n => n.length)), "Part shows the places on the page, the marking out of the way");
  await page.click(`.ed-pslots .ed-slot[data-op="after"][data-k="${last}"]`);
  await until(page, next => ET?.ref?.fk === `q:${next}`, next, "the new part typed in");
  assert.ok(!(await page.$(".ed-pslots")), "the places gone");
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

web("a new question has no parts till Add parts, its marking its own with the scheme's header; Add parts makes (a) and (b), each row a text to type in, printing its number, label and marks; a lead-in takes a text of its own, its label moved to it, and left empty folds away; a part's bar keeps its height with its tools; a new table and row a text in each cell; a marking piece no place outside its lines; a row grown goes back; the question's text left empty folds away", { at, clock, context }, async page => {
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
  const barHeights = await page.evaluate(() => { const bar = $('.ed-block[data-key="b"] > .ed-plabel'), acts = bar.querySelector(".ed-oacts") || bar.appendChild(html('<span class="ed-oacts"><button class="iconbtn"></button></span>').firstChild), was = bar.offsetHeight;
    acts.style.display = "flex"; const on = bar.offsetHeight; acts.style.display = ""; return [was, on]; });   // (its tools shown, as on hover)
  assert.equal(barHeights[0], barHeights[1], "pointing at a part's letter moves nothing");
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
  const tools = await page.evaluate(() => { const bar = $('.ed-block[data-key="a"] > .ed-plabel'); ptActs(bar); return $$(".ed-oacts button", bar).map(b => b.dataset.op || "more").join(); });
  check(/after/.test(tools) && /sub/.test(tools), "a part's bar on the page has Add a part and Add a sub-part", tools);
});

web("a part's bar on the page has its sidebar row's tools on hover, ↑ moving the part", { at, clock, context }, async page => {
  await edit(page, "modern_2026_p2_q7");
  const [k, before] = await page.evaluate(() => { const tops = ED.q.parts.filter(p => !p.parent); return [tops[1].label, tops[0].label]; });
  const sel = `.ed-block[data-key="${k}"] > .ed-plabel`, bar = page.locator(sel);
  await bar.scrollIntoViewIfNeeded();
  const r = await bar.boundingBox();
  await page.mouse.move(r.x + 5, r.y + r.height / 2);
  await page.mouse.move(r.x + 60, r.y + r.height / 2, { steps: 4 });
  await until(page, sel => document.querySelectorAll(`${sel} .ed-oacts button`).length === 5, sel, "its tools: up, down, a part after, a sub-part, ⋯");
  const was = await page.evaluate(() => ED.q.parts.map(p => p.label)), under = l => was.filter(x => x.startsWith(`${l}.`)).length;
  await page.click(`${sel} .ed-oacts [data-op="up"]`);
  const now = await page.evaluate(() => ED.q.parts.map(p => p.label)), now_ = l => now.filter(x => x.startsWith(`${l}.`)).length;
  // (it goes over the part before, which takes its name with its sub-parts)
  check(now.filter(l => !l.includes(".")).length === was.filter(l => !l.includes(".")).length && now_(k) === under(before) && now_(before) === under(k), "↑ moves it over the part before", `${was.join(" ")} -> ${now.join(" ")}`);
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
    const was = edSnap(), steps = ED.undo.length, err = console.error;
    console.error = () => {};
    edChange(q => { q.parts.pop(); delete q.pieces.a; throw new Error("a test's"); });
    console.error = err;
    return edSnap() === was && ED.undo.length === steps && /as it was/.test($("#toasts").textContent);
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
    return { said: $("#toasts").textContent, n: bdPaperList().find(p => p.title === "Sources")?.snap.basket.length };
  });
  check(paper.n === 2 && /1 question this site cannot read left out/.test(paper.said), "a paper file holding it comes in whole, and a question it cannot read is said", paper);
});

web("rename: a click on the editor's title renames the question, Unsaved, undone; Esc keeps it; saved, the copy is called by it; My library's Rename names it, the editor's copy with it; an empty name gives it its name as made", { at, clock, context }, async page => {
  await edit(page, "modern_2026_p2_q6");
  const title = () => page.textContent("[data-ed-title]");
  await page.click("[data-ed-title] .ea-tname");
  await page.fill(".ea-tinput", "Nuclear decay, my set");
  await page.press(".ea-tinput", "Enter");
  assert.deepEqual([await title(), await status(page)], ["Nuclear decay, my set", "Unsaved"], "the title renamed, Unsaved");
  await page.keyboard.press("Control+z");
  assert.ok((await title()).endsWith("· a copy") && !(await page.evaluate(() => ED.q.meta.summary)), "Undo takes the name away");
  await page.keyboard.press("Control+Shift+z");
  await page.click("[data-ed-title] .ea-tname");
  await page.press(".ea-tinput", "Escape");
  assert.equal(await title(), "Nuclear decay, my set", "Esc keeps it as it was");
  await save(page);
  const id = await page.evaluate(() => ED.id);
  assert.ok(await page.evaluate(id => shortLabel(C.byId[id]) === "Nuclear decay, my set" && longLabel(C.byId[id]) === "Nuclear decay, my set", id), "saved, the copy is called by its name");
  await page.evaluate(() => { LB.toMine = true; go("library"); });
  await until(page, id => document.querySelector(`[data-lb-open="q:${id}"]`), id, "its card in My library");
  const rename = async name => {
    await page.click(`[data-lb-open="q:${id}"] [data-act="lb-menu"]`);
    await page.click('.pop [data-act="lb-qrename"]');
    await page.fill("#lb-qrename", name);
    await page.press("#lb-qrename", "Enter");
  };
  await rename("Decay again");
  assert.ok(await soon(page, id => shortLabel(C.byId[id]) === "Decay again" && ED.q.meta.summary === "Decay again" && !edDirty(), id), "My library's Rename names it, the editor's copy with it");
  await rename("");
  assert.ok(await soon(page, id => !bkName(C.q[id]) && shortLabel(C.byId[id]).startsWith("Your "), id), `an empty name gives it its name as made: ${await page.evaluate(id => shortLabel(C.byId[id]), id)}`);
});

web("skills a part also tests: none yet, Add; its menu the course's skills; a tick adds one as a tag, Change, the menu still open; Done closes it, Ctrl+Z takes the skill away (AH Chemistry)", { at: "ah-chemistry/edit/modern_2023_p2_q5", clock, context }, async page => {
  await until(page, () => document.querySelector(".ed-sheet"), null, "the editor");
  const k = await page.evaluate(() => ED.q.parts.find(p => !p.parent).label);
  await pickPart(page, k);
  const field = () => page.evaluate(() => { const f = document.querySelector(".ea-side .dt-skills");
    return f && { chips: f.querySelectorAll(".chip").length, tags: f.querySelectorAll(".tag").length, btn: f.querySelector('[data-dt-act="skills"]')?.textContent.trim() }; });
  const mine = () => page.evaluate(k => ED.q.parts.find(p => p.label === k).meta.skills || [], k);
  assert.deepEqual(await field(), { chips: 0, tags: 0, btn: "Add" }, "none yet, no chips: Add");
  await page.click('.ea-side [data-dt-act="skills"]');
  const n = await page.locator(".dt-skillpop .dt-rel").count(), course = await page.evaluate(() => Object.keys(C.tax.topics).filter(dtIsSkill).length);
  assert.ok(n > 1 && n === course, `Add opens a menu of the course's skills: ${n} of ${course}`);
  await page.locator(".dt-skillpop .dt-rel").nth(1).check();   // (the site's tick box: its label, the input under its box)
  assert.deepEqual({ ticked: (await mine()).length, ...await field(), open: await page.isVisible(".dt-skillpop") }, { ticked: 1, chips: 0, tags: 1, btn: "Change", open: true }, "a tick in the menu adds it, a tag in the panel, the menu still open");
  await page.click('.dt-skillpop [data-dt-act="close"]');
  await page.keyboard.press("Control+z");
  assert.ok(!(await mine()).length && !(await page.$(".dt-skillpop")) && (await field()).btn === "Add", "Done closes it; Ctrl+Z takes the skill away");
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
