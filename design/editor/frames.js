// Round 1's concepts: where the question, the tools, the properties and the marking go (docs/editor_design.md). Each
// draws its page around the editing basics (editor.js): the sheets go in #ed-canvas, a panel's contents in any
// [data-ed-panel] ("auto": the selection, or the question's details with nothing picked; "item", "question", "add").
//   A  A page of the site: the site's bar, the editor's bar with its toolbar, the question in the middle and a panel
//      at the right (a drawer over the page when there is no room for it).
//   B  Floating tools: the page given to the question, a slim head, the picked thing's tools floating beside it (its
//      properties in a popover), adding and the view at the foot, the details in a drawer.
//   C  A window over the page it was opened from, as the cover editor: its head holds the actions, a column at the
//      left holds the picked thing, the question's details and what can be added.
// Also the page the editor is opened from (Browse's question page or the paper builder), where leaving it goes.
"use strict";

const UI = { sideTab: "question", drawer: null };           // the side panel's tab (A, C); the drawer open (narrow screens)

// ---------- the site around the editor (drawn, not working: the prototype has only the editor) ----------
function siteBar() {
  const w = innerWidth, mode = w >= 1024 ? "desktop" : w >= 720 ? "tablet" : "phone", short = mode === "tablet";
  const link = (ic, l, s, on, extra = "") => `<a class="nb-link" href="#" data-ed="todo" data-msg="Only the editor works in this prototype" aria-current="${on ? "page" : "false"}">${icon(ic)}<span class="lbl">${short ? s : l}</span>${extra}</a>`;
  return `<header class="navbar mode-${mode}"><div class="nb-row1"><div class="nb-left"><a class="brand" href="#" data-ed="todo" data-msg="Only the editor works in this prototype"><span class="brand-mark">${icon("wave")}</span>${mode === "phone" ? "" : `<span class="brand-name">Question bank</span>`}</a>
    <button class="nb-course" data-ed="todo" data-msg="Only the editor works in this prototype"><span class="cname">${mode === "phone" ? "H Physics" : "Higher Physics"}</span>${icon("down", "chev")}</button></div>
    ${mode === "phone" ? "" : `<span class="nb-sep" aria-hidden="true"></span><nav class="nb-center">${link("browse", "Browse", "Browse", PR.from === "browse")}${link("practice", "Practice", "Practice", false)}<span class="nb-divider" aria-hidden="true"></span>${link("build", "Paper builder", "Paper", PR.from === "build", '<b class="badge paper-count">6</b>')}
      <button class="nb-link nb-group" data-ed="todo" data-msg="Only the editor works in this prototype">${icon("library")}<span class="lbl">${short ? "Library" : "My library"}</span>${icon("down", "chev")}</button></nav>`}
    <div class="nb-right">${iconbtn("palette", "Theme", 'data-ed="todo" data-msg="The theme is in the prototype bar"')}${iconbtn("settings", "Settings", 'data-ed="todo"')}</div></div></header>`;
}
const fromName = () => PR.from === "build" ? "Paper builder" : "Browse";
// The page the editor was opened from: the question as the site shows it, with Edit a copy (or your copy, once saved).
function outsidePage(app, { behind = false } = {}) {
  const q = ED.copied ? ED.q : ED.orig;
  const title = ED.copied ? `Your copy of ${edTitle(ED.orig)}` : edTitle(ED.orig);
  const edit = btn(ED.copied ? "Edit your copy" : "Edit a copy", "edit", { kind: "primary", attrs: 'data-pr="edit"' });
  const head = PR.from === "build"
    ? pagehead("Paper builder", "Your paper · this question is in it", `${btn("Export PDF", "download", { attrs: 'data-ed="todo"' })}`)
    : pagehead(title, ED.copied ? "Saved in My questions, in this browser" : "", `${edit}${btn("Add to paper", "plus", { attrs: 'data-ed="todo"' })}`, { crumb: [null, "Browse", 'data-ed="todo"'] });
  app.innerHTML = `${siteBar()}<main class="main pr-outside${behind ? " behind" : ""}">${head}
    ${PR.from === "build" ? `<div class="pr-btools ed-float">${btn(`Q${ED.orig.source.q}`, "", { sm: true, kind: "ghost" })}${btn("Choose parts", "list", { sm: true, kind: "ghost", attrs: 'data-ed="todo"' })}${btn("Open", "eye", { sm: true, kind: "ghost", attrs: 'data-ed="todo"' })}${btn(ED.copied ? "Edit your copy" : "Edit a copy", "edit", { sm: true, kind: "primary", attrs: 'data-pr="edit"' })}${btn("Remove", "trash", { sm: true, kind: "ghost", attrs: 'data-ed="todo"' })}</div>` : ""}
    <div class="desk pr-outdesk"></div></main><div class="toasts" id="toasts"></div><div id="layer"></div>`;
  const d = drawQuestion(q);
  const sh = sheet(d, { pad: 22 });
  $(".pr-outdesk", app).appendChild(sh);
  const avail = $(".pr-outdesk", app).clientWidth - 24;
  sh.firstChild.style.zoom = Math.max(0.3, Math.min(PRINT, avail / sh._fit.w));
}

