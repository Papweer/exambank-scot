// Paper builder: option panels on the left, the paper itself on the right as live pages where questions are dragged
// into order, parts chosen, answer space resized, page breaks added and the marking scheme shown.
// Future work lands here: text edits.
import { S, saveBasket, addToBasket, removeFromBasket, basketQuestions, savePaper, topicName, basketItem } from "../state.js";
import { $, $$, esc, rng, shuffle, storage, randomSeed, sum, partLabel } from "../util.js";
import { pool, hashFor, sortQuestions, SORT_MODES } from "../filters.js";
import { basketButton, difficultyDots, variantsHtml } from "../render.js";
import { leafParts, hasPartCrops, itemParts, itemMarks, isPartial, relabelMap, shownLabel, partSpace, ANSWER_SPACE_OPTIONS, numbering, marksByTopic, marksBreakdown } from "../papermodel.js";
import { paperBlocks, msColumnHtml, twoBooklets, LINE_PT, PX_PER_PT } from "../blocks.js";
import { pagesHtml, previewZoom, setPreviewZoom, fitZoom } from "../pages.js";
import { openSwap, openModal, closeModal } from "../modal.js";
import { core } from "../core.js";

let msShown = false;   // the marking scheme column beside the pages (not saved with the paper)

/** order the basket (multiple choice first) */
function arrangeBasket(mode) {
  const items = S.basket.items.slice();
  const ordered = sortQuestions(items.map(it => S.byId[it.id]).filter(Boolean), mode, randomSeed());
  const byType = type => ordered.filter(q => q.type === type).map(q => items.find(it => it.id === q.id));
  S.basket.items = [...byType("mcq"), ...byType("written")];
  saveBasket();
}

/** add nMcq multiple-choice questions and about `writtenMarks` of written questions from the filter's pool */
function autoFill(f, nMcq, writtenMarks, balance) {
  const random = rng(randomSeed());
  const candidates = pool({ ...f, collapse: true, seed: randomSeed(), nobasket: true });
  const pick = (list, want, measure) => {
    const groups = new Map();
    for (const q of shuffle(list, random)) {
      const k = balance ? q.topics[0] : "all";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(q);
    }
    const keys = shuffle([...groups.keys()], random);
    const chosen = [];
    let total = 0, round = 0;
    while (total < want && keys.some(k => groups.get(k).length)) {
      const g = groups.get(keys[round++ % keys.length]);
      if (!g.length) continue;
      const q = g.pop();
      chosen.push(q);
      total += measure(q);
    }
    return chosen;
  };
  for (const q of pick(candidates.filter(q => q.type === "mcq"), nMcq, () => 1)) addToBasket(q.id);
  for (const q of pick(candidates.filter(q => q.type === "written"), writtenMarks, q => q.marks)) addToBasket(q.id);
  arrangeBasket("topic");
}

/** jump buttons for the two booklets (builder and paper view) */
export const bookletTabs = (paper, layout) => twoBooklets(paper, layout)
  ? `<span class="segctl bktabs"><button data-act="goto-booklet" data-n="1">Paper 1</button><button data-act="goto-booklet" data-n="2">Paper 2</button></span>` : "";
/** preview zoom control (builder and paper view) */
export const zoomControl = () => `<span class="pzoom">Zoom <button class="small" data-act="pzoom" data-d="-0.1">−</button><b data-pzoom>${Math.round(previewZoom() * 100)}%</b><button class="small" data-act="pzoom" data-d="0.1">+</button></span>`;

