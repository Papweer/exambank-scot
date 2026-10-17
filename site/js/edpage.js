// The editor's page (#edit.<id>; docs/editor_design.md): under the site's bar, the editor's own (where it was opened
// from, the question's name and whether it is saved; Show original, Versions, Cancel, Save) with the toolbar under it
// (or, while a text is typed in, the text's tools); the question's sheets, each part's marking under it; at the right
// the panel (Picked, or the Question's details), a drawer on narrower screens. Phones get a word instead: questions are
// edited on a tablet, a laptop or a desktop.
// Keeping it (the Save button, the plan's): a bank question is a copy when it is first saved, and then one of yours
// (bank.js); each save keeps a version; what is not saved is kept as a draft as it is made, so a reload or leaving the
// page loses nothing and opening it again puts it back; Cancel discards it, after asking. Opened from the builder, a
// copy saved takes the original's place in the paper; from anywhere else, the editor asks.

let edWasViewport = null;                                   // (the page's own, while the editor has its own)
const edLinked = new Set();                                 // (the bank questions whose drawings bank.js knows: bkLink)

// ---------- the way in: a question's Edit (the bank's: Edit a copy; yours: Edit), New question ----------
function editQuestion(id) {                                  // (the same question as before: where it was left, its undo too)
  if (!C.byId[id]) return;
  ED.back = { hash: location.hash || "#browse", name: BACK_NAMES[state.page] || (state.page === "question" ? "The question" : state.page === "practice" ? "Practice" : "Back") };
  go("edit", id);
}
function edNewQuestion() {
  dialog("A new question", `<p>Which kind? A multiple-choice question starts with five options, A to E; a written one with a part, (a), and its marking. It is in My questions at once.</p>`,
    [["Cancel", "", null], ["Written", "", () => edStartNew("written")], ["Multiple choice", "primary", () => edStartNew("mcq")]]);
}
async function edStartNew(type) {
  const id = await bkNew(type);
  ED.typeFirst = true;                                      // (typed in at once: the question's words)
  editQuestion(id);
}

