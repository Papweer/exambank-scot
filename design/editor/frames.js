// The editor's page as round 1 decided (docs/editor_design.md): a page of the site, its bar kept; the editor's bar
// under it (back to where it was opened from, the question and its state, Show original, Cancel, Save) with the
// toolbar; the question in the middle, each part's marking under it; the panel at the right with what is picked or the
// question's details, over the page from Properties when there is no room for it; Pick several in the toolbar (a
// strip says how many and Done), straight lines from the snapping or a second finger held (round 2). While a text is
// typed in, its tools take the toolbar's row (round 3). Also the pages the editor is opened from: Browse's question
// page, the paper builder and My questions.
"use strict";

const UI = { sideTab: "question", drawer: false };          // the panel's tab; the panel open over the page (narrow screens)
const FROM = { browse: "Browse", build: "Paper builder", mine: "My questions" };

// ---------- the site around the editor (drawn, not working: the prototype has only the editor) ----------
const notHere = 'data-ed="todo" data-msg="Only the editor works in this prototype"';
function siteBar() {
  const w = innerWidth, mode = w >= 1024 ? "desktop" : w >= 720 ? "tablet" : "phone", short = mode === "tablet";
  const link = (ic, l, s, on, extra = "") => `<a class="nb-link" href="#" ${notHere} aria-current="${on ? "page" : "false"}">${icon(ic)}<span class="lbl">${short ? s : l}</span>${extra}</a>`;
  return `<header class="navbar mode-${mode}"><div class="nb-row1"><div class="nb-left"><a class="brand" href="#" ${notHere}><span class="brand-mark">${icon("wave")}</span>${mode === "phone" ? "" : `<span class="brand-name">Question bank</span>`}</a>
    <button class="nb-course" ${notHere}><span class="cname">${mode === "phone" ? "H Physics" : "Higher Physics"}</span>${icon("down", "chev")}</button></div>
    ${mode === "phone" ? "" : `<span class="nb-sep" aria-hidden="true"></span><nav class="nb-center">${link("browse", "Browse", "Browse", PR.from === "browse")}${link("practice", "Practice", "Practice", false)}<span class="nb-divider" aria-hidden="true"></span>${link("build", "Paper builder", "Paper", PR.from === "build", '<b class="badge paper-count">6</b>')}
      <button class="nb-link nb-group" ${notHere} aria-current="${PR.from === "mine" ? "page" : "false"}">${icon("library")}<span class="lbl">${short ? "Library" : "My library"}</span>${icon("down", "chev")}</button></nav>`}
    <div class="nb-right">${iconbtn("palette", "Theme", 'data-ed="todo" data-msg="The theme is in the prototype bar"')}${iconbtn("settings", "Settings", notHere)}</div></div></header>`;
}
// The page the editor was opened from: the bank's question as the site shows it, with the way in (Edit a copy, or,
// when you have one, Edit your copy and Edit another copy); the builder's paper (it holds your copy once one is saved
// from there); or My questions (bank.js).
function outsidePage(app) {
  if (PR.from === "mine") return bkMinePage(app);
  const orig = ED.data.questions[PR.qid], mine = bkCopiesOf(PR.qid), yours = mine[0];
  const inPaper = PR.from === "build" && mine.find(r => r.paper);
  const ways = (sm, kind) => yours ? `${btn("Edit your copy", "edit", { sm, kind, attrs: `data-pr="edit" data-v="${yours.id}"` })}${btn("Edit another copy", "", { sm, kind: "ghost", attrs: 'data-pr="edit" data-v=""' })}`
    : btn("Edit a copy", "edit", { sm, kind, attrs: 'data-pr="edit" data-v=""' });
  let head, tools = "";
  if (PR.from === "build") {
    head = pagehead("Paper builder", inPaper ? "Your paper: your copy of this question is in it" : "Your paper: this question is in it", btn("Export PDF", "download", { attrs: notHere }));
    tools = `<div class="pr-btools ed-float">${btn(`Q${orig.source.q}`, "", { sm: true, kind: "ghost" })}${btn("Choose parts", "list", { sm: true, kind: "ghost", attrs: notHere })}${btn("Open", "eye", { sm: true, kind: "ghost", attrs: notHere })}${ways(true, "primary")}${btn("Remove", "trash", { sm: true, kind: "ghost", attrs: notHere })}</div>`;
  } else {
    head = pagehead(edTitle(orig), yours ? `You have ${mine.length > 1 ? `${mine.length} copies` : "a copy"} of it in My questions (changed ${bkWhen(yours.modified)})` : "",
      `${ways(false, "primary")}${btn("Add to paper", "plus", { attrs: notHere })}`, { crumb: [null, "Browse", notHere] });
  }
  app.innerHTML = `${siteBar()}<main class="main pr-outside">${head}${tools}<div class="desk pr-outdesk"></div></main><div class="toasts" id="toasts"></div><div id="layer"></div>`;
  const sh = sheet(drawQuestion(inPaper ? bkQuestion(inPaper) : orig, { marks: true }), { pad: 22 });
  const box = $(".pr-outdesk", app);
  box.appendChild(sh);
  sh.firstChild.style.zoom = Math.max(0.2, Math.min(PRINT, (box.clientWidth - 24) / sh._fit.w));
}