/** the per-part checklist of a written item, with the "given" text of dropped dependencies (parts editor modal) */
function partsRows(it, q) {
  const shown = new Set(itemParts(q, it));
  const map = S.basket.layout.relabel ? relabelMap(q, shown) : null;
  return leafParts(q).map(p => {
    const on = shown.has(p.label);
    const missing = on ? p.depends_on.filter(d => !shown.has(d)) : [];
    const newLabel = on && map && map[p.label] !== p.label ? ` <span class="muted">→ ${shownLabel(p.label, map)}</span>` : "";
    let hint = "";
    if (missing.length) {
      const text = it.given[p.label] ?? p.given;
      hint = `<div class="given small">Needs the answer to ${missing.map(partLabel).join(", ")}, which is left out.
        <button class="small" data-act="basket-include" data-id="${q.id}" data-parts="${missing.join(",")}">Include ${missing.map(partLabel).join(", ")}</button>
        <div class="muted">or state the result before this part:</div>
        <textarea data-bg="${p.label}" data-id="${q.id}" rows="2" placeholder="e.g. The speed of the car is 12 m s⁻¹.">${esc(text)}</textarea></div>`;
    }
    return `<label class="chk"><input type="checkbox" data-bp="${p.label}" data-id="${q.id}" ${on ? "checked" : ""}> <b>${partLabel(p.label)}</b>${newLabel}
      <span class="muted">${p.marks} mark${p.marks === 1 ? "" : "s"}${p.topic ? " · " + esc(topicName(p.topic)) : ""}${p.kind ? " · " + esc(p.kind) : ""}</span></label>${hint}`;
  }).join("");
}
function openPartsEditor(id) {
  const it = basketItem(id), q = S.byId[id];
  if (!it || !q) return;
  openModal(`<h3>Parts of ${esc(q.source.label)}</h3><p class="muted small">Untick the parts to leave out. The paper updates behind this dialog.</p>
    <div class="plist" data-parts-of="${id}">${partsRows(it, q)}</div>
    <div class="toolbar"><button class="primary" data-act="modal-close">Done</button></div>`);
}

/** marks by unit and topic, by kind, and the difficulty spread of the paper */
function breakdownHtml(paper) {
  if (!paper.items.length) return "";
  const byTopic = marksByTopic(paper), { kinds, difficulty } = marksBreakdown(paper);
  const units = {};
  for (const t of byTopic) (units[t.topic.split(".")[0]] ||= []).push(t);
  const rows = Object.entries(units).map(([u, ts]) => `<tr class="unit"><td>${esc(S.tax.units[u] || u)}</td><td>${sum(ts, t => t.marks)}</td></tr>` +
    ts.sort((a, b) => b.marks - a.marks).map(t => `<tr><td class="sub">${esc(topicName(t.topic))}</td><td>${t.marks}</td></tr>`).join("")).join("");
  return `<div class="panel"><h3>Marks breakdown</h3>
    <table class="plain breakdown">${rows}</table>
    <table class="plain breakdown">${kinds.map(k => `<tr><td>${esc(k.kind)}</td><td>${k.marks}</td></tr>`).join("")}</table>
    <p class="muted small">Difficulty: ${difficulty.map((n, i) => `${difficultyDots(i + 1)} ${n}`).join(" · ")} questions</p></div>`;
}

