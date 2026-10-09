// The pop-up used for question previews, the part picker, family strips, variant swapping and dialogs.
import { S, basketItem, addToBasket } from "./state.js";
import { $, $$, esc, sum } from "./util.js";
import { hashFor } from "./filters.js";
import { questionHtml, variantsHtml, basketButton, partsButton, pickerHtml, leafParts } from "./render.js";
import { hydrateSvgs } from "./svg.js";
import { fitMath } from "./content.js";
import { core } from "./core.js";

export function openModal(html) {
  const m = $("#modal");
  m.innerHTML = `<div class="box"><button class="close ghost" data-act="modal-close">✕ close</button>${html}</div>`;
  m.hidden = false;
  m.scrollTop = 0;
  document.body.style.overflow = "hidden";
  hydrateSvgs(m);
  fitMath(m);
}
export function closeModal() {
  const m = $("#modal");
  m.hidden = true;
  m.innerHTML = "";
  document.body.style.overflow = "";
}
export const modalOpen = () => !$("#modal").hidden;

export function openQuestion(id) {
  const q = S.byId[id];
  if (!q) return;
  openModal(`<div class="toolbar"><button data-act="toggle-ms-top">Show marking scheme</button>${basketButton(q)}${partsButton(q)}<a class="btn" href="${hashFor("/practice", S.filter, { i: 0, only: id })}">Practice this</a><a class="btn" href="#/q/${id}">Open page</a></div>
    ${questionHtml(q, { compact: true })}
    ${q.family ? `<h4 class="section-h">Variants of this question</h4>${variantsHtml(q, id)}` : ""}
    ${q.spec_notes ? `<p class="muted">Spec note: ${esc(q.spec_notes)}</p>` : ""}`);
}
export function openFamily(fid) {
  const fam = S.famById[fid];
  openModal(`<h3>${esc(fam.label)}</h3><p class="muted">${fam.members.length} near-identical questions. In generated papers only one of them is used.</p>${variantsHtml(S.byId[fam.members[0]], null)}`);
}
/** choose another member of the family for basket item `index` */
export function openSwap(index) {
  const q = S.byId[S.basket.items[index].id];
  if (!q.family) return;
  openModal(`<h3>Choose the variant to use</h3>${variantsHtml(q, q.id, "data-swap")}`);
  $("#modal").dataset.swapIndex = index;
}

// ---- part picker: tick the parts of a written question to put in the paper
function openPicker(id) {
  const q = S.byId[id];
  const selected = basketItem(id)?.parts || leafParts(q).map(p => p.label);
  openModal(`<div class="toolbar"><b>Choose the parts to put in the paper</b><span class="grow"></span><button data-act="pick-cancel" data-id="${id}">← Back to the question</button></div>
    <p class="muted small">Untick the parts to leave out. When a kept part needs the answer to a part you left out, the paper states that result before it. Parts are relabelled (a), (b)… unless you turn that off in the builder.</p>
    ${pickerHtml(q, selected)}
    <div class="toolbar pickbar"><span class="pickcount"></span><span class="grow"></span><button class="primary" data-act="pick-add" data-id="${id}"></button></div>`);
  updatePicker();
}
const pickedLabels = () => $$("#modal [data-pick]:checked").map(c => c.dataset.pick);
function updatePicker() {
  const q = S.byId[$("#modal .picker").dataset.id];
  const sel = pickedLabels(), total = leafParts(q).length;
  const marks = sum(q.parts.filter(p => sel.includes(p.label)), p => p.marks || 0);
  $$("#modal .pick").forEach(el => el.classList.toggle("on", sel.includes(el.dataset.part)));
  $("#modal .pickcount").textContent = `${sel.length} of ${total} parts · ${marks} marks`;
  const btn = $("#modal [data-act=pick-add]");
  btn.disabled = !sel.length;
  btn.textContent = !sel.length ? "Tick at least one part" : sel.length === total ? "Add the whole question" : `Add ${sel.length} part${sel.length > 1 ? "s" : ""} to paper`;
}

export function onChange(t) {
  if (!t.dataset.pick) return false;
  updatePicker();
  return true;
}

export const actions = {
  "modal-close": closeModal,
  "pick-parts": t => openPicker(t.dataset.id),
  "pick-cancel": t => openQuestion(t.dataset.id),
  "pick-add": t => {
    const q = S.byId[t.dataset.id], sel = pickedLabels();
    if (!sel.length) return;
    addToBasket(q.id, sel.length === leafParts(q).length ? null : sel);
    closeModal();
    core.render();
  },
};
