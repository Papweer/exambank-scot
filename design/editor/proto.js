// The prototype's own bar (not part of any design): the round's choices, where the editor was opened from, which
// question, light or dark; and starting it all. The choices are kept in this browser.
"use strict";

const ROUND = { n: 5, title: "Round 5: details and My questions", about: () => `<p>The question's details, saving and your own questions, on the editor rounds 1 to 4 chose. The switches above change where the details are and how changes are kept; "Bank changed" pretends the bank's question changed after you copied it.</p>
  <p><b>Details: in the panel</b> puts them in the Question tab: the question's summary, whether it is on the course and (multiple choice) its answer, then a card for each part, the one you last worked on open: its marks, topic, the skills it also tests, kind, routine or non-routine, challenging, the relationships it uses, the parts it depends on and what a paper prints for them when they are left out; and moving it, adding a part after it, removing it. <b>On the page</b> puts each part's details in its bar over it, as chips (marks, topic, kind, routine, relationships, what it uses, and "more"), with "Add a part" under the last; the panel keeps what is the whole question's.</p>
  <p>Labels are always as printed: a part moved, added or removed, the others are lettered again, their marking and what depends on them with them. What is still missing (marks, a part's marking, an answer) is listed in the Question tab, said on saving, and badged on the question's card.</p>
  <p><b>Saving: Save button</b> is the plan's: nothing is kept until Save (your copy made then); what is not saved stays as a draft, so a reload puts it back; Cancel discards it, after asking. Each save keeps a version. <b>As you go</b> keeps every change at once (your copy is made by the first one); Done leaves; how it was each time you came back to change it is kept as a version; a copy left as the bank has it is not kept.</p>
  <p><b>Versions</b> (both) lists the last 10, to show or go back to, and the bank's question. <b>My questions</b> (From: My questions, or leave the editor) lists yours as My library does, with New question and a backup to download (kept in this browser only; Safari clears it after 7 days without a visit).</p>` };
const PR = Object.assign({ from: "browse", qid: null, lid: null, inEditor: true, bar: true, theme: "system", details: "panel", saving: "button", changed: false }, store.get("ed-proto5", {}));
const savePr = () => store.set("ed-proto5", PR);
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
    <span class="proto-lbl">Details</span>${seg("details", [["panel", "In the panel"], ["page", "On the page", "In each part's bar"]])}
    <span class="proto-lbl">Saving</span>${seg("saving", [["button", "Save button"], ["auto", "As you go"]])}
    <button data-pr="changed" aria-pressed="${PR.changed}" title="Pretend the bank's question changed after you copied it">Bank changed</button>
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
  DT.mode = PR.details; BANK.mode = PR.saving; BANK.changed = PR.changed; BANK.ctx = PR.from;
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

function openQuestion(id) { PR.qid = id; PR.lid = null; savePr(); bkOpenBank(id); }   // (a bank question: a copy made when it is saved)
function openLocal(lid) { const rec = bkAll()[lid]; PR.lid = lid; if (rec.from) PR.qid = rec.from; savePr(); bkOpenLocal(lid); }
BANK.open = lid => { if (ET) txEnd({ quiet: true }); openLocal(lid); PR.inEditor = true; savePr(); protoBar(); render(); };
function leave() {
  if (ET) txEnd({ quiet: true });
  edLeave(() => {
    if (BANK.mode === "button" && edDirty()) edRestore(ED.saved);   // (the changes not saved, discarded)
    ED.sels = []; ED.inside = null; ED.hover = null; ED.showOrig = false; ED.view = null;
    PR.lid = ED.lid; PR.inEditor = false; savePr(); render();
  });
}
function setTheme(mode) { PR.theme = mode; savePr(); thChoose({ mode }); applyTheme(); }

document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-pr]");
  if (!t || t.tagName === "SELECT") return;
  ev.preventDefault();
  const d = t.dataset;
  switch (d.pr) {
    case "from": PR.from = d.v; savePr(); protoBar(); return render();
    case "details": PR.details = d.v; savePr(); protoBar(); return render();
    case "saving": bkFlush(); PR.saving = d.v; savePr(); protoBar(); return render();   // (what was waiting to be kept, kept the old way first)
    case "changed": PR.changed = !PR.changed; savePr(); protoBar(); return render();
    case "theme": setTheme(d.v); return protoBar();
    case "bar": PR.bar = !PR.bar; savePr(); protoBar(); return render();
    case "about": return dialog(`The editor · ${ROUND.title}`, ROUND.about());
    case "edit": if (d.v) openLocal(d.v); else openQuestion(PR.qid); PR.inEditor = true; savePr(); return render();
    case "leave": return leave();
  }
});
document.addEventListener("change", ev => {
  if (ev.target.dataset.pr !== "q") return;
  const go = () => { if (PR.from === "mine") PR.from = "browse"; openQuestion(ev.target.value); PR.inEditor = true; savePr(); protoBar(); render(); };
  if (PR.inEditor) edLeave(go); else go();
});

async function start() {
  setMetrics(PROTO.metrics);
  await Promise.all(["normal", "bold"].flatMap(w => ["normal", "italic"].map(s => document.fonts.load(`${s} ${w} 11px "sqa-font"`))));
  thChoose({ mode: PR.theme }); applyTheme();
  ED.snap = store.get("ed-snap", true);
  TX.aids = store.get("ed-aids", true);
  await edLoad();
  if (!ED.data.questions[PR.qid]) PR.qid = ED.data.order[0].id;
  if (PR.lid && bkAll()[PR.lid]) openLocal(PR.lid); else openQuestion(PR.qid);
  protoBar();
  render();
}
document.addEventListener("DOMContentLoaded", () => start().catch(err => { $("#app").innerHTML = `<p style="padding:2rem">Could not start: ${esc(err.message)}</p>`; console.error(err); }));