// ---------- the page ----------
function renderEdit(main, id) {
  const e = C.byId[id];
  if (!e) { main.innerHTML = ""; return go("mine"); }
  if (state.mode === "phone") {
    main.innerHTML = `<div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>Editing needs a bigger screen</h2>
      <p>Questions are edited on a tablet, a laptop or a desktop. On a phone they can be viewed and practised.</p>${btn("Back", "left", { attrs: 'data-act="back"' })}</div>`;
    return;
  }
  if (ED.id !== id || !ED.q) {                              // (another question: the one open kept as a draft first)
    const orig = e.local ? e.from : id;
    if (orig && C.q[orig] && !edLinked.has(orig)) {         // (the bank question's drawings known by their data first: a copy's, or a
      edLinked.add(orig);                                   //  draft's, are then the same pictures, not new ones)
      main.innerHTML = `<p class="hint loading">Opening the question…</p>`;
      bkLink(C.q[orig]).then(() => { if (state.page === "edit" && state.arg === id) render(); });
      return;
    }
    if (ED.q) edDraftFlush();
    edOpen(id);
    ED.back ||= { hash: e.local ? "#mine" : `#question.${id}`, name: e.local ? "My questions" : "The question" };
  }
  edViewport(true);
  main.innerHTML = edPageHtml();
  ED.sideTab = ED.sels.length ? "item" : "question";
  edRefresh();
  edDocking();
  if (ED.draftAt) {                                         // (a draft put back: said, with a way to throw it away)
    const at = ED.draftAt;
    ED.draftAt = null;
    toast(`Your changes not saved, from ${edWhen(at)}, are back`, () => { edRestore(ED.saved); bkDropDraft(ED.id); }, "Discard them");
  }
  if (ED.typeFirst) {
    ED.typeFirst = false;
    const t = edObjects("q:stem").find(o => o.t === "text");
    if (t) txBegin({ fk: "q:stem", id: t.id }, null);
  }
}
const edTitleText = () => { const e = C.byId[ED.id]; return e.local ? longLabel(e) : `${longLabel(e)} · a copy`; };
const edWhat = () => { const e = C.byId[ED.id]; return e.local ? (e.from ? `your copy of ${longLabel(C.byId[e.from] || e)}` : "a question of your own") : "the bank's question: your copy is made when you save"; };
const edSep = () => `<span class="ed-sep" aria-hidden="true"></span>`;
const edTextTools = () => `${btn("Done", "check", { kind: "primary", sm: true, attrs: 'data-tx="done" title="Stop typing (Esc)"' })}${edSep()}
  ${[["b", "Bold (Ctrl+B)", "<b>B</b>"], ["i", "Italic (Ctrl+I)", "<i>I</i>"], ["u", "Underline (Ctrl+U)", "<u>U</u>"]].map(([k, t, l]) => `<button class="iconbtn ed-tb" data-tx="${k}" aria-pressed="false" title="${t}">${l}</button>`).join("")}
  <button class="btn ghost ed-tb" data-tx="sup" aria-pressed="false" title="Raised (Ctrl+.)">x<sup>2</sup><span class="lbl">Raised</span></button>
  <button class="btn ghost ed-tb" data-tx="sub" aria-pressed="false" title="Lowered (Ctrl+,)">x<sub>2</sub><span class="lbl">Lowered</span></button>${edSep()}
  ${btn("Formula", "maths", { kind: "ghost", attrs: 'data-tx="maths" title="A formula at the caret (Ctrl+M)"' })}${btn("Symbols", "", { kind: "ghost", attrs: 'data-tx="sym" title="× · − ° Ω μ and the like, as the papers print them"' })}${edSep()}
  <div class="tabs ed-talign">${[["l", "alignl", "Left"], ["c", "alignc", "Centre"], ["r", "alignr", "Right"], ["j", "alignm", "Justified"]].map(([v, ic, t]) =>
    `<button data-tx="align" data-v="${v}" aria-selected="false" title="${t}">${icon(ic)}</button>`).join("")}</div>
  <button class="btn ghost ed-tb ed-aids" data-tx="aids" aria-pressed="false" title="· between digits, ^ raised, _ lowered, x10^ for × 10 with a power">${icon("check")}<span class="lbl">Typing aids</span></button>${edSep()}
  ${iconbtn("undo", "Undo (Ctrl+Z)", 'data-tx="undo"')}${iconbtn("redo", "Redo (Ctrl+Shift+Z)", 'data-tx="redo"')}
  <span class="ed-tnote" data-ed-tnote></span>`;
