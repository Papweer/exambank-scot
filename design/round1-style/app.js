// The style-round prototype: one small clickable site (Browse, a question, Practice, the paper builder, My questions,
// the style kit) drawn from real questions with the rendering core, the same markup under every concept; each
// concept is a stylesheet (concepts/*.css) swapped in by the bar at the top. Data, the core and the concepts are
// inlined by build.py (DATA, CORE, CONCEPTS).
"use strict";
const { setMetrics } = CORE.fontmetrics;
const { addMaths } = CORE.maths;
const { renderPiece } = CORE.piece;
const { renderScheme } = CORE.scheme;

const T = DATA.taxonomy;
const ENTRIES = DATA.index;
const BY_ID = Object.fromEntries(ENTRIES.map(e => [e.id, e]));
const Q = DATA.questions;
const PRINT = 4 / 3;                                       // CSS px per pt: a question at its printed size
const ZOOMS = [0.75, 0.875, 1, 1.125, 1.25, 1.5, 1.75, 2]; // of the printed size
const PAGE = { w: 595.28, h: 841.89, m: 36 };
const UNITS = ["ODU", "PW", "ELEC", "SKILLS", "OFF"];
const UNIT_SHORT = { ODU: "Dynamic Universe", PW: "Particles & Waves", ELEC: "Electricity", SKILLS: "Skills", OFF: "Off-spec" };
const KIND_NAMES = { recall: "Recall", formula: "Use a relationship", graph: "Graph", calculation: "Calculation",
                     explanation: "Explanation", experimental: "Experimental", open: "Open-ended" };
const SERIES = ["current", "cfe", "revised", "old"];
const SERIES_SHORT = { current: "Higher 2019–", cfe: "CfE 2015–18", revised: "Revised", old: "Old Higher" };
const DIFF_NAMES = { 1: "Straightforward", 2: "Standard", 3: "Demanding" };

const state = {
  concept: "b", page: "browse", arg: null,
  zoom: 1, tab: "question", view: "grid", sort: "new",
  filters: { units: new Set(), type: "", kinds: new Set(), diff: new Set(), series: new Set(), q: "" },
  filtersOpen: false,
  basket: ["modern_2026_p1_q20", "modern_2026_p1_q19", "modern_2025_p1_q20", "modern_2024_p1_q2", "modern_2026_p2_q13", "modern_2024_p2_q11"],
  practice: { set: ["modern_2026_p1_q19", "modern_2026_p2_q13", "modern_2024_p1_q2", "modern_2025_p2_q14", "modern_2026_p1_q14",
                    "modern_2024_p2_q11", "revised_higher_2014_p1_q13", "modern_2026_p2_q5"], i: 0, chosen: {}, checked: {}, revealed: {}, marks: {} },
  selected: 0,
};

// ---------- helpers ----------
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const html = s => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content; };
const year = e => +e.source.paper.match(/\d{4}/)[0];
const series = e => e.source.paper.startsWith("old") ? "old" : e.source.paper.startsWith("revised") ? "revised" : year(e) >= 2019 ? "current" : "cfe";
function shortLabel(e) {
  const y = year(e), s = series(e), n = e.source.q;
  if (s === "current") return `${y} P${e.source.section.slice(1)} Q${n}`;
  return `${{ cfe: "CfE", revised: "Revised", old: "Old" }[s]} ${y} Q${n}`;
}
function longLabel(e) {
  const y = year(e), s = series(e), n = e.source.q;
  if (s === "current") return `Higher ${y} · Paper ${e.source.section.slice(1)} · Question ${n}`;
  return `${{ cfe: "Higher (CfE)", revised: "Revised Higher", old: "Higher (old)" }[s]} ${y} · Question ${n}`;
}
const topicName = t => T.topics[t] || t;
const familyOf = id => DATA.families.find(f => f.members.includes(id));
const label = key => key.split(".").map(k => `(${k})`).join("");
const leafParts = q => (q.parts || []).filter(p => p.marks != null);

const ICONS = {
  browse: '<path d="M4 5h9M4 10h6M4 15h5"/><circle cx="15.5" cy="14.5" r="4"/><path d="m18.5 17.5 3 3"/>',
  practice: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  build: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 16h6"/>',
  mine: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  kit: '<circle cx="8" cy="8" r="3.5"/><circle cx="16" cy="8" r="3.5"/><circle cx="8" cy="16" r="3.5"/><path d="M13 13h6v6h-6z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>', right: '<path d="m9.5 6 6 6-6 6"/>', down: '<path d="m6 9.5 6 6 6-6"/>',
  up: '<path d="m6 14.5 6-6 6 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  zoomin: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5M11 8.5v5"/>',
  zoomout: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  grip: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></g>',
  more: '<g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></g>',
  download: '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>',
  shuffle: '<path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.5M14 9.5c.9-1.4 1.6-2.5 2.6-2.5H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/>',
  sigma: '<path d="M17 5H7l6 7-6 7h10"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9"/>',
  wave: '<path d="M2.5 12c1.6-5 3.2-5 4.8 0s3.2 5 4.8 0 3.2-5 4.8 0 2.4 3.6 4.6 2"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H19v14H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H19"/>',
  flag: '<path d="M5 21V4m0 1h11l-2 4 2 4H5"/>',
};
const icon = (name, cls = "") => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;

// ---------- questions drawn by the rendering core ----------
// The builder's chrome goes into the slots: the number, part labels, marks and option letters.
function fillSlots(q, piece, num, { marks = true } = {}) {
  const partMarks = Object.fromEntries((q.parts || []).map(p => [p.label, p.marks]));
  const st = q.style || {};
  const walk = (objs, key) => objs.map(o => {
    const k = o.t === "group" && o.key ? o.key : key;
    if (o.t === "slot") {
      let run = null;
      if (o.k === "num") run = { s: `${num}.`, b: st.num?.b ?? 1 };
      else if (o.k === "label") run = { s: `(${String(o.part).split(".").pop()})`, ...(st.label?.b ? { b: 1 } : {}) };
      else if (o.k === "marks" && marks && partMarks[o.part] != null) run = { s: String(partMarks[o.part]), b: 1 };
      else if (o.k === "key") run = { s: o.key || k || "", ...(st.key?.b ? { b: 1 } : {}) };
      return run ? { ...o, _fill: run } : o;
    }
    const out = { ...o };
    if (o.children) out.children = walk(o.children, k);
    if (o.cells) out.cells = o.cells.map(c => ({ ...c, children: walk(c.children || [], o.rowkeys?.[c.r] || k) }));
    return out;
  });
  return { ...piece, objects: walk(piece.objects, null) };
}

function orderedPieces(q) {
  const order = ["stem", ...(q.parts || []).map(p => p.label)];
  const rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  return Object.entries(q.pieces || {}).sort((a, b) => rank(a[0]) - rank(b[0]));
}