// ---------- the editor's page ----------
const sep = () => `<span class="ed-sep" aria-hidden="true"></span>`;
const sideTabs = () => `<div class="tabs ed-sidetabs" role="tablist">${[["item", "Picked"], ["question", "Question"]].map(([v, l]) =>
  `<button role="tab" data-ui="sidetab" data-v="${v}" aria-selected="${UI.sideTab === v}"><span class="lbl">${l}</span></button>`).join("")}</div>`;
function setSideTab(v) {
  UI.sideTab = v;
  for (const b of $$('[data-ui="sidetab"]')) b.setAttribute("aria-selected", String(b.dataset.v === v));
  for (const el of $$("[data-ed-panel][data-side]")) { el.dataset.edPanel = v; el.innerHTML = edPanelHtml(v); }
}
function openDrawer(open) {
  UI.drawer = open;
  $(".ea-side")?.classList.toggle("open", open);
  $(".ed-scrim")?.classList.toggle("open", open);
  for (const b of $$('[data-ui="drawer"][data-v="side"]')) b.setAttribute("aria-pressed", String(open));
}
// the text tools: the style at the caret pressed; a hint or what the text now runs into at the end of the row
const TEXT_TOOLS = () => `${btn("Done", "check", { kind: "primary", sm: true, attrs: 'data-tx="done" title="Stop typing (Esc)"' })}<span class="ed-sep"></span>
  ${[["b", "Bold (Ctrl+B)", "<b>B</b>"], ["i", "Italic (Ctrl+I)", "<i>I</i>"], ["u", "Underline (Ctrl+U)", "<u>U</u>"]].map(([k, t, l]) => `<button class="iconbtn ed-tb" data-tx="${k}" aria-pressed="false" title="${t}">${l}</button>`).join("")}
  <button class="btn ghost ed-tb" data-tx="sup" aria-pressed="false" title="Raised (Ctrl+.)">x<sup>2</sup><span class="lbl">Raised</span></button>
  <button class="btn ghost ed-tb" data-tx="sub" aria-pressed="false" title="Lowered (Ctrl+,)">x<sub>2</sub><span class="lbl">Lowered</span></button><span class="ed-sep"></span>
  ${btn("Formula", "maths", { kind: "ghost", attrs: 'data-tx="maths" title="A formula at the caret (Ctrl+M)"' })}${btn("Symbols", "", { kind: "ghost", attrs: 'data-tx="sym" title="× · − ° Ω μ and the like, as the papers print them"' })}<span class="ed-sep"></span>
  <div class="tabs ed-talign">${[["l", "alignl", "Left"], ["c", "alignc", "Centre"], ["r", "alignr", "Right"], ["j", "alignm", "Justified"]].map(([v, ic, t]) =>
    `<button data-tx="align" data-v="${v}" aria-selected="false" title="${t}">${icon(ic)}</button>`).join("")}</div>
  <button class="btn ghost ed-tb ed-aids" data-tx="aids" aria-pressed="false" title="· between digits, ^ raised, _ lowered, x10^ for × 10 with a power">${icon("check")}<span class="lbl">Typing aids</span></button><span class="ed-sep"></span>
  ${iconbtn("undo", "Undo (Ctrl+Z)", 'data-tx="undo"')}${iconbtn("redo", "Redo (Ctrl+Shift+Z)", 'data-tx="redo"')}
  <span class="ed-tnote" data-ed-tnote></span>`;