/** the table of contents: every question as a compact row with a menu; drag the grip to reorder, click to jump */
function tocHtml(b, qs) {
  const nums = numbering(b);
  const row = (it, i) => {
    const n = nums[it.id];
    const q = S.byId[it.id];
    return `<div class="trow" data-idx="${i}" data-kind="${q.type}" data-goto="${q.id}" title="${esc(q.summary_clean || q.summary)}">
      <span class="grip" title="drag to reorder">⋮⋮</span><span class="n">${n}</span>
      <span class="t">${esc(q.source.label)}${isPartial(q, it) ? ` <span class="muted">· ${itemParts(q, it).length} parts</span>` : ""}</span>
      <span class="m">${itemMarks(q, it)}</span>
      <details class="qmenu"><summary title="question options">⋯</summary><div class="menu">
        <button data-act="toc-goto" data-id="${q.id}">Jump to question</button>
        ${hasPartCrops(q) && leafParts(q).length > 1 ? `<button data-act="ed-parts" data-id="${q.id}">Choose parts…</button>` : ""}
        ${q.family ? `<button data-act="basket-swap" data-idx="${i}">Change variant (${S.famById[q.family].members.length})</button>` : ""}
        <button data-act="ed-break" data-id="${q.id}" data-key="*">${it.breaks["*"] ? "Remove page break before" : "Page break before"}</button>
        <button class="danger" data-act="basket-remove" data-id="${q.id}">Remove from paper</button></div></details></div>`;
  };
  const section = (type, heading) => {
    const rows = b.items.map((it, i) => [it, i]).filter(([it]) => S.byId[it.id]?.type === type);
    return rows.length ? `<div class="section-h">${heading}</div><div class="tlist" data-kind="${type}">${rows.map(([it, i]) => row(it, i)).join("")}</div>` : "";
  };
  return `<div class="panel toc"><h3>Contents <span class="muted">(${qs.length})</span><span class="grow"></span>${qs.length ? `<button class="small" data-act="basket-clear">Clear</button>` : ""}</h3>
    ${twoBooklets(b, b.layout) ? `<div class="toolbar small">${bookletTabs(b, b.layout)}</div>` : ""}
    <div class="toolbar small"><span class="muted small">Arrange:</span>${SORT_MODES.map(m => `<button class="small" data-act="basket-arrange" data-mode="${m}">${m}</button>`).join("")}</div>
    ${qs.length ? section("mcq", "Section 1") + section("written", "Section 2") : `<p class="muted small">Nothing in the paper yet. Add questions from <a href="${hashFor("/browse", S.filter)}">Browse</a>.</p>`}</div>`;
}

export function viewBuild(f) {
  const b = S.basket, qs = basketQuestions();
  const mcq = qs.filter(q => q.type === "mcq"), written = qs.filter(q => q.type === "written");
  const writtenMarks = sum(b.items.filter(it => S.byId[it.id]?.type === "written"), it => itemMarks(S.byId[it.id], it));
  const partial = b.items.filter(it => S.byId[it.id] && isPartial(S.byId[it.id], it)).length;
  const chk = (key, label, extra = "") => `<label class="chk"><input type="checkbox" data-b="${key}" ${b.layout[key] ? "checked" : ""} ${extra}> ${label}</label>`;
  const seg = (key, options) => `<span class="segctl">${options.map(([v, name]) => `<button class="${String(b.layout[key]) === String(v) ? "on" : ""}" data-act="layout-set" data-key="${key}" data-value="${v}">${name}</button>`).join("")}</span>`;
  const group = (label, html) => `<div class="group"><span class="glab">${label}</span><div class="ctl">${html}</div></div>`;
  return `<div class="build">
    <div class="topbar">
      <div class="row"><input class="title" data-b="title" value="${esc(b.title)}" placeholder="Paper title" title="title"><input class="subtitle" data-b="subtitle" value="${esc(b.subtitle)}" placeholder="Subtitle (class, date, time allowed)" title="subtitle">
        <span class="grow"></span><a class="btn primary" href="#/paper">Open paper (${qs.length})</a><button data-act="share-dialog">Share</button><button data-act="export-dialog">Export</button><button data-act="basket-save">Save</button></div>
      <div class="row groups">
        ${group("Answer space", seg("answerSpace", [[1, "Exam spacing"], [0, "None"]]))}<span class="divider"></span>
        ${group("Numbering", seg("numbering", [["sections", "Per section"], ["continuous", "Throughout"]]))}<span class="divider"></span>
        ${group("Booklets", seg("booklets", [[true, "Paper 1 + Paper 2"], [false, "One booklet"]]))}<span class="divider"></span>
        ${group("Front matter", chk("cover", "Cover") + chk("marksTable", "Marks table") + chk("dataSheet", "Data sheet") + chk("relationshipsSheet", "Relationships sheet", S.sheets.relationships.length ? "" : "disabled"))}<span class="divider"></span>
        ${group("Questions", chk("relabel", "Relabel parts") + chk("showSource", "Show source") + `<label class="chk"><span>Extra answer pages</span><input type="number" data-b="extraPages" value="${b.layout.extraPages}" min="0" max="6"></label>`)}
      </div>
    </div>
    <div class="side">${tocHtml(b, qs)}${breakdownHtml(b)}</div>
    <div class="preview-pane">
      <div class="resultbar"><span><b>${qs.length}</b> questions</span><span class="muted">Section 1: ${mcq.length} marks · Section 2: ${writtenMarks} marks · total ${mcq.length + writtenMarks}</span><span class="grow"></span>
        ${qs.length ? `<button class="${msShown ? "on" : "primary"}" data-act="ms-toggle">${msShown ? "Hide" : "Show"} marking scheme</button>` : ""}${zoomControl()}</div>
      ${qs.length ? pagesHtml(paperBlocks(b, b.layout, { chrome: true }), { chrome: true })
        : `<p class="muted">Nothing in the paper yet. Add questions from <a href="${hashFor("/browse", f)}">Browse</a> (open a question and use "Choose parts…" to add only some of its parts, or auto-fill from the filters).</p>`}
      ${msShown && qs.length ? msColumnHtml(b, b.layout) : ""}
    </div>
  </div>`;
}

