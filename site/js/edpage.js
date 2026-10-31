// The editor's page (/<course>/edit/<id>; docs/site/editor.md): under the site's bar, the editor's own in two rows:
// where it was opened from, the question's name and whether it is saved, Show original, Versions, Cancel, Save; then
// the tools in named groups (Add, Edit, Arrange, View), or, while a text is typed in, the text's tools. At the left the
// sidebar, the parts (edparts.js); in the middle the question's details folded over it (eddetails.js) and its sheets,
// each part's marking under it; at the right the panel, what is picked. On narrower screens the panel, and then the
// sidebar, open over the page. Phones get a word instead: questions are edited on a tablet, a laptop or a desktop.
// Keeping it (the Save button, the plan's): a bank question is a copy when it is first saved, and then one of yours
// (bank.js); each save keeps a version; what is not saved is kept as a draft as it is made, so a reload or leaving the
// page loses nothing and opening it again puts it back; Cancel discards it, after asking. Opened from the builder, a
// copy saved takes the original's place in the paper; from anywhere else, the editor asks.

let edWasViewport = null;                                   // (the page's own, while the editor has its own)
const edLinked = new Set();                                 // (the bank questions whose drawings bank.js knows: bkLink)
const edLoaded = new Set();                                 // (the questions whose edit files are in: a course shown as printed, app.js loadEdit)

// ---------- the way in: a question's Edit (the bank's: Edit a copy; yours: Edit), New question ----------
let edNoStoreSaid = false;
function editQuestion(id) {                                  // (the same question as before: where it was left, its undo too)
  if (!C.byId[id]) return;
  if (!BK.db && !edNoStoreSaid) { edNoStoreSaid = true; toast("This browser is not keeping your questions: what you save lasts this visit only. Download them from My library before you leave.", null, "", true); }
  ED.back = { page: state.page, arg: state.arg, name: BACK_NAMES[state.page] || (state.page === "question" ? "The question" : state.page === "practice" ? "Practice" : "Back") };
  go("edit", id);
}
function edNewQuestion() {
  if (!courseSections().some(([t]) => t === "mcq")) return edStartNew("written");   // (a course without multiple choice)
  dialog("New question", "",
    [["Cancel", "ghost", null], ["Written", "", () => edStartNew("written")], ["Multiple choice", "", () => edStartNew("mcq")]]);   // (the two kinds alike: neither the default)
}
let edMadeNow = null;                                       // (the question New question just made, until the editor is left)
async function edStartNew(type) {
  const id = await bkNew(type);
  edMadeNow = id;
  ED.typeFirst = true;                                      // (typed in at once: the question's words)
  editQuestion(id);
}

