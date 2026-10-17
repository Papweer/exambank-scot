// The prototype's own bar (not part of any design): which concept, where the marking goes, which page the editor was
// opened from, which question, light or dark; and starting it all. The choices are kept in this browser.
"use strict";

const ROUND = { n: 1, title: "Round 1: the page", about: `<p>Where the question, the tools, the properties and the marking go. Pick and drag things on the question (no snapping yet: round 2), pick nothing to see the question's details, add a text or a picture, undo, save, leave. Typing in a text or a formula is round 3; tables and options round 4; the details themselves round 5.</p>
  <p><b>A, a page with a panel</b>: ${FRAME_A.note}</p><p><b>B, floating tools</b>: ${FRAME_B.note}</p><p><b>C, a window over the page</b>: ${FRAME_C.note}</p>
  <p><b>The marking</b> goes in a tab (Question / Marking), under each part (each part's row right below it), or beside each part (on wide screens; under it on narrower ones). Any concept with any of the three.</p>
  <p>On a touch screen: tap to pick, then drag what is picked (a drag anywhere else scrolls); double tap to go into a figure or an option. With a mouse: click and drag at once; double click to go in; Esc to come out; the arrow keys move by 0.5 pt (Shift: 5 pt); Delete; Ctrl+Z, Ctrl+Shift+Z, Ctrl+S.</p>` };
const PR = Object.assign({ concept: "A", scheme: "tab", from: "browse", qid: null, inEditor: true, bar: true, theme: "system" },
                         store.get("ed-proto", {}));
const savePr = () => store.set("ed-proto", PR);
function navbar() {}                                       // (themes.js redraws the site's bar when the device's theme changes)
function closePop() { edPopClose(); }

function protoBar() {
  const bar = $("#proto");
  if (!PR.bar) { bar.innerHTML = `<button class="proto-show" data-pr="bar" title="Show the prototype's bar">${icon("down")}Prototype</button>`; bar.className = "proto hidden"; document.documentElement.style.setProperty("--proto-h", "0px"); return; }
  bar.className = "proto";
  document.documentElement.style.setProperty("--proto-h", "44px");
  const seg = (key, items) => `<span class="proto-seg">${items.map(([v, l, t]) => `<button data-pr="${key}" data-v="${v}" aria-pressed="${PR[key] === v}" title="${esc(t || l)}">${l}</button>`).join("")}</span>`;
  bar.innerHTML = `<span class="proto-title">Editor · ${ROUND.title}</span>
    ${seg("concept", [["A", "A · Page and panel", FRAME_A.note], ["B", "B · Floating tools", FRAME_B.note], ["C", "C · Window", FRAME_C.note]])}
    <span class="proto-lbl">Marking</span>${seg("scheme", [["tab", "Tab"], ["under", "Under each part"], ["beside", "Beside"]])}
    <span class="proto-lbl">From</span>${seg("from", [["browse", "Browse"], ["build", "Builder"]])}
    <label class="proto-q"><select data-pr="q" aria-label="Question">${ED.data.order.map(({ id, covers }) => `<option value="${id}" ${id === ED.id ? "selected" : ""}>${esc(edTitle(ED.data.questions[id]))} · ${esc(covers)}</option>`).join("")}</select></label>
    <span class="proto-gap"></span><span class="proto-w" id="proto-w"></span>
    ${seg("theme", [["system", "Device"], ["light", "Light"], ["dark", "Dark"]])}
    <button data-pr="about" title="What this round shows">${icon("help")}About</button><button data-pr="bar" title="Hide this bar">${icon("up")}</button>`;
  $("#proto-w").textContent = `${innerWidth} px`;
}
function render() {
  edPopClose();
  UI.drawer = null;
  const app = $("#app");
  ED.frame = FRAMES[PR.concept] || FRAME_A;
  ED.scheme = PR.scheme;
  document.body.dataset.concept = PR.inEditor ? PR.concept : "out";
  if (PR.inEditor && innerWidth < 600) {
    app.innerHTML = `${siteBar()}<main class="main"><div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>Editing needs a bigger screen</h2>
      <p>Questions are edited on a tablet, a laptop or a desktop. On a phone they can be viewed and practised.</p>${btn("Back", "left", { attrs: 'data-pr="leave"' })}</div></main><div class="toasts" id="toasts"></div><div id="layer"></div>`;
    return;
  }
  if (!PR.inEditor) { ED.frame = null; outsidePage(app); return; }
  if (!ED.sel) UI.sideTab = UI.sideTab === "add" ? "add" : "question";
  ED.frame.render(app);
  edRefresh();
  canvasObs.disconnect();
  canvasObs.width = $("#ed-canvas")?.clientWidth;
  if ($("#ed-canvas")) canvasObs.observe($("#ed-canvas"));
}
const canvasObs = new ResizeObserver(([en]) => {           // (fitted again when the space for the question changes)
  if (Math.abs(en.contentRect.width - canvasObs.width) < 2) return;
  canvasObs.width = en.contentRect.width;
  if (ED.q && PR.inEditor && $("#ed-canvas")) { edCanvas($("#ed-canvas")); edRefreshChrome(); }
});
addEventListener("resize", () => { const w = $("#proto-w"); if (w) w.textContent = `${innerWidth} px`; if (!PR.inEditor) outsidePage($("#app")); });

function openQuestion(id) {
  edOpen(id);
  PR.qid = id; savePr();
}
function leave() {
  edLeave(() => {
    if (edDirty()) edRestore(ED.saved);                     // (the changes not saved, discarded)
    ED.sel = null; ED.inside = null; ED.hover = null; ED.showOrig = false;
    PR.inEditor = false; savePr(); render();
  });
}
function setTheme(mode) { PR.theme = mode; savePr(); thChoose({ mode }); applyTheme(); }

document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-pr]");
  if (!t || t.tagName === "SELECT") return;
  ev.preventDefault();
  const d = t.dataset;
  switch (d.pr) {
    case "concept": case "scheme": case "from":
      PR[d.pr] = d.v; savePr(); protoBar();
      return render();
    case "theme": setTheme(d.v); return protoBar();
    case "bar": PR.bar = !PR.bar; savePr(); protoBar(); return render();
    case "about": return dialog(`The editor · ${ROUND.title}`, ROUND.about);
    case "edit": PR.inEditor = true; savePr(); return render();
    case "leave": return leave();
    case "saveclose": edSave(); PR.inEditor = false; savePr(); ED.sel = null; ED.inside = null; return render();
  }
});
document.addEventListener("change", ev => {
  if (ev.target.dataset.pr !== "q") return;
  const go = () => { openQuestion(ev.target.value); PR.inEditor = true; savePr(); protoBar(); render(); };
  if (PR.inEditor) edLeave(go); else go();
});

async function start() {
  setMetrics(PROTO.metrics);
  await Promise.all(["normal", "bold"].flatMap(w => ["normal", "italic"].map(s => document.fonts.load(`${s} ${w} 11px "sqa-font"`))));
  thChoose({ mode: PR.theme }); applyTheme();
  await edLoad();
  openQuestion(ED.data.questions[PR.qid] ? PR.qid : ED.data.order[0].id);
  protoBar();
  render();
}
document.addEventListener("DOMContentLoaded", () => start().catch(err => { $("#app").innerHTML = `<p style="padding:2rem">Could not start: ${esc(err.message)}</p>`; console.error(err); }));