// ---------- the shared tool groups ----------
const addBtns = (sm = false) => [["text", "Text"], ["maths", "Formula"], ["picture", "Picture"], ["shape", "Shape"], ["table", "Table"]]
  .map(([k, l]) => btn(l, k, { sm, kind: "ghost", attrs: `data-ed="add" data-v="${k}"` })).join("");
const undoBtns = () => `${iconbtn("undo", "Undo (Ctrl+Z)", 'data-ed="undo"')}${iconbtn("redo", "Redo (Ctrl+Shift+Z)", 'data-ed="redo"')}`;
const zoomCtl = () => `<span class="ed-zoom">${iconbtn("zoomout", "Smaller", 'data-ed="zoom" data-d="-1"')}<button class="zoomval" data-ed="zoom" data-d="0" title="Fit to the space" data-ed-zoom></button>${iconbtn("zoomin", "Larger", 'data-ed="zoom" data-d="1"')}</span>`;
const viewTabs = () => ED.scheme === "tab" ? `<div class="tabs ed-viewtabs" role="tablist">${[["question", "Question", "question"], ["scheme", "Marking", "scheme"]].map(([v, l, ic]) =>
  `<button role="tab" data-ed="view" data-v="${v}" aria-selected="${ED.view === v}">${icon(ic)}<span class="lbl">${l}</span></button>`).join("")}</div>` : "";
const sep = () => `<span class="ed-sep" aria-hidden="true"></span>`;
const statusEl = () => `<span class="ed-status" data-ed-status></span>`;
const origBtn = (kind = "") => `<button class="btn ${kind} ed-origbtn" data-ed="orig" aria-pressed="false" title="Show the question as the bank has it">${icon("eye")}<span class="lbl">Show original</span></button>`;
const sideTabs = (tabs) => `<div class="tabs ed-sidetabs" role="tablist">${tabs.map(([v, l]) => `<button role="tab" data-ui="sidetab" data-v="${v}" aria-selected="${UI.sideTab === v}"><span class="lbl">${l}</span></button>`).join("")}</div>`;
function setSideTab(v) {
  UI.sideTab = v;
  for (const b of $$('[data-ui="sidetab"]')) b.setAttribute("aria-selected", String(b.dataset.v === v));
  for (const el of $$("[data-ed-panel][data-side]")) { el.dataset.edPanel = v; el.innerHTML = edPanelHtml(v); }
}
function drawer(id, title, body, side = "right") {           // a panel over the page on narrow screens
  return `<aside class="ed-drawer panel ${side}" data-drawer="${id}" aria-label="${esc(title)}"><div class="ed-dhead"><b>${esc(title)}</b>${iconbtn("close", "Close", 'data-ui="drawer" data-v=""')}</div><div class="ed-dbody">${body}</div></aside>`;
}
function openDrawer(id) {
  UI.drawer = UI.drawer === id ? null : id || null;
  for (const d of $$("[data-drawer]")) d.classList.toggle("open", d.dataset.drawer === UI.drawer);
  $(".ed-scrim")?.classList.toggle("open", !!UI.drawer);
  for (const b of $$('[data-ui="drawer"][data-v]')) if (b.dataset.v) b.setAttribute("aria-pressed", String(b.dataset.v === UI.drawer));
}

