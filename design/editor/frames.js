// The editor's page as round 1 decided (docs/editor_design.md): a page of the site, its bar kept; the editor's bar
// under it (back to where it was opened from, the question and its state, Show original, Cancel, Save) with the
// toolbar; the question in the middle, each part's marking under it; the panel at the right with what is picked or the
// question's details, over the page from Properties when there is no room for it. What a finger lacks of the keys
// (still open: PR.touch): "toolbar", Pick several in the toolbar (a strip says how many and Done) with snapping and a
// second finger for straight lines; or "keybar", a bar of keys at the foot (Pick several, No snapping, Straight line).
// Also the pages the editor is opened from: Browse's question page, the paper builder and My questions.
"use strict";

const UI = { sideTab: "question", drawer: false };          // the panel's tab; the panel open over the page (narrow screens)
const FROM = { browse: "Browse", build: "Paper builder", mine: "My library" };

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
// The page the editor was opened from: the question as the site shows it, and the way in (Edit a copy, or your copy's Edit).
function outsidePage(app) {
  const q = ED.copied ? ED.q : ED.orig, mine = ED.copied;
  const editLbl = mine ? "Edit your copy" : "Edit a copy";
  let head, tools = "";
  if (PR.from === "build") {
    head = pagehead("Paper builder", "Your paper: this question is in it", btn("Export PDF", "download", { attrs: notHere }));
    tools = `<div class="pr-btools ed-float">${btn(`Q${ED.orig.source.q}`, "", { sm: true, kind: "ghost" })}${btn("Choose parts", "list", { sm: true, kind: "ghost", attrs: notHere })}${btn("Open", "eye", { sm: true, kind: "ghost", attrs: notHere })}${btn(editLbl, "edit", { sm: true, kind: "primary", attrs: 'data-pr="edit"' })}${btn("Remove", "trash", { sm: true, kind: "ghost", attrs: notHere })}</div>`;
  } else if (PR.from === "mine") {
    head = pagehead("My library", "Your saved papers and your own questions", btn("Import", "upload", { attrs: notHere }));
  } else {
    head = pagehead(mine ? `Your copy of ${edTitle(ED.orig)}` : edTitle(ED.orig), mine ? "Saved in My questions, in this browser" : "",
      `${btn(editLbl, "edit", { kind: "primary", attrs: 'data-pr="edit"' })}${btn("Add to paper", "plus", { attrs: notHere })}`, { crumb: [null, "Browse", notHere] });
  }
  app.innerHTML = `${siteBar()}<main class="main pr-outside">${head}${PR.from === "mine" ? `<section class="panel pr-mine"><div class="panel-head"><h2 class="panel-title">My questions</h2></div>
      <div class="panel-body"><div class="pr-card"><div class="pr-thumb"></div><div class="pr-cardtext"><b>${esc(edTitle(ED.orig))}</b><span class="dim">${mine ? "Your copy · changed" : "Your copy"}</span></div>${btn("Edit", "edit", { kind: "primary", attrs: 'data-pr="edit"' })}</div></div></section>`
    : `${tools}<div class="desk pr-outdesk"></div>`}</main><div class="toasts" id="toasts"></div><div id="layer"></div>`;
  const d = drawQuestion(q, { marks: PR.from !== "mine" });
  const sh = sheet(d, { pad: PR.from === "mine" ? 14 : 22 });
  const box = $(PR.from === "mine" ? ".pr-thumb" : ".pr-outdesk", app);
  box.appendChild(sh);
  const avail = box.clientWidth - (PR.from === "mine" ? 0 : 24);
  sh.firstChild.style.zoom = Math.max(0.2, Math.min(PRINT, avail / sh._fit.w));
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
const keyBar = () => PR.touch === "keybar-on" || (PR.touch === "keybar" && matchMedia("(pointer: coarse)").matches);
const EDITOR = {
  render(app) {
    const t = (ic, l, act, extra = "") => iconbtn(ic, l, `data-ed="${act}" ${extra}`);
    app.innerHTML = `${siteBar()}<div class="ea">
      <div class="ea-bar"><div class="ea-row">
          <a class="crumb ea-crumb" href="#" data-pr="leave">${icon("left")}<span>${FROM[PR.from]}</span></a>
          <div class="ea-title"><h1>${esc(ED.copied ? `Your copy of ${edTitle(ED.orig)}` : edTitle(ED.orig))}</h1><span class="ed-status" data-ed-status></span></div>
          <div class="ea-acts"><button class="btn ed-origbtn" data-ed="orig" aria-pressed="false" title="Show the question as the bank has it">${icon("eye")}<span class="lbl">Show original</span></button>
            ${btn("Cancel", "", { attrs: 'data-pr="leave"' })}${btn("Save", "check", { kind: "primary", attrs: 'data-ed="save"' })}</div></div>
        <div class="ea-tools" role="toolbar" aria-label="Tools"><span class="ea-group"><span class="ea-glabel">Add</span>${[["text", "Text"], ["maths", "Formula"], ["picture", "Picture"], ["shape", "Shape"], ["table", "Table"]]
            .map(([k, l]) => btn(l, k, { kind: "ghost", attrs: `data-ed="add" data-v="${k}"` })).join("")}</span>${sep()}
          ${PR.touch === "toolbar" ? `<button class="btn ghost ed-severalbtn" data-ed="mod" data-v="add" data-ed-mod="add" aria-pressed="false" title="Pick several things: each tap or click adds one or takes it away (as Shift-click)">${icon("select")}<span class="lbl">Pick several</span></button>` : ""}
          ${t("group", "Group (Ctrl+G)", "group")}${t("ungroup", "Ungroup (Ctrl+Shift+G)", "ungroup")}${t("dup", "Duplicate (Ctrl+D)", "dup")}${t("trash", "Delete", "delete")}${sep()}
          ${t("undo", "Undo (Ctrl+Z)", "undo")}${t("redo", "Redo (Ctrl+Shift+Z)", "redo")}${sep()}
          <button class="btn ghost ed-snapbtn" data-ed="snap" aria-pressed="true" title="Snap to edges, centres, baselines and the printed place (hold Alt to move freely)">${icon("magnet")}<span class="lbl">Snap</span></button>${sep()}
          <span class="ed-zoom">${t("zoomout", "Smaller", "zoom", 'data-d="-1"')}<button class="zoomval" data-ed="zoom" data-d="0" title="Fit to the space" data-ed-zoom></button>${t("zoomin", "Larger", "zoom", 'data-d="1"')}</span>
          <span class="grow"></span><button class="btn ea-propsbtn" data-ui="drawer" data-v="side" aria-pressed="false">${icon("sliders")}<span class="lbl">Properties</span></button></div></div>
      <div class="ea-body"><main class="ea-main"><div class="ed-pickstrip" hidden>${icon("select")}<span>Tap or click things to add them or take them away · <b data-ed-count></b></span>
          ${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-ed="mod" data-v="add"' })}</div><div class="desk ed-desk"><div id="ed-canvas" class="ed-canvas"></div></div></main>
        <aside class="ea-side panel"><div class="ed-dhead ea-dhead"><b>Properties</b>${iconbtn("close", "Close", 'data-ui="drawer" data-v=""')}</div>
          ${sideTabs()}<div data-ed-panel="${UI.sideTab}" data-side></div></aside></div>
      ${keyBar() ? `<div class="ed-touchbar ed-float" role="toolbar" aria-label="Keys for a finger">
        <button class="btn ghost" data-ed="mod" data-v="add" data-ed-mod="add" aria-pressed="false" title="Each tap adds a thing to what is picked, or takes it away (Shift)">${icon("select")}<span class="lbl">Pick several</span></button>
        <button class="btn ghost" data-ed="mod" data-v="free" data-ed-mod="free" aria-pressed="false" title="Moves go where the finger takes them, not to the guides (Alt)">${icon("nosnap")}<span class="lbl">No snapping</span></button>
        <button class="btn ghost" data-ed="mod" data-v="axis" data-ed-mod="axis" aria-pressed="false" title="Moves only across or only up and down (Shift)">${icon("straight")}<span class="lbl">Straight line</span></button></div>` : ""}
      <div class="ed-scrim" data-ui="drawer" data-v=""></div></div><div class="toasts" id="toasts"></div><div id="layer"></div>`;
    document.documentElement.style.setProperty("--nav-h", `${$(".navbar", app).offsetHeight}px`);   // (the editor's bar sticks under
    document.documentElement.style.setProperty("--ea-bar-h", `${$(".ea-bar", app).offsetHeight}px`);  //  it, the panel under both)
  },
  selected() { setSideTab(ED.sels.length ? "item" : "question"); },
  chrome() {                                                // (picking several: the strip says how many)
    const strip = $(".ed-pickstrip"), bar = $(".ea-bar");
    if (!strip) return;
    document.documentElement.style.setProperty("--ea-bar-h", `${bar.offsetHeight}px`);   // (it wraps to more rows when narrow)
    strip.hidden = !(ED.mods.add && PR.touch === "toolbar");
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
