// The editor's page (/<course>/edit/<id>; docs/site/editor.md, laid out round by round by the maintainer, 2026-11-04):
// under the site's bar, the editor's own. Its first row: where it was opened from and the question's name; at the right
// Parts ▾ (the parts' list, edparts.js), Undo and Redo, Versions, ⋯ (Show original, Discard changes), whether it is
// saved, and Save. The second, the toolbar: the things to add, by name; the text's tools (greyed until a text is typed
// in); at the right the tools for what is picked, the marking shown or not, Snap and the zoom. A third while something
// is picked: its settings. Under them the question's sheets, each part's marking under it (unless hidden); at the right
// the panel: the question's line (its details' window, eddetails.js) over the details of the part worked on. On
// narrower screens the panel opens over the page. Phones get a word instead: questions are edited on a tablet, a laptop
// or a desktop.
// Keeping it (the Save button, the plan's): a bank question is a copy when it is first saved, and then one of yours
// (bank.js); each save keeps a version; what is not saved is kept as a draft as it is made, so a reload or leaving the
// page loses nothing and opening it again puts it back; Cancel discards it, after asking. Opened from the builder, a
// copy saved takes the original's place in the paper; from anywhere else, the editor asks.

let edWasViewport = null;                                   // (the page's own, while the editor has its own)
const edLinked = new Set();                                 // (the bank questions whose drawings bank.js knows, by course and id: bkLink)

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
  if (ED.id !== id || ED.course !== C.id || !ED.q) {       // (another question, or another course's of its id: the one open kept as a
                                                            //  draft first)
    const orig = e.local ? e.from : id;
    if (orig && C.q[orig] && !edLinked.has(bkQuestionKey(orig, C.id))) {   // (the bank question's drawings known by their data first: a
      edLinked.add(bkQuestionKey(orig, C.id));                             //  copy's, or a draft's, are then the same pictures, not new ones)
      main.innerHTML = `<p class="hint loading">Opening the question…</p>`;
      bkLink(C.q[orig]).then(() => { if (state.page === "edit" && state.arg === id) render(); });
      return;
    }
    if (ED.q) { txEnd({ keepSel: false, quiet: true }); edDraftFlush(); }   // (a text being typed in ends with its question)
    Object.assign(ED, { part: null, placing: false, partsOpen: false }); DT.top = false; DT.more = null;
    edOpen(id);
    ED.back ||= e.local ? { page: "library", mine: true, name: "My questions" } : { page: "question", arg: id, name: "The question" };
  }
  edViewport(true);
  main.innerHTML = edPageHtml();
  edRefresh();
  edTypesetMissing();                                       // (a formula with no drawing kept: typeset, then drawn)
  edDocking();
  if (ED.draftAt) {                                         // (a draft put back: said, with a way to throw it away)
    const at = ED.draftAt;
    ED.draftAt = null;
    toast(`Your changes not saved, from ${edWhen(at)}, are back`, () => { edRestore(ED.saved); bkDropDraft(ED.id, ED.course); }, "Discard them");
  }
  if (ED.typeFirst) {
    ED.typeFirst = false;
    const t = edObjects("q:stem").find(o => o.t === "text");
    if (t) txBegin({ fk: "q:stem", id: t.id }, null);
  }
}
// The title: the question's name where it has one, else what it is called (a bank question's, "· a copy"); a click on it
// renames it, an Enter or a click away keeping the name, Esc not, an empty one its name as made (meta.summary: an edit
// like any, undone and saved with it; the maintainer, 2026-11-05)
const edDefaultTitle = () => { const e = C.byId[ED.id]; return e.local ? bkDefaultLabel(e, true) : `${longLabel(e)} · a copy`; };
const edTitleText = () => bkName(ED.q) || edDefaultTitle();
function edRename() {
  const b = $("[data-ed-title] .ea-tname");
  if (!b || ED.showOrig) return;
  const was = bkName(ED.q), input = html(`<input class="ea-tinput" maxlength="120" aria-label="The question's name" autocomplete="off">`).firstChild;
  input.value = edTitleText();
  b.replaceWith(input);
  const fit = () => { input.style.width = "0"; input.style.width = `${input.scrollWidth + 16}px`; };   // (as wide as its words, as they are typed)
  fit();
  input.addEventListener("input", fit);
  input.focus(); input.select();
  let done = false;
  const end = keep => {
    if (done) return;
    done = true;
    const v = input.value.trim(), name = v === edDefaultTitle() ? "" : v;
    input.replaceWith(html(edTitleBtn()).firstChild);
    if (keep && name !== was) edChange(q => { q.meta = { ...q.meta, summary: name }; });
    edRefreshChrome();
  };
  input.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); end(ev.key === "Enter"); } });
  input.addEventListener("blur", () => end(true));
}
const edTitleBtn = () => `<button class="ea-tname" data-ed="rename" title="Rename the question">${esc(edTitleText())}</button>`;
const edWhat = () => { const e = C.byId[ED.id]; return e.local ? (e.from ? `your copy of ${longLabel(C.byId[e.from] || e)}` : "a question of your own") : "the bank's question"; };
const edSep = () => `<span class="ed-sep" aria-hidden="true"></span>`;
const ED_ALIGNS = [["l", "alignl", "Left"], ["c", "alignc", "Centre"], ["r", "alignr", "Right"], ["j", "alignm", "Justified"]];
// The text's tools, in the bars' third row while a text is typed in, in place of what is picked (the maintainer,
// 2026-11-05: not the toolbar; a click away or Esc ends typing: no Done, the maintainer); x² and x₂, a formula in the
// line and a symbol, as the toolbar's Add buttons are, an icon with a plus and a name (the lab's round 18, C: Inline
// formula and Symbols, set apart from Size and colour, Aa, by a line), the alignment one button whose menu holds the
// four (txAlignHtml)
const edInsBtn = (k, ico, name, title) => `<button class="btn ghost ed-tb ed-insbtn" data-tx="${k}" aria-label="${name}" title="${title}"><span class="ed-addico">${ico}${icon("plus", "ed-addplus")}</span><span class="lbl">${name}</span></button>`;
const edTextTools = () => `${[["b", "Bold (Ctrl+B)", "<b>B</b>"], ["i", "Italic (Ctrl+I)", "<i>I</i>"], ["u", "Underline (Ctrl+U)", "<u>U</u>"]].map(([k, t, l]) => `<button class="iconbtn ed-tb" data-tx="${k}" aria-pressed="false" title="${t}">${l}</button>`).join("")}
  <button class="iconbtn ed-tb" data-tx="sup" aria-pressed="false" aria-label="Raised" title="Raised (Ctrl+.)"><span>x<sup>2</sup></span></button>
  <button class="iconbtn ed-tb" data-tx="sub" aria-pressed="false" aria-label="Lowered" title="Lowered (Ctrl+,)"><span>x<sub>2</sub></span></button>
  ${C.profile.family === "computing" ? `<button class="btn ghost ed-tb" data-tx="font" aria-pressed="false" title="Set as code, in the code font (as the papers print programs)"><span class="ed-code">{ }</span><span class="lbl">Code</span></button>` : ""}${edSep()}
  ${edInsBtn("maths", icon("maths"), "Inline formula", "Inline formula (Ctrl+M)")}${edInsBtn("sym", `<span class="ed-omega">Ω</span>`, "Symbols", "Symbols")}${edSep()}
  <button class="iconbtn ed-tb ed-charbtn" data-tx="char" aria-label="Size and colour" title="Size and colour: of the words highlighted, and where a paragraph's lines after the first start">Aa</button>
  <button class="btn ghost ed-alignbtn" data-tx="alignmenu" aria-haspopup="true" aria-label="Alignment" title="Alignment">${icon("alignl")}${icon("down", "caret")}</button>`;