// a question's pieces stacked (no answer space), the number edges in line: {el, w}
function drawQuestion(q, { num = q.source.q, gap = 9, marks = true } = {}) {
  addMaths(q.maths);
  const pieces = orderedPieces(q);
  const left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0));
  const el = document.createElement("div");
  el.className = "qdraw";
  let w = 0;
  for (const [, piece] of pieces) {
    const p = renderPiece(fillSlots(q, piece, num, { marks }), q.style, { fill: true });
    const x0 = Math.min(0, piece.x0 || 0);
    Object.assign(p.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`,
                             marginLeft: `${x0 - left}px`, marginBottom: `${gap}px` });
    el.appendChild(p);
    w = Math.max(w, piece.w - left + 8);                 // (the marks reach a little past the column)
  }
  el.style.width = `${w}px`;
  return { el, w };
}

function drawScheme(q) {
  addMaths(q.maths);
  const el = renderScheme(q, {});
  return el ? { el, w: parseFloat(el.style.width) } : null;
}

// a white sheet holding drawn content at a zoom: `pref` px per pt, fitted down to its container's width
function sheet({ el, w }, { pad = 22, pref = null, cls = "" } = {}) {
  const outer = document.createElement("div");
  outer.className = `sheet ${cls}`;
  const inner = document.createElement("div");
  inner.className = "sheet-inner";
  Object.assign(inner.style, { padding: `${pad}px`, width: `${w + 2 * pad}px` });
  inner.appendChild(el);
  outer.appendChild(inner);
  outer._fit = { w: w + 2 * pad, pref };
  return outer;
}

function fit(root = document) {
  for (const s of $$(".sheet", root)) {
    const f = s._fit;
    if (!f || !s.parentElement) continue;
    const cs = getComputedStyle(s.parentElement);
    const avail = s.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (avail <= 0) continue;
    const pref = f.pref ?? state.zoom * PRINT;
    const z = Math.max(0.2, Math.min(pref, avail / f.w));
    s.firstChild.style.zoom = z;
    s.dataset.z = z.toFixed(3);
  }
}

// thumbnails drawn when they come into view, kept for the next render (a page re-renders on every filter change)
const thumbs = new Map();
const thumbObserver = new IntersectionObserver(entries => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    const box = en.target, id = box.dataset.thumb;
    thumbObserver.unobserve(box);
    let s = thumbs.get(id);
    if (!s || s.isConnected) {
      s = sheet(drawQuestion(Q[id], { marks: false }), { pad: 16, pref: 99, cls: "thumb-sheet" });
      thumbs.set(id, s);
    }
    box.appendChild(s);
    fit(box);
  }
}, { rootMargin: "300px" });

// ---------- filters ----------
function matches(e, f = state.filters, skip = null) {
  if (skip !== "units" && f.units.size && !f.units.has(e.unit)) return false;
  if (skip !== "type" && f.type && e.type !== f.type) return false;
  if (skip !== "kinds" && f.kinds.size && !f.kinds.has(e.kind)) return false;
  if (skip !== "diff" && f.diff.size && !f.diff.has(e.difficulty)) return false;
  if (skip !== "series" && f.series.size && !f.series.has(series(e))) return false;
  if (f.q) {
    const hay = `${e.summary_clean} ${e.summary} ${e.topics.map(topicName).join(" ")} ${shortLabel(e)} ${e.formulas.join(" ")}`.toLowerCase();
    if (!f.q.toLowerCase().split(/\s+/).every(w => hay.includes(w))) return false;
  }
  return true;
}
const activeCount = () => { const f = state.filters; return f.units.size + (f.type ? 1 : 0) + f.kinds.size + f.diff.size + f.series.size + (f.q ? 1 : 0); };
function sorted(list) {
  const by = { new: (a, b) => year(b) - year(a) || a.source.q - b.source.q, old: (a, b) => year(a) - year(b) || a.source.q - b.source.q,
               marks: (a, b) => b.marks - a.marks, topic: (a, b) => UNITS.indexOf(a.unit) - UNITS.indexOf(b.unit) || a.topics[0].localeCompare(b.topics[0]) }[state.sort];
  return [...list].sort(by);
}

// ---------- shell ----------
const NAV = [["browse", "Browse"], ["practice", "Practice"], ["build", "Paper"], ["mine", "My questions"]];
function shell() {
  const app = $("#app");
  app.innerHTML = `
  <header class="appbar">
    <a class="brand" href="#" data-go="browse" aria-label="Higher Physics question bank, home">
      <span class="brand-mark">${icon("wave")}</span>
      <span class="brand-text"><b>Higher Physics</b><small>Question bank</small></span>
    </a>
    <nav class="mainnav" aria-label="Main">
      ${NAV.map(([p, l]) => `<a class="navlink" href="#" data-go="${p}">${icon(p)}<span>${l}</span>${p === "build" ? `<b class="badge" id="basket-count">${state.basket.length}</b>` : ""}</a>`).join("")}
    </nav>
    <div class="appbar-tools">
      <button class="iconbtn" data-act="search" aria-label="Search">${icon("search")}</button>
      <button class="iconbtn" data-act="theme" aria-label="Light or dark">${icon("moon", "only-light")}${icon("sun", "only-dark")}</button>
    </div>
  </header>
  <main class="main" id="main"></main>
  <div class="toasts" id="toasts" aria-live="polite"></div>
  <div id="layer"></div>`;
}

function setActiveNav() {
  const p = state.page === "question" ? "browse" : state.page;
  for (const a of $$(".navlink")) a.setAttribute("aria-current", a.dataset.go === p ? "page" : "false");
  $("#basket-count").textContent = state.basket.length;
}

// ---------- browse ----------
function cardHtml(e) {
  const inPaper = state.basket.includes(e.id), fam = familyOf(e.id);
  return `<article class="card" data-unit="${e.unit}" data-id="${e.id}">
    <button class="card-thumb" data-go="question" data-arg="${e.id}" aria-label="Open ${esc(shortLabel(e))}"><div class="thumb-box" data-thumb="${e.id}"></div></button>
    <div class="card-body">
      <div class="card-head"><a class="card-src" href="#" data-go="question" data-arg="${e.id}">${esc(shortLabel(e))}</a>
        <span class="card-type">${e.type === "mcq" ? "Multiple choice" : "Written"}</span>
        <span class="card-marks"><b>${e.marks}</b> mark${e.marks > 1 ? "s" : ""}</span></div>
      <p class="card-summary">${esc(e.summary_clean)}</p>
      <div class="card-tags">
        <span class="tag tag-unit" data-unit="${e.unit}"><i class="dot"></i>${esc(UNIT_SHORT[e.unit])}</span>
        <span class="tag">${esc(topicName(e.topics[0]).split(/[:;]/)[0])}</span>
        ${fam ? `<span class="tag tag-fam">${icon("layers")}${fam.members.length} versions</span>` : ""}
        <span class="diff" data-d="${e.difficulty}" title="${DIFF_NAMES[e.difficulty]}"><i></i><i></i><i></i><span class="sr">${DIFF_NAMES[e.difficulty]}</span></span>
      </div>
    </div>
    <div class="card-actions">
      <button class="btn btn-quiet btn-sm" data-act="practise-one" data-id="${e.id}">${icon("practice")}<span>Practise</span></button>
      <button class="btn btn-sm btn-add" data-add="${e.id}" aria-pressed="${inPaper}">${icon(inPaper ? "check" : "plus")}<span>${inPaper ? "In paper" : "Add to paper"}</span></button>
    </div>
  </article>`;
}

function checkRow(group, value, text, count, extra = "") {
  const on = state.filters[group].has(value);
  return `<label class="check" ${extra}><input type="checkbox" data-f="${group}" value="${value}" ${on ? "checked" : ""}><span class="check-box">${icon("check")}</span><span class="check-label">${text}</span><span class="count">${count}</span></label>`;
}
function filtersHtml(shown) {
  const f = state.filters, n = k => v => ENTRIES.filter(e => matches(e, f, k) && v(e)).length;
  const seg = (group, options) => `<div class="seg" role="group">${options.map(([v, l]) => `<button type="button" data-seg="${group}" data-v="${v}" aria-pressed="${String(f[group] === v)}">${l}</button>`).join("")}</div>`;
  const chips = (group, options) => `<div class="chips">${options.map(([v, l, c]) => `<button type="button" class="chip" data-chip="${group}" data-v="${v}" aria-pressed="${f[group].has(v)}">${l}${c != null ? `<span class="count">${c}</span>` : ""}</button>`).join("")}</div>`;
  return `
    <div class="filters-head"><h2 class="filters-title">Filters</h2>
      <button class="btn-link" data-act="clear-filters" ${activeCount() ? "" : "disabled"}>Clear all</button>
      <button class="iconbtn filters-close" data-act="close-filters" aria-label="Close filters">${icon("x")}</button></div>
    <label class="search-field">${icon("search")}<input id="f-q" type="search" placeholder="Search questions" value="${esc(f.q)}" autocomplete="off"></label>
    <fieldset class="fgroup"><legend class="fgroup-title">Unit</legend>
      ${UNITS.map(u => checkRow("units", u, esc(T.units[u]), n("units")(e => e.unit === u), `data-unit="${u}"`)).join("")}</fieldset>
    <fieldset class="fgroup"><legend class="fgroup-title">Question type</legend>
      ${seg("type", [["", "All"], ["mcq", "Multiple choice"], ["written", "Written"]])}</fieldset>
    <fieldset class="fgroup"><legend class="fgroup-title">Kind of question</legend>
      ${chips("kinds", T.kinds.map(k => [k, KIND_NAMES[k], n("kinds")(e => e.kind === k)]))}</fieldset>
    <fieldset class="fgroup"><legend class="fgroup-title">Difficulty</legend>
      ${chips("diff", [1, 2, 3].map(d => [d, `<span class="diff" data-d="${d}"><i></i><i></i><i></i></span>${DIFF_NAMES[d]}`, n("diff")(e => e.difficulty === d)]))}</fieldset>
    <fieldset class="fgroup"><legend class="fgroup-title">Papers</legend>
      ${chips("series", SERIES.map(s => [s, SERIES_SHORT[s], n("series")(e => series(e) === s)]))}</fieldset>
    <div class="filters-foot"><button class="btn btn-primary btn-block" data-act="close-filters">Show ${shown} question${shown === 1 ? "" : "s"}</button></div>`;
}

function activeChips() {
  const f = state.filters, out = [];
  for (const u of f.units) out.push(["units", u, UNIT_SHORT[u]]);
  if (f.type) out.push(["type", f.type, f.type === "mcq" ? "Multiple choice" : "Written"]);
  for (const k of f.kinds) out.push(["kinds", k, KIND_NAMES[k]]);
  for (const d of f.diff) out.push(["diff", d, DIFF_NAMES[d]]);
  for (const s of f.series) out.push(["series", s, SERIES_SHORT[s]]);
  if (f.q) out.push(["q", f.q, `“${f.q}”`]);
  return out.map(([g, v, l]) => `<button class="chip chip-active" data-unchip="${g}" data-v="${esc(v)}">${esc(l)}${icon("x")}</button>`).join("");
}

function renderBrowse(main) {
  const list = sorted(ENTRIES.filter(e => matches(e)));
  main.innerHTML = `<div class="browse ${state.filtersOpen ? "filters-open" : ""}">
    <aside class="filters" id="filters" aria-label="Filters">${filtersHtml(list.length)}</aside>
    <div class="scrim" data-act="close-filters"></div>
    <section class="results">
      <div class="results-head">
        <div class="titles"><h1 class="page-title">Browse questions</h1>
          <p class="page-sub"><b>${list.length}</b> ${list.length === 1 ? "question" : "questions"} <span class="muted">· a sample of ${ENTRIES.length} from the bank's ${DATA.total}</span></p></div>
        <div class="results-tools">
          <button class="btn filters-open-btn" data-act="open-filters">${icon("sliders")}<span>Filters</span>${activeCount() ? `<b class="badge">${activeCount()}</b>` : ""}</button>
          <label class="select">${icon("down", "select-caret")}<span class="sr">Sort</span><select id="sort">
            ${[["new", "Newest first"], ["old", "Oldest first"], ["marks", "Most marks"], ["topic", "By unit"]].map(([v, l]) => `<option value="${v}" ${state.sort === v ? "selected" : ""}>${l}</option>`).join("")}
          </select></label>
          <div class="seg seg-icons" role="group" aria-label="Layout">
            <button type="button" data-act="view" data-v="grid" aria-pressed="${state.view === "grid"}" aria-label="Grid">${icon("grid")}</button>
            <button type="button" data-act="view" data-v="list" aria-pressed="${state.view === "list"}" aria-label="List">${icon("list")}</button>
          </div>
        </div>
      </div>
      ${activeCount() ? `<div class="active-filters">${activeChips()}</div>` : ""}
      <div class="cards" data-view="${state.view}">${list.map(cardHtml).join("") || `<div class="empty"><h2>No questions match</h2><p>Try removing a filter.</p><button class="btn" data-act="clear-filters">Clear all filters</button></div>`}</div>
    </section>
  </div>`;
  for (const box of $$("[data-thumb]", main)) thumbObserver.observe(box);
}

// ---------- a question ----------
function partsTable(q) {
  const parts = leafParts(q);
  if (!parts.length) return "";
  return `<section class="panel"><h2 class="panel-title">Parts</h2><table class="parts">
    <thead><tr><th>Part</th><th>Topic</th><th class="num">Marks</th></tr></thead>
    <tbody>${parts.map(p => `<tr><td class="part-label">${label(p.label)}</td><td>${esc(topicName(p.meta?.topic || "").split(/[:;]/)[0] || "—")}<small>${esc(KIND_NAMES[p.meta?.kind] || "")}</small></td><td class="num">${p.marks}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td colspan="2">Total</td><td class="num">${q.marks}</td></tr></tfoot></table></section>`;
}

function renderQuestion(main, id) {
  const e = BY_ID[id], q = Q[id];
  if (!e) return go("browse");
  const fam = familyOf(id), inPaper = state.basket.includes(id);
  const tab = q.type === "mcq" && state.tab === "scheme" ? "scheme" : state.tab;
  main.innerHTML = `<div class="qpage" data-unit="${e.unit}">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="#" data-go="browse">${icon("left")}<span>Browse</span></a><span class="crumb-sep">/</span><span>${esc(shortLabel(e))}</span></nav>
    <header class="qhead">
      <div class="qhead-text">
        <p class="eyebrow"><span class="tag tag-unit" data-unit="${e.unit}"><i class="dot"></i>${esc(T.units[e.unit])}</span><span>${esc(longLabel(e))}</span></p>
        <h1 class="qtitle">${esc(e.summary_clean)}</h1>
        <dl class="facts">
          <div><dt>Marks</dt><dd>${e.marks}</dd></div>
          <div><dt>Type</dt><dd>${e.type === "mcq" ? "Multiple choice" : "Written"}</dd></div>
          <div><dt>Kind</dt><dd>${KIND_NAMES[e.kind]}</dd></div>
          <div><dt>Difficulty</dt><dd><span class="diff" data-d="${e.difficulty}"><i></i><i></i><i></i></span>${DIFF_NAMES[e.difficulty]}</dd></div>
        </dl>
      </div>
      <div class="qactions">
        <button class="btn" data-act="edit">${icon("edit")}<span>Edit a copy</span></button>
        <button class="btn" data-act="practise-one" data-id="${id}">${icon("practice")}<span>Practise</span></button>
        <button class="btn btn-primary btn-add" data-add="${id}" aria-pressed="${inPaper}">${icon(inPaper ? "check" : "plus")}<span>${inPaper ? "In paper" : "Add to paper"}</span></button>
      </div>
    </header>
    <div class="qlayout">
      <section class="qmain">
        <div class="qtoolbar">
          <div class="tabs" role="tablist">
            <button role="tab" data-act="tab" data-v="question" aria-selected="${tab === "question"}">Question</button>
            <button role="tab" data-act="tab" data-v="scheme" aria-selected="${tab === "scheme"}">${q.type === "mcq" ? "Answer" : "Marking scheme"}</button>
          </div>
          <div class="zoomctl" role="group" aria-label="Zoom">
            <button class="iconbtn" data-act="zoom" data-d="-1" aria-label="Smaller">${icon("zoomout")}</button>
            <button class="zoomval" data-act="zoom" data-d="0" title="Printed size">${Math.round(state.zoom * 100)}%</button>
            <button class="iconbtn" data-act="zoom" data-d="1" aria-label="Larger">${icon("zoomin")}</button>
          </div>
        </div>
        <div class="desk" id="desk"></div>
      </section>
      <aside class="qside">
        ${partsTable(q)}
        ${e.formulas.length ? `<section class="panel"><h2 class="panel-title">Relationships used</h2><div class="formulas">${e.formulas.map(f => `<code class="formula">${esc(f)}</code>`).join("")}</div></section>` : ""}
        ${fam ? `<section class="panel"><h2 class="panel-title">Other versions <span class="count">${fam.members.length - 1}</span></h2><p class="panel-note">${esc(fam.label)}</p>
          <div class="versions">${fam.members.filter(m => m !== id).map(m => `<button class="version" data-go="question" data-arg="${m}"><div class="thumb-box" data-thumb="${m}"></div><span>${esc(shortLabel(BY_ID[m]))}</span></button>`).join("")}</div></section>` : ""}
      </aside>
    </div>
  </div>`;
  const desk = $("#desk", main);
  if (tab === "question") desk.appendChild(sheet(drawQuestion(q)));
  else if (q.type === "mcq") desk.appendChild(html(`<div class="answer-card"><span class="answer-label">Answer</span><span class="answer-key">${esc(e.answer)}</span><p>One mark for the correct option.</p></div>`));
  else { const s = drawScheme(q); if (s) desk.appendChild(sheet(s, { pad: 14, cls: "scheme-sheet" })); }
  for (const box of $$("[data-thumb]", main)) thumbObserver.observe(box);
}

// ---------- practice ----------
function renderPractice(main) {
  const P = state.practice;
  if (P.i >= P.set.length) return renderPracticeDone(main);
  const id = P.set[P.i], e = BY_ID[id], q = Q[id];
  const steps = P.set.map((qid, k) => {
    const st = k === P.i ? "current" : BY_ID[qid].type === "mcq" ? (P.checked[qid] ? (P.chosen[qid] === BY_ID[qid].answer ? "right" : "wrong") : "todo")
      : (P.revealed[qid] ? "done" : "todo");
    return `<button class="step" data-act="step" data-i="${k}" data-state="${st}" aria-label="Question ${k + 1}"><span>${k + 1}</span></button>`;
  }).join("");
  main.innerHTML = `<div class="practice" data-unit="${e.unit}">
    <header class="practice-head">
      <div class="titles"><p class="eyebrow">Practice · Mixed set · ${P.set.length} questions</p>
        <h1 class="page-title">Question ${P.i + 1} <span class="muted">of ${P.set.length}</span></h1></div>
      <div class="practice-tools"><button class="btn btn-quiet" data-act="practice-restart">${icon("shuffle")}<span>New set</span></button></div>
    </header>
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${P.set.length}" aria-valuenow="${P.i}"><i style="width:${(P.i / P.set.length) * 100}%"></i></div>
    <div class="steps">${steps}</div>
    <div class="practice-meta"><span class="tag tag-unit" data-unit="${e.unit}"><i class="dot"></i>${esc(UNIT_SHORT[e.unit])}</span><span>${esc(shortLabel(e))}</span><span>${e.marks} mark${e.marks > 1 ? "s" : ""}</span></div>
    <div class="desk" id="desk"></div>
    <section class="answer-panel" id="answer"></section>
    <footer class="practice-nav">
      <button class="btn" data-act="practice-prev" ${P.i ? "" : "disabled"}>${icon("left")}<span>Previous</span></button>
      <button class="btn btn-primary" data-act="practice-next"><span>${P.i === P.set.length - 1 ? "Finish" : "Next question"}</span>${icon("right")}</button>
    </footer>
  </div>`;
  $("#desk", main).appendChild(sheet(drawQuestion(q)));
  renderAnswer();
}

function renderAnswer() {
  const P = state.practice, id = P.set[P.i], e = BY_ID[id], q = Q[id], box = $("#answer");
  if (e.type === "mcq") {
    const chosen = P.chosen[id], checked = P.checked[id];
    box.innerHTML = `<h2 class="answer-title">Your answer</h2>
      <div class="bubbles" role="radiogroup" aria-label="Options">${["A", "B", "C", "D", "E"].map(k => {
        const st = checked ? (k === e.answer ? "right" : k === chosen ? "wrong" : "") : "";
        return `<button class="bubble" role="radio" data-act="choose" data-v="${k}" aria-checked="${chosen === k}" data-state="${st}" ${checked ? "disabled" : ""}><span>${k}</span></button>`;
      }).join("")}</div>
      ${checked ? `<div class="result" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}<div><b>${chosen === e.answer ? "Correct" : "Not quite"}</b><span>The answer is ${e.answer}.</span></div></div>`
        : `<div class="answer-row"><button class="btn btn-primary" data-act="check" ${chosen ? "" : "disabled"}>Check answer</button>
           <span class="kbd-hint"><kbd>A</kbd>–<kbd>E</kbd> choose <kbd>Enter</kbd> check</span></div>`}`;
    return;
  }
  if (!P.revealed[id]) {
    box.innerHTML = `<h2 class="answer-title">When you have an answer</h2>
      <p class="answer-note">Work it out on paper, then compare with the marking scheme.</p>
      <button class="btn btn-primary" data-act="reveal">${icon("eye")}<span>Show marking scheme</span></button>`;
    return;
  }
  const parts = leafParts(q), m = P.marks[id] ||= {};
  const total = parts.reduce((s, p) => s + (m[p.label] || 0), 0);
  box.innerHTML = `<h2 class="answer-title">Marking scheme</h2><div class="desk" id="scheme-desk"></div>
    <div class="selfmark"><h3 class="selfmark-title">Your marks</h3>
      ${parts.map(p => `<div class="selfmark-row"><span class="part-label">${label(p.label)}</span>
        <div class="stepper" role="group" aria-label="Marks for ${label(p.label)}">
          <button class="iconbtn" data-act="mark" data-part="${p.label}" data-d="-1" aria-label="One fewer" ${m[p.label] ? "" : "disabled"}>${icon("minus")}</button>
          <output>${m[p.label] || 0}</output><span class="of">/ ${p.marks}</span>
          <button class="iconbtn" data-act="mark" data-part="${p.label}" data-d="1" aria-label="One more" ${(m[p.label] || 0) < p.marks ? "" : "disabled"}>${icon("plus")}</button>
        </div></div>`).join("")}
      <div class="selfmark-total"><span>Total</span><b>${total}</b><span class="of">/ ${q.marks}</span></div>
    </div>`;
  const s = drawScheme(q);
  if (s) $("#scheme-desk", box).appendChild(sheet(s, { pad: 14, cls: "scheme-sheet" }));
  fit(box);
}

function renderPracticeDone(main) {
  const P = state.practice;
  const mcq = P.set.filter(id => BY_ID[id].type === "mcq"), written = P.set.filter(id => BY_ID[id].type === "written");
  const right = mcq.filter(id => P.chosen[id] === BY_ID[id].answer).length;
  const got = written.reduce((s, id) => s + Object.values(P.marks[id] || {}).reduce((a, b) => a + b, 0), 0);
  const of = written.reduce((s, id) => s + BY_ID[id].marks, 0);
  main.innerHTML = `<div class="practice practice-done">
    <header class="practice-head"><div class="titles"><p class="eyebrow">Practice · Mixed set</p><h1 class="page-title">Set finished</h1></div></header>
    <div class="stats">
      <div class="stat"><span class="stat-label">Multiple choice</span><span class="stat-value">${right}<small>/ ${mcq.length}</small></span><span class="stat-note">correct</span></div>
      <div class="stat"><span class="stat-label">Written</span><span class="stat-value">${got}<small>/ ${of}</small></span><span class="stat-note">marks, as you marked them</span></div>
      <div class="stat"><span class="stat-label">Questions</span><span class="stat-value">${P.set.length}</span><span class="stat-note">${P.set.filter(id => P.checked[id] || P.revealed[id]).length} answered</span></div>
    </div>
    <div class="practice-nav"><button class="btn" data-act="step" data-i="0">${icon("left")}<span>Back to question 1</span></button>
      <button class="btn btn-primary" data-act="practice-restart">${icon("shuffle")}<span>Start a new set</span></button></div>
  </div>`;
}

// ---------- paper builder ----------
// The paper as A4 pages, at a glance: Section 1 the multiple-choice questions, Section 2 the written ones with their
// exam answer space; the number, labels and marks in the booklet's places.
function paperItems() {
  const ids = state.basket.filter(id => BY_ID[id]);
  const mcq = ids.filter(id => BY_ID[id].type === "mcq"), written = ids.filter(id => BY_ID[id].type === "written");
  return { mcq, written, all: [...mcq, ...written] };
}

function paginate() {
  const { mcq, written, all } = paperItems();
  const top = PAGE.m + 6, bottom = PAGE.h - PAGE.m - 18, colW = PAGE.w - 2 * PAGE.m;
  const pages = [];
  let page = null, y = 0;
  const newPage = written => { page = { blocks: [], written }; pages.push(page); y = top + (written ? 14 : 0); };
  const put = (el, h, opts = {}) => {
    if (!page || (y + h > bottom && y > top + 20)) newPage(opts.written ?? page?.written);
    page.blocks.push({ el, y, h, ...opts });
    y += h;
  };
  const heading = (title, marks) => {
    const el = html(`<div class="pg-section"><b>SECTION ${title} — ${marks} marks</b><span>Attempt ALL questions</span></div>`).firstChild;
    put(el, 40);
  };
  let n = 0;
  const place = (id, written) => {
    const q = Q[id], num = ++n, item = all.indexOf(id);
    addMaths(q.maths);
    const left = Math.min(0, ...orderedPieces(q).map(([, p]) => p.x0 || 0));
    for (const [key, piece] of orderedPieces(q)) {
      const el = renderPiece(fillSlots(q, piece, num), q.style, { fill: true });
      const x0 = Math.min(0, piece.x0 || 0);
      Object.assign(el.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`, marginLeft: `${x0 - left}px` });
      put(el, Math.ceil(piece.h) + 8, { item, written });
      const part = (q.parts || []).find(p => p.label === key);
      if (written && part?.marks != null && part.space) put(null, Math.min(part.space, 260), { item, written, space: true });
    }
    if (!written) y += 14;
  };
  if (mcq.length) { newPage(false); heading(1, mcq.length); mcq.forEach(id => place(id, false)); }
  if (written.length) {
    newPage(true);
    heading(2, written.reduce((s, id) => s + BY_ID[id].marks, 0));
    written.forEach(id => place(id, true));
  }
  return pages;
}

function renderBuild(main) {
  const { mcq, written, all } = paperItems();
  const marks = all.reduce((s, id) => s + BY_ID[id].marks, 0);
  const pages = all.length ? paginate() : [];
  const row = (id, k) => {
    const e = BY_ID[id];
    return `<div class="crow" data-act="select" data-i="${k}" aria-current="${state.selected === k}" data-unit="${e.unit}">
      <span class="grip" aria-hidden="true">${icon("grip")}</span><span class="cnum">${k + 1}</span>
      <span class="ctext"><b>${esc(shortLabel(e))}</b><span>${esc(e.summary_clean)}</span></span><span class="cmarks">${e.marks}</span>
      <span class="cmove"><button class="iconbtn" data-act="move" data-i="${k}" data-d="-1" aria-label="Move up" ${k === 0 || (k === mcq.length && written.length) ? "disabled" : ""}>${icon("up")}</button>
        <button class="iconbtn" data-act="move" data-i="${k}" data-d="1" aria-label="Move down" ${k === all.length - 1 || k === mcq.length - 1 ? "disabled" : ""}>${icon("down")}</button>
        <button class="iconbtn" data-act="remove" data-id="${id}" aria-label="Remove">${icon("trash")}</button></span></div>`;
  };
  const byUnit = UNITS.map(u => [u, all.filter(id => BY_ID[id].unit === u).reduce((s, id) => s + BY_ID[id].marks, 0)]).filter(([, m]) => m);
  main.innerHTML = `<div class="builder">
    <header class="builder-bar">
      <div class="titles"><label class="sr" for="paper-title">Paper title</label>
        <input class="paper-title" id="paper-title" value="Class test: waves and electricity">
        <p class="builder-stats"><span><b>${all.length}</b> questions</span><span><b>${marks}</b> marks</span><span><b>${pages.length}</b> pages</span></p></div>
      <div class="builder-tools">
        <button class="btn" data-act="layout">${icon("sliders")}<span>Layout</span></button>
        <button class="btn" data-act="todo" data-msg="The marking scheme beside the pages comes with the builder's round.">${icon("book")}<span>Marking scheme</span></button>
        <button class="btn btn-primary" data-act="todo" data-msg="PDF export is not part of the style round.">${icon("download")}<span>Export PDF</span></button>
      </div>
    </header>
    <div class="builder-body">
      <aside class="contents" aria-label="Contents">
        <h2 class="panel-title">Contents</h2>
        ${mcq.length ? `<h3 class="contents-sec">Section 1 <span>${mcq.length} marks</span></h3>${mcq.map((id, k) => row(id, k)).join("")}` : ""}
        ${written.length ? `<h3 class="contents-sec">Section 2 <span>${written.reduce((s, id) => s + BY_ID[id].marks, 0)} marks</span></h3>${written.map((id, k) => row(id, mcq.length + k)).join("")}` : ""}
        ${all.length ? "" : `<p class="panel-note">The paper is empty. Add questions from Browse.</p>`}
        <button class="btn btn-quiet btn-block" data-go="browse">${icon("plus")}<span>Add questions</span></button>
        ${byUnit.length ? `<h3 class="contents-sec">Marks by unit</h3><div class="unitbars">${byUnit.map(([u, m]) => `<div class="unitbar" data-unit="${u}"><span>${UNIT_SHORT[u]}</span><b>${m}</b><i style="width:${(m / marks) * 100}%"></i></div>`).join("")}</div>` : ""}
      </aside>
      <div class="canvas" id="canvas"></div>
    </div>
  </div>`;
  const canvas = $("#canvas", main);
  pages.forEach((pg, k) => {
    const sheetEl = document.createElement("div");
    sheetEl.className = "a4";
    Object.assign(sheetEl.style, { width: `${PAGE.w}px`, height: `${PAGE.h}px` });
    for (const b of pg.blocks) {
      if (!b.el) continue;
      const wrap = document.createElement("div");
      wrap.className = "pg-block";
      if (b.item != null) { wrap.dataset.item = b.item; if (b.item === state.selected) wrap.classList.add("selected"); }
      Object.assign(wrap.style, { left: `${PAGE.m}px`, top: `${b.y}px`, width: `${PAGE.w - 2 * PAGE.m}px` });
      wrap.appendChild(b.el);
      sheetEl.appendChild(wrap);
    }
    // a selected question's outline spans its blocks on the page
    const sel = pg.blocks.filter(b => b.item === state.selected);
    if (sel.length) {
      const y0 = sel[0].y - 4, last = sel[sel.length - 1], y1 = last.y + last.h;
      sheetEl.appendChild(html(`<div class="pg-selection" style="top:${y0}px;height:${Math.max(24, y1 - y0 + 4)}px;left:${PAGE.m - 8}px;width:${PAGE.w - 2 * PAGE.m + 16}px"></div>`));
    }
    if (pg.written) sheetEl.appendChild(html(`<div class="pg-marks">MARKS</div>`));
    sheetEl.appendChild(html(`<div class="pg-num">page ${String(k + 1).padStart(2, "0")}</div>`));
    if (k < pages.length - 1) sheetEl.appendChild(html(`<div class="pg-turn">[Turn over</div>`));
    const s = sheet({ el: sheetEl, w: PAGE.w }, { pad: 0, pref: 1.15, cls: "page-sheet" });
    s.dataset.page = k + 1;
    canvas.appendChild(s);
  });
  if (!pages.length) canvas.innerHTML = `<div class="empty"><h2>No questions yet</h2><p>Questions you add in Browse appear here as pages.</p><button class="btn btn-primary" data-go="browse">Browse questions</button></div>`;
}

// ---------- my questions ----------
function renderMine(main) {
  main.innerHTML = `<div class="mine">
    <div class="results-head"><div class="titles"><h1 class="page-title">My questions</h1><p class="page-sub">Kept in this browser. Export them to keep a copy.</p></div>
      <div class="results-tools"><button class="btn" data-act="todo" data-msg="Import comes with the My questions round.">${icon("download")}<span>Import</span></button>
      <button class="btn btn-primary" data-act="edit">${icon("plus")}<span>New question</span></button></div></div>
    <div class="empty empty-big">
      <div class="empty-art" aria-hidden="true">${icon("edit")}</div>
      <h2>No questions of your own yet</h2>
      <p>Edit any question in the bank and your copy is saved here. The original stays as it is.</p>
      <div class="empty-actions"><button class="btn btn-primary" data-go="browse">Browse questions</button><button class="btn" data-act="edit">Start a blank question</button></div>
    </div>
  </div>`;
}

// ---------- the style kit ----------
const TOKENS = [["--bg", "Background"], ["--surface", "Surface"], ["--surface-2", "Raised / hover"], ["--ink", "Text"], ["--ink-2", "Secondary text"],
                ["--line", "Lines"], ["--accent", "Accent"], ["--accent-soft", "Accent tint"], ["--desk", "Behind the paper"], ["--paper", "Paper"],
                ["--ok", "Correct"], ["--bad", "Wrong"], ["--warn", "Warning"]];
function renderKit(main) {
  const m = CONCEPTS.meta[state.concept];
  main.innerHTML = `<div class="kit">
    <div class="results-head"><div class="titles"><p class="eyebrow">Style kit</p><h1 class="page-title">${esc(m.name)}</h1><p class="page-sub">${esc(m.idea)}</p></div></div>
    <section class="kit-sec"><h2 class="section-title">Colour</h2>
      <div class="swatches">${TOKENS.map(([t, l]) => `<div class="swatch"><i style="background:var(${t})"></i><b>${l}</b><code data-token="${t}"></code></div>`).join("")}</div>
      <h3 class="kit-sub">Units</h3>
      <div class="swatches">${UNITS.map(u => `<div class="swatch" data-unit="${u}"><i class="unit-swatch"></i><b>${esc(T.units[u])}</b><code data-token="--u-${u.toLowerCase()}"></code></div>`).join("")}</div>
    </section>
    <section class="kit-sec"><h2 class="section-title">Type</h2>
      <div class="type-specimens">
        <div><span class="kit-label">Page title</span><p class="page-title">Gravitation and the expanding Universe</p></div>
        <div><span class="kit-label">Section title</span><p class="section-title">Relationships used</p></div>
        <div><span class="kit-label">Body</span><p class="kit-body">Light from a distant quasar is redshifted. The marking scheme gives one mark for the relationship and one for substituting the wavelengths.</p></div>
        <div><span class="kit-label">Label</span><p class="fgroup-title">Kind of question</p></div>
        <div><span class="kit-label">Data</span><p class="kit-data">2026 P2 Q3 · 11 marks · z = 0.159</p></div>
        <div><span class="kit-label">Question text: sqa-font as printed, never restyled</span><div class="kit-paper" id="kit-paper"></div></div>
      </div>
    </section>
    <section class="kit-sec"><h2 class="section-title">Controls</h2>
      <div class="kit-row"><button class="btn btn-primary">${icon("plus")}<span>Add to paper</span></button><button class="btn">${icon("edit")}<span>Edit a copy</span></button><button class="btn btn-quiet">${icon("practice")}<span>Practise</span></button><button class="btn btn-danger">${icon("trash")}<span>Delete</span></button><button class="btn" disabled>Disabled</button><button class="btn-link">Text link</button></div>
      <div class="kit-row"><button class="btn btn-primary btn-sm">Small</button><button class="btn btn-sm">Small</button><button class="iconbtn" aria-label="More">${icon("more")}</button><button class="iconbtn" aria-label="Zoom in">${icon("zoomin")}</button></div>
      <div class="kit-row"><div class="seg" role="group"><button aria-pressed="true">All</button><button aria-pressed="false">Multiple choice</button><button aria-pressed="false">Written</button></div>
        <div class="tabs" role="tablist"><button role="tab" aria-selected="true">Question</button><button role="tab" aria-selected="false">Marking scheme</button></div></div>
      <div class="kit-row"><div class="chips"><button class="chip" aria-pressed="true">Calculation<span class="count">4</span></button><button class="chip" aria-pressed="false">Recall<span class="count">3</span></button><button class="chip chip-active">Electricity${icon("x")}</button></div></div>
      <div class="kit-row kit-fields"><label class="search-field">${icon("search")}<input type="search" placeholder="Search questions"></label>
        <label class="select">${icon("down", "select-caret")}<select><option>Newest first</option><option>Oldest first</option></select></label>
        <label class="check"><input type="checkbox" checked><span class="check-box">${icon("check")}</span><span class="check-label">Our Dynamic Universe</span><span class="count">6</span></label>
        <label class="switch"><input type="checkbox" checked><span class="switch-track"><i></i></span><span>Answer space</span></label></div>
      <div class="kit-row"><div class="bubbles"><button class="bubble" aria-checked="false"><span>A</span></button><button class="bubble" aria-checked="true"><span>B</span></button><button class="bubble" data-state="right"><span>C</span></button><button class="bubble" data-state="wrong"><span>D</span></button><button class="bubble"><span>E</span></button></div>
        <div class="stepper"><button class="iconbtn" aria-label="One fewer">${icon("minus")}</button><output>2</output><span class="of">/ 3</span><button class="iconbtn" aria-label="One more">${icon("plus")}</button></div></div>
    </section>
    <section class="kit-sec"><h2 class="section-title">Labels and feedback</h2>
      <div class="kit-row">${UNITS.map(u => `<span class="tag tag-unit" data-unit="${u}"><i class="dot"></i>${UNIT_SHORT[u]}</span>`).join("")}<span class="tag">Gravitation</span><span class="tag tag-fam">${icon("layers")}3 versions</span>${[1, 2, 3].map(d => `<span class="diff" data-d="${d}" title="${DIFF_NAMES[d]}"><i></i><i></i><i></i></span>`).join("")}<b class="badge">6</b></div>
      <div class="kit-row"><div class="result" data-ok="true">${icon("check")}<div><b>Correct</b><span>The answer is B.</span></div></div><div class="result" data-ok="false">${icon("x")}<div><b>Not quite</b><span>The answer is C.</span></div></div></div>
      <div class="kit-row"><div class="toast toast-static"><span>Added to paper</span><button class="btn-link">Undo</button></div><button class="btn" data-act="dialog-demo">Open a dialog</button><button class="btn" data-act="toast-demo">Show a toast</button></div>
    </section>
    <section class="kit-sec"><h2 class="section-title">Cards</h2><div class="cards" data-view="grid">${cardHtml(BY_ID.modern_2026_p2_q3)}${cardHtml(BY_ID.modern_2026_p1_q20)}</div></section>
  </div>`;
  const cs = getComputedStyle(document.documentElement);
  for (const c of $$("code[data-token]", main)) c.textContent = cs.getPropertyValue(c.dataset.token).trim();
  const q = Q.modern_2026_p1_q8;
  $("#kit-paper", main).appendChild(sheet(drawQuestion(q, { marks: false })));
  for (const box of $$("[data-thumb]", main)) thumbObserver.observe(box);
}

// ---------- overlays ----------
function toast(msg, undo) {
  const t = html(`<div class="toast" role="status"><span>${esc(msg)}</span>${undo ? `<button class="btn-link">Undo</button>` : ""}</div>`).firstChild;
  if (undo) t.querySelector("button").onclick = () => { undo(); t.remove(); };
  $("#toasts").appendChild(t);
  setTimeout(() => t.classList.add("leaving"), 3200);
  setTimeout(() => t.remove(), 3600);
}

function dialog(title, body, actions = [["Close", "btn-primary", null]]) {
  const layer = $("#layer");
  layer.innerHTML = `<div class="dialog-scrim" data-close="1"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
    <h2 class="dialog-title" id="dlg-title">${esc(title)}</h2><div class="dialog-body">${body}</div>
    <div class="dialog-actions">${actions.map(([l, c], k) => `<button class="btn ${c}" data-dlg="${k}">${esc(l)}</button>`).join("")}</div></div></div>`;
  const close = () => { layer.innerHTML = ""; };
  layer.querySelector(".dialog-scrim").addEventListener("click", ev => {
    if (ev.target.dataset.close) return close();
    const b = ev.target.closest("[data-dlg]");
    if (b) { const fn = actions[+b.dataset.dlg][2]; close(); fn?.(); }
  });
  layer.querySelector("[data-dlg]")?.focus();
}

function about() {
  const m = CONCEPTS.meta[state.concept];
  dialog(`${m.letter} · ${m.name}`, `<p class="about-idea">${esc(m.idea)}</p>
    <dl class="about-list">${m.choices.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <h3 class="about-sub">Look at</h3><ul class="about-look">${m.look.map(l => `<li>${esc(l)}</li>`).join("")}</ul>`);
}

// ---------- routing and actions ----------
function go(page, arg = null) {
  const h = "#" + [state.concept, page, arg].filter(Boolean).join(".");
  if (location.hash === h) route(); else location.hash = h;
}

function route() {
  const [c, page = "browse", arg = null] = location.hash.slice(1).split(".");
  const concept = CONCEPTS.meta[c] ? c : "b";
  if (concept !== state.concept || !$("#concept-css").textContent) setConcept(concept);
  const changed = page !== state.page || arg !== state.arg;
  state.page = page; state.arg = arg;
  if (changed && page !== "question") state.tab = "question";
  render();
  if (changed) window.scrollTo(0, 0);
}

function render() {
  const main = $("#main");
  state.filtersOpen &&= state.page === "browse";
  document.body.classList.toggle("sheet-open", state.filtersOpen);
  ({ browse: renderBrowse, question: m => renderQuestion(m, state.arg), practice: renderPractice, build: renderBuild,
     mine: renderMine, kit: renderKit }[state.page] || renderBrowse)(main);
  setActiveNav();
  updateProtoBar();
  fit(main);
}

function setConcept(c) {
  state.concept = c;
  $("#concept-css").textContent = CONCEPTS.css[c];
  document.documentElement.dataset.concept = c;
  document.documentElement.dataset.shell = CONCEPTS.meta[c].shell || "top";
}

function updateProtoBar() {
  for (const b of $$(".proto-concept")) b.setAttribute("aria-pressed", String(b.dataset.c === state.concept));
  $(".proto-kit").setAttribute("aria-pressed", String(state.page === "kit"));
  const t = document.documentElement.dataset.theme;
  $(".proto-theme span").textContent = t === "dark" ? "Dark" : t === "light" ? "Light" : "Default";
}

function cycleTheme() {
  const root = document.documentElement, t = root.dataset.theme;
  const now = t || getComputedStyle(root).colorScheme;   // (no choice yet: the concept's default, which follows the system or not)
  const next = now === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  updateProtoBar();
  if (state.page === "kit") render();
}

function toggleBasket(id) {
  const had = state.basket.includes(id);
  state.basket = had ? state.basket.filter(x => x !== id) : [...state.basket, id];
  for (const b of $$(`[data-add="${id}"]`)) {
    b.setAttribute("aria-pressed", String(!had));
    b.innerHTML = `${icon(had ? "plus" : "check")}<span>${had ? "Add to paper" : "In paper"}</span>`;
  }
  setActiveNav();
  toast(had ? `Removed ${shortLabel(BY_ID[id])} from the paper` : `Added ${shortLabel(BY_ID[id])} to the paper`, () => toggleBasket(id));
}

document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-go],[data-act],[data-add],[data-seg],[data-chip],[data-unchip]");
  if (!t || t.disabled) return;
  if (t.tagName === "A") ev.preventDefault();
  const d = t.dataset, P = state.practice, f = state.filters;
  if (d.go) return go(d.go, d.arg);
  if (d.add) return toggleBasket(d.add);
  if (d.seg) { f[d.seg] = d.v; return render(); }
  if (d.chip) { const v = d.chip === "diff" ? +d.v : d.v; f[d.chip].has(v) ? f[d.chip].delete(v) : f[d.chip].add(v); return render(); }
  if (d.unchip) {
    const g = d.unchip;
    if (g === "type" || g === "q") f[g] = ""; else f[g].delete(g === "diff" ? +d.v : d.v);
    return render();
  }
  switch (d.act) {
    case "concept": location.hash = "#" + [d.c, state.page, state.arg].filter(Boolean).join("."); return;
    case "kit": return go(state.page === "kit" ? "browse" : "kit");
    case "about": return about();
    case "theme": return cycleTheme();
    case "search": go("browse"); requestAnimationFrame(() => { if (innerWidth < 1024) { state.filtersOpen = true; render(); } $("#f-q")?.focus(); }); return;
    case "open-filters": state.filtersOpen = true; return render();
    case "close-filters": state.filtersOpen = false; return render();
    case "clear-filters": Object.assign(f, { units: new Set(), type: "", kinds: new Set(), diff: new Set(), series: new Set(), q: "" }); return render();
    case "view": state.view = d.v; return render();
    case "tab": state.tab = d.v; return render();
    case "zoom": {
      const k = ZOOMS.indexOf(state.zoom);
      state.zoom = +d.d === 0 ? 1 : ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, k + +d.d))];
      return render();
    }
    case "practise-one": {
      const k = P.set.indexOf(d.id);
      if (k < 0) P.set.splice(P.i, 0, d.id);
      P.i = k < 0 ? P.i : k;
      return go("practice");
    }
    case "edit": return dialog("Editing comes later", `<p>Editing a question makes your own copy, saved in this browser under My questions. The editor is designed in its own rounds after the pages.</p>`);
    case "layout": return dialog("Paper layout", `<div class="dialog-form">
        <label class="switch"><input type="checkbox" checked><span class="switch-track"><i></i></span><span>Exam answer space</span></label>
        <label class="switch"><input type="checkbox" checked><span class="switch-track"><i></i></span><span>Cover page</span></label>
        <label class="switch"><input type="checkbox"><span class="switch-track"><i></i></span><span>Data sheet and relationships sheet</span></label>
        <div class="seg" role="group"><button aria-pressed="true">Number per section</button><button aria-pressed="false">Number throughout</button></div></div>`,
      [["Cancel", "", null], ["Apply", "btn-primary", () => toast("Prototype: layout options are not applied")]]);
    case "todo": return toast(d.msg || "Not part of this prototype");
    case "dialog-demo": return dialog("Remove 2026 P2 Q3?", `<p>It comes out of this paper. Its answer space and page breaks go with it.</p>`, [["Cancel", "", null], ["Remove", "btn-danger", () => toast("Removed (demo)")]]);
    case "toast-demo": return toast("Added 2026 P2 Q3 to the paper", () => {});
    case "choose": P.chosen[P.set[P.i]] = d.v; return renderAnswer();
    case "check": P.checked[P.set[P.i]] = true; return render();
    case "reveal": P.revealed[P.set[P.i]] = true; return render();
    case "mark": {
      const id = P.set[P.i], m = P.marks[id] ||= {}, part = leafParts(Q[id]).find(p => p.label === d.part);
      m[d.part] = Math.max(0, Math.min(part.marks, (m[d.part] || 0) + +d.d));
      return renderAnswer();
    }
    case "step": P.i = +d.i; return render();
    case "practice-prev": P.i = Math.max(0, P.i - 1); render(); return window.scrollTo(0, 0);
    case "practice-next": P.i += 1; render(); return window.scrollTo(0, 0);
    case "practice-restart": Object.assign(P, { i: 0, chosen: {}, checked: {}, revealed: {}, marks: {} }); P.set.sort(() => Math.random() - 0.5); return render();
    case "select": {
      if (ev.target.closest(".cmove")) return;
      state.selected = +d.i;
      render();
      $(`.pg-block[data-item="${state.selected}"]`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      return;
    }
    case "move": {
      const { all } = paperItems(), i = +d.i, j = i + +d.d;
      const a = state.basket.indexOf(all[i]), b = state.basket.indexOf(all[j]);
      [state.basket[a], state.basket[b]] = [state.basket[b], state.basket[a]];
      state.selected = j;
      return render();
    }
    case "remove": return toggleBasket(d.id) || render();
  }
});

document.addEventListener("input", ev => {
  if (ev.target.id === "f-q") {
    state.filters.q = ev.target.value.trim();
    const pos = ev.target.selectionStart;
    render();
    const inp = $("#f-q");
    inp.focus(); inp.setSelectionRange(pos, pos);
  }
});
document.addEventListener("change", ev => {
  const t = ev.target;
  if (t.dataset.f) { const s = state.filters[t.dataset.f]; t.checked ? s.add(t.value) : s.delete(t.value); render(); }
  if (t.id === "sort") { state.sort = t.value; render(); }
});
document.addEventListener("keydown", ev => {
  const P = state.practice, id = P.set[P.i];
  if (state.page === "practice" && BY_ID[id]?.type === "mcq" && !P.checked[id] && !ev.target.closest("input, select, textarea")
      && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
    const k = ev.key.toUpperCase();
    if ("ABCDE".includes(k) && k.length === 1) { P.chosen[id] = k; renderAnswer(); return; }
    if (ev.key === "Enter" && P.chosen[id] && !ev.target.closest("button")) { P.checked[id] = true; render(); return; }
  }
  if (ev.key === "Escape") { if ($("#layer").innerHTML) $("#layer").innerHTML = ""; else if (state.filtersOpen) { state.filtersOpen = false; render(); } }
});

// ---------- start ----------
async function start() {
  setMetrics(DATA.metrics);
  for (const w of ["normal", "bold"]) for (const s of ["normal", "italic"]) await document.fonts.load(`${s} ${w} 11px "sqa-font"`);
  $("#proto").innerHTML = `<span class="proto-title">Round 1b · variants of B · pages are placeholders</span>
    <div class="proto-concepts" role="group" aria-label="Concept">${Object.entries(CONCEPTS.meta).map(([c, m]) =>
      `<button class="proto-concept" data-act="concept" data-c="${c}" aria-pressed="false"><b>${m.letter}</b><span>${esc(m.name)}</span></button>`).join("")}</div>
    <span class="proto-gap"></span>
    <button class="proto-btn proto-kit" data-act="kit" aria-pressed="false">Style kit</button>
    <button class="proto-btn proto-theme" data-act="theme"><span>System</span></button>
    <button class="proto-btn" data-act="about">${icon("info")}<span>About</span></button>`;
  shell();
  let width = 0;                                         // (refit on a width change only: a zoom changes the height)
  new ResizeObserver(([en]) => { if (Math.abs(en.contentRect.width - width) > 1) { width = en.contentRect.width; fit($("#main")); } }).observe($("#main"));
  addEventListener("hashchange", route);
  route();
}
start();