// ---------- A: a page of the site, a panel at the right ----------
const FRAME_A = {
  id: "A", name: "A page with a panel",
  note: "The plan as written: a page of the site (its bar stays), the editor's bar with a toolbar, the question in the middle, a panel at the right with what is picked or the question's details. Without room for the panel (below about 1000 px) it opens over the page from Properties.",
  render(app) {
    app.innerHTML = `${siteBar()}<div class="ea">
      <div class="ea-bar"><div class="ea-row">
          <a class="crumb ea-crumb" href="#" data-pr="leave">${icon("left")}<span>${fromName()}</span></a>
          <div class="ea-title"><h1>${esc(edTitle(ED.orig))}</h1>${statusEl()}</div>
          <div class="ea-acts">${origBtn()}${btn("Cancel", "", { attrs: 'data-pr="leave"' })}${btn("Save", "check", { kind: "primary", attrs: 'data-ed="save"' })}</div></div>
        <div class="ea-tools" role="toolbar" aria-label="Tools"><span class="ea-group"><span class="ea-glabel">Add</span>${addBtns()}</span>${sep()}
          ${iconbtn("group", "Group", 'data-ed="group"')}${iconbtn("ungroup", "Ungroup", 'data-ed="ungroup"')}${iconbtn("trash", "Delete", 'data-ed="delete"')}${sep()}${undoBtns()}${sep()}${zoomCtl()}
          <span class="grow"></span>${viewTabs()}<button class="btn ea-propsbtn" data-ui="drawer" data-v="side" aria-pressed="false">${icon("sliders")}<span class="lbl">Properties</span></button></div></div>
      <div class="ea-body"><main class="ea-main"><div class="desk ed-desk"><div id="ed-canvas" class="ed-canvas"></div></div></main>
        <aside class="ea-side panel" data-drawer="side"><div class="ed-dhead ea-dhead"><b>Properties</b>${iconbtn("close", "Close", 'data-ui="drawer" data-v=""')}</div>
          ${sideTabs([["item", "Picked"], ["question", "Question"]])}<div data-ed-panel="${UI.sideTab}" data-side></div></aside></div>
      <div class="ed-scrim" data-ui="drawer" data-v=""></div></div><div class="toasts" id="toasts"></div><div id="layer"></div>`;
    document.documentElement.style.setProperty("--nav-h", `${$(".navbar", app).offsetHeight}px`);   // (the editor's bar sticks under it)
  },
  selected() { setSideTab(ED.sel ? "item" : "question"); },
};

// ---------- B: floating tools, the page given to the question ----------
const FRAME_B = {
  id: "B", name: "Floating tools",
  note: "The question has the page: a slim head (close, the question, Show original, Save) in place of the site's bar; the picked thing's tools float just above it (its properties in a popover); adding, undo, zoom and the marking switch float at the foot, as the paper builder's view tools; the question's details in a drawer from the left.",
  render(app) {
    app.innerHTML = `<div class="eb">
      <header class="eb-head">${iconbtn("close", "Close the editor", 'data-pr="leave"')}<div class="eb-title"><b>${esc(edTitle(ED.orig))}</b>${statusEl()}</div>
        <span class="grow"></span>${origBtn("ghost")}${btn("Save", "check", { kind: "primary", attrs: 'data-ed="save"' })}</header>
      <main class="eb-main"><div id="ed-canvas" class="ed-canvas"></div></main>
      <div class="eb-foot ed-float" role="toolbar" aria-label="Tools">${btn("Add", "plus", { attrs: 'data-ui="addmenu"' })}${sep()}${undoBtns()}${sep()}${zoomCtl()}${viewTabs() ? sep() + viewTabs() : ""}${sep()}
        <button class="btn ghost" data-ui="drawer" data-v="details" aria-pressed="false">${icon("info")}<span class="lbl">Details</span></button></div>
      ${drawer("details", "This question", `<div data-ed-panel="question"></div>`, "left")}
      <div class="ed-scrim" data-ui="drawer" data-v=""></div><div class="toasts" id="toasts"></div><div id="layer"></div></div>`;
  },
  overlay(sf, b, box) {                                     // the picked thing's tools, floating just above it
    if (edPress?.drag) return;
    const o = b.o, kind = edKind(o), changed = edChanged(ED.sel);
    const bar = html(`<div class="ed-float eb-ctx" role="toolbar" aria-label="${esc(kind)}">
      ${ED.inside ? btn("Out", "left", { sm: true, kind: "ghost", attrs: 'data-ed="up" title="Back out of the group (Esc)"' }) : ""}<span class="eb-kind">${esc(kind)}</span>
      ${btn("Properties", "sliders", { sm: true, kind: "ghost", attrs: 'data-ui="props"' })}
      ${o.t === "group" ? btn("Go inside", "inside", { sm: true, kind: "ghost", attrs: 'data-ed="enter"' }) : ""}
      ${o.t === "text" ? btn(kind === "Formula" ? "Edit" : "Edit text", kind === "Formula" ? "maths" : "text", { sm: true, kind: "ghost", attrs: 'data-ed="open"' }) : ""}
      ${changed ? iconbtn("reset", "Reset to the original", 'data-ed="reset"') : ""}${o.t !== "slot" ? iconbtn("trash", "Delete", 'data-ed="delete"', "danger") : ""}</div>`).firstChild;
    sf.over.appendChild(bar);
    const top = b.y - 3 - bar.offsetHeight - 8;
    bar.style.top = `${top < -ED_PAD * sf.s ? b.y + b.h + 10 : top}px`;
    bar.style.left = `${Math.max(4, Math.min(sf.el.offsetWidth - bar.offsetWidth - 4, b.x + b.w + 3 - bar.offsetWidth))}px`;
  },
  dragging() { $(".eb-ctx")?.remove(); edPopClose(); },
  selected() { edPopClose(); },
  panels() { const p = $(".eb-props"); if (p) p.innerHTML = edSelObj() ? edPropsHtml() : ""; if (!edSelObj() && p) edPopClose(); },
};

