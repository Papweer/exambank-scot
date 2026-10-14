// The design lab: one small clickable site (Browse, a question, Practice, the paper builder, saved papers, My
// questions, a kit of every component) drawn from real questions with the rendering core, in the structure decided in
// the structure round (structure.css), with the navigation bar of round 2 (nav.js, nav.css) and the page in its
// design round (now Browse: browse.js, browse.css), whose open questions are options (options.json) switched in the
// panel at the right. The other pages are placeholders. The course index is inlined by build.py (DATA, CORE,
// OPTIONS); the questions come one paper at a time (build/data/<paper>.json). nav.js and browse.js follow this.
"use strict";
const { setMetrics } = CORE.fontmetrics;
const { addMaths } = CORE.maths;
const { renderPiece } = CORE.piece;
const { renderScheme } = CORE.scheme;

const T = DATA.taxonomy;
const ENTRIES = DATA.index;
const BY_ID = Object.fromEntries(ENTRIES.map(e => [e.id, e]));
const Q = {};                                              // full questions, as their papers load (need)
const PRINT = 4 / 3;                                       // CSS px per pt: a question at its printed size
const ZOOMS = [0.75, 0.875, 1, 1.125, 1.25, 1.5, 1.75, 2]; // of the printed size
const PAGE = { w: 595.28, h: 841.89, m: 36 };
const UNITS = ["ODU", "PW", "ELEC", "SKILLS", "OFF"];
const UNIT_SHORT = { ODU: "Dynamic Universe", PW: "Particles & Waves", ELEC: "Electricity", SKILLS: "Skills", OFF: "Off-spec" };
const KIND_NAMES = { recall: "Recall", formula: "Use a relationship", graph: "Graph", calculation: "Calculation",
                     explanation: "Explanation", experimental: "Experimental", open: "Open-ended" };
const SERIES = ["current", "cfe", "revised", "old"];
const SERIES_SHORT = { current: "H 2019–", cfe: "CfE H 2015–18", revised: "Revised H", old: "Old H" };
const hashOf = s => { let h = 2166136261; for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619); return h >>> 0; };
const sampleOne = (id, key, values) => values[hashOf(`${id}|${key}`) % values.length];          // (sample data until the metadata exists)
const GRADE_NAMES = { c: "Grade C", a: "Grade A" };      // the grade a question is aimed at (A if any part is): sample data for now
const gradeOf = e => sampleOne(e.id, "grade", { 1: ["c", "c", "c", "a"], 2: ["c", "c", "a"], 3: ["a", "a", "c"] }[e.difficulty]);
const PAGES = [["browse", "Browse", "Browse"], ["practice", "Practice", "Practice"], ["build", "Paper builder", "Paper"],
               ["papers", "Saved papers", "Saved"], ["mine", "My questions", "Mine"], ["library", "My library", "Library"]];
const PAGE_NOTES = { browse: "Find questions by topic, type and paper", practice: "Work through questions, then check the scheme",
                     build: "Put questions together into a paper", papers: "Papers kept in this browser", mine: "Questions you have edited",
                     library: "Your saved papers and your own questions" };
const SAVED = [["Class test: waves and electricity", 6, 34, "14 Oct"], ["Prelim practice, Paper 1", 25, 25, "9 Oct"],
               ["Our Dynamic Universe homework", 4, 21, "2 Oct"], ["Uncertainties starter", 3, 7, "28 Sep"]];

const AXES = OPTIONS.axes;
const PRESETS = OPTIONS.presets;
const STORE = "qb-browse-lab";

const state = {
  page: "browse", arg: null, lab: { ...PRESETS[0]?.values }, optsOpen: false, mode: "desktop",
  course: { level: "higher", subject: "Physics" }, starred: new Set(["higher|Physics", "n5|Physics"]), cpLevel: null, cpStarEdit: false,
  popAnchor: null, libTab: "papers",
  optsW: 340,
  zoom: 1, tab: "question",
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
  if (s === "current") return `${y} Paper ${e.source.section.slice(1)} · Question ${n}`;
  return `${{ cfe: "CfE", revised: "Revised Higher", old: "Old Higher" }[s]} ${y} · Question ${n}`;
}
const topicName = t => T.topics[t] || t;
const shortTopic = t => topicName(t).split(/[:;]/)[0];
const label = key => key.split(".").map(k => `(${k})`).join("");
const leafParts = q => (q.parts || []).filter(p => p.marks != null);
const marksOf = ids => ids.reduce((s, id) => s + BY_ID[id].marks, 0);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

const ICONS = {
  browse: '<path d="M4 5h9M4 10h6M4 15h5"/><circle cx="15.5" cy="14.5" r="4"/><path d="m18.5 17.5 3 3"/>',
  practice: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  build: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 16h6"/>',
  papers: '<path d="M8 3.5h8l3 3v11H8z"/><path d="M5 7v13.5h11"/>',
  mine: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>', right: '<path d="m9.5 6 6 6-6 6"/>', down: '<path d="m6 9.5 6 6 6-6"/>', up: '<path d="m6 14.5 6-6 6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.3s-.5-.8-.5-1.3c0-1 .8-1.7 1.8-1.7h2a3.9 3.9 0 0 0 3.9-3.9c0-3.9-3.8-7.1-8.5-7.1z"/><circle cx="7.8" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="10.5" cy="7.3" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="7.6" r="1.1" fill="currentColor" stroke="none"/>',
  monitor: '<rect x="3.5" y="4.5" width="17" height="11" rx="1.5"/><path d="M9 19.5h6M12 15.5v4"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  zoomin: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5M11 8.5v5"/>',
  zoomout: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  grip: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></g>',
  more: '<g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></g>',
  download: '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15V4m-4.5 4.5L12 4l4.5 4.5M5 19.5h14"/>',
  shuffle: '<path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.5M14 9.5c.9-1.4 1.6-2.5 2.6-2.5H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9"/>',
  wave: '<path d="M2.5 12c1.6-5 3.2-5 4.8 0s3.2 5 4.8 0 3.2-5 4.8 0 2.4 3.6 4.6 2"/>',
  star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  starfill: '<path fill="currentColor" d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  select: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>',
  library: '<path d="M5 4.5h3.5v15H5zM10.25 4.5h3.5v15h-3.5z"/><path d="m15.4 5.6 3.3-.9 3.1 14.4-3.3.9z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.5M12 16.8v.4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.4"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H19v14H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H19"/>',
};
const icon = (name, cls = "") => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
// a button: kind "" (other actions), "primary" (the page's main one), "ghost" (least), "danger"
const btn = (text, ic, { kind = "", attrs = "", sm = false } = {}) =>
  `<button class="btn ${kind}${sm ? " sm" : ""}" title="${esc(text)}" ${attrs}>${ic ? icon(ic) : ""}<span class="lbl">${esc(text)}</span></button>`;