const EDITOR = {
  render(app) {
    const t = (ic, l, act, extra = "") => iconbtn(ic, l, `data-ed="${act}" ${extra}`);
    app.innerHTML = `${siteBar()}<div class="ea">
      <div class="ea-bar"><div class="ea-row">
          <a class="crumb ea-crumb" href="#" data-pr="leave">${icon("left")}<span>${FROM[PR.from]}</span></a>
          <div class="ea-title"><h1 data-ed-title>${esc(bkTitle())}</h1><span class="ed-status" data-ed-status></span></div>
          <div class="ea-acts">${ED.isNew ? "" : `<button class="btn ed-origbtn" data-ed="orig" aria-pressed="false" title="Show the question as the bank has it">${icon("eye")}<span class="lbl">Show original</span></button>`}
            <button class="btn" data-bk="versions" title="Earlier versions, and the bank's question">${icon("clock")}<span class="lbl">Versions</span></button>
            ${BANK.mode === "auto" ? btn("Done", "check", { kind: "primary", attrs: 'data-pr="leave" title="Your changes are saved as you make them"' })
              : `${btn("Cancel", "", { attrs: 'data-pr="leave"' })}${btn("Save", "check", { kind: "primary", attrs: 'data-ed="save"' })}`}</div></div>
        <div class="ea-tools" role="toolbar" aria-label="Tools"><span class="ea-group"><span class="ea-glabel">Add</span>${[["text", "Text"], ["maths", "Formula"], ["picture", "Picture"], ["shape", "Shape"], ["table", "Table"]]
            .map(([k, l]) => btn(l, k, { kind: "ghost", attrs: `data-ed="add" data-v="${k}"` })).join("")}</span>${sep()}
          <button class="btn ghost ed-severalbtn" data-ed="mod" data-v="add" data-ed-mod="add" aria-pressed="false" title="Pick several things: each tap or click adds one or takes it away (as Shift-click)">${icon("select")}<span class="lbl">Pick several</span></button>
          ${t("group", "Group (Ctrl+G)", "group")}${t("ungroup", "Ungroup (Ctrl+Shift+G)", "ungroup")}${t("dup", "Duplicate (Ctrl+D)", "dup")}${t("trash", "Delete", "delete")}${sep()}
          ${t("undo", "Undo (Ctrl+Z)", "undo")}${t("redo", "Redo (Ctrl+Shift+Z)", "redo")}${sep()}
          <button class="btn ghost ed-snapbtn" data-ed="snap" aria-pressed="true" title="Snap to edges, centres, baselines and the printed place (hold Alt to move freely)">${icon("magnet")}<span class="lbl">Snap</span></button>${sep()}
          <span class="ed-zoom">${t("zoomout", "Smaller", "zoom", 'data-d="-1"')}<button class="zoomval" data-ed="zoom" data-d="0" title="Fit to the space" data-ed-zoom></button>${t("zoomin", "Larger", "zoom", 'data-d="1"')}</span>
          <span class="grow"></span><button class="btn ea-propsbtn" data-ui="drawer" data-v="side" aria-pressed="false">${icon("sliders")}<span class="lbl">Properties</span></button></div>
        <div class="ea-tools ea-ttools" role="toolbar" aria-label="Text" hidden>${TEXT_TOOLS()}</div></div>
      <div class="ea-body"><main class="ea-main"><div class="ed-pickstrip" hidden>${icon("select")}<span>Tap or click things to add them or take them away · <b data-ed-count></b></span>
          ${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-ed="mod" data-v="add"' })}</div><div class="desk ed-desk"><div id="ed-canvas" class="ed-canvas"></div></div></main>
        <aside class="ea-side panel"><div class="ed-dhead ea-dhead"><b>Properties</b>${iconbtn("close", "Close", 'data-ui="drawer" data-v=""')}</div>
          ${sideTabs()}<div data-ed-panel="${UI.sideTab}" data-side></div></aside></div>
      <div class="ed-scrim" data-ui="drawer" data-v=""></div></div><div class="toasts" id="toasts"></div><div id="layer"></div>`;
    document.documentElement.style.setProperty("--nav-h", `${$(".navbar", app).offsetHeight}px`);   // (the editor's bar sticks under
    document.documentElement.style.setProperty("--ea-bar-h", `${$(".ea-bar", app).offsetHeight}px`);  //  it, the panel under both)
  },
  selected() { setSideTab(ED.sels.length ? "item" : "question"); },
  chrome() {                                                // (picking several: the strip says how many; typing: the text tools)
    const strip = $(".ed-pickstrip"), bar = $(".ea-bar");
    if (!strip) return;
    const h1 = $("[data-ed-title]");                       // (your copy made by a save, or a new question's summary)
    if (h1 && h1.textContent !== bkTitle()) h1.textContent = bkTitle();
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
  },
};

// ---------- the page's own controls ----------
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-ui]");
  if (!t) return;
  ev.preventDefault();
  const d = t.dataset;
  if (d.ui === "sidetab") return setSideTab(d.v);
  if (d.ui === "drawer") return openDrawer(d.v === "side" ? !UI.drawer : false);
});
