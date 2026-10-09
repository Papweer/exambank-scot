// Browse: filter sidebar + result cards; also the single-question page.
import { S, addToBasket } from "../state.js";
import { esc, sum, storage } from "../util.js";
import { pool, hashFor, SORT_MODES } from "../filters.js";
import { filtersHtml, activeChips } from "../filters_ui.js";
import { cardHtml, questionHtml, variantsHtml, basketButton, partsButton } from "../render.js";
import { core } from "../core.js";

const PAGE = 400;

export function viewBrowse(f) {
  const list = pool(f);
  const mcq = list.filter(q => q.type === "mcq").length;
  const marks = sum(list, q => q.type === "written" ? q.marks : 1);
  return `<div class="browse">${filtersHtml(f)}<div>
    <div class="resultbar"><b>${list.length}</b> questions <span class="muted">(${mcq} MCQ, ${list.length - mcq} written, ${marks} marks)</span><span class="grow"></span>
      <label>Sort <select data-f="sort">${SORT_MODES.map(s => `<option ${f.sort === s ? "selected" : ""}>${s}</option>`).join("")}</select></label>
      <a class="btn" href="${hashFor("/practice", f, { go: 1, i: 0 })}">Practice these</a>
      <button data-act="basket-add-all">Add all to paper</button></div>
    ${activeChips(f)}
    <details class="panel autofill"><summary>Auto-fill a paper from these ${pool({ ...f, collapse: true }).length} questions</summary>
      <p class="muted small">Picks one question per variant family at random, balanced across topics if ticked, and skips questions already in the paper.</p>
      <div class="toolbar"><label>MCQ <input type="number" data-b="nmcq" value="${storage.get("hp_nmcq", 20)}" min="0" style="width:4.5em"></label>
        <label>Written marks (about) <input type="number" data-b="wmarks" value="${storage.get("hp_wmarks", 70)}" min="0" style="width:4.5em"></label>
        <label class="chk"><input type="checkbox" data-b="balance" ${storage.get("hp_balance", true) ? "checked" : ""}> Balance across topics</label>
        <button class="primary" data-act="basket-autofill">Fill and open the builder</button></div></details>
    <div class="cards">${list.slice(0, PAGE).map(cardHtml).join("")}</div>
    ${list.length > PAGE ? `<p class="muted">Showing the first ${PAGE}. Narrow the filters to see the rest.</p>` : ""}
  </div></div>`;
}

export function viewQuestion(id) {
  const q = S.byId[id];
  if (!q) return `<p>Unknown question.</p>`;
  return `<div class="narrow"><div class="toolbar"><button data-act="toggle-ms-top">Show marking scheme</button>${basketButton(q)}${partsButton(q)}<a class="btn" href="#/browse">Browse</a></div>${questionHtml(q, { compact: true })}
    ${q.family ? `<h4 class="section-h">Variants</h4>${variantsHtml(q, id)}` : ""}${q.spec_notes ? `<p class="muted">Spec note: ${esc(q.spec_notes)}</p>` : ""}</div>`;
}

export const actions = {
  "basket-add-all": () => { for (const q of pool(S.filter)) addToBasket(q.id); core.render(); },
};