const iconbtn = (ic, text, attrs = "", cls = "") => `<button class="iconbtn ${cls}" aria-label="${esc(text)}" title="${esc(text)}" ${attrs}>${icon(ic)}</button>`;

// ---------- loading: a paper's file holds its questions in full and their drawings ----------
const paperLoads = new Map();
function loadPaper(paper) {
  if (!paperLoads.has(paper)) paperLoads.set(paper, fetch(`data/${paper}.json`).then(r => { if (!r.ok) throw new Error(`${paper}: ${r.status}`); return r.json(); })
    .then(({ questions, figs }) => {
      const urls = {};
      for (const [src, v] of Object.entries(figs)) urls[src] = v.startsWith("data:") ? v : URL.createObjectURL(new Blob([v], { type: "image/svg+xml" }));
      const point = o => {                              // (each drawing at its object URL)
        if (Array.isArray(o)) o.forEach(point);
        else if (o && typeof o === "object") { if (o.t === "img" && urls[o.src]) o.src = urls[o.src]; for (const k in o) if (o[k] && typeof o[k] === "object") point(o[k]); }
      };
      for (const [id, q] of Object.entries(questions)) { point(q.pieces); point(q.ms); Q[id] = q; }
    }).catch(err => { paperLoads.delete(paper); throw err; }));
  return paperLoads.get(paper);
}
const need = ids => Promise.all([...new Set(ids.filter(id => BY_ID[id] && !Q[id]).map(id => BY_ID[id].source.paper))].map(loadPaper));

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
  let w = 0, h = 0;
  for (const [, piece] of pieces) {
    const p = renderPiece(fillSlots(q, piece, num, { marks }), q.style, { fill: true });
    const x0 = Math.min(0, piece.x0 || 0);
    Object.assign(p.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`,
                             marginLeft: `${x0 - left}px`, marginBottom: `${gap}px` });
    el.appendChild(p);
    w = Math.max(w, piece.w - left + 8);                 // (the marks reach a little past the column)
    h += Math.ceil(piece.h) + gap;
  }
  el.style.width = `${w}px`;
  return { el, w, h };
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
    s.firstChild.style.zoom = Math.max(0.2, Math.min(pref, avail / f.w));
  }
}

// thumbnails drawn when they come into view (their paper loaded first), kept for the next render; a box fits its
// question to its width (the top shows), or whole (data-whole: the question scaled to fit the box)
const thumbs = new Map();
const thumbObserver = new IntersectionObserver(entries => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    const box = en.target, id = box.dataset.thumb;
    thumbObserver.unobserve(box);
    need([id]).then(() => {
      if (!box.isConnected) return;
      const key = `${id}|${box.dataset.whole ? "whole" : "top"}`;
      let s = thumbs.get(key);
      if (!s || s.isConnected) {
        const d = drawQuestion(Q[id], { marks: false });
        s = sheet(d, { pad: 16, pref: 99, cls: "thumb-sheet" });
        s._h = d.h + 32;
        thumbs.set(key, s);
      }
      box.appendChild(s);
      fitThumb(box);
    }, () => { box.textContent = "Could not load"; });
  }
}, { rootMargin: "400px" });
function fitThumb(box) {
  const s = box.firstElementChild;
  if (!s?._fit) return;
  if (!box.dataset.whole) return fit(box);
  const cs = getComputedStyle(box);
  const w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  s.firstChild.style.zoom = Math.max(0.1, Math.min(w / s._fit.w, h / s._h));
}
const observeThumbs = root => { for (const box of $$("[data-thumb]", root)) thumbObserver.observe(box); };

const resizeObs = new ResizeObserver(([en]) => {                 // (refit on a width change only: a zoom changes the height)
  if (Math.abs(en.contentRect.width - resizeObs.width) > 1) { resizeObs.width = en.contentRect.width; fit($("#main")); }
});
const modeObs = new ResizeObserver(([en]) => {
  const mode = MODES.find(([min]) => en.contentRect.width >= min)[1];
  if (mode !== state.mode) { state.mode = mode; closePop(); navbar(); } else { measureNav(); showWidth(en.contentRect.width); }
});

function shell() {
  $("#app").innerHTML = `<header class="navbar" id="navbar"></header><main class="main" id="main"></main><nav class="bottomnav" id="bottomnav" aria-label="Main" hidden></nav>
    <div class="toasts" id="toasts" aria-live="polite"></div><div id="layer"></div>`;
  resizeObs.observe($("#main"));
  modeObs.observe($("#app"));
}

// ---------- page parts ----------
function pagehead(title, sub, actions = "", { crumb = null, titleHtml = null } = {}) {
  return `<header class="pagehead">
    ${crumb ? `<a class="crumb" href="#" data-go="${crumb[0]}">${icon("left")}<span>${esc(crumb[1])}</span></a>` : ""}
    <div class="ph-text">${titleHtml || `<h1 class="ph-title">${esc(title)}</h1>`}${sub ? `<p class="ph-sub">${sub}</p>` : ""}</div>
    <div class="ph-actions">${actions}</div></header>`;
}
const panel = (title, body, { actions = "", cls = "", flush = false } = {}) =>
  `<section class="panel ${cls}">${title ? `<div class="panel-head"><h2 class="panel-title">${title}</h2>${actions}</div>` : ""}<div class="panel-body${flush ? " flush" : ""}">${body}</div></section>`;
const tabs = (items, current, act, cls = "") =>
  `<div class="tabs ${cls}" role="tablist">${items.map(([v, l, ic, title]) => `<button role="tab" data-act="${act}" data-v="${v}" aria-selected="${String(current === v)}" title="${esc(title || l.replace(/<[^>]+>/g, ""))}">${ic ? icon(ic) : ""}<span class="lbl">${l}</span></button>`).join("")}</div>`;
const gradeTag = e => `<span class="tag grade" data-g="${gradeOf(e)}" title="Aimed at ${GRADE_NAMES[gradeOf(e)].toLowerCase()} (sample data)">${GRADE_NAMES[gradeOf(e)]}</span>`;
const unitTag = (u, long = false) => `<span class="tag unit" data-unit="${u}"><i class="dot"></i>${esc(long ? T.units[u] : UNIT_SHORT[u])}</span>`;
const addBtn = (id, { kind = "", sm = false } = {}) => {
  const inPaper = state.basket.includes(id);
  return `<button class="btn ${kind}${sm ? " sm" : ""} add" data-add="${id}" aria-pressed="${inPaper}" title="${inPaper ? "In paper" : "Add to paper"}">${icon(inPaper ? "check" : "plus")}<span class="lbl">${inPaper ? "In paper" : "Add to paper"}</span></button>`;
};

// ---------- a question ----------
function renderQuestion(main, id) {
  const e = BY_ID[id], q = Q[id];
  if (!e) return go("browse");
  const parts = leafParts(q), tab = state.tab;
  const actions = `${btn("Edit a copy", "edit", { attrs: 'data-act="edit"' })}${btn("Practise", "practice", { attrs: `data-act="practise-one" data-id="${id}"` })}${addBtn(id, { kind: "primary" })}`;
  const details = `<dl class="details">
      <div><dt>Unit</dt><dd>${unitTag(e.unit, true)}</dd></div>
      <div><dt>Topic</dt><dd>${esc(shortTopic(e.topics[0]))}</dd></div>
      <div><dt>Marks</dt><dd>${e.marks}</dd></div>
      <div><dt>Type</dt><dd>${e.type === "mcq" ? "Multiple choice" : "Written"}</dd></div>
      <div><dt>Kind</dt><dd>${KIND_NAMES[e.kind]}</dd></div>
      <div><dt>Aimed at</dt><dd>${GRADE_NAMES[gradeOf(e)]}</dd></div></dl>`;
  const partsBody = `<table class="dtable"><thead><tr><th>Part</th><th>Topic</th><th class="num">Marks</th></tr></thead><tbody>
      ${parts.map(p => `<tr><td>${label(p.label)}</td><td>${esc(shortTopic(p.meta?.topic || "") || "—")}</td><td class="num">${p.marks}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td colspan="2">Total</td><td class="num">${q.marks}</td></tr></tfoot></table>`;
  main.innerHTML = `${pagehead(longLabel(e), `${esc(T.units[e.unit])} · ${esc(topicName(e.topics[0]))}`, actions, { crumb: ["browse", "Browse"] })}
    <div class="layout side-right">
      <section class="qmain">
        <div class="qbar">${tabs([["question", "Question"], ["scheme", q.type === "mcq" ? "Answer" : "Marking scheme"]], tab, "tab")}
          <div class="zoom" role="group" aria-label="Zoom">${iconbtn("zoomout", "Smaller", 'data-act="zoom" data-d="-1"')}<button class="zoomval" data-act="zoom" data-d="0" title="Printed size">${Math.round(state.zoom * 100)}%</button>${iconbtn("zoomin", "Larger", 'data-act="zoom" data-d="1"')}</div></div>
        <div class="desk" id="desk"></div>
      </section>
      <aside class="side">
        ${panel("Details", details)}
        ${parts.length ? panel("Parts", partsBody, { flush: true }) : ""}
        ${e.formulas.length ? panel("Relationships used", `<div class="chips">${e.formulas.map(f => `<span class="tag mono">${esc(f)}</span>`).join("")}</div>`) : ""}
      </aside>
    </div>`;
  const desk = $("#desk", main);
  if (tab === "question") desk.appendChild(sheet(drawQuestion(q)));
  else if (q.type === "mcq") desk.appendChild(html(`<div class="answer-key"><span>Answer</span><b>${esc(e.answer)}</b></div>`));
  else { const s = drawScheme(q); if (s) desk.appendChild(sheet(s, { pad: 14, cls: "scheme-sheet" })); }
  observeThumbs(main);
}

// ---------- practice ----------
function renderPractice(main) {
  const P = state.practice;
  if (P.i >= P.set.length) return renderPracticeDone(main);
  const id = P.set[P.i], e = BY_ID[id], q = Q[id];
  const steps = P.set.map((qid, k) => {
    const st = k === P.i ? "current" : BY_ID[qid].type === "mcq" ? (P.checked[qid] ? (P.chosen[qid] === BY_ID[qid].answer ? "right" : "wrong") : "todo")
      : (P.revealed[qid] ? "done" : "todo");
    return `<button class="step" data-act="step" data-i="${k}" data-state="${st}" aria-label="Question ${k + 1}">${k + 1}</button>`;
  }).join("");
  main.innerHTML = `${pagehead("Practice", `Mixed set · question ${P.i + 1} of ${P.set.length} · ${esc(shortLabel(e))} · ${plural(e.marks, "mark")}`,
                               btn("New set", "shuffle", { attrs: 'data-act="practice-restart"' }))}
    <div class="practice">
      <div class="steps" aria-label="Questions in this set">${steps}</div>
      <div class="desk" id="desk"></div>
      <section class="panel answer" id="answer"></section>
      <div class="practice-nav">${btn("Previous", "left", { attrs: `data-act="practice-prev" ${P.i ? "" : "disabled"}` })}
        <button class="btn primary" data-act="practice-next"><span class="lbl">${P.i === P.set.length - 1 ? "Finish" : "Next question"}</span>${icon("right")}</button></div>
    </div>`;
  $("#desk", main).appendChild(sheet(drawQuestion(q)));
  renderAnswer();
}

function renderAnswer() {
  const P = state.practice, id = P.set[P.i], e = BY_ID[id], q = Q[id], box = $("#answer");
  if (e.type === "mcq") {
    const chosen = P.chosen[id], checked = P.checked[id];
    box.innerHTML = `<div class="panel-head"><h2 class="panel-title">Your answer</h2></div><div class="panel-body">
      <div class="answer-opts" role="radiogroup" aria-label="Options">${["A", "B", "C", "D", "E"].map(k => {
        const st = checked ? (k === e.answer ? "right" : k === chosen ? "wrong" : "") : "";
        return `<button class="answer-opt" role="radio" data-act="choose" data-v="${k}" aria-checked="${chosen === k}" data-state="${st}" ${checked ? "disabled" : ""}>${k}</button>`;
      }).join("")}</div>
      ${checked ? `<div class="result" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}<span><b>${chosen === e.answer ? "Correct." : "Not quite."}</b> The answer is ${e.answer}.</span></div>`
        : `<div class="row">${btn("Check answer", "", { kind: "primary", attrs: `data-act="check" ${chosen ? "" : "disabled"}` })}<span class="hint">Keys A–E choose, Enter checks</span></div>`}</div>`;
    return;
  }
  if (!P.revealed[id]) {
    box.innerHTML = `<div class="panel-head"><h2 class="panel-title">Marking scheme</h2></div><div class="panel-body">
      <p class="hint">Work it out on paper first, then compare with the scheme.</p>${btn("Show marking scheme", "eye", { kind: "primary", attrs: 'data-act="reveal"' })}</div>`;
    return;
  }
  const parts = leafParts(q), m = P.marks[id] ||= {};
  const total = parts.reduce((s, p) => s + (m[p.label] || 0), 0);
  box.innerHTML = `<div class="panel-head"><h2 class="panel-title">Marking scheme</h2></div><div class="panel-body">
    <div class="desk" id="scheme-desk"></div>
    <h3 class="fgroup-title">Your marks</h3>
    <div class="selfmark">${parts.map(p => `<div class="selfmark-row"><span>${label(p.label)}</span>
        <div class="stepper" role="group" aria-label="Marks for ${label(p.label)}">${iconbtn("minus", "One fewer", `data-act="mark" data-part="${p.label}" data-d="-1" ${m[p.label] ? "" : "disabled"}`)}
          <output>${m[p.label] || 0}</output><span class="dim">/ ${p.marks}</span>${iconbtn("plus", "One more", `data-act="mark" data-part="${p.label}" data-d="1" ${(m[p.label] || 0) < p.marks ? "" : "disabled"}`)}</div></div>`).join("")}
      <div class="selfmark-row total"><span>Total</span><span><b>${total}</b> <span class="dim">/ ${q.marks}</span></span></div></div></div>`;
  const s = drawScheme(q);
  if (s) $("#scheme-desk", box).appendChild(sheet(s, { pad: 14, cls: "scheme-sheet" }));
  fit(box);
}

function renderPracticeDone(main) {
  const P = state.practice;
  const mcq = P.set.filter(id => BY_ID[id].type === "mcq"), written = P.set.filter(id => BY_ID[id].type === "written");
  const right = mcq.filter(id => P.chosen[id] === BY_ID[id].answer).length;
  const got = written.reduce((s, id) => s + Object.values(P.marks[id] || {}).reduce((a, b) => a + b, 0), 0);
  const stat = (l, v, of, note) => panel("", `<div class="stat"><span class="stat-label">${l}</span><span class="stat-value">${v}${of != null ? `<small> / ${of}</small>` : ""}</span><span class="dim">${note}</span></div>`);
  main.innerHTML = `${pagehead("Set finished", "Mixed set", btn("Start a new set", "shuffle", { kind: "primary", attrs: 'data-act="practice-restart"' }))}
    <div class="stats">${stat("Multiple choice", right, mcq.length, "correct")}${stat("Written", got, marksOf(written), "marks, as you marked them")}${stat("Questions", P.set.length, null, `${P.set.filter(id => P.checked[id] || P.revealed[id]).length} answered`)}</div>
    <div class="practice-nav">${btn("Back to question 1", "left", { attrs: 'data-act="step" data-i="0"' })}</div>`;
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
  const top = PAGE.m + 6, bottom = PAGE.h - PAGE.m - 18;
  const pages = [];
  let page = null, y = 0;
  const newPage = isWritten => { page = { blocks: [], written: isWritten }; pages.push(page); y = top + (isWritten ? 14 : 0); };
  const put = (el, h, opts = {}) => {
    if (!page || (y + h > bottom && y > top + 20)) newPage(opts.written ?? page?.written);
    page.blocks.push({ el, y, h, ...opts });
    y += h;
  };
  const heading = (title, marks) => put(html(`<div class="pg-section"><b>SECTION ${title} — ${marks} marks</b><span>Attempt ALL questions</span></div>`).firstChild, 40);
  let n = 0;
  const place = (id, isWritten) => {
    const q = Q[id], num = ++n, item = all.indexOf(id);
    addMaths(q.maths);
    const left = Math.min(0, ...orderedPieces(q).map(([, p]) => p.x0 || 0));
    for (const [key, piece] of orderedPieces(q)) {
      const el = renderPiece(fillSlots(q, piece, num), q.style, { fill: true });
      const x0 = Math.min(0, piece.x0 || 0);
      Object.assign(el.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`, marginLeft: `${x0 - left}px` });
      put(el, Math.ceil(piece.h) + 8, { item, written: isWritten });
      const part = (q.parts || []).find(p => p.label === key);
      if (isWritten && part?.marks != null && part.space) put(null, Math.min(part.space, 260), { item, written: isWritten });
    }
    if (!isWritten) y += 14;
  };
  if (mcq.length) { newPage(false); heading(1, mcq.length); mcq.forEach(id => place(id, false)); }
  if (written.length) { newPage(true); heading(2, marksOf(written)); written.forEach(id => place(id, true)); }
  return pages;
}

function renderBuild(main) {
  const { mcq, written, all } = paperItems();
  const pages = all.length ? paginate() : [];
  const row = (id, k) => {
    const e = BY_ID[id];
    return `<div class="crow" data-act="select" data-i="${k}" aria-current="${state.selected === k}">
      <span class="grip" aria-hidden="true">${icon("grip")}</span><span class="cnum">${k + 1}</span>
      <span class="ctext"><b>${esc(shortLabel(e))}</b><span>${esc(shortTopic(e.topics[0]))}</span></span><span class="cmarks">${e.marks}</span>
      <span class="cmove">${iconbtn("up", "Move up", `data-act="move" data-i="${k}" data-d="-1" ${k === 0 || k === mcq.length ? "disabled" : ""}`)}${iconbtn("down", "Move down", `data-act="move" data-i="${k}" data-d="1" ${k === all.length - 1 || k === mcq.length - 1 ? "disabled" : ""}`)}${iconbtn("trash", "Remove", `data-act="remove" data-id="${id}"`)}</span></div>`;
  };
  const contents = `${mcq.length ? `<h3 class="fgroup-title split">Section 1 <span>${mcq.length} marks</span></h3>${mcq.map((id, k) => row(id, k)).join("")}` : ""}
    ${written.length ? `<h3 class="fgroup-title split">Section 2 <span>${marksOf(written)} marks</span></h3>${written.map((id, k) => row(id, mcq.length + k)).join("")}` : ""}
    ${all.length ? "" : `<p class="hint">The paper is empty. Add questions from Browse.</p>`}`;
  const actions = `${btn("Layout", "sliders", { attrs: 'data-act="layout"' })}${btn("Marking scheme", "book", { attrs: 'data-act="todo" data-msg="The scheme beside the pages comes with the builder\'s own design round."' })}${btn("Export PDF", "download", { kind: "primary", attrs: 'data-act="todo" data-msg="PDF export is not part of this prototype."' })}`;
  main.innerHTML = `${pagehead("", `${plural(all.length, "question")} · ${marksOf(all)} marks · ${plural(pages.length, "page")}`, actions,
                              { titleHtml: `<label class="sr" for="paper-title">Paper title</label><input class="ph-title title-input" id="paper-title" value="Class test: waves and electricity">` })}
    <div class="layout side-left builder">
      ${panel("Contents", contents, { cls: "contents", actions: btn("Add", "plus", { kind: "ghost", sm: true, attrs: 'data-go="browse"' }) })}
      <div class="canvas" id="canvas"></div>
    </div>`;
  const canvas = $("#canvas", main);
  pages.forEach((pg, k) => {
    const a4 = document.createElement("div");
    a4.className = "a4";
    Object.assign(a4.style, { width: `${PAGE.w}px`, height: `${PAGE.h}px` });
    for (const b of pg.blocks) {
      if (!b.el) continue;
      const wrap = document.createElement("div");
      wrap.className = "pg-block";
      if (b.item != null) wrap.dataset.item = b.item;
      Object.assign(wrap.style, { left: `${PAGE.m}px`, top: `${b.y}px`, width: `${PAGE.w - 2 * PAGE.m}px` });
      wrap.appendChild(b.el);
      a4.appendChild(wrap);
    }
    const sel = pg.blocks.filter(b => b.item === state.selected);
    if (sel.length) {
      const y0 = sel[0].y - 4, last = sel[sel.length - 1], y1 = last.y + last.h;
      a4.appendChild(html(`<div class="pg-selection" style="top:${y0}px;height:${Math.max(24, y1 - y0 + 4)}px;left:${PAGE.m - 8}px;width:${PAGE.w - 2 * PAGE.m + 16}px"></div>`));
    }
    if (pg.written) a4.appendChild(html(`<div class="pg-marks">MARKS</div>`));
    a4.appendChild(html(`<div class="pg-num">page ${String(k + 1).padStart(2, "0")}</div>`));
    if (k < pages.length - 1) a4.appendChild(html(`<div class="pg-turn">[Turn over</div>`));
    canvas.appendChild(sheet({ el: a4, w: PAGE.w }, { pad: 0, pref: 1.15, cls: "page-sheet" }));
  });
  if (!pages.length) canvas.innerHTML = `<div class="empty"><h2>No questions yet</h2><p>Questions you add in Browse appear here as pages.</p>${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}</div>`;
}

// ---------- saved papers, my questions (two pages, or one library page with two tabs) ----------
const papersActions = () => `${btn("Import", "upload", { attrs: 'data-act="todo" data-msg="Import comes with this page\'s own round."' })}${btn("New paper", "plus", { kind: "primary", attrs: 'data-go="build"' })}`;
const mineActions = () => `${btn("Import", "upload", { attrs: 'data-act="todo" data-msg="Import comes with this page\'s own round."' })}${btn("New question", "plus", { kind: "primary", attrs: 'data-act="edit"' })}`;
function papersBody() {
  const rows = SAVED.map(([t, n, m, d], k) => `<div class="lrow"><span class="lrow-icon">${icon("build")}</span>
      <div class="lrow-main"><b>${esc(t)}</b><span class="dim">${plural(n, "question")} · ${m} marks · changed ${d}</span></div>
      <div class="lrow-actions">${btn("Open", "", { sm: true, attrs: k ? 'data-act="todo" data-msg="Prototype: only the first paper opens."' : 'data-go="build"' })}${iconbtn("copy", "Duplicate", 'data-act="todo" data-msg="Prototype"')}${iconbtn("more", "More", 'data-act="todo" data-msg="Prototype"')}</div></div>`).join("");
  return panel("", rows, { cls: "list", flush: true });
}
const mineBody = () => panel("", `<div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>No questions of your own yet</h2>
      <p>Edit any question in the bank and your copy is saved here. The original stays as it is.</p>
      <div class="row center">${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}${btn("Start a blank question", "plus", { attrs: 'data-act="edit"' })}</div></div>`);
function renderPapers(main) { main.innerHTML = pagehead("Saved papers", "Kept in this browser. Export a paper to keep a copy or share it.", papersActions()) + papersBody(); }
function renderMine(main) { main.innerHTML = pagehead("My questions", "Kept in this browser.", mineActions()) + mineBody(); }
function renderLibrary(main) {
  const t = state.libTab;
  main.innerHTML = `${pagehead("My library", "Your saved papers and your own questions, kept in this browser.", t === "papers" ? papersActions() : mineActions())}
    <div class="lib-tabs">${tabs([["papers", `Papers <span class="count">${SAVED.length}</span>`], ["mine", `Questions <span class="count">0</span>`]], t, "lib-tab")}</div>
    ${t === "papers" ? papersBody() : mineBody()}`;
}

// ---------- the kit: every component under the current options ----------
function renderKit(main) {
  const names = "The decided structure's components: tonal buttons, rounded corners, tinted panels, compact, segmented, filled inputs.";
  const sec = (title, body, note = "") => `<section class="kit-sec"><h2 class="kit-title">${title}</h2>${note ? `<p class="hint">${note}</p>` : ""}${body}</section>`;
  main.innerHTML = `${pagehead("Kit", names)}
    <div class="kit">
    ${sec("Buttons", `<div class="row">${btn("Add to paper", "plus", { kind: "primary" })}${btn("Edit a copy", "edit")}${btn("Practise", "practice")}${btn("Clear", "", { kind: "ghost" })}${btn("Remove", "trash", { kind: "danger" })}${btn("Disabled", "", { attrs: "disabled" })}</div>
      <div class="row">${btn("Small main", "plus", { kind: "primary", sm: true })}${btn("Small", "copy", { sm: true })}${btn("Small least", "", { kind: "ghost", sm: true })}${iconbtn("zoomin", "Zoom in")}${iconbtn("more", "More")}${iconbtn("trash", "Remove")}</div>`,
      "A page's main action is solid; the others are tonal.")}
    ${sec("Tabs and toggles", `<div class="row">${tabs([["q", "Question"], ["s", "Marking scheme"]], "q", "noop")}</div>
      <div class="row">${tabs([["", "All"], ["mcq", "Multiple choice"], ["written", "Written"]], "", "noop", "choice")}${tabs([["grid", "Grid", "grid"], ["list", "List", "list"]], "grid", "noop", "choice icons-only")}</div>
      <div class="row"><div class="chips"><button class="chip" aria-pressed="true">Calculation<span class="count">4</span></button><button class="chip" aria-pressed="false">Recall<span class="count">3</span></button><button class="chip removable">Electricity${icon("x")}</button></div></div>`)}
    ${sec("Inputs", `<div class="row kit-fields"><label class="field search">${icon("search")}<input type="search" placeholder="Search questions" aria-label="Search"></label>
        <label class="field select"><select aria-label="Sort"><option>Newest first</option><option>Oldest first</option></select>${icon("down", "caret")}</label>
        <label class="field text"><input type="text" value="Class test: waves and electricity" aria-label="Title"></label></div>
      <div class="row"><label class="check"><input type="checkbox" checked><span class="box">${icon("check")}</span><span class="check-label">Our Dynamic Universe</span><span class="count">6</span></label>
        <label class="check"><input type="checkbox"><span class="box">${icon("check")}</span><span class="check-label">Electricity</span><span class="count">4</span></label>
        <label class="switch"><input type="checkbox" checked><span class="track"><i></i></span><span>Exam answer space</span></label></div>`)}
    ${sec("Panels", `<div class="kit-panels">${panel("Details", `<dl class="details"><div><dt>Marks</dt><dd>11</dd></div><div><dt>Type</dt><dd>Written</dd></div><div><dt>Aimed at</dt><dd>Grade C</dd></div></dl>`, { actions: iconbtn("more", "More") })}
        ${panel("Parts", `<table class="dtable"><thead><tr><th>Part</th><th class="num">Marks</th></tr></thead><tbody><tr><td>(a)(i)</td><td class="num">2</td></tr><tr><td>(a)(ii)</td><td class="num">5</td></tr><tr><td>(b)</td><td class="num">3</td></tr></tbody></table>`, { flush: true })}
        ${panel("", SAVED.slice(0, 2).map(([t, n, m]) => `<div class="lrow"><span class="lrow-icon">${icon("build")}</span><div class="lrow-main"><b>${esc(t)}</b><span class="dim">${plural(n, "question")} · ${m} marks</span></div>${iconbtn("more", "More")}</div>`).join(""), { cls: "list", flush: true })}</div>
      <div class="cards kit-cards" data-view="grid">${browseCard(BY_ID.modern_2026_p2_q3)}${browseCard(BY_ID.modern_2026_p1_q20)}</div>`)}
    ${sec("Labels and feedback", `<div class="row">${UNITS.slice(0, 4).map(u => unitTag(u)).join("")}<span class="tag">Gravitation</span>${gradeTag(BY_ID.modern_2026_p2_q3)}<b class="badge">6</b></div>
      <div class="row"><div class="result" data-ok="true">${icon("check")}<span><b>Correct.</b> The answer is B.</span></div><div class="result" data-ok="false">${icon("x")}<span><b>Not quite.</b> The answer is C.</span></div></div>
      <div class="row"><div class="toast static"><span>Added 2026 P2 Q3 to the paper</span><button class="btn ghost sm"><span class="lbl">Undo</span></button></div>${btn("Show a toast", "", { attrs: 'data-act="toast-demo"' })}${btn("Open a dialog", "", { attrs: 'data-act="dialog-demo"' })}</div>`)}
    ${sec("A menu", `<div class="menu static" role="menu"><button role="menuitem">${icon("practice")}Practise</button><button role="menuitem">${icon("star")}Star</button><button role="menuitem">${icon("copy")}Copy link</button><hr><button role="menuitem" class="danger">${icon("trash")}Remove from paper</button></div>`)}
    </div>`;
  observeThumbs(main);
}

// ---------- overlays ----------
function toast(msg, undo) {
  const t = html(`<div class="toast" role="status"><span>${esc(msg)}</span>${undo ? `<button class="btn ghost sm"><span class="lbl">Undo</span></button>` : ""}</div>`).firstChild;
  if (undo) t.querySelector("button").onclick = () => { undo(); t.remove(); };
  $("#toasts").appendChild(t);
  setTimeout(() => t.classList.add("leaving"), 3200);
  setTimeout(() => t.remove(), 3600);
}

function dialog(title, body, actions = [["Close", "primary", null]]) {
  const layer = $("#layer");
  layer.innerHTML = `<div class="scrim-layer" data-close="1"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
    <h2 class="dialog-title" id="dlg-title">${esc(title)}</h2><div class="dialog-body">${body}</div>
    <div class="dialog-actions">${actions.map(([l, c], k) => `<button class="btn ${c}" data-dlg="${k}"><span class="lbl">${esc(l)}</span></button>`).join("")}</div></div></div>`;
  layer.firstChild.addEventListener("click", ev => {
    if (ev.target.dataset.close) { layer.innerHTML = ""; return; }
    const b = ev.target.closest("[data-dlg]");
    if (b) { const fn = actions[+b.dataset.dlg][2]; layer.innerHTML = ""; fn?.(); }
  });
  layer.querySelector("[data-dlg]")?.focus();
}

// ---------- the options panel (the prototype's own, not part of the design) ----------
const choicesText = () => AXES.map(a => `${a.name}: ${a.choices.find(c => c.id === state.lab[a.id]).name}`).join("; ");
function optsPanel() {
  $("#opts").innerHTML = `<div class="opts-drag" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Drag to change the site's width" title="Drag to change the site's width"><i></i></div>
    <div class="opts-head"><b>${esc(OPTIONS.title)}</b><button class="opts-x" data-act="opts" aria-label="Close options">${icon("x")}</button></div>
    <div class="opts-widths"><span>Site width <b id="opts-w">–</b></span><span class="opts-gap"></span>${[["Phone", 390], ["Tablet", 820], ["Tablet wide", 1024], ["Laptop", 1280]].map(([l, w]) =>
      `<button data-act="opts-width" data-v="${w}" title="${w} px">${l}</button>`).join("")}</div>
    <div class="opts-body">
      ${OPTIONS.note ? `<section><p>${esc(OPTIONS.note)}</p></section>` : ""}
      ${PRESETS.length ? `<section><h3>Start from</h3><div class="opts-presets">${PRESETS.map(p => `<button data-act="preset" data-v="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.desc)}</span></button>`).join("")}</div></section>` : ""}
      ${AXES.map(a => `<section><h3>${esc(a.name)}</h3>${a.hint ? `<p>${esc(a.hint)}</p>` : ""}<div class="opts-choices">${a.choices.map(c =>
        `<button data-act="opt" data-axis="${a.id}" data-v="${c.id}" title="${esc(c.desc)}"><b>${esc(c.name)}</b>${c.desc ? `<span>${esc(c.desc)}</span>` : ""}</button>`).join("")}</div></section>`).join("")}
      ${AXES.length ? `<section><h3>Tell me what you picked</h3><p>Your choices as text, to paste into the chat.</p><button class="opts-copy" data-act="copy-opts">${icon("copy")}Copy my choices</button><textarea id="opts-text" readonly rows="5" aria-label="Your choices"></textarea></section>` : ""}
    </div>`;
  syncOpts();
}
function syncOpts() {                                     // (in place, so the panel keeps its scroll position)
  const o = state.lab, preset = PRESETS.find(p => AXES.every(a => p.values[a.id] === o[a.id]));
  for (const b of $$("#opts [data-act=opt]")) b.setAttribute("aria-pressed", String(o[b.dataset.axis] === b.dataset.v));
  for (const b of $$("#opts [data-act=preset]")) b.setAttribute("aria-pressed", String(preset?.id === b.dataset.v));
  const text = $("#opts-text");
  if (text) text.value = choicesText();
}

function applyOpts() {
  try { localStorage.setItem(STORE, JSON.stringify(state.lab)); } catch {}
  closePop();
  render();
  syncOpts();
}

// The panel's width: dragging its edge (or a set width) narrows the site beside it, so every layout can be tried on
// one screen; on a narrow screen the panel covers the site instead.
const OPTS_MIN = 280, SITE_MIN = 320;
function setOptsWidth(w) {
  state.optsW = Math.round(Math.max(OPTS_MIN, Math.min(innerWidth - SITE_MIN, w)));
  document.documentElement.style.setProperty("--opts-w", `${state.optsW}px`);
  try { localStorage.setItem(`${STORE}-w`, state.optsW); } catch {}
}
function dragOpts(ev) {
  const handle = ev.target.closest(".opts-drag");
  if (!handle) return;
  ev.preventDefault();
  handle.setPointerCapture(ev.pointerId);
  document.body.classList.add("opts-dragging");
  const move = e => setOptsWidth(innerWidth - e.clientX);
  const up = () => { handle.removeEventListener("pointermove", move); document.body.classList.remove("opts-dragging"); fit($("#main")); };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", up, { once: true });
  handle.addEventListener("pointercancel", up, { once: true });
}
function toggleOpts(open = !state.optsOpen) {
  state.optsOpen = open;
  document.body.classList.toggle("opts-open", open);
  $("#opts").hidden = !open;
  $(".proto-opts").setAttribute("aria-pressed", String(open));
  requestAnimationFrame(() => fit($("#main")));
}

// ---------- routing and actions ----------
function go(page, arg = null) {
  const h = "#" + [page, arg].filter(Boolean).join(".");
  if (location.hash === h) route(); else location.hash = h;
}

function route() {
  const [page = "browse", arg = null] = location.hash.slice(1).split(".");
  const changed = page !== state.page || arg !== state.arg;
  state.page = page || "browse"; state.arg = arg;
  if (changed && page !== "question") state.tab = "question";
  render();
  if (changed) window.scrollTo(0, 0);
}

// what a page draws, loaded before it renders (Browse loads its own as cards come into view)
const pageNeeds = () => ({ question: [state.arg], practice: [state.practice.set[state.practice.i]], build: state.basket,
                           kit: ["modern_2026_p2_q3", "modern_2026_p1_q20", "modern_2026_p1_q8"] }[state.page] || []).filter(Boolean);
function render() {
  const main = $("#main"), missing = pageNeeds().filter(id => BY_ID[id] && !Q[id]);
  if (missing.length) {
    main.innerHTML = `<p class="hint loading">Loading questions…</p>`;
    need(missing).then(() => render(), err => { main.innerHTML = `<p class="hint">Could not load the questions (${esc(err.message)}).</p>`; });
    return;
  }
  ({ browse: renderBrowse, question: m => renderQuestion(m, state.arg), practice: renderPractice, build: renderBuild,
     papers: renderPapers, mine: renderMine, library: renderLibrary, kit: renderKit }[state.page] || renderBrowse)(main);
  if (!hasQuestions(state.course))
    main.insertAdjacentHTML("afterbegin", `<div class="notice">${icon("info")}<span><b>${esc(courseName())}</b> has no questions in this prototype, so the pages show Higher Physics.</span>${btn("Back to H Physics", "", { sm: true, attrs: 'data-act="cp-pick" data-level="higher" data-subject="Physics"' })}</div>`);
  setActiveNav();
  $(".proto-kit").setAttribute("aria-pressed", String(state.page === "kit"));
  fit(main);
}

function cycleTheme() { setTheme(isDark() ? "light" : "dark"); }

function toggleBasket(id) {
  const had = state.basket.includes(id);
  state.basket = had ? state.basket.filter(x => x !== id) : [...state.basket, id];
  for (const b of $$(`[data-add="${id}"]`)) {
    b.setAttribute("aria-pressed", String(!had));
    b.title = had ? "Add to paper" : "In paper";
    b.innerHTML = `${icon(had ? "plus" : "check")}<span class="lbl">${had ? "Add to paper" : "In paper"}</span>`;
  }
  setActiveNav();
  if (!had) for (const b of $$(".paper-count")) { b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse"); }
  toast(had ? `Removed ${shortLabel(BY_ID[id])} from the paper` : `Added ${shortLabel(BY_ID[id])} to the paper`, () => toggleBasket(id));
}

document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-go],[data-act],[data-add]");
  if (!t || t.disabled) return;
  if (t.tagName === "A") ev.preventDefault();
  const d = t.dataset, P = state.practice;
  if (d.go) return go(d.go, d.arg);
  if (d.add) return toggleBasket(d.add);
  switch (d.act) {
    case "opts": return toggleOpts();
    case "opts-width": return setOptsWidth(innerWidth - +d.v);
    case "opt": state.lab[d.axis] = d.v; return applyOpts();
    case "preset": state.lab = { ...PRESETS.find(x => x.id === d.v).values }; return applyOpts();
    case "copy-opts": {
      const area = $("#opts-text");
      const fallback = () => { area.focus(); area.select(); toast("Select the text and copy it"); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(choicesText()).then(() => toast("Copied your choices"), fallback);
      else fallback();
      return;
    }
    case "kit": return go(state.page === "kit" ? "browse" : "kit");
    case "theme": return cycleTheme();
    case "tab": state.tab = d.v; return render();
    case "lib-tab": state.libTab = d.v; return render();
    case "zoom": {
      const k = ZOOMS.indexOf(state.zoom);
      state.zoom = +d.d === 0 ? 1 : ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, k + +d.d))];
      render();
      if ($(".pop.settings-pop")) refillPop(settingsPop());
      return;
    }
    case "practise-one": {
      const k = P.set.indexOf(d.id);
      if (k < 0) P.set.splice(P.i, 0, d.id);
      P.i = k < 0 ? P.i : k;
      return go("practice");
    }
    case "edit": return dialog("Editing comes later", `<p>Editing a question makes your own copy, saved in this browser under My questions. The editor is designed in its own rounds after the pages.</p>`);
    case "layout": return dialog("Paper layout", `<div class="stack">
        <label class="switch"><input type="checkbox" checked><span class="track"><i></i></span><span>Exam answer space</span></label>
        <label class="switch"><input type="checkbox" checked><span class="track"><i></i></span><span>Cover page</span></label>
        <label class="switch"><input type="checkbox"><span class="track"><i></i></span><span>Data sheet and relationships sheet</span></label>
        ${tabs([["s", "Number per section"], ["t", "Number throughout"]], "s", "noop", "choice")}</div>`,
      [["Cancel", "", null], ["Apply", "primary", () => toast("Prototype: layout options are not applied")]]);
    case "todo": return toast(d.msg || "Not part of this prototype");
    case "noop": for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t)); return;   // (the kit's tabs)
    case "dialog-demo": return dialog("Remove 2026 P2 Q3?", `<p>It comes out of this paper, with its answer space and page breaks.</p>`, [["Cancel", "", null], ["Remove", "danger", () => toast("Removed (demo)")]]);
    case "toast-demo": return toast("Added 2026 P2 Q3 to the paper", () => {});
    case "choose": P.chosen[P.set[P.i]] = d.v; return renderAnswer();
    case "check": P.checked[P.set[P.i]] = true; return render();
    case "reveal": P.revealed[P.set[P.i]] = true; return render();
    case "mark": {
      const id = P.set[P.i], m = P.marks[id] ||= {}, part = leafParts(Q[id]).find(p => p.label === d.part);
      m[d.part] = Math.max(0, Math.min(part.marks, (m[d.part] || 0) + +d.d));
      return renderAnswer();
    }
    case "step": P.i = +d.i; return go("practice");
    case "practice-prev": P.i = Math.max(0, P.i - 1); render(); return window.scrollTo(0, 0);
    case "practice-next": P.i += 1; render(); return window.scrollTo(0, 0);
    case "practice-restart": Object.assign(P, { i: 0, chosen: {}, checked: {}, revealed: {}, marks: {} }); P.set.sort(() => Math.random() - 0.5); return go("practice");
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
    case "remove": toggleBasket(d.id); return render();
  }
});

document.addEventListener("keydown", ev => {
  const P = state.practice, id = P.set[P.i];
  if (state.page === "practice" && BY_ID[id]?.type === "mcq" && !P.checked[id] && !ev.target.closest("input, select, textarea")
      && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
    const k = ev.key.toUpperCase();
    if (k.length === 1 && "ABCDE".includes(k)) { P.chosen[id] = k; renderAnswer(); return; }
    if (ev.key === "Enter" && P.chosen[id] && !ev.target.closest("button")) { P.checked[id] = true; render(); return; }
  }
  if (ev.key === "Escape") {
    if ($(".pop-layer")) { const a = state.popAnchor; closePop(); a?.focus(); }
    else if ($("#layer").innerHTML) $("#layer").innerHTML = "";
  }
});

// ---------- start ----------
async function start() {
  setMetrics(DATA.metrics);
  for (const w of ["normal", "bold"]) for (const s of ["normal", "italic"]) await document.fonts.load(`${s} ${w} 11px "sqa-font"`);
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || "null");
    if (saved) for (const a of AXES) if (a.choices.some(c => c.id === saved[a.id])) state.lab[a.id] = saved[a.id];
  } catch {}
  $("#proto").innerHTML = `<span class="proto-title">Browse, round 3 · the other pages are placeholders</span><span class="proto-mode" id="proto-mode"></span><span class="proto-gap"></span>
    <button class="proto-btn proto-opts" data-act="opts" aria-pressed="false">${icon("sliders")}Options</button>
    <button class="proto-btn proto-kit" data-act="kit" aria-pressed="false">Kit</button>
    <button class="proto-btn" data-act="theme">${icon("moon")}Light / dark</button>`;
  try { setOptsWidth(+localStorage.getItem(`${STORE}-w`) || 340); } catch { setOptsWidth(340); }
  shell();
  state.mode = MODES.find(([min]) => $("#app").clientWidth >= min)[1];
  navbar();
  optsPanel();
  toggleOpts(innerWidth >= 1100);
  $("#opts").addEventListener("pointerdown", dragOpts);
  $("#opts").addEventListener("keydown", ev => {
    if (!ev.target.closest(".opts-drag") || !["ArrowLeft", "ArrowRight"].includes(ev.key)) return;
    ev.preventDefault();
    setOptsWidth(state.optsW + (ev.key === "ArrowLeft" ? 20 : -20));
  });
  addEventListener("resize", () => setOptsWidth(state.optsW));
  let lastY = scrollY;
  addEventListener("scroll", () => {                     // (the bar hides on the way down, comes back on the way up)
    const y = scrollY, head = $("#navbar");
    const hide = y > lastY + 3 && y > head.offsetHeight + 60 ? true : y < lastY - 3 ? false : null;
    if (hide !== null && hide !== head.classList.contains("nb-hidden")) {
      head.classList.toggle("nb-hidden", hide);
      document.documentElement.style.setProperty("--sticky-top", hide ? "0px" : "var(--nav-h)");
    }
    lastY = y;
    if ($(".pop-layer:not(.as-sheet, .as-screen)")) closePop();
  }, { passive: true });
  addEventListener("hashchange", () => { closePop(); route(); });
  route();
}
start();
