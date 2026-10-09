// Practice: a filter screen, then questions one at a time (written questions trimmed to the matching parts).
import { S, addToBasket } from "../state.js";
import { $, randomSeed } from "../util.js";
import { practicePool, selectParts, parseHash, hashFor } from "../filters.js";
import { filtersHtml, activeChips } from "../filters_ui.js";
import { questionHtml, itemHtml, variantsHtml, basketButton } from "../render.js";
import { modalOpen } from "../modal.js";
import { core } from "../core.js";

const isRunning = params => params.get("go") === "1" || params.has("only");
const nav = (f, params, extra) => hashFor("/practice", f, { go: 1, only: params.get("only") || undefined, ...extra });

function setup(f) {
  const list = practicePool(f);
  const mcq = list.filter(q => q.type === "mcq").length;
  const trimmed = list.filter(q => { const s = selectParts(q, f); return s && s.length; }).length;
  return `<div class="browse">${filtersHtml(f)}<div>
    <div class="panel"><h3>Practice</h3>
      <p>Choose filters, then start. Questions are shown one at a time with the marking scheme hidden until you ask for it.
      Written questions are cut down to the parts that match your topic, relationship and kind filters; when an omitted earlier part's result is needed it is given to you.</p>
      <p><b>${list.length}</b> questions match <span class="muted">(${mcq} multiple choice, ${list.length - mcq} written${trimmed ? `, ${trimmed} of them trimmed to matching parts` : ""})</span>.</p>
      ${activeChips(f)}
      <div class="toolbar"><a class="btn primary ${list.length ? "" : "disabled"}" href="${hashFor("/practice", f, { go: 1, i: 0 })}">Start practice</a>
      <a class="btn" href="${hashFor("/practice", f, { go: 1, i: 0, sort: "shuffle", seed: randomSeed() })}">Start shuffled</a></div>
    </div></div></div>`;
}

export function viewPractice(f, params) {
  if (!isRunning(params)) return setup(f);
  const only = params.get("only");
  const list = only ? [S.byId[only]].filter(Boolean) : practicePool(f);
  if (!list.length) return `<div class="narrow"><p>No questions match these filters. <a href="${hashFor("/practice", f)}">Change filters</a></p></div>`;
  const i = Math.min(Math.max(0, Number(params.get("i") || 0)), list.length - 1);
  const q = list[i];
  const showMs = params.get("ms") === "1";
  let selected = params.get("full") === "1" ? null : selectParts(q, f);
  if (selected && !selected.length) selected = null;
  return `<div class="practice">
    <div class="progress"><i style="width:${((i + 1) / list.length * 100).toFixed(1)}%"></i></div>
    <div class="toolbar"><span><b>${i + 1}</b> / ${list.length}</span><span class="grow"></span>
      <a class="btn ${i === 0 ? "disabled" : ""}" href="${nav(f, params, { i: i - 1 })}">← Previous</a>
      <a class="btn primary" href="${nav(f, params, { i: i + 1 })}">Next →</a>
      <button data-act="toggle-ms-top">${showMs ? "Hide" : "Show"} marking scheme</button>
      ${basketButton(q)}${selected ? `<button data-act="practice-add-parts" data-id="${q.id}" data-parts="${selected.join(",")}" title="add only the parts shown to the paper">+ Add these parts</button>` : ""}<a class="btn" href="${hashFor("/practice", f)}">Filters</a></div>
    ${selected ? itemHtml(q, selected, { showMs }) : questionHtml(q, { showMs, compact: true })}
    ${selected ? `<p class="muted small">Only the parts matching your filters are shown; results from omitted earlier parts are given above the part that needs them.</p>` : ""}
    ${q.family ? `<details class="variants-box"><summary class="muted">Variants of this question (${S.famById[q.family].members.length})</summary>${variantsHtml(q, q.id)}</details>` : ""}
    <p class="muted" style="margin-top:1rem">Keyboard: → next, ← previous, M marking scheme.</p>
  </div>`;
}

export const actions = {
  "practice-full": (t, e) => { e.preventDefault(); const { params, f } = parseHash(); location.hash = nav(f, params, { i: params.get("i") || 0, full: "1" }); },
  "practice-add-parts": t => { addToBasket(t.dataset.id, t.dataset.parts.split(",")); core.render(); },
};

export function onKey(e) {
  const { path, params, f } = parseHash();
  if (modalOpen() || !path.startsWith("/practice") || !isRunning(params) || e.target.matches("input,select,textarea")) return;
  const i = Number(params.get("i") || 0);
  if (e.key === "ArrowRight") location.hash = nav(f, params, { i: i + 1 });
  else if (e.key === "ArrowLeft" && i > 0) location.hash = nav(f, params, { i: i - 1 });
  else if (e.key.toLowerCase() === "m") $(".practice [data-act=toggle-ms-top]")?.click();
}
