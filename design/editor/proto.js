// The prototype's own bar (not part of any design): round 6's concepts for where an added thing goes, and a few
// questions to open in the editor. The choice is kept in this browser.
const PROTO_ROUND = { title: "Round 6: where an added thing goes", about: `<p>Add a text, a formula, a picture or a table from the editor's toolbar, three ways of saying where it goes (the switch above):</p>
  <p><b>Click where it goes</b>: Add › Text (or Formula, Picture, Table) and then a click or tap on the page, in any part or marking row, puts it there. While you choose, the strip under the toolbar says so (Esc or Cancel lets go), and with a mouse an outline shows where it would go, snapping to the part's text edge. A text there is as wide as the rest of the column.</p>
  <p><b>Into a part</b>: the toolbar says which part it goes into, "Add into (a)(i)": the part you last picked something in, or another chosen there (every part and marking row is listed). It goes at the end of that part, at its text edge, and the page scrolls to it.</p>
  <p><b>Drag it in</b>: the toolbar names the part a click adds to ("Add to (a)(i)", at its end, as Into a part does), and a button dragged onto the page (a mouse or a finger) puts it where it is let go, with the outline showing where.</p>
  <p>In each, a new text is typed in at once and a new formula opens its editor first. Everything else is the editor as it is on the site.</p>` };
const PROTO = Object.assign({ mode: "point", bar: true }, store.get("ed-proto6", {}));
const PROTO_QS = [["modern_2026_p2_q6", "2026 P2 Q6: parts, figures, a table"], ["modern_2026_p1_q1", "2026 P1 Q1: multiple choice"], ["revised_higher_2012_p1_q33", "Revised 2012 P1 Q33: a table"]];
function protoBar() {
  let bar = $("#proto");
  if (!bar) { bar = document.createElement("header"); bar.id = "proto"; document.body.prepend(bar); }
  document.documentElement.style.setProperty("--proto-h", PROTO.bar ? "44px" : "0px");
  if (!PROTO.bar) { bar.className = "proto hidden"; bar.innerHTML = `<button class="proto-show" data-proto="bar" title="Show the prototype's bar">${icon("down")}Prototype</button>`; return; }
  bar.className = "proto";
  const seg = (key, items) => `<span class="proto-seg">${items.map(([v, l]) => `<button data-proto="${key}" data-v="${v}" aria-pressed="${PROTO[key] === v}">${l}</button>`).join("")}</span>`;
  bar.innerHTML = `<span class="proto-title">Editor · ${PROTO_ROUND.title}</span>
    <span class="proto-lbl">Adding</span>${seg("mode", [["point", "Click where it goes"], ["into", "Into a part"], ["drag", "Drag it in"]])}
    <span class="proto-lbl">Open</span><span class="proto-seg">${PROTO_QS.map(([id, l]) => `<button data-proto="open" data-v="${id}" title="${esc(l)}">${esc(l.split(":")[0])}</button>`).join("")}</span>
    <span class="proto-gap"></span><button data-proto="about" title="What this round shows">${icon("help")}About</button><button data-proto="bar" title="Hide this bar">${icon("up")}</button>`;
}
function protoApply() {                                     // (the concept chosen, the editor's page drawn again if it is open)
  ED.addMode = PROTO.mode;
  edArm(null);
  if (state.page === "edit" && ED.q) render();
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-proto]");
  if (!t) return;
  ev.preventDefault();
  const d = t.dataset;
  if (d.proto === "mode") { PROTO.mode = d.v; store.set("ed-proto6", PROTO); protoBar(); return protoApply(); }
  if (d.proto === "bar") { PROTO.bar = !PROTO.bar; store.set("ed-proto6", PROTO); return protoBar(); }
  if (d.proto === "about") return dialog(`The editor · ${PROTO_ROUND.title}`, PROTO_ROUND.about);
  if (d.proto === "open") return editQuestion(d.v);
});
document.addEventListener("DOMContentLoaded", () => { ED.addMode = PROTO.mode; protoBar(); });