const toggleBreak = (id, key) => { const it = basketItem(id); if (!it) return; if (it.breaks[key]) delete it.breaks[key]; else it.breaks[key] = true; saveBasket(); core.render(); };

export const actions = {
  "basket-add": (t) => {   // a question with variants: ask which one, unless it is already in the paper
    const q = S.byId[t.dataset.id];
    if (q.family && !basketItem(q.id)) { openModal(`<h3>Which variant?</h3><p class="muted">These are the same question with different numbers or wording. Click the one to put in the paper.</p>${variantsHtml(q, q.id, "data-pick-variant")}`); return; }
    addToBasket(q.id); refreshButton(t);
  },
  "basket-remove": (t) => { removeFromBasket(t.dataset.id); refreshButton(t); },
  "basket-swap": (t) => openSwap(Number(t.dataset.idx)),
  "basket-include": (t) => {   // put the dropped parts a kept part depends on back into the item
    const it = basketItem(t.dataset.id), q = S.byId[t.dataset.id];
    const want = new Set([...(it.parts || []), ...t.dataset.parts.split(",")]);
    it.parts = want.size >= leafParts(q).length ? null : leafParts(q).map(p => p.label).filter(l => want.has(l));
    saveBasket(); core.render(); refreshPartsEditor(q.id);
  },
  "goto-booklet": t => document.querySelector(`.booklet[data-n="${t.dataset.n}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }),
  "layout-set": (t) => {
    const key = t.dataset.key, v = t.dataset.value === "true" ? true : t.dataset.value === "false" ? false : isNaN(t.dataset.value) ? t.dataset.value : Number(t.dataset.value);
    const tuned = S.basket.items.filter(it => Object.keys(it.space).length).length;
    if (key === "answerSpace" && tuned) {     // hand-set answer spaces: ask before throwing them away
      openModal(`<h3>Reset the answer spaces?</h3><p>${tuned} question${tuned > 1 ? "s have" : " has"} answer space set by hand. ${v ? "Resetting puts every part back to its exam spacing." : "Without answer space they are not used."}</p>
        <div class="toolbar"><button class="primary" data-act="space-reset" data-value="${v}">Reset them</button><button data-act="modal-close">Keep them (change nothing)</button></div>`);
      return;
    }
    S.basket.layout[key] = v; saveBasket(); core.render();
  },
  "space-reset": (t) => { for (const it of S.basket.items) it.space = {}; S.basket.layout.answerSpace = Number(t.dataset.value); saveBasket(); closeModal(); core.render(); },
  "basket-clear": (t) => {
    if (S.basket.items.length && !t.dataset.sure) { t.dataset.sure = "1"; t.textContent = "Really clear?"; return; }
    S.basket.items = []; saveBasket(); core.render();
  },
  "basket-autofill": () => {
    const n = Number($("[data-b=nmcq]").value), marks = Number($("[data-b=wmarks]").value), balance = $("[data-b=balance]").checked;
    storage.set("hp_nmcq", n); storage.set("hp_wmarks", marks); storage.set("hp_balance", balance);
    autoFill(S.filter, n, marks, balance);
    location.hash = "#/build";
  },
  "ms-toggle": () => { msShown = !msShown; core.render(); },
  "toc-goto": t => document.querySelector(`.pages .blk.qhead[data-item="${t.dataset.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }),
  "basket-arrange": (t) => { arrangeBasket(t.dataset.mode); core.render(); },
  "basket-save": (t) => { savePaper(S.basket); t.textContent = "Saved ✓"; },
  // editor controls on the pages
  "ed-parts": t => openPartsEditor(t.dataset.id),

  "ed-break": t => toggleBreak(t.dataset.id, t.dataset.key),
  "ed-space": t => {
    const it = basketItem(t.dataset.id), p = S.byId[t.dataset.id].parts.find(x => x.label === t.dataset.part);
    it.space[p.label] = Math.max(2, Math.round((p.marks || 1) * (S.basket.layout.answerSpace || 2)));
    saveBasket(); core.render();
  },
  "pzoom": t => {
    setPreviewZoom(previewZoom() + Number(t.dataset.d));
    $$(".preview").forEach(fitZoom);
    $$("[data-pzoom]").forEach(el => el.textContent = `${Math.round(previewZoom() * 100)}%`);
  },
};

/** after adding/removing inside the modal, swap the button in place rather than re-rendering the modal */
function refreshButton(t) {
  const inModal = t.closest("#modal");
  core.render();
  if (inModal) {
    const q = S.byId[t.dataset.id];
    const span = document.createElement("span");
    span.innerHTML = basketButton(q);
    t.replaceWith(span.firstChild);
  }
}
/** redraw the parts editor's list (dependency hints change with the selection) */
function refreshPartsEditor(id) {
  const list = $(`#modal [data-parts-of="${id}"]`);
  if (list) list.innerHTML = partsRows(basketItem(id), S.byId[id]);
}

/** a click on a variant inside the swap modal */
export function onSwap(id) {
  const index = Number($("#modal").dataset.swapIndex);
  S.basket.items[index] = { ...S.basket.items[index], id, parts: null, given: {}, space: {}, breaks: {} };
  saveBasket();
  closeModal();
  core.render();
}

/** live update of the cover text while the title / subtitle field is being typed in (no re-render, no focus loss) */
export function onInput(t) {
  S.basket[t.dataset.b] = t.value; saveBasket();
  for (const el of $$(t.dataset.b === "title" ? ".pages .ptxt" : ".pages .pstxt")) el.textContent = t.value;
}

export function onChange(t) {
  const b = S.basket;
  if (t.dataset.b === "title") { b.title = t.value; saveBasket(); core.render(); return true; }
  if (t.dataset.b === "subtitle") { b.subtitle = t.value; saveBasket(); core.render(); return true; }
  if (t.dataset.b in b.layout) {       // a layout option: checkbox, select, number or text
    const v = t.type === "checkbox" ? t.checked : ["answerSpace", "extraPages"].includes(t.dataset.b) ? Number(t.value) : t.value;
    b.layout[t.dataset.b] = v; saveBasket();
    if (t.tagName !== "TEXTAREA") core.render();
    return true;
  }
  if (t.dataset.bp) {          // a part ticked or unticked in the parts editor
    const it = basketItem(t.dataset.id), q = S.byId[t.dataset.id];
    const sel = [...t.closest(".plist").querySelectorAll("[data-bp]:checked")].map(c => c.dataset.bp);
    if (sel.length) it.parts = sel.length === leafParts(q).length ? null : sel;
    saveBasket(); core.render(); refreshPartsEditor(q.id); return true;
  }
  if (t.dataset.bg) {          // edited "given" text
    const it = basketItem(t.dataset.id), q = S.byId[t.dataset.id];
    const original = q.parts.find(p => p.label === t.dataset.bg)?.given || "";
    if (t.value.trim() === original.trim()) delete it.given[t.dataset.bg]; else it.given[t.dataset.bg] = t.value.trim();
    saveBasket(); core.render(); return true;
  }
  return false;
}

// ---- direct manipulation: pointer drags (no HTML5 drag-and-drop, which browsers handle inconsistently).
// In the contents list the rows reorder live, animated, as the grip is dragged; on the pages the grip shows an
// insertion mark on the question it would be dropped before.
let drag = null;
/** reorder the basket so the given section's questions follow `order` (basket indexes) */
function reorderSection(kind, order) {
  const items = S.basket.items, moved = order.map(i => items[i]);
  const rest = items.filter((it, i) => !order.includes(i));
  const firstOf = rest.findIndex(it => S.byId[it.id]?.type === (kind === "mcq" ? "written" : "__none"));
  S.basket.items = kind === "mcq" ? [...moved, ...rest] : [...rest, ...moved];
  saveBasket(); core.render();
}
const uniqIds = a => [...new Set(a)];
/** scroll the window while a drag nears the top or bottom edge */
let scrollDir = 0;
function edgeScroll(ev) {
  const m = 70, h = window.innerHeight;
  const dir = ev.clientY > h - m ? 1 : ev.clientY < m + 56 ? -1 : 0;
  if (dir && !scrollDir) { scrollDir = dir; (function step() { if (!scrollDir || !drag) { scrollDir = 0; return; } window.scrollBy(0, scrollDir * 14); requestAnimationFrame(step); })(); }
  else scrollDir = dir;
}
/** FLIP: animate the rows of a list from their previous positions after a DOM reorder */
function animateRows(rows, before) {
  for (const r of rows) {
    const dy = (before.get(r) ?? r.getBoundingClientRect().top) - r.getBoundingClientRect().top;
    if (!dy) continue;
    r.style.transition = "none"; r.style.transform = `translateY(${dy}px)`;
    requestAnimationFrame(() => { r.style.transition = "transform .15s"; r.style.transform = ""; });
  }
}
export function initDrag() {
  document.addEventListener("mouseover", e => {      // the control bar belongs to the whole question, not just its header
    if (drag) return;
    const inPages = e.target.closest?.(".pages.editor");
    const id = e.target.closest?.(".pages.editor .blk[data-item]")?.dataset.item;
    if (inPages && !id) return;                        // gaps between a question's blocks keep its controls
    for (const h of $$(".pages.editor .blk.qhead.active")) if (h.dataset.item !== id) h.classList.remove("active");
    if (id) $(`.pages.editor .blk.qhead[data-item="${id}"]`)?.classList.add("active");
  });
  document.addEventListener("click", e => {          // a contents row jumps to its question on the pages
    const row = e.target.closest?.(".trow");
    if (!row || e.target.closest("button, .grip, details") || drag?.moved) return;
    document.querySelector(`.pages .blk.qhead[data-item="${row.dataset.goto}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.addEventListener("click", e => {          // a variant chosen for a question being added
    const v = e.target.closest?.("[data-pick-variant]");
    if (!v) return;
    addToBasket(v.dataset.pickVariant); closeModal(); core.render();
  });
  // contents list: live reordering
  document.addEventListener("pointerdown", e => {
    const row = e.target.closest?.(".toc .trow");
    if (!row || e.target.closest("button, details") || e.button !== 0) return;
    e.preventDefault();
    const kind = row.dataset.kind;
    const rows = () => $$(`.toc .trow[data-kind="${kind}"]`);
    drag = { kind, row, moved: false };
    row.classList.add("dragging"); document.body.classList.add("dragging");   // listeners go on the document: moving the row in the DOM would drop a pointer capture
    const move = ev => {
      drag.moved = true; edgeScroll(ev);
      const list = rows(), others = list.filter(r => r !== row);
      const after = others.filter(r => ev.clientY > r.getBoundingClientRect().top + r.getBoundingClientRect().height / 2);
      const target = after.length ? after[after.length - 1].nextElementSibling : others[0];   // the element to insert before
      if (target === row || (target === null && row.nextElementSibling === null)) return;
      const before = new Map(list.map(r => [r, r.getBoundingClientRect().top]));
      if (target) target.parentElement.insertBefore(row, target); else others[others.length - 1].after(row);
      animateRows(rows(), before);
    };
    const up = () => {
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up);
      row.classList.remove("dragging"); document.body.classList.remove("dragging");
      const moved = drag.moved; drag = null;
      if (moved) reorderSection(kind, rows().map(r => Number(r.dataset.idx)));
    };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
  });
  // pages: drag the grip of a question's control bar; the question's blocks slide into place as the pointer
  // passes other questions of its section (the pages are laid out again when it is released)
  document.addEventListener("pointerdown", e => {
    const grip = e.target.closest?.(".pages .chrome .grip");
    if (!grip) return;
    e.preventDefault();
    const head = grip.closest(".blk.qhead"), kind = head.dataset.kind, id = head.dataset.item;
    const mine = () => $$(`.pages .blk[data-item="${id}"]`);
    drag = { kind, moved: false };
    head.classList.add("dragging"); document.body.classList.add("dragging");
    let last = null, settled = 0;
    const move = ev => {
      edgeScroll(ev);
      if (performance.now() < settled) return;                           // let the last slide finish first
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(`.pages .blk[data-item]:not([data-item="${id}"]), .pages .blk.drop[data-kind="${kind}"]`);
      if (!under) return;
      const isDrop = under.classList.contains("drop");
      const other = isDrop ? null : under.dataset.item;
      const theirs = other ? $$(`.pages .blk[data-item="${other}"]`) : [under];
      const top = theirs[0].getBoundingClientRect().top, bottom = theirs[theirs.length - 1].getBoundingClientRect().bottom;
      const after = !isDrop && ev.clientY > (top + bottom) / 2;        // past the middle of that question: go after it
      const key = `${other || "drop"}:${after}`;
      if (key === last) return;
      if (other && !$(`.pages .blk.qhead[data-item="${other}"][data-kind="${kind}"]`)) return;   // other section
      last = key; drag.moved = true;
      const blocks = mine(), others = $$(`.pages .blk[data-kind="${kind}"], .pages .blk.drop[data-kind="${kind}"]`).filter(b => !blocks.includes(b));
      const before = new Map([...blocks, ...others].map(b => [b, b.getBoundingClientRect().top]));
      const anchor = after ? theirs[theirs.length - 1].nextSibling : theirs[0];   // a question may span two pages
      const parent = anchor ? anchor.parentElement : theirs[theirs.length - 1].parentElement;
      for (const b of blocks) parent.insertBefore(b, anchor);
      animateRows([...blocks, ...others], before);
      settled = performance.now() + 180;
    };
    const up = () => {
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up);
      head.classList.remove("dragging"); document.body.classList.remove("dragging");
      const moved = drag.moved; drag = null;
      if (!moved) return;
      const order = uniqIds($$(`.pages .blk.qhead[data-kind="${kind}"]`).map(h => Number(h.dataset.idx)));
      reorderSection(kind, order);
    };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
  });
  // answer-space bar: drag to resize (snaps to whole lines), double-click to reset to the layout's default
  document.addEventListener("pointerdown", e => {
    const h = e.target.closest?.(".handle");
    if (!h) return;
    e.preventDefault();
    const block = h.closest(".blk.lines"), rule = block.querySelector(".rule");
    const it = basketItem(h.dataset.id), p = S.byId[h.dataset.id].parts.find(x => x.label === h.dataset.part);
    const total = Math.ceil(partSpace(it, p, S.basket.layout)), piece = Number(block.dataset.lines);
    const y0 = e.clientY, zoom = previewZoom();
    let lines = total;
    const move = ev => {
      lines = Math.max(0, Math.round(total + (ev.clientY - y0) / zoom / PX_PER_PT / LINE_PT));
      rule.style.height = `${(Math.max(0, piece + lines - total) * LINE_PT).toFixed(1)}pt`;
    };
    const up = () => {
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up);
      if (lines !== total) { it.space[p.label] = lines; saveBasket(); }
      core.render();
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
  });
  document.addEventListener("dblclick", e => {
    const h = e.target.closest?.(".handle");
    if (!h) return;
    const it = basketItem(h.dataset.id);
    delete it.space[h.dataset.part];
    saveBasket(); core.render();
  });
}