function edPageHtml() {
  const t = (ic, l, act, extra = "") => iconbtn(ic, l, `data-ed="${act}" ${extra}`);
  return `<div class="ea">
    <div class="ea-bar"><div class="ea-row">
        <a class="crumb ea-crumb" href="#" data-ed="leave">${icon("left")}<span>${esc(ED.back?.name || "Back")}</span></a>
        <div class="ea-title"><h1 data-ed-title>${esc(edTitleText())}</h1><span class="ed-status" data-ed-status></span></div>
        <div class="ea-acts">${ED.isNew ? "" : `<button class="btn ed-origbtn" data-ed="orig" aria-pressed="false" title="Show the question as the bank has it">${icon("eye")}<span class="lbl">Show original</span></button>`}
          <button class="btn" data-ed="versions" aria-haspopup="true" title="Earlier versions, and the bank's question">${icon("clock")}<span class="lbl">Versions</span></button>
          ${btn("Cancel", "", { attrs: 'data-ed="leave"' })}${btn("Save", "check", { kind: "primary", attrs: 'data-ed="save" title="Save (Ctrl+S)"' })}</div></div>
      <div class="ea-tools" role="toolbar" aria-label="Tools"><span class="ea-group ed-addgroup ed-add-${ED.addMode}">${edAddLabel()}${[["text", "Text"], ["maths", "Formula"], ["picture", "Picture"], ["table", "Table"]]
          .map(([k, l]) => btn(l, k, { kind: "ghost", attrs: `data-ed="add" data-v="${k}" aria-pressed="false"` })).join("")}</span>${edSep()}
        <button class="btn ghost ed-severalbtn" data-ed="mod" data-v="add" data-ed-mod="add" aria-pressed="false" title="Pick several things: each tap or click adds one or takes it away (as Shift-click)">${icon("select")}<span class="lbl">Pick several</span></button>
        ${t("group", "Group (Ctrl+G)", "group")}${t("ungroup", "Ungroup (Ctrl+Shift+G)", "ungroup")}${t("dup", "Duplicate (Ctrl+D)", "dup")}${t("trash", "Delete", "delete")}${edSep()}
        ${t("undo", "Undo (Ctrl+Z)", "undo")}${t("redo", "Redo (Ctrl+Shift+Z)", "redo")}${edSep()}
        <button class="btn ghost ed-snapbtn" data-ed="snap" aria-pressed="true" title="Snap to edges, centres, baselines and the printed place (hold Alt to move freely)">${icon("magnet")}<span class="lbl">Snap</span></button>${edSep()}
        <span class="ed-zoom">${t("zoomout", "Smaller", "zoom", 'data-d="-1"')}<button class="zoomval" data-ed="zoom" data-d="0" title="Fit to the space" data-ed-zoom></button>${t("zoomin", "Larger", "zoom", 'data-d="1"')}</span>
        <span class="grow"></span><button class="btn ea-propsbtn" data-ed="drawer" data-v="open" aria-pressed="false">${icon("sliders")}<span class="lbl">Properties</span></button></div>
      <div class="ea-tools ea-ttools" role="toolbar" aria-label="Text" hidden>${edTextTools()}</div></div>
    <div class="ea-body"><div class="ea-desk"><div class="ed-armstrip" hidden>${icon("plus")}<span data-ed-armtext></span>${btn("Cancel", "", { sm: true, attrs: 'data-ed="disarm"' })}</div>
      <div class="ed-pickstrip" hidden>${icon("select")}<span>Tap or click things to add them or take them away · <b data-ed-count></b></span>
        ${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-ed="mod" data-v="add"' })}</div><div class="desk ed-desk"><div id="ed-canvas" class="ed-canvas"></div></div></div>
      <aside class="ea-side panel"><div class="ea-dhead"><b>Properties</b>${iconbtn("x", "Close", 'data-ed="drawer" data-v=""')}</div>
        <div class="tabs ed-sidetabs" role="tablist">${[["item", "Picked"], ["question", "Question"]].map(([v, l]) =>
          `<button role="tab" data-ed="sidetab" data-v="${v}" aria-selected="${ED.sideTab === v}"><span class="lbl">${l}</span></button>`).join("")}</div>
        <div data-ed-panel="${ED.sideTab}"></div></aside></div>
    <div class="ed-scrim" data-ed="drawer" data-v=""></div></div>`;
}
// The Add group's start: "Add" ("point"); "Add into" with the piece it goes into, which can be changed ("into"); "Add to"
// the piece a click adds to, the buttons also dragged onto the page ("drag")
function edFrames() {                                       // every piece and marking row, in order: [fk, name]
  const q = ED.q, mcq = q.type === "mcq";
  return [...orderedPieces(q).map(([k]) => [`q:${k}`, k === "stem" ? (mcq ? "The question" : "The stem") : label(k)]),
          ...edMsKeys(q).map(k => [`ms:${k}`, k === "q" ? "The marking" : `Marking for ${label(k)}`])];
}
const edFrameLabel = fk => edFrames().find(f => f[0] === fk)?.[1] || "The question";
const edFrameIn = fk => edFrameLabel(fk).replace(/^The /, "the ").replace(/^Marking/, "the marking");   // ("Add to the stem")
function edAddLabel() {
  if (ED.addMode === "into") return `<label class="ed-addinto"><span class="ea-glabel">Add into</span><span class="field select"><select data-ed-into aria-label="The piece a new thing goes into">${edFrames().map(([fk, n]) =>
    `<option value="${fk}" ${fk === edTargetFrame() ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>${icon("down", "caret")}</span></label>`;
  if (ED.addMode === "drag") return `<span class="ea-glabel" data-ed-addto title="A click adds to the end of this part; drag a button onto the page to place it">Add to ${esc(edFrameIn(edTargetFrame()))}</span>`;
  return `<span class="ea-glabel">Add</span>`;
}
document.addEventListener("change", ev => {                 // ("into") another piece chosen: what is added goes there
  if (!ev.target.matches?.("[data-ed-into]")) return;
  ED.lastFk = ev.target.value;
  edSelect([]);
});
// ("drag") an Add button dragged onto the page: it goes where it is let go (a ghost there, a chip with the pointer)
let edAddDrag = null, edAddDragged = false;
document.addEventListener("pointerdown", ev => {
  const b = ev.target.closest?.('[data-ed="add"]');
  if (!b || ED.addMode !== "drag" || ev.button > 0 || state.page !== "edit") return;
  edAddDrag = { kind: b.dataset.v, x: ev.clientX, y: ev.clientY, id: ev.pointerId, on: false };
});
document.addEventListener("pointermove", ev => {
  const d = edAddDrag;
  if (!d || ev.pointerId !== d.id) return;
  if (!d.on) {
    if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return;
    d.on = true;
    d.chip = html(`<div class="ed-addchip">${icon(d.kind)}<span>${ED_ADD[d.kind][0]}</span></div>`).firstChild;
    document.body.append(d.chip);
    document.body.classList.add("ed-adddragging");
  }
  Object.assign(d.chip.style, { left: `${ev.clientX + 12}px`, top: `${ev.clientY + 12}px` });
  const sheet = document.elementsFromPoint(ev.clientX, ev.clientY).find(e => e.classList?.contains("ed-sheet"));
  d.sf = sheet?._sf || null;
  edAddGhost(d.sf, d.sf && edAddAt(d.sf, ev.clientX, ev.clientY), d.kind);
  if (!d.sf) for (const sf of ED.surfaces) sf.over.querySelector(".ed-addghost")?.remove();
});
function edAddDrop(ev) {
  const d = edAddDrag;
  if (!d || ev.pointerId !== d.id) return;
  edAddDrag = null;
  if (!d.on) return;                                        // (no drag: a click, which adds to the piece named)
  d.chip.remove();
  document.body.classList.remove("ed-adddragging");
  for (const sf of ED.surfaces) sf.over.querySelector(".ed-addghost")?.remove();
  edAddDragged = true;                                      // (the click the release makes is not an add)
  setTimeout(() => { edAddDragged = false; }, 400);
  const at = ev.type === "pointerup" && d.sf && edAddAt(d.sf, ev.clientX, ev.clientY);
  if (at) edAdd(d.kind, at);
}
document.addEventListener("pointerup", edAddDrop);
document.addEventListener("pointercancel", edAddDrop);

function edSideTab(v) {
  ED.sideTab = v;
  for (const b of $$('[data-ed="sidetab"]')) b.setAttribute("aria-selected", String(b.dataset.v === v));
  for (const el of $$("[data-ed-panel]")) { el.dataset.edPanel = v; el.innerHTML = edPanelHtml(v); }
}
function edDrawer(open) {                                   // (narrow screens: the panel over the page)
  ED.drawer = open;
  $(".ea-side")?.classList.toggle("open", open);
  $(".ed-scrim")?.classList.toggle("open", open);
  for (const b of $$('[data-ed="drawer"][data-v="open"]')) b.setAttribute("aria-pressed", String(open));
}
const edPageSelected = () => edSideTab(ED.sels.length ? "item" : "question");
function edPageChrome() {                                   // (the title; typing: the text's tools; picking several: the strip;
  const strip = $(".ed-pickstrip"), bar = $(".ea-bar");     //  adding: where it goes)
  if (!strip) return;
  const into = $("[data-ed-into]"), to = $("[data-ed-addto]"), arm = $(".ed-armstrip");
  if (into && into.value !== edTargetFrame()) into.value = edTargetFrame();
  if (to) to.textContent = `Add to ${edFrameIn(edTargetFrame())}`;
  for (const b of $$('.ea-tools [data-ed="add"]')) b.setAttribute("aria-pressed", String(ED.arming === b.dataset.v));
  arm.hidden = !ED.arming;
  if (ED.arming) $("[data-ed-armtext]", arm).textContent = `Click or tap the page where the ${ED_ADD[ED.arming][0].toLowerCase()} goes · Esc to cancel`;
  const h1 = $("[data-ed-title]");
  if (h1 && h1.textContent !== edTitleText()) h1.textContent = edTitleText();
  const t = txToolsState();
  $(".ea-tools:not(.ea-ttools)").hidden = !!t;
  $(".ea-ttools").hidden = !t;
  if (t) {
    for (const b of $$(".ea-ttools [data-tx]")) {
      const k = b.dataset.tx;
      if (["b", "i", "u", "sup", "sub"].includes(k)) b.setAttribute("aria-pressed", String(!!t.st[k]));
      if (k === "align") b.setAttribute("aria-selected", String(b.dataset.v === t.align));
      if (k === "aids") b.setAttribute("aria-pressed", String(TX.aids));
    }
    const note = $("[data-ed-tnote]");
    note.textContent = t.note; note.dataset.warn = String(!!ET.runsInto);
  }
  document.documentElement.style.setProperty("--ea-bar-h", `${bar.offsetHeight}px`);   // (it wraps to more rows when narrow)
  strip.hidden = !ED.mods.add;
  const c = $("[data-ed-count]", strip);
  if (c) c.textContent = ED.sels.length ? `${plural(ED.sels.length, "thing")} picked` : "nothing picked yet";
}
function edViewport(on) {                                   // (iOS zooms into a text typed in smaller than 16 px: not while editing)
  const m = $('meta[name="viewport"]');
  if (!m) return;
  if (on && edWasViewport == null) { edWasViewport = m.content; m.content = `${edWasViewport}, maximum-scale=1`; }
  if (!on && edWasViewport != null) { m.content = edWasViewport; edWasViewport = null; }
}
const edCanvasObs = new ResizeObserver(([en]) => {          // (fitted again when the space for the question changes)
  if (Math.abs(en.contentRect.width - edCanvasObs.width) < 2) return;
  edCanvasObs.width = en.contentRect.width;
  if (state.page === "edit" && ED.q && $("#ed-canvas")) { edCanvas($("#ed-canvas")); edRefreshChrome(); }
});
function edDocking() {
  edCanvasObs.disconnect();
  const c = $("#ed-canvas");
  if (c) { edCanvasObs.width = c.clientWidth; edCanvasObs.observe(c); }
}
addEventListener("hashchange", () => {                      // (leaving the page by any way: typing ends; what is not saved stays a draft)
  if (location.hash.startsWith("#edit.")) return;           // (this runs before the site's route: the hash says where it goes)
  edViewport(false);
  edCanvasObs.disconnect();
  if (!ED.q) return;
  if (ET) txEnd({ quiet: true });
  if (FX) txFxClose();
  edPopClose();
  edDraftFlush();
});

addEventListener("pagehide", () => { if (state.page === "edit" && ED.q) edDraftFlush(); });   // (the tab closed: the draft written now)

// ---------- keeping it: saving, the draft, Cancel ----------
const edWhen = t => { const d = new Date(t), hm = d.toTimeString().slice(0, 5);
  return d.toDateString() === new Date().toDateString() ? `today at ${hm}` : `${d.getDate()} ${BD_MONTHS[d.getMonth()]} at ${hm}`; };
function edStatus() {                                       // [text, kind]: what the page says of saving
  const e = C.byId[ED.id];
  if (ED.saving) return ["Saving…", "saving"];
  if (edDirty()) return [e.local ? "Unsaved changes" : "Unsaved changes · your copy is made when you save", "dirty"];
  return e.local ? [`Saved in My questions ${edWhen(e.modified)}`, "saved"] : ["No changes yet", "clean"];
}
let edDraftTimer = 0, edDraftSeq = 0;                      // (a write begun before a newer one, or a save, writes nothing)
function edDraftSoon() {                                    // (after every change: the draft written a moment later)
  if (!ED.q) return;
  clearTimeout(edDraftTimer);
  edDraftTimer = setTimeout(edDraftFlush, 500);
}
async function edDraftFlush() {
  clearTimeout(edDraftTimer);
  if (!ED.id || !ED.q || ED.saving) return;                 // (saving: the draft goes once it is saved)
  const id = ED.id, snap = edSnap(), seq = ++edDraftSeq;
  if (snap === ED.saved) return bkDropDraft(id);
  const kept = JSON.stringify(await bkPortable(JSON.parse(snap)));   // (its pictures as data URLs: kept, they outlast this visit)
  if (seq === edDraftSeq && bkDraft(id)?.snap !== kept) bkSetDraft(id, { at: new Date().toISOString(), snap: kept });
}
function edDraftBack() {                                    // (edOpen: a draft from before, put back; Undo takes it out again)
  const d = bkDraft(ED.id), was = d && bkShort(JSON.parse(d.snap));
  if (!was || bkSnapOf(was) === ED.saved) return;
  ED.undo.push(ED.saved);
  Object.assign(ED.q, was);
  if (ED.q.answer === null) delete ED.q.answer;
  ED.draftAt = d.at;
}
async function edSave() {                                   // Save (Ctrl+S): your copy made the first time; a version kept each time
  if (ED.showOrig) return toast("Back to your copy first");
  if (ET) txEnd({ quiet: true });
  if (ED.saving || !ED.q) return;
  const was = ED.id, first = !C.byId[was].local, from = ED.from, snap = edSnap();
  ED.saving = true;
  clearTimeout(edDraftTimer);
  edDraftSeq++;                                             // (a draft being written now is not wanted)
  edRefreshChrome();
  const id = await bkSave(ED.q, from);
  ED.saving = false;
  ED.saved = snap;
  if (first) {                                              // (the copy is yours now: the address names it, a reload opens it)
    Object.assign(ED.q, { id, origin: "local", created: BK.recs.get(id).q.created, derived_from: BK.recs.get(id).q.derived_from });
    ED.id = id;
    state.arg = id;
    history.replaceState(history.state, "", `${location.pathname}${location.search}#edit.${id}`);
    bkDropDraft(was);
  }
  bkDropDraft(id);
  edRefreshChrome();
  edPanels();
  const w = dtWarnings();
  toast(`${first ? "Saved: your copy is in My questions" : "Saved"}${w.length ? `, with ${w.length === 1 ? "one thing" : `${w.length} things`} to finish (the Question tab says what)` : ""}`);
  if (first && state.basket.includes(from)) edIntoPaper(from, id);
}
function edIntoPaper(from, id) {                            // (the paper being built has the original: your copy in its place)
  if (ED.back?.hash.startsWith("#build")) { bdSwapQuestion(from, id); return toast("Your copy is in the paper, in the original's place"); }
  dialog("Use your copy in your paper?", `<p>The paper you are building has the original, ${esc(longLabel(C.byId[from]))}. Your copy can take its place, with the same parts, space and page breaks.</p>`,
    [["Keep the original", "", null], ["Use my copy", "primary", () => { bdSwapQuestion(from, id); toast("Your copy is in the paper, in the original's place"); }]]);
}
function edLeave() {                                        // Cancel (or the way back): changes not saved are discarded, after asking
  const go_ = () => {
    clearTimeout(edDraftTimer);
    if (ED.id) bkDropDraft(ED.id);
    const back = ED.back?.hash || "#browse";
    Object.assign(ED, { id: null, q: null, back: null, sels: [], inside: null, showOrig: false, view: null });
    location.hash = back;
  };
  if (ET) txEnd({ quiet: true });
  if (!ED.q || !edDirty()) return go_();
  dialog("Discard your changes?", `<p>The changes you have not saved will go${C.byId[ED.id].local ? "" : ", and no copy is made"}.</p>`,
    [["Keep editing", "", null], ["Discard changes", "danger", go_]]);
}