const txAlignHtml = () => `<div class="pop-pad"><div class="tabs ed-talign" role="radiogroup" aria-label="Alignment">${ED_ALIGNS.map(([v, ic, t]) =>
  `<button role="radio" data-tx="align" data-v="${v}" aria-selected="${(txToolsState()?.align || "l") === v}" title="${t}" aria-label="${t}">${icon(ic)}</button>`).join("")}</div></div>`;
// a tool for what is picked: its icon, its name its tooltip and what a screen reader says
const edTool = (ic, name, title, attrs, cls = "") => `<button class="btn ghost ea-ico ${cls}" ${attrs} aria-label="${esc(title)}" title="${esc(title)}">${icon(ic)}<span class="lbl">${esc(name)}</span></button>`;
function edPageHtml() {
  const mcq = ED.q.type === "mcq";
  return `<div class="ea">
    <div class="ea-bar"><div class="ea-row ea-app">
        <a class="crumb ea-crumb" href="#" data-ed="back">${icon("left")}<span>${esc(ED.back?.name || "Back")}</span></a>
        <div class="ea-title"><h1 data-ed-title>${edTitleBtn()}</h1></div>
        <span class="grow"></span>
        <div class="ea-partsm${ED.partsOpen ? " open" : ""}"><button class="btn ghost ea-partsbtn" data-ed="parts" aria-haspopup="true" aria-expanded="${!!ED.partsOpen}">${icon("list")}<span class="lbl">Parts</span>${icon("down", "caret")}</button>
          <div class="ea-parts ed-outline" data-ed-panel="parts" aria-label="Parts"></div></div>
        ${edSep()}${iconbtn("undo", "Undo (Ctrl+Z)", 'data-ed="undo"')}${iconbtn("redo", "Redo (Ctrl+Shift+Z)", 'data-ed="redo"')}
        ${iconbtn("undo", "Undo (Ctrl+Z)", 'data-tx="undo"', "ea-txonly")}${iconbtn("redo", "Redo (Ctrl+Shift+Z)", 'data-tx="redo"', "ea-txonly")}${edSep()}
        ${iconbtn("clock", "Versions: earlier versions, and the bank's question", 'data-ed="versions" aria-haspopup="true"')}${iconbtn("more", "More: show the original, discard changes", 'data-ed="more" aria-haspopup="true"')}
        <span class="ed-status" data-ed-status></span>${btn("Save", "check", { kind: "primary", attrs: 'data-ed="save" title="Save (Ctrl+S)"' })}
        <span class="ea-drawers"><button class="btn ea-propsbtn" data-ed="drawer" data-v="item" aria-pressed="false">${icon("sliders")}<span class="lbl">Details</span></button></span></div>
      <div class="ea-row ea-tools" role="toolbar" aria-label="Tools">
        <div class="ea-group ed-addgroup">${[["text", "Text"], ["maths", "Formula"], ["picture", "Picture"], ["table", "Table"], ["space", "Answer space"]].filter(([k]) => k !== "space" || ED.q.type !== "mcq").map(([k, l]) => `<button class="btn ghost" data-ed="add" data-v="${k}" aria-pressed="false" aria-label="Add ${/^[aeiou]/i.test(l) ? "an" : "a"} ${l.toLowerCase()}" title="Add ${/^[aeiou]/i.test(l) ? "an" : "a"} ${l.toLowerCase()}, then click where it goes"><span class="ed-addico">${icon(k)}${icon("plus", "ed-addplus")}</span><span class="lbl">${l}</span></button>`).join("")}
          <button class="btn ghost" data-pt="addpart" aria-pressed="${ED.placing}" ${mcq ? "disabled" : ""} title="${mcq ? "A multiple-choice question has no parts" : "Add a part, then click where it goes"}"><span class="ed-addico">${icon("list")}${icon("plus", "ed-addplus")}</span><span class="lbl">Part</span></button></div>
        <span class="grow"></span>
        <div class="ea-group ea-objs">${edTool("select", "Several", "Pick several: each tap or click adds one or takes it away (as Shift-click)", 'data-ed="mod" data-v="add" data-ed-mod="add" aria-pressed="false"', "ed-severalbtn")}${edTool("group", "Group", "Group (Ctrl+G)", 'data-ed="group"')}${edTool("ungroup", "Ungroup", "Ungroup (Ctrl+Shift+G)", 'data-ed="ungroup"')}${edTool("dup", "Duplicate", "Duplicate (Ctrl+D)", 'data-ed="dup"')}${edTool("trash", "Delete", "Delete", 'data-ed="delete"')}</div>
        ${edSep()}${edTool("magnet", "Snap", "Snap to edges, centres, baselines and the printed place (hold Alt to move freely)", 'data-ed="snap" aria-pressed="true"', "ed-snapbtn")}
        <span class="ed-zoom">${iconbtn("zoomout", "Smaller", 'data-ed="zoom" data-d="-1"')}<button class="zoomval" data-ed="zoom" data-d="0" title="Fit to the space" data-ed-zoom></button>${iconbtn("zoomin", "Larger", 'data-ed="zoom" data-d="1"')}</span></div>
      <div class="ea-row ea-props"><div class="ea-pick" data-ed-panel="props" aria-label="What is picked"></div>
        <div class="ea-group ea-text" role="group" aria-label="The text's tools">${edTextTools()}</div><span class="ed-tnote" data-ed-tnote></span>
        <span class="grow"></span><span class="ea-typehint">A click away or Esc ends typing</span></div></div>
    <div class="ea-body">
      <div class="ea-desk"><div class="ed-armstrip" hidden>${icon("plus")}<span data-ed-armtext></span>${btn("Cancel", "", { sm: true, attrs: 'data-ed="disarm"' })}</div>
        <div class="ed-armstrip ed-placestrip" ${ED.placing ? "" : "hidden"}>${icon("plus")}<span>Click where the part goes, between the parts on the page · Esc to cancel</span>${btn("Cancel", "", { sm: true, attrs: 'data-pt="unplace"' })}</div>
        <div class="ed-pickstrip" hidden>${icon("select")}<span>Tap or click things to add them or take them away · <b data-ed-count></b></span>
          ${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-ed="mod" data-v="add"' })}</div>
        <div class="desk ed-desk"><div id="ed-canvas" class="ed-canvas"></div></div>
        ${mcq ? "" : `<div class="ed-floatms"><button class="btn ed-msbtn" data-ed="marking" aria-pressed="${!ED.hideMs}" title="Show or hide the marking under each part">${icon(ED.hideMs ? "eyeoff" : "eye")}<span class="lbl">Marking</span></button><button class="btn ed-msbtn ed-trimbtn" data-ed="trimsp" aria-pressed="${ED.trimSp}" aria-label="Trim Answer Space" title="Trim Answer Space">${icon(ED.trimSp ? "spacefold" : "spacefoldoff")}</button></div>`}</div>
      <aside class="ea-side panel" aria-label="Details"><div class="ea-dhead"><b>Details</b>${iconbtn("x", "Close", 'data-ed="drawer" data-v=""')}</div>
        <div class="dt-top" data-ed-panel="top"></div><div data-ed-panel="item"></div></aside></div>
    <div class="ed-scrim" data-ed="drawer" data-v=""></div></div>`;
}
// ⋯: what the bar keeps out of sight (Discard changes: only with some)
const edMoreHtml = () => `<div class="pop-list">${ED.isNew ? "" : bdItem('data-ed="orig"', ED.showOrig ? "Back to your copy" : "Show the original", "eye")}${bdItem('data-ed="leave"', "Discard changes", "trash", { ok: edDirty(), danger: true })}</div>`;
function edPartsMenu(open) {                                // Parts ▾: the parts' list (edparts.js), open while worked in, shut by a part picked
  ED.partsOpen = open;                                      // (or a click elsewhere, or Esc)
  const m = $(".ea-partsm");
  m?.classList.toggle("open", open);
  m?.querySelector("[data-ed=\"parts\"]")?.setAttribute("aria-expanded", String(open));
  if (open) edPanels();
}
document.addEventListener("pointerdown", ev => { if (ED.partsOpen && !ev.target.closest?.(".ea-partsm, .ed-poplayer")) edPartsMenu(false); });
document.addEventListener("keydown", ev => { if (ev.key === "Escape" && ED.partsOpen && !$(".ed-poplayer")) { edPartsMenu(false); $(".ea-partsbtn")?.focus(); } }, true);
function edDrawer(which) {                                  // (narrower screens: the panel over the page)
  ED.drawer = which;
  $(".ea-side")?.classList.toggle("open", which === "item");
  $(".ed-scrim")?.classList.toggle("open", !!which);
  for (const b of $$('[data-ed="drawer"][data-v]')) if (b.dataset.v) b.setAttribute("aria-pressed", String(which === b.dataset.v));
}
const edPageSelected = () => { if (ED.sels[0]) ED.part = ptPartOfFk(ED.sels[0].fk); edPanels(); };   // (a text typed in: its part, its panel)
function edPageChrome() {                                   // (the title; typing: the text's tools lit, the tools for picked
  const strip = $(".ed-pickstrip"), bar = $(".ea-bar");     //  things out of the way; picking several: the strip; adding: where)
  if (!strip) return;
  const arm = $(".ed-armstrip");
  for (const b of $$('.ed-addgroup [data-ed="add"]')) b.setAttribute("aria-pressed", String(ED.arming === b.dataset.v));
  arm.hidden = !ED.arming;
  if (ED.arming) $("[data-ed-armtext]", arm).textContent = `Click or tap where the ${ED_ADD[ED.arming].toLowerCase()} goes: before or after what is there · Esc to cancel`;
  $(".ed-placestrip").hidden = !ED.placing;
  const tn = $("[data-ed-title] .ea-tname");               // (not while it is renamed: its field in its place)
  if (tn && tn.textContent !== edTitleText()) tn.textContent = edTitleText();
  const t = txToolsState();
  bar.classList.toggle("ea-typing", !!t);
  for (const b of $$('[data-pt="addpart"]')) b.setAttribute("aria-pressed", String(ED.placing));
  if (t) {
    for (const b of $$("[data-tx]")) {
      const k = b.dataset.tx;
      if (["b", "i", "u", "sup", "sub", "font"].includes(k)) b.setAttribute("aria-pressed", String(k === "font" ? txFaced(t.st) : !!t.st[k]));
      if (k === "align") b.setAttribute("aria-selected", String(b.dataset.v === t.align));
    }
    $("[data-ed-tnote]").textContent = t.note;              // (a typing aid's word: "Raised (a space ends it…)")
    const ab = $(".ed-alignbtn"), ic = ED_ALIGNS.find(([v]) => v === t.align)?.[1];   // (the alignment's button shows the one set)
    if (ab && ab.dataset.ic !== ic) { ab.dataset.ic = ic; ab.innerHTML = `${icon(ic)}${icon("down", "caret")}`; }
  }
  document.documentElement.style.setProperty("--ea-bar-h", `${bar.offsetHeight}px`);   // (it grows a row while something is picked)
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
// Unsaved till a Save: changes, or a question New question made never saved (its record kept at once, no version yet);
// a red dot, a green one once saved (the maintainer, 2026-11-05)
const edUnsaved = () => edDirty() || (edMadeNow === ED.id && !BK.recs.get(ED.id)?.versions.length);
function edStatus() {                                       // [text, kind]: what the page says of saving
  const e = C.byId[ED.id];
  if (ED.saving) return ["Saving…", "saving"];
  if (edUnsaved()) return ["Unsaved", "dirty"];
  return e.local ? ["Saved", "saved"] : ["No changes yet", "clean"];
}
addEventListener("beforeunload", ev => {                    // (the page left, reloaded or closed with changes not saved: the browser asks)
  if (state.page === "edit" && ED.q && !ED.showOrig && edDirty()) { ev.preventDefault(); ev.returnValue = ""; }
});
let edDraftTimer = 0, edDraftSeq = 0;                      // (a write begun before a newer one, or a save, writes nothing)
function edDraftSoon() {                                    // (after every change: the draft written a moment later)
  if (!ED.q) return;
  clearTimeout(edDraftTimer);
  edDraftTimer = setTimeout(edDraftFlush, 500);
}
async function edDraftFlush() {
  clearTimeout(edDraftTimer);
  if (!ED.id || !ED.q || ED.saving) return;                 // (saving: the draft goes once it is saved)
  const id = ED.id, course = ED.course, snap = edSnap(), seq = ++edDraftSeq;   // (both now: the course may change while it is written)
  if (snap === ED.saved) return bkDropDraft(id, course);
  const kept = JSON.stringify(await bkPortable({ ...JSON.parse(snap), maths: bkMathsOf(ED.q) }));   // (its pictures as data URLs and its
                                                                                                        //  formulas' drawings: kept, they outlast this visit)
  if (seq === edDraftSeq && bkDraft(id, course)?.snap !== kept) bkSetDraft(id, course, { at: new Date().toISOString(), snap: kept });
}
function edDraftBack() {                                    // (edOpen: a draft from before, put back; Undo takes it out again)
  const d = bkDraft(ED.id, ED.course), was = d && bkShort(JSON.parse(d.snap));
  if (!was || bkSnapOf(was) === ED.saved) return;
  ED.undo.push(ED.saved);
  edAddMaths(was.maths);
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
  const asPrinted = JSON.stringify(ED.q.pieces?.stem ?? null) === JSON.stringify(ED.orig?.pieces?.stem ?? null);   // (a stem as it opened: as printed, "Question 2" on its own line)
  if (!asPrinted && ptFoldStem(structuredClone(ED.q))) edChange(q => ptFoldStem(q));   // (its text left empty, or one the editor made: folded away)
  const was = ED.id, course = ED.course, first = !C.byId[was].local, from = ED.from, snap = edSnap(), q = ED.q;
  ED.saving = true;
  clearTimeout(edDraftTimer);
  edDraftSeq++;                                             // (a draft being written now is not wanted)
  edRefreshChrome();
  let res = null;
  try { res = await bkSave(ED.q, from); } catch {} finally { ED.saving = false; }   // (a throw: not saved, Save works again)
  if (!res) { edRefreshChrome(); return toast("Not saved: something went wrong. Your changes are still here; try Save again."); }
  const { id, ok } = res;
  if (!BK.recs.has(id) || !C.byId[id] || ED.q !== q) return;   // (deleted, or another question opened, while it was written: )
  if (ok || !BK.db) ED.saved = snap;                        // (no storage: kept for this visit; a failed write: the changes still to save)
  if (first) {                                              // (the copy is yours now)
    Object.assign(ED.q, { id, origin: "local", created: BK.recs.get(id).q.created, derived_from: BK.recs.get(id).q.derived_from });
    ED.id = id;
    state.arg = id;
    if (ED.back?.page === "question" && ED.back.arg === was) ED.back.arg = id;   // (the way back: to your copy)
    if (ok) bkDropDraft(was, course);
  }
  if ((ok || !BK.db) && location.pathname !== addressOf("edit", id)) history.replaceState(null, "", addressOf("edit", id));   // (the address names it, a reload opening it, once it is kept: )
  if (ok) bkDropDraft(id, course);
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
    if (ED.id) bkDropDraft(ED.id, ED.course);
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
function edViewNote() {                                     // over the sheets while a version or the bank's question is shown
  const v = ED.view;
  return html(`<div class="ed-note">${icon("eye")}<span><b>${esc(v ? v.name : "The original question")}</b>, ${v ? "a version of your copy" : "as the bank has it"}. Nothing here can be changed.</span>
    ${v ? btn("Go back to this version", "reset", { sm: true, attrs: `data-ed="vback" data-v="${v.i}"` }) : ""}${btn(ED.isNew ? "Back to your question" : "Back to your copy", "", { sm: true, kind: v ? "primary" : "", attrs: 'data-ed="orig"' })}</div>`).firstChild;
}
function edViewPanel() {                                    // (the original: only what its note over it does not say)
  const v = ED.view;
  if (!v) return edDirty() || ED.undo.length ? `<div class="ed-details">${btn("Reset my copy to this", "reset", { kind: "ghost", attrs: 'data-ed="resetall"' })}</div>` : "";
  return `<div class="ed-details"><div class="ed-phead"><b>${esc(v.name)}</b></div><p class="hint">An earlier version of your copy: go back to it, or back to your copy as it is now.</p>
    ${btn("Go back to this version", "reset", { attrs: `data-ed="vback" data-v="${v.i}"` })}${btn("Back to your copy", "", { attrs: 'data-ed="orig"' })}</div>`;
}
function edChangedNote() {                                  // your copy, when the bank's question has changed since it was made
  const e = C.byId[ED.id];
  if (!bkBankChanged(e)) return null;
  return html(`<div class="ed-note ed-changed">${icon("info")}<span><b>The bank's question has changed</b> since you copied it. Your copy stays as it is.</span>
    ${btn("Show the bank's question", "eye", { sm: true, attrs: 'data-ed="orig"' })}</div>`).firstChild;
}
