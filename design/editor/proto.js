// The prototype's own bar (not part of any design): where the editor was opened from, which question, light or dark;
// and starting it all. The choices are kept in this browser.
"use strict";

const ROUND = { n: 3, title: "Round 3: text and formulas", about: () => `<p>Typing in a text and changing formulas, on the page rounds 1 and 2 chose, as round 3 decided. A picked text clicked again (or double clicked) is typed in where it was clicked; Done or Esc ends it, as does a click anywhere else.</p>
  <p><b>Typing</b> is the browser's own: while a text is typed in it becomes an editable copy of its own lines, so the browser's caret, selection handles, magnifier, spelling, autocorrect and dictation work; every change is still the editor's, which re-breaks the lines and draws them again.</p>
  <p><b>The text's tools</b> take the toolbar's row while it is typed in: bold, italic, underline, raised (Ctrl+.) and lowered (Ctrl+,), a formula (Ctrl+M), symbols as the papers print them, alignment, typing aids, undo. Words highlighted bring a compact bar of bold, italic, underline, raised and lowered by them (above them with a mouse, below them on a touch screen, where the system's own menu is above).</p>
  <p><b>Typing aids</b>: "." between digits is the paper's decimal point ("·" up to 2020, "." from 2022), ^ starts a raised run and _ a lowered one (to a space), "-" in a raised run is the papers' minus, and "3 x10^" becomes "3 × 10" with a raised power; Ctrl+Z after an aid puts back what was typed.</p>
  <p><b>Formulas</b>: a click on a formula (or Add › Formula, or Formula in the text's tools) opens it in a visual editor (MathLive): typed as it looks ("/" a fraction, "^" a power, "_" below), the keys underneath for shapes, signs and Greek letters, MathLive's own keyboard on a touch screen; under it what it prints as (MathJax, as the bank's formulas); the LaTeX folded away at the foot. A formula opened and closed is untouched; a change changes only what was changed.</p>
  <p>Lines are re-broken from the one typed on, at the text's width (its right edge shows dashed), and stop where they meet the printed breaks again: the lines before it never change. Enter starts a paragraph, Shift+Enter a new line. If the text now runs into a figure or another text, it is outlined and the toolbar says so; nothing else moves. Add › Text makes a text and types in it at once. A run of typing is one undo step.</p>` };
const PR = Object.assign({ from: "browse", qid: null, inEditor: true, bar: true, theme: "system" }, store.get("ed-proto3", {}));
const savePr = () => store.set("ed-proto3", PR);
function navbar() {}                                       // (themes.js redraws the site's bar when the device's theme changes)
function closePop() { edPopClose(); }

function protoBar() {
  const bar = $("#proto");
  if (!PR.bar) { bar.innerHTML = `<button class="proto-show" data-pr="bar" title="Show the prototype's bar">${icon("down")}Prototype</button>`; bar.className = "proto hidden"; document.documentElement.style.setProperty("--proto-h", "0px"); return; }
  bar.className = "proto";
  document.documentElement.style.setProperty("--proto-h", "44px");
  const seg = (key, items) => `<span class="proto-seg">${items.map(([v, l, t]) => `<button data-pr="${key}" data-v="${v}" aria-pressed="${PR[key] === v}" title="${esc(t || l)}">${l}</button>`).join("")}</span>`;
  bar.innerHTML = `<span class="proto-title">Editor · ${ROUND.title}</span>
    <span class="proto-lbl">From</span>${seg("from", [["browse", "Browse"], ["build", "Builder"], ["mine", "My questions"]])}
    <label class="proto-q"><select data-pr="q" aria-label="Question">${ED.data.order.map(({ id, covers }) => `<option value="${id}" ${id === ED.id ? "selected" : ""}>${esc(edTitle(ED.data.questions[id]))} · ${esc(covers)}</option>`).join("")}</select></label>
    <span class="proto-gap"></span><span class="proto-w" id="proto-w"></span>
    ${seg("theme", [["system", "Device"], ["light", "Light"], ["dark", "Dark"]])}
    <button data-pr="about" title="What this round shows">${icon("help")}About</button><button data-pr="bar" title="Hide this bar">${icon("up")}</button>`;
  $("#proto-w").textContent = `${innerWidth} px`;
}
function render() {
  if (ET) { ET.ce?.remove(); ET = null; }                   // (the page drawn again: typing ends)
  edPopClose();
  UI.drawer = false;
  const app = $("#app");
  ED.frame = EDITOR;
  if (PR.inEditor && innerWidth < 600) {
    app.innerHTML = `${siteBar()}<main class="main"><div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>Editing needs a bigger screen</h2>
      <p>Questions are edited on a tablet, a laptop or a desktop. On a phone they can be viewed and practised.</p>${btn("Back", "left", { attrs: 'data-pr="leave"' })}</div></main><div class="toasts" id="toasts"></div><div id="layer"></div>`;
    return;
  }
  if (!PR.inEditor) { ED.frame = null; outsidePage(app); return; }
  UI.sideTab = ED.sels.length ? "item" : "question";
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
  edOpen(id, { mine: PR.from === "mine" });
  PR.qid = id; savePr();
}
function leave() {
  if (ET) txEnd({ quiet: true });
  edLeave(() => {
    if (edDirty()) edRestore(ED.saved);                     // (the changes not saved, discarded)
    ED.sels = []; ED.inside = null; ED.hover = null; ED.showOrig = false;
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
    case "from":
      PR.from = d.v; savePr(); protoBar();
      if (d.v === "mine" && !ED.copied) { ED.copied = true; ED.savedAt = Date.now() - 86400000; }   // (My questions holds your copies)
      return render();
    case "theme": setTheme(d.v); return protoBar();
    case "bar": PR.bar = !PR.bar; savePr(); protoBar(); return render();
    case "about": return dialog(`The editor · ${ROUND.title}`, ROUND.about());
    case "edit": PR.inEditor = true; savePr(); return render();
    case "leave": return leave();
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
  ED.snap = store.get("ed-snap", true);
  TX.aids = store.get("ed-aids", true);
  await edLoad();
  openQuestion(ED.data.questions[PR.qid] ? PR.qid : ED.data.order[0].id);
  protoBar();
  render();
}
document.addEventListener("DOMContentLoaded", () => start().catch(err => { $("#app").innerHTML = `<p style="padding:2rem">Could not start: ${esc(err.message)}</p>`; console.error(err); }));