// ---------- versions; the original; the bank's question changed since your copy was made ----------
const edVersionName = v => `Saved ${edWhen(v.at)}`;
function edVersionsHtml() {
  const vs = BK.recs.get(ED.id)?.versions || [], e = C.byId[ED.id];
  const row = (title, sub, acts = "", cls = "") => `<div class="ed-v ${cls}"><div class="ed-vt"><b>${esc(title)}</b>${sub ? `<span class="dim">${esc(sub)}</span>` : ""}</div>${acts ? `<div class="ed-vacts">${acts}</div>` : ""}</div>`;
  const acts = i => `${btn("Show", "eye", { sm: true, kind: "ghost", attrs: `data-ed="vshow" data-v="${i}"` })}${btn("Go back to it", "reset", { sm: true, kind: "ghost", attrs: `data-ed="vback" data-v="${i}"` })}`;
  const now = row("Now", edDirty() ? "with changes not saved yet" : e.local ? "as saved" : "nothing saved yet", "", "cur");
  const bank = ED.isNew ? "" : row("The bank's question", bkBankChanged(e) ? "as the bank has it now (it changed after you copied it)" : "what your copy started from", acts("bank"), "bank");
  return `<div class="ed-versions"><b class="ed-poph">Versions</b>${now}${vs.map((v, i) => row(edVersionName(v), "", acts(i))).join("")}
    ${vs.length ? "" : `<p class="hint ed-vnone">Each save keeps a version: the last ${BK_VERSIONS}.</p>`}${bank}</div>`;
}
function edVersion(i) {                                     // {name, snap} of a version (its pictures on the page), or the bank's question
  if (i === "bank") return { name: "The bank's question", snap: edSnap(ED.orig) };
  const v = BK.recs.get(ED.id)?.versions?.[+i];
  return v && { name: edVersionName(v), snap: bkSnapOf(bkShort(JSON.parse(v.snap))) };
}
function edShowOrig(on) {
  if (ET) txEnd({ quiet: true });
  Object.assign(ED, { showOrig: on, view: null, hover: null, sels: [], inside: null, tbSel: null });
  edRefresh();
}
function edShowVersion(i) {
  if (i === "bank") return edShowOrig(true);
  const v = edVersion(i);
  if (!v) return;
  edShowOrig(true);
  ED.view = { ...v, i, q: { ...ED.q, ...JSON.parse(v.snap) } };
  edRefresh();
}
function edGoBackTo(i) {                                    // a version (or the bank's question) made the copy: a change like any other
  const v = edVersion(i);
  if (!v) return;
  edShowOrig(false);
  edChange(q => { Object.assign(q, JSON.parse(v.snap)); if (q.answer === null) delete q.answer; });
  toast(i === "bank" ? "Back to the bank's question" : `Back to the version ${v.name.toLowerCase()}`, () => edUndo());
}
function edViewNote() {                                     // over the sheets while a version or the bank's question is shown
  const v = ED.view;
  return html(`<div class="ed-note">${icon("eye")}<span><b>${esc(v ? v.name : "The original question")}</b>, ${v ? "a version of your copy" : "as the bank has it"}. Nothing here can be changed.</span>
    ${v ? btn("Go back to this version", "reset", { sm: true, attrs: `data-ed="vback" data-v="${v.i}"` }) : ""}${btn(ED.isNew ? "Back to your question" : "Back to your copy", "", { sm: true, kind: v ? "primary" : "", attrs: 'data-ed="orig"' })}</div>`).firstChild;
}
function edViewPanel() {
  const v = ED.view;
  return `<div class="ed-details"><div class="ed-phead"><b>${esc(v ? v.name : "The original")}</b></div><p class="hint">${v ? "An earlier version of your copy: go back to it, or back to your copy as it is now." : "This is the question as the bank has it. Go back to your copy to change it."}</p>
    ${v ? btn("Go back to this version", "reset", { attrs: `data-ed="vback" data-v="${v.i}"` }) : ""}${btn("Back to your copy", "", { attrs: 'data-ed="orig"' })}
    ${!v && (edDirty() || ED.undo.length) ? btn("Reset my copy to this", "reset", { kind: "ghost", attrs: 'data-ed="resetall"' }) : ""}</div>`;
}
function edChangedNote() {                                  // your copy, when the bank's question has changed since it was made
  const e = C.byId[ED.id];
  if (!bkBankChanged(e)) return null;
  return html(`<div class="ed-note ed-changed">${icon("info")}<span><b>The bank's question has changed</b> since you copied it. Your copy stays as it is; nothing is merged.</span>
    ${btn("Show the bank's question", "eye", { sm: true, attrs: 'data-ed="orig"' })}</div>`).firstChild;
}