// ---------- C: a window over the page it was opened from ----------
const FRAME_C = {
  id: "C", name: "A window over the page",
  note: "Editing as a mode over the page it was opened from, as the cover editor: one window filling the screen, its head with the question, Show original, undo, Cancel and Save (which close it, back to where you were); a column at the left with what is picked, the question's details and what can be added; the question beside it, the zoom at its foot.",
  render(app) {
    outsidePage(app, { behind: true });
    app.insertAdjacentHTML("beforeend", `<div class="ec-layer"><div class="dialog ec-win" role="dialog" aria-modal="true" aria-label="Edit the question">
      <header class="ec-head"><div class="ec-title"><h2 class="dialog-title">${ED.copied ? "Your copy of " : "Edit a copy of "}${esc(edTitle(ED.orig))}</h2>
          <p class="hint">Click (or tap) anything on the question to change it · ${statusEl()}</p></div>
        <div class="ec-acts">${origBtn()}${undoBtns()}${btn("Cancel", "", { attrs: 'data-pr="leave"' })}${btn("Save", "check", { kind: "primary", attrs: 'data-pr="saveclose"' })}</div></header>
      <div class="ec-narrowtabs">${[["item", "Picked", "select"], ["question", "Question", "info"], ["add", "Add", "plus"]].map(([v, l, ic]) =>
        `<button class="btn ghost sm" data-ui="ctab" data-v="${v}">${icon(ic)}<span class="lbl">${l}</span></button>`).join("")}<span class="grow"></span>${viewTabs()}</div>
      <div class="ec-body"><aside class="ec-side" data-drawer="side"><div class="ed-dhead ec-dhead"><b>Edit</b>${iconbtn("close", "Close", 'data-ui="drawer" data-v=""')}</div>
          ${sideTabs([["item", "Picked"], ["question", "Question"], ["add", "Add"]])}<div class="ec-sidebody" data-ed-panel="${UI.sideTab}" data-side></div></aside>
        <div class="ec-main"><div class="ec-wide">${viewTabs()}</div><div class="ec-scroll ed-scroll"><div id="ed-canvas" class="ed-canvas"></div></div>
          <div class="ec-foot ed-float">${zoomCtl()}</div></div></div>
      <div class="ed-scrim" data-ui="drawer" data-v=""></div></div></div>`);
    if (!["item", "question", "add"].includes(UI.sideTab)) UI.sideTab = "question";
  },
  selected() { if (UI.sideTab !== "add" || ED.sel) setSideTab(ED.sel ? "item" : "question"); },
};

const FRAMES = { A: FRAME_A, B: FRAME_B, C: FRAME_C };

// ---------- the frames' own controls ----------
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-ui]");
  if (!t) return;
  ev.preventDefault();
  const d = t.dataset;
  switch (d.ui) {
    case "sidetab": return setSideTab(d.v);
    case "drawer": return openDrawer(d.v);
    case "ctab": setSideTab(d.v); return openDrawer("side");
    case "addmenu": { const pop = edPop(t, `<div class="pop-pad">${edAddHtml()}</div>`, "ed-addpop"); return pop; }
    case "props": return edPop(t, `<div class="eb-props">${edPropsHtml()}</div>`, "ed-propspop");
  }
});
