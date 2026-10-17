// The prototype's own bar (not part of any design): the round's concepts, where the editor was opened from, the touch
// tools, which question, light or dark; and starting it all. The choices are kept in this browser.
"use strict";

const MODELS = {
  levels: ["Levels", "A click picks a whole thing at the top: a figure, an option, a text. Double click (or double tap) goes in, to a label in a figure or the text of an option; Esc (or the path in the panel) comes back out. Ctrl or Cmd with a click goes straight to the deepest thing; Alt with a click on the picked thing picks the next one under it. (Figma, Keynote, Illustrator.)"],
  direct: ["Direct", "A click picks the deepest thing under it: a label in a figure, a formula, an option's text. A figure's drawing picks the whole figure, an option's letter the whole option. A click again on the picked thing picks the next one under it (a label, then its figure); Esc goes up to the group. (Excalidraw's Alt-click, Inkscape.)"],
  again: ["Click again", "A click picks a whole thing at the top; a second click on it (not a double click) picks the part of it under the pointer, and from then on its other parts with one click, until you click outside it. Double click goes in too. (Google Slides, PowerPoint, Canva.)"],
};
const ROUND = { n: 2, title: "Round 2: picking and moving", about: () => `<p>Picking, moving, snapping, handles and touch, on the page round 1 chose (layout A, each part's marking under it). The three ways of picking are the round's concepts:</p>
  ${Object.values(MODELS).map(([n, d]) => `<p><b>${n}</b>: ${d}</p>`).join("")}
  <p><b>The same in all three.</b> Shift-click adds to what is picked (one level at a time); a drag on the paper (with a mouse) draws a rectangle round things; on a touch screen a long press on the paper starts the rectangle, and a long press on a thing opens the menu. A right click opens the menu: what is under the pointer (to pick any of it), cut, copy, paste, duplicate, group, ungroup, delete.
  Dragging snaps to the other things' edges and centres, to text baselines, to the piece's column (the number edge, the text edge, the right edge) and to where the paper printed the thing ("As printed"); hold Alt (or Free on touch) to move freely, Shift (or Straight) for a straight line; Snap in the toolbar turns it off. The arrow keys move by 0.5 pt (Shift: 5 pt), as do the arrows in the panel.
  Handles: a text's sides change its width (its lines are re-broken in round 3), the round one turns it (in 15° steps, held at 90°); a picture's corners keep its proportions (Shift: stretched); a group's corners scale everything in it, its text too. Tab picks the next thing; Ctrl+A everything at the level; Ctrl+G groups, Ctrl+Shift+G ungroups.</p>
  <p><b>On a tablet</b>: a tap picks, then drag what is picked (a drag anywhere else scrolls the page); a pinch zooms the question; two fingers tapped undo, three redo. The bar at the foot gives the keys a finger lacks: Shift, Free (Alt), Straight. "Touch tools" in this bar shows it on a desktop too.</p>` };
const PR = Object.assign({ model: "levels", from: "browse", qid: null, inEditor: true, bar: true, theme: "system", touch: "auto" },
                         store.get("ed-proto2", {}));
const savePr = () => store.set("ed-proto2", PR);
function navbar() {}                                       // (themes.js redraws the site's bar when the device's theme changes)
function closePop() { edPopClose(); }

function protoBar() {
  const bar = $("#proto");
  if (!PR.bar) { bar.innerHTML = `<button class="proto-show" data-pr="bar" title="Show the prototype's bar">${icon("down")}Prototype</button>`; bar.className = "proto hidden"; document.documentElement.style.setProperty("--proto-h", "0px"); return; }
  bar.className = "proto";
  document.documentElement.style.setProperty("--proto-h", "44px");
  const seg = (key, items) => `<span class="proto-seg">${items.map(([v, l, t]) => `<button data-pr="${key}" data-v="${v}" aria-pressed="${PR[key] === v}" title="${esc(t || l)}">${l}</button>`).join("")}</span>`;
  bar.innerHTML = `<span class="proto-title">Editor · ${ROUND.title}</span>
    <span class="proto-lbl">Picking</span>${seg("model", Object.entries(MODELS).map(([k, [n, d]]) => [k, n, d]))}
    <span class="proto-lbl">From</span>${seg("from", [["browse", "Browse"], ["build", "Builder"], ["mine", "My questions"]])}
    <span class="proto-lbl">Touch tools</span>${seg("touch", [["auto", "Auto"], ["on", "On"]])}
    <label class="proto-q"><select data-pr="q" aria-label="Question">${ED.data.order.map(({ id, covers }) => `<option value="${id}" ${id === ED.id ? "selected" : ""}>${esc(edTitle(ED.data.questions[id]))} · ${esc(covers)}</option>`).join("")}</select></label>
    <span class="proto-gap"></span><span class="proto-w" id="proto-w"></span>
    ${seg("theme", [["system", "Device"], ["light", "Light"], ["dark", "Dark"]])}
    <button data-pr="about" title="What this round shows">${icon("help")}About</button><button data-pr="bar" title="Hide this bar">${icon("up")}</button>`;
  $("#proto-w").textContent = `${innerWidth} px`;
}
function render() {
  edPopClose();
  UI.drawer = false;
  const app = $("#app");
  ED.frame = EDITOR;
  ED.model = PR.model;
  document.body.dataset.model = PR.model;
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
    case "model": PR.model = d.v; ED.inside = null; savePr(); protoBar(); return render();
    case "touch": PR.touch = d.v; savePr(); protoBar(); return render();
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
  await edLoad();
  openQuestion(ED.data.questions[PR.qid] ? PR.qid : ED.data.order[0].id);
  protoBar();
  render();
}
document.addEventListener("DOMContentLoaded", () => start().catch(err => { $("#app").innerHTML = `<p style="padding:2rem">Could not start: ${esc(err.message)}</p>`; console.error(err); }));