// ---------- the page ----------
function renderEdit(main, id) {
  const e = C.byId[id];
  if (!e) { LB.toMine = true; return redirect("library", NOT_HERE); }
  if (state.mode === "phone") {
    main.innerHTML = `<div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>Editing needs a bigger screen</h2>
      <p>Questions are edited on a tablet, a laptop or a desktop. On a phone they can be viewed and practised.</p>${btn("Back", "left", { attrs: 'data-act="back"' })}</div>`;
    return;
  }
  if (ED.id !== id || !ED.q) {                              // (another question: the one open kept as a draft first)
    const orig = e.local ? e.from : id;
    if (orig && C.edits[orig] && !edLoaded.has(`${C.id}/${orig}`)) {   // (a question shown as printed: what it is edited
      main.innerHTML = `<p class="hint loading">Opening the question…</p>`;  //  from, its formulas and drawings, fetched first)
      loadEdit(orig).then(() => { edLoaded.add(`${C.id}/${orig}`); if (state.page === "edit" && state.arg === id) render(); },
                           () => { main.innerHTML = `<p class="hint">Could not open this question.</p>`; });
      return;
    }
    if (orig && C.q[orig] && !edLinked.has(orig)) {         // (the bank question's drawings known by their data first: a copy's, or a
      edLinked.add(orig);                                   //  draft's, are then the same pictures, not new ones)
      main.innerHTML = `<p class="hint loading">Opening the question…</p>`;
      bkLink(C.q[orig]).then(() => { if (state.page === "edit" && state.arg === id) render(); });
      return;
    }
    if (ED.q) { txEnd({ keepSel: false, quiet: true }); edDraftFlush(); }   // (a text being typed in ends with its question)
    Object.assign(ED, { part: null, placing: false }); DT.top = false; DT.more = null; PT.folded.clear();
    edOpen(id);
    ED.back ||= e.local ? { page: "library", mine: true, name: "My questions" } : { page: "question", arg: id, name: "The question" };
    if (ED.printed) edOriginalWarning(e);
  }
  edViewport(true);
  main.innerHTML = edPageHtml();
  edRefresh();
  edTypesetMissing();                                       // (a formula with no drawing kept: typeset, then drawn)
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
const edWhat = () => { const e = C.byId[ED.id]; return e.local ? (e.from ? `your copy of ${longLabel(C.byId[e.from] || e)}` : "a question of your own") : "the bank's question"; };
const edSep = () => `<span class="ed-sep" aria-hidden="true"></span>`;
const edTextTools = () => `${btn("Done", "check", { kind: "primary", sm: true, attrs: 'data-tx="done" title="Stop typing (Esc)"' })}${edSep()}
  ${[["b", "Bold (Ctrl+B)", "<b>B</b>"], ["i", "Italic (Ctrl+I)", "<i>I</i>"], ["u", "Underline (Ctrl+U)", "<u>U</u>"]].map(([k, t, l]) => `<button class="iconbtn ed-tb" data-tx="${k}" aria-pressed="false" title="${t}">${l}</button>`).join("")}
  <button class="btn ghost ed-tb" data-tx="sup" aria-pressed="false" title="Raised (Ctrl+.)">x<sup>2</sup><span class="lbl">Raised</span></button>
  <button class="btn ghost ed-tb" data-tx="sub" aria-pressed="false" title="Lowered (Ctrl+,)">x<sub>2</sub><span class="lbl">Lowered</span></button>
  ${C.profile.family === "computing" ? `<button class="btn ghost ed-tb" data-tx="font" aria-pressed="false" title="Set as code, in the code font (as the papers print programs)"><span class="ed-code">{ }</span><span class="lbl">Code</span></button>` : ""}${edSep()}
  ${btn("Formula", "maths", { kind: "ghost", attrs: 'data-tx="maths" title="A formula at the caret (Ctrl+M)"' })}${btn("Symbols", "", { kind: "ghost", attrs: 'data-tx="sym" title="× · − ° Ω μ and the like, as the papers print them"' })}${btn("Size and colour", "", { kind: "ghost", attrs: 'data-tx="char" title="The size, colour and scale of the words highlighted, and where a paragraph\'s lines after the first start"' })}${edSep()}
  <div class="tabs ed-talign">${[["l", "alignl", "Left"], ["c", "alignc", "Centre"], ["r", "alignr", "Right"], ["j", "alignm", "Justified"]].map(([v, ic, t]) =>
    `<button data-tx="align" data-v="${v}" aria-selected="false" title="${t}">${icon(ic)}</button>`).join("")}</div>
  <button class="btn ghost ed-tb ed-aids" data-tx="aids" aria-pressed="false" title="· between digits, ^ raised, _ lowered, x10^ for × 10 with a power">${icon("check")}<span class="lbl">Typing aids</span></button>${edSep()}
  ${iconbtn("undo", "Undo (Ctrl+Z)", 'data-tx="undo"')}${iconbtn("redo", "Redo (Ctrl+Shift+Z)", 'data-tx="redo"')}
  <span class="ed-tnote" data-ed-tnote></span>`;
const edT = (ic, l, act, extra = "") => `<button class="btn ghost" data-ed="${act}" ${extra} title="${esc(l)}">${icon(ic)}<span class="lbl">${esc(l)}</span></button>`;
function edPageHtml() {
  const grp = (name, body, cls = "") => `<div class="ea-grp"><span class="ea-gcap">${name}</span><div class="ea-group ${cls}">${body}</div></div>`;
  const mcq = ED.q.type === "mcq";
  return `<div class="ea" data-parts="${PT.open ? "open" : "folded"}">
    <div class="ea-bar"><div class="ea-row">
        <a class="crumb ea-crumb" href="#" data-ed="back">${icon("left")}<span>${esc(ED.back?.name || "Back")}</span></a>
        <div class="ea-title"><h1 data-ed-title>${esc(edTitleText())}</h1><span class="ed-status" data-ed-status></span></div>
        <div class="ea-acts">${ED.isNew ? "" : `<button class="btn ed-origbtn" data-ed="orig" aria-pressed="false" title="${ED.printed ? "Show the question as the paper prints it" : "Show the question as the bank has it"}">${icon("eye")}<span class="lbl">Show original</span></button>`}
          <button class="btn" data-ed="versions" aria-haspopup="true" title="Earlier versions, and the bank's question">${icon("clock")}<span class="lbl">Versions</span></button>
          ${btn("Discard changes", "", { attrs: 'data-ed="leave" title="Throw away what is not saved, and leave"' })}${btn("Save", "check", { kind: "primary", attrs: 'data-ed="save" title="Save (Ctrl+S)"' })}</div></div>
      <div class="ea-tools" role="toolbar" aria-label="Tools">
        ${grp("Add", `${[["text", "Text"], ["maths", "Formula"], ["picture", "Picture"], ["table", "Table"]].map(([k, l]) => `<button class="btn ghost" data-ed="add" data-v="${k}" aria-pressed="false" aria-label="Add a ${l.toLowerCase()}" title="Add a ${l.toLowerCase()}, then click where it goes"><span class="ed-addico">${icon(k)}${icon("plus", "ed-addplus")}</span><span class="lbl">${l}</span></button>`).join("")}
          <button class="btn ghost" data-pt="addpart" aria-pressed="${ED.placing}" ${mcq ? "disabled" : ""} title="${mcq ? "A multiple-choice question has no parts" : "Add a part, then click where it goes"}"><span class="ed-addico">${icon("list")}${icon("plus", "ed-addplus")}</span><span class="lbl">Part</span></button>`, "ed-addgroup")}
        ${grp("Edit", `${edT("undo", "Undo", "undo", 'title="Undo (Ctrl+Z)"')}${edT("redo", "Redo", "redo", 'title="Redo (Ctrl+Shift+Z)"')}${edT("dup", "Duplicate", "dup", 'title="Duplicate (Ctrl+D)"')}${edT("trash", "Delete", "delete")}`)}
        ${grp("Arrange", `<button class="btn ghost ed-severalbtn" data-ed="mod" data-v="add" data-ed-mod="add" aria-pressed="false" title="Pick several things: each tap or click adds one or takes it away (as Shift-click)">${icon("select")}<span class="lbl">Pick several</span></button>${edT("group", "Group", "group", 'title="Group (Ctrl+G)"')}${edT("ungroup", "Ungroup", "ungroup", 'title="Ungroup (Ctrl+Shift+G)"')}`)}
        ${grp("View", `<button class="btn ghost ed-snapbtn" data-ed="snap" aria-pressed="true" title="Snap to edges, centres, baselines and the printed place (hold Alt to move freely)">${icon("magnet")}<span class="lbl">Snap</span></button>
          <span class="ed-zoom">${iconbtn("zoomout", "Smaller", 'data-ed="zoom" data-d="-1"')}<button class="zoomval" data-ed="zoom" data-d="0" title="Fit to the space" data-ed-zoom></button>${iconbtn("zoomin", "Larger", 'data-ed="zoom" data-d="1"')}</span>`)}
        <span class="grow"></span><span class="ea-drawers"><button class="btn ea-partsbtn" data-ed="drawer" data-v="parts" aria-pressed="false">${icon("list")}<span class="lbl">Parts</span></button><button class="btn ea-propsbtn" data-ed="drawer" data-v="item" aria-pressed="false">${icon("sliders")}<span class="lbl">Properties</span></button></span></div>
      <div class="ea-tools ea-ttools" role="toolbar" aria-label="Text" hidden><span class="ed-typing" data-ed-typing></span>${edTextTools()}</div></div>
    <div class="ea-body">
      <aside class="ea-parts panel ed-outline" data-ed-panel="parts" aria-label="Parts"></aside>
      <div class="ea-desk"><div class="ed-armstrip" hidden>${icon("plus")}<span data-ed-armtext></span>${btn("Cancel", "", { sm: true, attrs: 'data-ed="disarm"' })}</div>
        <div class="ed-armstrip ed-placestrip" ${ED.placing ? "" : "hidden"}>${icon("plus")}<span>Click where the part goes: between the parts on the page, or point at a gap in the list of parts · Esc to cancel</span>${btn("Cancel", "", { sm: true, attrs: 'data-pt="unplace"' })}</div>
        <div class="ed-pickstrip" hidden>${icon("select")}<span>Tap or click things to add them or take them away · <b data-ed-count></b></span>
          ${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-ed="mod" data-v="add"' })}</div>
        <div class="desk ed-desk"><div class="dt-top" data-ed-panel="top"></div><div id="ed-canvas" class="ed-canvas"></div></div></div>
      <aside class="ea-side panel" aria-label="Properties"><div class="ea-dhead"><b>Properties</b>${iconbtn("x", "Close", 'data-ed="drawer" data-v=""')}</div><div data-ed-panel="item"></div></aside></div>
    <div class="ed-scrim" data-ed="drawer" data-v=""></div></div>`;
}
function edDrawer(which) {                                  // (narrower screens: the panel, or the sidebar, over the page)
  ED.drawer = which;
  $(".ea-side")?.classList.toggle("open", which === "item");
  $(".ea-parts")?.classList.toggle("open", which === "parts");
  $(".ed-scrim")?.classList.toggle("open", !!which);
  for (const b of $$('[data-ed="drawer"][data-v]')) if (b.dataset.v) b.setAttribute("aria-pressed", String(which === b.dataset.v));
}
const edPageSelected = () => { if (ED.sels[0]) ED.part = ptPartOfFk(ED.sels[0].fk); edPanels(); };   // (a text typed in: its part, its panel)
function edPageChrome() {                                   // (the title; typing: the text's tools; picking several: the strip;
  const strip = $(".ed-pickstrip"), bar = $(".ea-bar");     //  adding: where it goes)
  if (!strip) return;
  const arm = $(".ed-armstrip");
  for (const b of $$('.ea-tools [data-ed="add"]')) b.setAttribute("aria-pressed", String(ED.arming === b.dataset.v));
  arm.hidden = !ED.arming;
  if (ED.arming) $("[data-ed-armtext]", arm).textContent = `Click or tap where the ${ED_ADD[ED.arming].toLowerCase()} goes: before or after what is there · Esc to cancel`;
  const h1 = $("[data-ed-title]");
  if (h1 && h1.textContent !== edTitleText()) h1.textContent = edTitleText();
  const t = txToolsState(), tools = $(".ea-tools:not(.ea-ttools)"), ttools = $(".ea-ttools");
  if (!tools.hidden) ttools.style.minHeight = `${tools.offsetHeight}px`;   // (the text's row as tall as the tools' with their group names:
  tools.hidden = !!t;                                                      //  the page under the bar stays still as typing starts and ends)
  ttools.hidden = !t;
  const typing = $("[data-ed-typing]");
  if (typing) typing.textContent = t && ET ? `Typing in ${edFrameName(ET.ref.fk)}` : "";
  for (const b of $$('[data-pt="addpart"]')) b.setAttribute("aria-pressed", String(ED.placing));
  if (t) {
    for (const b of $$(".ea-ttools [data-tx]")) {
      const k = b.dataset.tx;
      if (["b", "i", "u", "sup", "sub", "font"].includes(k)) b.setAttribute("aria-pressed", String(k === "font" ? txFaced(t.st) : !!t.st[k]));
      if (k === "align") b.setAttribute("aria-selected", String(b.dataset.v === t.align));
      if (k === "aids") b.setAttribute("aria-pressed", String(TX.aids));
    }
    const note = $("[data-ed-tnote]");
    note.textContent = t.note;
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
onRoute(to => {                                             // (leaving the page by any way: typing ends; what is not saved stays a draft)
  if (to.page === "edit") return;
  edViewport(false);
  edCanvasObs.disconnect();
  if (!ED.q) return;
  const asMade = () => { const s = { ...JSON.parse(ED.saved), type: ED.q.type }; ptFoldStem(s); return bkSnapOf(s) === edSnap(); };   // (its text left empty
  const untouched = edMadeNow === ED.id && (!edDirty() || asMade()) && !BK.recs.get(ED.id)?.versions.length;                       //  and folded away: as made)
  if (ET) txEnd({ quiet: true });
  if (FX) txFxEnd(true);
  edPopClose();
  if (untouched) {                                         // (New question left as it was made: not kept)
    bkDelete([ED.id]);
    Object.assign(ED, { id: null, q: null, back: null, sels: [], inside: null });
  }
  if (!ED.q) { edMadeNow = null; return; }
  edMadeNow = null;
  edDraftFlush();
});

addEventListener("pagehide", () => { if (state.page === "edit" && ED.q) edDraftFlush(); });   // (the tab closed: the draft written now)

// ---------- keeping it: saving, the draft, Cancel ----------
const edWhen = t => `${dayWord(t)} at ${new Date(t).toTimeString().slice(0, 5)}`;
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
  const kept = JSON.stringify(await bkPortable({ ...JSON.parse(snap), maths: bkMathsOf(ED.q) }));   // (its pictures as data URLs and its
                                                                                                        //  formulas' drawings: kept, they outlast this visit)
  if (seq === edDraftSeq && bkDraft(id)?.snap !== kept) bkSetDraft(id, { at: new Date().toISOString(), snap: kept });
}
function edDraftBack() {                                    // (edOpen: a draft from before, put back; Undo takes it out again)
  const d = bkDraft(ED.id), was = d && bkShort(JSON.parse(d.snap));
  if (!was || bkSnapOf(was) === ED.saved) return;
  ED.undo.push(ED.saved);
  addMaths(was.maths);
  Object.assign(ED.q, was, { maths: { ...ED.q.maths, ...was.maths } });
  if (ED.q.answer === null) delete ED.q.answer;
  ED.draftAt = d.at;
}
async function edSave() {                                   // Save (Ctrl+S): your copy made the first time; a version kept each time
  if (ED.showOrig) return toast("Back to your copy first");
  if (ET) txEnd({ quiet: true });
  if (ED.saving || !ED.q) return;
  const field = document.activeElement;                     // (a panel's field typed in and not yet let go: kept first)
  if (field?.matches?.("input, textarea, select") && field.closest(".ea, .dt-win, .ed-poplayer")) field.dispatchEvent(new Event("change", { bubbles: true }));
  if (ptFoldStem(structuredClone(ED.q))) edChange(q => ptFoldStem(q));   // (its text left empty: folded away, as printed)
  const was = ED.id, first = !C.byId[was].local, from = ED.from, snap = edSnap();
  ED.saving = true;
  clearTimeout(edDraftTimer);
  edDraftSeq++;                                             // (a draft being written now is not wanted)
  edRefreshChrome();
  let res = null;
  try { res = await bkSave(ED.q, from); } catch {} finally { ED.saving = false; }   // (a throw: not saved, Save works again)
  if (!res) { edRefreshChrome(); return toast("Not saved: something went wrong. Your changes are still here; try Save again."); }
  const { id, ok } = res;
  if (ok || !BK.db) ED.saved = snap;                        // (no storage: kept for this visit; a failed write: the changes still to save)
  if (first) {                                              // (the copy is yours now: the address names it, a reload opens it)
    Object.assign(ED.q, { id, origin: "local", created: BK.recs.get(id).q.created, derived_from: BK.recs.get(id).q.derived_from });
    ED.id = id;
    state.arg = id;
    history.replaceState(null, "", addressOf("edit", id));
    if (ED.back?.page === "question" && ED.back.arg === was) ED.back.arg = id;   // (the way back: to your copy)
    if (ok) bkDropDraft(was);
  }
  if (ok) bkDropDraft(id);
  edRefreshChrome();
  edPanels();
  const w = dtWarnings();
  if (!ok) return toast(BK.db ? "Not saved: this browser could not keep it (its storage may be full). Your changes are still here; download a backup from My library."
    : "Kept for this visit only: this browser is not keeping your questions. Download them from My library before you leave.");
  toast(`${first ? "Saved in My questions" : "Saved"}${w.length ? ` · ${w.length === 1 ? "one thing" : `${w.length} things`} to finish` : ""}`);
  if (first && state.basket.includes(from)) edIntoPaper(from, id);
}
function edIntoPaper(from, id) {                            // (the paper being built has the original: your copy in its place)
  if (ED.back?.page === "build") { bdSwapQuestion(from, id); return toast("Your copy is in the paper, in the original's place"); }
  dialog("Use your copy in your paper?", `<p>The paper you are building has the original, ${esc(longLabel(C.byId[from]))}. Your copy can take its place, with the same parts, space and page breaks.</p>`,
    [["Keep the original", "", null], ["Use my copy", "primary", () => { bdSwapQuestion(from, id); toast("Your copy is in the paper, in the original's place"); }]]);
}
function edBack() {                                         // the way back: as every other link, what is not saved kept as a draft
  const back = ED.back || { page: "browse" };
  if (back.mine) LB.toMine = true;
  go(back.page, back.arg);
}
function edLeave() {                                        // Discard changes: what is not saved thrown away, after asking
  const go_ = () => {
    clearTimeout(edDraftTimer);
    if (ED.id) bkDropDraft(ED.id);
    const back = ED.back || { page: "browse" };
    Object.assign(ED, { id: null, q: null, back: null, sels: [], inside: null, showOrig: false, view: null });
    if (back.mine) LB.toMine = true;
    go(back.page, back.arg);
  };
  if (ET) txEnd({ quiet: true });
  if (!ED.q || !edDirty()) return go_();
  dialog("Discard your changes?", `<p>The changes you have not saved will go${C.byId[ED.id].local ? "" : ", and no copy is made"}.</p>`,
    [["Keep editing", "", null], ["Discard changes", "danger", go_]]);
}

// ---------- versions; the original; the bank's question changed since your copy was made ----------
const edVersionName = v => {                                // (to the second where another was saved in the same minute: )
  const vs = BK.recs.get(ED.id)?.versions || [], same = vs.some(x => x !== v && x.at.slice(0, 16) === v.at.slice(0, 16));
  return `Saved ${edWhen(v.at)}${same ? `:${String(new Date(v.at).getSeconds()).padStart(2, "0")}` : ""}`;
};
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
  toast(i === "bank" ? "Back to the bank's question" : `Back to the version ${v.name.toLowerCase()}`, edUndoThis());
}
// A question the site shows as printed is edited as a program read it from the paper (ui.js printed): said each time the
// editor opens one (or a copy of one), with the way to the original, Show original
function edOriginalWarning(e) {
  const how = "with this much maths it can have mistakes: a formula, a symbol or a line of the marking set wrongly, or in the wrong place";
  dialog("Check it against the original", e.local
    ? `<p>Your copy began as a version a program read from the paper, not as the paper prints it, and ${how}.</p>
       <p>Compare it with the original before you use it: <b>Show original</b>, at the top, switches between them.</p>`
    : `<p>Everywhere else the site shows this question as the paper prints it. The editor works on a version a program read
       from the paper, and ${how}.</p><p>Compare it with the original before you use your copy: <b>Show original</b>, at the
       top, switches between them.</p>`,
    [["Show the original", "", () => edShowOrig(true)], ["Edit", "primary", null]]);
}
function edViewNote() {                                     // over the sheets while a version or the bank's question is shown
  const v = ED.view;
  return html(`<div class="ed-note">${icon("eye")}<span><b>${esc(v ? v.name : "The original question")}</b>, ${v ? "a version of your copy" : ED.printed ? "as the paper prints it" : "as the bank has it"}. Nothing here can be changed.</span>
    ${v ? btn("Go back to this version", "reset", { sm: true, attrs: `data-ed="vback" data-v="${v.i}"` }) : ""}${btn(ED.isNew ? "Back to your question" : "Back to your copy", "", { sm: true, kind: v ? "primary" : "", attrs: 'data-ed="orig"' })}</div>`).firstChild;
}
function edViewPanel() {                                    // (the original: only what its note over it does not say)
  const v = ED.view;
  if (!v) return edDirty() || ED.undo.length ? `<div class="ed-details">${btn(ED.printed ? "Reset my copy as it began" : "Reset my copy to this", "reset", { kind: "ghost", attrs: 'data-ed="resetall"' })}</div>` : "";
  return `<div class="ed-details"><div class="ed-phead"><b>${esc(v.name)}</b></div><p class="hint">An earlier version of your copy: go back to it, or back to your copy as it is now.</p>
    ${btn("Go back to this version", "reset", { attrs: `data-ed="vback" data-v="${v.i}"` })}${btn("Back to your copy", "", { attrs: 'data-ed="orig"' })}</div>`;
}
function edChangedNote() {                                  // your copy, when the bank's question has changed since it was made
  const e = C.byId[ED.id];
  if (!bkBankChanged(e)) return null;
  return html(`<div class="ed-note ed-changed">${icon("info")}<span><b>The bank's question has changed</b> since you copied it. Your copy stays as it is.</span>
    ${btn("Show the bank's question", "eye", { sm: true, attrs: 'data-ed="orig"' })}</div>`).firstChild;
}
