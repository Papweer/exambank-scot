// The prototype's own bar (not part of any design): where the editor was opened from, which question, light or dark;
// and starting it all. The choices are kept in this browser.
"use strict";

const ROUND = { n: 4, title: "Round 4: tables and options", about: () => `<p>Tables and multiple-choice options, as round 4 decided, on the page and with the typing rounds 1 to 3 chose.</p>
  <p><b>A table picked</b> shows its lines: the drawn ones and, dashed and faint, the places it could draw one. A tap or click on a line draws it or takes it away; a drag on a line resizes the column or row beside it (its size shown as it moves).</p>
  <p><b>Bars</b> run over its columns and beside its rows: a bar picks its column or row and then holds its menu (insert, the same sizes, delete); the grip at the corner moves the table.</p>
  <p><b>Cells</b>: clicked again, the table picks the cell under the pointer; a drag across cells (or Shift and a click) picks several, a click on the picked cell types in it, Tab goes to the next cell (while typing too), Delete empties the picked cells, Esc goes back to the cell and then the table. The panel has the lines for the picked cells (all, outside, inside, none), merge and split, and the sizes in points; the right-click (or long-press) menu has insert, delete, merge and split. Add › Table makes three columns and three rows with every line drawn.</p>
  <p><b>Options</b>: the right answer is chosen in the marking under the question or in the picked option's panel. An option picked can swap what it holds with another option: the letters stay as printed and the right answer goes with its contents.</p>` };
const PR = Object.assign({ from: "browse", qid: null, inEditor: true, bar: true, theme: "system" }, store.get("ed-proto4", {}));
const savePr = () => store.set("ed-proto4", PR);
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
